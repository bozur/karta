/**
 * Verifies and snaps ALL remaining unsnapped coordinates (<= 4 decimals) across crkve_deo*.js
 * using:
 *   1. Serbian Wikipedia API (opensearch + coordinates prop) — fast, exact GPS for Serbian churches & monasteries
 *   2. OpenStreetMap Nominatim bounded search (within ~25 km, accepting only place_of_worship/monastery/church/historic)
 *
 * Any entry that still cannot be matched to an exact verified building coordinate is marked tp = '0'
 * (spatial approximate) so no approximate coordinate silently claims exactness.
 *
 * Usage: node data/fix_remaining_coords.js
 */
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const MODULE_FILES = [
    'crkve_deo1_rani_srednji_vek.js',
    'crkve_deo2_raska_polimlje_zapadna.js',
    'crkve_deo3_kim.js',
    'crkve_deo4_moravska_centralna_istocna.js',
    'crkve_deo5_vojvodina_fruska_gora.js',
    'crkve_deo6_cg_primorje_hercegovina.js',
    'crkve_deo7_bosna_krajina_dalmacija_slavonija.js',
    'crkve_deo8_juzna_stara_srbija_dijaspora.js',
    'crkve_deo9_srbija_zapad_jugozapad.js',
    'crkve_deo10_istocna_juzna_srbija.js',
    'crkve_deo11_kim_dodatak.js',
    'crkve_deo12_vojvodina_srem_banat_backa.js',
    'crkve_deo13_cg_boka_hercegovina_dodatak.js',
    'crkve_deo14_bosna_krajina_dalmacija_slavonija_dodatak.js',
    'crkve_deo15_makedonija_susedstvo_otete.js',
    'crkve_deo16_dijaspora_svet.js',
    'crkve_deo18_lika_kordun.js',
    'crkve_deo19_banija_zapadna_slavonija.js',
    'crkve_deo20_dalmacija_bukovica_kotari.js',
    'crkve_deo21_sredisnja_severna_bosna.js'
];

const UA = { 'User-Agent': 'KartaSrbskeIstorije/1.0 (https://karta.rs)' };

function distMeters(lng1, lat1, lng2, lat2) {
    const c = Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
    return Math.hypot((lng1 - lng2) * 111320 * c, (lat1 - lat2) * 110540);
}

function cleanQueryTitle(opis) {
    return opis
        .split('—')[0]
        .replace(/\([^)]*\)/g, ' ')
        .replace(/Србск/g, 'Српск')
        .replace(/србск/g, 'српск')
        .replace(/\s+/g, ' ')
        .trim();
}

function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

// Fast lookup on sr.wikipedia.org for exact article coordinates within 30 km
async function lookupSrWiki(queryTitle, origLng, origLat) {
    try {
        const res = await axios.get('https://sr.wikipedia.org/w/api.php', {
            params: {
                action: 'query',
                generator: 'search',
                gsrsearch: queryTitle,
                gsrlimit: 4,
                prop: 'coordinates',
                colimit: 4,
                format: 'json'
            },
            headers: UA,
            timeout: 15000
        });
        const pages = Object.values(res.data?.query?.pages || {});
        let best = null;
        for (const p of pages) {
            const c = p.coordinates?.[0];
            if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lon)) continue;
            const d = distMeters(origLng, origLat, c.lon, c.lat);
            // Must be within 30 km and title must look like a church/monastery
            if (d <= 30000 && /(манастир|црква|храм|лавра|богородиц|светог|свете|светих|света)/i.test(p.title)) {
                if (!best || d < best.d) {
                    best = { lng: Number(c.lon.toFixed(6)), lat: Number(c.lat.toFixed(6)), d, source: `sr.wiki: ${p.title}` };
                }
            }
        }
        return best;
    } catch {
        return null;
    }
}

// Bounded Nominatim search within ~22 km, strictly accepting only religious/historic buildings
async function lookupNominatim(queryTitle, origLng, origLat) {
    const padLng = 0.25;
    const padLat = 0.20;
    const viewbox = `${(origLng - padLng).toFixed(4)},${(origLat + padLat).toFixed(4)},${(origLng + padLng).toFixed(4)},${(origLat - padLat).toFixed(4)}`;
    try {
        const res = await axios.get('https://nominatim.openstreetmap.org/search', {
            params: {
                q: queryTitle,
                format: 'json',
                limit: 5,
                viewbox,
                bounded: 1
            },
            headers: UA,
            timeout: 15000
        });
        const items = Array.isArray(res.data) ? res.data : [];
        let best = null;
        for (const it of items) {
            const cls = String(it.class || '');
            const typ = String(it.type || '');
            const isReligious =
                (cls === 'amenity' && (typ === 'place_of_worship' || typ === 'monastery')) ||
                (cls === 'building' && (typ === 'church' || typ === 'monastery' || typ === 'cathedral' || typ === 'chapel')) ||
                (cls === 'historic' && /(monastery|church|ruins|monument)/i.test(typ));
            if (!isReligious) continue;
            const lng = Number(parseFloat(it.lon).toFixed(6));
            const lat = Number(parseFloat(it.lat).toFixed(6));
            const d = distMeters(origLng, origLat, lng, lat);
            if (d <= 25000 && (!best || d < best.d)) {
                best = { lng, lat, d, source: `OSM: ${(it.display_name || '').slice(0, 55)}` };
            }
        }
        return best;
    } catch {
        return null;
    }
}

async function main() {
    let checked = 0;
    let fixedWiki = 0;
    let fixedOsm = 0;
    let markedApprox = 0;
    const examples = [];

    for (const fileName of MODULE_FILES) {
        const filePath = path.join(__dirname, fileName);
        const rows = require(filePath);
        let changed = 0;

        const updatedRows = [];
        for (const row of rows) {
            const [opis, lng, lat, od, doDate, tp, tv, razred, vrsta, podvrsta, izvor] = row;
            const dec = (String(lng).split('.')[1] || '').length;
            if (dec > 4 || vrsta === 'порушена / нестала') {
                updatedRows.push(row);
                continue;
            }

            checked++;
            const q = cleanQueryTitle(opis);

            // Try Nominatim first for exact rooftop, then sr.wikipedia
            let hit = await lookupNominatim(q, lng, lat);
            await sleep(1050); // respect Nominatim 1 req/s rate limit

            if (hit) {
                fixedOsm++;
                changed++;
                if (examples.length < 25 || /тавна/i.test(q)) {
                    examples.push({ q: q.slice(0, 50), movedM: Math.round(hit.d), src: hit.source });
                }
                updatedRows.push([opis, hit.lng, hit.lat, od, doDate, '1', tv, razred, vrsta, podvrsta, izvor]);
                continue;
            }

            hit = await lookupSrWiki(q, lng, lat);
            if (hit) {
                fixedWiki++;
                changed++;
                if (examples.length < 25 || /тавна/i.test(q)) {
                    examples.push({ q: q.slice(0, 50), movedM: Math.round(hit.d), src: hit.source });
                }
                updatedRows.push([opis, hit.lng, hit.lat, od, doDate, '1', tv, razred, vrsta, podvrsta, izvor]);
                continue;
            }

            // Still not matched to an exact OSM/Wiki building -> mark tp='0' honestly
            if (tp !== '0') {
                markedApprox++;
                changed++;
                updatedRows.push([opis, lng, lat, od, doDate, '0', tv, razred, vrsta, podvrsta, izvor]);
            } else {
                updatedRows.push(row);
            }
        }

        if (changed > 0) {
            const origText = fs.readFileSync(filePath, 'utf8');
            const headerLines = origText.split('\n').filter(l => l.trim().startsWith('//')).slice(0, 2);
            const outLines = [
                ...headerLines,
                'module.exports = ['
            ];
            updatedRows.forEach((r, idx) => {
                outLines.push(`    ${JSON.stringify(r)}${idx < updatedRows.length - 1 ? ',' : ''}`);
            });
            outLines.push('];', '');
            fs.writeFileSync(filePath, outLines.join('\n'), 'utf8');
            console.log(`Updated ${fileName}: ${changed} rows verified/updated (progress: checked=${checked}, osm=${fixedOsm}, wiki=${fixedWiki}, approx=${markedApprox})`);
        } else {
            console.log(`Checked ${fileName}: no changes (checked=${checked})`);
        }
    }

    console.log(`\nFINISHED! checked=${checked}, fixedOsm=${fixedOsm}, fixedWiki=${fixedWiki}, markedApprox(tp=0)=${markedApprox}`);
    console.log('Sample fixes:');
    for (const ex of examples) {
        console.log(`  - ${ex.q} | moved ${ex.movedM}m | ${ex.src}`);
    }
}

main().catch(err => {
    console.error('Failed:', err.message);
    process.exit(1);
});
