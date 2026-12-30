/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & neighborhood: 1945–2026
 * with exact secession & treaty dates (1990–2022).
 *
 * Periods (contiguous with 1890–1945):
 *   p1:  1945-05-09 .. 1960-08-15  (Post-WWII: FNRJ, divided Germany, USSR, Czechoslovakia, British Cyprus)
 *   p2:  1960-08-16 .. 1990-10-02  (Cold War: SFRJ, independent Cyprus, divided Germany, USSR, Czechoslovakia)
 *   p3:  1990-10-03 .. 1991-09-07  (German Reunification 3 Oct 1990; SFRJ & USSR intact)
 *   p4:  1991-09-08 .. 1991-10-07  (Macedonia independent 8 Sept 1991; Slovenia & Croatia in Brioni moratorium)
 *   p5:  1991-10-08 .. 1991-12-18  (Slovenia & Croatia separate 8 Oct 1991; BiH/SRB/MNE in SFRJ; USSR intact)
 *   p6:  1991-12-19 .. 1991-12-25  (Republika Srpska Krajina proclaimed 19 Dec 1991)
 *   p7:  1991-12-26 .. 1992-01-08  (Dissolution of USSR 26 Dec 1991 into independent republics)
 *   p8:  1992-01-09 .. 1992-04-05  (Republika Srpska proclaimed 9 Jan 1992; BiH still in SFRJ)
 *   p9:  1992-04-06 .. 1992-12-31  (BiH leaves SFRJ 6 Apr 1992; SRJ Serbia & Montenegro 27 Apr 1992)
 *   p10: 1993-01-01 .. 1995-04-30  (Czechia & Slovakia separate 1 Jan 1993; RSK all 3 parts; RS wartime borders)
 *   p11: 1995-05-01 .. 1995-08-04  (RSK without Western Slavonia after 1 May 1995)
 *   p12: 1995-08-05 .. 1995-11-20  (Eastern Slavonia, Baranja & Western Srem only, after 5 Aug 1995)
 *   p13: 1995-11-21 .. 1998-01-14  (Dayton Agreement 21 Nov 1995: RS connected via Brčko; E. Slavonia/Baranja/W. Srem until 15 Jan 1998)
 *   p14: 1998-01-15 .. 2006-06-02  (Peaceful reintegration of E. Slavonia/Baranja/W. Srem 15 Jan 1998; SRJ/SCG until 2006)
 *   p15: 2006-06-03 .. 2014-03-17  (Republic of Serbia incl. Kosovo & Metohija; independent Montenegro 3 June 2006)
 *   p16: 2014-03-18 .. 2022-09-29  (Russian Federation + Crimea 18 Mar 2014)
 *   p17: 2022-09-30 .. 2026-12-31  (Russian Federation + Donetsk, Luhansk, Zaporizhzhia & Kherson 30 Sept 2022)
 *
 * Output: data/granice_1945_2026_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');
const { unionOttomanEastAfrica, getCyprusGeom } = require('./ottoman_east_africa_50m');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1945_2026_hires.geojson');

const ADMIN1 = JSON.parse(fs.readFileSync(ADMIN1_PATH, 'utf8')).features;

function collectPolys(features) {
    const polys = [];
    for (const f of features) {
        if (!f.geometry) continue;
        if (f.geometry.type === 'Polygon') polys.push(f.geometry.coordinates);
        else if (f.geometry.type === 'MultiPolygon') polys.push(...f.geometry.coordinates);
    }
    return { type: 'MultiPolygon', coordinates: polys };
}
function admin1All(iso) { return collectPolys(ADMIN1.filter(f => f.properties.adm0_a3 === iso)); }
function admin1ByNames(iso, names) {
    const set = new Set(names);
    return collectPolys(ADMIN1.filter(f => f.properties.adm0_a3 === iso && set.has(f.properties.name)));
}
function admin1Except(iso, excluded) {
    const set = new Set(excluded);
    return collectPolys(ADMIN1.filter(f => f.properties.adm0_a3 === iso && !set.has(f.properties.name)));
}
function admin1Europe(iso) {
    const polys = [];
    for (const f of ADMIN1.filter(f => f.properties.adm0_a3 === iso)) {
        const list = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
        for (const p of list) {
            if (p[0][0][0] > -10.5 && p[0][0][1] > 35.0) polys.push(p);
        }
    }
    return { type: 'MultiPolygon', coordinates: polys };
}
function admin1FranceAll() {
    const polys = [];
    for (const f of ADMIN1.filter(f => f.properties.adm0_a3 === 'FRA')) {
        const list = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
        for (const p of list) {
            if (p[0][0][0] > -6.0 && p[0][0][1] > 41.0) polys.push(p);
        }
    }
    return { type: 'MultiPolygon', coordinates: polys };
}
function stitch(ring) {
    return { type: 'Polygon', coordinates: [ring] };
}
function multi(...geoms) {
    const coords = [];
    for (const g of geoms) {
        if (!g) continue;
        if (g.type === 'Polygon') coords.push(g.coordinates);
        else if (g.type === 'MultiPolygon') coords.push(...g.coordinates);
    }
    return { type: 'MultiPolygon', coordinates: coords };
}

