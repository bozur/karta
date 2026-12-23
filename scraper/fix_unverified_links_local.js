const fs = require('fs');
const path = require('path');
const { pool } = require('../db.js');

const GENERIC_IZVORI = [
    'H.-D. Pohl / O. Kronsteiner / E. Kranzmayer / E. Schuster (Аустрија)',
    'G. B. Pellegrini / P. Merkù / M. Kos (Италија)',
    'E. Eichler / H. Walther / R. Trautmann / W. Wenzel / G. Schlimpert (Немачка)'
];

async function main() {
    const client = await pool.connect();
    try {
        // 1. Collect all 497 old manual rows (id < 9000) that were auto-linked to zapisi 15, 16, 17
        const oldRows = (await client.query(`
            SELECT id, opis, tacke0, zapis, izvor
            FROM table_2
            WHERE id < 9000 AND zapis IN (15, 16, 17)
            ORDER BY id
        `)).rows;

        console.log(`Pronadjeno ${oldRows.length} starih rucnih redova povezanih na zapise 15/16/17.`);
        const oldIds = oldRows.map(r => Number(r.id));
        const genericCount = oldRows.filter(r => GENERIC_IZVORI.includes(String(r.izvor || '').trim())).length;
        console.log(`Od toga sa automatski upisanim generickim izvorom: ${genericCount}`);

        // 2. Clean locally
        await client.query('BEGIN');
        const u1 = await client.query(`
            UPDATE table_2
            SET izvor = ''
            WHERE id = ANY($1::int[])
              AND TRIM(izvor) = ANY($2::text[])
        `, [oldIds, GENERIC_IZVORI]);

        const u2 = await client.query(`
            UPDATE table_2
            SET zapis = NULL
            WHERE id = ANY($1::int[])
        `, [oldIds]);
        await client.query('COMMIT');

        console.log(`Lokalno ocisceno: genericki izvor uklonjen sa ${u1.rowCount} redova, zapis=NULL vracen na ${u2.rowCount} redova.`);

        // Verify ID 122
        const check122 = await client.query(`SELECT id, opis, zapis, izvor FROM table_2 WHERE id = 122`);
        console.log('Provera ID 122:', check122.rows[0]);

        // 3. Generate standalone Render Shell script
        const renderScript = `/**
 * fix_unverified_links_on_render.js
 *
 * Uklanja automatski nalepljene zbirne zapise (Austrija/Italija/Nemacka) i genericke izvore
 * sa starih rucnih unosa (497 redova, od cega 137 sa generickim izvorom) gde dokumentacija
 * ne potvrdjuje konkretan rucni unos (npr. ID 122 "Језера >> Isar").
 * Ne dira originalne korisnikove izvore niti nove stavke uvezene iz tih dokumenata.
 *
 * Pokretanje u Render Shell-u:
 *   node scraper/fix_unverified_links_on_render.js --dry-run
 *   node scraper/fix_unverified_links_on_render.js
 */

const { Pool } = require('pg');

const PROD_URL = process.env.DATABASE_URL;
const DRY_RUN = process.argv.includes('--dry-run');

if (!PROD_URL) {
    console.error('Nedostaje DATABASE_URL u okruzenju!');
    process.exit(1);
}

const OLD_IDS = ${JSON.stringify(oldIds)};
const GENERIC_IZVORI = ${JSON.stringify(GENERIC_IZVORI)};

async function main() {
    console.log(\`=== CISCENJE NEPOTVRDJENIH VEZA NA PRODUKCIJI (\${OLD_IDS.length} starih rucnih redova) \${DRY_RUN ? '[DRY-RUN]' : ''} ===\`);
    const pool = new Pool({
        connectionString: PROD_URL,
        ssl: PROD_URL.includes('localhost') ? false : { rejectUnauthorized: false }
    });
    const client = await pool.connect();

    try {
        const previewGen = await client.query(\`
            SELECT COUNT(*) AS cnt FROM table_2
            WHERE id = ANY($1::int[]) AND TRIM(COALESCE(izvor, '')) = ANY($2::text[])
        \`, [OLD_IDS, GENERIC_IZVORI]);

        const previewZap = await client.query(\`
            SELECT COUNT(*) AS cnt FROM table_2
            WHERE id = ANY($1::int[]) AND zapis IS NOT NULL
        \`, [OLD_IDS]);

        console.log(\`Redova sa generickim izvorom za ciscenje: \${previewGen.rows[0].cnt}\`);
        console.log(\`Starih rucnih redova sa zapis IS NOT NULL za vracanje na NULL: \${previewZap.rows[0].cnt}\`);

        if (DRY_RUN) {
            console.log('\\n[DRY-RUN] Nista nije izmenjeno. Pokrenite bez --dry-run za stvarnu primenu.');
            return;
        }

        await client.query('BEGIN');
        const u1 = await client.query(\`
            UPDATE table_2
            SET izvor = ''
            WHERE id = ANY($1::int[])
              AND TRIM(COALESCE(izvor, '')) = ANY($2::text[])
        \`, [OLD_IDS, GENERIC_IZVORI]);

        const u2 = await client.query(\`
            UPDATE table_2
            SET zapis = NULL
            WHERE id = ANY($1::int[])
              AND zapis IS NOT NULL
        \`, [OLD_IDS]);
        await client.query('COMMIT');

        console.log(\`\\n=== USPESNO OCISCENO NA PRODUKCIJI ===\`);
        console.log(\`Uklonjen genericki izvor sa: \${u1.rowCount} redova\`);
        console.log(\`Vracen zapis = NULL na: \${u2.rowCount} redova\`);
    } catch (e) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        console.error('GRESKA:', e.message);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

main();
`;
        const outScript = path.join(__dirname, 'fix_unverified_links_on_render.js');
        fs.writeFileSync(outScript, renderScript, 'utf8');
        console.log(`Render Shell script saved: ${outScript} (${fs.statSync(outScript).size} bytes)`);
    } catch (e) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        throw e;
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(e => { console.error(e); process.exit(1); });
