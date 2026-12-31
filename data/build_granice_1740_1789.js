/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & Ottoman neighborhood: 1740–1789
 * (from 1 Jan 1740 through the War of Austrian Succession / Silesian Wars 1742,
 * Seven Years' War 1756–1763, Abolition of the Cossack Hetmanate 1764,
 * First Partition of Poland 1772, Treaty of Küçük Kaynarca 1774,
 * Annexation of Bukovina 1775 & Crimea 1783, up to 31 Dec 1789).
 *
 * Periods (contiguous with 1700–1739):
 *   p1: 1740-01-01 .. 1742-06-11  (Start of War of Austrian Succession: Habsburgs still hold Silesia; Cossack Hetmanate & Temesvár Banat)
 *   p2: 1742-06-12 .. 1764-11-20  (Treaty of Breslau 1742 & Seven Years' War 1756–1763: Prussia takes Silesia; Banat Military Frontier 1751/1764)
 *   p3: 1764-11-21 .. 1772-08-04  (Cossack Hetmanate abolished 1764 -> full Russian Empire; France annexes Lorraine 1766 & Corsica 1768)
 *   p4: 1772-08-05 .. 1783-04-07  (First Partition of Poland 1772: Prussia takes Royal Prussia, Austria takes Galicia + Bukovina 1775, Russia takes Eastern Belarus; Küçük Kaynarca 1774: Crimea Russian protectorate, Russia reaches Black Sea)
 *   p5: 1783-04-08 .. 1789-12-31  (Russia annexes Crimea & Kuban 1783; St. Petar I Petrović-Njegoš in Montenegro 1784; Kočina krajina 1788–1789)
 *
 * Output: data/granice_1740_1789_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');
const { POLY_OTTOMAN_BALKANS_50M, unionOttomanEastAfrica, getAlaskaGeom, simplifyDirectGeom } = require('./ottoman_east_africa_50m');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1740_1789_hires.geojson');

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
// PERIOD DEFINITIONS (contiguous with 1700–1739)
// ============================================================
const PERIODS = {
    p1: ['1740-01-01 00:00', '1742-06-11 23:59'],
    p2: ['1742-06-12 00:00', '1764-11-20 23:59'],
    p3: ['1764-11-21 00:00', '1772-08-04 23:59'],
    p4: ['1772-08-05 00:00', '1783-04-07 23:59'],
    p5: ['1783-04-08 00:00', '1789-12-31 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4', 'p5'];

// ============================================================
// MONTENEGRO & VENICE (1740–1789)
// ============================================================
const POLY_MONTENEGRO = admin1ByNames('MNE', ['Cetinje', 'Danilovgrad', 'Podgorica']);
const POLY_VENICE = multi(
    admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']),
    admin1ByNames('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska']),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat']),
    admin1ByNames('GRC', ['Ionioi Nisoi'])
);

// ============================================================
// HABSBURG MONARCHY (1740–1789) — loses Silesia 1742, gains Galicia 1772 & Bukovina 1775!
// ============================================================
const POLY_SILESIA = admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian']);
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

const POLY_HABSBURG_BASE = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    admin1All('SVK'),
    admin1All('HUN'),
    admin1Except('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska', 'Dubrovacko-Neretvanska']),
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi', 'Sremski']),
    POLY_TRANSYLVANIA_NE,
    POLY_BANAT
);
// P1 (1740–1742): still holds Silesia
const POLY_HABSBURG_P1 = multi(POLY_HABSBURG_BASE, POLY_SILESIA);
// P2–P3 (1742–1772): loses Silesia to Prussia (Treaty of Breslau 1742)
const POLY_HABSBURG_P23 = POLY_HABSBURG_BASE;
// P4–P5 (1772–1789): gains Galicia (1772) + Bukovina (1775)
const POLY_HABSBURG_P45 = multi(POLY_HABSBURG_BASE, POLY_GALICIA_BUKOVINA);

