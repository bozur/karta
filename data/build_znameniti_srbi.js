/**
 * Builds data/znameniti_srbi.geojson from all modular data files (deo1..deo7),
 * validates coordinates, dates, options, tp/tv flags, and description lengths,
 * and deterministically spreads overlapping markers (e.g. multiple figures born in Belgrade or Dubrovnik)
 * so every single pin is individually clickable on the map.
 *
 * Usage: node data/build_znameniti_srbi.js
 */
const fs = require('fs');
const path = require('path');

const modules = [
    require('./znameniti_deo1_vladari'),
    require('./znameniti_deo2_vojskovodje'),
    require('./znameniti_deo3_duhovnici'),
    require('./znameniti_deo4_naucnici'),
    require('./znameniti_deo5_knjizevnici'),
    require('./znameniti_deo6_umetnici'),
    require('./znameniti_deo7_prosvetitelji'),
    require('./znameniti_deo8_srednji_vek'),
    require('./znameniti_deo9_srbske_zemlje'),
    require('./znameniti_deo10_krajina_jug_vlaska'),
    require('./znameniti_deo11_bosna'),
    require('./znameniti_deo12_dodatak'),
    require('./znameniti_deo13_junaci')
];

const VALID_RAZRED = new Set([
    'владар / државник',
    'војсковођа / јунак',
    'духовник / светитељ',
    'научник / проналазач',
    'књижевник',
    'уметник',
    'просветитељ / задужбинар'
]);

const VALID_VRSTA = new Set([
    'православни',
    'римокатолички',
    'исламски',
    'остало / није одређено'
]);

const VALID_PODVRSTA = new Set([
    'светски',
    'народни'
]);

const DATE_RE = /^-?\d{4}-\d{2}-\d{2}$/;

function dateSortKey(d) {
    // Supports optional leading '-' for BC dates
    if (d.startsWith('-')) {
        const y = parseInt(d.slice(1, 5), 10);
        return -y * 10000 - parseInt(d.slice(6, 8), 10) * 100 - parseInt(d.slice(9, 11), 10);
    }
    return parseInt(d.slice(0, 4), 10) * 10000 + parseInt(d.slice(5, 7), 10) * 100 + parseInt(d.slice(8, 10), 10);
}

const all = modules.flat();
const features = [];
const seenKeys = new Set();
const stats = { razred: {}, vrsta: {}, podvrsta: {}, tp: {}, tv: {} };

for (let i = 0; i < all.length; i++) {
    const row = all[i];
    if (!Array.isArray(row) || row.length !== 11) {
        throw new Error(`Row #${i + 1} has invalid structure (expected 11 fields)`);
    }
    const [opis, lng, lat, od, doDate, tp, tv, razred, vrsta, podvrsta, izvor] = row;

    if (!Number.isFinite(lng) || !Number.isFinite(lat) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw new Error(`Row #${i + 1} (${opis}) has invalid coordinates`);
    }
    if (!VALID_RAZRED.has(razred)) {
        throw new Error(`Row #${i + 1} (${opis}) has invalid razred: "${razred}"`);
    }
    if (!VALID_VRSTA.has(vrsta)) {
        throw new Error(`Row #${i + 1} (${opis}) has invalid vrsta: "${vrsta}"`);
    }
    if (!VALID_PODVRSTA.has(podvrsta)) {
        throw new Error(`Row #${i + 1} (${opis}) has invalid podvrsta: "${podvrsta}"`);
    }
    if (tp !== '0' && tp !== '1') {
        throw new Error(`Row #${i + 1} (${opis}) has invalid tp: "${tp}"`);
    }
    if (tv !== '0' && tv !== '1') {
        throw new Error(`Row #${i + 1} (${opis}) has invalid tv: "${tv}"`);
    }
    if (!DATE_RE.test(od) || !DATE_RE.test(doDate)) {
        throw new Error(`Row #${i + 1} (${opis}) has invalid dates: ${od} .. ${doDate}`);
    }
    if (dateSortKey(od) > dateSortKey(doDate)) {
        throw new Error(`Row #${i + 1} (${opis}) has od > doDate: ${od} > ${doDate}`);
    }
    if (opis.length > 255) {
        throw new Error(`Row #${i + 1} opis exceeds 255 chars (${opis.length}): ${opis}`);
    }
    if (izvor && izvor.length > 255) {
        throw new Error(`Row #${i + 1} izvor exceeds 255 chars (${izvor.length}): ${izvor}`);
    }

    const dedupKey = opis.split('—')[0].trim().toLowerCase();
    if (seenKeys.has(dedupKey)) {
        throw new Error(`Duplicate person detected at row #${i + 1}: ${opis}`);
    }
    seenKeys.add(dedupKey);

    stats.razred[razred] = (stats.razred[razred] || 0) + 1;
    stats.vrsta[vrsta] = (stats.vrsta[vrsta] || 0) + 1;
    stats.podvrsta[podvrsta] = (stats.podvrsta[podvrsta] || 0) + 1;
    stats.tp[tp] = (stats.tp[tp] || 0) + 1;
    stats.tv[tv] = (stats.tv[tv] || 0) + 1;

    features.push({
        type: 'Feature',
        properties: {
            opis,
            vrijeme0: od,
            vrijeme1: doDate,
            tp,
            tv,
            razred,
            vrsta,
            podvrsta,
            izvor
        },
        geometry: {
            type: 'Point',
            coordinates: [lng, lat]
        }
    });
}

