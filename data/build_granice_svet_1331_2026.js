/**
 * Build major organized World States (1331–2026) at medium resolution (Natural Earth 50m, ~50 km),
 * covering ONLY organized states (no stateless tribal territories) and ZERO overlap with
 * Europe / Russia / Ottoman East & North Africa already in table_6!
 *
 * Regions covered:
 *   - East Asia: China (Yuan, Ming, Qing, ROC, PRC, Taiwan), Mongolia, Japan (Ashikaga/Tokugawa/Empire/Modern), Korea (Goryeo, Joseon, North/South)
 *   - South & West Asia: Persia/Iran (Ilkhanate, Timurids, Safavids, Qajars, Modern), India (Delhi Sultanate, Vijayanagara, Mughals, British India, India/Pakistan/Bangladesh)
 *   - Arab World & Ethiopia: Mamluk Sultanate (1331–1517), Morocco (1331–2026), Modern Arab States (Egypt 1922+, Saudi Arabia 1932+, Iraq 1921+, Syria 1946+, Libya 1951+, Tunisia 1956+, Algeria 1962+), Ethiopia/Abyssinia (1331–2026), Modern Africa (South Africa, Nigeria, Kenya, Sudan, DR Congo)
 *   - Americas: Maya (1331–1546), Aztec Empire (1428–1521), Inca Empire (1438–1533), New Spain, Viceroyalty of Peru/South America, Portuguese Brazil, New France, British North America, USA (1776 -> 1803 -> 1848 -> 1867+ with Alaska), Canada, Mexico, Brazil, Argentina, Chile, Peru, Colombia, Venezuela, Cuba
 *   - Oceania: Australia (1788–2026), New Zealand (1840–2026)
 *
 * Output: data/granice_svet_1331_2026.geojson
 * Import: node data/import6_granice.js data/granice_svet_1331_2026.geojson --replace-source="Светски историјски атлас"
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

const NE50_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';
const NE10_ADM1_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_10m_admin_1.geojson';
const OUT_PATH = path.join(__dirname, 'granice_svet_1331_2026.geojson');

const NE50 = JSON.parse(fs.readFileSync(NE50_PATH, 'utf8')).features;
const NE10_ADM1_SET = new Set(['CHN', 'USA', 'CAN', 'ARG', 'CHL', 'PRY', 'PER']);
const NE10_ADM1 = JSON.parse(fs.readFileSync(NE10_ADM1_PATH, 'utf8')).features.filter(
    f => f.properties && NE10_ADM1_SET.has(f.properties.adm0_a3)
);

function getAdmin1Geom(adm0, names) {
    const set = new Set(names);
    const polys = [];
    for (const f of NE10_ADM1) {
        if (f.properties.adm0_a3 !== adm0 || !set.has(f.properties.name) || !f.geometry) continue;
        if (f.geometry.type === 'Polygon') polys.push(f.geometry.coordinates);
        else if (f.geometry.type === 'MultiPolygon') polys.push(...f.geometry.coordinates);
    }
    return { type: 'MultiPolygon', coordinates: polys };
}

// South America 10m Admin-1 groupings (per historical atlas & YouTube frames 1331–2026)
const PER_CHIMOR = ['Tumbes', 'Piura', 'Lambayeque', 'La Libertad', 'Áncash', 'Lima', 'Lima Province', 'Callao'];
const PER_INCA_EARLY = [
    'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Cusco', 'Huancavelica',
    'Huánuco', 'Ica', 'Junín', 'Moquegua', 'Pasco', 'Puno', 'Tacna', 'Amazonas', 'San Martín'
];
const ARG_NORTH_PRE1884 = [
    'Buenos Aires', 'Catamarca', 'Chaco', 'Ciudad de Buenos Aires', 'Corrientes', 'Córdoba',
    'Entre Ríos', 'Formosa', 'Jujuy', 'La Rioja', 'Mendoza', 'Misiones', 'Salta',
    'San Juan', 'San Luis', 'Santa Fe', 'Santiago del Estero', 'Tucumán'
];
const CHL_PERU_PRE1884 = ['Arica y Parinacota', 'Tarapacá'];
const CHL_BOLIVIA_PRE1884 = ['Antofagasta'];
const CHL_CENTRAL_PRE1884 = [
    'Atacama', 'Coquimbo', 'Valparaíso', 'Región Metropolitana de Santiago',
    "Libertador General Bernardo O'Higgins", 'Maule', 'Ñuble', 'Bío-Bío'
];
const CHL_COLONIAL_NORTH = [...CHL_PERU_PRE1884, ...CHL_BOLIVIA_PRE1884, ...CHL_CENTRAL_PRE1884];
const PRY_CHACO = ['Alto Paraguay', 'Boquerón'];
const PRY_EAST_PRE1935 = [
    'Alto Paraná', 'Amambay', 'Asunción', 'Caaguazú', 'Caazapá', 'Canindeyú', 'Central',
    'Concepción', 'Cordillera', 'Guairá', 'Itapúa', 'Misiones', 'Paraguarí',
    'Presidente Hayes', 'San Pedro', 'Ñeembucú'
];
// Colonial Spanish South America (1533–1717): Andean, Caribbean & La Plata corridor (excludes uncolonized central Amazon & Mapuche Patagonia!)
const POLY_PERU_1533_1717_CLIP = stitch([
    [-82.0, 12.5], [-60.5, 12.5], [-60.5, 7.5], [-66.0, 6.5], [-71.0, 4.0],
    [-74.5, 0.5], [-76.0, -4.5], [-73.5, -9.5], [-67.5, -13.0], [-63.0, -17.5],
    [-61.5, -22.5], [-56.0, -25.0], [-53.5, -34.0], [-56.5, -38.5], [-64.0, -38.5],
    [-70.5, -38.0], [-74.5, -38.0], [-74.5, -18.0], [-82.0, -5.0], [-82.0, 12.5]
]);
const POLY_BOLIVIA_ACRE_CLIP = stitch([
    [-75.0, -24.0], [-57.0, -24.0], [-57.0, -9.8], [-65.2, -9.8], [-66.8, -8.6],
    [-69.0, -7.8], [-71.5, -7.6], [-74.0, -7.5], [-75.0, -24.0]
]);

const USA_13_COLONIES = [
    'Maine', 'New Hampshire', 'Vermont', 'Massachusetts', 'Rhode Island', 'Connecticut',
    'New York', 'New Jersey', 'Pennsylvania', 'Delaware', 'Maryland', 'District of Columbia',
    'Virginia', 'West Virginia', 'North Carolina', 'South Carolina', 'Georgia'
];
const USA_1776_EAST_MISS = [
    ...USA_13_COLONIES,
    'Ohio', 'Indiana', 'Illinois', 'Michigan', 'Wisconsin', 'Kentucky', 'Tennessee', 'Alabama', 'Mississippi'
];
const USA_1803_LOUISIANA = [
    ...USA_1776_EAST_MISS,
    'Louisiana', 'Arkansas', 'Missouri', 'Iowa', 'Minnesota', 'North Dakota', 'South Dakota',
    'Nebraska', 'Kansas', 'Oklahoma', 'Montana', 'Wyoming', 'Colorado'
];
const USA_1819_FLORIDA = [
    ...USA_1803_LOUISIANA,
    'Florida'
];
const USA_1845_TEXAS = [
    ...USA_1819_FLORIDA,
    'Texas'
];
const USA_1846_OREGON = [
    ...USA_1845_TEXAS,
    'Idaho', 'Oregon', 'Washington'
];
const USA_MEXICAN_CESSION_NO_TX = ['New Mexico', 'Arizona', 'California', 'Nevada', 'Utah'];
const USA_MEXICAN_CESSION = ['Texas', ...USA_MEXICAN_CESSION_NO_TX];
const USA_1848_LOWER48 = [...USA_1846_OREGON, ...USA_MEXICAN_CESSION_NO_TX];
const USA_1867_WITH_ALASKA = [...USA_1848_LOWER48, 'Alaska'];
const CAN_EAST_COLONIAL = ['New Brunswick', 'Nova Scotia', 'Prince Edward Island', 'Québec', 'Ontario'];
const CAN_BNA_1763 = [...CAN_EAST_COLONIAL, 'Newfoundland and Labrador'];

const CHN_MING_CORE = [
    'Anhui', 'Beijing', 'Chongqing', 'Fujian', 'Gansu', 'Guangdong', 'Guangxi', 'Guizhou',
    'Hainan', 'Hebei', 'Henan', 'Hubei', 'Hunan', 'Jiangsu', 'Jiangxi', 'Ningxia',
    'Shaanxi', 'Shandong', 'Shanghai', 'Shanxi', 'Sichuan', 'Tianjin', 'Yunnan', 'Zhejiang'
];

function getIsoGeom(isoCodes) {
    const set = new Set(isoCodes);
    const polys = [];
    for (const f of NE50) {
        const p = f.properties || {};
        const code = p.ADM0_A3 || p.ISO_A3 || p.GU_A3;
        if (!set.has(code)) continue;
        if (!f.geometry) continue;
        if (f.geometry.type === 'Polygon') polys.push(f.geometry.coordinates);
        else if (f.geometry.type === 'MultiPolygon') polys.push(...f.geometry.coordinates);
    }
    return { type: 'MultiPolygon', coordinates: polys };
}

function box(minX, minY, maxX, maxY) {
    return {
        type: 'Polygon',
        coordinates: [[[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY], [minX, minY]]]
    };
}

function stitch(ring) {
    return { type: 'Polygon', coordinates: [ring] };
}

const SRC = 'Светски историјски атлас (1331–2026); границе Natural Earth 50m';

// ============================================================
// NATURAL GEOGRAPHIC FRONTIER POLYGONS (ZERO RECTANGULAR BOXES!)
// ============================================================
// Delhi Sultanate (1331–1526): Narmada / Vindhya / Deccan southern frontier & Indus western frontier
const POLY_DELHI_CLIP = stitch([
    [66.5, 24.5], [68.5, 23.0], [70.5, 21.8], [73.2, 21.5], [76.2, 21.9],
    [79.2, 22.3], [82.2, 21.8], [85.2, 20.9], [88.0, 21.3], [92.5, 22.0],
    [93.0, 27.5], [88.0, 28.5], [81.0, 31.5], [75.0, 35.5], [69.0, 34.5],
    [66.5, 29.5], [66.5, 24.5]
]);
// Vijayanagara Empire (1336–1565): Krishna & Tungabhadra rivers northern frontier
const POLY_VIJAYANAGARA_CLIP = stitch([
    [73.0, 15.6], [74.8, 16.0], [76.6, 16.4], [78.4, 16.2], [80.2, 16.5],
    [81.8, 17.2], [83.8, 17.8], [84.0, 7.5], [73.0, 7.5], [73.0, 15.6]
]);
// Japan (Ashikaga / Sengoku 1331–1603 — Honshu, Shikoku, Kyushu; Hokkaido was Ainu)
const POLY_JAPAN_MEDIEVAL_CLIP = stitch([
    [128.0, 29.0], [143.5, 29.0], [143.5, 41.4], [140.5, 41.6], [139.0, 41.2], [128.0, 36.0], [128.0, 29.0]
]);
// Japan (Tokugawa 1603–1868 — + southern Hokkaido / Matsumae)
const POLY_JAPAN_EDO_CLIP = stitch([
    [128.0, 29.0], [144.0, 29.0], [144.0, 42.4], [140.0, 42.6], [138.0, 41.5], [128.0, 36.0], [128.0, 29.0]
]);
// Maya states (1331–1546): Yucatán, Chiapas, Guatemala, Belize
const POLY_MAYA_CLIP = stitch([
    [-93.2, 15.2], [-92.8, 17.0], [-92.2, 18.6], [-90.5, 21.8], [-86.5, 21.8],
    [-86.5, 15.5], [-88.2, 14.5], [-90.4, 14.0], [-92.2, 14.4], [-93.2, 15.2]
]);
// Aztec Empire (1428–1521): Central Mexico (Michoacán border -> Veracruz -> Oaxaca -> Guerrero)
const POLY_AZTEC_CLIP = stitch([
    [-101.8, 17.8], [-101.2, 19.2], [-100.4, 20.6], [-99.2, 21.4], [-97.8, 21.2],
    [-96.2, 19.8], [-94.6, 18.2], [-94.8, 16.0], [-97.5, 15.6], [-100.2, 16.6], [-101.8, 17.8]
]);
// Inca Empire (1438–1533): Andean spine from Quito to Maule River (Chile), east edge along Amazonian Andean slope
const POLY_INCA_CLIP = stitch([
    [-81.5, 1.5], [-77.8, 1.2], [-77.2, -1.8], [-76.5, -5.5], [-75.0, -9.5],
    [-72.0, -12.5], [-68.0, -15.5], [-65.2, -19.0], [-65.5, -23.0], [-68.0, -27.5],
    [-69.8, -32.5], [-70.5, -35.5], [-74.0, -35.5], [-73.5, -20.0], [-81.5, -5.0], [-81.5, 1.5]
]);
// New France (1608–1763): St. Lawrence Valley, Acadia & Great Lakes (dense natural Laurentian/Appalachian curve, 0 overlap with 13 Colonies!)
const POLY_NEW_FRANCE_CLIP = stitch([
    [-83.8, 42.2], [-83.2, 43.2], [-82.8, 44.3], [-82.4, 45.4], [-81.6, 46.4],
    [-80.4, 47.3], [-78.8, 48.0], [-76.8, 48.6], [-74.8, 49.2], [-72.6, 49.7],
    [-70.4, 50.2], [-68.0, 50.7], [-65.6, 51.0], [-63.2, 51.2], [-60.8, 51.4],
    [-59.2, 49.5], [-58.8, 46.0], [-60.5, 44.0], [-64.5, 43.2], [-67.2, 44.8],
    [-67.8, 46.2], [-68.8, 47.2], [-70.2, 46.6], [-71.5, 45.4], [-73.2, 45.0],
    [-75.0, 44.9], [-76.8, 44.1], [-78.8, 43.2], [-80.5, 42.6], [-82.2, 42.2], [-83.8, 42.2]
]);
// British 13 Colonies (1607–1776): Atlantic coast to the real Appalachian Mountain ridge (dense 30-point curve!)
const POLY_13_COLONIES_CLIP = stitch([
    [-81.4, 30.7], [-82.4, 31.4], [-83.2, 32.3], [-83.8, 33.3], [-84.2, 34.4],
    [-83.7, 35.3], [-82.9, 36.1], [-81.9, 36.9], [-81.0, 37.7], [-80.4, 38.6],
    [-80.1, 39.5], [-79.9, 40.5], [-79.6, 41.5], [-78.8, 42.4], [-77.4, 43.2],
    [-75.8, 43.8], [-74.4, 44.5], [-73.2, 45.0], [-71.5, 45.4], [-70.2, 46.6],
    [-68.8, 47.2], [-67.8, 46.2], [-67.2, 44.8], [-68.5, 42.5], [-70.0, 40.2],
    [-73.5, 38.0], [-75.0, 34.5], [-78.5, 32.0], [-80.8, 30.5], [-81.4, 30.7]
]);
// British North America / Canada (1763–1867): St. Lawrence, Maritimes, Ontario, Hudson Bay south
const POLY_BNA_1763_CLIP = stitch([
    [-97.5, 49.0], [-96.5, 51.0], [-95.2, 53.0], [-92.5, 55.0], [-89.0, 56.4],
    [-84.5, 56.6], [-80.0, 56.2], [-75.5, 55.8], [-70.5, 55.4], [-65.5, 54.8],
    [-60.5, 53.8], [-55.5, 52.8], [-52.0, 51.5], [-52.0, 43.0], [-66.5, 43.0],
    [-73.5, 45.0], [-79.0, 42.8], [-83.0, 41.6], [-85.0, 46.5], [-91.0, 48.2], [-97.5, 49.0]
]);
// USA (1776–1803): East of Mississippi River (dense river curve), north of Spanish Florida (31°N)
const POLY_USA_1776_CLIP = stitch([
    [-95.2, 49.0], [-94.4, 47.6], [-93.2, 46.2], [-92.4, 44.8], [-91.4, 43.5],
    [-90.8, 42.0], [-91.2, 40.6], [-90.2, 39.2], [-89.6, 37.8], [-89.8, 36.4],
    [-90.4, 35.0], [-91.0, 33.6], [-91.3, 32.2], [-91.1, 31.0], [-88.0, 31.0],
    [-85.0, 31.0], [-81.4, 30.7], [-75.0, 35.0], [-66.5, 45.0], [-69.0, 47.4],
    [-75.0, 45.2], [-84.0, 47.0], [-90.0, 48.4], [-95.2, 49.0]
]);
// USA (1803–1848, after Louisiana Purchase): Continental Divide / Rocky Mountains + Red & Sabine Rivers
const POLY_USA_1803_CLIP = stitch([
    [-114.0, 49.0], [-113.4, 47.6], [-112.5, 46.2], [-111.4, 44.8], [-110.2, 43.5],
    [-108.8, 42.4], [-107.0, 41.4], [-106.2, 40.0], [-105.6, 38.6], [-104.4, 37.4],
    [-103.0, 36.4], [-101.6, 35.4], [-100.0, 34.4], [-98.2, 33.9], [-96.4, 33.6],
    [-94.4, 33.2], [-94.0, 32.0], [-93.8, 30.6], [-93.8, 29.4], [-89.0, 28.5],
    [-80.0, 24.5], [-74.0, 35.0], [-66.5, 45.0], [-85.0, 49.2], [-114.0, 49.0]
]);
// Continental USA (1848–1867, coast-to-coast without Alaska)
const POLY_USA_1848_CLIP = stitch([
    [-125.5, 24.0], [-66.5, 24.0], [-66.5, 49.6], [-125.5, 49.6], [-125.5, 24.0]
]);
// Mexico (1821–1848, including California, Southwest & Texas up to 42°N, exact complement of USA 1803!)
const POLY_MEXICO_1821_CLIP = stitch([
    [-125.0, 14.0], [-86.5, 14.0], [-86.5, 28.0], [-93.8, 29.4], [-93.8, 30.6],
    [-94.0, 32.0], [-94.4, 33.2], [-96.4, 33.6], [-98.2, 33.9], [-100.0, 34.4],
    [-101.6, 35.4], [-103.0, 36.4], [-104.4, 37.4], [-105.6, 38.6], [-106.2, 40.0],
    [-107.0, 41.4], [-110.5, 42.0], [-125.0, 42.0], [-125.0, 14.0]
]);

// Brazil historical borders (per user's "Expansion of Brazil" map):
// 1) 1532–1600 (16th century — narrow Atlantic coastal strip from Rio Grande do Norte to São Vicente)
const POLY_BRAZIL_16C_CLIP = stitch([
    [-35.0, -4.8], [-37.0, -6.2], [-37.8, -8.5], [-39.0, -10.8], [-40.4, -13.2],
    [-40.8, -16.0], [-41.6, -18.8], [-43.2, -21.2], [-45.5, -22.8], [-47.8, -23.8],
    [-49.2, -26.2], [-48.0, -27.5], [-40.0, -24.0], [-34.0, -8.0], [-35.0, -4.8]
]);
// 2) 1600–1750 (17th century — eastern Brazil interior + narrow Amazon River corridor westward)
const POLY_BRAZIL_17C_CLIP = stitch([
    [-51.0, 2.0], [-50.5, -0.5], [-55.0, -1.5], [-60.5, -2.5], [-61.5, -4.0],
    [-55.5, -3.5], [-49.5, -3.0], [-47.5, -5.5], [-46.2, -8.5], [-45.5, -12.0],
    [-46.0, -15.5], [-47.5, -19.0], [-49.2, -22.5], [-51.0, -26.5], [-53.0, -30.5],
    [-53.5, -34.0], [-34.0, -34.0], [-34.0, 2.0], [-51.0, 2.0]
]);
// 3) Acre + NW Amazonas subtract mask (belonged to Bolivia until 1867/1903 & Colombia/Ecuador until 1904/1908!)
const POLY_BRAZIL_PRE1903_SUBTRACT = stitch([
    [-75.0, -12.0], [-65.5, -12.0], [-65.2, -9.8], [-66.8, -8.6], [-69.0, -7.8],
    [-71.5, -7.6], [-74.0, -7.5], [-75.0, -12.0]
]);

// ============================================================
// WORLD STATE DEFINITIONS (ordered cleanly by region & era)
// ============================================================
const WORLD_DEFS = [
    // ==================== EAST ASIA ====================
    // China (Кинеска — golden yellow):
    { opis: 'Кина — династија Јуан (монголска династија, 1331–1368)', razred: 'царевина', vrsta: 'Кинеска', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1368-01-22 23:59', isos: ['CHN', 'MNG'] },
    { opis: 'Царство Минг — Кина (династија Минг, 1368–1615)', razred: 'царевина', vrsta: 'Кинеска', podvrsta: 'самостална', v0: '1368-01-23 00:00', v1: '1615-12-31 23:59', isos: [], admin1: { adm0: 'CHN', names: [...CHN_MING_CORE, 'Liaoning'] } },
    { opis: 'Царство Минг — Кина (династија Минг, 1616–1644)', razred: 'царевина', vrsta: 'Кинеска', podvrsta: 'самостална', v0: '1616-01-01 00:00', v1: '1644-04-24 23:59', isos: [], admin1: { adm0: 'CHN', names: CHN_MING_CORE } },
    { opis: 'Царство Ћинг — Кина (манџурска династија Ћинг, 1644–1912)', razred: 'царевина', vrsta: 'Кинеска', podvrsta: 'самостална', v0: '1644-04-25 00:00', v1: '1912-02-11 23:59', isos: ['CHN', 'MNG', 'TWN'] },
    { opis: 'Република Кина (Сун Јатсен / Чанг Кај Шек, 1912–1949)', razred: 'република', vrsta: 'Кинеска', podvrsta: 'самостална', v0: '1912-02-12 00:00', v1: '1949-09-30 23:59', isos: ['CHN', 'TWN'] },
    { opis: 'Народна Република Кина (проглашена 1. октобра 1949.)', razred: 'република', vrsta: 'Кинеска', podvrsta: 'самостална', v0: '1949-10-01 00:00', v1: '2026-12-31 23:59', isos: ['CHN'] },
    { opis: 'Тајван — Република Кина (1949–2026)', razred: 'република', vrsta: 'Кинеска', podvrsta: 'самостална', v0: '1949-10-01 00:00', v1: '2026-12-31 23:59', isos: ['TWN'] },
    { opis: 'Северни Јуан — Монголски канат (наследници династије Јуан, 1368–1644)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1368-01-23 00:00', v1: '1644-04-24 23:59', isos: ['MNG'] },
    { opis: 'Тибет — династије Пагмодрупа / Цангпа / Ганден Подранг (1368–1644)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1368-01-23 00:00', v1: '1644-04-24 23:59', isos: [], admin1: { adm0: 'CHN', names: ['Xizang', 'Qinghai'] } },
    { opis: 'Могулистан и Јаркандски канат — Синђанг (наследници Чагатаја, 1368–1633)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1368-01-23 00:00', v1: '1633-12-31 23:59', isos: [], admin1: { adm0: 'CHN', names: ['Xinjiang'] } },
    { opis: 'Џунгарски и Јаркандски канат — Синђанг (Ојрати / Западни Монголи, 1634–1644)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1634-01-01 00:00', v1: '1644-04-24 23:59', isos: [], admin1: { adm0: 'CHN', names: ['Xinjiang'] } },
    { opis: 'Манџурска држава — Касна Ђин / Ћинг (Нурхачи / Хонг Таиђи, 1616–1644)', razred: 'царевина', vrsta: 'Кинеска', podvrsta: 'самостална', v0: '1616-01-01 00:00', v1: '1644-04-24 23:59', isos: [], admin1: { adm0: 'CHN', names: ['Heilongjiang', 'Jilin', 'Liaoning', 'Inner Mongol'] } },
    { opis: 'Монголија (независна од 1911/1921., 1912–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1912-02-12 00:00', v1: '2026-12-31 23:59', isos: ['MNG'] },
    // Central Asia (Chagatai -> White Horde / Kazakh Khanate & Uzbek Khanates -> Russian Empire 1848/1861):
    { opis: 'Чагатајски канат — Средња Азија (део некадашњег Монголског царства, 1331–1370)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1369-12-31 23:59', isos: ['KAZ', 'UZB', 'KGZ', 'TJK', 'TKM'] },
    { opis: 'Бела хорда и Узбечки канат — Казахстан (1370–1464)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1370-01-01 00:00', v1: '1464-12-31 23:59', isos: ['KAZ'] },
    { opis: 'Могулистан — Тјен Шан и Семиречје (1370–1501)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1370-01-01 00:00', v1: '1501-06-30 23:59', isos: ['KGZ', 'TJK'] },
    { opis: 'Казашки канат (Млађи, Средњи и Старији жуз, 1465–1847)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1465-01-01 00:00', v1: '1847-12-31 23:59', isos: ['KAZ'] },
    { opis: 'Руска империја — Казашка степа (1848–1861)', razred: 'област', vrsta: 'Руска', podvrsta: 'самостална', v0: '1848-01-01 00:00', v1: '1861-03-16 23:59', isos: ['KAZ'] },
    { opis: 'Средњоазијски канати — Бухара, Хива и Коканд (1501–1861)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1501-07-01 00:00', v1: '1861-03-16 23:59', isos: ['UZB', 'TKM', 'KGZ', 'TJK'] },

    // Japan:
    { opis: 'Јапан — шогунат Ашикага и период Сенгоку (1331–1603)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1603-03-23 23:59', isos: ['JPN'], clip: POLY_JAPAN_MEDIEVAL_CLIP },
    { opis: 'Јапан — Токугава шогунат (Едо период, 1603–1868)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1603-03-24 00:00', v1: '1868-01-02 23:59', isos: ['JPN'], clip: POLY_JAPAN_EDO_CLIP },
    { opis: 'Јапанско царство — Меиџи обнова (1868–1910)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1868-01-03 00:00', v1: '1910-08-28 23:59', isos: ['JPN'] },
    { opis: 'Јапанско царство — са анектираном Корејом и Тајваном (1910–1945)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1910-08-29 00:00', v1: '1945-09-01 23:59', isos: ['JPN', 'KOR', 'PRK', 'TWN'] },
    { opis: 'Јапан (1945–2026)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1945-09-02 00:00', v1: '2026-12-31 23:59', isos: ['JPN'] },

    // Korea:
    { opis: 'Краљевина Горјо — Кореја (1331–1392)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1392-08-04 23:59', isos: ['KOR', 'PRK'] },
    { opis: 'Краљевина / Царевина Чосон — Кореја (1392–1910)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1392-08-05 00:00', v1: '1910-08-28 23:59', isos: ['KOR', 'PRK'] },
    { opis: 'Северна Кореја — ДНР Кореја (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1945-09-02 00:00', v1: '2026-12-31 23:59', isos: ['PRK'] },
    { opis: 'Јужна Кореја — Република Кореја (1945–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1945-09-02 00:00', v1: '2026-12-31 23:59', isos: ['KOR'] },

    // ==================== SOUTH & WEST ASIA ====================
    // Persia / Iran & South Caucasus (Georgia, Armenia, Azerbaijan):
    { opis: 'Краљевина Грузија (1331–1490)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1490-12-31 23:59', isos: ['GEO'] },
    { opis: 'Грузијске краљевине — Картли-Кахетија и Имеретија (1491–1783)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1491-01-01 00:00', v1: '1783-07-23 23:59', isos: ['GEO'] },
    { opis: 'Краљевина Картли-Кахетија — Грузија (руски протекторат по Георгијевском уговору 1783., 1783–1801)', razred: 'краљевина', vrsta: 'Руска', podvrsta: 'вазална', v0: '1783-07-24 00:00', v1: '1801-09-11 23:59', isos: ['GEO'] },
    { opis: 'Руска империја — Грузија (припојена 1801., 1801–1861)', razred: 'област', vrsta: 'Руска', podvrsta: 'самостална', v0: '1801-09-12 00:00', v1: '1861-03-16 23:59', isos: ['GEO'] },
    { opis: 'Руска империја — Азербејџан (Ђулистански мир 1813., 1813–1861)', razred: 'област', vrsta: 'Руска', podvrsta: 'самостална', v0: '1813-10-24 00:00', v1: '1861-03-16 23:59', isos: ['AZE'] },
    { opis: 'Руска империја — Источна Јерменија (Туркменчајски мир 1828., 1828–1861)', razred: 'област', vrsta: 'Руска', podvrsta: 'самостална', v0: '1828-02-21 00:00', v1: '1861-03-16 23:59', isos: ['ARM'] },
    { opis: 'Илканат и персијске државе (1331–1370)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1369-12-31 23:59', isos: ['IRN', 'AZE', 'ARM'] },
    { opis: 'Тимуридско царство — Тамерлан и наследници (1370–1501)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1370-01-01 00:00', v1: '1501-06-30 23:59', isos: ['IRN', 'AFG', 'UZB', 'TKM', 'AZE', 'ARM'] },
    { opis: 'Сафавидска Персија (династија Сафавида, 1501–1736)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1501-07-01 00:00', v1: '1736-03-07 23:59', isos: ['IRN', 'AZE', 'ARM'] },
    { opis: 'Персија — династије Афшарида и Каџара (1736–1813)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1736-03-08 00:00', v1: '1813-10-23 23:59', isos: ['IRN', 'AZE', 'ARM'] },
    { opis: 'Персија — династија Каџара (након Ђулистанског мира, 1813–1828)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1813-10-24 00:00', v1: '1828-02-20 23:59', isos: ['IRN', 'ARM'] },
    { opis: 'Персија — династија Каџара (након Туркменчајског мира, 1828–1925)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1828-02-21 00:00', v1: '1925-12-14 23:59', isos: ['IRN'] },
    { opis: 'Иран — Пахлави / Исламска Република Иран од 1979. (1925–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1925-12-15 00:00', v1: '2026-12-31 23:59', isos: ['IRN'] },
    { opis: 'Авганистан (1747–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1747-10-01 00:00', v1: '2026-12-31 23:59', isos: ['AFG'] },

    // Post-Soviet Central Asia & South Caucasus (independent from 26 Dec 1991, part of Russian Empire/USSR before):
    { opis: 'Република Казахстан (независан од 1991.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1991-12-26 00:00', v1: '2026-12-31 23:59', isos: ['KAZ'] },
    { opis: 'Република Узбекистан (независан од 1991.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1991-12-26 00:00', v1: '2026-12-31 23:59', isos: ['UZB'] },
    { opis: 'Туркменистан (независан од 1991.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1991-12-26 00:00', v1: '2026-12-31 23:59', isos: ['TKM'] },
    { opis: 'Киргистан (независан од 1991.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1991-12-26 00:00', v1: '2026-12-31 23:59', isos: ['KGZ'] },
    { opis: 'Таџикистан (независан од 1991.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1991-12-26 00:00', v1: '2026-12-31 23:59', isos: ['TJK'] },
    { opis: 'Грузија (независна од 1991.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1991-12-26 00:00', v1: '2026-12-31 23:59', isos: ['GEO'] },
    { opis: 'Јерменија (независна од 1991.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1991-12-26 00:00', v1: '2026-12-31 23:59', isos: ['ARM'] },
    { opis: 'Азербејџан (независан од 1991.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1991-12-26 00:00', v1: '2026-12-31 23:59', isos: ['AZE'] },

    // India:
    { opis: 'Делхијски султанат — Северна Индија (1331–1526)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1526-04-20 23:59', isos: ['IND', 'PAK', 'BGD'], clip: POLY_DELHI_CLIP },
    { opis: 'Царство Виџајанагара — Јужна Индија (1336–1565)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1336-01-01 00:00', v1: '1565-01-23 23:59', isos: ['IND'], clip: POLY_VIJAYANAGARA_CLIP },
    { opis: 'Могулско царство — Северна и Средња Индија (1526–1565)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1526-04-21 00:00', v1: '1565-01-23 23:59', isos: ['IND', 'PAK', 'BGD', 'AFG'], subtractBox: POLY_VIJAYANAGARA_CLIP },
    { opis: 'Могулско царство — Индија (1565–1757)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1565-01-24 00:00', v1: '1757-06-22 23:59', isos: ['IND', 'PAK', 'BGD', 'AFG'] },
    { opis: 'Британска Индија — под управом Велике Британије (1757–1824)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1757-06-23 00:00', v1: '1824-03-04 23:59', isos: ['IND', 'PAK', 'BGD'] },
    { opis: 'Британска Индија — са Бурмом, под управом Велике Британије (1824–1947)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1824-03-05 00:00', v1: '1947-08-14 23:59', isos: ['IND', 'PAK', 'BGD', 'MMR'] },
    { opis: 'Република Индија (независна од 15. августа 1947.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1947-08-15 00:00', v1: '2026-12-31 23:59', isos: ['IND'] },
    { opis: 'Пакистан — са Источним Пакистаном (1947–1971)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1947-08-15 00:00', v1: '1971-12-15 23:59', isos: ['PAK', 'BGD'] },
    { opis: 'Исламска Република Пакистан (1971–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1971-12-16 00:00', v1: '2026-12-31 23:59', isos: ['PAK'] },
    { opis: 'Народна Република Бангладеш (независан од 1971.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1971-12-16 00:00', v1: '2026-12-31 23:59', isos: ['BGD'] },
    { opis: 'Непал — Краљевина / Република Непал (уједињен 1768.)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1768-09-25 00:00', v1: '2026-12-31 23:59', isos: ['NPL'] },
    { opis: 'Краљевина Бутан (1616–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1616-01-01 00:00', v1: '2026-12-31 23:59', isos: ['BTN'] },
    { opis: 'Шри Ланка — Краљевина Канди / Британски Цејлон / Република Шри Ланка (1331–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '2026-12-31 23:59', isos: ['LKA'] },

    // ==================== SOUTHEAST ASIA & OCEANIA ====================
    { opis: 'Бурманске краљевине — Ава / Тунгу / Конбаунг (1331–1824)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1824-03-04 23:59', isos: ['MMR'] },
    { opis: 'Мјанмар — Бурма (независан од 4. јануара 1948.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1948-01-04 00:00', v1: '2026-12-31 23:59', isos: ['MMR'] },
    { opis: 'Краљевина Ајутаја — Сијам / Тајланд (1331–1767)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1767-04-06 23:59', isos: ['THA'] },
    { opis: 'Краљевина Сијам / Тајланд (1767–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1767-04-07 00:00', v1: '2026-12-31 23:59', isos: ['THA'] },
    { opis: 'Вијетнам — Дај Вијет (1331–1887)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1887-10-16 23:59', isos: ['VNM'] },
    { opis: 'Камбоџа — Кмерско царство / Краљевина Камбоџа (1331–1887)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1887-10-16 23:59', isos: ['KHM'] },
    { opis: 'Лаос — Краљевина Лан Санг (1353–1887)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1353-01-01 00:00', v1: '1887-10-16 23:59', isos: ['LAO'] },
    { opis: 'Француска Индокина (1887–1954)', razred: 'област', vrsta: 'Француска', podvrsta: 'самостална', v0: '1887-10-17 00:00', v1: '1954-07-20 23:59', isos: ['VNM', 'LAO', 'KHM'] },
    { opis: 'Вијетнам (1954–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1954-07-21 00:00', v1: '2026-12-31 23:59', isos: ['VNM'] },
    { opis: 'Краљевина Камбоџа (1954–2026)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1954-07-21 00:00', v1: '2026-12-31 23:59', isos: ['KHM'] },
    { opis: 'Лаос (1954–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1954-07-21 00:00', v1: '2026-12-31 23:59', isos: ['LAO'] },
    { opis: 'Британска Малаја и Борнео (1824–1957)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1824-03-17 00:00', v1: '1957-08-30 23:59', isos: ['MYS', 'SGP', 'BRN'] },
    { opis: 'Малезија (независна од 1957.)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1957-08-31 00:00', v1: '2026-12-31 23:59', isos: ['MYS', 'SGP', 'BRN'] },
    { opis: 'Холандска Источна Индија — Индонезија (1602–1949)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1602-03-20 00:00', v1: '1949-12-26 23:59', isos: ['IDN', 'TLS'] },
    { opis: 'Република Индонезија (независна од 1949.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1949-12-27 00:00', v1: '2026-12-31 23:59', isos: ['IDN'] },
    { opis: 'Источни Тимор (независан од 2002.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '2002-05-20 00:00', v1: '2026-12-31 23:59', isos: ['TLS'] },
    { opis: 'Шпански и амерички Филипини (1565–1946)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1565-04-27 00:00', v1: '1946-07-03 23:59', isos: ['PHL'] },
    { opis: 'Република Филипини (независни од 4. јула 1946.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1946-07-04 00:00', v1: '2026-12-31 23:59', isos: ['PHL'] },
    { opis: 'Папуа Нова Гвинеја (независна од 1975.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1975-09-16 00:00', v1: '2026-12-31 23:59', isos: ['PNG'] },
    { opis: 'Соломонова Острва, Вануату и Фиџи (1970–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1970-10-10 00:00', v1: '2026-12-31 23:59', isos: ['SLB', 'VUT', 'FJI'] },

    // ==================== ARAB WORLD & AFRICA (ORGANIZED STATES ONLY) ====================
    // Mamluk Sultanate 1331–1459 only (1459–1517 is already in European/Mediterranean blocks 1459–1526 -> ZERO overlap!)
    { opis: 'Мамелучки султанат — Египат и Сирија (1331–1459)', razred: 'царевина', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1459-06-20 23:59', isos: ['EGY', 'SYR', 'JOR', 'LBN', 'ISR', 'PSX'] },
    { opis: 'Мароко — султанат Маринида / Саада / Алауита (1331–1912)', razred: 'краљевина', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1912-03-29 23:59', isos: ['MAR'] },
    { opis: 'Мароко — француски и шпански протекторат (1912–1956)', razred: 'краљевина', vrsta: 'Арапска', podvrsta: 'вазална', v0: '1912-03-30 00:00', v1: '1956-03-01 23:59', isos: ['MAR'] },
    { opis: 'Краљевина Мароко (1956–2026)', razred: 'краљевина', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1956-03-02 00:00', v1: '2026-12-31 23:59', isos: ['MAR'] },
    { opis: 'Египат — Краљевина / Арапска Република Египат (1922–2026)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1922-02-28 00:00', v1: '2026-12-31 23:59', isos: ['EGY'] },
    { opis: 'Краљевина Саудијска Арабија (основана 1932.)', razred: 'краљевина', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1932-09-23 00:00', v1: '2026-12-31 23:59', isos: ['SAU'] },
    { opis: 'Султанат Оман (1331–2026)', razred: 'краљевина', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '2026-12-31 23:59', isos: ['OMN'] },
    { opis: 'Јемен (1918–2026)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1918-11-01 00:00', v1: '2026-12-31 23:59', isos: ['YEM'] },
    { opis: 'Уједињени Арапски Емирати (од 1971.)', razred: 'краљевина', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1971-12-02 00:00', v1: '2026-12-31 23:59', isos: ['ARE'] },
    { opis: 'Катар и Бахреин (од 1971.)', razred: 'краљевина', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1971-09-03 00:00', v1: '2026-12-31 23:59', isos: ['QAT', 'BHR'] },
    { opis: 'Кувајт (независан од 1961.)', razred: 'краљевина', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1961-06-19 00:00', v1: '2026-12-31 23:59', isos: ['KWT'] },
    { opis: 'Либан (независан од 1943.)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1943-11-22 00:00', v1: '2026-12-31 23:59', isos: ['LBN'] },
    { opis: 'Ирак — Краљевина / Република Ирак (1921–2026)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1921-08-23 00:00', v1: '2026-12-31 23:59', isos: ['IRQ'] },
    { opis: 'Сирија — Сиријска Арапска Република (1946–2026)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1946-04-17 00:00', v1: '2026-12-31 23:59', isos: ['SYR'] },
    { opis: 'Јордан (1946–2026)', razred: 'краљевина', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1946-05-25 00:00', v1: '2026-12-31 23:59', isos: ['JOR'] },
    { opis: 'Либија (независна од 1951.)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1951-12-24 00:00', v1: '2026-12-31 23:59', isos: ['LBY'] },
    { opis: 'Тунис (независан од 1956.)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1956-03-20 00:00', v1: '2026-12-31 23:59', isos: ['TUN'] },
    { opis: 'Алжир (независан од 1962.)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1962-07-05 00:00', v1: '2026-12-31 23:59', isos: ['DZA'] },
    { opis: 'Израел (проглашен 14. маја 1948.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1948-05-14 00:00', v1: '2026-12-31 23:59', isos: ['ISR'] },
    { opis: 'Палестина — Западна обала и Појас Газе (1948–2026)', razred: 'област', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1948-05-14 00:00', v1: '2026-12-31 23:59', isos: ['PSX'] },
    { opis: 'Северни Кипар — турска окупација од 20. јула 1974. (Тзв. ТР Северни Кипар)', razred: 'република', vrsta: 'Турска', podvrsta: 'у саставу', v0: '1974-07-20 00:00', v1: '2026-12-31 23:59', isos: ['CYN'] },
    { opis: 'Етиопско царство — Абисинија (Соломонова династија, 1331–1974)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1974-09-11 23:59', isos: ['ETH'] },
    { opis: 'Етиопија (1974–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1974-09-12 00:00', v1: '2026-12-31 23:59', isos: ['ETH'] },
    { opis: 'Јужноафричка Република (Унија од 1910., 1910–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1910-05-31 00:00', v1: '2026-12-31 23:59', isos: ['ZAF'] },
    { opis: 'Нигерија (независна од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-10-01 00:00', v1: '2026-12-31 23:59', isos: ['NGA'] },
    // All remaining African states (with real independence dates — 100% coverage of modern Africa!):
    { opis: 'Судан — са Јужним Суданом до 2011. (1956–2011)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1956-01-01 00:00', v1: '2011-07-08 23:59', isos: ['SDN', 'SDS'] },
    { opis: 'Судан (2011–2026)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '2011-07-09 00:00', v1: '2026-12-31 23:59', isos: ['SDN'] },
    { opis: 'Јужни Судан (независан од 9. јула 2011.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '2011-07-09 00:00', v1: '2026-12-31 23:59', isos: ['SDS'] },
    { opis: 'Еритреја (независна од 1993.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1993-05-24 00:00', v1: '2026-12-31 23:59', isos: ['ERI'] },
    { opis: 'Џибути (независан од 1977.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1977-06-27 00:00', v1: '2026-12-31 23:59', isos: ['DJI'] },
    { opis: 'Сомалија (независна од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-07-01 00:00', v1: '2026-12-31 23:59', isos: ['SOM', 'SOL'] },
    { opis: 'Кенија (независна од 1963.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1963-12-12 00:00', v1: '2026-12-31 23:59', isos: ['KEN'] },
    { opis: 'Уганда (независна од 1962.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1962-10-09 00:00', v1: '2026-12-31 23:59', isos: ['UGA'] },
    { opis: 'Танзанија (независна од 1961.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1961-12-09 00:00', v1: '2026-12-31 23:59', isos: ['TZA'] },
    { opis: 'Руанда (независна од 1962.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1962-07-01 00:00', v1: '2026-12-31 23:59', isos: ['RWA'] },
    { opis: 'Бурунди (независан од 1962.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1962-07-01 00:00', v1: '2026-12-31 23:59', isos: ['BDI'] },
    { opis: 'Демократска Република Конго (независна од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-06-30 00:00', v1: '2026-12-31 23:59', isos: ['COD'] },
    { opis: 'Република Конго (независна од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-08-15 00:00', v1: '2026-12-31 23:59', isos: ['COG'] },
    { opis: 'Габон (независан од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-08-17 00:00', v1: '2026-12-31 23:59', isos: ['GAB'] },
    { opis: 'Екваторијална Гвинеја (независна од 1968.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1968-10-12 00:00', v1: '2026-12-31 23:59', isos: ['GNQ'] },
    { opis: 'Камерун (независан од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-01-01 00:00', v1: '2026-12-31 23:59', isos: ['CMR'] },
    { opis: 'Централноафричка Република (независна од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-08-13 00:00', v1: '2026-12-31 23:59', isos: ['CAF'] },
    { opis: 'Чад (независан од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-08-11 00:00', v1: '2026-12-31 23:59', isos: ['TCD'] },
    { opis: 'Нигер (независан од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-08-03 00:00', v1: '2026-12-31 23:59', isos: ['NER'] },
    { opis: 'Мали (независан од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-09-22 00:00', v1: '2026-12-31 23:59', isos: ['MLI'] },
    { opis: 'Мауританија (независна од 1960.)', razred: 'република', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1960-11-28 00:00', v1: '2026-12-31 23:59', isos: ['MRT'] },
    { opis: 'Западна Сахара (1975–2026)', razred: 'област', vrsta: 'Арапска', podvrsta: 'самостална', v0: '1975-11-14 00:00', v1: '2026-12-31 23:59', isos: ['SAH'] },
    { opis: 'Сенегал (независан од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-04-04 00:00', v1: '2026-12-31 23:59', isos: ['SEN'] },
    { opis: 'Гамбија (независна од 1965.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1965-02-18 00:00', v1: '2026-12-31 23:59', isos: ['GMB'] },
    { opis: 'Гвинеја Бисао (независна од 1974.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1974-09-10 00:00', v1: '2026-12-31 23:59', isos: ['GNB'] },
    { opis: 'Гвинеја (независна од 1958.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1958-10-02 00:00', v1: '2026-12-31 23:59', isos: ['GIN'] },
    { opis: 'Сијера Леоне (независан од 1961.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1961-04-27 00:00', v1: '2026-12-31 23:59', isos: ['SLE'] },
    { opis: 'Либерија (независна од 1847.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1847-07-26 00:00', v1: '2026-12-31 23:59', isos: ['LBR'] },
    { opis: 'Обала Слоноваче (независна од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-08-07 00:00', v1: '2026-12-31 23:59', isos: ['CIV'] },
    { opis: 'Буркина Фасо (независна од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-08-05 00:00', v1: '2026-12-31 23:59', isos: ['BFA'] },
    { opis: 'Гана (независна од 1957.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1957-03-06 00:00', v1: '2026-12-31 23:59', isos: ['GHA'] },
    { opis: 'Того (независан од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-04-27 00:00', v1: '2026-12-31 23:59', isos: ['TGO'] },
    { opis: 'Бенин (независан од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-08-01 00:00', v1: '2026-12-31 23:59', isos: ['BEN'] },
    { opis: 'Ангола (независна од 1975.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1975-11-11 00:00', v1: '2026-12-31 23:59', isos: ['AGO'] },
    { opis: 'Намибија (независна од 1990.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1990-03-21 00:00', v1: '2026-12-31 23:59', isos: ['NAM'] },
    { opis: 'Боцвана (независна од 1966.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1966-09-30 00:00', v1: '2026-12-31 23:59', isos: ['BWA'] },
    { opis: 'Зимбабве (независан од 1980.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1980-04-18 00:00', v1: '2026-12-31 23:59', isos: ['ZWE'] },
    { opis: 'Замбија (независна од 1964.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1964-10-24 00:00', v1: '2026-12-31 23:59', isos: ['ZMB'] },
    { opis: 'Малави (независан од 1964.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1964-07-06 00:00', v1: '2026-12-31 23:59', isos: ['MWI'] },
    { opis: 'Мозамбик (независан од 1975.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1975-06-25 00:00', v1: '2026-12-31 23:59', isos: ['MOZ'] },
    { opis: 'Мадагаскар (независан од 1960.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1960-06-26 00:00', v1: '2026-12-31 23:59', isos: ['MDG'] },
    { opis: 'Лесото (независан од 1966.)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1966-10-04 00:00', v1: '2026-12-31 23:59', isos: ['LSO'] },
    { opis: 'Есватини / Свазиленд (независан од 1968.)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1968-09-06 00:00', v1: '2026-12-31 23:59', isos: ['SWZ'] },

    // ==================== AMERICAS (ORGANIZED STATES ONLY) ====================
    { opis: 'Мајанске државе — Јукатан и Гватемала (1331–1546)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1546-12-31 23:59', isos: ['MEX', 'GTM', 'BLZ'], clip: POLY_MAYA_CLIP },
    { opis: 'Астечко царство — Теночтитлан (Тројни савез, 1428–1521)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1428-01-01 00:00', v1: '1521-08-12 23:59', isos: ['MEX'], clip: POLY_AZTEC_CLIP },
    { opis: 'Краљевина Чиму — северна обала Перуа (1331–1470)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1331-01-01 00:00', v1: '1470-12-31 23:59', isos: [], admin1: { adm0: 'PER', names: PER_CHIMOR } },
    { opis: 'Царство Инка — Тавантинсују, језгро у Перуу (Куско, 1438–1470)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1438-01-01 00:00', v1: '1470-12-31 23:59', isos: [], admin1: { adm0: 'PER', names: PER_INCA_EARLY } },
    { opis: 'Царство Инка — Тавантинсују на врхунцу (Куско, 1471–1533)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1471-01-01 00:00', v1: '1533-11-14 23:59', isos: ['PER', 'ECU', 'BOL', 'CHL'], clip: POLY_INCA_CLIP },

    { opis: 'Вицекраљевство Нова Шпанија — шпанска колонија (1521–1546)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1521-08-13 00:00', v1: '1546-12-31 23:59', isos: ['MEX', 'GTM', 'HND', 'SLV', 'NIC', 'CRI', 'CUB'], subtractBox: POLY_MAYA_CLIP },
    { opis: 'Вицекраљевство Нова Шпанија — шпанска колонија (1547–1821)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1547-01-01 00:00', v1: '1821-09-26 23:59', isos: ['MEX', 'GTM', 'HND', 'SLV', 'NIC', 'CRI', 'CUB'] },
    // Spanish South America: Viceroyalty of Peru (1533–1717) -> splits into New Granada (1717) & Rio de la Plata (1776), excluding uncolonized Amazon & Mapuche Patagonia!
    { opis: 'Вицекраљевство Перу — шпанска Јужна Америка (1533–1717)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1533-11-15 00:00', v1: '1717-05-26 23:59', isos: ['PER', 'ECU', 'BOL', 'COL', 'VEN', 'CHL', 'ARG', 'URY', 'PRY', 'PAN'], clip: POLY_PERU_1533_1717_CLIP },
    { opis: 'Вицекраљевство Нова Гранада — шпанска колонија (1717–1819)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1717-05-27 00:00', v1: '1819-12-16 23:59', isos: ['COL', 'VEN', 'ECU', 'PAN'] },
    { opis: 'Вицекраљевство Перу — без Нове Гранаде и Патагоније (1717–1776)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1717-05-27 00:00', v1: '1776-07-31 23:59', isos: ['PER', 'BOL', 'PRY', 'URY'], admin1List: [{ adm0: 'ARG', names: ARG_NORTH_PRE1884 }, { adm0: 'CHL', names: CHL_COLONIAL_NORTH }] },
    { opis: 'Вицекраљевство Перу — Перу и Чиле (1776–1818)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1776-08-01 00:00', v1: '1818-02-11 23:59', isos: ['PER'], admin1List: [{ adm0: 'CHL', names: CHL_COLONIAL_NORTH }] },
    { opis: 'Вицекраљевство Перу (1818–1821)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1818-02-12 00:00', v1: '1821-07-27 23:59', isos: ['PER'], admin1List: [{ adm0: 'CHL', names: CHL_PERU_PRE1884 }] },
    { opis: 'Вицекраљевство Рио де ла Плата — шпанска колонија (1776–1810)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1776-08-01 00:00', v1: '1810-05-24 23:59', isos: ['BOL', 'PRY', 'URY'], admin1List: [{ adm0: 'ARG', names: ARG_NORTH_PRE1884 }] },
    { opis: 'Шпански Горњи Перу — Боливија до независности (1810–1825)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1810-05-25 00:00', v1: '1825-08-05 23:59', isos: ['BOL'], admin1List: [{ adm0: 'CHL', names: CHL_BOLIVIA_PRE1884 }, { adm0: 'PRY', names: PRY_CHACO }] },
    // Colonial Guianas (Dutch/British Guyana & Suriname):
    { opis: 'Холандска Гвајана — Есекибо, Демерара и Бербис (1616–1814)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1616-01-01 00:00', v1: '1814-08-12 23:59', isos: ['GUY'] },
    { opis: 'Британска Гвајана (1814–1966)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1814-08-13 00:00', v1: '1966-05-25 23:59', isos: ['GUY'] },
    { opis: 'Холандски Суринам (1667–1975)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1667-07-31 00:00', v1: '1975-11-24 23:59', isos: ['SUR'] },
    { opis: 'Португалски Бразил — атлантско приморје (1532–1600)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1532-01-01 00:00', v1: '1599-12-31 23:59', isos: ['BRA'], clip: POLY_BRAZIL_16C_CLIP },
    { opis: 'Португалски Бразил — ширење у унутрашњост и дуж Амазона (1600–1750)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1600-01-01 00:00', v1: '1750-01-12 23:59', isos: ['BRA'], clip: POLY_BRAZIL_17C_CLIP },
    { opis: 'Португалски Бразил — након Мадридског уговора 1750. (1750–1822)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1750-01-13 00:00', v1: '1822-09-06 23:59', isos: ['BRA'], subtractBox: POLY_BRAZIL_PRE1903_SUBTRACT },
    { opis: 'Нова Француска — француске колоније у Северној Америци (1608–1763)', razred: 'област', vrsta: 'Француска', podvrsta: 'самостална', v0: '1608-07-03 00:00', v1: '1763-02-09 23:59', isos: [], admin1: { adm0: 'CAN', names: CAN_EAST_COLONIAL } },
    { opis: 'Британска Северна Америка — Тринаест колонија (1607–1776)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1607-05-14 00:00', v1: '1776-07-03 23:59', isos: [], admin1: { adm0: 'USA', names: USA_13_COLONIES } },
    { opis: 'Шпанска Флорида — колонија Шпаније (1565–1763)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1565-09-08 00:00', v1: '1763-02-09 23:59', isos: [], admin1: { adm0: 'USA', names: ['Florida'] } },
    { opis: 'Британска Флорида (1763–1783)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1763-02-10 00:00', v1: '1783-09-02 23:59', isos: [], admin1: { adm0: 'USA', names: ['Florida'] } },
    { opis: 'Шпанска Флорида (1783–1819)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1783-09-03 00:00', v1: '1819-02-21 23:59', isos: [], admin1: { adm0: 'USA', names: ['Florida'] } },
    { opis: 'Британска Северна Америка — Канада (1763–1867)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1763-02-10 00:00', v1: '1867-06-30 23:59', isos: [], admin1: { adm0: 'CAN', names: CAN_BNA_1763 } },

    { opis: 'Сједињене Америчке Државе — САД (Тринаест држава, Рат за независност, 1776–1783)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1776-07-04 00:00', v1: '1783-09-02 23:59', isos: [], admin1: { adm0: 'USA', names: USA_13_COLONIES } },
    { opis: 'Сједињене Америчке Државе — САД (Париски мир 1783., границе до реке Мисисипи, 1783–1803)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1783-09-03 00:00', v1: '1803-04-29 23:59', isos: [], admin1: { adm0: 'USA', names: USA_1776_EAST_MISS } },
    { opis: 'Сједињене Америчке Државе — САД (након куповине Луизијане 1803., 1803–1819)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1803-04-30 00:00', v1: '1819-02-21 23:59', isos: [], admin1: { adm0: 'USA', names: USA_1803_LOUISIANA } },
    { opis: 'Сједињене Америчке Државе — САД (Адамс–Онисов уговор: припајање Флориде 1819., 1819–1845)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1819-02-22 00:00', v1: '1845-12-28 23:59', isos: [], admin1: { adm0: 'USA', names: USA_1819_FLORIDA } },
    { opis: 'Република Тексас — независна од Мексика до припајања САД-у (1836–1845)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1836-03-02 00:00', v1: '1845-12-28 23:59', isos: [], admin1: { adm0: 'USA', names: ['Texas'] } },
    { opis: 'Сједињене Америчке Државе — САД (припајање Тексаса 1845., 1845–1846)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1845-12-29 00:00', v1: '1846-06-14 23:59', isos: [], admin1: { adm0: 'USA', names: USA_1845_TEXAS } },
    { opis: 'Сједињене Америчке Државе — САД (Орегонски уговор 1846., 1846–1848)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1846-06-15 00:00', v1: '1848-02-01 23:59', isos: [], admin1: { adm0: 'USA', names: USA_1846_OREGON } },
    { opis: 'Сједињене Америчке Државе — САД (Мир у Гвадалупе Идалгу 1848.: Калифорнија и Југозапад, без Аљаске, 1848–1867)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1848-02-02 00:00', v1: '1867-03-29 23:59', isos: [], admin1: { adm0: 'USA', names: USA_1848_LOWER48 } },
    { opis: 'Сједињене Америчке Државе — САД (са Аљаском купљеном од Русије 1867., 1867–1898)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1867-03-30 00:00', v1: '1898-07-06 23:59', isos: [], admin1: { adm0: 'USA', names: USA_1867_WITH_ALASKA } },
    { opis: 'Краљевина / Република Хаваји (1795–1898)', razred: 'краљевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1795-01-01 00:00', v1: '1898-07-06 23:59', isos: [], admin1: { adm0: 'USA', names: ['Hawaii'] } },
    { opis: 'Сједињене Америчке Државе — САД (са Хавајима од 1898., 1898–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1898-07-07 00:00', v1: '2026-12-31 23:59', isos: ['USA'] },

    { opis: 'Канада — Доминион / Канада (од 1. јула 1867.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1867-07-01 00:00', v1: '2026-12-31 23:59', isos: ['CAN'] },
    { opis: 'Мексико — са Тексасом, Калифорнијом и Југозападом (1821–1836)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1821-09-27 00:00', v1: '1836-03-01 23:59', isos: ['MEX'], admin1: { adm0: 'USA', names: USA_MEXICAN_CESSION } },
    { opis: 'Мексико — са Калифорнијом и Југозападом, без Тексаса (1836–1848)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1836-03-02 00:00', v1: '1848-02-01 23:59', isos: ['MEX'], admin1: { adm0: 'USA', names: USA_MEXICAN_CESSION_NO_TX } },
    { opis: 'Мексико (1848–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1848-02-02 00:00', v1: '2026-12-31 23:59', isos: ['MEX'] },
    { opis: 'Бразил — Царство Бразил са Сисплатином / Уругвајем (1822–1828)', razred: 'царевина', vrsta: 'Остало', podvrsta: 'самостална', v0: '1822-09-07 00:00', v1: '1828-08-26 23:59', isos: ['BRA', 'URY'], subtractBox: POLY_BRAZIL_PRE1903_SUBTRACT },
    { opis: 'Бразил — Царство / Република Бразил пре припајања Акре 1903. (1828–1903)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1828-08-27 00:00', v1: '1903-11-16 23:59', isos: ['BRA'], subtractBox: POLY_BRAZIL_PRE1903_SUBTRACT },
    { opis: 'Бразил — након Уговора из Петрополиса 1903. (са Акре, 1903–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1903-11-17 00:00', v1: '2026-12-31 23:59', isos: ['BRA'] },
    { opis: 'Уједињене провинције Рио де ла Плате — Аргентина и Уругвај, без Патагоније (1810–1822)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1810-05-25 00:00', v1: '1822-09-06 23:59', isos: ['URY'], admin1List: [{ adm0: 'ARG', names: ARG_NORTH_PRE1884 }] },
    { opis: 'Аргентинска конфедерација / Република Аргентина — пре освајања Патагоније (1822–1884)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1822-09-07 00:00', v1: '1884-04-03 23:59', isos: [], admin1List: [{ adm0: 'ARG', names: ARG_NORTH_PRE1884 }] },
    { opis: 'Аргентина — са Патагонијом и Огњеном земљом (1884–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1884-04-04 00:00', v1: '2026-12-31 23:59', isos: ['ARG'] },
    { opis: 'Уругвај (независан од 1828.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1828-08-27 00:00', v1: '2026-12-31 23:59', isos: ['URY'] },
    { opis: 'Парагвај — пре Рата за Чако (1811–1935)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1811-05-14 00:00', v1: '1935-06-11 23:59', isos: [], admin1List: [{ adm0: 'PRY', names: PRY_EAST_PRE1935 }] },
    { opis: 'Парагвај — након Рата за Чако (1935–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1935-06-12 00:00', v1: '2026-12-31 23:59', isos: ['PRY'] },
    { opis: 'Чиле — пре Пацифичког рата и освајања Патагоније (1818–1884)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1818-02-12 00:00', v1: '1884-04-03 23:59', isos: [], admin1List: [{ adm0: 'CHL', names: CHL_CENTRAL_PRE1884 }] },
    { opis: 'Чиле — након Пацифичког рата 1884. (Антофагаста, Тарапака и Патагонија, 1884–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1884-04-04 00:00', v1: '2026-12-31 23:59', isos: ['CHL'] },
    { opis: 'Перу — са Тарапаком и Ариком пре Пацифичког рата (1821–1884)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1821-07-28 00:00', v1: '1884-04-03 23:59', isos: ['PER'], admin1List: [{ adm0: 'CHL', names: CHL_PERU_PRE1884 }] },
    { opis: 'Перу (1884–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1884-04-04 00:00', v1: '2026-12-31 23:59', isos: ['PER'] },
    { opis: 'Велика Колумбија — Колумбија, Венецуела, Еквадор и Панама (Симон Боливар, 1819–1830)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1819-12-17 00:00', v1: '1830-05-12 23:59', isos: ['COL', 'VEN', 'ECU', 'PAN'] },
    { opis: 'Колумбија — са Панамом до 1903. (Нова Гранада / Република Колумбија, 1830–1903)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1830-05-13 00:00', v1: '1903-11-02 23:59', isos: ['COL', 'PAN'] },
    { opis: 'Колумбија (1903–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1903-11-03 00:00', v1: '2026-12-31 23:59', isos: ['COL'] },
    { opis: 'Еквадор (1830–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1830-05-13 00:00', v1: '2026-12-31 23:59', isos: ['ECU'] },
    { opis: 'Венецуела (1830–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1830-05-13 00:00', v1: '2026-12-31 23:59', isos: ['VEN'] },
    { opis: 'Боливија — са излазом на Тихи океан (Антофагаста), Акре и северним Чаком (1825–1884)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1825-08-06 00:00', v1: '1884-04-03 23:59', isos: ['BOL', 'BRA'], admin1List: [{ adm0: 'CHL', names: CHL_BOLIVIA_PRE1884 }, { adm0: 'PRY', names: PRY_CHACO }], clip: stitch([[-75.0, -26.5], [-57.0, -26.5], [-57.0, -9.8], [-65.2, -9.8], [-66.8, -8.6], [-69.0, -7.8], [-71.5, -7.6], [-74.0, -7.5], [-75.0, -26.5]]) },
    { opis: 'Боливија — без излаза на море, са Акре и северним Чаком (1884–1903)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1884-04-04 00:00', v1: '1903-11-16 23:59', isos: ['BOL', 'BRA'], admin1List: [{ adm0: 'PRY', names: PRY_CHACO }], clip: POLY_BOLIVIA_ACRE_CLIP },
    { opis: 'Боливија — са северним Чаком до Рата за Чако (1903–1935)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1903-11-17 00:00', v1: '1935-06-11 23:59', isos: ['BOL'], admin1List: [{ adm0: 'PRY', names: PRY_CHACO }] },
    { opis: 'Боливија (1935–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1935-06-12 00:00', v1: '2026-12-31 23:59', isos: ['BOL'] },
    // Guianas, Central America & Caribbean (100% modern coverage!):
    { opis: 'Гвајана (независна од 1966.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1966-05-26 00:00', v1: '2026-12-31 23:59', isos: ['GUY'] },
    { opis: 'Суринам (независан од 1975.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1975-11-25 00:00', v1: '2026-12-31 23:59', isos: ['SUR'] },
    { opis: 'Француска Гвајана — Француска (1643–2026)', razred: 'област', vrsta: 'Француска', podvrsta: 'самостална', v0: '1643-01-01 00:00', v1: '2026-12-31 23:59', isos: ['FRA'], clip: stitch([[-56.0, 1.5], [-51.0, 1.5], [-51.0, 6.5], [-56.0, 6.5], [-56.0, 1.5]]) },
    { opis: 'Гватемала (1821–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1821-09-27 00:00', v1: '2026-12-31 23:59', isos: ['GTM'] },
    { opis: 'Белизе (независан од 1981.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1981-09-21 00:00', v1: '2026-12-31 23:59', isos: ['BLZ'] },
    { opis: 'Хондурас (1821–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1821-09-27 00:00', v1: '2026-12-31 23:59', isos: ['HND'] },
    { opis: 'Салвадор (1821–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1821-09-27 00:00', v1: '2026-12-31 23:59', isos: ['SLV'] },
    { opis: 'Никарагва (1821–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1821-09-27 00:00', v1: '2026-12-31 23:59', isos: ['NIC'] },
    { opis: 'Костарика (1821–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1821-09-27 00:00', v1: '2026-12-31 23:59', isos: ['CRI'] },
    { opis: 'Панама (независна од 1903.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1903-11-03 00:00', v1: '2026-12-31 23:59', isos: ['PAN'] },
    { opis: 'Куба (1902–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1902-05-20 00:00', v1: '2026-12-31 23:59', isos: ['CUB'] },
    { opis: 'Хаити (независан од 1804.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1804-01-01 00:00', v1: '2026-12-31 23:59', isos: ['HTI'] },
    { opis: 'Доминиканска Република (независна од 1844.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1844-02-27 00:00', v1: '2026-12-31 23:59', isos: ['DOM'] },
    { opis: 'Јамајка (независна од 1962.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1962-08-06 00:00', v1: '2026-12-31 23:59', isos: ['JAM'] },
    { opis: 'Бахами (независни од 1973.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1973-07-10 00:00', v1: '2026-12-31 23:59', isos: ['BHS'] },
    { opis: 'Тринидад и Тобаго (независан од 1962.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1962-08-31 00:00', v1: '2026-12-31 23:59', isos: ['TTO'] },
    { opis: 'Порторико (САД, 1898–2026)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1898-12-10 00:00', v1: '2026-12-31 23:59', isos: ['PRI'] },
    { opis: 'Гренланд — Данска (1721–2026)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1721-07-03 00:00', v1: '2026-12-31 23:59', isos: ['GRL'] },

    // ==================== OCEANIA & NORTH ATLANTIC ====================
    { opis: 'Република Исланд — независна од 17. јуна 1944. (1944–2026)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1944-06-17 00:00', v1: '2026-12-31 23:59', isos: ['ISL'] },
    { opis: 'Британска колонија Нови Јужни Велс — источна Аустралија (1788–1828)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1788-01-26 00:00', v1: '1828-12-31 23:59', isos: ['AUS'], clip: stitch([[135.0, -45.0], [156.0, -45.0], [156.0, -9.0], [135.0, -9.0], [135.0, -45.0]]) },
    { opis: 'Британска Аустралија — британске колоније (1829–1900)', razred: 'област', vrsta: 'Остало', podvrsta: 'самостална', v0: '1829-01-01 00:00', v1: '1900-12-31 23:59', isos: ['AUS'] },
    { opis: 'Аустралија (од 1. јануара 1901.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1901-01-01 00:00', v1: '2026-12-31 23:59', isos: ['AUS'] },
    { opis: 'Нови Зеланд (од 1840.)', razred: 'република', vrsta: 'Остало', podvrsta: 'самостална', v0: '1840-02-06 00:00', v1: '2026-12-31 23:59', isos: ['NZL'] }
];

async function main() {
    const client = await pool.connect();
    try {
        // Fetch exact Turkey polygon from table_6 (1945–2026) so SYR/IRQ/IRN/ARM/GEO share 0.0000 overlap with Turkey!
        const turRow = await client.query(`
            SELECT ST_AsEWKT(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(
                json_build_object('type', tacke0, 'coordinates', tacke::json)::text
            ), 4326))) AS wkt
            FROM table_6
            WHERE opis LIKE 'Република Турска%' AND vrijeme1 >= '2026-01-01'
            LIMIT 1
        `);
        const turkeyWkt = turRow.rows[0] ? turRow.rows[0].wkt : null;
        const TURKEY_NEIGHBORS = new Set(['SYR', 'IRQ', 'IRN', 'ARM', 'GEO']);

        const features = [];
        for (const def of WORLD_DEFS) {
            const polys = [];
            if (def.isos && def.isos.length) polys.push(...getIsoGeom(def.isos).coordinates);
            if (def.admin1) polys.push(...getAdmin1Geom(def.admin1.adm0, def.admin1.names).coordinates);
            if (def.admin1List) {
                for (const item of def.admin1List) polys.push(...getAdmin1Geom(item.adm0, item.names).coordinates);
            }
            const rawGeom = { type: 'MultiPolygon', coordinates: polys };
            if (!rawGeom.coordinates.length) {
                console.warn(`⚠ Empty geometry for ${def.opis}`);
                continue;
            }
            const clipAgainstTurkey = turkeyWkt && def.isos && def.isos.some(c => TURKEY_NEIGHBORS.has(c)) && (def.v0 >= '1920-01-01' || def.isos.some(c => c === 'GEO' || c === 'ARM' || c === 'AZE'));
            const res = await client.query(
                `WITH base AS (
                    SELECT ST_UnaryUnion(ST_Collect(ST_Buffer(ST_MakeValid(geom), 0.002))) AS g
                    FROM ST_Dump(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))
                    WHERE NOT ST_IsEmpty(geom)
                ),
                clipped AS (
                    SELECT CASE
                        WHEN $2::text IS NOT NULL THEN ST_Intersection(g, ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)))
                        ELSE g
                    END AS g FROM base
                ),
                subbed AS (
                    SELECT CASE
                        WHEN $3::text IS NOT NULL THEN ST_Difference(g, ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($3), 4326)))
                        ELSE g
                    END AS g FROM clipped
                ),
                dumped AS (
                    SELECT (ST_Dump(ST_CollectionExtract(ST_MakeValid(g), 3))).geom AS p FROM subbed
                ),
                filtered AS (
                    SELECT ST_SimplifyPreserveTopology(p, 0.04) AS p
                    FROM dumped
                    WHERE ST_Area(p) > 0.05
                ),
                unioned AS (
                    SELECT ST_CollectionExtract(ST_MakeValid(ST_UnaryUnion(ST_Collect(p))), 3) AS g FROM filtered
                ),
                final_g AS (
                    SELECT CASE
                        WHEN $4::text IS NOT NULL THEN ST_CollectionExtract(ST_MakeValid(ST_Difference(g, ST_GeomFromEWKT($4))), 3)
                        ELSE g
                    END AS g FROM unioned
                )
                SELECT ST_AsGeoJSON(g, 4) AS gj FROM final_g`,
                [
                    JSON.stringify(rawGeom),
                    def.clip ? JSON.stringify(def.clip) : null,
                    def.subtractBox ? JSON.stringify(def.subtractBox) : null,
                    clipAgainstTurkey ? turkeyWkt : null
                ]
            );
            const gj = res.rows[0] && res.rows[0].gj;
            if (!gj) continue;
            const parsed = JSON.parse(gj);
            if (!parsed.coordinates || !parsed.coordinates.length) continue;

            const pts = JSON.stringify(parsed.coordinates).split('[').length;
            console.log(`  ✓ ${def.opis}: ${parsed.type} (~${pts} pts)`);
            features.push({
                type: 'Feature',
                properties: {
                    opis: def.opis,
                    razred: def.razred,
                    vrsta: def.vrsta,
                    podvrsta: def.podvrsta,
                    vrijeme0: def.v0,
                    vrijeme1: def.v1,
                    izvor: SRC
                },
                geometry: parsed
            });
        }

        fs.writeFileSync(OUT_PATH, JSON.stringify({ type: 'FeatureCollection', features }), 'utf8');
        console.log(`\n✓ Saved ${features.length} world state borders (1331–2026) to ${OUT_PATH}`);
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error('✗ Error:', err);
    process.exit(1);
});
