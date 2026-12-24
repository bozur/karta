/**
 * pull_from_prod.js
 * Povlaci izabrane teme (teme, teme_opcije i table_<id>) sa produkcije u lokalnu bazu
 * i cuva JSON bekap u database/ folderu.
 *
 * Upotreba (PowerShell):
 *   $env:PROD_DATABASE_URL="postgresql://..."
 *   node scripts/pull_from_prod.js 3 4
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const PROD_URL = process.env.PROD_DATABASE_URL;
const LOCAL_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/map';

if (!PROD_URL) {
    console.error('Nedostaje PROD_DATABASE_URL env promenljiva!');
    process.exit(1);
}

const themeIds = process.argv.slice(2).map(n => parseInt(n, 10)).filter(n => !isNaN(n) && n > 0);
if (themeIds.length === 0) {
    console.error('Navedite bar jedan ID teme, npr: node scripts/pull_from_prod.js 3 4');
    process.exit(1);
}

async function pullTheme(prodPool, localPool, themeId) {
    const tableName = `table_${themeId}`;
    console.log(`\n=== Povlacenje teme ${themeId} (${tableName}) ===`);

    // 1. Fetch teme row
    const temeRes = await prodPool.query('SELECT * FROM teme WHERE id = $1', [themeId]);
    if (temeRes.rows.length === 0) {
        console.warn(`Tema ${themeId} ne postoji na produkciji!`);
        return;
    }
    const temaRow = temeRes.rows[0];
    console.log(`Tema na produkciji: [${temaRow.id}] ${temaRow.naziv}`);

    // 2. Fetch teme_opcije
    const opcijeRes = await prodPool.query(
        'SELECT tip, redosled, vrednost FROM teme_opcije WHERE tema_id = $1 ORDER BY tip, redosled',
        [themeId]
    );
    console.log(`Opcija na produkciji: ${opcijeRes.rows.length}`);

    // 3. Fetch table_<id> columns & rows (with PostGIS prostorno as WKT/EWKT)
    const colsRes = await prodPool.query(
        `SELECT column_name, data_type, udt_name
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1
         ORDER BY ordinal_position`,
        [tableName]
    );
    const cols = colsRes.rows;
    if (cols.length === 0) {
        console.warn(`Tabela ${tableName} ne postoji na produkciji!`);
        return;
    }

    const selectParts = cols.map(c => {
        if (c.udt_name === 'geometry' || c.udt_name === 'geography') {
            return `ST_AsEWKT("${c.column_name}") AS "${c.column_name}"`;
        }
        return `"${c.column_name}"`;
    });

    const rowsRes = await prodPool.query(`SELECT ${selectParts.join(', ')} FROM "${tableName}" ORDER BY id`);
    console.log(`Redova u ${tableName} na produkciji: ${rowsRes.rows.length}`);

    // 4. Save JSON backup
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '_');
    const backupPath = path.join(__dirname, '..', 'database', `prod_${tableName}_backup_${dateStr}.json`);
    fs.writeFileSync(
        backupPath,
        JSON.stringify({
            pulledAt: new Date().toISOString(),
            tema: temaRow,
            opcije: opcijeRes.rows,
            rowCount: rowsRes.rows.length,
            rows: rowsRes.rows
        }, null, 2),
        'utf8'
    );
    console.log(`Sacuvan JSON bekap: ${backupPath}`);

    // 5. Sync into local DB inside a transaction
    const client = await localPool.connect();
    try {
        await client.query('BEGIN');

        // Upsert teme
        await client.query(
            `INSERT INTO teme (id, naziv, opis, zakljucano, vaznost, aktuelnost)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (id) DO UPDATE SET
               naziv = EXCLUDED.naziv,
               opis = EXCLUDED.opis,
               zakljucano = EXCLUDED.zakljucano,
               vaznost = EXCLUDED.vaznost,
               aktuelnost = EXCLUDED.aktuelnost`,
            [
                temaRow.id,
                temaRow.naziv,
                temaRow.opis,
                temaRow.zakljucano ?? false,
                temaRow.vaznost ?? 0,
                temaRow.aktuelnost ?? 0
            ]
        );

        // Replace teme_opcije for this theme
        await client.query('DELETE FROM teme_opcije WHERE tema_id = $1', [themeId]);
        for (const opt of opcijeRes.rows) {
            await client.query(
                'INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost) VALUES ($1, $2, $3, $4)',
                [themeId, opt.tip, opt.redosled, opt.vrednost]
            );
        }

        // Check local columns for tableName
        const localColsRes = await client.query(
            `SELECT column_name, udt_name
             FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = $1
             ORDER BY ordinal_position`,
            [tableName]
        );
        const localColMap = new Map(localColsRes.rows.map(c => [c.column_name, c.udt_name]));
        const commonCols = cols.filter(c => localColMap.has(c.column_name));

        // Clear local table and insert prod rows preserving IDs
        await client.query(`TRUNCATE TABLE "${tableName}" RESTART IDENTITY`);

        const colNamesSql = commonCols.map(c => `"${c.column_name}"`).join(', ');
        const BATCH_SIZE = 200;

        for (let i = 0; i < rowsRes.rows.length; i += BATCH_SIZE) {
            const batch = rowsRes.rows.slice(i, i + BATCH_SIZE);
            const values = [];
            const rowPlaceholders = [];

            for (const row of batch) {
                const placeholders = [];
                for (const c of commonCols) {
                    values.push(row[c.column_name]);
                    const pIdx = values.length;
                    const udt = localColMap.get(c.column_name);
                    if (udt === 'geometry') {
                        placeholders.push(`ST_GeomFromEWKT($${pIdx})`);
                    } else if (udt === 'geography') {
                        placeholders.push(`ST_GeogFromText($${pIdx})`);
                    } else {
                        placeholders.push(`$${pIdx}`);
                    }
                }
                rowPlaceholders.push(`(${placeholders.join(', ')})`);
            }

            await client.query(
                `INSERT INTO "${tableName}" (${colNamesSql}) VALUES ${rowPlaceholders.join(', ')}`,
                values
            );
        }

        // Sync sequence for table_<id>
        await client.query(
            `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM "${tableName}"), 1), true)`,
            [tableName]
        );

        await client.query('COMMIT');
        console.log(`Uspesno upisano ${rowsRes.rows.length} redova u lokalnu tabelu ${tableName}.`);
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

async function main() {
    const prodPool = new Pool({
        connectionString: PROD_URL,
        ssl: { rejectUnauthorized: false }
    });
    const localPool = new Pool({
        connectionString: LOCAL_URL,
        ssl: false
    });

    try {
        for (const id of themeIds) {
            await pullTheme(prodPool, localPool, id);
        }
        console.log('\nGotovo!');
    } catch (err) {
        console.error('Greska pri povlacenju:', err);
        process.exit(1);
    } finally {
        await prodPool.end();
        await localPool.end();
    }
}

main();
