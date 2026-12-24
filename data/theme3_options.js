/**
 * theme3_options.js
 * Azurira opcije (teme_opcije) za Temu 3 ("распрострањеност топонима"):
 * - Jasni nazivi u padajucoj listi koji prikazuju korene po kojima se trazi
 * - Izbacen prazan razred "тер", dodati razredi 10..15 (хрв, далм, макед, рас/раш, дард, трач/трак)
 *
 * Upotreba:
 *   node data/theme3_options.js          # lokalna baza
 *   node data/theme3_options.js --prod   # produkciona baza (koristi PROD_DATABASE_URL)
 */

const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const isProd = process.argv.includes('--prod');
const connStr = isProd
    ? process.env.PROD_DATABASE_URL
    : (process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/map');

if (!connStr) {
    console.error('Nedostaje konekcioni string (PROD_DATABASE_URL ili DATABASE_URL)!');
    process.exit(1);
}

const OPTIONS = [
    // razred (0..15 -> ikone/3/0.png .. 15.png)
    { tip: 'razred', redosled: 0, vrednost: 'срб / серб / сирб / сорб / зерб' },
    { tip: 'razred', redosled: 1, vrednost: 'влах / влаш / велес / вележ / влх' },
    { tip: 'razred', redosled: 2, vrednost: 'венет / венд / винд / ванд' },
    { tip: 'razred', redosled: 3, vrednost: 'илир / иллир' },
    { tip: 'razred', redosled: 4, vrednost: 'косов / косив' },
    { tip: 'razred', redosled: 5, vrednost: 'сег / сиг' },
    { tip: 'razred', redosled: 6, vrednost: 'слат' },
    { tip: 'razred', redosled: 7, vrednost: 'вар (почетак или крај)' },
    { tip: 'razred', redosled: 8, vrednost: 'лоз' },
    { tip: 'razred', redosled: 9, vrednost: 'луг' },
    { tip: 'razred', redosled: 10, vrednost: 'хрв / харв / хорв / хурв' },
    { tip: 'razred', redosled: 11, vrednost: 'далм / делм / длм' },
    { tip: 'razred', redosled: 12, vrednost: 'макед / мацед' },
    { tip: 'razred', redosled: 13, vrednost: 'рас / раш' },
    { tip: 'razred', redosled: 14, vrednost: 'дард' },
    { tip: 'razred', redosled: 15, vrednost: 'трач / трак' },
    { tip: 'razred', redosled: 16, vrednost: 'морав' },
    { tip: 'razred', redosled: 17, vrednost: 'слав / слов' },
    { tip: 'razred', redosled: 18, vrednost: 'авар' },
    { tip: 'razred', redosled: 19, vrednost: 'сармат' },
    { tip: 'razred', redosled: 20, vrednost: 'скит / сцит' },
    { tip: 'razred', redosled: 21, vrednost: 'куман' },
    { tip: 'razred', redosled: 22, vrednost: 'черкез' },
    { tip: 'razred', redosled: 23, vrednost: 'катал / цатал' },
    { tip: 'razred', redosled: 24, vrednost: 'алб' },
    { tip: 'razred', redosled: 25, vrednost: 'угар / бугар / хунгар' },
    // vrsta (0..2)
    { tip: 'vrsta', redosled: 0, vrednost: 'вода' },
    { tip: 'vrsta', redosled: 1, vrednost: 'равница' },
    { tip: 'vrsta', redosled: 2, vrednost: 'узвишење' },
    // podvrsta (0..5)
    { tip: 'podvrsta', redosled: 0, vrednost: 'мјесто' },
    { tip: 'podvrsta', redosled: 1, vrednost: 'ријека' },
    { tip: 'podvrsta', redosled: 2, vrednost: 'језеро' },
    { tip: 'podvrsta', redosled: 3, vrednost: 'море' },
    { tip: 'podvrsta', redosled: 4, vrednost: 'област' },
    { tip: 'podvrsta', redosled: 5, vrednost: 'планина' }
];

async function main() {
    const pool = new Pool({
        connectionString: connStr,
        ssl: isProd ? { rejectUnauthorized: false } : false
    });
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('DELETE FROM teme_opcije WHERE tema_id = 3');
        for (const o of OPTIONS) {
            await client.query(
                'INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost) VALUES (3, $1, $2, $3)',
                [o.tip, o.redosled, o.vrednost]
            );
        }
        await client.query(`SELECT setval(pg_get_serial_sequence('teme_opcije', 'id'), COALESCE((SELECT MAX(id) FROM teme_opcije), 1), true)`);
        await client.query('COMMIT');
        console.log(`Uspesno azurirano ${OPTIONS.length} opcija za Temu 3 (${isProd ? 'PRODUKCIJA' : 'LOKAL'}).`);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Greska:', err);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

main();
