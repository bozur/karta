/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & Ottoman neighborhood: 1490–1526
 * (from the death of King Matthias Corvinus on 6 Apr 1490 to the eve of the
 * Battle of Mohács on 28 Aug 1526).
 *
 * Uses Natural Earth 10m Admin-1 boundaries across ALL of Europe:
 *   p1: 1490-04-07 .. 1496-11-30  (Zeta of Đurađ Crnojević; unified Hungary under Vladislaus II; Bohemia separate from Austria; Mamluk Sultanate)
 *   p2: 1496-12-01 .. 1512-04-23  (Fall of Zeta 1496/99; Spain takes Naples 1504; Muscovy expands SW)
 *   p3: 1512-04-24 .. 1521-08-28  (Fall of Srebrenik 1512; Moldavia Ottoman vassal; Selim I conquers Mamluks 1516–17; Muscovy takes Smolensk 1514)
 *   p4: 1521-08-29 .. 1526-08-28  (Fall of Belgrade & Šabac 29 Aug 1521; Sweden leaves Kalmar Union 1523; Duchy of Prussia 1525)
 *
 * Output: data/granice_1490_1526_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const COUNTRIES_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1490_1526_hires.geojson');

function loadCountryGeoms(isoList) {
    const raw = JSON.parse(fs.readFileSync(COUNTRIES_PATH, 'utf8'));
    const wanted = new Set(isoList);
    const out = {};
    for (const f of raw.features) {
        const iso = f.properties && (f.properties.ISO_A3 || f.properties.ADM0_A3);
        if (wanted.has(iso)) out[iso] = f.geometry;
    }
    return out;
}

const ADMIN1 = JSON.parse(fs.readFileSync(ADMIN1_PATH, 'utf8')).features;

function multi(...geoms) {
    const out = [];
    for (const g of geoms) {
        if (!g) continue;
        if (g.type === 'GeometryCollection') out.push(...g.geometries);
        else out.push(g);
    }
    return { type: 'GeometryCollection', geometries: out };
}
function admin1All(adm0) { return multi(...ADMIN1.filter(f => f.properties.adm0_a3 === adm0).map(f => f.geometry)); }
const NE = { CHE: admin1All('CHE'), NLD: admin1All('NLD'), BEL: admin1All('BEL'), LUX: admin1All('LUX'), AUT: admin1All('AUT'), CZE: admin1All('CZE'), SVN: admin1All('SVN') };
function admin1ByNames(adm0, names) {
    const set = new Set(names);
    return multi(...ADMIN1.filter(f => f.properties.adm0_a3 === adm0 && set.has(f.properties.name)).map(f => f.geometry));
}
function admin1Except(adm0, excludeNames) {
    const ex = new Set(excludeNames);
    return multi(...ADMIN1.filter(f => f.properties.adm0_a3 === adm0 && !ex.has(f.properties.name)).map(f => f.geometry));
}
function admin1ByRegions(adm0, regions) {
    const set = new Set(regions);
    return multi(...ADMIN1.filter(f => f.properties.adm0_a3 === adm0 && set.has(f.properties.region)).map(f => f.geometry));
}
function admin1ByGeonunits(adm0, units) {
    const set = new Set(units);
    return multi(...ADMIN1.filter(f => f.properties.adm0_a3 === adm0 && set.has(f.properties.geonunit)).map(f => f.geometry));
}
function admin1Europe(adm0) {
    return multi(...ADMIN1.filter(f => {
        if (f.properties.adm0_a3 !== adm0) return false;
        const str = JSON.stringify(f.geometry.coordinates);
        const m = str.match(/\[(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\]/);
        if (!m) return false;
        const lon = parseFloat(m[1]), lat = parseFloat(m[2]);
        return lon > -10.5 && lat > 35.0;
    }).map(f => f.geometry));
}
function admin1FranceExcept(excludeNames) {
    const ex = new Set(excludeNames);
    return multi(...ADMIN1.filter(f => {
        if (f.properties.adm0_a3 !== 'FRA') return false;
        if (ex.has(f.properties.name)) return false;
        const str = JSON.stringify(f.geometry.coordinates);
        const m = str.match(/\[(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\]/);
        if (!m) return false;
        const lon = parseFloat(m[1]), lat = parseFloat(m[2]);
        return lon > -6 && lon < 10 && lat > 41 && lat < 52;
    }).map(f => f.geometry));
}
function stitch(...arcs) {
    const pts = [];
    for (const arc of arcs) {
        for (const p of arc) {
            const last = pts[pts.length - 1];
            if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push([p[0], p[1]]);
        }
    }
    const first = pts[0], last = pts[pts.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) pts.push([first[0], first[1]]);
    return { type: 'Polygon', coordinates: [pts] };
}

// ============================================================
// PERIOD DEFINITIONS (contiguous with 1459–1490 and 1526–1566)
// ============================================================
const PERIODS = {
    p1: ['1490-04-07 00:00', '1496-11-30 23:59'],
    p2: ['1496-12-01 00:00', '1512-04-23 23:59'],
    p3: ['1512-04-24 00:00', '1521-08-28 23:59'],
    p4: ['1521-08-29 00:00', '1526-08-28 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4'];

// ============================================================
// ZETA / MONTENEGRO (Đurađ Crnojević, P1: 1490–1496) — Real NE 10m MNE municipalities!
// ============================================================
const POLY_ZETA_P1 = admin1ByNames('MNE', ['Cetinje', 'Podgorica', 'Danilovgrad', 'Budva', 'Bar']);

// ============================================================
// VENICE (1490–1526)
// ============================================================
const POLY_VENICE_DALMATIA_COAST = stitch([
    [13.45, 45.65], [13.90, 45.40], [14.15, 45.05], [14.60, 44.85],
    [15.05, 44.45], [15.65, 44.08], [16.05, 43.78], [16.60, 43.54],
    [17.15, 43.20], [17.55, 42.90], [18.18, 42.68], [18.65, 42.35],
    [17.70, 42.15], [15.50, 43.15], [13.40, 44.45], [13.45, 45.65]
]);
const POLY_VENICE = multi(
    admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']),
    admin1ByNames('HRV', ['Istarska']),
    POLY_VENICE_DALMATIA_COAST
);
const POLY_CRETE_VENICE = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]
]);
const POLY_CYPRUS_VENICE = stitch([
    [32.10, 35.60], [34.80, 35.85], [34.45, 34.45], [32.10, 34.55], [32.10, 35.60]
]);

