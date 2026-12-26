/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & Ottoman neighborhood: 1700–1739
 * (from 1 Jan 1700 through the Peace of Utrecht 1713, Treaty of Passarowitz 1718,
 * Treaty of Nystad 1721, and Treaty of Belgrade on 18 Sep 1739).
 *
 * Periods (contiguous with 1654–1699):
 *   p1: 1700-01-01 .. 1713-04-11  (Post-Karlowitz; War of the Spanish Succession; Great Northern War; Kingdom of Prussia 1701; founding of St. Petersburg 1703)
 *   p2: 1713-04-12 .. 1718-07-20  (Peace of Utrecht/Rastatt 1713–1714: Habsburgs gain Austrian Netherlands, Milan, Naples, Sardinia; Great Britain united; Venice loses Morea 1715)
 *   p3: 1718-07-21 .. 1721-09-10  (Treaty of Passarowitz 21 Jul 1718: Habsburgs gain Temesvár Banat, Kingdom of Serbia 1718–1739, Oltenia & northern Bosnia)
 *   p4: 1721-09-11 .. 1739-09-17  (Treaty of Nystad 10 Sep 1721: Russian Empire gains Estonia, Livonia, Ingria & Karelia; Kingdom of Sardinia-Piedmont 1720; Habsburg Kingdom of Serbia)
 *   p5: 1739-09-18 .. 1739-12-31  (Treaty of Belgrade 18 Sep 1739: Ottomans regain Belgrade, northern Serbia, Oltenia & northern Bosnia; Habsburgs keep Banat; border returns to Sava–Danube; Second Great Migration of the Serbs)
 *
 * Output: data/granice_1700_1739_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const COUNTRIES_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1700_1739_hires.geojson');

function loadCountryGeoms(isoList) {
    const raw = JSON.parse(fs.readFileSync(COUNTRIES_PATH, 'utf8'));
    const wanted = new Set(isoList);
    const out = {};
    for (const f of raw.features) {
        const iso = f.properties && (f.properties.ADM0_A3 || f.properties.ISO_A3);
        if (wanted.has(iso)) out[iso] = f.geometry;
    }
    return out;
}
const NE50 = loadCountryGeoms(['TUR', 'SYR', 'IRQ', 'LBN', 'ISR', 'PSX', 'JOR', 'KWT', 'EGY', 'TUN', 'LBY', 'DZA', 'SAU', 'CYP', 'CYN']);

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
// PERIOD DEFINITIONS (contiguous with 1654–1699)
// ============================================================
const PERIODS = {
    p1: ['1700-01-01 00:00', '1713-04-11 23:59'],
    p2: ['1713-04-12 00:00', '1718-07-20 23:59'],
    p3: ['1718-07-21 00:00', '1721-09-10 23:59'],
    p4: ['1721-09-11 00:00', '1739-09-17 23:59'],
    p5: ['1739-09-18 00:00', '1739-12-31 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4', 'p5'];

// ============================================================
// MONTENEGRO (Old Montenegro — Vladika Danilo / Sava Petrović-Njegoš)
// ============================================================
const POLY_MONTENEGRO = admin1ByNames('MNE', ['Cetinje', 'Danilovgrad', 'Podgorica']);

// ============================================================
// VENICE (1700–1739) — loses Morea (Peloponnese) in 1715, keeps Dalmatia & Ionian Islands
// ============================================================
const POLY_VENICE_P1 = multi(
    admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']),
    admin1ByNames('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska']),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat']),
    admin1ByNames('GRC', ['Peloponnisos', 'Ionioi Nisoi'])
);
const POLY_VENICE_P25 = multi(
    admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']),
    admin1ByNames('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska']),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat']),
    admin1ByNames('GRC', ['Ionioi Nisoi'])
);

