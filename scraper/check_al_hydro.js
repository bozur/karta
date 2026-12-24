const { pool } = require('../db.js');
(async () => {
  try {
    const r = await pool.query(`
      SELECT id, tacke0, podvrsta, vrsta, razred, zapis, opis
      FROM table_2
      WHERE zapis IN (9, 11) AND (tacke0 = 'LineString' OR podvrsta IN ('1', '6'))
      ORDER BY tacke0, podvrsta, id
    `);
    console.log('Existing Albania rivers/lakes (zapis 9 & 11):', r.rows.length);
    console.table(r.rows);
  } finally {
    await pool.end();
  }
})();