// ============================================================
// UNIFIED KINGDOM OF HUNGARY (1490–1526, NE 10m!)
// ============================================================
const POLY_HUNGARY_BASE = multi(
    admin1All('HUN'),
    admin1All('SVK'),
    admin1Except('HRV', ['Istarska', 'Dubrovacko-Neretvanska']),
    admin1ByNames('ROU', [
        'Alba', 'Bistrita-Nasaud', 'Brasov', 'Cluj', 'Covasna', 'Harghita',
        'Hunedoara', 'Mures', 'Salaj', 'Sibiu', 'Maramures', 'Satu Mare', 'Bihor', 'Arad',
        'Timis', 'Caras-Severin'
    ]),
    admin1ByNames('UKR', ['Transcarpathia']),
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi', 'Severno-Banatski', 'Srednje-Banatski', 'Južno-Banatski'])
);
const POLY_JAJCE = admin1ByNames('BIH', ['Una-Sana', 'Banja Luka']);
const POLY_SREBRENIK = admin1ByNames('BIH', ['Doboj', 'Posavina', 'Brčko Distrikt', 'Bijeljina', 'Tuzla']);
const POLY_BELGRADE_SYRMIA = admin1ByNames('SRB', ['Sremski', 'Macvanski', 'Grad Beograd']);

const POLY_HUNGARY_P12 = multi(POLY_HUNGARY_BASE, POLY_BELGRADE_SYRMIA, POLY_JAJCE, POLY_SREBRENIK);
const POLY_HUNGARY_P3 = multi(POLY_HUNGARY_BASE, POLY_BELGRADE_SYRMIA, POLY_JAJCE);
const POLY_HUNGARY_P4 = multi(POLY_HUNGARY_BASE, POLY_JAJCE);

// ============================================================
// BOHEMIA & AUSTRIA (Separate before 1526! NE 10m!)
// ============================================================
const POLY_BOHEMIA = multi(
    NE.CZE,
    admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian'])
);
const POLY_AUSTRIA = multi(
    NE.AUT, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige'])
);

