/**
 * import7_balkan_prod.js
 * Bezbedan, brz (batch) aditivni uvoz tvrdjava iz data/tvrdjave_balkan.geojson
 * u PRODUKCIONU PostgreSQL tabelu "table_7".
 *
 * - Koristi env promenljivu PROD_DATABASE_URL (sa SSL).
 * - NE brise i NE menja postojece unose na produkciji!
 * - Proverava postojece koordinate u table_7 (radijus 250m) -> 100% idempotentno.
 * - Upisuje sa stanje = '1' u jednoj transakciji (batch po 200 redova, ~3 sekunde).
 *
 * Upotreba (PowerShell):
 *   $env:PROD_DATABASE_URL="postgresql://..."
 *   node data/import7_balkan_prod.js --dry-run
 *   node data/import7_balkan_prod.js
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const PROD_URL = process.env.PROD_DATABASE_URL;
if (!PROD_URL) {
    console.error('Nedostaje PROD_DATABASE_URL env promenljiva!');
    console.error('Primer: $env:PROD_DATABASE_URL="postgresql://..." ; node data/import7_balkan_prod.js');
    process.exit(1);
}

function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parsePointFromRow(row) {
    if (row.prostorno2) {
        const m = String(row.prostorno2).match(/POINT\s*\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s*\)/i);
        if (m) return { lon: parseFloat(m[1]), lat: parseFloat(m[2]) };
    }
    if (row.tacke) {
        try {
            const arr = JSON.parse(row.tacke);
            if (Array.isArray(arr) && arr.length >= 2 && typeof arr[0] === 'number') {
                return { lon: arr[0], lat: arr[1] };
            }
        } catch {}
    }
    return null;
}

async function main() {
    const dryRun = process.argv.includes('--dry-run');
    const customFile = process.argv.find(a => a.endsWith('.geojson'));
    const geojsonPath = customFile ? path.resolve(customFile) : path.join(__dirname, 'tvrdjave_balkan.geojson');

    if (!fs.existsSync(geojsonPath)) {
        console.error(`Fajl nije pronadjen: ${geojsonPath}`);
        process.exit(1);
    }

    const data = JSON.parse(fs.readFileSync(geojsonPath, 'utf8'));
    const features = data.features || [];
    console.log(`Ucitano ${features.length} tvrdjava iz ${geojsonPath}`);
    if (dryRun) console.log('--- DRY RUN REZIM (nista nece biti upisano na produkciju) ---');

    console.log('Povezivanje sa PRODUKCIONOM PostgreSQL bazom...');
    const pool = new Pool({
        connectionString: PROD_URL,
        ssl: { rejectUnauthorized: false }
    });
    const client = await pool.connect();

    try {
        // 1. Provera postojecih redova na produkciji
        const existingRes = await client.query('SELECT id, prostorno2, tacke, stanje FROM table_7');
        const existingPoints = [];
        for (const row of existingRes.rows) {
            const pt = parsePointFromRow(row);
            if (pt) existingPoints.push(pt);
        }
        console.log(`Trenutno na produkciji u table_7: ${existingRes.rows.length} redova (${existingPoints.length} sa koordinatama).`);

        // 2. Filtriraj samo nove tacke (>250m od postojecih na produkciji)
        const toInsert = [];
        let skippedExisting = 0;

        for (const feature of features) {
            if (feature.geometry?.type !== 'Point' || !Array.isArray(feature.geometry.coordinates)) continue;
            const [lon, lat] = feature.geometry.coordinates;
            if (existingPoints.some(p => distanceMeters(p.lat, p.lon, lat, lon) < 250)) {
                skippedExisting++;
                continue;
            }
            toInsert.push(feature);
        }

        console.log(`Preskoceno jer vec postoje na produkciji (<250m): ${skippedExisting}`);
        console.log(`Spremno za dodavanje na produkciju: ${toInsert.length}`);

        if (dryRun || toInsert.length === 0) {
            console.log(dryRun ? 'Dry-run zavrsen.' : 'Nema novih redova za unos.');
            return;
        }

        // 3. Batch INSERT u jednoj transakciji (200 redova po upitu)
        await client.query('BEGIN');
        const nowIso = new Date().toISOString();
        const BATCH_SIZE = 200;
        let inserted = 0;

        for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
            const batch = toInsert.slice(i, i + BATCH_SIZE);
            const values = [];
            const placeholders = [];
            let pIdx = 1;

            for (const feature of batch) {
                const props = feature.properties || {};
                const geom = feature.geometry;
                const coords = geom.coordinates;
                const wkt = `POINT (${coords[0]} ${coords[1]})`;
                const prostornoJson = JSON.stringify({
                    srid: 4326,
                    version: 1,
                    points: [{ x: coords[0], y: coords[1], z: null, m: null }],
                    figures: [{ attribute: 1, pointOffset: 0 }],
                    shapes: [{ parentOffset: -1, figureOffset: 0, type: 1 }],
                    segments: []
                });

                const rowVals = [
                    (props.vrsta || '0').toString().substring(0, 2),
                    (props.podvrsta || '0').toString().substring(0, 2),
                    (props.razred || '2').toString().substring(0, 2),
                    prostornoJson,
                    wkt,
                    (props.tp || '1').toString().substring(0, 2),
                    props.vrijeme0 || null,
                    props.vrijeme1 || props.vrijeme0 || null,
                    (props.tv || '0').toString().substring(0, 2),
                    (props.opis || '').toString().substring(0, 255),
                    (props.izvor || null)?.toString().substring(0, 255) || null,
                    props.dodao || 1,
                    nowIso,
                    '1', // stanje = '1' (odobreno i vidljivo na karti)
                    JSON.stringify(coords),
                    geom.type
                ];

                const rowPlaceholders = rowVals.map(() => `$${pIdx++}`);
                placeholders.push(`(${rowPlaceholders.join(', ')})`);
                values.push(...rowVals);
            }

            await client.query(`
                INSERT INTO table_7
                (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, stanje, tacke, tacke0)
                VALUES ${placeholders.join(', ')}
            `, values);

            inserted += batch.length;
            console.log(`  Uvezeno ${inserted} / ${toInsert.length}...`);
        }

        // Sinhronizuj sekvencu za id
        await client.query(`SELECT setval(pg_get_serial_sequence('table_7', 'id'), COALESCE((SELECT MAX(id) FROM table_7), 1), true)`);

        await client.query('COMMIT');

        const afterRes = await client.query(`SELECT stanje, COUNT(*) AS cnt FROM table_7 GROUP BY stanje`);
        console.log(`\nUSPESNO UVEZENO ${inserted} novih tvrdjava na PRODUKCIJU!`);
        console.log('Stanje tabele table_7 na produkciji:', afterRes.rows);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Greska pri uvozu na produkciju (rollback izvrsen):', err);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

main();