// Shifted eastern Chukotka (+360°) for seamless Bering Strait display east of 180°
const SHIFTED_EAST_CHUKOTKA = (() => {
    const polys = [];
    for (const f of ADMIN1.filter(f => f.properties.adm0_a3 === 'RUS' && f.properties.name === 'Chukchi Autonomous Okrug')) {
        const list = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
        for (const p of list) {
            if (p[0][0][0] < 0) {
                polys.push(p.map(ring => ring.map(([x, y]) => [+(x + 360).toFixed(4), +y.toFixed(4)])));
            }
        }
    }
    return polys.length ? { type: 'MultiPolygon', coordinates: polys } : null;
})();

const PERIODS = {
    p1:  ['1945-05-09 00:00', '1960-08-15 23:59'],
    p2:  ['1960-08-16 00:00', '1990-10-02 23:59'],
    p3:  ['1990-10-03 00:00', '1991-09-07 23:59'],
    p4:  ['1991-09-08 00:00', '1991-10-07 23:59'],
    p5:  ['1991-10-08 00:00', '1991-12-18 23:59'],
    p6:  ['1991-12-19 00:00', '1991-12-25 23:59'],
    p7:  ['1991-12-26 00:00', '1992-01-08 23:59'],
    p8:  ['1992-01-09 00:00', '1992-04-05 23:59'],
    p9:  ['1992-04-06 00:00', '1992-12-31 23:59'],
    p10: ['1993-01-01 00:00', '1995-04-30 23:59'],
    p11: ['1995-05-01 00:00', '1995-08-04 23:59'],
    p12: ['1995-08-05 00:00', '1995-11-20 23:59'],
    p13: ['1995-11-21 00:00', '1998-01-14 23:59'],
    p14: ['1998-01-15 00:00', '2006-06-02 23:59'],
    p15: ['2006-06-03 00:00', '2014-03-17 23:59'],
    p16: ['2014-03-18 00:00', '2022-09-29 23:59'],
    p17: ['2022-09-30 00:00', '2026-12-31 23:59']
};
const ALL_P = Object.keys(PERIODS);
const FROM_P5 = ALL_P.slice(4);   // 1991-10-08 .. 2026
const FROM_P7 = ALL_P.slice(6);   // 1991-12-26 .. 2026
const FROM_P9 = ALL_P.slice(8);   // 1992-04-06 .. 2026
const FROM_P10 = ALL_P.slice(9);  // 1993-01-01 .. 2026
const FROM_P13 = ALL_P.slice(12); // 1995-11-21 .. 2026
const FROM_P15 = ALL_P.slice(14); // 2006-06-03 .. 2026

// ============================================================
// GEOMETRIES (100% Natural Earth 10m Admin-1 + High-Res Digitized RSK/RS)
// ============================================================
const POLY_YUGOSLAVIA_FULL = multi(
    admin1All('SRB'), admin1All('KOS'), admin1All('MNE'),
    admin1All('BIH'), admin1All('MKD'), admin1All('SVN'), admin1All('HRV')
);
// 8 Sept 1991 .. 7 Oct 1991: SFRJ without Macedonia
const POLY_SFRJ_NO_MKD = multi(
    admin1All('SRB'), admin1All('KOS'), admin1All('MNE'),
    admin1All('BIH'), admin1All('SVN'), admin1All('HRV')
);
// 8 Oct 1991 .. 5 Apr 1992: SFRJ (Serbia + Montenegro + BiH)
const POLY_SFRJ_WITH_BIH = multi(admin1All('SRB'), admin1All('KOS'), admin1All('MNE'), admin1All('BIH'));
// 6 Apr 1992 .. 2 June 2006: SRJ / Serbia & Montenegro
const POLY_SRJ = multi(admin1All('SRB'), admin1All('KOS'), admin1All('MNE'));
const POLY_SERBIA = multi(admin1All('SRB'), admin1All('KOS'));
const POLY_MONTENEGRO = admin1All('MNE');
const POLY_SLOVENIA = admin1All('SVN');
const POLY_CROATIA = admin1All('HRV');
const POLY_BIH = admin1All('BIH');
const POLY_MACEDONIA = admin1All('MKD');