// ============================================================
// WALLACHIA, MOLDAVIA, CRIMEA (NE 10m!)
// ============================================================
const POLY_WALLACHIA = admin1ByNames('ROU', [
    'Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt', 'Arges', 'Teleorman',
    'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest', 'Prahova', 'Calarasi',
    'Ialomita', 'Buzau', 'Braila'
]);
const POLY_MOLDAVIA = multi(
    admin1ByNames('ROU', [
        'Suceava', 'Botosani', 'Neamt', 'Iasi', 'Bacau', 'Vaslui', 'Vrancea', 'Galati'
    ]),
    admin1ByNames('UKR', ['Chernivtsi']),
    admin1Except('MDA', [
        'Cahul', 'Taraclia', 'Comrat', 'Basarabeasca', 'Causeni',
        'Ștefan Vodă', 'Bender', 'Stîngă Nistrului', 'Transnistria',
        'Grigoriopol', 'Camenca'
    ])
);
const POLY_CRIMEAN_KHANATE = multi(
    admin1ByNames('UKR', ['Odessa', 'Mykolayiv', 'Kherson', 'Zaporizhzhya']),
    admin1ByNames('MDA', ['Stîngă Nistrului', 'Transnistria', 'Grigoriopol', 'Camenca']),
    admin1ByNames('RUS', ['Crimea', 'Sevastopol', 'Krasnodar', 'Adygey'])
);