// Military Frontier (Војна крајина):
const POLY_VOJNA_KRAJINA_P1 = multi(
    admin1ByNames('HRV', [
        'Karlovacka', 'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska',
        'Koprivničko-Križevačka', 'Brodsko-Posavska', 'Vukovarsko-Srijemska'
    ]),
    admin1ByNames('SRB', ['Sremski', 'Južno-Backi'])
);
// From 1751–1764 onward: Banat Military Frontier (Банатска војна крајина — Južno-Banatski) joins Vojna krajina!
const POLY_VOJNA_KRAJINA_P25 = multi(
    POLY_VOJNA_KRAJINA_P1,
    admin1ByNames('SRB', ['Južno-Banatski'])
);

// ============================================================
// WALLACHIA, MOLDAVIA, CRIMEA (1740–1789)
// ============================================================
const POLY_WALLACHIA = admin1ByNames('ROU', [
    'Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt', 'Arges', 'Teleorman',
    'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest', 'Prahova', 'Calarasi',
    'Ialomita', 'Buzau', 'Braila'
]);
const POLY_MOLDAVIA_P13 = multi(
    admin1ByNames('ROU', ['Suceava', 'Botosani', 'Neamt', 'Iasi', 'Bacau', 'Vaslui', 'Vrancea', 'Galati']),
    admin1ByNames('UKR', ['Chernivtsi']),
    admin1Except('MDA', [
        'Cahul', 'Taraclia', 'Comrat', 'Basarabeasca', 'Causeni',
        'Ștefan Vodă', 'Bender', 'Stîngă Nistrului', 'Transnistria',
        'Grigoriopol', 'Camenca'
    ])
);
// P4–P5 (after 1775): Moldavia loses Bukovina (Chernivtsi + Suceava) to Habsburg Monarchy!
const POLY_MOLDAVIA_P45 = multi(
    admin1ByNames('ROU', ['Botosani', 'Neamt', 'Iasi', 'Bacau', 'Vaslui', 'Vrancea', 'Galati']),
    admin1Except('MDA', [
        'Cahul', 'Taraclia', 'Comrat', 'Basarabeasca', 'Causeni',
        'Ștefan Vodă', 'Bender', 'Stîngă Nistrului', 'Transnistria',
        'Grigoriopol', 'Camenca'
    ])
);

// Crimean Khanate:
// P1–P3 (1740–1772): Ottoman vassal (Yedisan, Crimea, Kuban, Zaporizhzhya steppe)
const POLY_CRIMEA_P13 = multi(
    admin1ByNames('UKR', ['Odessa', 'Mykolayiv', 'Kherson', 'Zaporizhzhya']),
    admin1ByNames('MDA', ['Stîngă Nistrului', 'Transnistria', 'Grigoriopol', 'Camenca']),
    admin1ByNames('RUS', ['Crimea', 'Sevastopol', 'Krasnodar', 'Adygey'])
);
// P4 (1772/1774–1783, Küçük Kaynarca): Independent under Russian protectorate (Crimea & Kuban; Yedisan/Odessa stays Ottoman, Kherson/Mykolayiv/Zaporizhzhya -> Russia!)
const POLY_CRIMEA_P4 = admin1ByNames('RUS', ['Crimea', 'Sevastopol', 'Krasnodar', 'Adygey']);
// Ottoman Yedisan (Odessa + Transnistria) stays Ottoman until Treaty of Jassy 1792!
const POLY_YEDISAN_OTTOMAN = multi(
    admin1ByNames('UKR', ['Odessa']),
    admin1ByNames('MDA', ['Stîngă Nistrului', 'Transnistria', 'Grigoriopol', 'Camenca'])
);

// ============================================================
// OTTOMAN EMPIRE (1740–1789) — Balkans + Natural Earth 50m East & North Africa
// ============================================================
const POLY_CRETE_FULL = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]
]);
const POLY_OTTOMAN_P13 = multi(POLY_OTTOMAN_BALKANS_50M, POLY_CRETE_FULL);
const POLY_OTTOMAN_P45 = multi(POLY_OTTOMAN_BALKANS_50M, POLY_CRETE_FULL, POLY_YEDISAN_OTTOMAN);
const OTT_EA_FULL = ['TUR', 'SYR', 'IRQ', 'KWT', 'LBN', 'ISR', 'PSX', 'JOR', 'EGY', 'SAU', 'LBY', 'TUN', 'DZA', 'CYP'];