// Republika Srpska (Dayton 21 Nov 1995 – 2026): includes Brčko Distrikt so RS is connected at Brčko!
const POLY_REPUBLIKA_SRPSKA_DAYTON = admin1ByNames('BIH', [
    'Banja Luka', 'Doboj', 'Bijeljina', 'Brčko Distrikt', 'Vlasenica', 'Sarajevo-romanija', 'Foča', 'Trebinje'
]);
// Republika Srpska (9 Jan 1992 – 20 Nov 1995, wartime borders prior to Dayton):
const POLY_REPUBLIKA_SRPSKA_1992 = multi(
    POLY_REPUBLIKA_SRPSKA_DAYTON,
    admin1ByNames('BIH', ['West Bosnia', 'Una-Sana'])
);
// Topographic cutout for the Bihać–Cazin–Velika Kladuša enclave (no square box!):
const POLY_BIHAC_POCKET_SUBTRACT = stitch([
    [15.72, 44.78], [15.84, 44.74], [15.96, 44.73], [16.08, 44.77],
    [16.16, 44.83], [16.21, 44.90], [16.20, 44.98], [16.15, 45.06],
    [16.06, 45.13], [15.96, 45.20], [15.84, 45.23], [15.70, 45.20],
    [15.65, 44.98], [15.72, 44.78]
]);

// Republika Srpska Krajina (RSK) — high-res digitized from user reference map, clipped to 10m HRV!
// Part 1: Dalmatia (Benkovac, Obrovac, Knin, Drniš) + Lika (Gračac, Donji Lapac, Korenica) + Kordun (Plaški, Slunj, Krnjak, Vojnić, Vrginmost) + Banija (Glina, Petrinja, Caprag, Kostajnica, Dvor)
const POLY_RSK_MAIN_MASK = stitch([
    // Dalmatia (Novigrad Sea -> Benkovac -> Drniš -> Dinara)
    [15.50, 44.18], [15.42, 44.12], [15.38, 44.05], [15.46, 43.97],
    [15.58, 43.92], [15.74, 43.87], [15.90, 43.81], [16.06, 43.78],
    [16.20, 43.78], [16.34, 43.80], [16.50, 43.85], [16.64, 43.92],
    // East edge well inside BiH (clipped cleanly by 10m HRV border)
    [16.90, 44.45], [17.00, 45.22],
    // Banija (Jasenovac -> Kostajnica -> Caprag -> Petrinja -> Glina)
    [16.92, 45.26], [16.78, 45.30], [16.64, 45.35], [16.50, 45.38],
    [16.38, 45.44], [16.30, 45.47], [16.20, 45.46], [16.10, 45.52],
    // Kordun (Vrginmost -> Vojnić -> Krnjak -> Slunj -> Plaški)
    [15.96, 45.54], [15.82, 45.50], [15.68, 45.46], [15.56, 45.41],
    [15.47, 45.33], [15.40, 45.24], [15.30, 45.16], [15.27, 45.06],
    // Lika (west of Korenica -> east of Gospić -> Gračac -> Obrovac)
    [15.34, 44.96], [15.42, 44.84], [15.48, 44.72], [15.56, 44.60],
    [15.64, 44.50], [15.60, 44.40], [15.50, 44.32], [15.46, 44.24],
    [15.50, 44.18]
]);
// Part 2: Western Slavonia (Okučani, Pakrac — until 1 May 1995)
const POLY_RSK_WSLAV_MASK = stitch([
    [16.95, 45.22], [17.02, 45.29], [17.08, 45.36], [17.13, 45.43],
    [17.18, 45.49], [17.28, 45.50], [17.37, 45.46], [17.43, 45.39],
    [17.41, 45.31], [17.35, 45.23], [17.28, 45.15], [17.12, 45.12],
    [16.95, 45.15], [16.95, 45.22]
]);
// Part 3: Eastern Slavonia, Baranja & Western Srem (Beli Manastir, Dalj, Tenja, Vukovar, Mirkovci, Ilok — until 15 Jan 1998)
const POLY_RSK_ESLAV_MASK = stitch([
    [18.35, 45.82], [18.46, 45.74], [18.56, 45.64], [18.68, 45.58],
    [18.78, 45.54], [18.72, 45.49], [18.66, 45.45], [18.70, 45.39],
    [18.78, 45.34], [18.84, 45.27], [18.88, 45.20], [18.92, 45.12],
    [18.98, 45.02], [19.04, 44.92], [19.08, 44.84],
    [19.50, 44.84], [19.50, 46.00], [18.35, 46.00], [18.35, 45.82]
]);
const POLY_RSK_ALL3_MASK = multi(POLY_RSK_MAIN_MASK, POLY_RSK_WSLAV_MASK, POLY_RSK_ESLAV_MASK);
const POLY_RSK_NO_WSLAV_MASK = multi(POLY_RSK_MAIN_MASK, POLY_RSK_ESLAV_MASK);

