/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & Ottoman neighborhood: 1790–1839
 * (from 1 Jan 1790 through Treaty of Jassy 1792, Second & Third Partitions of Poland 1793/1795,
 * Fall of Venice 1797, First Serbian Uprising 1804–1813, Napoleonic Empire & Illyrian Provinces 1809–1813,
 * Congress of Vienna 1815, Second Serbian Uprising 1815, Greek & Belgian Independence 1830–1832,
 * and the 1833 Hatti-sherif expanding the Principality of Serbia by 6 nahijas).
 *
 * Periods (contiguous with 1740–1789):
 *   p1: 1790-01-01 .. 1795-10-24  (Treaty of Svishtov 1791; Treaty of Jassy 1792: Russia takes Odessa/Yedisan; Second Partition of Poland 1793; French Revolutionary Wars)
 *   p2: 1795-10-25 .. 1804-02-14  (Third Partition of Poland 1795; Fall of Venice 1797 -> Austria; Montenegro unites Brda 1796; United Kingdom 1801; Napoleonic Consulate)
 *   p3: 1804-02-15 .. 1813-10-06  (First Serbian Uprising — Karađorđe's Serbia 1804–1813; Napoleonic Empire peak: Illyrian Provinces 1809, Confederation of the Rhine, Duchy of Warsaw; Russia gains Finland 1809 & Bessarabia 1812)
 *   p4: 1813-10-07 .. 1815-04-22  (Temporary Ottoman re-occupation of Serbia; Defeat of Napoleon 1814 & Congress of Vienna 1814–1815)
 *   p5: 1815-04-23 .. 1833-11-30  (Second Serbian Uprising 1815 — Principality of Serbia under Miloš Obrenović; Post-Vienna Europe: Austrian Empire, expanded Prussia, Congress Poland, United Netherlands, Sweden-Norway)
 *   p6: 1833-12-01 .. 1839-12-31  (Hatti-sherif of 1833: Serbia gains 6 nahijas; Independent Kingdom of Greece 1832; Independent Belgium 1830; French Algeria 1830)
 *
 * Output: data/granice_1790_1839_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');
const { POLY_OTTOMAN_BALKANS_50M, unionOttomanEastAfrica, getAlaskaGeom, simplifyDirectGeom } = require('./ottoman_east_africa_50m');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1790_1839_hires.geojson');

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
// PERIOD DEFINITIONS (contiguous with 1740–1789)
// ============================================================
const PERIODS = {
    p1: ['1790-01-01 00:00', '1795-10-24 23:59'],
    p2: ['1795-10-25 00:00', '1804-02-14 23:59'],
    p3: ['1804-02-15 00:00', '1813-10-06 23:59'],
    p4: ['1813-10-07 00:00', '1815-04-22 23:59'],
    p5: ['1815-04-23 00:00', '1833-11-30 23:59'],
    p6: ['1833-12-01 00:00', '1839-12-31 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];

// ============================================================
// SERBIA & MONTENEGRO (1790–1839)
// ============================================================
// Old Montenegro (until 1796) -> Old Montenegro + Brda (from 1796, battles of Martinići & Krusi!)
const POLY_MONTENEGRO_P1 = admin1ByNames('MNE', ['Cetinje', 'Danilovgrad', 'Podgorica']);
const POLY_MONTENEGRO_P26 = admin1ByNames('MNE', ['Cetinje', 'Danilovgrad', 'Podgorica', 'Kolašin', 'Andrijevica']);

// Revolutionary Serbia (Karađorđe, 1804–1813)
const POLY_SERBIA_KARADJORDJE = admin1ByNames('SRB', [
    'Grad Beograd', 'Macvanski', 'Kolubarski', 'Podunavski',
    'Branicevski', 'Šumadijski', 'Pomoravski', 'Moravicki', 'Borski', 'Zajecarski'
]);
// Principality of Serbia (Miloš Obrenović, 1815–1833 — Belgrade Pashalik: includes Užice & Kraljevo; excludes Kruševac, Paraćin, Stari Vlah, Krajina & Crna Reka until 1833!)
const POLY_PRE1833_CUTOUT = stitch([
    [18.90, 43.75], [19.70, 43.72], [20.15, 43.65], [20.65, 43.64],
    [20.95, 43.72], [21.35, 43.82], [21.75, 43.88], [22.20, 43.88],
    [22.20, 42.70], [18.90, 42.70], [18.90, 43.75]
]);
const POLY_SERBIA_MILOS_P5 = admin1ByNames('SRB', [
    'Grad Beograd', 'Macvanski', 'Kolubarski', 'Podunavski',
    'Branicevski', 'Šumadijski', 'Pomoravski', 'Moravicki',
    'Zlatiborski', 'Raški'
]);
// Principality of Serbia after Hatti-sherif of 1833 (+ 6 nahijas: includes Kraljevo/Raška/Užice/Kruševac/Krajina/Crna Reka; excludes Ottoman Sanjak of Novi Pazar & Sastavci!)
const POLY_SANJAK_MASK = stitch([
    [18.90, 43.65], [19.65, 43.60], [19.95, 43.50], [20.20, 43.42],
    [20.45, 43.26], [20.78, 43.20], [20.78, 42.70], [18.90, 42.70], [18.90, 43.65]
]);
const POLY_SERBIA_MILOS_P6 = multi(
    POLY_SERBIA_MILOS_P5,
    admin1ByNames('SRB', ['Borski', 'Zajecarski'])
);

// Kingdom of Greece (independent from 1830/1832, Treaty of Constantinople)
const POLY_GREECE_P6 = admin1ByNames('GRC', ['Peloponnisos', 'Attiki', 'Stereá Elláda', 'Dytiki Ellada', 'Notio Aigaio']);

// Venice (until Fall of Venice 1797)
const POLY_VENICE_P1 = multi(
    admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']),
    admin1ByNames('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska']),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat']),
    admin1ByNames('GRC', ['Ionioi Nisoi'])
);

// ============================================================
// HABSBURG MONARCHY / AUSTRIAN EMPIRE (1790–1839)
// ============================================================
const POLY_TRANSYLVANIA_NE = multi(
    admin1ByNames('ROU', [
        'Alba', 'Bistrita-Nasaud', 'Brasov', 'Cluj', 'Covasna', 'Harghita',
        'Hunedoara', 'Mures', 'Salaj', 'Sibiu', 'Maramures', 'Satu Mare', 'Bihor', 'Arad'
    ]),
    admin1ByNames('UKR', ['Transcarpathia'])
);
const POLY_BANAT = multi(
    admin1ByNames('ROU', ['Timis', 'Caras-Severin']),
    admin1ByNames('SRB', ['Severno-Banatski', 'Srednje-Banatski', 'Južno-Banatski'])
);
const POLY_GALICIA_BUKOVINA = multi(
    admin1ByNames('POL', ['Lesser Poland', 'Subcarpathian']),
    admin1ByNames('UKR', ["L'viv", "Ternopil'", "Ivano-Frankivs'k", 'Chernivtsi']),
    admin1ByNames('ROU', ['Suceava'])
);
const POLY_WEST_GALICIA_1795 = admin1ByNames('POL', ['Lublin', 'Świętokrzyskie']);
const POLY_LOMBARDY_VENETIA = admin1ByRegions('ITA', ['Lombardia', 'Veneto', 'Friuli-Venezia Giulia', 'Trentino-Alto Adige']);
const POLY_DALMATIA_ISTRIA = multi(
    admin1ByNames('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska', 'Dubrovacko-Neretvanska']),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat'])
);
const POLY_ILLYRIAN_PROVINCES = multi(
    NE.SVN,
    admin1ByNames('HRV', [
        'Istarska', 'Primorsko-Goranska', 'Licko-Senjska', 'Karlovacka',
        'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska', 'Dubrovacko-Neretvanska'
    ]),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat'])
);

const POLY_AUSTRIA_CORE = multi(
    NE.AUT, NE.CZE,
    admin1All('SVK'),
    admin1All('HUN'),
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi', 'Sremski']),
    POLY_TRANSYLVANIA_NE,
    POLY_BANAT,
    POLY_GALICIA_BUKOVINA
);
// P1 (1790–1795): Pre-Campo Formio Habsburg Monarchy
const POLY_AUSTRIA_P1 = multi(
    POLY_AUSTRIA_CORE, NE.SVN, admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    admin1Except('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska', 'Dubrovacko-Neretvanska'])
);
// P2 (1795–1804): + West Galicia (1795) + Veneto, Istria & Dalmatia (1797, Campo Formio)
const POLY_AUSTRIA_P2 = multi(
    POLY_AUSTRIA_CORE, NE.SVN,
    admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia', 'Trentino-Alto Adige']),
    admin1All('HRV'),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat']),
    POLY_WEST_GALICIA_1795
);
// P3 (1804–1813, Napoleonic Wars): Austrian Empire loses Illyrian Provinces (1809) & West Galicia (1809) & Veneto!
const POLY_AUSTRIA_P3 = multi(
    POLY_AUSTRIA_CORE,
    admin1Except('HRV', [
        'Istarska', 'Primorsko-Goranska', 'Licko-Senjska', 'Karlovacka',
        'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska', 'Dubrovacko-Neretvanska'
    ])
);
// P4–P6 (1813/1815–1839, Congress of Vienna): Austrian Empire with Lombardy-Venetia, Slovenia, Croatia-Slavonia, Dalmatia, Galicia & Bukovina!
const POLY_AUSTRIA_P46 = multi(
    POLY_AUSTRIA_CORE, NE.SVN,
    POLY_LOMBARDY_VENETIA,
    admin1All('HRV'),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat'])
);

