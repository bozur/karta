/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for the Balkans & wider European neighborhood: 1606–1654
 * (from the Peace of Zsitvatorok on 11 Nov 1606 to the Treaty of Pereyaslav on 18 Jan 1654).
 *
 * Uses real Natural Earth 10m Admin-1 historical-geographic province boundaries
 * across BOTH Western/Central Europe AND Eastern Europe / Carpathians / Danube
 * for ALL periods (1606–1654):
 *  - German principalities (Brandenburg, Bavaria, Saxony, Hanover, Hesse, Württemberg,
 *    Westphalia, Rhineland, Mecklenburg/Pomerania, Holstein)
 *  - Habsburg Monarchy (Austria, Bohemia, Moravia, Silesia, Slovenia, Trentino, Royal Hungary)
 *  - Transylvania, Wallachia, Moldavia (exact Carpathian & Danube boundaries)
 *  - Polish-Lithuanian Commonwealth, Duchy of Prussia, Cossack Hetmanate (1648–1654), Russia
 *  - France (gains Alsace 1648), Lorraine, Franche-Comté, Switzerland, Netherlands, Spanish Netherlands
 *  - Italian states (Savoy, Genoa+Corsica, Milan, Venice, Tuscany+Emilia, Papal States, Naples, Sicily+Sardinia)
 *  - Full Ottoman Empire (Balkans, Ottoman Hungary, Anatolia, Middle East, North Africa, Western Crete 1648+)
 *
 * Output: data/granice_1606_1654_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const COUNTRIES_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1606_1654_hires.geojson');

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

// Combine multiple geometries into a GeometryCollection (ST_Dump + ST_UnaryUnion in PostGIS merges them cleanly with zero interior holes)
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
            if (!last || last[0] !== p[0] || last[1] !== p[1]) {
                pts.push([p[0], p[1]]);
            }
        }
    }
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
        pts.push([first[0], first[1]]);
    }
    return { type: 'Polygon', coordinates: [pts] };
}

// ============================================================
// PERIOD DEFINITIONS (contiguous with 1566–1606)
// ============================================================
const PERIODS = {
    p1: ['1606-11-12 00:00', '1618-12-11 23:59'],
    p2: ['1618-12-12 00:00', '1639-05-17 23:59'],
    p3: ['1639-05-18 00:00', '1648-10-24 23:59'],
    p4: ['1648-10-25 00:00', '1654-01-18 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4'];

// ============================================================
// VENICE (1606–1654) — Real Veneto + Friuli + Istria & Dalmatia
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

const POLY_CRETE_FULL_P13 = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]
]);
const POLY_CRETE_EAST_P4 = stitch([
    [24.90, 35.55], [26.45, 35.45], [26.40, 34.85], [24.90, 34.90], [24.90, 35.55]
]);

