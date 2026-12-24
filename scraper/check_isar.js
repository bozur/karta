const { pool } = require('../db.js');
(async () => {
    const r = await pool.query(`SELECT id, opis, vrsta, razred, tacke0, zapis, izvor FROM table_2 WHERE opis ILIKE '%Isar%' OR opis ILIKE '%Језера%'`);
    console.table(r.rows);
    await pool.end();
})();