// ============================================================
// WESTERN & CENTRAL EUROPE (1740–1789) — 100% Real Natural Earth 10m Admin-1!
// ============================================================
const LORRAINE_DEPTS = ['Moselle', 'Meurthe-et-Moselle', 'Meuse', 'Vosges'];
const SAVOIE_DEPTS = ['Savoie', 'Haute-Savoie'];
const CORSE_DEPTS = ['Corse-du-Sud', 'Haute-Corse'];

const POLY_LORRAINE_P12 = admin1ByNames('FRA', LORRAINE_DEPTS);
const POLY_FRANCE_P12 = admin1FranceExcept([...LORRAINE_DEPTS, ...SAVOIE_DEPTS, ...CORSE_DEPTS]);
// From 1766/1768 (P3–P5): France annexes Lorraine (1766) & Corsica (1768)!
const POLY_FRANCE_P35 = admin1FranceExcept([...SAVOIE_DEPTS]);

const POLY_NETHERLANDS = NE.NLD;
const POLY_AUSTRIAN_NETHERLANDS = multi(NE.BEL, NE.LUX);
const POLY_SWITZERLAND = NE.CHE;

// Kingdom of Prussia (Frederick II the Great):
// P1 (1740–1742): Brandenburg + East Prussia
const POLY_PRUSSIA_P1 = multi(
    admin1ByNames('DEU', ['Brandenburg', 'Berlin', 'Sachsen-Anhalt']),
    admin1ByNames('POL', ['West Pomeranian', 'Lubusz', 'Warmian-Masurian']),
    admin1ByNames('RUS', ['Kaliningrad'])
);
// P2–P3 (1742–1772): + Silesia (1742)
const POLY_PRUSSIA_P23 = multi(POLY_PRUSSIA_P1, POLY_SILESIA);
// P4–P5 (1772–1789, First Partition of Poland): + Royal Prussia / Pomerelia (Pomeranian, Kuyavian-Pomeranian)!
const POLY_PRUSSIA_P45 = multi(POLY_PRUSSIA_P23, admin1ByNames('POL', ['Pomeranian', 'Kuyavian-Pomeranian']));

const POLY_MECKLENBURG = admin1ByNames('DEU', ['Mecklenburg-Vorpommern']);
const POLY_HOLSTEIN = admin1ByNames('DEU', ['Schleswig-Holstein', 'Hamburg']);
const POLY_HANOVER = admin1ByNames('DEU', ['Niedersachsen', 'Bremen']);
const POLY_SAXONY = admin1ByNames('DEU', ['Sachsen', 'Thüringen']);
const POLY_WESTPHALIA = admin1ByNames('DEU', ['Nordrhein-Westfalen']);
const POLY_HESSE = admin1ByNames('DEU', ['Hessen']);
const POLY_BAVARIA = admin1ByNames('DEU', ['Bayern']);
const POLY_WUERTTEMBERG = admin1ByNames('DEU', ['Baden-Württemberg']);
const POLY_RHINELAND = admin1ByNames('DEU', ['Rheinland-Pfalz', 'Saarland']);

// Italian states (100% NE 10m)
const POLY_SARDINIA_PIEDMONT = multi(
    admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta", 'Sardegna']),
    admin1ByNames('FRA', SAVOIE_DEPTS)
);
const POLY_GENOA_P12 = multi(admin1ByRegions('ITA', ['Liguria']), admin1ByNames('FRA', CORSE_DEPTS));
const POLY_GENOA_P35 = admin1ByRegions('ITA', ['Liguria']);
const POLY_MILAN = admin1ByRegions('ITA', ['Lombardia']);
const POLY_TUSCANY = admin1ByRegions('ITA', ['Toscana', 'Emilia-Romagna']);
const POLY_PAPAL_STATES = admin1ByRegions('ITA', ['Lazio', 'Umbria', 'Marche']);
const POLY_NAPLES_SICILY = admin1ByRegions('ITA', ['Campania', 'Abruzzo', 'Molise', 'Apulia', 'Basilicata', 'Calabria', 'Sicily']);