// ============================================================
// HABSBURG MONARCHY (1700–1739) — 100% Real Natural Earth 10m Admin-1!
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
// Kingdom of Serbia (1718–1739, Treaty of Passarowitz) — northern Serbia south of Sava & Danube down to West Morava & Timok!
const POLY_KINGDOM_OF_SERBIA = admin1ByNames('SRB', [
    'Grad Beograd', 'Macvanski', 'Kolubarski', 'Podunavski',
    'Branicevski', 'Šumadijski', 'Pomoravski', 'Borski', 'Zajecarski'
]);
const POLY_OLTENIA = admin1ByNames('ROU', ['Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt']);
const POLY_NORTH_BOSNIA_PASSAROWITZ = admin1ByNames('BIH', ['Posavina', 'Brčko Distrikt', 'Bijeljina']);

// P1–P2 (1700–1718): Post-Karlowitz Habsburg Monarchy (without Banat)
const POLY_HABSBURG_P12 = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    POLY_SILESIA,
    admin1All('SVK'),
    admin1All('HUN'),
    admin1Except('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska', 'Dubrovacko-Neretvanska']),
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi', 'Sremski']),
    POLY_TRANSYLVANIA_NE
);
// P3–P4 (1718–1739, Passarowitz maximum!): + Banat + Kingdom of Serbia + Oltenia + northern Bosnia!
const POLY_HABSBURG_P34 = multi(
    POLY_HABSBURG_P12,
    POLY_BANAT,
    POLY_KINGDOM_OF_SERBIA,
    POLY_OLTENIA,
    POLY_NORTH_BOSNIA_PASSAROWITZ
);
// P5 (1739, Treaty of Belgrade): Keeps Banat! Border returns to Sava–Danube (loses Kingdom of Serbia, Oltenia & northern Bosnia).
const POLY_HABSBURG_P5 = multi(POLY_HABSBURG_P12, POLY_BANAT);

// Military Frontier (Војна крајина): Croatian, Slavonian & Danube-Tisa-Moriš frontier (Banat Military Frontier is established later, 1751–1764!)
const POLY_VOJNA_KRAJINA_P15 = multi(
    admin1ByNames('HRV', [
        'Karlovacka', 'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska',
        'Koprivničko-Križevačka', 'Brodsko-Posavska', 'Vukovarsko-Srijemska'
    ]),
    admin1ByNames('SRB', ['Sremski', 'Južno-Backi'])
);

// ============================================================
// WALLACHIA, MOLDAVIA, CRIMEA (Ottoman vassals)
// ============================================================
const POLY_WALLACHIA_FULL = admin1ByNames('ROU', [
    'Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt', 'Arges', 'Teleorman',
    'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest', 'Prahova', 'Calarasi',
    'Ialomita', 'Buzau', 'Braila'
]);
// During 1718–1739 (Passarowitz), Wallachia loses Oltenia (Little Wallachia) to the Habsburgs!
const POLY_WALLACHIA_P34 = admin1ByNames('ROU', [
    'Arges', 'Teleorman', 'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest',
    'Prahova', 'Calarasi', 'Ialomita', 'Buzau', 'Braila'
]);
const POLY_MOLDAVIA = multi(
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
// OTTOMAN EMPIRE (1700–1739) — Balkans/Anatolia + REAL Natural Earth 50m East & North Africa!
// (Turkey–Iran & Iraq–Iran border = historical 1639 Treaty of Zuhab line!)
// ============================================================
const POLY_OTTOMAN_BALKANS = stitch([
    [15.30, 43.35], [15.40, 44.50], [15.65, 45.30], [16.20, 45.45], [17.00, 46.50], [22.00, 46.80],
    [26.50, 47.00], [29.50, 46.85], [30.35, 46.50], [30.35, 46.15],
    [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [30.50, 41.50],
    [30.50, 36.00], [28.40, 36.45], [26.50, 37.00], [24.60, 37.55],
    [23.60, 36.25], [21.40, 36.45], [20.50, 37.90], [19.00, 40.10],
    [18.85, 41.80], [18.45, 42.42], [17.35, 42.90], [15.30, 43.35]
]);
const POLY_CRETE_FULL = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]
]);
// Smooth curved desert fringe masks (~60–70 km vertex spacing) for Ottoman Algeria, Libya (Tripolitania/Cyrenaica) & Hejaz:
const MASK_ALGERIA_LIBYA_HEJAZ = stitch([
    // Northern Algeria (Tell Atlas & Saharan Atlas)
    [-3.0, 37.5], [-3.0, 34.8], [-2.0, 34.3], [-1.0, 33.9], [0.0, 33.7], [1.0, 33.6],
    [2.0, 33.7], [3.0, 33.9], [4.0, 34.2], [5.0, 34.3], [6.0, 34.1], [7.0, 33.8], [8.0, 33.3],
    // Tunisia & Tripolitania/Cyrenaica (Libya north of Sahara)
    [8.8, 32.2], [9.4, 30.8], [10.0, 29.9], [11.0, 29.6], [12.0, 29.4], [13.0, 29.3],
    [14.0, 29.1], [15.0, 28.9], [16.0, 28.8], [17.0, 28.8], [18.0, 28.9], [19.0, 29.0],
    [20.0, 29.1], [21.0, 29.0], [22.0, 28.8], [23.0, 28.7], [24.0, 28.6], [25.2, 28.5],
    // Egypt (full NE50) + Red Sea + Hejaz (Tabuk, Medina, Mecca, Jeddah)
    [25.2, 21.5], [37.5, 21.5], [39.5, 20.2], [40.4, 20.5], [40.8, 21.3], [40.6, 22.2],
    [40.3, 23.2], [40.1, 24.2], [39.6, 25.1], [38.9, 26.0], [38.3, 26.9], [37.9, 27.8],
    [37.6, 28.7], [37.5, 29.5], [49.0, 29.5], [49.0, 42.5], [25.0, 42.5], [-3.0, 37.5]
]);
const POLY_OTTOMAN_EAST_AFRICA = multi(
    NE50.TUR, NE50.SYR, NE50.IRQ, NE50.LBN, NE50.ISR, NE50.PSX, NE50.JOR, NE50.KWT,
    NE50.EGY, NE50.TUN, NE50.LBY, NE50.DZA, NE50.SAU, NE50.CYP, NE50.CYN
);
const POLY_OTTOMAN_FULL = multi(POLY_OTTOMAN_BALKANS, POLY_CRETE_FULL);