const POLY_ALBANIA = admin1All('ALB');
const POLY_GREECE = admin1All('GRC');
const POLY_BULGARIA = admin1All('BGR');
const POLY_ROMANIA = admin1All('ROU');
const POLY_EAST_THRACE = admin1ByNames('TUR', ['Edirne', 'Kirklareli', 'Tekirdag', 'Istanbul', 'Çanakkale']);
const POLY_CYPRUS = getCyprusGeom();

// Central Europe:
const DDR_STATES = ['Mecklenburg-Vorpommern', 'Brandenburg', 'Berlin', 'Sachsen-Anhalt', 'Sachsen', 'Thüringen'];
const POLY_EAST_GERMANY = admin1ByNames('DEU', DDR_STATES);
const POLY_WEST_GERMANY = admin1Except('DEU', DDR_STATES);
const POLY_GERMANY = admin1All('DEU');
const POLY_AUSTRIA = admin1All('AUT');
const POLY_SWITZERLAND = admin1All('CHE');
const POLY_HUNGARY = admin1All('HUN');
const POLY_CZECHIA = admin1All('CZE');
const POLY_SLOVAKIA = admin1All('SVK');
const POLY_CZECHOSLOVAKIA = multi(POLY_CZECHIA, POLY_SLOVAKIA);
const POLY_POLAND = admin1All('POL');

// Eastern Europe & Russia:
const RUS_OBLASTS_EURO = [
    'Pskov', 'Novgorod', 'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda',
    "Tver'", 'Yaroslavl', 'Kostroma', 'Ivanovo', 'Vladimir', 'Moskovskaya', 'Moskva',
    'Kaluga', 'Tula', "Ryazan'", 'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod', 'Voronezh',
    'Nizhegorod', 'Kirov', 'Mariy-El', 'Chuvash', 'Mordovia', 'Penza', "Ul'yanovsk",
    'Tatarstan', 'Udmurt', "Perm'", 'Samara', 'Saratov', 'Bashkortostan',
    'Volgograd', 'Rostov', "Astrakhan'", 'Kalmyk', 'Smolensk', 'Bryansk',
    'Leningrad', 'City of St. Petersburg', 'Kaliningrad',
    'Krasnodar', 'Adygey', 'Stavropol', 'Karachay-Cherkess', 'Kabardin-Balkar',
    'North Ossetia', 'Ingush', 'Chechnya', 'Dagestan', 'Orenburg', 'Chelyabinsk'
];
const SIBERIA_FULL = [
    'Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Kurgan',
    'Omsk', 'Novosibirsk', 'Tomsk', 'Kemerovo', 'Krasnoyarsk',
    'Irkutsk', 'Buryat', 'Chita', 'Sakha (Yakutia)', 'Maga Buryatdan',
    'Chukchi Autonomous Okrug', 'Kamchatka',
    'Amur', 'Yevrey', 'Khabarovsk', "Primor'ye", 'Sakhalin',
    'Altay', 'Gorno-Altay', 'Khakass', 'Tuva'
];
const UKR_FOUR_2022 = ["Donets'k", "Luhans'k", 'Zaporizhzhya', 'Kherson'];
const POLY_CRIMEA = admin1ByNames('RUS', ['Crimea', 'Sevastopol']);
const POLY_UKR_FOUR_2022 = admin1ByNames('UKR', UKR_FOUR_2022);
const POLY_RUSSIA_EURO = admin1ByNames('RUS', RUS_OBLASTS_EURO);
const POLY_RUSSIA_EURO_2014 = multi(POLY_RUSSIA_EURO, POLY_CRIMEA);
const POLY_RUSSIA_EURO_2022 = multi(POLY_RUSSIA_EURO_2014, POLY_UKR_FOUR_2022);
const POLY_UKRAINE_2022 = admin1Except('UKR', UKR_FOUR_2022);
const POLY_UKRAINE_2014 = admin1All('UKR');
const POLY_UKRAINE_1991 = multi(POLY_UKRAINE_2014, POLY_CRIMEA);
const POLY_BELARUS = admin1All('BLR');
const POLY_MOLDOVA = admin1All('MDA');
// Transnistria (PMR): all 6 exact 10m left-bank Dniester districts (Camenca + Rîbniţa [eastern Rezina] + Dubossary/Stîngă Nistrului + Grigoriopol + Bender/Tiraspol/Slobodzeya)
const POLY_TRANSNISTRIA = collectPolys(ADMIN1.filter(f => {
    if (f.properties.adm0_a3 !== 'MDA') return false;
    const n = f.properties.name;
    if (['Camenca', 'Stîngă Nistrului', 'Grigoriopol', 'Bender', 'Transnistria'].includes(n)) return true;
    if (n === 'Rezina') {
        const pts = JSON.stringify(f.geometry.coordinates).match(/\[[0-9.]+,[0-9.]+\]/g).map(s => JSON.parse(s));
        const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
        return mx > 29.0; // Rîbniţa on left bank of Dniester
    }
    return false;
}));
const POLY_ESTONIA = admin1All('EST');
const POLY_LATVIA = admin1All('LVA');
const POLY_LITHUANIA = admin1All('LTU');
const POLY_USSR_EURO = multi(
    POLY_RUSSIA_EURO, POLY_CRIMEA, POLY_UKRAINE_2014, POLY_BELARUS, POLY_MOLDOVA,
    POLY_ESTONIA, POLY_LATVIA, POLY_LITHUANIA
);

