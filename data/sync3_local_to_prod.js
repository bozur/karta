/**
 * sync3_local_to_prod.js
 * Bezbedan, brz (batch po 500 redova) ADITIVNI uvoz cistih toponima iz LOKALNE tabele "table_3"
 * u PRODUKCIONU PostgreSQL tabelu "table_3" na Render-u.
 *
 * - Koristi DATABASE_URL (lokal) i PROD_DATABASE_URL (produkcija sa SSL).
 * - NE brise i NE menja postojece unose na produkciji!
 * - 100% idempotentno: proverava postojece unose na produkciji (<500m isti razred ili <2000m isti opis).
 * - Upisuje sa stanje = '1' u jednoj transakciji i sinhronizuje sekvencu.
 *
 * Upotreba (PowerShell):
 *   $env:PROD_DATABASE_URL="postgresql://..."
 *   node data/sync3_local_to_prod.js --dry-run
 *   node data/sync3_local_to_prod.js
 */

const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const LOCAL_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/map';
const PROD_URL = process.env.PROD_DATABASE_URL;

if (!PROD_URL) {
    console.error('Nedostaje PROD_DATABASE_URL env promenljiva!');
    process.exit(1);
}

function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normOpis(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function parseRowCenter(row) {
    if (row.tacke && row.tacke0) {
        try {
            const c = JSON.parse(row.tacke);
            if (row.tacke0 === 'Point' && Array.isArray(c) && c.length >= 2) return { lon: c[0], lat: c[1] };
            if (row.tacke0 === 'LineString' && Array.isArray(c) && c.length) {
                const m = c[Math.floor(c.length / 2)];
                return { lon: m[0], lat: m[1] };
            }
            if (row.tacke0 === 'Polygon' && Array.isArray(c) && c[0]?.length) {
                let sl = 0, sa = 0;
                for (const p of c[0]) { sl += p[0]; sa += p[1]; }
                return { lon: sl / c[0].length, lat: sa / c[0].length };
            }
        } catch {}
    }
    return null;
}

async function main() {
    const dryRun = process.argv.includes('--dry-run');
    if (dryRun) console.log('--- DRY RUN REZIM (nista nece biti upisano na produkciju) ---');

    const localPool = new Pool({ connectionString: LOCAL_URL, ssl: false });
    const prodPool = new Pool({ connectionString: PROD_URL, ssl: { rejectUnauthorized: false } });

    const prodClient = await prodPool.connect();
    try {
        // 1. Ucitaj sve ciste redove iz lokalne table_3
        const localRes = await localPool.query(`
            SELECT vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv,
                   opis, izvor, dodao, dodao_vrijeme, tacke, tacke0, zapis
            FROM table_3
            WHERE stanje = '1'
            ORDER BY id
        `);
        console.log(`Ucitano ${localRes.rows.length} redova iz LOKALNE table_3.`);

        // 2. Ucitaj postojece redove na produkciji radi zastite i deduplikacije
        const prodRes = await prodClient.query('SELECT id, razred, opis, tacke, tacke0 FROM table_3');
        const prodExisting = [];
        for (const r of prodRes.rows) {
            const center = parseRowCenter(r);
            if (center) {
                prodExisting.push({ ...center, razred: String(r.razred || '').trim(), norm: normOpis(r.opis) });
            }
        }
        console.log(`Trenutno na PRODUKCIJI u table_3: ${prodRes.rows.length} redova.`);

        // 3. Izdvoj samo nove redove koji ne postoje na produkciji
        // Spatial grid indeks (0.05 deg ~ 5km) za brzu O(1) proveru na 22k redova
        const grid = new Map();
        const gridKey = (lat, lon) => `${Math.floor(lat * 20)}:${Math.floor(lon * 20)}`;
        const addToGrid = (item) => {
            const k = gridKey(item.lat, item.lon);
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(item);
        };
        for (const e of prodExisting) addToGrid(e);

        const isDup = (lat, lon, razred, norm) => {
            const gLat = Math.floor(lat * 20), gLon = Math.floor(lon * 20);
            for (let dLat = -1; dLat <= 1; dLat++) {
                for (let dLon = -1; dLon <= 1; dLon++) {
                    const bucket = grid.get(`${gLat + dLat}:${gLon + dLon}`);
                    if (!bucket) continue;
                    for (const e of bucket) {
                        const d = distanceMeters(e.lat, e.lon, lat, lon);
                        if ((d < 500 && e.razred === razred) || (d < 2000 && e.norm && e.norm === norm)) {
                            return true;
                        }
                    }
                }
            }
            return false;
        };

        const toInsert = [];
        let skipped = 0;

        for (const row of localRes.rows) {
            const center = parseRowCenter(row);
            if (!center) continue;
            const razred = String(row.razred || '').trim();
            const norm = normOpis(row.opis);
            if (isDup(center.lat, center.lon, razred, norm)) {
                skipped++;
                continue;
            }
            addToGrid({ ...center, razred, norm });
            toInsert.push(row);
        }

        console.log(`Preskoceno (vec postoje na produkciji): ${skipped}`);
        console.log(`Spremno za aditivni unos na PRODUKCIJU: ${toInsert.length}`);

        if (dryRun || toInsert.length === 0) {
            console.log(dryRun ? 'Dry-run zavrsen.' : 'Nema novih redova za unos.');
            return;
        }

        // 4. Batch INSERT (500 redova po upitu) u jednoj transakciji
        await prodClient.query('BEGIN');
        const BATCH_SIZE = 500;
        let inserted = 0;
        const nowIso = new Date().toISOString();

        for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
            const batch = toInsert.slice(i, i + BATCH_SIZE);
            const values = [];
            const placeholders = [];
            let pIdx = 1;

            for (const r of batch) {
                const rowVals = [
                    String(r.vrsta ?? '1').trim().slice(0, 2),
                    String(r.podvrsta ?? '0').trim().slice(0, 2),
                    String(r.razred ?? '0').trim().slice(0, 2),
                    r.prostorno,
                    r.prostorno2,
                    String(r.tp ?? '1').trim().slice(0, 2),
                    r.vrijeme0 || null,
                    r.vrijeme1 || null,
                    String(r.tv ?? '0').trim().slice(0, 2),
                    String(r.opis || '').slice(0, 255),
                    r.izvor ? String(r.izvor).slice(0, 255) : null,
                    r.dodao || 1,
                    r.dodao_vrijeme || nowIso,
                    '1',
                    r.tacke,
                    r.tacke0
                ];
                placeholders.push(`(${rowVals.map(() => `$${pIdx++}`).join(', ')})`);
                values.push(...rowVals);
            }

            await prodClient.query(`
                INSERT INTO table_3
                (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, stanje, tacke, tacke0)
                VALUES ${placeholders.join(', ')}
            `, values);

            inserted += batch.length;
            if (inserted % 2500 === 0 || inserted === toInsert.length) {
                console.log(`  Uvezeno na produkciju: ${inserted} / ${toInsert.length}...`);
            }
        }

        await prodClient.query(`SELECT setval(pg_get_serial_sequence('table_3', 'id'), COALESCE((SELECT MAX(id) FROM table_3), 1), true)`);
        await prodClient.query('COMMIT');

        const afterSt = await prodClient.query(`SELECT stanje, COUNT(*) AS cnt FROM table_3 GROUP BY stanje`);
        const afterRz = await prodClient.query(`SELECT TRIM(razred) AS r, COUNT(*) AS cnt FROM table_3 GROUP BY TRIM(razred) ORDER BY TRIM(razred)::int`);
        console.log(`\nUSPESNO UVEZENO ${inserted} novih toponima na PRODUKCIJU!`);
        console.log('Stanje na produkciji:', afterSt.rows);
        console.log('Po razredima na produkciji:', afterRz.rows);
    } catch (err) {
        await prodClient.query('ROLLBACK').catch(() => {});
        console.error('Greska pri uvozu na produkciju (rollback):', err);
        process.exit(1);
    } finally {
        prodClient.release();
        await localPool.end();
        await prodPool.end();
    }
}

main();
