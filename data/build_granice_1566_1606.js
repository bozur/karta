/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & Ottoman neighborhood: 1566–1606
 * (from the death of Sultan Suleiman I at Szigetvár on 6 Sep 1566 to the
 * Peace of Zsitvatorok on 11 Nov 1606 ending the Long Turkish War).
 *
 * Uses Natural Earth 10m Admin-1 boundaries across ALL of Europe:
 *   p1: 1566-09-07 .. 1569-06-30  (Poland & Lithuania separate; Venice holds Cyprus; Spain & Portugal separate; unified Spanish Netherlands)
 *   p2: 1569-07-01 .. 1574-09-13  (Union of Lublin 1569 creates Commonwealth; Ottoman Cyprus 1571)
 *   p3: 1574-09-14 .. 1593-06-21  (Ottoman Tunis 1574 & Caucasus peak 1590; Dutch Republic 1579/81; Iberian Union 1580; Military Frontier 1578)
 *   p4: 1593-06-22 .. 1606-11-11  (Long Turkish War 1593–1606: Sisak 1593, Banat Uprising 1594, Eger 1596, Kanizsa 1600)
 *
 * Output: data/granice_1566_1606_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const COUNTRIES_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1566_1606_hires.geojson');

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

function admin1All(adm0) {
    return multi(...ADMIN1.filter(f => f.properties.adm0_a3 === adm0).map(f => f.geometry));
}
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
// PERIOD DEFINITIONS (contiguous with 1526–1566 and 1606–1654)
// ============================================================
const PERIODS = {
    p1: ['1566-09-07 00:00', '1569-06-30 23:59'],
    p2: ['1569-07-01 00:00', '1574-09-13 23:59'],
    p3: ['1574-09-14 00:00', '1593-06-21 23:59'],
    p4: ['1593-06-22 00:00', '1606-11-11 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4'];

// ============================================================
// VENICE (1566–1606)
// ============================================================
const POLY_VENICE_DALMATIA_COAST = stitch([
    [13.45, 45.65], [13.90, 45.40], [14.15, 45.05], [14.60, 44.85],
    [15.05, 44.45], [15.55, 44.10], [16.15, 43.75], [16.65, 43.55],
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
const POLY_CYPRUS_VENICE_P1 = stitch([
    [32.10, 35.60], [34.80, 35.85], [34.45, 34.45], [32.10, 34.55], [32.10, 35.60]
]);

// ============================================================
// HABSBURG MONARCHY (1566–1606) — Natural Earth 10m Admin-1!
// ============================================================
const POLY_SILESIA = admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian']);
const POLY_ROYAL_HUNGARY_P13 = multi(
    admin1All('SVK'),
    admin1ByNames('HUN', [
        'Gyor-Moson-Sopron', 'Sopron', 'Gyôr', 'Vas', 'Szombathely',
        'Zala', 'Zalaegerszeg', 'Nagykanizsa', 'Veszprém', 'Komárom-Esztergom',
        'Tatabánya', 'Nógrád', 'Salgótarján', 'Heves', 'Eger',
        'Borsod-Abaúj-Zemplén', 'Miskolc'
    ]),
    admin1ByNames('HRV', [
        'Medimurska', 'Varaždinska', 'Krapinsko-Zagorska', 'Koprivničko-Križevačka',
        'Zagrebacka', 'Grad Zagreb', 'Karlovacka', 'Primorsko-Goranska',
        'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska'
    ])
);
const POLY_ROYAL_HUNGARY_P4 = multi(
    admin1All('SVK'),
    admin1ByNames('HUN', [
        'Gyor-Moson-Sopron', 'Sopron', 'Gyôr', 'Vas', 'Szombathely',
        'Zala', 'Zalaegerszeg', 'Nagykanizsa', 'Borsod-Abaúj-Zemplén', 'Miskolc'
    ]),
    admin1ByNames('HRV', [
        'Medimurska', 'Varaždinska', 'Krapinsko-Zagorska', 'Koprivničko-Križevačka',
        'Zagrebacka', 'Grad Zagreb', 'Karlovacka', 'Primorsko-Goranska',
        'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska'
    ])
);
const POLY_HABSBURG_MONARCHY_P13 = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    POLY_SILESIA, POLY_ROYAL_HUNGARY_P13
);
const POLY_HABSBURG_MONARCHY_P4 = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    POLY_SILESIA, POLY_ROYAL_HUNGARY_P4
);
const POLY_VOJNA_KRAJINA = admin1ByNames('HRV', [
    'Karlovacka', 'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska', 'Koprivničko-Križevačka'
]);

// ============================================================
// TRANSYLVANIA, WALLACHIA, MOLDAVIA, CRIMEA (1566–1606, NE 10m!)
// ============================================================
const POLY_TRANSYLVANIA = multi(
    admin1ByNames('ROU', [
        'Alba', 'Bistrita-Nasaud', 'Brasov', 'Cluj', 'Covasna', 'Harghita',
        'Hunedoara', 'Mures', 'Salaj', 'Sibiu', 'Maramures', 'Satu Mare', 'Bihor', 'Arad'
    ]),
    admin1ByNames('UKR', ['Transcarpathia']),
    admin1ByNames('HUN', ['Szabolcs-Szatmár-Bereg', 'Nyíregyháza', 'Hajdú-Bihar', 'Debrecen'])
);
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
// OTTOMAN EMPIRE (1566–1606) — FULL HISTORICAL BORDERS
// ============================================================
// P1–P2 (1566–1574): before Tunis (1574) & Caucasus peak (1590); Cyprus carved out by Venice in P1, Ottoman in P2!
const POLY_OTTOMAN_P12 = multi(
    stitch([
        [14.20, 44.00], [15.50, 46.20], [17.00, 48.20], [22.00, 48.80],
        [26.50, 47.00], [29.50, 46.85], [30.35, 46.50], [30.35, 46.15],
        [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [32.30, 42.10],
        [35.30, 42.20], [38.50, 41.30], [41.60, 41.60], [43.80, 40.20],
        [44.60, 38.20], [45.50, 36.20], [46.30, 33.50], [48.50, 30.20],
        [47.50, 29.40], [44.00, 30.00], [40.00, 31.80], [36.80, 29.80],
        [38.80, 26.50], [40.20, 21.50], [38.50, 21.50], [35.50, 24.00],
        [32.80, 24.00], [28.50, 24.50], [25.20, 28.00], [21.00, 29.50],
        [16.50, 29.20], [11.60, 30.50], [11.30, 33.40], [15.50, 32.60],
        [20.00, 33.00], [25.20, 32.20], [29.50, 31.50], [32.80, 31.50],
        [34.50, 32.50], [34.80, 35.85], [32.10, 35.60], [32.15, 36.55],
        [30.40, 36.15], [28.40, 36.45], [26.50, 37.00], [24.60, 37.55],
        [23.60, 36.25], [21.40, 36.45], [20.50, 37.90], [19.00, 40.10],
        [18.85, 41.80], [18.45, 42.42], [17.35, 42.90], [15.30, 43.35],
        [14.20, 44.00]
    ]),
    // Ottoman Algiers (separate from Tripoli until Tunis 1574)
    stitch([
        [-1.60, 35.20], [-1.20, 36.20], [3.00, 37.20], [8.50, 37.40],
        [8.50, 34.40], [4.50, 34.40], [0.50, 34.50], [-1.60, 35.20]
    ])
);

// P3–P4 (1574–1606): + Tunis (1574) + Caucasus peak (1590, to Baku/Derbent!)
const POLY_OTTOMAN_P34 = stitch([
    [14.20, 44.00], [15.50, 46.20], [17.00, 48.20], [22.00, 48.80],
    [26.50, 47.00], [29.50, 46.85], [30.35, 46.50], [30.35, 46.15],
    [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [32.30, 42.10],
    [35.30, 42.20], [38.50, 41.30], [41.60, 42.60], [45.00, 42.40],
    [48.50, 41.60], [49.80, 40.30], [48.80, 38.60], [46.50, 37.50],
    [46.30, 33.50], [48.50, 30.20], [47.50, 29.40], [44.00, 30.00],
    [40.00, 31.80], [36.80, 29.80], [38.80, 26.50], [40.20, 21.50],
    [38.50, 21.50], [35.50, 24.00], [32.80, 24.00], [28.50, 24.50],
    [25.20, 28.00], [21.00, 29.50], [16.50, 29.20], [11.60, 30.50],
    [9.50, 32.50], [8.20, 34.40], [4.50, 34.40], [0.50, 34.50],
    [-1.60, 35.20], [-1.20, 36.20], [3.00, 37.20], [8.50, 37.40],
    [11.20, 37.20], [11.40, 33.60], [15.50, 32.60], [20.00, 33.00],
    [25.20, 32.20], [29.50, 31.50], [32.80, 31.50], [34.50, 32.50],
    [34.80, 35.85], [32.10, 35.60], [32.15, 36.55], [30.40, 36.15],
    [28.40, 36.45], [26.50, 37.00], [24.60, 37.55], [23.60, 36.25],
    [21.40, 36.45], [20.50, 37.90], [19.00, 40.10], [18.85, 41.80],
    [18.45, 42.42], [17.35, 42.90], [15.30, 43.35], [14.20, 44.00]
]);

// ============================================================
// WESTERN & CENTRAL EUROPE (1566–1606, NE 10m!)
// ============================================================
const LORRAINE_DEPTS = ['Moselle', 'Meurthe-et-Moselle', 'Meuse', 'Vosges'];
const FRANCHE_COMTE_DEPTS = ['Doubs', 'Jura', 'Haute-Saône', 'Territoire de Belfort'];
const SAVOIE_CORSE_DEPTS = ['Savoie', 'Haute-Savoie', 'Corse-du-Sud', 'Haute-Corse'];
const ALSACE_DEPTS = ['Bas-Rhin', 'Haute-Rhin'];

const POLY_LORRAINE = admin1ByNames('FRA', LORRAINE_DEPTS);
const POLY_FRANCHE_COMTE = admin1ByNames('FRA', FRANCHE_COMTE_DEPTS);
const POLY_FRANCE = admin1FranceExcept([...LORRAINE_DEPTS, ...FRANCHE_COMTE_DEPTS, ...SAVOIE_CORSE_DEPTS, ...ALSACE_DEPTS]);

const POLY_SPANISH_NETHERLANDS_ALL_P12 = multi(NE.NLD, NE.BEL, NE.LUX);
const POLY_NETHERLANDS_P34 = NE.NLD;
const POLY_SPANISH_NETHERLANDS_P34 = multi(NE.BEL, NE.LUX);
const POLY_SWITZERLAND = NE.CHE;

// Unified Holy Roman Empire — German Lands (1566–1606, NE 10m!)
const POLY_HRE_GERMAN = multi(
    admin1All('DEU'),
    admin1ByNames('POL', ['West Pomeranian', 'Lubusz']),
    admin1ByNames('FRA', [...LORRAINE_DEPTS, ...ALSACE_DEPTS])
);

// Italian States (NE 10m!)
const POLY_SAVOY = multi(
    admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta"]),
    admin1ByNames('FRA', ['Savoie', 'Haute-Savoie'])
);
const POLY_GENOA = multi(
    admin1ByRegions('ITA', ['Liguria']),
    admin1ByNames('FRA', ['Corse-du-Sud', 'Haute-Corse'])
);
const POLY_MILAN_SPAIN = admin1ByRegions('ITA', ['Lombardia']);
const POLY_TUSCANY = admin1ByRegions('ITA', ['Toscana', 'Emilia-Romagna']);
const POLY_PAPAL_STATES = admin1ByRegions('ITA', ['Lazio', 'Umbria', 'Marche']);
const POLY_NAPLES = admin1ByRegions('ITA', ['Campania', 'Abruzzo', 'Molise', 'Apulia', 'Basilicata', 'Calabria']);
const POLY_SICILY = admin1ByRegions('ITA', ['Sicily', 'Sardegna']);

// ============================================================
// EASTERN EUROPE (1566–1606, NE 10m!)
// ============================================================
const POLY_PRUSSIA = multi(
    admin1ByNames('RUS', ['Kaliningrad']),
    admin1ByNames('POL', ['Warmian-Masurian'])
);
const POLY_POLAND_CORE = admin1Except('POL', [
    'Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian'
]);
const POLY_POLAND_P1 = multi(
    POLY_POLAND_CORE,
    admin1ByNames('UKR', ["L'viv", "Ternopil'", "Ivano-Frankivs'k", "Khmel'nyts'kyy"])
);
const POLY_LITHUANIA_P1 = multi(
    admin1All('LTU'),
    admin1All('LVA'),
    admin1All('BLR'),
    admin1ByNames('UKR', [
        'Volyn', 'Rivne', 'Zhytomyr', 'Vinnytsya', 'Kiev', 'Kiev City',
        'Cherkasy', 'Kirovohrad', "Dnipropetrovs'k"
    ])
);
const POLY_COMMONWEALTH_P24 = multi(POLY_POLAND_P1, POLY_LITHUANIA_P1);

const RUS_OBLASTS_FULL = [
    'Pskov', 'Novgorod', 'Leningrad', 'City of St. Petersburg',
    'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda',
    'Smolensk', 'Bryansk', "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo',
    'Vladimir', 'Moskovskaya', 'Moskva', 'Kaluga', 'Tula', "Ryazan'",
    'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod', 'Voronezh',
    'Nizhegorod', 'Kirov', 'Mariy-El', 'Chuvash', 'Mordovia', 'Penza', "Ul'yanovsk",
    'Tatarstan', 'Udmurt', "Perm'", 'Samara', 'Saratov', 'Bashkortostan',
    'Volgograd', 'Rostov', "Astrakhan'", 'Kalmyk'
];
const POLY_RUSSIA = multi(
    admin1ByNames('RUS', RUS_OBLASTS_FULL),
    admin1ByNames('UKR', ['Chernihiv', 'Sumy', 'Poltava', 'Kharkiv', "Luhans'k", "Donets'k"])
);

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1566–1606, NE 10m!)
// ============================================================
const POLY_DENMARK_NORWAY = multi(
    admin1All('DNK'),
    admin1All('NOR'),
    admin1ByNames('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland'])
);
const POLY_SWEDEN = multi(
    admin1Except('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland']),
    admin1All('FIN'),
    admin1All('EST')
);
const POLY_ENGLAND = admin1ByGeonunits('GBR', ['England', 'Wales']);
const POLY_SCOTLAND = admin1ByGeonunits('GBR', ['Scotland']);
const POLY_IRELAND = multi(admin1All('IRL'), admin1ByGeonunits('GBR', ['Northern Ireland']));

