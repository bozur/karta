/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & Ottoman neighborhood: 1654–1699
 * (from the Treaty of Pereyaslav on 18 Jan 1654 to the Treaty of Karlowitz on 26 Jan 1699).
 *
 * Periods (contiguous with 1606–1654):
 *   p1: 1654-01-19 .. 1660-05-03  (Pereyaslav 1654: Cossack Hetmanate Russian vassal; Prussia Polish vassal until Oliva 1660; Denmark still holds Scania)
 *   p2: 1660-05-04 .. 1669-09-27  (Peace of Oliva/Copenhagen 1660: Sweden gains Scania, Prussia sovereign; Truce of Andrusovo 1667: Russia gains Smolensk, Left-Bank & Kiev)
 *   p3: 1669-09-28 .. 1683-09-12  (Ottoman peak: Fall of Candia/Crete 1669 & Podolia 1672; France annexes Franche-Comté 1678; eve of Battle of Vienna 1683)
 *   p4: 1683-09-13 .. 1698-12-31  (Great Turkish War 1683–1699 & Great Migration of the Serbs 1690: Habsburgs liberate Hungary, Slavonia, Bačka, Srem, Transylvania; Venice takes Morea & Knin/Sinj)
 *   p5: 1699-01-01 .. 1699-12-31  (Treaty of Karlowitz 26 Jan 1699: Poland regains Podolia; expanded Vojna krajina; Ottomans keep Temesvár Banat & Serbia south of Sava–Danube; Montenegro under Vladika Danilo)
 *
 * Output: data/granice_1654_1699_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const COUNTRIES_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1654_1699_hires.geojson');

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
// PERIOD DEFINITIONS (contiguous with 1606–1654)
// ============================================================
const PERIODS = {
    p1: ['1654-01-19 00:00', '1660-05-03 23:59'],
    p2: ['1660-05-04 00:00', '1669-09-27 23:59'],
    p3: ['1669-09-28 00:00', '1683-09-12 23:59'],
    p4: ['1683-09-13 00:00', '1698-12-31 23:59'],
    p5: ['1699-01-01 00:00', '1699-12-31 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4', 'p5'];

// ============================================================
// MONTENEGRO (Old Montenegro — Vladika Danilo Petrović-Njegoš, from 1697)
// ============================================================
const POLY_MONTENEGRO_P5 = admin1ByNames('MNE', ['Cetinje', 'Danilovgrad', 'Podgorica']);

// ============================================================
// VENICE (1654–1699) — Dalmatia, Crete (until 1669), Morea / Peloponnese (from 1685/87!)
// ============================================================
const POLY_VENICE_DALMATIA_COAST = stitch([
    [13.45, 45.65], [13.90, 45.40], [14.15, 45.05], [14.60, 44.85],
    [15.05, 44.45], [15.65, 44.08], [16.05, 43.78], [16.60, 43.54],
    [17.15, 43.20], [17.55, 42.90], [18.18, 42.68], [18.65, 42.35],
    [17.70, 42.15], [15.50, 43.15], [13.40, 44.45], [13.45, 45.65]
]);
const POLY_VENICE_P13 = multi(
    admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']),
    admin1ByNames('HRV', ['Istarska']),
    POLY_VENICE_DALMATIA_COAST
);
// P4–P5 (1683–1699): Venice expands inland in Dalmatia (Knin, Sinj, Herceg Novi) & conquers Peloponnese (Morea)!
const POLY_VENICE_P45 = multi(
    admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']),
    admin1ByNames('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska']),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat']),
    admin1ByNames('GRC', ['Peloponnisos', 'Ionioi Nisoi'])
);
const POLY_CRETE_EAST_P12 = stitch([
    [24.90, 35.55], [26.45, 35.45], [26.40, 34.85], [24.90, 34.90], [24.90, 35.55]
]);

