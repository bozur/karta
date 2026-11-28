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

        // Ensure "аустроугарски" razred exists for Theme 4 ("логори за Србе")
        await client.query(`
            INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost)
            SELECT 4, 'razred', 7, 'аустроугарски'
            WHERE NOT EXISTS (
                SELECT 1 FROM teme_opcije
                WHERE tema_id = 4 AND tip = 'razred' AND (redosled = 7 OR vrednost = 'аустроугарски')
            );
        `);
        console.log('✓ Theme 4 razred "аустроугарски" verified');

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
        `);
        await client.query(`
            SELECT setval(pg_get_serial_sequence('teme', 'id'), COALESCE((SELECT MAX(id) FROM teme), 1), true);
            SELECT setval(pg_get_serial_sequence('teme_opcije', 'id'), COALESCE((SELECT MAX(id) FROM teme_opcije), 1), true);
        `);
        console.log('✓ teme columns and sequences verified');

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
    pool
};
