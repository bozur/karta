/**
 * sync2_de_to_prod.js
 *
 * Bezbedan, idempotentan ADITIVNI uvoz novih unosa za Nemacku (zapis = 17 lokalno)
 * + bezbedna dopuna nedostajuceg `zapis` i praznog `izvor` na postojecim nemackim redovima
 * + zamena 4 gruba poligona (Brandenburg, Sachsen, Mecklenburg-Vorpommern, Bayern) pravim OSM granicama.
 *
 * Pre pokretanja:
 *   1. Na produkcionom sajtu (kao korisnik хајдук) otpremiti 1 PDF fajl iz `uploads/zapisi/`:
 *      - Nemacka_Toponimi_Eichler_Walther_Trautmann_Wenzel.pdf
 *   2. Pokrenuti prvo dry-run proveru (lokalno u c:\karta):
 *      node scraper/sync2_de_to_prod.js "postgresql://EXTERNAL_URL_SA_RENDERA" --dry-run
 *   3. Zatim stvarni uvoz:
 *      node scraper/sync2_de_to_prod.js "postgresql://EXTERNAL_URL_SA_RENDERA"
 */

const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const LOCAL_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/map';
const argUrl = process.argv.slice(2).find(a => a.startsWith('postgres://') || a.startsWith('postgresql://'));
const PROD_URL = argUrl || process.env.PROD_DATABASE_URL;
const DRY_RUN = process.argv.includes('--dry-run');

if (!PROD_URL) {
    console.error('Nedostaje PROD_DATABASE_URL! Prosledite kao argument ili env promenljivu:\n  node scraper/sync2_de_to_prod.js "postgresql://..." --dry-run');
    process.exit(1);
}

const LOCAL_ZAPIS_ID = 17;

