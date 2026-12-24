const fs = require('fs');
const path = require('path');
const { poolPromise, sql } = require('../db');

function smartTrim(text, maxLen) {
    const s = (text || '').replace(/\s+/g, ' ').trim();
    if (s.length <= maxLen) return s;
    const cut = s.slice(0, maxLen - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '') + '…';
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

async function importPrirodneZnamenitosti() {
    try {
        await poolPromise;

        const uRes = await new sql.Request().query(
            "SELECT id, korisnik FROM korisnik WHERE LOWER(korisnik) IN ('hajduk', 'хајдук') ORDER BY id LIMIT 1"
        );
        const hajdukId = uRes.recordset.length > 0 ? uRes.recordset[0].id : 1;
        console.log(`Using user id=${hajdukId}`);

        const geojsonPath = path.join(__dirname, 'prirodne_znamenitosti.geojson');
        const data = JSON.parse(fs.readFileSync(geojsonPath, 'utf8'));
        console.log(`Importing ${data.features.length} features into "table_13"...`);

        const nowIso = new Date().toISOString();
        let inserted = 0;

        for (const feature of data.features) {
            const props = feature.properties || {};
            const geom = feature.geometry;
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
                continue;
            }

            const bbox = computeBbox(coords);
            const prostornoJson = {
                srid: 4326,
                version: 1,
                points: ptsForJson,
                figures: [{ attribute: 1, pointOffset: 0 }],
                shapes: [{ parentOffset: -1, figureOffset: 0, type: shapeType }],
                segments: []
            };

            const request = new sql.Request();
            request.input('vrsta', sql.NVarChar, String(props.vrsta ?? '4').slice(0, 2));
            request.input('podvrsta', sql.NVarChar, String(props.podvrsta ?? '3').slice(0, 2));
            request.input('razred', sql.NVarChar, String(props.razred ?? '0').slice(0, 2));
            request.input('prostorno', sql.Text, JSON.stringify(prostornoJson));
            request.input('prostorno2', sql.Text, wkt);
            request.input('tp', sql.NVarChar, tp);
            request.input('vrijeme0', sql.DateTime2, null);
            request.input('vrijeme1', sql.DateTime2, null);
            request.input('tv', sql.NVarChar, '0');
            request.input('opis', sql.NVarChar, smartTrim(props.opis || '', 255));
            request.input('izvor', sql.NVarChar, props.izvor ? String(props.izvor).slice(0, 255) : null);
            request.input('dodao', sql.Int, hajdukId);
            request.input('dodao_vrijeme', sql.DateTime2, nowIso);
            request.input('odobrio', sql.Int, hajdukId);
            request.input('odobrio_vrijeme', sql.DateTime2, nowIso);
            request.input('stanje', sql.NVarChar, '1');
            request.input('tacke', sql.NVarChar, JSON.stringify(coords));
            request.input('tacke0', sql.NVarChar, type);
            request.input('min_lat', sql.Float, bbox.minLat);
            request.input('max_lat', sql.Float, bbox.maxLat);
            request.input('min_lng', sql.Float, bbox.minLng);
            request.input('max_lng', sql.Float, bbox.maxLng);

            await request.query(`
                INSERT INTO "table_13"
                (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme, stanje, tacke, tacke0, min_lat, max_lat, min_lng, max_lng)
                VALUES
                (@vrsta, @podvrsta, @razred, @prostorno, @prostorno2, @tp, @vrijeme0, @vrijeme1, @tv, @opis, @izvor, @dodao, @dodao_vrijeme, @odobrio, @odobrio_vrijeme, @stanje, @tacke, @tacke0, @min_lat, @max_lat, @min_lng, @max_lng)
            `);
            inserted++;
        }

        console.log(`table_13 import completed: ${inserted} rows inserted (dodao=${hajdukId}).`);
        process.exit(0);
    } catch (err) {
        console.error('Error importing table_13:', err);
        process.exit(1);
    }
}

importPrirodneZnamenitosti();