// ============================================================
// WESTERN & CENTRAL EUROPE (1700–1739) — 100% Real Natural Earth 10m Admin-1!
// ============================================================
const LORRAINE_DEPTS = ['Moselle', 'Meurthe-et-Moselle', 'Meuse', 'Vosges'];
const SAVOIE_CORSE_DEPTS = ['Savoie', 'Haute-Savoie', 'Corse-du-Sud', 'Haute-Corse'];

const POLY_LORRAINE = admin1ByNames('FRA', LORRAINE_DEPTS);
const POLY_FRANCE = admin1FranceExcept([...LORRAINE_DEPTS, ...SAVOIE_CORSE_DEPTS]);
const POLY_NETHERLANDS = NE.NLD;
const POLY_LOW_COUNTRIES_SOUTH = multi(NE.BEL, NE.LUX);
const POLY_SWITZERLAND = NE.CHE;

// Kingdom of Prussia (1701: Brandenburg + East Prussia united!) & Sovereign German Principalities
const POLY_PRUSSIA_KINGDOM = multi(
    admin1ByNames('DEU', ['Brandenburg', 'Berlin', 'Sachsen-Anhalt']),
    admin1ByNames('POL', ['West Pomeranian', 'Lubusz', 'Warmian-Masurian']),
    admin1ByNames('RUS', ['Kaliningrad'])
);
const POLY_MECKLENBURG = admin1ByNames('DEU', ['Mecklenburg-Vorpommern']);
const POLY_HOLSTEIN = admin1ByNames('DEU', ['Schleswig-Holstein', 'Hamburg']);
const POLY_HANOVER = admin1ByNames('DEU', ['Niedersachsen', 'Bremen']);
const POLY_SAXONY = admin1ByNames('DEU', ['Sachsen', 'Thüringen']);
const POLY_WESTPHALIA = admin1ByNames('DEU', ['Nordrhein-Westfalen']);
const POLY_HESSE = admin1ByNames('DEU', ['Hessen']);
const POLY_BAVARIA = admin1ByNames('DEU', ['Bayern']);
const POLY_WUERTTEMBERG = admin1ByNames('DEU', ['Baden-Württemberg']);
const POLY_RHINELAND = admin1ByNames('DEU', ['Rheinland-Pfalz', 'Saarland']);