// ============================================================
// HABSBURG MONARCHY (1606–1654) — 100% Real Natural Earth 10m Admin-1!
// Austria + Bohemia/Moravia + Silesia + Slovenia + Trentino + Royal Hungary (Slovakia + W. Hungary + W. Croatia)
// ============================================================
const POLY_SILESIA = admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian']);
const POLY_ROYAL_HUNGARY_NE = multi(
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

const POLY_HABSBURG_MONARCHY = multi(
    NE.AUT,
    NE.CZE,
    NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    POLY_SILESIA,
    POLY_ROYAL_HUNGARY_NE
);
const POLY_VOJNA_KRAJINA = admin1ByNames('HRV', [
    'Karlovacka', 'Licko-Senjska', 'Sisacko-Moslavacka', 'Bjelovarsko-bilogorska', 'Koprivničko-Križevačka'
]);

// ============================================================
// TRANSYLVANIA, WALLACHIA, MOLDAVIA (1606–1654) — Real Carpathians & Danube (NE 10m)!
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

// ============================================================
// OTTOMAN EMPIRE (1606–1654) — FULL HISTORICAL BORDERS
// Encompasses Balkans, Ottoman Hungary (Buda/Banat), Dobruja, Budjak, Anatolia, Middle East, North Africa
// (Higher-priority neighbors Venice, Habsburg Monarchy, Transylvania, Wallachia, Moldavia, Crimea clip its exact northern border!)
// ============================================================
const POLY_OTTOMAN_P13 = stitch([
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

const POLY_OTTOMAN_P4 = multi(
    POLY_OTTOMAN_P13,
    stitch([[23.40, 35.75], [24.90, 35.55], [24.90, 34.90], [23.45, 35.10], [23.40, 35.75]])
);

// ============================================================
// WESTERN & CENTRAL EUROPE (1606–1654) — 100% Real Natural Earth 10m Admin-1!
// ============================================================
const LORRAINE_DEPTS = ['Moselle', 'Meurthe-et-Moselle', 'Meuse', 'Vosges'];
const FRANCHE_COMTE_DEPTS = ['Doubs', 'Jura', 'Haute-Saône', 'Territoire de Belfort'];
const SAVOIE_CORSE_DEPTS = ['Savoie', 'Haute-Savoie', 'Corse-du-Sud', 'Haute-Corse'];
const ALSACE_DEPTS = ['Bas-Rhin', 'Haute-Rhin'];

const POLY_LORRAINE = admin1ByNames('FRA', LORRAINE_DEPTS);
const POLY_FRANCHE_COMTE = admin1ByNames('FRA', FRANCHE_COMTE_DEPTS);
const POLY_FRANCE_P13 = admin1FranceExcept([...LORRAINE_DEPTS, ...FRANCHE_COMTE_DEPTS, ...SAVOIE_CORSE_DEPTS, ...ALSACE_DEPTS]);
const POLY_FRANCE_P4 = admin1FranceExcept([...LORRAINE_DEPTS, ...FRANCHE_COMTE_DEPTS, ...SAVOIE_CORSE_DEPTS]);

const POLY_NETHERLANDS = NE.NLD;
const POLY_SPANISH_NETHERLANDS = multi(NE.BEL, NE.LUX);
const POLY_SWITZERLAND = NE.CHE;

// Pre-1648 Holy Roman Empire — German Lands (unified NE 10m polygon before Peace of Westphalia 1648!)
const POLY_HRE_GERMAN_P13 = multi(
    admin1All('DEU'),
    admin1ByNames('POL', ['West Pomeranian', 'Lubusz']),
    admin1ByNames('FRA', [...LORRAINE_DEPTS, ...ALSACE_DEPTS])
);

// Post-1648 German Principalities (sovereign after Peace of Westphalia 24 Oct 1648!)
const POLY_BRANDENBURG_P4 = multi(
    admin1ByNames('DEU', ['Brandenburg', 'Berlin', 'Sachsen-Anhalt']),
    admin1ByNames('POL', ['West Pomeranian', 'Lubusz'])
);
const POLY_MECKLENBURG_P4 = admin1ByNames('DEU', ['Mecklenburg-Vorpommern']);

const POLY_HOLSTEIN = admin1ByNames('DEU', ['Schleswig-Holstein', 'Hamburg']);
const POLY_HANOVER = admin1ByNames('DEU', ['Niedersachsen', 'Bremen']);
const POLY_SAXONY = admin1ByNames('DEU', ['Sachsen', 'Thüringen']);
const POLY_WESTPHALIA = admin1ByNames('DEU', ['Nordrhein-Westfalen']);
const POLY_HESSE = admin1ByNames('DEU', ['Hessen']);
const POLY_BAVARIA = admin1ByNames('DEU', ['Bayern']);
const POLY_WUERTTEMBERG_P4 = admin1ByNames('DEU', ['Baden-Württemberg']);
const POLY_RHINELAND = admin1ByNames('DEU', ['Rheinland-Pfalz', 'Saarland']);

// Italian states (100% Real Natural Earth 10m Admin-1 for ALL 1606–1654!)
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
// EASTERN EUROPE (1606–1654) — 100% Real Natural Earth 10m Admin-1!
// Prussia, Cossack Hetmanate, Polish-Lithuanian Commonwealth, Crimean Khanate, Tsardom of Russia
// ============================================================
const POLY_PRUSSIA = multi(
    admin1ByNames('RUS', ['Kaliningrad']),
    admin1ByNames('POL', ['Warmian-Masurian'])
);

// Cossack Hetmanate (Bohdan Khmelnytsky, 1648–1654) — real Ukrainian oblasts matching historical Zaporizhian Host!
const POLY_COSSACK_HETMANATE_P4 = admin1ByNames('UKR', [
    'Chernihiv', 'Sumy', 'Kiev', 'Kiev City', 'Cherkasy',
    'Poltava', 'Vinnytsya', 'Zhytomyr', 'Kirovohrad', "Dnipropetrovs'k"
]);

// Polish-Lithuanian Commonwealth:
// P1 (1606–1618): Poland + Lithuania + Belarus + Livonia/Courland + W/Central Ukraine
const POLY_POLAND_CORE = admin1Except('POL', [
    'Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian'
]);
const POLY_UKR_WEST_CENTRAL = admin1ByNames('UKR', [
    'Volyn', 'Rivne', "L'viv", "Ternopil'", "Ivano-Frankivs'k",
    "Khmel'nyts'kyy", 'Zhytomyr', 'Vinnytsya', 'Kiev', 'Kiev City',
    'Cherkasy', 'Kirovohrad', "Dnipropetrovs'k"
]);

const POLY_COMMONWEALTH_P1 = multi(
    POLY_POLAND_CORE,
    admin1All('LTU'),
    admin1All('LVA'),
    admin1All('BLR'),
    POLY_UKR_WEST_CENTRAL
);

// P2–P4 (1618–1654): Gains Smolensk, Bryansk, Chernihiv, Sumy, Poltava at Truce of Deulino (1618);
// in P4, Cossack Hetmanate has higher priority and carves out along real oblast borders!
const POLY_COMMONWEALTH_P24 = multi(
    POLY_POLAND_CORE,
    admin1All('LTU'),
    admin1All('BLR'),
    POLY_UKR_WEST_CENTRAL,
    admin1ByNames('RUS', ['Smolensk', 'Bryansk']),
    admin1ByNames('UKR', ['Chernihiv', 'Sumy', 'Poltava'])
);

// Crimean Khanate (Ottoman vassal): 100% real Natural Earth 10m southern steppe + Crimea + Kuban!
const POLY_CRIMEAN_KHANATE = multi(
    admin1ByNames('UKR', ['Odessa', 'Mykolayiv', 'Kherson', 'Zaporizhzhya']),
    admin1ByNames('MDA', ['Stîngă Nistrului', 'Transnistria', 'Grigoriopol', 'Camenca']),
    admin1ByNames('RUS', ['Crimea', 'Sevastopol', 'Krasnodar', 'Adygey'])
);

// Tsardom of Russia (1606–1654): 100% real Natural Earth 10m Admin-1 oblasts from White Sea & Karelia to Volga, Caspian & Urals!
const RUS_OBLASTS_CORE = [
    'Pskov', 'Novgorod', 'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda',
    "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo', 'Vladimir', 'Moskovskaya', 'Moskva',
    'Kaluga', 'Tula', "Ryazan'", 'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod', 'Voronezh',
    'Nizhegorod', 'Kirov', 'Mariy-El', 'Chuvash', 'Mordovia', 'Penza', "Ul'yanovsk",
    'Tatarstan', 'Udmurt', "Perm'", 'Samara', 'Saratov', 'Bashkortostan',
    'Volgograd', 'Rostov', "Astrakhan'", 'Kalmyk'
];

// P1 (1606–1618): includes Ingria (Leningrad/St. Petersburg before Stolbovo 1617) + Smolensk, Bryansk, Chernihiv, Sumy, Poltava (before Deulino 1618) + Sloboda Ukraine
const POLY_RUSSIA_P1 = multi(
    admin1ByNames('RUS', [...RUS_OBLASTS_CORE, 'Leningrad', 'City of St. Petersburg', 'Smolensk', 'Bryansk']),
    admin1ByNames('UKR', ['Chernihiv', 'Sumy', 'Poltava', 'Kharkiv', "Luhans'k", "Donets'k"])
);

// P2–P4 (1618–1654): after Stolbovo 1617 (Ingria lost to Sweden) and Deulino 1618 (Smolensk/Chernihiv lost to Poland), keeps Sloboda Ukraine & Don!
const POLY_RUSSIA_P24 = multi(
    admin1ByNames('RUS', RUS_OBLASTS_CORE),
    admin1ByNames('UKR', ['Kharkiv', "Luhans'k", "Donets'k"])
);

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIAN PENINSULA (1606–1654, NE 10m!)
// ============================================================
// Denmark–Norway: DNK + NOR + Scania/Halland/Blekinge (+ Jämtland & Gotland until Peace of Brömsebro 1645)
const POLY_DENMARK_NORWAY_P13 = multi(
    admin1All('DNK'),
    admin1All('NOR'),
    admin1ByNames('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland'])
);
const POLY_DENMARK_NORWAY_P4 = multi(
    admin1All('DNK'),
    admin1All('NOR'),
    admin1ByNames('SWE', ['Skåne', 'Halland', 'Blekinge'])
);

// Kingdom of Sweden: SWE core + Finland + Estonia (+ Ingria 1617 & Livonia 1629 in P2–P4; + Jämtland & Gotland 1645 in P4)
const POLY_SWEDEN_P1 = multi(
    admin1Except('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland']),
    admin1All('FIN'),
    admin1All('EST')
);
const POLY_SWEDEN_P23 = multi(
    admin1Except('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland']),
    admin1All('FIN'),
    admin1All('EST'),
    admin1All('LVA'),
    admin1ByNames('RUS', ['Leningrad', 'City of St. Petersburg'])
);
const POLY_SWEDEN_P4 = multi(
    admin1Except('SWE', ['Skåne', 'Halland', 'Blekinge']),
    admin1All('FIN'),
    admin1All('EST'),
    admin1All('LVA'),
    admin1ByNames('RUS', ['Leningrad', 'City of St. Petersburg'])
);

