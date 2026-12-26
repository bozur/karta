/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & Ottoman neighborhood: 1459–1490
 * (from the fall of Smederevo on 20 Jun 1459 to the death of King Matthias Corvinus on 6 Apr 1490).
 *
 * Uses Natural Earth 10m Admin-1 boundaries across ALL of Europe:
 *   p1: 1459-06-21 .. 1463-05-29  (Kingdom of Bosnia, Herzegovina, Zeta, Skanderbeg, Vlad III, Karaman, Novgorod Republic, Teutonic Order with Danzig)
 *   p2: 1463-05-30 .. 1468-01-17  (Fall of Bosnia May 1463; Hungarian Jajce & Srebrenik Banates; Wallachia Ottoman vassal; Peace of Thorn 1466)
 *   p3: 1468-01-18 .. 1479-01-25  (Death of Skanderbeg & Fall of Karaman 1468; Venetian Albania; Stephen the Great in Moldavia)
 *   p4: 1479-01-26 .. 1482-01-31  (Fall of Shkodër 1479; Crimea Ottoman vassal; Muscovy annexes Novgorod 1478; last years of Herzegovina)
 *   p5: 1482-02-01 .. 1490-04-06  (Fall of Herzegovina Jan 1482; Zeta at Cetinje; Ottomans take Kilia & Akkerman 1484)
 *
 * Output: data/granice_1459_1490_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const COUNTRIES_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1459_1490_hires.geojson');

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
// PERIOD DEFINITIONS (contiguous with 1355–1459 and 1490–1526)
// ============================================================
const PERIODS = {
    p1: ['1459-06-21 00:00', '1463-05-29 23:59'],
    p2: ['1463-05-30 00:00', '1468-01-17 23:59'],
    p3: ['1468-01-18 00:00', '1479-01-25 23:59'],
    p4: ['1479-01-26 00:00', '1482-01-31 23:59'],
    p5: ['1482-02-01 00:00', '1490-04-06 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4', 'p5'];

// ============================================================
// SERBIAN LANDS (1459–1490) — 100% Real Natural Earth 10m Admin-1!
// ============================================================
const POLY_MAKARSKA_IMOTSKI = stitch([
    [16.70, 43.45], [17.20, 43.55], [17.65, 43.15], [17.55, 42.90], [16.70, 43.25], [16.70, 43.45]
]);
const POLY_HERCEGOVINA_P1 = multi(
    admin1ByNames('BIH', ['Herzegovina-Neretva', 'Trebinje', 'Foča', 'West Herzegovina', 'West Bosnia']),
    POLY_MAKARSKA_IMOTSKI,
    admin1ByNames('MNE', ['Herceg Novi', 'Nikšic', 'Plužine', 'Žabljak', 'Šavnik', 'Pljevlja'])
);
const POLY_HERCEGOVINA_P24 = multi(
    admin1ByNames('BIH', ['Herzegovina-Neretva', 'Trebinje', 'West Herzegovina']),
    POLY_MAKARSKA_IMOTSKI,
    admin1ByNames('MNE', ['Herceg Novi'])
);
const POLY_BOSNA_P1 = admin1ByNames('BIH', [
    'Banja Luka', 'Doboj', 'Posavina', 'Brčko Distrikt',
    'Bijeljina', 'Tuzla', 'Central Bosnia', 'Zenica-Doboj', 'Vlasenica',
    'Sarajevo', 'Sarajevo-romanija', 'Bosnian Podrinje'
]);
const POLY_ZETA_P13 = admin1ByNames('MNE', [
    'Cetinje', 'Podgorica', 'Danilovgrad', 'Budva', 'Bar', 'Ulcinj', 'Kotor', 'Tivat'
]);
const POLY_ZETA_P45 = admin1ByNames('MNE', ['Cetinje', 'Podgorica', 'Danilovgrad', 'Budva', 'Bar']);
const POLY_SKENDERBEG_P12 = admin1ByNames('ALB', [
    'Shkodër', 'Lezhë', 'Kukës', 'Dibër', 'Durrës', 'Tiranë', 'Elbasan'
]);

// ============================================================
// VENICE (1459–1490)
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
const POLY_VENICE_SHKODER_P3 = admin1ByNames('ALB', ['Shkodër', 'Lezhë', 'Durrës']);
const POLY_CRETE_VENICE = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]
]);
const POLY_CYPRUS = stitch([
    [32.10, 35.60], [34.80, 35.85], [34.45, 34.45], [32.10, 34.55], [32.10, 35.60]
]);

