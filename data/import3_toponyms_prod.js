/**
 * import3_toponyms_prod.js
 * Bezbedan, brz (batch) aditivni uvoz toponima iz GeoJSON fajlova u PRODUKCIONU tabelu "table_3".
 *
 * - Koristi env promenljivu PROD_DATABASE_URL (sa SSL).
 * - Podrzava Point, LineString i Polygon.
 * - NE brise i NE menja postojece unose na produkciji!
 * - 100% idempotentno: proverava postojece unose (<500m isti razred ili <2000m isti normalizovani opis).
 * - Upisuje sa stanje = '1' u jednoj transakciji (batch po 200 redova).
 *
 * Upotreba (PowerShell):
 *   $env:PROD_DATABASE_URL="postgresql://..."
 *   node data/import3_toponyms_prod.js data/toponimi_ME.geojson --dry-run
 *   node data/import3_toponyms_prod.js data/toponimi_ME.geojson data/toponimi_BG.geojson
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const PROD_URL = process.env.PROD_DATABASE_URL;
if (!PROD_URL) {
    console.error('Nedostaje PROD_DATABASE_URL env promenljiva!');
    process.exit(1);
}

function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normOpis(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function centroidOfGeom(type, coords) {
    if (type === 'Point' && Array.isArray(coords) && coords.length >= 2) return { lon: coords[0], lat: coords[1] };
    if (type === 'LineString' && Array.isArray(coords) && coords.length) {
        const mid = coords[Math.floor(coords.length / 2)];
        return { lon: mid[0], lat: mid[1] };
    }
    if (type === 'Polygon' && Array.isArray(coords) && coords[0]?.length) {
        let sl = 0, sa = 0;
        for (const p of coords[0]) { sl += p[0]; sa += p[1]; }
        return { lon: sl / coords[0].length, lat: sa / coords[0].length };
    }
    return null;
}

function parseRowCenter(row) {
    if (row.tacke && row.tacke0) {
        try { return centroidOfGeom(row.tacke0, JSON.parse(row.tacke)); } catch {}
    }
    if (row.prostorno2) {
        const m = String(row.prostorno2).match(/POINT\s*\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s*\)/i);
        if (m) return { lon: parseFloat(m[1]), lat: parseFloat(m[2]) };
    }
    return null;
}

function buildGeomFields(geom) {
    const type = geom.type;
    const coords = geom.coordinates;
    let wkt = null, tp = '1', ptsForJson = [], shapeType = 1;

    if (type === 'Point') {
        tp = '1'; shapeType = 1;
        wkt = `POINT (${coords[0]} ${coords[1]})`;
        ptsForJson = [{ x: coords[0], y: coords[1], z: null, m: null }];
    } else if (type === 'LineString') {
        tp = '2'; shapeType = 2;
        wkt = `LINESTRING (${coords.map(c => `${c[0]} ${c[1]}`).join(', ')})`;
        ptsForJson = coords.map(c => ({ x: c[0], y: c[1], z: null, m: null }));
    } else if (type === 'Polygon') {
        tp = '3'; shapeType = 3;
        const wktRings = coords.map(r => {
            const ring = [...r];
            const first = ring[0], last = ring[ring.length - 1];
            if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
            return `(${ring.map(c => `${c[0]} ${c[1]}`).join(', ')})`;
        });
        wkt = `POLYGON (${wktRings.join(', ')})`;
        ptsForJson = coords[0].map(c => ({ x: c[0], y: c[1], z: null, m: null }));
    } else {
        return null;
    }

    const prostornoJson = JSON.stringify({
        srid: 4326,
        version: 1,
        points: ptsForJson,
        figures: [{ attribute: 1, pointOffset: 0 }],
        shapes: [{ parentOffset: -1, figureOffset: 0, type: shapeType }],
        segments: []
    });

    return { tp, wkt, prostornoJson, tacke: JSON.stringify(coords), tacke0: type };
}

async function main() {
    const args = process.argv.slice(2);
    const dryRun = args.includes('--dry-run');
    const files = args.filter(a => !a.startsWith('--'));
    if (files.length === 0) {
        console.error('Upotreba: node data/import3_toponyms_prod.js data/toponimi_ME.geojson [--dry-run]');
        process.exit(1);
    }

    const allFeatures = [];
    for (const f of files) {
        const p = path.resolve(f);
        if (!fs.existsSync(p)) {
            console.error(`Fajl nije pronadjen: ${p}`);
            process.exit(1);
        }
        const geo = JSON.parse(fs.readFileSync(p, 'utf8'));
        allFeatures.push(...(geo.features || []));
    }
    console.log(`Ucitano ${allFeatures.length} toponima iz ${files.length} fajl(ova).`);
    if (dryRun) console.log('--- DRY RUN REZIM (nista nece biti upisano na produkciju) ---');

    const pool = new Pool({ connectionString: PROD_URL, ssl: { rejectUnauthorized: false } });
    const client = await pool.connect();

    try {
        const existingRes = await client.query('SELECT id, razred, opis, prostorno2, tacke, tacke0 FROM table_3');
        const existing = [];
        for (const r of existingRes.rows) {
            const c = parseRowCenter(r);
            if (c) existing.push({ ...c, razred: String(r.razred), norm: normOpis(r.opis) });
        }
        console.log(`Trenutno na produkciji u table_3: ${existingRes.rows.length} redova.`);

        const toInsert = [];
        let skipped = 0;

        for (const feat of allFeatures) {
            if (!feat.geometry) continue;
            const center = centroidOfGeom(feat.geometry.type, feat.geometry.coordinates);
            if (!center) continue;
            const props = feat.properties || {};
            const razred = String(props.razred ?? '0').slice(0, 2);
            const norm = normOpis(props.opis);

            const dup = existing.some(e =>
                (distanceMeters(e.lat, e.lon, center.lat, center.lon) < 500 && e.razred === razred) ||
                (distanceMeters(e.lat, e.lon, center.lat, center.lon) < 2000 && e.norm && e.norm === norm)
            );
            if (dup) {
                skipped++;
                continue;
            }
            existing.push({ ...center, razred, norm });
            toInsert.push(feat);
        }

        console.log(`Preskoceno (vec postoje na produkciji): ${skipped}`);
        console.log(`Spremno za aditivni unos na PRODUKCIJU: ${toInsert.length}`);

        if (dryRun || toInsert.length === 0) {
            console.log(dryRun ? 'Dry-run zavrsen.' : 'Nema novih redova.');
            return;
        }

        await client.query('BEGIN');
        const nowIso = new Date().toISOString();
        const BATCH_SIZE = 200;
        let inserted = 0;

        for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
            const batch = toInsert.slice(i, i + BATCH_SIZE);
            const values = [];
            const placeholders = [];
            let pIdx = 1;

            for (const feat of batch) {
                const props = feat.properties || {};
                const gf = buildGeomFields(feat.geometry);
                if (!gf) continue;

                const rowVals = [
                    String(props.vrsta ?? '1').slice(0, 2),
                    String(props.podvrsta ?? '0').slice(0, 2),
                    String(props.razred ?? '0').slice(0, 2),
                    gf.prostornoJson,
                    gf.wkt,
                    gf.tp,
                    null,
                    null,
                    '0',
                    String(props.opis || '').slice(0, 255),
                    props.izvor ? String(props.izvor).slice(0, 255) : null,
                    props.dodao || 1,
                    nowIso,
                    '1',
                    gf.tacke,
                    gf.tacke0
                ];
                placeholders.push(`(${rowVals.map(() => `$${pIdx++}`).join(', ')})`);
                values.push(...rowVals);
            }

            if (placeholders.length) {
                await client.query(`
                    INSERT INTO table_3
                    (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, stanje, tacke, tacke0)
                    VALUES ${placeholders.join(', ')}
                `, values);
                inserted += placeholders.length;
                console.log(`  Uvezeno ${inserted} / ${toInsert.length}...`);
            }
        }

        await client.query(`SELECT setval(pg_get_serial_sequence('table_3', 'id'), COALESCE((SELECT MAX(id) FROM table_3), 1), true)`);
        await client.query('COMMIT');

        const afterRes = await client.query(`SELECT stanje, COUNT(*) AS cnt FROM table_3 GROUP BY stanje`);
        console.log(`\nUSPESNO UVEZENO ${inserted} novih toponima na PRODUKCIJU!`);
        console.log('Stanje tabele table_3 na produkciji:', afterRes.rows);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Greska pri uvozu na produkciju (rollback):', err);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

main();
