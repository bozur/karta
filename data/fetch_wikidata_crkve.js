/**
 * Fetches verified Serbian Orthodox churches and monasteries with GPS coordinates
 * and inception dates from Wikidata SPARQL, filters out non-Serbian / chapels / duplicates,
 * and writes data/crkve_deo17_wikidata.js in the standard 11-field format.
 *
 * Usage: node data/fetch_wikidata_crkve.js
 */
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const EXISTING_MODULES = [
    './crkve_deo1_rani_srednji_vek',
    './crkve_deo2_raska_polimlje_zapadna',
    './crkve_deo3_kim',
    './crkve_deo4_moravska_centralna_istocna',
    './crkve_deo5_vojvodina_fruska_gora',
    './crkve_deo6_cg_primorje_hercegovina',
    './crkve_deo7_bosna_krajina_dalmacija_slavonija',
    './crkve_deo8_juzna_stara_srbija_dijaspora',
    './crkve_deo9_srbija_zapad_jugozapad',
    './crkve_deo10_istocna_juzna_srbija',
    './crkve_deo11_kim_dodatak',
    './crkve_deo12_vojvodina_srem_banat_backa',
    './crkve_deo13_cg_boka_hercegovina_dodatak',
    './crkve_deo14_bosna_krajina_dalmacija_slavonija_dodatak',
    './crkve_deo15_makedonija_susedstvo_otete',
    './crkve_deo16_dijaspora_svet'
];

const SPARQL_URL = 'https://query.wikidata.org/sparql';
const HEADERS = {
    'Accept': 'application/sparql-results+json',
    'User-Agent': 'KartaSrbskeIstorije/1.0 (https://karta.rs; contact@karta.rs)'
};

async function runSparql(query, label) {
    console.log(`Running SPARQL query: ${label}...`);
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await axios.get(SPARQL_URL, {
                params: { query, format: 'json' },
                headers: HEADERS,
                timeout: 45000
            });
            const rows = res.data?.results?.bindings || [];
            console.log(`  -> ${rows.length} raw bindings`);
            return rows;
        } catch (err) {
            console.warn(`  [attempt ${attempt}] ${err.message}`);
            if (attempt === 3) return [];
            await new Promise(r => setTimeout(r, 2000 * attempt));
        }
    }
    return [];
}

// Query 1: Explicitly Serbian Orthodox Church (P140 = Q188814) with coordinates & inception
const QUERY_SPC = `
SELECT DISTINCT ?item ?labelSr ?descSr ?coord ?inception ?precision ?type ?srWiki WHERE {
  ?item wdt:P140 wd:Q188814 ;
        wdt:P625 ?coord ;
        p:P571/psv:P571 ?timeNode .
  ?timeNode wikibase:timeValue ?inception ;
            wikibase:timePrecision ?precision .
  OPTIONAL { ?item wdt:P31 ?type . }
  OPTIONAL { ?srWiki schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> . }
  OPTIONAL { ?item rdfs:label ?labelSr . FILTER(LANG(?labelSr) = "sr") }
  OPTIONAL { ?item schema:description ?descSr . FILTER(LANG(?descSr) = "sr") }
}
LIMIT 3000
`;

// Query 2: Churches (Q16970) and Monasteries (Q44613) in Serbia (Q403) with coordinates & inception
const QUERY_SRB = `
SELECT DISTINCT ?item ?labelSr ?descSr ?coord ?inception ?precision ?type ?srWiki WHERE {
  VALUES ?type { wd:Q16970 wd:Q44613 wd:Q317557 wd:Q2977 wd:Q108325 }
  ?item wdt:P17 wd:Q403 ;
        wdt:P31 ?type ;
        wdt:P625 ?coord ;
        p:P571/psv:P571 ?timeNode .
  ?timeNode wikibase:timeValue ?inception ;
            wikibase:timePrecision ?precision .
  ?srWiki schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> .
  FILTER NOT EXISTS { ?item wdt:P140 wd:Q9592 . }
  FILTER NOT EXISTS { ?item wdt:P140 wd:Q1841 . }
  FILTER NOT EXISTS { ?item wdt:P140 wd:Q432 . }
  FILTER NOT EXISTS { ?item wdt:P140 wd:Q23540 . }
  FILTER NOT EXISTS { ?item wdt:P140 wd:Q75809 . }
  OPTIONAL { ?item rdfs:label ?labelSr . FILTER(LANG(?labelSr) = "sr") }
  OPTIONAL { ?item schema:description ?descSr . FILTER(LANG(?descSr) = "sr") }
}
LIMIT 3000
`;