// Sort chronologically so marker spreading is 100% deterministic
features.sort((a, b) =>
    dateSortKey(a.properties.vrijeme0) - dateSortKey(b.properties.vrijeme0) ||
    a.properties.opis.localeCompare(b.properties.opis)
);

// Deterministic golden-angle spiral spreading for people born in the same city
const MIN_DIST_DEG = 0.006; // ~650m at 44°N
const GOLDEN_ANGLE = 2.399963229728653;
const placed = [];
let spreadCount = 0;

function isTooClose(lng, lat) {
    const cosLat = Math.cos(lat * Math.PI / 180) || 1;
    for (let i = 0; i < placed.length; i++) {
        const dx = (lng - placed[i][0]) * cosLat;
        const dy = lat - placed[i][1];
        if ((dx * dx + dy * dy) < (MIN_DIST_DEG * MIN_DIST_DEG)) {
            return true;
        }
    }
    return false;
}

// Coastal cities along the Adriatic where the sea lies to the S/SW/W:
// keep any spread markers strictly inland (N / NE / E).
const ADRIATIC_COASTAL_CENTERS = [
    [15.231, 44.119], // Задар
    [15.895, 43.735], // Шибеник
    [16.440, 43.508], // Сплит
    [18.109, 42.641], // Дубровник
    [18.218, 42.581], // Цавтат
    [18.537, 42.453], // Херцег Нови
    [18.698, 42.487], // Пераст
    [18.771, 42.425], // Котор
    [18.840, 42.286], // Будва
    [19.099, 42.093]  // Бар
];

function isAdriaticCoastal(lng, lat) {
    return ADRIATIC_COASTAL_CENTERS.some(([cx, cy]) =>
        Math.abs(lng - cx) < 0.03 && Math.abs(lat - cy) < 0.03
    );
}

for (const f of features) {
    const [origLng, origLat] = f.geometry.coordinates;
    let finalLng = origLng;
    let finalLat = origLat;

    if (isTooClose(finalLng, finalLat)) {
        const cosLat = Math.cos(origLat * Math.PI / 180) || 1;
        const inlandOnly = isAdriaticCoastal(origLng, origLat);
        for (let step = 1; step <= 400; step++) {
            const r = MIN_DIST_DEG * 1.12 * Math.sqrt(step);
            const theta = step * GOLDEN_ANGLE;
            const c = Math.cos(theta);
            const s = Math.sin(theta);
            // For Adriatic coast, only allow inland directions (NE quadrant: dLng >= 0, dLat >= 0.15)
            if (inlandOnly && (c < 0.05 || s < 0.15)) continue;
            const candLng = Number((origLng + (r * c) / cosLat).toFixed(5));
            const candLat = Number((origLat + r * s).toFixed(5));
            if (!isTooClose(candLng, candLat)) {
                finalLng = candLng;
                finalLat = candLat;
                spreadCount++;
                break;
            }
        }
    }

    f.geometry.coordinates = [finalLng, finalLat];
    placed.push([finalLng, finalLat]);
}

const outPath = path.join(__dirname, 'znameniti_srbi.geojson');
fs.writeFileSync(outPath, JSON.stringify({ type: 'FeatureCollection', features }, null, 2), 'utf8');

console.log(`Built ${outPath} with ${features.length} famous Serbs (${spreadCount} overlapping pins cleanly spread).`);
console.log('By razred:', stats.razred);
console.log('By vrsta:', stats.vrsta);
console.log('By podvrsta:', stats.podvrsta);
console.log('By tp (1=одређено, 0=неодређено):', stats.tp);
console.log('By tv (1=одређено, 0=неодређено):', stats.tv);
