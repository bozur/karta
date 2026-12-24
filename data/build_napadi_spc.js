/**
 * Builds data/napadi_spc_dopuna.geojson from modular data files (napadi_spc_deo*.js),
 * validates coordinates, dates, Theme 1 options, tp/tv flags, Cyrillic text, and lengths,
 * and gently spreads near-identical coordinates (~65m) so every pin (including repeat attacks
 * on the same site or adjacent church + parish home) is clickable.
 *
 * Usage: node data/build_napadi_spc.js
 */
const fs = require('fs');
const path = require('path');

const modules = [
    require('./napadi_spc_deo1_kim_1998_1999'),
    require('./napadi_spc_deo2_kim_2004_i_kasnije'),
    require('./napadi_spc_deo3_kim_groblja'),
    require('./napadi_spc_deo4_dsr_srem_fruska_gora'),
    require('./napadi_spc_deo5_dsr_ndh_hrvatska'),
    require('./napadi_spc_deo6_dsr_bih_srbija_kim'),
    require('./napadi_spc_deo7_psr_1914_1918'),
    require('./napadi_spc_deo8_osmanski_srbija_kim_cg'),
    require('./napadi_spc_deo9_osmanski_bih_hrvatska_vojvodina'),
    require('./napadi_spc_deo10_posleratno_1945_1990'),
    require('./napadi_spc_deo11_savremeni_hr_bih_2000_2025'),
    require('./napadi_spc_deo12_srednji_vek_i_rani_osmanski'),
    require('./napadi_spc_deo13_psr_dopuna'),
    require('./napadi_spc_deo14_dsr_srbija_cg_mk_dopuna')
];

const VALID_RAZRED = new Set([
    'црква',
    'конак',
    'манастир',
    'дом',
    'капела',
    'споменик',
    'гробље'
]);

const VALID_VRSTA = new Set([
    'оштећено',
    'уништено'
]);

const VALID_PODVRSTA = new Set([
    'спаљено',
    'опљачкано',
    'поломљено',
    'минирано'
]);

const DATE_RE = /^-?\d{4}-\d{2}-\d{2}$/;

function dateSortKey(d) {
    if (d.startsWith('-')) {
        const y = parseInt(d.slice(1, 5), 10);
        return -y * 10000 - parseInt(d.slice(6, 8), 10) * 100 - parseInt(d.slice(9, 11), 10);
    }
    return parseInt(d.slice(0, 4), 10) * 10000 + parseInt(d.slice(5, 7), 10) * 100 + parseInt(d.slice(8, 10), 10);
}

const all = modules.flat();
const features = [];
const seenKeys = new Set();
const stats = { razred: {}, vrsta: {}, podvrsta: {}, tp: {}, tv: {}, year: {} };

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
    if (!opis || opis.length > 255) {
        throw new Error(`Row #${i + 1} opis invalid/exceeds 255 chars (${opis ? opis.length : 0}): ${opis}`);
    }
    // Check for accidental non-Roman-numeral Latin letters in opis
    const nonRomanLatin = opis.match(/[a-zA-Z]+/g)?.filter(w => !/^[IVXLCDM]+$/.test(w));
    if (nonRomanLatin && nonRomanLatin.length > 0) {
        throw new Error(`Row #${i + 1} opis contains non-Cyrillic words (${nonRomanLatin.join(', ')}): ${opis}`);
    }
    if (izvor && izvor.length > 255) {
        throw new Error(`Row #${i + 1} izvor exceeds 255 chars (${izvor.length}): ${izvor}`);
    }

    const dedupKey = `${opis.trim().toLowerCase()}|${od}`;
    if (seenKeys.has(dedupKey)) {
        throw new Error(`Duplicate entry detected at row #${i + 1}: ${opis} (${od})`);
    }
    seenKeys.add(dedupKey);

    const yr = od.slice(0, 4);
    stats.razred[razred] = (stats.razred[razred] || 0) + 1;
    stats.vrsta[vrsta] = (stats.vrsta[vrsta] || 0) + 1;
    stats.podvrsta[podvrsta] = (stats.podvrsta[podvrsta] || 0) + 1;
    stats.tp[tp] = (stats.tp[tp] || 0) + 1;
    stats.tv[tv] = (stats.tv[tv] || 0) + 1;
    stats.year[yr] = (stats.year[yr] || 0) + 1;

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

// Sort chronologically so coordinate spreading is 100% deterministic
features.sort((a, b) =>
    dateSortKey(a.properties.vrijeme0) - dateSortKey(b.properties.vrijeme0) ||
    a.properties.opis.localeCompare(b.properties.opis)
);

// Deterministic anti-overlap spreading for near-identical coordinates (~65m)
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

const outPath = path.join(__dirname, 'napadi_spc_dopuna.geojson');
fs.writeFileSync(outPath, JSON.stringify({ type: 'FeatureCollection', features }, null, 2), 'utf8');

console.log(`Built ${outPath} successfully.`);
console.log(`Total entries: ${features.length} (spread collisions: ${spreadCount})`);
console.log('By razred:', stats.razred);
console.log('By vrsta:', stats.vrsta);
console.log('By podvrsta:', stats.podvrsta);
console.log('By tp:', stats.tp, '| By tv:', stats.tv);
console.log('By year:', Object.fromEntries(Object.entries(stats.year).sort()));
