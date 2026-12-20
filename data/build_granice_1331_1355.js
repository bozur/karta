/**
 * Build high-resolution, topologically exact (0 overlap) historical borders
 * for the Balkans 1331–1355 using shared river/mountain arcs + PostGIS
 * ST_Intersection against Natural Earth 50m coastlines.
 *
 * Output: data/granice_1331_1355_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1331_1355_hires.geojson');

function rev(arc) {
    return arc.slice().reverse();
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
// SHARED TOPOLOGICAL ARCS (real river courses & mountain chains)
// ============================================================

// 1. Una -> Sava (western Bosnian northern border): Una mouth to Drina mouth
const ARC_SAVA_BOSNA = [
    [16.92, 45.27], [17.25, 45.15], [17.52, 45.11], [17.80, 45.14],
    [18.01, 45.16], [18.30, 45.09], [18.47, 45.06], [18.67, 45.01],
    [18.81, 44.87], [19.05, 44.89], [19.35, 44.89]
];

// 2. Sava -> Danube (northern Serbian border with Hungary): Drina mouth to Timok mouth
const ARC_SAVA_DUNAV_SRB = [
    [19.35, 44.89], [19.55, 44.97], [19.70, 44.77], [19.95, 44.73],
    [20.20, 44.67], [20.45, 44.82], [20.72, 44.72], [20.93, 44.67],
    [21.18, 44.75], [21.52, 44.75], [21.63, 44.65], [21.95, 44.64],
    [22.24, 44.47], [22.42, 44.68], [22.61, 44.61], [22.52, 44.38],
    [22.67, 44.21]
];

// 3. Lower Danube (northern Bulgarian border): Timok mouth to Black Sea / Dobruja
const ARC_DUNAV_BUG = [
    [22.67, 44.21], [22.88, 44.00], [23.23, 43.82], [23.75, 43.77],
    [24.20, 43.74], [24.89, 43.71], [25.35, 43.62], [25.95, 43.85],
    [26.61, 44.05], [27.26, 44.12], [27.95, 44.34], [28.03, 44.78],
    [28.22, 45.26], [28.80, 45.22], [29.65, 45.22]
];

// 4. Drina -> Eastern Herzegovina -> Neretva mouth (Serbia / Bosnia border)
const ARC_DRINA_NERETVA = [
    [19.35, 44.89], [19.22, 44.68], [19.16, 44.52], [19.10, 44.38],
    [19.34, 44.19], [19.56, 43.97], [19.29, 43.78], [19.00, 43.67],
    [18.78, 43.51], [18.54, 43.17], [18.22, 43.25], [17.90, 43.20],
    [17.70, 43.05], [17.50, 42.98], [17.35, 42.90]
];

// 5. Serbia / Bulgaria border: Timok mouth -> Stara Planina -> Osogovo -> Rila
const ARC_SRB_BUG = [
    [22.67, 44.21], [22.52, 43.95], [22.45, 43.72], [22.66, 43.47],
    [22.92, 43.22], [22.77, 42.98], [22.55, 42.82], [22.62, 42.58],
    [22.86, 42.36], [23.12, 42.16], [23.45, 41.92]
];

// 6. Southern Serbia border 1331–1345 (before imperial expansion): Drin mouth -> Ohrid -> Prilep -> Strumica -> Rila
const ARC_SRB_SOUTH_1331 = [
    [19.48, 41.74], [19.75, 41.66], [20.12, 41.58], [20.48, 41.52],
    [20.68, 41.22], [20.92, 41.10], [21.30, 41.22], [21.62, 41.35],
    [22.05, 41.40], [22.48, 41.42], [22.85, 41.45], [23.22, 41.62],
    [23.45, 41.92]
];

// 7. Eastern border of Serbian Empire 1346–1355: Rila -> Mesta (Nestos) river -> Aegean Sea
const ARC_MESTA_1346 = [
    [23.45, 41.92], [23.72, 41.72], [23.95, 41.48], [24.22, 41.28],
    [24.55, 41.12], [24.78, 40.82]
];

// 8. Bulgaria / Roman Empire border (1331–1355): Rila -> Rhodopes -> Maritsa -> Strandzha -> Black Sea
const ARC_BUG_ROM = [
    [23.45, 41.92], [24.05, 41.98], [24.65, 42.02], [25.25, 41.95],
    [25.85, 41.92], [26.45, 42.05], [27.05, 42.18], [27.65, 42.35],
    [28.10, 42.45]
];

// 9. Sea-side outer envelopes (intentionally extend into sea; PostGIS ST_Intersection trims to exact Natural Earth coastline!)
const SEA_ADRIATIC_SRB_1331 = [
    [17.35, 42.90], [17.00, 42.50], [18.20, 41.80], [19.00, 41.55], [19.48, 41.74]
];

const SEA_ADRIATIC_IONIAN_AEGEAN_1346 = [
    [17.35, 42.90], [16.95, 42.45], [18.10, 41.70], [18.90, 40.90],
    [19.15, 39.80], [20.10, 38.60], [21.10, 38.25], [22.15, 38.30],
    [22.75, 38.45], [23.15, 38.75], [23.35, 39.25], [23.90, 39.85],
    [24.45, 40.25], [24.85, 40.65], [24.78, 40.82]
];

// Roman Empire outer envelope (Thrace, Constantinople, western Anatolia edge, northern Aegean, Thessaly/Epirus in 1331–1345)
const ROM_EAST_SEA = [
    [28.10, 42.45], [29.40, 41.55], [29.55, 40.85], [28.30, 40.35],
    [26.70, 39.95], [25.40, 40.25], [24.78, 40.82]
];

const ROM_SOUTH_1331 = [
    [24.78, 40.82], [24.50, 40.15], [23.85, 39.55], [23.30, 38.80],
    [22.80, 38.35], [21.80, 38.20], [20.80, 38.45], [19.95, 39.00],
    [19.20, 40.10], [19.05, 41.20], [19.48, 41.74]
];

// Bulgaria Black Sea envelope
const SEA_BLACK_BUG = [
    [29.65, 45.22], [29.85, 44.30], [29.10, 43.30], [28.10, 42.45]
];

// Bosnia western border (Una -> Dinara -> Cetina -> Neretva mouth)
const ARC_BOSNA_WEST = [
    [17.35, 42.90], [17.05, 43.25], [16.82, 43.62], [16.45, 44.02],
    [16.15, 44.45], [15.92, 44.82], [16.35, 45.12], [16.92, 45.27]
];

// Hungary outer envelope (Carpathian basin: Croatia/Slavonia/Dalmatian hinterland to Bosnia & sea, Slovakia, Transylvania)
const ARC_HUNGARY_NORTH = [
    [22.67, 44.21], [23.35, 44.95], [24.55, 45.35], [25.65, 45.55],
    [26.35, 46.15], [25.95, 47.05], [25.15, 47.75], [24.15, 48.25],
    [22.85, 48.85], [21.25, 49.30], [19.65, 49.35], [18.45, 49.55],
    [17.65, 48.85], [17.05, 48.20], [16.55, 47.65], [16.15, 46.95], [15.65, 46.15],
    [15.25, 45.45], [14.55, 45.25], [14.20, 44.80], [14.60, 44.10],
    [15.30, 43.35], [16.40, 42.75], [17.35, 42.90], [17.05, 43.25],
    [16.82, 43.62], [16.45, 44.02], [16.15, 44.45], [15.92, 44.82],
    [16.35, 45.12], [16.92, 45.27]
];

// 10. Wallachia (Кнежевина Влашка, 1331–1355): Southern Carpathians (shared with Hungary) -> Lower Danube (shared with Bulgaria)
const ARC_CARPATHIANS_WALLACHIA = [
    [22.67, 44.21], [23.35, 44.95], [24.55, 45.35], [25.65, 45.55],
    [26.35, 45.75], [27.20, 45.70], [28.05, 45.45], [28.22, 45.26]
];

// 11. Venetian Republic — Venice, Western/Southern Istria & Dalmatian coast/islands (Zadar, Šibenik, Trogir, Split, Dubrovnik)
const POLY_VENICE_DALMATIA = stitch([
    [12.15, 45.45], [12.55, 45.65], [13.55, 45.65], [13.90, 45.40],
    [14.15, 45.05], [14.60, 44.85], [15.05, 44.45], [15.55, 44.10],
    [16.15, 43.75], [16.65, 43.55], [17.15, 43.20], [17.55, 42.90],
    [18.18, 42.68], [18.38, 42.45], [17.70, 42.15], [15.50, 43.15],
    [13.40, 44.45], [12.15, 45.20], [12.15, 45.45]
]);

// 12a. Ottoman State (Orhan I, 1331–1345): Bithynia (Bursa, Nicaea/Iznik, Nicomedia/Izmit)
const POLY_OTTOMAN_1331 = stitch([
    [28.10, 39.80], [28.30, 40.55], [29.20, 41.55], [30.70, 41.55],
    [31.10, 40.30], [30.40, 39.65], [28.90, 39.65], [28.10, 39.80]
]);

// 12b. Ottoman State (Orhan I, 1346–1355): Bithynia + annexed Karasi (1345, Dardanelles) + Gallipoli (1354) + expansion toward Ankara
const POLY_OTTOMAN_1346 = stitch([
    [26.05, 39.25], [26.25, 40.25], [26.85, 40.68], [27.15, 40.55],
    [27.60, 40.40], [28.30, 40.55], [29.20, 41.55], [31.20, 41.65],
    [33.10, 40.60], [33.00, 39.65], [30.80, 39.45], [28.40, 39.25],
    [27.20, 39.15], [26.05, 39.25]
]);

// 13. Full Holy Roman Empire (Свето римско царство, 1331–1355):
// Germany, Bohemia/Moravia, Silesia, Austria, Slovenia, Switzerland, Low Countries, Burgundy/Savoy, Northern Italy (Lombardy & Tuscany)
const POLY_HRE_1331 = stitch([
    // Shared eastern border with Venice (covers eastern Istria/Pazin; ST_Difference subtracts Venetian western Istria) and Hungary up to Bratislava
    [12.15, 45.45], [12.55, 45.65], [13.55, 45.65], [13.60, 44.80],
    [14.20, 44.80], [14.55, 45.25], [15.25, 45.45], [15.65, 46.15],
    [16.15, 46.95], [16.55, 47.65], [17.05, 48.20],
    // Moravia & Silesia (border with Hungary/Slovakia & Poland)
    [17.65, 48.85], [18.45, 49.55], [18.85, 50.15], [18.25, 50.95],
    [17.55, 51.65], [16.15, 52.35], [15.65, 53.15], [16.85, 54.15],
    [17.50, 54.85],
    // Baltic Sea & North Sea outer envelope (trimmed by Natural Earth 50m land)
    [14.50, 54.60], [11.00, 54.70], [9.60, 54.50], [8.10, 54.30],
    [6.50, 53.70], [4.50, 53.20], [3.20, 51.40],
    // Western border with France (Flanders, Hainaut, Lorraine, Franche-Comté, Savoy/Provence)
    [3.80, 50.50], [4.75, 49.75], [5.45, 49.10], [5.65, 48.10],
    [5.40, 47.20], [5.15, 46.20], [4.85, 45.10], [4.70, 44.10],
    [4.60, 43.30],
    // Ligurian & Tyrrhenian coast envelope (Provence -> Genoa -> Tuscany)
    [6.50, 43.10], [8.80, 44.10], [10.10, 43.60], [10.60, 42.65],
    // Southern border with Papal States (Tuscany -> Emilia -> Po delta, below Venice)
    [11.65, 42.75], [12.15, 43.45], [12.40, 44.15], [12.35, 44.95],
    [12.15, 45.45]
]);

// 14. Southern Greece — Peloponnese & Attica (Principality of Achaea / Duchy of Athens / Despotate of Morea, 1331–1355)
const POLY_SOUTHERN_GREECE_1331 = stitch([
    [20.80, 38.45], [21.80, 38.20], [22.80, 38.35], [23.80, 38.35],
    [24.40, 37.60], [23.20, 36.20], [21.40, 36.40], [20.60, 37.60],
    [20.80, 38.45]
]);

// 15. Papal States (Папска држава, 1331–1355): Central Italy (Rome, Lazio, Umbria, Marche, Romagna)
const POLY_PAPAL_STATES_1331 = stitch([
    [10.60, 42.65], [11.65, 42.75], [12.15, 43.45], [12.40, 44.15],
    [12.35, 44.95], [13.20, 44.50], [14.10, 43.55], [13.95, 42.85],
    [13.45, 42.20], [13.20, 41.35], [12.20, 41.40], [11.30, 42.00],
    [10.60, 42.65]
]);

// 16. Kingdom of Naples — Angevins (Напуљска краљевина, 1331–1355): Southern mainland Italy
const POLY_NAPLES_1331 = stitch([
    [13.20, 41.35], [13.45, 42.20], [13.95, 42.85], [14.60, 42.75],
    [16.30, 42.05], [18.80, 40.20], [17.40, 38.60], [15.70, 37.80],
    [15.65, 38.22], [14.70, 39.80], [13.60, 40.90], [13.20, 41.35]
]);

// 17. Kingdom of Sicily — Crown of Aragon (Краљевина Сицилија, 1331–1355): Sicily & Sardinia
const POLY_SICILY_1331 = stitch([
    [12.10, 38.30], [15.70, 38.35], [15.65, 37.80], [15.40, 36.50],
    [12.20, 37.20], [12.10, 38.30]
]);

// 18. Kingdom of France (Краљевина Француска, 1331–1355) — FULL natural borders (Atlantic, Channel, Pyrenees, HRE)
const POLY_FRANCE_1331 = stitch([
    // Shared eastern border with HRE (North Sea / Flanders down to Rhone / Provence)
    [3.20, 51.40], [3.80, 50.50], [4.75, 49.75], [5.45, 49.10],
    [5.65, 48.10], [5.40, 47.20], [5.15, 46.20], [4.85, 45.10],
    [4.70, 44.10], [4.60, 43.30],
    // Mediterranean coast -> Pyrenees (border with Aragon / Navarre)
    [3.40, 42.30], [2.00, 42.45], [0.50, 42.65], [-1.00, 42.95],
    [-1.85, 43.35],
    // Bay of Biscay, Brittany, English Channel outer sea envelope (trimmed to exact Natural Earth 50m coast)
    [-2.50, 44.50], [-4.80, 47.20], [-5.30, 48.55], [-2.50, 49.85],
    [0.50, 50.30], [1.60, 51.15], [3.20, 51.40]
]);

// 19. Kingdom of Poland (Краљевина Пољска — Казимир III Велики, 1331–1355): north of Hungary/Carpathians, east of HRE/Silesia
const POLY_POLAND_1331 = stitch([
    [18.45, 49.55], [18.85, 50.15], [18.25, 50.95], [17.55, 51.65],
    [16.15, 52.35], [15.65, 53.15], [16.85, 54.15], [18.10, 53.50],
    [19.40, 53.25], [21.30, 53.20], [22.90, 52.70], [23.60, 51.50],
    [24.80, 50.40], [25.20, 49.10], [25.20, 48.35], [25.15, 47.75],
    [24.15, 48.25], [22.85, 48.85], [21.25, 49.30], [19.65, 49.35],
    [18.45, 49.55]
]);

// 20. State of the Teutonic Order — Prussia (Држава Тевтонског реда, 1331–1355): Baltic coast north of Poland
const POLY_TEUTONIC_1331 = stitch([
    [16.85, 54.15], [17.50, 54.85], [20.50, 55.90], [21.20, 56.10],
    [22.60, 55.50], [22.90, 54.20], [22.50, 53.30], [21.30, 53.20],
    [19.40, 53.25], [18.10, 53.50], [16.85, 54.15]
]);

// 21. Grand Duchy of Lithuania (Велика кнежевина Литванија, 1331–1355) — FULL natural borders (Lithuania, Belarus, Kiev)
const POLY_LITHUANIA_1331 = stitch([
    [22.50, 53.30], [22.90, 54.20], [22.60, 55.50], [23.80, 56.35],
    [25.60, 56.25], [27.40, 55.95], [29.40, 56.10], [31.20, 55.55],
    [32.30, 54.50], [32.70, 53.10], [32.40, 51.60], [31.40, 50.35],
    [29.80, 49.65], [27.80, 49.25], [25.20, 49.10], [24.80, 50.40],
    [23.60, 51.50], [22.90, 52.70], [21.30, 53.20], [22.50, 53.30]
]);

// 22. Moldavian March (1346–1355 only, Voivode Dragoș, vassal of Hungary; in 1331–1345 this territory was under the Golden Horde)
const POLY_MOLDAVIA_1346 = stitch([
    [25.15, 47.75], [25.95, 47.05], [26.35, 46.15], [25.65, 45.55],
    [26.35, 45.75], [27.20, 45.70], [28.05, 45.45], [28.22, 45.26],
    [28.80, 45.22], [29.65, 45.22], [30.35, 46.15], [29.95, 46.75],
    [29.10, 47.35], [28.50, 48.05], [27.40, 48.45], [26.20, 48.55],
    [25.20, 48.35], [25.15, 47.75]
]);

// 22b. Golden Horde (Златна Хорда — Узбек-кан / Џанибек, 1331–1355) — FULL natural borders from Carpathians/Dniester to Volga & Caspian Sea
const POLY_GOLDEN_HORDE = stitch([
    // Western border along Carpathians / Moldavia (1331–1345) & Poland/Lithuania (closes Brașov triangle cleanly!)
    [25.15, 47.75], [25.95, 47.05], [26.35, 46.15], [25.65, 45.55],
    [26.35, 45.75], [27.20, 45.70], [28.05, 45.45], [28.22, 45.26],
    [28.80, 45.22], [29.65, 45.22],
    // Black Sea, Crimea, Sea of Azov, North Caucasus to Caspian Sea
    [32.50, 45.40], [33.50, 44.30], [36.50, 44.70], [39.50, 43.40],
    [44.00, 42.80], [48.20, 41.80], [49.00, 44.50], [51.80, 46.80],
    // Lower/Middle Volga & Ural steppe northern border back to Russian principalities & Lithuania
    [52.20, 50.50], [51.50, 54.50], [49.00, 56.20], [45.00, 55.20],
    [41.50, 53.60], [38.00, 52.40], [35.00, 51.50], [32.40, 51.60],
    [31.40, 50.35], [29.80, 49.65], [27.80, 49.25], [25.20, 49.10],
    [25.20, 48.35], [25.15, 47.75]
]);

// 22c. Grand Duchy of Moscow / Vladimir-Suzdal Rus (Велика кнежевина Московска и Владимирска, Иван I Калита / Симеон Поносни, 1331–1355)
const POLY_MUSCOVY_1331 = stitch([
    [32.30, 54.50], [32.70, 53.10], [32.40, 51.60], [35.00, 51.50],
    [38.00, 52.40], [41.50, 53.60], [45.00, 55.20], [49.00, 56.20],
    [47.50, 58.60], [44.50, 59.80], [40.50, 59.50], [37.50, 58.20],
    [34.80, 57.20], [32.60, 56.10], [31.20, 55.55], [32.30, 54.50]
]);

// 22d. Novgorod Republic (Новгородска република, 1331–1355): NW Rus from Gulf of Finland & Lake Ladoga to White Sea
const POLY_NOVGOROD_1331 = stitch([
    [28.00, 57.60], [27.40, 55.95], [29.40, 56.10], [31.20, 55.55],
    [32.60, 56.10], [34.80, 57.20], [37.50, 58.20], [40.50, 59.50],
    [44.50, 59.80], [45.50, 62.50], [41.50, 64.80], [36.00, 64.50],
    [32.00, 63.20], [29.50, 61.20], [28.20, 59.90], [27.80, 58.80],
    [28.00, 57.60]
]);

// 23. Venetian Crete — Candia (Млетачки Крит / Кандија, 1331–1355)
const POLY_CRETE_VENICE = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10],
    [23.40, 35.75]
]);

// 24. Individual Anatolian Turkish Beyliks (full natural historical borders, no artificial cutoffs)
// 24a. Beylik of Karasi (1331–1345 only; annexed by Ottoman State in 1345!)
const POLY_BEYLIK_KARASI_1331 = stitch([
    [26.05, 39.25], [26.25, 40.25], [27.60, 40.45], [28.30, 40.55],
    [28.10, 39.80], [28.40, 39.25], [27.20, 39.15], [26.05, 39.25]
]);

// 24b. Beylik of Saruhan (Manisa / northern Aegean Anatolia, 1331–1355)
const POLY_BEYLIK_SARUHAN = stitch([
    [26.50, 39.20], [27.20, 39.15], [28.40, 39.25], [28.75, 38.65],
    [28.10, 38.45], [27.15, 38.55], [26.50, 38.75], [26.50, 39.20]
]);

// 24c. Beylik of Aydin (Smyrna/Izmir & Ephesus, 1331–1355)
const POLY_BEYLIK_AYDIN = stitch([
    [26.20, 38.65], [27.15, 38.55], [28.10, 38.45], [28.75, 38.65],
    [29.10, 38.10], [28.45, 37.65], [27.30, 37.55], [26.20, 37.90],
    [26.20, 38.65]
]);

// 24d. Beylik of Mentese (SW Anatolia / Caria, 1331–1355)
const POLY_BEYLIK_MENTESE = stitch([
    [27.00, 37.55], [28.45, 37.65], [29.35, 37.35], [29.45, 36.45],
    [27.90, 36.55], [27.00, 36.90], [27.00, 37.55]
]);

// 24e. Beylik of Germiyan (Kutahya / western interior Anatolia, 1331–1355)
const POLY_BEYLIK_GERMIYAN = stitch([
    [28.10, 39.80], [28.90, 39.65], [30.40, 39.65], [31.10, 39.35],
    [31.05, 38.40], [30.10, 37.85], [29.10, 38.10], [28.75, 38.65],
    [28.40, 39.25], [28.10, 39.80]
]);

// 24f. Beylik of Hamid & Teke (Pisidia & Antalya coast, 1331–1355)
const POLY_BEYLIK_HAMID_TEKE = stitch([
    [29.10, 38.10], [30.10, 37.85], [31.05, 38.40], [31.70, 37.80],
    [32.15, 36.55], [30.40, 36.15], [29.45, 36.45], [29.35, 37.35],
    [28.45, 37.65], [29.10, 38.10]
]);

// 24g. Beylik of Candar / Isfendiyar (Kastamonu & Sinop, Black Sea coast, 1331–1355)
const POLY_BEYLIK_CANDAR = stitch([
    [30.70, 41.55], [32.30, 42.10], [35.30, 42.20], [35.40, 41.15],
    [34.20, 40.75], [32.90, 40.60], [31.10, 40.30], [30.70, 41.55]
]);

// 24h. Beylik of Karaman (Konya & Cilician coast — strongest Anatolian beylik, 1331–1355)
const POLY_BEYLIK_KARAMAN = stitch([
    [31.05, 38.40], [31.10, 39.35], [32.80, 39.55], [34.40, 38.95],
    [35.20, 37.90], [34.70, 36.70], [33.20, 36.05], [32.15, 36.55],
    [31.70, 37.80], [31.05, 38.40]
]);

// 24i. Beylik of Eretna (Ankara, Sivas, Kayseri — central-eastern Anatolia, successor to Ilkhanate, 1331–1355)
const POLY_BEYLIK_ERETNA = stitch([
    [30.40, 39.65], [31.10, 40.30], [32.90, 40.60],
    [34.20, 40.75], [35.40, 41.15], [37.40, 40.75], [39.20, 40.15],
    [39.40, 39.15], [37.80, 38.45], [36.20, 38.25], [35.20, 37.90],
    [34.40, 38.95], [32.80, 39.55], [31.10, 39.35], [30.40, 39.65]
]);

// Inner subdivision ("у саставу"): Zetska oblast (1346–1355)
const POLY_ZETA_RAW = stitch([
    [18.45, 42.42], [18.62, 42.68], [18.92, 42.86], [19.32, 42.95],
    [19.72, 42.82], [20.02, 42.60], [19.95, 42.25], [19.82, 41.95],
    [19.62, 41.78], [19.25, 41.70], [18.80, 41.95], [18.45, 42.42]
]);

// ============================================================
// FEATURE DEFINITIONS
// ============================================================

const DEFINITIONS = [
    // PERIOD 1 (1331–1345) — sovereign/vassal order for guaranteed 0-overlap ST_Difference
    {
        period: 'p1',
        opis: 'Краљевина Србија (Стефан Душан, 1331–1345)',
        razred: 'краљевина',
        vrsta: 'Србска',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1346-04-15 23:59',
        izvor: 'Историјски атлас Балкана (1331–1345); обална линија Natural Earth 50m',
        geom: stitch(ARC_SAVA_DUNAV_SRB, ARC_SRB_BUG, rev(ARC_SRB_SOUTH_1331), rev(SEA_ADRIATIC_SRB_1331), rev(ARC_DRINA_NERETVA))
    },
    {
        period: 'p1',
        opis: 'Римско царство (1331–1345)',
        razred: 'царевина',
        vrsta: 'Римска',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1346-04-15 23:59',
        izvor: 'Историјски атлас Балкана (1331–1345); обална линија Natural Earth 50m',
        geom: stitch(ARC_SRB_SOUTH_1331, ARC_BUG_ROM, ROM_EAST_SEA, ROM_SOUTH_1331)
    },
    // PERIOD 2 (1346–1355)
    {
        period: 'p2',
        opis: 'Српско царство (Цар Стефан Душан, 1346–1355)',
        razred: 'царевина',
        vrsta: 'Србска',
        podvrsta: 'самостална',
        vrijeme0: '1346-04-16 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана (1346–1355); обална линија Natural Earth 50m',
        geom: stitch(ARC_SAVA_DUNAV_SRB, ARC_SRB_BUG, ARC_MESTA_1346, rev(SEA_ADRIATIC_IONIAN_AEGEAN_1346), rev(ARC_DRINA_NERETVA))
    },
    {
        period: 'p2',
        opis: 'Римско царство (1346–1355)',
        razred: 'царевина',
        vrsta: 'Римска',
        podvrsta: 'самостална',
        vrijeme0: '1346-04-16 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана (1346–1355); обална линија Natural Earth 50m',
        geom: stitch(ARC_BUG_ROM, ROM_EAST_SEA, rev(ARC_MESTA_1346))
    },
    // SPAN BOTH PERIODS (1331–1355) — neighbors with shared river/mountain borders
    {
        period: 'both',
        opis: 'Друго бугарско царство (вазал Србије, Јован Александар, 1331–1355)',
        razred: 'царевина',
        vrsta: 'Србска',
        podvrsta: 'вазална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана (1331–1355); обална линија Natural Earth 50m',
        geom: stitch(ARC_DUNAV_BUG, SEA_BLACK_BUG, rev(ARC_BUG_ROM), rev(ARC_SRB_BUG))
    },
    {
        period: 'both',
        opis: 'Млетачка република — Венеција, Истра и Далмација (1331–1355)',
        razred: 'република',
        vrsta: 'Млетачка',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана и Јадрана (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_VENICE_DALMATIA
    },
    {
        period: 'both',
        opis: 'Краљевина Угарска (Карло I Роберт / Лајош I Велики, 1331–1355)',
        razred: 'краљевина',
        vrsta: 'Угарска',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана (1331–1355); обална линија Natural Earth 50m',
        geom: stitch(ARC_SAVA_BOSNA, ARC_SAVA_DUNAV_SRB, ARC_HUNGARY_NORTH)
    },
    {
        period: 'both',
        opis: 'Бановина Босна (Стефан II Котроманић, 1331–1355)',
        razred: 'бановина',
        vrsta: 'Србска',
        podvrsta: 'вазална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана (1331–1355); обална линија Natural Earth 50m',
        geom: stitch(ARC_SAVA_BOSNA, ARC_DRINA_NERETVA, ARC_BOSNA_WEST)
    },
    {
        period: 'both',
        opis: 'Кнежевина Влашка (Басараб I / Никола Александар, 1331–1355)',
        razred: 'кнежевина',
        vrsta: 'Влашка / Молдавија',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана (1331–1355); обална линија Natural Earth 50m',
        geom: stitch(ARC_CARPATHIANS_WALLACHIA, rev(ARC_DUNAV_BUG.slice(0, 13)))
    },
    {
        period: 'p1',
        opis: 'Османска држава — Орхан I, Битинија (1331–1345)',
        razred: 'кнежевина',
        vrsta: 'Турска',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1346-04-15 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1345); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_1331
    },
    {
        period: 'p2',
        opis: 'Османска држава — Орхан I, Караси, Галипоље и Анкара (1346–1355)',
        razred: 'кнежевина',
        vrsta: 'Турска',
        podvrsta: 'самостална',
        vrijeme0: '1346-04-16 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана и Мале Азије (1346–1355); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_1346
    },
    {
        period: 'both',
        opis: 'Свето римско царство (1331–1355)',
        razred: 'царевина',
        vrsta: 'Немачка',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_HRE_1331
    },
    {
        period: 'both',
        opis: 'Ахајска кнежевина и Атинско војводство — Пелопонез и Атика (1331–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_SOUTHERN_GREECE_1331
    },
    {
        period: 'both',
        opis: 'Папска држава — средња Италија (1331–1355)',
        razred: 'област',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_PAPAL_STATES_1331
    },
    {
        period: 'both',
        opis: 'Напуљска краљевина — Анжујци (1331–1355)',
        razred: 'краљевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_NAPLES_1331
    },
    {
        period: 'both',
        opis: 'Краљевина Сицилија — Арагон (1331–1355)',
        razred: 'краљевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_SICILY_1331
    },
    {
        period: 'both',
        opis: 'Краљевина Француска (1331–1355)',
        razred: 'краљевина',
        vrsta: 'Француска',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_FRANCE_1331
    },
    {
        period: 'both',
        opis: 'Краљевина Пољска (Казимир III Велики, 1331–1355)',
        razred: 'краљевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_POLAND_1331
    },
    {
        period: 'both',
        opis: 'Држава Тевтонског реда — Пруска (1331–1355)',
        razred: 'област',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_TEUTONIC_1331
    },
    {
        period: 'both',
        opis: 'Велика кнежевина Литванија (1331–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_LITHUANIA_1331
    },
    {
        period: 'p2',
        opis: 'Молдавска марка — војвода Драгош, вазал Угарске (1346–1355)',
        razred: 'кнежевина',
        vrsta: 'Угарска',
        podvrsta: 'вазална',
        vrijeme0: '1346-04-16 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Источне Европе (1346–1355); обална линија Natural Earth 50m',
        geom: POLY_MOLDAVIA_1346
    },
    {
        period: 'p1',
        opis: 'Златна Хорда — Узбек-кан / Џанибек (1331–1345)',
        razred: 'царевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1346-04-15 23:59',
        izvor: 'Историјски атлас Источне Европе (1331–1345); обална линија Natural Earth 50m',
        geom: POLY_GOLDEN_HORDE
    },
    {
        period: 'p2',
        opis: 'Златна Хорда — Џанибек (1346–1355)',
        razred: 'царевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1346-04-16 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Источне Европе (1346–1355); обална линија Natural Earth 50m',
        geom: POLY_GOLDEN_HORDE
    },
    {
        period: 'both',
        opis: 'Велика кнежевина Владимирско-московска (Иван I Калита / Симеон Поносни, 1331–1355)',
        razred: 'кнежевина',
        vrsta: 'Руска',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Источне Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_MUSCOVY_1331
    },
    {
        period: 'both',
        opis: 'Новгородска република (1331–1355)',
        razred: 'република',
        vrsta: 'Руска',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Источне Европе (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_NOVGOROD_1331
    },
    {
        period: 'both',
        opis: 'Млетачка република — Крит / Кандија (1331–1355)',
        razred: 'република',
        vrsta: 'Млетачка',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Средоземља (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_CRETE_VENICE
    },
    {
        period: 'p1',
        opis: 'Беглук Караси — сјеверозападна Мала Азија (1331–1345)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1346-04-15 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1345); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_KARASI_1331
    },
    {
        period: 'both',
        opis: 'Беглук Сарухан — Маниса (1331–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_SARUHAN
    },
    {
        period: 'both',
        opis: 'Беглук Ајдин — Смирна и Ефес (1331–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_AYDIN
    },
    {
        period: 'both',
        opis: 'Беглук Ментеше — југозападна Мала Азија (1331–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_MENTESE
    },
    {
        period: 'p1',
        opis: 'Беглук Гермијан — Кутахија (1331–1345)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1346-04-15 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1345); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_GERMIYAN
    },
    {
        period: 'p2',
        opis: 'Беглук Гермијан — Кутахија (1346–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1346-04-16 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Мале Азије (1346–1355); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_GERMIYAN
    },
    {
        period: 'both',
        opis: 'Беглук Хамид и Теке — Анталија и Писидија (1331–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_HAMID_TEKE
    },
    {
        period: 'p1',
        opis: 'Беглук Џандар — Кастамону и Синоп (1331–1345)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1346-04-15 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1345); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_CANDAR
    },
    {
        period: 'p2',
        opis: 'Беглук Џандар — Кастамону и Синоп (1346–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1346-04-16 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Мале Азије (1346–1355); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_CANDAR
    },
    {
        period: 'both',
        opis: 'Беглук Караман — Конија (1331–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1355); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_KARAMAN
    },
    {
        period: 'p1',
        opis: 'Беглук Еретна — Анкара, Сивас и Кајсери (1331–1345)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1331-09-08 00:00',
        vrijeme1: '1346-04-15 23:59',
        izvor: 'Историјски атлас Мале Азије (1331–1345); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_ERETNA
    },
    {
        period: 'p2',
        opis: 'Беглук Еретна — Сивас и Кајсери (1346–1355)',
        razred: 'кнежевина',
        vrsta: 'Остало',
        podvrsta: 'самостална',
        vrijeme0: '1346-04-16 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Мале Азије (1346–1355); обална линија Natural Earth 50m',
        geom: POLY_BEYLIK_ERETNA
    },
    // INNER SUBDIVISION ("у саставу") — sits inside Serbian Empire 1346–1355
    {
        period: 'sub_p2',
        opis: 'Зетска област (у саставу Српског царства, 1346–1355)',
        razred: 'област',
        vrsta: 'Србска',
        podvrsta: 'у саставу',
        vrijeme0: '1346-04-16 00:00',
        vrijeme1: '1355-12-20 23:59',
        izvor: 'Историјски атлас Балкана (1346–1355); обална линија Natural Earth 50m',
        geom: POLY_ZETA_RAW
    }
];

async function main() {
    const landRaw = JSON.parse(fs.readFileSync(LAND_PATH, 'utf8'));
    const client = await pool.connect();
    try {
        // 1. Build a single PostGIS land mask clipped to the wider Balkan + NW Anatolia + Austria bounding box
        await client.query(`CREATE TEMP TABLE tmp_land (geom geometry(Geometry, 4326))`);
        for (const f of landRaw.features) {
            await client.query(
                `INSERT INTO tmp_land (geom)
                 SELECT ST_Intersection(
                     ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)),
                     ST_MakeEnvelope(-5.8, 34.5, 53.0, 65.5, 4326)
                 )
                 WHERE ST_Intersects(
                     ST_SetSRID(ST_GeomFromGeoJSON($1), 4326),
                     ST_MakeEnvelope(-5.8, 34.5, 53.0, 65.5, 4326)
                 )`,
                [JSON.stringify(f.geometry)]
            );
        }
        const landUnionRes = await client.query(`
            SELECT ST_AsEWKT(ST_MakeValid(ST_Union(geom))) AS land_wkt FROM tmp_land WHERE NOT ST_IsEmpty(geom)
        `);
        const landWkt = landUnionRes.rows[0].land_wkt;
        console.log('✓ Balkan Natural Earth 50m land mask built');

        // 2. Intersect each polity with real coastline and enforce 0 overlap within each period
        const builtByPeriod = { p1: [], p2: [] };
        const features = [];

        for (const def of DEFINITIONS) {
            const interRes = await client.query(
                `SELECT ST_AsGeoJSON(
                    ST_CollectionExtract(
                        ST_MakeValid(
                            ST_Intersection(
                                ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)),
                                ST_GeomFromEWKT($2)
                            )
                        ),
                        3
                    ),
                    5
                ) AS gj`,
                [JSON.stringify(def.geom), landWkt]
            );
            let geomJson = interRes.rows[0].gj;

            // Enforce 0 overlap against already-processed sovereign/vassal polities in same period
            if (def.podvrsta !== 'у саставу') {
                const peers = [];
                if (def.period === 'p1' || def.period === 'both') peers.push(...builtByPeriod.p1);
                if (def.period === 'p2' || def.period === 'both') peers.push(...builtByPeriod.p2);

                for (const peerGj of peers) {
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

                if (def.period === 'p1' || def.period === 'both') builtByPeriod.p1.push(geomJson);
                if (def.period === 'p2' || def.period === 'both') builtByPeriod.p2.push(geomJson);
            }

            const parsedGeom = JSON.parse(geomJson);
            const ptCount = JSON.stringify(parsedGeom.coordinates).split('[').length;
            console.log(`  ✓ ${def.opis}: ${parsedGeom.type} (~${ptCount} pts)`);

            features.push({
                type: 'Feature',
                properties: {
                    opis: def.opis,
                    razred: def.razred,
                    vrsta: def.vrsta,
                    podvrsta: def.podvrsta,
                    vrijeme0: def.vrijeme0,
                    vrijeme1: def.vrijeme1,
                    izvor: def.izvor
                },
                geometry: parsedGeom
            });
        }

        fs.writeFileSync(OUT_PATH, JSON.stringify({
            type: 'FeatureCollection',
            name: 'granice_1331_1355_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
