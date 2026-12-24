/**
 * Fetches verified OSM polygon footprints for historical camp complexes,
 * fortresses, prisons, barracks, and memorial areas via Overpass API.
 * Supports both OSM ways and multipolygon relations.
 *
 * Output: data/logori_poligoni.json
 * Usage:  node data/fetch_logori_polygons.js
 */
const fs = require('fs');
const path = require('path');

const TARGETS = [
    // Existing table_4 Points to upgrade to Polygon
    { key: 'stara_gradiska', lat: 45.1477, lng: 17.2447, radius: 400, keywords: ['gradiska', 'градишка', 'logor', 'tvrd', 'zatvor', 'kaznion'] },
    { key: 'jastrebarsko', lat: 45.6716, lng: 15.6468, radius: 220, keywords: ['erdody', 'erdödy', 'dvorac', 'kaštel', 'jastrebarsko'] },
    { key: 'kerestinec', lat: 45.7746, lng: 15.8172, radius: 220, keywords: ['kerestinec', 'dvorac', 'erdody', 'erdödy'] },

    // Major camps & complexes
    { key: 'donja_gradina', lat: 45.2665, lng: 16.9240, radius: 700, keywords: ['gradina', 'градина', 'spomen', 'спомен', 'jasenovac'] },
    { key: 'staro_sajmiste', lat: 44.8126, lng: 20.4437, radius: 260, keywords: ['sajmi', 'сајми', 'kula', 'кула', 'logor', 'логор'] },
    { key: 'banjica', lat: 44.7695, lng: 20.4730, radius: 260, keywords: ['banjic', 'бањиц', 'logor', 'логор', 'muzej', 'музеј', 'kasarna', 'касарна'] },
    { key: 'crveni_krst_nis', lat: 43.3292, lng: 21.8891, radius: 260, keywords: ['crveni krst', 'црвени крст', 'logor', 'логор', '12. фебруар'] },
    { key: 'topovske_supe', lat: 44.7897, lng: 20.4664, radius: 200, keywords: ['topovske', 'топовске', 'logor', 'логор'] },
    { key: 'mamula', lat: 42.3955, lng: 18.5582, radius: 250, keywords: ['mamula', 'мамула', 'lastavica', 'ластавица', 'fort'] },
    { key: 'prevlaka', lat: 42.3935, lng: 18.5295, radius: 260, keywords: ['oštro', 'ostro', 'prevlaka', 'fort', 'utvrda', 'tvrđava'] },
    { key: 'goli_otok', lat: 44.8415, lng: 14.8195, radius: 450, keywords: ['goli', 'logor', 'zatvor', 'uprav', 'žica', 'petrova'] },
    { key: 'arad_tvrdjava', lat: 46.1708, lng: 21.3315, radius: 600, keywords: ['cetatea', 'arad', 'fort'] },
    { key: 'petrovaradin_ww1', lat: 45.2528, lng: 19.8630, radius: 500, keywords: ['petrovaradin', 'петроварадин', 'тврђава', 'tvrđava'] },
    { key: 'mauthausen', lat: 48.2571, lng: 14.5003, radius: 550, keywords: ['mauthausen', 'gedenk', 'kz'] },
    { key: 'dachau', lat: 48.2703, lng: 11.4683, radius: 650, keywords: ['dachau', 'gedenk', 'kz'] },
    { key: 'buchenwald', lat: 51.0222, lng: 11.2481, radius: 700, keywords: ['buchenwald', 'gedenk', 'kz'] },
    { key: 'auschwitz', lat: 50.0270, lng: 19.2035, radius: 550, keywords: ['auschwitz', 'oświęcim', 'obóz', 'muzeum'] },
    { key: 'flossenburg', lat: 49.7357, lng: 12.3561, radius: 450, keywords: ['flossenbürg', 'flossenburg', 'gedenk', 'kz'] },
    { key: 'ravensbruck', lat: 53.1900, lng: 13.1686, radius: 550, keywords: ['ravensbrück', 'ravensbruck', 'gedenk', 'kz'] },
    { key: 'kampor_rab', lat: 44.7822, lng: 14.7192, radius: 350, keywords: ['kampor', 'logor', 'groblje', 'spomen'] },
    { key: 'gonars', lat: 45.8975, lng: 13.2355, radius: 350, keywords: ['gonars', 'campo', 'sacrario', 'memorial'] },
    { key: 'lora_split', lat: 43.5230, lng: 16.4255, radius: 450, keywords: ['lora', 'vojarna', 'ratna luka'] },
    { key: 'heliodrom', lat: 43.2975, lng: 17.8135, radius: 450, keywords: ['heliodrom', 'rodoč', 'vojarna', 'kasarna'] },
    { key: 'kpz_zenica', lat: 44.2055, lng: 17.9052, radius: 350, keywords: ['zenica', 'kazneno', 'zatvor', 'kpz'] },
    { key: 'kpz_sremska_mitrovica', lat: 44.9746, lng: 19.6313, radius: 450, keywords: ['mitrovica', 'казнено', 'затвор', 'kpz', 'кпз'] },
    { key: 'kpz_zabela', lat: 44.6510, lng: 21.1490, radius: 500, keywords: ['zabela', 'забела', 'казнено', 'затвор', 'кпз'] },
    { key: 'kpz_nis', lat: 43.3145, lng: 21.8495, radius: 450, keywords: ['казнено', 'затвор', 'кпз', 'kpz', 'niš'] },
    { key: 'lepoglava', lat: 46.2089, lng: 16.0383, radius: 350, keywords: ['lepoglava', 'kaznionica', 'zatvor'] },
    { key: 'silos_tarcin', lat: 43.7927, lng: 18.0972, radius: 260, keywords: ['silos', 'tarčin', 'logor'] },
    { key: 'celebici', lat: 43.6710, lng: 17.8780, radius: 400, keywords: ['čelebić', 'celebici', 'kasarna', 'logor'] },
    { key: 'viktor_bubanj', lat: 43.8453, lng: 18.3526, radius: 300, keywords: ['bubanj', 'sud', 'kasarna', 'ramiz'] },
    { key: 'gabela', lat: 43.0680, lng: 17.6945, radius: 400, keywords: ['gabela', 'vojarna', 'kasarna'] },
    { key: 'bileca_kasarna', lat: 42.8745, lng: 18.4270, radius: 400, keywords: ['bileća', 'билећа', 'kasarna', 'касарна'] },
    { key: 'gospic_kaznionica', lat: 44.5468, lng: 15.3748, radius: 250, keywords: ['zatvor', 'gospić', 'kaznionica'] }
];