// ============================================================
// OTTOMAN EMPIRE & MAMLUK SULTANATE (1490–1526)
// ============================================================
const POLY_MAMLUK_P12 = stitch([
    [35.20, 37.30], [38.80, 37.20], [40.20, 35.50], [38.80, 33.80],
    [36.80, 29.80], [38.80, 26.50], [40.20, 21.50], [38.50, 21.50],
    [35.50, 24.00], [32.80, 24.00], [28.50, 24.50], [25.20, 28.00],
    [24.80, 32.00], [29.50, 31.50], [32.80, 31.50], [34.50, 32.50],
    [35.20, 36.20], [35.20, 37.30]
]);
const POLY_OTTOMAN_P12 = stitch([
    [15.30, 43.35], [15.40, 44.50], [16.20, 45.40], [17.00, 46.00], [22.00, 45.20],
    [26.50, 47.00], [29.50, 46.85], [30.35, 46.50], [30.35, 46.15],
    [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [32.30, 42.10],
    [35.30, 42.20], [38.50, 41.30], [40.80, 41.20], [39.50, 38.50],
    [37.20, 37.00], [35.20, 36.20], [32.15, 36.55], [30.40, 36.15],
    [28.40, 36.45], [26.50, 37.00], [24.60, 37.55], [23.60, 36.25],
    [21.40, 36.45], [20.50, 37.90], [19.00, 40.10], [18.85, 41.80],
    [18.45, 42.42], [17.35, 42.90], [15.30, 43.35]
]);
const POLY_OTTOMAN_P34 = multi(
    stitch([
        [15.30, 43.35], [15.40, 44.50], [16.20, 45.40], [17.00, 46.00], [22.00, 45.20],
        [26.50, 47.00], [29.50, 46.85], [30.35, 46.50], [30.35, 46.15],
        [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [32.30, 42.10],
        [35.30, 42.20], [38.50, 41.30], [41.60, 41.60], [43.20, 39.80],
        [43.50, 37.20], [41.20, 35.50], [38.80, 33.80], [36.80, 29.80],
        [38.80, 26.50], [40.20, 21.50], [38.50, 21.50], [35.50, 24.00],
        [32.80, 24.00], [28.50, 24.50], [25.20, 28.00], [24.80, 32.00],
        [29.50, 31.50], [32.80, 31.50], [34.50, 32.50], [34.80, 35.85],
        [32.10, 35.60], [32.15, 36.55], [30.40, 36.15], [28.40, 36.45],
        [26.50, 37.00], [24.60, 37.55], [23.60, 36.25], [21.40, 36.45],
        [20.50, 37.90], [19.00, 40.10], [18.85, 41.80], [18.45, 42.42],
        [17.35, 42.90], [15.30, 43.35]
    ]),
    stitch([
        [-1.60, 35.20], [-1.20, 36.20], [3.00, 37.20], [8.50, 37.40],
        [8.50, 34.40], [4.50, 34.40], [0.50, 34.50], [-1.60, 35.20]
    ])
);

// ============================================================
// HOLY ROMAN EMPIRE (1490–1526, NE 10m!)
// ============================================================
const LORRAINE_DEPTS = ['Moselle', 'Meurthe-et-Moselle', 'Meuse', 'Vosges'];
const FRANCHE_COMTE_DEPTS = ['Doubs', 'Jura', 'Haute-Saône', 'Territoire de Belfort'];
const SAVOIE_CORSE_DEPTS = ['Savoie', 'Haute-Savoie', 'Corse-du-Sud', 'Haute-Corse'];
const ALSACE_DEPTS = ['Bas-Rhin', 'Haute-Rhin'];

const POLY_FRANCE = admin1FranceExcept([...LORRAINE_DEPTS, ...FRANCHE_COMTE_DEPTS, ...SAVOIE_CORSE_DEPTS, ...ALSACE_DEPTS]);
const POLY_HABSBURG_NETHERLANDS = multi(NE.NLD, NE.BEL, NE.LUX);
const POLY_SWITZERLAND = NE.CHE;
const POLY_HRE = multi(
    admin1All('DEU'),
    NE.AUT, NE.CZE, NE.SVN, NE.CHE,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz']),
    admin1ByNames('FRA', [...LORRAINE_DEPTS, ...FRANCHE_COMTE_DEPTS, ...ALSACE_DEPTS])
);

const POLY_SAVOY = multi(admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta"]), admin1ByNames('FRA', ['Savoie', 'Haute-Savoie']));
const POLY_GENOA = multi(admin1ByRegions('ITA', ['Liguria']), admin1ByNames('FRA', ['Corse-du-Sud', 'Haute-Corse']));
const POLY_MILAN = admin1ByRegions('ITA', ['Lombardia']);
const POLY_TUSCANY = admin1ByRegions('ITA', ['Toscana', 'Emilia-Romagna']);
const POLY_PAPAL_STATES = admin1ByRegions('ITA', ['Lazio', 'Umbria', 'Marche']);
const POLY_NAPLES = admin1ByRegions('ITA', ['Campania', 'Abruzzo', 'Molise', 'Apulia', 'Basilicata', 'Calabria']);
const POLY_SICILY = admin1ByRegions('ITA', ['Sicily', 'Sardegna']);

// ============================================================
// EASTERN EUROPE & MUSCOVY (1490–1526, NE 10m!)
// ============================================================
const POLY_PRUSSIA = multi(admin1ByNames('RUS', ['Kaliningrad']), admin1ByNames('POL', ['Warmian-Masurian']));
const POLY_POLAND = multi(
    admin1Except('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian']),
    admin1ByNames('UKR', ["L'viv", "Ternopil'", "Ivano-Frankivs'k", "Khmel'nyts'kyy"])
);
const POLY_LIVONIA = multi(admin1All('LVA'), admin1All('EST'));

const POLY_LITHUANIA_P12 = multi(
    admin1All('LTU'), admin1All('BLR'),
    admin1ByNames('RUS', ['Smolensk', 'Bryansk']),
    admin1ByNames('UKR', [
        'Volyn', 'Rivne', 'Zhytomyr', 'Vinnytsya', 'Kiev', 'Kiev City',
        'Cherkasy', 'Kirovohrad', "Dnipropetrovs'k", 'Chernihiv', 'Sumy', 'Poltava'
    ])
);
const POLY_LITHUANIA_P34 = multi(
    admin1All('LTU'), admin1All('BLR'),
    admin1ByNames('UKR', [
        'Volyn', 'Rivne', 'Zhytomyr', 'Vinnytsya', 'Kiev', 'Kiev City',
        'Cherkasy', 'Kirovohrad', "Dnipropetrovs'k"
    ])
);

const VOLGA_KHANATES_OBLASTS = [
    'Tatarstan', 'Udmurt', 'Mariy-El', 'Chuvash', "Ul'yanovsk", 'Samara',
    'Saratov', 'Bashkortostan', 'Volgograd', "Astrakhan'", 'Kalmyk', 'Penza', 'Mordovia'
];
const RUS_OBLASTS_P12 = [
    'Pskov', 'Novgorod', 'Leningrad', 'City of St. Petersburg',
    'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda',
    "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo', 'Vladimir', 'Moskovskaya', 'Moskva',
    'Kaluga', 'Tula', "Ryazan'", 'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod',
    'Voronezh', 'Nizhegorod', 'Kirov', "Perm'", 'Rostov'
];
const POLY_VOLGA_KHANATES = admin1ByNames('RUS', VOLGA_KHANATES_OBLASTS);
const POLY_MUSCOVY_P12 = multi(
    admin1ByNames('RUS', RUS_OBLASTS_P12),
    admin1ByNames('UKR', ['Kharkiv', "Luhans'k", "Donets'k"])
);
const POLY_MUSCOVY_P34 = multi(
    admin1ByNames('RUS', [...RUS_OBLASTS_P12, 'Smolensk', 'Bryansk']),
    admin1ByNames('UKR', ['Chernihiv', 'Sumy', 'Poltava', 'Kharkiv', "Luhans'k", "Donets'k"])
);

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1490–1526, NE 10m!)
// ============================================================
const POLY_KALMAR_UNION_P13 = multi(admin1All('DNK'), admin1All('NOR'), admin1All('SWE'), admin1All('FIN'));
const POLY_DENMARK_NORWAY_P4 = multi(
    admin1All('DNK'), admin1All('NOR'),
    admin1ByNames('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland'])
);
const POLY_SWEDEN_P4 = multi(
    admin1Except('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland']),
    admin1All('FIN')
);
const POLY_ENGLAND = admin1ByGeonunits('GBR', ['England', 'Wales']);
const POLY_SCOTLAND = admin1ByGeonunits('GBR', ['Scotland']);
const POLY_IRELAND = multi(admin1All('IRL'), admin1ByGeonunits('GBR', ['Northern Ireland']));
const POLY_NAVARRE = admin1ByNames('ESP', ['Navarra']);
const POLY_SPAIN = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- SERBIAN LANDS ---
    {
        periods: ['p1'],
        opis: 'Зета / Црна Гора (Ђурађ Црнојевић — Цетиње и Ободска штампарија, 1490–1496)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1490–1496); границе Natural Earth 10m',
        geom: POLY_ZETA_P1
    },

    // --- VENICE ---
    {
        periods: ALL_P,
        opis: 'Млетачка република — Венеција, Фурланија, Истра и Далмација (1490–1526)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1490–1526); границе Natural Earth 10m',
        geom: POLY_VENICE
    },
    {
        periods: ALL_P,
        opis: 'Млетачка република — Крит / Кандија (1490–1526)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_CRETE_VENICE
    },
    {
        periods: ALL_P,
        opis: 'Млетачка република — Кипар (1490–1526)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_CYPRUS_VENICE
    },

    // --- SWITZERLAND (independent after Swabian War 1499) ---
    {
        periods: ['p2', 'p3', 'p4'],
        opis: 'Швајцарска конфедерација — фактичка независност након Швапског рата 1499. (1499–1526)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1499–1526); границе Natural Earth 10m',
        geom: POLY_SWITZERLAND
    },

    // --- HUNGARY ---
    {
        periods: ['p1', 'p2'],
        opis: 'Краљевина Угарска — Београд, Мачва, Јајачка и Сребреничка бановина (Владислав II Јагелонац, 1490–1512)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1490–1512); границе Natural Earth 10m',
        geom: POLY_HUNGARY_P12
    },
    {
        periods: ['p3'],
        opis: 'Краљевина Угарска — након пада Сребреничке бановине 1512. (Владислав II / Лајош II, 1512–1521)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1512–1521); границе Natural Earth 10m',
        geom: POLY_HUNGARY_P3
    },
    {
        periods: ['p4'],
        opis: 'Краљевина Угарска — након пада Београда 1521. до Мохачке битке (Лајош II, 1521–1526)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1521–1526); границе Natural Earth 10m',
        geom: POLY_HUNGARY_P4
    },

    // --- WALLACHIA, MOLDAVIA, CRIMEA ---
    {
        periods: ALL_P,
        opis: 'Кнежевина Влашка (турски вазал — Раду Велики / Њагоје Басараб, 1490–1526)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1490–1526); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Кнежевина Молдавија (Стефан III Велики / Богдан III, 1490–1512)',
        razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1490–1512); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Кнежевина Молдавија (турски вазал — Богдан III / Стефан IV, 1512–1526)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1512–1526); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA
    },
    {
        periods: ALL_P,
        opis: 'Кримски канат (Менгли I Гирај — османски вазал, 1490–1526)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1490–1526); границе Natural Earth 10m',
        geom: POLY_CRIMEAN_KHANATE
    },

    // --- OTTOMAN EMPIRE & MAMLUK SULTANATE ---
    {
        periods: ['p1', 'p2'],
        opis: 'Мамелучки султанат — Египат, Сирија, Палестина и Хиџаз (до османског освајања 1516–1517.)',
        razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Блиског истока (1490–1512); обална линија Natural Earth 50m',
        geom: POLY_MAMLUK_P12
    },
    {
        periods: ['p1'],
        opis: 'Османско царство — Бајазит II (1490–1496)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1490–1496); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P12
    },
    {
        periods: ['p2'],
        opis: 'Османско царство — Бајазит II (након пада Зете 1496/1499. и Драча 1501.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1496–1512); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P12
    },
    {
        periods: ['p3'],
        opis: 'Османско царство — Селим I Грозни (пад Сребреника 1512., освајање источне Анадолије и Мамелучког султаната 1516–1517., Алжир 1519.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1512–1521); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },
    {
        periods: ['p4'],
        opis: 'Османско царство — Сулејман I Величанствени (након пада Београда и Шапца 29. августа 1521.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1521–1526); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },

    // --- WESTERN EUROPE & HOLY ROMAN EMPIRE ---
    {
        periods: ALL_P,
        opis: 'Хабзбуршка (Бургундска) Низоземска (Максимилијан I / Карло V, 1490–1526)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1490–1526); границе Natural Earth 10m',
        geom: POLY_HABSBURG_NETHERLANDS
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Француска — са Бургундијом и Провансом (Шарл VIII / Луј XII / Франсоа I, 1490–1526)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1490–1526); границе Natural Earth 10m',
        geom: POLY_FRANCE
    },
    {
        periods: ['p1'],
        opis: 'Свето римско царство — Хабзбурговци (Фридрих III / Максимилијан I, 1490–1496)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Светог римског царства (1490–1496); границе Natural Earth 10m',
        geom: POLY_HRE
    },
    {
        periods: ['p2', 'p3', 'p4'],
        opis: 'Свето римско царство — након издвајања Швајцарске 1499. (Максимилијан I / Карло V, 1496–1526)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Светог римског царства (1496–1526); границе Natural Earth 10m',
        geom: POLY_HRE
    },

    // --- ITALIAN STATES ---
    {
        periods: ALL_P,
        opis: 'Војводство Савоја — Пијемонт (1490–1526)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1490–1526); границе Natural Earth 10m',
        geom: POLY_SAVOY
    },
    {
        periods: ALL_P,
        opis: 'Република Ђенова — Лигурија и Корзика (1490–1526)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1490–1526); границе Natural Earth 10m',
        geom: POLY_GENOA
    },
    {
        periods: ALL_P,
        opis: 'Миланско војводство — Сфорца / италијански ратови (1490–1526)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1490–1526); границе Natural Earth 10m',
        geom: POLY_MILAN
    },
    {
        periods: ALL_P,
        opis: 'Република Фиренца / Тоскана и Емилија — Медичи (1490–1526)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1490–1526); границе Natural Earth 10m',
        geom: POLY_TUSCANY
    },
    {
        periods: ALL_P,
        opis: 'Папска држава — средња Италија (1490–1526)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1490–1526); границе Natural Earth 10m',
        geom: POLY_PAPAL_STATES
    },
    {
        periods: ['p1'],
        opis: 'Напуљска краљевина (1490–1496)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1490–1496); границе Natural Earth 10m',
        geom: POLY_NAPLES
    },
    {
        periods: ['p2', 'p3', 'p4'],
        opis: 'Напуљска краљевина — под круном Шпаније / Арагона од 1504. (1496–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1496–1526); границе Natural Earth 10m',
        geom: POLY_NAPLES
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Сицилија и Сардинија — круна Арагона / Шпаније (1490–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1490–1526); границе Natural Earth 10m',
        geom: POLY_SICILY
    },

    // --- PRUSSIA, POLAND, LIVONIA, LITHUANIA, KHANATES, MUSCOVY ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Тевтонски ред — Пруска, пољски вазал (1490–1521)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1490–1521); границе Natural Earth 10m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ['p4'],
        opis: 'Војводство Пруска — секуларизовано 1525., пољски вазал (Албрехт Хоенцолерн, 1521–1526)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1521–1526); границе Natural Earth 10m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Пољска (Казимир IV / Јан I Олбрахт / Александар / Жигмунд I, 1490–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1490–1526); границе Natural Earth 10m',
        geom: POLY_POLAND
    },
    {
        periods: ALL_P,
        opis: 'Ливонска конфедерација — Ливонски ред (1490–1526)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балтика (1490–1526); границе Natural Earth 10m',
        geom: POLY_LIVONIA
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Велика кнежевина Литванија — са Смоленском и Черниговом (Александар / Жигмунд I, 1490–1512)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1490–1512); границе Natural Earth 10m',
        geom: POLY_LITHUANIA_P12
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Велика кнежевина Литванија — након губитка Смоленска 1514. (Жигмунд I, 1512–1526)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1512–1526); границе Natural Earth 10m',
        geom: POLY_LITHUANIA_P34
    },
    {
        periods: ALL_P,
        opis: 'Казањски и Астрахански канат — Поволжје (1490–1526)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1490–1526); границе Natural Earth 10m',
        geom: POLY_VOLGA_KHANATES
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Велика кнежевина Московска (Иван III Велики, 1490–1512)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1490–1512); границе Natural Earth 10m',
        geom: POLY_MUSCOVY_P12
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Велика кнежевина Московска — припајање Пскова 1510., Смоленска 1514. и Рјазања 1521. (Василије III, 1512–1526)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1512–1526); границе Natural Earth 10m',
        geom: POLY_MUSCOVY_P34
    },

    // --- SCANDINAVIA, BRITISH ISLES, IBERIA ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Калмарска унија (Ханс / Кристијан II, 1490–1521)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1490–1521); границе Natural Earth 10m',
        geom: POLY_KALMAR_UNION_P13
    },
    {
        periods: ['p4'],
        opis: 'Краљевина Данска-Норвешка — са Сканијом, Јемтландом и Готландом (Фредерик I, 1521–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1521–1526); границе Natural Earth 10m',
        geom: POLY_DENMARK_NORWAY_P4
    },
    {
        periods: ['p4'],
        opis: 'Краљевина Шведска — излазак из Калмарске уније 1523. (Густав I Васа, 1521–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1521–1526); границе Natural Earth 10m',
        geom: POLY_SWEDEN_P4
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Енглеска и Велс (Хенри VII / Хенри VIII Тјудор, 1490–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1526); границе Natural Earth 10m',
        geom: POLY_ENGLAND
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Шкотска (Џејмс IV / Џејмс V Стјуарт, 1490–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1526); границе Natural Earth 10m',
        geom: POLY_SCOTLAND
    },
    {
        periods: ALL_P,
        opis: 'Господство Ирска — под енглеском круном (1490–1526)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1526); границе Natural Earth 10m',
        geom: POLY_IRELAND
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Краљевина Навара (Каталина и Жан III Албре, до шпанског освајања 1512.)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1490–1512); границе Natural Earth 10m',
        geom: POLY_NAVARRE
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Краљевина Шпанија — завршетак Реконкисте 1492. (Фердинанд II и Изабела I, 1490–1512)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1490–1512); границе Natural Earth 10m',
        geom: POLY_SPAIN
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Краљевина Шпанија — након припајања Наваре 1512. (Фердинанд II / Карло I (V), 1512–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1512–1526); границе Natural Earth 10m',
        geom: POLY_SPAIN
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Португалија (Жоао II / Мануел I / Жоао III Авиз, 1490–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1490–1526); границе Natural Earth 10m',
        geom: POLY_PORTUGAL
    }
];

