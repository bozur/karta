/**
 * Safely appends GeoJSON entries into table_1 ("напади на објекте СПЦ").
 * Never truncates table_1; skips rows whose (opis, vrijeme0::date) already exist.
 *
 * Usage:
 *   node data/import1_napadi_spc.js [path-to-geojson] [--dry-run]
 *
 * Default GeoJSON: data/napadi_spc_dopuna.geojson
 */
const fs = require('fs');
const path = require('path');
const { poolPromise, sql } = require('../db');

function parseArgs(argv) {
    const args = {
        file: path.join(__dirname, 'napadi_spc_dopuna.geojson'),
        dryRun: false
    };
    for (const a of argv.slice(2)) {
        if (a === '--dry-run') args.dryRun = true;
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
    if (!raw) return null;
    const str = String(raw).trim();
    const m = str.match(/^(-)?(\d{1,4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?(?:\s*(п\.?\s*н\.?\s*е\.?|bc|bce))?$/i);
    if (!m) throw new Error(`Неисправан формат датума: "${raw}"`);
    const isBC = Boolean(m[1]) || Boolean(m[8]);
    const y = String(parseInt(m[2], 10)).padStart(4, '0');
    const mo = String(parseInt(m[3], 10)).padStart(2, '0');
    const d = String(parseInt(m[4], 10)).padStart(2, '0');
    const hh = m[5] !== undefined ? String(parseInt(m[5], 10)).padStart(2, '0') : '00';
    const mm = m[6] !== undefined ? String(parseInt(m[6], 10)).padStart(2, '0') : '00';
    const ss = m[7] !== undefined ? String(parseInt(m[7], 10)).padStart(2, '0') : '00';
    const base = `${y}-${mo}-${d} ${hh}:${mm}:${ss}+00`;
    return isBC ? `${base.replace('+00', '')} BC` : base;
}

function resolveOptionIndex(mapByName, rawVal, fieldName, fallback) {
    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') return fallback;
    const s = String(rawVal).trim();
    if (/^\d+$/.test(s)) return s;
    const idx = mapByName.get(s.toLowerCase());
    if (idx === undefined) {
        throw new Error(`Непозната опција за "${fieldName}": "${s}"`);
    }
    return String(idx);
}

async function importNapadiSpc() {
    const args = parseArgs(process.argv);
    const data = JSON.parse(fs.readFileSync(args.file, 'utf8'));
    const features = Array.isArray(data.features) ? data.features : [];

    if (args.dryRun) {
        console.log(`[DRY-RUN] Validating ${features.length} features from ${path.basename(args.file)}...`);
        let invalid = 0;
        for (let i = 0; i < features.length; i++) {
            const f = features[i];
            const p = f.properties || {};
            try {
                if (!f.geometry || f.geometry.type !== 'Point' || !Array.isArray(f.geometry.coordinates) || f.geometry.coordinates.length < 2) {
                    throw new Error('Очекује се Point геометрија');
                }
                const [lng, lat] = f.geometry.coordinates;
                if (!Number.isFinite(lng) || !Number.isFinite(lat) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
                    throw new Error(`Неисправне координате [${lng}, ${lat}]`);
                }
                const v0 = normalizeTimestamp(p.vrijeme0 || p.od, false);
                const v1 = normalizeTimestamp(p.vrijeme1 || p.do || p.vrijeme0 || p.od, true);
                if (!v0 || !v1) throw new Error('Недостаје датум (vrijeme0)');
                if (!p.opis || !String(p.opis).trim()) throw new Error('Недостаје opis');
                if (i < 5) {
                    console.log(`  #${i + 1}: ${smartTrim(p.opis, 75)} | r=${p.razred} v=${p.vrsta} p=${p.podvrsta} | tp=${p.tp} tv=${p.tv} | ${v0}`);
                }
            } catch (err) {
                console.error(`  [ERROR] Feature #${i + 1} (${p.opis || 'bez opisa'}): ${err.message}`);
                invalid++;
            }
        }
        console.log(`[DRY-RUN] Done. Total=${features.length}, Invalid=${invalid}`);
        process.exit(invalid > 0 ? 1 : 0);
    }

    try {
        const pool = await poolPromise;

        const uRes = await new sql.Request().query(
            "SELECT id, korisnik FROM korisnik WHERE LOWER(korisnik) IN ('hajduk', 'хајдук') ORDER BY id LIMIT 1"
        );
        const hajdukId = uRes.recordset.length > 0 ? uRes.recordset[0].id : 1;

        const optRes = await new sql.Request().query(
            `SELECT tip, redosled, vrednost FROM teme_opcije WHERE tema_id = 1 ORDER BY tip, redosled`
        );
        const maps = { razred: new Map(), vrsta: new Map(), podvrsta: new Map() };
        optRes.recordset.forEach(r => {
            if (maps[r.tip]) maps[r.tip].set(String(r.vrednost).trim().toLowerCase(), r.redosled);
        });

        // Detect whether table_1 has optional bbox/broj columns
        const colRes = await new sql.Request().query(
            `SELECT column_name FROM information_schema.columns WHERE table_name = 'table_1'`
        );
        const colSet = new Set(colRes.recordset.map(r => r.column_name));
        const hasBbox = colSet.has('min_lat') && colSet.has('max_lat') && colSet.has('min_lng') && colSet.has('max_lng');
        const hasBroj = colSet.has('broj');

        // Load existing (opis, date) keys for idempotent append
        const existingRes = await new sql.Request().query(
            `SELECT opis, to_char(vrijeme0 AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d FROM "table_1"`
        );
        const existingKeys = new Set(
            existingRes.recordset.map(r => `${String(r.opis || '').trim().toLowerCase()}|${r.d || ''}`)
        );

        console.log(`Existing rows in table_1: ${existingKeys.size}. Processing ${features.length} features (dodao=${hajdukId})...`);

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        const nowIso = new Date().toISOString();
        let inserted = 0;
        let skipped = 0;

        for (let i = 0; i < features.length; i++) {
            const feature = features[i];
            const props = feature.properties || {};
            const geom = feature.geometry;
            if (!geom || geom.type !== 'Point') continue;

            const coords = geom.coordinates;
            const opis = smartTrim(props.opis || '', 255);
            const v0 = normalizeTimestamp(props.vrijeme0 || props.od, false);
            const v1 = normalizeTimestamp(props.vrijeme1 || props.do || props.vrijeme0 || props.od, true);
            const datePart = v0.slice(0, 10);
            const dupKey = `${opis.toLowerCase()}|${datePart}`;

            if (existingKeys.has(dupKey)) {
                skipped++;
                continue;
            }

            const wkt = `POINT (${coords[0]} ${coords[1]})`;
            const ptsForJson = [{ x: coords[0], y: coords[1], z: null, m: null }];
            const tp = (props.tp === '0' || props.tp === '1') ? props.tp : '0';
            const tv = (props.tv === '0' || props.tv === '1') ? props.tv : '0';

            const razred = resolveOptionIndex(maps.razred, props.razred, 'razred', '0');
            const vrsta = resolveOptionIndex(maps.vrsta, props.vrsta, 'vrsta', '0');
            const podvrsta = resolveOptionIndex(maps.podvrsta, props.podvrsta, 'podvrsta', '0');

            const prostornoJson = {
                srid: 4326,
                version: 1,
                points: ptsForJson,
                figures: [{ attribute: 1, pointOffset: 0 }],
                shapes: [{ parentOffset: -1, figureOffset: 0, type: 1 }],
                segments: []
            };

            const request = new sql.Request(transaction);
            request.input('vrsta', sql.NVarChar, String(vrsta).slice(0, 2));
            request.input('podvrsta', sql.NVarChar, String(podvrsta).slice(0, 2));
            request.input('razred', sql.NVarChar, String(razred).slice(0, 2));
            request.input('prostorno', sql.Text, JSON.stringify(prostornoJson));
            request.input('prostorno2', sql.Text, wkt);
            request.input('tp', sql.NVarChar, tp);
            request.input('vrijeme0', sql.NVarChar, v0);
            request.input('vrijeme1', sql.NVarChar, v1);
            request.input('tv', sql.NVarChar, tv);
            request.input('opis', sql.NVarChar, opis);
            request.input('izvor', sql.NVarChar, props.izvor ? smartTrim(props.izvor, 255) : null);
            request.input('dodao', sql.Int, hajdukId);
            request.input('dodao_vrijeme', sql.DateTime2, nowIso);
            request.input('odobrio', sql.Int, hajdukId);
            request.input('odobrio_vrijeme', sql.DateTime2, nowIso);
            request.input('stanje', sql.NVarChar, '1');
            request.input('tacke', sql.NVarChar, JSON.stringify(coords));
            request.input('tacke0', sql.NVarChar, 'Point');

            let extraCols = '';
            let extraVals = '';
            if (hasBbox) {
                request.input('min_lat', sql.Float, coords[1]);
                request.input('max_lat', sql.Float, coords[1]);
                request.input('min_lng', sql.Float, coords[0]);
                request.input('max_lng', sql.Float, coords[0]);
                extraCols += ', min_lat, max_lat, min_lng, max_lng';
                extraVals += ', @min_lat, @max_lat, @min_lng, @max_lng';
            }
            if (hasBroj) {
                request.input('broj', sql.Int, 1);
                extraCols += ', broj';
                extraVals += ', @broj';
            }

            await request.query(`
                INSERT INTO "table_1"
                (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme, stanje, tacke, tacke0${extraCols})
                VALUES
                (@vrsta, @podvrsta, @razred, @prostorno, @prostorno2, @tp, @vrijeme0::timestamptz, @vrijeme1::timestamptz, @tv, @opis, @izvor, @dodao, @dodao_vrijeme, @odobrio, @odobrio_vrijeme, @stanje, @tacke, @tacke0${extraVals})
            `);
            existingKeys.add(dupKey);
            inserted++;
        }

        await transaction.commit();
        console.log(`table_1 import completed: ${inserted} inserted, ${skipped} skipped (already present).`);
        process.exit(0);
    } catch (err) {
        console.error('Error importing table_1:', err);
        process.exit(1);
    }
}

importNapadiSpc();