// Query 3: Churches & Monasteries in Montenegro (Q236), BiH (Q225), Croatia (Q224), North Macedonia (Q221) with sr.wikipedia & Eastern Orthodoxy / SPC
const QUERY_REGION = `
SELECT DISTINCT ?item ?labelSr ?descSr ?coord ?inception ?precision ?type ?srWiki WHERE {
  VALUES ?country { wd:Q236 wd:Q225 wd:Q224 wd:Q221 }
  VALUES ?type { wd:Q16970 wd:Q44613 wd:Q317557 wd:Q2977 }
  ?item wdt:P17 ?country ;
        wdt:P31 ?type ;
        wdt:P625 ?coord ;
        p:P571/psv:P571 ?timeNode .
  ?timeNode wikibase:timeValue ?inception ;
            wikibase:timePrecision ?precision .
  ?srWiki schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> .
  FILTER NOT EXISTS { ?item wdt:P140 wd:Q9592 . }
  FILTER NOT EXISTS { ?item wdt:P140 wd:Q1841 . }
  FILTER NOT EXISTS { ?item wdt:P140 wd:Q432 . }
  OPTIONAL { ?item rdfs:label ?labelSr . FILTER(LANG(?labelSr) = "sr") }
  OPTIONAL { ?item schema:description ?descSr . FILTER(LANG(?descSr) = "sr") }
}
LIMIT 3000
`;

// Query 4: Serbian Orthodox churches & monasteries in Serbia that have P31 = Eastern Orthodox church building (Q2031836) or Serbian Orthodox monastery
const QUERY_ORTHODOX_SRB = `
SELECT DISTINCT ?item ?labelSr ?descSr ?coord ?inception ?precision ?type ?srWiki WHERE {
  VALUES ?type { wd:Q2031836 wd:Q1007870 wd:Q24398318 wd:Q160742 }
  VALUES ?country { wd:Q403 wd:Q236 wd:Q225 wd:Q224 }
  ?item wdt:P17 ?country ;
        wdt:P31 ?type ;
        wdt:P625 ?coord ;
        p:P571/psv:P571 ?timeNode .
  ?timeNode wikibase:timeValue ?inception ;
            wikibase:timePrecision ?precision .
  OPTIONAL { ?srWiki schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> . }
  OPTIONAL { ?item rdfs:label ?labelSr . FILTER(LANG(?labelSr) = "sr") }
  OPTIONAL { ?item schema:description ?descSr . FILTER(LANG(?descSr) = "sr") }
}
LIMIT 3000
`;

const EXCLUDE_RE = /(католичк|римокатоличк|жупна црква|самостан|фрањевачк|бенедиктин|евангеличк|протестант|реформат|калвинист|словачка евангеличка|баптист|адвентист|синагог|џамиј|мечет|капела|капелица|звоник|гробљанска капела|костурница|споменик|румунска православна|грчка православна|бугарска православна|руска православна|украјинска|гркокатоличк|унијатск)/i;

const INCLUDE_HINT_RE = /(црква|храм|манастир|светог|свете|светих|света|богородиц|вазнесењ|успењ|преображењ|тројиц|ваведењ|благовештењ|архангел|рођењ|покров|сабор|лазариц|петковиц)/i;

function parsePoint(wkt) {
    const m = String(wkt || '').match(/Point\(([-\d.]+)\s+([-\d.]+)\)/i);
    if (!m) return null;
    const lng = Number(parseFloat(m[1]).toFixed(4));
    const lat = Number(parseFloat(m[2]).toFixed(4));
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    return [lng, lat];
}

