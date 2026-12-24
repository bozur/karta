/**
 * Import GeoJSON archaeological discoveries into table_18 ("археолошка открића").
 *
 * Usage:
 *   node data/import18.js [path-to-geojson] [--dry-run] [--replace]
 *
 * Default GeoJSON: data/arheologija.geojson
 */
const fs = require('fs');
const path = require('path');
const { poolPromise, sql } = require('../db');

function parseArgs(argv) {
    const args = {
        file: path.join(__dirname, 'arheologija.geojson'),
        dryRun: false,
        replace: false
    };
    for (const a of argv.slice(2)) {
        if (a === '--dry-run') args.dryRun = true;
        else if (a === '--replace') args.replace = true;
        else if (!a.startsWith('--')) args.file = path.resolve(a);
    }
    return args;
}

function smartTrim(text, maxLen) {
    const s = (text || '').replace(/\s+/g, ' ').trim();
    if (s.length <= maxLen) return s;
    const cut = s.slice(0, maxLen - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '') + '…';
}

function normalizeTimestamp(raw, isEnd) {
    if (raw === null || raw === undefined || String(raw).trim() === '') return null;
    const str = String(raw).trim();
    const m = str.match(/^(-)?(\d{1,4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?(?:\s*(п\.?\s*н\.?\s*е\.?|bc|bce))?$/i);
    if (!m) throw new Error(`Неисправан формат датума: "${raw}"`);
    const isBC = Boolean(m[1]) || Boolean(m[8]);
    const yearNum = parseInt(m[2], 10);
    if (yearNum < 1 || (isBC && yearNum > 4713) || (!isBC && yearNum > 9999)) {
        throw new Error(`Година ван опсега PostgreSQL (4713 п.н.е. – 9999 н.е.): "${raw}"`);
    }
    const y = String(yearNum).padStart(4, '0');
    const mo = String(parseInt(m[3], 10)).padStart(2, '0');
    const d = String(parseInt(m[4], 10)).padStart(2, '0');
    const hh = m[5] !== undefined ? String(parseInt(m[5], 10)).padStart(2, '0') : (isEnd ? '23' : '00');
    const mm = m[6] !== undefined ? String(parseInt(m[6], 10)).padStart(2, '0') : (isEnd ? '59' : '00');
    const ss = m[7] !== undefined ? String(parseInt(m[7], 10)).padStart(2, '0') : (isEnd ? '59' : '00');
    return isBC ? `${y}-${mo}-${d} ${hh}:${mm}:${ss} BC` : `${y}-${mo}-${d} ${hh}:${mm}:${ss}+00`;
}

function computeBbox(coords) {
    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    function walk(c) {
        if (!Array.isArray(c)) return;
        if (typeof c[0] === 'number' && typeof c[1] === 'number') {
            const lng = c[0], lat = c[1];
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
        } else {
            for (const item of c) walk(item);
        }
    }
    walk(coords);
    return { minLat, maxLat, minLng, maxLng };
}

function buildGeometry(geom) {
    const type = geom.type;
    const coords = geom.coordinates;
    if (type === 'Point') {
        return {
            tp: '1',
            shapeType: 1,
            wkt: `POINT (${coords[0]} ${coords[1]})`,
            ptsForJson: [{ x: coords[0], y: coords[1], z: null, m: null }]
        };
    }
    if (type === 'LineString') {
        return {
            tp: '2',
            shapeType: 2,
            wkt: `LINESTRING (${coords.map(c => `${c[0]} ${c[1]}`).join(', ')})`,
            ptsForJson: coords.map(c => ({ x: c[0], y: c[1], z: null, m: null }))
        };
    }
    if (type === 'Polygon') {
        const wktRings = coords.map(r => {
            const ring = [...r];
            const first = ring[0], last = ring[ring.length - 1];
            if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
            return `(${ring.map(c => `${c[0]} ${c[1]}`).join(', ')})`;
        });
        return {
            tp: '3',
            shapeType: 3,
            wkt: `POLYGON (${wktRings.join(', ')})`,
            ptsForJson: coords[0].map(c => ({ x: c[0], y: c[1], z: null, m: null }))
        };
    }
    throw new Error(`Неподржан тип геометрије: "${type}"`);
}

async function importArheologija() {
    const args = parseArgs(process.argv);
    const data = JSON.parse(fs.readFileSync(args.file, 'utf8'));
    const features = Array.isArray(data.features) ? data.features : [];

    if (args.dryRun) {
        console.log(`[DRY-RUN] Validating ${features.length} features from ${path.basename(args.file)}...`);
        let invalid = 0;
        let bcCount = 0;
        let adCount = 0;
        let pre4713Count = 0;
        let zagonetkaCount = 0;
        const razredCounts = {};
        const vrstaCounts = {};
        const podvrstaCounts = {};

        for (let i = 0; i < features.length; i++) {
            const f = features[i];
            const p = f.properties || {};
            try {
                if (!f.geometry) throw new Error('Недостаје geometry');
                buildGeometry(f.geometry);
                const bbox = computeBbox(f.geometry.coordinates);
                if (!Number.isFinite(bbox.minLat) || !Number.isFinite(bbox.minLng)) {
                    throw new Error('Неисправан bbox');
                }
                const r = String(p.razred);
                const v = String(p.vrsta);
                const pv = String(p.podvrsta);
                if (!/^[0-5]$/.test(r)) throw new Error(`Неисправан razred: "${p.razred}"`);
                if (!/^[0-4]$/.test(v)) throw new Error(`Неисправан vrsta: "${p.vrsta}"`);
                if (!/^[0-6]$/.test(pv)) throw new Error(`Неисправан podvrsta: "${p.podvrsta}"`);

                const v0 = normalizeTimestamp(p.vrijeme0 ?? p.od ?? null, false);
                const v1 = normalizeTimestamp(p.vrijeme1 ?? p.do ?? (v0 ? (p.vrijeme0 ?? p.od) : null), true);
                if (v0 && v0.endsWith('BC')) bcCount++;
                else if (v0) adCount++;
                else pre4713Count++;

                const opis = String(p.opis || '').trim();
                if (!opis) throw new Error('Недостаје opis');
                if (opis.length > 255) throw new Error(`opis > 255 (${opis.length}): "${opis.slice(0, 60)}..."`);
                if (/загонетк/i.test(opis)) zagonetkaCount++;

                const izvor = String(p.izvor || '').trim();
                if (!izvor || !/^https?:\/\//i.test(izvor)) throw new Error(`Неисправан izvor: "${izvor}"`);
                if (izvor.length > 255) throw new Error(`izvor > 255 (${izvor.length})`);

                razredCounts[r] = (razredCounts[r] || 0) + 1;
                vrstaCounts[v] = (vrstaCounts[v] || 0) + 1;
                podvrstaCounts[pv] = (podvrstaCounts[pv] || 0) + 1;
            } catch (err) {
                console.error(`  [ERROR] Feature #${i + 1}: ${err.message}`);
                invalid++;
            }
        }
        console.log(`[DRY-RUN] Done. Total=${features.length}, Invalid=${invalid}`);
        console.log(`  Dates: BC=${bcCount}, AD=${adCount}, Pre-4713/NULL=${pre4713Count}`);
        console.log(`  "загонетка" tagged: ${zagonetkaCount}`);
        console.log(`  razred:`, razredCounts);
        console.log(`  vrsta:`, vrstaCounts);
        console.log(`  podvrsta:`, podvrstaCounts);
        process.exit(invalid > 0 ? 1 : 0);
    }

    try {
        const pool = await poolPromise;

        const uRes = await new sql.Request().query(
            "SELECT id, korisnik FROM korisnik WHERE LOWER(korisnik) IN ('hajduk', 'хајдук') ORDER BY id LIMIT 1"
        );
        const hajdukId = uRes.recordset.length > 0 ? uRes.recordset[0].id : 1;

        console.log(`Importing ${features.length} features into "table_18" (dodao=${hajdukId}, replace=${args.replace})...`);

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        if (args.replace) {
            await new sql.Request(transaction).query('TRUNCATE TABLE "table_18" RESTART IDENTITY');
        }

        const nowIso = new Date().toISOString();
        let inserted = 0;

        for (const feature of features) {
            const props = feature.properties || {};
            const geom = feature.geometry;
            const built = buildGeometry(geom);
            const bbox = computeBbox(geom.coordinates);

            const v0 = normalizeTimestamp(props.vrijeme0 ?? props.od ?? null, false);
            const v1 = normalizeTimestamp(props.vrijeme1 ?? props.do ?? (v0 ? (props.vrijeme0 ?? props.od) : null), true);
            const tv = v0 ? ((props.tv === '0' || props.tv === '1') ? props.tv : '1') : '0';

            const prostornoJson = {
                srid: 4326,
                version: 1,
                points: built.ptsForJson,
                figures: [{ attribute: 1, pointOffset: 0 }],
                shapes: [{ parentOffset: -1, figureOffset: 0, type: built.shapeType }],
                segments: []
            };

            const request = new sql.Request(transaction);
            request.input('vrsta', sql.NVarChar, String(props.vrsta ?? '0').slice(0, 2));
            request.input('podvrsta', sql.NVarChar, String(props.podvrsta ?? '0').slice(0, 2));
            request.input('razred', sql.NVarChar, String(props.razred ?? '0').slice(0, 2));
            request.input('prostorno', sql.Text, JSON.stringify(prostornoJson));
            request.input('prostorno2', sql.Text, built.wkt);
            request.input('tp', sql.NVarChar, built.tp);
            request.input('vrijeme0', sql.NVarChar, v0);
            request.input('vrijeme1', sql.NVarChar, v1);
            request.input('tv', sql.NVarChar, tv);
            request.input('opis', sql.NVarChar, smartTrim(props.opis || '', 255));
            request.input('izvor', sql.NVarChar, props.izvor ? smartTrim(props.izvor, 255) : null);
            request.input('dodao', sql.Int, hajdukId);
            request.input('dodao_vrijeme', sql.DateTime2, nowIso);
            request.input('odobrio', sql.Int, hajdukId);
            request.input('odobrio_vrijeme', sql.DateTime2, nowIso);
            request.input('stanje', sql.NVarChar, '1');
            request.input('tacke', sql.NVarChar, JSON.stringify(geom.coordinates));
            request.input('tacke0', sql.NVarChar, geom.type);
            request.input('min_lat', sql.Float, bbox.minLat);
            request.input('max_lat', sql.Float, bbox.maxLat);
            request.input('min_lng', sql.Float, bbox.minLng);
            request.input('max_lng', sql.Float, bbox.maxLng);
            request.input('broj', sql.Int, 1);

            await request.query(`
                INSERT INTO "table_18"
                (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme, stanje, tacke, tacke0, min_lat, max_lat, min_lng, max_lng, broj)
                VALUES
                (@vrsta, @podvrsta, @razred, @prostorno, @prostorno2, @tp, @vrijeme0::timestamptz, @vrijeme1::timestamptz, @tv, @opis, @izvor, @dodao, @dodao_vrijeme, @odobrio, @odobrio_vrijeme, @stanje, @tacke, @tacke0, @min_lat, @max_lat, @min_lng, @max_lng, @broj)
            `);
            inserted++;
        }

        await transaction.commit();
        console.log(`table_18 import completed: ${inserted} rows inserted (dodao=${hajdukId}).`);
        process.exit(0);
    } catch (err) {
        console.error('Error importing table_18:', err);
        process.exit(1);
    }
}

importArheologija();
