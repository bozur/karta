/**
 * fix_razred_4_to_prod.js
 *
 * Ispravlja razred iz '0' (zadrzano sopstvo) u '1' (promjena sopstva) na produkciji
 * za 4 postojeca zapisa:
 *   - ID 124: Брег >> Breg
 *   - ID 134: Бојварија >> Bavaria
 *   - ID 158: Раба >> Rába
 *   - ID 187: Лабер >> Laber
 *
 * Pokretanje:
 *   node scraper/fix_razred_4_to_prod.js "postgresql://EXTERNAL_URL_SA_RENDERA" --dry-run
 *   node scraper/fix_razred_4_to_prod.js "postgresql://EXTERNAL_URL_SA_RENDERA"
 */

const { Pool } = require('pg');

const argUrl = process.argv.slice(2).find(a => a.startsWith('postgres://') || a.startsWith('postgresql://'));
const PROD_URL = argUrl || process.env.PROD_DATABASE_URL;
const DRY_RUN = process.argv.includes('--dry-run');

if (!PROD_URL) {
    console.error('Nedostaje PROD_DATABASE_URL! Prosledite kao argument:\n  node scraper/fix_razred_4_to_prod.js "postgresql://..." --dry-run');
    process.exit(1);
}

const TARGET_IDS = [124, 134, 158, 187];

async function main() {
    console.log(`=== ISPRAVKA razred='0' -> '1' NA PRODUKCIJI (IDs: ${TARGET_IDS.join(', ')}) ${DRY_RUN ? '[DRY-RUN]' : ''} ===`);
    const prodPool = new Pool({ connectionString: PROD_URL, ssl: { rejectUnauthorized: false } });
    const client = await prodPool.connect();
    try {
        const rows = (await client.query(
            `SELECT id, vrsta, podvrsta, razred, tacke0, opis FROM table_2 WHERE id = ANY($1::int[]) ORDER BY id`,
            [TARGET_IDS]
        )).rows;
        console.log('Pronadjeni redovi na produkciji:');
        console.table(rows);

        const toFix = rows.filter(r => String(r.razred).trim() !== '1');
        console.log(`Spremno za UPDATE (razred -> '1'): ${toFix.length} redova.`);

        if (DRY_RUN) {
            console.log('\n[DRY-RUN] Nista nije izmenjeno. Pokrenite bez --dry-run za stvarnu izmenu.');
            return;
        }

        if (toFix.length > 0) {
            await client.query('BEGIN');
            await client.query(
                `UPDATE table_2 SET razred = '1', izmjenio = 1, izmjenio_vrijeme = CURRENT_TIMESTAMP WHERE id = ANY($1::int[]) AND razred <> '1'`,
                [TARGET_IDS]
            );
            await client.query('COMMIT');
            console.log(`USPESNO AZURIRANO NA PRODUKCIJI: ${toFix.length} redova (razred='1').`);
        }
    } catch (e) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        console.error('GRESKA:', e.message);
        process.exit(1);
    } finally {
        client.release();
        await prodPool.end();
    }
}

main();