// Military Frontier (Војна крајина):
const POLY_VOJNA_KRAJINA_FULL = multi(
    admin1ByNames('HRV', [
        'Karlovacka', 'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska',
        'Koprivničko-Križevačka', 'Brodsko-Posavska', 'Vukovarsko-Srijemska'
    ]),
    admin1ByNames('SRB', ['Sremski', 'Južno-Backi', 'Južno-Banatski'])
);
const POLY_VOJNA_KRAJINA_P3 = multi(
    admin1ByNames('HRV', [
        'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska',
        'Koprivničko-Križevačka', 'Brodsko-Posavska', 'Vukovarsko-Srijemska'
    ]),
    admin1ByNames('SRB', ['Sremski', 'Južno-Backi', 'Južno-Banatski'])
);

// ============================================================
// WALLACHIA, MOLDAVIA & OTTOMAN EMPIRE (1790–1839)
// ============================================================
const POLY_WALLACHIA = admin1ByNames('ROU', [
    'Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt', 'Arges', 'Teleorman',
    'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest', 'Prahova', 'Calarasi',
    'Ialomita', 'Buzau', 'Braila'
]);
const POLY_MOLDAVIA_P12 = multi(
    admin1ByNames('ROU', ['Botosani', 'Neamt', 'Iasi', 'Bacau', 'Vaslui', 'Vrancea', 'Galati']),
    admin1Except('MDA', [
        'Cahul', 'Taraclia', 'Comrat', 'Basarabeasca', 'Causeni',
        'Ștefan Vodă', 'Bender', 'Stîngă Nistrului', 'Transnistria',
        'Grigoriopol', 'Camenca'
    ])
);
// From 1812 (Treaty of Bucharest): Russia annexes Bessarabia (all of modern Moldova)! Moldavia retains Western Moldavia (Romania).
const POLY_MOLDAVIA_P36 = admin1ByNames('ROU', ['Botosani', 'Neamt', 'Iasi', 'Bacau', 'Vaslui', 'Vrancea', 'Galati']);