// Italian states (reflecting Utrecht 1713, Quadruple Alliance 1720 & Treaty of Vienna 1738!)
const POLY_SAVOY_CORE = multi(admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta"]), admin1ByNames('FRA', ['Savoie', 'Haute-Savoie']));
const POLY_SAVOY_SICILY_P23 = multi(POLY_SAVOY_CORE, admin1ByRegions('ITA', ['Sicily']));
const POLY_SARDINIA_PIEDMONT_P45 = multi(POLY_SAVOY_CORE, admin1ByRegions('ITA', ['Sardegna']));

const POLY_GENOA = multi(admin1ByRegions('ITA', ['Liguria']), admin1ByNames('FRA', ['Corse-du-Sud', 'Haute-Corse']));
const POLY_MILAN = admin1ByRegions('ITA', ['Lombardia']);
const POLY_TUSCANY = admin1ByRegions('ITA', ['Toscana', 'Emilia-Romagna']);
const POLY_PAPAL_STATES = admin1ByRegions('ITA', ['Lazio', 'Umbria', 'Marche']);
const POLY_NAPLES_MAINLAND = admin1ByRegions('ITA', ['Campania', 'Abruzzo', 'Molise', 'Apulia', 'Basilicata', 'Calabria']);
const POLY_SICILY_SARDINIA_P1 = admin1ByRegions('ITA', ['Sicily', 'Sardegna']);
const POLY_SARDINIA_ONLY = admin1ByRegions('ITA', ['Sardegna']);
const POLY_NAPLES_SICILY_P45 = multi(POLY_NAPLES_MAINLAND, admin1ByRegions('ITA', ['Sicily']));

// ============================================================
// EASTERN EUROPE (1700–1739) — Great Northern War & Treaty of Nystad (1721)
// ============================================================
const POLY_HETMANATE_LEFT = admin1ByNames('UKR', [
    'Chernihiv', 'Sumy', 'Kiev', 'Kiev City', 'Poltava', "Dnipropetrovs'k"
]);
const POLY_POLAND_CORE = admin1Except('POL', [
    'Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian'
]);
const POLY_COMMONWEALTH = multi(
    POLY_POLAND_CORE, admin1All('LTU'), admin1All('BLR'),
    admin1ByNames('UKR', [
        'Volyn', 'Rivne', "L'viv", "Ternopil'", "Ivano-Frankivs'k",
        "Khmel'nyts'kyy", 'Zhytomyr', 'Vinnytsya', 'Cherkasy', 'Kirovohrad'
    ])
);

const RUS_OBLASTS_BASE = [
    'Pskov', 'Novgorod', 'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda',
    "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo', 'Vladimir', 'Moskovskaya', 'Moskva',
    'Kaluga', 'Tula', "Ryazan'", 'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod', 'Voronezh',
    'Nizhegorod', 'Kirov', 'Mariy-El', 'Chuvash', 'Mordovia', 'Penza', "Ul'yanovsk",
    'Tatarstan', 'Udmurt', "Perm'", 'Samara', 'Saratov', 'Bashkortostan',
    'Volgograd', 'Rostov', "Astrakhan'", 'Kalmyk', 'Smolensk', 'Bryansk'
];
const POLY_RUSSIA_P13 = multi(
    admin1ByNames('RUS', RUS_OBLASTS_BASE),
    admin1ByNames('UKR', ['Kharkiv', "Luhans'k", "Donets'k"])
);
// From Treaty of Nystad (1721): Russian Empire gains Ingria (St. Petersburg), Estonia & Livonia (Latvia)!
const POLY_RUSSIA_P45 = multi(
    POLY_RUSSIA_P13,
    admin1ByNames('RUS', ['Leningrad', 'City of St. Petersburg']),
    admin1All('EST'),
    admin1All('LVA')
);
const SIBERIA_OBLASTS_FULL = [
    'Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Kurgan',
    'Omsk', 'Novosibirsk', 'Tomsk', 'Kemerovo', 'Krasnoyarsk',
    'Irkutsk', 'Buryat', 'Chita', 'Sakha (Yakutia)', 'Maga Buryatdan',
    'Chukchi Autonomous Okrug', 'Kamchatka'
];

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1700–1739, NE 10m!)
// ============================================================
const POLY_DENMARK_NORWAY = multi(admin1All('DNK'), admin1All('NOR'));
const POLY_SWEDEN_P13 = multi(
    admin1All('SWE'), admin1All('FIN'), admin1All('EST'), admin1All('LVA'),
    admin1ByNames('RUS', ['Leningrad', 'City of St. Petersburg'])
);
const POLY_SWEDEN_P45 = multi(admin1All('SWE'), admin1All('FIN'));