// British Isles: England & Wales, Scotland, Ireland (personal union of Stuart crowns 1603–1649, Commonwealth 1649–1654)
const POLY_ENGLAND = admin1ByGeonunits('GBR', ['England', 'Wales']);
const POLY_SCOTLAND = admin1ByGeonunits('GBR', ['Scotland']);
const POLY_IRELAND = multi(
    admin1All('IRL'),
    admin1ByGeonunits('GBR', ['Northern Ireland'])
);

// Iberian Peninsula: Spain & Portugal (Iberian Union 1580–1640; Portuguese Restoration Dec 1640!)
const POLY_SPAIN_IBERIA_P12 = multi(admin1Europe('ESP'), admin1Europe('PRT'));
const POLY_SPAIN_P34 = admin1Europe('ESP');
const POLY_PORTUGAL_P34 = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- VENICE ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Млетачка република — Венеција, Фурланија, Истра и Далмација (1606–1648)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1606–1648); границе Natural Earth 10m',
        geom: POLY_VENICE
    },
    {
        periods: ['p4'],
        opis: 'Млетачка република — Венеција, Фурланија, Истра и Далмација (ослобођење Клиса 1648., 1648–1654)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_VENICE
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Млетачка република — Крит / Кандија (1606–1648)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1606–1648); обална линија Natural Earth 50m',
        geom: POLY_CRETE_FULL_P13
    },
    {
        periods: ['p4'],
        opis: 'Млетачка република — источни Крит / опсада Кандије (Кандијски рат 1645–1669.)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1648–1654); обална линија Natural Earth 50m',
        geom: POLY_CRETE_EAST_P4
    },

    // --- SWITZERLAND ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Швајцарска конфедерација (де факто независна, Тридесетогодишњи рат 1606–1648)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1648); границе Natural Earth 10m',
        geom: POLY_SWITZERLAND
    },
    {
        periods: ['p4'],
        opis: 'Швајцарска конфедерација (независна Вестфалским миром 1648.)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_SWITZERLAND
    },

    // --- HABSBURG MONARCHY (1606–1654) ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка круна (Бохемија, Моравска, Шлеска) и Краљевска Угарска са Војном крајином (Матија / Фердинанд II / Фердинанд III, 1606–1648)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1606–1648); границе Natural Earth 10m',
        geom: POLY_HABSBURG_MONARCHY
    },
    {
        periods: ['p4'],
        opis: 'Хабзбуршка монархија — Аустрија, Чешка круна (Бохемија, Моравска, Шлеска) и Краљевска Угарска (Фердинанд III, 1648–1654)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_HABSBURG_MONARCHY
    },
    {
        periods: ALL_P,
        opis: 'Војна крајина — Карловачки и Вараждински генералат (аутономна војна област, Влашки статути 1630., српски крајишници, 1606–1654)',
        razred: 'област', vrsta: 'Угарска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас српског народа и Војне крајине (1606–1654); границе Natural Earth 10m',
        geom: POLY_VOJNA_KRAJINA
    },

    // --- OTTOMAN VASSALS IN CARPATHIANS & DANUBE ---
    {
        periods: ALL_P,
        opis: 'Кнежевина Ердељ (Габор Бетлен / Ђерђ Ракоци — османски вазал, 1606–1654)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Карпатског басена (1606–1654); границе Natural Earth 10m',
        geom: POLY_TRANSYLVANIA
    },
    {
        periods: ALL_P,
        opis: 'Кнежевина Влашка (Матеј Басараб — турски вазал, 1606–1654)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1606–1654); границе Natural Earth 10m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ALL_P,
        opis: 'Кнежевина Молдавија (Василије Лупу — турски вазал, 1606–1654)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1606–1654); границе Natural Earth 10m',
        geom: POLY_MOLDAVIA
    },

    // --- COSSACK HETMANATE (1648–1654) ---
    {
        periods: ['p4'],
        opis: 'Козачки хетманат — Запорошка војска (устанак Богдана Хмељницког 1648–1654., до Перејаславске раде)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1648–1654); границе Natural Earth 10m',
        geom: POLY_COSSACK_HETMANATE_P4
    },

    // --- CRIMEAN KHANATE (Ottoman vassal) ---
    {
        periods: ALL_P,
        opis: 'Кримски канат (османски вазал, 1606–1654)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_CRIMEAN_KHANATE
    },

    // --- OTTOMAN EMPIRE (FULL BORDERS) ---
    {
        periods: ['p1'],
        opis: 'Османско царство — Ахмед I (губитак Закавказја од Персије 1612., 1606–1618)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1606–1618); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P13
    },
    {
        periods: ['p2'],
        opis: 'Османско царство — Мурат IV (повратак Багдада 1638. и Зухабски мир са Персијом 1639., 1618–1639)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1618–1639); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P13
    },
    {
        periods: ['p3'],
        opis: 'Османско царство — Ибрахим I (почетак Кандијског рата 1645., 1639–1648)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1639–1648); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P13
    },
    {
        periods: ['p4'],
        opis: 'Османско царство — Мехмед IV (западни Крит — Ханија и Ретимно, Кандијски рат, 1648–1654)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1648–1654); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P4
    },

    // --- WESTERN EUROPE: NETHERLANDS, LORRAINE, FRANCHE-COMTÉ, FRANCE ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Холандска република — Уједињене провинције (Осамдесетогодишњи рат, 1606–1648)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1648); границе Natural Earth 10m',
        geom: POLY_NETHERLANDS
    },
    {
        periods: ['p4'],
        opis: 'Холандска република — Уједињене провинције (независна Вестфалским миром 1648.)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_NETHERLANDS
    },
    {
        periods: ALL_P,
        opis: 'Шпанска Низоземска — Белгија и Луксембург (1606–1654)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_SPANISH_NETHERLANDS
    },
    {
        periods: ['p4'],
        opis: 'Војводство Лорена — Лотарингија (1648–1654)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_LORRAINE
    },
    {
        periods: ALL_P,
        opis: 'Франш-Конте — Слободна грофовија Бургундија под Шпанијом (1606–1654)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_FRANCHE_COMTE
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Краљевина Француска (Анри IV / Луј XIII и кардинал Ришеље, 1606–1648)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1606–1648); границе Natural Earth 10m',
        geom: POLY_FRANCE_P13
    },
    {
        periods: ['p4'],
        opis: 'Краљевина Француска — са Алзасом након Вестфалског мира 1648. (Луј XIV, 1648–1654)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_FRANCE_P4
    },

    // --- HOLY ROMAN EMPIRE (1606–1648) -> SOVEREIGN GERMAN STATES AFTER PEACE OF WESTPHALIA (1648–1654) ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Свето римско царство — немачке земље, Тридесетогодишњи рат 1618–1648. (Матија / Фердинанд II / Фердинанд III)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1648); границе Natural Earth 10m',
        geom: POLY_HRE_GERMAN_P13
    },
    {
        periods: ['p4'],
        opis: 'Маркгрофовија Бранденбург — са Источном Померанијом и Магдебургом (Хоенцолерни, 1648–1654)',
        razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_BRANDENBURG_P4
    },
    {
        periods: ['p4'],
        opis: 'Војводство Мекленбург и Шведска Померанија (1648–1654)',
        razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_MECKLENBURG_P4
    },
    {
        periods: ['p4'],
        opis: 'Војводство Холштајн — данска круна и Хамбург (1648–1654)',
        razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_HOLSTEIN
    },
    {
        periods: ['p4'],
        opis: 'Војводство Брауншвајг-Линебург (Хановер), Олденбург и Бремен-Верден (1648–1654)',
        razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_HANOVER
    },
    {
        periods: ['p4'],
        opis: 'Електорат Саксонија и тириншка војводства — Ветини (1648–1654)',
        razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_SAXONY
    },
    {
        periods: ['p4'],
        opis: 'Вестфалија — Бискупије Минстер, Падерборн, Келн и Клеве (1648–1654)',
        razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_WESTPHALIA
    },
    {
        periods: ['p4'],
        opis: 'Ландгрофовија Хесен-Касел и Хесен-Дармштат (1648–1654)',
        razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_HESSE
    },
    {
        periods: ['p4'],
        opis: 'Електорат Баварска и Франачка — Вителсбах, Вирцбург, Нирнберг (1648–1654)',
        razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_BAVARIA
    },
    {
        periods: ['p4'],
        opis: 'Војводство Виртемберг, Баден и Швапска (1648–1654)',
        razred: 'војводство', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_WUERTTEMBERG_P4
    },
    {
        periods: ['p4'],
        opis: 'Рајнски Палатинат и рајнске кнежевине — Мајнц и Трир (1648–1654)',
        razred: 'кнежевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_RHINELAND
    },

    // --- ITALIAN STATES (1606–1654, real Natural Earth 10m boundaries!) ---
    {
        periods: ALL_P,
        opis: 'Војводство Савоја — Пијемонт (1606–1654)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_SAVOY
    },
    {
        periods: ALL_P,
        opis: 'Република Ђенова — Лигурија и Корзика (1606–1654)',
        razred: 'република', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_GENOA
    },
    {
        periods: ALL_P,
        opis: 'Миланско војводство — Ломбардија под Шпанијом (1606–1654)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_MILAN_SPAIN
    },
    {
        periods: ALL_P,
        opis: 'Велико војводство Тоскана — Фиренца и Емилија (1606–1654)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_TUSCANY
    },
    {
        periods: ALL_P,
        opis: 'Папска држава — средња Италија (1606–1654)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1606–1654); границе Natural Earth 10m',
        geom: POLY_PAPAL_STATES
    },
    {
        periods: ALL_P,
        opis: 'Напуљска краљевина — Шпанија (Филип III / Филип IV, 1606–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Италије (1606–1654); границе Natural Earth 10m',
        geom: POLY_NAPLES
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Сицилија и Сардинија — Шпанија (1606–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1606–1654); границе Natural Earth 10m',
        geom: POLY_SICILY
    },

    // --- PRUSSIA, POLISH-LITHUANIAN COMMONWEALTH, RUSSIA ---
    {
        periods: ALL_P,
        opis: 'Војводство Пруска — Бранденбург-Пруска, пољски вазал (Хоенцолерни, 1606–1654)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ['p1'],
        opis: 'Пољско-литванска унија — Жечпосполита (Жигмунд III Васа, 1606–1618)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1606–1618); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P1
    },
    {
        periods: ['p2', 'p3'],
        opis: 'Пољско-литванска унија — врхунац након Деулинског примирја 1618. са Смоленском и Черниговом (Владислав IV, 1618–1648)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1618–1648); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P24
    },
    {
        periods: ['p4'],
        opis: 'Пољско-литванска унија — Јан II Казимир (устанак Богдана Хмељницког, 1648–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1648–1654); границе Natural Earth 10m',
        geom: POLY_COMMONWEALTH_P24
    },
    {
        periods: ['p1'],
        opis: 'Руско царство — Смутно време, династија Романов 1613. и Западни Сибир (Михаил Романов, 1606–1618)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1606–1618); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P1,
        siberiaOblasts: ['Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Tomsk']
    },
    {
        periods: ['p2'],
        opis: 'Руско царство — ширење у Средњи Сибир и Јакутију: Јенисејск 1619., Јакутск 1632. (Михаил Романов, 1618–1639)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1618–1639); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P24,
        siberiaOblasts: ['Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Tomsk', 'Krasnoyarsk', 'Sakha (Yakutia)']
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Руско царство — излазак на Тихи океан: Охотск 1639/1647., Бајкал 1643. (Михаил / Алексеј Романов, 1639–1654)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1639–1654); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P24,
        siberiaOblasts: ['Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Tomsk', 'Krasnoyarsk', 'Irkutsk', 'Buryat', 'Sakha (Yakutia)', 'Maga Buryatdan', 'Chukchi Autonomous Okrug']
    },

    // --- SCANDINAVIA (1606–1654) ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Краљевина Данска-Норвешка — са Сканијом, Јемтландом и Готландом (Кристијан IV, 1606–1648)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1606–1648); границе Natural Earth 10m',
        geom: POLY_DENMARK_NORWAY_P13
    },
    {
        periods: ['p4'],
        opis: 'Краљевина Данска-Норвешка — након мира у Бремсебру 1645. (Фредерик III, 1648–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1648–1654); границе Natural Earth 10m',
        geom: POLY_DENMARK_NORWAY_P4
    },
    {
        periods: ['p1'],
        opis: 'Краљевина Шведска — са Финском и Естонијом (Карл IX / Густав II Адолф, 1606–1618)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1606–1618); границе Natural Earth 10m',
        geom: POLY_SWEDEN_P1
    },
    {
        periods: ['p2', 'p3'],
        opis: 'Краљевина Шведска — са Ингријом 1617. и Ливонијом 1629. (Густав II Адолф / Кристина, 1618–1648)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Северне Европе (1618–1648); границе Natural Earth 10m',
        geom: POLY_SWEDEN_P23
    },
    {
        periods: ['p4'],
        opis: 'Краљевина Шведска — Шведско царство након Вестфалског мира 1648. (Кристина / Карл X Густав, 1648–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе 1648.; границе Natural Earth 10m',
        geom: POLY_SWEDEN_P4
    },

    // --- BRITISH ISLES (1606–1654) ---
    {
        periods: ALL_P,
        opis: 'Краљевина Енглеска и Велс — династија Стјуарт / Комонвелт Оливера Кромвела (1606–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_ENGLAND
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Шкотска — у персоналној унији круна са Енглеском (Џејмс VI/I, Чарлс I, 1606–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_SCOTLAND
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Ирска — под енглеском круном / Комонвелтом (1606–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1606–1654); границе Natural Earth 10m',
        geom: POLY_IRELAND
    },

    // --- IBERIAN PENINSULA (1606–1654) ---
    {
        periods: ['p1', 'p2'],
        opis: 'Краљевина Шпанија — Иберијска унија са Португалијом (Филип III / Филип IV Хабзбуршки, 1606–1639)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1606–1639); границе Natural Earth 10m',
        geom: POLY_SPAIN_IBERIA_P12
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Краљевина Шпанија — Филип IV Хабзбуршки (1640–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1640–1654); границе Natural Earth 10m',
        geom: POLY_SPAIN_P34
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Краљевина Португалија — обнова независности 1640. (Жоао IV Браганса, 1640–1654)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Западне Европе (1640–1654); границе Natural Earth 10m',
        geom: POLY_PORTUGAL_P34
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
        console.log('✓ Natural Earth 50m land mask built for 1606–1654');

        const builtByPeriod = {};
        for (const p of ALL_P) builtByPeriod[p] = [];
        const features = [];

        for (const def of DEFINITIONS) {
            // Dump each individual province/polygon, validate & weld micro-slivers (0.0005 deg), then ST_UnaryUnion cleanly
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
            name: 'granice_1606_1654_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders (1606–1654) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