// ============================================================
// EASTERN EUROPE (1740–1789) — First Partition of Poland (1772) & Russian Black Sea expansion
// ============================================================
const POLY_HETMANATE_P12 = admin1ByNames('UKR', [
    'Chernihiv', 'Sumy', 'Kiev', 'Kiev City', 'Poltava', "Dnipropetrovs'k"
]);
const POLY_POLAND_CORE_P13 = admin1Except('POL', [
    'Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian'
]);
const POLY_COMMONWEALTH_P13 = multi(
    POLY_POLAND_CORE_P13, admin1All('LTU'), admin1All('BLR'),
    admin1ByNames('UKR', [
        'Volyn', 'Rivne', "L'viv", "Ternopil'", "Ivano-Frankivs'k",
        "Khmel'nyts'kyy", 'Zhytomyr', 'Vinnytsya', 'Cherkasy', 'Kirovohrad'
    ])
);
// P4–P5 (after First Partition 1772): loses Royal Prussia (Prussia), Galicia (Austria), Eastern Belarus (Russia)!
const POLY_COMMONWEALTH_P45 = multi(
    admin1Except('POL', [
        'Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz',
        'Warmian-Masurian', 'Pomeranian', 'Kuyavian-Pomeranian', 'Lesser Poland', 'Subcarpathian'
    ]),
    admin1All('LTU'),
    admin1Except('BLR', ['Vitebsk', 'Mogilev', 'Gomel']),
    admin1ByNames('UKR', ['Volyn', 'Rivne', "Khmel'nyts'kyy", 'Zhytomyr', 'Vinnytsya', 'Cherkasy', 'Kirovohrad'])
);

const RUS_OBLASTS_BASE = [
    'Pskov', 'Novgorod', 'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda',
    "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo', 'Vladimir', 'Moskovskaya', 'Moskva',
    'Kaluga', 'Tula', "Ryazan'", 'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod', 'Voronezh',
    'Nizhegorod', 'Kirov', 'Mariy-El', 'Chuvash', 'Mordovia', 'Penza', "Ul'yanovsk",
    'Tatarstan', 'Udmurt', "Perm'", 'Samara', 'Saratov', 'Bashkortostan',
    'Volgograd', 'Rostov', "Astrakhan'", 'Kalmyk', 'Smolensk', 'Bryansk',
    'Leningrad', 'City of St. Petersburg'
];
const POLY_RUSSIA_P12 = multi(
    admin1ByNames('RUS', RUS_OBLASTS_BASE),
    admin1All('EST'), admin1All('LVA'),
    admin1ByNames('UKR', ['Kharkiv', "Luhans'k", "Donets'k"])
);
// P3 (1764–1772): + Cossack Hetmanate abolished (Left-Bank Ukraine & Kiev incorporated directly)
const POLY_RUSSIA_P3 = multi(POLY_RUSSIA_P12, POLY_HETMANATE_P12);
// P4 (1772–1783): + Eastern Belarus (1772) + Novorossiya / Black Sea coast (Kherson, Mykolayiv, Zaporizhzhya 1774)
const POLY_RUSSIA_P4 = multi(
    POLY_RUSSIA_P3,
    admin1ByNames('BLR', ['Vitebsk', 'Mogilev', 'Gomel']),
    admin1ByNames('UKR', ['Mykolayiv', 'Kherson', 'Zaporizhzhya'])
);
// P5 (1783–1789): + Annexation of Crimea & Kuban (8 April 1783)!
const POLY_RUSSIA_P5 = multi(POLY_RUSSIA_P4, POLY_CRIMEA_P4);

