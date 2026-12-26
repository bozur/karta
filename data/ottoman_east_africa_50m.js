/**
 * Shared Natural Earth 50m helper for Ottoman East (Turkey, Syria, Iraq, Levant, Hejaz, Caucasus)
 * and North Africa (Egypt, Libya/Tripolitania, Tunisia, Algeria) borders.
 * Eliminates coarse straight-line manual polygons while respecting exact historical conquest dates.
 */
const fs = require('fs');

const COUNTRIES_PATH = 'C:\\Users\\bozur\\.gemini\\antigravity\\brain\\560ab52e-1a27-412a-800d-96713509c601\\scratch\\ne_50m_admin_0_countries.geojson';

let _ne50Cache = null;
function getNE50() {
    if (_ne50Cache) return _ne50Cache;
    const raw = JSON.parse(fs.readFileSync(COUNTRIES_PATH, 'utf8'));
    const wanted = new Set(['TUR', 'SYR', 'IRQ', 'LBN', 'ISR', 'PSX', 'JOR', 'KWT', 'EGY', 'TUN', 'LBY', 'DZA', 'SAU', 'GEO', 'ARM', 'AZE', 'CYP', 'CYN']);
    const out = {};
    for (const f of raw.features) {
        const iso = f.properties && (f.properties.ADM0_A3 || f.properties.ISO_A3);
        if (wanted.has(iso)) out[iso] = f.geometry;
    }
    _ne50Cache = out;
    return out;
}

function stitchPoly(pts) {
    const first = pts[0], last = pts[pts.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) pts = [...pts, first];
    return { type: 'Polygon', coordinates: [pts] };
}

// Smooth curved desert fringe mask (~60–70 km vertex spacing) for Ottoman Algeria, Libya & Hejaz
const MASK_ALGERIA_LIBYA_HEJAZ = stitchPoly([
    // Northern Algeria (Tell Atlas & Saharan Atlas)
    [-3.0, 37.5], [-3.0, 34.8], [-2.0, 34.3], [-1.0, 33.9], [0.0, 33.7], [1.0, 33.6],
    [2.0, 33.7], [3.0, 33.9], [4.0, 34.2], [5.0, 34.3], [6.0, 34.1], [7.0, 33.8], [8.0, 33.3],
    // Tunisia & Tripolitania/Cyrenaica (Libya north of Sahara)
    [8.8, 32.2], [9.4, 30.8], [10.0, 29.9], [11.0, 29.6], [12.0, 29.4], [13.0, 29.3],
    [14.0, 29.1], [15.0, 28.9], [16.0, 28.8], [17.0, 28.8], [18.0, 28.9], [19.0, 29.0],
    [20.0, 29.1], [21.0, 29.0], [22.0, 28.8], [23.0, 28.7], [24.0, 28.6], [25.2, 28.5],
    // Egypt (full NE50) + Red Sea + Hejaz (Tabuk, Medina, Mecca, Jeddah)
    [25.2, 21.5], [37.5, 21.5], [39.5, 20.2], [40.4, 20.5], [40.8, 21.3], [40.6, 22.2],
    [40.3, 23.2], [40.1, 24.2], [39.6, 25.1], [38.9, 26.0], [38.3, 26.9], [37.9, 27.8],
    [37.6, 28.7], [37.5, 29.5], [51.0, 29.5], [51.0, 44.0], [25.0, 44.0], [-3.0, 37.5]
]);

// Ottoman Balkan base polygon (stops at western Anatolia 30.5°E so NE50 TUR/East/Africa merges seamlessly!)
const POLY_OTTOMAN_BALKANS_50M = stitchPoly([
    [15.30, 43.35], [15.40, 44.50], [15.65, 45.30], [16.20, 45.45], [17.00, 48.20], [22.00, 48.80],
    [26.50, 47.00], [29.50, 46.85], [30.35, 46.50], [30.35, 46.15],
    [29.85, 44.30], [29.10, 43.30], [29.40, 41.55], [30.50, 41.50],
    [30.50, 36.00], [28.40, 36.45], [26.50, 37.00], [24.60, 37.55],
    [23.60, 36.25], [21.40, 36.45], [20.50, 37.90], [19.00, 40.10],
    [18.85, 41.80], [18.45, 42.42], [17.35, 42.90], [15.30, 43.35]
]);