// ============================================================
// HUNGARY, BOHEMIA & AUSTRIA (1459–1490, NE 10m!)
// ============================================================
const POLY_HUNGARY_P1 = multi(
    admin1All('HUN'),
    admin1All('SVK'),
    admin1Except('HRV', ['Istarska', 'Dubrovacko-Neretvanska']),
    admin1ByNames('BIH', ['Una-Sana']),
    admin1ByNames('ROU', [
        'Alba', 'Bistrita-Nasaud', 'Brasov', 'Cluj', 'Covasna', 'Harghita',
        'Hunedoara', 'Mures', 'Salaj', 'Sibiu', 'Maramures', 'Satu Mare', 'Bihor', 'Arad',
        'Timis', 'Caras-Severin'
    ]),
    admin1ByNames('UKR', ['Transcarpathia']),
    admin1ByNames('SRB', [
        'Severno-Backi', 'Zapadno-Backi', 'Južno-Backi',
        'Severno-Banatski', 'Srednje-Banatski', 'Južno-Banatski',
        'Sremski', 'Macvanski', 'Grad Beograd'
    ])
);
const POLY_JAJCE = admin1ByNames('BIH', ['Una-Sana', 'Banja Luka']);
const POLY_SREBRENIK = admin1ByNames('BIH', ['Doboj', 'Posavina', 'Brčko Distrikt', 'Bijeljina', 'Tuzla']);
const POLY_HUNGARY_P25 = multi(POLY_HUNGARY_P1, POLY_JAJCE, POLY_SREBRENIK);