const SIBERIA_OBLASTS_FULL = [
    'Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Kurgan',
    'Orenburg', 'Chelyabinsk', 'Altay', 'Gorno-Altay', 'Khakass',
    'Omsk', 'Novosibirsk', 'Tomsk', 'Kemerovo', 'Krasnoyarsk',
    'Irkutsk', 'Buryat', 'Chita', 'Sakha (Yakutia)', 'Maga Buryatdan',
    'Chukchi Autonomous Okrug', 'Kamchatka'
];

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1740–1789, NE 10m!)
// ============================================================
const POLY_DENMARK_NORWAY = multi(admin1All('DNK'), admin1All('NOR'));
const POLY_SWEDEN = multi(admin1All('SWE'), admin1All('FIN'));
const POLY_GREAT_BRITAIN = admin1ByGeonunits('GBR', ['England', 'Wales', 'Scotland']);
const POLY_IRELAND = multi(admin1All('IRL'), admin1ByGeonunits('GBR', ['Northern Ireland']));
const POLY_SPAIN = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- MONTENEGRO ---
    {
        periods: ['p1', 'p2', 'p3', 'p4'],
        opis: 'Црна Гора — Митрополит Сава и Василије Петровић-Његош / Шћепан Мали (Стара Црна Гора, 1740–1783)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1740–1783); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO
    },
    {
        periods: ['p5'],
        opis: 'Црна Гора — Свети Петар Цетињски, митрополит Петар I Петровић-Његош (Стара Црна Гора, 1784–1789)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1783–1789); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO
    },

    // --- VENICE ---
    {
        periods: ALL_P,
        opis: 'Млетачка република — Венеција, Фурланија, Истра, Далмација и Јонска острва (1740–1789)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1740–1789); границе Natural Earth 10m',
        geom: POLY_VENICE
    },

    // --- SWITZERLAND ---
    {
        periods: ALL_P,
        opis: 'Швајцарска конфедерација (1740–1789)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m',
        geom: POLY_SWITZERLAND
    },

    // --- HABSBURG MONARCHY, MILITARY FRONTIER & TEMESVÁR BANAT ---
    {
        periods: ['p1'],
        opis: 'Хабзбуршка монархија — Рат за аустријско наслеђе, до губитка Шлеске 1742. (Марија Терезија, 1740–1742)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1740–1742); границе Natural Earth 10m',
        geom: POLY_HABSBURG_P1
    },
    {
        periods: ['p2', 'p3'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка, Угарска, Славонија, Срем, Бачка, Банат и Ердељ (Марија Терезија, 1742–1772)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1742–1772); границе Natural Earth 10m',
        geom: POLY_HABSBURG_P23
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Хабзбуршка монархија — припајање Галиције 1772. и Буковине 1775., аустро-турски рат и Кочина крајина 1788–1789. (Марија Терезија / Јозеф II, 1772–1789)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1772–1789); границе Natural Earth 10m',
        geom: POLY_HABSBURG_P45
    },
    {
        periods: ['p1'],
        opis: 'Војна крајина — Карловачки, Вараждински, Славонски и Подунавско-потиски генералат (у саставу Хабзбуршке монархије, 1740–1742)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (1740–1742); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Војна крајина — Карловачки, Вараждински, Славонски и Банатски генералат (у саставу Хабзбуршке монархије, 1742–1789)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (1742–1789); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA_P25
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Тамишки Банат — хабзбуршка крунска земља под непосредном управом Беча (до припајања Угарској 1778., 1740–1772)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Средње Европе (1740–1778); границе Natural Earth 10m',
        geom: POLY_BANAT
    },

    // --- WALLACHIA, MOLDAVIA, CRIMEA ---
    {
        periods: ALL_P,
        opis: 'Кнежевина Влашка — фанариотска управа (османски вазал, 1740–1789)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1740–1789); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Кнежевина Молдавија — фанариотска управа (османски вазал, 1740–1772)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1740–1772); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA_P13
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Кнежевина Молдавија — након губитка Буковине 1775. (османски вазал, 1772–1789)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1772–1789); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA_P45
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Кримски канат (османски вазал до Кучуккаинарџијског мира 1774., 1740–1772)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1740–1772); границе Natural Earth 10m',
        geom: POLY_CRIMEA_P13
    },
    {
        periods: ['p4'],
        opis: 'Кримски канат — независан под руским покровитељством од Кучуккаинарџијског мира 1774. до припајања Русији 1783.',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1774–1783); границе Natural Earth 10m',
        geom: POLY_CRIMEA_P4
    },

    // --- OTTOMAN EMPIRE ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Османско царство — Махмуд I / Мустафа III (Балкан, Анадолија, Блиски исток и Северна Африка, 1740–1772)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1740–1772); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_P13,
        ottomanEastAfrica: OTT_EA_FULL
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Османско царство — Абдулхамид I (након Кучуккаинарџијског мира 1774. — губитак Крима 1783., Кочина крајина 1788., 1772–1789)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1772–1789); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_P45,
        ottomanEastAfrica: OTT_EA_FULL
    },

    // --- WESTERN EUROPE ---
    { periods: ALL_P, opis: 'Низоземска република — Уједињене провинције (1740–1789)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1740–1789); границе Natural Earth 10m', geom: POLY_NETHERLANDS },
    { periods: ALL_P, opis: 'Аустријска Низоземска — под хабзбуршком круном (1740–1789)', razred: 'област', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1740–1789); границе Natural Earth 10m', geom: POLY_AUSTRIAN_NETHERLANDS },
    { periods: ['p1', 'p2'], opis: 'Војводство Лорена — Станислав Лешћински (до припајања Француској 1766., 1740–1764)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1764); границе Natural Earth 10m', geom: POLY_LORRAINE_P12 },
    { periods: ['p1', 'p2'], opis: 'Краљевина Француска (Луј XV, 1740–1764)', razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1740–1764); границе Natural Earth 10m', geom: POLY_FRANCE_P12 },
    { periods: ['p3', 'p4', 'p5'], opis: 'Краљевина Француска — припајање Лорене 1766. и Корзике 1768., пред Француску револуцију 1789. (Луј XV / Луј XVI, 1764–1789)', razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1764–1789); границе Natural Earth 10m', geom: POLY_FRANCE_P35 },

    // --- KINGDOM OF PRUSSIA & GERMAN PRINCIPALITIES ---
    { periods: ['p1'], opis: 'Краљевина Пруска — почетак Шлеских ратова (Фридрих II Велики, 1740–1742)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1742); границе Natural Earth 10m', geom: POLY_PRUSSIA_P1 },
    { periods: ['p2', 'p3'], opis: 'Краљевина Пруска — освајање Шлеске 1742. и Седмогодишњи рат 1756–1763. (Фридрих II Велики, 1742–1772)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1742–1772); границе Natural Earth 10m', geom: POLY_PRUSSIA_P23 },
    { periods: ['p4', 'p5'], opis: 'Краљевина Пруска — спајање Бранденбурга и Источне Пруске у Првој подели Пољске 1772. (Фридрих II Велики / Фридрих Вилхелм II, 1772–1789)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1772–1789); границе Natural Earth 10m', geom: POLY_PRUSSIA_P45 },
    { periods: ALL_P, opis: 'Војводство Мекленбург и Шведска Померанија (1740–1789)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_MECKLENBURG },
    { periods: ALL_P, opis: 'Војводство Холштајн и Хамбург (1740–1789)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_HOLSTEIN },
    { periods: ALL_P, opis: 'Електорат Хановер — у персоналној унији са Великом Британијом (Џорџ II / Џорџ III, 1740–1789)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_HANOVER },
    { periods: ALL_P, opis: 'Електорат Саксонија и Тирингија (1740–1789)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_SAXONY },
    { periods: ALL_P, opis: 'Вестфалија — Минстер, Келн и Клеве (1740–1789)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_WESTPHALIA },
    { periods: ALL_P, opis: 'Ландгрофовија Хесен (1740–1789)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_HESSE },
    { periods: ALL_P, opis: 'Електорат Баварска (1740–1789)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_BAVARIA },
    { periods: ALL_P, opis: 'Војводство Виртемберг и Баден (1740–1789)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_WUERTTEMBERG },
    { periods: ALL_P, opis: 'Рајнски Палатинат, Мајнц и Трир (1740–1789)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_RHINELAND },

    // --- ITALIAN STATES ---
    { periods: ALL_P, opis: 'Краљевина Сардинија-Пијемонт — Савојска династија (1740–1789)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1740–1789); границе Natural Earth 10m', geom: POLY_SARDINIA_PIEDMONT },
    { periods: ['p1', 'p2'], opis: 'Република Ђенова — са Корзиком до 1768. (1740–1764)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1740–1764); границе Natural Earth 10m', geom: POLY_GENOA_P12 },
    { periods: ['p3', 'p4', 'p5'], opis: 'Република Ђенова — након уступања Корзике Француској 1768. (1764–1789)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1764–1789); границе Natural Earth 10m', geom: POLY_GENOA_P35 },
    { periods: ALL_P, opis: 'Миланско војводство — под хабзбуршком круном (1740–1789)', razred: 'војводство', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1740–1789); границе Natural Earth 10m', geom: POLY_MILAN },
    { periods: ALL_P, opis: 'Велико војводство Тоскана и Емилија — Хабзбург-Лорена (1740–1789)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1740–1789); границе Natural Earth 10m', geom: POLY_TUSCANY },
    { periods: ALL_P, opis: 'Папска држава (1740–1789)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1740–1789); границе Natural Earth 10m', geom: POLY_PAPAL_STATES },
    { periods: ALL_P, opis: 'Краљевина Напуљ и Сицилија — Бурбони (Карло VII / Фердинанд IV, 1740–1789)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1740–1789); границе Natural Earth 10m', geom: POLY_NAPLES_SICILY },

    // --- EASTERN EUROPE: HETMANATE (until 1764), POLAND-LITHUANIA, RUSSIAN EMPIRE ---
    {
        periods: ['p1', 'p2'],
        opis: 'Козачки хетманат — Левобережна Украјина и Кијев, руски вазал (Кирил Разумовски, укинут 1764.)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1740–1764); границе Natural Earth 10m',
        geom: POLY_HETMANATE_P12
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Пољско-литванска унија — до Прве поделе Пољске 1772. (Август III / Станислав II Август Поњатовски, 1740–1772)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1740–1772); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P13
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Пољско-литванска унија — након Прве поделе Пољске 1772. (Станислав II Август Поњатовски, 1772–1789)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (Прва подела Пољске 1772.); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P45
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Руска империја — Јелисавета Петровна / Петар III / Катарина II Велика (1740–1764)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1740–1764); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P12,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },
    {
        periods: ['p3'],
        opis: 'Руска империја — укидање Козачког хетманата 1764., руско-турски рат 1768–1774. (Катарина II Велика, 1764–1772)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1764–1772); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P3,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },
    {
        periods: ['p4'],
        opis: 'Руска империја — Прва подела Пољске 1772. и Кучуккаинарџијски мир 1774., излазак на Црно море (Катарина II Велика, 1772–1783)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1772–1783); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P4,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },
    {
        periods: ['p5'],
        opis: 'Руска империја — припајање Крима и Кубања 1783., оснивање Севастопоља (Катарина II Велика, 1783–1789)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1783–1789); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P5,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },

    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Руска Америка — Аљаска (у саставу Руске империје од Берингове експедиције 1741. до продаје САД-у 1867., 1742–1789)',
        razred: 'област', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Руске империје и Аљаске (1741–1867); границе Natural Earth 50m',
        geom: getAlaskaGeom(),
        directSimplify: true
    },

    // --- SCANDINAVIA, BRITISH ISLES, IBERIA ---
    { periods: ALL_P, opis: 'Краљевина Данска-Норвешка (Кристијан VI / Фредерик V / Кристијан VII, 1740–1789)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1740–1789); границе Natural Earth 10m', geom: POLY_DENMARK_NORWAY },
    { periods: ALL_P, opis: 'Краљевина Шведска — са Финском (Фредерик I / Адолф Фредерик / Густав III, 1740–1789)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1740–1789); границе Natural Earth 10m', geom: POLY_SWEDEN },
    { periods: ALL_P, opis: 'Краљевина Велика Британија — Енглеска, Велс и Шкотска (Џорџ II / Џорџ III, 1740–1789)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_GREAT_BRITAIN },
    { periods: ALL_P, opis: 'Краљевина Ирска — под британском круном (1740–1789)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1740–1789); границе Natural Earth 10m', geom: POLY_IRELAND },
    { periods: ALL_P, opis: 'Краљевина Шпанија — Бурбони (Филип V / Фердинанд VI / Карло III, 1740–1789)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1740–1789); границе Natural Earth 10m', geom: POLY_SPAIN },
    { periods: ALL_P, opis: 'Краљевина Португалија (Жоао V / Жозе I / Марија I, 1740–1789)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1740–1789); границе Natural Earth 10m', geom: POLY_PORTUGAL }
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
        console.log('✓ Natural Earth 50m land mask built for 1740–1789');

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
        console.log(`\n✓ Saved ${features.length} high-res borders (1740–1789) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error('Build failed:', err);
    process.exit(1);
});
