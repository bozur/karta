/**
 * Import GeoJSON historical borders (e.g. exported from QGIS with Avoid Overlap)
 * into table_6 ("границе").
 *
 * Usage:
 *   node data/import6_granice.js <path-to-geojson> [--dry-run] [--replace-range=YYYY-MM-DD,YYYY-MM-DD] [--replace-all] [--user-id=1] [--stanje=1]
 *
 * Example:
 *   node data/import6_granice.js data/granice_1331_1355_hires.geojson --dry-run
 *   node data/import6_granice.js data/granice_1331_1355_hires.geojson --replace-range=1331-01-01,1355-12-31
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool, computeBboxFromCoords } = require('../db');

function parseArgs(argv) {
    const args = { file: null, dryRun: false, replaceAll: false, replaceRange: null, replaceSource: null, userId: 1, stanje: '1' };
    for (const a of argv.slice(2)) {
        if (a === '--dry-run') args.dryRun = true;
        else if (a === '--replace-all') args.replaceAll = true;
        else if (a.startsWith('--replace-source=')) args.replaceSource = a.slice('--replace-source='.length).trim();
        else if (a.startsWith('--replace-range=')) {
            const parts = a.slice('--replace-range='.length).split(',').map(s => s.trim());
            if (parts.length === 2 && parts[0] && parts[1]) {
                args.replaceRange = [parts[0], parts[1]];
            }
        }
        else if (a.startsWith('--user-id=')) args.userId = parseInt(a.split('=')[1], 10) || 1;
        else if (a.startsWith('--stanje=')) args.stanje = a.split('=')[1] === '0' ? '0' : '1';
        else if (!args.file) args.file = a;
    }
    return args;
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
    const hh = m[5] !== undefined ? String(parseInt(m[5], 10)).padStart(2, '0') : (isEnd ? '23' : '00');
    const mm = m[6] !== undefined ? String(parseInt(m[6], 10)).padStart(2, '0') : (isEnd ? '59' : '00');
    const ss = m[7] !== undefined ? String(parseInt(m[7], 10)).padStart(2, '0') : (isEnd ? '59' : '00');
    const base = `${y}-${mo}-${d} ${hh}:${mm}:${ss}`;
    return isBC ? `${base} BC` : base;
}

function closeRing(ring) {
    if (!Array.isArray(ring) || ring.length < 3) return ring;
    const f = ring[0], l = ring[ring.length - 1];
    if (f[0] !== l[0] || f[1] !== l[1]) return ring.concat([[f[0], f[1]]]);
    return ring;
}

function normalizeGeometry(geom) {
    if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) {
        throw new Error(`Неподржан тип геометрије: ${geom ? geom.type : 'null'} (очекује се Polygon или MultiPolygon)`);
    }
    if (geom.type === 'Polygon') {
        return { type: 'Polygon', coordinates: geom.coordinates.map(closeRing) };
    }
    return { type: 'MultiPolygon', coordinates: geom.coordinates.map(poly => poly.map(closeRing)) };
}

function resolveOptionIndex(mapByName, rawVal, fieldName) {
    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') return null;
    const s = String(rawVal).trim();
    if (/^\d+$/.test(s)) return s;
    const idx = mapByName.get(s.toLowerCase());
    if (idx === undefined) {
        throw new Error(`Непозната опција за "${fieldName}": "${s}" (није пронађена у teme_opcije за тему 6)`);
    }
    return String(idx);
}

async function main() {
    const args = parseArgs(process.argv);
    if (!args.file) {
        console.error('Употреба: node data/import6_granice.js <путања-до-geojson> [--dry-run] [--user-id=1] [--stanje=1]');
        process.exit(1);
    }

    const fullPath = path.resolve(args.file);
    const geojson = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const features = Array.isArray(geojson.features) ? geojson.features : [];
    if (features.length === 0) {
        console.log('GeoJSON не садржи ставке.');
        process.exit(0);
    }

    const client = await pool.connect();
    try {
        const optRes = await client.query(
            `SELECT tip, redosled, vrednost FROM teme_opcije WHERE tema_id = 6 ORDER BY tip, redosled`
        );
        const maps = { razred: new Map(), vrsta: new Map(), podvrsta: new Map() };
        optRes.rows.forEach(r => {
            if (maps[r.tip]) maps[r.tip].set(String(r.vrednost).trim().toLowerCase(), r.redosled);
        });

        console.log(`Учитано ${features.length} граница из ${path.basename(fullPath)} (dryRun=${args.dryRun})`);
        if (!args.dryRun) {
            await client.query('BEGIN');
            if (args.replaceAll) {
                const delRes = await client.query('DELETE FROM table_6');
                console.log(`  ↺ Обрисано претходних редова из table_6 (--replace-all): ${delRes.rowCount}`);
            } else if (args.replaceSource) {
                const delRes = await client.query(
                    'DELETE FROM table_6 WHERE izvor LIKE $1',
                    [`%${args.replaceSource}%`]
                );
                console.log(`  ↺ Обрисано претходних редова за извор "${args.replaceSource}": ${delRes.rowCount}`);
            } else if (args.replaceRange) {
                const fromTs = normalizeTimestamp(args.replaceRange[0], false);
                const toTs = normalizeTimestamp(args.replaceRange[1], true);
                const delRes = await client.query(
                    `DELETE FROM table_6 WHERE vrijeme0 >= $1 AND vrijeme1 <= $2 AND (izvor IS NULL OR izvor NOT LIKE '%Светски историјски атлас%')`,
                    [fromTs, toTs]
                );
                console.log(`  ↺ Обрисано претходних редова у опсегу ${args.replaceRange[0]} .. ${args.replaceRange[1]}: ${delRes.rowCount}`);
            }
        }

        let inserted = 0;
        for (let i = 0; i < features.length; i++) {
            const f = features[i];
            const p = f.properties || {};
            const geom = normalizeGeometry(f.geometry);
            const razred = resolveOptionIndex(maps.razred, p.razred, 'razred');
            const vrsta = resolveOptionIndex(maps.vrsta, p.vrsta, 'vrsta');
            const podvrsta = resolveOptionIndex(maps.podvrsta, p.podvrsta, 'podvrsta');
            const v0 = normalizeTimestamp(p.vrijeme0 || p.od, false);
            const v1 = normalizeTimestamp(p.vrijeme1 || p.do, true);
            if (!v0 || !v1) {
                throw new Error(`Ставка #${i + 1} ("${p.opis || ''}") мора имати вријеме0 и вријеме1.`);
            }

            const bbox = computeBboxFromCoords(geom.coordinates);
            const opis = String(p.opis || '').slice(0, 255);
            const izvor = String(p.izvor || '').slice(0, 255);
            const zapis = p.zapis ? parseInt(p.zapis, 10) : null;

            if (args.dryRun) {
                console.log(`  [DRY] #${i + 1}: ${opis} | r=${razred} v=${vrsta} p=${podvrsta} | ${v0} .. ${v1} | ${geom.type}`);
            } else {
                await client.query(
                    `INSERT INTO table_6 (
                        vrsta, podvrsta, razred, tp, tv, vrijeme0, vrijeme1,
                        opis, izvor, dodao, dodao_vrijeme, tacke, tacke0,
                        zapis, stanje, min_lat, max_lat, min_lng, max_lng
                    ) VALUES (
                        $1, $2, $3, '1', '1', $4, $5,
                        $6, $7, $8, NOW(), $9, $10,
                        $11, $12, $13, $14, $15, $16
                    )`,
                    [
                        vrsta, podvrsta, razred, v0, v1,
                        opis, izvor, args.userId, JSON.stringify(geom.coordinates), geom.type,
                        zapis, args.stanje,
                        bbox ? bbox.min_lat : null,
                        bbox ? bbox.max_lat : null,
                        bbox ? bbox.min_lng : null,
                        bbox ? bbox.max_lng : null
                    ]
                );
                inserted++;
            }
        }

        if (!args.dryRun) {
            await client.query('COMMIT');
            console.log(`✓ Успјешно унесено ${inserted} граница у table_6.`);
        } else {
            console.log(`✓ Dry-run прошао без грешака (${features.length} валидних граница).`);
        }
    } catch (err) {
        if (!args.dryRun) {
            try { await client.query('ROLLBACK'); } catch (_) { }
        }
        console.error('Грешка при увозу:', err.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
}

main();
