/**
 * sync2_al_bg_to_prod.js
 *
 * Bezbedan, idempotentan ADITIVNI uvoz novih unosa za Albaniju (Selishchev + Zbornik Cetinje 1990)
 * i Bugarsku (NSI NRNM + reke + oblasti) iz LOKALNE `table_2` u PRODUKCIONU `table_2`.
 *
 * Pre pokretanja:
 *   1. Na produkcionom sajtu (kao korisnik хајдук) otpremiti 4 fajla iz `uploads/zapisi/`:
 *      - Selishchev_Slavyanskoe_naselenie_v_Albanii_1931.pdf
 *      - Selishchev_1931_Karta_Slavyanskaya_toponimika_Albanii.png
 *      - Zbornik_Cetinje_1990_Severna_Albanija.pdf
 *      - NSI_NRNM_Bugarska_Preimenovanja_1878_2026.pdf
 *   2. Pokrenuti prvo dry-run proveru:
 *      $env:PROD_DATABASE_URL="postgresql://..."
 *      node scraper/sync2_al_bg_to_prod.js --dry-run
 *   3. Zatim stvarni uvoz:
 *      node scraper/sync2_al_bg_to_prod.js
 */

const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const LOCAL_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/map';
const argUrl = process.argv.slice(2).find(a => a.startsWith('postgres://') || a.startsWith('postgresql://'));
const PROD_URL = argUrl || process.env.PROD_DATABASE_URL;
const DRY_RUN = process.argv.includes('--dry-run');

if (!PROD_URL) {
    console.error('Nedostaje PROD_DATABASE_URL! Prosledite kao argument ili env promenljivu:\n  node scraper/sync2_al_bg_to_prod.js "postgresql://..." --dry-run');
    process.exit(1);
}

const LOCAL_ZAPIS_PATTERNS = [
    { localId: 9, label: 'Селишчев (1931) књига', sqlPattern: '%Selishchev_Slavyanskoe%', namePattern: '%Селищев%' },
    { localId: 11, label: 'Зборник Цетиње (1990)', sqlPattern: '%Zbornik_Cetinje_1990%', namePattern: '%Цетиње%' },
    { localId: 12, label: 'НСИ Бугарске (НРНМ)', sqlPattern: '%NSI_NRNM_Bugarska%', namePattern: '%НСИ%' }
];

