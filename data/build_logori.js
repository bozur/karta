/**
 * Builds data/logori_za_srbe.geojson from all modular camp data files (deo1..deo6)
 * and attaches verified OSM polygons from data/logori_poligoni.json where available.
 *
 * Usage: node data/build_logori.js
 */
const fs = require('fs');
const path = require('path');

const modules = [
    require('./logori_deo1_austrougarski'),
    require('./logori_deo2_ndh_ww2'),
    require('./logori_deo3_nemacki_ww2'),
    require('./logori_deo4_italijanski_bugarski_madjarski'),
    require('./logori_deo5_komunisticki'),
    require('./logori_deo6_ratovi_1991_1999'),
    require('./logori_deo7_turski'),
    require('./logori_deo8_austrougarski_2'),
    require('./logori_deo9_ndh_2'),
    require('./logori_deo10_nemacki_2'),
    require('./logori_deo11_italijanski_bugarski_madjarski_2'),
    require('./logori_deo12_komunisticki_2'),
    require('./logori_deo13_ratovi_1991_1995_hr_mus'),
    require('./logori_deo14_ovk_1998_1999'),
    require('./logori_deo15_ndh_3'),
    require('./logori_deo16_nemacki_it_kom_3'),
    require('./logori_deo17_bih_1992_1995_3'),
    require('./logori_deo18_hr_1991_1995_3'),
    require('./logori_deo19_kim_1998_1999_3'),
    require('./logori_deo20_nemacki_podlogori_4'),
    require('./logori_deo21_ww1_ww2_balkan_4'),
    require('./logori_deo22_bih_lokalni_4'),
    require('./logori_deo23_hr_kim_4')
];

const polygonsPath = path.join(__dirname, 'logori_poligoni.json');
const polygons = fs.existsSync(polygonsPath) ? JSON.parse(fs.readFileSync(polygonsPath, 'utf8')) : {};

const VALID_RAZRED = new Set([
    'хрватски',
    'бугарски',
    'њемачки',
    'турски',
    'шиптарски',
    'талијански',
    'комунистички',
    'аустроугарски',
    'маџарски',
    'муслимански'
]);

const VALID_VRSTA = new Set([
    'војни',
    'политички',
    'цивилни',
    'општи'
]);

const VALID_PODVRSTA = new Set([
    'радни',
    'сабирни',
    'за истребљење'
]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function closeRing(ring) {
    if (!Array.isArray(ring) || ring.length < 3) return ring;
    const f = ring[0], l = ring[ring.length - 1];
    if (f[0] !== l[0] || f[1] !== l[1]) return ring.concat([[f[0], f[1]]]);
    return ring;
}

const all = modules.flat();
const features = [];
const seenKeys = new Set();
const stats = { razred: {}, vrsta: {}, podvrsta: {}, geomType: { Polygon: 0, Point: 0 } };

for (let i = 0; i < all.length; i++) {
    const item = all[i];
    if (!item || typeof item !== 'object') {
        throw new Error(`Item #${i + 1} is not an object`);
    }
    const { key, opis, lng, lat, od, do: doDate, tp, tv, razred, vrsta, podvrsta, izvor } = item;

    if (!key || seenKeys.has(key)) {
        throw new Error(`Item #${i + 1} has missing or duplicate key: "${key}"`);
    }
    seenKeys.add(key);

    if (!Number.isFinite(lng) || !Number.isFinite(lat) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw new Error(`Item #${i + 1} (${key}) has invalid coordinates: [${lng}, ${lat}]`);
    }
    if (!VALID_RAZRED.has(razred)) {
        throw new Error(`Item #${i + 1} (${key}) has invalid razred: "${razred}"`);
    }
    if (!VALID_VRSTA.has(vrsta)) {
        throw new Error(`Item #${i + 1} (${key}) has invalid vrsta: "${vrsta}"`);
    }
    if (!VALID_PODVRSTA.has(podvrsta)) {
        throw new Error(`Item #${i + 1} (${key}) has invalid podvrsta: "${podvrsta}"`);
    }
    if (tp !== '0' && tp !== '1') {
        throw new Error(`Item #${i + 1} (${key}) has invalid tp: "${tp}"`);
    }
    if (tv !== '0' && tv !== '1') {
        throw new Error(`Item #${i + 1} (${key}) has invalid tv: "${tv}"`);
    }
    if (!DATE_RE.test(od) || !DATE_RE.test(doDate)) {
        throw new Error(`Item #${i + 1} (${key}) has invalid dates: ${od} .. ${doDate}`);
    }
    if (od > doDate) {
        throw new Error(`Item #${i + 1} (${key}) has od > do: ${od} > ${doDate}`);
    }
    if (!opis || opis.length > 255) {
        throw new Error(`Item #${i + 1} (${key}) opis missing or exceeds 255 chars (${opis ? opis.length : 0})`);
    }
    const decodedIzvor = izvor ? decodeURI(izvor) : '';
    if (decodedIzvor && decodedIzvor.length > 255) {
        throw new Error(`Item #${i + 1} (${key}) izvor exceeds 255 chars (${decodedIzvor.length})`);
    }

    const polyEntry = polygons[key];
    let geometry;
    let effectiveTp = tp;
    if (polyEntry && Array.isArray(polyEntry.coordinates) && polyEntry.coordinates[0] && polyEntry.coordinates[0].length >= 4) {
        geometry = {
            type: 'Polygon',
            coordinates: polyEntry.coordinates.map(closeRing)
        };
        effectiveTp = '1';
    } else {
        geometry = {
            type: 'Point',
            coordinates: [lng, lat]
        };
    }

    stats.razred[razred] = (stats.razred[razred] || 0) + 1;
    stats.vrsta[vrsta] = (stats.vrsta[vrsta] || 0) + 1;
    stats.podvrsta[podvrsta] = (stats.podvrsta[podvrsta] || 0) + 1;
    stats.geomType[geometry.type]++;

    features.push({
        type: 'Feature',
        properties: {
            key,
            opis,
            vrijeme0: od,
            vrijeme1: doDate,
            tp: effectiveTp,
            tv,
            razred,
            vrsta,
            podvrsta,
            broj: Number.isFinite(item.broj) && item.broj > 0 ? Math.round(item.broj) : 1,
            izvor: decodedIzvor || ''
        },
        geometry
    });
}

const outPath = path.join(__dirname, 'logori_za_srbe.geojson');
fs.writeFileSync(outPath, JSON.stringify({ type: 'FeatureCollection', features }, null, 2), 'utf8');

console.log(`✓ Built ${outPath} with ${features.length} camps.`);
console.log('Geometry types:', stats.geomType);
console.log('By razred:', stats.razred);
console.log('By vrsta:', stats.vrsta);
console.log('By podvrsta:', stats.podvrsta);