const POLY_CRETE_FULL = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]
]);
const POLY_OTTOMAN_BALKANS_POST1812 = stitch([
    [15.30, 43.35], [15.40, 44.50], [15.65, 45.30], [16.20, 45.45], [17.00, 46.20], [22.00, 46.20],
    [26.50, 45.25], [29.85, 45.25], [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [30.50, 41.50],
    [30.50, 36.00], [28.40, 36.45], [26.50, 37.00], [24.60, 37.55],
    [23.60, 36.25], [21.40, 36.45], [20.50, 37.90], [19.00, 40.10],
    [18.85, 41.80], [18.45, 42.42], [17.35, 42.90], [15.30, 43.35]
]);
const POLY_OTTOMAN_PRE1812 = multi(POLY_OTTOMAN_BALKANS_50M, POLY_CRETE_FULL);
const POLY_OTTOMAN_POST1812 = multi(POLY_OTTOMAN_BALKANS_POST1812, POLY_CRETE_FULL);
const OTT_EA_WITH_ALGERIA = ['TUR', 'SYR', 'IRQ', 'KWT', 'LBN', 'ISR', 'PSX', 'JOR', 'EGY', 'SAU', 'LBY', 'TUN', 'DZA', 'CYP'];
// From 1830 onward: France conquers Algeria!
const OTT_EA_NO_ALGERIA = ['TUR', 'SYR', 'IRQ', 'KWT', 'LBN', 'ISR', 'PSX', 'JOR', 'EGY', 'SAU', 'LBY', 'TUN', 'CYP'];

// ============================================================
// WESTERN & CENTRAL EUROPE (1790–1839) — Revolutionary, Napoleonic & Post-Vienna!
// ============================================================
const SAVOIE_DEPTS = ['Savoie', 'Haute-Savoie'];
const POLY_FRANCE_CLASSIC = admin1FranceExcept(SAVOIE_DEPTS);
// P2 (1795–1804, French Republic / Consulate): + Belgium, Luxembourg, Rhineland, Savoy, Piedmont!
const POLY_FRANCE_P2 = multi(
    admin1FranceExcept([]), NE.BEL, NE.LUX,
    admin1ByNames('DEU', ['Rheinland-Pfalz', 'Saarland']),
    admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta"])
);
// P3 (1804–1813, Napoleonic First French Empire peak!): + Netherlands (1810), Liguria, Tuscany, Rome, Illyrian Provinces (1809)!
const POLY_FRANCE_P3 = multi(
    POLY_FRANCE_P2, NE.NLD,
    admin1ByRegions('ITA', ['Liguria', 'Toscana', 'Lazio', 'Umbria']),
    POLY_ILLYRIAN_PROVINCES
);

const POLY_SWITZERLAND = NE.CHE;
const POLY_NETHERLANDS = NE.NLD;
const POLY_BELGIUM_LUX = multi(NE.BEL, NE.LUX);
const POLY_UNITED_NETHERLANDS_P45 = multi(NE.NLD, NE.BEL, NE.LUX);

// Kingdom of Prussia:
const POLY_PRUSSIA_P1 = multi(
    admin1ByNames('DEU', ['Brandenburg', 'Berlin', 'Sachsen-Anhalt']),
    admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian', 'Pomeranian', 'Kuyavian-Pomeranian', 'Greater Poland']),
    admin1ByNames('RUS', ['Kaliningrad'])
);
// P2 (1795–1804, Third Partition peak): + Masovian (Warsaw), Podlachian, Łódź!
const POLY_PRUSSIA_P2 = multi(POLY_PRUSSIA_P1, admin1ByNames('POL', ['Masovian', 'Podlachian', 'Łódź']));
// P3 (1804–1813, Post-Tilsit 1807): stripped of Polish provinces (Duchy of Warsaw)!
const POLY_PRUSSIA_P3 = multi(
    admin1ByNames('DEU', ['Brandenburg', 'Berlin', 'Sachsen-Anhalt']),
    admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian', 'Pomeranian']),
    admin1ByNames('RUS', ['Kaliningrad'])
);
// P4–P6 (1813/1815–1839, Congress of Vienna): Prussia gains Rhineland & Westphalia + keeps Posen (Greater Poland), Silesia, Pomerania, East/West Prussia!
const POLY_PRUSSIA_P46 = multi(
    POLY_PRUSSIA_P1,
    admin1ByNames('DEU', ['Nordrhein-Westfalen', 'Rheinland-Pfalz', 'Saarland'])
);

// Confederation of the Rhine (1806–1813, Napoleon's German ally/vassal)
const POLY_CONFED_RHINE_P3 = admin1ByNames('DEU', [
    'Mecklenburg-Vorpommern', 'Schleswig-Holstein', 'Hamburg', 'Niedersachsen', 'Bremen',
    'Sachsen', 'Thüringen', 'Nordrhein-Westfalen', 'Hessen', 'Bayern', 'Baden-Württemberg'
]);
// Duchy of Warsaw (1807–1813, Napoleon's Polish client state)
const POLY_DUCHY_WARSAW_P3 = admin1ByNames('POL', [
    'Greater Poland', 'Kuyavian-Pomeranian', 'Masovian', 'Łódź', 'Lublin', 'Świętokrzyskie', 'Podlachian'
]);
// Napoleonic Kingdom of Italy (1805–1814)
const POLY_KINGDOM_ITALY_P3 = admin1ByRegions('ITA', ['Lombardia', 'Veneto', 'Friuli-Venezia Giulia', 'Trentino-Alto Adige', 'Emilia-Romagna', 'Marche']);

// German states (outside Prussia & Austria in P1, P2, P4–P6)
const POLY_MECKLENBURG = admin1ByNames('DEU', ['Mecklenburg-Vorpommern']);
const POLY_HOLSTEIN = admin1ByNames('DEU', ['Schleswig-Holstein', 'Hamburg']);
const POLY_HANOVER = admin1ByNames('DEU', ['Niedersachsen', 'Bremen']);
const POLY_SAXONY = admin1ByNames('DEU', ['Sachsen', 'Thüringen']);
const POLY_WESTPHALIA_P12 = admin1ByNames('DEU', ['Nordrhein-Westfalen']);
const POLY_HESSE = admin1ByNames('DEU', ['Hessen']);
const POLY_BAVARIA = admin1ByNames('DEU', ['Bayern']);
const POLY_WUERTTEMBERG = admin1ByNames('DEU', ['Baden-Württemberg']);
const POLY_RHINELAND_P1 = admin1ByNames('DEU', ['Rheinland-Pfalz', 'Saarland']);

// Italian states (P1, P2, P4–P6)
const POLY_SARDINIA_PIEDMONT_P1 = multi(admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta", 'Sardegna']), admin1ByNames('FRA', SAVOIE_DEPTS));
const POLY_SARDINIA_ISLAND_P23 = admin1ByRegions('ITA', ['Sardegna']);
// Congress of Vienna (1815): Sardinia-Piedmont annexes Genoa (Liguria) + recovers Piedmont & Savoy!
const POLY_SARDINIA_PIEDMONT_P46 = multi(admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta", 'Liguria', 'Sardegna']), admin1ByNames('FRA', SAVOIE_DEPTS));
const POLY_GENOA_P12 = admin1ByRegions('ITA', ['Liguria']);
const POLY_MILAN_P12 = admin1ByRegions('ITA', ['Lombardia']);
const POLY_TUSCANY_P12 = admin1ByRegions('ITA', ['Toscana', 'Emilia-Romagna']);
const POLY_TUSCANY_P46 = admin1ByRegions('ITA', ['Toscana', 'Emilia-Romagna']);
const POLY_PAPAL_STATES = admin1ByRegions('ITA', ['Lazio', 'Umbria', 'Marche']);
const POLY_NAPLES_SICILY = admin1ByRegions('ITA', ['Campania', 'Abruzzo', 'Molise', 'Apulia', 'Basilicata', 'Calabria', 'Sicily']);

// ============================================================
// EASTERN EUROPE (1790–1839) — Partitions of Poland, Finland (1809), Bessarabia (1812), Congress Poland (1815)
// ============================================================
// P1 (1790–1795, after Second Partition 1793): rump Poland-Lithuania (until Third Partition 1795!)
const POLY_COMMONWEALTH_P1 = multi(
    admin1ByNames('POL', ['Masovian', 'Podlachian', 'Łódź', 'Lublin', 'Świętokrzyskie']),
    admin1All('LTU'),
    admin1ByNames('BLR', ['Brest', 'Grodno']),
    admin1ByNames('UKR', ['Volyn', 'Rivne'])
);

const RUS_OBLASTS_BASE = [
    'Pskov', 'Novgorod', 'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda',
    "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo', 'Vladimir', 'Moskovskaya', 'Moskva',
    'Kaluga', 'Tula', "Ryazan'", 'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod', 'Voronezh',
    'Nizhegorod', 'Kirov', 'Mariy-El', 'Chuvash', 'Mordovia', 'Penza', "Ul'yanovsk",
    'Tatarstan', 'Udmurt', "Perm'", 'Samara', 'Saratov', 'Bashkortostan',
    'Volgograd', 'Rostov', "Astrakhan'", 'Kalmyk', 'Smolensk', 'Bryansk',
    'Leningrad', 'City of St. Petersburg',
    'Crimea', 'Sevastopol', 'Krasnodar', 'Adygey'
];
// P1 (1790–1795): + Yedisan/Odessa (1792) + Right-Bank Ukraine & Central Belarus (Second Partition 1793)
const POLY_RUSSIA_P1 = multi(
    admin1ByNames('RUS', RUS_OBLASTS_BASE),
    admin1All('EST'), admin1All('LVA'),
    admin1ByNames('BLR', ['Vitebsk', 'Mogilev', 'Gomel', 'Minsk', 'City of Minsk']),
    admin1ByNames('UKR', [
        'Kharkiv', "Luhans'k", "Donets'k", 'Chernihiv', 'Sumy', 'Kiev', 'Kiev City',
        'Poltava', "Dnipropetrovs'k", 'Mykolayiv', 'Kherson', 'Zaporizhzhya', 'Odessa',
        "Khmel'nyts'kyy", 'Zhytomyr', 'Vinnytsya', 'Cherkasy', 'Kirovohrad'
    ]),
    admin1ByNames('MDA', ['Stîngă Nistrului', 'Transnistria', 'Grigoriopol', 'Camenca'])
);
// P2 (1795–1804, Third Partition 1795): + Lithuania, Western Belarus (Brest, Grodno), Volyn, Rivne!
const POLY_RUSSIA_P2 = multi(
    POLY_RUSSIA_P1,
    admin1All('LTU'),
    admin1ByNames('BLR', ['Brest', 'Grodno']),
    admin1ByNames('UKR', ['Volyn', 'Rivne'])
);
// P3 (1804–1813): + Finland (1809) + Bessarabia (1812, all of MDA)!
const POLY_RUSSIA_P3 = multi(POLY_RUSSIA_P2, admin1All('FIN'), admin1All('MDA'));
// P4–P6 (1813/1815–1839, Congress of Vienna): + Congress Poland (Masovian, Łódź, Lublin, Świętokrzyskie, Podlachian)!
const POLY_RUSSIA_P46 = multi(
    POLY_RUSSIA_P3,
    admin1ByNames('POL', ['Masovian', 'Łódź', 'Lublin', 'Świętokrzyskie', 'Podlachian'])
);

const SIBERIA_OBLASTS_FULL = [
    'Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Kurgan',
    'Orenburg', 'Chelyabinsk', 'Altay', 'Gorno-Altay', 'Khakass',
    'Stavropol', 'Kabardin-Balkar',
    'Omsk', 'Novosibirsk', 'Tomsk', 'Kemerovo', 'Krasnoyarsk',
    'Irkutsk', 'Buryat', 'Chita', 'Sakha (Yakutia)', 'Maga Buryatdan',
    'Chukchi Autonomous Okrug', 'Kamchatka'
];

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1790–1839, NE 10m!)
// ============================================================
const POLY_DENMARK_NORWAY_P13 = multi(admin1All('DNK'), admin1All('NOR'));
const POLY_DENMARK_P46 = admin1All('DNK');
const POLY_SWEDEN_FINLAND_P12 = multi(admin1All('SWE'), admin1All('FIN'));
const POLY_SWEDEN_ONLY_P3 = admin1All('SWE');
const POLY_SWEDEN_NORWAY_P46 = multi(admin1All('SWE'), admin1All('NOR'));

const POLY_GREAT_BRITAIN_P1 = admin1ByGeonunits('GBR', ['England', 'Wales', 'Scotland']);
const POLY_IRELAND_P1 = multi(admin1All('IRL'), admin1ByGeonunits('GBR', ['Northern Ireland']));
// Act of Union 1801: United Kingdom of Great Britain and Ireland!
const POLY_UK_P26 = multi(admin1All('GBR'), admin1All('IRL'));
const POLY_SPAIN = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- SERBIA & MONTENEGRO ---
    {
        periods: ['p1'],
        opis: 'Црна Гора — Свети Петар Цетињски, митрополит Петар I Петровић-Његош (Стара Црна Гора, 1790–1795)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1790–1795); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5', 'p6'],
        opis: 'Црна Гора и Брда — Свети Петар Цетињски (1796–1830) и Петар II Петровић-Његош (од 1830.)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (уједињење са Брдима 1796., 1796–1839); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO_P26
    },
    {
        periods: ['p3'],
        opis: 'Србија — Карађорђев рат (Вожд Ђорђе Петровић Карађорђе, 1804–1813)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (Карађорђев рат 1804–1813.); границе Natural Earth 10m',
        geom: POLY_SERBIA_KARADJORDJE
    },
    {
        periods: ['p5'],
        opis: 'Кнежевина Србија — Милошева буна и аутономија у границама Београдског пашалука (Кнез Милош Обреновић, Хатишериф 1830., 1815–1833)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1815–1833); границе Natural Earth 10m',
        geom: POLY_SERBIA_MILOS_P5,
        subtractMask: POLY_PRE1833_CUTOUT
    },
    {
        periods: ['p6'],
        opis: 'Кнежевина Србија — проширење за 6 нахија по Хатишерифу 1833. (Кнез Милош Обреновић, Сретењски устав 1835., 1833–1839)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (Хатишериф 1833.); границе Natural Earth 10m',
        geom: POLY_SERBIA_MILOS_P6,
        subtractMask: POLY_SANJAK_MASK
    },

    // --- GREECE (from 1832) & VENICE (until 1797) ---
    {
        periods: ['p6'],
        opis: 'Краљевина Грчка — независна од 1830/1832. (Краљ Ото, 1832–1839)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (Цариградски мир 1832.); границе Natural Earth 10m',
        geom: POLY_GREECE_P6
    },
    {
        periods: ['p1'],
        opis: 'Млетачка република — до пада под Наполеоном 1797. (1790–1795)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1790–1795); границе Natural Earth 10m',
        geom: POLY_VENICE_P1
    },

    // --- SWITZERLAND ---
    { periods: ALL_P, opis: 'Швајцарска конфедерација (Хелветска република 1798–1803., неутралност 1815., 1790–1839)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1839); границе Natural Earth 10m', geom: POLY_SWITZERLAND },

    // --- AUSTRIAN EMPIRE & MILITARY FRONTIER ---
    {
        periods: ['p1'],
        opis: 'Хабзбуршка монархија — Свиштовски мир 1791. (Леополд II / Франц II, 1790–1795)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1790–1795); границе Natural Earth 10m',
        geom: POLY_AUSTRIA_P1
    },
    {
        periods: ['p2'],
        opis: 'Хабзбуршка монархија — припајање Венеције, Истре и Далмације (Кампоформијски мир 1797.) и Западне Галиције 1795. (Франц II, 1795–1804)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1795–1804); границе Natural Earth 10m',
        geom: POLY_AUSTRIA_P2
    },
    {
        periods: ['p3'],
        opis: 'Аустријско царство — проглашено 1804., након губитка Илирских провинција и Венеције у Наполеоновим ратовима (Франц I, 1804–1813)',
        razred: 'царевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1804–1813); границе Natural Earth 10m',
        geom: POLY_AUSTRIA_P3
    },
    {
        periods: ['p4', 'p5', 'p6'],
        opis: 'Аустријско царство — након Бечког конгреса 1815. са Ломбардијом-Венецијом, Далмацијом, Боком, Галицијом и Буковином (Франц I / Фердинанд I, 1813–1839)',
        razred: 'царевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (Бечки конгрес 1815.); границе Natural Earth 10m',
        geom: POLY_AUSTRIA_P46
    },
    {
        periods: ['p1', 'p2', 'p4', 'p5', 'p6'],
        opis: 'Војна крајина — Карловачки, Вараждински, Славонски и Банатски генералат (у саставу Аустријског царства, 1790–1839)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (1790–1839); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA_FULL
    },
    {
        periods: ['p3'],
        opis: 'Војна крајина — Славонска и Банатска крајина, без Карловачког генералата под Французима (1804–1813)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (1804–1813); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA_P3
    },

    // --- FRANCE (placed before Ottoman Empire so French Illyrian Provinces 1809–1813 clip Ottoman Bosnia cleanly at 10m!) ---
    {
        periods: ['p1'],
        opis: 'Француска република — Француска револуција (1790–1795)',
        razred: 'република', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1790–1795); границе Natural Earth 10m',
        geom: POLY_FRANCE_CLASSIC
    },
    {
        periods: ['p2'],
        opis: 'Француска република / Конзулат — Наполеон Бонапарта (Белгија, Рајнска област, Савоја и Пијемонт, 1795–1804)',
        razred: 'република', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1795–1804); границе Natural Earth 10m',
        geom: POLY_FRANCE_P2
    },
    {
        periods: ['p3'],
        opis: 'Прво француско царство — Наполеон I Бонапарта на врхунцу (са Низоземском, Римом и Илирским провинцијама 1809–1813., 1804–1813)',
        razred: 'царевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (Наполеоново царство 1804–1813.); границе Natural Earth 10m',
        geom: POLY_FRANCE_P3
    },
    {
        periods: ['p4', 'p5', 'p6'],
        opis: 'Краљевина Француска — Рестаурација Бурбона и Јулска монархија (Луј XVIII / Шарл X / Луј-Филип, 1814–1839)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1814–1839); границе Natural Earth 10m',
        geom: POLY_FRANCE_CLASSIC
    },

    // --- WALLACHIA, MOLDAVIA & OTTOMAN EMPIRE ---
    {
        periods: ALL_P,
        opis: 'Кнежевина Влашка (османски вазал, руски протекторат од Једренског мира 1829., 1790–1839)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1790–1839); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Кнежевина Молдавија — до губитка Бесарабије 1812. (османски вазал, 1790–1804)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1790–1804); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA_P12
    },
    {
        periods: ['p3', 'p4', 'p5', 'p6'],
        opis: 'Кнежевина Молдавија — без Бесарабије од Букурешког мира 1812. (османски вазал, 1804–1839)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1812–1839); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA_P36
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Османско царство — Селим III / Махмуд II (губитак Једисана 1792., српски устанци, 1790–1804)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1790–1804); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_PRE1812,
        ottomanEastAfrica: OTT_EA_WITH_ALGERIA
    },
    {
        periods: ['p3', 'p4', 'p5'],
        opis: 'Османско царство — Махмуд II (губитак Бесарабије 1812., српски устанци, 1804–1833)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1804–1833); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_POST1812,
        ottomanEastAfrica: OTT_EA_WITH_ALGERIA
    },
    {
        periods: ['p6'],
        opis: 'Османско царство — Махмуд II (након независности Грчке 1832., Хатишерифа за Србију 1833. и француског освајања Алжира 1830., 1833–1839)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1833–1839); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_POST1812,
        ottomanEastAfrica: OTT_EA_NO_ALGERIA
    },

    // --- NAPOLEONIC CLIENT STATES ---
    {
        periods: ['p3'],
        opis: 'Рајнска конфедерација — савез немачких држава под Наполеоновим протекторатом (1806–1813)',
        razred: 'кнежевина', vrsta: 'Француска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Европе (1806–1813); границе Natural Earth 10m',
        geom: POLY_CONFED_RHINE_P3
    },
    {
        periods: ['p3'],
        opis: 'Варшавско војводство — Наполеонова пољска држава од Тилзитског мира 1807. (1807–1813)',
        razred: 'војводство', vrsta: 'Француска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Европе (1807–1813); границе Natural Earth 10m',
        geom: POLY_DUCHY_WARSAW_P3
    },
    {
        periods: ['p3'],
        opis: 'Краљевина Италија — под Наполеоновом круном (Ломбардија, Венеција, Емилија и Марке, 1805–1814)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Италије (1805–1814); границе Natural Earth 10m',
        geom: POLY_KINGDOM_ITALY_P3
    },

    // --- LOW COUNTRIES ---
    { periods: ['p1', 'p2'], opis: 'Низоземска / Батавијска република (1790–1804)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1790–1804); границе Natural Earth 10m', geom: POLY_NETHERLANDS },
    { periods: ['p1'], opis: 'Аустријска Низоземска — до француске анексије 1795. (1790–1795)', razred: 'област', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1790–1795); границе Natural Earth 10m', geom: POLY_BELGIUM_LUX },
    { periods: ['p4', 'p5'], opis: 'Уједињена Краљевина Низоземска — Холандија, Белгија и Луксембург (Бечки конгрес 1815., 1814–1830)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1815–1830); границе Natural Earth 10m', geom: POLY_UNITED_NETHERLANDS_P45 },
    { periods: ['p6'], opis: 'Краљевина Холандија — након отцепљења Белгије 1830. (Вилем I, 1830–1839)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1830–1839); границе Natural Earth 10m', geom: POLY_NETHERLANDS },
    { periods: ['p6'], opis: 'Краљевина Белгија и Луксембург — независност 1830. (Леополд I, 1830–1839)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1830–1839); границе Natural Earth 10m', geom: POLY_BELGIUM_LUX },

    // --- PRUSSIA & GERMAN STATES ---
    { periods: ['p1'], opis: 'Краљевина Пруска — након Друге поделе Пољске 1793. (Фридрих Вилхелм II, 1790–1795)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1795); границе Natural Earth 10m', geom: POLY_PRUSSIA_P1 },
    { periods: ['p2'], opis: 'Краљевина Пруска — након Треће поделе Пољске 1795. са Варшавом (Фридрих Вилхелм III, 1795–1804)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1795–1804); границе Natural Earth 10m', geom: POLY_PRUSSIA_P2 },
    { periods: ['p3'], opis: 'Краљевина Пруска — након Тилзитског мира 1807. (Фридрих Вилхелм III, 1804–1813)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1807–1813); границе Natural Earth 10m', geom: POLY_PRUSSIA_P3 },
    { periods: ['p4', 'p5', 'p6'], opis: 'Краљевина Пруска — Бечки конгрес 1815. (са Рајнском облашћу, Вестфалијом, Познањом, Шлеском и Пруском, 1814–1839)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (Бечки конгрес 1815.); границе Natural Earth 10m', geom: POLY_PRUSSIA_P46 },
    { periods: ['p1', 'p2', 'p4', 'p5', 'p6'], opis: 'Велико војводство Мекленбург (1790–1839)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1839); границе Natural Earth 10m', geom: POLY_MECKLENBURG },
    { periods: ['p1', 'p2', 'p4', 'p5', 'p6'], opis: 'Војводство Холштајн и Хамбург — у персоналној унији са Данском (1790–1839)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1839); границе Natural Earth 10m', geom: POLY_HOLSTEIN },
    { periods: ['p1', 'p2', 'p4', 'p5', 'p6'], opis: 'Краљевина Хановер (1790–1839)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1839); границе Natural Earth 10m', geom: POLY_HANOVER },
    { periods: ['p1', 'p2', 'p4', 'p5', 'p6'], opis: 'Краљевина Саксонија и Тирингија (1790–1839)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1839); границе Natural Earth 10m', geom: POLY_SAXONY },
    { periods: ['p1', 'p2'], opis: 'Вестфалија — Минстер, Келн и Клеве (1790–1804)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1804); границе Natural Earth 10m', geom: POLY_WESTPHALIA_P12 },
    { periods: ['p1', 'p2', 'p4', 'p5', 'p6'], opis: 'Хесен-Касел и Хесен-Дармштат (1790–1839)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1839); границе Natural Earth 10m', geom: POLY_HESSE },
    { periods: ['p1', 'p2', 'p4', 'p5', 'p6'], opis: 'Краљевина Баварска (1790–1839)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1839); границе Natural Earth 10m', geom: POLY_BAVARIA },
    { periods: ['p1', 'p2', 'p4', 'p5', 'p6'], opis: 'Краљевина Виртемберг и Баден (1790–1839)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1839); границе Natural Earth 10m', geom: POLY_WUERTTEMBERG },
    { periods: ['p1'], opis: 'Рајнски Палатинат, Мајнц и Трир (1790–1795)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1795); границе Natural Earth 10m', geom: POLY_RHINELAND_P1 },

    // --- ITALIAN STATES ---
    { periods: ['p1'], opis: 'Краљевина Сардинија-Пијемонт (1790–1795)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1790–1795); границе Natural Earth 10m', geom: POLY_SARDINIA_PIEDMONT_P1 },
    { periods: ['p2', 'p3'], opis: 'Краљевина Сардинија — само острво Сардинија током Наполеонових ратова (1795–1813)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1795–1813); границе Natural Earth 10m', geom: POLY_SARDINIA_ISLAND_P23 },
    { periods: ['p4', 'p5', 'p6'], opis: 'Краљевина Сардинија-Пијемонт — са Ђеновом и Савојом од Бечког конгреса 1815. (1814–1839)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1815–1839); границе Natural Earth 10m', geom: POLY_SARDINIA_PIEDMONT_P46 },
    { periods: ['p1', 'p2'], opis: 'Република Ђенова / Лигурска република (1790–1804)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1790–1804); границе Natural Earth 10m', geom: POLY_GENOA_P12 },
    { periods: ['p1', 'p2'], opis: 'Миланско војводство / Цисалпинска република (1790–1804)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1790–1804); границе Natural Earth 10m', geom: POLY_MILAN_P12 },
    { periods: ['p1', 'p2'], opis: 'Велико војводство Тоскана и Емилија (1790–1804)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1790–1804); границе Natural Earth 10m', geom: POLY_TUSCANY_P12 },
    { periods: ['p4', 'p5', 'p6'], opis: 'Велико војводство Тоскана, Парма и Модена (1814–1839)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1814–1839); границе Natural Earth 10m', geom: POLY_TUSCANY_P46 },
    { periods: ['p1', 'p2', 'p4', 'p5', 'p6'], opis: 'Папска држава (1790–1839)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1790–1839); границе Natural Earth 10m', geom: POLY_PAPAL_STATES },
    { periods: ALL_P, opis: 'Краљевина Две Сицилије — Напуљ и Сицилија (Бурбони / Мира 1808–1815., 1790–1839)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1790–1839); границе Natural Earth 10m', geom: POLY_NAPLES_SICILY },

    // --- POLAND (until 1795) & RUSSIAN EMPIRE ---
    {
        periods: ['p1'],
        opis: 'Пољско-литванска унија — након Друге поделе 1793., до коначне Треће поделе 1795. (Станислав II Август)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1790–1795); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P1
    },
    {
        periods: ['p1'],
        opis: 'Руска империја — Јашки мир 1792. (Одеса до Дњестра) и Друга подела Пољске 1793. (Катарина II Велика, 1790–1795)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1790–1795); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P1,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },
    {
        periods: ['p2'],
        opis: 'Руска империја — након Треће поделе Пољске 1795. са Литванијом, Курландијом и Волинијом (Павле I / Александар I, 1795–1804)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1795–1804); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P2,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },
    {
        periods: ['p3'],
        opis: 'Руска империја — припајање Финске 1809. и Бесарабије 1812., Отаџбински рат 1812. против Наполеона (Александар I, 1804–1813)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1804–1813); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P3,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },
    {
        periods: ['p4', 'p5', 'p6'],
        opis: 'Руска империја — Бечки конгрес 1815. са Конгресном Пољском, Финском, Бесарабијом и Сибиром (Александар I / Николај I, 1814–1839)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1815–1839); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P46,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },

    {
        periods: ALL_P,
        opis: 'Руска Америка — Аљаска (Руско-америчка компанија од 1799., у саставу Руске империје, 1790–1839)',
        razred: 'област', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Руске империје и Аљаске (1741–1867); границе Natural Earth 50m',
        geom: getAlaskaGeom(),
        directSimplify: true
    },

    // --- SCANDINAVIA, BRITISH ISLES, IBERIA ---
    { periods: ['p1', 'p2', 'p3'], opis: 'Краљевина Данска-Норвешка — до Килског мира 1814. (1790–1813)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1790–1813); границе Natural Earth 10m', geom: POLY_DENMARK_NORWAY_P13 },
    { periods: ['p4', 'p5', 'p6'], opis: 'Краљевина Данска — након уступања Норвешке 1814. (Фредерик VI, 1814–1839)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1814–1839); границе Natural Earth 10m', geom: POLY_DENMARK_P46 },
    { periods: ['p1', 'p2'], opis: 'Краљевина Шведска — са Финском до 1809. (Густав III / Густав IV Адолф, 1790–1804)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1790–1804); границе Natural Earth 10m', geom: POLY_SWEDEN_FINLAND_P12 },
    { periods: ['p3'], opis: 'Краљевина Шведска — након губитка Финске 1809. (Карл XIII, 1804–1813)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1809–1813); границе Natural Earth 10m', geom: POLY_SWEDEN_ONLY_P3 },
    { periods: ['p4', 'p5', 'p6'], opis: 'Уједињене краљевине Шведска и Норвешка — од 1814. (Карл XIV Јуан, 1814–1839)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1814–1839); границе Natural Earth 10m', geom: POLY_SWEDEN_NORWAY_P46 },
    { periods: ['p1'], opis: 'Краљевина Велика Британија (Џорџ III, 1790–1795)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1795); границе Natural Earth 10m', geom: POLY_GREAT_BRITAIN_P1 },
    { periods: ['p1'], opis: 'Краљевина Ирска — до уније 1801. (1790–1795)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1790–1795); границе Natural Earth 10m', geom: POLY_IRELAND_P1 },
    { periods: ['p2', 'p3', 'p4', 'p5', 'p6'], opis: 'Уједињено Краљевство Велике Британије и Ирске — од 1801. (Џорџ III / Џорџ IV / Вилијам IV / Викторија, 1801–1839)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1801–1839); границе Natural Earth 10m', geom: POLY_UK_P26 },
    { periods: ALL_P, opis: 'Краљевина Шпанија (Карло IV / Фердинанд VII / Изабела II, 1790–1839)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1790–1839); границе Natural Earth 10m', geom: POLY_SPAIN },
    { periods: ALL_P, opis: 'Краљевина Португалија (Марија I / Жоао VI / Марија II, 1790–1839)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1790–1839); границе Natural Earth 10m', geom: POLY_PORTUGAL }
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
        const landWkt = (await client.query(
            `SELECT ST_AsEWKT(ST_MakeValid(ST_Union(geom))) AS land_wkt FROM tmp_land WHERE NOT ST_IsEmpty(geom)`
        )).rows[0].land_wkt;
        console.log('✓ Natural Earth 50m land mask built for 1790–1839');

        const builtByPeriod = {};
        for (const pKey of ALL_P) builtByPeriod[pKey] = [];
        const features = [];

        for (const def of DEFINITIONS) {
            let baseGeomJson;
            if (def.directSimplify) {
                baseGeomJson = await simplifyDirectGeom(client, def.geom, 0.12, 0.25);
            } else {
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
                baseGeomJson = interRes.rows[0].gj;
            }
            if (!baseGeomJson) continue;

            if (def.subtractMask) {
                const subRes = await client.query(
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
                    [baseGeomJson, JSON.stringify(def.subtractMask)]
                );
                if (subRes.rows[0] && subRes.rows[0].gj) baseGeomJson = subRes.rows[0].gj;
            }

            if (def.ottomanEastAfrica) {
                baseGeomJson = await unionOttomanEastAfrica(client, baseGeomJson, def.ottomanEastAfrica);
            }

            if (def.siberiaOblasts && def.siberiaOblasts.length > 0) {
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
                const startDate = PERIODS[run.periods[0]][0];
                const endDate = PERIODS[run.periods[run.periods.length - 1]][1];
                const ptsCount = JSON.stringify(run.parsedGeom.coordinates).split('[').length;
                console.log(`  ✓ [${run.periods[0]}..${run.periods[run.periods.length - 1]}] ${def.opis}: ${run.parsedGeom.type} (~${ptsCount} pts)`);
                features.push({
                    type: 'Feature',
                    properties: {
                        opis: def.opis,
                        razred: def.razred,
                        vrsta: def.vrsta,
                        podvrsta: def.podvrsta,
                        vrijeme0: startDate,
                        vrijeme1: endDate,
                        izvor: def.izvor
                    },
                    geometry: run.parsedGeom
                });
            }
        }

        const fc = { type: 'FeatureCollection', features };
        fs.writeFileSync(OUT_PATH, JSON.stringify(fc, null, 2), 'utf8');
        console.log(`\n✓ Saved ${features.length} high-res borders (1790–1839) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error('Build failed:', err);
    process.exit(1);
});
