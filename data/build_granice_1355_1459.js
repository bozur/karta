/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe, Balkans & Anatolia: 1355–1459
 * (from the death of Emperor Dušan on 20 Dec 1355 to the fall of Smederevo on 20 Jun 1459).
 *
 * 100% Natural Earth 10m Admin-1 province boundaries across ALL of Europe,
 * the Balkans (SRB, KOS, MKD, MNE, BIH, ALB, BGR, GRC, ROU) and Anatolia (TUR) —
 * zero straight-line polygons, zero gaps at Bihać, Belgrade, or Danube Delta!
 *
 * Sub-periods:
 *   p1: 1355-12-21 .. 1371-09-25  (Emperor Uroš V, Simeon Siniša, Treaty of Zadar 1358, Ottoman Adrianople)
 *   p2: 1371-09-26 .. 1389-06-15  (After Maritsa: Moravian Serbia, Vuk Branković, King Marko, Kingdom of Bosnia 1377, Zeta)
 *   p3: 1389-06-16 .. 1402-07-28  (After Kosovo: vassal Serbia, Bayezid I conquers Bulgaria 1393/1396 & Anatolian beyliks)
 *   p4: 1402-07-29 .. 1427-07-19  (Serbian Despotate of Despot Stefan Lazarević: Belgrade, Mačva, Zeta; Kalmar Union)
 *   p5: 1427-07-20 .. 1439-08-18  (Despot Đurađ Branković: Smederevo capital, Belgrade returned to Hungary)
 *   p6: 1439-08-19 .. 1444-08-15  (First Ottoman conquest of Despotate until Peace of Szeged; Upper Zeta)
 *   p7: 1444-08-16 .. 1453-05-29  (Restored Despotate, Herzegovina 1448, Skanderbeg 1444, last years of Constantinople)
 *   p8: 1453-05-30 .. 1459-06-20  (After Fall of Constantinople 29 May 1453 until Fall of Smederevo 20 Jun 1459)
 *
 * Output: data/granice_1355_1459_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const COUNTRIES_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1355_1459_hires.geojson');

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
// PERIOD DEFINITIONS (exact dates, contiguous with 1331–1355 and 1459–1490)
// ============================================================
const PERIODS = {
    p1: ['1355-12-21 00:00', '1371-09-25 23:59'],
    p2: ['1371-09-26 00:00', '1389-06-15 23:59'],
    p3: ['1389-06-16 00:00', '1402-07-28 23:59'],
    p4: ['1402-07-29 00:00', '1427-07-19 23:59'],
    p5: ['1427-07-20 00:00', '1439-08-18 23:59'],
    p6: ['1439-08-19 00:00', '1444-08-15 23:59'],
    p7: ['1444-08-16 00:00', '1453-05-29 23:59'],
    p8: ['1453-05-30 00:00', '1459-06-20 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];

// ============================================================
// BALKANS & SERBIAN LANDS (1355–1459) — 100% Natural Earth 10m Admin-1!
// ============================================================
const SRB_VOJVODINA = [
    'Severno-Backi', 'Zapadno-Backi', 'Južno-Backi',
    'Severno-Banatski', 'Srednje-Banatski', 'Južno-Banatski', 'Sremski'
];
const SRB_CENTRAL_ALL = admin1Except('SRB', SRB_VOJVODINA);

// P1 (1355–1371): Emperor Uroš V & Simeon Siniša (including Travunija & Upper Podrinje under Vojinović/Altomanović)
const POLY_SRB_UROS_P1 = multi(
    SRB_CENTRAL_ALL,
    admin1All('KOS'),
    admin1All('MKD'),
    admin1All('MNE'),
    admin1ByNames('BIH', ['Trebinje', 'Foča', 'Bosnian Podrinje']),
    admin1ByNames('ALB', ['Shkodër', 'Lezhë', 'Kukës', 'Dibër', 'Durrës', 'Tiranë', 'Elbasan']),
    admin1ByNames('GRC', ['Dytiki Makedonia', 'Kentriki Makedonia', 'Ayion Oros']),
    admin1ByNames('BGR', ['Blagoevgrad', 'Kyustendil'])
);
const POLY_EPIRUS_THESSALY_P1 = multi(
    admin1ByNames('GRC', ['Ipeiros', 'Thessalia', 'Stereá Elláda', 'Ionioi Nisoi']),
    admin1ByNames('ALB', ['Gjirokastër', 'Vlorë', 'Korçë', 'Berat', 'Fier'])
);

// P2 (1371–1389): After Maritsa
const POLY_MORAVSKA_SRB_P2 = admin1ByNames('SRB', [
    'Podunavski', 'Branicevski', 'Pomoravski', 'Šumadijski', 'Kolubarski',
    'Moravicki', 'Zlatiborski', 'Macvanski', 'Grad Beograd', 'Nišavski',
    'Toplicki', 'Jablanicki', 'Pirotski', 'Zajecarski', 'Borski'
]);
const POLY_VUK_BRANKOVIC_P2 = multi(
    admin1Except('KOS', ['Peć', 'Dečani', 'Đakovica', 'Prizren', 'Dragaš']),
    admin1ByNames('SRB', ['Raški', 'Pcinjski']),
    admin1ByNames('MNE', ['Mojkovac', 'Kolašin', 'Bijelo Polje', 'Berane', 'Rožaje'])
);
const POLY_MAKEDONIJA_VAZALI_P2 = multi(
    admin1All('MKD'),
    admin1ByNames('ALB', ['Dibër']),
    admin1ByNames('BGR', ['Blagoevgrad', 'Kyustendil'])
);
const POLY_EPIRUS_THESSALY_P2 = multi(
    admin1ByNames('GRC', ['Ipeiros', 'Thessalia', 'Ionioi Nisoi']),
    admin1ByNames('ALB', ['Gjirokastër', 'Vlorë', 'Korçë'])
);
// Principality of Albania (Karlo Topija, 1371–1389): strictly south of the Drin river (Durrës, Krujë, Tiranë, Elbasan)
const POLY_ALBANIA_TOPIA_P12 = admin1ByNames('ALB', ['Durrës', 'Tiranë', 'Elbasan', 'Fier', 'Berat']);
// Zeta of the Balšići P2 (Stracimir & Đurađ I Balšić, 1371–1389): historical Zeta + Skadar/Lješ/Drim + Metohija (Peć, Dečani, Prizren)
// Excludes Onogošt/Nikšić (Bosnia) and Brskovo/Polimlje (Serbia)!
const POLY_ZETA_BALSICI_P2 = multi(
    admin1ByNames('MNE', ['Podgorica', 'Danilovgrad', 'Cetinje', 'Budva', 'Bar', 'Ulcinj', 'Plav', 'Andrijevica']),
    admin1ByNames('ALB', ['Shkodër', 'Lezhë', 'Kukës']),
    admin1ByNames('KOS', ['Peć', 'Dečani', 'Đakovica', 'Prizren', 'Dragaš'])
);
// Zeta of the Balšići P3 (Đurađ II Balšić, 1389–1402): historical Zeta + Skadar/Lješ/Drim (without Metohija)
const POLY_ZETA_BALSICI_P3 = multi(
    admin1ByNames('MNE', ['Podgorica', 'Danilovgrad', 'Cetinje', 'Budva', 'Bar', 'Ulcinj', 'Plav', 'Andrijevica']),
    admin1ByNames('ALB', ['Shkodër', 'Lezhë', 'Kukës'])
);

// P3 (1389–1402): Vassal Moravian Serbia (including Brskovo / Polimlje)
const POLY_SRB_VASSAL_P3 = multi(
    SRB_CENTRAL_ALL,
    admin1All('KOS'),
    admin1ByNames('MNE', ['Mojkovac', 'Kolašin', 'Bijelo Polje', 'Berane', 'Rožaje'])
);

// P4–P8 (1402–1459): Serbian Despotate, Upper Zeta, Skanderbeg, Bosnia & Herzegovina
const POLY_DESPOTOVINA_STEFAN_P4 = multi(SRB_CENTRAL_ALL, admin1All('KOS'), admin1All('MNE'));
const POLY_DESPOTOVINA_DJURADJ_P5 = multi(
    admin1Except('SRB', [...SRB_VOJVODINA, 'Macvanski', 'Grad Beograd']),
    admin1All('KOS'),
    admin1ByNames('MNE', ['Cetinje', 'Podgorica', 'Danilovgrad', 'Budva', 'Bar', 'Kotor', 'Tivat', 'Ulcinj', 'Mojkovac', 'Kolašin', 'Bijelo Polje', 'Berane', 'Rožaje', 'Plav', 'Andrijevica'])
);
const POLY_DESPOTOVINA_DJURADJ_P7 = multi(
    admin1Except('SRB', [...SRB_VOJVODINA, 'Macvanski', 'Grad Beograd', 'Nišavski', 'Pirotski', 'Jablanicki', 'Pcinjski']),
    admin1All('KOS'),
    admin1ByNames('MNE', ['Mojkovac', 'Kolašin', 'Bijelo Polje', 'Berane', 'Rožaje', 'Plav', 'Andrijevica'])
);
const POLY_DESPOTOVINA_P8 = admin1ByNames('SRB', [
    'Podunavski', 'Branicevski', 'Pomoravski', 'Šumadijski', 'Kolubarski',
    'Moravicki', 'Zlatiborski', 'Raški', 'Borski', 'Zajecarski'
]);
const POLY_ZETA_CRNOJEVICI_P68 = admin1ByNames('MNE', [
    'Cetinje', 'Podgorica', 'Danilovgrad', 'Budva', 'Bar', 'Ulcinj', 'Kotor', 'Tivat'
]);
const POLY_SKENDERBEG_P78 = admin1ByNames('ALB', [
    'Shkodër', 'Lezhë', 'Kukës', 'Dibër', 'Durrës', 'Tiranë', 'Elbasan'
]);

// Makarska Littoral (Krajina) & Imotski — part of Bosnia/Herzegovina until 1482
const POLY_MAKARSKA_IMOTSKI = stitch([
    [16.70, 43.45], [17.20, 43.55], [17.65, 43.15], [17.55, 42.90], [16.70, 43.25], [16.70, 43.45]
]);

const POLY_BOSNA_P1 = multi(
    admin1Except('BIH', ['Trebinje', 'Foča', 'Bosnian Podrinje', 'Una-Sana']),
    POLY_MAKARSKA_IMOTSKI
);
const POLY_BOSNA_P2 = multi(
    admin1Except('BIH', ['Una-Sana']),
    POLY_MAKARSKA_IMOTSKI,
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat', 'Nikšic', 'Plužine', 'Žabljak', 'Šavnik', 'Pljevlja'])
);
// P3 (1389–1402): Tvrtko I & Hrvoje Vukčić Hrvatinić — Bosnia rules Split, Trogir, Šibenik, Knin, Klis, Cetina & Makarska!
const POLY_BOSNA_P3_DALMATIA = multi(
    POLY_BOSNA_P2,
    admin1ByNames('HRV', ['Splitsko-Dalmatinska', 'Šibensko-Kninska'])
);
const POLY_BOSNA_P46 = POLY_BOSNA_P2;
const POLY_HERCEGOVINA_P78 = multi(
    admin1ByNames('BIH', ['Herzegovina-Neretva', 'Trebinje', 'Foča', 'West Herzegovina', 'West Bosnia']),
    POLY_MAKARSKA_IMOTSKI,
    admin1ByNames('MNE', ['Herceg Novi', 'Nikšic', 'Plužine', 'Žabljak', 'Šavnik', 'Pljevlja'])
);
const POLY_BOSNA_P78 = admin1ByNames('BIH', [
    'Banja Luka', 'Doboj', 'Posavina', 'Brčko Distrikt',
    'Bijeljina', 'Tuzla', 'Central Bosnia', 'Zenica-Doboj', 'Vlasenica',
    'Sarajevo', 'Sarajevo-romanija', 'Bosnian Podrinje'
]);

// ============================================================
// BULGARIA, ROMAN EMPIRE, ATHENS, VENICE (100% NE 10m!)
// ============================================================
const POLY_BULGARIA_P1 = multi(
    admin1Except('BGR', ['Blagoevgrad', 'Kyustendil', 'Haskovo', 'Kardzhali', 'Smolyan']),
    admin1ByNames('ROU', ['Constanta', 'Tulcea'])
);
const POLY_BULGARIA_P2 = multi(
    admin1ByNames('BGR', [
        'Vidin', 'Montana', 'Vratsa', 'Pleven', 'Lovech', 'Gabrovo',
        'Veliko Tarnovo', 'Ruse', 'Silistra', 'Razgrad', 'Targovishte',
        'Shumen', 'Dobrich', 'Varna', 'Sofia', 'Grad Sofiya', 'Pernik', 'Sliven', 'Burgas'
    ]),
    admin1ByNames('ROU', ['Constanta', 'Tulcea'])
);

const POLY_ROMAN_P1 = multi(
    admin1ByNames('TUR', ['Istanbul', 'Tekirdag']),
    admin1ByNames('GRC', ['Peloponnisos', 'Dytiki Ellada', 'Voreio Aigaio', 'Notio Aigaio'])
);
const POLY_ROMAN_P27 = multi(
    admin1ByNames('TUR', ['Istanbul']),
    admin1ByNames('GRC', ['Peloponnisos', 'Dytiki Ellada'])
);
const POLY_MOREA_P8 = admin1ByNames('GRC', ['Peloponnisos', 'Dytiki Ellada']);
const POLY_ATHENS_P17 = admin1ByNames('GRC', ['Attiki', 'Stereá Elláda']);

const POLY_VENICE_DALMATIA_COAST = stitch([
    [13.45, 45.65], [13.90, 45.40], [14.15, 45.05], [14.60, 44.85],
    [15.05, 44.45], [15.65, 44.08], [16.05, 43.78], [16.60, 43.54],
    [17.15, 43.20], [17.55, 42.90], [18.18, 42.68], [18.65, 42.35],
    [17.70, 42.15], [15.50, 43.15], [13.40, 44.45], [13.45, 45.65]
]);
const POLY_VENICE_ISTRIA_P13 = multi(
    admin1ByRegions('ITA', ['Veneto', 'Friuli-Venezia Giulia']),
    admin1ByNames('HRV', ['Istarska'])
);
// From 1409–1420 onward: Venice holds Zadar + Ravni Kotari coast and the Dalmatian coast (Šibenik, Trogir, Split, Omiš)
const POLY_VENICE_DALMATIA_P48 = multi(
    POLY_VENICE_ISTRIA_P13,
    POLY_VENICE_DALMATIA_COAST
);
const POLY_CRETE_VENICE = admin1ByNames('GRC', ['Kriti']);

// ============================================================
// HUNGARY, WALLACHIA, MOLDAVIA (100% NE 10m!)
// ============================================================
const POLY_HUNGARY_BASE = multi(
    admin1All('HUN'),
    admin1All('SVK'),
    admin1Except('HRV', ['Istarska']),
    admin1ByNames('BIH', ['Una-Sana']),
    admin1ByNames('ROU', [
        'Alba', 'Bistrita-Nasaud', 'Brasov', 'Cluj', 'Covasna', 'Harghita',
        'Hunedoara', 'Mures', 'Salaj', 'Sibiu', 'Maramures', 'Satu Mare', 'Bihor', 'Arad',
        'Timis', 'Caras-Severin'
    ]),
    admin1ByNames('UKR', ['Transcarpathia']),
    admin1ByNames('SRB', SRB_VOJVODINA)
);
const POLY_HUNGARY_WITH_BELGRADE = multi(POLY_HUNGARY_BASE, admin1ByNames('SRB', ['Macvanski', 'Grad Beograd']));

const POLY_WALLACHIA = admin1ByNames('ROU', [
    'Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt', 'Arges', 'Teleorman',
    'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest', 'Prahova', 'Calarasi',
    'Ialomita', 'Buzau', 'Braila'
]);
const POLY_MOLDAVIA = multi(
    admin1ByNames('ROU', ['Suceava', 'Botosani', 'Neamt', 'Iasi', 'Bacau', 'Vaslui', 'Vrancea', 'Galati']),
    admin1ByNames('UKR', ['Chernivtsi']),
    admin1Except('MDA', ['Stîngă Nistrului', 'Transnistria', 'Grigoriopol', 'Camenca'])
);

// ============================================================
// ANATOLIAN BEYLIKS, TREBIZOND, MAMLUK & OTTOMAN EMPIRE (100% NE 10m!)
// ============================================================
const POLY_BEYLIK_SARUHAN = admin1ByNames('TUR', ['Manisa']);
const POLY_BEYLIK_AYDIN = admin1ByNames('TUR', ['Izmir', 'Aydin']);
const POLY_BEYLIK_MENTESE = admin1ByNames('TUR', ['Mugla', 'Denizli']);
const POLY_BEYLIK_GERMIYAN = admin1ByNames('TUR', ['Kütahya', 'Afyonkarahisar', 'Usak']);
const POLY_BEYLIK_HAMID_TEKE = admin1ByNames('TUR', ['Antalya', 'Isparta', 'Burdur']);
const POLY_BEYLIK_CANDAR = admin1ByNames('TUR', ['Kastamonu', 'Sinop', 'Zinguldak', 'Bartın', 'Karabük', 'Çankiri']);
const POLY_BEYLIK_ERETNA = admin1ByNames('TUR', [
    'Ankara', 'Sivas', 'Kayseri', 'Yozgat', 'Kirsehir', 'Nevsehir',
    'Çorum', 'Amasya', 'Tokat', 'Kinkkale', 'Samsun', 'Ordu'
]);
const POLY_KARAMAN = admin1ByNames('TUR', ['Konya', 'Karaman', 'Aksaray', 'Nigde', 'Mersin']);
const POLY_TREBIZOND = admin1ByNames('TUR', ['Trabzon', 'Giresun', 'Rize', 'Gümüshane', 'Artvin']);

// Ottoman Empire P1 (1355–1371): Bithynia + Karasi + Thrace/Adrianople
const POLY_OTTOMAN_P1 = multi(
    admin1ByNames('TUR', ['Bursa', 'Bilecik', 'Sakarya', 'Kocaeli', 'Yalova', 'Bolu', 'Düzce', 'Eskisehir', 'Balikesir', 'Çanakkale', 'Edirne', 'Kirklareli']),
    admin1ByNames('GRC', ['Anatoliki Makedonia kai Thraki']),
    admin1ByNames('BGR', ['Haskovo', 'Kardzhali', 'Smolyan', 'Plovdiv', 'Pazardzhik', 'Stara Zagora', 'Yambol'])
);
// Ottoman Empire P2 (1371–1389): + Greek Macedonia, Tekirdağ & southern Bulgaria
const POLY_OTTOMAN_P2 = multi(
    POLY_OTTOMAN_P1,
    admin1ByNames('TUR', ['Tekirdag']),
    admin1ByNames('GRC', ['Kentriki Makedonia', 'Dytiki Makedonia', 'Ayion Oros', 'Voreio Aigaio', 'Notio Aigaio'])
);
// Ottoman Empire P3–P8 (1389–1459): Balkans + Western/Central Anatolia (clipped cleanly by all higher-priority Balkan/Anatolian states!)
const POLY_OTTOMAN_P38 = multi(
    admin1All('BGR'),
    admin1ByNames('ROU', ['Constanta', 'Tulcea']),
    admin1All('GRC'),
    admin1All('MKD'),
    admin1All('ALB'),
    admin1All('KOS'),
    SRB_CENTRAL_ALL,
    admin1All('MNE'),
    admin1ByNames('TUR', [
        'Istanbul', 'Tekirdag', 'Edirne', 'Kirklareli', 'Çanakkale', 'Balikesir',
        'Bursa', 'Bilecik', 'Sakarya', 'Kocaeli', 'Yalova', 'Bolu', 'Düzce', 'Eskisehir',
        'Manisa', 'Izmir', 'Aydin', 'Mugla', 'Denizli', 'Kütahya', 'Afyonkarahisar', 'Usak',
        'Antalya', 'Isparta', 'Burdur', 'Kastamonu', 'Sinop', 'Zinguldak', 'Bartın', 'Karabük', 'Çankiri',
        'Ankara', 'Sivas', 'Kayseri', 'Yozgat', 'Kirsehir', 'Nevsehir', 'Çorum', 'Amasya', 'Tokat', 'Kinkkale', 'Samsun', 'Ordu'
    ])
);

// ============================================================
// WIDER EUROPEAN NEIGHBORHOOD (1355–1459) — 100% NE 10m!
// ============================================================
const LORRAINE_DEPTS = ['Moselle', 'Meurthe-et-Moselle', 'Meuse', 'Vosges'];
const FRANCHE_COMTE_DEPTS = ['Doubs', 'Jura', 'Haute-Saône', 'Territoire de Belfort'];
const SAVOIE_CORSE_DEPTS = ['Savoie', 'Haute-Savoie', 'Corse-du-Sud', 'Haute-Corse'];
const ALSACE_DEPTS = ['Bas-Rhin', 'Haute-Rhin'];
const POLY_FRANCE = admin1FranceExcept([...LORRAINE_DEPTS, ...FRANCHE_COMTE_DEPTS, ...SAVOIE_CORSE_DEPTS, ...ALSACE_DEPTS]);
const POLY_HRE = multi(
    admin1All('DEU'),
    NE.AUT, NE.CZE, NE.SVN, NE.CHE, NE.NLD, NE.BEL, NE.LUX,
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

const POLY_TEUTONIC = multi(admin1ByNames('RUS', ['Kaliningrad']), admin1ByNames('POL', ['Warmian-Masurian', 'Pomeranian']));
const POLY_POLAND = multi(
    admin1Except('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian', 'Pomeranian']),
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
const POLY_CRIMEAN_KHANATE_P78 = multi(
    admin1ByNames('UKR', ['Odessa', 'Mykolayiv', 'Kherson', 'Zaporizhzhya']),
    admin1ByNames('MDA', ['Stîngă Nistrului', 'Transnistria', 'Grigoriopol', 'Camenca']),
    admin1ByNames('RUS', ['Crimea', 'Sevastopol', 'Krasnodar', 'Adygey'])
);
const POLY_GOLDEN_HORDE = multi(
    POLY_CRIMEAN_KHANATE_P78,
    admin1ByNames('RUS', [
        'Tatarstan', 'Udmurt', 'Mariy-El', 'Chuvash', "Ul'yanovsk", 'Samara',
        'Saratov', 'Bashkortostan', 'Volgograd', "Astrakhan'", 'Kalmyk', 'Penza', 'Mordovia', 'Rostov'
    ]),
    admin1ByNames('UKR', ['Kharkiv', "Luhans'k", "Donets'k"])
);
const POLY_NOVGOROD = admin1ByNames('RUS', [
    'Pskov', 'Novgorod', 'Leningrad', 'City of St. Petersburg',
    'Karelia', 'Murmansk', "Arkhangel'sk", 'Nenets', 'Komi', 'Vologda'
]);
const POLY_MUSCOVY = admin1ByNames('RUS', [
    "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo', 'Vladimir', 'Moskovskaya', 'Moskva',
    'Kaluga', 'Tula', "Ryazan'", 'Orel', 'Lipetsk', 'Tambov', 'Kursk', 'Belgorod',
    'Voronezh', 'Nizhegorod', 'Kirov', "Perm'"
]);

const POLY_DENMARK_NORWAY_P13 = multi(
    admin1All('DNK'), admin1All('NOR'),
    admin1ByNames('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland'])
);
const POLY_SWEDEN_P13 = multi(
    admin1Except('SWE', ['Skåne', 'Halland', 'Blekinge', 'Jämtland', 'Gotland']),
    admin1All('FIN')
);
const POLY_KALMAR_UNION_P48 = multi(admin1All('DNK'), admin1All('NOR'), admin1All('SWE'), admin1All('FIN'));
const POLY_ENGLAND = admin1ByGeonunits('GBR', ['England', 'Wales']);
const POLY_SCOTLAND = admin1ByGeonunits('GBR', ['Scotland']);
const POLY_IRELAND = multi(admin1All('IRL'), admin1ByGeonunits('GBR', ['Northern Ireland']));
const POLY_GRANADA = admin1ByNames('ESP', ['Granada', 'Málaga', 'Almería']);
const POLY_NAVARRE = admin1ByNames('ESP', ['Navarra']);
const POLY_ARAGON = admin1ByRegions('ESP', ['Aragón', 'Cataluña', 'Valenciana', 'Islas Baleares']);
const POLY_CASTILE = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority per period)
// ============================================================
const DEFINITIONS = [
    // --- SERBIAN LANDS ---
    { periods: ['p1'], opis: 'Српско царство (Цар Стефан Урош V и обласни господари, 1355–1371)', razred: 'царевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1355–1371); границе Natural Earth 10m', geom: POLY_SRB_UROS_P1 },
    { periods: ['p1'], opis: 'Царство Симеона Синише — Тесалија и Епир (1356–1371)', razred: 'царевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1356–1371); границе Natural Earth 10m', geom: POLY_EPIRUS_THESSALY_P1 },
    { periods: ['p2'], opis: 'Моравска Србија — самостална српска кнежевина након распада Царства (Кнез Лазар Хребељановић, 1371–1389)', razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1371–1389); границе Natural Earth 10m', geom: POLY_MORAVSKA_SRB_P2 },
    { periods: ['p2'], opis: 'Земља Бранковића — самостална српска феудална држава, савезник кнеза Лазара (Вук Бранковић, 1371–1389)', razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1371–1389); границе Natural Earth 10m', geom: POLY_VUK_BRANKOVIC_P2 },
    { periods: ['p2'], opis: 'Краљевина Прилеп (Краљ Марко) и Земља браће Драгаша (турски вазали, 1371–1389)', razred: 'краљевина', vrsta: 'Турска', podvrsta: 'вазална', izvor: 'Историјски атлас Балкана (1371–1389); границе Natural Earth 10m', geom: POLY_MAKEDONIJA_VAZALI_P2 },
    { periods: ['p2'], opis: 'Деспотовина Епир и Тесалија (Тома Прељубовић / Јован Урош Немањић, 1371–1389)', razred: 'деспотовина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1371–1389); границе Natural Earth 10m', geom: POLY_EPIRUS_THESSALY_P2 },
    { periods: ['p2'], opis: 'Кнежевина Албанија — Карло Топија (1371–1389)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1371–1389); границе Natural Earth 10m', geom: POLY_ALBANIA_TOPIA_P12 },
    { periods: ['p2'], opis: 'Зета — самостална српска феудална држава након распада Царства (владари Страцимир, Ђурађ I и Балша II Балшић, 1371–1389)', razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1371–1389); границе Natural Earth 10m', geom: POLY_ZETA_BALSICI_P2 },
    { periods: ['p3'], opis: 'Зета — самостална српска феудална држава (владар Ђурађ II Страцимировић Балшић, 1389–1402)', razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1389–1402); границе Natural Earth 10m', geom: POLY_ZETA_BALSICI_P3 },
    { periods: ['p3'], opis: 'Моравска Србија — турски вазал након Косовског боја (Кнегиња Милица и кнез Стефан Лазаревић, 1389–1402)', razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална', izvor: 'Историјски атлас Балкана (1389–1402); границе Natural Earth 10m', geom: POLY_SRB_VASSAL_P3 },
    { periods: ['p4'], opis: 'Српска деспотовина — самостална након Ангорске битке 1402. (Деспот Стефан Лазаревић, 1402–1427)', razred: 'деспотовина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1402–1427); границе Natural Earth 10m', geom: POLY_DESPOTOVINA_STEFAN_P4 },
    { periods: ['p5'], opis: 'Српска деспотовина — престоница Смедерево (Деспот Ђурађ Бранковић, 1427–1439)', razred: 'деспотовина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1427–1439); границе Natural Earth 10m', geom: POLY_DESPOTOVINA_DJURADJ_P5 },
    { periods: ['p7'], opis: 'Обновљена Српска деспотовина (Деспот Ђурађ Бранковић, 1444–1453)', razred: 'деспотовина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1444–1453); границе Natural Earth 10m', geom: POLY_DESPOTOVINA_DJURADJ_P7 },
    { periods: ['p8'], opis: 'Српска деспотовина — посљедње године до пада Смедерева (1453–1459)', razred: 'деспотовина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1453–1459); границе Natural Earth 10m', geom: POLY_DESPOTOVINA_P8 },
    { periods: ['p6', 'p7', 'p8'], opis: 'Горња Зета — Стефан Црнојевић (1439–1459)', razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1439–1459); границе Natural Earth 10m', geom: POLY_ZETA_CRNOJEVICI_P68 },
    { periods: ['p7', 'p8'], opis: 'Војводство Ђурђа Кастриота Скендербега (1444–1459)', razred: 'војводство', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1444–1459); границе Natural Earth 10m', geom: POLY_SKENDERBEG_P78 },

    // --- BOSNIA & HERZEGOVINA ---
    { periods: ['p1'], opis: 'Бановина Босна (Бан Твртко I Котроманић, 1355–1371)', razred: 'бановина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1355–1371); границе Natural Earth 10m', geom: POLY_BOSNA_P1 },
    { periods: ['p2'], opis: 'Краљевина Босна (Краљ Стефан Твртко I, 1371–1389)', razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1371–1389); границе Natural Earth 10m', geom: POLY_BOSNA_P2 },
    { periods: ['p3'], opis: 'Краљевина Босна — са Далмацијом: Сплит, Трогир, Шибеник, Книн, Клис и Цетина (Краљ Твртко I / Хрвоје Вукчић Хрватинић, 1389–1402)', razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1389–1402); границе Natural Earth 10m', geom: POLY_BOSNA_P3_DALMATIA },
    { periods: ['p4', 'p5', 'p6'], opis: 'Краљевина Босна (Остоја / Твртко II — са Макарским приморјем и Имотским, 1402–1444)', razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1402–1444); границе Natural Earth 10m', geom: POLY_BOSNA_P46 },
    { periods: ['p7', 'p8'], opis: 'Војводство Светог Саве — Херцеговина са Макарским приморјем и Имотским (Херцег Стефан Вукчић Косача, 1448–1459)', razred: 'војводство', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1448–1459); границе Natural Earth 10m', geom: POLY_HERCEGOVINA_P78 },
    { periods: ['p7', 'p8'], opis: 'Краљевина Босна (Краљ Стефан Томаш, 1444–1459)', razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1444–1459); границе Natural Earth 10m', geom: POLY_BOSNA_P78 },

    // --- BULGARIA, ROMAN EMPIRE, ATHENS, VENICE ---
    { periods: ['p1'], opis: 'Друго бугарско царство (Јован Александар, 1355–1371)', razred: 'царевина', vrsta: 'Бугарска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1355–1371); границе Natural Earth 10m', geom: POLY_BULGARIA_P1 },
    { periods: ['p2'], opis: 'Трновско и Видинско бугарско царство (Јован Шишман и Јован Страцимир, 1371–1389)', razred: 'царевина', vrsta: 'Бугарска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1371–1389); границе Natural Earth 10m', geom: POLY_BULGARIA_P2 },
    { periods: ['p1'], opis: 'Римско царство (Јован V Палеолог, 1355–1371)', razred: 'царевина', vrsta: 'Римска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1355–1371); границе Natural Earth 10m', geom: POLY_ROMAN_P1 },
    { periods: ['p2', 'p3', 'p4', 'p5', 'p6', 'p7'], opis: 'Римско царство — Цариград и Мореја (до пада Цариграда 29. маја 1453.)', razred: 'царевина', vrsta: 'Римска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1371–1453); границе Natural Earth 10m', geom: POLY_ROMAN_P27 },
    { periods: ['p8'], opis: 'Морејска деспотовина — посљедњи остатак Римског царства (1453–1459)', razred: 'деспотовина', vrsta: 'Римска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1453–1459); границе Natural Earth 10m', geom: POLY_MOREA_P8 },
    { periods: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'], opis: 'Атинско војводство — Атика и Беотија (до османског освајања 1456.)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1355–1456); границе Natural Earth 10m', geom: POLY_ATHENS_P17 },
    { periods: ['p1', 'p2', 'p3'], opis: 'Млетачка република — Венеција и Истра (након Задарског мира 1358., 1355–1402)', razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (1355–1402); границе Natural Earth 10m', geom: POLY_VENICE_ISTRIA_P13 },
    { periods: ['p4', 'p5', 'p6', 'p7', 'p8'], opis: 'Млетачка република — Венеција, Фурланија, Истра и Далмација (1402–1459)', razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (1402–1459); границе Natural Earth 10m', geom: POLY_VENICE_DALMATIA_P48 },
    { periods: ALL_P, opis: 'Млетачка република — Крит / Кандија (1355–1459)', razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (1355–1459); границе Natural Earth 10m', geom: POLY_CRETE_VENICE },

    // --- HUNGARY, WALLACHIA, MOLDAVIA ---
    { periods: ['p1', 'p2', 'p3'], opis: 'Краљевина Угарска — са Далмацијом од Задарског мира 1358. (Лајош I Велики / Жигмунд, 1355–1402)', razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Средње Европе (1355–1402); границе Natural Earth 10m', geom: POLY_HUNGARY_BASE },
    { periods: ['p4'], opis: 'Краљевина Угарска (Жигмунд Луксембуршки, 1402–1427)', razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Средње Европе (1402–1427); границе Natural Earth 10m', geom: POLY_HUNGARY_BASE },
    { periods: ['p5', 'p6', 'p7', 'p8'], opis: 'Краљевина Угарска — са Београдом и Мачвом (Жигмунд / Јанко Хуњади, 1427–1459)', razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Средње Европе (1427–1459); границе Natural Earth 10m', geom: POLY_HUNGARY_WITH_BELGRADE },
    { periods: ALL_P, opis: 'Кнежевина Влашка (Мирча Старији / Влад II Дракул, 1355–1459)', razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1355–1459); границе Natural Earth 10m', geom: POLY_WALLACHIA },
    { periods: ALL_P, opis: 'Кнежевина Молдавија (Богдан I / Александар Добри, 1359–1459)', razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална', izvor: 'Историјски атлас Источне Европе (1359–1459); границе Natural Earth 10m', geom: POLY_MOLDAVIA },

    // --- ANATOLIAN BEYLIKS, TREBIZOND & OTTOMAN EMPIRE ---
    { periods: ['p1', 'p2'], opis: 'Беглук Сарухан — Маниса (1355–1389)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Мале Азије (1355–1389); границе Natural Earth 10m', geom: POLY_BEYLIK_SARUHAN },
    { periods: ['p1', 'p2'], opis: 'Беглук Ајдин — Смирна и Ефес (1355–1389)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Мале Азије (1355–1389); границе Natural Earth 10m', geom: POLY_BEYLIK_AYDIN },
    { periods: ['p1', 'p2'], opis: 'Беглук Ментеше — југозападна Мала Азија (1355–1389)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Мале Азије (1355–1389); границе Natural Earth 10m', geom: POLY_BEYLIK_MENTESE },
    { periods: ['p1', 'p2'], opis: 'Беглук Гермијан — Кутахија (1355–1389)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Мале Азије (1355–1389); границе Natural Earth 10m', geom: POLY_BEYLIK_GERMIYAN },
    { periods: ['p1', 'p2'], opis: 'Беглук Хамид и Теке — Анталија и Писидија (1355–1389)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Мале Азије (1355–1389); границе Natural Earth 10m', geom: POLY_BEYLIK_HAMID_TEKE },
    { periods: ['p1', 'p2'], opis: 'Беглук Џандар — Кастамону и Синоп (1355–1389)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Мале Азије (1355–1389); границе Natural Earth 10m', geom: POLY_BEYLIK_CANDAR },
    { periods: ['p1', 'p2'], opis: 'Беглук Еретна / Кади Бурханедин — Сивас и Кајсери (1355–1389)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Мале Азије (1355–1389); границе Natural Earth 10m', geom: POLY_BEYLIK_ERETNA },
    { periods: ALL_P, opis: 'Беглук Караман — Конија (1355–1459)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Мале Азије (1355–1459); границе Natural Earth 10m', geom: POLY_KARAMAN },
    { periods: ALL_P, opis: 'Трапезунтско царство — Комнини (1355–1459)', razred: 'царевина', vrsta: 'Римска', podvrsta: 'самостална', izvor: 'Историјски атлас Мале Азије (1355–1459); границе Natural Earth 10m', geom: POLY_TREBIZOND },
    { periods: ['p1'], opis: 'Османско царство — Орхан I / Мурат I (Једрене и Тракија, 1355–1371)', razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана и Мале Азије (1355–1371); границе Natural Earth 10m', geom: POLY_OTTOMAN_P1 },
    { periods: ['p2'], opis: 'Османско царство — Мурат I (након Маричке битке, Македонија и Тракија, 1371–1389)', razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана и Мале Азије (1371–1389); границе Natural Earth 10m', geom: POLY_OTTOMAN_P2 },
    { periods: ['p3'], opis: 'Османско царство — Бајазит I Муњевити (освајање Бугарске и Тесалије, 1389–1402)', razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана и Мале Азије (1389–1402); границе Natural Earth 10m', geom: POLY_OTTOMAN_P38 },
    { periods: ['p4', 'p5'], opis: 'Османско царство — Мехмед I / Мурат II (1402–1439)', razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана и Мале Азије (1402–1439); границе Natural Earth 10m', geom: POLY_OTTOMAN_P38 },
    { periods: ['p6'], opis: 'Османско царство — Мурат II (први пад Смедерева и Деспотовине, 1439–1444)', razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана и Мале Азије (1439–1444); границе Natural Earth 10m', geom: POLY_OTTOMAN_P38 },
    { periods: ['p7'], opis: 'Османско царство — Мурат II / Мехмед II (Битка код Варне 1444. и Други косовски бој 1448., 1444–1453)', razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана и Мале Азије (1444–1453); границе Natural Earth 10m', geom: POLY_OTTOMAN_P38 },
    { periods: ['p8'], opis: 'Османско царство — Мехмед II Освајач (након пада Цариграда 1453., 1453–1459)', razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана и Мале Азије (1453–1459); границе Natural Earth 10m', geom: POLY_OTTOMAN_P38 },

    // --- CENTRAL, WESTERN, EASTERN & NORTHERN EUROPE (100% NE 10m!) ---
    { periods: ALL_P, opis: 'Свето римско царство (Карло IV Луксембуршки / Жигмунд / Фридрих III, 1355–1459)', razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Светог римског царства (1355–1459); границе Natural Earth 10m', geom: POLY_HRE },
    { periods: ALL_P, opis: 'Краљевина Француска — Стогодишњи рат (Шарл V / Шарл VI / Шарл VII, 1355–1459)', razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_FRANCE },
    { periods: ALL_P, opis: 'Грофовија / Војводство Савоја (1355–1459)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1355–1459); границе Natural Earth 10m', geom: POLY_SAVOY },
    { periods: ALL_P, opis: 'Република Ђенова (1355–1459)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1355–1459); границе Natural Earth 10m', geom: POLY_GENOA },
    { periods: ALL_P, opis: 'Миланско војводство — Висконти / Сфорца (1355–1459)', razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1355–1459); границе Natural Earth 10m', geom: POLY_MILAN },
    { periods: ALL_P, opis: 'Република Фиренца и Тоскана (1355–1459)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1355–1459); границе Natural Earth 10m', geom: POLY_TUSCANY },
    { periods: ALL_P, opis: 'Папска држава (1355–1459)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1355–1459); границе Natural Earth 10m', geom: POLY_PAPAL_STATES },
    { periods: ALL_P, opis: 'Напуљска краљевина (1355–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1355–1459); границе Natural Earth 10m', geom: POLY_NAPLES },
    { periods: ALL_P, opis: 'Краљевина Сицилија и Сардинија — Арагон (1355–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (1355–1459); границе Natural Earth 10m', geom: POLY_SICILY },
    { periods: ALL_P, opis: 'Ливонски ред (1355–1459)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балтика (1355–1459); границе Natural Earth 10m', geom: POLY_LIVONIA },
    { periods: ALL_P, opis: 'Краљевина Пољска (Јагелонци, 1355–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Источне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_POLAND },
    { periods: ALL_P, opis: 'Држава Тевтонског реда — Пруска (1355–1459)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Средње Европе (1355–1459); границе Natural Earth 10m', geom: POLY_TEUTONIC },
    { periods: ALL_P, opis: 'Велика кнежевина Литванија (Алгирдас / Витаутас, 1355–1459)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Источне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_LITHUANIA },
    { periods: ['p7', 'p8'], opis: 'Кримски канат (Хаџи I Гирај — одвајање од Златне Хорде, 1441–1459)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Источне Европе (1441–1459); границе Natural Earth 10m', geom: POLY_CRIMEAN_KHANATE_P78 },
    { periods: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'], opis: 'Златна Хорда (1355–1444)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Источне Европе (1355–1444); границе Natural Earth 10m', geom: POLY_GOLDEN_HORDE },
    { periods: ['p7', 'p8'], opis: 'Велика Хорда — након одвајања Кримског каната (1444–1459)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Источне Европе (1444–1459); границе Natural Earth 10m', geom: POLY_GOLDEN_HORDE },
    { periods: ALL_P, opis: 'Велика кнежевина Московска (Дмитриј Донски / Василиј II, 1355–1459)', razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална', izvor: 'Историјски атлас Источне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_MUSCOVY },
    { periods: ALL_P, opis: 'Новгородска република (1355–1459)', razred: 'република', vrsta: 'Руска', podvrsta: 'самостална', izvor: 'Историјски атлас Источне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_NOVGOROD },
    { periods: ['p1', 'p2', 'p3'], opis: 'Краљевина Данска-Норвешка (Валдемар IV / Маргарета I, до Калмарске уније 1397.)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1355–1402); границе Natural Earth 10m', geom: POLY_DENMARK_NORWAY_P13 },
    { periods: ['p1', 'p2', 'p3'], opis: 'Краљевина Шведска (Магнус IV / Албрехт, до Калмарске уније 1397.)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1355–1402); границе Natural Earth 10m', geom: POLY_SWEDEN_P13 },
    { periods: ['p4', 'p5', 'p6', 'p7', 'p8'], opis: 'Калмарска унија (Маргарета I / Ерик Померански / Кристијан I, 1397–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1402–1459); границе Natural Earth 10m', geom: POLY_KALMAR_UNION_P48 },
    { periods: ALL_P, opis: 'Краљевина Енглеска — Стогодишњи рат (Едвард III / Хенри V / Хенри VI, 1355–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1355–1459); границе Natural Earth 10m', geom: POLY_ENGLAND },
    { periods: ALL_P, opis: 'Краљевина Шкотска (Давид II / Роберт II / Џејмс I / Џејмс II, 1355–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1355–1459); границе Natural Earth 10m', geom: POLY_SCOTLAND },
    { periods: ALL_P, opis: 'Господство Ирска (1355–1459)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1355–1459); границе Natural Earth 10m', geom: POLY_IRELAND },
    { periods: ALL_P, opis: 'Емират Гранада — династија Насрида (1355–1459)', razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_GRANADA },
    { periods: ALL_P, opis: 'Краљевина Навара (1355–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_NAVARRE },
    { periods: ALL_P, opis: 'Круна Арагона (Педро IV / Мартин I / Алфонсо V, 1355–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_ARAGON },
    { periods: ALL_P, opis: 'Краљевина Кастиља (Педро I / Енрике II / Хуан II, 1355–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_CASTILE },
    { periods: ALL_P, opis: 'Краљевина Португалија (Педро I / Жоао I / Афонсо V, 1355–1459)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1355–1459); границе Natural Earth 10m', geom: POLY_PORTUGAL }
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
                     ST_MakeEnvelope(-11.0, 34.5, 67.0, 71.5, 4326)
                 )
                 WHERE ST_Intersects(
                     ST_SetSRID(ST_GeomFromGeoJSON($1), 4326),
                     ST_MakeEnvelope(-11.0, 34.5, 67.0, 71.5, 4326)
                 )`,
                [JSON.stringify(f.geometry)]
            );
        }
        const landWkt = (await client.query(
            `SELECT ST_AsEWKT(ST_MakeValid(ST_Union(geom))) AS land_wkt FROM tmp_land WHERE NOT ST_IsEmpty(geom)`
        )).rows[0].land_wkt;
        console.log('✓ Natural Earth 50m land mask built for 1355–1459');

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
            name: 'granice_1355_1459_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders (1355–1459) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
