/**
 * fetch_toponyms_osm.js
 * Prikupljanje toponima za Temu 3 ("распрострањеност топонима") za celu Evropu.
 * Izvori:
 *   1. OpenStreetMap Overpass API (sa deljenjem velikih oblasti na bbox ploce + lokalni kes)
 *   2. Wikidata SPARQL (sr/en/lokalni nazivi, nadmorska visina, Wikipedia linkovi)
 *   3. Interni unakrsni pregled sa table_2 ("промјена назива") radi preuzimanja izvora
 *
 * Pravila geometrije i klasifikacije:
 *   - podvrsta: 0=мјесто (Point), 1=ријека (LineString), 2=језеро (Polygon),
 *               3=море (Polygon), 4=област (Polygon), 5=планина (Polygon)
 *   - vrsta:    0=вода (за ријеку/језеро/море), 2=узвишење (за планине и елевацију >= 500m),
 *               1=равница (подразумевано за места/области када није узвишење или није сигурно)
 *   - razred:   0=с(е)рб, 1=влах, 2=венет/венд, 3=илир, 4=косово,
 *               5=сег/сиг, 6=слат, 7=вар, 8=лоз, 9=луг, 10=тер
 *
 * Upotreba:
 *   node scraper/fetch_toponyms_osm.js ME BG
 *   node scraper/fetch_toponyms_osm.js ME BG --refresh
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const ROOT_DIR = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_DIR = path.join(ROOT_DIR, 'database');
const CACHE_DIR = path.join(__dirname, 'toponyms_cache');

if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

// ============================================================================
// 1. KONFIGURACIJA EVROPSKIH ZEMALJA / OBLASTI (sa bbox plocama za velike)
// ============================================================================
const COUNTRIES = {
    ME: { name: 'Црна Гора', iso: 'ME', wdQid: 'Q236', localLang: 'cnr', latinToCyrl: true, bbox: [41.84, 18.43, 43.56, 20.36] },
    RS: {
        name: 'Србија', iso: 'RS', wdQid: 'Q403', localLang: 'sr', latinToCyrl: true,
        tiles: [
            [41.85, 18.80, 44.00, 20.90], [41.85, 20.90, 44.00, 23.02],
            [44.00, 18.80, 46.20, 20.90], [44.00, 20.90, 46.20, 23.02]
        ]
    },
    BA: {
        name: 'Босна и Херцеговина', iso: 'BA', wdQid: 'Q225', localLang: 'bs', latinToCyrl: true,
        tiles: [
            [42.55, 15.72, 43.95, 17.68], [42.55, 17.68, 43.95, 19.63],
            [43.95, 15.72, 45.28, 17.68], [43.95, 17.68, 45.28, 19.63]
        ]
    },
    HR: {
        name: 'Хрватска', iso: 'HR', wdQid: 'Q224', localLang: 'hr', latinToCyrl: true,
        tiles: [
            [42.30, 13.40, 44.80, 16.45], [42.30, 16.45, 44.80, 19.45],
            [44.80, 13.40, 46.56, 16.45], [44.80, 16.45, 46.56, 19.45]
        ]
    },
    SI: { name: 'Словенија', iso: 'SI', wdQid: 'Q215', localLang: 'sl', latinToCyrl: false, bbox: [45.42, 13.37, 46.88, 16.61] },
    MK: { name: 'Северна Македонија', iso: 'MK', wdQid: 'Q221', localLang: 'mk', latinToCyrl: true, bbox: [40.85, 20.45, 42.38, 23.04] },
    AL: { name: 'Албанија', iso: 'AL', wdQid: 'Q222', localLang: 'sq', latinToCyrl: false, bbox: [39.64, 19.26, 42.66, 21.06] },
    BG: {
        name: 'Бугарска', iso: 'BG', wdQid: 'Q219', localLang: 'bg', latinToCyrl: false,
        tiles: [
            [41.23, 22.35, 42.75, 25.55], [41.23, 25.55, 42.75, 28.61],
            [42.75, 22.35, 44.22, 25.55], [42.75, 25.55, 44.22, 28.61]
        ]
    },
    RO: {
        name: 'Румунија', iso: 'RO', wdQid: 'Q218', localLang: 'ro', latinToCyrl: false,
        tiles: [[43.62, 20.26, 46.00, 25.00], [43.62, 25.00, 46.00, 29.72], [46.00, 20.26, 48.27, 25.00], [46.00, 25.00, 48.27, 29.72]]
    },
    GR: {
        name: 'Грчка', iso: 'GR', wdQid: 'Q41', localLang: 'el', latinToCyrl: false,
        tiles: [[34.80, 19.35, 38.50, 24.00], [34.80, 24.00, 38.50, 29.65], [38.50, 19.35, 41.75, 24.00], [38.50, 24.00, 41.75, 26.65]]
    },
    HU: {
        name: 'Мађарска', iso: 'HU', wdQid: 'Q28', localLang: 'hu', latinToCyrl: false,
        tiles: [[45.73, 16.11, 48.59, 19.50], [45.73, 19.50, 48.59, 22.90]]
    },
    SK: { name: 'Словачка', iso: 'SK', wdQid: 'Q214', localLang: 'sk', latinToCyrl: false, bbox: [47.73, 16.83, 49.62, 22.57] },
    CZ: {
        name: 'Чешка', iso: 'CZ', wdQid: 'Q213', localLang: 'cs', latinToCyrl: false,
        tiles: [[48.55, 12.09, 51.06, 15.50], [48.55, 15.50, 51.06, 18.86]]
    },
    AT: {
        name: 'Аустрија', iso: 'AT', wdQid: 'Q40', localLang: 'de', latinToCyrl: false,
        tiles: [[46.37, 9.53, 49.02, 13.50], [46.37, 13.50, 49.02, 17.17]]
    },
    PL: {
        name: 'Пољска', iso: 'PL', wdQid: 'Q36', localLang: 'pl', latinToCyrl: false,
        tiles: [[49.00, 14.12, 52.00, 19.00], [49.00, 19.00, 52.00, 24.15], [52.00, 14.12, 54.84, 19.00], [52.00, 19.00, 54.84, 24.15]]
    },
    DE: {
        name: 'Немачка', iso: 'DE', wdQid: 'Q183', localLang: 'de', latinToCyrl: false,
        tiles: [
            [47.27, 5.86, 50.00, 10.50], [47.27, 10.50, 50.00, 15.05],
            [50.00, 5.86, 52.50, 10.50], [50.00, 10.50, 52.50, 15.05],
            [52.50, 5.86, 55.06, 10.50], [52.50, 10.50, 55.06, 15.05]
        ]
    },
    IT: {
        name: 'Италија', iso: 'IT', wdQid: 'Q38', localLang: 'it', latinToCyrl: false,
        tiles: [
            [36.60, 6.60, 41.00, 13.00], [36.60, 13.00, 41.00, 18.55],
            [41.00, 6.60, 44.50, 13.00], [41.00, 13.00, 44.50, 18.55],
            [44.50, 6.60, 47.10, 13.00], [44.50, 13.00, 47.10, 14.00]
        ]
    },
    UA: {
        name: 'Украјина', iso: 'UA', wdQid: 'Q212', localLang: 'uk', latinToCyrl: false,
        tiles: [
            [44.38, 22.13, 48.50, 28.00], [44.38, 28.00, 48.50, 34.00], [44.38, 34.00, 48.50, 40.23],
            [48.50, 22.13, 52.38, 28.00], [48.50, 28.00, 52.38, 34.00], [48.50, 34.00, 52.38, 40.23]
        ]
    },
    MD: { name: 'Молдавија', iso: 'MD', wdQid: 'Q217', localLang: 'ro', latinToCyrl: false, bbox: [45.46, 26.61, 48.49, 30.17] },
    BY: {
        name: 'Белорусија', iso: 'BY', wdQid: 'Q184', localLang: 'be', latinToCyrl: false,
        tiles: [[51.26, 23.17, 54.00, 28.00], [51.26, 28.00, 54.00, 32.78], [54.00, 23.17, 56.18, 28.00], [54.00, 28.00, 56.18, 32.78]]
    },
    FR: {
        name: 'Француска', iso: 'FR', wdQid: 'Q142', localLang: 'fr', latinToCyrl: false,
        tiles: [
            [42.33, -4.80, 45.20, 0.00], [42.33, 0.00, 45.20, 4.20], [42.33, 4.20, 45.20, 8.23],
            [45.20, -4.80, 48.10, 0.00], [45.20, 0.00, 48.10, 4.20], [45.20, 4.20, 48.10, 8.23],
            [48.10, -4.80, 51.09, 0.00], [48.10, 0.00, 51.09, 4.20], [48.10, 4.20, 51.09, 8.23]
        ]
    },
    ES: {
        name: 'Шпанија', iso: 'ES', wdQid: 'Q29', localLang: 'es', latinToCyrl: false,
        tiles: [
            [36.00, -9.30, 39.90, -4.80], [36.00, -4.80, 39.90, -0.30], [36.00, -0.30, 39.90, 4.33],
            [39.90, -9.30, 43.79, -4.80], [39.90, -4.80, 43.79, -0.30], [39.90, -0.30, 43.79, 4.33]
        ]
    },
    PT: { name: 'Португалија', iso: 'PT', wdQid: 'Q45', localLang: 'pt', latinToCyrl: false, bbox: [36.96, -9.50, 42.16, -6.19] },
    CH: { name: 'Швајцарска', iso: 'CH', wdQid: 'Q39', localLang: 'de', latinToCyrl: false, bbox: [45.81, 5.95, 47.81, 10.50] },
    BE: { name: 'Белгија', iso: 'BE', wdQid: 'Q31', localLang: 'nl', latinToCyrl: false, bbox: [49.49, 2.54, 51.51, 6.41] },
    NL: { name: 'Холандија', iso: 'NL', wdQid: 'Q55', localLang: 'nl', latinToCyrl: false, bbox: [50.75, 3.35, 53.56, 7.23] },
    GB: {
        name: 'Велика Британија', iso: 'GB', wdQid: 'Q145', localLang: 'en', latinToCyrl: false,
        tiles: [
            [49.90, -8.20, 53.50, -2.50], [49.90, -2.50, 53.50, 1.77],
            [53.50, -8.20, 58.70, -2.50], [53.50, -2.50, 58.70, 1.77]
        ]
    },
    IE: { name: 'Ирска', iso: 'IE', wdQid: 'Q27', localLang: 'en', latinToCyrl: false, bbox: [51.42, -10.48, 55.39, -5.99] },
    DK: { name: 'Данска', iso: 'DK', wdQid: 'Q35', localLang: 'da', latinToCyrl: false, bbox: [54.55, 8.07, 57.76, 15.20] },
    SE: {
        name: 'Шведска', iso: 'SE', wdQid: 'Q34', localLang: 'sv', latinToCyrl: false,
        tiles: [[55.33, 10.95, 62.00, 20.00], [62.00, 10.95, 69.06, 24.17]]
    },
    NO: {
        name: 'Норвешка', iso: 'NO', wdQid: 'Q20', localLang: 'nb', latinToCyrl: false,
        tiles: [[57.95, 4.65, 64.00, 14.00], [64.00, 10.00, 71.19, 31.17]]
    },
    FI: {
        name: 'Финска', iso: 'FI', wdQid: 'Q33', localLang: 'fi', latinToCyrl: false,
        tiles: [[59.80, 19.47, 65.00, 31.59], [65.00, 20.55, 70.10, 31.59]]
    },
    LT: { name: 'Литванија', iso: 'LT', wdQid: 'Q37', localLang: 'lt', latinToCyrl: false, bbox: [53.89, 20.93, 56.45, 26.84] },
    LV: { name: 'Летонија', iso: 'LV', wdQid: 'Q211', localLang: 'lv', latinToCyrl: false, bbox: [55.67, 20.97, 58.09, 28.25] },
    EE: { name: 'Естонија', iso: 'EE', wdQid: 'Q191', localLang: 'et', latinToCyrl: false, bbox: [57.50, 21.76, 59.68, 28.21] },
    TR_EU: { name: 'Европска Турска', iso: 'TR', wdQid: 'Q43', localLang: 'tr', latinToCyrl: false, bbox: [40.00, 26.00, 42.12, 29.50] },
    RU_EU: {
        name: 'Европска Русија', iso: 'RU', wdQid: 'Q159', localLang: 'ru', latinToCyrl: false,
        tiles: [
            [45.00, 36.00, 51.00, 48.00],
            [51.00, 31.00, 56.00, 42.00], [51.00, 42.00, 56.00, 52.00],
            [56.00, 27.50, 61.00, 40.00], [56.00, 40.00, 61.00, 52.00],
            [61.00, 29.00, 67.00, 46.00]
        ]
    }
};

// ============================================================================
// 2. RAZREDI, VRSTE, PODVRSTE (iz teme_opcije za tema_id = 3)
// ============================================================================
const RAZRED_LABELS = {
    '0': 'с(е)рб',
    '1': 'влах',
    '2': 'венет/венд',
    '3': 'илир',
    '4': 'косово',
    '5': 'сег/сиг',
    '6': 'слат',
    '7': 'вар',
    '8': 'лоз',
    '9': 'луг',
    '10': 'тер'
};

const VRSTA_LABELS = {
    '0': 'вода',
    '1': 'равница',
    '2': 'узвишење'
};

const PODVRSTA_LABELS = {
    '0': 'мјесто',
    '1': 'ријека',
    '2': 'језеро',
    '3': 'море',
    '4': 'област',
    '5': 'планина'
};

// ============================================================================
// 3. NORMALIZACIJA I PRAVILA PREPOZNAVANJA KORENA
// ============================================================================
const CYR_TO_LAT_MATCH = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'ђ': 'dj', 'е': 'e', 'ё': 'e', 'є': 'e',
    'ж': 'ž', 'з': 'z', 'и': 'i', 'і': 'i', 'ї': 'i', 'й': 'j', 'ј': 'j', 'к': 'k', 'л': 'l',
    'љ': 'lj', 'м': 'm', 'н': 'n', 'њ': 'nj', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't',
    'ћ': 'c', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'c', 'џ': 'dz', 'ш': 'š', 'щ': 'št',
    'ъ': 'ă', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'ju', 'я': 'ja', 'ў': 'u', 'ґ': 'g'
};

const GRK_TO_LAT_MATCH = {
    'α': 'a', 'ά': 'a', 'β': 'v', 'γ': 'g', 'δ': 'd', 'ε': 'e', 'έ': 'e', 'ζ': 'z',
    'η': 'i', 'ή': 'i', 'θ': 'th', 'ι': 'i', 'ί': 'i', 'ϊ': 'i', 'ΐ': 'i', 'κ': 'k',
    'λ': 'l', 'μ': 'm', 'ν': 'n', 'ξ': 'x', 'ο': 'o', 'ό': 'o', 'π': 'p', 'ρ': 'r',
    'σ': 's', 'ς': 's', 'τ': 't', 'υ': 'y', 'ύ': 'y', 'ϋ': 'y', 'ΰ': 'y', 'φ': 'f',
    'χ': 'h', 'ψ': 'ps', 'ω': 'o', 'ώ': 'o'
};

function normalizeForMatch(str) {
    if (!str) return '';
    let s = String(str).toLowerCase();
    // Romanian â/î -> i so Sârbi/Sîrbi matches sirb
    s = s.replace(/[âî]/g, 'i');
    // Sacuvaj š i ž (da šeg/lož ne upadnu u seg/loz!) pre NFD skidanja dijakritika
    s = s.replace(/š/g, '\uE001').replace(/ž/g, '\uE002');
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    s = s.replace(/\uE001/g, 'š').replace(/\uE002/g, 'ž');
    s = s.replace(/ł/g, 'l').replace(/đ/g, 'dj').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae');
    let out = '';
    for (const ch of s) {
        if (CYR_TO_LAT_MATCH[ch] !== undefined) out += CYR_TO_LAT_MATCH[ch];
        else if (GRK_TO_LAT_MATCH[ch] !== undefined) out += GRK_TO_LAT_MATCH[ch];
        else out += ch;
    }
    return out;
}

// Reči koje su lažni pogoci (nisu toponimski koreni)
const FALSE_POSITIVE_WORDS = new Set([
    'bulevar', 'bulvar', 'rezervar', 'rezervoar', 'samovar', 'pivovar', 'cokoladovar',
    'kravar', 'kravari', 'kravarica', 'kravare', 'travar', 'travari', 'drvar', 'drvari',
    'kuvar', 'kuvari', 'cuvar', 'cuvari', 'bravar', 'bravari',
    'terminal', 'terasa', 'terase', 'terasi', 'terasite', 'teritorija', 'teritorij', 'terapija', 'teren', 'tereni',
    'vlast', 'vlasti', 'vlastiti', 'signal', 'segment', 'termoelektrana', 'termocentrala',
    'venets', 'venec', 'veneci',
    // Albanske opste reci: vend/vendi/vendit = "mesto", lugu/lugut/lugit = "dolina"
    'vendit', 'vendi', 'lugu', 'lugut', 'lugit'
]);

const RAZRED_RULES = [
    { id: '0', test: w => /^(srb|serb|sirb)/.test(w) },
    { id: '1', test: w => /^(veles|veleš|velež|vlah|vlach|vlas|vlaš|vlh)/.test(w) && !/^vlast/.test(w) },
    { id: '2', test: w => /^(venet|vind|vend|vand|wend|wind)/.test(w) && !/^(windmuhle|windpark|windrad|vending|window)/.test(w) },
    { id: '3', test: w => /^(ilir|ilyr|illyr)/.test(w) },
    { id: '4', test: w => /^(kosov|kosiv)/.test(w) },
    { id: '5', test: w => /^(seg|sig|szeg|szig)/.test(w) && !/^(signal|segment)/.test(w) },
    { id: '6', test: w => /^slat/.test(w) },
    { id: '7', test: w => (/^var/.test(w) || (w.length >= 4 && /var$/.test(w))) && !FALSE_POSITIVE_WORDS.has(w) },
    { id: '8', test: w => /^loz/.test(w) },
    { id: '9', test: w => /^lug/.test(w) }
    // razred '10' (тер) namerno iskljucen po odluci korisnika zbog prevelike viseznaacnosti
];

function matchToponymRazred(...candidateNames) {
    for (const raw of candidateNames) {
        if (!raw) continue;
        const norm = normalizeForMatch(raw);
        const words = norm.split(/[^a-zšžă]+/).filter(Boolean);
        for (const rule of RAZRED_RULES) {
            for (const w of words) {
                if (w.length < 3) continue;
                if (FALSE_POSITIVE_WORDS.has(w)) continue;
                if (rule.test(w)) {
                    return { razred: rule.id, matchedToken: w, matchedName: raw };
                }
            }
        }
    }
    return null;
}

// Overpass POSIX ERE regex (bez \s koji Overpass ne podrzava!)
const OVERPASS_NAME_REGEX =
    '(^|[ /-])(' +
    'srb|serb|sirb|sârb|sîrb|срб|серб|сирб|σερβ|σέρβ|' +
    'veles|veleš|velež|vlah|vlach|vlaš|vlas|vlh|велес|велеш|вележ|влах|влаш|влас|влх|βλαχ|βλάχ|' +
    'venet|vind|vend|vand|wend|wind|венет|винд|венд|ванд|' +
    'ilir|ilyr|illyr|илир|иллир|ιλλυρ|' +
    'kosov|kosiv|косов|косів|κοσοβ|κουσουβ|κουσοβ|' +
    'seg|sig|szeg|szig|сег|сиг|' +
    'slat|слат|' +
    'var|vár|вар|' +
    'loz|лоз|' +
    'lug|луг|' +
    'ter|тер' +
    ')|(var|vár|вар)($|[ /-])';

// ============================================================================
// 4. PRELOVLJAVANJE (SAMO ZA SLOVENSKE JEZIKE SA latinToCyrl = true!)
// ============================================================================
function hasCyrillic(s) {
    return /[\u0400-\u04FF]/.test(s || '');
}

function hasGreek(s) {
    return /[\u0370-\u03FF]/.test(s || '');
}

function srLatinToCyrillic(text) {
    if (!text) return '';
    let s = String(text);
    const pairs = [
        ['Dž', 'Џ'], ['DŽ', 'Џ'], ['dž', 'џ'],
        ['Lj', 'Љ'], ['LJ', 'Љ'], ['lj', 'љ'],
        ['Nj', 'Њ'], ['NJ', 'Њ'], ['nj', 'њ']
    ];
    for (const [l, c] of pairs) s = s.split(l).join(c);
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

function isForeignLatinWord(text) {
    if (!text) return false;
    // Strana slova, albanski/strani digrafi (sh, th, dh, xh, gj, zh, ll, rr) i albanske geografske reci
    return /[qwxäöüßàéèêëíìîïóòôúùûñçőűăâîșțłńśźżąćęřěů]/i.test(text) ||
        /(sh|th|dh|xh|gj|zh|ll|rr)/i.test(text) ||
        /\b(maja|kodra|mali|gjiri|kulmi|stanet|lugu|lugut|lugit|fusha|liqeni|lumi|të|së)\b/i.test(text) ||
        /\s(i|e)\s/i.test(text);
}

function buildOpis(tags, wd, cfg) {
    // 1. Prvenstvo: srpski cirilicni naziv iz OSM ili Wikidata
    const srName = tags?.['name:sr'] || wd?.srLabel;
    if (srName && hasCyrillic(srName)) {
        return srName.trim().substring(0, 255);
    }

    const rawName = tags?.name || wd?.localLabel || wd?.enLabel || '';
    if (!rawName) return '';

    // 2. Ako je vec na cirilici (npr. BG, MK, RS, UA, RU) - zadrzi autenticni cirilicni naziv
    if (hasCyrillic(rawName)) {
        return rawName.trim().substring(0, 255);
    }

    // 3. Ako je zemlja sa latinToCyrl = true (ME, RS, BA, HR, MK) i naziv nema strana slova
    if (cfg.latinToCyrl && !isForeignLatinWord(rawName)) {
        return srLatinToCyrillic(rawName).trim().substring(0, 255);
    }

    // 4. Ako je grcki naziv, dodaj latinicni/en u zagradi ako postoji (bez slepog preslovljavanja!)
    if (hasGreek(rawName)) {
        const alt = tags?.['name:en'] || tags?.int_name || wd?.enLabel;
        if (alt && alt !== rawName) {
            return `${rawName} (${alt})`.trim().substring(0, 255);
        }
    }

    // 5. Za sve ostale jezike (HU, RO, DE, IT, PL, CZ, AL, TR...) zadrzi izvorni naziv bez slepog preslovljavanja
    return rawName.trim().substring(0, 255);
}

// ============================================================================
// 5. GEOMETRIJSKI ALATI (distance, simplify, stitch ways, peak buffer)
// ============================================================================
function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function perpDistSq(p, a, b) {
    let x = a[0], y = a[1];
    let dx = b[0] - x, dy = b[1] - y;
    if (dx !== 0 || dy !== 0) {
        const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
        if (t > 1) { x = b[0]; y = b[1]; }
        else if (t > 0) { x += dx * t; y += dy * t; }
    }
    dx = p[0] - x; dy = p[1] - y;
    return dx * dx + dy * dy;
}

function simplifyLine(points, tolerance = 0.0008, maxPts = 120) {
    if (!Array.isArray(points) || points.length <= 2) return points;
    const sqTol = tolerance * tolerance;
    const markers = new Uint8Array(points.length);
    markers[0] = 1;
    markers[points.length - 1] = 1;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
        const [first, last] = stack.pop();
        let maxSq = 0, idx = 0;
        for (let i = first + 1; i < last; i++) {
            const sq = perpDistSq(points[i], points[first], points[last]);
            if (sq > maxSq) { maxSq = sq; idx = i; }
        }
        if (maxSq > sqTol) {
            markers[idx] = 1;
            stack.push([first, idx], [idx, last]);
        }
    }
    let res = points.filter((_, i) => markers[i]);
    if (res.length > maxPts) {
        return simplifyLine(points, tolerance * 1.8, maxPts);
    }
    return res.map(([lon, lat]) => [Number(lon.toFixed(6)), Number(lat.toFixed(6))]);
}

function makeCirclePolygon(lon, lat, radiusKm = 1.0, sides = 12) {
    const ring = [];
    const dLat = radiusKm / 111.32;
    const dLon = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
    for (let i = 0; i < sides; i++) {
        const angle = (2 * Math.PI * i) / sides;
        ring.push([
            Number((lon + dLon * Math.cos(angle)).toFixed(6)),
            Number((lat + dLat * Math.sin(angle)).toFixed(6))
        ]);
    }
    ring.push(ring[0]);
    return [ring];
}

function stitchSegments(segments) {
    if (!segments.length) return [];
    const remaining = segments.map(s => s.slice()).filter(s => s.length >= 2);
    const chains = [];
    const eq = (a, b) => Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4;

    while (remaining.length) {
        let chain = remaining.shift();
        let merged = true;
        while (merged) {
            merged = false;
            for (let i = 0; i < remaining.length; i++) {
                const seg = remaining[i];
                const cStart = chain[0], cEnd = chain[chain.length - 1];
                const sStart = seg[0], sEnd = seg[seg.length - 1];
                if (eq(cEnd, sStart)) {
                    chain = chain.concat(seg.slice(1));
                } else if (eq(cEnd, sEnd)) {
                    chain = chain.concat(seg.slice(0, -1).reverse());
                } else if (eq(cStart, sEnd)) {
                    chain = seg.concat(chain.slice(1));
                } else if (eq(cStart, sStart)) {
                    chain = seg.slice(1).reverse().concat(chain);
                } else {
                    continue;
                }
                remaining.splice(i, 1);
                merged = true;
                break;
            }
        }
        chains.push(chain);
    }
    chains.sort((a, b) => b.length - a.length);
    return chains;
}

function centroidOfCoords(type, coords) {
    if (type === 'Point') return { lon: coords[0], lat: coords[1] };
    const pts = type === 'LineString' ? coords : (type === 'Polygon' ? coords[0] : []);
    if (!pts.length) return null;
    let sumLon = 0, sumLat = 0;
    for (const p of pts) { sumLon += p[0]; sumLat += p[1]; }
    return { lon: sumLon / pts.length, lat: sumLat / pts.length };
}

function extractOsmGeometry(el) {
    if (el.type === 'node' && el.lat != null && el.lon != null) {
        return { type: 'Point', coordinates: [Number(el.lon.toFixed(6)), Number(el.lat.toFixed(6))] };
    }
    if (el.type === 'way' && Array.isArray(el.geometry) && el.geometry.length >= 2) {
        const pts = el.geometry.map(g => [Number(g.lon.toFixed(6)), Number(g.lat.toFixed(6))]);
        const first = pts[0], last = pts[pts.length - 1];
        const isClosed = pts.length >= 4 && Math.abs(first[0] - last[0]) < 1e-5 && Math.abs(first[1] - last[1]) < 1e-5;
        if (isClosed) {
            const simp = simplifyLine(pts, 0.0005, 80);
            if (simp.length >= 4) {
                if (simp[0][0] !== simp[simp.length - 1][0] || simp[0][1] !== simp[simp.length - 1][1]) simp.push(simp[0]);
                return { type: 'Polygon', coordinates: [simp] };
            }
        }
        return { type: 'LineString', coordinates: simplifyLine(pts, 0.0008, 120) };
    }
    if (el.type === 'relation' && Array.isArray(el.members)) {
        const outerSegs = [];
        for (const m of el.members) {
            if (m.type === 'way' && Array.isArray(m.geometry) && m.geometry.length >= 2 && m.role !== 'inner') {
                outerSegs.push(m.geometry.map(g => [Number(g.lon.toFixed(6)), Number(g.lat.toFixed(6))]));
            }
        }
        if (outerSegs.length) {
            const chains = stitchSegments(outerSegs);
            const longest = chains[0];
            if (longest && longest.length >= 2) {
                const first = longest[0], last = longest[longest.length - 1];
                const isClosed = longest.length >= 4 && Math.abs(first[0] - last[0]) < 1e-3 && Math.abs(first[1] - last[1]) < 1e-3;
                if (isClosed) {
                    const simp = simplifyLine(longest, 0.001, 100);
                    if (simp.length >= 4) {
                        if (simp[0][0] !== simp[simp.length - 1][0] || simp[0][1] !== simp[simp.length - 1][1]) simp.push(simp[0]);
                        return { type: 'Polygon', coordinates: [simp] };
                    }
                }
                return { type: 'LineString', coordinates: simplifyLine(longest, 0.001, 120) };
            }
        }
    }
    if (el.center && el.center.lat != null && el.center.lon != null) {
        return { type: 'Point', coordinates: [Number(el.center.lon.toFixed(6)), Number(el.center.lat.toFixed(6))] };
    }
    return null;
}

// ============================================================================
// 6. KLASIFIKACIJA PODVRSTE I VRSTE (po pravilima korisnika)
// ============================================================================
function classifyPodvrstaFromOsm(tags) {
    if (!tags) return '0';
    if (tags.waterway === 'river' || tags.waterway === 'stream') return '1'; // ријека
    if (tags.natural === 'water' || tags.water) return '2'; // језеро
    if (tags.place === 'sea' || tags.natural === 'bay' || tags.natural === 'strait') return '3'; // море
    if (tags.natural === 'peak' || tags.natural === 'mountain_range' || tags.natural === 'massif' || tags.natural === 'ridge') return '5'; // планина
    if (
        tags.boundary === 'administrative' ||
        ['region', 'county', 'district', 'municipality'].includes(tags.place) ||
        ['valley', 'plain', 'plateau', 'peninsula'].includes(tags.natural)
    ) return '4'; // област
    return '0'; // мјесто
}

function classifyVrsta(podvrsta, eleMeters, tags) {
    // 1. Rijeka, jezero, more -> voda (0)
    if (podvrsta === '1' || podvrsta === '2' || podvrsta === '3') return '0';
    // 2. Planina -> uzvisenje (2)
    if (podvrsta === '5') return '2';
    // 3. Ako imamo nadmorsku visinu >= 500m -> uzvisenje (2)
    if (eleMeters != null && !isNaN(eleMeters) && eleMeters >= 500) return '2';
    if (tags?.natural && ['peak', 'ridge', 'hill', 'mountain_range', 'massif', 'saddle'].includes(tags.natural)) return '2';
    // 4. Podrazumevano kad nije sigurno -> ravnica (1)
    return '1';
}

function parseElevation(tags, wd) {
    if (tags?.ele) {
        const m = String(tags.ele).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
        if (m) return parseFloat(m[0]);
    }
    if (wd?.ele != null && !isNaN(wd.ele)) return Number(wd.ele);
    return null;
}

// ============================================================================
// 7. MREZNI UPITI SA KESIRANJEM (Overpass + Wikidata)
// ============================================================================
const sleep = ms => new Promise(r => setTimeout(r, ms));

const OVERPASS_ENDPOINTS = [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://lz4.overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
];

async function queryOverpass(ql, cacheFile, refresh) {
    if (!refresh && fs.existsSync(cacheFile)) {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    }
    let lastErr;
    for (let attempt = 0; attempt < 8; attempt++) {
        const url = OVERPASS_ENDPOINTS[attempt % OVERPASS_ENDPOINTS.length];
        try {
            const resp = await fetch(url, {
                method: 'POST',
                signal: AbortSignal.timeout(90000),
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'User-Agent': 'KartaSrbApp_Toponyms/1.0 (https://github.com/karta)'
                },
                body: 'data=' + encodeURIComponent(ql)
            });
            if (!resp.ok) {
                const bodySnippet = (await resp.text()).replace(/\s+/g, ' ').slice(0, 180);
                throw new Error(`HTTP ${resp.status} (${url}): ${bodySnippet}`);
            }
            const json = await resp.json();
            fs.writeFileSync(cacheFile, JSON.stringify(json));
            return json;
        } catch (err) {
            lastErr = err;
            console.warn(`  [Overpass] pokusaj ${attempt + 1} neuspesan (${err.message}), cekam...`);
            await sleep(2500 + attempt * 2000);
        }
    }
    throw lastErr;
}

async function fetchOsmForTile(cc, tileIdx, bbox, refresh) {
    const [s, w, n, e] = bbox;
    const bboxStr = `${s},${w},${n},${e}`;
    const cachePoints = path.join(CACHE_DIR, `osm_${cc}_t${tileIdx}_pts.json`);
    const cacheMeta = path.join(CACHE_DIR, `osm_${cc}_t${tileIdx}_meta.json`);
    const cacheGeom = path.join(CACHE_DIR, `osm_${cc}_t${tileIdx}_geom.json`);

    // Faza 1A: Brzi indeksirani upit za naselja i planinske vrhove (out; ukljucuje lat/lon + tagove!)
    const qlPoints = `
[out:json][timeout:90];
(
  node["place"~"^(city|town|village|hamlet|suburb|isolated_dwelling|locality)$"]["name"](${bboxStr});
  node["natural"="peak"]["name"](${bboxStr});
);
out;
`;
    // Faza 1B: Brzi indeksirani upit SAMO ZA TAGOVE (out tags;) reka, jezera, mora, oblasti, masiva
    const qlMeta = `
[out:json][timeout:90];
(
  way["waterway"="river"]["name"](${bboxStr});
  relation["waterway"="river"]["name"](${bboxStr});
  way["natural"="water"]["name"](${bboxStr});
  relation["natural"="water"]["name"](${bboxStr});
  way["natural"~"^(bay|strait|valley|plain|plateau|peninsula|mountain_range|massif|ridge)$"]["name"](${bboxStr});
  relation["natural"~"^(bay|strait|valley|plain|plateau|peninsula|mountain_range|massif|ridge)$"]["name"](${bboxStr});
  relation["place"~"^(sea|region)$"]["name"](${bboxStr});
);
out tags;
`;

    console.log(`  [${cc}] Tile ${tileIdx} (${bboxStr}): Faza 1A (naselja/vrhovi)...`);
    const hadPts = !refresh && fs.existsSync(cachePoints);
    const resPts = await queryOverpass(qlPoints, cachePoints, refresh);
    if (!hadPts) await sleep(1000);

    console.log(`  [${cc}] Tile ${tileIdx} (${bboxStr}): Faza 1B (tagovi reka/jezera/planina/oblasti)...`);
    const hadMeta = !refresh && fs.existsSync(cacheMeta);
    const resMeta = await queryOverpass(qlMeta, cacheMeta, refresh);

    // Lokalno filtriranje Faze 1B da bismo trazili geometriju SAMO za poklopljene way/relation ID-jeve!
    const matchedWayIds = [];
    const matchedRelIds = [];
    for (const el of (resMeta.elements || [])) {
        const t = el.tags || {};
        if (matchToponymRazred(t.name, t['name:sr'], t['name:en'], t.int_name)) {
            if (el.type === 'way') matchedWayIds.push(el.id);
            else if (el.type === 'relation') matchedRelIds.push(el.id);
        }
    }

    let geomElements = [];
    if (matchedWayIds.length > 0 || matchedRelIds.length > 0) {
        if (!hadMeta) await sleep(1000);
        const idParts = [];
        if (matchedWayIds.length) idParts.push(`  way(id:${matchedWayIds.join(',')});`);
        if (matchedRelIds.length) idParts.push(`  relation(id:${matchedRelIds.join(',')});`);
        const qlGeom = `[out:json][timeout:90];\n(\n${idParts.join('\n')}\n);\nout geom tags;\n`;
        console.log(`  [${cc}] Tile ${tileIdx}: Faza 2 (geometrija za ${matchedWayIds.length} way + ${matchedRelIds.length} relation)...`);
        const resGeom = await queryOverpass(qlGeom, cacheGeom, refresh);
        geomElements = resGeom.elements || [];
    }

    return [...(resPts.elements || []), ...geomElements];
}

async function fetchWikidataForCountry(cc, cfg, refresh) {
    const cacheFile = path.join(CACHE_DIR, `wd_${cc}.json`);
    if (!refresh && fs.existsSync(cacheFile)) {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    }

    const wdRegex =
        '(^|[\\\\s\\\\-/(])(' +
        'srb|serb|sirb|sârb|sîrb|срб|серб|сирб|' +
        'veles|veleš|velež|vlah|vlach|vlaš|vlas|vlh|велес|велеш|вележ|влах|влаш|влас|влх|' +
        'venet|vind|vend|vand|wend|wind|венет|винд|венд|ванд|' +
        'ilir|ilyr|illyr|илир|иллир|' +
        'kosov|kosiv|косов|косів|' +
        'seg|sig|szeg|szig|сег|сиг|' +
        'slat|слат|' +
        'var|vár|вар|' +
        'loz|лоз|' +
        'lug|луг|' +
        'ter|тер' +
        ')|(var|vár|вар)($|[\\\\s\\\\-/),])';

    // Brzi direktni SPARQL upit (bez skupog P279* koji izaziva 504 na Wikidata)
    const sparql = `
SELECT DISTINCT ?item ?coord ?ele ?srLabel ?enLabel ?localLabel ?srWiki ?enWiki ?localWiki WHERE {
  VALUES ?type { wd:Q486972 wd:Q515 wd:Q3957 wd:Q532 wd:Q5084 wd:Q15284 wd:Q4022 wd:Q23397 wd:Q8502 wd:Q82794 wd:Q1549591 }
  ?item wdt:P17 wd:${cfg.wdQid} ;
        wdt:P31 ?type ;
        wdt:P625 ?coord .
  ?item rdfs:label ?anyLabel .
  FILTER(LANG(?anyLabel) IN ("${cfg.localLang}", "sr", "en"))
  FILTER(REGEX(?anyLabel, "${wdRegex}", "i"))
  OPTIONAL { ?item wdt:P2044 ?ele . }
  OPTIONAL { ?item rdfs:label ?srLabel . FILTER(LANG(?srLabel) = "sr") }
  OPTIONAL { ?item rdfs:label ?enLabel . FILTER(LANG(?enLabel) = "en") }
  OPTIONAL { ?item rdfs:label ?localLabel . FILTER(LANG(?localLabel) = "${cfg.localLang}") }
  OPTIONAL { ?srWiki schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> . }
  OPTIONAL { ?enWiki schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  OPTIONAL { ?localWiki schema:about ?item ; schema:isPartOf <https://${cfg.localLang}.wikipedia.org/> . }
}
LIMIT 3000
`;
    console.log(`  [${cc}] Preuzimanje Wikidata SPARQL...`);
    try {
        const resp = await fetch('https://query.wikidata.org/sparql?format=json', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'Accept': 'application/sparql-results+json',
                'User-Agent': 'KartaToponymsBot/1.0 (historical map project)'
            },
            body: 'query=' + encodeURIComponent(sparql)
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const json = await resp.json();
        const byQid = new Map();
        for (const b of (json.results?.bindings || [])) {
            const qid = b.item?.value?.split('/').pop();
            if (!qid) continue;
            const m = b.coord?.value?.match(/Point\(([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\)/i);
            if (!m) continue;
            if (!byQid.has(qid)) {
                byQid.set(qid, {
                    qid,
                    lon: parseFloat(m[1]),
                    lat: parseFloat(m[2]),
                    ele: b.ele ? parseFloat(b.ele.value) : null,
                    srLabel: b.srLabel?.value || null,
                    enLabel: b.enLabel?.value || null,
                    localLabel: b.localLabel?.value || null,
                    srWiki: b.srWiki?.value || null,
                    enWiki: b.enWiki?.value || null,
                    localWiki: b.localWiki?.value || null
                });
            }
        }
        const arr = [...byQid.values()];
        fs.writeFileSync(cacheFile, JSON.stringify(arr, null, 2));
        console.log(`  [${cc}] Wikidata: ${arr.length} stavki.`);
        return arr;
    } catch (err) {
        console.warn(`  [${cc}] Wikidata SPARQL upozorenje: ${err.message} (nastavljam samo sa OSM)`);
        return [];
    }
}

// ============================================================================
// 8. POSTOJECI UNOSI (table_3 za dedup + table_2 za preuzimanje izvora)
// ============================================================================
function loadExistingTable3() {
    const files = fs.readdirSync(DB_DIR).filter(f => /^prod_table_3_backup_.*\.json$/.test(f)).sort();
    if (!files.length) return [];
    const latest = path.join(DB_DIR, files[files.length - 1]);
    const data = JSON.parse(fs.readFileSync(latest, 'utf8'));
    const pts = [];
    for (const r of (data.rows || [])) {
        let lon = null, lat = null;
        if (r.tacke) {
            try {
                const parsed = JSON.parse(r.tacke);
                if (r.tacke0 === 'Point' && Array.isArray(parsed) && parsed.length >= 2) {
                    lon = parsed[0]; lat = parsed[1];
                } else if (r.tacke0 === 'LineString' && Array.isArray(parsed) && parsed.length) {
                    const mid = parsed[Math.floor(parsed.length / 2)];
                    lon = mid[0]; lat = mid[1];
                } else if (r.tacke0 === 'Polygon' && Array.isArray(parsed) && parsed[0]?.length) {
                    const c = centroidOfCoords('Polygon', parsed);
                    if (c) { lon = c.lon; lat = c.lat; }
                }
            } catch {}
        }
        if (lon != null && lat != null) {
            pts.push({
                id: r.id,
                lon, lat,
                razred: String(r.razred),
                opis: r.opis || '',
                normOpis: normalizeForMatch(r.opis || '')
            });
        }
    }
    return pts;
}

function loadTable2ForCrossCheck() {
    const files = fs.readdirSync(DB_DIR).filter(f => /^prod_table2_backup_.*\.json$/.test(f)).sort();
    if (!files.length) return [];
    const latest = path.join(DB_DIR, files[files.length - 1]);
    const data = JSON.parse(fs.readFileSync(latest, 'utf8'));
    const rows = data.table_2 || data.rows || [];
    const out = [];
    for (const r of rows) {
        if (!r.tacke || !r.opis) continue;
        let lon = null, lat = null;
        try {
            const p = JSON.parse(r.tacke);
            if (Array.isArray(p) && typeof p[0] === 'number') { lon = p[0]; lat = p[1]; }
        } catch {}
        if (lon == null || lat == null) continue;
        const m = matchToponymRazred(r.opis);
        if (m) {
            out.push({
                id: r.id,
                lon, lat,
                opis: r.opis.trim(),
                izvor: (r.izvor || '').trim(),
                razred: m.razred,
                matchedToken: m.matchedToken
            });
        }
    }
    return out;
}

// ============================================================================
// 9. OBRADA JEDNE ZEMLJE / OBLASTI
// ============================================================================
async function processCountry(cc, refresh, existingT3, table2Hits) {
    const cfg = COUNTRIES[cc];
    if (!cfg) {
        console.error(`Nepoznata oblast: ${cc}`);
        return;
    }
    console.log(`\n========== [${cc}] ${cfg.name} ==========`);
    const tiles = cfg.tiles || [cfg.bbox];

    // 1. OSM podaci po plocama
    const rawOsm = [];
    const seenOsmKey = new Set();
    for (let i = 0; i < tiles.length; i++) {
        const els = await fetchOsmForTile(cc, i, tiles[i], refresh);
        for (const el of els) {
            const key = `${el.type}/${el.id}`;
            if (seenOsmKey.has(key)) continue;
            seenOsmKey.add(key);
            rawOsm.push(el);
        }
        if (i < tiles.length - 1) await sleep(1500);
    }
    console.log(`  [${cc}] Ukupno sirovih OSM elemenata: ${rawOsm.length}`);

    // 2. Wikidata podaci
    const wdItems = await fetchWikidataForCountry(cc, cfg, refresh);
    const wdByQid = new Map(wdItems.map(w => [w.qid, w]));

    // 3. Filtriranje po strogim pravilima korena i spajanje delova reka
    const riverGroups = new Map();
    const candidates = [];

    for (const el of rawOsm) {
        const tags = el.tags || {};
        const match = matchToponymRazred(tags.name, tags['name:sr'], tags['name:en'], tags.int_name);
        if (!match) continue;

        const podvrsta = classifyPodvrstaFromOsm(tags);
        const geom = extractOsmGeometry(el);
        if (!geom) continue;

        // Ako je reka sastavljena od vise way-eva, grupisemo po nazivu radi spajanja u jedan polyline
        if (podvrsta === '1' && geom.type === 'LineString') {
            const gKey = `${normalizeForMatch(tags.name)}|${match.razred}`;
            if (!riverGroups.has(gKey)) {
                riverGroups.set(gKey, { tags, match, segments: [], osmIds: [] });
            }
            const grp = riverGroups.get(gKey);
            grp.segments.push(geom.coordinates);
            grp.osmIds.push(`${el.type}/${el.id}`);
            if (!grp.tags.wikidata && tags.wikidata) grp.tags.wikidata = tags.wikidata;
            if (!grp.tags.wikipedia && tags.wikipedia) grp.tags.wikipedia = tags.wikipedia;
            continue;
        }

        // Strogo pravilo geometrije korisnika:
        // jezero(2)/more(3)/oblast(4)/planina-masiv(5) -> Polygon
        // planinski vrh (natural=peak) -> Point
        // rijeka(1) -> LineString
        // mjesto(0) -> Point
        let finalGeom = geom;
        let geomSource = `osm_${geom.type.toLowerCase()}`;

        if (podvrsta === '0') {
            const c = centroidOfCoords(geom.type, geom.coordinates);
            if (!c) continue;
            finalGeom = { type: 'Point', coordinates: [Number(c.lon.toFixed(6)), Number(c.lat.toFixed(6))] };
            geomSource = 'osm_point';
        } else if (podvrsta === '1') {
            // Reka mora biti LineString - preskoci ako je samo tacka ili poligon bez linije
            if (geom.type !== 'LineString') continue;
        } else if (podvrsta === '5' && tags.natural === 'peak' && geom.type === 'Point') {
            // Planinski vrh je tacka (Point)
            finalGeom = geom;
            geomSource = 'osm_peak_point';
        } else if (['2', '3', '4', '5'].includes(podvrsta)) {
            if (geom.type !== 'Polygon') {
                // Za jezera/mora/oblasti/planinske masive bez poligona preskacemo
                continue;
            }
        }

        const c = centroidOfCoords(finalGeom.type, finalGeom.coordinates);
        if (!c) continue;

        const wd = tags.wikidata ? wdByQid.get(tags.wikidata) : null;
        candidates.push({
            tags,
            wd,
            match,
            podvrsta,
            geometry: finalGeom,
            geomSource,
            lat: c.lat,
            lon: c.lon,
            osmId: `${el.type}/${el.id}`,
            source: wd ? 'osm+wikidata' : 'osm'
        });
    }

    // Dodaj spojene reke
    for (const grp of riverGroups.values()) {
        const chains = stitchSegments(grp.segments);
        const longest = chains[0];
        if (!longest || longest.length < 2) continue;
        const simp = simplifyLine(longest, 0.0008, 120);
        const c = centroidOfCoords('LineString', simp);
        if (!c) continue;
        const wd = grp.tags.wikidata ? wdByQid.get(grp.tags.wikidata) : null;
        candidates.push({
            tags: grp.tags,
            wd,
            match: grp.match,
            podvrsta: '1',
            geometry: { type: 'LineString', coordinates: simp },
            geomSource: 'osm_stitched_linestring',
            lat: c.lat,
            lon: c.lon,
            osmId: grp.osmIds[0],
            source: wd ? 'osm+wikidata' : 'osm'
        });
    }

    // 4. Obogati kandidate sa najblizim Wikidata stavkama (do 1.2km + slican naziv) i dodaj WD-only naselja
    const matchedWdQids = new Set(candidates.map(c => c.wd?.qid).filter(Boolean));
    for (const c of candidates) {
        if (c.wd) continue;
        const normC = normalizeForMatch(c.tags?.name || '');
        const nearWd = wdItems.find(w =>
            !matchedWdQids.has(w.qid) &&
            distanceMeters(c.lat, c.lon, w.lat, w.lon) < 1200 &&
            (normalizeForMatch(w.localLabel) === normC || normalizeForMatch(w.srLabel) === normC || normalizeForMatch(w.enLabel) === normC)
        );
        if (nearWd) {
            c.wd = nearWd;
            c.source = 'osm+wikidata';
            matchedWdQids.add(nearWd.qid);
        }
    }

    // 5. Deduplikacija medju kandidatima (isti razred + ista podvrsta + < 600m)
    const deduped = [];
    for (const c of candidates) {
        const dup = deduped.find(d =>
            d.match.razred === c.match.razred &&
            d.podvrsta === c.podvrsta &&
            distanceMeters(d.lat, d.lon, c.lat, c.lon) < 600
        );
        if (dup) {
            // Zadrzi onaj sa bogatijim izvorom (Wikidata/Wikipedia)
            if (!dup.wd && c.wd) {
                dup.wd = c.wd;
                dup.source = 'osm+wikidata';
            }
            continue;
        }
        deduped.push(c);
    }

    // 6. Provera u odnosu na postojece unose u table_3 i unakrsna provera sa table_2
    const features = [];
    const excelRows = [];
    let skippedT3 = 0;
    let t2Matched = 0;
    const razredCounts = {};
    const podvrstaCounts = {};

    for (const item of deduped) {
        // Preskoci ako vec postoji u table_3 (< 500m i isti razred, ili < 2000m i isti normalizovani naziv)
        const opis = buildOpis(item.tags, item.wd, cfg);
        if (!opis) continue;
        const normOpis = normalizeForMatch(opis);

        const existsInT3 = existingT3.some(e =>
            (distanceMeters(e.lat, e.lon, item.lat, item.lon) < 500 && e.razred === item.match.razred) ||
            (distanceMeters(e.lat, e.lon, item.lat, item.lon) < 2000 && e.normOpis && e.normOpis === normOpis)
        );
        if (existsInT3) {
            skippedT3++;
            continue;
        }

        const ele = parseElevation(item.tags, item.wd);
        const vrsta = classifyVrsta(item.podvrsta, ele, item.tags);

        // Izvor: Wikipedia (sr > local > en) > table_2 izvor > Wikidata > OSM
        const t2Hit = table2Hits.find(t => distanceMeters(t.lat, t.lon, item.lat, item.lon) < 1500 && t.izvor);
        let izvor = item.wd?.srWiki || item.wd?.localWiki || item.wd?.enWiki || '';
        if (!izvor && item.tags?.wikipedia) {
            const [lang, title] = item.tags.wikipedia.split(':');
            if (lang && title) izvor = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
        }
        if (t2Hit) {
            t2Matched++;
            izvor = t2Hit.izvor;
        }
        if (!izvor && item.wd?.qid) izvor = `https://www.wikidata.org/wiki/${item.wd.qid}`;
        if (!izvor && item.osmId) izvor = `https://www.openstreetmap.org/${item.osmId}`;
        izvor = izvor.substring(0, 255);

        razredCounts[item.match.razred] = (razredCounts[item.match.razred] || 0) + 1;
        podvrstaCounts[item.podvrsta] = (podvrstaCounts[item.podvrsta] || 0) + 1;

        features.push({
            type: 'Feature',
            geometry: item.geometry,
            properties: {
                opis,
                vrsta,
                podvrsta: item.podvrsta,
                razred: item.match.razred,
                izvor,
                stanje: '1',
                dodao: 1,
                tv: '0'
            }
        });

        excelRows.push({
            opis,
            original_name: item.tags?.name || item.wd?.localLabel || '',
            razred: item.match.razred,
            razred_naziv: RAZRED_LABELS[item.match.razred],
            matched_token: item.match.matchedToken,
            vrsta,
            vrsta_naziv: VRSTA_LABELS[vrsta],
            podvrsta: item.podvrsta,
            podvrsta_naziv: PODVRSTA_LABELS[item.podvrsta],
            geom_type: item.geometry.type,
            geom_source: item.geomSource,
            ele_m: ele != null ? Math.round(ele) : '',
            izvor,
            lat: Number(item.lat.toFixed(6)),
            lon: Number(item.lon.toFixed(6)),
            poreklo: item.source,
            wikidata: item.wd?.qid || '',
            table2_match: t2Hit ? `${t2Hit.opis} (id=${t2Hit.id})` : ''
        });
    }

    excelRows.sort((a, b) => Number(a.razred) - Number(b.razred) || a.opis.localeCompare(b.opis, 'sr'));

    const geojsonOut = path.join(DATA_DIR, `toponimi_${cc}.geojson`);
    fs.writeFileSync(geojsonOut, JSON.stringify({ type: 'FeatureCollection', features }, null, 2));

    const xlsxOut = path.join(DATA_DIR, `toponimi_${cc}.xlsx`);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelRows);
    ws['!cols'] = [
        { wch: 28 }, { wch: 26 }, { wch: 7 }, { wch: 13 }, { wch: 14 },
        { wch: 6 }, { wch: 11 }, { wch: 8 }, { wch: 11 },
        { wch: 11 }, { wch: 22 }, { wch: 7 }, { wch: 46 },
        { wch: 10 }, { wch: 10 }, { wch: 13 }, { wch: 11 }, { wch: 28 }
    ];
    XLSX.utils.book_append_sheet(wb, ws, `Toponimi_${cc}`);
    XLSX.writeFile(wb, xlsxOut);

    console.log(`[${cc}] GOTOVO (${cfg.name}): ${features.length} novih toponima (preskoceno iz table_3: ${skippedT3}, dopunjeno iz table_2: ${t2Matched}).`);
    console.log('     Razredi: ', Object.entries(razredCounts).map(([k, v]) => `${RAZRED_LABELS[k]}(${k})=${v}`).join(', '));
    console.log('     Podvrste:', Object.entries(podvrstaCounts).map(([k, v]) => `${PODVRSTA_LABELS[k]}(${k})=${v}`).join(', '));
    console.log(`     GeoJSON: ${geojsonOut}`);
    console.log(`     Excel:   ${xlsxOut}`);
}

async function main() {
    const args = process.argv.slice(2);
    const refresh = args.includes('--refresh');
    const codes = args.filter(a => !a.startsWith('--')).map(a => a.toUpperCase());

    if (codes.length === 0) {
        console.log('Upotreba: node scraper/fetch_toponyms_osm.js ME BG [--refresh]');
        console.log('Podrzane oblasti:', Object.keys(COUNTRIES).join(', '));
        process.exit(0);
    }

    const existingT3 = loadExistingTable3();
    const table2Hits = loadTable2ForCrossCheck();
    console.log(`Ucitano ${existingT3.length} postojecih unosa iz table_3 i ${table2Hits.length} relevantnih zapisa iz table_2.`);

    for (const cc of codes) {
        await processCountry(cc, refresh, existingT3, table2Hits);
        if (codes.length > 1) await sleep(1500);
    }
}

main().catch(err => {
    console.error('Fatalna greska:', err);
    process.exit(1);
});