function toRoman(num) {
    const pairs = [[21, 'XXI'], [20, 'XX'], [19, 'XIX'], [18, 'XVIII'], [17, 'XVII'], [16, 'XVI'], [15, 'XV'], [14, 'XIV'], [13, 'XIII'], [12, 'XII'], [11, 'XI'], [10, 'X'], [9, 'IX'], [8, 'VIII'], [7, 'VII'], [6, 'VI'], [5, 'V'], [4, 'IV']];
    for (const [v, r] of pairs) if (v === num) return r;
    return String(num);
}

function parseInception(isoStr, precisionVal) {
    const m = String(isoStr || '').match(/^\+?(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const year = parseInt(m[1], 10);
    if (year < 350 || year > 2026) return null;
    const prec = parseInt(precisionVal, 10) || 9;

    // Century precision (7) or decade precision (8)
    if (prec <= 7) {
        const cent = Math.floor((year - 1) / 100) + 1;
        const mid = (cent - 1) * 100 + 50;
        return {
            od: `${String(mid).padStart(4, '0')}-01-01`,
            doDate: `${String(mid).padStart(4, '0')}-12-31`,
            tv: '0',
            note: `оквирно ${toRoman(cent)} век`
        };
    }
    if (prec === 8) {
        const startY = Math.floor(year / 10) * 10;
        const endY = Math.min(2026, startY + 9);
        return {
            od: `${String(startY).padStart(4, '0')}-01-01`,
            doDate: `${String(endY).padStart(4, '0')}-12-31`,
            tv: '0',
            note: `оквирно ${startY}-их`
        };
    }
    // Year (9) or day (11)
    const yStr = String(year).padStart(4, '0');
    // Round centuries like 1300, 1400, 1500, 1600 are often approximate on Wikidata
    const isRoundCentury = year < 1900 && year % 100 === 0;
    return {
        od: `${yStr}-01-01`,
        doDate: `${yStr}-12-31`,
        tv: isRoundCentury ? '0' : '1',
        note: isRoundCentury ? `оквирно ${year}` : `${year}`
    };
}

function normalizeName(s) {
    return String(s || '')
        .toLowerCase()
        .replace(/[„“”"'().,;:—–-]/g, ' ')
        .replace(/\b(манастир|црква|храм|саборна|саборни|србска|српска|православна|светог|свете|светих|света|св|у|код|на)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function distMeters(lng1, lat1, lng2, lat2) {
    const cosLat = Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
    const dx = (lng1 - lng2) * 111320 * cosLat;
    const dy = (lat1 - lat2) * 110540;
    return Math.sqrt(dx * dx + dy * dy);
}

function smartTrim(text, maxLen) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (s.length <= maxLen) return s;
    return s.slice(0, maxLen - 1).replace(/[,;:\s]+$/, '') + '…';
}

function srbOrthography(s) {
    return String(s || '')
        .replace(/Српск/g, 'Србск')
        .replace(/српск/g, 'србск');
}

async function main() {
    // Load existing curated entries for deduplication
    const existing = [];
    const existingKeys = new Set();
    for (const modPath of EXISTING_MODULES) {
        const rows = require(modPath);
        for (const r of rows) {
            const [opis, lng, lat] = r;
            const title = opis.split('—')[0].trim();
            existingKeys.add(title.toLowerCase());
            existing.push({ title, norm: normalizeName(title), lng, lat });
        }
    }
    console.log(`Loaded ${existing.length} existing curated entries for deduplication.`);

    const allBindings = [
        ...(await runSparql(QUERY_SPC, 'SPC explicit')),
        ...(await runSparql(QUERY_SRB, 'Serbia churches & monasteries')),
        ...(await runSparql(QUERY_REGION, 'CG / BiH / HR / MK churches & monasteries')),
        ...(await runSparql(QUERY_ORTHODOX_SRB, 'Eastern Orthodox buildings'))
    ];

    // Deduplicate by Wikidata Q-id first (preferring rows with sr label & srWiki)
    const byQid = new Map();
    for (const b of allBindings) {
        const qid = (b.item?.value || '').split('/').pop();
        if (!qid) continue;
        const prev = byQid.get(qid);
        const hasSr = Boolean(b.labelSr?.value);
        const hasWiki = Boolean(b.srWiki?.value);
        if (!prev || (hasSr && !prev.labelSr?.value) || (hasWiki && !prev.srWiki?.value)) {
            byQid.set(qid, b);
        }
    }
    console.log(`Unique Wikidata items across all queries: ${byQid.size}`);

    const accepted = [];
    const seenTitleKeys = new Set(existingKeys);

    for (const [qid, b] of byQid.entries()) {
        const rawLabel = (b.labelSr?.value || '').trim();
        if (!rawLabel) continue;
        // Require Cyrillic label so everything is in clean Serbian Cyrillic
        if (!/[А-Яа-яЂђЈјЉљЊњЋћЏџ]/.test(rawLabel)) continue;

        const rawDesc = (b.descSr?.value || '').trim();
        const combined = `${rawLabel} ${rawDesc}`;
        if (EXCLUDE_RE.test(combined)) continue;
        if (!INCLUDE_HINT_RE.test(rawLabel)) continue;

        const pt = parsePoint(b.coord?.value);
        if (!pt) continue;
        const [lng, lat] = pt;

        const dt = parseInception(b.inception?.value, b.precision?.value);
        if (!dt) continue;

        const label = srbOrthography(rawLabel.replace(/—/g, '–'));
        const titleKey = label.toLowerCase();
        if (seenTitleKeys.has(titleKey)) continue;

        // Spatial + name proximity dedup against existing curated entries and already accepted Wikidata items
        const norm = normalizeName(label);
        let isDup = false;
        for (const ex of existing) {
            const d = distMeters(lng, lat, ex.lng, ex.lat);
            if (d < 250) {
                isDup = true;
                break;
            }
            if (d < 2500 && norm.length >= 5 && (ex.norm.includes(norm) || norm.includes(ex.norm))) {
                isDup = true;
                break;
            }
        }
        if (isDup) continue;

        const typeQid = (b.type?.value || '').split('/').pop();
        const isMonastery = typeQid === 'Q44613' || typeQid === 'Q160742' || /^манастир\b/i.test(label);
        const razred = isMonastery ? 'манастир' : 'црква';
        const isRuin = /(рушевин|црквишт|остаци цркве|остаци манастира)/i.test(combined);
        const vrsta = isRuin ? 'у рушевинама' : 'постоји';
        const podvrsta = 'новоизграђена';

        const cleanDesc = rawDesc
            ? srbOrthography(rawDesc).replace(/\.$/, '')
            : (isMonastery ? 'манастир Србске православне цркве' : 'црква Србске православне цркве');

        const opis = smartTrim(`${label} — ${cleanDesc} (${dt.note})`, 255);
        const izvor = b.srWiki?.value
            ? smartTrim(`Википедија / Wikidata (${qid})`, 255)
            : `Wikidata (${qid})`;

        seenTitleKeys.add(titleKey);
        existing.push({ title: label, norm, lng, lat });
        accepted.push([opis, lng, lat, dt.od, dt.doDate, '1', dt.tv, razred, vrsta, podvrsta, izvor]);
    }

    accepted.sort((a, b) => a[3].localeCompare(b[3]) || a[0].localeCompare(b[0]));

    const outPath = path.join(__dirname, 'crkve_deo17_wikidata.js');
    const lines = [
        '// Србске цркве и манастири — Део 17: Проширење из Wikidata / србске Википедије (аутоматски верификовано и дедупликовано)',
        '// Формат: [opis, lng, lat, od, doDate, tp, tv, razred, vrsta, podvrsta, izvor]',
        'module.exports = ['
    ];
    for (let i = 0; i < accepted.length; i++) {
        const comma = i < accepted.length - 1 ? ',' : '';
        lines.push(`    ${JSON.stringify(accepted[i])}${comma}`);
    }
    lines.push('];', '');
    fs.writeFileSync(outPath, lines.join('\n'), 'utf8');

    console.log(`\nWrote ${accepted.length} new verified entries to ${outPath}`);
}

main().catch(err => {
    console.error('Fetch failed:', err.message);
    process.exit(1);
});
