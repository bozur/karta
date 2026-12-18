const { pool } = require('../db.js');

async function main() {
    const z13 = await pool.query(`
        SELECT vrsta, razred, tacke0, tv, COUNT(*) AS cnt
        FROM table_2
        WHERE zapis = 13
        GROUP BY vrsta, razred, tacke0, tv
        ORDER BY cnt DESC
    `);
    console.log('=== ZAPIS 13 (Rumunija) ===');
    console.table(z13.rows);

    const bbox = await pool.query(`
        SELECT zapis, vrsta, razred, tacke0, COUNT(*) AS cnt
        FROM table_2
        WHERE bbox_minx >= 20.2 AND bbox_maxx <= 29.8 AND bbox_miny >= 43.6 AND bbox_maxy <= 48.3
        GROUP BY zapis, vrsta, razred, tacke0
        ORDER BY cnt DESC
        LIMIT 25
    `);
    console.log('\n=== SVE U BBOX RUMUNIJE (20.2..29.8, 43.6..48.3) ===');
    console.table(bbox.rows);

    const izvori = await pool.query(`
        SELECT DISTINCT LEFT(izvor, 90) AS izv, COUNT(*) AS cnt
        FROM table_2
        WHERE zapis = 13
        GROUP BY LEFT(izvor, 90)
        ORDER BY cnt DESC
        LIMIT 20
    `);
    console.log('\n=== TOP IZVORI U ZAPISU 13 ===');
    console.table(izvori.rows);

    await pool.end();
}
main().catch(e => { console.error(e); process.exit(1); });