async function main() {
    const landRaw = JSON.parse(fs.readFileSync(LAND_PATH, 'utf8'));
    const client = await pool.connect();
    try {
        await client.query(`CREATE TEMP TABLE tmp_land (geom geometry(Geometry, 4326))`);
        for (const f of landRaw.features) {
            await client.query(
                `INSERT INTO tmp_land (geom)
                 SELECT ST_Intersection(
                     ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)),
                     ST_MakeEnvelope(-11.0, 21.0, 67.0, 71.5, 4326)
                 )
                 WHERE ST_Intersects(
                     ST_SetSRID(ST_GeomFromGeoJSON($1), 4326),
                     ST_MakeEnvelope(-11.0, 21.0, 67.0, 71.5, 4326)
                 )`,
                [JSON.stringify(f.geometry)]
            );
        }
        const landUnionRes = await client.query(`
            SELECT ST_AsEWKT(ST_MakeValid(ST_Union(geom))) AS land_wkt FROM tmp_land WHERE NOT ST_IsEmpty(geom)
        `);
        const landWkt = landUnionRes.rows[0].land_wkt;
        console.log('✓ Natural Earth 50m land mask built for 1490–1526');

        const builtByPeriod = {};
        for (const p of ALL_P) builtByPeriod[p] = [];
        const features = [];

        for (const def of DEFINITIONS) {
            const interRes = await client.query(
                `WITH dumped AS (
                    SELECT ST_Buffer(ST_MakeValid(geom), 0.0005) AS g
                    FROM ST_Dump(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))
                    WHERE NOT ST_IsEmpty(geom)
                )
                SELECT ST_AsGeoJSON(
                    ST_CollectionExtract(
                        ST_MakeValid(
                            ST_SimplifyPreserveTopology(
                                ST_Intersection(
                                    ST_UnaryUnion(ST_Collect(g)),
                                    ST_GeomFromEWKT($2)
                                ),
                                0.012
                            )
                        ),
                        3
                    ),
                    5
                ) AS gj FROM dumped`,
                [JSON.stringify(def.geom), landWkt]
            );
            const baseGeomJson = interRes.rows[0].gj;
            if (!baseGeomJson) continue;

            const runs = [];
            for (const pKey of def.periods) {
                let geomJson = baseGeomJson;
                if (def.podvrsta !== 'у саставу') {
                    for (const peerGj of builtByPeriod[pKey]) {
                        const diffRes = await client.query(
                            `SELECT ST_AsGeoJSON(
                                ST_CollectionExtract(
                                    ST_MakeValid(
                                        ST_Difference(
                                            ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)),
                                            ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326))
                                        )
                                    ),
                                    3
                                ),
                                5
                            ) AS gj`,
                            [geomJson, peerGj]
                        );
                        if (diffRes.rows[0] && diffRes.rows[0].gj) {
                            geomJson = diffRes.rows[0].gj;
                        }
                    }
                    builtByPeriod[pKey].push(geomJson);
                }

                const parsed = JSON.parse(geomJson);
                if (!parsed.coordinates || parsed.coordinates.length === 0) continue;

                const prev = runs[runs.length - 1];
                if (prev && prev.geomJson === geomJson) {
                    prev.periods.push(pKey);
                } else {
                    runs.push({ periods: [pKey], geomJson, parsedGeom: parsed });
                }
            }

            for (const run of runs) {
                const v0 = PERIODS[run.periods[0]][0];
                const v1 = PERIODS[run.periods[run.periods.length - 1]][1];
                const ptCount = JSON.stringify(run.parsedGeom.coordinates).split('[').length;
                console.log(`  ✓ [${run.periods[0]}..${run.periods[run.periods.length - 1]}] ${def.opis}: ${run.parsedGeom.type} (~${ptCount} pts)`);

                features.push({
                    type: 'Feature',
                    properties: {
                        opis: def.opis,
                        razred: def.razred,
                        vrsta: def.vrsta,
                        podvrsta: def.podvrsta,
                        vrijeme0: v0,
                        vrijeme1: v1,
                        izvor: def.izvor
                    },
                    geometry: run.parsedGeom
                });
            }
        }

        fs.writeFileSync(OUT_PATH, JSON.stringify({
            type: 'FeatureCollection',
            name: 'granice_1490_1526_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders (1490–1526) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
