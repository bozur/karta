const { pool } = require('../db.js');
(async () => {
  const ids = [124, 134, 187, 158];
  const client = await pool.connect();
  try {
    const before = (await client.query(`SELECT id, vrsta, podvrsta, razred, tacke0, opis FROM table_2 WHERE id = ANY($1::int[]) ORDER BY id`, [ids])).rows;
    console.log('Pre izmene:');
    console.table(before);

    await client.query('BEGIN');
    const upd = await client.query(
      `UPDATE table_2 SET razred = '1', izmjenio = 1, izmjenio_vrijeme = CURRENT_TIMESTAMP WHERE id = ANY($1::int[]) AND razred <> '1' RETURNING id, razred, opis`,
      [ids]
    );
    await client.query('COMMIT');
    console.log(`Azurirano lokalno (${upd.rows.length} redova):`);
    console.table(upd.rows);
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
})();
