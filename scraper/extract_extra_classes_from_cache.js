/**
 * extract_extra_classes_from_cache.js
 * Izvlaci 10 dodatnih razreda (16..25) iz svih 103 kesiranih OSM fajlova za celu Evropu:
 *   16: морав (morav, moraw)
 *   17: слав / слов (slav, slov, slaw, schlaw)
 *   18: авар (avar)
 *   19: сармат (sarmat)
 *   20: скит / сцит (skit, scyt, scyth — bez beloruskog Шчыт!)
 *   21: куман (kuman, cuman)
 *   22: черкез (čerkez, cherkez, čerkes, cherkes, tcherkes, cirkas)
 *   23: катал / цатал (katal, catal — bez turskog Чатал i madj. Katalin!)
 *   24: алб (alb)
 *   25: угар / бугар / хунгар (ugar u reci ili ungar/hungar/bulgar/bolgar/bugar — bez strugar/lugar/sugar)
 *
 * Izlazi:
 *   data/toponimi_dodatni_razredi.geojson
 *   data/toponimi_dodatni_razredi.xlsx
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const ROOT_DIR = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const CACHE_DIR = path.join(__dirname, 'toponyms_cache');

const LATIN_TO_CYRL_COUNTRIES = new Set(['ME', 'RS', 'BA', 'HR', 'MK']);

const RAZRED_LABELS = {
    '16': 'морав',
    '17': 'слав / слов',
    '18': 'авар',
    '19': 'сармат',
    '20': 'скит / сцит',
    '21': 'куман',
    '22': 'черкез',
    '23': 'катал / цатал',
    '24': 'алб',
    '25': 'угар / бугар / хунгар'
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

const RULES = [
    { id: '19', test: w => /^sarmat/.test(w) },
    { id: '21', test: w => /^(kuman|cuman)/.test(w) },
    { id: '22', test: w => /^(čerkez|cherkez|čerkes|cherkes|tcherkes|cirkas|cerkez)/.test(w) },
    { id: '18', test: w => /^avar/.test(w) },
    { id: '20', test: w => /^(skit|scyt|scyth)/.test(w) },
    { id: '16', test: w => /^(morav|moraw)/.test(w) },
    { id: '17', test: w => /^(slav|slov|slaw|schlaw)/.test(w) },
    { id: '23', test: w => /^(katal|catal)/.test(w) && !/^katalin/.test(w) },
    { id: '25', test: w => (/ugar/.test(w) || /^(ungar|hungar|bulgar|bolgar|bugar)/.test(w)) && !/^(strugar|stugar|sugar|cougar|jugar|lugar|pugar|fugar|dugar|cugar)/.test(w) },
    { id: '24', test: w => /^alb/.test(w) }
];

function matchExtraRazred(...names) {
    for (const raw of names) {
        if (!raw) continue;
        const norm = normalizeForMatch(raw);
        const words = norm.split(/[^a-zšžčă]+/).filter(Boolean);
        for (const rule of RULES) {
            for (const w of words) {
                if (w.length < 3) continue;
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
    console.log(`Skeniranje ${ptsFiles.length} kesiranih OSM fajlova za 10 dodatnih razreda (16..25)...`);

    const seenNodeIds = new Set();
    const rawMatches = [];

    for (const f of ptsFiles) {
        const ccMatch = f.match(/^osm_([A-Z_]+)_t\d+_pts\.json$/);
        const cc = ccMatch ? ccMatch[1] : 'EU';
        const data = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, f), 'utf8'));
        for (const el of (data.elements || [])) {
            if (el.type !== 'node' || el.lat == null || el.lon == null || !el.tags?.name) continue;
            if (seenNodeIds.has(el.id)) continue;
            const m = matchExtraRazred(el.tags.name, el.tags['name:sr'], el.tags['name:en'], el.tags.int_name);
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
                lat: Number(el.lat.toFixed(6)), lon: Number(el.lon.toFixed(6))
            });
        }
    }

    // Spatial grid dedup (<500m isti razred)
    const grid = new Map();
    const deduped = [];
    for (const c of rawMatches) {
        const gLat = Math.floor(c.lat * 20), gLon = Math.floor(c.lon * 20);
        let dup = false;
        for (let dLat = -1; dLat <= 1 && !dup; dLat++) {
            for (let dLon = -1; dLon <= 1 && !dup; dLon++) {
                const bucket = grid.get(`${gLat + dLat}:${gLon + dLon}`);
                if (!bucket) continue;
                for (const d of bucket) {
                    if (d.razred === c.razred && distanceMeters(d.lat, d.lon, c.lat, c.lon) < 500) {
                        dup = true; break;
                    }
                }
            }
        }
        if (dup) continue;
        const k = `${gLat}:${gLon}`;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(c);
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

    const geoOut = path.join(DATA_DIR, 'toponimi_dodatni_razredi.geojson');
    fs.writeFileSync(geoOut, JSON.stringify({ type: 'FeatureCollection', features }, null, 2));

    const xlsxOut = path.join(DATA_DIR, 'toponimi_dodatni_razredi.xlsx');
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelRows);
    ws['!cols'] = [
        { wch: 8 }, { wch: 28 }, { wch: 26 }, { wch: 7 }, { wch: 24 },
        { wch: 14 }, { wch: 6 }, { wch: 11 }, { wch: 8 }, { wch: 11 },
        { wch: 7 }, { wch: 46 }, { wch: 10 }, { wch: 10 }
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Dodatni_Razredi');
    XLSX.writeFile(wb, xlsxOut);

    const byR = {};
    for (const r of deduped) {
        (byR[r.razred] = byR[r.razred] || []).push(`${r.opis} (${r.cc})`);
    }
    console.log(`\nGOTOVO! Ukupno pronadjeno ${deduped.length} toponima za razrede 16..25:`);
    for (const k of ['16', '17', '18', '19', '20', '21', '22', '23', '24', '25']) {
        const arr = byR[k] || [];
        console.log(`  [${k}] ${RAZRED_LABELS[k]}: ${arr.length}  | primeri: ${arr.slice(0, 6).join(', ')}`);
    }
    console.log(`GeoJSON: ${geoOut}`);
    console.log(`Excel:   ${xlsxOut}`);
}

main();