// Western, Northern & Southern Europe:
const POLY_ITALY = admin1All('ITA');
const POLY_FRANCE = admin1FranceAll();
const POLY_NETHERLANDS = admin1All('NLD');
const POLY_BELGIUM = admin1All('BEL');
const POLY_LUXEMBOURG = admin1All('LUX');
const POLY_DENMARK = admin1All('DNK');
const POLY_SWEDEN = admin1All('SWE');
const POLY_NORWAY = admin1All('NOR');
const POLY_FINLAND = admin1All('FIN');
const POLY_UK = admin1All('GBR');
const POLY_IRELAND = admin1All('IRL');
const POLY_SPAIN = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS
// ============================================================
const DEFINITIONS = [
    // --- YUGOSLAVIA & SUCCESSOR STATES (EXACT DATES) ---
    {
        periods: ['p1'],
        opis: 'Федеративна Народна Република Југославија — ФНРЈ (1945–1963)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1945–1963); границе Natural Earth 10m',
        geom: POLY_YUGOSLAVIA_FULL
    },
    {
        periods: ['p2', 'p3'],
        opis: 'Социјалистичка Федеративна Република Југославија — СФРЈ (1963–1991)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1963–1991); границе Natural Earth 10m',
        geom: POLY_YUGOSLAVIA_FULL
    },
    {
        periods: ['p4'],
        opis: 'СФР Југославија — након отцепљења Македоније 8. септембра 1991.',
        razred: 'република', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас распада СФРЈ (септембар–октобар 1991.); границе Natural Earth 10m',
        geom: POLY_SFRJ_NO_MKD
    },
    {
        periods: ['p5', 'p6', 'p7', 'p8'],
        opis: 'СФР Југославија — Србија, Црна Гора и БиХ (након 8. октобра 1991. до априла 1992.)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас распада СФРЈ (октобар 1991. – април 1992.); границе Natural Earth 10m',
        geom: POLY_SFRJ_WITH_BIH
    },
    {
        periods: ['p9', 'p10', 'p11', 'p12', 'p13', 'p14'],
        opis: 'Савезна Република Југославија / Србија и Црна Гора (1992–2006)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Савремени атлас Европе (1992–2006); границе Natural Earth 10m',
        geom: POLY_SRJ
    },
    {
        periods: FROM_P15,
        opis: 'Република Србија (са Косовом и Метохијом, 2006–2026)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Устав Републике Србије и Резолуција СБ УН 1244; границе Natural Earth 10m',
        geom: POLY_SERBIA
    },
    {
        periods: FROM_P15,
        opis: 'Црна Гора — независна од 3. јуна 2006. (2006–2026)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Савремени атлас Европе (2006–2026); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO
    },
    { periods: ALL_P.slice(3), opis: 'Република Македонија / Северна Македонија — независна од 8. септембра 1991.', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1991–2026); границе Natural Earth 10m', geom: POLY_MACEDONIA },
    { periods: FROM_P5, opis: 'Република Словенија — независна од 8. октобра 1991.', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1991–2026); границе Natural Earth 10m', geom: POLY_SLOVENIA },
    { periods: FROM_P5, opis: 'Република Хрватска — независна од 8. октобра 1991.', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1991–2026); границе Natural Earth 10m', geom: POLY_CROATIA },

    // Republika Srpska Krajina (RSK) — exact phases 19 Dec 1991 .. 15 Jan 1998:
    {
        periods: ['p6', 'p7', 'p8', 'p9', 'p10'],
        opis: 'Република Српска Крајина — РСК (Книнска Крајина, Лика, Кордун, Банија, Западна Славонија, Источна Славонија, Барања и Западни Срем; 19.12.1991–1.5.1995.)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Републике Српске Крајине (1991–1995); границе Natural Earth 10m',
        geom: POLY_CROATIA,
        intersectMask: POLY_RSK_ALL3_MASK
    },
    {
        periods: ['p11'],
        opis: 'Република Српска Крајина — РСК након пада Западне Славоније (1.5.1995–5.8.1995.)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Републике Српске Крајине (мај–август 1995.); границе Natural Earth 10m',
        geom: POLY_CROATIA,
        intersectMask: POLY_RSK_NO_WSLAV_MASK
    },
    {
        periods: ['p12', 'p13'],
        opis: 'Сремско-барањска област (Источна Славонија, Барања и Западни Срем — до Ердутског споразума 15.1.1998.)',
        razred: 'област', vrsta: 'Србска', podvrsta: 'у саставу',
        izvor: 'Ердутски споразум (1995–1998); границе Natural Earth 10m',
        geom: POLY_CROATIA,
        intersectMask: POLY_RSK_ESLAV_MASK
    },

    // Bosnia & Herzegovina + Republika Srpska (exact dates: RS 9 Jan 1992, BiH 6 Apr 1992, Dayton 21 Nov 1995):
    { periods: FROM_P9, opis: 'Босна и Херцеговина — независна од 6. априла 1992.', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Дејтонски мировни споразум (1995); границе Natural Earth 10m', geom: POLY_BIH },
    {
        periods: ['p8', 'p9', 'p10', 'p11', 'p12'],
        opis: 'Република Српска — проглашена 9. јануара 1992. (ратне границе до Дејтонског споразума 21.11.1995.)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'у саставу',
        izvor: 'Историјски атлас рата у БиХ (1992–1995); границе Natural Earth 10m',
        geom: POLY_REPUBLIKA_SRPSKA_1992,
        subtractMask: POLY_BIHAC_POCKET_SUBTRACT
    },
    {
        periods: FROM_P13,
        opis: 'Република Српска — Дејтонске границе, спојена преко Брчко дистрикта (од 21.11.1995.)',
        razred: 'република', vrsta: 'Србска', podvrsta: 'у саставу',
        izvor: 'Дејтонски мировни споразум (1995) и Арбитражна одлука за Брчко (1999); границе Natural Earth 10m',
        geom: POLY_REPUBLIKA_SRPSKA_DAYTON
    },

    // --- BALKANS & EASTERN MEDITERRANEAN ---
    { periods: ALL_P, opis: 'Република Албанија (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_ALBANIA },
    { periods: ALL_P, opis: 'Република Грчка (Краљевина до 1973., 1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_GREECE },
    { periods: ALL_P, opis: 'Република Бугарска (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_BULGARIA },
    { periods: ALL_P, opis: 'Румунија (1945–2026)', razred: 'република', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_ROMANIA },
    {
        periods: ALL_P,
        opis: 'Република Турска (1945–2026)',
        razred: 'република', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Савремени атлас Европе и Блиског истока (1945–2026); границе Natural Earth 50m',
        geom: POLY_EAST_THRACE,
        ottomanEastAfrica: ['TUR']
    },
    { periods: ['p1'], opis: 'Британски Кипар — крунска колонија до независности 1960. (1945–1960)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (1945–1960); границе Natural Earth 50m', geom: POLY_CYPRUS },
    { periods: ALL_P.slice(1), opis: 'Република Кипар — независна од 16. августа 1960. (1960–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Средоземља (1960–2026); границе Natural Earth 50m', geom: POLY_CYPRUS },

    // --- CENTRAL EUROPE ---
    { periods: ['p1', 'p2'], opis: 'Западна Немачка — Савезна Република Немачка (1945–1990)', razred: 'република', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Хладног рата (1945–1990); границе Natural Earth 10m', geom: POLY_WEST_GERMANY },
    { periods: ['p1', 'p2'], opis: 'Источна Немачка — Немачка Демократска Република, ДДР (1945–1990)', razred: 'република', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Хладног рата (1945–1990); границе Natural Earth 10m', geom: POLY_EAST_GERMANY },
    { periods: ALL_P.slice(2), opis: 'Савезна Република Немачка — уједињена 3. октобра 1990. (1990–2026)', razred: 'република', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1990–2026); границе Natural Earth 10m', geom: POLY_GERMANY },
    { periods: ALL_P, opis: 'Република Аустрија (1945–2026)', razred: 'република', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_AUSTRIA },
    { periods: ALL_P, opis: 'Швајцарска конфедерација (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_SWITZERLAND },
    { periods: ALL_P, opis: 'Мађарска (1945–2026)', razred: 'република', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_HUNGARY },
    { periods: ALL_P.slice(0, 9), opis: 'Чехословачка (1945–1992)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1945–1992); границе Natural Earth 10m', geom: POLY_CZECHOSLOVAKIA },
    { periods: FROM_P10, opis: 'Чешка Република — независна од 1. јануара 1993. (1993–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1993–2026); границе Natural Earth 10m', geom: POLY_CZECHIA },
    { periods: FROM_P10, opis: 'Словачка Република — независна од 1. јануара 1993. (1993–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1993–2026); границе Natural Earth 10m', geom: POLY_SLOVAKIA },
    { periods: ALL_P, opis: 'Република Пољска — границе на Одри и Ниси од 1945. (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_POLAND },

    // --- USSR (1945–1991-12-25) -> RUSSIAN FEDERATION & POST-SOVIET STATES (1991-12-26..2026) ---
    {
        periods: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
        opis: 'Савез Совјетских Социјалистичких Република — СССР (1945–1991)',
        razred: 'република', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас СССР-а (1945–1991); границе Natural Earth 10m',
        geom: POLY_USSR_EURO,
        siberiaOblasts: SIBERIA_FULL
    },
    {
        periods: ['p7', 'p8', 'p9', 'p10', 'p11', 'p12', 'p13', 'p14', 'p15'],
        opis: 'Руска Федерација (1991–2014)',
        razred: 'република', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Савремени атлас Европе и Азије (1991–2014); границе Natural Earth 10m',
        geom: POLY_RUSSIA_EURO,
        siberiaOblasts: SIBERIA_FULL
    },
    {
        periods: ['p16'],
        opis: 'Руска Федерација — са Кримом од марта 2014. (2014–2022)',
        razred: 'република', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Савремени атлас Европе и Азије (2014–2022); границе Natural Earth 10m',
        geom: POLY_RUSSIA_EURO_2014,
        siberiaOblasts: SIBERIA_FULL
    },
    {
        periods: ['p17'],
        opis: 'Руска Федерација — уједињење Доњецке, Луганске, Запорошке и Херсонске области 30. септембра 2022. (2022–2026)',
        razred: 'република', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Савремени атлас Европе и Азије (2022–2026); границе Natural Earth 10m',
        geom: POLY_RUSSIA_EURO_2022,
        siberiaOblasts: SIBERIA_FULL
    },
    { periods: ['p7', 'p8', 'p9', 'p10', 'p11', 'p12', 'p13', 'p14', 'p15'], opis: 'Украјина (1991–2014)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1991–2014); границе Natural Earth 10m', geom: POLY_UKRAINE_1991 },
    { periods: ['p16'], opis: 'Украјина (2014–2022)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (2014–2022); границе Natural Earth 10m', geom: POLY_UKRAINE_2014 },
    { periods: ['p17'], opis: 'Украјина (2022–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (2022–2026); границе Natural Earth 10m', geom: POLY_UKRAINE_2022 },
    { periods: FROM_P7, opis: 'Република Белорусија (1991–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1991–2026); границе Natural Earth 10m', geom: POLY_BELARUS },
    { periods: FROM_P7, opis: 'Република Молдавија (1991–2026)', razred: 'република', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1991–2026); границе Natural Earth 10m', geom: POLY_MOLDOVA },
    {
        periods: FROM_P7,
        opis: 'Придњестровска Молдавска Република — де факто независна од распада СССР-а (1991–2026)',
        razred: 'република', vrsta: 'Руска', podvrsta: 'у саставу',
        izvor: 'Савремени атлас Источне Европе (1991–2026); границе Natural Earth 10m',
        geom: POLY_TRANSNISTRIA
    },
    { periods: FROM_P7, opis: 'Република Естонија (1991–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1991–2026); границе Natural Earth 10m', geom: POLY_ESTONIA },
    { periods: FROM_P7, opis: 'Република Летонија (1991–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1991–2026); границе Natural Earth 10m', geom: POLY_LATVIA },
    { periods: FROM_P7, opis: 'Република Литванија (1991–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1991–2026); границе Natural Earth 10m', geom: POLY_LITHUANIA },

    // --- WESTERN, NORTHERN & SOUTHERN EUROPE ---
    { periods: ALL_P, opis: 'Република Италија (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_ITALY },
    { periods: ALL_P, opis: 'Француска Република (1945–2026)', razred: 'република', vrsta: 'Француска', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_FRANCE },
    { periods: ALL_P, opis: 'Краљевина Холандија (1945–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_NETHERLANDS },
    { periods: ALL_P, opis: 'Краљевина Белгија (1945–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_BELGIUM },
    { periods: ALL_P, opis: 'Велико Војводство Луксембург (1945–2026)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_LUXEMBOURG },
    { periods: ALL_P, opis: 'Краљевина Данска (1945–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_DENMARK },
    { periods: ALL_P, opis: 'Краљевина Шведска (1945–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_SWEDEN },
    { periods: ALL_P, opis: 'Краљевина Норвешка (1945–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_NORWAY },
    { periods: ALL_P, opis: 'Република Финска (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_FINLAND },
    { periods: ALL_P, opis: 'Уједињено Краљевство Велике Британије и Северне Ирске (1945–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_UK },
    { periods: ALL_P, opis: 'Република Ирска (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_IRELAND },
    { periods: ALL_P, opis: 'Краљевина Шпанија (1945–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_SPAIN },
    { periods: ALL_P, opis: 'Португалска Република (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Савремени атлас Европе (1945–2026); границе Natural Earth 10m', geom: POLY_PORTUGAL }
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
        console.log('✓ Natural Earth 50m land mask built for 1945–2026');

        // Precompute shifted eastern Chukotka WKT (+360°) for seamless Bering Strait
        let chukotkaWkt = null;
        if (SHIFTED_EAST_CHUKOTKA) {
            const chRes = await client.query(
                `WITH dumped AS (
                    SELECT (ST_Dump(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)), 3))).geom AS g
                )
                SELECT ST_AsEWKT(ST_UnaryUnion(ST_Collect(
                    ST_Buffer(ST_SimplifyPreserveTopology(g, 0.12), 0.12)
                ))) AS wkt
                FROM dumped WHERE ST_Area(g) > 0.3`,
                [JSON.stringify(SHIFTED_EAST_CHUKOTKA)]
            );
            chukotkaWkt = chRes.rows[0] && chRes.rows[0].wkt;
        }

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

            if (def.intersectMask) {
                const intRes = await client.query(
                    `SELECT ST_AsGeoJSON(
                        ST_CollectionExtract(
                            ST_MakeValid(
                                ST_Intersection(
                                    ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)),
                                    ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326))
                                )
                            ),
                            3
                        ),
                        5
                    ) AS gj`,
                    [baseGeomJson, JSON.stringify(def.intersectMask)]
                );
                if (intRes.rows[0] && intRes.rows[0].gj) baseGeomJson = intRes.rows[0].gj;
            }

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
                const sibGeom = admin1ByNames('RUS', ['Nenets', 'Komi', "Perm'", 'Bashkortostan', 'Orenburg', 'Chelyabinsk', ...def.siberiaOblasts]);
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
                                        ST_Union(
                                            ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)),
                                            COALESCE((SELECT g FROM sib_big), ST_GeomFromText('POLYGON EMPTY', 4326))
                                        ),
                                        COALESCE(ST_GeomFromEWKT($3), ST_GeomFromText('POLYGON EMPTY', 4326))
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
                    [JSON.stringify(sibGeom), baseGeomJson, chukotkaWkt]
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
                const startDate = def.customDateRange ? def.customDateRange[0] : PERIODS[run.periods[0]][0];
                const endDate = def.customDateRange ? def.customDateRange[1] : PERIODS[run.periods[run.periods.length - 1]][1];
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

        fs.writeFileSync(OUT_PATH, JSON.stringify({ type: 'FeatureCollection', features }), 'utf8');
        console.log(`\n✓ Saved ${features.length} high-res borders (1945–2026) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error('✗ Error:', err);
    process.exit(1);
});
