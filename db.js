const { Pool } = require('pg');
require('dotenv').config();

// PostgreSQL connection configuration
const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/map';

const pool = new Pool({
    connectionString: connectionString,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

// Helper to convert MSSQL params (@foo) to Postgres params ($1)
function prepareQuery(text, inputs) {
    let paramIndex = 1;
    const params = [];
    const sortedKeys = Object.keys(inputs).sort((a, b) => b.length - a.length);

    let processedText = text;
    for (const key of sortedKeys) {
        const regex = new RegExp('@' + key + '\\b', 'g');
        if (regex.test(processedText)) {
            processedText = processedText.replace(regex, `$${paramIndex++}`);
            params.push(inputs[key]);
        }
    }

    processedText = processedText
        .replace(/GETDATE\(\)/gi, 'CURRENT_TIMESTAMP')
        .replace(/GETUTCDATE\(\)/gi, 'CURRENT_TIMESTAMP')
        .replace(/ISNULL\(/gi, 'COALESCE(')
        .replace(/LEN\(/gi, 'LENGTH(')
        .replace(/\bLIKE\b/gi, 'ILIKE')
        //.replace(/OUTPUT INSERTED\.id/gi, 'RETURNING id') // Disabled: handled manually in server.js
        //.replace(/TOP\s+(\d+)/gi, 'LIMIT $1') // Disabled: This naive replace breaks 'SELECT TOP' queries. Using complex logic below instead.
        .replace(/DATETIME2/gi, 'TIMESTAMP')
        .replace(/CAST\((.*?) AS N?VARCHAR(\(\d+\))?\)/gi, 'CAST($1 AS VARCHAR)');

    // Handle initial TOP N if not caught by simple regex (e.g. combined with SELECT)
    const topMatch = processedText.match(/SELECT\s+TOP\s+(\d+)\s+([\s\S]*)/i);
    if (topMatch) {
        processedText = `SELECT ${topMatch[2]} LIMIT ${topMatch[1]}`;
    }

    return { text: processedText, params };
}

// MSSQL Compatibility Layer with Transaction Support
const sql = {
    Int: 'int',
    NVarChar: 'varchar',
    DateTime2: 'timestamp',
    VarChar: 'varchar',
    Text: 'text',
    Bit: 'boolean',
    Float: 'float8',

    Transaction: class {
        constructor(poolWrapper) {
            // Ignore poolWrapper, use global pg pool
            this.client = null;
        }

        async begin() {
            this.client = await pool.connect();
            await this.client.query('BEGIN');
        }

        async commit() {
            if (this.client) {
                await this.client.query('COMMIT');
                this.client.release();
                this.client = null;
            }
        }

        async rollback() {
            if (this.client) {
                try {
                    await this.client.query('ROLLBACK');
                } catch (err) {
                    console.error('Error rolling back transaction', err);
                } finally {
                    this.client.release();
                    this.client = null;
                }
            }
        }
    },

    Request: class {
        constructor(transactionOrConnection) {
            this.transaction = transactionOrConnection instanceof sql.Transaction ? transactionOrConnection : null;
            this.inputs = {};
        }

        input(name, type, value) {
            this.inputs[name] = value;
            return this;
        }

        async query(text) {
            const { text: processedText, params } = prepareQuery(text, this.inputs);

            try {
                let result;
                if (this.transaction && this.transaction.client) {
                    result = await this.transaction.client.query(processedText, params);
                } else {
                    result = await pool.query(processedText, params);
                }

                return {
                    recordset: result.rows,
                    rowsAffected: [result.rowCount],
                    rows: result.rows
                };
            } catch (err) {
                console.error('PostgreSQL Query Error:', err.message);
                console.error('Query:', processedText);
                console.error('Params:', params);
                throw err;
            }
        }
    }
};

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Recursively compute bounding box { min_lat, max_lat, min_lng, max_lng } from GeoJSON coordinates ([lng, lat])
function computeBboxFromCoords(coords) {
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;

    function visit(node) {
        if (!Array.isArray(node) || node.length === 0) return;
        if (typeof node[0] === 'number' && typeof node[1] === 'number') {
            const lng = node[0];
            const lat = node[1];
            if (Number.isFinite(lat) && Number.isFinite(lng)) {
                if (lat < minLat) minLat = lat;
                if (lat > maxLat) maxLat = lat;
                if (lng < minLng) minLng = lng;
                if (lng > maxLng) maxLng = lng;
            }
            return;
        }
        for (let i = 0; i < node.length; i++) {
            visit(node[i]);
        }
    }

    visit(coords);

    if (!Number.isFinite(minLat) || !Number.isFinite(maxLat) || !Number.isFinite(minLng) || !Number.isFinite(maxLng)) {
        return null;
    }

    return {
        min_lat: minLat,
        max_lat: maxLat,
        min_lng: minLng,
        max_lng: maxLng
    };
}

function computeBboxFromTacke(tacke) {
    if (!tacke) return null;
    try {
        const parsed = typeof tacke === 'string' ? JSON.parse(tacke) : tacke;
        return computeBboxFromCoords(parsed);
    } catch (e) {
        return null;
    }
}

async function ensureTableXBboxSchema(client) {
    const { rows: tables } = await client.query(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name ~ '^table_[0-9]+$'
        ORDER BY substring(table_name from '[0-9]+')::int
    `);

    const BATCH_SIZE = 1000;
    let totalBackfilled = 0;

    for (const { table_name } of tables) {
        await client.query(`
            ALTER TABLE "${table_name}"
                ADD COLUMN IF NOT EXISTS min_lat DOUBLE PRECISION,
                ADD COLUMN IF NOT EXISTS max_lat DOUBLE PRECISION,
                ADD COLUMN IF NOT EXISTS min_lng DOUBLE PRECISION,
                ADD COLUMN IF NOT EXISTS max_lng DOUBLE PRECISION,
                ADD COLUMN IF NOT EXISTS broj INTEGER NOT NULL DEFAULT 1
        `);

        // Backfill missing bbox values in batches
        let lastId = -1;
        while (true) {
            const { rows } = await client.query(
                `SELECT id, tacke FROM "${table_name}"
                 WHERE id > $1
                   AND (min_lat IS NULL OR max_lat IS NULL OR min_lng IS NULL OR max_lng IS NULL)
                   AND tacke IS NOT NULL AND TRIM(tacke) <> ''
                 ORDER BY id ASC
                 LIMIT $2`,
                [lastId, BATCH_SIZE]
            );
            if (rows.length === 0) break;

            const ids = [];
            const minLats = [];
            const maxLats = [];
            const minLngs = [];
            const maxLngs = [];

            for (const row of rows) {
                lastId = row.id;
                const bbox = computeBboxFromTacke(row.tacke);
                if (bbox) {
                    ids.push(row.id);
                    minLats.push(bbox.min_lat);
                    maxLats.push(bbox.max_lat);
                    minLngs.push(bbox.min_lng);
                    maxLngs.push(bbox.max_lng);
                }
            }

            if (ids.length > 0) {
                await client.query(
                    `UPDATE "${table_name}" AS t
                     SET min_lat = v.min_lat,
                         max_lat = v.max_lat,
                         min_lng = v.min_lng,
                         max_lng = v.max_lng
                     FROM unnest($1::int[], $2::double precision[], $3::double precision[], $4::double precision[], $5::double precision[])
                          AS v(id, min_lat, max_lat, min_lng, max_lng)
                     WHERE t.id = v.id`,
                    [ids, minLats, maxLats, minLngs, maxLngs]
                );
                totalBackfilled += ids.length;
            }

            if (rows.length < BATCH_SIZE) break;
        }

        await client.query(`
            CREATE INDEX IF NOT EXISTS "idx_${table_name}_bbox_approved"
                ON "${table_name}" (min_lat, max_lat, min_lng, max_lng)
                WHERE stanje = '1'
        `);
    }

    console.log(`✓ table_X bbox columns and indexes verified (${tables.length} tables, ${totalBackfilled} rows backfilled)`);
}

async function ensureSkolaSchema(client) {
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS skola_oblasti (
                id SERIAL PRIMARY KEY,
                razred INTEGER NOT NULL,
                predmet VARCHAR(40) NOT NULL,
                programi TEXT[] DEFAULT ARRAY['SVI']::text[],
                slug VARCHAR(120) UNIQUE NOT NULL,
                naziv VARCHAR(220) NOT NULL,
                kratak_opis TEXT,
                teze JSONB DEFAULT '[]'::jsonb,
                centar_lat DOUBLE PRECISION,
                centar_lng DOUBLE PRECISION,
                zum INTEGER DEFAULT 7,
                redosled INTEGER DEFAULT 1,
                planirani_broj INTEGER DEFAULT 6,
                aktivan BOOLEAN DEFAULT TRUE,
                kreirano TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            ALTER TABLE skola_oblasti ADD COLUMN IF NOT EXISTS programi TEXT[] DEFAULT ARRAY['SVI']::text[];

            CREATE TABLE IF NOT EXISTS skola_stavke (
                id SERIAL PRIMARY KEY,
                oblast_id INTEGER NOT NULL REFERENCES skola_oblasti(id) ON DELETE CASCADE,
                naziv VARCHAR(220) NOT NULL,
                alternativni_nazivi TEXT,
                tip_geometrije VARCHAR(20) NOT NULL DEFAULT 'Point',
                geometrija JSONB NOT NULL,
                godina INTEGER,
                godina_tekst VARCHAR(60),
                opis TEXT,
                kategorija VARCHAR(60),
                redosled INTEGER DEFAULT 1
            );

            CREATE INDEX IF NOT EXISTS idx_skola_stavke_oblast ON skola_stavke(oblast_id, redosled);

            CREATE TABLE IF NOT EXISTS skola_rezultati (
                id SERIAL PRIMARY KEY,
                kod VARCHAR(24) UNIQUE NOT NULL,
                korisnik_id INTEGER,
                oblast_id INTEGER REFERENCES skola_oblasti(id) ON DELETE SET NULL,
                tip_testa VARCHAR(40) NOT NULL,
                ime_ucenika VARCHAR(120),
                odeljenje VARCHAR(40),
                tacnih INTEGER NOT NULL DEFAULT 0,
                ukupno INTEGER NOT NULL DEFAULT 0,
                ukupno_odstupanje_m INTEGER,
                vreme_sek INTEGER,
                detalji JSONB,
                kreirano TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE INDEX IF NOT EXISTS idx_skola_rezultati_korisnik ON skola_rezultati(korisnik_id, kreirano DESC);
        `);

        const { SKOLA_SEED_OBLASTI, EXTRA_STAVKE_BY_SLUG } = require('./data/skola_seed');
        for (const obl of SKOLA_SEED_OBLASTI) {
            const programiArr = Array.isArray(obl.programi) && obl.programi.length > 0 ? obl.programi : ['SVI'];
            const ins = await client.query(`
                INSERT INTO skola_oblasti
                    (razred, predmet, programi, slug, naziv, kratak_opis, teze, centar_lat, centar_lng, zum, redosled, planirani_broj)
                VALUES ($1, $2, $3::text[], $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12)
                ON CONFLICT (slug) DO UPDATE SET
                    programi = EXCLUDED.programi,
                    naziv = EXCLUDED.naziv,
                    kratak_opis = EXCLUDED.kratak_opis,
                    teze = EXCLUDED.teze,
                    planirani_broj = EXCLUDED.planirani_broj
                RETURNING id, (xmax = 0) AS inserted
            `, [
                obl.razred,
                obl.predmet,
                programiArr,
                obl.slug,
                obl.naziv,
                obl.kratak_opis || '',
                JSON.stringify(obl.teze || []),
                obl.centar_lat || 44.0,
                obl.centar_lng || 20.9,
                obl.zum || 7,
                obl.redosled || 1,
                obl.planirani_broj || (obl.stavke ? obl.stavke.length : 6)
            ]);

            if (ins.rows.length > 0 && Array.isArray(obl.stavke)) {
                const oblastId = ins.rows[0].id;
                const wasInserted = Boolean(ins.rows[0].inserted);
                if (wasInserted) {
                    for (const st of obl.stavke) {
                        await client.query(`
                            INSERT INTO skola_stavke
                                (oblast_id, naziv, alternativni_nazivi, tip_geometrije, geometrija, godina, godina_tekst, opis, kategorija, redosled)
                            VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10)
                        `, [
                            oblastId,
                            st.naziv,
                            st.alternativni_nazivi || null,
                            st.tip_geometrije || 'Point',
                            JSON.stringify(st.geometrija),
                            typeof st.godina === 'number' ? st.godina : null,
                            st.godina_tekst || null,
                            st.opis || '',
                            st.kategorija || null,
                            st.redosled || 1
                        ]);
                    }
                } else {
                    // Sync upgraded geometry & corrected wording for existing seed items by redosled
                    for (const st of obl.stavke) {
                        await client.query(`
                            UPDATE skola_stavke
                            SET naziv = $1,
                                alternativni_nazivi = $2,
                                tip_geometrije = $3,
                                geometrija = $4::jsonb,
                                opis = $5
                            WHERE oblast_id = $6 AND redosled = $7
                        `, [
                            st.naziv,
                            st.alternativni_nazivi || null,
                            st.tip_geometrije || 'Point',
                            JSON.stringify(st.geometrija),
                            st.opis || '',
                            oblastId,
                            st.redosled || 1
                        ]);
                    }
                }
            }
        }
        // Append extra pool items to existing topics idempotently
        if (EXTRA_STAVKE_BY_SLUG && typeof EXTRA_STAVKE_BY_SLUG === 'object') {
            for (const [slug, extraList] of Object.entries(EXTRA_STAVKE_BY_SLUG)) {
                const oblRow = await client.query(`SELECT id FROM skola_oblasti WHERE slug = $1`, [slug]);
                if (oblRow.rows.length === 0 || !Array.isArray(extraList)) continue;
                const oblastId = oblRow.rows[0].id;
                for (const st of extraList) {
                    const exists = await client.query(
                        `SELECT 1 FROM skola_stavke WHERE oblast_id = $1 AND naziv = $2 LIMIT 1`,
                        [oblastId, st.naziv]
                    );
                    if (exists.rows.length === 0) {
                        await client.query(`
                            INSERT INTO skola_stavke
                                (oblast_id, naziv, alternativni_nazivi, tip_geometrije, geometrija, godina, godina_tekst, opis, kategorija, redosled)
                            VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10)
                        `, [
                            oblastId,
                            st.naziv,
                            st.alternativni_nazivi || null,
                            st.tip_geometrije || 'Point',
                            JSON.stringify(st.geometrija),
                            typeof st.godina === 'number' ? st.godina : null,
                            st.godina_tekst || null,
                            st.opis || '',
                            st.kategorija || null,
                            st.redosled || 10
                        ]);
                    }
                }
                await client.query(
                    `UPDATE skola_oblasti SET planirani_broj = GREATEST(planirani_broj, (SELECT COUNT(*)::int FROM skola_stavke WHERE oblast_id = $1)) WHERE id = $1`,
                    [oblastId]
                );
            }
        }
        console.log('✓ skola schema and seed data verified');
    } catch (err) {
        console.error('Error ensuring skola schema:', err.message);
    }
}

const poolPromise = (async () => {
    let client;
    let attempts = 5;
    while (attempts > 0) {
        try {
            // Test connection
            client = await pool.connect();
            console.log('Connected to PostgreSQL');
            break; // Success!
        } catch (err) {
            attempts--;
            console.warn(`PostgreSQL Connection Failed! Attempts remaining: ${attempts}. Error: ${err.message}`);
            if (attempts === 0) {
                console.error('Final connection attempt failed.');
                throw err;
            }
            await delay(5000); // Wait 5 seconds before retrying
        }
    }

    try {
        // Ensure extensions exist
        console.log('Ensuring PostGIS extensions exist...');
        await client.query('CREATE EXTENSION IF NOT EXISTS postgis;');
        console.log('✓ PostGIS extension verified');

        // Ensure session table exists - Simplified for Postgres 12+
        console.log('Ensuring session table exists...');
        await client.query(`
            CREATE TABLE IF NOT EXISTS "session" (
                "sid" varchar NOT NULL PRIMARY KEY,
                "sess" json NOT NULL,
                "expire" timestamp(6) NOT NULL
            );
            
            CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");
        `);
        console.log('✓ Session table verified');

        // Ensure google_id column exists on korisnik table
        console.log('Ensuring google_id column exists on korisnik table...');
        await client.query(`
            ALTER TABLE "korisnik" ADD COLUMN IF NOT EXISTS "google_id" VARCHAR(255) UNIQUE;
        `);
        console.log('✓ google_id column verified on korisnik');

        // Ensure vidio_uvod column exists on korisnik table
        await client.query(`
            ALTER TABLE "korisnik" ADD COLUMN IF NOT EXISTS "vidio_uvod" BOOLEAN NOT NULL DEFAULT FALSE;
        `);
        console.log('✓ vidio_uvod column verified on korisnik');

        // Ensure extra razred options exist for Theme 4 ("логори за Србе")
        const theme4ExtraRazred = [
            [7, 'аустроугарски'],
            [8, 'маџарски'],
            [9, 'муслимански']
        ];
        for (const [redosled, vrednost] of theme4ExtraRazred) {
            await client.query(
                `INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost)
                 SELECT 4, 'razred', $1::int, $2::varchar
                 WHERE NOT EXISTS (
                     SELECT 1 FROM teme_opcije
                     WHERE tema_id = 4 AND tip = 'razred' AND (redosled = $1::int OR vrednost = $2::varchar)
                 );`,
                [redosled, vrednost]
            );
        }
        console.log('✓ Theme 4 razred options ("аустроугарски", "маџарски", "муслимански") verified');

        // Enable koristi_broj for Theme 4 ("логори за Србе") so camp size (upper inmate estimate) is shown on the map
        await client.query(`
            UPDATE teme
            SET koristi_broj = TRUE
            WHERE id = 4 AND COALESCE(koristi_broj, FALSE) = FALSE;
        `);
        console.log('✓ Theme 4 koristi_broj enabled');

        // Ensure dogadjaji.izvor and dogadjaji.opis can store up to 500 chars
        await client.query(`
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'dogadjaji'
                      AND column_name = 'izvor'
                      AND character_maximum_length IS NOT NULL
                      AND character_maximum_length < 500
                ) THEN
                    ALTER TABLE dogadjaji ALTER COLUMN izvor TYPE VARCHAR(500);
                END IF;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'dogadjaji'
                      AND column_name = 'opis'
                      AND character_maximum_length IS NOT NULL
                      AND character_maximum_length < 500
                ) THEN
                    ALTER TABLE dogadjaji ALTER COLUMN opis TYPE VARCHAR(500);
                END IF;
            END $$;
        `);
        console.log('✓ dogadjaji.izvor and dogadjaji.opis column lengths verified (>= 500)');

        // Ensure kontakt_poruke table exists (stores only minimal public metadata: id, subject, 10-char snippet, timestamp)
        await client.query(`
            CREATE TABLE IF NOT EXISTS kontakt_poruke (
                id SERIAL PRIMARY KEY,
                naslov VARCHAR(150) NOT NULL,
                isecak VARCHAR(20) NOT NULL,
                poslato_u TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE INDEX IF NOT EXISTS idx_kontakt_poruke_poslato_u
                ON kontakt_poruke (poslato_u DESC, id DESC);
        `);
        console.log('✓ kontakt_poruke table verified');

        // Ensure vaznost column exists on novosti table (0 = obicna, 1 = vazna, 2 = jako vazna)
        await client.query(`
            ALTER TABLE novosti ADD COLUMN IF NOT EXISTS vaznost SMALLINT NOT NULL DEFAULT 0;
        `);
        console.log('✓ novosti.vaznost column verified');

        // Ensure teme.opis is TEXT, teme.naziv >= 100 chars, and sequences are synced
        await client.query(`
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'teme'
                      AND column_name = 'opis'
                      AND data_type <> 'text'
                ) THEN
                    ALTER TABLE teme ALTER COLUMN opis TYPE TEXT;
                END IF;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'teme'
                      AND column_name = 'naziv'
                      AND character_maximum_length IS NOT NULL
                      AND character_maximum_length < 100
                ) THEN
                    ALTER TABLE teme ALTER COLUMN naziv TYPE VARCHAR(100);
                END IF;
            END $$;
        `);
        await client.query(`
            ALTER TABLE teme ADD COLUMN IF NOT EXISTS vaznost SMALLINT NOT NULL DEFAULT 0;
            ALTER TABLE teme ADD COLUMN IF NOT EXISTS aktuelnost SMALLINT NOT NULL DEFAULT 0;
            ALTER TABLE teme ADD COLUMN IF NOT EXISTS koristi_broj BOOLEAN NOT NULL DEFAULT FALSE;
        `);
        await client.query(`
            ALTER TABLE teme_opcije ADD COLUMN IF NOT EXISTS boja VARCHAR(20);
        `);

        // Ensure Theme 5 ("страдања Срба") options, koristi_broj, opis, and unlock status are configured
        const theme5Check = await client.query(`SELECT id, koristi_broj FROM teme WHERE id = 5`);
        if (theme5Check.rows.length > 0) {
            await client.query(`
                UPDATE teme_opcije
                SET vrednost = 'мушкарац'
                WHERE tema_id = 5 AND tip = 'vrsta' AND redosled = 0 AND vrednost = 'човјек'
            `);
            await client.query(`
                UPDATE teme_opcije
                SET vrednost = 'од муслимана'
                WHERE tema_id = 5 AND tip = 'razred' AND redosled = 6 AND vrednost = 'од босанских муслимана'
            `);

            const theme5ExtraOptions = [
                ['razred', 11, 'од Аустроугара'],
                ['razred', 12, 'од Англосаксонаца'],
                ['razred', 13, 'није одређено'],
                ['vrsta', 5, 'више / мешовито'],
                ['vrsta', 6, 'није одређено'],
                ['podvrsta', 5, 'нестанак / отмица'],
                ['podvrsta', 6, 'више облика'],
                ['podvrsta', 7, 'није одређено'],
                ['podvrsta', 8, 'погибија у борби']
            ];
            for (const [tip, redosled, vrednost] of theme5ExtraOptions) {
                await client.query(
                    `INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost)
                     SELECT 5, CAST($1 AS VARCHAR), CAST($2 AS INTEGER), CAST($3 AS VARCHAR)
                     WHERE NOT EXISTS (
                         SELECT 1 FROM teme_opcije
                         WHERE tema_id = 5 AND tip = CAST($1 AS VARCHAR)
                           AND (redosled = CAST($2 AS INTEGER) OR vrednost = CAST($3 AS VARCHAR))
                     )`,
                    [tip, redosled, vrednost]
                );
            }

            const theme5Opis =
                'Ова тема обухвата страдања Срба у ратовима, међународним, међуетничким, међуверским и идеолошким сукобима и прогонима (саобраћајне несреће, обичан криминал и природне непогоде не спадају у ову тему). Показатељ на карти увијек поставите на стварно мјесто страдања, погубљења или прогона (не на мјесто рођења жртве).\n' +
                'Тамо гдје се тачно зна мјесто гдје је појединац погинуо, убијен, рањен, силован или мучен, унесите једну иконицу за то мјесто (поље „број“ = 1). Тамо гдје је страдала група људи и постоји запис о томе, довољан је један збирни унос (поље „број“ = укупан број страдалих, уз врсту „више / мешовито“ ако су страдали заједно мушкарци, жене и дјеца) са позивом на извор који наводи све појединце — без додавања засебних тачака за исте жртве како би се избјегло двоструко бројање. Занимања (нпр. свештено лице, учитељ) наводите у опису.\n' +
                'За војнике (врста „војник“) разликујте: „погибија у борби“ за погинуле у борбеним дејствима (ако је притом почињен ратни злочин, нпр. тепих-бомбардовање или касетне бомбе, наведите то у опису), „рањавање“ за рањене у борби или нападу, а „убиство“ искључиво за ратне злочине над заробљеним, рањеним или војницима у повлачењу (док злостављања у заробљеништву иду под „мучење“). Погинуле и рањене у истој бици уносите одвојено.\n' +
                'Сами логори се уносе у тему „логори за Србе“, док овдје иду конкретна стратишта, гробнице, мјеста погубљења или прогона, војни губици и појединачне жртве.';

            // One-time activation: enable koristi_broj, set detailed opis, and unlock Theme 5
            if (!theme5Check.rows[0].koristi_broj) {
                await client.query(
                    `UPDATE teme
                     SET koristi_broj = TRUE,
                         zakljucano = FALSE,
                         opis = $1
                     WHERE id = 5 AND koristi_broj = FALSE`,
                    [theme5Opis]
                );
                console.log('✓ Theme 5 ("страдања Срба") options updated, koristi_broj enabled, and theme unlocked');
            } else {
                await client.query(
                    `UPDATE teme
                     SET opis = $1
                     WHERE id = 5 AND (opis IS NULL OR opis NOT LIKE '%позивом на извор%')`,
                    [theme5Opis]
                );
                console.log('✓ Theme 5 ("страдања Срба") options and opis verified');
            }
        }

        // Migrate Theme 6 ("границе") options if still using legacy color podvrsta and table_6 is empty
        const theme6Check = await client.query(`SELECT id FROM teme WHERE id = 6`);
        if (theme6Check.rows.length > 0) {
            const theme6Opis =
                'Цртање граница је прилично заметно и тренутно је предвиђено да корисници доставе путем е-поште или слику карте која би требала да се унесе или други одговарајући извор. Из тог разлога је тема тренутно закључана. Сигурно су унете и многе грешке, па молимо кориснике да нам укажу на њих са позивом на изворе како бисмо их исправили. На карти се приказују трајне државне границе и вишегодишње промене власти, док се краткотрајни ратни продори и битке без промене државности не уцртавају као промене граница. Начин приказа линија зависи од подврсте: пуна линија означава спољну границу самосталне државе („самостална“), испрекидана линија вазалну државу („вазална“), а тачкаста линија област у саставу државе („у саставу“).';
            await client.query(
                `UPDATE teme
                 SET opis = $1
                 WHERE id = 6 AND (opis IS NULL OR opis NOT LIKE '%краткотрајни ратни продори%')`,
                [theme6Opis]
            );
            const legacyPodvrstaCheck = await client.query(`
                SELECT 1 FROM teme_opcije
                WHERE tema_id = 6 AND tip = 'podvrsta' AND vrednost = 'плава'
                LIMIT 1
            `);
            const table6CountRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM table_6`);
            const table6Count = table6CountRes.rows[0]?.cnt || 0;

            if (legacyPodvrstaCheck.rows.length > 0 && table6Count === 0) {
                await client.query(`DELETE FROM teme_opcije WHERE tema_id = 6`);

                const theme6Razred = [
                    'царевина', 'краљевина', 'кнежевина', 'деспотовина',
                    'војводство', 'бановина', 'република', 'област'
                ];
                for (let i = 0; i < theme6Razred.length; i++) {
                    await client.query(
                        `INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost) VALUES (6, 'razred', $1, $2)`,
                        [i, theme6Razred[i]]
                    );
                }

                const theme6Vrsta = [
                    ['Србска', '#7B1FA2'],
                    ['Римска', '#B71C1C'],
                    ['Турска', '#1B5E20'],
                    ['Бугарска', '#558B2F'],
                    ['Угарска', '#7CB342'],
                    ['Аустријска', '#F9A825'],
                    ['Млетачка', '#1565C0'],
                    ['Немачка', '#5A626A'],
                    ['Руска', '#931A7A'],
                    ['Француска', '#283593'],
                    ['Грчка', '#0288D1'],
                    ['Румунија', '#AD1457'],
                    ['Остало', '#6D4C41']
                ];
                for (let i = 0; i < theme6Vrsta.length; i++) {
                    await client.query(
                        `INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost, boja) VALUES (6, 'vrsta', $1, $2, $3)`,
                        [i, theme6Vrsta[i][0], theme6Vrsta[i][1]]
                    );
                }

                const theme6Podvrsta = ['самостална', 'вазална', 'у саставу'];
                for (let i = 0; i < theme6Podvrsta.length; i++) {
                    await client.query(
                        `INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost) VALUES (6, 'podvrsta', $1, $2)`,
                        [i, theme6Podvrsta[i]]
                    );
                }

                await client.query(`
                    UPDATE teme
                    SET zakljucano = TRUE,
                        opis = CASE
                            WHEN opis IS NULL OR TRIM(opis) = '' THEN
                                'Историјске границе држава и области кроз вријеме. Корисници могу доставити историјске карте преко секције Записи, а уредници уносе и усклађују полигоне без преклапања.'
                            ELSE opis
                        END
                    WHERE id = 6
                `);
                console.log('✓ Theme 6 ("границе") options, colors, and lock status initialized');
            }

            // Ensure "Влашка / Молдавија", "Кинеска" (yellow), and "Арапска" (charcoal/black) options exist in Theme 6 vrsta
            for (const [vName, vColor] of [
                ['Влашка / Молдавија', '#AD1457'],
                ['Кинеска', '#D4A017'],
                ['Арапска', '#212121']
            ]) {
                await client.query(`
                    INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost, boja)
                    SELECT 6, 'vrsta', COALESCE((SELECT MAX(redosled) + 1 FROM teme_opcije WHERE tema_id = 6 AND tip = 'vrsta'), 13), $1::varchar, $2::varchar
                    WHERE NOT EXISTS (
                        SELECT 1 FROM teme_opcije
                        WHERE tema_id = 6 AND tip = 'vrsta' AND vrednost = $1::varchar
                    )
                `, [vName, vColor]);
            }

            // Sync updated cohesive Theme 6 polity palette (Угарска olive-green, Млетачка sea-blue, Немачка grey, Руска plum-magenta)
            const paletteUpdates = [
                ['Угарска', '#7CB342'],
                ['Млетачка', '#1565C0'],
                ['Немачка', '#5A626A'],
                ['Руска', '#931A7A']
            ];
            for (const [vrednost, boja] of paletteUpdates) {
                await client.query(
                    `UPDATE teme_opcije SET boja = $1 WHERE tema_id = 6 AND tip = 'vrsta' AND vrednost = $2 AND (boja IS NULL OR boja <> $1)`,
                    [boja, vrednost]
                );
            }
        }

        await client.query(`
            SELECT setval(pg_get_serial_sequence('teme', 'id'), COALESCE((SELECT MAX(id) FROM teme), 1), true);
            SELECT setval(pg_get_serial_sequence('teme_opcije', 'id'), COALESCE((SELECT MAX(id) FROM teme_opcije), 1), true);
        `);
        console.log('✓ teme columns and sequences verified');

        await ensureTableXBboxSchema(client);
        await ensureSkolaSchema(client);

        client.release();

        // Return a mock pool object that server.js expects
        return {
            request: () => new sql.Request(),
            query: async (text) => {
                const { text: processedText, params } = prepareQuery(text, {}); // No inputs for raw query
                const result = await pool.query(processedText, params);
                return {
                    recordset: result.rows,
                    rowsAffected: [result.rowCount]
                };
            }
        };
    } catch (err) {
        if (client) client.release();
        console.error('PostgreSQL Setup Error:', err);
        throw err;
    }
})().catch(err => {
    console.error('CRITICAL: Database initialization failed permanently. The application may be unstable.', err);
});

module.exports = {
    sql,
    poolPromise,
    pool,
    computeBboxFromCoords,
    computeBboxFromTacke
};
