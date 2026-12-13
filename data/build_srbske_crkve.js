/**
 * Builds data/srbske_crkve.geojson from modular data files (crkve_deo1..deo8),
 * validates coordinates, dates, options, tp/tv flags, and description lengths,
 * and gently spreads only exact/near-identical coordinate collisions so every pin is clickable.
 *
 * Usage: node data/build_srbske_crkve.js
 */
const fs = require('fs');
const path = require('path');

const modules = [
    require('./crkve_deo1_rani_srednji_vek'),
    require('./crkve_deo2_raska_polimlje_zapadna'),
    require('./crkve_deo3_kim'),
    require('./crkve_deo4_moravska_centralna_istocna'),
    require('./crkve_deo5_vojvodina_fruska_gora'),
    require('./crkve_deo6_cg_primorje_hercegovina'),
    require('./crkve_deo7_bosna_krajina_dalmacija_slavonija'),
    require('./crkve_deo8_juzna_stara_srbija_dijaspora'),
    require('./crkve_deo9_srbija_zapad_jugozapad'),
    require('./crkve_deo10_istocna_juzna_srbija'),
    require('./crkve_deo11_kim_dodatak'),
    require('./crkve_deo12_vojvodina_srem_banat_backa'),
    require('./crkve_deo13_cg_boka_hercegovina_dodatak'),
    require('./crkve_deo14_bosna_krajina_dalmacija_slavonija_dodatak'),
    require('./crkve_deo15_makedonija_susedstvo_otete'),
    require('./crkve_deo16_dijaspora_svet'),
    require('./crkve_deo17_wikidata'),
    require('./crkve_deo18_lika_kordun'),
    require('./crkve_deo19_banija_zapadna_slavonija'),
    require('./crkve_deo20_dalmacija_bukovica_kotari'),
    require('./crkve_deo21_sredisnja_severna_bosna')
];

const VALID_RAZRED = new Set([
    'манастир',
    'црква'
]);

const VALID_VRSTA = new Set([
    'постоји',
    'у рушевинама',
    'порушена / нестала'
]);

const VALID_PODVRSTA = new Set([
    'новоизграђена',
    'купљена / преузета',
    'отета',
    'није познато'
]);

const DATE_RE = /^-?\d{4}-\d{2}-\d{2}$/;

function dateSortKey(d) {
    if (d.startsWith('-')) {
        const y = parseInt(d.slice(1, 5), 10);
        return -y * 10000 - parseInt(d.slice(6, 8), 10) * 100 - parseInt(d.slice(9, 11), 10);
    }
    return parseInt(d.slice(0, 4), 10) * 10000 + parseInt(d.slice(5, 7), 10) * 100 + parseInt(d.slice(8, 10), 10);
}

function getCenturyLabel(d) {
    const y = parseInt(d.slice(0, 4), 10);
    const c = Math.floor((y - 1) / 100) + 1;
    return `${String(c).padStart(2, '0')}. век`;
}

const all = modules.flat();
const features = [];
const seenKeys = new Set();
const stats = { razred: {}, vrsta: {}, podvrsta: {}, tp: {}, tv: {}, century: {} };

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
        throw new Error(`Duplicate entry detected at row #${i + 1}: ${opis}`);
    }
    seenKeys.add(dedupKey);

    const cent = getCenturyLabel(od);
    stats.razred[razred] = (stats.razred[razred] || 0) + 1;
    stats.vrsta[vrsta] = (stats.vrsta[vrsta] || 0) + 1;
    stats.podvrsta[podvrsta] = (stats.podvrsta[podvrsta] || 0) + 1;
    stats.tp[tp] = (stats.tp[tp] || 0) + 1;
    stats.tv[tv] = (stats.tv[tv] || 0) + 1;
    stats.century[cent] = (stats.century[cent] || 0) + 1;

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

// Sort chronologically so coordinate placement is 100% deterministic
features.sort((a, b) =>
    dateSortKey(a.properties.vrijeme0) - dateSortKey(b.properties.vrijeme0) ||
    a.properties.opis.localeCompare(b.properties.opis)
);

// Gentle deterministic anti-overlap spreading only for near-identical coordinates (~65m)
const MIN_DIST_DEG = 0.0006;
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

for (const f of features) {
    const [origLng, origLat] = f.geometry.coordinates;
    let finalLng = origLng;
    let finalLat = origLat;

    if (isTooClose(finalLng, finalLat)) {
        const cosLat = Math.cos(origLat * Math.PI / 180) || 1;
        for (let step = 1; step <= 200; step++) {
            const r = MIN_DIST_DEG * 1.15 * Math.sqrt(step);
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

const outPath = path.join(__dirname, 'srbske_crkve.geojson');
fs.writeFileSync(outPath, JSON.stringify({ type: 'FeatureCollection', features }, null, 2), 'utf8');

console.log(`Built ${outPath} successfully.`);
console.log(`Total entries: ${features.length} (spread collisions: ${spreadCount})`);
console.log('By razred:', stats.razred);
console.log('By vrsta:', stats.vrsta);
console.log('By podvrsta:', stats.podvrsta);
console.log('By tp:', stats.tp, '| By tv:', stats.tv);
console.log('By century:', Object.fromEntries(Object.entries(stats.century).sort()));
