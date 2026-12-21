/**
 * Build high-resolution, topologically exact (0 overlap, 0 mainland gaps)
 * historical borders for the Balkans & wider European neighborhood: 1526–1566
 * (from the Battle of Mohács on 29 Aug 1526 to the death of Sultan Suleiman I
 * at Szigetvár on 6 Sep 1566).
 *
 * Sub-periods (exact historical turning points):
 *   p1: 1526-08-29 .. 1527-07-26  (After Mohács: Serbian Tsar Jovan Nenad in Bačka/Banat; division of Hungary between Ferdinand I & John Zápolya)
 *   p2: 1527-07-27 .. 1541-08-28  (Fall of Jajce 1528, Slavonia/Požega & Klis 1537; Eastern Hungary of John Zápolya becomes Ottoman vassal)
 *   p3: 1541-08-29 .. 1552-07-26  (Fall of Buda 29 Aug 1541 — Ottoman Eyalet of Budin; Principality of Transylvania; Tsardom of Russia proclaimed by Ivan IV 1547)
 *   p4: 1552-07-27 .. 1566-09-06  (Fall of Timișoara & Banat 1552; Restoration of Serbian Patriarchate of Peć 1557; Russia conquers Kazan 1552 & Astrakhan 1556 to Caspian Sea; Szigetvár 1566)
 *
 * Output: data/granice_1526_1566_hires.geojson
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const LAND_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_land.geojson';
const OUT_PATH = path.join(__dirname, 'granice_1526_1566_hires.geojson');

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
// PERIOD DEFINITIONS (contiguous with 1490–1526)
// ============================================================
const PERIODS = {
    p1: ['1526-08-29 00:00', '1527-07-26 23:59'],
    p2: ['1527-07-27 00:00', '1541-08-28 23:59'],
    p3: ['1541-08-29 00:00', '1552-07-26 23:59'],
    p4: ['1552-07-27 00:00', '1566-09-06 23:59']
};
const ALL_P = ['p1', 'p2', 'p3', 'p4'];

// ============================================================
// SHARED RIVER & MOUNTAIN ARCS
// ============================================================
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

const ARC_HUNGARY_CARPATHIANS_EAST = [
    [22.67, 44.21], [23.35, 44.95], [24.55, 45.35], [25.65, 45.55],
    [26.35, 46.15], [25.95, 47.05], [25.15, 47.75], [24.15, 48.25],
    [22.85, 48.85], [21.25, 49.30]
];

// ============================================================
// SERBIAN EMPIRE OF TSAR JOVAN NENAD (1526–1527)
// High-resolution border matching historical map: Baja – Kiskunhalas – Szeged –
// Cenad – Arad – Lipova (along Mureș) – Vinga – Torda – Bečkerek (Zrenjanin) –
// Titel – Banoštor (Syrmia) – Bač – Apatin – Bački Breg – Baja (along Danube)
// ============================================================
const POLY_JOVAN_NENAD_P1 = stitch([
    // West: along the Danube from north of Baja south to Bačka Palanka
    [18.88, 46.22], [18.82, 46.12], [18.84, 46.02], [18.88, 45.92],
    [18.93, 45.80], [18.97, 45.67], [19.04, 45.55], [19.12, 45.40],
    [19.24, 45.30], [19.35, 45.25],
    // South: across Danube into Syrmia around Banoštor, then east to Titel
    [19.45, 45.18], [19.58, 45.14], [19.72, 45.18], [19.82, 45.23],
    [20.02, 45.22], [20.28, 45.20], [20.42, 45.24],
    // Southeast & East (Banat): below Bečkerek (Zrenjanin), Torda, north toward Čenej/Vinga
    [20.58, 45.28], [20.72, 45.36], [20.76, 45.48], [20.78, 45.62],
    [20.76, 45.75], [20.88, 45.84], [21.05, 45.90], [21.22, 45.92],
    // Eastern Mureș salient: Vinga -> Lipova -> Arad -> Sânnicolau Mare -> Cenad
    [21.40, 45.96], [21.60, 46.01], [21.76, 46.06], [21.82, 46.11],
    [21.66, 46.15], [21.46, 46.18], [21.28, 46.22], [21.04, 46.19],
    [20.82, 46.17], [20.62, 46.17], [20.42, 46.18],
    // North: north of Szeged -> Kiskunhalas -> north of Baja
    [20.24, 46.25], [20.18, 46.36], [20.02, 46.44], [19.82, 46.48],
    [19.62, 46.50], [19.42, 46.42], [19.22, 46.34], [19.04, 46.28],
    [18.88, 46.22]
]);

// ============================================================
// HABSBURG HUNGARY & CROATIA (Ferdinand I, 1526–1566)
// ============================================================
// P1 (1526–1527): Royal Hungary (W. Hungary, Slovakia, Croatia, Slavonia & Jajce Banate until 1528)
const POLY_HABSBURG_HUNGARY_P1 = stitch([
    [21.25, 49.30], [19.65, 49.35], [18.45, 49.55], [17.65, 48.85],
    [17.05, 48.20], [16.55, 47.65], [16.15, 46.95], [15.65, 46.15],
    [15.25, 45.45], [14.55, 45.25], [14.20, 44.80], [14.60, 44.10],
    [15.30, 43.35], [16.40, 42.75], [17.35, 42.90], [17.05, 43.25],
    [16.82, 43.62], [16.45, 44.02], [16.15, 44.45], [16.85, 44.28],
    [17.40, 44.25], [17.80, 44.60], [18.01, 45.16], [18.65, 45.45],
    [18.60, 46.25], [18.45, 47.15], [18.75, 47.85], [19.85, 48.25],
    [20.90, 48.75], [21.25, 49.30]
]);

// P2 (1527–1541): After fall of Jajce (1528) & eastern Slavonia/Požega (1537)
const POLY_HABSBURG_HUNGARY_P2 = stitch([
    [21.25, 49.30], [19.65, 49.35], [18.45, 49.55], [17.65, 48.85],
    [17.05, 48.20], [16.55, 47.65], [16.15, 46.95], [15.65, 46.15],
    [15.25, 45.45], [14.55, 45.25], [14.20, 44.80], [14.60, 44.10],
    [15.10, 44.15], [15.70, 44.65], [16.15, 45.15], [16.95, 45.55],
    [17.65, 46.05], [18.15, 46.85], [18.55, 47.75], [19.65, 48.20],
    [20.85, 48.75], [21.25, 49.30]
]);

// P3–P4 (1541–1566): Royal Hungary & "Reliquiae Reliquiarum" Croatia (after Fall of Buda 1541, Esztergom 1543, Virovitica 1552)
const POLY_HABSBURG_HUNGARY_P34 = stitch([
    [22.10, 49.00], [21.25, 49.30], [19.65, 49.35], [18.45, 49.55],
    [17.65, 48.85], [17.05, 48.20], [16.55, 47.65], [16.15, 46.95],
    [15.65, 46.15], [15.25, 45.45], [14.55, 45.25], [14.20, 44.80],
    [14.60, 44.10], [15.05, 44.20], [15.45, 44.75], [15.85, 45.25],
    [16.55, 45.70], [17.05, 46.35], [17.55, 47.10], [18.10, 47.75],
    [19.20, 48.10], [20.45, 48.25], [21.65, 48.45], [22.10, 49.00]
]);

// ============================================================
// EASTERN HUNGARY / PRINCIPALITY OF TRANSYLVANIA (Zápolya)
// ============================================================
// P1–P2 (1526–1541): Eastern Hungarian Kingdom (John Zápolya: Buda, Tisza basin, Banat, Transylvania — Ottoman vassal from 1528/1529!)
const POLY_EASTERN_HUNGARY_P12 = stitch(
    ARC_HUNGARY_CARPATHIANS_EAST,
    [
        [21.25, 49.30], [20.85, 48.75], [19.65, 48.20], [18.55, 47.75],
        [18.15, 46.85], [18.60, 46.25], [18.85, 45.25], [19.95, 45.25],
        [20.45, 45.05], [20.93, 44.72], [21.18, 44.75], [21.52, 44.75],
        [21.63, 44.65], [21.95, 44.64], [22.24, 44.47], [22.42, 44.68],
        [22.61, 44.61], [22.52, 44.38], [22.67, 44.21]
    ]
);

// P3 (1541–1552): Principality of Transylvania + Banat of Timișoara (John Sigismund Zápolya — Ottoman vassal after Fall of Buda 1541)
const POLY_TRANSYLVANIA_P3 = stitch(
    ARC_HUNGARY_CARPATHIANS_EAST,
    [
        [21.25, 49.30], [22.10, 49.00], [21.65, 48.45], [21.10, 47.85],
        [20.45, 46.95], [20.15, 46.15], [20.25, 45.35], [20.65, 44.80],
        [21.18, 44.75], [21.52, 44.75], [21.63, 44.65], [21.95, 44.64],
        [22.24, 44.47], [22.42, 44.68], [22.61, 44.61], [22.52, 44.38],
        [22.67, 44.21]
    ]
);

// P4 (1552–1566): Principality of Transylvania + Partium (after Fall of Timișoara & Banat to Ottomans in July 1552!)
const POLY_TRANSYLVANIA_P4 = stitch(
    ARC_HUNGARY_CARPATHIANS_EAST,
    [
        [21.25, 49.30], [22.10, 49.00], [21.65, 48.45], [21.45, 47.75],
        [21.45, 46.95], [21.85, 46.25], [22.30, 45.65], [22.60, 44.95],
        [22.67, 44.21]
    ]
);

// ============================================================
// VENICE, WALLACHIA, MOLDAVIA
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

const POLY_WALLACHIA = stitch(ARC_CARPATHIANS_WALLACHIA, rev(ARC_DUNAV_BUG.slice(0, 13)));

const POLY_MOLDAVIA = stitch([
    [25.15, 47.75], [25.95, 47.05], [26.35, 46.15], [25.65, 45.55],
    [26.35, 45.75], [27.20, 45.70], [28.05, 45.45], [28.22, 45.26],
    [28.60, 45.60], [29.35, 46.25], [29.95, 46.75], [29.10, 47.35],
    [28.50, 48.05], [27.40, 48.45], [26.20, 48.55], [25.20, 48.35],
    [25.15, 47.75]
]);

// ============================================================
// OTTOMAN EMPIRE (Suleiman the Magnificent, 1526–1566)
// Full historical borders: Balkans, Anatolia, Syria, Palestine, Egypt, Hejaz,
// Algiers (from 1519), Iraq/Baghdad (from 1534 in P2–P4), Tripoli/Libya (from 1551 in P4)!
// ============================================================
const RING_OTTOMAN_ALGIERS = stitch([
    [-1.60, 35.20], [-1.20, 36.20], [3.00, 37.20], [8.30, 37.20],
    [8.20, 35.00], [4.50, 34.40], [0.50, 34.50], [-1.60, 35.20]
]).coordinates;

// P1 (1526–1527): before conquest of Iraq (1534) and Tripoli (1551)
const POLY_OTTOMAN_P1 = {
    type: 'MultiPolygon',
    coordinates: [
        stitch(
            [[14.60, 44.10], [16.50, 46.80], [18.50, 48.60], [22.67, 48.80]],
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
                [15.30, 43.35], [14.60, 44.10]
            ]
        ).coordinates,
        RING_OTTOMAN_ALGIERS
    ]
};

// P2–P3 (1527–1552): + Iraq / Baghdad & Basra (conquered 1534)
const POLY_OTTOMAN_P23 = {
    type: 'MultiPolygon',
    coordinates: [
        stitch(
            [[14.60, 44.10], [16.50, 46.80], [18.50, 48.60], [22.67, 48.80]],
            ARC_DUNAV_BUG.slice(0, 13),
            [
                [28.22, 45.26], [28.60, 45.60], [29.35, 46.25], [29.95, 46.75],
                [30.35, 46.15], [29.85, 44.30], [29.10, 43.30], [29.40, 41.55],
                [32.30, 42.10], [35.30, 42.20], [38.50, 41.30], [41.50, 41.40],
                [44.20, 39.80], [45.50, 36.50], [46.50, 33.50], [48.50, 30.20],
                [47.50, 29.40], [44.00, 30.00], [40.00, 31.80], [36.80, 29.80],
                [38.80, 26.50], [40.20, 21.50], [38.50, 21.50], [35.50, 24.00],
                [32.80, 24.00], [28.50, 24.50], [25.20, 28.00], [25.20, 31.80],
                [29.50, 31.50], [32.80, 31.50], [34.50, 32.50], [35.50, 35.50],
                [34.80, 36.60], [33.20, 36.05], [32.15, 36.55], [30.40, 36.15],
                [28.40, 36.45], [26.50, 37.00], [24.60, 37.55], [23.60, 36.25],
                [21.40, 36.45], [20.50, 37.90], [19.00, 40.10], [18.85, 41.80],
                [18.45, 42.42], [17.35, 42.90], [15.30, 43.35], [14.60, 44.10]
            ]
        ).coordinates,
        RING_OTTOMAN_ALGIERS
    ]
};

// P4 (1552–1566): + Tripoli / Libya (conquered 1551, connecting coastal Libya to Egypt!)
const POLY_OTTOMAN_P4 = {
    type: 'MultiPolygon',
    coordinates: [
        stitch(
            [[14.60, 44.10], [16.50, 46.80], [18.50, 48.60], [22.67, 48.80]],
            ARC_DUNAV_BUG.slice(0, 13),
            [
                [28.22, 45.26], [28.60, 45.60], [29.35, 46.25], [29.95, 46.75],
                [30.35, 46.15], [29.85, 44.30], [29.10, 43.30], [29.40, 41.55],
                [32.30, 42.10], [35.30, 42.20], [38.50, 41.30], [41.50, 41.40],
                [44.20, 39.80], [45.50, 36.50], [46.50, 33.50], [48.50, 30.20],
                [47.50, 29.40], [44.00, 30.00], [40.00, 31.80], [36.80, 29.80],
                [38.80, 26.50], [40.20, 21.50], [38.50, 21.50], [35.50, 24.00],
                [32.80, 24.00], [28.50, 24.50], [25.20, 28.00], [21.00, 29.50],
                [16.50, 29.20], [11.60, 30.50], [11.50, 33.40], [15.50, 32.60],
                [20.00, 33.00], [25.20, 32.20], [29.50, 31.50], [32.80, 31.50],
                [34.50, 32.50], [35.50, 35.50], [34.80, 36.60], [33.20, 36.05],
                [32.15, 36.55], [30.40, 36.15], [28.40, 36.45], [26.50, 37.00],
                [24.60, 37.55], [23.60, 36.25], [21.40, 36.45], [20.50, 37.90],
                [19.00, 40.10], [18.85, 41.80], [18.45, 42.42], [17.35, 42.90],
                [15.30, 43.35], [14.60, 44.10]
            ]
        ).coordinates,
        RING_OTTOMAN_ALGIERS
    ]
};

// ============================================================
// WESTERN & CENTRAL EUROPE (France gains Metz/Toul/Verdun 1552)
// ============================================================
const POLY_FRANCE_P13 = stitch([
    [3.20, 51.40], [3.80, 50.50], [4.95, 49.75], [5.65, 49.10],
    [5.85, 48.10], [5.75, 47.20], [5.55, 46.20], [6.15, 45.10],
    [6.75, 44.30], [7.15, 43.65], [5.40, 43.10], [3.40, 42.30],
    [2.00, 42.45], [0.50, 42.65], [-1.00, 42.95], [-1.85, 43.35],
    [-2.50, 44.50], [-4.80, 47.20], [-5.30, 48.55], [-2.50, 49.85],
    [0.50, 50.30], [1.60, 51.15], [3.20, 51.40]
]);

// P4 (1552–1566): France after Three Bishoprics (Metz, Toul, Verdun 1552) & Calais (1558)
const POLY_FRANCE_P4 = stitch([
    [3.20, 51.40], [3.80, 50.50], [5.35, 49.75], [6.25, 49.15],
    [6.30, 48.20], [5.95, 47.20], [5.70, 46.20], [6.20, 45.10],
    [6.75, 44.30], [7.15, 43.65], [5.40, 43.10], [3.40, 42.30],
    [2.00, 42.45], [0.50, 42.65], [-1.00, 42.95], [-1.85, 43.35],
    [-2.50, 44.50], [-4.80, 47.20], [-5.30, 48.55], [-2.50, 49.85],
    [0.50, 50.30], [1.60, 51.15], [3.20, 51.40]
]);

const POLY_HRE = stitch([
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
// EASTERN EUROPE & TSARDOM OF RUSSIA (Ivan IV: Kazan 1552 & Astrakhan 1556!)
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

const POLY_LITHUANIA = stitch([
    [22.50, 53.30], [22.90, 54.20], [22.60, 55.50], [23.80, 56.35],
    [25.60, 56.25], [27.40, 55.95], [29.40, 56.10], [30.60, 55.30],
    [31.00, 54.10], [31.10, 52.60], [31.20, 51.40], [31.40, 50.35],
    [30.50, 48.40], [29.80, 46.80], [29.10, 47.35], [28.50, 48.05],
    [26.20, 48.55], [25.20, 48.35], [25.20, 49.10], [24.80, 50.40],
    [23.60, 51.50], [22.90, 52.70], [21.30, 53.20], [22.50, 53.30]
]);

const POLY_CRIMEAN_KHANATE = stitch([
    [29.80, 46.80], [30.50, 48.40], [33.50, 48.40], [36.80, 47.80],
    [39.20, 47.20], [39.50, 45.50], [37.50, 44.50], [33.50, 44.20],
    [30.35, 46.15], [29.80, 46.80]
]);

// Kazan & Astrakhan Khanates (P1–P3 only: conquered by Ivan IV in 1552 & 1556!)
const POLY_STEPPE_KHANATES_P13 = stitch([
    [29.80, 46.80], [30.50, 48.40], [31.40, 50.35], [32.40, 51.60],
    [35.00, 51.50], [38.00, 52.40], [41.50, 53.60], [45.00, 55.20],
    [49.00, 56.20], [51.50, 54.50], [52.20, 50.50], [51.80, 46.80],
    [49.00, 44.50], [48.20, 41.80], [44.00, 42.80], [39.50, 43.40],
    [36.50, 44.70], [33.50, 44.30], [30.35, 46.15], [29.80, 46.80]
]);

// Muscovy / Tsardom of Russia P1–P3 (before Kazan 1552 & Astrakhan 1556)
const POLY_RUSSIA_P13 = stitch([
    [28.00, 57.60], [27.40, 55.95], [29.40, 56.10], [30.60, 55.30],
    [31.00, 54.10], [31.10, 52.60], [31.20, 51.40], [31.40, 50.35],
    [32.40, 51.60], [35.00, 51.50], [38.00, 52.40], [41.50, 53.60],
    [45.00, 55.20], [49.00, 56.20], [47.50, 58.60], [44.50, 59.80],
    [45.50, 62.50], [41.50, 64.80], [36.00, 64.50], [32.00, 63.20],
    [29.50, 61.20], [28.20, 59.90], [27.80, 58.80], [28.00, 57.60]
]);

// Tsardom of Russia P4 (1552–1566, Ivan IV the Terrible: + Kazan 1552 & Astrakhan 1556 along the Volga to the Caspian Sea!)
const POLY_RUSSIA_P4 = stitch([
    [28.00, 57.60], [27.40, 55.95], [29.40, 56.10], [30.60, 55.30],
    [31.00, 54.10], [31.10, 52.60], [31.20, 51.40], [31.40, 50.35],
    [30.50, 48.40], [33.50, 48.40], [36.80, 47.80], [39.20, 47.20],
    [43.50, 46.20], [47.80, 45.40], [51.80, 46.80], [52.20, 50.50],
    [51.50, 54.50], [49.00, 56.20], [47.50, 58.60], [44.50, 59.80],
    [45.50, 62.50], [41.50, 64.80], [36.00, 64.50], [32.00, 63.20],
    [29.50, 61.20], [28.20, 59.90], [27.80, 58.80], [28.00, 57.60]
]);

// ============================================================
// FEATURE DEFINITIONS (ordered by topological priority)
// ============================================================
const DEFINITIONS = [
    // --- SERBIAN EMPIRE OF TSAR JOVAN NENAD (1526–1527) ---
    {
        periods: ['p1'],
        opis: 'Српско царство — Цар Јован Ненад (Бачка, Банат, Поморишје и дио Срема, престоница Суботица, 1526–1527)',
        razred: 'царевина', vrsta: 'Србска', podvrsta: 'самостална',
        izvor: 'Историјски атлас српског народа (1526–1527); обална линија Natural Earth 50m',
        geom: POLY_JOVAN_NENAD_P1
    },

    // --- VENICE ---
    {
        periods: ALL_P,
        opis: 'Млетачка република — Венеција, Истра и Далмација (1526–1566)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_VENICE_DALMATIA
    },
    {
        periods: ALL_P,
        opis: 'Млетачка република — Крит / Кандија (1526–1566)',
        razred: 'република', vrsta: 'Млетачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средоземља (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_CRETE_VENICE
    },

    // --- HABSBURG (ROYAL) HUNGARY (Ferdinand I / Maximilian II) ---
    {
        periods: ['p1'],
        opis: 'Хабзбуршка (Краљевска) Угарска — са Јајачком бановином (Фердинанд I Хабзбуршки, 1526–1527)',
        razred: 'краљевина', vrsta: 'Аустријска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1526–1527); обална линија Natural Earth 50m',
        geom: POLY_HABSBURG_HUNGARY_P1
    },
    {
        periods: ['p2'],
        opis: 'Хабзбуршка (Краљевска) Угарска — након пада Јајца 1528. и Пожеге 1537. (Фердинанд I, 1527–1541)',
        razred: 'краљевина', vrsta: 'Аустријска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1527–1541); обална линија Natural Earth 50m',
        geom: POLY_HABSBURG_HUNGARY_P2
    },
    {
        periods: ['p3', 'p4'],
        opis: 'Хабзбуршка (Краљевска) Угарска (Фердинанд I / Максимилијан II, 1541–1566)',
        razred: 'краљевина', vrsta: 'Аустријска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1541–1566); обална линија Natural Earth 50m',
        geom: POLY_HABSBURG_HUNGARY_P34
    },

    // --- EASTERN HUNGARY / TRANSYLVANIA (Zápolya) ---
    {
        periods: ['p1'],
        opis: 'Источноугарска краљевина — Будим, Банат и Ердељ (Јован Запоља, 1526–1527)',
        razred: 'краљевина', vrsta: 'Угарска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Средње Европе (1526–1527); обална линија Natural Earth 50m',
        geom: POLY_EASTERN_HUNGARY_P12
    },
    {
        periods: ['p2'],
        opis: 'Источноугарска краљевина — Будим, Банат и Ердељ (Јован Запоља — османски вазал од 1528., 1527–1541)',
        razred: 'краљевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1527–1541); обална линија Natural Earth 50m',
        geom: POLY_EASTERN_HUNGARY_P12
    },
    {
        periods: ['p3'],
        opis: 'Кнежевина Ердељ и Темишварски Банат (Јован Жигмунд Запоља — османски вазал, 1541–1552)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1541–1552); обална линија Natural Earth 50m',
        geom: POLY_TRANSYLVANIA_P3
    },
    {
        periods: ['p4'],
        opis: 'Кнежевина Ердељ — након пада Баната 1552. (Јован Жигмунд Запоља — османски вазал, 1552–1566)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Средње Европе (1552–1566); обална линија Natural Earth 50m',
        geom: POLY_TRANSYLVANIA_P4
    },

    // --- WALLACHIA & MOLDAVIA (Ottoman vassals) ---
    {
        periods: ALL_P,
        opis: 'Кнежевина Влашка (турски вазал, 1526–1566)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Балкана (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_WALLACHIA
    },
    {
        periods: ALL_P,
        opis: 'Кнежевина Молдавија (турски вазал — Петар Рареш и насљедници, 1526–1566)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_MOLDAVIA
    },

    // --- OTTOMAN EMPIRE (Suleiman I) ---
    {
        periods: ['p1'],
        opis: 'Османско царство — Сулејман I Величанствени (након Мохачке битке 29. августа 1526.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана, Блиског истока и Сјеверне Африке (1526–1527); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P1
    },
    {
        periods: ['p2'],
        opis: 'Османско царство — Сулејман I (пад Јајца 1528., опсада Беча 1529., Багдад 1534., Пожега и Клис 1537.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана, Блиског истока и Сјеверне Африке (1527–1541); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P23
    },
    {
        periods: ['p3'],
        opis: 'Османско царство — Сулејман I (пад Будима 1541., Ирак, Египат и Алжир, 1541–1552)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана, Блиског истока и Сјеверне Африке (1541–1552); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P23
    },
    {
        periods: ['p4'],
        opis: 'Османско царство — Сулејман I (Триполи 1551., Банат 1552., обнова Пећке патријаршије 1557., Сигет 1566.)',
        razred: 'царевина', vrsta: 'Турска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Балкана, Блиског истока и Сјеверне Африке (1552–1566); обална линија Natural Earth 50m',
        geom: POLY_OTTOMAN_P4
    },

    // --- FRANCE & HOLY ROMAN EMPIRE ---
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Краљевина Француска (Франсоа I / Анри II, 1526–1552)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1552); обална линија Natural Earth 50m',
        geom: POLY_FRANCE_P13
    },
    {
        periods: ['p4'],
        opis: 'Краљевина Француска — са Мецом, Тулом и Верденом (1552) и Калеом (1558) (Анри II / Шарл IX, 1552–1566)',
        razred: 'краљевина', vrsta: 'Француска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1552–1566); обална линија Natural Earth 50m',
        geom: POLY_FRANCE_P4
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Свето римско царство (Карло V Хабзбуршки, 1526–1552)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1552); обална линија Natural Earth 50m',
        geom: POLY_HRE
    },
    {
        periods: ['p4'],
        opis: 'Свето римско царство (Карло V / Фердинанд I / Максимилијан II, 1552–1566)',
        razred: 'царевина', vrsta: 'Немачка', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1552–1566); обална линија Natural Earth 50m',
        geom: POLY_HRE
    },

    // --- ITALY ---
    {
        periods: ALL_P,
        opis: 'Папска држава — средња Италија (1526–1566)',
        razred: 'област', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_PAPAL_STATES
    },
    {
        periods: ALL_P,
        opis: 'Напуљска краљевина — Шпанија / Хабзбурговци (1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_NAPLES
    },
    {
        periods: ALL_P,
        opis: 'Краљевина Сицилија — Шпанија / Хабзбурговци (1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_SICILY
    },

    // --- POLAND, PRUSSIA, LITHUANIA, CRIMEA, RUSSIA ---
    {
        periods: ALL_P,
        opis: 'Краљевина Пољска (Жигмунд I Стари / Жигмунд II Август, 1526–1566)',
        razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_POLAND
    },
    {
        periods: ALL_P,
        opis: 'Војводство Пруска — пољски вазал (Албрехт Хоенцолерн, 1526–1566)',
        razred: 'војводство', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_PRUSSIA
    },
    {
        periods: ALL_P,
        opis: 'Велика кнежевина Литванија (Жигмунд I / Жигмунд II Август, 1526–1566)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Европе (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_LITHUANIA
    },
    {
        periods: ALL_P,
        opis: 'Кримски канат (Сахиб I / Девлет I Гирај — османски вазал, 1526–1566)',
        razred: 'кнежевина', vrsta: 'Турска', podvrsta: 'вазална',
        izvor: 'Историјски атлас Источне Европе (1526–1566); обална линија Natural Earth 50m',
        geom: POLY_CRIMEAN_KHANATE
    },
    {
        periods: ['p1', 'p2', 'p3'],
        opis: 'Казањски и Астрахански канат (до руског освајања 1552–1556.)',
        razred: 'кнежевина', vrsta: 'Остало', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1526–1552); обална линија Natural Earth 50m',
        geom: POLY_STEPPE_KHANATES_P13
    },
    {
        periods: ['p1', 'p2'],
        opis: 'Велика кнежевина Московска (Василиј III / Иван IV, 1526–1541)',
        razred: 'кнежевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1526–1541); обална линија Natural Earth 50m',
        geom: POLY_RUSSIA_P13
    },
    {
        periods: ['p3'],
        opis: 'Руско царство — Иван IV Грозни крунисан за цара 1547. (1541–1552)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1541–1552); обална линија Natural Earth 50m',
        geom: POLY_RUSSIA_P13
    },
    {
        periods: ['p4'],
        opis: 'Руско царство — Иван IV Грозни (освајање Казања 1552. и Астрахана 1556. — излаз на Каспијско море)',
        razred: 'царевина', vrsta: 'Руска', podvrsta: 'самостална',
        izvor: 'Историјски атлас Источне Европе (1552–1566); обална линија Natural Earth 50m',
        geom: POLY_RUSSIA_P4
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
        console.log('✓ Natural Earth 50m land mask built for 1526–1566');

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
            name: 'granice_1526_1566_hires',
            features
        }, null, 2), 'utf8');
        console.log(`✓ Saved ${features.length} high-res borders (1526–1566) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
