/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for 100% of Europe & neighborhood: 1890–1945
 * (from 1 Jan 1890 through the Balkan Wars 1912–1913, World War I occupation 1915–1918,
 * Creation of the Kingdom of Serbs, Croats and Slovenes / Yugoslavia 1 Dec 1918,
 * Interwar Europe 1918–1938, Anschluss & Partition of Poland 1938–1940,
 * and World War II Axis occupation 1941–1945 up to VE Day 8 May 1945).
 *
 * Periods (contiguous with 1840–1889):
 *   p1: 1890-01-01 .. 1912-10-07  (Pre-Balkan Wars: Norway independent 1905; Austro-Hungarian annexation of BiH 1908; Independent Bulgaria 1908; Kingdom of Montenegro 1910; Italy takes Libya 1911–1912)
 *   p2: 1912-10-08 .. 1915-10-31  (Balkan Wars 1912–1913 & start of WWI: Serbia liberates Kosovo, Metohija, Raška & Vardar Macedonia; Montenegro expands to Pljevlja, Bijelo Polje, Berane, Peć & Đakovica; Albania created; Greece takes Epirus, Thessaloniki & Crete; Romania takes S. Dobruja)
 *   p3: 1915-11-01 .. 1918-11-30  (WWI occupation of Serbia & Montenegro 1915–1918: Austro-Hungarian Military Governorate of Serbia & Montenegro; Bulgarian Morava & Macedonia occupation zone)
 *   p4: 1918-12-01 .. 1938-09-29  (Interwar Europe: Kingdom of SHS / Yugoslavia 1 Dec 1918; Austria, Hungary, Czechoslovakia, Poland, Greater Romania, Finland, Baltics, Ireland, Republic of Turkey 1923, USSR 1922)
 *   p5: 1938-09-30 .. 1941-04-16  (Eve & start of WWII: Anschluss 1938, Dismemberment of Czechoslovakia 1939, Partition of Poland 1939, USSR annexes Baltics & Bessarabia 1940, Second Vienna Award; Yugoslavia intact until April War 1941)
 *   p6: 1941-04-17 .. 1945-05-08  (WWII Axis occupation of Yugoslavia & Europe 1941–1945: German-occupied Serbia + Banat, NDH, Italian Dalmatia/Montenegro/Greater Albania, Hungarian Bačka, Bulgarian Macedonia & SE Serbia, Third Reich, USSR)
 *
 * Output: data/granice_1890_1945_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');
const { unionOttomanEastAfrica, getCyprusGeom } = require('./ottoman_east_africa_50m');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const ADMIN1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_europe_admin1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1890_1945_hires.geojson');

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

// Pre-extract eastern Chukotka (+360° shifted) so USSR/Russia reaches Cape Dezhnev without a 180° straight line!
const CHUKCHI_FEAT = ADMIN1.find(f => f.properties.name === 'Chukchi Autonomous Okrug');
const SHIFTED_EAST_CHUKOTKA = CHUKCHI_FEAT ? {
    type: 'MultiPolygon',
    coordinates: CHUKCHI_FEAT.geometry.coordinates
        .filter(p => p[0][0][0] < 0)
        .map(poly => poly.map(ring => ring.map(([lon, lat]) => [lon + 360, lat])))
} : null;

