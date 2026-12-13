/**
 * Snaps approximate church/monastery coordinates in crkve_deo*.js to exact
 * OpenStreetMap building/node rooftops via Overpass API.
 *
 * Rules:
 * - Only snaps entries whose vrsta !== 'порушена / нестала'
 * - High-confidence name match within 5 km -> snap to exact OSM center (6 decimals)
 * - Unambiguous single Orthodox church/monastery match within 1.2 km (no competing OSM church within 600m) -> snap
 * - Never moves a point > 5 km (prevents wrong-town matches)
 * - Updates the source crkve_deo*.js files in place and logs every adjustment.
 *
 * Usage: node data/snap_coords_osm.js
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
    'crkve_deo17_wikidata.js',
    'crkve_deo18_lika_kordun.js',
    'crkve_deo19_banija_zapadna_slavonija.js',
    'crkve_deo20_dalmacija_bukovica_kotari.js',
    'crkve_deo21_sredisnja_severna_bosna.js'
];

// Final tiny pass: Šumadija & Pomoravlje split into 2 small tiles
const BBOXES = [
    { name: 'South Šumadija & Morava (Čačak, Kraljevo, Kruševac)', bbox: '43.4,19.8,44.05,21.55' },
    { name: 'North Šumadija & Pomoravlje (Kragujevac, Topola, Jagodina)', bbox: '44.0,19.8,44.7,21.55' }
];

const OVERPASS_URLS = [
    'https://overpass-api.de/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
];

function cyrToLat(s) {
    const map = {
        'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'ђ': 'dj', 'е': 'e', 'ж': 'z', 'з': 'z', 'и': 'i',
        'ј': 'j', 'к': 'k', 'л': 'l', 'љ': 'lj', 'м': 'm', 'н': 'n', 'њ': 'nj', 'о': 'o', 'п': 'p', 'р': 'r',
        'с': 's', 'т': 't', 'ћ': 'c', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'c', 'џ': 'dz', 'ш': 's',
        'č': 'c', 'ć': 'c', 'š': 's', 'ž': 'z', 'đ': 'dj'
    };
    return String(s || '').toLowerCase().replace(/[а-яђјљњћџčćšžđ]/g, ch => map[ch] || ch);
}

function tokenize(s) {
    const stop = new Set([
        'crkva', 'hram', 'manastir', 'saborna', 'saborni', 'srbska', 'srpska', 'pravoslavna',
        'svetog', 'svete', 'svetih', 'sveta', 'sveti', 'sv', 'u', 'kod', 'na', 'od', 'za', 'i',
        'presvete', 'gospodnjeg', 'hristovog', 'velikomucenika', 'proroka', 'apostola', 'arhidjakona',
        'oca', 'selo', 'selu', 'gornji', 'donji', 'stari', 'novi', 'veliki', 'mali', 'spc',
        'church', 'monastery', 'orthodox', 'serbian', 'saint', 'st', 'the', 'of'
    ]);
    return cyrToLat(s)
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length >= 3 && !stop.has(w));
}

function distMeters(lng1, lat1, lng2, lat2) {
    const c = Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
    return Math.hypot((lng1 - lng2) * 111320 * c, (lat1 - lat2) * 110540);
}

async function fetchBbox(name, bbox) {
    const query = `
[out:json][timeout:45];
(
  nwr["amenity"="place_of_worship"]["denomination"="serbian_orthodox"](${bbox});
  nwr["amenity"="place_of_worship"]["denomination"="orthodox"](${bbox});
  nwr["amenity"="place_of_worship"]["denomination"="eastern_orthodox"](${bbox});
  nwr["amenity"="monastery"]["denomination"~"orthodox"](${bbox});
  nwr["building"="monastery"](${bbox});
);
out center tags;
`;
    for (const url of OVERPASS_URLS) {
        try {
            console.log(`Querying Overpass (${name}) via ${new URL(url).hostname}...`);
            const res = await axios.post(url, `data=${encodeURIComponent(query)}`, {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'User-Agent': 'KartaSrbskeIstorije/1.0'
                },
                timeout: 55000
            });
            const els = res.data?.elements || [];
            console.log(`  -> ${els.length} OSM elements`);
            if (els.length > 0) return els;
        } catch (err) {
            console.warn(`  [warn] ${url}: ${err.message}`);
        }
    }
    return [];
}

function buildOsmIndex(elements) {
    const items = [];
    const seen = new Set();
    for (const el of elements) {
        const lat = el.lat ?? el.center?.lat;
        const lng = el.lon ?? el.center?.lon;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const key = `${el.type}/${el.id}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const tags = el.tags || {};
        const names = [tags.name, tags['name:sr'], tags['name:sr-Latn'], tags['alt_name'], tags['official_name']]
            .filter(Boolean)
            .join(' ');
        const denom = String(tags.denomination || '').toLowerCase();
        // Skip Catholic/Protestant/Islamic if accidentally matched via building=monastery
        if (/(catholic|protestant|lutheran|reformed|baptist|muslim|islam|sunni|jewish)/i.test(denom)) continue;
        if (/(samostan|franjeva|župna|katolič|rimokatolič|džamij)/i.test(names)) continue;

        const isMonastery = tags.amenity === 'monastery' || tags.building === 'monastery' ||
            /manastir|манастир/i.test(names);
        items.push({
            lng: Number(lng.toFixed(6)),
            lat: Number(lat.toFixed(6)),
            names,
            tokens: tokenize(names),
            isMonastery,
            isWay: el.type === 'way' || el.type === 'relation'
        });
    }
    return items;
}

function nameOverlapScore(entryTokens, osmTokens) {
    if (!entryTokens.length || !osmTokens.length) return 0;
    let matches = 0;
    for (const et of entryTokens) {
        if (osmTokens.some(ot => ot === et || (et.length >= 5 && (ot.startsWith(et.slice(0, 5)) || et.startsWith(ot.slice(0, 5)))))) {
            matches++;
        }
    }
    return matches;
}

async function main() {
    const allElements = [];
    for (const b of BBOXES) {
        const els = await fetchBbox(b.name, b.bbox);
        allElements.push(...els);
    }
    const osmItems = buildOsmIndex(allElements);
    console.log(`Indexed ${osmItems.length} Orthodox churches & monasteries from OpenStreetMap.`);
    if (osmItems.length < 500) {
        console.error('Too few OSM items returned; aborting to avoid partial update.');
        process.exit(1);
    }

    // Spatial grid (0.1 deg cells) for instant lookup
    const grid = new Map();
    for (const item of osmItems) {
        const gx = Math.floor(item.lng * 10);
        const gy = Math.floor(item.lat * 10);
        const k = `${gx},${gy}`;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(item);
    }

    function getNearby(lng, lat, maxDistMeters) {
        const gx0 = Math.floor(lng * 10);
        const gy0 = Math.floor(lat * 10);
        const out = [];
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const cell = grid.get(`${gx0 + dx},${gy0 + dy}`);
                if (!cell) continue;
                for (const item of cell) {
                    const d = distMeters(lng, lat, item.lng, item.lat);
                    if (d <= maxDistMeters) out.push({ item, d });
                }
            }
        }
        out.sort((a, b) => a.d - b.d);
        return out;
    }

    let totalRows = 0;
    let totalSnapped = 0;
    let totalAlreadyAccurate = 0;
    const samples = [];

    for (const fileName of MODULE_FILES) {
        const filePath = path.join(__dirname, fileName);
        const rows = require(filePath);
        let fileChanged = 0;

        const updatedRows = rows.map(row => {
            totalRows++;
            const [opis, lng, lat, od, doDate, tp, tv, razred, vrsta, podvrsta, izvor] = row;
            if (vrsta === 'порушена / нестала') return row;
            // Only Balkan bbox
            if (lng < 13.4 || lng > 24.6 || lat < 39.5 || lat > 47.9) return row;

            const title = opis.split('—')[0].trim();
            const entryTokens = tokenize(title);
            const isMon = razred === 'манастир';

            const nearby = getNearby(lng, lat, 4500);
            if (!nearby.length) return row;

            let best = null;

            // Pass 1: Strong name match (prefer same monastery/church type and ways over nodes)
            const nameMatches = nearby
                .map(n => ({
                    ...n,
                    score: nameOverlapScore(entryTokens, n.item.tokens),
                    sameType: n.item.isMonastery === isMon
                }))
                .filter(n => n.score >= 1 && (n.sameType || n.score >= 2))
                .sort((a, b) =>
                    (b.sameType - a.sameType) ||
                    (b.score - a.score) ||
                    (a.d - b.d)
                );

            if (nameMatches.length > 0) {
                const top = nameMatches[0];
                // Require closer distance if only 1 token matched
                if (top.score >= 2 || top.d <= 2500) {
                    best = top;
                }
            }

            // Pass 2: Unambiguous single nearby Orthodox church/monastery of same type within 1200m
            if (!best) {
                const closeSameType = nearby.filter(n => n.d <= 1200 && n.item.isMonastery === isMon);
                if (closeSameType.length === 1) {
                    best = closeSameType[0];
                } else if (closeSameType.length > 1 && closeSameType[0].d <= 250 && closeSameType[1].d > 500) {
                    best = closeSameType[0];
                }
            }

            if (!best) return row;
            if (best.d < 15) {
                totalAlreadyAccurate++;
                return row;
            }

            totalSnapped++;
            fileChanged++;
            if (samples.length < 25 || /ливн/i.test(title)) {
                samples.push({
                    title: title.slice(0, 55),
                    movedM: Math.round(best.d),
                    osmName: best.item.names.slice(0, 45),
                    from: [lng, lat],
                    to: [best.item.lng, best.item.lat]
                });
            }
            return [opis, best.item.lng, best.item.lat, od, doDate, tp, tv, razred, vrsta, podvrsta, izvor];
        });

        if (fileChanged > 0) {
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
            console.log(`  Updated ${fileName}: ${fileChanged} coordinates snapped to exact OSM rooftops`);
        }
    }

    console.log(`\nDone! Total rows=${totalRows}, Snapped=${totalSnapped}, Already<15m=${totalAlreadyAccurate}`);
    console.log('Sample snapped entries:');
    for (const s of samples) {
        console.log(`  - ${s.title} | moved ${s.movedM}m -> [${s.to[0]}, ${s.to[1]}] (OSM: ${s.osmName})`);
    }
}

main().catch(err => {
    console.error('Snap failed:', err.message);
    process.exit(1);
});
