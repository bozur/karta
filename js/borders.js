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
            // "вазална"
            return {
                color: color,
                weight: 2.2,
                opacity: 0.92,
                dashArray: '8, 5',
                fillColor: color,
                fillOpacity: 0.14
            };
        }

        // "самостална" (sovereign state)
        return {
            color: color,
            weight: 2.5,
            opacity: 0.92,
            dashArray: null,
            fillColor: color,
            fillOpacity: 0.18
        };
    }

    function getBorderHoverStyle(feature, tabela) {
        const base = getBorderFeatureStyle(feature, tabela);
        return {
            color: base.color,
            weight: base.weight + 1.3,
            opacity: 1,
            dashArray: base.dashArray,
            fillColor: base.fillColor,
            fillOpacity: Math.min(0.36, base.fillOpacity + 0.16)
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

        layer.on('mouseover', function () {
            if (typeof layer.setStyle === 'function') {
                layer.setStyle(getBorderHoverStyle(feature, t));
            }
        });

        layer.on('mouseout', function () {
            if (typeof layer.setStyle === 'function') {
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

    global.isBorderTheme = isBorderTheme;
    global.getBorderColor = getBorderColor;
    global.getBorderStatusRank = getBorderStatusRank;
    global.getBorderFeatureStyle = getBorderFeatureStyle;
    global.getBorderHoverStyle = getBorderHoverStyle;
    global.formatBorderYearSpan = formatBorderYearSpan;
    global.attachBorderInteractions = attachBorderInteractions;
    global.normalizePolygonGeometry = normalizePolygonGeometry;
    global.clipBorderOverlaps = clipBorderOverlaps;
})(window);
