/**
 * Builds data/srbske_bitke.geojson from all battle data modules (deo1..deo15),
 * validates coordinates, dates, options, and description lengths,
 * and deterministically spreads any overlapping markers so every battle is individually clickable.
 *
 * Usage: node data/build_srbske_bitke.js
 */
const fs = require('fs');
const path = require('path');

const modules = [
    require('./bitke_deo1'),
    require('./bitke_deo2'),
    require('./bitke_deo3'),
    require('./bitke_deo4_srednji_vek'),
    require('./bitke_deo5_osmanski_krajina'),
    require('./bitke_deo6_ustanci_19vek'),
    require('./bitke_deo7_balkanski_ww1'),
    require('./bitke_deo8_ww2'),
    require('./bitke_deo9_antika_srednji'),
    require('./bitke_deo10_osmanski_ustanci'),
    require('./bitke_deo11_balkanski_ww1'),
    require('./bitke_deo12_ww2'),
    require('./bitke_deo13_antika_srednji_krajina'),
    require('./bitke_deo14_19vek_balkanski_ww1'),
    require('./bitke_deo15_ww2'),
    require('./bitke_deo16_starije_ustanci'),
    require('./bitke_deo17_balkanski_ww1'),
    require('./bitke_deo18_ww2')
];

const VALID_RAZRED = new Set(['победа', 'пораз', 'неодлучено']);
const VALID_VRSTA = new Set([
    'Турци', 'Бугари', 'Маџари', 'Хрвати', 'Немци', 'Аустроугари',
    'Млеци', 'Римљани', 'Ромеји / Грци', 'Арбанаси', 'Италијани', 'остало'
]);
const VALID_PODVRSTA = new Set([
    'копнена битка на отвореном',
    'опсада / одбрана града',
    'устаничка / герилска борба',
    'поморска / речна битка',
    'ваздушна борба',
    'није одређено'
]);

const all = modules.flat();
const features = [];
const seenKeys = new Set();
const stats = { razred: {}, vrsta: {}, podvrsta: {} };

for (let i = 0; i < all.length; i++) {
    const row = all[i];
    if (!Array.isArray(row) || row.length !== 10) {
        throw new Error(`Row #${i + 1} has invalid structure (expected 10 fields)`);
    }
    const [opis, lng, lat, od, doDate, broj, razred, vrsta, podvrsta, izvor] = row;

    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(od) || !/^\d{4}-\d{2}-\d{2}$/.test(doDate)) {
        throw new Error(`Row #${i + 1} (${opis}) has invalid dates: ${od} .. ${doDate}`);
    }
    if (od > doDate) {
        throw new Error(`Row #${i + 1} (${opis}) has od > doDate: ${od} > ${doDate}`);
    }
    if (opis.length > 255) {
        throw new Error(`Row #${i + 1} opis exceeds 255 chars (${opis.length}): ${opis}`);
    }

    const dedupKey = `${od}|${opis.slice(0, 30)}`;
    if (seenKeys.has(dedupKey)) {
        throw new Error(`Duplicate battle detected at row #${i + 1}: ${opis}`);
    }
    seenKeys.add(dedupKey);

    stats.razred[razred] = (stats.razred[razred] || 0) + 1;
    stats.vrsta[vrsta] = (stats.vrsta[vrsta] || 0) + 1;
    stats.podvrsta[podvrsta] = (stats.podvrsta[podvrsta] || 0) + 1;

    features.push({
        type: 'Feature',
        properties: {
            opis,
            vrijeme0: od,
            vrijeme1: doDate,
            broj: Math.max(1, parseInt(broj, 10) || 1),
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

// Sort chronologically so coordinate placement is 100% deterministic
features.sort((a, b) =>
    a.properties.vrijeme0.localeCompare(b.properties.vrijeme0) ||
    a.properties.opis.localeCompare(b.properties.opis)
);

// Anti-overlap spreading: ensure no two battles sit closer than MIN_DIST_DEG (~650m),
// placing colliding markers on a neat deterministic golden-angle spiral around their real location.
const MIN_DIST_DEG = 0.006; // ~650m at 44°N — cleanly clickable when zoomed in, still right on the town
const GOLDEN_ANGLE = 2.399963229728653; // radians (~137.508°)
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

for (const f of features) {
    const [origLng, origLat] = f.geometry.coordinates;
    let finalLng = origLng;
    let finalLat = origLat;

    if (isTooClose(finalLng, finalLat)) {
        const cosLat = Math.cos(origLat * Math.PI / 180) || 1;
        for (let step = 1; step <= 200; step++) {
            const r = MIN_DIST_DEG * 1.12 * Math.sqrt(step);
            const theta = step * GOLDEN_ANGLE;
            const candLng = Number((origLng + (r * Math.cos(theta)) / cosLat).toFixed(5));
            const candLat = Number((origLat + r * Math.sin(theta)).toFixed(5));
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

const outPath = path.join(__dirname, 'srbske_bitke.geojson');
fs.writeFileSync(outPath, JSON.stringify({ type: 'FeatureCollection', features }, null, 2), 'utf8');

console.log(`Built ${outPath} with ${features.length} battles (${spreadCount} overlapping pins cleanly spread).`);
console.log('By razred:', stats.razred);
console.log('By vrsta:', stats.vrsta);
console.log('By podvrsta:', stats.podvrsta);