function normOpis(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

async function main() {
    console.log(`=== SINHRONIZACIJA table_2 (Albanija + Bugarska) -> PRODUKCIJA ${DRY_RUN ? '[DRY-RUN]' : ''} ===`);
    const localPool = new Pool({ connectionString: LOCAL_URL, ssl: false });
    const prodPool = new Pool({ connectionString: PROD_URL, ssl: { rejectUnauthorized: false } });

    const localClient = await localPool.connect();
    const prodClient = await prodPool.connect();

    try {
        // 1. Provera / dodavanje opcije vrsta=7 (Бугари) na produkciji
        const optCheck = await prodClient.query(
            `SELECT redosled, vrednost FROM teme_opcije WHERE tema_id = 2 AND tip = 'vrsta' AND (redosled = 7 OR vrednost = 'Бугари')`
        );
        if (optCheck.rows.length === 0) {
            console.log('1. Dodavanje opcije vrsta=7 ("Бугари") u produkcionu teme_opcije...');
            if (!DRY_RUN) {
                await prodClient.query(`INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost) VALUES (2, 'vrsta', 7, 'Бугари')`);
            }
        } else {
            console.log('1. Opcija vrsta=7 ("Бугари") vec postoji na produkciji.');
        }

        // 2. Mapiranje lokalnih zapisi ID (9, 11, 12) -> produkcioni zapisi ID
        console.log('\n2. Mapiranje zapisa (lokal -> produkcija):');
        const prodZapisi = (await prodClient.query(`SELECT id, naziv, file_path FROM zapisi ORDER BY id`)).rows;
        const zapisMap = {};

        for (const zp of LOCAL_ZAPIS_PATTERNS) {
            const found = prodZapisi.find(r =>
                (r.file_path && r.file_path.toLowerCase().includes(zp.sqlPattern.replace(/%/g, '').toLowerCase())) ||
                (r.naziv && r.naziv.toLowerCase().includes(zp.namePattern.replace(/%/g, '').toLowerCase()) && !/карта/i.test(r.naziv))
            );
            if (!found) {
                throw new Error(`Na produkciji nije pronadjen zapis za "${zp.label}"! Prvo otpremite fajl kroz formu Записи na produkciji.`);
            }
            zapisMap[zp.localId] = Number(found.id);
            console.log(`   lokal zapis=${zp.localId} (${zp.label})  ==>  PROD zapis=${found.id} ("${found.naziv}")`);
        }

        // 3. Ucitaj sve lokalne redove za zapise 9, 11, 12
        const localRows = (await localClient.query(
            `SELECT vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, odobrio, tacke, tacke0, zapis, stanje
             FROM table_2
             WHERE zapis IN (9, 11, 12)
             ORDER BY id`
        )).rows;
        console.log(`\n3. Ucitano ${localRows.length} lokalnih redova iz table_2 (zapis IN 9, 11, 12).`);

        // 4. Ucitaj postojece redove na produkciji za deduplikaciju
        const prodExisting = (await prodClient.query(`SELECT opis, tacke0 FROM table_2`)).rows;
        const prodSet = new Set(prodExisting.map(r => `${normOpis(r.opis)}::${r.tacke0}`));
        console.log(`4. Na produkciji trenutno postoji ${prodExisting.length} redova u table_2.`);

        const toInsert = [];
        let skipped = 0;
        for (const r of localRows) {
            const key = `${normOpis(r.opis)}::${r.tacke0}`;
            if (prodSet.has(key)) {
                skipped++;
                continue;
            }
            prodSet.add(key);
            toInsert.push({ ...r, prodZapis: zapisMap[Number(r.zapis)] });
        }

        const byGeom = toInsert.reduce((a, r) => { a[r.tacke0] = (a[r.tacke0] || 0) + 1; return a; }, {});
        console.log(`\n5. Spremno za INSERT na produkciju: ${toInsert.length} novih redova (preskoceno vec prisutnih: ${skipped})`);
        console.log('   Po geometriji:', byGeom);

        if (DRY_RUN) {
            console.log('\n[DRY-RUN] Nista nije upisano na produkciju. Pokrenite bez --dry-run za stvarni uvoz.');
            return;
        }

        // 6. Batch INSERT u transakciji
        await prodClient.query('BEGIN');
        await prodClient.query(`SELECT setval(pg_get_serial_sequence('table_2', 'id'), COALESCE((SELECT MAX(id) FROM table_2), 0) + 1, false)`);

        const BATCH = 200;
        let inserted = 0;
        for (let i = 0; i < toInsert.length; i += BATCH) {
            const chunk = toInsert.slice(i, i + BATCH);
            const vals = [];
            const params = [];
            let p = 1;
            for (const r of chunk) {
                vals.push(`($${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, 1, CURRENT_TIMESTAMP, 1, CURRENT_TIMESTAMP, $${p++}, $${p++}, $${p++}, '1')`);
                params.push(
                    r.vrsta, r.podvrsta, r.razred, r.prostorno, r.prostorno2 || r.prostorno,
                    r.tp || '1', r.vrijeme0, r.vrijeme1 || r.vrijeme0, r.tv || '0',
                    r.opis, r.izvor, r.tacke, r.tacke0, r.prodZapis
                );
            }
            await prodClient.query(
                `INSERT INTO table_2
                 (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme, tacke, tacke0, zapis, stanje)
                 VALUES ${vals.join(',\n')}`,
                params
            );
            inserted += chunk.length;
        }

        if (inserted > 0) {
            await prodClient.query(`UPDATE korisnik SET brojac_stavki = COALESCE(brojac_stavki, 0) + $1 WHERE id = 1`, [inserted]);
        }

        await prodClient.query('COMMIT');
        const totalProd = await prodClient.query(`SELECT COUNT(*) AS cnt FROM table_2`);
        console.log(`\n=== PRODUKCIJA USPESNO SINHRONIZOVANA ===`);
        console.log(`Uneto novih redova: ${inserted}`);
        console.log(`Ukupno redova na produkciji u table_2: ${totalProd.rows[0].cnt}`);
    } catch (e) {
        try { await prodClient.query('ROLLBACK'); } catch (_) {}
        console.error('GRESKA:', e.message);
        process.exit(1);
    } finally {
        localClient.release();
        prodClient.release();
        await localPool.end();
        await prodPool.end();
    }
}

main();