function ringArea(ring) {
    let area = 0;
    for (let i = 0; i < ring.length - 1; i++) {
        area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    }
    return Math.abs(area) / 2;
}

function simplifyRing(ring, maxPoints = 36) {
    if (ring.length <= maxPoints) return ring;
    const step = (ring.length - 1) / (maxPoints - 1);
    const out = [];
    for (let i = 0; i < maxPoints - 1; i++) {
        out.push(ring[Math.round(i * step)]);
    }
    out.push(ring[0]);
    return out;
}

function roundCoords(ring) {
    return ring.map(([lng, lat]) => [Number(lng.toFixed(6)), Number(lat.toFixed(6))]);
}

function extractRing(el) {
    if (el.type === 'way' && Array.isArray(el.geometry) && el.geometry.length >= 4) {
        const f = el.geometry[0], l = el.geometry[el.geometry.length - 1];
        if (Math.abs(f.lat - l.lat) < 1e-4 && Math.abs(f.lon - l.lon) < 1e-4) {
            return el.geometry.map(p => [p.lon, p.lat]);
        }
    }
    if (el.type === 'relation' && Array.isArray(el.members)) {
        // Find largest closed outer way, or stitch outer ways
        const outerWays = el.members
            .filter(m => m.type === 'way' && (m.role === 'outer' || m.role === '') && Array.isArray(m.geometry) && m.geometry.length >= 2)
            .map(m => m.geometry.map(p => [p.lon, p.lat]));

        // First check if any single outer way is closed
        let bestClosed = null;
        let bestArea = 0;
        for (const w of outerWays) {
            if (w.length >= 4 && Math.abs(w[0][0] - w[w.length - 1][0]) < 1e-4 && Math.abs(w[0][1] - w[w.length - 1][1]) < 1e-4) {
                const a = ringArea(w);
                if (a > bestArea) { bestArea = a; bestClosed = w; }
            }
        }
        if (bestClosed) return bestClosed;

        // Try stitching segments into a closed ring
        if (outerWays.length > 0 && outerWays.length <= 25) {
            const unused = outerWays.slice(1);
            let chain = outerWays[0].slice();
            let progress = true;
            while (progress && unused.length > 0) {
                progress = false;
                const end = chain[chain.length - 1];
                for (let i = 0; i < unused.length; i++) {
                    const seg = unused[i];
                    if (Math.hypot(seg[0][0] - end[0], seg[0][1] - end[1]) < 1e-4) {
                        chain = chain.concat(seg.slice(1));
                        unused.splice(i, 1);
                        progress = true;
                        break;
                    } else if (Math.hypot(seg[seg.length - 1][0] - end[0], seg[seg.length - 1][1] - end[1]) < 1e-4) {
                        chain = chain.concat(seg.slice(0, -1).reverse());
                        unused.splice(i, 1);
                        progress = true;
                        break;
                    }
                }
            }
            if (chain.length >= 4 && Math.hypot(chain[0][0] - chain[chain.length - 1][0], chain[0][1] - chain[chain.length - 1][1]) < 5e-4) {
                chain[chain.length - 1] = chain[0];
                return chain;
            }
        }
    }
    return null;
}

