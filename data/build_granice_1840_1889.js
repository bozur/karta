/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & Ottoman neighborhood: 1840–1889
 * (from 1 Jan 1840 through Revolutions of 1848 & Serbian Vojvodina 1848–1860,
 * Unification of Romania 1859, Unification of Italy 1861/1866/1870,
 * Austro-Hungarian Compromise 1867, Unification of Germany 1871,
 * and the Congress of Berlin 1878 — full independence of Serbia, Montenegro & Romania,
 * Austro-Hungarian occupation of Bosnia & Herzegovina, and Principality of Bulgaria).
 *
 * Periods (contiguous with 1790–1839):
 *   p1: 1840-01-01 .. 1848-05-12  (Pre-1848 Europe; Principality of Serbia 1833 borders; Njegoš's Montenegro; Wallachia & Moldavia separate)
 *   p2: 1848-05-13 .. 1861-03-16  (May Assembly 1848 — Voivodeship of Serbia and Banat of Temeschwar 1849–1860; Crimean War 1853–1856; Battle of Grahovac 1858; Union of Wallachia & Moldavia 1859)
 *   p3: 1861-03-17 .. 1866-08-22  (Kingdom of Italy 1861 without Venetia & Rome; France gains Savoy; Russia gains Amur/Primorye 1860; Greece gains Ionian Islands 1864)
 *   p4: 1866-08-23 .. 1871-01-17  (North German Confederation 1866; Austro-Hungarian Compromise 1867; Italy gains Venetia 1866; Turkish garrisons leave Serbia 1867)
 *   p5: 1871-01-18 .. 1878-07-12  (German Empire 1871 with Alsace-Lorraine; Rome capital of Italy 1870; Herzegovina Uprising 1875 & Serbian-Turkish Wars 1876–1878)
 *   p6: 1878-07-13 .. 1889-12-31  (Congress of Berlin 1878: Independent Kingdom of Serbia + 4 southern districts, Independent Montenegro doubled in size, Independent Kingdom of Romania + Dobruja, Principality of Bulgaria, Austro-Hungarian occupation of Bosnia & Herzegovina, Greece gains Thessaly 1881)
 *
 * Output: data/granice_1840_1889_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');
const { POLY_OTTOMAN_BALKANS_50M, unionOttomanEastAfrica, getCyprusGeom, getAlaskaGeom, simplifyDirectGeom } = require('./ottoman_east_africa_50m');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1840_1889_hires.geojson');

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
// PERIOD DEFINITIONS (contiguous with 1790–1839)
// ============================================================
const PERIODS = {
    p1: ['1840-01-01 00:00', '1848-05-12 23:59'],
    p2: ['1848-05-13 00:00', '1861-03-16 23:59'],
    p3: ['1861-03-17 00:00', '1866-08-22 23:59'],
    p4: ['1866-08-23 00:00', '1871-01-17 23:59'],
    p5: ['1871-01-18 00:00', '1878-07-12 23:59'],
    p6: ['1878-07-13 00:00', '1889-12-31 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];

// ============================================================
// SERBIA, MONTENEGRO, GREECE, ROMANIA, BULGARIA (1840–1889)
// ============================================================
// Montenegro:
const POLY_MONTENEGRO_P1 = admin1ByNames('MNE', ['Cetinje', 'Danilovgrad', 'Podgorica', 'Kolašin', 'Andrijevica']);
const POLY_MONTENEGRO_P25 = admin1ByNames('MNE', ['Cetinje', 'Danilovgrad', 'Podgorica', 'Kolašin', 'Andrijevica', 'Šavnik']);
// Congress of Berlin 1878 (+ Ulcinj 1880): Montenegro doubles in size!
const POLY_MONTENEGRO_P6 = admin1ByNames('MNE', [
    'Cetinje', 'Danilovgrad', 'Podgorica', 'Kolašin', 'Andrijevica',
    'Nikšic', 'Šavnik', 'Žabljak', 'Plužine', 'Bar', 'Ulcinj'
]);

// Serbia (1833 borders: includes Kraljevo/Raška/Užice/Ivanjica; excludes Ottoman Sanjak of Novi Pazar — Priboj, Prijepolje, Nova Varoš, Sjenica, Novi Pazar, Tutin!)
const POLY_SANJAK_MASK = stitch([
    [18.90, 43.65], [19.65, 43.60], [19.95, 43.50], [20.20, 43.42],
    [20.45, 43.26], [20.78, 43.20], [20.78, 42.70], [18.90, 42.70], [18.90, 43.65]
]);
const POLY_SERBIA_1833 = admin1ByNames('SRB', [
    'Grad Beograd', 'Macvanski', 'Kolubarski', 'Podunavski',
    'Branicevski', 'Šumadijski', 'Pomoravski', 'Moravicki',
    'Borski', 'Zajecarski', 'Zlatiborski', 'Raški'
]);
// Congress of Berlin 1878: + 4 southern districts (Niš, Pirot, Toplica, Vranje)!
const POLY_SERBIA_1878 = multi(
    POLY_SERBIA_1833,
    admin1ByNames('SRB', ['Nišavski', 'Pirotski', 'Toplicki', 'Jablanicki', 'Pcinjski'])
);

// Greece:
const POLY_GREECE_P13 = admin1ByNames('GRC', ['Peloponnisos', 'Attiki', 'Stereá Elláda', 'Dytiki Ellada', 'Notio Aigaio']);
// + Ionian Islands (1864)
const POLY_GREECE_P45 = multi(POLY_GREECE_P13, admin1ByNames('GRC', ['Ionioi Nisoi']));
// + Thessaly (1881)
const POLY_GREECE_P6 = multi(POLY_GREECE_P45, admin1ByNames('GRC', ['Thessalia']));

// Wallachia, Moldavia -> Romania (1859) -> Independent Kingdom of Romania + Dobruja (1878):
const POLY_WALLACHIA = admin1ByNames('ROU', [
    'Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt', 'Arges', 'Teleorman',
    'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest', 'Prahova', 'Calarasi',
    'Ialomita', 'Buzau', 'Braila'
]);
const POLY_MOLDAVIA_WEST = admin1ByNames('ROU', ['Botosani', 'Neamt', 'Iasi', 'Bacau', 'Vaslui', 'Vrancea', 'Galati']);
const POLY_ROMANIA_P25 = multi(POLY_WALLACHIA, POLY_MOLDAVIA_WEST);
const POLY_ROMANIA_P6 = multi(POLY_ROMANIA_P25, admin1ByNames('ROU', ['Constanta', 'Tulcea']));

// Principality of Bulgaria (1878, + Eastern Rumelia 1885; Pirin/Smolyan/Kardzhali stay Ottoman until 1912!)
const POLY_BULGARIA_P6 = admin1Except('BGR', ['Blagoevgrad', 'Smolyan', 'Kardzhali']);

// ============================================================
// AUSTRIAN EMPIRE / AUSTRO-HUNGARY (1840–1889)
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
const POLY_VOJVODINA_1848 = multi(
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi', 'Sremski']),
    POLY_BANAT
);
const POLY_VOJNA_KRAJINA = multi(
    admin1ByNames('HRV', [
        'Karlovacka', 'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska',
        'Koprivničko-Križevačka', 'Brodsko-Posavska', 'Vukovarsko-Srijemska'
    ]),
    admin1ByNames('SRB', ['Sremski', 'Južno-Backi', 'Južno-Banatski'])
);
const POLY_BOSNIA_HERZEGOVINA = admin1All('BIH');

const POLY_AUSTRIA_BASE = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    admin1All('SVK'),
    admin1All('HUN'),
    admin1All('HRV'),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat']),
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi', 'Sremski']),
    POLY_TRANSYLVANIA_NE,
    POLY_BANAT,
    POLY_GALICIA_BUKOVINA
);
// P1–P2 (1840–1861): with Lombardy-Venetia (Lombardy lost 1859, shown from P3)
const POLY_AUSTRIA_P12 = multi(POLY_AUSTRIA_BASE, admin1ByRegions('ITA', ['Lombardia', 'Veneto', 'Friuli-Venezia Giulia']));
// P3 (1861–1866): without Lombardy, still holds Venetia
const POLY_AUSTRIA_P3 = multi(POLY_AUSTRIA_BASE, admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']));
// P4–P5 (1866–1878, Austro-Hungary): without Venetia
const POLY_AUSTRIA_P45 = POLY_AUSTRIA_BASE;
// P6 (1878–1889, Congress of Berlin): + Austro-Hungarian occupation of Bosnia & Herzegovina!
const POLY_AUSTRIA_P6 = multi(POLY_AUSTRIA_BASE, POLY_BOSNIA_HERZEGOVINA);

// ============================================================
// OTTOMAN EMPIRE (1840–1889) — Post-1812 Balkans (strictly south of Danube delta, never in Bessarabia!) + NE 50m East & Africa
// ============================================================
const POLY_OTTOMAN_BALKANS_POST1812 = stitch([
    [15.30, 43.35], [15.40, 44.50], [15.65, 45.30], [16.20, 45.45], [17.00, 46.20], [22.00, 46.20],
    [26.50, 45.25], [29.85, 45.25], [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [30.50, 41.50],
    [30.50, 36.00], [28.40, 36.45], [26.50, 37.00], [24.60, 37.55],
    [23.60, 36.25], [21.40, 36.45], [20.50, 37.90], [19.00, 40.10],
    [18.85, 41.80], [18.45, 42.42], [17.35, 42.90], [15.30, 43.35]
]);
const POLY_CRETE_FULL = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]
]);
const POLY_OTTOMAN_BASE_NE = multi(POLY_OTTOMAN_BALKANS_POST1812, POLY_CRETE_FULL);
// Without Algeria (French from 1830), with Cyprus (Ottoman until 1878!):
const OTT_EA_P15 = ['TUR', 'SYR', 'IRQ', 'KWT', 'LBN', 'ISR', 'PSX', 'JOR', 'EGY', 'SAU', 'LBY', 'TUN', 'CYP'];
// From 1878/1881 (P6): Britain takes Cyprus (1878) & France takes Tunisia (1881)!
const OTT_EA_P6 = ['TUR', 'SYR', 'IRQ', 'KWT', 'LBN', 'ISR', 'PSX', 'JOR', 'EGY', 'SAU', 'LBY'];
const POLY_CYPRUS_BRITISH_P6 = getCyprusGeom();

// ============================================================
// WESTERN & CENTRAL EUROPE (1840–1889) — Italian & German Unifications!
// ============================================================
const SAVOIE_DEPTS = ['Savoie', 'Haute-Savoie'];
const ALSACE_LORRAINE_1871 = ['Bas-Rhin', 'Haut-Rhin', 'Moselle'];

const POLY_FRANCE_P12 = admin1FranceExcept(SAVOIE_DEPTS);
// P3–P4 (1861–1871): France gains Savoy (1860)!
const POLY_FRANCE_P34 = admin1FranceExcept([]);
// P5–P6 (1871–1889): France loses Alsace-Lorraine to German Empire (Treaty of Frankfurt 1871)!
const POLY_FRANCE_P56 = admin1FranceExcept(ALSACE_LORRAINE_1871);

const POLY_SWITZERLAND = NE.CHE;
const POLY_NETHERLANDS = NE.NLD;
const POLY_BELGIUM_LUX = multi(NE.BEL, NE.LUX);

// Prussia -> North German Confederation (1866) -> German Empire (1871)!
const POLY_PRUSSIA_EAST_POL = multi(
    admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian', 'Pomeranian', 'Kuyavian-Pomeranian', 'Greater Poland']),
    admin1ByNames('RUS', ['Kaliningrad'])
);
const POLY_PRUSSIA_P13 = multi(
    admin1ByNames('DEU', ['Brandenburg', 'Berlin', 'Sachsen-Anhalt', 'Nordrhein-Westfalen', 'Rheinland-Pfalz', 'Saarland']),
    POLY_PRUSSIA_EAST_POL
);
// North German Confederation (1866–1871): all of Germany EXCEPT Bavaria & Württemberg-Baden!
const POLY_NORTH_GERMAN_P4 = multi(
    admin1Except('DEU', ['Bayern', 'Baden-Württemberg']),
    POLY_PRUSSIA_EAST_POL
);
// German Empire (1871–1889): ALL of Germany + Alsace-Lorraine + Prussian East!
const POLY_GERMAN_EMPIRE_P56 = multi(
    admin1All('DEU'),
    admin1ByNames('FRA', ALSACE_LORRAINE_1871),
    POLY_PRUSSIA_EAST_POL
);

const POLY_MECKLENBURG = admin1ByNames('DEU', ['Mecklenburg-Vorpommern']);
const POLY_HOLSTEIN = admin1ByNames('DEU', ['Schleswig-Holstein', 'Hamburg']);
const POLY_HANOVER = admin1ByNames('DEU', ['Niedersachsen', 'Bremen']);
const POLY_SAXONY = admin1ByNames('DEU', ['Sachsen', 'Thüringen']);
const POLY_HESSE = admin1ByNames('DEU', ['Hessen']);
const POLY_BAVARIA = admin1ByNames('DEU', ['Bayern']);
const POLY_WUERTTEMBERG = admin1ByNames('DEU', ['Baden-Württemberg']);

// Italian states -> Kingdom of Italy (1861, + Venetia 1866, + Rome 1870)!
const POLY_SARDINIA_PIEDMONT_P12 = multi(admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta", 'Liguria', 'Sardegna']), admin1ByNames('FRA', SAVOIE_DEPTS));
const POLY_TUSCANY_P12 = admin1ByRegions('ITA', ['Toscana', 'Emilia-Romagna']);
const POLY_PAPAL_P12 = admin1ByRegions('ITA', ['Lazio', 'Umbria', 'Marche']);
const POLY_PAPAL_P34 = admin1ByRegions('ITA', ['Lazio']);
const POLY_TWO_SICILIES_P12 = admin1ByRegions('ITA', ['Campania', 'Abruzzo', 'Molise', 'Apulia', 'Basilicata', 'Calabria', 'Sicily']);

const POLY_ITALY_P3 = admin1ByRegions('ITA', [
    'Piemonte', "Valle d'Aosta", 'Liguria', 'Lombardia', 'Emilia-Romagna', 'Toscana',
    'Umbria', 'Marche', 'Abruzzo', 'Molise', 'Campania', 'Apulia', 'Basilicata', 'Calabria', 'Sicily', 'Sardegna'
]);
const POLY_ITALY_P4 = multi(POLY_ITALY_P3, admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']));
const POLY_ITALY_P56 = multi(POLY_ITALY_P4, admin1ByRegions('ITA', ['Lazio']));

// ============================================================
// RUSSIAN EMPIRE (1840–1889) — + Amur/Primorye/Sakhalin (1858–1860)!
// ============================================================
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
const POLY_RUSSIA_EU = multi(
    admin1ByNames('RUS', RUS_OBLASTS_BASE),
    admin1All('EST'), admin1All('LVA'), admin1All('LTU'), admin1All('FIN'),
    admin1All('BLR'), admin1All('MDA'),
    admin1ByNames('POL', ['Masovian', 'Łódź', 'Lublin', 'Świętokrzyskie', 'Podlachian']),
    admin1ByNames('UKR', [
        'Kharkiv', "Luhans'k", "Donets'k", 'Chernihiv', 'Sumy', 'Kiev', 'Kiev City',
        'Poltava', "Dnipropetrovs'k", 'Mykolayiv', 'Kherson', 'Zaporizhzhya', 'Odessa',
        "Khmel'nyts'kyy", 'Zhytomyr', 'Vinnytsya', 'Cherkasy', 'Kirovohrad', 'Volyn', 'Rivne'
    ])
);
const SIBERIA_P12 = [
    'Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Kurgan',
    'Omsk', 'Novosibirsk', 'Tomsk', 'Kemerovo', 'Krasnoyarsk',
    'Irkutsk', 'Buryat', 'Chita', 'Sakha (Yakutia)', 'Maga Buryatdan',
    'Chukchi Autonomous Okrug', 'Kamchatka'
];
// From 1858–1860 (Treaties of Aigun & Peking): + Amur, Khabarovsk, Primorye (Vladivostok), Sakhalin!
const SIBERIA_P36 = [...SIBERIA_P12, 'Amur', 'Yevrey', 'Khabarovsk', "Primor'ye", 'Sakhalin'];

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1840–1889, NE 10m!)
// ============================================================
const POLY_DENMARK = admin1All('DNK');
const POLY_SWEDEN_NORWAY = multi(admin1All('SWE'), admin1All('NOR'));
const POLY_UK = multi(admin1All('GBR'), admin1All('IRL'));
const POLY_SPAIN = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- SERBIA & MONTENEGRO ---
    {
        periods: ['p1'],
        opis: 'Црна Гора и Брда — Петар II Петровић-Његош (1840–1848)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1840–1848); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Кнежевина Црна Гора — Кнез Данило (од 1852., битка на Граховцу 1858.) и Кнез Никола I Петровић (1848–1878)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1848–1878); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO_P25
    },
    {
        periods: ['p6'],
        opis: 'Кнежевина Црна Гора — међународно признање независности на Берлинском конгресу 1878. (Никшић, Бар, Улцињ, Подгорица; Кнез Никола I, 1878–1889)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (Берлински конгрес 1878.); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO_P6
    },
    {
        periods: ['p1', 'p2', 'p3', 'p4', 'p5'],
        opis: 'Кнежевина Србија — кнез Михаило / Александар Карађорђевић / кнез Милан Обреновић (турске посаде одлазе 1867., 1840–1878)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1840–1878); границе Natural Earth 10m',
        geom: POLY_SERBIA_1833,
        subtractMask: POLY_SANJAK_MASK
    },
    {
        periods: ['p6'],
        opis: 'Краљевина Србија — независност на Берлинском конгресу 1878. (+ Ниш, Пирот, Топлица, Врање; краљевина од 1882., Краљ Милан Обреновић, 1878–1889)',
        razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (Берлински конгрес 1878.); границе Natural Earth 10m',
        geom: POLY_SERBIA_1878,
        subtractMask: POLY_SANJAK_MASK
    },

    // --- GREECE ---
    { periods: ['p1', 'p2', 'p3'], opis: 'Краљевина Грчка (Краљ Ото Вителсбах / Георгиос I Гликсбург, 1840–1866)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1840–1866); границе Natural Earth 10m', geom: POLY_GREECE_P13 },
    { periods: ['p4', 'p5'], opis: 'Краљевина Грчка — са Јонским острвима од 1864. (Краљ Георгиос I Гликсбург, 1866–1878)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1866–1878); границе Natural Earth 10m', geom: POLY_GREECE_P45 },
    { periods: ['p6'], opis: 'Краљевина Грчка — припајање Тесалије 1881. (Краљ Георгиос I Гликсбург, 1878–1889)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1878–1889); границе Natural Earth 10m', geom: POLY_GREECE_P6 },

    // --- SWITZERLAND ---
    { periods: ALL_P, opis: 'Швајцарска конфедерација (1840–1889)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1889); границе Natural Earth 10m', geom: POLY_SWITZERLAND },

    // --- AUSTRIAN EMPIRE / AUSTRO-HUNGARY, VOJVODINA 1848–1860, VOJNA KRAJINA & BIH 1878 ---
    {
        periods: ['p1', 'p2'],
        opis: 'Аустријско царство — Револуција 1848., Ломбардија-Венеција, Угарска, Галиција и Далмација (Фердинанд I / Франц Јозеф I, 1840–1861)',
        razred: 'царевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1840–1861); границе Natural Earth 10m',
        geom: POLY_AUSTRIA_P12
    },
    {
        periods: ['p2'],
        opis: 'Војводство Србија и Тамишки Банат — Српска Војводина проглашена на Мајској скупштини 1848. (у саставу Аустријског царства, 1848–1860)',
        razred: 'војводство', vrsta: 'Србска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Средње Европе (Мајска скупштина 1848. — 1860.); границе Natural Earth 10m',
        geom: POLY_VOJVODINA_1848
    },
    {
        periods: ['p3'],
        opis: 'Аустријско царство — након губитка Ломбардије 1859., са Венецијом до 1866. (Франц Јозеф I, 1861–1866)',
        razred: 'царевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1861–1866); границе Natural Earth 10m',
        geom: POLY_AUSTRIA_P3
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Аустро-Угарска монархија — Аустро-угарска нагодба 1867., након губитка Венеције 1866. (Франц Јозеф I, 1866–1878)',
        razred: 'царевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1866–1878); границе Natural Earth 10m',
        geom: POLY_AUSTRIA_P45
    },
    {
        periods: ['p6'],
        opis: 'Аустро-Угарска монархија — окупација Босне и Херцеговине 1878. и развојачење Војне крајине 1881. (Франц Јозеф I, 1878–1889)',
        razred: 'царевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (Берлински конгрес 1878.); границе Natural Earth 10m',
        geom: POLY_AUSTRIA_P6
    },
    {
        periods: ['p1', 'p2', 'p3', 'p4', 'p5'],
        opis: 'Војна крајина — Карловачки, Вараждински, Славонски и Банатски генералат (до развојачења 1873–1881., у саставу Аустрије / Аустро-Угарске)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (1840–1878); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA
    },
    {
        periods: ['p6'],
        opis: 'Босна и Херцеговина — аустроугарска окупациона управа од Берлинског конгреса 1878. (у саставу Аустро-Угарске, 1878–1889)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (Берлински конгрес 1878.); границе Natural Earth 10m',
        geom: POLY_BOSNIA_HERZEGOVINA
    },

    // --- WALLACHIA/MOLDAVIA -> ROMANIA, BULGARIA & OTTOMAN EMPIRE ---
    { periods: ['p1'], opis: 'Кнежевина Влашка (османски вазал, 1840–1848)', razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална', izvor: 'Историјски атлас Балкана (1840–1848); границе Natural Earth 10m', geom: POLY_WALLACHIA },
    { periods: ['p1'], opis: 'Кнежевина Молдавија (османски вазал, 1840–1848)', razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална', izvor: 'Историјски атлас Балкана (1840–1848); границе Natural Earth 10m', geom: POLY_MOLDAVIA_WEST },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Уједињене кнежевине Влашка и Молдавија — Румунија (Александар Јоан Куза 1859. / Карол I — османски вазал до 1878.)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1859–1878); границе Natural Earth 10m',
        geom: POLY_ROMANIA_P25
    },
    {
        periods: ['p6'],
        opis: 'Краљевина Румунија — независност 1878. и припајање Добруџе (Краљ Карол I од 1881., 1878–1889)',
        razred: 'краљевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (Берлински конгрес 1878.); границе Natural Earth 10m',
        geom: POLY_ROMANIA_P6
    },
    {
        periods: ['p6'],
        opis: 'Кнежевина Бугарска — Берлински конгрес 1878. и уједињење са Источном Румелијом 1885. (османски вазал, 1878–1889)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1878–1889); границе Natural Earth 10m',
        geom: POLY_BULGARIA_P6
    },
    {
        periods: ['p1', 'p2', 'p3', 'p4', 'p5'],
        opis: 'Османско царство — Абдулмеџид I / Абдулазиз (Танзимат, Кримски рат, до Берлинског конгреса 1878.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1840–1878); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_BASE_NE,
        ottomanEastAfrica: OTT_EA_P15
    },
    {
        periods: ['p6'],
        opis: 'Османско царство — Абдулхамид II (након Берлинског конгреса 1878.: Стара Србија, Македонија, Албанија, Епир, Тракија, Крит, Анадолија, Блиски исток и Либија)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1878–1889); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_BASE_NE,
        ottomanEastAfrica: OTT_EA_P6
    },

    // --- FRANCE & LOW COUNTRIES ---
    { periods: ['p1', 'p2'], opis: 'Француска — Јулска монархија / Друга република / Друго царство (Наполеон III, 1840–1861)', razred: 'царевина', vrsta: 'Француска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1840–1861); границе Natural Earth 10m', geom: POLY_FRANCE_P12 },
    { periods: ['p3', 'p4'], opis: 'Друго француско царство — припајање Савоје и Нице 1860. (Наполеон III, 1861–1871)', razred: 'царевина', vrsta: 'Француска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1861–1871); границе Natural Earth 10m', geom: POLY_FRANCE_P34 },
    { periods: ['p5', 'p6'], opis: 'Француска Трећа република — након губитка Алзаса и Лорене 1871. (1871–1889)', razred: 'република', vrsta: 'Француска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1871–1889); границе Natural Earth 10m', geom: POLY_FRANCE_P56 },
    { periods: ALL_P, opis: 'Краљевина Холандија (1840–1889)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1840–1889); границе Natural Earth 10m', geom: POLY_NETHERLANDS },
    { periods: ALL_P, opis: 'Краљевина Белгија и Луксембург (1840–1889)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1840–1889); границе Natural Earth 10m', geom: POLY_BELGIUM_LUX },

    // --- PRUSSIA -> NORTH GERMAN CONFEDERATION (1866) -> GERMAN EMPIRE (1871) ---
    { periods: ['p1', 'p2', 'p3'], opis: 'Краљевина Пруска (Фридрих Вилхелм IV / Вилхелм I, 1840–1866)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1866); границе Natural Earth 10m', geom: POLY_PRUSSIA_P13 },
    { periods: ['p4'], opis: 'Севернонемачки савез — Пруска и северна Немачка након рата 1866. (Ото фон Бизмарк, 1866–1871)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1866–1871); границе Natural Earth 10m', geom: POLY_NORTH_GERMAN_P4 },
    { periods: ['p5', 'p6'], opis: 'Немачко царство — уједињење Немачке 18. јануара 1871. са Алзасом и Лореном (Цар Вилхелм I / Бизмарк, 1871–1889)', razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1871–1889); границе Natural Earth 10m', geom: POLY_GERMAN_EMPIRE_P56 },
    { periods: ['p1', 'p2', 'p3'], opis: 'Велико војводство Мекленбург (1840–1866)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1866); границе Natural Earth 10m', geom: POLY_MECKLENBURG },
    { periods: ['p1', 'p2', 'p3'], opis: 'Шлезвиг-Холштајн и Хамбург (1840–1866)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1866); границе Natural Earth 10m', geom: POLY_HOLSTEIN },
    { periods: ['p1', 'p2', 'p3'], opis: 'Краљевина Хановер (до пруске анексије 1866., 1840–1866)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1866); границе Natural Earth 10m', geom: POLY_HANOVER },
    { periods: ['p1', 'p2', 'p3'], opis: 'Краљевина Саксонија и Тирингија (1840–1866)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1866); границе Natural Earth 10m', geom: POLY_SAXONY },
    { periods: ['p1', 'p2', 'p3'], opis: 'Хесен-Касел и Хесен-Дармштат (1840–1866)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1866); границе Natural Earth 10m', geom: POLY_HESSE },
    { periods: ['p1', 'p2', 'p3', 'p4'], opis: 'Краљевина Баварска (до уједињења Немачке 1871., 1840–1871)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1871); границе Natural Earth 10m', geom: POLY_BAVARIA },
    { periods: ['p1', 'p2', 'p3', 'p4'], opis: 'Краљевина Виртемберг и Баден (до уједињења Немачке 1871., 1840–1871)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1871); границе Natural Earth 10m', geom: POLY_WUERTTEMBERG },

    // --- ITALIAN STATES -> KINGDOM OF ITALY (1861, 1866, 1870) ---
    { periods: ['p1', 'p2'], opis: 'Краљевина Сардинија-Пијемонт (Виктор Емануел II / Кавур, 1840–1861)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1840–1861); границе Natural Earth 10m', geom: POLY_SARDINIA_PIEDMONT_P12 },
    { periods: ['p1', 'p2'], opis: 'Велико војводство Тоскана, Парма и Модена (1840–1861)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1840–1861); границе Natural Earth 10m', geom: POLY_TUSCANY_P12 },
    { periods: ['p1', 'p2'], opis: 'Папска држава (1840–1861)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1840–1861); границе Natural Earth 10m', geom: POLY_PAPAL_P12 },
    { periods: ['p3', 'p4'], opis: 'Папска држава — Рим и Лацио до 1870. (Папа Пије IX, 1861–1870)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1861–1870); границе Natural Earth 10m', geom: POLY_PAPAL_P34 },
    { periods: ['p1', 'p2'], opis: 'Краљевина Две Сицилије (до Гарибалдијевог похода 1860., 1840–1861)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1840–1861); границе Natural Earth 10m', geom: POLY_TWO_SICILIES_P12 },
    { periods: ['p3'], opis: 'Краљевина Италија — уједињење 17. марта 1861., без Венеције и Рима (Виктор Емануел II, 1861–1866)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1861–1866); границе Natural Earth 10m', geom: POLY_ITALY_P3 },
    { periods: ['p4'], opis: 'Краљевина Италија — припајање Венеције 1866. (Виктор Емануел II, 1866–1871)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1866–1871); границе Natural Earth 10m', geom: POLY_ITALY_P4 },
    { periods: ['p5', 'p6'], opis: 'Краљевина Италија — Рим престоница од 1870. (Виктор Емануел II / Умберто I, 1871–1889)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1871–1889); границе Natural Earth 10m', geom: POLY_ITALY_P56 },

    // --- RUSSIAN EMPIRE ---
    {
        periods: ['p1', 'p2'],
        opis: 'Руска империја — Николај I / Александар II (Кримски рат 1853–1856., укидање кметства 1861., 1840–1861)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1840–1861); границе Natural Earth 10m',
        geom: POLY_RUSSIA_EU,
        siberiaOblasts: SIBERIA_P12
    },
    {
        periods: ['p3', 'p4', 'p5', 'p6'],
        opis: 'Руска империја — припајање Приамурја и Приморја 1858–1860., ослободилачки рат 1877–1878. (Александар II / Александар III, 1861–1889)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1861–1889); границе Natural Earth 10m',
        geom: POLY_RUSSIA_EU,
        siberiaOblasts: SIBERIA_P36
    },

    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Руска Америка — Аљаска (у саставу Руске империје до продаје САД-у 30. марта 1867., 1840–1866)',
        razred: 'област', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Руске империје и Аљаске (1741–1867); границе Natural Earth 50m',
        geom: getAlaskaGeom(),
        directSimplify: true
    },

    // --- SCANDINAVIA, BRITISH ISLES, IBERIA ---
    { periods: ALL_P, opis: 'Краљевина Данска (1840–1889)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1840–1889); границе Natural Earth 10m', geom: POLY_DENMARK },
    { periods: ALL_P, opis: 'Уједињене краљевине Шведска и Норвешка (1840–1889)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1840–1889); границе Natural Earth 10m', geom: POLY_SWEDEN_NORWAY },
    { periods: ALL_P, opis: 'Уједињено Краљевство Велике Британије и Ирске — Викторијанско доба (Краљица Викторија, 1840–1889)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1840–1889); границе Natural Earth 10m', geom: POLY_UK },
    { periods: ['p6'], opis: 'Британски Кипар — британска управа од Кипарске конвенције 1878. (Уједињено Краљевство, 1878–1889)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (Кипарска конвенција 1878.); границе Natural Earth 50m', geom: POLY_CYPRUS_BRITISH_P6 },
    { periods: ALL_P, opis: 'Краљевина Шпанија (1840–1889)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1840–1889); границе Natural Earth 10m', geom: POLY_SPAIN },
    { periods: ALL_P, opis: 'Краљевина Португалија (1840–1889)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1840–1889); границе Natural Earth 10m', geom: POLY_PORTUGAL }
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
        console.log('✓ Natural Earth 50m land mask built for 1840–1889');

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
                                        ST_MakeEnvelope(52.0, 42.0, 179.9, 78.0, 4326)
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
        console.log(`\n✓ Saved ${features.length} high-res borders (1840–1889) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error('Build failed:', err);
    process.exit(1);
});
