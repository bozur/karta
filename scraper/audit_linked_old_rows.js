const { pool } = require('../db.js');

async function main() {
    // Check all old rows (id < 1000) that have zapis IN (13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28)
    const r = await pool.query(`
        SELECT zapis, COUNT(*) AS cnt,
               COUNT(*) FILTER (WHERE izvor ILIKE '%H.-D. Pohl%' OR izvor ILIKE '%Pellegrini%' OR izvor ILIKE '%Eichler%' OR izvor ILIKE '%Iordan%' OR izvor ILIKE '%Kiss%') AS auto_izvor_cnt
        FROM table_2
        WHERE id < 9000 AND zapis >= 13
        GROUP BY zapis
        ORDER BY zapis
    `);
    console.log('=== OLD ROWS (id < 9000) LINKED TO ZAPIS >= 13 ===');
    console.table(r.rows);

    const detail = await pool.query(`
        SELECT id, zapis, opis, tacke0, izvor
        FROM table_2
        WHERE id < 9000 AND zapis >= 13
        ORDER BY zapis, id
    `);
    console.log(`\nTotal such rows: ${detail.rows.length}`);
    // Group by distinct izvor pattern
    const byIzv = {};
    for (const row of detail.rows) {
        const k = `[z=${row.zapis}] ${row.izvor}`;
        byIzv[k] = (byIzv[k] || 0) + 1;
    }
    console.log('\nBy (zapis, izvor):');
    for (const [k, v] of Object.entries(byIzv).sort((a, b) => b[1] - a[1]).slice(0, 30)) {
        console.log(`  ${v}x | ${k}`);
    }

    await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });
