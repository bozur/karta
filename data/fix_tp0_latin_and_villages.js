/**
 * Fixes all remaining tp='0' entries (194 rows, mostly Krajina & diaspora where OSM uses Latin script):
 *   1. Queries OSM Nominatim in LATIN script for the church/monastery within ~25 km -> if found, snaps to rooftop & sets tp='1'
 *   2. Otherwise queries OSM Nominatim for the exact village/town settlement center within ~25 km -> snaps into the village & keeps tp='0'
 *
 * Usage: node data/fix_tp0_latin_and_villages.js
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

function cyrToLat(s) {
    const map = {
        'А':'A','Б':'B','В':'V','Г':'G','Д':'D','Ђ':'Đ','Е':'E','Ж':'Ž','З':'Z','И':'I','Ј':'J','К':'K','Л':'L','Љ':'Lj','М':'M','Н':'N','Њ':'Nj','О':'O','П':'P','Р':'R','С':'S','Т':'T','Ћ':'Ć','У':'U','Ф':'F','Х':'H','Ц':'C','Ч':'Č','Џ':'Dž','Ш':'Š',
        'а':'a','б':'b','в':'v','г':'g','д':'d','ђ':'đ','е':'e','ж':'ž','з':'z','и':'i','ј':'j','к':'k','л':'l','љ':'lj','м':'m','н':'n','њ':'nj','о':'o','п':'p','р':'r','с':'s','т':'t','ћ':'ć','у':'u','ф':'f','х':'h','ц':'c','ч':'č','џ':'dž','ш':'š'
    };
    return String(s || '').replace(/[А-Яа-яЂђЈјЉљЊњЋћЏџ]/g, ch => map[ch] || ch);
}

function distMeters(lng1, lat1, lng2, lat2) {
    const c = Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
    return Math.hypot((lng1 - lng2) * 111320 * c, (lat1 - lat2) * 110540);
}

function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

function extractPlace(title) {
    const clean = title.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    const m = clean.match(/(?:^|\s)(?:у|на|код)\s+([А-ЯЂЈЉЊЋЏ][^\—–,]+)/);
    return m ? cyrToLat(m[1].trim()) : '';
}

async function nominatimQuery(q, origLng, origLat, mode) {
    const padLng = 0.30;
    const padLat = 0.22;
    const viewbox = `${(origLng - padLng).toFixed(4)},${(origLat + padLat).toFixed(4)},${(origLng + padLng).toFixed(4)},${(origLat - padLat).toFixed(4)}`;
    try {
        const res = await axios.get('https://nominatim.openstreetmap.org/search', {
            params: { q, format: 'json', limit: 6, viewbox, bounded: 1 },
            headers: UA,
            timeout: 15000
        });
        const items = Array.isArray(res.data) ? res.data : [];
        let best = null;
        for (const it of items) {
            const cls = String(it.class || '');
            const typ = String(it.type || '');
            if (mode === 'church') {
                const isRel =
                    (cls === 'amenity' && (typ === 'place_of_worship' || typ === 'monastery')) ||
                    (cls === 'building' && /(church|monastery|cathedral)/i.test(typ)) ||
                    (cls === 'historic' && /(monastery|church|ruins)/i.test(typ));
                if (!isRel) continue;
                if (/(katolič|župna|samostan|franjeva|catholic|baptist|lutheran|mosque|džamij)/i.test(it.display_name || '')) continue;
            } else {
                const isPlace = cls === 'place' && /(village|hamlet|town|city|suburb|neighbourhood|locality)/i.test(typ);
                if (!isPlace) continue;
            }
            const lng = Number(parseFloat(it.lon).toFixed(6));
            const lat = Number(parseFloat(it.lat).toFixed(6));
            const d = distMeters(origLng, origLat, lng, lat);
            if (d <= 25000 && (!best || d < best.d)) {
                best = { lng, lat, d, name: (it.display_name || '').slice(0, 60) };
            }
        }
        return best;
    } catch {
        return null;
    }
}

async function main() {
    let checked = 0;
    let upgradedChurch = 0;
    let snappedVillage = 0;
    let untouched = 0;

    for (const fileName of MODULE_FILES) {
        const filePath = path.join(__dirname, fileName);
        const rows = require(filePath);
        let changed = 0;

        const updatedRows = [];
        for (const row of rows) {
            const [opis, lng, lat, od, doDate, tp, tv, razred, vrsta, podvrsta, izvor] = row;
            if (tp !== '0' || vrsta === 'порушена / нестала') {
                updatedRows.push(row);
                continue;
            }

            checked++;
            const title = opis.split('—')[0].trim();
            const isDiaspora = fileName === 'crkve_deo16_dijaspora_svet.js';
            const place = extractPlace(title);

            // Step 1: Try Latin church query
            const churchQ = isDiaspora
                ? `Serbian Orthodox Church ${place || cyrToLat(title)}`
                : (place ? `Crkva ${place}` : cyrToLat(title.replace(/\([^)]*\)/g, '')));

            let hit = await nominatimQuery(churchQ, lng, lat, 'church');
            await sleep(1050);

            if (hit) {
                upgradedChurch++;
                changed++;
                updatedRows.push([opis, hit.lng, hit.lat, od, doDate, '1', tv, razred, vrsta, podvrsta, izvor]);
                continue;
            }

            // Step 2: Snap to exact village/town settlement center (keep tp='0')
            if (place) {
                hit = await nominatimQuery(place, lng, lat, 'place');
                await sleep(1050);
                if (hit && hit.d >= 100) {
                    snappedVillage++;
                    changed++;
                    updatedRows.push([opis, hit.lng, hit.lat, od, doDate, '0', tv, razred, vrsta, podvrsta, izvor]);
                    continue;
                }
            }

            untouched++;
            updatedRows.push(row);
        }

        if (changed > 0) {
            const origText = fs.readFileSync(filePath, 'utf8');
            const headerLines = origText.split('\n').filter(l => l.trim().startsWith('//')).slice(0, 2);
            const outLines = [...headerLines, 'module.exports = ['];
            updatedRows.forEach((r, idx) => {
                outLines.push(`    ${JSON.stringify(r)}${idx < updatedRows.length - 1 ? ',' : ''}`);
            });
            outLines.push('];', '');
            fs.writeFileSync(filePath, outLines.join('\n'), 'utf8');
            console.log(`Updated ${fileName}: ${changed} rows (checked=${checked}, church->tp1=${upgradedChurch}, village=${snappedVillage}, untouched=${untouched})`);
        }
    }

    console.log(`\nDONE! checked=${checked}, upgradedToChurch(tp=1)=${upgradedChurch}, snappedToVillage(tp=0)=${snappedVillage}, untouched=${untouched}`);
}

main().catch(err => {
    console.error('Failed:', err.message);
    process.exit(1);
});