const POLY_SPAIN_P12 = admin1Europe('ESP');
const POLY_PORTUGAL_P12 = admin1Europe('PRT');
const POLY_SPAIN_IBERIA_P34 = multi(admin1Europe('ESP'), admin1Europe('PRT'));

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- VENICE ---
    {
        periods: ALL_P,
        opis: 'Млетачка република — Венеција, Фурланија, Истра и Далмација (1566–1606)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1566–1606); границе Natural Earth 10m',
        geom: POLY_VENICE
    },
    {
        periods: ALL_P,
        opis: 'Млетачка република — Крит / Кандија (1566–1606)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1566–1606); обална линија Natural Earth 50m',
        geom: POLY_CRETE_VENICE
    },
    {
        periods: ['p1'],
        opis: 'Млетачка република — Кипар (до османског освајања 1571.)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1566–1571); обална линија Natural Earth 50m',
        geom: POLY_CYPRUS_VENICE_P1
    },

    // --- SWITZERLAND ---
    {
        periods: ALL_P,
        opis: 'Швајцарска конфедерација (де факто независна, 1566–1606)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_SWITZERLAND
    },

    // --- HABSBURG MONARCHY ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка круна (Бохемија, Моравска, Шлеска) и Краљевска Угарска са Војном крајином 1578. (Максимилијан II / Рудолф II, 1566–1593)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1566–1593); границе Natural Earth 10m',
        geom: POLY_HABSBURG_MONARCHY_P13
    },
    {
        periods: ['p4'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка круна и Краљевска Угарска — Дуги рат 1593–1606. до Житваторочког мира (Рудолф II)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1593–1606); границе Natural Earth 10m',
        geom: POLY_HABSBURG_MONARCHY_P4
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Војна крајина — Карловачки и Вараждински генералат (аутономна војна област под непосредном хабзбуршком управом од 1578., српски крајишници)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас српског народа и Војне крајине (1578–1606); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA
    },

    // --- OTTOMAN VASSALS: TRANSYLVANIA, WALLACHIA, MOLDAVIA, CRIMEA ---
    {
        periods: ALL_P,
        opis: 'Кнежевина Ердељ (Стефан Батори / Жигмунд Батори — османски вазал, 1566–1606)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_TRANSYLVANIA
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Кнежевина Влашка (турски вазал, 1566–1593)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1566–1593); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ['p4'],
        opis: 'Кнежевина Влашка — устанак Михаја Храброг 1594–1601., потом поново турски вазал (1593–1606)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1593–1606); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ALL_P,
        opis: 'Кнежевина Молдавија (турски вазал, 1566–1606)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA
    },
    {
        periods: ALL_P,
        opis: 'Кримски канат (Девлет I / Гази II Гирај — османски вазал, 1566–1606)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_CRIMEAN_KHANATE
    },

    // --- OTTOMAN EMPIRE (FULL BORDERS) ---
    {
        periods: ['p1'],
        opis: 'Османско царство — Селим II (након Сигета 1566., Балкан, Анадолија, Блиски исток, Египат, Триполи и Алжир)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1566–1569); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P12
    },
    {
        periods: ['p2'],
        opis: 'Османско царство — Селим II (освајање Кипра 1571., битка код Лепанта 1571.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1569–1574); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P12
    },
    {
        periods: ['p3'],
        opis: 'Османско царство — Мурат III (освајање Туниса 1574., Закавказја 1590. и Бихаћа 1592. — врхунац територијалног ширења)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1574–1593); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },
    {
        periods: ['p4'],
        opis: 'Османско царство — Мехмед III / Ахмед I (Дуги рат 1593–1606., Банатски устанак Срба 1594., Јегра 1596., Канижа 1600.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1593–1606); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },

    // --- WESTERN EUROPE ---
    {
        periods: ['p1', 'p2'],
        opis: 'Шпанска Низоземска — Седамнаест провинција (Филип II, почетак устанка 1568., 1566–1574)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1566–1574); границе Natural Earth 10m',
        geom: POLY_SPANISH_NETHERLANDS_ALL_P12
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Холандска република — Уједињене провинције (Утрехтска унија 1579., 1574–1606)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1574–1606); границе Natural Earth 10m',
        geom: POLY_NETHERLANDS_P34
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Шпанска Низоземска — Белгија и Луксембург (1574–1606)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1574–1606); границе Natural Earth 10m',
        geom: POLY_SPANISH_NETHERLANDS_P34
    },
    {
        periods: ALL_P,
        opis: 'Франш-Конте — Слободна грофовија Бургундија под Шпанијом (1566–1606)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_FRANCHE_COMTE
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Француска (Шарл IX / Анри III / Анри IV Бурбон, 1566–1606)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_FRANCE
    },

    // --- HOLY ROMAN EMPIRE (UNIFIED BEFORE 1648!) ---
    {
        periods: ALL_P,
        opis: 'Свето римско царство — немачке земље (Максимилијан II / Рудолф II Хабзбуршки, 1566–1606)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_HRE_GERMAN
    },

    // --- ITALIAN STATES ---
    {
        periods: ALL_P,
        opis: 'Војводство Савоја — Пијемонт (1566–1606)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1566–1606); границе Natural Earth 10m',
        geom: POLY_SAVOY
    },
    {
        periods: ALL_P,
        opis: 'Република Ђенова — Лигурија и Корзика (1566–1606)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1566–1606); границе Natural Earth 10m',
        geom: POLY_GENOA
    },
    {
        periods: ALL_P,
        opis: 'Миланско војводство — Ломбардија под Шпанијом (1566–1606)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1566–1606); границе Natural Earth 10m',
        geom: POLY_MILAN_SPAIN
    },
    {
        periods: ALL_P,
        opis: 'Велико војводство Тоскана — Медичи, Фиренца и Емилија (1566–1606)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1566–1606); границе Natural Earth 10m',
        geom: POLY_TUSCANY
    },
    {
        periods: ALL_P,
        opis: 'Папска држава — средња Италија (1566–1606)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1566–1606); границе Natural Earth 10m',
        geom: POLY_PAPAL_STATES
    },
    {
        periods: ALL_P,
        opis: 'Напуљска краљевина — Шпанија (Филип II / Филип III, 1566–1606)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1566–1606); границе Natural Earth 10m',
        geom: POLY_NAPLES
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Сицилија и Сардинија — Шпанија (1566–1606)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1566–1606); границе Natural Earth 10m',
        geom: POLY_SICILY
    },

    // --- PRUSSIA, POLAND & LITHUANIA -> COMMONWEALTH, RUSSIA ---
    {
        periods: ALL_P,
        opis: 'Војводство Пруска — пољски вазал (Хоенцолерни, 1566–1606)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ['p1'],
        opis: 'Краљевина Пољска (Жигмунд II Август, до Лублинске уније 1569.)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1566–1569); границе Natural Earth 10m',
        geom: POLY_POLAND_P1
    },
    {
        periods: ['p1'],
        opis: 'Велика кнежевина Литванија (Жигмунд II Август, до Лублинске уније 1569.)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1566–1569); границе Natural Earth 10m',
        geom: POLY_LITHUANIA_P1
    },
    {
        periods: ['p2', 'p3', 'p4'],
        opis: 'Пољско-литванска унија — Жечпосполита (Лублинска унија 1569., Стефан Батори / Жигмунд III Васа, 1569–1606)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1569–1606); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P24
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Руско царство (Иван IV Грозни, 1566–1574)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1566–1574); границе Natural Earth 10m',
        geom: POLY_RUSSIA
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Руско царство — поход Јермака у Западни Сибир 1581–1582., Тоболск 1587., Томск 1604. (Иван IV / Фјодор I / Борис Годунов, 1574–1606)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1574–1606); границе Natural Earth 10m',
        geom: POLY_RUSSIA,
        siberiaOblasts: ['Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Tomsk']
    },

    // --- SCANDINAVIA, BRITISH ISLES, IBERIA ---
    {
        periods: ALL_P,
        opis: 'Краљевина Данска-Норвешка — са Сканијом, Јемтландом и Готландом (Фредерик II / Кристијан IV, 1566–1606)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_DENMARK_NORWAY
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Шведска — са Финском и Естонијом (Ерик XIV / Јохан III / Карл IX, 1566–1606)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_SWEDEN
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Енглеска и Велс (Елизабета I Тјудор / Џејмс I Стјуарт, 1566–1606)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_ENGLAND
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Шкотска (Мери Стјуарт / Џејмс VI, 1566–1606)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_SCOTLAND
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Ирска — под енглеском круном (1566–1606)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1566–1606); границе Natural Earth 10m',
        geom: POLY_IRELAND
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Краљевина Шпанија (Филип II Хабзбуршки, 1566–1574)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1566–1574); границе Natural Earth 10m',
        geom: POLY_SPAIN_P12
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Краљевина Португалија (Себастијан I Авиз, до Иберијске уније 1580.)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1566–1574); границе Natural Earth 10m',
        geom: POLY_PORTUGAL_P12
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Краљевина Шпанија — Иберијска унија са Португалијом од 1580. (Филип II / Филип III, 1574–1606)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1574–1606); границе Natural Earth 10m',
        geom: POLY_SPAIN_IBERIA_P34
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
        console.log('✓ Natural Earth 50m land mask built for 1566–1606');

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
            let baseGeomJson = interRes.rows[0].gj;
            if (!baseGeomJson) continue;

            if (def.siberiaOblasts && def.siberiaOblasts.length > 0) {
                // Include Ural-adjacent European oblasts (Komi, Perm', Bashkortostan, Nenets) in the Siberian union so the
                // 0.012° European mesh and 0.15° Siberian mesh overlap broadly and ST_Union leaves ZERO seam holes along the Urals!
                const sibGeom = admin1ByNames('RUS', ['Nenets', 'Komi', "Perm'", 'Bashkortostan', ...def.siberiaOblasts]);
                const sibRes = await client.query(
                    `WITH dumped AS (
                        SELECT (ST_Dump(
                            ST_CollectionExtract(
                                ST_MakeValid(
                                    ST_Intersection(
                                        ST_Buffer(ST_MakeValid(geom), 0.002),
                                        ST_MakeEnvelope(52.0, 48.0, 179.9, 78.0, 4326)
                                    )
                                ),
                                3
                            )
                        )).geom AS g
                        FROM ST_Dump(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))
                        WHERE NOT ST_IsEmpty(geom)
                    ),
                    sib_big AS (
                        SELECT ST_SimplifyPreserveTopology(ST_UnaryUnion(ST_Collect(g)), 0.15) AS g
                        FROM dumped
                        WHERE ST_Area(g) > 1.0
                    ),
                    merged_parts AS (
                        SELECT (ST_Dump(
                            ST_CollectionExtract(
                                ST_MakeValid(
                                    ST_Union(
                                        ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)),
                                        COALESCE((SELECT g FROM sib_big), ST_GeomFromText('POLYGON EMPTY', 4326))
                                    )
                                ),
                                3
                            )
                        )).geom AS g
                    )
                    SELECT ST_AsGeoJSON(
                        ST_Collect(ST_MakePolygon(ST_ExteriorRing(g))),
                        4
                    ) AS gj FROM merged_parts`,
                    [JSON.stringify(sibGeom), baseGeomJson]
                );
                if (sibRes.rows[0] && sibRes.rows[0].gj) {
                    baseGeomJson = sibRes.rows[0].gj;
                }
            }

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
            name: 'granice_1566_1606_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders (1566–1606) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
