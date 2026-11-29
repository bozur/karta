/**
 * fetch_fortresses_osm.js
 * Kombinuje OpenStreetMap Overpass API + Wikidata SPARQL za prikupljanje tvrdjava i utvrdjenja
 * po drzavama Balkana, Madjarske, Slovenije, Italije i zapadne Turske.
 *
 * - Podrzava automatsko deljenje velikih zemalja na bbox ploce (tiles) da Overpass ne odbije upit.
 * - Spaja i deduplicira OSM + Wikidata zapise (radijus 250m) i preskace postojecih 444 u data/tvrdjave.geojson.
 * - Pametno cisti nazive: nikad ne preslovljava engleske/nemacke reci slovo-po-slovo u cirilicu;
 *   prevodi ceste vojne/arhitektonske termine (Fort, Werk, Batterie, Kaserne, Guardhouse...) i izbacuje genericke "Ruins".
 *
 * Upotreba:
 *   node scraper/fetch_fortresses_osm.js ME MK
 *   node scraper/fetch_fortresses_osm.js ME MK --refresh
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const ROOT_DIR = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const CACHE_DIR = path.join(__dirname, 'fortresses_cache');
const EXISTING_GEOJSON = path.join(DATA_DIR, 'tvrdjave.geojson');

if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

// Definicije zemalja / oblasti (sa Wikidata QID i opcionim tiles za velike oblasti)
const COUNTRIES = {
    ME: { name: 'Црна Гора', iso: 'ME', wdQid: 'Q236', localLang: 'cnr', latinToCyrl: true },
    MK: {
        name: 'Северна Македонија',
        iso: 'MK',
        wdQid: 'Q221',
        localLang: 'mk',
        latinToCyrl: true,
        wikiCategories: [
            { lang: 'mk', cat: 'Тврдини во Македонија' },
            { lang: 'sr', cat: 'Тврђаве у Северној Македонији' }
        ]
    },
    BA: {
        name: 'Босна и Херцеговина', iso: 'BA', wdQid: 'Q225', localLang: 'bs', latinToCyrl: true,
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Босни и Херцеговини' },
            { lang: 'bs', cat: 'Tvrđave u Bosni i Hercegovini' },
            { lang: 'bs', cat: 'Stari gradovi u Bosni i Hercegovini' }
        ]
    },
    HR: {
        name: 'Хрватска', iso: 'HR', wdQid: 'Q224', localLang: 'hr', latinToCyrl: true,
        tiles: [
            [42.3, 13.4, 45.0, 19.5],
            [45.0, 13.4, 46.6, 19.5]
        ],
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Хрватској' },
            { lang: 'hr', cat: 'Utvrde u Hrvatskoj' },
            { lang: 'hr', cat: 'Stari gradovi u Hrvatskoj' }
        ]
    },
    SI: {
        name: 'Словенија', iso: 'SI', wdQid: 'Q215', localLang: 'sl', latinToCyrl: false,
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Словенији' },
            { lang: 'sl', cat: 'Gradovi v Sloveniji' }
        ]
    },
    AL: {
        name: 'Албанија', iso: 'AL', wdQid: 'Q222', localLang: 'sq', latinToCyrl: false,
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Албанији' },
            { lang: 'sq', cat: 'Kala në Shqipëri' },
            { lang: 'en', cat: 'Castles in Albania' }
        ]
    },
    BG: {
        name: 'Бугарска', iso: 'BG', wdQid: 'Q219', localLang: 'bg', latinToCyrl: false,
        tiles: [
            [41.2, 22.3, 44.3, 25.6],
            [41.2, 25.6, 44.3, 28.7]
        ],
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Бугарској' },
            { lang: 'bg', cat: 'Крепости в България' }
        ]
    },
    RO: {
        name: 'Румунија', iso: 'RO', wdQid: 'Q218', localLang: 'ro', latinToCyrl: false,
        tiles: [
            [43.6, 20.2, 46.0, 25.0],
            [43.6, 25.0, 46.0, 29.8],
            [46.0, 20.2, 48.3, 25.0],
            [46.0, 25.0, 48.3, 29.8]
        ],
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Румунији' },
            { lang: 'ro', cat: 'Cetăți în România' },
            { lang: 'ro', cat: 'Castele în România' }
        ]
    },
    HU: {
        name: 'Мађарска', iso: 'HU', wdQid: 'Q28', localLang: 'hu', latinToCyrl: false,
        tiles: [
            [45.7, 16.1, 48.6, 19.5],
            [45.7, 19.5, 48.6, 23.0]
        ],
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Мађарској' },
            { lang: 'hu', cat: 'Magyarország várai' }
        ]
    },
    GR: {
        name: 'Грчка', iso: 'GR', wdQid: 'Q41', localLang: 'el', latinToCyrl: false,
        tiles: [
            [34.8, 19.3, 38.5, 24.0],
            [34.8, 24.0, 38.5, 29.7],
            [38.5, 19.3, 41.8, 24.0],
            [38.5, 24.0, 41.8, 26.7]
        ],
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Грчкој' },
            { lang: 'el', cat: 'Κάστρα στην Ελλάδα' },
            { lang: 'en', cat: 'Castles in Greece' }
        ]
    },
    IT: {
        name: 'Италија', iso: 'IT', wdQid: 'Q38', localLang: 'it', latinToCyrl: false,
        tiles: [
            [36.6, 12.0, 40.5, 18.6], // t0 (cached)
            [40.5, 11.5, 43.8, 17.0], // t1 (cached)
            [43.8, 6.6, 44.8, 9.5],   // Liguria / S. Piedmont
            [43.8, 9.5, 44.8, 11.5],  // Emilia / N. Tuscany
            [44.8, 6.6, 45.8, 9.5],   // Piedmont / W. Lombardy
            [44.8, 9.5, 45.8, 11.5],  // E. Lombardy / W. Veneto
            [43.8, 11.5, 45.6, 14.0], // Veneto / Emilia-Romagna E
            [45.8, 6.6, 47.1, 11.5],  // Alps W (Aosta / Trentino)
            [45.6, 11.5, 47.1, 14.0], // Alps E (Friuli / Veneto N)
            [38.8, 8.0, 41.4, 10.0]   // Sardinija
        ],
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Италији' },
            { lang: 'en', cat: 'Castles in Italy' },
            { lang: 'en', cat: 'Forts in Italy' }
        ]
    },
    TR_WEST: {
        name: 'Турска (Тракија и Западна Анадолија)',
        iso: 'TR',
        wdQid: 'Q43',
        localLang: 'tr',
        bbox: [36.0, 26.0, 42.15, 31.6],
        tiles: [
            [39.0, 26.0, 42.15, 29.0],
            [39.0, 29.0, 42.15, 31.6],
            [36.0, 26.0, 39.0, 29.0],
            [36.0, 29.0, 39.0, 31.6]
        ],
        wikiCategories: [
            { lang: 'sr', cat: 'Тврђаве у Турској' },
            { lang: 'en', cat: 'Castles in Turkey' },
            { lang: 'tr', cat: "Türkiye'deki kaleler" }
        ],
        latinToCyrl: false
    }
};

const RAZRED_MAP = {
    '0': { naziv: 'предримска', vrijeme0: '0001-01-01' },
    '1': { naziv: 'римска', vrijeme0: '0501-01-01' },
    '2': { naziv: 'средњи вијек', vrijeme0: '1001-01-01' },
    '3': { naziv: 'нови вијек', vrijeme0: '1601-01-01' }
};

const EXCLUDED_CASTLE_TYPES = new Set([
    'palace', 'manor', 'stately', 'chateau', 'villa', 'country_house', 'mansion', 'schloss'
]);

// Genericka imena bez pravog toponima koja odbacujemo
const GENERIC_JUNK_NAMES = /^(ruins?|ruine|ruinen|рушевин[ае]|развалин[ае]|остаци|castle|fort|fortress|tower|wall|walls|city walls?|citadel|bunker|bunkers|pillbox|gate|kapija|kula|bedem|зид|тврђава|утврђење|кале|градина|градиште|trench|trenches|tunnel|shelter|monument|memorial)$/i;

// Non-fortress keywords u imenu (npr. rezidencija, hotel, vila, vetrenjaca)
// Napomena: u JS regex-u \b ne radi sa cirilicom, pa cirilicne reci pisemo bez \b!
const NON_FORTRESS_NAME_RE = /(резиденциј|музеј|црква|манастир|ветрени млин|\bresidence\b|\bvilla\b|\bvila\b|\bpalace\b|\bhotel\b|\bmuseum\b|\bchurch\b|\bmonastery\b|\bbridge\b|\bvetreni mlin\b|\bwindmill\b)/i;

const OVERPASS_ENDPOINTS = [
    'https://overpass-api.de/api/interpreter',
    'https://lz4.overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
];

function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function hasCyrillic(str) {
    return /[\u0400-\u04FF]/.test(str || '');
}

// Detektuje da li je tekst na engleskom ili nemackom (da ga NE bismo slepo preslovljavali u cirilicu!)
function looksForeignLatin(str) {
    if (!str) return false;
    if (/[wxyqäöüßWXYQÄÖÜ]/.test(str)) return true;
    if (/\b(old|new|the|of|and|in|at|by|from|ruins|ruin|castle|castello|fort|fortress|westfort|ostfort|tower|watchtower|guardhouse|battery|barracks|wall|walls|gate|illyrian|thracian|greek|byzantine|turkish|ottoman|austrian|venetian|roman|ancient|medieval|upper|lower|east|west|north|south|kaserne|werk|batterie|batt|alte|altes|ober|unter|festung|burg|schloss|wachhaus|gendarm|gendarmerie|gendarmirie|turm|mauer|schanze|blockhaus|fortification|fortifications)\b/i.test(str)) {
        return true;
    }
    return false;
}

// Prevodi ceste engleske/nemacke vojne i tvrdjavske termine u cist srpski cirilicni naziv
function cleanAndTranslateForeignName(name) {
    let s = name.trim();

    // Specificne fraze prvo
    const replacements = [
        [/\bruins?\s+of\s+/gi, ''],
        [/\bfield\s+fortifications?\b/gi, 'пољско утврђење'],
        [/\bww1\b/gi, '(Први светски рат)'],
        [/\bww2\b/gi, '(Други светски рат)'],
        [/\bgendarm[ie]+rie[\s-]*kaserne\b/gi, 'Жандармеријска касарна'],
        [/\baltes?\s+werk\b/gi, 'Старо утврђење'],
        [/\balte\s+batt\.?\b/gi, 'Стара батерија'],
        [/\bbatterie\s+alt\b/gi, 'Стара батерија'],
        [/\bwestfort\b/gi, 'Западна тврђава'],
        [/\bostfort\b/gi, 'Источна тврђава'],
        [/\bober[\s-]+/gi, 'Горњи '],
        [/\bunter[\s-]+/gi, 'Доњи '],
        [/\bcastello\b/gi, 'Кастело'],
        [/\bguard\s*house\b/gi, 'Стражарница'],
        [/\bwachhaus\b/gi, 'Стражарница'],
        [/\bwatch\s*tower\b/gi, 'Осматрачница'],
        [/\bblockhaus\b/gi, 'Блокхаус'],
        [/\bkaserne\b/gi, 'Касарна'],
        [/\bbarracks\b/gi, 'Касарна'],
        [/\bbatterie\b/gi, 'Батерија'],
        [/\bbattery\b/gi, 'Батерија'],
        [/\bfestung\b/gi, 'Тврђава'],
        [/\bwerk\b/gi, 'Утврђење'],
        [/\bschanze\b/gi, 'Шанац'],
        [/\bfortress\b/gi, 'Тврђава'],
        [/\bfortification(s)?\b/gi, 'Утврђење'],
        [/\bcastle\b/gi, 'Тврђава'],
        [/\bfort\b/gi, 'Тврђава'],
        [/\bcitadel\b/gi, 'Цитадела'],
        [/\btower\b/gi, 'Кула'],
        [/\billyrian\b/gi, 'Илирска'],
        [/\bthracian\b/gi, 'Трачка'],
        [/\bgreek\b/gi, 'Грчка'],
        [/\bbyzantine\b/gi, 'Византијска'],
        [/\bold\s+turkish\b/gi, 'Стара турска'],
        [/\bturkish\b/gi, 'Турска'],
        [/\bottoman\b/gi, 'Османска'],
        [/\baustro-?hungarian\b/gi, 'Аустроугарска'],
        [/\baustrian\b/gi, 'Аустријска'],
        [/\bvenetian\b/gi, 'Млетачка'],
        [/\broman\b/gi, 'Римска'],
        [/\bancient\b/gi, 'Античка'],
        [/\bmedieval\b/gi, 'Средњовековна'],
        [/\bold\b/gi, 'Стара'],
        [/\bruins?\b/gi, '(рушевине)'],
        [/\bruinen?\b/gi, '(рушевине)'],
        [/\(\s*\(рушевине\)\s*\)/gi, '(рушевине)']
    ];

    for (const [re, rep] of replacements) {
        s = s.replace(re, rep);
    }

    // Sredi visestruke razmake i zagrade
    s = s.replace(/\s+/g, ' ').replace(/\(\s*\)/g, '').trim();

    // Ako je preostali deo slovenski toponim (bez w,x,y,q,ä,ö,ü,ß i eng/nem reci), preslovi ga u cirilicu
    if (!looksForeignLatin(s)) {
        s = latinToSerbianCyrillic(s);
    }

    // Veliko pocetno slovo
    if (s.length > 0) {
        s = s[0].toUpperCase() + s.slice(1);
    }
    return s;
}

function latinToSerbianCyrillic(text) {
    if (!text) return '';
    // Preslovi samo latinske delove, cirilicne ostavi netaknute
    const digraphs = [
        ['DŽ', 'Џ'], ['Dž', 'Џ'], ['dž', 'џ'],
        ['LJ', 'Љ'], ['Lj', 'Љ'], ['lj', 'љ'],
        ['NJ', 'Њ'], ['Nj', 'Њ'], ['nj', 'њ']
    ];
    let out = text;
    for (const [lat, cyr] of digraphs) {
        out = out.split(lat).join(cyr);
    }
    const map = {
        'A': 'А', 'B': 'Б', 'V': 'В', 'G': 'Г', 'D': 'Д', 'Đ': 'Ђ', 'E': 'Е',
        'Ž': 'Ж', 'Z': 'З', 'I': 'И', 'J': 'Ј', 'K': 'К', 'L': 'Л', 'M': 'М',
        'N': 'Н', 'O': 'О', 'P': 'П', 'R': 'Р', 'S': 'С', 'T': 'Т', 'Ć': 'Ћ',
        'U': 'У', 'F': 'Ф', 'H': 'Х', 'C': 'Ц', 'Č': 'Ч', 'Š': 'Ш',
        'a': 'а', 'b': 'б', 'v': 'в', 'g': 'г', 'd': 'д', 'đ': 'ђ', 'e': 'е',
        'ž': 'ж', 'z': 'з', 'i': 'и', 'j': 'ј', 'k': 'к', 'l': 'л', 'm': 'м',
        'n': 'н', 'o': 'о', 'p': 'п', 'r': 'р', 's': 'с', 't': 'т', 'ć': 'ћ',
        'u': 'у', 'f': 'ф', 'h': 'х', 'c': 'ц', 'č': 'ч', 'š': 'ш'
    };
    return out.split('').map(ch => map[ch] || ch).join('');
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function queryOverpassSingle(query, label) {
    for (let attempt = 1; attempt <= 2; attempt++) {
        for (const url of OVERPASS_ENDPOINTS) {
            try {
                console.log(`[${label}] Saljem Overpass upit (pokusaj ${attempt}) na ${url} ...`);
                const res = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded',
                        'User-Agent': 'KartaSrbApp_Fortresses/1.2'
                    },
                    body: `data=${encodeURIComponent(query)}`,
                    signal: AbortSignal.timeout(70000)
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                if (data && Array.isArray(data.elements)) {
                    return data.elements;
                }
            } catch (err) {
                console.error(`[${label}] Greska na ${url}: ${err.message}`);
                await sleep(3000);
            }
        }
        if (attempt < 2) {
            console.log(`[${label}] Cekam 8s pre ponovnog pokusaja...`);
            await sleep(8000);
        }
    }
    throw new Error(`[${label}] Neuspesno preuzimanje sa svih Overpass endpointa.`);
}

async function fetchOverpass(cc, cfg, refresh) {
    const cacheFile = path.join(CACHE_DIR, `osm_${cc}.json`);
    if (!refresh && fs.existsSync(cacheFile)) {
        console.log(`[${cc}] Ucitavam OSM iz kesa: ${cacheFile}`);
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    }

    const tiles = cfg.tiles || (cfg.bbox ? [cfg.bbox] : [null]);
    const allById = new Map();

    for (let t = 0; t < tiles.length; t++) {
        const tileCache = path.join(CACHE_DIR, `osm_${cc}_t${t}.json`);
        let elements;
        if (!refresh && tiles.length > 1 && fs.existsSync(tileCache)) {
            console.log(`[${cc} tile ${t + 1}/${tiles.length}] Ucitavam iz kesa`);
            elements = JSON.parse(fs.readFileSync(tileCache, 'utf8'));
        } else {
            const bbox = tiles[t];
            const bboxFilter = bbox ? `(${bbox.join(',')})` : '';
            // Brzi indeksirani upiti (bez sporog regex skeniranja svih archaeological_site / ruins)
            const query = `
[out:json][timeout:60];
area["ISO3166-1"="${cfg.iso}"][admin_level=2]->.a;
(
  nwr["historic"="castle"]${bboxFilter}(area.a);
  nwr["historic"="fort"]${bboxFilter}(area.a);
  nwr["site_type"="fortification"]${bboxFilter}(area.a);
  nwr["site_type"="hillfort"]${bboxFilter}(area.a);
  nwr["site_type"="castrum"]${bboxFilter}(area.a);
  nwr["ruins"="castle"]${bboxFilter}(area.a);
  nwr["ruins"="fort"]${bboxFilter}(area.a);
  nwr["fortification_type"]${bboxFilter}(area.a);
);
out center tags;
`.trim();

            const label = tiles.length > 1 ? `${cc} tile ${t + 1}/${tiles.length}` : cc;
            try {
                elements = await queryOverpassSingle(query, label);
                if (tiles.length > 1) {
                    fs.writeFileSync(tileCache, JSON.stringify(elements, null, 2));
                }
            } catch (tileErr) {
                if (tiles.length > 1) {
                    console.error(`[${label}] Preskacem ovu plocu nakon greske: ${tileErr.message}`);
                    elements = [];
                } else {
                    throw tileErr;
                }
            }
            if (tiles.length > 1 && t < tiles.length - 1) {
                await sleep(2500);
            }
        }
        for (const el of elements) {
            allById.set(`${el.type}/${el.id}`, el);
        }
    }

    const merged = [...allById.values()];
    fs.writeFileSync(cacheFile, JSON.stringify(merged, null, 2));
    console.log(`[${cc}] Preuzeto ukupno ${merged.length} sirovih OSM elemenata.`);
    return merged;
}

// Wikidata SPARQL: pronalazi sve tvrdjave/utvrdjenja/gradine sa koordinatama u drzavi
async function fetchWikidataSparql(cc, cfg, refresh) {
    const cacheFile = path.join(CACHE_DIR, `wd_sparql_${cc}.json`);
    if (!refresh && fs.existsSync(cacheFile)) {
        console.log(`[${cc}] Ucitavam Wikidata SPARQL iz kesa: ${cacheFile}`);
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    }

    if (!cfg.wdQid) return [];

    // Tipovi utvrdjenja na Wikidati:
    // Q23413 castle, Q57821 fortification, Q1785071 fort, Q88291 citadel,
    // Q744099 hillfort, Q88205 castrum, Q17715832 castle ruin, Q16748868 fortress, Q39715? (ne, lighthouse), Q20034791 fortified settlement
    const sparql = `
SELECT DISTINCT ?item ?coord ?srLabel ?localLabel ?enLabel ?inception ?srWiki ?enWiki ?localWiki ?typeLabel WHERE {
  VALUES ?type { wd:Q23413 wd:Q57821 wd:Q1785071 wd:Q88291 wd:Q744099 wd:Q88205 wd:Q17715832 wd:Q16748868 wd:Q20034791 }
  ?item wdt:P17 wd:${cfg.wdQid} .
  ?item wdt:P31 ?type .
  ?item wdt:P625 ?coord .
  OPTIONAL { ?item wdt:P571 ?inception . }
  OPTIONAL { ?item rdfs:label ?srLabel . FILTER(LANG(?srLabel) = "sr") }
  OPTIONAL { ?item rdfs:label ?localLabel . FILTER(LANG(?localLabel) = "${cfg.localLang}") }
  OPTIONAL { ?item rdfs:label ?enLabel . FILTER(LANG(?enLabel) = "en") }
  OPTIONAL { ?srWiki schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> . }
  OPTIONAL { ?enWiki schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  OPTIONAL { ?localWiki schema:about ?item ; schema:isPartOf <https://${cfg.localLang}.wikipedia.org/> . }
  OPTIONAL { ?type rdfs:label ?typeLabel . FILTER(LANG(?typeLabel) = "en") }
}
`.trim();

    console.log(`[${cc}] Saljem Wikidata SPARQL upit (${cfg.wdQid})...`);
    try {
        const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
        const res = await fetch(url, {
            headers: {
                'Accept': 'application/sparql-results+json',
                'User-Agent': 'KartaSrbApp_Fortresses/1.1 (https://github.com/karta)'
            }
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const rows = json?.results?.bindings || [];

        // Grupisi po QID (jedan entitet moze imati vise P31 ili inception vrednosti)
        const byQid = new Map();
        for (const r of rows) {
            const qid = r.item?.value?.split('/').pop();
            const coordStr = r.coord?.value; // "Point(lon lat)"
            if (!qid || !coordStr) continue;
            const m = coordStr.match(/Point\(([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\)/);
            if (!m) continue;
            const lon = parseFloat(m[1]);
            const lat = parseFloat(m[2]);

            // Ako drzava ima bbox (npr. TR_WEST), filtriraj po bbox-u
            if (cfg.bbox) {
                const [s, w, n, e] = cfg.bbox;
                if (lat < s || lat > n || lon < w || lon > e) continue;
            }

            let inceptionYear = null;
            if (r.inception?.value) {
                const ym = r.inception.value.match(/^([+-]?\d+)-/);
                if (ym) inceptionYear = parseInt(ym[1], 10);
            }

            if (!byQid.has(qid)) {
                byQid.set(qid, {
                    qid,
                    lat,
                    lon,
                    srLabel: r.srLabel?.value || null,
                    localLabel: r.localLabel?.value || null,
                    enLabel: r.enLabel?.value || null,
                    srWikiUrl: r.srWiki?.value || null,
                    enWikiUrl: r.enWiki?.value || null,
                    localWikiUrl: r.localWiki?.value || null,
                    inceptionYear,
                    types: new Set()
                });
            }
            const entry = byQid.get(qid);
            if (r.typeLabel?.value) entry.types.add(r.typeLabel.value);
            if (inceptionYear !== null && (entry.inceptionYear === null || inceptionYear < entry.inceptionYear)) {
                entry.inceptionYear = inceptionYear;
            }
        }

        const list = [...byQid.values()].map(e => ({ ...e, types: [...e.types] }));
        fs.writeFileSync(cacheFile, JSON.stringify(list, null, 2));
        console.log(`[${cc}] Wikidata SPARQL pronasao ${list.length} tvrdjava/utvrdjenja.`);
        return list;
    } catch (err) {
        console.error(`[${cc}] Wikidata SPARQL greska: ${err.message}`);
        return [];
    }
}

async function fetchWikidataBatch(qids, cc, refresh) {
    const cacheFile = path.join(CACHE_DIR, `wikidata_${cc}.json`);
    if (!refresh && fs.existsSync(cacheFile)) {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    }

    const unique = [...new Set(qids.filter(q => /^Q\d+$/.test(q)))];
    const result = {};
    if (unique.length === 0) return result;

    console.log(`[${cc}] Preuzimam Wikidata detalje za ${unique.length} OSM entiteta...`);
    const chunkSize = 50;
    for (let i = 0; i < unique.length; i += chunkSize) {
        const batch = unique.slice(i, i + chunkSize);
        const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch.join('|')}&props=labels|claims|sitelinks&languages=sr|sr-ec|en|hr|bs|mk|bg&format=json`;
        try {
            const res = await fetch(url, {
                headers: { 'User-Agent': 'KartaSrbApp_Fortresses/1.1' }
            });
            if (res.ok) {
                const json = await res.json();
                if (json.entities) {
                    for (const [qid, ent] of Object.entries(json.entities)) {
                        const srLabel = ent.labels?.sr?.value || ent.labels?.['sr-ec']?.value || null;
                        const enLabel = ent.labels?.en?.value || null;
                        const srWiki = ent.sitelinks?.srwiki?.title || null;
                        const enWiki = ent.sitelinks?.enwiki?.title || null;

                        let inceptionYear = null;
                        const p571 = ent.claims?.P571;
                        if (Array.isArray(p571) && p571.length > 0) {
                            const timeVal = p571[0]?.mainsnak?.datavalue?.value?.time;
                            if (timeVal) {
                                const m = timeVal.match(/^([+-]?\d+)-/);
                                if (m) inceptionYear = parseInt(m[1], 10);
                            }
                        }

                        result[qid] = { srLabel, enLabel, srWiki, enWiki, inceptionYear };
                    }
                }
            }
        } catch (err) {
            console.error(`[${cc}] Wikidata batch greska (${i}): ${err.message}`);
        }
        await sleep(300);
    }

    fs.writeFileSync(cacheFile, JSON.stringify(result, null, 2));
    return result;
}

function parseStartYear(str) {
    if (!str) return null;
    const s = String(str).trim().toLowerCase();
    const bcMatch = s.match(/(\d+)\s*(bc|bce|p\.n\.e)/i);
    if (bcMatch) return -parseInt(bcMatch[1], 10);
    const centBc = s.match(/(\d+)(?:st|nd|rd|th)?\s*c(?:entury|\.)?\s*(bc|bce)/i);
    if (centBc) return -(parseInt(centBc[1], 10) * 100 - 50);
    const cent = s.match(/c(\d{1,2})\b|(\d{1,2})(?:st|nd|rd|th)\s*century/i);
    if (cent) {
        const c = parseInt(cent[1] || cent[2], 10);
        return (c - 1) * 100 + 50;
    }
    const negYear = s.match(/^-\d{1,4}/);
    if (negYear) return parseInt(negYear[0], 10);
    const year = s.match(/\b(\d{3,4})\b/);
    if (year) return parseInt(year[1], 10);
    return null;
}

function classifyRazred(tags, wd) {
    let year = parseStartYear(tags?.start_date);
    if (year === null && wd && typeof wd.inceptionYear === 'number') {
        year = wd.inceptionYear;
    }
    if (year !== null) {
        if (year < 0) return '0';
        if (year <= 600) return '1';
        if (year <= 1500) return '2';
        return '3';
    }

    const text = [
        tags?.['historic:period'],
        tags?.['historic:civilization'],
        tags?.['historic:era'],
        tags?.site_type,
        tags?.castle_type,
        tags?.fortification_type,
        tags?.description,
        tags?.name,
        ...(wd?.types || [])
    ].filter(Boolean).join(' ').toLowerCase();

    if (/hillfort|oppidum|illyr|ilir|thrac|trak|bronze|iron_age|prehistoric|предрим|илир|праистор/.test(text)) {
        return '0';
    }
    if (/castrum|roman|римск|antiquity|антик|late_roman|early_byzantine/.test(text)) {
        return '1';
    }
    if (/austro|ottoman|turkish|venetian|bastion|star_fort|coastal_battery|bunker|casemate|world_war|kaserne|werk|batterie|19th|18th|17th|16th/.test(text)) {
        return '3';
    }
    if (tags?.historic === 'fort') {
        return '3';
    }
    return '2';
}

function classifyPodvrsta(tags) {
    const text = [tags?.fortification_type, tags?.description, tags?.name].filter(Boolean).join(' ').toLowerCase();
    if (/coastal|sea_fort|поморск/.test(text)) return '2';
    if (/cave|пећин/.test(text)) return '3';
    return '0';
}

function buildOpis(tags, wd, cfg) {
    // 1. Srpski cirilicni naziv iz OSM-a
    if (tags?.['name:sr'] && hasCyrillic(tags['name:sr'])) return tags['name:sr'].trim();
    if (tags?.['name:sr-Cyrl'] && hasCyrillic(tags['name:sr-Cyrl'])) return tags['name:sr-Cyrl'].trim();

    // 2. Srpski cirilicni naziv sa Wikidate
    if (wd?.srLabel && hasCyrillic(wd.srLabel)) return wd.srLabel.trim();

    // 3. Lokalni naziv
    const rawName = (
        tags?.name ||
        wd?.localLabel ||
        tags?.['name:en'] ||
        wd?.enLabel ||
        tags?.alt_name ||
        tags?.old_name ||
        ''
    ).trim();

    if (!rawName) return '';
    if (hasCyrillic(rawName)) return rawName;

    // 4. Ako je engleski/nemacki naziv -> prevedi vojne/tvrdjavske termine umesto slepog preslovljavanja!
    if (looksForeignLatin(rawName)) {
        return cleanAndTranslateForeignName(rawName);
    }

    // 5. Slovenska latinica (ME, BA, HR, MK) -> cista srpska cirilica
    if (cfg.latinToCyrl) {
        return latinToSerbianCyrillic(rawName);
    }

    return rawName;
}

function buildIzvor(item, wd) {
    if (wd?.srWikiUrl) return wd.srWikiUrl;
    if (wd?.srWiki) return `https://sr.wikipedia.org/wiki/${encodeURIComponent(wd.srWiki.replace(/ /g, '_'))}`;
    if (item.tags?.wikipedia) {
        const parts = item.tags.wikipedia.split(':');
        if (parts.length >= 2) {
            const lang = parts[0];
            const title = parts.slice(1).join(':').replace(/ /g, '_');
            return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`;
        }
    }
    if (wd?.localWikiUrl) return wd.localWikiUrl;
    if (wd?.enWikiUrl) return wd.enWikiUrl;
    if (wd?.enWiki) return `https://en.wikipedia.org/wiki/${encodeURIComponent(wd.enWiki.replace(/ /g, '_'))}`;
    if (item.source === 'wikidata' && item.qid) return `https://www.wikidata.org/wiki/${item.qid}`;
    return `https://www.openstreetmap.org/${item.type}/${item.id}`;
}

function scoreCandidate(item) {
    let score = 0;
    if (item.qid || item.tags?.wikidata) score += 60;
    if (item.wd?.srWikiUrl || item.wd?.srWiki || item.tags?.wikipedia) score += 40;
    if (item.wd?.srLabel || item.tags?.['name:sr']) score += 25;
    if (item.source === 'osm+wikidata') score += 30;
    if (item.tags?.historic === 'castle') score += 25;
    if (item.tags?.historic === 'fort') score += 22;
    if (item.tags?.historic === 'archaeological_site') score += 15;
    if (item.tags?.historic === 'ruins') score += 10;
    if (item.tags?.historic === 'citywalls') score += 5;
    if (item.tags?.start_date || item.wd?.inceptionYear != null) score += 12;
    return score;
}

function loadExistingSerbiaPoints() {
    if (!fs.existsSync(EXISTING_GEOJSON)) return [];
    const data = JSON.parse(fs.readFileSync(EXISTING_GEOJSON, 'utf8'));
    return (data.features || [])
        .filter(f => f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates))
        .map(f => ({
            lon: f.geometry.coordinates[0],
            lat: f.geometry.coordinates[1],
            opis: f.properties?.opis || ''
        }));
}

async function fetchWikipediaCategories(cc, cfg, refresh) {
    const cacheFile = path.join(CACHE_DIR, `wikicat_${cc}.json`);
    if (!refresh && fs.existsSync(cacheFile)) {
        console.log(`[${cc}] Ucitavam Wikipedia kategorije iz kesa: ${cacheFile}`);
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    }

    const cats = cfg.wikiCategories || [];
    if (cats.length === 0) return [];

    const results = [];
    const seenUrls = new Set();

    async function getCategoryMembers(lang, catTitle) {
        const pages = [];
        const subcats = [];
        let cmcontinue = null;
        do {
            const params = new URLSearchParams({
                action: 'query',
                list: 'categorymembers',
                cmtitle: `Category:${catTitle}`,
                cmtype: 'page|subcat',
                cmlimit: '500',
                format: 'json'
            });
            if (cmcontinue) params.set('cmcontinue', cmcontinue);
            const url = `https://${lang}.wikipedia.org/w/api.php?${params.toString()}`;
            try {
                const res = await fetch(url, { headers: { 'User-Agent': 'KartaSrbApp_Fortresses/1.2' } });
                if (!res.ok) break;
                const json = await res.json();
                for (const m of (json?.query?.categorymembers || [])) {
                    if (m.ns === 0) pages.push(m.title);
                    else if (m.ns === 14) {
                        const subName = m.title.replace(/^[^:]+:/, '');
                        subcats.push(subName);
                    }
                }
                cmcontinue = json?.continue?.cmcontinue || null;
            } catch (err) {
                console.error(`[${cc}] WikiCat greska (${lang}:${catTitle}): ${err.message}`);
                break;
            }
        } while (cmcontinue);
        return { pages, subcats };
    }

    for (const { lang, cat } of cats) {
        console.log(`[${cc}] Pretrazujem Wikipedia kategoriju ${lang}:${cat} ...`);
        const allTitles = new Set();
        const root = await getCategoryMembers(lang, cat);
        root.pages.forEach(p => allTitles.add(p));
        // 1 nivo podkategorija
        for (const sub of root.subcats) {
            const subRes = await getCategoryMembers(lang, sub);
            subRes.pages.forEach(p => allTitles.add(p));
            await sleep(200);
        }

        const titles = [...allTitles].filter(t => !/^(Список|Списак|List of|Категорија|Портал)/i.test(t));
        console.log(`[${cc}] Pronadjeno ${titles.length} clanaka u ${lang}:${cat}, preuzimam koordinate...`);

        const chunkSize = 50;
        for (let i = 0; i < titles.length; i += chunkSize) {
            const batch = titles.slice(i, i + chunkSize);
            const params = new URLSearchParams({
                action: 'query',
                titles: batch.join('|'),
                prop: 'coordinates|pageprops|info',
                inprop: 'url',
                colimit: 'max',
                format: 'json'
            });
            const url = `https://${lang}.wikipedia.org/w/api.php?${params.toString()}`;
            try {
                const res = await fetch(url, { headers: { 'User-Agent': 'KartaSrbApp_Fortresses/1.2' } });
                if (!res.ok) continue;
                const json = await res.json();
                const pagesObj = json?.query?.pages || {};
                for (const p of Object.values(pagesObj)) {
                    const coord = p.coordinates?.[0];
                    if (!coord || coord.lat == null || coord.lon == null) continue;
                    if (cfg.bbox) {
                        const [s, w, n, e] = cfg.bbox;
                        if (coord.lat < s || coord.lat > n || coord.lon < w || coord.lon > e) continue;
                    }
                    const pageUrl = p.fullurl || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`;
                    if (seenUrls.has(pageUrl)) continue;
                    seenUrls.add(pageUrl);

                    results.push({
                        lang,
                        title: p.title,
                        url: pageUrl,
                        lat: coord.lat,
                        lon: coord.lon,
                        qid: p.pageprops?.wikibase_item || null
                    });
                }
            } catch (err) {
                console.error(`[${cc}] Wiki coords greska (${lang} batch ${i}): ${err.message}`);
            }
            await sleep(250);
        }
    }

    if (results.length > 0) {
        fs.writeFileSync(cacheFile, JSON.stringify(results, null, 2));
    }
    console.log(`[${cc}] Wikipedia kategorije dale ${results.length} tvrdjava sa koordinatama.`);
    return results;
}

async function processCountry(cc, refresh, existingPoints) {
    const cfg = COUNTRIES[cc];
    if (!cfg) {
        console.error(`Nepoznat kod drzave: ${cc}. Podrzani: ${Object.keys(COUNTRIES).join(', ')}`);
        return;
    }

    const [rawOsm, wdSparqlList, wikiCatList] = await Promise.all([
        fetchOverpass(cc, cfg, refresh),
        fetchWikidataSparql(cc, cfg, refresh),
        fetchWikipediaCategories(cc, cfg, refresh)
    ]);

    // 1. Filtriraj OSM elemente
    const osmCandidates = [];
    for (const el of rawOsm) {
        const lat = el.lat ?? el.center?.lat ?? null;
        const lon = el.lon ?? el.center?.lon ?? null;
        const tags = el.tags || {};
        if (lat === null || lon === null) continue;

        const ctype = (tags.castle_type || '').toLowerCase();
        if (EXCLUDED_CASTLE_TYPES.has(ctype)) continue;

        const rawName = (tags['name:sr'] || tags.name || tags['name:en'] || tags.alt_name || tags.old_name || '').trim();
        if (!rawName) continue;
        if (GENERIC_JUNK_NAMES.test(rawName)) continue;
        if (NON_FORTRESS_NAME_RE.test(rawName) && !tags.fortification_type && tags.historic !== 'fort') continue;

        osmCandidates.push({
            source: 'osm',
            id: el.id,
            type: el.type,
            lat,
            lon,
            tags,
            qid: tags.wikidata || null,
            wd: null
        });
    }

    // 2. Wikidata batch za OSM i WikiCat elemente koji imaju QID (a nisu bili u SPARQL listi)
    const sparqlByQid = new Map(wdSparqlList.map(w => [w.qid, w]));
    const missingQids = [
        ...osmCandidates.map(c => c.qid),
        ...wikiCatList.map(w => w.qid)
    ].filter(q => q && !sparqlByQid.has(q));
    const wdBatchMap = await fetchWikidataBatch(missingQids, cc, refresh);

    for (const c of osmCandidates) {
        if (c.qid) {
            c.wd = sparqlByQid.get(c.qid) || wdBatchMap[c.qid] || null;
            if (c.wd) c.source = 'osm+wikidata';
        }
    }

    // 3. Dodaj Wikidata SPARQL entitete kao kandidate
    const wdCandidates = [];
    for (const w of wdSparqlList) {
        const rawName = (w.srLabel || w.localLabel || w.enLabel || '').trim();
        if (!rawName || GENERIC_JUNK_NAMES.test(rawName)) continue;
        if (NON_FORTRESS_NAME_RE.test(rawName)) continue;

        wdCandidates.push({
            source: 'wikidata',
            id: w.qid,
            type: 'wikidata',
            lat: w.lat,
            lon: w.lon,
            tags: {},
            qid: w.qid,
            wd: w
        });
    }

    // 3b. Dodaj Wikipedia kategorije kao kandidate
    const wikiCatCandidates = [];
    for (const wc of wikiCatList) {
        if (NON_FORTRESS_NAME_RE.test(wc.title)) continue;
        const baseWd = wc.qid ? (sparqlByQid.get(wc.qid) || wdBatchMap[wc.qid] || {}) : {};
        const mergedWd = {
            ...baseWd,
            localLabel: baseWd.localLabel || wc.title,
            srWikiUrl: wc.lang === 'sr' ? wc.url : (baseWd.srWikiUrl || null),
            localWikiUrl: wc.lang !== 'sr' ? wc.url : (baseWd.localWikiUrl || null)
        };
        wikiCatCandidates.push({
            source: 'wikipedia',
            id: wc.qid || wc.title,
            type: 'wikipedia',
            lat: wc.lat,
            lon: wc.lon,
            tags: { name: wc.title },
            qid: wc.qid || null,
            wd: mergedWd
        });
    }

    // 4. Spoji OSM + Wikidata + Wikipedia i dedupliciraj po QID i radijusu 250m
    const combined = [...osmCandidates, ...wdCandidates, ...wikiCatCandidates];
    combined.sort((a, b) => scoreCandidate(b) - scoreCandidate(a));

    const deduped = [];
    const seenQids = new Set();
    for (const item of combined) {
        if (item.qid && seenQids.has(item.qid)) continue;
        const near = deduped.find(d => distanceMeters(d.lat, d.lon, item.lat, item.lon) < 250);
        if (near) {
            // Ako je postojeci bez Wikidate, a ovaj ima Wikidatu, dopuni ga!
            if (!near.wd && item.wd) {
                near.wd = item.wd;
                near.qid = item.qid;
                near.source = 'osm+wikidata';
                if (item.qid) seenQids.add(item.qid);
            }
            continue;
        }
        deduped.push(item);
        if (item.qid) seenQids.add(item.qid);
    }

    // 5. Preskoci ako je vec u data/tvrdjave.geojson (<300m)
    const finalItems = deduped.filter(item =>
        !existingPoints.some(p => distanceMeters(p.lat, p.lon, item.lat, item.lon) < 300)
    );

    // 6. Formiraj GeoJSON i Excel
    const features = [];
    const excelRows = [];
    const razredCounts = { '0': 0, '1': 0, '2': 0, '3': 0 };
    const sourceCounts = { osm: 0, wikidata: 0, 'osm+wikidata': 0 };

    for (const item of finalItems) {
        const opis = buildOpis(item.tags, item.wd, cfg).substring(0, 255);
        if (!opis || GENERIC_JUNK_NAMES.test(opis)) continue;

        const razred = classifyRazred(item.tags, item.wd);
        const razredInfo = RAZRED_MAP[razred];
        const podvrsta = classifyPodvrsta(item.tags);
        const izvor = buildIzvor(item, item.wd).substring(0, 255);

        razredCounts[razred]++;
        sourceCounts[item.source] = (sourceCounts[item.source] || 0) + 1;

        features.push({
            type: 'Feature',
            geometry: {
                type: 'Point',
                coordinates: [item.lon, item.lat]
            },
            properties: {
                opis,
                vrijeme0: razredInfo.vrijeme0,
                vrsta: '0',
                podvrsta,
                razred,
                izvor,
                stanje: '0',
                dodao: 1,
                tp: '1',
                tv: '0'
            }
        });

        const tagSummary = [
            item.tags?.historic && `historic=${item.tags.historic}`,
            item.tags?.castle_type && `castle_type=${item.tags.castle_type}`,
            item.tags?.site_type && `site_type=${item.tags.site_type}`,
            item.tags?.start_date && `start_date=${item.tags.start_date}`,
            item.wd?.inceptionYear != null && `wd_year=${item.wd.inceptionYear}`,
            item.wd?.types?.length && `wd_type=${item.wd.types.join(',')}`
        ].filter(Boolean).join('; ');

        excelRows.push({
            opis,
            original_name: item.tags?.name || item.wd?.localLabel || item.wd?.enLabel || '',
            razred,
            razred_naziv: razredInfo.naziv,
            vrijeme0: razredInfo.vrijeme0,
            vrsta: '0',
            podvrsta,
            izvor,
            lat: Number(item.lat.toFixed(6)),
            lon: Number(item.lon.toFixed(6)),
            poreklo: item.source,
            wikidata: item.qid || '',
            tagovi: tagSummary
        });
    }

    excelRows.sort((a, b) => a.opis.localeCompare(b.opis, 'sr'));

    const geojsonOut = path.join(DATA_DIR, `tvrdjave_${cc}.geojson`);
    fs.writeFileSync(geojsonOut, JSON.stringify({
        type: 'FeatureCollection',
        features
    }, null, 2));

    const xlsxOut = path.join(DATA_DIR, `tvrdjave_${cc}.xlsx`);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelRows);
    ws['!cols'] = [
        { wch: 34 }, // opis
        { wch: 30 }, // original_name
        { wch: 8 },  // razred
        { wch: 15 }, // razred_naziv
        { wch: 12 }, // vrijeme0
        { wch: 7 },  // vrsta
        { wch: 9 },  // podvrsta
        { wch: 48 }, // izvor
        { wch: 11 }, // lat
        { wch: 11 }, // lon
        { wch: 14 }, // poreklo
        { wch: 12 }, // wikidata
        { wch: 45 }  // tagovi
    ];
    XLSX.utils.book_append_sheet(wb, ws, `Tvrdjave_${cc}`);
    XLSX.writeFile(wb, xlsxOut);

    console.log(`[${cc}] GOTOVO (${cfg.name}): ukupno ${features.length} tvrdjava.`);
    console.log(`     Izvori:  OSM=${sourceCounts.osm}, Wikidata=${sourceCounts.wikidata}, OSM+WD=${sourceCounts['osm+wikidata']}`);
    console.log(`     Razredi: предримска(0)=${razredCounts['0']}, римска(1)=${razredCounts['1']}, средњи вијек(2)=${razredCounts['2']}, нови вијек(3)=${razredCounts['3']}`);
    console.log(`     GeoJSON: ${geojsonOut}`);
    console.log(`     Excel:   ${xlsxOut}`);
}

async function main() {
    const args = process.argv.slice(2);
    const refresh = args.includes('--refresh');
    const codes = args.filter(a => !a.startsWith('--')).map(a => a.toUpperCase());

    if (codes.length === 0) {
        console.log('Upotreba: node scraper/fetch_fortresses_osm.js ME MK [--refresh]');
        console.log('Podrzane oblasti:', Object.keys(COUNTRIES).join(', '));
        process.exit(0);
    }

    const existingPoints = loadExistingSerbiaPoints();
    console.log(`Ucitano ${existingPoints.length} postojecih tacaka iz data/tvrdjave.geojson.`);

    for (const cc of codes) {
        await processCountry(cc, refresh, existingPoints);
        if (codes.length > 1) await sleep(1500);
    }
}

main().catch(err => {
    console.error('Fatalna greska:', err);
    process.exit(1);
});
