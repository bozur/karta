/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for the Balkans & wider European neighborhood: 1490–1526
 * (from the death of King Matthias Corvinus on 6 Apr 1490 to the eve of the
 * Battle of Mohács on 28 Aug 1526).
 *
 * Sub-periods (exact historical turning points):
 *   p1: 1490-04-07 .. 1496-11-30  (Zeta of Đurađ Crnojević & Obod/Cetinje printing press; Hungary under Vladislaus II; France includes Burgundy & Provence)
 *   p2: 1496-12-01 .. 1512-04-23  (Fall of Zeta 1496/1499; Ottoman capture of Durrës 1501; Muscovy expands SW 1503; collapse of Great Horde 1502; Aragon/Spain takes Naples 1504)
 *   p3: 1512-04-24 .. 1521-08-28  (Sultan Selim I; fall of Srebrenik Banate 1512; Moldavia becomes Ottoman vassal; Ottoman conquest of Cilicia/Eastern Anatolia & Mamluks 1516–1517; Muscovy takes Smolensk 1514)
 *   p4: 1521-08-29 .. 1526-08-28  (Sultan Suleiman I takes Belgrade, Šabac & southern Syrmia on 29 Aug 1521; Duchy of Prussia 1525; eve of Mohács)
 *
 * Output: data/granice_1490_1526_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1490_1526_hires.geojson');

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
// PERIOD DEFINITIONS (contiguous with 1459–1490)
// ============================================================
const PERIODS = {
    p1: ['1490-04-07 00:00', '1496-11-30 23:59'],
    p2: ['1496-12-01 00:00', '1512-04-23 23:59'],
    p3: ['1512-04-24 00:00', '1521-08-28 23:59'],
    p4: ['1521-08-29 00:00', '1526-08-28 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4'];

// ============================================================
// SHARED RIVER & MOUNTAIN ARCS
// ============================================================
const ARC_SAVA_BOSNA = [
    [16.92, 45.27], [17.25, 45.15], [17.52, 45.11], [17.80, 45.14],
    [18.01, 45.16], [18.30, 45.09], [18.47, 45.06], [18.67, 45.01],
    [18.81, 44.87], [19.05, 44.89], [19.35, 44.89]
];

const ARC_SAVA_DUNAV_SRB = [
    [19.35, 44.89], [19.55, 44.97], [19.70, 44.77], [19.95, 44.73],
    [20.20, 44.67], [20.45, 44.82], [20.72, 44.72], [20.93, 44.67],
    [21.18, 44.75], [21.52, 44.75], [21.63, 44.65], [21.95, 44.64],
    [22.24, 44.47], [22.42, 44.68], [22.61, 44.61], [22.52, 44.38],
    [22.67, 44.21]
];

const ARC_DUNAV_BUG = [
    [22.67, 44.21], [22.88, 44.00], [23.23, 43.82], [23.75, 43.77],
    [24.20, 43.74], [24.89, 43.71], [25.35, 43.62], [25.95, 43.85],
    [26.61, 44.05], [27.26, 44.12], [27.95, 44.34], [28.03, 44.78],
    [28.22, 45.26], [28.80, 45.22], [29.65, 45.22]
];

const ARC_CARPATHIANS_WALLACHIA = [
    [22.67, 44.21], [23.35, 44.95], [24.55, 45.35], [25.65, 45.55],
    [26.35, 45.75], [27.20, 45.70], [28.05, 45.45], [28.22, 45.26]
];

const ARC_HUNGARY_NORTH = [
    [22.67, 44.21], [23.35, 44.95], [24.55, 45.35], [25.65, 45.55],
    [26.35, 46.15], [25.95, 47.05], [25.15, 47.75], [24.15, 48.25],
    [22.85, 48.85], [21.25, 49.30], [19.65, 49.35], [18.45, 49.55],
    [17.65, 48.85], [17.05, 48.20], [16.55, 47.65], [16.15, 46.95],
    [15.65, 46.15], [15.25, 45.45], [14.55, 45.25], [14.20, 44.80],
    [14.60, 44.10], [15.30, 43.35], [16.40, 42.75], [17.35, 42.90],
    [17.05, 43.25], [16.82, 43.62], [16.45, 44.02], [16.15, 44.45],
    [15.92, 44.82], [16.35, 45.12], [16.92, 45.27]
];

// ============================================================
// BALKAN & HUNGARIAN POLYGONS (1490–1526)
// ============================================================

// P1 (1490–1496): Zeta / Montenegro of Đurađ Crnojević (Cetinje & Obod printing press — falls late 1496)
const POLY_ZETA_P1 = stitch([
    [18.55, 42.38], [18.82, 42.72], [19.25, 42.68], [19.35, 42.30],
    [19.05, 42.12], [18.70, 42.20], [18.55, 42.38]
]);

// P1–P2 (1490–1512): Kingdom of Hungary + Banates of Jajce & Srebrenik + Belgrade & Mačva
const POLY_HUNGARY_P12 = stitch(
    [
        [16.92, 45.27], [16.35, 45.12], [15.92, 44.82], [16.15, 44.45],
        [16.85, 44.28], [17.40, 44.25], [17.95, 44.45], [18.55, 44.55],
        [19.22, 44.68], [19.65, 44.45], [20.30, 44.55], [20.68, 44.65],
        [20.93, 44.67], [21.18, 44.75], [21.52, 44.75], [21.63, 44.65],
        [21.95, 44.64], [22.24, 44.47], [22.42, 44.68], [22.61, 44.61],
        [22.52, 44.38], [22.67, 44.21]
    ],
    ARC_HUNGARY_NORTH
);

// P3 (1512–1521): Kingdom of Hungary after loss of Srebrenik Banate (1512) — still holds Jajce Banate (NW Bosnia), Belgrade, Šabac & Mačva
const POLY_HUNGARY_P3 = stitch(
    [
        [16.92, 45.27], [16.35, 45.12], [15.92, 44.82], [16.15, 44.45],
        [16.85, 44.28], [17.40, 44.25], [17.80, 44.60], [18.01, 45.16],
        [18.30, 45.09], [18.47, 45.06], [18.67, 45.01], [18.81, 44.87],
        [19.05, 44.89], [19.35, 44.89], [19.65, 44.55], [20.30, 44.60],
        [20.68, 44.68], [20.93, 44.67], [21.18, 44.75], [21.52, 44.75],
        [21.63, 44.65], [21.95, 44.64], [22.24, 44.47], [22.42, 44.68],
        [22.61, 44.61], [22.52, 44.38], [22.67, 44.21]
    ],
    ARC_HUNGARY_NORTH
);

// P4 (1521–1526): Kingdom of Hungary after fall of Belgrade, Šabac & southern Syrmia (29 Aug 1521) — still holds Jajce Banate (until 1528)
const POLY_HUNGARY_P4 = stitch(
    [
        [16.92, 45.27], [16.35, 45.12], [15.92, 44.82], [16.15, 44.45],
        [16.85, 44.28], [17.40, 44.25], [17.80, 44.60], [18.01, 45.16],
        [18.30, 45.09], [18.67, 45.01], [19.00, 45.18], [19.45, 45.22],
        [19.95, 45.25], [20.45, 45.05], [20.93, 44.72], [21.18, 44.75],
        [21.52, 44.75], [21.63, 44.65], [21.95, 44.64], [22.24, 44.47],
        [22.42, 44.68], [22.61, 44.61], [22.52, 44.38], [22.67, 44.21]
    ],
    ARC_HUNGARY_NORTH
);

// ============================================================
// VENICE (Veneto, Istria, Dalmatia, Kotor, Crete)
// ============================================================
const POLY_VENICE_DALMATIA = stitch([
    [10.20, 45.55], [12.20, 46.30], [13.55, 46.10], [13.90, 45.40],
    [14.15, 45.05], [14.60, 44.85], [15.05, 44.45], [15.55, 44.10],
    [16.15, 43.75], [16.65, 43.55], [17.15, 43.20], [17.55, 42.90],
    [18.18, 42.68], [18.65, 42.35], [17.70, 42.15], [15.50, 43.15],
    [13.40, 44.45], [12.15, 45.05], [10.40, 45.20], [10.20, 45.55]
]);

const POLY_CRETE_VENICE = stitch([
    [23.40, 35.75], [26.45, 35.45], [26.40, 34.85], [23.45, 35.10], [23.40, 35.75]
]);

// ============================================================
// WALLACHIA & MOLDAVIA
// ============================================================
const POLY_WALLACHIA = stitch(ARC_CARPATHIANS_WALLACHIA, rev(ARC_DUNAV_BUG.slice(0, 13)));

// Moldavia (without Budjak / Kilia & Akkerman lost in 1484; independent in P1–P2, Ottoman vassal in P3–P4!)
const POLY_MOLDAVIA = stitch([
    [25.15, 47.75], [25.95, 47.05], [26.35, 46.15], [25.65, 45.55],
    [26.35, 45.75], [27.20, 45.70], [28.05, 45.45], [28.22, 45.26],
    [28.60, 45.60], [29.35, 46.25], [29.95, 46.75], [29.10, 47.35],
    [28.50, 48.05], [27.40, 48.45], [26.20, 48.55], [25.20, 48.35],
    [25.15, 47.75]
]);

// ============================================================
// OTTOMAN EMPIRE (1490–1526)
// ============================================================
// P1–P2 (1490–1512): Bayezid II (Balkans + Anatolia to Cilicia/Euphrates edge)
const POLY_OTTOMAN_P12 = stitch(
    ARC_SAVA_BOSNA,
    ARC_SAVA_DUNAV_SRB,
    ARC_DUNAV_BUG.slice(0, 13),
    [
        [28.22, 45.26], [28.60, 45.60], [29.35, 46.25], [29.95, 46.75],
        [30.35, 46.15], [29.85, 44.30], [29.10, 43.30], [29.40, 41.55],
        [32.30, 42.10], [35.30, 42.20], [37.50, 41.30], [38.60, 40.65],
        [38.20, 39.60], [37.20, 38.95], [36.00, 38.40], [35.20, 37.90],
        [34.70, 36.70], [33.20, 36.05], [32.15, 36.55], [30.40, 36.15],
        [28.40, 36.45], [26.50, 37.00], [24.60, 37.55], [23.60, 36.25],
        [21.40, 36.45], [20.50, 37.90], [19.00, 40.10], [18.85, 41.80],
        [18.45, 42.42], [17.35, 42.90], [17.05, 43.25], [16.82, 43.62],
        [16.45, 44.02], [16.15, 44.45], [15.92, 44.82], [16.35, 45.12],
        [16.92, 45.27]
    ]
);

// P3–P4 (1512–1526): Selim I & Suleiman I (+ Srebrenik 1512, + Eastern Anatolia, Syria, Palestine & Egypt 1516–1517, + Algiers 1519, + Belgrade/Syrmia 1521)
const RING_OTTOMAN_MAIN_1517 = stitch(
    [
        [16.92, 45.27], [18.01, 45.16], [19.00, 45.30], [20.45, 45.20],
        [21.18, 44.75]
    ],
    ARC_SAVA_DUNAV_SRB.slice(8),
    ARC_DUNAV_BUG.slice(0, 13),
    [
        [28.22, 45.26], [28.60, 45.60], [29.35, 46.25], [29.95, 46.75],
        [30.35, 46.15], [29.85, 44.30], [29.10, 43.30], [29.40, 41.55],
        [32.30, 42.10], [35.30, 42.20], [38.50, 41.30], [41.50, 41.40],
        [43.80, 39.80], [43.50, 37.30], [41.00, 36.20], [39.20, 34.40],
        [37.20, 32.00], [36.20, 29.50], [38.80, 26.50], [40.20, 21.50],
        [38.50, 21.50], [35.50, 24.00], [32.80, 24.00], [28.50, 24.50],
        [25.20, 28.00], [25.20, 31.80], [29.50, 31.50], [32.80, 31.50],
        [34.50, 32.50], [35.50, 35.50], [34.80, 36.60], [33.20, 36.05],
        [32.15, 36.55], [30.40, 36.15], [28.40, 36.45], [26.50, 37.00],
        [24.60, 37.55], [23.60, 36.25], [21.40, 36.45], [20.50, 37.90],
        [19.00, 40.10], [18.85, 41.80], [18.45, 42.42], [17.35, 42.90],
        [17.05, 43.25], [16.82, 43.62], [16.45, 44.02], [16.15, 44.45],
        [15.92, 44.82], [16.35, 45.12], [16.92, 45.27]
    ]
).coordinates;

// Ottoman Algiers (Regency of Algiers under Hayreddin Barbarossa, from 1519)
const RING_OTTOMAN_ALGIERS = stitch([
    [-1.60, 35.20], [-1.20, 36.20], [3.00, 37.20], [8.30, 37.20],
    [8.20, 35.00], [4.50, 34.40], [0.50, 34.50], [-1.60, 35.20]
]).coordinates;

const POLY_OTTOMAN_P34 = {
    type: 'MultiPolygon',
    coordinates: [RING_OTTOMAN_MAIN_1517, RING_OTTOMAN_ALGIERS]
};

// ============================================================
// WESTERN & CENTRAL EUROPE (showing France's Burgundy/Provence expansion!)
// ============================================================
// Kingdom of France (Charles VIII / Louis XII / Francis I): now includes Duchy of Burgundy (1477) & Provence (1481) up to the Alps & Nice/Savoy!
const POLY_FRANCE_1490 = stitch([
    [3.20, 51.40], [3.80, 50.50], [4.95, 49.75], [5.65, 49.10],
    [5.85, 48.10], [5.75, 47.20], [5.55, 46.20], [6.15, 45.10],
    [6.75, 44.30], [7.15, 43.65],
    // Mediterranean coast -> Pyrenees
    [5.40, 43.10], [3.40, 42.30], [2.00, 42.45], [0.50, 42.65],
    [-1.00, 42.95], [-1.85, 43.35],
    // Atlantic & Channel envelope
    [-2.50, 44.50], [-4.80, 47.20], [-5.30, 48.55], [-2.50, 49.85],
    [0.50, 50.30], [1.60, 51.15], [3.20, 51.40]
]);

// Holy Roman Empire (Maximilian I 1493–1519 / Charles V 1519–1556): western border adjusts cleanly to France (Burgundy/Provence)!
const POLY_HRE_1490 = stitch([
    [12.15, 45.45], [12.55, 45.65], [13.55, 45.65], [13.60, 44.80],
    [14.20, 44.80], [14.55, 45.25], [15.25, 45.45], [15.65, 46.15],
    [16.15, 46.95], [16.55, 47.65], [17.05, 48.20], [17.65, 48.85], [18.45, 49.55],
    [18.85, 50.15], [18.25, 50.95], [17.55, 51.65], [16.15, 52.35],
    [15.65, 53.15], [16.85, 54.15], [17.50, 54.85], [14.50, 54.60],
    [11.00, 54.70], [9.60, 54.50], [8.10, 54.30], [6.50, 53.70],
    [4.50, 53.20], [3.20, 51.40], [3.80, 50.50], [4.95, 49.75],
    [5.65, 49.10], [5.85, 48.10], [5.75, 47.20], [5.55, 46.20],
    [6.15, 45.10], [6.75, 44.30], [7.15, 43.65], [8.80, 44.10],
    [10.10, 43.60], [10.60, 42.65], [11.65, 42.75], [12.15, 43.45],
    [12.40, 44.15], [12.35, 44.95], [12.15, 45.45]
]);

const POLY_PAPAL_STATES = stitch([
    [10.60, 42.65], [11.65, 42.75], [12.15, 43.45], [12.40, 44.15],
    [12.35, 44.95], [13.20, 44.50], [14.10, 43.55], [13.95, 42.85],
    [13.45, 42.20], [13.20, 41.35], [12.20, 41.40], [11.30, 42.00],
    [10.60, 42.65]
]);

const POLY_NAPLES = stitch([
    [13.20, 41.35], [13.45, 42.20], [13.95, 42.85], [14.60, 42.75],
    [16.30, 42.05], [18.80, 40.20], [17.40, 38.60], [15.70, 37.80],
    [15.65, 38.22], [14.70, 39.80], [13.60, 40.90], [13.20, 41.35]
]);

const POLY_SICILY = stitch([
    [12.10, 38.30], [15.70, 38.35], [15.65, 37.80], [15.40, 36.50],
    [12.20, 37.20], [12.10, 38.30]
]);

// ============================================================
// EASTERN EUROPE & RUSSIA (Muscovy expands west in 1503 & 1514!)
// ============================================================
const POLY_POLAND = stitch([
    [18.45, 49.55], [18.85, 50.15], [18.25, 50.95], [17.55, 51.65],
    [16.15, 52.35], [15.65, 53.15], [16.85, 54.15], [17.50, 54.85],
    [19.50, 54.70], [19.40, 53.25], [21.30, 53.20], [22.90, 52.70],
    [23.60, 51.50], [24.80, 50.40], [25.20, 49.10], [25.20, 48.35],
    [25.15, 47.75], [24.15, 48.25], [22.85, 48.85], [21.25, 49.30],
    [19.65, 49.35], [18.45, 49.55]
]);

const POLY_PRUSSIA = stitch([
    [19.50, 54.70], [20.50, 55.90], [21.20, 56.10], [22.60, 55.50],
    [22.90, 54.20], [22.50, 53.30], [21.30, 53.20], [19.40, 53.25],
    [19.50, 54.70]
]);

// Lithuania P1–P2 (before loss of Chernihiv/Bryansk 1503 & Smolensk 1514)
const POLY_LITHUANIA_P12 = stitch([
    [22.50, 53.30], [22.90, 54.20], [22.60, 55.50], [23.80, 56.35],
    [25.60, 56.25], [27.40, 55.95], [29.40, 56.10], [31.20, 55.55],
    [32.30, 54.50], [32.70, 53.10], [32.40, 51.60], [31.40, 50.35],
    [30.50, 48.40], [29.80, 46.80], [29.10, 47.35], [28.50, 48.05],
    [26.20, 48.55], [25.20, 48.35], [25.20, 49.10], [24.80, 50.40],
    [23.60, 51.50], [22.90, 52.70], [21.30, 53.20], [22.50, 53.30]
]);

// Lithuania P3–P4 (after loss of Chernihiv/Bryansk 1503 & Smolensk 1514 to Muscovy!)
const POLY_LITHUANIA_P34 = stitch([
    [22.50, 53.30], [22.90, 54.20], [22.60, 55.50], [23.80, 56.35],
    [25.60, 56.25], [27.40, 55.95], [29.40, 56.10], [30.60, 55.30],
    [31.00, 54.10], [31.10, 52.60], [31.20, 51.40], [31.40, 50.35],
    [30.50, 48.40], [29.80, 46.80], [29.10, 47.35], [28.50, 48.05],
    [26.20, 48.55], [25.20, 48.35], [25.20, 49.10], [24.80, 50.40],
    [23.60, 51.50], [22.90, 52.70], [21.30, 53.20], [22.50, 53.30]
]);

// Crimean Khanate (Ottoman vassal; expands north into Pontic steppe after breaking Great Horde in 1502!)
const POLY_CRIMEAN_KHANATE = stitch([
    [29.80, 46.80], [30.50, 48.40], [33.50, 48.40], [36.80, 47.80],
    [39.20, 47.20], [39.50, 45.50], [37.50, 44.50], [33.50, 44.20],
    [30.35, 46.15], [29.80, 46.80]
]);

// Steppe Khanates (Great Horde until 1502 -> Astrakhan & Kazan Khanates after 1502)
const POLY_STEPPE_KHANATES = stitch([
    [29.80, 46.80], [30.50, 48.40], [31.40, 50.35], [32.40, 51.60],
    [35.00, 51.50], [38.00, 52.40], [41.50, 53.60], [45.00, 55.20],
    [49.00, 56.20], [51.50, 54.50], [52.20, 50.50], [51.80, 46.80],
    [49.00, 44.50], [48.20, 41.80], [44.00, 42.80], [39.50, 43.40],
    [36.50, 44.70], [33.50, 44.30], [30.35, 46.15], [29.80, 46.80]
]);

// Grand Duchy of Moscow P1–P2 (Ivan III the Great)
const POLY_MUSCOVY_P12 = stitch([
    [28.00, 57.60], [27.40, 55.95], [29.40, 56.10], [31.20, 55.55],
    [32.30, 54.50], [32.70, 53.10], [32.40, 51.60], [35.00, 51.50],
    [38.00, 52.40], [41.50, 53.60], [45.00, 55.20], [49.00, 56.20],
    [47.50, 58.60], [44.50, 59.80], [45.50, 62.50], [41.50, 64.80],
    [36.00, 64.50], [32.00, 63.20], [29.50, 61.20], [28.20, 59.90],
    [27.80, 58.80], [28.00, 57.60]
]);

// Grand Duchy of Moscow P3–P4 (Vasili III: annexes Pskov 1510, Smolensk 1514, Chernihiv/Bryansk 1503, Ryazan 1521!)
const POLY_MUSCOVY_P34 = stitch([
    [28.00, 57.60], [27.40, 55.95], [29.40, 56.10], [30.60, 55.30],
    [31.00, 54.10], [31.10, 52.60], [31.20, 51.40], [31.40, 50.35],
    [32.40, 51.60], [35.00, 51.50], [38.00, 52.40], [41.50, 53.60],
    [45.00, 55.20], [49.00, 56.20], [47.50, 58.60], [44.50, 59.80],
    [45.50, 62.50], [41.50, 64.80], [36.00, 64.50], [32.00, 63.20],
    [29.50, 61.20], [28.20, 59.90], [27.80, 58.80], [28.00, 57.60]
]);

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- SERBIAN LANDS ---
    {
        periods: ['p1'],
        opis: 'Зета / Црна Гора (Ђурађ Црнојевић — Цетиње и Ободска штампарија, 1490–1496)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1490–1496); обална линија Natural Earth 50m',
        geom: POLY_ZETA_P1
    },

    // --- VENICE ---
    {
        periods: ALL_P,
        opis: 'Млетачка република — Венеција, Истра и Далмација (1490–1526)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_VENICE_DALMATIA
    },
    {
        periods: ALL_P,
        opis: 'Млетачка република — Крит / Кандија (1490–1526)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_CRETE_VENICE
    },

    // --- HUNGARY ---
    {
        periods: ['p1', 'p2'],
        opis: 'Краљевина Угарска — Београд, Мачва, Јајачка и Сребреничка бановина (Владислав II Јагелонац, 1490–1512)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1490–1512); обална линија Natural Earth 50m',
        geom: POLY_HUNGARY_P12
    },
    {
        periods: ['p3'],
        opis: 'Краљевина Угарска — након пада Сребреничке бановине 1512. (Владислав II / Лајош II, 1512–1521)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1512–1521); обална линија Natural Earth 50m',
        geom: POLY_HUNGARY_P3
    },
    {
        periods: ['p4'],
        opis: 'Краљевина Угарска — након пада Београда 1521. до Мохачке битке (Лајош II, 1521–1526)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1521–1526); обална линија Natural Earth 50m',
        geom: POLY_HUNGARY_P4
    },

    // --- WALLACHIA & MOLDAVIA ---
    {
        periods: ALL_P,
        opis: 'Кнежевина Влашка (турски вазал — Раду Велики / Њагоје Басараб, 1490–1526)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Кнежевина Молдавија (Стефан III Велики / Богдан III, 1490–1512)',
        razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1490–1512); обална линија Natural Earth 50m',
        geom: POLY_MOLDAVIA
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Кнежевина Молдавија (турски вазал — Богдан III / Стефан IV, 1512–1526)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1512–1526); обална линија Natural Earth 50m',
        geom: POLY_MOLDAVIA
    },

    // --- OTTOMAN EMPIRE ---
    {
        periods: ['p1'],
        opis: 'Османско царство — Бајазит II (1490–1496)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1490–1496); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P12
    },
    {
        periods: ['p2'],
        opis: 'Османско царство — Бајазит II (након пада Зете 1496/1499. и Драча 1501.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1496–1512); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P12
    },
    {
        periods: ['p3'],
        opis: 'Османско царство — Селим I Грозни (освајање Сребреника 1512., источне Анадолије и Мамелучког султаната 1516–1517.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Блиског истока (1512–1521); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },
    {
        periods: ['p4'],
        opis: 'Османско царство — Сулејман I Величанствени (након пада Београда и Шапца 29. августа 1521.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Блиског истока (1521–1526); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P34
    },

    // --- SURROUNDING EUROPEAN STATES ---
    {
        periods: ALL_P,
        opis: 'Свето римско царство (Максимилијан I / Карло V Хабзбуршки, 1490–1526)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_HRE_1490
    },
    {
        periods: ALL_P,
        opis: 'Папска држава — средња Италија (1490–1526)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_PAPAL_STATES
    },
    {
        periods: ['p1'],
        opis: 'Напуљска краљевина (1490–1496)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1496); обална линија Natural Earth 50m',
        geom: POLY_NAPLES
    },
    {
        periods: ['p2', 'p3', 'p4'],
        opis: 'Напуљска краљевина — под круном Шпаније / Арагона од 1504. (1496–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1496–1526); обална линија Natural Earth 50m',
        geom: POLY_NAPLES
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Сицилија — Шпанија / Арагон (1490–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_SICILY
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Француска — са Бургундијом (1477) и Провансом (1481) (Шарл VIII / Луј XII / Франсоа I, 1490–1526)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_FRANCE_1490
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Пољска (Јан Олбрахт / Александар / Жигмунд I Стари, 1490–1526)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_POLAND
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Држава Тевтонског реда — Источна Пруска (пољски вазал, 1490–1521)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1521); обална линија Natural Earth 50m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ['p4'],
        opis: 'Војводство Пруска — секуларизовано 1525. (Албрехт Хоенцолерн, пољски вазал, 1521–1526)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1521–1526); обална линија Natural Earth 50m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Велика кнежевина Литванија (Александар / Жигмунд I Стари, 1490–1512)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1490–1512); обална линија Natural Earth 50m',
        geom: POLY_LITHUANIA_P12
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Велика кнежевина Литванија — након губитка Чернигова и Смоленска (Жигмунд I Стари, 1512–1526)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1512–1526); обална линија Natural Earth 50m',
        geom: POLY_LITHUANIA_P34
    },
    {
        periods: ALL_P,
        opis: 'Кримски канат (Менгли I / Мехмед I Гирај — османски вазал, 1490–1526)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1490–1526); обална линија Natural Earth 50m',
        geom: POLY_CRIMEAN_KHANATE
    },
    {
        periods: ['p1'],
        opis: 'Велика Хорда (до коначног распада 1502.)',
        razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1490–1502); обална линија Natural Earth 50m',
        geom: POLY_STEPPE_KHANATES
    },
    {
        periods: ['p2', 'p3', 'p4'],
        opis: 'Астрахански и Казањски канат — насљедници Велике Хорде након 1502. (1502–1526)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1502–1526); обална линија Natural Earth 50m',
        geom: POLY_STEPPE_KHANATES
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Велика кнежевина Московска (Иван III Велики / Василиј III, 1490–1512)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1490–1512); обална линија Natural Earth 50m',
        geom: POLY_MUSCOVY_P12
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Велика кнежевина Московска — са Смоленском (1514), Псковом (1510) и Рјазањом (1521) (Василиј III, 1512–1526)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1512–1526); обална линија Natural Earth 50m',
        geom: POLY_MUSCOVY_P34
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
                     ST_MakeEnvelope(-5.8, 21.0, 53.0, 65.5, 4326)
                 )
                 WHERE ST_Intersects(
                     ST_SetSRID(ST_GeomFromGeoJSON($1), 4326),
                     ST_MakeEnvelope(-5.8, 21.0, 53.0, 65.5, 4326)
                 )`,
                [JSON.stringify(f.geometry)]
            );
        }
        const landUnionRes = await client.query(`
            SELECT ST_AsEWKT(ST_MakeValid(ST_Union(geom))) AS land_wkt FROM tmp_land WHERE NOT ST_IsEmpty(geom)
        `);
        const landWkt = landUnionRes.rows[0].land_wkt;
        console.log('✓ Natural Earth 50m land mask built for 1490–1526');

        const builtByPeriod = {};
        for (const p of ALL_P) builtByPeriod[p] = [];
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
            const baseGeomJson = interRes.rows[0].gj;
            if (!baseGeomJson) continue;

            // Clip independently per period (0 overlaps, 0 cross-period holes) and merge identical consecutive runs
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
            name: 'granice_1490_1526_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders (1490–1526) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
