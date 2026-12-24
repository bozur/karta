const { poolPromise, sql } = require('c:/karta/db');
(async () => {
  await poolPromise;
  const res = await new sql.Request().query("DELETE FROM table_8 WHERE prostorno2 LIKE '%14.84%' RETURNING id, opis, prostorno2");
  console.log('Deleted from table_8:', res.recordset);
  const cnt = await new sql.Request().query('SELECT COUNT(*) AS n FROM table_8');
  console.log('Remaining in table_8:', cnt.recordset[0].n);
  process.exit(0);
})();
