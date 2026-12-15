const fs = require('fs');
const path = require('path');

const deo1 = require('./rim_deo1_prestonice_i_carevi');
const deo2 = require('./rim_deo2_balkan_i_podunavlje');
const deo3 = require('./rim_deo3_italija_i_zapad');
const deo4 = require('./rim_deo4_istok_i_afrika');
const deo5 = require('./rim_deo5_romejsko_i_dopune');

const allItems = [...deo1, ...deo2, ...deo3, ...deo4, ...deo5];

const CYRILLIC_RE = /[А-Яа-яЂђЈјЉљЊњЋћЏџ]/;
const DATE_RE = /^(-)?(\d{1,4})-(\d{1,2})-(\d{1,2})$/;

const errors = [];
const stats = {
    total: 0,
    byRazred: {},
    byVrsta: {},
    byPodvrsta: {},
    byGeom: {},
    bcCount: 0
};

const features = allItems.map((item, idx) => {
    const label = `#${idx + 1} (${(item.opis || '').slice(0, 40)})`;
    const geomType = item.type || 'Point';

    if (!['0', '1', '2', '3', '4', '5', '6'].includes(String(item.razred))) {
        errors.push(`${label}: неисправан razred="${item.razred}"`);
    }
    if (!['0', '1', '2'].includes(String(item.vrsta))) {
        errors.push(`${label}: неисправна vrsta="${item.vrsta}"`);
    }
    if (!['0', '1', '2'].includes(String(item.podvrsta))) {
        errors.push(`${label}: неисправна podvrsta="${item.podvrsta}"`);
    }
    if (!item.opis || !CYRILLIC_RE.test(item.opis)) {
        errors.push(`${label}: опис мора бити на српској ћирилици`);
    }
    if (item.opis && item.opis.length > 255) {
        errors.push(`${label}: опис има ${item.opis.length} карактера (> 255)`);
    }
    if (String(item.razred) === '5' && !/цар/i.test(item.opis || '')) {
        errors.push(`${label}: цар мора имати реч "цар" у опису`);
    }
    if (!item.izvor || !/^https?:\/\//i.test(item.izvor)) {
        errors.push(`${label}: недостаје проверљив izvor URL`);
    }
    if (!DATE_RE.test(String(item.vrijeme0 || ''))) {
        errors.push(`${label}: неисправан vrijeme0="${item.vrijeme0}"`);
    }
    if (item.vrijeme1 && !DATE_RE.test(String(item.vrijeme1))) {
        errors.push(`${label}: неисправан vrijeme1="${item.vrijeme1}"`);
    }

    if (geomType === 'Point') {
        if (!Array.isArray(item.coords) || item.coords.length !== 2 || !Number.isFinite(item.coords[0]) || !Number.isFinite(item.coords[1])) {
            errors.push(`${label}: неисправне Point координате`);
        }
    } else if (geomType === 'LineString') {
        if (!Array.isArray(item.coords) || item.coords.length < 2) {
            errors.push(`${label}: неисправне LineString координате`);
        }
    }

    stats.total++;
    stats.byRazred[item.razred] = (stats.byRazred[item.razred] || 0) + 1;
    stats.byVrsta[item.vrsta] = (stats.byVrsta[item.vrsta] || 0) + 1;
    stats.byPodvrsta[item.podvrsta] = (stats.byPodvrsta[item.podvrsta] || 0) + 1;
    stats.byGeom[geomType] = (stats.byGeom[geomType] || 0) + 1;
    if (String(item.vrijeme0 || '').startsWith('-')) stats.bcCount++;

    return {
        type: 'Feature',
        geometry: {
            type: geomType,
            coordinates: item.coords
        },
        properties: {
            razred: String(item.razred),
            vrsta: String(item.vrsta),
            podvrsta: String(item.podvrsta),
            vrijeme0: item.vrijeme0,
            vrijeme1: item.vrijeme1 || item.vrijeme0,
            tv: item.tv === '0' ? '0' : '1',
            tp: geomType === 'LineString' ? '2' : '1',
            opis: item.opis,
            izvor: item.izvor
        }
    };
});

if (errors.length > 0) {
    console.error(`Validation failed with ${errors.length} error(s):`);
    for (const e of errors) console.error('  -', e);
    process.exit(1);
}

const outPath = path.join(__dirname, 'rimsko_carstvo.geojson');
const fc = {
    type: 'FeatureCollection',
    name: 'Римско царство (тема 17)',
    features
};
fs.writeFileSync(outPath, JSON.stringify(fc, null, 2), 'utf8');

console.log(`Built ${outPath} successfully!`);
console.log('Stats:', JSON.stringify(stats, null, 2));
