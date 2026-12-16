/**
 * sync2_al_elsie_to_prod.js
 *
 * Bezbedan, idempotentan ADITIVNI uvoz novih hidronima Albanije iz rada
 * Robert Elsie - Hydronymica Albanica (zapis = 21 lokalno) u PRODUKCIONU `table_2`.
 *
 * Pre pokretanja:
 *   1. Na produkcionom sajtu (kao korisnik хајдук) otpremiti 1 PDF fajl iz `uploads/zapisi/`:
 *      - Elsie_1994_Hydronymica_Albanica.pdf
 *   2. Pokrenuti prvo dry-run proveru (lokalno u c:\karta):
 *      node scraper/sync2_al_elsie_to_prod.js "postgresql://EXTERNAL_URL_SA_RENDERA" --dry-run
 *   3. Zatim stvarni uvoz:
 *      node scraper/sync2_al_elsie_to_prod.js "postgresql://EXTERNAL_URL_SA_RENDERA"
 */

const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const LOCAL_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/map';
const argUrl = process.argv.slice(2).find(a => a.startsWith('postgres://') || a.startsWith('postgresql://'));
const PROD_URL = argUrl || process.env.PROD_DATABASE_URL;
const DRY_RUN = process.argv.includes('--dry-run');

if (!PROD_URL) {
    console.error('Nedostaje PROD_DATABASE_URL! Prosledite kao argument ili env promenljivu:\n  node scraper/sync2_al_elsie_to_prod.js "postgresql://..." --dry-run');
    process.exit(1);
}

function normOpis(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

async function main() {
    console.log(`=== SINHRONIZACIJA table_2 (Albanija - Hydronymica Albanica) -> PRODUKCIJA ${DRY_RUN ? '[DRY-RUN]' : ''} ===`);
    const localPool = new Pool({ connectionString: LOCAL_URL, ssl: false });
    const prodPool = new Pool({ connectionString: PROD_URL, ssl: { rejectUnauthorized: false } });

    const localClient = await localPool.connect();
    const prodClient = await prodPool.connect();

    try {
        const localZapis = (await localClient.query(
            `SELECT id, naziv FROM zapisi WHERE file_path ILIKE '%Hydronymica_Albanica%' LIMIT 1`
        )).rows[0];
        if (!localZapis) throw new Error('Nije pronadjen lokalni zapis za Hydronymica Albanica!');
        const localZapisId = Number(localZapis.id);

        const prodZapisi = (await prodClient.query(`SELECT id, naziv, file_path FROM zapisi ORDER BY id`)).rows;
        const found = prodZapisi.find(r =>
            (r.file_path && /hydronymica_albanica|elsie_1994/i.test(r.file_path)) ||
            (r.naziv && /hydronymica|elsie/i.test(r.naziv))
        );
        if (!found) {
            throw new Error('Na produkciji nije pronadjen zapis za Hydronymica Albanica! Prvo otpremite Elsie_1994_Hydronymica_Albanica.pdf kroz formu Записи na produkciji.');
        }
        const prodZapisId = Number(found.id);
        console.log(`1. Mapiranje zapisa: lokal zapis=${localZapisId}  ==>  PROD zapis=${prodZapisId} ("${found.naziv}")`);

        const localRows = (await localClient.query(
            `SELECT vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, tacke, tacke0
             FROM table_2 WHERE zapis = $1 ORDER BY id`,
            [localZapisId]
        )).rows;
        console.log(`2. Ucitano ${localRows.length} lokalnih redova iz table_2 (zapis=${localZapisId}).`);

        const prodExisting = (await prodClient.query(`SELECT opis, tacke0 FROM table_2`)).rows;
        const prodSet = new Set(prodExisting.map(r => `${normOpis(r.opis)}::${r.tacke0}`));

        const toInsert = [];
        let skipped = 0;
        for (const r of localRows) {
            const key = `${normOpis(r.opis)}::${r.tacke0}`;
            if (prodSet.has(key)) { skipped++; continue; }
            prodSet.add(key);
            toInsert.push(r);
        }

        const byGeom = toInsert.reduce((a, r) => { a[`${r.tacke0}/${r.podvrsta}`] = (a[`${r.tacke0}/${r.podvrsta}`] || 0) + 1; return a; }, {});
        console.log(`3. Spremno za INSERT na produkciju: ${toInsert.length} novih redova (preskoceno vec prisutnih: ${skipped})`);
        console.log('   Po geometriji/podvrsti:', byGeom);

        if (DRY_RUN) {
            console.log('\n[DRY-RUN] Nista nije upisano na produkciju. Pokrenite bez --dry-run za stvarni uvoz.');
            return;
        }

        await prodClient.query('BEGIN');
        await prodClient.query(`SELECT setval(pg_get_serial_sequence('table_2', 'id'), COALESCE((SELECT MAX(id) FROM table_2), 0) + 1, false)`);

        for (const r of toInsert) {
            await prodClient.query(
                `INSERT INTO table_2
                 (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme, tacke, tacke0, zapis, stanje)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1, CURRENT_TIMESTAMP, 1, CURRENT_TIMESTAMP, $12, $13, $14, '1')`,
                [
                    r.vrsta, r.podvrsta, r.razred, r.prostorno, r.prostorno2 || r.prostorno,
                    r.tp || '1', r.vrijeme0, r.vrijeme1 || r.vrijeme0, r.tv || '0',
                    r.opis, r.izvor, r.tacke, r.tacke0, prodZapisId
                ]
            );
        }

        if (toInsert.length > 0) {
            await prodClient.query(`UPDATE korisnik SET brojac_stavki = COALESCE(brojac_stavki, 0) + $1 WHERE id = 1`, [toInsert.length]);
        }

        await prodClient.query('COMMIT');
        const totalProd = await prodClient.query(`SELECT COUNT(*) AS cnt FROM table_2`);
        console.log(`\n=== HYDRONYMICA ALBANICA USPESNO SINHRONIZOVANA NA PRODUKCIJU ===`);
        console.log(`Uneto novih redova: ${toInsert.length}`);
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