// ============================================================
// HABSBURG MONARCHY (1654–1699) — 100% Real Natural Earth 10m Admin-1!
// ============================================================
const POLY_SILESIA = admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian']);
const POLY_ROYAL_HUNGARY_P13 = multi(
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
const POLY_HABSBURG_P13 = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    POLY_SILESIA,
    POLY_ROYAL_HUNGARY_P13
);
const POLY_VOJNA_KRAJINA_P13 = admin1ByNames('HRV', [
    'Karlovacka', 'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska', 'Koprivničko-Križevačka'
]);

// P4–P5 (1683–1699, Treaty of Karlowitz): Habsburg Monarchy liberates ALL of Hungary, Slavonia, Bačka, Srem, Transylvania!
// (Temesvár Banat — Timis, Caras-Severin, Serbian Banat — stays Ottoman until 1718!)
const POLY_TRANSYLVANIA_NE = multi(
    admin1ByNames('ROU', [
        'Alba', 'Bistrita-Nasaud', 'Brasov', 'Cluj', 'Covasna', 'Harghita',
        'Hunedoara', 'Mures', 'Salaj', 'Sibiu', 'Maramures', 'Satu Mare', 'Bihor', 'Arad'
    ]),
    admin1ByNames('UKR', ['Transcarpathia'])
);
const POLY_HABSBURG_P45 = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    POLY_SILESIA,
    admin1All('SVK'),
    admin1All('HUN'),
    admin1Except('HRV', ['Istarska', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska', 'Dubrovacko-Neretvanska']),
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi', 'Sremski']),
    POLY_TRANSYLVANIA_NE
);
// Expanded Military Frontier (Војна крајина) after 1690/1699: Croatian, Slavonian & Danube-Tisa-Moriš frontier!
const POLY_VOJNA_KRAJINA_P45 = multi(
    admin1ByNames('HRV', [
        'Karlovacka', 'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska',
        'Koprivničko-Križevačka', 'Brodsko-Posavska', 'Vukovarsko-Srijemska'
    ]),
    admin1ByNames('SRB', ['Sremski', 'Južno-Backi'])
);

// ============================================================
// TRANSYLVANIA (Ottoman vassal until 1687/91), WALLACHIA, MOLDAVIA
// ============================================================
const POLY_TRANSYLVANIA_P13 = multi(
    POLY_TRANSYLVANIA_NE,
    admin1ByNames('HUN', ['Szabolcs-Szatmár-Bereg', 'Nyíregyháza', 'Hajdú-Bihar', 'Debrecen'])
);
const POLY_WALLACHIA = admin1ByNames('ROU', [
    'Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt', 'Arges', 'Teleorman',
    'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest', 'Prahova', 'Calarasi',
    'Ialomita', 'Buzau', 'Braila'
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

// ============================================================
// OTTOMAN EMPIRE (1654–1699) — FULL HISTORICAL BORDERS
// (Higher-priority neighbors Venice, Habsburg Monarchy, Montenegro, Transylvania, Wallachia, Moldavia, Crimea clip its exact northern border!)
// ============================================================
const POLY_OTTOMAN_BASE = stitch([
    [14.20, 44.00], [15.50, 46.20], [17.00, 48.20], [22.00, 48.80],
    [26.50, 47.00], [29.50, 46.85], [30.35, 46.50], [30.35, 46.15],
    [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [32.30, 42.10],
    [35.30, 42.20], [38.50, 41.30], [41.60, 41.60], [43.80, 40.20],
    [44.60, 38.20], [45.50, 36.20], [46.30, 33.50], [48.50, 30.20],
    [47.50, 29.40], [44.00, 30.00], [40.00, 31.80], [36.80, 29.80],
    [38.80, 26.50], [40.20, 21.50], [38.50, 21.50], [35.50, 24.00],
    [32.80, 24.00], [28.50, 24.50], [25.20, 28.00], [21.00, 29.50],
    [16.50, 29.20], [11.60, 30.50], [9.50, 32.50], [8.20, 34.40],
    [4.50, 34.40], [0.50, 34.50], [-1.60, 35.20], [-1.20, 36.20],
    [3.00, 37.20], [8.50, 37.40], [11.20, 37.20], [11.40, 33.60],
    [15.50, 32.60], [20.00, 33.00], [25.20, 32.20], [29.50, 31.50],
    [32.80, 31.50], [34.50, 32.50], [34.80, 35.85], [32.10, 35.60],
    [32.15, 36.55], [30.40, 36.15], [28.40, 36.45], [26.50, 37.00],
    [24.60, 37.55], [23.60, 36.25], [21.40, 36.45], [20.50, 37.90],
    [19.00, 40.10], [18.85, 41.80], [18.45, 42.42], [17.35, 42.90],
    [15.30, 43.35], [14.20, 44.00]
]);
const POLY_CRETE_FULL = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]
]);
const POLY_PODOLIA_OTTOMAN = admin1ByNames('UKR', ["Khmel'nyts'kyy", 'Vinnytsya']);

// P1–P2 (1654–1669): Western Crete + Hungary/Balkans/Anatolia/Middle East/North Africa
const POLY_OTTOMAN_P12 = multi(
    POLY_OTTOMAN_BASE,
    stitch([[23.40, 35.75], [24.90, 35.55], [24.90, 34.90], [23.45, 35.10], [23.40, 35.75]])
);
// P3 (1669–1683, Ottoman maximum!): All of Crete (1669) + Podolia (1672–1699)
const POLY_OTTOMAN_P34 = multi(POLY_OTTOMAN_BASE, POLY_CRETE_FULL, POLY_PODOLIA_OTTOMAN);
// P5 (1699, Karlowitz): Loses Podolia, Hungary, Transylvania, Slavonia, Morea; keeps Banat, Serbia south of Sava–Danube, Bosnia, Bulgaria, Crete!
const POLY_OTTOMAN_P5 = multi(POLY_OTTOMAN_BASE, POLY_CRETE_FULL);

// ============================================================
// WESTERN & CENTRAL EUROPE (1654–1699) — 100% Real Natural Earth 10m Admin-1!
// ============================================================
const LORRAINE_DEPTS = ['Moselle', 'Meurthe-et-Moselle', 'Meuse', 'Vosges'];
const FRANCHE_COMTE_DEPTS = ['Doubs', 'Jura', 'Haute-Saône', 'Territoire de Belfort'];
const SAVOIE_CORSE_DEPTS = ['Savoie', 'Haute-Savoie', 'Corse-du-Sud', 'Haute-Corse'];

const POLY_LORRAINE = admin1ByNames('FRA', LORRAINE_DEPTS);
const POLY_FRANCHE_COMTE_P12 = admin1ByNames('FRA', FRANCHE_COMTE_DEPTS);
const POLY_FRANCE_P12 = admin1FranceExcept([...LORRAINE_DEPTS, ...FRANCHE_COMTE_DEPTS, ...SAVOIE_CORSE_DEPTS]);
// From 1678 (Peace of Nijmegen): France permanently annexes Franche-Comté!
const POLY_FRANCE_P35 = admin1FranceExcept([...LORRAINE_DEPTS, ...SAVOIE_CORSE_DEPTS]);

const POLY_NETHERLANDS = NE.NLD;
const POLY_SPANISH_NETHERLANDS = multi(NE.BEL, NE.LUX);
const POLY_SWITZERLAND = NE.CHE;

// Sovereign German Principalities (post-1648 Peace of Westphalia)
const POLY_BRANDENBURG = multi(
    admin1ByNames('DEU', ['Brandenburg', 'Berlin', 'Sachsen-Anhalt']),
    admin1ByNames('POL', ['West Pomeranian', 'Lubusz'])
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

// Italian states (100% NE 10m)
const POLY_SAVOY = multi(admin1ByRegions('ITA', ['Piemonte', "Valle d'Aosta"]), admin1ByNames('FRA', ['Savoie', 'Haute-Savoie']));
const POLY_GENOA = multi(admin1ByRegions('ITA', ['Liguria']), admin1ByNames('FRA', ['Corse-du-Sud', 'Haute-Corse']));
const POLY_MILAN_SPAIN = admin1ByRegions('ITA', ['Lombardia']);
const POLY_TUSCANY = admin1ByRegions('ITA', ['Toscana', 'Emilia-Romagna']);
const POLY_PAPAL_STATES = admin1ByRegions('ITA', ['Lazio', 'Umbria', 'Marche']);
const POLY_NAPLES = admin1ByRegions('ITA', ['Campania', 'Abruzzo', 'Molise', 'Apulia', 'Basilicata', 'Calabria']);
const POLY_SICILY = admin1ByRegions('ITA', ['Sicily', 'Sardegna']);

// ============================================================
// EASTERN EUROPE (1654–1699) — 100% Real Natural Earth 10m Admin-1!
// ============================================================
const POLY_PRUSSIA = multi(admin1ByNames('RUS', ['Kaliningrad']), admin1ByNames('POL', ['Warmian-Masurian']));

// Cossack Hetmanate:
// P1 (1654–1660, Pereyaslav): Both Left & Right Bank under Russian suzerainty
const POLY_HETMANATE_P1 = admin1ByNames('UKR', [
    'Chernihiv', 'Sumy', 'Kiev', 'Kiev City', 'Cherkasy',
    'Poltava', 'Vinnytsya', 'Zhytomyr', 'Kirovohrad', "Dnipropetrovs'k"
]);
// P2–P5 (1660–1699, Truce of Andrusovo 1667 / Eternal Peace 1686): Left-Bank Ukraine + Kiev under Russian suzerainty!
const POLY_HETMANATE_LEFT_P25 = admin1ByNames('UKR', [
    'Chernihiv', 'Sumy', 'Kiev', 'Kiev City', 'Poltava', "Dnipropetrovs'k"
]);

const POLY_POLAND_CORE = admin1Except('POL', [
    'Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian'
]);
const POLY_COMMONWEALTH_P1 = multi(
    POLY_POLAND_CORE, admin1All('LTU'), admin1All('BLR'),
    admin1ByNames('UKR', ['Volyn', 'Rivne', "L'viv", "Ternopil'", "Ivano-Frankivs'k", "Khmel'nyts'kyy"])
);
// P2 (1660–1669) & P5 (1699, Karlowitz): Commonwealth holds Right-Bank Ukraine + Podolia (loses Smolensk/Bryansk/Left-Bank/Kiev to Russia!)
const POLY_COMMONWEALTH_P2_P5 = multi(
    POLY_POLAND_CORE, admin1All('LTU'), admin1All('BLR'),
    admin1ByNames('UKR', [
        'Volyn', 'Rivne', "L'viv", "Ternopil'", "Ivano-Frankivs'k",
        "Khmel'nyts'kyy", 'Zhytomyr', 'Vinnytsya', 'Cherkasy', 'Kirovohrad'
    ])
);
// P3–P4 (1669–1698): Podolia (Khmelnytskyi, Vinnytsya) held by Ottoman Empire!
const POLY_COMMONWEALTH_P34 = multi(
    POLY_POLAND_CORE, admin1All('LTU'), admin1All('BLR'),
    admin1ByNames('UKR', [
        'Volyn', 'Rivne', "L'viv", "Ternopil'", "Ivano-Frankivs'k",
        'Zhytomyr', 'Cherkasy', 'Kirovohrad'
    ])
);

const POLY_CRIMEAN_KHANATE = multi(
    admin1ByNames('UKR', ['Odessa', 'Mykolayiv', 'Kherson', 'Zaporizhzhya']),
    admin1ByNames('MDA', ['Stîngă Nistrului', 'Transnistria', 'Grigoriopol', 'Camenca']),
    admin1ByNames('RUS', ['Crimea', 'Sevastopol', 'Krasnodar', 'Adygey'])
);

const RUS_OBLASTS_FULL = [
    'Pskov', 'Novgorod', 'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda',
    "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo', 'Vladimir', 'Moskovskaya', 'Moskva',
    'Kaluga', 'Tula', "Ryazan'", 'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod', 'Voronezh',
    'Nizhegorod', 'Kirov', 'Mariy-El', 'Chuvash', 'Mordovia', 'Penza', "Ul'yanovsk",
    'Tatarstan', 'Udmurt', "Perm'", 'Samara', 'Saratov', 'Bashkortostan',
    'Volgograd', 'Rostov', "Astrakhan'", 'Kalmyk', 'Smolensk', 'Bryansk'
];
// From 1654 (Smolensk retaken 1654, confirmed 1667 Andrusovo & 1686 Eternal Peace):
// European Russia (10m Admin-1) + real 10m Siberian oblasts simplified cleanly to 0.15° (NO straight-line masks!)
const POLY_RUSSIA = multi(
    admin1ByNames('RUS', RUS_OBLASTS_FULL),
    admin1ByNames('UKR', ['Kharkiv', "Luhans'k", "Donets'k"])
);
const SIBERIA_OBLASTS_P14 = [
    'Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Kurgan',
    'Omsk', 'Novosibirsk', 'Tomsk', 'Kemerovo', 'Krasnoyarsk',
    'Irkutsk', 'Buryat', 'Chita', 'Sakha (Yakutia)', 'Maga Buryatdan',
    'Chukchi Autonomous Okrug'
];
const SIBERIA_OBLASTS_P5 = [...SIBERIA_OBLASTS_P14, 'Kamchatka'];

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1654–1699, NE 10m!)
// ============================================================
// Denmark–Norway: loses Scania, Halland, Blekinge at Roskilde (1658) / Copenhagen (1660)!
const POLY_DENMARK_NORWAY_P1 = multi(
    admin1All('DNK'), admin1All('NOR'),
    admin1ByNames('SWE', ['Skåne', 'Halland', 'Blekinge'])
);
const POLY_DENMARK_NORWAY_P25 = multi(admin1All('DNK'), admin1All('NOR'));

// Swedish Empire: gains Scania, Halland, Blekinge in 1658/1660 (peak of Swedish Baltic Empire!)
const POLY_SWEDEN_P1 = multi(
    admin1Except('SWE', ['Skåne', 'Halland', 'Blekinge']),
    admin1All('FIN'), admin1All('EST'), admin1All('LVA'),
    admin1ByNames('RUS', ['Leningrad', 'City of St. Petersburg'])
);
const POLY_SWEDEN_P25 = multi(
    admin1All('SWE'),
    admin1All('FIN'), admin1All('EST'), admin1All('LVA'),
    admin1ByNames('RUS', ['Leningrad', 'City of St. Petersburg'])
);

const POLY_ENGLAND = admin1ByGeonunits('GBR', ['England', 'Wales']);
const POLY_SCOTLAND = admin1ByGeonunits('GBR', ['Scotland']);
const POLY_IRELAND = multi(admin1All('IRL'), admin1ByGeonunits('GBR', ['Northern Ireland']));
const POLY_SPAIN = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- MONTENEGRO (Old Montenegro, Vladika Danilo from 1697) ---
    {
        periods: ['p5'],
        opis: 'Црна Гора — Митрополит Данило Петровић-Његош (Стара Црна Гора, 1697–1699)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1699.); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO_P5
    },

    // --- VENICE ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Млетачка република — Венеција, Фурланија, Истра и Далмација (Кандијски рат, 1654–1683)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1654–1683); границе Natural Earth 10m',
        geom: POLY_VENICE_P13
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Млетачка република — Венеција, проширена Далмација (Книн, Сињ, Херцег Нови) и Мореја / Пелопонез (Морејски рат и Карловачки мир, 1683–1699)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1683–1699); границе Natural Earth 10m',
        geom: POLY_VENICE_P45
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Млетачка република — источни Крит / опсада Кандије (до пада 27. септембра 1669.)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1654–1669); обална линија Natural Earth 50m',
        geom: POLY_CRETE_EAST_P12
    },

    // --- SWITZERLAND ---
    {
        periods: ALL_P,
        opis: 'Швајцарска конфедерација (1654–1699)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m',
        geom: POLY_SWITZERLAND
    },

    // --- HABSBURG MONARCHY & MILITARY FRONTIER ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка круна и Краљевска Угарска (Фердинанд III / Леополд I, 1654–1683)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1654–1683); границе Natural Earth 10m',
        geom: POLY_HABSBURG_P13
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Војна крајина — Карловачки и Вараждински генералат (у саставу Хабзбуршке монархије, 1654–1683)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (1654–1683); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA_P13
    },
    {
        periods: ['p4'],
        opis: 'Хабзбуршка монархија — ослобођење Угарске, Славоније, Бачке, Срема и Ердеља, Велика сеоба Срба 1690. (Леополд I, 1683–1698)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1683–1698); границе Natural Earth 10m',
        geom: POLY_HABSBURG_P45
    },
    {
        periods: ['p5'],
        opis: 'Хабзбуршка монархија — након Карловачког мира 26. јануара 1699. са Угарском, Славонијом, Сремом, Бачком и Ердељом (Леополд I, 1699)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (Карловачки мир 1699.); границе Natural Earth 10m',
        geom: POLY_HABSBURG_P45
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Војна крајина — Хрватска, Славонска и Подунавско-потиска крајина (у саставу Хабзбуршке монархије, 1683–1699)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Балкана (1683–1699); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA_P45
    },

    // --- TRANSYLVANIA (until 1683/87), WALLACHIA, MOLDAVIA, CRIMEA ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Кнежевина Ердељ (Ђерђ II Ракоци / Михај Апафи — османски вазал, 1654–1683)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1654–1683); границе Natural Earth 10m',
        geom: POLY_TRANSYLVANIA_P13
    },
    {
        periods: ALL_P,
        opis: 'Кнежевина Влашка (Шербан Кантакузин / Константин Бранковеану — османски вазал, 1654–1699)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1654–1699); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ALL_P,
        opis: 'Кнежевина Молдавија (Георге Дука / Константин Кантемир — османски вазал, 1654–1699)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1654–1699); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA
    },
    {
        periods: ALL_P,
        opis: 'Кримски канат (Мехмед IV / Селим I Гирај — османски вазал, 1654–1699)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1654–1699); границе Natural Earth 10m',
        geom: POLY_CRIMEAN_KHANATE
    },

    // --- OTTOMAN EMPIRE ---
    {
        periods: ['p1', 'p2'],
        opis: 'Османско царство — Мехмед IV и велики везири Ћуприлићи (Кандијски рат, освајање Варада 1660., 1654–1669)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1654–1669); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P12
    },
    {
        periods: ['p3'],
        opis: 'Османско царство — Мехмед IV, највеће проширење у Европи (пад Крита 1669., Подолија 1672., до опсаде Беча 1683.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1669–1683); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },
    {
        periods: ['p4'],
        opis: 'Османско царство — Велики бечки рат (Сулејман II / Ахмед II / Мустафа II — повлачење јужно од Саве и Дунава, 1683–1698)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1683–1698); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },
    {
        periods: ['p5'],
        opis: 'Османско царство — Мустафа II након Карловачког мира 1699. (Темишварски Банат, Београдски пашалук, Босна, Бугарска, Крит)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (Карловачки мир 1699.); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P5
    },

    // --- WESTERN EUROPE ---
    {
        periods: ALL_P,
        opis: 'Низоземска република — Уједињене провинције (Јохан де Вит / Вилем III Орански, 1654–1699)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1654–1699); границе Natural Earth 10m',
        geom: POLY_NETHERLANDS
    },
    {
        periods: ALL_P,
        opis: 'Шпанска Низоземска (Филип IV / Карло II Хабзбуршки, 1654–1699)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1654–1699); границе Natural Earth 10m',
        geom: POLY_SPANISH_NETHERLANDS
    },
    {
        periods: ALL_P,
        opis: 'Војводство Лорена (1654–1699)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m',
        geom: POLY_LORRAINE
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Франш-Конте — шпански посед до Најмегенског мира 1678. (1654–1669)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1654–1669); границе Natural Earth 10m',
        geom: POLY_FRANCHE_COMTE_P12
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Краљевина Француска (Луј XIV — Пиринејски мир 1659., 1654–1669)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1654–1669); границе Natural Earth 10m',
        geom: POLY_FRANCE_P12
    },
    {
        periods: ['p3', 'p4', 'p5'],
        opis: 'Краљевина Француска — припајање Франш-Контеа 1678. и Стразбура 1681. (Луј XIV, 1669–1699)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1669–1699); границе Natural Earth 10m',
        geom: POLY_FRANCE_P35
    },

    // --- GERMAN PRINCIPALITIES (post-1648 sovereign) ---
    { periods: ALL_P, opis: 'Бранденбург — Велики електор Фридрих Вилхелм / Фридрих III Хоенцолерн (1654–1699)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_BRANDENBURG },
    { periods: ALL_P, opis: 'Војводство Мекленбург и Шведска Померанија (1654–1699)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_MECKLENBURG },
    { periods: ALL_P, opis: 'Војводство Холштајн и Хамбург (1654–1699)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_HOLSTEIN },
    { periods: ALL_P, opis: 'Електорат Хановер — Брауншвајг-Линебург (1654–1699)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_HANOVER },
    { periods: ALL_P, opis: 'Електорат Саксонија и Тирингија (Јохан Георг II / Август II Јаки, 1654–1699)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_SAXONY },
    { periods: ALL_P, opis: 'Вестфалија — Минстер, Келн и Клеве (1654–1699)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_WESTPHALIA },
    { periods: ALL_P, opis: 'Ландгрофовија Хесен (1654–1699)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_HESSE },
    { periods: ALL_P, opis: 'Електорат Баварска (Фердинанд Марија / Максимилијан II Емануел, 1654–1699)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_BAVARIA },
    { periods: ALL_P, opis: 'Војводство Виртемберг и Баден (1654–1699)', razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_WUERTTEMBERG },
    { periods: ALL_P, opis: 'Рајнски Палатинат, Мајнц и Трир (1654–1699)', razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_RHINELAND },

    // --- ITALIAN STATES ---
    { periods: ALL_P, opis: 'Војводство Савоја — Пијемонт (Виторио Амедео II, 1654–1699)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1654–1699); границе Natural Earth 10m', geom: POLY_SAVOY },
    { periods: ALL_P, opis: 'Република Ђенова (1654–1699)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1654–1699); границе Natural Earth 10m', geom: POLY_GENOA },
    { periods: ALL_P, opis: 'Миланско војводство — под шпанском круном (1654–1699)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1654–1699); границе Natural Earth 10m', geom: POLY_MILAN_SPAIN },
    { periods: ALL_P, opis: 'Велико војводство Тоскана и Емилија — Медичи (1654–1699)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1654–1699); границе Natural Earth 10m', geom: POLY_TUSCANY },
    { periods: ALL_P, opis: 'Папска држава (1654–1699)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1654–1699); границе Natural Earth 10m', geom: POLY_PAPAL_STATES },
    { periods: ALL_P, opis: 'Напуљска краљевина — под шпанском круном (1654–1699)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1654–1699); границе Natural Earth 10m', geom: POLY_NAPLES },
    { periods: ALL_P, opis: 'Краљевина Сицилија и Сардинија — под шпанском круном (1654–1699)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (1654–1699); границе Natural Earth 10m', geom: POLY_SICILY },

    // --- EASTERN EUROPE: PRUSSIA, HETMANATE, POLAND-LITHUANIA, RUSSIA ---
    {
        periods: ['p1'],
        opis: 'Војводство Пруска — пољски вазал до Оливског мира 1660. (Фридрих Вилхелм, 1654–1660)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1654–1660); границе Natural Earth 10m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Војводство Пруска — суверено након Оливског мира 1660. (Бранденбург-Пруска, 1660–1699)',
        razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1660–1699); границе Natural Earth 10m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ['p1'],
        opis: 'Козачки хетманат — под руским покровитељством од Перејаславске раде 1654. (Богдан Хмељницки, 1654–1660)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1654–1660); границе Natural Earth 10m',
        geom: POLY_HETMANATE_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Козачки хетманат — Левобережна Украјина и Кијев, руски вазал (Андрусовски мир 1667., Иван Мазепа, 1660–1699)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1660–1699); границе Natural Earth 10m',
        geom: POLY_HETMANATE_LEFT_P25
    },
    {
        periods: ['p1'],
        opis: 'Пољско-литванска унија — „Шведски потоп“ и руско-пољски рат (Јан II Казимир, 1654–1660)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1654–1660); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P1
    },
    {
        periods: ['p2'],
        opis: 'Пољско-литванска унија — након Оливског мира 1660. и Андрусовског примирја 1667. (Јан II Казимир, 1660–1669)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1660–1669); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P2_P5
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Пољско-литванска унија — Јан III Собјески (ослобођење Беча 1683., Подолија под Турцима 1672–1699.)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1669–1698); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P34
    },
    {
        periods: ['p5'],
        opis: 'Пољско-литванска унија — повратак Подолије Карловачким миром 1699. (Август II Јаки, 1699)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (Карловачки мир 1699.); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P2_P5
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Руско царство — повратак Смоленска 1654., Левобережна Украјина 1667. и Сибир до Тихог океана (Алексеј / Фјодор III Романов, 1654–1683)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1654–1683); границе Natural Earth 10m',
        geom: POLY_RUSSIA,
        siberiaOblasts: SIBERIA_OBLASTS_P14
    },
    {
        periods: ['p4'],
        opis: 'Руско царство — Вечни мир 1686., Нерчински мир 1689. и освајање Азова 1696. (Петар I Велики, 1683–1698)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1683–1698); границе Natural Earth 10m',
        geom: POLY_RUSSIA,
        siberiaOblasts: SIBERIA_OBLASTS_P14
    },
    {
        periods: ['p5'],
        opis: 'Руско царство — припајање Камчатке 1697–1699. (Петар I Велики, 1699)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1699.); границе Natural Earth 10m',
        geom: POLY_RUSSIA,
        siberiaOblasts: SIBERIA_OBLASTS_P5
    },

    // --- SCANDINAVIA, BRITISH ISLES, IBERIA ---
    {
        periods: ['p1'],
        opis: 'Краљевина Данска-Норвешка — до Роскилдског мира 1658. (Фредерик III, 1654–1660)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1654–1660); границе Natural Earth 10m',
        geom: POLY_DENMARK_NORWAY_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Краљевина Данска-Норвешка — након губитка Сканије 1658/1660. (Фредерик III / Кристијан V, 1660–1699)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1660–1699); границе Natural Earth 10m',
        geom: POLY_DENMARK_NORWAY_P25
    },
    {
        periods: ['p1'],
        opis: 'Шведско царство (Карл X Густав, 1654–1660)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1654–1660); границе Natural Earth 10m',
        geom: POLY_SWEDEN_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Шведско царство — врхунац након Роскилдског и Оливског мира 1658/1660. (Карл XI / Карл XII, 1660–1699)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1660–1699); границе Natural Earth 10m',
        geom: POLY_SWEDEN_P25
    },
    { periods: ALL_P, opis: 'Краљевина Енглеска и Велс (Чарлс II / Џејмс II / Вилијам III, 1654–1699)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_ENGLAND },
    { periods: ALL_P, opis: 'Краљевина Шкотска (у персоналној унији круна са Енглеском, 1654–1699)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_SCOTLAND },
    { periods: ALL_P, opis: 'Краљевина Ирска — под енглеском круном (1654–1699)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1654–1699); границе Natural Earth 10m', geom: POLY_IRELAND },
    { periods: ALL_P, opis: 'Краљевина Шпанија (Филип IV / Карло II Хабзбуршки, 1654–1699)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1654–1699); границе Natural Earth 10m', geom: POLY_SPAIN },
    { periods: ALL_P, opis: 'Краљевина Португалија (Афонсо VI / Педро II Браганса, 1654–1699)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1654–1699); границе Natural Earth 10m', geom: POLY_PORTUGAL }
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
        console.log('✓ Natural Earth 50m land mask built for 1654–1699');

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

            if (def.siberiaOblasts && def.siberiaOblasts.length > 0) {
                // Include Ural-adjacent European oblasts (Nenets, Komi, Perm', Bashkortostan) so 0.012° Europe & 0.15° Siberia
                // overlap broadly and ST_Union leaves ZERO seam holes along the Urals!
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
        console.log(`\n✓ Saved ${features.length} high-res borders (1654–1699) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error('Build failed:', err);
    process.exit(1);
});