async function unionOttomanEastAfrica(client, baseGeomJson, isoCodes) {
    const ne50 = getNE50();
    const expanded = isoCodes.includes('CYP') ? [...isoCodes, 'CYN'] : isoCodes;
    const geoms = expanded.map(c => ne50[c]).filter(Boolean);
    if (geoms.length === 0) return baseGeomJson;
    const fc = { type: 'GeometryCollection', geometries: geoms };

    const ottRes = await client.query(
        `WITH dumped AS (
            SELECT ST_Buffer(ST_MakeValid(geom), 0.005) AS g
            FROM ST_Dump(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))
            WHERE NOT ST_IsEmpty(geom)
        ),
        ea AS (
            SELECT ST_SimplifyPreserveTopology(
                ST_CollectionExtract(
                    ST_MakeValid(
                        ST_Intersection(
                            ST_UnaryUnion(ST_Collect(g)),
                            ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)
                        )
                    ),
                    3
                ),
                0.05
            ) AS g FROM dumped
        ),
        merged_parts AS (
            SELECT (ST_Dump(
                ST_CollectionExtract(
                    ST_MakeValid(
                        ST_Union(
                            ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($3), 4326)),
                            COALESCE((SELECT g FROM ea), ST_GeomFromText('POLYGON EMPTY', 4326))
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
        [JSON.stringify(fc), JSON.stringify(MASK_ALGERIA_LIBYA_HEJAZ), baseGeomJson]
    );
    return (ottRes.rows[0] && ottRes.rows[0].gj) ? ottRes.rows[0].gj : baseGeomJson;
}

function getCyprusGeom() {
    const ne50 = getNE50();
    return { type: 'GeometryCollection', geometries: [ne50.CYP, ne50.CYN].filter(Boolean) };
}

function getAlaskaGeom() {
    const raw = JSON.parse(fs.readFileSync(COUNTRIES_PATH, 'utf8'));
    const usa = raw.features.find(f => f.properties && (f.properties.ADM0_A3 === 'USA' || f.properties.ISO_A3 === 'USA'));
    if (!usa || usa.geometry.type !== 'MultiPolygon') return null;
    const akWest = usa.geometry.coordinates.filter(p =>
        p[0].some(pt => pt[1] > 51 && pt[0] < -129 && pt[0] > -179.5)
    );
    // Include +360° wrapped copy so Alaska renders right next to Chukotka when panning east from Russia!
    const akEast = akWest.map(poly => poly.map(ring => ring.map(([lon, lat]) => [lon + 360, lat])));
    return { type: 'MultiPolygon', coordinates: [...akWest, ...akEast] };
}

async function simplifyDirectGeom(client, geom, tol = 0.12, minArea = 0.25) {
    const res = await client.query(
        `WITH dumped AS (
            SELECT (ST_Dump(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)), 3))).geom AS g
        )
        SELECT ST_AsGeoJSON(
            ST_Collect(ST_MakePolygon(ST_ExteriorRing(ST_SimplifyPreserveTopology(g, $2)))),
            4
        ) AS gj
        FROM dumped
        WHERE ST_Area(g) > $3`,
        [JSON.stringify(geom), tol, minArea]
    );
    return (res.rows[0] && res.rows[0].gj) ? res.rows[0].gj : null;
}

module.exports = { POLY_OTTOMAN_BALKANS_50M, unionOttomanEastAfrica, getCyprusGeom, getAlaskaGeom, simplifyDirectGeom };