// ============================================================
// PERIOD DEFINITIONS (contiguous with 1840–1889)
// ============================================================
const PERIODS = {
    p1: ['1890-01-01 00:00', '1912-10-07 23:59'],
    p2: ['1912-10-08 00:00', '1915-10-31 23:59'],
    p3: ['1915-11-01 00:00', '1918-11-30 23:59'],
    p4: ['1918-12-01 00:00', '1938-09-29 23:59'],
    p5: ['1938-09-30 00:00', '1941-04-16 23:59'],
    p6: ['1941-04-17 00:00', '1945-05-08 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];

// ============================================================
// SERBIA, MONTENEGRO & YUGOSLAVIA (1890–1945)
// ============================================================
const POLY_SANJAK_MASK = stitch([
    [18.90, 43.65], [19.65, 43.60], [19.95, 43.50], [20.20, 43.42],
    [20.45, 43.26], [20.78, 43.20], [20.78, 42.70], [18.90, 42.70], [18.90, 43.65]
]);

// P1 (1890–1912): Kingdom of Serbia (1878 borders) & Montenegro (1878 borders)
const POLY_SERBIA_1878 = admin1ByNames('SRB', [
    'Grad Beograd', 'Macvanski', 'Kolubarski', 'Podunavski',
    'Branicevski', 'Šumadijski', 'Pomoravski', 'Moravicki',
    'Borski', 'Zajecarski', 'Zlatiborski', 'Raški',
    'Nišavski', 'Pirotski', 'Toplicki', 'Jablanicki', 'Pcinjski'
]);
const POLY_MONTENEGRO_P1 = admin1ByNames('MNE', [
    'Cetinje', 'Danilovgrad', 'Podgorica', 'Kolašin', 'Andrijevica',
    'Nikšic', 'Šavnik', 'Žabljak', 'Plužine', 'Bar', 'Ulcinj'
]);

// P2 (1912–1915, Balkan Wars):
// Montenegro gains Pljevlja, Bijelo Polje, Berane, Rožaje, Plav, Mojkovac + Peć, Dečani, Đakovica, Istok (Metohija)!
const POLY_MONTENEGRO_P2 = multi(
    admin1Except('MNE', ['Herceg Novi', 'Kotor', 'Tivat', 'Budva']),
    admin1ByNames('KOS', ['Peć', 'Dečani', 'Đakovica', 'Istok'])
);
// Serbia gains Raška/Sanjak, Kosovo, Metohija (Prizren) & Vardar Macedonia (MKD)!
const POLY_SERBIA_P2 = multi(
    POLY_SERBIA_1878,
    admin1Except('KOS', ['Peć', 'Dečani', 'Đakovica', 'Istok']),
    admin1All('MKD')
);

// P3 (1915–1918, WWI Occupation):
// Austro-Hungarian Military Governorate of Serbia (west of Morava) + occupied Montenegro
const POLY_AH_OCCUPATION_P3 = multi(
    admin1ByNames('SRB', ['Grad Beograd', 'Macvanski', 'Kolubarski', 'Podunavski', 'Šumadijski', 'Moravicki', 'Zlatiborski', 'Raški']),
    admin1ByNames('KOS', ['Leposavić', 'Zubin Potok', 'Zvečan', 'Kosovska Mitrovica', 'Peć', 'Dečani', 'Đakovica', 'Istok']),
    admin1Except('MNE', ['Herceg Novi', 'Kotor', 'Tivat', 'Budva'])
);
// Bulgarian Occupation Zone (Morava + Macedonia + Kosovo east)
const POLY_BULGARIA_OCCUPATION_P3 = multi(
    admin1ByNames('SRB', ['Branicevski', 'Pomoravski', 'Borski', 'Zajecarski', 'Nišavski', 'Pirotski', 'Toplicki', 'Jablanicki', 'Pcinjski']),
    admin1Except('KOS', ['Leposavić', 'Zubin Potok', 'Zvečan', 'Kosovska Mitrovica', 'Peć', 'Dečani', 'Đakovica', 'Istok']),
    admin1All('MKD')
);

// P4–P5 (1918–1941): Kingdom of SHS / Kingdom of Yugoslavia!
// (All of SRB, KOS, MNE, BIH, MKD, SVN, HRV except Istria & Zadar which went to Italy at Rapallo 1920!)
const POLY_YUGOSLAVIA_P45 = multi(
    admin1All('SRB'), admin1All('KOS'), admin1All('MNE'),
    admin1All('BIH'), admin1All('MKD'), NE.SVN,
    admin1Except('HRV', ['Istarska'])
);

// P6 (1941–1945, WWII Axis Partition of Yugoslavia):
// German-occupied Serbia (Central Serbia + northern Kosovo/Trepča + Banat)
const POLY_SERBIA_WW2_P6 = multi(
    admin1ByNames('SRB', [
        'Grad Beograd', 'Macvanski', 'Kolubarski', 'Podunavski', 'Branicevski',
        'Šumadijski', 'Pomoravski', 'Moravicki', 'Zlatiborski', 'Raški',
        'Borski', 'Zajecarski', 'Nišavski', 'Toplicki', 'Jablanicki',
        'Severno-Banatski', 'Srednje-Banatski', 'Južno-Banatski'
    ]),
    admin1ByNames('KOS', ['Leposavić', 'Zubin Potok', 'Zvečan', 'Kosovska Mitrovica', 'Vučitrn', 'Podujevo'])
);
// WWII 1941–1943 Italian Annexations (Treaties of Rome, 18 May 1941):
// 1. Province of Ljubljana (southern Slovenia — smooth border north of Ljubljana from Idrija -> Škofja Loka -> Domžale -> Litija -> Radeče -> Brežice)
const POLY_SVN_SOUTH_MASK = stitch([
    [13.40, 46.12], [13.75, 46.08], [14.05, 46.14], [14.32, 46.16],
    [14.55, 46.15], [14.82, 46.10], [15.10, 46.04], [15.32, 45.96],
    [15.55, 45.88], [15.55, 45.20], [13.40, 45.20], [13.40, 46.12]
]);
// 2a. Kvarner annexation (Sušak/Rijeka + Krk, Cres, Lošinj, Rab — Velebit coast Senj–Karlobag stays in NDH!)
const POLY_ITALY_KVARNER_1941 = stitch([
    [14.15, 45.42], [14.48, 45.38], [14.62, 45.26], [14.78, 45.14],
    [14.85, 44.92], [14.86, 44.68], [14.60, 44.48], [14.25, 44.52],
    [14.10, 45.05], [14.15, 45.42]
]);
// 2b. Governorate of Dalmatia (smooth natural curve: Obrovac/Novigrad -> Benkovac -> Skradin -> Šibenik -> Trogir -> Split + islands)
const POLY_ITALY_DALMATIA_1941 = stitch([
    [15.12, 44.32], [15.38, 44.28], [15.58, 44.18], [15.72, 44.04],
    [15.88, 43.92], [16.04, 43.82], [16.18, 43.72], [16.32, 43.62],
    [16.48, 43.55], [16.62, 43.47], [16.58, 43.35], [16.20, 43.10],
    [15.60, 43.35], [15.05, 43.82], [14.92, 44.15], [15.12, 44.32]
]);
// NDH (Axis puppet divided along the Vienna Demarcation Line of April 1941 into German NE zone & Italian SW zone):
const POLY_NDH_P6 = multi(
    admin1All('BIH'),
    admin1Except('HRV', ['Istarska', 'Medimurska']),
    admin1ByNames('SRB', ['Sremski'])
);
// Vienna Demarcation Line (Samobor -> east of Karlovac -> Glina -> Bosanski Novi -> Prijedor -> west of Banja Luka -> Jajce -> Bugojno -> Konjic/south of Sarajevo -> Goražde -> Rudo/Priboj):
const VIENNA_LINE_PTS = [
    [15.55, 45.88], [15.66, 45.74], [15.73, 45.58], [15.78, 45.44],
    [15.92, 45.28], [16.12, 45.14], [16.32, 45.00], [16.54, 44.86],
    [16.76, 44.70], [16.96, 44.52], [17.16, 44.34], [17.34, 44.16],
    [17.52, 43.98], [17.76, 43.84], [18.04, 43.76], [18.36, 43.72],
    [18.68, 43.70], [19.02, 43.68], [19.40, 43.65]
];
// SW half-plane of the Vienna Demarcation Line (Italian occupation zone of NDH):
const POLY_NDH_ITALY_ZONE_MASK = stitch([
    [15.30, 46.05], ...VIENNA_LINE_PTS,
    [19.40, 42.00], [13.00, 42.00], [13.00, 46.05], [15.30, 46.05]
]);
// NE half-plane of the Vienna Demarcation Line (German occupation zone of NDH: Zagreb, Slavonia, Srem, Banja Luka, Tuzla, Sarajevo):
const POLY_NDH_GERMAN_ZONE_MASK = stitch([
    [15.30, 46.05], ...VIENNA_LINE_PTS,
    [22.00, 43.65], [22.00, 47.00], [15.30, 47.00], [15.30, 46.05]
]);
// Italian-occupied Montenegro (1941–1943, German 1943–1944)
const POLY_MONTENEGRO_WW2_P6 = admin1Except('MNE', ['Herceg Novi', 'Kotor', 'Tivat', 'Plav', 'Ulcinj']);
// Greater Albania (1941–1944, Italian protectorate): Albania + Kosovo (except Trepča) + Western Macedonia + Plav/Ulcinj
const WEST_MKD_WW2 = [
    'Tetovo', 'Gostivar', 'Debar', 'Struga', 'Kičevo', 'Mavrovo and Rostusa',
    'Bogovinje', 'Vrapcište', 'Želino', 'Brvenica', 'Tearce', 'Jegunovce',
    'Centar župa', 'Zajas', 'Oslomej', 'Vevčani'
];
const POLY_GREATER_ALBANIA_P6 = multi(
    admin1All('ALB'),
    admin1Except('KOS', ['Leposavić', 'Zubin Potok', 'Zvečan', 'Kosovska Mitrovica', 'Vučitrn', 'Podujevo']),
    admin1ByNames('MKD', WEST_MKD_WW2),
    admin1ByNames('MNE', ['Plav', 'Ulcinj'])
);

// ============================================================
// ALBANIA, GREECE, ROMANIA, BULGARIA (1890–1945)
// ============================================================
const POLY_ALBANIA_P25 = admin1All('ALB');

const POLY_GREECE_P1 = admin1ByNames('GRC', ['Peloponnisos', 'Attiki', 'Stereá Elláda', 'Dytiki Ellada', 'Notio Aigaio', 'Ionioi Nisoi', 'Thessalia']);
// P2–P3 (1912–1918): + Epirus, Aegean Macedonia (Thessaloniki), Crete, North Aegean!
const POLY_GREECE_P23 = admin1Except('GRC', ['Anatoliki Makedonia kai Thraki']);
// P4–P5 (1918–1941): + Western Thrace (Treaty of Neuilly 1919)!
const POLY_GREECE_P46 = admin1All('GRC');
// P6 (1941–1944, WWII Triple Occupation of Greece — Eastern Macedonia & Thrace in Bulgaria):
// Italian occupation zone: Epirus, Western Macedonia, Thessaly, Central & Western Greece, Peloponnese, Ionian Islands, Cyclades
const GREECE_ITALIAN_REGIONS = [
    'Ipeiros', 'Dytiki Makedonia', 'Thessalia', 'Stereá Elláda',
    'Dytiki Ellada', 'Peloponnisos', 'Ionioi Nisoi', 'Notio Aigaio'
];
const POLY_GREECE_ITALIAN_P6 = admin1ByNames('GRC', GREECE_ITALIAN_REGIONS);
// German occupation zone: Thessaloniki/Central Macedonia (+ Mount Athos), Athens/Attica, Crete, North Aegean islands
const POLY_GREECE_GERMAN_P6 = admin1Except('GRC', ['Anatoliki Makedonia kai Thraki', ...GREECE_ITALIAN_REGIONS]);

// Romania:
const POLY_ROMANIA_P1 = admin1ByNames('ROU', [
    'Mehedinti', 'Gorj', 'Dolj', 'Vâlcea', 'Olt', 'Arges', 'Teleorman',
    'Dâmbovita', 'Giurgiu', 'Ilfov', 'Bucharest', 'Prahova', 'Calarasi',
    'Ialomita', 'Buzau', 'Braila', 'Botosani', 'Neamt', 'Iasi', 'Bacau',
    'Vaslui', 'Vrancea', 'Galati', 'Constanta', 'Tulcea'
]);
const POLY_ROMANIA_P23 = multi(POLY_ROMANIA_P1, admin1ByNames('BGR', ['Dobrich', 'Silistra']));
// Greater Romania (1918–1940): ALL ROU + Bessarabia (MDA) + Bukovina (Chernivtsi) + Southern Dobruja (Dobrich, Silistra)!
const POLY_ROMANIA_P4 = multi(admin1All('ROU'), admin1All('MDA'), admin1ByNames('UKR', ['Chernivtsi']), admin1ByNames('BGR', ['Dobrich', 'Silistra']));
// P5–P6 (1940–1945): loses Bessarabia/N.Bukovina (USSR 1940), S.Dobruja (Bulgaria 1940), N.Transylvania (Hungary 1940)!
const NORTH_TRANSYLVANIA_1940 = ['Maramures', 'Satu Mare', 'Salaj', 'Bihor', 'Cluj', 'Bistrita-Nasaud', 'Mures', 'Harghita', 'Covasna'];
const POLY_ROMANIA_P56 = admin1Except('ROU', NORTH_TRANSYLVANIA_1940);

// Bulgaria:
const POLY_BULGARIA_P1 = admin1Except('BGR', ['Blagoevgrad', 'Smolyan', 'Kardzhali']);
// P2 (1912–1915, Treaty of Bucharest 1913): gains Pirin/Smolyan/Kardzhali + Western Thrace, loses S.Dobruja!
const POLY_BULGARIA_P2 = multi(
    admin1Except('BGR', ['Dobrich', 'Silistra']),
    admin1ByNames('GRC', ['Anatoliki Makedonia kai Thraki'])
);
const POLY_BULGARIA_P3 = multi(POLY_BULGARIA_P2, POLY_BULGARIA_OCCUPATION_P3);
// P4 (1918–1938, Treaty of Neuilly): loses Western Thrace (keeps modern BGR except Dobrich/Silistra)
const POLY_BULGARIA_P4 = admin1Except('BGR', ['Dobrich', 'Silistra']);
// P5 (1940, Treaty of Craiova): regains Southern Dobruja!
const POLY_BULGARIA_P5 = admin1All('BGR');
// P6 (1941–1944, WWII Axis): + Vardar Macedonia (east of Albanian zone) + Pirot/Vranje + Western Thrace!
const POLY_BULGARIA_P6 = multi(
    admin1All('BGR'),
    admin1Except('MKD', WEST_MKD_WW2),
    admin1ByNames('SRB', ['Pirotski', 'Pcinjski']),
    admin1ByNames('GRC', ['Anatoliki Makedonia kai Thraki'])
);

// ============================================================
// AUSTRO-HUNGARY (1890–1918) -> AUSTRIA, HUNGARY, CZECHOSLOVAKIA (1918–1945)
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
const POLY_AUSTRO_HUNGARY_P12 = multi(
    NE.AUT, NE.CZE, NE.SVN,
    admin1ByRegions('ITA', ['Trentino-Alto Adige']),
    admin1All('SVK'), admin1All('HUN'), admin1All('HRV'), admin1All('BIH'),
    admin1ByNames('MNE', ['Herceg Novi', 'Kotor', 'Tivat', 'Budva']),
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi', 'Sremski']),
    POLY_TRANSYLVANIA_NE, POLY_BANAT, POLY_GALICIA_BUKOVINA
);
const POLY_AUSTRO_HUNGARY_P3 = multi(POLY_AUSTRO_HUNGARY_P12, POLY_AH_OCCUPATION_P3);

// Interwar successor states (1918–1938):
const POLY_AUSTRIA_P4 = NE.AUT;
const POLY_HUNGARY_P4 = admin1All('HUN');
const POLY_CZECHOSLOVAKIA_P4 = multi(NE.CZE, admin1All('SVK'), admin1ByNames('UKR', ['Transcarpathia']));

// WWII Hungary & Slovakia (1939–1945):
const POLY_HUNGARY_P5 = multi(admin1All('HUN'), admin1ByNames('ROU', NORTH_TRANSYLVANIA_1940), admin1ByNames('UKR', ['Transcarpathia']));
const POLY_HUNGARY_P6 = multi(
    POLY_HUNGARY_P5,
    admin1ByNames('SRB', ['Severno-Backi', 'Zapadno-Backi', 'Južno-Backi']),
    admin1ByNames('HRV', ['Medimurska'])
);
const POLY_SLOVAKIA_P56 = admin1All('SVK');

// ============================================================
// OTTOMAN EMPIRE (1890–1918) -> REPUBLIC OF TURKEY (1923–1945)
// ============================================================
const POLY_OTTOMAN_BALKANS_P1 = stitch([
    [18.85, 41.80], [18.45, 42.42], [19.00, 43.80], [22.00, 43.50], [26.50, 42.40],
    [28.50, 42.20], [29.40, 41.55], [30.50, 41.50], [30.50, 36.00], [28.40, 36.45],
    [26.50, 37.00], [24.60, 37.55], [23.60, 36.25], [21.40, 36.45], [20.50, 37.90],
    [19.00, 40.10], [18.85, 41.80]
]);
const POLY_CRETE_FULL = stitch([[23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]]);
const POLY_OTTOMAN_P1 = multi(POLY_OTTOMAN_BALKANS_P1, POLY_CRETE_FULL);
// After 1913 (P2–P3): Ottoman Europe reduced to Eastern Thrace (Edirne + Istanbul)!
const POLY_EAST_THRACE = admin1ByNames('TUR', ['Edirne', 'Kirklareli', 'Tekirdag', 'Istanbul', 'Çanakkale']);
const OTT_EA_P1 = ['TUR', 'SYR', 'IRQ', 'KWT', 'LBN', 'ISR', 'PSX', 'JOR', 'EGY', 'SAU', 'LBY'];
// After 1912 (Italo-Turkish War): Italy takes Libya!
const OTT_EA_P23 = ['TUR', 'SYR', 'IRQ', 'KWT', 'LBN', 'ISR', 'PSX', 'JOR', 'SAU'];
// From 1923 (Republic of Turkey, P4–P6): modern Turkey (NE50 TUR)!
const TURKEY_ONLY = ['TUR'];

// ============================================================
// WESTERN & CENTRAL EUROPE (1890–1945)
// ============================================================
const ALSACE_LORRAINE_1871 = ['Bas-Rhin', 'Haut-Rhin', 'Moselle'];
const POLY_FRANCE_P13 = admin1FranceExcept(ALSACE_LORRAINE_1871);
// P4–P5 (1918–1940): France regains Alsace-Lorraine!
const POLY_FRANCE_P45 = admin1FranceExcept([]);
// P6 (1941–1944): Vichy / German-occupied France (without Alsace-Lorraine annexed by Reich)
const POLY_FRANCE_P6 = admin1FranceExcept(ALSACE_LORRAINE_1871);

const POLY_SWITZERLAND = NE.CHE;
const POLY_NETHERLANDS = NE.NLD;
const POLY_BELGIUM_LUX = multi(NE.BEL, NE.LUX);

// German Empire (1890–1918) -> Weimar Republic (1918–1938) -> Third Reich (1938–1945):
const POLY_GERMAN_EMPIRE_P13 = multi(
    admin1All('DEU'),
    admin1ByNames('FRA', ALSACE_LORRAINE_1871),
    admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian', 'Pomeranian', 'Kuyavian-Pomeranian', 'Greater Poland']),
    admin1ByNames('RUS', ['Kaliningrad'])
);
// Weimar Germany (1919–1938): loses Alsace-Lorraine, Posen (Greater Poland), West Prussia (Pomeranian, Kuyavian-Pomeranian); keeps Silesia, Pomerania, East Prussia!
const POLY_WEIMAR_P4 = multi(
    admin1All('DEU'),
    admin1ByNames('POL', ['Lower Silesian', 'Opole', 'Silesian', 'West Pomeranian', 'Lubusz', 'Warmian-Masurian']),
    admin1ByNames('RUS', ['Kaliningrad'])
);
// Third Reich P5 (1938–1941): + Austria (1938) + Bohemia-Moravia (1939) + Western/Central Poland (1939) + Alsace-Lorraine (1940)!
const POLY_REICH_P5 = multi(
    POLY_WEIMAR_P4, NE.AUT, NE.CZE,
    admin1ByNames('FRA', ALSACE_LORRAINE_1871),
    admin1All('POL')
);
// Third Reich P6 (1941–1945): Full German-controlled territory (Reich + Northern Slovenia + NE NDH + Serbia + German Greece + occupied France/Benelux/Denmark/Norway)!
// (Italy is placed BEFORE Third Reich so Ljubljana, Dalmatia, SW NDH, Montenegro, Albania & Italian Greece clip cleanly!)
const POLY_REICH_P6 = multi(
    POLY_REICH_P5, NE.SVN,
    POLY_NDH_P6, POLY_SERBIA_WW2_P6, POLY_GREECE_GERMAN_P6,
    POLY_FRANCE_P6, POLY_NETHERLANDS, POLY_BELGIUM_LUX,
    admin1All('DNK'), admin1All('NOR')
);

// Italy:
const POLY_ITALY_P13 = admin1Except('ITA', ['Trentino-Alto Adige']);
// P4–P5 (1919–1941): + Trentino-Alto Adige (South Tyrol), Istria (Trieste/Pula)!
const POLY_ITALY_P45 = multi(admin1All('ITA'), admin1ByNames('HRV', ['Istarska']));
// P6 (1941–1943): Full Italian-controlled sphere — Italy + Ljubljana + Dalmatia + SW NDH + Montenegro + Albania + Italian Greece!
// (subtractMask: POLY_NDH_GERMAN_ZONE_MASK cleanly excludes NE NDH!)
const POLY_ITALY_P6 = multi(
    POLY_ITALY_P45,
    POLY_SVN_SOUTH_MASK,
    POLY_ITALY_KVARNER_1941,
    POLY_ITALY_DALMATIA_1941,
    POLY_NDH_P6,
    admin1All('MNE'),
    POLY_GREATER_ALBANIA_P6,
    POLY_GREECE_ITALIAN_P6
);

// ============================================================
// POLAND (1918–1939), BALTICS, FINLAND & RUSSIA / USSR (1890–1945)
// ============================================================
// Second Polish Republic (1918–1939):
const POLY_POLAND_P4 = multi(
    admin1ByNames('POL', ['Pomeranian', 'Kuyavian-Pomeranian', 'Greater Poland', 'Masovian', 'Łódź', 'Lublin', 'Świętokrzyskie', 'Podlachian', 'Lesser Poland', 'Subcarpathian']),
    admin1ByNames('UKR', ["L'viv", "Ternopil'", "Ivano-Frankivs'k", 'Volyn', 'Rivne']),
    admin1ByNames('BLR', ['Brest', 'Grodno'])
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
// Russian Empire (1890–1918): Finland, Baltics, Congress Poland, Belarus, Ukraine, Bessarabia!
const POLY_RUSSIA_P13 = multi(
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
// USSR Interwar (1918/1922–1939): Russia + Eastern Belarus + Eastern Ukraine (without Finland, Baltics, Poland, Bessarabia)!
const POLY_USSR_P4 = multi(
    admin1ByNames('RUS', RUS_OBLASTS_BASE),
    admin1ByNames('BLR', ['Vitebsk', 'Mogilev', 'Gomel', 'Minsk', 'City of Minsk']),
    admin1ByNames('UKR', [
        'Kharkiv', "Luhans'k", "Donets'k", 'Chernihiv', 'Sumy', 'Kiev', 'Kiev City',
        'Poltava', "Dnipropetrovs'k", 'Mykolayiv', 'Kherson', 'Zaporizhzhya', 'Odessa',
        "Khmel'nyts'kyy", 'Zhytomyr', 'Vinnytsya', 'Cherkasy', 'Kirovohrad'
    ])
);
// USSR (1940–1945): + Baltics (1940) + Western Belarus & Western Ukraine (1939) + Bessarabia & N. Bukovina (1940)!
const POLY_USSR_P56 = multi(
    POLY_USSR_P4,
    admin1All('EST'), admin1All('LVA'), admin1All('LTU'),
    admin1All('MDA'),
    admin1ByNames('BLR', ['Brest', 'Grodno']),
    admin1ByNames('UKR', ["L'viv", "Ternopil'", "Ivano-Frankivs'k", 'Volyn', 'Rivne', 'Chernivtsi'])
);

const SIBERIA_FULL = [
    'Sverdlovsk', 'Khanty-Mansiy', 'Yamal-Nenets', "Tyumen'", 'Kurgan',
    'Omsk', 'Novosibirsk', 'Tomsk', 'Kemerovo', 'Krasnoyarsk',
    'Irkutsk', 'Buryat', 'Chita', 'Sakha (Yakutia)', 'Maga Buryatdan',
    'Chukchi Autonomous Okrug', 'Kamchatka',
    'Amur', 'Yevrey', 'Khabarovsk', "Primor'ye", 'Sakhalin'
];

// ============================================================
// SCANDINAVIA, BRITISH ISLES & IBERIA (1890–1945)
// ============================================================
const POLY_DENMARK = admin1All('DNK');
const POLY_SWEDEN = admin1All('SWE');
const POLY_NORWAY = admin1All('NOR');
const POLY_FINLAND = admin1All('FIN');
const POLY_ESTONIA = admin1All('EST');
const POLY_LATVIA = admin1All('LVA');
const POLY_LITHUANIA = admin1All('LTU');

const POLY_UK_FULL_P13 = multi(admin1All('GBR'), admin1All('IRL'));
// From 1922 (P4–P6): Irish Free State / Ireland independent; UK = Great Britain + Northern Ireland!
const POLY_UK_P46 = admin1All('GBR');
const POLY_IRELAND_P46 = admin1All('IRL');
const POLY_CYPRUS_BRITISH = getCyprusGeom();
const POLY_SPAIN = admin1Europe('ESP');
const POLY_PORTUGAL = admin1Europe('PRT');

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- SERBIA, MONTENEGRO & YUGOSLAVIA ---
    {
        periods: ['p1'],
        opis: 'Краљевина Србија — Обреновићи и Карађорђевићи (Краљ Александар Обреновић / Петар I Карађорђевић, 1890–1912)',
        razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1890–1912); границе Natural Earth 10m',
        geom: POLY_SERBIA_1878,
        subtractMask: POLY_SANJAK_MASK
    },
    {
        periods: ['p1'],
        opis: 'Кнежевина / Краљевина Црна Гора — краљевина од 1910. (Краљ Никола I Петровић, 1890–1912)',
        razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1890–1912); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO_P1
    },
    {
        periods: ['p2'],
        opis: 'Краљевина Србија — након Балканских ратова 1912–1913. (ослобођење Старе Србије, Косова, Метохије и Вардарске Македоније; Краљ Петар I, 1912–1915)',
        razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (Букурешки мир 1913.); границе Natural Earth 10m',
        geom: POLY_SERBIA_P2
    },
    {
        periods: ['p2'],
        opis: 'Краљевина Црна Гора — након Балканских ратова 1912–1913. (+ Пљевља, Бијело Поље, Беране, Плав, Пећ и Ђаковица; Краљ Никола I, 1912–1915)',
        razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1913–1915); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO_P2
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Краљевина Срба, Хрвата и Словенаца / Краљевина Југославија — проглашена 1. децембра 1918. (Краљ Петар I / Александар I / Петар II Карађорђевић, 1918–1941)',
        razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (Краљевина Југославија 1918–1941.); границе Natural Earth 10m',
        geom: POLY_YUGOSLAVIA_P45
    },
    // WWII Axis Powers & Internal Occupation Zones (1941–1945):
    // 1) Sovereign Italy (1941–1943) covers Italy + Ljubljana + Dalmatia + SW NDH + Montenegro + Albania + Italian Greece
    //    so hovering over Italy highlights the entire Italian-controlled territory!
    {
        periods: ['p6'],
        opis: 'Краљевина Италија — фашистичка Италија са окупираним и протекторатским областима (1941–1943)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Другог светског рата (1941–1943); границе Natural Earth 10m',
        geom: POLY_ITALY_P6,
        subtractMask: POLY_NDH_GERMAN_ZONE_MASK
    },
    // Internal occupation zones / protectorates INSIDE Italy (у саставу — dotted borders):
    {
        periods: ['p6'],
        opis: 'Тзв. НДХ — италијанска окупациона зона (јужно од Бечке демаркационе линије, 1941–1943)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Другог светског рата (Бечка демаркациона линија 1941.); границе Natural Earth 10m',
        geom: POLY_NDH_P6,
        subtractMask: multi(POLY_NDH_GERMAN_ZONE_MASK, POLY_ITALY_KVARNER_1941, POLY_ITALY_DALMATIA_1941)
    },
    {
        periods: ['p6'],
        opis: 'Црна Гора — италијански гувернаторат (1941–1943)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Другог светског рата (1941–1943); границе Natural Earth 10m',
        geom: POLY_MONTENEGRO_WW2_P6
    },
    {
        periods: ['p6'],
        opis: 'Краљевина Албанија — италијански протекторат (1941–1943)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Другог светског рата (1941–1943); границе Natural Earth 10m',
        geom: POLY_GREATER_ALBANIA_P6
    },
    {
        periods: ['p6'],
        opis: 'Грчка — италијанска окупациона зона (1941–1943)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Другог светског рата (1941–1943); границе Natural Earth 10m',
        geom: POLY_GREECE_ITALIAN_P6
    },
    // Internal occupation zones INSIDE Third Reich (у саставу — dotted borders):
    {
        periods: ['p6'],
        opis: 'Србија под немачком војном управом (1941–1944)',
        razred: 'област', vrsta: 'Немачка', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Другог светског рата (1941–1944); границе Natural Earth 10m',
        geom: POLY_SERBIA_WW2_P6
    },
    {
        periods: ['p6'],
        opis: 'Тзв. НДХ — немачка окупациона зона (северно од Бечке демаркационе линије, 1941–1945)',
        razred: 'област', vrsta: 'Немачка', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Другог светског рата (Бечка демаркациона линија 1941.); границе Natural Earth 10m',
        geom: POLY_NDH_P6,
        subtractMask: POLY_NDH_ITALY_ZONE_MASK
    },
    {
        periods: ['p6'],
        opis: 'Грчка — немачка окупациона зона (1941–1944)',
        razred: 'област', vrsta: 'Немачка', podvrsta: 'у саставу',
        izvor: 'Историјски атлас Другог светског рата (1941–1944); границе Natural Earth 10m',
        geom: POLY_GREECE_GERMAN_P6
    },

    // --- ALBANIA (1912–1941) & GREECE ---
    { periods: ['p2', 'p3', 'p4'], opis: 'Албанија — Кнежевина / Краљевина Албанија (1912–1939)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1912–1939); границе Natural Earth 10m', geom: POLY_ALBANIA_P25 },
    { periods: ['p5'], opis: 'Краљевина Албанија — италијански протекторат од априла 1939. (1939–1941)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'вазална', izvor: 'Историјски атлас Балкана (1939–1941); границе Natural Earth 10m', geom: POLY_ALBANIA_P25 },
    { periods: ['p1'], opis: 'Краљевина Грчка (Краљ Георгиос I Гликсбург, 1890–1912)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1890–1912); границе Natural Earth 10m', geom: POLY_GREECE_P1 },
    { periods: ['p2', 'p3'], opis: 'Краљевина Грчка — након Балканских ратова 1913. (+ Епир, Солун, Егејска Македонија и Крит, 1912–1918)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1913–1918); границе Natural Earth 10m', geom: POLY_GREECE_P23 },
    { periods: ['p4', 'p5'], opis: 'Краљевина / Република Грчка — са Западном Тракијом од 1919. (1918–1941)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1919–1941); границе Natural Earth 10m', geom: POLY_GREECE_P46 },

    // --- SWITZERLAND ---
    { periods: ALL_P, opis: 'Швајцарска конфедерација (1890–1945)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1890–1945); границе Natural Earth 10m', geom: POLY_SWITZERLAND },

    // --- AUSTRO-HUNGARY (1890–1918) -> AUSTRIA, HUNGARY, CZECHOSLOVAKIA, SLOVAKIA ---
    {
        periods: ['p1', 'p2'],
        opis: 'Аустро-Угарска монархија — анексија Босне и Херцеговине 1908. (Цар Франц Јозеф I, 1890–1915)',
        razred: 'царевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1890–1915); границе Natural Earth 10m',
        geom: POLY_AUSTRO_HUNGARY_P12
    },
    {
        periods: ['p3'],
        opis: 'Аустро-Угарска монархија — Први светски рат, окупација западне Србије и Црне Горе до слома 1918. (Франц Јозеф I / Карло I, 1915–1918)',
        razred: 'царевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Првог светског рата (1915–1918); границе Natural Earth 10m',
        geom: POLY_AUSTRO_HUNGARY_P3
    },
    { periods: ['p4'], opis: 'Република Аустрија — Прва република, до Аншлуса 1938. (1918–1938)', razred: 'република', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (Сенжерменски мир 1919.); границе Natural Earth 10m', geom: POLY_AUSTRIA_P4 },
    { periods: ['p4'], opis: 'Краљевина Мађарска — Тријанонски мир 1920. (Миклош Хорти, 1918–1938)', razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (Тријанонски мир 1920.); границе Natural Earth 10m', geom: POLY_HUNGARY_P4 },
    { periods: ['p5'], opis: 'Краљевина Мађарска — Бечке арбитраже 1938/1940. (+ Северни Ердељ и Закарпатје, 1938–1941)', razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1938–1941); границе Natural Earth 10m', geom: POLY_HUNGARY_P5 },
    { periods: ['p6'], opis: 'Краљевина Мађарска — осовински савезник у Другом светском рату (Миклош Хорти, 1941–1945)', razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална', izvor: 'Историјски атлас Другог светског рата (1941–1945); границе Natural Earth 10m', geom: POLY_HUNGARY_P6 },
    { periods: ['p4'], opis: 'Чехословачка република — до Минхенског споразума 1938. (Томаш Масарик / Едвард Бенеш, 1918–1938)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1918–1938); границе Natural Earth 10m', geom: POLY_CZECHOSLOVAKIA_P4 },
    { periods: ['p5', 'p6'], opis: 'Словачка република — осовински савезник од 1939. (Јозеф Тисо, 1939–1945)', razred: 'република', vrsta: 'Немачка', podvrsta: 'вазална', izvor: 'Историјски атлас Другог светског рата (1939–1945); границе Natural Earth 10m', geom: POLY_SLOVAKIA_P56 },

    // --- ROMANIA & BULGARIA ---
    { periods: ['p1'], opis: 'Краљевина Румунија (Краљ Карол I, 1890–1912)', razred: 'краљевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1890–1912); границе Natural Earth 10m', geom: POLY_ROMANIA_P1 },
    { periods: ['p2', 'p3'], opis: 'Краљевина Румунија — са Јужном Добруџом од Букурешког мира 1913. (1912–1918)', razred: 'краљевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1913–1918); границе Natural Earth 10m', geom: POLY_ROMANIA_P23 },
    { periods: ['p4'], opis: 'Велика Румунија — са Трансилванијом, Бесарабијом, Буковином и Добруџом (Фердинанд I / Карол II, 1918–1938)', razred: 'краљевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1918–1940); границе Natural Earth 10m', geom: POLY_ROMANIA_P4 },
    { periods: ['p5', 'p6'], opis: 'Краљевина Румунија — након губитка Бесарабије, Северног Ердеља и Јужне Добруџе 1940. (1940–1945)', razred: 'краљевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална', izvor: 'Историјски атлас Другог светског рата (1940–1945); границе Natural Earth 10m', geom: POLY_ROMANIA_P56 },
    { periods: ['p1'], opis: 'Кнежевина / Царевина Бугарска — проглашење независности 1908. (Фердинанд I, 1890–1912)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1890–1912); границе Natural Earth 10m', geom: POLY_BULGARIA_P1 },
    { periods: ['p2'], opis: 'Царевина Бугарска — након Балканских ратова 1913. (+ Пирин и Западна Тракија, 1912–1915)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1913–1915); границе Natural Earth 10m', geom: POLY_BULGARIA_P2 },
    { periods: ['p3'], opis: 'Царевина Бугарска — Први светски рат, окупација источне/јужне Србије и Македоније (1915–1918)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Првог светског рата (1915–1918); границе Natural Earth 10m', geom: POLY_BULGARIA_P3 },
    { periods: ['p4'], opis: 'Царевина Бугарска — Нејски мир 1919. (Борис III, 1918–1938)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1919–1938); границе Natural Earth 10m', geom: POLY_BULGARIA_P4 },
    { periods: ['p5'], opis: 'Царевина Бугарска — повратак Јужне Добруџе 1940. (Борис III, 1938–1941)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Балкана (1938–1941); границе Natural Earth 10m', geom: POLY_BULGARIA_P5 },
    { periods: ['p6'], opis: 'Царевина Бугарска — осовински савезник у Другом светском рату (Борис III, 1941–1944)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Другог светског рата (1941–1944); границе Natural Earth 10m', geom: POLY_BULGARIA_P6 },

    // --- OTTOMAN EMPIRE (1890–1918) -> REPUBLIC OF TURKEY (1923–1945) ---
    {
        periods: ['p1'],
        opis: 'Османско царство — Абдулхамид II / Мехмед V (пред Балканске ратове 1912., Стара Србија, Македонија, Албанија, Епир, Анадолија, Блиски исток и Либија)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1890–1912); границе Natural Earth 10m/50m',
        geom: POLY_OTTOMAN_P1,
        ottomanEastAfrica: OTT_EA_P1
    },
    {
        periods: ['p2', 'p3'],
        opis: 'Османско царство — након Балканских ратова 1913. и у Првом светском рату (Источна Тракија, Анадолија и Блиски исток, 1913–1918)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Османског царства (1913–1918); границе Natural Earth 10m/50m',
        geom: POLY_EAST_THRACE,
        ottomanEastAfrica: OTT_EA_P23
    },
    {
        periods: ['p4', 'p5', 'p6'],
        opis: 'Република Турска — Лозански мир 1923. (Мустафа Кемал Ататурк / Исмет Инени, 1923–1945)',
        razred: 'република', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе и Блиског истока (Лозански мир 1923.); границе Natural Earth 50m',
        geom: POLY_EAST_THRACE,
        ottomanEastAfrica: TURKEY_ONLY
    },

    // --- GERMANY (1890–1945) & ITALY (1890–1945) ---
    { periods: ['p1', 'p2', 'p3'], opis: 'Немачко царство — Вилхелм II (до капитулације 1918., 1890–1918)', razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1890–1918); границе Natural Earth 10m', geom: POLY_GERMAN_EMPIRE_P13 },
    { periods: ['p4'], opis: 'Немачка — Вајмарска република (1918–1933) и почетак Трећег рајха (до 1938.)', razred: 'република', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (Версајски мир 1919.); границе Natural Earth 10m', geom: POLY_WEIMAR_P4 },
    { periods: ['p5'], opis: 'Трећи рајх — Нацистичка Немачка (Аншлус Аустрије 1938., Чешка 1939., подела Пољске 1939., Алзас-Лорена 1940.)', razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Другог светског рата (1938–1941); границе Natural Earth 10m', geom: POLY_REICH_P5 },
    { periods: ['p6'], opis: 'Трећи рајх — Нацистичка Немачка са окупираним областима Европе (1941–1945)', razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална', izvor: 'Историјски атлас Другог светског рата (1941–1945); границе Natural Earth 10m', geom: POLY_REICH_P6 },

    { periods: ['p1', 'p2', 'p3'], opis: 'Краљевина Италија (Умберто I / Виктор Емануел III, 1890–1918)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (1890–1918); границе Natural Earth 10m', geom: POLY_ITALY_P13 },
    { periods: ['p4', 'p5'], opis: 'Краљевина Италија — са Јужним Тиролом и Истром од 1919/1920. (1918–1941)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Италије (Рапалски уговор 1920.); границе Natural Earth 10m', geom: POLY_ITALY_P45 },

    // --- FRANCE & LOW COUNTRIES ---
    { periods: ['p1', 'p2', 'p3'], opis: 'Француска Трећа република (1890–1918)', razred: 'република', vrsta: 'Француска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1890–1918); границе Natural Earth 10m', geom: POLY_FRANCE_P13 },
    { periods: ['p4', 'p5'], opis: 'Француска Трећа република — повратак Алзаса и Лорене 1918. (1918–1941)', razred: 'република', vrsta: 'Француска', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1918–1941); границе Natural Earth 10m', geom: POLY_FRANCE_P45 },
    { periods: ['p6'], opis: 'Француска — немачка окупација и Вишијевска Француска до ослобођења 1944. (1941–1945)', razred: 'република', vrsta: 'Француска', podvrsta: 'у саставу', izvor: 'Историјски атлас Другог светског рата (1941–1945); границе Natural Earth 10m', geom: POLY_FRANCE_P6 },
    { periods: ['p1', 'p2', 'p3', 'p4', 'p5'], opis: 'Краљевина Холандија (1890–1940)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1890–1940); границе Natural Earth 10m', geom: POLY_NETHERLANDS },
    { periods: ['p6'], opis: 'Холандија — немачка окупација (1940–1945)', razred: 'област', vrsta: 'Немачка', podvrsta: 'у саставу', izvor: 'Историјски атлас Другог светског рата (1940–1945); границе Natural Earth 10m', geom: POLY_NETHERLANDS },
    { periods: ['p1', 'p2', 'p3', 'p4', 'p5'], opis: 'Краљевина Белгија и Луксембург (1890–1940)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1890–1940); границе Natural Earth 10m', geom: POLY_BELGIUM_LUX },
    { periods: ['p6'], opis: 'Белгија и Луксембург — немачка окупација (1940–1945)', razred: 'област', vrsta: 'Немачка', podvrsta: 'у саставу', izvor: 'Историјски атлас Другог светског рата (1940–1945); границе Natural Earth 10m', geom: POLY_BELGIUM_LUX },

    // --- POLAND (1918–1939), BALTICS, FINLAND & RUSSIAN EMPIRE / USSR ---
    { periods: ['p4'], opis: 'Друга Пољска република — обнова Пољске 1918. до поделе 1939. (Јозеф Пилсудски, 1918–1938)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1918–1939); границе Natural Earth 10m', geom: POLY_POLAND_P4 },
    { periods: ['p4'], opis: 'Република Естонија (1918–1940)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1918–1940); границе Natural Earth 10m', geom: POLY_ESTONIA },
    { periods: ['p4'], opis: 'Република Летонија (1918–1940)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1918–1940); границе Natural Earth 10m', geom: POLY_LATVIA },
    { periods: ['p4'], opis: 'Република Литванија (1918–1940)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1918–1940); границе Natural Earth 10m', geom: POLY_LITHUANIA },
    { periods: ['p4', 'p5', 'p6'], opis: 'Република Финска — независна од 1917. (1918–1945)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1918–1945); границе Natural Earth 10m', geom: POLY_FINLAND },

    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Руска империја — Цар Николај II Романов (Први светски рат и Октобарска револуција 1917., 1890–1918)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе и Сибира (1890–1918); границе Natural Earth 10m',
        geom: POLY_RUSSIA_P13,
        siberiaOblasts: SIBERIA_FULL
    },
    {
        periods: ['p4'],
        opis: 'Савез Совјетских Социјалистичких Република (СССР) — основан 1922. (Лењин / Стаљин, 1918–1938)',
        razred: 'република', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас СССР-а (1918–1938); границе Natural Earth 10m',
        geom: POLY_USSR_P4,
        siberiaOblasts: SIBERIA_FULL
    },
    {
        periods: ['p5', 'p6'],
        opis: 'Савез Совјетских Социјалистичких Република (СССР) — припајање Балтика, Бесарабије и Западне Украјине 1939–1940., Велики отаџбински рат 1941–1945.',
        razred: 'република', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Другог светског рата (1939–1945); границе Natural Earth 10m',
        geom: POLY_USSR_P56,
        siberiaOblasts: SIBERIA_FULL
    },

    // --- SCANDINAVIA, BRITISH ISLES, CYPRUS, IBERIA ---
    { periods: ['p1', 'p2', 'p3', 'p4', 'p5'], opis: 'Краљевина Данска (1890–1940)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1890–1940); границе Natural Earth 10m', geom: POLY_DENMARK },
    { periods: ['p6'], opis: 'Данска — немачка окупација (1940–1945)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'у саставу', izvor: 'Историјски атлас Другог светског рата (1940–1945); границе Natural Earth 10m', geom: POLY_DENMARK },
    { periods: ALL_P, opis: 'Краљевина Шведска (раскид уније са Норвешком 1905., 1890–1945)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1890–1945); границе Natural Earth 10m', geom: POLY_SWEDEN },
    { periods: ['p1', 'p2', 'p3', 'p4', 'p5'], opis: 'Краљевина Норвешка — независна од 1905. (1890–1940)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Северне Европе (1890–1940); границе Natural Earth 10m', geom: POLY_NORWAY },
    { periods: ['p6'], opis: 'Норвешка — немачка окупација (1940–1945)', razred: 'краљевина', vrsta: 'Немачка', podvrsta: 'у саставу', izvor: 'Историјски атлас Другог светског рата (1940–1945); границе Natural Earth 10m', geom: POLY_NORWAY },
    { periods: ['p1', 'p2', 'p3'], opis: 'Уједињено Краљевство Велике Британије и Ирске (1890–1918)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1890–1918); границе Natural Earth 10m', geom: POLY_UK_FULL_P13 },
    { periods: ['p4', 'p5', 'p6'], opis: 'Уједињено Краљевство Велике Британије и Северне Ирске (1918–1945)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1918–1945); границе Natural Earth 10m', geom: POLY_UK_P46 },
    { periods: ['p4', 'p5', 'p6'], opis: 'Ирска — Ирска Слободна Држава од 1922. (1922–1945)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Европе (1922–1945); границе Natural Earth 10m', geom: POLY_IRELAND_P46 },
    { periods: ALL_P, opis: 'Британски Кипар — крунска колонија од 1925. (Уједињено Краљевство, 1890–1945)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Средоземља (1890–1945); границе Natural Earth 50m', geom: POLY_CYPRUS_BRITISH },
    { periods: ALL_P, opis: 'Шпанија — Краљевина / Друга република / Франкова Шпанија (1890–1945)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1890–1945); границе Natural Earth 10m', geom: POLY_SPAIN },
    { periods: ALL_P, opis: 'Португалија — Краљевина / Република од 1910. (1890–1945)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', izvor: 'Историјски атлас Западне Европе (1890–1945); границе Natural Earth 10m', geom: POLY_PORTUGAL }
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
        console.log('✓ Natural Earth 50m land mask built for 1890–1945');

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
        console.log(`\n✓ Saved ${features.length} high-res borders (1890–1945) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error('Build failed:', err);
    process.exit(1);
});
