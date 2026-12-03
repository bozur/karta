/**
 * import3_toponyms.js
 * Bezbedan aditivni uvoz toponima iz GeoJSON (ili Excel) fajla u LOKALNU PostgreSQL tabelu "table_3".
 *
 * - Podrzava Point, LineString i Polygon.
 * - NE brise i NE menja postojece unose u table_3!
 * - Deduplikacija u odnosu na postojece unose (<500m isti razred, ili <2000m isti normalizovani opis).
 * - Upisuje sa stanje = '1' u jednoj transakciji (batch po 200 redova).
 *
 * Upotreba:
 *   node data/import3_toponyms.js data/toponimi_ME.geojson --dry-run
 *   node data/import3_toponyms.js data/toponimi_ME.geojson data/toponimi_BG.geojson
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const DB_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/map';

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
    if (type === 'Point' && Array.isArray(coords) && coords.length >= 2) {
        return { lon: coords[0], lat: coords[1] };
    }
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
        try {
            const parsed = JSON.parse(row.tacke);
            return centroidOfGeom(row.tacke0, parsed);
        } catch {}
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
    let wkt = null;
    let tp = '1';
    let ptsForJson = [];
    let shapeType = 1;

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
        console.error('Upotreba: node data/import3_toponyms.js data/toponimi_ME.geojson [jos_fajlova...] [--dry-run]');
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
    if (dryRun) console.log('--- DRY RUN REZIM (nista nece biti upisano) ---');

    const pool = new Pool({ connectionString: DB_URL, ssl: false });
    const client = await pool.connect();

    try {
        const existingRes = await client.query('SELECT id, razred, opis, prostorno2, tacke, tacke0 FROM table_3');
        const existing = [];
        for (const r of existingRes.rows) {
            const c = parseRowCenter(r);
            if (c) existing.push({ ...c, razred: String(r.razred), norm: normOpis(r.opis) });
        }
        console.log(`Trenutno u lokalnoj table_3: ${existingRes.rows.length} redova.`);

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

        console.log(`Preskoceno (duplikati): ${skipped}`);
        console.log(`Spremno za aditivni unos u lokalnu table_3: ${toInsert.length}`);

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
        console.log(`\nUSPESNO UVEZENO ${inserted} novih toponima u LOKALNU table_3!`);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Greska pri uvozu (rollback):', err);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

main();
