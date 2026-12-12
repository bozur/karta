/**
 * Fetches additional verified OSM polygons for Wave 2 major camps/fortresses
 * and merges them into data/logori_poligoni.json.
 */
const fs = require('fs');
const path = require('path');

const TARGETS = [
    // Retry iconic Wave 1 sites
    { key: 'crveni_krst_nis', lat: 43.3292, lng: 21.8891, r: 280, kw: ['црвени крст', 'crveni krst', 'логор', '12. фебруар'] },
    { key: 'mamula', lat: 42.3955, lng: 18.5582, r: 250, kw: ['mamula', 'мамула', 'lastavica', 'fort'] },
    { key: 'prevlaka', lat: 42.3935, lng: 18.5295, r: 280, kw: ['oštro', 'ostro', 'prevlaka', 'fort', 'utvrda'] },
    { key: 'arad_tvrdjava', lat: 46.1708, lng: 21.3315, r: 650, kw: ['cetatea', 'arad', 'fort'] },

    // Wave 2 major KZ & fortresses
    { key: 'sachsenhausen', lat: 52.7658, lng: 13.2640, r: 600, kw: ['sachsenhausen', 'gedenk', 'kz'] },
    { key: 'neuengamme', lat: 53.4306, lng: 10.2339, r: 600, kw: ['neuengamme', 'gedenk', 'kz'] },
    { key: 'bergen_belsen', lat: 52.7586, lng: 9.9069, r: 650, kw: ['bergen-belsen', 'gedenk', 'kz'] },
    { key: 'gross_rosen', lat: 50.9983, lng: 16.2764, r: 500, kw: ['gross-rosen', 'muzeum', 'obóz'] },
    { key: 'mittelbau_dora', lat: 51.5358, lng: 10.7478, r: 550, kw: ['mittelbau', 'dora', 'gedenk'] },
    { key: 'stutthof', lat: 54.3289, lng: 19.1536, r: 550, kw: ['stutthof', 'muzeum', 'obóz'] },
    { key: 'natzweiler_struthof', lat: 48.4547, lng: 7.2539, r: 400, kw: ['struthof', 'natzweiler', 'camp'] },
    { key: 'niska_tvrdjava_turski', lat: 43.3260, lng: 21.8955, r: 500, kw: ['нишка тврђава', 'тврђава', 'tvrđava'] },
    { key: 'smederevo_tvrdjava_turski', lat: 44.6686, lng: 20.9289, r: 500, kw: ['смедеревска', 'тврђава', 'tvrđava'] },
    { key: 'vidin_baba_vida', lat: 43.9933, lng: 22.8866, r: 250, kw: ['баба вида', 'baba vida', 'крепост'] },
    { key: 'jedikule_carigrad', lat: 40.9932, lng: 28.9233, r: 300, kw: ['yedikule', 'hisar', 'zindan'] },
    { key: 'osijek_tvrdja_ndh', lat: 45.5605, lng: 18.6960, r: 450, kw: ['tvrđa', 'tvrdja', 'osijek'] },
    { key: 'falstad_norveska', lat: 63.6945, lng: 11.0235, r: 300, kw: ['falstad', 'senter', 'fangeleir'] },
    { key: 'kula_nebojsa', lat: 44.8266, lng: 20.4472, r: 150, kw: ['небојша', 'nebojša', 'nebojsa', 'кула'] }
];

function ringArea(ring) {
    let a = 0;
    for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    return Math.abs(a) / 2;
}
function simplify(ring, max = 36) {
    if (ring.length <= max) return ring;
    const step = (ring.length - 1) / (max - 1);
    const out = [];
    for (let i = 0; i < max - 1; i++) out.push(ring[Math.round(i * step)]);
    out.push(ring[0]);
    return out;
}

async function fetchBatch(batch) {
    const lines = batch.flatMap(t => [
        `way(around:${t.r},${t.lat},${t.lng})[historic];`,
        `way(around:${t.r},${t.lat},${t.lng})[tourism=museum];`,
        `way(around:${t.r},${t.lat},${t.lng})[military];`
    ]);
    const q = `[out:json][timeout:45];\n(\n${lines.join('\n')}\n);\nout tags geom;`;
    const res = await fetch('https://overpass.kumi.systems/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'karta-logori-w2/1.0' },
        body: 'data=' + encodeURIComponent(q)
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
}

async function main() {
    const outPath = path.join(__dirname, 'logori_poligoni.json');
    const data = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : {};
    let added = 0;

    const BATCH = 6;
    for (let i = 0; i < TARGETS.length; i += BATCH) {
        const batch = TARGETS.slice(i, i + BATCH);
        console.log(`Batch ${Math.floor(i / BATCH) + 1}/${Math.ceil(TARGETS.length / BATCH)}: ${batch.map(b => b.key).join(', ')}`);
        try {
            const j = await fetchBatch(batch);
            const els = j.elements || [];
            for (const t of batch) {
                let best = null, bestScore = 80; // require keyword match to prevent false positives!
                for (const el of els) {
                    if (el.type !== 'way' || !el.geometry || el.geometry.length < 4) continue;
                    const f = el.geometry[0], l = el.geometry[el.geometry.length - 1];
                    if (Math.hypot(f.lat - l.lat, f.lon - l.lon) > 1e-4) continue;
                    if (Math.hypot(f.lon - t.lng, f.lat - t.lat) > 0.015) continue;
                    const ring = el.geometry.map(p => [Number(p.lon.toFixed(6)), Number(p.lat.toFixed(6))]);
                    const area = ringArea(ring);
                    if (area < 1.5e-8 || area > 0.005) continue;
                    const tags = el.tags || {};
                    const name = (tags.name || tags['name:sr'] || tags['name:en'] || tags['name:de'] || '').toLowerCase();
                    if (!t.kw.some(k => name.includes(k))) continue;
                    const s = 100 + (tags.historic ? 40 : 0) + (tags.tourism === 'museum' ? 20 : 0) - Math.hypot(ring[0][0] - t.lng, ring[0][1] - t.lat) * 1000;
                    if (s > bestScore) { bestScore = s; best = { el, ring, name }; }
                }
                if (best) {
                    const sim = simplify(best.ring, 36);
                    data[t.key] = { osmType: 'way', osmId: best.el.id, name: best.name, score: Math.round(bestScore), coordinates: [sim] };
                    added++;
                    console.log(`  ✓ ${t.key}: way/${best.el.id} ("${best.name}", ${sim.length} pts)`);
                } else {
                    console.log(`  - ${t.key}: no keyword match`);
                }
            }
        } catch (err) {
            console.log(`  ! Batch error: ${err.message}`);
        }
        if (i + BATCH < TARGETS.length) await new Promise(r => setTimeout(r, 3000));
    }
    fs.writeFileSync(outPath, JSON.stringify(data, null, 2), 'utf8');
    console.log(`\nAdded ${added} new polygons. Total verified polygons: ${Object.keys(data).length}`);
}

main().catch(e => { console.error(e); process.exit(1); });
