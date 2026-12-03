/**
 * extract_new_classes_from_cache.js
 * Brzo lokalno skeniranje SVIH 37 kesiranih evropskih oblasti u scraper/toponyms_cache/
 * (nula mrezne potrosnje za tacke/vrhove!) radi izvlacenja:
 *   - razred 0 (dopuna): sorb, zerb, zirb, zorb (npr. Zerbst, Zörbig, Sorbisch...)
 *   - razred 10: хрв / харв / хорв / хурв (hrv, harv, horv, hurv, chrv, charv, chorv, churv)
 *   - razred 11: далм / делм / длм (dalm, delm, dlm)
 *   - razred 12: макед / мацед (maked, maced)
 *   - razred 13: рас / раш (ras, raš)
 *   - razred 14: дард (dard)
 *   - razred 15: трач / трак (trac, trak, trač, thrac, thrak)
 *
 * Izlazi:
 *   data/toponimi_novi_razredi.geojson
 *   data/toponimi_novi_razredi.xlsx
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const ROOT_DIR = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_DIR = path.join(ROOT_DIR, 'database');
const CACHE_DIR = path.join(__dirname, 'toponyms_cache');

const LATIN_TO_CYRL_COUNTRIES = new Set(['ME', 'RS', 'BA', 'HR', 'MK']);

const RAZRED_LABELS = {
    '0': 'срб / серб / сирб / сорб / зерб',
    '10': 'хрв / харв / хорв / хурв',
    '11': 'далм / делм / длм',
    '12': 'макед / мацед',
    '13': 'рас / раш',
    '14': 'дард',
    '15': 'трач / трак'
};

const VRSTA_LABELS = { '0': 'вода', '1': 'равница', '2': 'узвишење' };
const PODVRSTA_LABELS = { '0': 'мјесто', '1': 'ријека', '2': 'језеро', '3': 'море', '4': 'област', '5': 'планина' };

const CYR_TO_LAT = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'ђ': 'dj', 'е': 'e', 'ё': 'e', 'є': 'e',
    'ж': 'ž', 'з': 'z', 'и': 'i', 'і': 'i', 'ї': 'i', 'й': 'j', 'ј': 'j', 'к': 'k', 'л': 'l',
    'љ': 'lj', 'м': 'm', 'н': 'n', 'њ': 'nj', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't',
    'ћ': 'c', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'č', 'џ': 'dz', 'ш': 'š', 'щ': 'št',
    'ъ': 'ă', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'ju', 'я': 'ja', 'ў': 'u', 'ґ': 'g'
};

const GRK_TO_LAT = {
    'α': 'a', 'ά': 'a', 'β': 'v', 'γ': 'g', 'δ': 'd', 'ε': 'e', 'έ': 'e', 'ζ': 'z',
    'η': 'i', 'ή': 'i', 'θ': 'th', 'ι': 'i', 'ί': 'i', 'ϊ': 'i', 'ΐ': 'i', 'κ': 'k',
    'λ': 'l', 'μ': 'm', 'ν': 'n', 'ξ': 'x', 'ο': 'o', 'ό': 'o', 'π': 'p', 'ρ': 'r',
    'σ': 's', 'ς': 's', 'τ': 't', 'υ': 'y', 'ύ': 'y', 'ϋ': 'y', 'ΰ': 'y', 'φ': 'f',
    'χ': 'h', 'ψ': 'ps', 'ω': 'o', 'ώ': 'o'
};

function normalizeForMatch(str) {
    if (!str) return '';
    let s = String(str).toLowerCase();
    s = s.replace(/[âî]/g, 'i');
    s = s.replace(/š/g, '\uE001').replace(/ž/g, '\uE002').replace(/č/g, '\uE003');
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    s = s.replace(/\uE001/g, 'š').replace(/\uE002/g, 'ž').replace(/\uE003/g, 'č');
    s = s.replace(/ł/g, 'l').replace(/đ/g, 'dj').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae');
    let out = '';
    for (const ch of s) {
        if (CYR_TO_LAT[ch] !== undefined) out += CYR_TO_LAT[ch];
        else if (GRK_TO_LAT[ch] !== undefined) out += GRK_TO_LAT[ch];
        else out += ch;
    }
    return out;
}

const FALSE_POS = new Set([
    'track', 'tracks', 'tract', 'tracts', 'tractor', 'traktor', 'trakt', 'trachten',
    'rasen', 'rast', 'rastplatz', 'raststatte', 'raststation', 'rasadnik', 'raskrsnica',
    'raskrizje', 'raspad', 'rascruce', 'rassemblement', 'rassegna', 'rastatt',
    'rasten', 'raste', 'rasenplatz', 'rasthaus', 'rasthof'
]);

const NEW_RULES = [
    { id: '0', test: w => /^(sorb|zerb|zirb|zorb)/.test(w) },
    { id: '10', test: w => /^(hrv|harv|horv|hurv|chrv|charv|chorv|churv)/.test(w) },
    { id: '11', test: w => /^(dalm|delm|dlm)/.test(w) },
    { id: '12', test: w => /^(maked|maced)/.test(w) },
    { id: '14', test: w => /^dard/.test(w) },
    { id: '15', test: w => /^(trac|trak|trač|thrac|thrak)/.test(w) && !/^(track|tract|trakt|tracht|tracet)/.test(w) },
    { id: '13', test: w => /^(ras|raš)/.test(w) && !/^(rasen|rast|rasad|raskr|raspad|rasse|rastr|rasch)/.test(w) }
];

function matchNewRazred(...names) {
    for (const raw of names) {
        if (!raw) continue;
        const norm = normalizeForMatch(raw);
        const words = norm.split(/[^a-zšžčă]+/).filter(Boolean);
        for (const rule of NEW_RULES) {
            for (const w of words) {
                if (w.length < 3 || FALSE_POS.has(w)) continue;
                if (rule.test(w)) return { razred: rule.id, matchedToken: w };
            }
        }
    }
    return null;
}

function hasCyrillic(s) { return /[\u0400-\u04FF]/.test(s || ''); }
function hasGreek(s) { return /[\u0370-\u03FF]/.test(s || ''); }
function isForeignLatinWord(text) {
    if (!text) return false;
    return /[qwxäöüßàéèêëíìîïóòôúùûñçőűăâîșțłńśźżąćęřěů]/i.test(text) ||
        /(sh|th|dh|xh|gj|zh|ll|rr)/i.test(text) ||
        /\b(maja|kodra|mali|gjiri|kulmi|stanet|lugu|lugut|lugit|fusha|liqeni|lumi|të|së)\b/i.test(text) ||
        /\s(i|e)\s/i.test(text);
}

function srLatinToCyrillic(text) {
    let s = String(text);
    for (const [l, c] of [['Dž', 'Џ'], ['DŽ', 'Џ'], ['dž', 'џ'], ['Lj', 'Љ'], ['LJ', 'Љ'], ['lj', 'љ'], ['Nj', 'Њ'], ['NJ', 'Њ'], ['nj', 'њ']]) {
        s = s.split(l).join(c);
    }
    const map = {
        A: 'А', B: 'Б', V: 'В', G: 'Г', D: 'Д', Đ: 'Ђ', E: 'Е', Ž: 'Ж', Z: 'З', I: 'И',
        J: 'Ј', K: 'К', L: 'Л', M: 'М', N: 'Н', O: 'О', P: 'П', R: 'Р', S: 'С', T: 'Т',
        Ć: 'Ћ', U: 'У', F: 'Ф', H: 'Х', C: 'Ц', Č: 'Ч', Š: 'Ш',
        a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', đ: 'ђ', e: 'е', ž: 'ж', z: 'з', i: 'и',
        j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т',
        ć: 'ћ', u: 'у', f: 'ф', h: 'х', c: 'ц', č: 'ч', š: 'ш'
    };
    return [...s].map(ch => map[ch] || ch).join('');
}

function buildOpis(tags, cc) {
    if (tags['name:sr'] && hasCyrillic(tags['name:sr'])) return tags['name:sr'].trim().slice(0, 255);
    const raw = (tags.name || '').trim();
    if (!raw) return '';
    if (hasCyrillic(raw)) return raw.slice(0, 255);
    if (LATIN_TO_CYRL_COUNTRIES.has(cc) && !isForeignLatinWord(raw)) return srLatinToCyrillic(raw).slice(0, 255);
    if (hasGreek(raw)) {
        const alt = tags['name:en'] || tags.int_name;
        if (alt && alt !== raw) return `${raw} (${alt})`.slice(0, 255);
    }
    return raw.slice(0, 255);
}

function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function main() {
    const ptsFiles = fs.readdirSync(CACHE_DIR).filter(f => /^osm_.*_pts\.json$/.test(f)).sort();
    console.log(`Skeniranje ${ptsFiles.length} kesiranih OSM fajlova za celu Evropu...`);

    const seenNodeIds = new Set();
    const rawMatches = [];

    for (const f of ptsFiles) {
        const ccMatch = f.match(/^osm_([A-Z_]+)_t\d+_pts\.json$/);
        const cc = ccMatch ? ccMatch[1] : 'EU';
        const data = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, f), 'utf8'));
        for (const el of (data.elements || [])) {
            if (el.type !== 'node' || el.lat == null || el.lon == null || !el.tags?.name) continue;
            if (seenNodeIds.has(el.id)) continue;
            const m = matchNewRazred(el.tags.name, el.tags['name:sr'], el.tags['name:en'], el.tags.int_name);
            if (!m) continue;
            seenNodeIds.add(el.id);

            const isPeak = el.tags.natural === 'peak';
            const podvrsta = isPeak ? '5' : '0';
            let ele = null;
            if (el.tags.ele) {
                const em = String(el.tags.ele).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
                if (em) ele = parseFloat(em[0]);
            }
            const vrsta = (isPeak || (ele != null && ele >= 500)) ? '2' : '1';
            const opis = buildOpis(el.tags, cc);
            if (!opis) continue;

            let izvor = '';
            if (el.tags.wikipedia) {
                const [lang, title] = el.tags.wikipedia.split(':');
                if (lang && title) izvor = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
            }
            if (!izvor && el.tags.wikidata) izvor = `https://www.wikidata.org/wiki/${el.tags.wikidata}`;
            if (!izvor) izvor = `https://www.openstreetmap.org/node/${el.id}`;

            rawMatches.push({
                cc, opis, original_name: el.tags.name,
                razred: m.razred, matchedToken: m.matchedToken,
                vrsta, podvrsta, ele, izvor: izvor.slice(0, 255),
                lat: Number(el.lat.toFixed(6)), lon: Number(el.lon.toFixed(6)),
                geomSource: isPeak ? 'osm_peak_point' : 'osm_point'
            });
        }
    }

    // Spatial dedup (<500m isti razred)
    const deduped = [];
    for (const c of rawMatches) {
        if (deduped.some(d => d.razred === c.razred && distanceMeters(d.lat, d.lon, c.lat, c.lon) < 500)) continue;
        deduped.push(c);
    }

    const features = deduped.map(item => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [item.lon, item.lat] },
        properties: {
            opis: item.opis, vrsta: item.vrsta, podvrsta: item.podvrsta,
            razred: item.razred, izvor: item.izvor, stanje: '1', dodao: 1, tv: '0'
        }
    }));

    const excelRows = deduped.map(item => ({
        zemlja: item.cc,
        opis: item.opis,
        original_name: item.original_name,
        razred: item.razred,
        razred_naziv: RAZRED_LABELS[item.razred],
        matched_token: item.matchedToken,
        vrsta: item.vrsta,
        vrsta_naziv: VRSTA_LABELS[item.vrsta],
        podvrsta: item.podvrsta,
        podvrsta_naziv: PODVRSTA_LABELS[item.podvrsta],
        ele_m: item.ele != null ? Math.round(item.ele) : '',
        izvor: item.izvor,
        lat: item.lat,
        lon: item.lon
    })).sort((a, b) => Number(a.razred) - Number(b.razred) || a.zemlja.localeCompare(b.zemlja) || a.opis.localeCompare(b.opis, 'sr'));

    const geoOut = path.join(DATA_DIR, 'toponimi_novi_razredi.geojson');
    fs.writeFileSync(geoOut, JSON.stringify({ type: 'FeatureCollection', features }, null, 2));

    const xlsxOut = path.join(DATA_DIR, 'toponimi_novi_razredi.xlsx');
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelRows);
    ws['!cols'] = [
        { wch: 8 }, { wch: 28 }, { wch: 26 }, { wch: 7 }, { wch: 28 },
        { wch: 14 }, { wch: 6 }, { wch: 11 }, { wch: 8 }, { wch: 11 },
        { wch: 7 }, { wch: 46 }, { wch: 10 }, { wch: 10 }
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Novi_Razredi');
    XLSX.writeFile(wb, xlsxOut);

    const byR = {};
    for (const r of deduped) {
        (byR[r.razred] = byR[r.razred] || []).push(`${r.opis} (${r.cc})`);
    }
    console.log(`\nGOTOVO! Ukupno pronadjeno ${deduped.length} novih toponima za nove razrede + zerb/sorb:`);
    for (const k of ['0', '10', '11', '12', '13', '14', '15']) {
        const arr = byR[k] || [];
        console.log(`  [${k}] ${RAZRED_LABELS[k]}: ${arr.length}  | primeri: ${arr.slice(0, 8).join(', ')}`);
    }
    console.log(`GeoJSON: ${geoOut}`);
    console.log(`Excel:   ${xlsxOut}`);
}

main();