function scoreElement(el, target) {
    const ring = extractRing(el);
    if (!ring) return { score: -1, ring: null };

    const area = ringArea(ring);
    // Reject tiny (< ~150m2 -> 1.5e-8) or huge (> 0.004 deg2)
    if (area < 1.5e-8 || area > 0.004) return { score: -1, ring: null };

    let cx = 0, cy = 0;
    for (const [lng, lat] of ring) { cx += lng; cy += lat; }
    cx /= ring.length; cy /= ring.length;
    const dist = Math.hypot(cx - target.lng, cy - target.lat);
    if (dist > 0.015) return { score: -1, ring: null };

    const tags = el.tags || {};
    const name = (tags.name || tags['name:sr'] || tags['name:en'] || tags['name:hr'] || tags['name:de'] || tags['old_name'] || '').toLowerCase();

    let score = 0;
    if (tags.amenity === 'prison') score += 80;
    if (tags.historic === 'concentration_camp') score += 90;
    if (tags.historic === 'castle' || tags.historic === 'fort' || tags.historic === 'fortress' || tags.historic === 'memorial' || tags.historic === 'prison' || tags.historic === 'monument') score += 60;
    if (tags.military === 'barracks' || tags.landuse === 'military') score += 55;
    if (tags.tourism === 'museum') score += 45;
    if (tags.landuse === 'cemetery') score += 25;
    if (tags.building) score += 15;

    for (const kw of (target.keywords || [])) {
        if (name.includes(kw)) {
            score += 65;
            break;
        }
    }

    // Prefer camp/complex sized areas
    if (area >= 2e-7 && area <= 6e-4) score += 15;

    // Gentle distance penalty
    score -= dist * 1500;

    return { score, ring, name };
}

async function fetchBatch(batch) {
    const lines = [];
    for (const t of batch) {
        lines.push(`way(around:${t.radius},${t.lat},${t.lng})[historic];`);
        lines.push(`relation(around:${t.radius},${t.lat},${t.lng})[historic];`);
        lines.push(`way(around:${t.radius},${t.lat},${t.lng})[amenity=prison];`);
        lines.push(`relation(around:${t.radius},${t.lat},${t.lng})[amenity=prison];`);
        lines.push(`way(around:${t.radius},${t.lat},${t.lng})[military];`);
        lines.push(`way(around:${t.radius},${t.lat},${t.lng})[landuse=military];`);
        lines.push(`way(around:${t.radius},${t.lat},${t.lng})[tourism=museum];`);
        lines.push(`way(around:${t.radius},${t.lat},${t.lng})[building][name];`);
    }
    const query = `[out:json][timeout:45];\n(\n${lines.join('\n')}\n);\nout tags geom;`;

    const res = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'karta-logori-builder/1.0'
        },
        body: 'data=' + encodeURIComponent(query)
    });
    if (!res.ok) {
        throw new Error(`Overpass HTTP ${res.status}`);
    }
    return await res.json();
}

async function main() {
    const outPath = path.join(__dirname, 'logori_poligoni.json');
    const result = {};

    const BATCH_SIZE = 6;
    for (let i = 0; i < TARGETS.length; i += BATCH_SIZE) {
        const batch = TARGETS.slice(i, i + BATCH_SIZE);
        console.log(`Batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(TARGETS.length / BATCH_SIZE)}: ${batch.map(b => b.key).join(', ')}`);
        try {
            const data = await fetchBatch(batch);
            const elements = data.elements || [];
            console.log(`  received ${elements.length} OSM elements`);

            for (const target of batch) {
                let best = null;
                let bestScore = 35; // require strong match (historic/prison/military/keyword)
                for (const el of elements) {
                    const { score, ring, name } = scoreElement(el, target);
                    if (score > bestScore && ring) {
                        bestScore = score;
                        best = { el, ring, name };
                    }
                }
                if (best) {
                    const simplified = roundCoords(simplifyRing(best.ring, 36));
                    result[target.key] = {
                        osmType: best.el.type,
                        osmId: best.el.id,
                        name: best.name || target.key,
                        score: Math.round(bestScore),
                        coordinates: [simplified]
                    };
                    console.log(`  ✓ ${target.key}: ${best.el.type}/${best.el.id} ("${best.name || '-'}", ${simplified.length} pts, score=${Math.round(bestScore)})`);
                } else {
                    console.log(`  - ${target.key}: no match`);
                }
            }
        } catch (err) {
            console.error(`  ! Batch error: ${err.message}`);
        }

        if (i + BATCH_SIZE < TARGETS.length) {
            await new Promise(r => setTimeout(r, 3000));
        }
    }

    fs.writeFileSync(outPath, JSON.stringify(result, null, 2), 'utf8');
    console.log(`\nSaved ${Object.keys(result).length} polygons to ${outPath}`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
