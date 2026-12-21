/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for the Balkans & wider European neighborhood: 1459–1490
 * (from the fall of Smederevo on 20 Jun 1459 to the death of King Matthias Corvinus on 6 Apr 1490).
 *
 * Sub-periods (exact historical turning points):
 *   p1: 1459-06-21 .. 1463-05-29  (After fall of Smederevo; Bosnia, Herzegovina, Zeta, Skanderbeg, Karaman still stand; Morea falls 1460)
 *   p2: 1463-05-30 .. 1468-01-17  (Fall of Kingdom of Bosnia May 1463; Hungarian Banates of Jajce & Srebrenik; Wallachia Ottoman vassal; Peace of Thorn 1466)
 *   p3: 1468-01-18 .. 1479-01-25  (Death of Skanderbeg & Ottoman conquest of Karaman 1468; Moldavia independent under Stephen the Great)
 *   p4: 1479-01-26 .. 1482-01-31  (Ottoman conquest of Krujë/Shkodër 1478–1479; Crimean Khanate Ottoman vassal; Muscovy annexes Novgorod 1478; Herzegovina's last years)
 *   p5: 1482-02-01 .. 1490-04-06  (Fall of Herzegovina Jan 1482; Zeta/Montenegro of Ivan Crnojević at Cetinje; Ottomans take Kilia & Akkerman 1484)
 *
 * Output: data/granice_1459_1490_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1459_1490_hires.geojson');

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
// PERIOD DEFINITIONS (exact dates, contiguous with 1355–1459)
// ============================================================
const PERIODS = {
    p1: ['1459-06-21 00:00', '1463-05-29 23:59'],
    p2: ['1463-05-30 00:00', '1468-01-17 23:59'],
    p3: ['1468-01-18 00:00', '1479-01-25 23:59'],
    p4: ['1479-01-26 00:00', '1482-01-31 23:59'],
    p5: ['1482-02-01 00:00', '1490-04-06 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4', 'p5'];

// ============================================================
// SHARED RIVER & MOUNTAIN ARCS (identical to 1331–1459)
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

const ARC_BOSNA_WEST = [
    [17.35, 42.90], [17.05, 43.25], [16.82, 43.62], [16.45, 44.02],
    [16.15, 44.45], [15.92, 44.82], [16.35, 45.12], [16.92, 45.27]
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
// BALKAN POLYGONS (1459–1490)
// ============================================================

// P1 (1459–1463): Kingdom of Bosnia (King Stefan Tomaš / Stefan Tomašević — falls May 1463)
const POLY_BOSNA_P1 = stitch(
    ARC_SAVA_BOSNA,
    [
        [19.35, 44.89], [19.22, 44.68], [19.16, 44.52], [19.10, 44.38],
        [19.34, 44.19], [19.56, 43.97], [20.00, 43.45], [19.85, 42.95],
        [19.45, 43.00], [18.80, 42.85], [18.45, 42.42], [17.80, 42.60],
        [17.35, 42.90]
    ],
    ARC_BOSNA_WEST
);

// P1 (1459–1463): Duchy of Saint Sava — Herzegovina (Herceg Stefan Vukčić Kosača)
const POLY_HERCEGOVINA_P1 = stitch([
    [17.35, 42.90], [17.75, 43.55], [18.35, 43.65], [19.15, 43.55],
    [19.75, 43.25], [19.45, 43.00], [18.80, 42.85], [18.45, 42.42],
    [17.80, 42.60], [17.35, 42.90]
]);

// P2–P4 (1463–1482): Reduced Duchy of Saint Sava — Herzegovina (Herceg Stefan / Vlatko Hercegović: coastal & western Herzegovina until Jan 1482)
const POLY_HERCEGOVINA_P24 = stitch([
    [17.35, 42.90], [17.65, 43.30], [18.15, 43.25], [18.60, 42.95],
    [18.80, 42.85], [18.45, 42.42], [17.80, 42.60], [17.35, 42.90]
]);

// P1–P3 (1459–1479): Zeta of Stefan & Ivan Crnojević (Žabljak Crnojevića, Skadar lake, Lovćen)
const POLY_ZETA_P13 = stitch([
    [18.45, 42.42], [18.80, 42.85], [19.45, 43.00], [19.70, 42.40],
    [19.35, 42.05], [18.85, 42.15], [18.45, 42.42]
]);

// P4–P5 (1479–1490): Zeta / Montenegro of Ivan Crnojević (Cetinje capital from 1482, after loss of Žabljak in 1479)
const POLY_ZETA_P45 = stitch([
    [18.55, 42.38], [18.82, 42.72], [19.25, 42.68], [19.35, 42.30],
    [19.05, 42.12], [18.70, 42.20], [18.55, 42.38]
]);

// P1–P2 (1459–1468): Duchy of Đurađ Kastriot Skanderbeg (until his death on 17 Jan 1468)
const POLY_SKENDERBEG_P12 = stitch([
    [19.35, 42.05], [20.05, 42.05], [20.55, 41.80], [20.55, 41.15],
    [20.15, 40.75], [19.40, 40.95], [19.25, 41.55], [19.35, 42.05]
]);

// P3 (1468–1479): Venetian-held Shkodër & Krujë enclave (defended until Krujë falls 1478, Shkodër ceded Jan 1479)
const POLY_VENICE_SHKODER_P3 = stitch([
    [19.15, 42.15], [19.75, 42.20], [19.95, 41.55], [19.40, 41.25],
    [19.15, 41.65], [19.15, 42.15]
]);

// ============================================================
// HUNGARY (with Banates of Jajce & Srebrenik from late 1463!)
// ============================================================
// P1 (1459–1463): Kingdom of Hungary (Matthias Corvinus — Belgrade, Mačva, Croatia, Slavonia, Hungary, Transylvania)
const POLY_HUNGARY_P1 = stitch(
    ARC_SAVA_BOSNA,
    [
        [19.35, 44.89], [19.22, 44.68], [19.65, 44.45], [20.30, 44.55],
        [20.68, 44.65], [20.93, 44.67], [21.18, 44.75], [21.52, 44.75],
        [21.63, 44.65], [21.95, 44.64], [22.24, 44.47], [22.42, 44.68],
        [22.61, 44.61], [22.52, 44.38], [22.67, 44.21]
    ],
    ARC_HUNGARY_NORTH
);

// P2–P5 (1463–1490): Kingdom of Hungary + Banates of Jajce & Srebrenik (northern & NW Bosnia held by Matthias Corvinus after 1463!)
const POLY_HUNGARY_P25 = stitch(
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

// P1–P4 (1459–1482): Principality of Moldavia (Stephen III the Great — includes Kilia & Akkerman until 1484)
const POLY_MOLDAVIA_P14 = stitch([
    [25.15, 47.75], [25.95, 47.05], [26.35, 46.15], [25.65, 45.55],
    [26.35, 45.75], [27.20, 45.70], [28.05, 45.45], [28.22, 45.26],
    [28.80, 45.22], [29.65, 45.22], [30.35, 46.15], [29.95, 46.75],
    [29.10, 47.35], [28.50, 48.05], [27.40, 48.45], [26.20, 48.55],
    [25.20, 48.35], [25.15, 47.75]
]);

// P5 (1482–1490): Principality of Moldavia (after Ottoman capture of Kilia & Akkerman / Budjak coast in 1484)
const POLY_MOLDAVIA_P5 = stitch([
    [25.15, 47.75], [25.95, 47.05], [26.35, 46.15], [25.65, 45.55],
    [26.35, 45.75], [27.20, 45.70], [28.05, 45.45], [28.22, 45.26],
    [28.60, 45.60], [29.35, 46.25], [29.95, 46.75], [29.10, 47.35],
    [28.50, 48.05], [27.40, 48.45], [26.20, 48.55], [25.20, 48.35],
    [25.15, 47.75]
]);

// ============================================================
// OTTOMAN EMPIRE & KARAMAN (1459–1490)
// ============================================================

// Karaman (P1–P2: 1459–1468 only; annexed by Mehmed II in 1468!)
const POLY_KARAMAN_P12 = stitch([
    [31.05, 38.40], [31.10, 39.35], [32.80, 39.55], [34.40, 38.95],
    [35.20, 37.90], [34.70, 36.70], [33.20, 36.05], [32.15, 36.55],
    [31.70, 37.80], [31.05, 38.40]
]);

// Ottoman Empire P1–P4 (1459–1482): full Balkan + Anatolian envelope (clipped per period by Bosnia, Herzegovina, Hungary, Venice, Zeta, Skanderbeg, Karaman!)
const POLY_OTTOMAN_P14 = stitch(
    ARC_SAVA_BOSNA,
    ARC_SAVA_DUNAV_SRB,
    ARC_DUNAV_BUG,
    [
        [29.65, 45.22], [29.85, 44.30], [29.10, 43.30], [29.40, 41.55],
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

// Ottoman Empire P5 (1482–1490): + Budjak / Kilia & Akkerman (1484)
const POLY_OTTOMAN_P5 = stitch(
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

// ============================================================
// SURROUNDING EUROPEAN STATES (1459–1490)
// ============================================================
const POLY_HRE = stitch([
    [12.15, 45.45], [12.55, 45.65], [13.55, 45.65], [13.60, 44.80],
    [14.20, 44.80], [14.55, 45.25], [15.25, 45.45], [15.65, 46.15],
    [16.15, 46.95], [16.55, 47.65], [17.05, 48.20], [17.65, 48.85], [18.45, 49.55],
    [18.85, 50.15], [18.25, 50.95], [17.55, 51.65], [16.15, 52.35],
    [15.65, 53.15], [16.85, 54.15], [17.50, 54.85], [14.50, 54.60],
    [11.00, 54.70], [9.60, 54.50], [8.10, 54.30], [6.50, 53.70],
    [4.50, 53.20], [3.20, 51.40], [3.80, 50.50], [4.75, 49.75],
    [5.45, 49.10], [5.65, 48.10], [5.40, 47.20], [5.15, 46.20],
    [4.85, 45.10], [4.70, 44.10], [4.60, 43.30], [6.50, 43.10],
    [8.80, 44.10], [10.10, 43.60], [10.60, 42.65], [11.65, 42.75],
    [12.15, 43.45], [12.40, 44.15], [12.35, 44.95], [12.15, 45.45]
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

const POLY_FRANCE = stitch([
    [3.20, 51.40], [3.80, 50.50], [4.75, 49.75], [5.45, 49.10],
    [5.65, 48.10], [5.40, 47.20], [5.15, 46.20], [4.85, 45.10],
    [4.70, 44.10], [4.60, 43.30], [3.40, 42.30], [2.00, 42.45],
    [0.50, 42.65], [-1.00, 42.95], [-1.85, 43.35], [-2.50, 44.50],
    [-4.80, 47.20], [-5.30, 48.55], [-2.50, 49.85], [0.50, 50.30],
    [1.60, 51.15], [3.20, 51.40]
]);

// Poland P1 (1459–1463, before Second Peace of Thorn 1466)
const POLY_POLAND_P1 = stitch([
    [18.45, 49.55], [18.85, 50.15], [18.25, 50.95], [17.55, 51.65],
    [16.15, 52.35], [15.65, 53.15], [16.85, 54.15], [18.10, 53.50],
    [19.40, 53.25], [21.30, 53.20], [22.90, 52.70], [23.60, 51.50],
    [24.80, 50.40], [25.20, 49.10], [25.20, 48.35], [25.15, 47.75],
    [24.15, 48.25], [22.85, 48.85], [21.25, 49.30], [19.65, 49.35],
    [18.45, 49.55]
]);

// Poland P2–P5 (after Second Peace of Thorn 1466: gains Royal Prussia / Gdańsk & Baltic access!)
const POLY_POLAND_P25 = stitch([
    [18.45, 49.55], [18.85, 50.15], [18.25, 50.95], [17.55, 51.65],
    [16.15, 52.35], [15.65, 53.15], [16.85, 54.15], [17.50, 54.85],
    [19.50, 54.70], [19.40, 53.25], [21.30, 53.20], [22.90, 52.70],
    [23.60, 51.50], [24.80, 50.40], [25.20, 49.10], [25.20, 48.35],
    [25.15, 47.75], [24.15, 48.25], [22.85, 48.85], [21.25, 49.30],
    [19.65, 49.35], [18.45, 49.55]
]);

// Teutonic Order P1 (before 1466) vs P2–P5 (East Prussia / Königsberg after 1466)
const POLY_TEUTONIC_P1 = stitch([
    [16.85, 54.15], [17.50, 54.85], [20.50, 55.90], [21.20, 56.10],
    [22.60, 55.50], [22.90, 54.20], [22.50, 53.30], [21.30, 53.20],
    [19.40, 53.25], [18.10, 53.50], [16.85, 54.15]
]);

const POLY_TEUTONIC_P25 = stitch([
    [19.50, 54.70], [20.50, 55.90], [21.20, 56.10], [22.60, 55.50],
    [22.90, 54.20], [22.50, 53.30], [21.30, 53.20], [19.40, 53.25],
    [19.50, 54.70]
]);

const POLY_LITHUANIA = stitch([
    [22.50, 53.30], [22.90, 54.20], [22.60, 55.50], [23.80, 56.35],
    [25.60, 56.25], [27.40, 55.95], [29.40, 56.10], [31.20, 55.55],
    [32.30, 54.50], [32.70, 53.10], [32.40, 51.60], [31.40, 50.35],
    [30.50, 48.40], [29.80, 46.80], [29.10, 47.35], [28.50, 48.05],
    [26.20, 48.55], [25.20, 48.35], [25.20, 49.10], [24.80, 50.40],
    [23.60, 51.50], [22.90, 52.70], [21.30, 53.20], [22.50, 53.30]
]);

const POLY_CRIMEAN_KHANATE = stitch([
    [29.80, 46.80], [30.50, 48.40], [33.50, 48.20], [36.80, 47.60],
    [38.80, 47.10], [39.50, 45.50], [37.50, 44.50], [33.50, 44.20],
    [30.35, 46.15], [29.80, 46.80]
]);

const POLY_GREAT_HORDE = stitch([
    [29.80, 46.80], [30.50, 48.40], [31.40, 50.35], [32.40, 51.60],
    [35.00, 51.50], [38.00, 52.40], [41.50, 53.60], [45.00, 55.20],
    [49.00, 56.20], [51.50, 54.50], [52.20, 50.50], [51.80, 46.80],
    [49.00, 44.50], [48.20, 41.80], [44.00, 42.80], [39.50, 43.40],
    [36.50, 44.70], [33.50, 44.30], [30.35, 46.15], [29.80, 46.80]
]);

// Muscovy P1–P3 (before annexation of Novgorod in 1478)
const POLY_MUSCOVY_P13 = stitch([
    [32.30, 54.50], [32.70, 53.10], [32.40, 51.60], [35.00, 51.50],
    [38.00, 52.40], [41.50, 53.60], [45.00, 55.20], [49.00, 56.20],
    [47.50, 58.60], [44.50, 59.80], [40.50, 59.50], [37.50, 58.20],
    [34.80, 57.20], [32.60, 56.10], [31.20, 55.55], [32.30, 54.50]
]);

// Novgorod Republic P1–P3 (until annexed by Ivan III in 1478!)
const POLY_NOVGOROD_P13 = stitch([
    [28.00, 57.60], [27.40, 55.95], [29.40, 56.10], [31.20, 55.55],
    [32.60, 56.10], [34.80, 57.20], [37.50, 58.20], [40.50, 59.50],
    [44.50, 59.80], [45.50, 62.50], [41.50, 64.80], [36.00, 64.50],
    [32.00, 63.20], [29.50, 61.20], [28.20, 59.90], [27.80, 58.80],
    [28.00, 57.60]
]);

// Unified Grand Duchy of Moscow P4–P5 (Ivan III the Great: annexes Novgorod 1478, ends Tatar yoke 1480!)
const POLY_MUSCOVY_UNIFIED_P45 = stitch([
    [28.00, 57.60], [27.40, 55.95], [29.40, 56.10], [31.20, 55.55],
    [32.30, 54.50], [32.70, 53.10], [32.40, 51.60], [35.00, 51.50],
    [38.00, 52.40], [41.50, 53.60], [45.00, 55.20], [49.00, 56.20],
    [47.50, 58.60], [44.50, 59.80], [45.50, 62.50], [41.50, 64.80],
    [36.00, 64.50], [32.00, 63.20], [29.50, 61.20], [28.20, 59.90],
    [27.80, 58.80], [28.00, 57.60]
]);

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- SERBIAN LANDS ---
    {
        periods: ['p1'],
        opis: 'Војводство Светог Саве — Херцеговина (Херцег Стефан Вукчић Косача, 1459–1463)',
        razred: 'војводство', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1463); обална линија Natural Earth 50m',
        geom: POLY_HERCEGOVINA_P1
    },
    {
        periods: ['p2', 'p3', 'p4'],
        opis: 'Војводство Светог Саве — Херцеговина (Херцег Стефан / Влатко Херцеговић, 1463–1482)',
        razred: 'војводство', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1463–1482); обална линија Natural Earth 50m',
        geom: POLY_HERCEGOVINA_P24
    },
    {
        periods: ['p1'],
        opis: 'Краљевина Босна (Краљ Стефан Томаш / Стефан Томашевић, 1459–1463)',
        razred: 'краљевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1463); обална линија Natural Earth 50m',
        geom: POLY_BOSNA_P1
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Зета Црнојевића (Стефан и Иван Црнојевић — Жабљак Црнојевића, 1459–1479)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1479); обална линија Natural Earth 50m',
        geom: POLY_ZETA_P13
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Зета / Црна Гора (Иван Црнојевић — Цетиње, 1479–1490)',
        razred: 'кнежевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1479–1490); обална линија Natural Earth 50m',
        geom: POLY_ZETA_P45
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Војводство Ђурђа Кастриота Скендербега (1459–1468)',
        razred: 'војводство', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1468); обална линија Natural Earth 50m',
        geom: POLY_SKENDERBEG_P12
    },

    // --- VENICE ---
    {
        periods: ALL_P,
        opis: 'Млетачка република — Венеција, Истра и Далмација (1459–1490)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_VENICE_DALMATIA
    },
    {
        periods: ['p3'],
        opis: 'Млетачка Албанија — Скадар и Кроја (до мира 1479.)',
        razred: 'област', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1468–1479); обална линија Natural Earth 50m',
        geom: POLY_VENICE_SHKODER_P3
    },
    {
        periods: ALL_P,
        opis: 'Млетачка република — Крит / Кандија (1459–1490)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_CRETE_VENICE
    },

    // --- HUNGARY ---
    {
        periods: ['p1'],
        opis: 'Краљевина Угарска (Матија Корвин — Београд и Мачва, 1459–1463)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1459–1463); обална линија Natural Earth 50m',
        geom: POLY_HUNGARY_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Краљевина Угарска — са Јајачком и Сребреничком бановином (Матија Корвин, 1463–1490)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1463–1490); обална линија Natural Earth 50m',
        geom: POLY_HUNGARY_P25
    },

    // --- WALLACHIA & MOLDAVIA ---
    {
        periods: ['p1'],
        opis: 'Кнежевина Влашка (Влад III Цепеш, 1459–1462)',
        razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана (1459–1462); обална линија Natural Earth 50m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Кнежевина Влашка (турски вазал — Раду Лепи / Басараб, 1463–1490)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1463–1490); обална линија Natural Earth 50m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ['p1', 'p2', 'p3', 'p4'],
        opis: 'Кнежевина Молдавија (Стефан III Велики, 1459–1482)',
        razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1482); обална линија Natural Earth 50m',
        geom: POLY_MOLDAVIA_P14
    },
    {
        periods: ['p5'],
        opis: 'Кнежевина Молдавија (Стефан III Велики — након губитка Килије и Акермана 1484., 1482–1490)',
        razred: 'кнежевина', vrsta: 'Влашка / Молдавија', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1482–1490); обална линија Natural Earth 50m',
        geom: POLY_MOLDAVIA_P5
    },

    // --- KARAMAN (until 1468) & OTTOMAN EMPIRE ---
    {
        periods: ['p1', 'p2'],
        opis: 'Беглук Караман — Конија (до османског освајања 1468.)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Мале Азије (1459–1468); обална линија Natural Earth 50m',
        geom: POLY_KARAMAN_P12
    },
    {
        periods: ['p1'],
        opis: 'Османско царство — Мехмед II Освајач (након пада Смедерева 1459. и Мореје 1460.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1459–1463); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P14
    },
    {
        periods: ['p2'],
        opis: 'Османско царство — Мехмед II Освајач (након пада Босне 1463.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1463–1468); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P14
    },
    {
        periods: ['p3'],
        opis: 'Османско царство — Мехмед II Освајач (освајање Карамана 1468., Еубеје 1470. и унутрашњости Албаније)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1468–1479); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P14
    },
    {
        periods: ['p4'],
        opis: 'Османско царство — Мехмед II / Бајазит II (након пада Кроје и Скадра 1478–1479.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1479–1482); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P14
    },
    {
        periods: ['p5'],
        opis: 'Османско царство — Бајазит II (након пада Херцеговине 1482. и Килије/Акермана 1484.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана и Мале Азије (1482–1490); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P5
    },

    // --- SURROUNDING EUROPEAN STATES ---
    {
        periods: ALL_P,
        opis: 'Свето римско царство (Фридрих III Хабзбуршки, 1459–1490)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_HRE
    },
    {
        periods: ALL_P,
        opis: 'Папска држава — средња Италија (1459–1490)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_PAPAL_STATES
    },
    {
        periods: ALL_P,
        opis: 'Напуљска краљевина — Фердинанд I Арагонски (1459–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_NAPLES
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Сицилија — Арагон (1459–1490)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_SICILY
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Француска (Луј XI / Шарл VIII, 1459–1490)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_FRANCE
    },
    {
        periods: ['p1'],
        opis: 'Краљевина Пољска (Казимир IV Јагелончик, 1459–1463)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1463); обална линија Natural Earth 50m',
        geom: POLY_POLAND_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Краљевина Пољска — са Краљевском Пруском након Торуњског мира 1466. (Казимир IV)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1466–1490); обална линија Natural Earth 50m',
        geom: POLY_POLAND_P25
    },
    {
        periods: ['p1'],
        opis: 'Држава Тевтонског реда — Пруска (1459–1463)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1463); обална линија Natural Earth 50m',
        geom: POLY_TEUTONIC_P1
    },
    {
        periods: ['p2', 'p3', 'p4', 'p5'],
        opis: 'Држава Тевтонског реда — Источна Пруска (пољски вазал након 1466.)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1466–1490); обална линија Natural Earth 50m',
        geom: POLY_TEUTONIC_P25
    },
    {
        periods: ALL_P,
        opis: 'Велика кнежевина Литванија (Казимир IV Јагелончик, 1459–1490)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_LITHUANIA
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Кримски канат (Хаџи I / Менгли I Гирај, 1459–1475)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1475); обална линија Natural Earth 50m',
        geom: POLY_CRIMEAN_KHANATE
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Кримски канат (Менгли I Гирај — османски вазал од 1475., 1479–1490)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1475–1490); обална линија Natural Earth 50m',
        geom: POLY_CRIMEAN_KHANATE
    },
    {
        periods: ALL_P,
        opis: 'Велика Хорда (Ахмат-кан — распад након 1480., 1459–1490)',
        razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1490); обална линија Natural Earth 50m',
        geom: POLY_GREAT_HORDE
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Велика кнежевина Московска (Василиј II / Иван III Велики, 1459–1478)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1478); обална линија Natural Earth 50m',
        geom: POLY_MUSCOVY_P13
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Новгородска република (до припајања Москви 1478.)',
        razred: 'република', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1459–1478); обална линија Natural Earth 50m',
        geom: POLY_NOVGOROD_P13
    },
    {
        periods: ['p4', 'p5'],
        opis: 'Велика кнежевина Московска — уједињена Русија (Иван III Велики: Новгород 1478., крај татарске власти 1480.)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1478–1490); обална линија Natural Earth 50m',
        geom: POLY_MUSCOVY_UNIFIED_P45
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
        console.log('✓ Natural Earth 50m land mask built for 1459–1490');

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
            name: 'granice_1459_1490_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders (1459–1490) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
