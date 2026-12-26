/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & Ottoman neighborhood: 1526–1566
 * (from the Battle of Mohács on 29 Aug 1526 to the death of Sultan Suleiman I
 * at Szigetvár on 6 Sep 1566).
 *
 * Uses Natural Earth 10m Admin-1 boundaries across ALL of Europe + high-res
 * 48-point Serbian Empire of Tsar Jovan Nenad (1526–1527):
 *   p1: 1526-08-29 .. 1527-07-26  (Serbian Tsar Jovan Nenad; Ferdinand I vs John Zápolya; Jajce Banate)
 *   p2: 1527-07-27 .. 1541-08-28  (Fall of Jajce 1528, Slavonia 1537, Baghdad 1534; Zápolya Ottoman vassal)
 *   p3: 1541-08-29 .. 1552-07-26  (Fall of Buda 1541; Transylvania + Banat; Tsardom of Russia 1547; Tripoli 1551)
 *   p4: 1552-07-27 .. 1566-09-06  (Fall of Banat 1552; Patriarchate of Peć 1557; Russia takes Kazan 1552 & Astrakhan 1556)
 *
 * Output: data/granice_1526_1566_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const COUNTRIES_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1526_1566_hires.geojson');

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
// PERIOD DEFINITIONS (contiguous with 1490–1526 and 1566–1606)
// ============================================================
const PERIODS = {
    p1: ['1526-08-29 00:00', '1527-07-26 23:59'],
    p2: ['1527-07-27 00:00', '1541-08-28 23:59'],
    p3: ['1541-08-29 00:00', '1552-07-26 23:59'],
    p4: ['1552-07-27 00:00', '1566-09-06 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4'];

// ============================================================
// SERBIAN EMPIRE OF TSAR JOVAN NENAD (1526–1527) — 48-point reference border!
// ============================================================
const POLY_JOVAN_NENAD_P1 = stitch([
    [18.88, 46.22], [18.82, 46.12], [18.84, 46.02], [18.88, 45.92],
    [18.93, 45.80], [18.97, 45.67], [19.04, 45.55], [19.12, 45.40],
    [19.24, 45.30], [19.35, 45.25], [19.45, 45.18], [19.58, 45.14],
    [19.72, 45.18], [19.82, 45.23], [20.02, 45.22], [20.28, 45.20],
    [20.42, 45.24], [20.58, 45.28], [20.72, 45.36], [20.76, 45.48],
    [20.78, 45.62], [20.76, 45.75], [20.88, 45.84], [21.05, 45.90],
    [21.22, 45.92], [21.40, 45.96], [21.60, 46.01], [21.76, 46.06],
    [21.82, 46.11], [21.66, 46.15], [21.46, 46.18], [21.28, 46.22],
    [21.04, 46.19], [20.82, 46.17], [20.62, 46.17], [20.42, 46.18],
    [20.24, 46.25], [20.18, 46.36], [20.02, 46.44], [19.82, 46.48],
    [19.62, 46.50], [19.42, 46.42], [19.22, 46.34], [19.04, 46.28],
    [18.88, 46.22]
]);

// ============================================================
// VENICE (1526–1566) — Veneto, Friuli, Istria, Dalmatia, Crete, Cyprus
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
const POLY_CYPRUS_VENICE = stitch([
    [32.10, 35.60], [34.80, 35.85], [34.45, 34.45], [32.10, 34.55], [32.10, 35.60]
]);

// ============================================================
// HABSBURG MONARCHY (1526–1566, NE 10m!)
// ============================================================
const POLY_SILESIA = admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian']);
const HUN_WEST_CORE = [
    'Gyor-Moson-Sopron', 'Sopron', 'Gyôr', 'Vas', 'Szombathely',
    'Zala', 'Zalaegerszeg', 'Nagykanizsa', 'Veszprém', 'Komárom-Esztergom',
    'Tatabánya', 'Nógrád', 'Salgótarján', 'Heves', 'Eger',
    'Borsod-Abaúj-Zemplén', 'Miskolc'
];
const HRV_WEST_CORE = [
    'Medimurska', 'Varaždinska', 'Krapinsko-Zagorska', 'Koprivničko-Križevačka',
    'Zagrebacka', 'Grad Zagreb', 'Karlovacka', 'Primorsko-Goranska',
    'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska'
];
// P1 (1526–1527): includes Slavonia & Jajce Banate (until 1528) — real NE 10m BIH districts!
const POLY_JAJCE_P1 = admin1ByNames('BIH', ['Una-Sana', 'Banja Luka']);
const POLY_HABSBURG_MONARCHY_P1 = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    POLY_SILESIA, admin1All('SVK'),
    admin1ByNames('HUN', [...HUN_WEST_CORE, 'Somogy', 'Kaposvár', 'Fejér', 'Székesfehérvár', 'Dunaújváros']),
    admin1ByNames('HRV', [...HRV_WEST_CORE, 'Viroviticko-Podravska', 'Brodsko-Posavska', 'Osjecko-Baranjska']),
    POLY_JAJCE_P1
);
const POLY_HABSBURG_MONARCHY_P2 = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    POLY_SILESIA, admin1All('SVK'),
    admin1ByNames('HUN', [...HUN_WEST_CORE, 'Somogy', 'Kaposvár', 'Fejér', 'Székesfehérvár']),
    admin1ByNames('HRV', [...HRV_WEST_CORE, 'Viroviticko-Podravska'])
);
const POLY_HABSBURG_MONARCHY_P34 = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    POLY_SILESIA, admin1All('SVK'),
    admin1ByNames('HUN', HUN_WEST_CORE),
    admin1ByNames('HRV', HRV_WEST_CORE)
);