function normOpis(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function isUpgradedStatePoly(r) {
    return r.tacke0 === 'Polygon' && /(бранибор\s*>>\s*brandenburg|сечсен\s*>>\s*saxsony|поморје\s*>>\s*mecklenburg-vorpommern|бојварија\s*>>\s*bavaria)/i.test(r.opis || '');
}

async function main() {
    console.log(`=== SINHRONIZACIJA table_2 (Nemacka, lokal zapis=${LOCAL_ZAPIS_ID}) -> PRODUKCIJA ${DRY_RUN ? '[DRY-RUN]' : ''} ===`);
    const localPool = new Pool({ connectionString: LOCAL_URL, ssl: false });
    const prodPool = new Pool({ connectionString: PROD_URL, ssl: { rejectUnauthorized: false } });

    const localClient = await localPool.connect();
    const prodClient = await prodPool.connect();

    try {
        const prodZapisi = (await prodClient.query(`SELECT id, naziv, file_path FROM zapisi ORDER BY id`)).rows;
        const found = prodZapisi.find(r =>
            (r.file_path && /nemacka_toponimi|eichler_walther|trautmann_wenzel/i.test(r.file_path)) ||
            (r.naziv && /немачка|nemacka|eichler|walther|trautmann|wenzel/i.test(r.naziv))
        );
        if (!found) {
            throw new Error('Na produkciji nije pronadjen zapis za Nemacku! Prvo otpremite Nemacka_Toponimi_Eichler_Walther_Trautmann_Wenzel.pdf kroz formu Записи na produkciji.');
        }
        const prodZapisId = Number(found.id);
        console.log(`1. Mapiranje zapisa: lokal zapis=${LOCAL_ZAPIS_ID}  ==>  PROD zapis=${prodZapisId} ("${found.naziv}")`);

        const localRows = (await localClient.query(
            `SELECT vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, tacke, tacke0
             FROM table_2 WHERE zapis = $1 ORDER BY id`,
            [LOCAL_ZAPIS_ID]
        )).rows;
        console.log(`2. Ucitano ${localRows.length} lokalnih redova iz table_2 (zapis=${LOCAL_ZAPIS_ID}).`);

        const prodExisting = (await prodClient.query(`SELECT id, opis, tacke0, zapis, izvor, tacke FROM table_2`)).rows;
        const prodMap = new Map();
        for (const r of prodExisting) {
            const key = `${normOpis(r.opis)}::${r.tacke0}`;
            if (!prodMap.has(key)) prodMap.set(key, []);
            prodMap.get(key).push(r);
        }

        const toInsert = [];
        const toUpdate = [];
        const seenInsertKeys = new Set();
        let skippedAlreadyComplete = 0;

        for (const r of localRows) {
            const key = `${normOpis(r.opis)}::${r.tacke0}`;
            const matches = prodMap.get(key);
            if (matches && matches.length > 0) {
                let anyUpdated = false;
                const upgradePoly = isUpgradedStatePoly(r);
                for (const m of matches) {
                    const needsZapis = !m.zapis;
                    const needsIzvor = (!m.izvor || !String(m.izvor).trim()) && r.izvor && String(r.izvor).trim();
                    const needsGeom = upgradePoly && m.tacke !== r.tacke;
                    if (needsZapis || needsIzvor || needsGeom) {
                        toUpdate.push({
                            id: m.id,
                            zapis: needsZapis ? prodZapisId : m.zapis,
                            izvor: needsIzvor ? r.izvor : m.izvor,
                            tacke: needsGeom ? r.tacke : null,
                            prostorno: needsGeom ? r.prostorno : null,
                            needsZapis,
                            needsIzvor,
                            needsGeom
                        });
                        anyUpdated = true;
                    }
                }
                if (!anyUpdated) skippedAlreadyComplete++;
                continue;
            }
            if (seenInsertKeys.has(key)) continue;
            seenInsertKeys.add(key);
            toInsert.push(r);
        }

        const byGeom = toInsert.reduce((a, r) => { a[r.tacke0] = (a[r.tacke0] || 0) + 1; return a; }, {});
        const updZapisCnt = toUpdate.filter(u => u.needsZapis).length;
        const updIzvorCnt = toUpdate.filter(u => u.needsIzvor).length;
        const updGeomCnt = toUpdate.filter(u => u.needsGeom).length;

        console.log(`3. Spremno za INSERT na produkciju: ${toInsert.length} novih redova`);
        console.log('   Po geometriji:', byGeom);
        console.log(`4. Spremno za bezbedan UPDATE postojecih redova: ${toUpdate.length} redova (zapis=${updZapisCnt}, prazan izvor=${updIzvorCnt}, 4 OSM poligona pokrajina=${updGeomCnt}; vec kompletnih: ${skippedAlreadyComplete})`);

        if (DRY_RUN) {
            console.log('\n[DRY-RUN] Nista nije upisano na produkciju. Pokrenite bez --dry-run za stvarni uvoz.');
            return;
        }

        await prodClient.query('BEGIN');
        await prodClient.query(`SELECT setval(pg_get_serial_sequence('table_2', 'id'), COALESCE((SELECT MAX(id) FROM table_2), 0) + 1, false)`);

        for (const u of toUpdate) {
            if (u.needsGeom) {
                await prodClient.query(
                    `UPDATE table_2 SET zapis = $1, izvor = $2, tacke = $3, prostorno = $4, prostorno2 = $4, izmjenio = 1, izmjenio_vrijeme = CURRENT_TIMESTAMP WHERE id = $5`,
                    [u.zapis, u.izvor, u.tacke, u.prostorno, u.id]
                );
            } else {
                await prodClient.query(
                    `UPDATE table_2 SET zapis = $1, izvor = $2, izmjenio = 1, izmjenio_vrijeme = CURRENT_TIMESTAMP WHERE id = $3`,
                    [u.zapis, u.izvor, u.id]
                );
            }
        }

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
                    r.opis, r.izvor, r.tacke, r.tacke0, prodZapisId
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
        console.log(`\n=== NEMACKA USPESNO SINHRONIZOVANA NA PRODUKCIJU ===`);
        console.log(`Azurirano postojecih redova (zapis/izvor/poligoni): ${toUpdate.length}`);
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