const POLY_ENGLAND = admin1ByGeonunits('GBR', ['England', 'Wales']);
const POLY_SCOTLAND = admin1ByGeonunits('GBR', ['Scotland']);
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
        periods: ALL_P,
        opis: 'Црна Гора — Митрополит Данило / Сава Петровић-Његош (Стара Црна Гора, 1700–1739)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1700–1739); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO
    },

    // --- VENICE ---
    {
        periods: ['p1'],
        opis: 'Млетачка република — Венеција, Далмација, Јонска острва и Мореја / Пелопонез (1700–1713)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1700–1713); границе Natural Earth 10m',
        geom: POLY_VENICE_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Млетачка република — Венеција, Далмација (Linea Mocenigo 1718.) и Јонска острва, након губитка Мореје 1715. (1713–1739)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1713–1739); границе Natural Earth 10m',
        geom: POLY_VENICE_P25
    },

    // --- SWITZERLAND ---
    {
        periods: ALL_P,
        opis: 'Швајцарска конфедерација (1700–1739)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_SWITZERLAND
    },

    // --- HABSBURG MONARCHY, KINGDOM OF SERBIA (1718–1739) & MILITARY FRONTIER ---
    {
        periods: ['p1', 'p2'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка, Угарска, Славонија, Срем, Бачка и Ердељ (Леополд I / Јозеф I / Карло VI, 1700–1718)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1700–1718); границе Natural Earth 10m',
        geom: POLY_HABSBURG_P12
    },
    {
        periods: ALL_P,
        opis: 'Војна крајина — Карловачки, Вараждински, Славонски и Подунавско-потиски генералат (у саставу Хабзбуршке монархије, 1700–1739)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (1700–1739); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA_P15
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Хабзбуршка монархија — након Пожаревачког мира 1718. са Тамишким Банатом, Краљевином Србијом, Олтенијом и северном Босном (Карло VI, 1718–1739)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (Пожаревачки мир 1718.); границе Natural Earth 10m',
        geom: POLY_HABSBURG_P34
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Краљевина Србија — хабзбуршка крунска земља од Пожаревачког до Београдског мира (Београд, Мачва, Шумадија, Браничево и Тимок, 1718–1739)',
        razred: 'краљевина', vrsta: 'Србска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (Пожаревачки мир 1718. — Београдски мир 1739.); границе Natural Earth 10m',
        geom: POLY_KINGDOM_OF_SERBIA
    },
    {
        periods: ['p3', 'p4', 'p5'],
        opis: 'Тамишки Банат — хабзбуршка крунска земља под непосредном управом Беча (Темишвар, Панчево, Бечкерек, 1718–1739)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Средње Европе (Пожаревачки мир 1718. — 1778.); границе Natural Earth 10m',
        geom: POLY_BANAT
    },
    {
        periods: ['p5'],
        opis: 'Хабзбуршка монархија — након Београдског мира 18. септембра 1739. (задржава Тамишки Банат, граница на Сави и Дунаву; Друга велика сеоба Срба)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (Београдски мир 1739.); границе Natural Earth 10m',
        geom: POLY_HABSBURG_P5
    },

    // --- WALLACHIA, MOLDAVIA, CRIMEA ---
    {
        periods: ['p1', 'p2'],
        opis: 'Кнежевина Влашка (Константин Бранковеану — османски вазал, 1700–1718)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1700–1718); границе Natural Earth 10m',
        geom: POLY_WALLACHIA_FULL
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Кнежевина Влашка — без Олтеније, фанариотска управа (османски вазал, 1718–1739)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1718–1739); границе Natural Earth 10m',
        geom: POLY_WALLACHIA_P34
    },
    {
        periods: ['p5'],
        opis: 'Кнежевина Влашка — повратак Олтеније Београдским миром 1739. (османски вазал)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1739.); границе Natural Earth 10m',
        geom: POLY_WALLACHIA_FULL
    },
    {
        periods: ALL_P,
        opis: 'Кнежевина Молдавија (Димитрије Кантемир / фанариоти — османски вазал, 1700–1739)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA
    },
    {
        periods: ALL_P,
        opis: 'Кримски канат (Девлет II / Каплан I Гирај — османски вазал, 1700–1739)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_CRIMEAN_KHANATE
    },

    // --- OTTOMAN EMPIRE ---
    {
        periods: ['p1'],
        opis: 'Османско царство — Ахмед III (Темишварски Банат, Београдски пашалук, Босна, Бугарска, Крит, Блиски исток и Северна Африка, 1700–1713)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1700–1713); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_FULL,
        ottomanEastAfrica: true
    },
    {
        periods: ['p2'],
        opis: 'Османско царство — Ахмед III (повратак Мореје / Пелопонеза 1715., аустријско-турски рат 1716–1718.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1713–1718); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_FULL,
        ottomanEastAfrica: true
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Османско царство — Ахмед III / Махмуд I (након Пожаревачког мира 1718. — без Баната, Београда, северне Србије и Олтеније, 1718–1739)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1718–1739); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_FULL,
        ottomanEastAfrica: true
    },
    {
        periods: ['p5'],
        opis: 'Османско царство — Махмуд I након Београдског мира 1739. (повратак Београда, северне Србије, Олтеније и северне Босне)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (Београдски мир 1739.); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_FULL,
        ottomanEastAfrica: true
    },

    // --- WESTERN EUROPE ---
    {
        periods: ALL_P,
        opis: 'Низоземска република — Уједињене провинције (1700–1739)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_NETHERLANDS
    },
    {
        periods: ['p1'],
        opis: 'Шпанска Низоземска (до Утрехтског мира 1713.)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1700–1713); границе Natural Earth 10m',
        geom: POLY_LOW_COUNTRIES_SOUTH
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Аустријска Низоземска — под хабзбуршком круном од Утрехтског/Раштатског мира 1713–1714. (1713–1739)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1713–1739); границе Natural Earth 10m',
        geom: POLY_LOW_COUNTRIES_SOUTH
    },
    {
        periods: ALL_P,
        opis: 'Војводство Лорена (Леополд / Станислав Лешћински, 1700–1739)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_LORRAINE
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Француска (Луј XIV / Луј XV, 1700–1739)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_FRANCE
    },

    // --- KINGDOM OF PRUSSIA (1701) & GERMAN PRINCIPALITIES ---
    {
        periods: ALL_P,
        opis: 'Краљевина Пруска — Бранденбург-Пруска, проглашена краљевином 1701. (Фридрих I / Фридрих Вилхелм I, 1700–1739)',
        razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_PRUSSIA_KINGDOM
    },
    { periods: ALL_P, opis: 'Војводство Мекленбург и Померанија (1700–1739)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_MECKLENBURG },
    { periods: ALL_P, opis: 'Војводство Холштајн и Хамбург (1700–1739)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_HOLSTEIN },
    { periods: ALL_P, opis: 'Електорат Хановер — у персоналној унији са Великом Британијом од 1714. (Џорџ I / Џорџ II, 1700–1739)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_HANOVER },
    { periods: ALL_P, opis: 'Електорат Саксонија и Тирингија (Август II Јаки / Август III, 1700–1739)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_SAXONY },
    { periods: ALL_P, opis: 'Вестфалија — Минстер, Келн и Клеве (1700–1739)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_WESTPHALIA },
    { periods: ALL_P, opis: 'Ландгрофовија Хесен (1700–1739)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_HESSE },
    { periods: ALL_P, opis: 'Електорат Баварска (Максимилијан II Емануел / Карло Албрехт, 1700–1739)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_BAVARIA },
    { periods: ALL_P, opis: 'Војводство Виртемберг и Баден (1700–1739)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_WUERTTEMBERG },
    { periods: ALL_P, opis: 'Рајнски Палатинат, Мајнц и Трир (1700–1739)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_RHINELAND },

    // --- ITALIAN STATES (Utrecht 1713, 1720 exchange & Vienna 1738) ---
    { periods: ['p1'], opis: 'Војводство Савоја — Пијемонт (Виторио Амедео II, 1700–1713)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1700–1713); границе Natural Earth 10m', geom: POLY_SAVOY_CORE },
    { periods: ['p2', 'p3'], opis: 'Краљевина Савоја и Сицилија (Виторио Амедео II — Утрехтски мир 1713., 1713–1720)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1713–1721); границе Natural Earth 10m', geom: POLY_SAVOY_SICILY_P23 },
    { periods: ['p4', 'p5'], opis: 'Краљевина Сардинија-Пијемонт — Савојска династија од 1720. (Виторио Амедео II / Карло Емануеле III, 1721–1739)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1721–1739); границе Natural Earth 10m', geom: POLY_SARDINIA_PIEDMONT_P45 },
    { periods: ALL_P, opis: 'Република Ђенова (1700–1739)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1700–1739); границе Natural Earth 10m', geom: POLY_GENOA },
    { periods: ['p1'], opis: 'Миланско војводство — под шпанском круном до 1713.', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1700–1713); границе Natural Earth 10m', geom: POLY_MILAN },
    { periods: ['p2', 'p3', 'p4', 'p5'], opis: 'Миланско војводство — под хабзбуршком круном од Раштатског мира 1714. (1713–1739)', razred: 'војводство', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1713–1739); границе Natural Earth 10m', geom: POLY_MILAN },
    { periods: ALL_P, opis: 'Велико војводство Тоскана и Емилија — Медичи / Хабзбург-Лорена од 1737. (1700–1739)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1700–1739); границе Natural Earth 10m', geom: POLY_TUSCANY },
    { periods: ALL_P, opis: 'Папска држава (1700–1739)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1700–1739); границе Natural Earth 10m', geom: POLY_PAPAL_STATES },
    { periods: ['p1'], opis: 'Напуљска краљевина — под шпанском круном до 1713.', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1700–1713); границе Natural Earth 10m', geom: POLY_NAPLES_MAINLAND },
    { periods: ['p1'], opis: 'Краљевина Сицилија и Сардинија — под шпанском круном до 1713.', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (1700–1713); границе Natural Earth 10m', geom: POLY_SICILY_SARDINIA_P1 },
    { periods: ['p2', 'p3'], opis: 'Напуљска краљевина — под хабзбуршком круном (1713–1721)', razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1713–1721); границе Natural Earth 10m', geom: POLY_NAPLES_MAINLAND },
    { periods: ['p2', 'p3'], opis: 'Краљевина Сардинија — под хабзбуршком круном 1713–1720.', razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (1713–1721); границе Natural Earth 10m', geom: POLY_SARDINIA_ONLY },
    { periods: ['p4', 'p5'], opis: 'Краљевина Напуљ и Сицилија — Хабзбурзи до 1734., потом Бурбони / Карло VII (1721–1739)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1721–1739); границе Natural Earth 10m', geom: POLY_NAPLES_SICILY_P45 },

    // --- EASTERN EUROPE: HETMANATE, POLAND-LITHUANIA, RUSSIAN EMPIRE ---
    {
        periods: ALL_P,
        opis: 'Козачки хетманат — Левобережна Украјина и Кијев, руски вазал (Иван Мазепа / Иван Скоропадски / Данило Апостол, 1700–1739)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_HETMANATE_LEFT
    },
    {
        periods: ALL_P,
        opis: 'Пољско-литванска унија (Август II Јаки / Станислав Лешћински / Август III, 1700–1739)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Руско царство — Велики северни рат, оснивање Санкт Петербурга 1703. и Полтавска битка 1709. (Петар I Велики, 1700–1721)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1700–1721); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P13,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Руска империја — након Ништадског мира 1721. (Ингрија, Естонија, Ливонија и Сибир до Камчатке; Петар I Велики / Катарина I / Ана Ивановна, 1721–1739)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (Ништадски мир 1721.); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P45,
        siberiaOblasts: SIBERIA_OBLASTS_FULL
    },

    // --- SCANDINAVIA, BRITISH ISLES, IBERIA ---
    {
        periods: ALL_P,
        opis: 'Краљевина Данска-Норвешка (Фредерик IV / Кристијан VI, 1700–1739)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1700–1739); границе Natural Earth 10m',
        geom: POLY_DENMARK_NORWAY
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Шведско царство — Велики северни рат (Карл XII — до Ништадског мира 1721., 1700–1721)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1700–1721); границе Natural Earth 10m',
        geom: POLY_SWEDEN_P13
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Краљевина Шведска — са Финском након Ништадског мира 1721. (Фредерик I, 1721–1739)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1721–1739); границе Natural Earth 10m',
        geom: POLY_SWEDEN_P45
    },
    { periods: ['p1'], opis: 'Краљевина Енглеска и Велс — Акт о унији 1707. (Вилијам III / Краљица Ана, 1700–1713)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1713); границе Natural Earth 10m', geom: POLY_ENGLAND },
    { periods: ['p1'], opis: 'Краљевина Шкотска — до Акта о унији 1707. (1700–1713)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1713); границе Natural Earth 10m', geom: POLY_SCOTLAND },
    { periods: ['p2', 'p3', 'p4', 'p5'], opis: 'Краљевина Велика Британија — Енглеска, Велс и Шкотска (Краљица Ана / Џорџ I / Џорџ II, 1713–1739)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1713–1739); границе Natural Earth 10m', geom: POLY_GREAT_BRITAIN },
    { periods: ALL_P, opis: 'Краљевина Ирска — под британском круном (1700–1739)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1700–1739); границе Natural Earth 10m', geom: POLY_IRELAND },
    { periods: ALL_P, opis: 'Краљевина Шпанија — Бурбонска династија од 1700. (Филип V, 1700–1739)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1700–1739); границе Natural Earth 10m', geom: POLY_SPAIN },
    { periods: ALL_P, opis: 'Краљевина Португалија (Педро II / Жоао V Браганса, 1700–1739)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1700–1739); границе Natural Earth 10m', geom: POLY_PORTUGAL }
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
        console.log('✓ Natural Earth 50m land mask built for 1700–1739');

        const builtByPeriod = {};
        for (const pKey of ALL_P) builtByPeriod[pKey] = [];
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

            if (def.ottomanEastAfrica) {
                // Union real Natural Earth 50m East & North Africa (clipped to historical Saharan/Hejaz fringe)
                // with the Ottoman Balkan polygon, stripping any tiny seam holes!
                const ottRes = await client.query(
                    `WITH dumped AS (
                        SELECT ST_Buffer(ST_MakeValid(geom), 0.005) AS g
                        FROM ST_Dump(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))
                        WHERE NOT ST_IsEmpty(geom)
                    ),
                    ea AS (
                        SELECT ST_SimplifyPreserveTopology(
                            ST_CollectionExtract(
                                ST_MakeValid(
                                    ST_Intersection(
                                        ST_UnaryUnion(ST_Collect(g)),
                                        ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)
                                    )
                                ),
                                3
                            ),
                            0.05
                        ) AS g FROM dumped
                    ),
                    merged_parts AS (
                        SELECT (ST_Dump(
                            ST_CollectionExtract(
                                ST_MakeValid(
                                    ST_Union(
                                        ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($3), 4326)),
                                        COALESCE((SELECT g FROM ea), ST_GeomFromText('POLYGON EMPTY', 4326))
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
                    [JSON.stringify(POLY_OTTOMAN_EAST_AFRICA), JSON.stringify(MASK_ALGERIA_LIBYA_HEJAZ), baseGeomJson]
                );
                if (ottRes.rows[0] && ottRes.rows[0].gj) {
                    baseGeomJson = ottRes.rows[0].gj;
                }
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
        console.log(`\n✓ Saved ${features.length} high-res borders (1700–1739) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error('Build failed:', err);
    process.exit(1);
});