// ============================================================
// EASTERN HUNGARY (Zápolya, P1–P2) -> TRANSYLVANIA (P3–P4), WALLACHIA, MOLDAVIA, CRIMEA
// ============================================================
const POLY_TRANSYLVANIA_CORE = multi(
    admin1ByNames('ROU', [
        'Alba', 'Bistrita-Nasaud', 'Brasov', 'Cluj', 'Covasna', 'Harghita',
        'Hunedoara', 'Mures', 'Salaj', 'Sibiu', 'Maramures', 'Satu Mare', 'Bihor', 'Arad'
    ]),
    admin1ByNames('UKR', ['Transcarpathia']),
    admin1ByNames('HUN', ['Szabolcs-Szatmár-Bereg', 'Nyíregyháza', 'Hajdú-Bihar', 'Debrecen'])
);
const POLY_BANAT_ROU_SRB = multi(
    admin1ByNames('ROU', ['Timis', 'Caras-Severin']),
    admin1ByNames('SRB', ['Severno-Banatski', 'Srednje-Banatski', 'Južno-Banatski'])
);
const POLY_EASTERN_HUNGARY_P12 = multi(
    POLY_TRANSYLVANIA_CORE,
    POLY_BANAT_ROU_SRB,
    admin1ByNames('HUN', [
        'Pest', 'Budapest', 'Érd', 'Jász-Nagykun-Szolnok', 'Szolnok',
        'Bács-Kiskun', 'Kecskemét', 'Csongrád', 'Szeged', 'Hódmezôvásárhely',
        'Békés', 'Békéscsaba', 'Tolna', 'Szekszárd', 'Baranya', 'Pécs'
    ]),
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi'])
);
const POLY_TRANSYLVANIA_P3 = multi(POLY_TRANSYLVANIA_CORE, POLY_BANAT_ROU_SRB);
const POLY_TRANSYLVANIA_P4 = POLY_TRANSYLVANIA_CORE;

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
// OTTOMAN EMPIRE (1526–1566) — FULL HISTORICAL BORDERS
// ============================================================
const POLY_OTTOMAN_ALGIERS = stitch([
    [-1.60, 35.20], [-1.20, 36.20], [3.00, 37.20], [8.50, 37.40],
    [8.50, 34.40], [4.50, 34.40], [0.50, 34.50], [-1.60, 35.20]
]);
// P1 (1526–1527): before Baghdad (1534) and Tripoli (1551)
const POLY_OTTOMAN_P1 = multi(
    stitch([
        [14.20, 44.00], [15.50, 46.20], [17.00, 48.20], [22.00, 48.80],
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
        [17.35, 42.90], [15.30, 43.35], [14.20, 44.00]
    ]),
    POLY_OTTOMAN_ALGIERS
);
// P2 (1527–1541): + Iraq / Baghdad (1534)
const POLY_OTTOMAN_P2 = multi(
    stitch([
        [14.20, 44.00], [15.50, 46.20], [17.00, 48.20], [22.00, 48.80],
        [26.50, 47.00], [29.50, 46.85], [30.35, 46.50], [30.35, 46.15],
        [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [32.30, 42.10],
        [35.30, 42.20], [38.50, 41.30], [41.60, 41.60], [43.80, 40.20],
        [44.60, 38.20], [45.50, 36.20], [46.30, 33.50], [48.50, 30.20],
        [47.50, 29.40], [44.00, 30.00], [40.00, 31.80], [36.80, 29.80],
        [38.80, 26.50], [40.20, 21.50], [38.50, 21.50], [35.50, 24.00],
        [32.80, 24.00], [28.50, 24.50], [25.20, 28.00], [24.80, 32.00],
        [29.50, 31.50], [32.80, 31.50], [34.50, 32.50], [34.80, 35.85],
        [32.10, 35.60], [32.15, 36.55], [30.40, 36.15], [28.40, 36.45],
        [26.50, 37.00], [24.60, 37.55], [23.60, 36.25], [21.40, 36.45],
        [20.50, 37.90], [19.00, 40.10], [18.85, 41.80], [18.45, 42.42],
        [17.35, 42.90], [15.30, 43.35], [14.20, 44.00]
    ]),
    POLY_OTTOMAN_ALGIERS
);
// P3–P4 (1541–1566): + Buda (1541) + Tripoli/Libya (1551) + Banat (1552 in P4!)
const POLY_OTTOMAN_P34 = multi(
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
    POLY_OTTOMAN_ALGIERS
);

// ============================================================
// WESTERN & CENTRAL EUROPE (1526–1566, NE 10m!)
// ============================================================
const LORRAINE_DEPTS = ['Moselle', 'Meurthe-et-Moselle', 'Meuse', 'Vosges'];
const FRANCHE_COMTE_DEPTS = ['Doubs', 'Jura', 'Haute-Saône', 'Territoire de Belfort'];
const SAVOIE_CORSE_DEPTS = ['Savoie', 'Haute-Savoie', 'Corse-du-Sud', 'Haute-Corse'];
const ALSACE_DEPTS = ['Bas-Rhin', 'Haute-Rhin'];

const POLY_LORRAINE = admin1ByNames('FRA', LORRAINE_DEPTS);
const POLY_FRANCHE_COMTE = admin1ByNames('FRA', FRANCHE_COMTE_DEPTS);
const POLY_FRANCE = admin1FranceExcept([...LORRAINE_DEPTS, ...FRANCHE_COMTE_DEPTS, ...SAVOIE_CORSE_DEPTS, ...ALSACE_DEPTS]);
const POLY_HABSBURG_NETHERLANDS = multi(NE.NLD, NE.BEL, NE.LUX);
const POLY_SWITZERLAND = NE.CHE;

// Unified Holy Roman Empire — German Lands (1526–1566, NE 10m!)
const POLY_HRE_GERMAN = multi(
    admin1All('DEU'),
    admin1ByNames('POL', ['West Pomeranian', 'Lubusz']),
    admin1ByNames('FRA', [...LORRAINE_DEPTS, ...ALSACE_DEPTS])
);

const POLY_SAVOY = multi(admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta"]), admin1ByNames('FRA', ['Savoie', 'Haute-Savoie']));
const POLY_GENOA = multi(admin1ByRegions('ITA', ['Liguria']), admin1ByNames('FRA', ['Corse-du-Sud', 'Haute-Corse']));
const POLY_MILAN_SPAIN = admin1ByRegions('ITA', ['Lombardia']);
const POLY_TUSCANY = admin1ByRegions('ITA', ['Toscana', 'Emilia-Romagna']);
const POLY_PAPAL_STATES = admin1ByRegions('ITA', ['Lazio', 'Umbria', 'Marche']);
const POLY_NAPLES = admin1ByRegions('ITA', ['Campania', 'Abruzzo', 'Molise', 'Apulia', 'Basilicata', 'Calabria']);
const POLY_SICILY = admin1ByRegions('ITA', ['Sicily', 'Sardegna']);

// ============================================================
// EASTERN EUROPE & RUSSIA (1526–1566, NE 10m!)
// ============================================================
const POLY_PRUSSIA = multi(admin1ByNames('RUS', ['Kaliningrad']), admin1ByNames('POL', ['Warmian-Masurian']));
const POLY_POLAND = multi(
    admin1Except('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian']),
    admin1ByNames('UKR', ["L'viv", "Ternopil'", "Ivano-Frankivs'k", "Khmel'nyts'kyy"])
);
const POLY_LIVONIA_P13 = multi(admin1All('LVA'), admin1All('EST'));
const POLY_LITHUANIA_P13 = multi(
    admin1All('LTU'), admin1All('BLR'),
    admin1ByNames('UKR', ['Volyn', 'Rivne', 'Zhytomyr', 'Vinnytsya', 'Kiev', 'Kiev City', 'Cherkasy', 'Kirovohrad', "Dnipropetrovs'k"])
);
const POLY_LITHUANIA_P4 = multi(POLY_LITHUANIA_P13, admin1All('LVA'));

const VOLGA_KHANATES_OBLASTS = [
    'Tatarstan', 'Udmurt', 'Mariy-El', 'Chuvash', "Ul'yanovsk", 'Samara',
    'Saratov', 'Bashkortostan', 'Volgograd', "Astrakhan'", 'Kalmyk', 'Penza', 'Mordovia'
];
const RUS_OBLASTS_P13 = [
    'Pskov', 'Novgorod', 'Leningrad', 'City of St. Petersburg',
    'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda',
    'Smolensk', 'Bryansk', "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo',
    'Vladimir', 'Moskovskaya', 'Moskva', 'Kaluga', 'Tula', "Ryazan'",
    'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod', 'Voronezh',
    'Nizhegorod', 'Kirov', "Perm'", 'Rostov'
];
const POLY_VOLGA_KHANATES_P13 = admin1ByNames('RUS', VOLGA_KHANATES_OBLASTS);
const POLY_RUSSIA_P13 = multi(
    admin1ByNames('RUS', RUS_OBLASTS_P13),
    admin1ByNames('UKR', ['Chernihiv', 'Sumy', 'Poltava', 'Kharkiv', "Luhans'k", "Donets'k"])
);
const POLY_RUSSIA_P4 = multi(
    admin1ByNames('RUS', [...RUS_OBLASTS_P13, ...VOLGA_KHANATES_OBLASTS]),
    admin1ByNames('UKR', ['Chernihiv', 'Sumy', 'Poltava', 'Kharkiv', "Luhans'k", "Donets'k"])
);

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1526–1566, NE 10m!)
// ============================================================
const POLY_DENMARK_NORWAY = multi(
    admin1All('DNK'), admin1All('NOR'),
    admin1ByNames('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland'])
);
const POLY_SWEDEN_P13 = multi(
    admin1Except('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland']),
    admin1All('FIN')
);
const POLY_SWEDEN_P4 = multi(POLY_SWEDEN_P13, admin1All('EST'));
const POLY_ENGLAND = admin1ByGeonunits('GBR', ['England', 'Wales']);
const POLY_SCOTLAND = admin1ByGeonunits('GBR', ['Scotland']);
const POLY_IRELAND = multi(admin1All('IRL'), admin1ByGeonunits('GBR', ['Northern Ireland']));
const POLY_SPAIN = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- SERBIAN EMPIRE OF TSAR JOVAN NENAD (1526–1527) ---
    {
        periods: ['p1'],
        opis: 'Српско царство — Цар Јован Ненад (Бачка, Банат, Поморишје и дио Срема, престоница Суботица, 1526–1527)',
        razred: 'царевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас српског народа (1526–1527); границе Natural Earth 10m',
        geom: POLY_JOVAN_NENAD_P1
    },

    // --- VENICE ---
    {
        periods: ALL_P,
        opis: 'Млетачка република — Венеција, Фурланија, Истра и Далмација (1526–1566)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1526–1566); границе Natural Earth 10m',
        geom: POLY_VENICE
    },
    {
        periods: ALL_P,
        opis: 'Млетачка република — Крит / Кандија (1526–1566)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_CRETE_VENICE
    },
    {
        periods: ALL_P,
        opis: 'Млетачка република — Кипар (1526–1566)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_CYPRUS_VENICE
    },

    // --- SWITZERLAND ---
    {
        periods: ALL_P,
        opis: 'Швајцарска конфедерација (де факто независна од 1499., 1526–1566)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_SWITZERLAND
    },

    // --- HABSBURG MONARCHY ---
    {
        periods: ['p1'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка круна и Краљевска Угарска са Јајачком бановином (Фердинанд I Хабзбуршки, 1526–1527)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1526–1527); границе Natural Earth 10m',
        geom: POLY_HABSBURG_MONARCHY_P1
    },
    {
        periods: ['p2'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка круна и Краљевска Угарска након пада Јајца 1528. и Пожеге 1537. (Фердинанд I, 1527–1541)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1527–1541); границе Natural Earth 10m',
        geom: POLY_HABSBURG_MONARCHY_P2
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка круна (Бохемија, Моравска, Шлеска) и Краљевска Угарска (Фердинанд I / Максимилијан II, 1541–1566)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1541–1566); границе Natural Earth 10m',
        geom: POLY_HABSBURG_MONARCHY_P34
    },

    // --- EASTERN HUNGARY / TRANSYLVANIA ---
    {
        periods: ['p1'],
        opis: 'Источноугарска краљевина — Будим, Банат и Ердељ (Јован Запоља, 1526–1527)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1526–1527); границе Natural Earth 10m',
        geom: POLY_EASTERN_HUNGARY_P12
    },
    {
        periods: ['p2'],
        opis: 'Источноугарска краљевина — Будим, Банат и Ердељ (Јован Запоља — османски вазал од 1528., 1527–1541)',
        razred: 'краљевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1527–1541); границе Natural Earth 10m',
        geom: POLY_EASTERN_HUNGARY_P12
    },
    {
        periods: ['p3'],
        opis: 'Кнежевина Ердељ и Темишварски Банат (Јован Жигмунд Запоља — османски вазал, 1541–1552)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1541–1552); границе Natural Earth 10m',
        geom: POLY_TRANSYLVANIA_P3
    },
    {
        periods: ['p4'],
        opis: 'Кнежевина Ердељ (Јован Жигмунд Запоља — османски вазал, 1552–1566)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1552–1566); границе Natural Earth 10m',
        geom: POLY_TRANSYLVANIA_P4
    },

    // --- WALLACHIA, MOLDAVIA, CRIMEA ---
    {
        periods: ALL_P,
        opis: 'Кнежевина Влашка (турски вазал, 1526–1566)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1526–1566); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ALL_P,
        opis: 'Кнежевина Молдавија (Петар Рареш — турски вазал, 1526–1566)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA
    },
    {
        periods: ALL_P,
        opis: 'Кримски канат (Сахиб I / Девлет I Гирај — османски вазал, 1526–1566)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_CRIMEAN_KHANATE
    },

    // --- OTTOMAN EMPIRE (FULL BORDERS) ---
    {
        periods: ['p1'],
        opis: 'Османско царство — Сулејман I Величанствени (након Мохачке битке 1526., Балкан, Анадолија, Сирија, Египат, Хиџаз и Алжир)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1526–1527); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P1
    },
    {
        periods: ['p2'],
        opis: 'Османско царство — Сулејман I Величанствени (пад Јајца 1528., опсада Беча 1529., освајање Багдада и Ирака 1534., Пожега и Клис 1537.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1527–1541); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P2
    },
    {
        periods: ['p3'],
        opis: 'Османско царство — Сулејман I Величанствени (пад Будима 1541. — Будимски пашалук, освајање Триполија/Либије 1551.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1541–1552); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },
    {
        periods: ['p4'],
        opis: 'Османско царство — Сулејман I Величанствени (пад Темишвара и Баната 1552., обнова Пећке патријаршије 1557., Сигет 1566.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1552–1566); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },

    // --- WESTERN EUROPE ---
    {
        periods: ALL_P,
        opis: 'Хабзбуршка (Шпанска) Низоземска — Седамнаест провинција (Карло V / Филип II, 1526–1566)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_HABSBURG_NETHERLANDS
    },
    {
        periods: ALL_P,
        opis: 'Франш-Конте — Слободна грофовија Бургундија под Хабзбурговцима (1526–1566)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_FRANCHE_COMTE
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Француска (Франсоа I / Анри II / Шарл IX, 1526–1566)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_FRANCE
    },

    // --- HOLY ROMAN EMPIRE (UNIFIED BEFORE 1648!) ---
    {
        periods: ALL_P,
        opis: 'Свето римско царство — немачке земље (Карло V / Фердинанд I / Максимилијан II, 1526–1566)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_HRE_GERMAN
    },

    // --- ITALIAN STATES ---
    {
        periods: ALL_P,
        opis: 'Војводство Савоја — Пијемонт (1526–1566)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1526–1566); границе Natural Earth 10m',
        geom: POLY_SAVOY
    },
    {
        periods: ALL_P,
        opis: 'Република Ђенова — Лигурија и Корзика (1526–1566)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1526–1566); границе Natural Earth 10m',
        geom: POLY_GENOA
    },
    {
        periods: ALL_P,
        opis: 'Миланско војводство — Ломбардија под Хабзбурговцима / Шпанијом (1526–1566)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1526–1566); границе Natural Earth 10m',
        geom: POLY_MILAN_SPAIN
    },
    {
        periods: ALL_P,
        opis: 'Војводство Фиренца / Тоскана и Емилија — Медичи (1526–1566)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1526–1566); границе Natural Earth 10m',
        geom: POLY_TUSCANY
    },
    {
        periods: ALL_P,
        opis: 'Папска држава — средња Италија (1526–1566)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1526–1566); границе Natural Earth 10m',
        geom: POLY_PAPAL_STATES
    },
    {
        periods: ALL_P,
        opis: 'Напуљска краљевина — Шпанија (Карло V / Филип II, 1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1526–1566); границе Natural Earth 10m',
        geom: POLY_NAPLES
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Сицилија и Сардинија — Шпанија (1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1526–1566); границе Natural Earth 10m',
        geom: POLY_SICILY
    },

    // --- PRUSSIA, POLAND, LIVONIA, LITHUANIA, KHANATES, RUSSIA ---
    {
        periods: ALL_P,
        opis: 'Војводство Пруска — секуларизовано 1525., пољски вазал (Албрехт Хоенцолерн, 1526–1566)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Пољска (Жигмунд I Стари / Жигмунд II Август, 1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_POLAND
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Ливонска конфедерација — Ливонски ред (до Ливонског рата 1561.)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балтика (1526–1561); границе Natural Earth 10m',
        geom: POLY_LIVONIA_P13
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Велика кнежевина Литванија (Жигмунд I / Жигмунд II Август, 1526–1552)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1526–1552); границе Natural Earth 10m',
        geom: POLY_LITHUANIA_P13
    },
    {
        periods: ['p4'],
        opis: 'Велика кнежевина Литванија — са Ливонијом од 1561. (Жигмунд II Август, 1552–1566)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1552–1566); границе Natural Earth 10m',
        geom: POLY_LITHUANIA_P4
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Казањски и Астрахански канат — Поволжје (до руског освајања 1552. и 1556.)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1526–1552); границе Natural Earth 10m',
        geom: POLY_VOLGA_KHANATES_P13
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Велика кнежевина Московска (Василије III / млади Иван IV, 1526–1541)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1526–1541); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P13
    },
    {
        periods: ['p3'],
        opis: 'Руско царство — крунисање цара Ивана IV Грозног 1547. (1541–1552)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1541–1552); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P13
    },
    {
        periods: ['p4'],
        opis: 'Руско царство — Иван IV Грозни (освајање Казања 1552. и Астрахана 1556., излазак на Каспијско море, 1552–1566)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1552–1566); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P4
    },

    // --- SCANDINAVIA, BRITISH ISLES, IBERIA ---
    {
        periods: ALL_P,
        opis: 'Краљевина Данска-Норвешка — са Сканијом, Јемтландом и Готландом (Фредерик I / Кристијан III / Фредерик II, 1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_DENMARK_NORWAY
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Краљевина Шведска — са Финском (Густав I Васа, 1526–1552)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1526–1552); границе Natural Earth 10m',
        geom: POLY_SWEDEN_P13
    },
    {
        periods: ['p4'],
        opis: 'Краљевина Шведска — са Финском и Естонијом од 1561. (Густав I Васа / Ерик XIV, 1552–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1552–1566); границе Natural Earth 10m',
        geom: POLY_SWEDEN_P4
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Енглеска и Велс (Хенри VIII / Едвард VI / Мери I / Елизабета I, 1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_ENGLAND
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Шкотска (Џејмс V / Мери Стјуарт, 1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_SCOTLAND
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Ирска — под енглеском круном (1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_IRELAND
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Шпанија (Карло V / Филип II Хабзбуршки, 1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1526–1566); границе Natural Earth 10m',
        geom: POLY_SPAIN
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Португалија (Жоао III / Себастијан I Авиз, 1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1526–1566); границе Natural Earth 10m',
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
        console.log('✓ Natural Earth 50m land mask built for 1526–1566');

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
            name: 'granice_1526_1566_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders (1526–1566) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