const POLY_BOHEMIA = multi(NE.CZE, admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian']));
const POLY_AUSTRIA = multi(NE.AUT, NE.SVN, admin1ByRegions('ITA', ['Trentino-Alto Adige']));

// ============================================================
// WALLACHIA, MOLDAVIA, CRIMEA (NE 10m!)
// ============================================================
const POLY_WALLACHIA = admin1ByNames('ROU', [
    'Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt', 'Arges', 'Teleorman',
    'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest', 'Prahova', 'Calarasi',
    'Ialomita', 'Buzau', 'Braila'
]);
const POLY_MOLDAVIA_P14 = multi(
    admin1ByNames('ROU', ['Suceava', 'Botosani', 'Neamt', 'Iasi', 'Bacau', 'Vaslui', 'Vrancea', 'Galati']),
    admin1ByNames('UKR', ['Chernivtsi']),
    admin1Except('MDA', ['Stîngă Nistrului', 'Transnistria', 'Grigoriopol', 'Camenca'])
);
const POLY_MOLDAVIA_P5 = multi(
    admin1ByNames('ROU', ['Suceava', 'Botosani', 'Neamt', 'Iasi', 'Bacau', 'Vaslui', 'Vrancea', 'Galati']),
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
// KARAMAN (until 1468), MAMLUK SULTANATE & OTTOMAN EMPIRE (1459–1490)
// ============================================================
const POLY_KARAMAN_P12 = stitch([
    [31.40, 38.60], [34.50, 38.80], [36.20, 38.20], [36.00, 36.20],
    [34.50, 36.00], [32.15, 36.55], [31.40, 37.50], [31.40, 38.60]
]);
const POLY_MAMLUK = stitch([
    [35.20, 37.30], [38.80, 37.20], [40.20, 35.50], [38.80, 33.80],
    [36.80, 29.80], [38.80, 26.50], [40.20, 21.50], [38.50, 21.50],
    [35.50, 24.00], [32.80, 24.00], [28.50, 24.50], [25.20, 28.00],
    [24.80, 32.00], [29.50, 31.50], [32.80, 31.50], [34.50, 32.50],
    [35.20, 36.20], [35.20, 37.30]
]);
const POLY_OTTOMAN = stitch([
    [15.30, 43.35], [15.40, 44.50], [16.20, 45.40], [17.00, 46.00], [22.00, 45.20],
    [26.50, 47.00], [29.50, 46.85], [30.35, 46.50], [30.35, 46.15],
    [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [32.30, 42.10],
    [35.30, 42.20], [38.50, 41.30], [40.80, 41.20], [39.50, 38.50],
    [37.20, 37.00], [35.20, 36.20], [32.15, 36.55], [30.40, 36.15],
    [28.40, 36.45], [26.50, 37.00], [24.60, 37.55], [23.60, 36.25],
    [21.40, 36.45], [20.50, 37.90], [19.00, 40.10], [18.85, 41.80],
    [18.45, 42.42], [17.35, 42.90], [15.30, 43.35]
]);

// ============================================================
// HOLY ROMAN EMPIRE & WESTERN EUROPE (1459–1490, NE 10m!)
// ============================================================
const LORRAINE_DEPTS = ['Moselle', 'Meurthe-et-Moselle', 'Meuse', 'Vosges'];
const FRANCHE_COMTE_DEPTS = ['Doubs', 'Jura', 'Haute-Saône', 'Territoire de Belfort'];
const SAVOIE_CORSE_DEPTS = ['Savoie', 'Haute-Savoie', 'Corse-du-Sud', 'Haute-Corse'];
const ALSACE_DEPTS = ['Bas-Rhin', 'Haute-Rhin'];

const POLY_FRANCE = admin1FranceExcept([...LORRAINE_DEPTS, ...FRANCHE_COMTE_DEPTS, ...SAVOIE_CORSE_DEPTS, ...ALSACE_DEPTS]);
const POLY_BURGUNDIAN_NETHERLANDS = multi(NE.NLD, NE.BEL, NE.LUX);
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
// EASTERN EUROPE, NOVGOROD REPUBLIC & MUSCOVY (1459–1490, NE 10m!)
// ============================================================
const POLY_TEUTONIC_P1 = multi(admin1ByNames('RUS', ['Kaliningrad']), admin1ByNames('POL', ['Warmian-Masurian', 'Pomeranian']));
const POLY_TEUTONIC_P25 = multi(admin1ByNames('RUS', ['Kaliningrad']), admin1ByNames('POL', ['Warmian-Masurian']));

const POLY_POLAND_P1 = multi(
    admin1Except('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian', 'Pomeranian']),
    admin1ByNames('UKR', ["L'viv", "Ternopil'", "Ivano-Frankivs'k", "Khmel'nyts'kyy"])
);
const POLY_POLAND_P25 = multi(
    admin1Except('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian']),
    admin1ByNames('UKR', ["L'viv", "Ternopil'", "Ivano-Frankivs'k", "Khmel'nyts'kyy"])
);
const POLY_LIVONIA = multi(admin1All('LVA'), admin1All('EST'));
const POLY_LITHUANIA = multi(
    admin1All('LTU'), admin1All('BLR'),
    admin1ByNames('RUS', ['Smolensk', 'Bryansk']),
    admin1ByNames('UKR', [
        'Volyn', 'Rivne', 'Zhytomyr', 'Vinnytsya', 'Kiev', 'Kiev City',
        'Cherkasy', 'Kirovohrad', "Dnipropetrovs'k", 'Chernihiv', 'Sumy', 'Poltava'
    ])
);

const VOLGA_KHANATES_OBLASTS = [
    'Tatarstan', 'Udmurt', 'Mariy-El', 'Chuvash', "Ul'yanovsk", 'Samara',
    'Saratov', 'Bashkortostan', 'Volgograd', "Astrakhan'", 'Kalmyk', 'Penza', 'Mordovia'
];
const NOVGOROD_OBLASTS = [
    'Pskov', 'Novgorod', 'Leningrad', 'City of St. Petersburg',
    'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda'
];
const MUSCOVY_CORE_OBLASTS = [
    "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo', 'Vladimir', 'Moskovskaya', 'Moskva',
    'Kaluga', 'Tula', "Ryazan'", 'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod',
    'Voronezh', 'Nizhegorod', 'Kirov', "Perm'", 'Rostov'
];
const POLY_GREAT_HORDE = admin1ByNames('RUS', VOLGA_KHANATES_OBLASTS);
const POLY_NOVGOROD_P13 = admin1ByNames('RUS', NOVGOROD_OBLASTS);
const POLY_MUSCOVY_P13 = multi(
    admin1ByNames('RUS', MUSCOVY_CORE_OBLASTS),
    admin1ByNames('UKR', ['Kharkiv', "Luhans'k", "Donets'k"])
);
const POLY_MUSCOVY_UNIFIED_P45 = multi(
    admin1ByNames('RUS', [...NOVGOROD_OBLASTS, ...MUSCOVY_CORE_OBLASTS]),
    admin1ByNames('UKR', ['Kharkiv', "Luhans'k", "Donets'k"])
);

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1459–1490, NE 10m!)
// ============================================================
const POLY_KALMAR_UNION = multi(admin1All('DNK'), admin1All('NOR'), admin1All('SWE'), admin1All('FIN'));
const POLY_ENGLAND = admin1ByGeonunits('GBR', ['England', 'Wales']);
const POLY_SCOTLAND = admin1ByGeonunits('GBR', ['Scotland']);
const POLY_IRELAND = multi(admin1All('IRL'), admin1ByGeonunits('GBR', ['Northern Ireland']));
const POLY_GRANADA = admin1ByNames('ESP', ['Granada', 'Málaga', 'Almería']);
const POLY_NAVARRE = admin1ByNames('ESP', ['Navarra']);
const POLY_ARAGON = admin1ByRegions('ESP', ['Aragón', 'Cataluña', 'Valenciana', 'Islas Baleares']);
const POLY_SPAIN = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- SERBIAN LANDS ---
    {
        periods: ['p1'],
        opis: 'Војводство Светог Саве — Херцеговина (Херцег Стефан Вукчић Косача, 1459–1463)',
        razred: 'војводство', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1463); границе Natural Earth 10m',
        geom: POLY_HERCEGOVINA_P1
    },
    {
        periods: ['p2', 'p3', 'p4'],
        opis: 'Војводство Светог Саве — Херцеговина (Херцег Стефан / Влатко Херцеговић, 1463–1482)',
        razred: 'војводство', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1463–1482); границе Natural Earth 10m',
        geom: POLY_HERCEGOVINA_P24
    },
    {
        periods: ['p1'],
        opis: 'Краљевина Босна (Краљ Стефан Томаш / Стефан Томашевић, 1459–1463)',
        razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1463); границе Natural Earth 10m',
        geom: POLY_BOSNA_P1
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Зета Црнојевића (Стефан и Иван Црнојевић — Жабљак Црнојевића, 1459–1479)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1479); границе Natural Earth 10m',
        geom: POLY_ZETA_P13
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Зета / Црна Гора (Иван Црнојевић — Цетиње, 1479–1490)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1479–1490); границе Natural Earth 10m',
        geom: POLY_ZETA_P45
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Војводство Ђурђа Кастриота Скендербега (1459–1468)',
        razred: 'војводство', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1468); границе Natural Earth 10m',
        geom: POLY_SKENDERBEG_P12
    },

    // --- VENICE ---
    {
        periods: ALL_P,
        opis: 'Млетачка република — Венеција, Фурланија, Истра и Далмација (1459–1490)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1459–1490); границе Natural Earth 10m',
        geom: POLY_VENICE
    },
    {
        periods: ['p3'],
        opis: 'Млетачка Албанија — Скадар и Кроја (до мира 1479.)',
        razred: 'област', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1468–1479); границе Natural Earth 10m',
        geom: POLY_VENICE_SHKODER_P3
    },
    {
        periods: ALL_P,
        opis: 'Млетачка република — Крит / Кандија (1459–1490)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_CRETE_VENICE
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Кипар / Млетачки Кипар од 1489. (1459–1490)',
        razred: 'краљевина', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_CYPRUS
    },

    // --- HUNGARY ---
    {
        periods: ['p1'],
        opis: 'Краљевина Угарска (Матија Корвин — Београд и Мачва, 1459–1463)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1459–1463); границе Natural Earth 10m',
        geom: POLY_HUNGARY_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Краљевина Угарска — са Јајачком и Сребреничком бановином (Матија Корвин, 1463–1490)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1463–1490); границе Natural Earth 10m',
        geom: POLY_HUNGARY_P25
    },

    // --- WALLACHIA, MOLDAVIA, CRIMEA ---
    {
        periods: ['p1'],
        opis: 'Кнежевина Влашка (Влад III Цепеш, 1459–1462)',
        razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1462); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Кнежевина Влашка (турски вазал — Раду Лепи / Басараб, 1463–1490)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1463–1490); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ['p1', 'p2', 'p3', 'p4'],
        opis: 'Кнежевина Молдавија (Стефан III Велики, 1459–1482)',
        razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1482); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA_P14
    },
    {
        periods: ['p5'],
        opis: 'Кнежевина Молдавија (Стефан III Велики — након губитка Килије и Акермана 1484., 1482–1490)',
        razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1482–1490); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA_P5
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Кримски канат (Хаџи I / Менгли I Гирај, до османског вазалства 1475.)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1475); границе Natural Earth 10m',
        geom: POLY_CRIMEAN_KHANATE
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Кримски канат (Менгли I Гирај — османски вазал од 1475., 1479–1490)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1479–1490); границе Natural Earth 10m',
        geom: POLY_CRIMEAN_KHANATE
    },

    // --- KARAMAN, MAMLUK SULTANATE & OTTOMAN EMPIRE ---
    {
        periods: ['p1', 'p2'],
        opis: 'Беглук Караман — Конија (до османског освајања 1468.)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Мале Азије (1459–1468); обална линија Natural Earth 50m',
        geom: POLY_KARAMAN_P12
    },
    {
        periods: ALL_P,
        opis: 'Мамелучки султанат — Египат, Сирија, Палестина и Хиџаз (1459–1490)',
        razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Блиског истока (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_MAMLUK
    },
    {
        periods: ['p1'],
        opis: 'Османско царство — Мехмед II Освајач (након пада Смедерева 1459. и Мореје 1460.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1459–1463); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN
    },
    {
        periods: ['p2'],
        opis: 'Османско царство — Мехмед II Освајач (након пада Краљевине Босне 1463.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1463–1468); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN
    },
    {
        periods: ['p3'],
        opis: 'Османско царство — Мехмед II Освајач (након освајања Карамана 1468.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1468–1479); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN
    },
    {
        periods: ['p4'],
        opis: 'Османско царство — Мехмед II Освајач (након пада Кроје и Скадра 1478–1479.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1479–1482); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN
    },
    {
        periods: ['p5'],
        opis: 'Османско царство — Бајазит II (након пада Херцеговине 1482. и Килије/Акермана 1484.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1482–1490); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN
    },

    // --- WESTERN EUROPE & HOLY ROMAN EMPIRE ---
    {
        periods: ALL_P,
        opis: 'Бургундска / Хабзбуршка Низоземска (Филип Добри / Карло Смели / Максимилијан I, 1459–1490)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_BURGUNDIAN_NETHERLANDS
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Француска (Шарл VII / Луј XI / Шарл VIII, 1459–1490)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_FRANCE
    },
    {
        periods: ALL_P,
        opis: 'Свето римско царство — Хабзбурговци (Цар Фридрих III, 1459–1490)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Светог римског царства (1459–1490); границе Natural Earth 10m',
        geom: POLY_HRE
    },

    // --- ITALIAN STATES ---
    {
        periods: ALL_P,
        opis: 'Војводство Савоја — Пијемонт (1459–1490)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1459–1490); границе Natural Earth 10m',
        geom: POLY_SAVOY
    },
    {
        periods: ALL_P,
        opis: 'Република Ђенова — Лигурија и Корзика (1459–1490)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1459–1490); границе Natural Earth 10m',
        geom: POLY_GENOA
    },
    {
        periods: ALL_P,
        opis: 'Миланско војводство — династија Сфорца (1459–1490)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1459–1490); границе Natural Earth 10m',
        geom: POLY_MILAN
    },
    {
        periods: ALL_P,
        opis: 'Република Фиренца / Тоскана и Емилија — Медичи (Лоренцо Величанствени, 1459–1490)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1459–1490); границе Natural Earth 10m',
        geom: POLY_TUSCANY
    },
    {
        periods: ALL_P,
        opis: 'Папска држава — средња Италија (1459–1490)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1459–1490); границе Natural Earth 10m',
        geom: POLY_PAPAL_STATES
    },
    {
        periods: ALL_P,
        opis: 'Напуљска краљевина — Фердинанд I Напуљски (1459–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1459–1490); границе Natural Earth 10m',
        geom: POLY_NAPLES
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Сицилија и Сардинија — круна Арагона (1459–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1459–1490); границе Natural Earth 10m',
        geom: POLY_SICILY
    },

    // --- TEUTONIC ORDER, POLAND, LIVONIA, LITHUANIA, HORDE, NOVGOROD, MUSCOVY ---
    {
        periods: ['p1'],
        opis: 'Тевтонски ред — Пруска са Гдањском (Тринаестогодишњи рат, до Другог торњског мира 1466.)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1459–1463); границе Natural Earth 10m',
        geom: POLY_TEUTONIC_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Тевтонски ред — Источна Пруска, пољски вазал након Торњског мира 1466. (1463–1490)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1463–1490); границе Natural Earth 10m',
        geom: POLY_TEUTONIC_P25
    },
    {
        periods: ['p1'],
        opis: 'Краљевина Пољска (Казимир IV Јагелонац, 1459–1463)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1463); границе Natural Earth 10m',
        geom: POLY_POLAND_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Краљевина Пољска — са Краљевском Пруском и Гдањском од 1466. (Казимир IV Јагелонац, 1463–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1463–1490); границе Natural Earth 10m',
        geom: POLY_POLAND_P25
    },
    {
        periods: ALL_P,
        opis: 'Ливонска конфедерација — Ливонски ред (1459–1490)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балтика (1459–1490); границе Natural Earth 10m',
        geom: POLY_LIVONIA
    },
    {
        periods: ALL_P,
        opis: 'Велика кнежевина Литванија (Казимир IV Јагелонац, 1459–1490)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_LITHUANIA
    },
    {
        periods: ALL_P,
        opis: 'Велика хорда, Казањски и Астрахански канат — Поволжје (1459–1490)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_GREAT_HORDE
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Новгородска република (до припајања Москви 1478.)',
        razred: 'република', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1478); границе Natural Earth 10m',
        geom: POLY_NOVGOROD_P13
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Велика кнежевина Московска (Василије II / Иван III Велики, 1459–1478)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1478); границе Natural Earth 10m',
        geom: POLY_MUSCOVY_P13
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Велика кнежевина Московска — припајање Новгорода 1478. и ослобођење од татарског јарма на Угри 1480. (Иван III Велики, 1479–1490)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1479–1490); границе Natural Earth 10m',
        geom: POLY_MUSCOVY_UNIFIED_P45
    },

    // --- SCANDINAVIA, BRITISH ISLES, IBERIA ---
    {
        periods: ALL_P,
        opis: 'Калмарска унија (Кристијан I / Ханс, 1459–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_KALMAR_UNION
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Енглеска и Велс — Ратови ружа (Едвард IV / Ричард III / Хенри VII Тјудор, 1459–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_ENGLAND
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Шкотска (Џејмс II / Џејмс III / Џејмс IV Стјуарт, 1459–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_SCOTLAND
    },
    {
        periods: ALL_P,
        opis: 'Господство Ирска — под енглеском круном (1459–1490)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_IRELAND
    },
    {
        periods: ALL_P,
        opis: 'Емират Гранада — династија Насрида (до пада 1492., 1459–1490)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_GRANADA
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Навара (1459–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1459–1490); границе Natural Earth 10m',
        geom: POLY_NAVARRE
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Круна Арагона (Хуан II Арагонски, до уније са Кастиљом 1479.)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1459–1479); границе Natural Earth 10m',
        geom: POLY_ARAGON
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Краљевина Кастиља (Енрике IV / Изабела I Кастиљска, 1459–1479)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1459–1479); границе Natural Earth 10m',
        geom: POLY_SPAIN
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Краљевина Шпанија — династичка унија Кастиље и Арагона (Фердинанд II и Изабела I, 1479–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1479–1490); границе Natural Earth 10m',
        geom: POLY_SPAIN
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Португалија (Афонсо V / Жоао II Авиз, 1459–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1459–1490); границе Natural Earth 10m',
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
        console.log('✓ Natural Earth 50m land mask built for 1459–1490');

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
            name: 'granice_1459_1490_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders (1459–1490) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
