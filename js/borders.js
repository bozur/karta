/**
 * Border Theme ("границе", theme ID 6) rendering, hierarchy styling,
 * hover/popup interaction, and overlap-avoidance (Turf.js) helpers.
 *
 * Strictly isolated to themes in BORDER_THEME_IDS so all other themes
 * keep their exact existing behavior.
 */
(function (global) {
    'use strict';

    const BORDER_THEME_IDS = new Set(['6']);

    if (typeof global.themeOptionColorsCache === 'undefined') {
        global.themeOptionColorsCache = {};
    }

    function isBorderTheme(tabela) {
        if (tabela === undefined || tabela === null) return false;
        const clean = String(tabela).replace(/^Table_/i, '').trim();
        return BORDER_THEME_IDS.has(clean);
    }

    // Fallback palette by polity name if no explicit DB color is set
    const KNOWN_POLITY_COLORS = {
        'србска': '#7B1FA2',
        'српска': '#7B1FA2',
        'римска': '#B71C1C',
        'турска': '#1B5E20',
        'османска': '#1B5E20',
        'бугарска': '#558B2F',
        'угарска': '#E65100',
        'мађарска': '#E65100',
        'аустријска': '#F9A825',
        'млетачка': '#00838F',
        'немачка': '#455A64',
        'њемачка': '#455A64',
        'руска': '#1565C0',
        'француска': '#283593',
        'грчка': '#0288D1',
        'румунија': '#AD1457',
        'румунска': '#AD1457',
        'влашка / молдавија': '#AD1457',
        'влашка': '#AD1457',
        'остало': '#6D4C41'
    };

    // Deterministic, visually well-separated color via Golden Angle on HSL wheel
    function goldenAngleColor(seedIndex, seedText) {
        let idx = Number.isFinite(Number(seedIndex)) ? Number(seedIndex) : 0;
        if (seedText && !Number.isFinite(Number(seedIndex))) {
            let hash = 0;
            for (let i = 0; i < seedText.length; i++) {
                hash = ((hash << 5) - hash) + seedText.charCodeAt(i);
                hash |= 0;
            }
            idx = Math.abs(hash);
        }
        const hue = Math.round((idx * 137.508 + 25) % 360);
        return `hsl(${hue}, 58%, 40%)`;
    }

    function getOptionLabel(temaId, groupIdx, code) {
        if (code === undefined || code === null || code === '') return '';
        const t = String(temaId);
        if (global.themeOptionsCache && global.themeOptionsCache[t] && global.themeOptionsCache[t][groupIdx]) {
            const val = global.themeOptionsCache[t][groupIdx][code];
            if (val !== undefined) return val;
        }
        return String(code);
    }

    function isOstaloVrsta(feature, tabela) {
        const props = (feature && feature.properties) || {};
        const t = String(tabela || (typeof global.tabela !== 'undefined' ? global.tabela : '6'));
        const vLabel = getOptionLabel(t, 1, props.v).trim().toLowerCase();
        return vLabel === 'остало' || vLabel === 'ostalo';
    }

    function getBorderColor(feature, tabela) {
        const props = (feature && feature.properties) || {};
        const t = String(tabela || (typeof global.tabela !== 'undefined' ? global.tabela : '6'));
        const vCode = props.v;

        // 1. Explicit color stored in teme_opcije.boja for vrsta
        if (global.themeOptionColorsCache &&
            global.themeOptionColorsCache[t] &&
            Array.isArray(global.themeOptionColorsCache[t].vrsta)) {
            const dbColor = global.themeOptionColorsCache[t].vrsta[vCode];
            if (dbColor) return dbColor;
        }

        // 2. Known polity name fallback
        const vLabel = getOptionLabel(t, 1, vCode).trim().toLowerCase();
        if (vLabel && KNOWN_POLITY_COLORS[vLabel]) {
            return KNOWN_POLITY_COLORS[vLabel];
        }

        // 3. Deterministic Golden Angle color for any newly added state
        return goldenAngleColor(vCode, vLabel);
    }

    /**
     * Determine hierarchy status rank for Z-order and visual weight:
     *   0 = самостална (bottom layer, solid outline)
     *   1 = вазална    (middle layer, long-dashed outline)
     *   2 = у саставу  (top layer, fine dashed/dotted outline, very low fillOpacity)
     */
    function getBorderStatusRank(feature, tabela) {
        const props = (feature && feature.properties) || {};
        const t = String(tabela || (typeof global.tabela !== 'undefined' ? global.tabela : '6'));
        const pLabel = getOptionLabel(t, 2, props.p).trim().toLowerCase();

        if (pLabel.includes('састав')) return 2;
        if (pLabel.includes('вазал')) return 1;
        if (pLabel.includes('самостал')) return 0;

        // Fallback by index if options cache isn't loaded yet
        const pNum = parseInt(props.p, 10);
        if (pNum === 2) return 2;
        if (pNum === 1) return 1;
        return 0;
    }

    function isSubdivisionRazred(feature, tabela) {
        const props = (feature && feature.properties) || {};
        const t = String(tabela || (typeof global.tabela !== 'undefined' ? global.tabela : '6'));
        const rLabel = getOptionLabel(t, 0, props.r).trim().toLowerCase();
        return rLabel.includes('област') || rLabel.includes('бановин');
    }

    /**
     * Cartographic polygon style designed to remain legible even with 3–4 stacked layers:
     * low fillOpacity + crisp borders + strong hover highlight.
     */
    function getBorderFeatureStyle(feature, tabela) {
        const color = getBorderColor(feature, tabela);
        const statusRank = getBorderStatusRank(feature, tabela);
        const isSmallDivision = isSubdivisionRazred(feature, tabela);

        if (statusRank === 2) {
            // "у саставу" (principality/duchy/province inside a larger polity)
            return {
                color: color,
                weight: isSmallDivision ? 1.5 : 1.8,
                opacity: 0.9,
                dashArray: isSmallDivision ? '2, 4' : '4, 4',
                fillColor: color,
                fillOpacity: isSmallDivision ? 0.06 : 0.09
            };
        }

        if (statusRank === 1) {
            // "вазална" — crisp inner dashed line + lighter fill (outer boundary is drawn solid by renderBorderOuterOutlines)
            return {
                color: color,
                weight: 2.0,
                opacity: 0.92,
                dashArray: '6, 5',
                fillColor: color,
                fillOpacity: 0.11
            };
        }

        // "самостална" (sovereign core) — no inner stroke so shared borders with vassals show pure dashed lines;
        // the solid outer boundary of the whole realm is drawn by renderBorderOuterOutlines
        return {
            stroke: false,
            color: color,
            weight: 0,
            opacity: 0,
            dashArray: null,
            fillColor: color,
            fillOpacity: 0.20
        };
    }

    function getBorderHoverStyle(feature, tabela) {
        const base = getBorderFeatureStyle(feature, tabela);
        const statusRank = getBorderStatusRank(feature, tabela);
        if (statusRank === 0) {
            return {
                stroke: false,
                color: base.color,
                weight: 0,
                opacity: 0,
                dashArray: null,
                fillColor: base.fillColor,
                fillOpacity: 0.34
            };
        }
        return {
            stroke: true,
            color: base.color,
            weight: base.weight + 1.1,
            opacity: 1,
            dashArray: base.dashArray,
            fillColor: base.fillColor,
            fillOpacity: Math.min(0.32, base.fillOpacity + 0.16)
        };
    }

    function formatYearCompact(dateVal) {
        if (!dateVal) return '';
        const d = (global.HistoricalDate && typeof global.HistoricalDate.parseAny === 'function')
            ? global.HistoricalDate.parseAny(dateVal)
            : new Date(dateVal);
        if (!d || isNaN(d.getTime())) return '';

        if (global.HistoricalDate && typeof global.HistoricalDate.jsYearToHistorical === 'function') {
            const { year, isBC } = global.HistoricalDate.jsYearToHistorical(d.getFullYear());
            return isBC ? `${year}. п.н.е.` : `${year}.`;
        }
        return `${d.getFullYear()}.`;
    }

    function formatBorderYearSpan(v0, v1) {
        const y0 = formatYearCompact(v0);
        const y1 = formatYearCompact(v1);
        if (y0 && y1) return y0 === y1 ? y0 : `${y0} – ${y1}`;
        return y0 || y1 || '';
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function buildBorderPopupHtml(feature, tabela) {
        const props = (feature && feature.properties) || {};
        const t = String(tabela || (typeof global.tabela !== 'undefined' ? global.tabela : '6'));

        const rLabel = getOptionLabel(t, 0, props.r);
        const vLabel = getOptionLabel(t, 1, props.v);
        const pLabel = getOptionLabel(t, 2, props.p);
        const title = props.o ? String(props.o).trim() : [rLabel, vLabel].filter(Boolean).join(' ');
        const span = formatBorderYearSpan(props.v0, props.v1);
        const color = getBorderColor(feature, t);

        const metaParts = [rLabel, vLabel, pLabel].filter(Boolean);
        let html = `<div style="min-width: 170px; line-height: 1.35;">`;
        html += `<div style="display:flex; align-items:center; gap:6px; margin-bottom:3px;">`;
        html += `<a href="#" class="detalji" pointinfo="${escapeHtml(props.id)}" title="Детаљи и извори"><i class="bi bi-book"></i></a>`;
        html += `<span style="display:inline-block; width:10px; height:10px; border-radius:2px; background:${color}; flex-shrink:0;"></span>`;
        html += `<strong>${escapeHtml(title || 'Граница')}</strong>`;
        html += `</div>`;
        if (metaParts.length > 0) {
            html += `<div style="font-size:0.82rem; color:#555;">${escapeHtml(metaParts.join(' · '))}</div>`;
        }
        if (span) {
            html += `<div style="font-size:0.82rem; color:#333; margin-top:2px;"><i class="bi bi-clock"></i> ${escapeHtml(span)}</div>`;
        }
        html += `</div>`;
        return html;
    }

    function buildBorderTooltipText(feature, tabela) {
        const props = (feature && feature.properties) || {};
        const t = String(tabela || (typeof global.tabela !== 'undefined' ? global.tabela : '6'));
        const rLabel = getOptionLabel(t, 0, props.r);
        const vLabel = getOptionLabel(t, 1, props.v);
        const title = props.o ? String(props.o).trim() : [rLabel, vLabel].filter(Boolean).join(' ');
        const span = formatBorderYearSpan(props.v0, props.v1);
        return span ? `${title} (${span})` : title;
    }

    function attachBorderInteractions(feature, layer, tabela) {
        const geomType = feature && feature.geometry && feature.geometry.type;
        if (geomType !== 'Polygon' && geomType !== 'MultiPolygon') return false;

        const t = String(tabela || (typeof global.tabela !== 'undefined' ? global.tabela : '6'));
        layer.bindPopup(buildBorderPopupHtml(feature, t));

        const tooltipText = buildBorderTooltipText(feature, t);
        if (tooltipText && typeof layer.bindTooltip === 'function') {
            layer.bindTooltip(escapeHtml(tooltipText), {
                sticky: true,
                direction: 'top',
                opacity: 0.92
            });
        }

        function countSovereignsForVrsta(vrstaKey) {
            let count = 0;
            if (global.addedGeoJSON && typeof global.addedGeoJSON.eachLayer === 'function') {
                global.addedGeoJSON.eachLayer(function (l) {
                    const lf = l && l.feature;
                    if (!lf || !lf.properties) return;
                    const lVrsta = String(lf.properties.v !== undefined && lf.properties.v !== null ? lf.properties.v : '');
                    if (lVrsta === vrstaKey && getBorderStatusRank(lf, t) === 0) {
                        count++;
                    }
                });
            }
            return count;
        }

        layer.on('mouseover', function () {
            const rank = getBorderStatusRank(feature, t);
            const hoveredVrsta = String((feature.properties && feature.properties.v !== undefined && feature.properties.v !== null) ? feature.properties.v : '');
            const isOtherGroup = isOstaloVrsta(feature, t);
            const multiSovereign = !isOtherGroup && countSovereignsForVrsta(hoveredVrsta) > 1;

            if (rank === 0 && !isOtherGroup && !multiSovereign && global.addedGeoJSON && typeof global.addedGeoJSON.eachLayer === 'function') {
                // Single sovereign realm + its vassals: hovering sovereign highlights the whole realm
                global.addedGeoJSON.eachLayer(function (l) {
                    const lf = l && l.feature;
                    if (!lf || !lf.properties) return;
                    const lVrsta = String(lf.properties.v !== undefined && lf.properties.v !== null ? lf.properties.v : '');
                    const lRank = getBorderStatusRank(lf, t);
                    if (lVrsta === hoveredVrsta && lRank <= 1 && typeof l.setStyle === 'function') {
                        l.setStyle(getBorderHoverStyle(lf, t));
                    }
                });
            } else if (typeof layer.setStyle === 'function') {
                // Hovering an independent peer state (when multiple sovereign states share vrsta), vassal, subdivision, or "Остало" state highlights only that entity
                layer.setStyle(getBorderHoverStyle(feature, t));
            }
        });

        layer.on('mouseout', function () {
            const rank = getBorderStatusRank(feature, t);
            const hoveredVrsta = String((feature.properties && feature.properties.v !== undefined && feature.properties.v !== null) ? feature.properties.v : '');
            const isOtherGroup = isOstaloVrsta(feature, t);
            const multiSovereign = !isOtherGroup && countSovereignsForVrsta(hoveredVrsta) > 1;

            if (rank === 0 && !isOtherGroup && !multiSovereign && global.addedGeoJSON && typeof global.addedGeoJSON.eachLayer === 'function') {
                global.addedGeoJSON.eachLayer(function (l) {
                    const lf = l && l.feature;
                    if (!lf || !lf.properties) return;
                    const lVrsta = String(lf.properties.v !== undefined && lf.properties.v !== null ? lf.properties.v : '');
                    const lRank = getBorderStatusRank(lf, t);
                    if (lVrsta === hoveredVrsta && lRank <= 1 && typeof l.setStyle === 'function') {
                        l.setStyle(getBorderFeatureStyle(lf, t));
                    }
                });
            } else if (typeof layer.setStyle === 'function') {
                layer.setStyle(getBorderFeatureStyle(feature, t));
            }
        });

        return true;
    }

    /**
     * Ensure linear rings in a GeoJSON Polygon/MultiPolygon are properly closed (first === last).
     */
    function closeRing(ring) {
        if (!Array.isArray(ring) || ring.length < 3) return ring;
        const first = ring[0];
        const last = ring[ring.length - 1];
        if (!first || !last) return ring;
        if (first[0] !== last[0] || first[1] !== last[1]) {
            return ring.concat([[first[0], first[1]]]);
        }
        return ring;
    }

    function normalizePolygonGeometry(geometry) {
        if (!geometry || !Array.isArray(geometry.coordinates)) return geometry;
        if (geometry.type === 'Polygon') {
            return {
                type: 'Polygon',
                coordinates: geometry.coordinates.map(closeRing)
            };
        }
        if (geometry.type === 'MultiPolygon') {
            return {
                type: 'MultiPolygon',
                coordinates: geometry.coordinates.map(poly => poly.map(closeRing))
            };
        }
        return geometry;
    }

    /**
     * Subtract overlapping areas of existing polygons from a newly drawn polygon
     * using Turf.js (turf.difference), so adjacent states snap cleanly with zero overlap.
     *
     * By default clips against existing "самостална" polygons (statusRank === 0)
     * plus any already-drawn pending insert polygons in the same session.
     *
     * Returns:
     *   { geometry, clipped: boolean, empty: boolean, clippedAgainstCount: number }
     */
    function clipBorderOverlaps(newGeometry, existingFeatures, pendingGeometries, tabela) {
        const normalized = normalizePolygonGeometry(newGeometry);
        if (typeof global.turf === 'undefined' || typeof global.turf.difference !== 'function') {
            console.warn('Turf.js not loaded; skipping overlap clipping.');
            return { geometry: normalized, clipped: false, empty: false, clippedAgainstCount: 0 };
        }

        if (!normalized || (normalized.type !== 'Polygon' && normalized.type !== 'MultiPolygon')) {
            return { geometry: normalized, clipped: false, empty: false, clippedAgainstCount: 0 };
        }

        let currentFeature = { type: 'Feature', properties: {}, geometry: normalized };
        let clipped = false;
        let clippedAgainstCount = 0;

        const candidates = [];

        if (Array.isArray(existingFeatures)) {
            existingFeatures.forEach(f => {
                if (!f || !f.geometry) return;
                if (f.geometry.type !== 'Polygon' && f.geometry.type !== 'MultiPolygon') return;
                // Clip against sovereign ("самостална") and vassal ("вазална") polygons,
                // skipping subdivisions ("у саставу", rank 2) so inner provinces don't carve holes in neighbors
                if (getBorderStatusRank(f, tabela) <= 1) {
                    candidates.push({
                        type: 'Feature',
                        properties: {},
                        geometry: normalizePolygonGeometry(f.geometry)
                    });
                }
            });
        }

        if (Array.isArray(pendingGeometries)) {
            pendingGeometries.forEach(g => {
                if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) return;
                candidates.push({
                    type: 'Feature',
                    properties: {},
                    geometry: normalizePolygonGeometry(g)
                });
            });
        }

        for (let i = 0; i < candidates.length; i++) {
            const other = candidates[i];
            try {
                // Quick intersection check before running difference
                if (typeof global.turf.booleanIntersects === 'function' &&
                    !global.turf.booleanIntersects(currentFeature, other)) {
                    continue;
                }

                // Turf v6 signature: difference(poly1, poly2)
                // Turf v7 signature: difference(featureCollection([poly1, poly2]))
                let diff = null;
                try {
                    diff = global.turf.difference(currentFeature, other);
                } catch (e6) {
                    diff = global.turf.difference(global.turf.featureCollection([currentFeature, other]));
                }

                if (!diff || !diff.geometry) {
                    return { geometry: null, clipped: true, empty: true, clippedAgainstCount: clippedAgainstCount + 1 };
                }

                // Only mark as clipped if area actually decreased (or geometry changed)
                const beforeArea = typeof global.turf.area === 'function' ? global.turf.area(currentFeature) : null;
                const afterArea = typeof global.turf.area === 'function' ? global.turf.area(diff) : null;
                if (beforeArea === null || afterArea === null || afterArea < beforeArea - 1) {
                    currentFeature = diff;
                    clipped = true;
                    clippedAgainstCount++;
                }
            } catch (err) {
                console.warn('Overlap clipping skipped for one neighbor polygon:', err.message);
            }
        }

        return {
            geometry: currentFeature.geometry,
            clipped,
            empty: false,
            clippedAgainstCount
        };
    }

    let borderLegendControl = null;
    let borderOuterOutlineLayer = null;

    function clearBorderOuterOutlines(map) {
        if (borderOuterOutlineLayer && map) {
            try {
                if (map.hasLayer(borderOuterOutlineLayer)) {
                    map.removeLayer(borderOuterOutlineLayer);
                }
            } catch (e) { }
        }
        borderOuterOutlineLayer = null;
    }

    /**
     * Draw a single crisp, solid outer border around each sovereign polity group
     * (merging "самостална" + its touching "вазална" and "у саставу" polygons of the same vrsta via turf.union).
     * Non-interactive overlay so clicks/hover still hit the individual underlying polygons.
     */
    function renderBorderOuterOutlines(map, features, tabela) {
        clearBorderOuterOutlines(map);
        if (!map || !isBorderTheme(tabela) || !Array.isArray(features) || features.length === 0) {
            return;
        }
        if (typeof global.turf === 'undefined' || typeof global.turf.union !== 'function') {
            return;
        }

        const t = String(tabela);
        const byVrsta = new Map();
        const individualItems = [];
        features.forEach(f => {
            if (!f || !f.geometry) return;
            if (f.geometry.type !== 'Polygon' && f.geometry.type !== 'MultiPolygon') return;
            const statusRank = getBorderStatusRank(f, t);
            // Subdivisions ("у саставу", rank 2) sit inside their parent state and keep their own dotted border;
            // they must never be drawn as a solid outer outline.
            if (statusRank === 2) return;

            // Polities grouped under "Остало" are distinct independent states (e.g. Poland, Lithuania, Papal States, Naples),
            // so each sovereign state keeps its own solid outer boundary instead of being unioned together.
            // Vassals under "Остало" (rank 1, e.g. Duchy of Prussia) keep their dashed border without a solid overlay.
            if (isOstaloVrsta(f, t)) {
                if (statusRank === 0) {
                    individualItems.push({
                        color: getBorderColor(f, t),
                        feature: {
                            type: 'Feature',
                            properties: {},
                            geometry: normalizePolygonGeometry(f.geometry)
                        }
                    });
                }
                return;
            }
            const vKey = String((f.properties && f.properties.v !== undefined && f.properties.v !== null) ? f.properties.v : '');
            if (!byVrsta.has(vKey)) {
                byVrsta.set(vKey, {
                    color: getBorderColor(f, t),
                    items: [],
                    sovereignItems: [],
                    vassalItems: []
                });
            }
            const normalizedFeature = {
                type: 'Feature',
                properties: {},
                geometry: normalizePolygonGeometry(f.geometry)
            };
            const bucket = byVrsta.get(vKey);
            bucket.items.push(normalizedFeature);
            if (statusRank === 0) bucket.sovereignItems.push(normalizedFeature);
            else if (statusRank === 1) bucket.vassalItems.push(normalizedFeature);
        });

        const group = L.layerGroup();

        individualItems.forEach(({ color, feature }) => {
            L.geoJSON(feature, {
                interactive: false,
                style: {
                    color: color,
                    weight: 2.3,
                    opacity: 0.9,
                    fill: false,
                    dashArray: null
                }
            }).addTo(group);
        });

        byVrsta.forEach(({ color, items, sovereignItems, vassalItems }) => {
            if (items.length === 0) return;

            // When 2+ independent ("самостална") states share the same vrsta (e.g. Serbian Empire & Banate of Bosnia
            // in 1331–1355, or Serbian Despotate / Kingdom of Bosnia / Herzegovina / Skanderbeg in 1444–1459),
            // draw each sovereign state's own solid outer border — merged with any touching vassals of the same vrsta
            // so the shared border between a suzerain and its vassal (e.g. Serbia–Bulgaria) stays purely dashed!
            if (sovereignItems.length >= 2) {
                const usedVassals = new Set();
                sovereignItems.forEach((feat) => {
                    let mergedSov = feat;
                    vassalItems.forEach((vFeat, vIdx) => {
                        if (usedVassals.has(vIdx)) return;
                        try {
                            const touches = typeof global.turf.booleanIntersects === 'function'
                                ? global.turf.booleanIntersects(mergedSov, vFeat)
                                : false;
                            if (touches) {
                                const u = global.turf.union(mergedSov, vFeat);
                                if (u && u.geometry) {
                                    mergedSov = u;
                                    usedVassals.add(vIdx);
                                }
                            }
                        } catch (e) { }
                    });
                    L.geoJSON(mergedSov, {
                        interactive: false,
                        style: {
                            color: color,
                            weight: 2.6,
                            opacity: 0.95,
                            fill: false,
                            dashArray: null
                        }
                    }).addTo(group);
                });
                // Draw any remaining vassal that did not touch a sovereign polity
                vassalItems.forEach((vFeat, vIdx) => {
                    if (usedVassals.has(vIdx)) return;
                    L.geoJSON(vFeat, {
                        interactive: false,
                        style: {
                            color: color,
                            weight: 2.6,
                            opacity: 0.95,
                            fill: false,
                            dashArray: null
                        }
                    }).addTo(group);
                });
                return;
            }

            let merged = items[0];
            for (let i = 1; i < items.length; i++) {
                try {
                    const u = global.turf.union(merged, items[i]);
                    if (u && u.geometry) {
                        merged = u;
                    }
                } catch (e) {
                    // Fallback: draw individual item outline if union fails on self-touching geometry
                    L.geoJSON(items[i], {
                        interactive: false,
                        style: {
                            color: color,
                            weight: 2.8,
                            opacity: 0.95,
                            fill: false,
                            dashArray: null
                        }
                    }).addTo(group);
                }
            }

            L.geoJSON(merged, {
                interactive: false,
                style: {
                    color: color,
                    weight: 2.8,
                    opacity: 0.95,
                    fill: false,
                    dashArray: null
                }
            }).addTo(group);
        });

        group.addTo(map);
        borderOuterOutlineLayer = group;
    }

    function removeBorderLegend(map) {
        if (borderLegendControl && map) {
            try {
                map.removeControl(borderLegendControl);
            } catch (e) { }
        }
        borderLegendControl = null;
    }

    function updateBorderLegend(map, features, tabela) {
        if (!map || !isBorderTheme(tabela) || !Array.isArray(features) || features.length === 0) {
            removeBorderLegend(map);
            return;
        }

        const t = String(tabela);
        // Collect unique polities (vrsta) currently displayed
        const seenVrsta = new Map();
        features.forEach(f => {
            if (!f || !f.properties) return;
            const vCode = f.properties.v;
            if (vCode === undefined || vCode === null || vCode === '') return;
            const key = String(vCode);
            if (!seenVrsta.has(key)) {
                const label = getOptionLabel(t, 1, vCode) || key;
                const color = getBorderColor(f, t);
                seenVrsta.set(key, { label, color });
            }
        });

        let html = '<div style="font-size:0.78rem; line-height:1.45; color:#222;">';
        html += '<div style="font-weight:700; margin-bottom:4px; border-bottom:1px solid rgba(0,0,0,0.12); padding-bottom:2px;">Легенда граница</div>';
        html += '<div style="display:flex; align-items:center; gap:6px; margin-bottom:2px;">'
            + '<svg width="24" height="8"><line x1="0" y1="4" x2="24" y2="4" stroke="#444" stroke-width="2.8"/></svg>'
            + '<span>спољна граница државе</span></div>';
        html += '<div style="display:flex; align-items:center; gap:6px; margin-bottom:2px;">'
            + '<svg width="24" height="8"><line x1="0" y1="4" x2="24" y2="4" stroke="#444" stroke-width="1.8" stroke-dasharray="6,4"/></svg>'
            + '<span>вазална држава</span></div>';
        html += '<div style="display:flex; align-items:center; gap:6px; margin-bottom:4px;">'
            + '<svg width="24" height="8"><line x1="0" y1="4" x2="24" y2="4" stroke="#444" stroke-width="1.6" stroke-dasharray="2,3"/></svg>'
            + '<span>област у саставу</span></div>';

        if (seenVrsta.size > 0) {
            html += '<div style="border-top:1px solid rgba(0,0,0,0.12); padding-top:4px; margin-top:3px; display:flex; flex-direction:column; gap:2px;">';
            seenVrsta.forEach(({ label, color }) => {
                html += `<div style="display:flex; align-items:center; gap:6px;">`
                    + `<span style="display:inline-block; width:11px; height:11px; border-radius:2px; background:${color}; opacity:0.8; border:1px solid rgba(0,0,0,0.25); flex-shrink:0;"></span>`
                    + `<span>${escapeHtml(label)}</span></div>`;
            });
            html += '</div>';
        }
        html += '</div>';

        if (!borderLegendControl) {
            borderLegendControl = L.control({ position: 'bottomleft' });
            borderLegendControl.onAdd = function () {
                const div = L.DomUtil.create('div', 'border-legend-control');
                div.style.background = 'rgba(255, 255, 255, 0.92)';
                div.style.padding = '7px 10px';
                div.style.borderRadius = '6px';
                div.style.boxShadow = '0 1px 6px rgba(0,0,0,0.22)';
                div.style.maxWidth = '210px';
                div.style.pointerEvents = 'auto';
                L.DomEvent.disableClickPropagation(div);
                div.innerHTML = html;
                return div;
            };
            borderLegendControl.addTo(map);
        } else {
            const container = borderLegendControl.getContainer();
            if (container) {
                container.innerHTML = html;
            }
        }
    }

    global.isBorderTheme = isBorderTheme;
    global.getBorderColor = getBorderColor;
    global.getBorderStatusRank = getBorderStatusRank;
    global.getBorderFeatureStyle = getBorderFeatureStyle;
    global.getBorderHoverStyle = getBorderHoverStyle;
    global.formatBorderYearSpan = formatBorderYearSpan;
    global.attachBorderInteractions = attachBorderInteractions;
    global.normalizePolygonGeometry = normalizePolygonGeometry;
    global.clipBorderOverlaps = clipBorderOverlaps;
    global.updateBorderLegend = updateBorderLegend;
    global.removeBorderLegend = removeBorderLegend;
    global.renderBorderOuterOutlines = renderBorderOuterOutlines;
    global.clearBorderOuterOutlines = clearBorderOuterOutlines;
})(window);
