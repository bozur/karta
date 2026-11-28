import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { poolPromise, sql } = require('c:/karta/db');

try {
  const pool = await poolPromise;
  const req = new sql.Request();
  const themes = await req.query('SELECT id, naziv FROM teme ORDER BY id');
  console.log('Existing themes:', themes.recordset);

  const users = await new sql.Request().query("SELECT * FROM korisnici WHERE LOWER(korisnik) LIKE '%hajduk%' OR LOWER(ime) LIKE '%hajduk%' LIMIT 10").catch(async () => {
    const t = await new sql.Request().query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name");
    console.log('Public tables:', t.recordset.map(r => r.table_name));
    return { recordset: [] };
  });
  console.log('Matching users:', users.recordset);

  // Also check table_7 column lengths & nullability of vrijeme0
  const cols = await new sql.Request().query("SELECT column_name, data_type, character_maximum_length, is_nullable FROM information_schema.columns WHERE table_name = 'table_7' ORDER BY ordinal_position");
  console.log('table_7 cols:', cols.recordset.filter(c => ['opis', 'izvor', 'vrijeme0', 'vrijeme1', 'razred', 'vrsta', 'podvrsta', 'dodao'].includes(c.column_name)));
  process.exit(0);
} catch (err) {
  console.error('DB check error:', err.message);
  process.exit(1);
}
