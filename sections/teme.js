// Teme (Themes) section functionality

// Global variable to store the last selected theme
if (typeof window.lastSelectedTeme === 'undefined') {
    window.lastSelectedTeme = "0";
}

// Global variables for insert functionality
if (typeof window.temeInsertRows === 'undefined') {
    window.temeInsertRows = [];
}
if (typeof window.temeSearchTimeSpan === 'undefined') {
    window.temeSearchTimeSpan = { od: null, do: null };
}
// Global variable for theme metadata
if (typeof window.temeMetadata === 'undefined') {
    window.temeMetadata = {};
}

// Global variable to cache theme options for popup/sidebar display
if (typeof window.themeOptionsCache === 'undefined') {
    window.themeOptionsCache = {};
}

// Global map of themes that require extra search criteria (> 5000 approved items)
if (typeof window.themeRequiresCriteria === 'undefined') {
    window.themeRequiresCriteria = {};
}

if (typeof window.temeSearchInFlight === 'undefined') {
    window.temeSearchInFlight = false;
}

if (typeof window.temeViewportState === 'undefined') {
    window.temeViewportState = {
        active: false,
        timerId: null,
        xhr: null,
        searchData: null,
        handler: null
    };
}

function canCurrentUserShowAll(temaId) {
    if (window.currentUserIsOwner) return true;
    const editorIds = Array.isArray(window.currentUserEditorTemaIds) ? window.currentUserEditorTemaIds : [];
    if (editorIds.length === 0) return false;
    const numericTema = Number(temaId);
    if (!numericTema || numericTema <= 0) {
        return true; // Show for editors before a specific theme is selected
    }
    return editorIds.includes(numericTema);
}

window.updatePrikaziSveVisibility = function () {
    const container = $('#teme_prikazi_sve_container');
    const checkbox = $('#teme_prikazi_sve_checkbox');
    if (container.length === 0) return;

    const selectedTema = $('#teme_izbor').val() || window.lastSelectedTeme || '0';
    if (canCurrentUserShowAll(selectedTema)) {
        container.show();
    } else {
        container.hide();
        checkbox.prop('checked', false);
    }
};

window.stopTemeViewportRefresh = function () {
    const st = window.temeViewportState;
    if (!st) return;
    if (st.timerId) {
        clearTimeout(st.timerId);
        st.timerId = null;
    }
    if (st.xhr && typeof st.xhr.abort === 'function') {
        try { st.xhr.abort(); } catch (e) { }
        st.xhr = null;
    }
    if (st.handler && typeof karta !== 'undefined' && karta) {
        karta.off('moveend', st.handler);
        st.handler = null;
    }
    st.active = false;
    st.searchData = null;
};

function updateTemeResultsCount(data) {
    const countEl = $('#teme_results_count');
    if (!data) {
        countEl.hide().text('');
        return;
    }
    const koristiBroj = isThemeKoristiBroj(window.tabela || window.lastSelectedTeme, data);
    const fmt = (n) => Number(n || 0).toLocaleString('sr-RS');

    if (data.mode === 'clusters') {
        const bboxCount = Number(data.bboxCount ?? data.totalCount ?? 0);
        const totalCount = Number(data.totalCount ?? bboxCount);
        if (koristiBroj && typeof data.totalWeight === 'number') {
            const bboxWeight = Number(data.bboxWeight ?? data.totalWeight ?? 0);
            if (bboxCount < totalCount) {
                countEl.text(`у погледу: ${fmt(bboxCount)} (${fmt(bboxWeight)}) / ${fmt(totalCount)} (${fmt(data.totalWeight)})`).show();
            } else {
                countEl.text(`уноса: ${fmt(totalCount)} (укупно: ${fmt(data.totalWeight)})`).show();
            }
            return;
        }
        if (bboxCount < totalCount) {
            countEl.text(`у погледу: ${bboxCount} (кластери) / ${totalCount}`).show();
        } else {
            countEl.text(`укупно: ${totalCount} (кластери)`).show();
        }
        return;
    }
    if (!Array.isArray(data.features)) {
        countEl.hide().text('');
        return;
    }
    const count = data.features.length;
    if (koristiBroj) {
        const bboxWeight = typeof data.bboxWeight === 'number'
            ? data.bboxWeight
            : data.features.reduce((acc, f) => acc + (parseInt(f && f.properties ? f.properties.b : 1, 10) || 1), 0);
        const totalWeight = typeof data.totalWeight === 'number' ? data.totalWeight : bboxWeight;
        if (data.viewportMode && typeof data.totalCount === 'number') {
            countEl.text(`у погледу: ${fmt(count)} (${fmt(bboxWeight)}) / ${fmt(data.totalCount)} (${fmt(totalWeight)})`).show();
            return;
        }
        const suffix = data.truncated ? '+' : '';
        countEl.text(`приказано: ${fmt(count)}${suffix} (укупно: ${fmt(bboxWeight)})`).show();
        return;
    }
    if (data.viewportMode && typeof data.totalCount === 'number') {
        countEl.text(`у погледу: ${count} / ${data.totalCount}`).show();
        return;
    }
    const suffix = data.truncated ? '+' : '';
    countEl.text(`приказано: ${count}${suffix}`).show();
}

function clearTemeMapLayersOnly() {
    if (typeof window.addedGeoJSON !== 'undefined' && window.addedGeoJSON) {
        karta.removeLayer(window.addedGeoJSON);
        window.addedGeoJSON = null;
    }
    if (typeof window.temeClusterLayer !== 'undefined' && window.temeClusterLayer) {
        karta.removeLayer(window.temeClusterLayer);
        window.temeClusterLayer = null;
    }
    if (typeof window.temeServerClusterLayer !== 'undefined' && window.temeServerClusterLayer) {
        karta.removeLayer(window.temeServerClusterLayer);
        window.temeServerClusterLayer = null;
    }
    if (typeof window.removeBorderLegend === 'function' && typeof karta !== 'undefined' && karta) {
        window.removeBorderLegend(karta);
    }
    if (typeof window.clearBorderOuterOutlines === 'function' && typeof karta !== 'undefined' && karta) {
        window.clearBorderOuterOutlines(karta);
    }
    window.currentVisibleBorderFeatures = null;
}

function createServerClusterIcon(count) {
    let sizeClass = 'marker-cluster-small';
    if (count >= 100) {
        sizeClass = 'marker-cluster-large';
    } else if (count >= 10) {
        sizeClass = 'marker-cluster-medium';
    }
    const label = typeof window.formatCompactBroj === 'function' ? window.formatCompactBroj(count) : String(count);
    const exact = Number(count || 0).toLocaleString('sr-RS');
    return L.divIcon({
        html: `<div title="${exact}"><span>${label}</span></div>`,
        className: `marker-cluster ${sizeClass}`,
        iconSize: L.point(40, 40)
    });
}

function isThemeKoristiBroj(temaId, responseData) {
    if (responseData && typeof responseData.koristiBroj === 'boolean') {
        return responseData.koristiBroj;
    }
    return Boolean(window.temeMetadata && window.temeMetadata[temaId] && window.temeMetadata[temaId].koristi_broj);
}

function renderTemeSearchResponse(data, searchData, options) {
    const opts = options || {};
    clearTemeMapLayersOnly();
    updateTemeResultsCount(data);

    if (data && data.truncated) {
        $('#teme_alert_area').text('Приказан је максимални број ставки. Сузите критеријуме за потпуни приказ.').show();
    } else if (data && data.mode === 'clusters') {
        $('#teme_alert_area').hide().text('');
    }

    if (data && data.mode === 'clusters') {
        const clusterLayer = L.layerGroup();
        const clusters = Array.isArray(data.clusters) ? data.clusters : [];

        clusters.forEach(c => {
            if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return;
            const marker = L.marker([c.lat, c.lng], {
                icon: createServerClusterIcon(c.count)
            });
            marker.on('click', function () {
                const currentZoom = karta.getZoom();
                const targetMaxZoom = Math.min(currentZoom + 3, 18);
                const hasSpread = Number.isFinite(c.south) && Number.isFinite(c.north) &&
                    Number.isFinite(c.west) && Number.isFinite(c.east) &&
                    (Math.abs(c.north - c.south) > 0.0005 || Math.abs(c.east - c.west) > 0.0005);
                if (hasSpread) {
                    karta.fitBounds([[c.south, c.west], [c.north, c.east]], {
                        padding: [40, 40],
                        maxZoom: targetMaxZoom
                    });
                } else {
                    karta.setView([c.lat, c.lng], targetMaxZoom);
                }
            });
            clusterLayer.addLayer(marker);
        });

        clusterLayer.addTo(karta);
        window.temeServerClusterLayer = clusterLayer;
        window.addedGeoJSON = clusterLayer;

        if (opts.fitToBounds && data.bounds &&
            Number.isFinite(data.bounds.south) && Number.isFinite(data.bounds.north) &&
            Number.isFinite(data.bounds.west) && Number.isFinite(data.bounds.east)) {
            try {
                const b = L.latLngBounds(
                    [data.bounds.south, data.bounds.west],
                    [data.bounds.north, data.bounds.east]
                );
                if (b.isValid()) {
                    karta.fitBounds(b, { padding: [20, 20] });
                }
            } catch (err) {
                console.log('Could not fit cluster bounds:', err);
            }
        }
        return;
    }

    // Standard GeoJSON features mode
    const groupingEnabled = $('#gr_cluster_checkbox').is(':checked');
    const koristiBroj = isThemeKoristiBroj(searchData.tabela, data);
    const isBorder = typeof window.isBorderTheme === 'function' && window.isBorderTheme(searchData.tabela);
    const sortedData = sortGeoJSONFeatures(data, searchData.tabela);
    const borderStyleFn = isBorder ? function (feature) {
        return window.getBorderFeatureStyle(feature, searchData.tabela);
    } : undefined;

    if (groupingEnabled && !isBorder) {
        const clusterOptions = koristiBroj ? {
            iconCreateFunction: function (cluster) {
                let total = 0;
                cluster.getAllChildMarkers().forEach(m => {
                    const b = m && m.feature && m.feature.properties ? (parseInt(m.feature.properties.b, 10) || 1) : 1;
                    total += b;
                });
                return createServerClusterIcon(total);
            }
        } : {};
        window.temeClusterLayer = L.markerClusterGroup(clusterOptions);

        const geoJsonLayer = L.geoJSON(sortedData, {
            pointToLayer: function (feature, latlng) {
                const bVal = koristiBroj ? (feature.properties.b || 1) : 1;
                return L.marker(latlng, {
                    icon: typeof window.createIcon === 'function'
                        ? window.createIcon(feature.properties.r, searchData.tabela, bVal)
                        : new L.Icon.Default(),
                    zIndexOffset: bVal > 1 ? Math.min(900, Math.round(Math.log10(bVal) * 140)) : 0
                });
            },
            onEachFeature: typeof window.onEachFeature === 'function' ? window.onEachFeature : function () { }
        });

        window.temeClusterLayer.addLayer(geoJsonLayer);
        karta.addLayer(window.temeClusterLayer);
        window.addedGeoJSON = window.temeClusterLayer;
    } else if (isBorder) {
        // For border theme: never stack different centuries on top of each other.
        // Fit bounds to overall search results, then immediately display a single clean time snapshot + timeline scrubber.
        window.addedGeoJSON = L.geoJSON(null, {
            style: borderStyleFn,
            pointToLayer: function (feature, latlng) {
                const bVal = koristiBroj ? (feature.properties.b || 1) : 1;
                return L.marker(latlng, {
                    icon: typeof window.createIcon === 'function'
                        ? window.createIcon(feature.properties.r, searchData.tabela, bVal)
                        : new L.Icon.Default(),
                    zIndexOffset: bVal > 1 ? Math.min(900, Math.round(Math.log10(bVal) * 140)) : 0
                });
            },
            onEachFeature: typeof window.onEachFeature === 'function' ? window.onEachFeature : function () { }
        }).addTo(karta);

        if (opts.fitToBounds && sortedData && Array.isArray(sortedData.features) && sortedData.features.length > 0) {
            try {
                const tempLayer = L.geoJSON(sortedData);
                const bounds = tempLayer.getBounds();
                if (bounds && bounds.isValid()) {
                    karta.fitBounds(bounds);
                }
            } catch (err) {
                console.log('Could not fit border bounds:', err);
            }
        }

        if (typeof initBorderTimelinePreview === 'function') {
            initBorderTimelinePreview(sortedData, searchData);
        } else {
            window.addedGeoJSON.addData(sortedData);
            window.currentVisibleBorderFeatures = sortedData.features || [];
            if (typeof window.renderBorderOuterOutlines === 'function') {
                window.renderBorderOuterOutlines(karta, sortedData.features || [], searchData.tabela);
            }
            if (typeof window.updateBorderLegend === 'function') {
                window.updateBorderLegend(karta, sortedData.features || [], searchData.tabela);
            }
        }
        return;
    } else {
        window.addedGeoJSON = L.geoJSON(sortedData, {
            style: borderStyleFn,
            pointToLayer: function (feature, latlng) {
                const bVal = koristiBroj ? (feature.properties.b || 1) : 1;
                return L.marker(latlng, {
                    icon: typeof window.createIcon === 'function'
                        ? window.createIcon(feature.properties.r, searchData.tabela, bVal)
                        : new L.Icon.Default(),
                    zIndexOffset: bVal > 1 ? Math.min(900, Math.round(Math.log10(bVal) * 140)) : 0
                });
            },
            onEachFeature: typeof window.onEachFeature === 'function' ? window.onEachFeature : function () { }
        }).addTo(karta);
    }

    if (opts.fitToBounds && window.addedGeoJSON && !$.isEmptyObject(window.addedGeoJSON)) {
        try {
            const bounds = window.addedGeoJSON.getBounds();
            if (bounds.isValid()) {
                karta.fitBounds(bounds);
            }
        } catch (err) {
            console.log("Could not fit bounds (empty or invalid):", err);
        }
    }
}

function startTemeViewportRefresh(baseSearchData) {
    window.stopTemeViewportRefresh();
    const st = window.temeViewportState;
    st.active = true;
    st.searchData = Object.assign({}, baseSearchData, { showAll: false });

    const fetchViewport = function () {
        if (!st.active || !st.searchData) return;
        if (window.playbackState && window.playbackState.isRunning) return;
        if (typeof karta === 'undefined' || !karta) return;

        if (st.xhr && typeof st.xhr.abort === 'function') {
            try { st.xhr.abort(); } catch (e) { }
            st.xhr = null;
        }

        const b = karta.getBounds();
        const reqData = Object.assign({}, st.searchData, {
            bbox: JSON.stringify({
                south: b.getSouth(),
                west: b.getWest(),
                north: b.getNorth(),
                east: b.getEast()
            }),
            zoom: karta.getZoom()
        });

        const spinner = $('#form_trazi_cekanje');
        spinner.css('visibility', 'visible');

        st.xhr = $.ajax({
            url: 'api/search',
            type: 'post',
            dataType: 'json',
            data: reqData,
            success: function (data) {
                st.xhr = null;
                spinner.css('visibility', 'hidden');
                if (!st.active) return;

                if (typeof window.temeState === 'undefined') window.temeState = {};
                window.temeState.searchResults = data;
                renderTemeSearchResponse(data, st.searchData, { fitToBounds: false });

                if (typeof calculatePlaybackRange === 'function') {
                    calculatePlaybackRange();
                }
            },
            error: function (xhr, status) {
                st.xhr = null;
                spinner.css('visibility', 'hidden');
                if (status === 'abort') return;
                console.warn('Viewport refresh failed:', status);
            }
        });
    };

    st.handler = function () {
        if (!st.active) return;
        if (window.playbackState && window.playbackState.isRunning) return;
        if (st.timerId) clearTimeout(st.timerId);
        st.timerId = setTimeout(fetchViewport, 350);
    };

    karta.on('moveend', st.handler);
}

if (typeof window.playbackState === 'undefined') {
    window.playbackState = {
        intervalId: null,
        isRunning: false,
        allMarkers: null,
        currentStep: 0,
        totalSteps: 100,
        stepSizeDays: 0,
        minDate: null,
        maxDate: null
    };
}

// Serbian Cyrillic locale for Flatpickr
if (typeof window.SerbianCyrillic === 'undefined') {
    window.SerbianCyrillic = {
        weekdays: {
            shorthand: ["Нед", "Пон", "Уто", "Сре", "Чет", "Пет", "Суб"],
            longhand: ["Недеља", "Понедељак", "Уторак", "Среда", "Четвртак", "Петак", "Субота"]
        },
        months: {
            shorthand: ["Јан", "Феб", "Мар", "Апр", "Мај", "Јун", "Јул", "Авг", "Сеп", "Окт", "Нов", "Дец"],
            longhand: ["Јануар", "Фебруар", "Март", "Април", "Мај", "Јун", "Јул", "Август", "Септембар", "Октобар", "Новембар", "Децембар"]
        },
        firstDayOfWeek: 1,
        weekAbbreviation: "Нед.",
        rangeSeparator: " до ",
        time_24hr: true
    };
}

// Compute approximate planar area of a linear ring using the shoelace formula
function getRingArea(ring) {
    if (!Array.isArray(ring) || ring.length < 3) return 0;
    let sum = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const p1 = ring[j];
        const p2 = ring[i];
        if (!p1 || !p2) continue;
        sum += (p1[0] * p2[1]) - (p2[0] * p1[1]);
    }
    return Math.abs(sum) * 0.5;
}

// Compute area of a Polygon or MultiPolygon (outer rings minus holes)
function getPolygonArea(geometry) {
    if (!geometry || !Array.isArray(geometry.coordinates)) return 0;
    if (geometry.type === 'Polygon') {
        const rings = geometry.coordinates;
        if (!rings.length) return 0;
        let area = getRingArea(rings[0]);
        for (let i = 1; i < rings.length; i++) {
            area -= getRingArea(rings[i]);
        }
        return Math.max(0, area);
    }
    if (geometry.type === 'MultiPolygon') {
        let total = 0;
        for (let p = 0; p < geometry.coordinates.length; p++) {
            const rings = geometry.coordinates[p];
            if (!Array.isArray(rings) || !rings.length) continue;
            let area = getRingArea(rings[0]);
            for (let i = 1; i < rings.length; i++) {
                area -= getRingArea(rings[i]);
            }
            total += Math.max(0, area);
        }
        return total;
    }
    return 0;
}

// Sort GeoJSON features: Polygons first (for border theme: sovereign bottom -> vassal -> inside top,
// then largest to smallest so smaller polygons render on top), then Lines, then Points (top)
function sortGeoJSONFeatures(data, tabelaId) {
    if (!data || !data.features || !Array.isArray(data.features)) return data;

    const order = {
        'Polygon': 1,
        'MultiPolygon': 1,
        'LineString': 2,
        'MultiLineString': 2,
        'Point': 3,
        'MultiPoint': 3
    };

    const activeTabela = tabelaId || window.tabela || window.lastSelectedTeme;
    const isBorder = typeof window.isBorderTheme === 'function' && window.isBorderTheme(activeTabela);

    // Precompute polygon areas once so the sort comparator stays O(1)
    const polygonAreas = new Map();
    for (let i = 0; i < data.features.length; i++) {
        const feature = data.features[i];
        const geom = feature && feature.geometry;
        if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
            polygonAreas.set(feature, getPolygonArea(geom));
        }
    }

    data.features.sort((a, b) => {
        const typeA = a.geometry ? a.geometry.type : '';
        const typeB = b.geometry ? b.geometry.type : '';
        const orderDiff = (order[typeA] || 0) - (order[typeB] || 0);
        if (orderDiff !== 0) return orderDiff;

        if (order[typeA] === 1) {
            if (isBorder && typeof window.getBorderStatusRank === 'function') {
                const rankDiff = window.getBorderStatusRank(a, activeTabela) - window.getBorderStatusRank(b, activeTabela);
                if (rankDiff !== 0) return rankDiff;
            }
            return (polygonAreas.get(b) || 0) - (polygonAreas.get(a) || 0);
        }
        return 0;
    });

    return data;
}

// Function to load teme content based on selected theme
function loadTemeContent(valueSelected, isRestoring = false) {
    // Check if there are pending inserts
    if (!isRestoring && window.temeInsertRows.length > 0) {
        $('#teme_alert_area').text("Нова претрага нија могућа док постоје приједлози за унос у дијелу 'ново'").show();
        setTimeout(function () { $('#teme_alert_area').fadeOut(); }, 3000);
        // Revert dropdown selection to previous valid theme
        if (window.lastSelectedTeme) {
            $('#teme_izbor').val(window.lastSelectedTeme);
        }
        return false;
    }

    // Store the selected value globally
    window.lastSelectedTeme = valueSelected;

    if (valueSelected == "0") {
        // Hide drawing tool and clear content
        $('#teme_alat_container').hide();
        $('#teme_avoid_overlap_container').hide();
        $('#teme_alat_checkbox').prop('checked', false);
        if (typeof karta !== 'undefined' && typeof drawnItems !== 'undefined' && typeof drawnControl !== 'undefined') {
            if (karta.hasLayer(drawnItems)) {
                karta.removeLayer(drawnItems);
            }
            if (karta._controlContainer.querySelector('.leaflet-draw')) {
                karta.removeControl(drawnControl);
            }
        }
        clearInsertRows();
        $('#teme_dogadjaji_podaci').collapse('hide');
        $('#teme_dogadjaji_results').hide();
        $('#teme_objasnjenje_content').text("тема није изабрана");
        $('#teme_alert_area').hide().text('');
        updateTemeResultsCount(null);

        // Clear dropdown options

        // Clear dropdown options
        $('#razred').find('option:not(:first)').remove();
        $('#vrsta').find('option:not(:first)').remove();
        $('#podvrsta').find('option:not(:first)').remove();
    } else {
        // Update explanation immediately when user selects a theme
        if (window.temeMetadata && window.temeMetadata[valueSelected] && window.temeMetadata[valueSelected].opis) {
            $('#teme_objasnjenje_content').text(window.temeMetadata[valueSelected].opis);
        } else {
            $('#teme_objasnjenje_content').text("нема појашњења за изабрану тему");
        }

        // Fetch options from API
        return fetch(`/api/v2/theme-options/${valueSelected}`)
            .then(response => {
                if (!response.ok) {
                    throw new Error('Failed to fetch theme options');
                }
                return response.json();
            })
            .then(data => {
                const options = data.options;
                if (data.colors) {
                    if (typeof window.themeOptionColorsCache === 'undefined') {
                        window.themeOptionColorsCache = {};
                    }
                    window.themeOptionColorsCache[String(valueSelected)] = data.colors;
                }

                // Clear existing options
                $('#razred').find('option:not(:first)').remove();
                $('#vrsta').find('option:not(:first)').remove();
                $('#podvrsta').find('option:not(:first)').remove();

                // Restore previous state if available
                if (window.temeState && window.temeState.searchData && window.temeState.searchData.tabela === valueSelected) {
                    // Restore dropdowns if we are restoring state (optional enhancement)
                }

                // Populate razred dropdown
                options.razred.forEach((value, index) => {
                    if (value) {
                        $('#razred').append(`<option value="${index}">${value}</option>`);
                    }
                });

                // Populate vrsta dropdown
                options.vrsta.forEach((value, index) => {
                    if (value) {
                        $('#vrsta').append(`<option value="${index}">${value}</option>`);
                    }
                });

                // Populate podvrsta dropdown
                options.podvrsta.forEach((value, index) => {
                    if (value) {
                        $('#podvrsta').append(`<option value="${index}">${value}</option>`);
                    }
                });




                console.log('Theme options loaded from API:', options);

                // Cache the options for use in karta.js (popups/sidebar)
                // Structure matches the old 'table' array: [razred, vrsta, podvrsta]
                window.themeOptionsCache[valueSelected] = [
                    options.razred,   // index 0
                    options.vrsta,    // index 1
                    options.podvrsta  // index 2
                ];

                // Track whether this theme requires razred or vrsta before searching
                window.themeRequiresCriteria[valueSelected] = Boolean(data.requiresCriteria);
            })
            .catch(error => {
                console.error('Error loading theme options from API:', error);
            });
    }
    return Promise.resolve(); // Default return
}

// Function to load themes from database into dropdown
function loadThemesDropdown() {
    fetch('/api/v2/themes', { cache: 'no-store' })
        .then(response => response.json())
        .then(data => {
            const themes = data.themes || [];
            const select = $('#teme_izbor');

            // Remove all options except the first one
            select.find('option:not(:first)').remove();

            // Add themes from database
            themes.forEach(theme => {
                const id = theme.id || theme.ID;
                const naziv = theme.naziv || theme.NAZIV;
                const opis = theme.opis || theme.OPIS || "";
                const zakljucano = theme.zakljucano === 1 || theme.zakljucano === true;
                const vaznost = Math.max(0, Math.min(2, parseInt(theme.vaznost, 10) || 0));
                const aktuelnost = Math.max(0, Math.min(2, parseInt(theme.aktuelnost, 10) || 0));

                if (id && naziv) {
                    const prefix = zakljucano ? '🔒 ' : '';
                    const badges = [];
                    if (aktuelnost > 0) badges.push('🔥'.repeat(aktuelnost));
                    if (vaznost > 0) badges.push('🙏'.repeat(vaznost));
                    const suffix = badges.length ? ' ' + badges.join(' ') : '';
                    const label = `${prefix}${naziv}${suffix}`;

                    select.append($('<option></option>').val(id).text(label));
                    // Store metadata
                    window.temeMetadata[id] = { naziv: naziv, opis: opis, zakljucano: zakljucano, vaznost: vaznost, aktuelnost: aktuelnost, koristi_broj: Boolean(theme.koristi_broj) };
                }
            });

            // Restore previously selected theme if it exists
            if (window.lastSelectedTeme && window.lastSelectedTeme != "0") {
                select.val(window.lastSelectedTeme);
                if (window.temeMetadata[window.lastSelectedTeme] && window.temeMetadata[window.lastSelectedTeme].opis) {
                    $('#teme_objasnjenje_content').text(window.temeMetadata[window.lastSelectedTeme].opis);
                } else {
                    $('#teme_objasnjenje_content').text("нема појашњења за изабрану тему");
                }
            }
        })
        .catch(error => {
            console.error('Error loading themes:', error);
        });
}

// Function to handle search form submission
function handleTemeSearch(e) {
    if (e) e.preventDefault();

    if (window.temeSearchInFlight) {
        return;
    }

    // Validate that a theme is selected
    if (!window.lastSelectedTeme || window.lastSelectedTeme === "0") {
        $('#teme_alert_area').text('Тема није изабрана').show();
        return;
    }

    // Check if there are pending inserts
    if (window.temeInsertRows.length > 0) {
        $('#teme_alert_area').text("Нова претрага нија могућа док постоје приједлози за унос у дијелу 'ново'").show();
        setTimeout(function () { $('#teme_alert_area').fadeOut(); }, 3000);
        return;
    }

    // Set global tabela variable
    if (typeof window.tabela === 'undefined') {
        window.tabela = null;
    }
    window.tabela = window.lastSelectedTeme;

    const showAllEnabled = $('#teme_prikazi_sve_container').is(':visible') && $('#teme_prikazi_sve_checkbox').is(':checked');

    const searchData = {
        tabela: window.lastSelectedTeme,
        razred: $('#razred').val(),
        vrsta: $('#vrsta').val(),
        podvrsta: $('#podvrsta').val(),
        prostorno: $('#prostorno').val(),
        vremenski: $('#vremenski').val(),
        izvor: $('#izvor').val(),
        opis: $('#opis').val(),
        od: $('#od').val(),
        do: $('#do').val(),
        showAll: showAllEnabled
    };

    if (searchData.od && searchData.do) {
        const cmp = window.HistoricalDate
            ? window.HistoricalDate.compare(searchData.do, searchData.od)
            : (new Date(searchData.do) - new Date(searchData.od));
        if (cmp !== null && cmp < 0) {
            $('#do').css('border-color', 'red');
            $('#teme_alert_area').text('Вријеме краја мора бити послије почетка!').show();
            return;
        }
    }

    // Store time span for validation
    window.temeSearchTimeSpan = {
        od: $('#od').val(),
        do: $('#do').val()
    };

    window.temeSearchInFlight = true;
    const submitBtn = $('#form_trazi_btn');
    submitBtn.prop('disabled', true);
    updateTemeResultsCount(null);

    const spinner = $('#form_trazi_cekanje');
    spinner.css('visibility', 'visible');

    // Clear alert area
    // Clear alert area
    $('#teme_alert_area').hide().text('');

    // Stop playback if running first (prevents it from restoring old markers later)
    if (window.playbackState && window.playbackState.isRunning) {
        if (typeof stopPlayback === 'function') {
            stopPlayback();
        } else {
            if (window.playbackState.intervalId) clearInterval(window.playbackState.intervalId);
            window.playbackState.isRunning = false;
            $('#playback_start_btn').removeClass('bi-stop-btn-fill').addClass('bi-play-btn-fill');
        }
    }

    // Clear search results state to prevent any async restoration
    if (typeof window.temeState !== 'undefined') {
        window.temeState.searchResults = null;
        window.temeState.dogadjajiResults = null;
    }

    // Clear any playback alerts
    $('#playback_alert_row').hide();
    $('#playback_alert_msg').text('');

    // Close the left sidebar if opened (Requirement)
    if (typeof window.sidebarControl !== 'undefined') {
        window.sidebarControl.hide();
    }

    // Stop any previous viewport auto-refresh before starting a new search
    window.stopTemeViewportRefresh();

    // Clear all existing map objects (Requirement 1)
    clearTemeMapLayersOnly();
    if (typeof window.submittedObjectsLayer !== 'undefined' && window.submittedObjectsLayer) {
        karta.removeLayer(window.submittedObjectsLayer);
        window.submittedObjectsLayer = null;
    }
    if (typeof window.currentDogadjajiMarker !== 'undefined' && window.currentDogadjajiMarker) {
        karta.removeLayer(window.currentDogadjajiMarker);
        window.currentDogadjajiMarker = null;
    }
    if (typeof window.clearDogadjajiSearchMarkers === 'function') {
        window.clearDogadjajiSearchMarkers();
    } else if (typeof window.dogadjajiClusterLayer !== 'undefined' && window.dogadjajiClusterLayer) {
        karta.removeLayer(window.dogadjajiClusterLayer);
        window.dogadjajiClusterLayer = null;
    }
    if (typeof closeDogadjajLayer === 'function') {
        closeDogadjajLayer();
    }
    if (typeof drawnItems !== 'undefined') {
        drawnItems.clearLayers();
    }
    if (typeof window.dogadjajiApprovalMarkers !== 'undefined' && window.dogadjajiApprovalMarkers) {
        window.dogadjajiApprovalMarkers.forEach(m => karta.removeLayer(m));
        window.dogadjajiApprovalMarkers = [];
    }
    if (typeof window.stavkeApprovalMarkers !== 'undefined' && window.stavkeApprovalMarkers) {
        window.stavkeApprovalMarkers.forEach(m => karta.removeLayer(m));
        window.stavkeApprovalMarkers = [];
    }

    // Update Clarification Section
    if (window.temeMetadata && window.temeMetadata[window.lastSelectedTeme] && window.temeMetadata[window.lastSelectedTeme].opis) {
        $('#teme_objasnjenje_content').text(window.temeMetadata[window.lastSelectedTeme].opis);
    } else {
        $('#teme_objasnjenje_content').text("тема није изабрана");
    }

    // Perform actual search via API
    $.ajax({
        url: 'api/search',
        type: 'post',
        dataType: 'json',
        data: searchData,
        success: function (data) {
            window.temeSearchInFlight = false;
            submitBtn.prop('disabled', false);
            spinner.css('visibility', 'hidden');

            // Save state
            if (typeof window.temeState === 'undefined') window.temeState = {};
            window.temeState.searchData = searchData;
            window.temeState.searchResults = data;
            window.temeState.timeSpan = window.temeSearchTimeSpan;

            // Remove submitted objects layer from previous sessions (redundant but kept for safety)
            if (typeof window.submittedObjectsLayer !== 'undefined' && window.submittedObjectsLayer) {
                karta.removeLayer(window.submittedObjectsLayer);
                window.submittedObjectsLayer = null;
            }

            renderTemeSearchResponse(data, searchData, { fitToBounds: true });

            // Enable debounced viewport auto-refresh when result set exceeds 1,500 items (and showAll is off)
            if (data && data.viewportMode && !data.showAll) {
                startTemeViewportRefresh(searchData);
            } else {
                window.stopTemeViewportRefresh();
            }

            // Show the алат checkbox after successful search
            $('#teme_alat_container').show();
            if (typeof window.isBorderTheme === 'function' && window.isBorderTheme(searchData.tabela)) {
                $('#teme_avoid_overlap_container').show();
            } else {
                $('#teme_avoid_overlap_container').hide();
            }

            // Novo section should only expand if alat is checked (Requirement changed)
            if ($('#teme_alat_checkbox').is(':checked')) {
                $('#teme_novo_podaci').collapse('show');
            }

            // Search for događaji regardless of time span
            const od = $('#od').val();
            const doDate = $('#do').val();
            searchDogadjajiForTeme(od, doDate);

            // Update playback date range if playback section exists
            if (typeof calculatePlaybackRange === 'function') {
                calculatePlaybackRange();
            }
        },
        error: function (xhr) {
            window.temeSearchInFlight = false;
            submitBtn.prop('disabled', false);
            spinner.css('visibility', 'hidden');
            updateTemeResultsCount(null);
            let errorMsg = 'Грешка при претрази';
            if (xhr.responseJSON && xhr.responseJSON.error) {
                errorMsg = xhr.responseJSON.error;
            } else if (xhr.responseText) {
                // Try parsing raw response if JSON mapping failed
                try {
                    const resp = JSON.parse(xhr.responseText);
                    if (resp.error) errorMsg = resp.error;
                } catch (e) { }
            }
            $('#teme_alert_area').text(errorMsg).show();
        }
    });
}

// Function to search for događaji that overlap with the time span
function searchDogadjajiForTeme(od, doDate) {
    const searchData = {
        pocetak: od,
        kraj: doDate
    };

    fetch('/api/dogadjaji/search', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(searchData)
    })
        .then(response => {
            if (!response.ok) {
                console.log('Događaji search not available');
                return null;
            }
            return response.json();
        })
        .then(data => {
            if (data && data.success && data.results && data.results.length > 0) {
                // Save results to state
                if (typeof window.temeState === 'undefined') window.temeState = {};
                window.temeState.dogadjajiResults = data.results;

                displayDogadjajiResults(data.results);
            } else {
                if (typeof window.temeState !== 'undefined') window.temeState.dogadjajiResults = null;
                $('#teme_dogadjaji_results').hide();
            }
        })
        .catch(error => {
            console.log('Događaji search error (non-critical):', error);
            $('#teme_dogadjaji_results').hide();
        });
}

// Function to display događaji results
function displayDogadjajiResults(results) {
    const resultsBody = $('#teme_dogadjaji_results_body');
    const resultsContainer = $('#teme_dogadjaji_results');

    resultsBody.empty();

    if (results.length === 0) {
        resultsBody.append(`
            <tr>
                <td colspan="3" style="padding: 10px; text-align: center; color: #666;">
                    Нема резултата.
                </td>
            </tr>
        `);
    } else {
        results.forEach(result => {
            const hasCoordinates = result.koordinate && result.koordinate.trim() !== '';
            const locationIcon = hasCoordinates ? '<i class="bi bi-geo-alt-fill"></i>' : '';

            resultsBody.append(`
                <tr style="cursor: pointer;" onclick="viewDogadjajFromTeme(${result.id})">
                    <td style="padding: 5px 8px 5px 5px; width: 1%; white-space: nowrap; vertical-align: top;">${result.id}</td>
                    <td style="padding: 5px; vertical-align: top;">${result.opis || ''}</td>
                    <td style="padding: 5px; width: 1%; white-space: nowrap; text-align: center; vertical-align: top;">${locationIcon}</td>
                </tr>
            `);
        });
    }

    resultsContainer.show();
    if (typeof window.updateDogadjajiClearButtons === 'function') {
        window.updateDogadjajiClearButtons();
    }
}

if (typeof window.updateDogadjajiClearButtons !== 'function') {
    window.updateDogadjajiClearButtons = function () {
        const hasMapEvents = Boolean(
            (window.dogadjajiClusterLayer && typeof karta !== 'undefined' && karta.hasLayer(window.dogadjajiClusterLayer)) ||
            (window.currentDogadjajiMarker && typeof karta !== 'undefined' && karta.hasLayer(window.currentDogadjajiMarker))
        );
        $('#dogadjaji_clear_map_btn, #teme_clear_dogadjaji_btn').toggle(hasMapEvents);
    };
}

if (typeof window.hideAllDogadjajiOnMap !== 'function') {
    window.hideAllDogadjajiOnMap = function () {
        if (typeof window.clearDogadjajiSearchMarkers === 'function') {
            window.clearDogadjajiSearchMarkers();
        } else if (window.dogadjajiClusterLayer && typeof karta !== 'undefined') {
            karta.removeLayer(window.dogadjajiClusterLayer);
            window.dogadjajiClusterLayer = null;
        }
        if (typeof window.closeDogadjajLayer === 'function') {
            window.closeDogadjajLayer();
        } else if (window.currentDogadjajiMarker && typeof karta !== 'undefined') {
            karta.removeLayer(window.currentDogadjajiMarker);
            window.currentDogadjajiMarker = null;
        }
        window.updateDogadjajiClearButtons();
    };
}

// Function to view događaj from teme tab
function viewDogadjajFromTeme(id) {
    if (typeof viewDogadjaj === 'function') {
        viewDogadjaj(id);
    } else {
        // Load dogadjaji.js if it's not loaded
        console.log('dogadjaji.js not loaded, loading dynamically...');
        $.getScript('sections/dogadjaji.js')
            .done(function () {
                console.log('dogadjaji.js loaded');
                // We also need to ensure initDogadjajLayer is called since it sets up the resize handles
                if (typeof initDogadjajLayer === 'function') {
                    initDogadjajLayer();
                }
                if (typeof viewDogadjaj === 'function') {
                    viewDogadjaj(id);
                }
            })
            .fail(function () {
                console.error('Failed to load dogadjaji.js');
                alert('Грешка при учитавању детаља догађаја.');
            });
    }
}

// Initialize drawing tool checkbox functionality
function initializeDrawingToolCheckbox() {
    console.log('Initializing teme drawing tool checkbox...');

    // Check if we have search results (Requirement: Drawing only allowed after search)
    const hasResults = (window.temeState && window.temeState.searchResults);

    if (hasResults) {
        // Show container if we have results
        $('#teme_alat_container').show();
        const activeTemaForAlat = (window.temeState && window.temeState.searchData && window.temeState.searchData.tabela) || window.lastSelectedTeme;
        if (typeof window.isBorderTheme === 'function' && window.isBorderTheme(activeTemaForAlat)) {
            $('#teme_avoid_overlap_container').show();
        } else {
            $('#teme_avoid_overlap_container').hide();
        }

        // Synchronize checkbox state with current drawing control state
        const isDrawingControlVisible = (typeof karta !== 'undefined' && karta._controlContainer && karta._controlContainer.querySelector('.leaflet-draw') !== null);
        $('#teme_alat_checkbox').prop('checked', isDrawingControlVisible);
        console.log('Teme drawing control visible on init (with results):', isDrawingControlVisible);

        // If control is visible, ensure section is expanded
        if (isDrawingControlVisible) {
            $('#teme_novo_podaci').collapse('show');
        }
    } else {
        // NO RESULTS: User should NOT be able to draw (Requirement)
        console.log('No search results in Teme tab - removing drawing tool if active');

        // Hide container
        $('#teme_alat_container').hide();
        $('#teme_avoid_overlap_container').hide();

        // Uncheck
        $('#teme_alat_checkbox').prop('checked', false);

        // DEACTIVATE TOOL (Removes from map if it was active from another tab)
        if (typeof karta !== 'undefined' && karta._controlContainer && karta._controlContainer.querySelector('.leaflet-draw')) {
            if (typeof drawnControl !== 'undefined') {
                karta.removeControl(drawnControl);
            }
        }

        // Ensure novo section is collapsed
        $('#teme_novo_podaci').collapse('hide');
    }

    // Handle checkbox toggle
    $('#teme_alat_checkbox').off('change').on('change', function () {
        const isChecked = $(this).is(':checked');
        console.log('Teme drawing tool checkbox changed:', isChecked);

        // Update state
        if (typeof window.temeState === 'undefined') window.temeState = {};
        window.temeState.alatVisible = isChecked;

        if (isChecked) {
            // Enable drawing control
            if (!karta.hasLayer(drawnItems)) {
                drawnItems.addTo(karta);
            }
            if (!karta._controlContainer.querySelector('.leaflet-draw')) {
                drawnControl.addTo(karta);
            }
            $('#teme_novo_podaci').collapse('show');
            console.log('Drawing control enabled from teme');
        } else {
            // Disable drawing control
            if (karta._controlContainer.querySelector('.leaflet-draw')) {
                karta.removeControl(drawnControl);
            }
            $('#teme_novo_podaci').collapse('hide');
            console.log('Drawing control disabled from teme');
        }
    });

    // Listen for draw:created events
    karta.off('draw:created.teme').on('draw:created.teme', function (e) {
        console.log('Teme draw created event received');

        let layer = e.layer;
        const layerType = e.layerType;

        // Check zoom level - must be at least 13 for point themes, or 4 for border polygons
        const activeTemaId = (window.temeState && window.temeState.searchData && window.temeState.searchData.tabela) || window.tabela || window.lastSelectedTeme;
        const isBorder = typeof window.isBorderTheme === 'function' && window.isBorderTheme(activeTemaId);
        const currentZoom = karta.getZoom();
        const minZoom = isBorder ? 4 : 13;

        if (currentZoom < minZoom) {
            // Show error in the novo alert area
            $('#teme_novo_alert_area').text('Приближите карту ради тачности уноса!').show();
            console.log('Zoom level too low for teme:', currentZoom, '< minimum:', minZoom);

            // Remove the temporary layer from the map
            if (typeof drawnItems !== 'undefined') {
                drawnItems.removeLayer(layer);
            }
            karta.removeLayer(layer);
            return;
        }

        // Clear any previous error messages
        $('#teme_novo_alert_area').hide().text('');

        // Get geometry in GeoJSON format
        let geometry = null;
        if (layerType === 'marker') {
            const latLng = layer.getLatLng();
            geometry = {
                type: 'Point',
                coordinates: [latLng.lng, latLng.lat]
            };
        } else if (layerType === 'polyline') {
            const latLngs = layer.getLatLngs();
            geometry = {
                type: 'LineString',
                coordinates: latLngs.map(ll => [ll.lng, ll.lat])
            };
        } else if (layerType === 'polygon') {
            const latLngs = layer.getLatLngs()[0];
            const ring = latLngs.map(ll => [ll.lng, ll.lat]);
            geometry = {
                type: 'Polygon',
                coordinates: [ring]
            };
            if (typeof window.normalizePolygonGeometry === 'function') {
                geometry = window.normalizePolygonGeometry(geometry);
            }

            // Border theme: optional automatic overlap clipping against currently visible borders (same time slice!)
            if (isBorder && $('#teme_avoid_overlap_checkbox').is(':checked') && typeof window.clipBorderOverlaps === 'function') {
                const existingFeatures = Array.isArray(window.currentVisibleBorderFeatures)
                    ? window.currentVisibleBorderFeatures
                    : ((window.temeState && window.temeState.searchResults && Array.isArray(window.temeState.searchResults.features))
                        ? window.temeState.searchResults.features
                        : []);
                const pendingGeoms = Array.isArray(window.temeInsertRows)
                    ? window.temeInsertRows.map(r => r.geometry).filter(Boolean)
                    : [];

                const clipRes = window.clipBorderOverlaps(geometry, existingFeatures, pendingGeoms, activeTemaId);
                if (clipRes.empty) {
                    $('#teme_novo_alert_area')
                        .text('Нацртани полигон се у потпуности преклапа са постојећом границом (искључите „избјегни преклапање“ ако уносите област у саставу).')
                        .show();
                    if (typeof drawnItems !== 'undefined') {
                        drawnItems.removeLayer(layer);
                    }
                    karta.removeLayer(layer);
                    return;
                }
                if (clipRes.clipped && clipRes.geometry) {
                    geometry = clipRes.geometry;
                    try {
                        const stripClosing = (ring) => {
                            if (!Array.isArray(ring) || ring.length < 2) return ring;
                            const first = ring[0];
                            const last = ring[ring.length - 1];
                            if (first && last && first[0] === last[0] && first[1] === last[1]) {
                                return ring.slice(0, -1);
                            }
                            return ring;
                        };
                        let leafletCoords;
                        if (geometry.type === 'MultiPolygon') {
                            leafletCoords = geometry.coordinates.map(poly =>
                                poly.map(ring => stripClosing(ring).map(pt => [pt[1], pt[0]]))
                            );
                        } else {
                            leafletCoords = geometry.coordinates.map(ring =>
                                stripClosing(ring).map(pt => [pt[1], pt[0]])
                            );
                        }
                        // Create a fresh L.polygon so Leaflet.Draw's Edit.Poly handler initializes cleanly
                        const freshLayer = L.polygon(leafletCoords, Object.assign({}, layer.options));
                        if (karta.hasLayer(layer)) {
                            karta.removeLayer(layer);
                        }
                        layer = freshLayer;
                    } catch (clipErr) {
                        console.warn('Could not rebuild Leaflet layer with clipped geometry:', clipErr);
                    }
                    $('#teme_novo_alert_area')
                        .css('color', '#2e7d32')
                        .text(`Граница је аутоматски приљубљена без преклапања (усклађено са ${clipRes.clippedAgainstCount} сусједних граница).`)
                        .show();
                    setTimeout(function () {
                        $('#teme_novo_alert_area').fadeOut(function () {
                            $(this).css('color', 'orange').text('');
                        });
                    }, 4000);
                }
            }
        }

        // Create new insert row (Data only)
        addNewInsertRow(geometry, layerType, layer);

        // Add layer to drawnItems so it stays visible
        if (typeof drawnItems !== 'undefined') {
            drawnItems.addLayer(layer);
        }

        // Bind popup to layer
        bindPopupToLayer(layer, window.temeInsertRows.length - 1);
    });
}

// Function to add new insert row data and trigger render
function addNewInsertRow(geometry, layerType, layer) {
    const rowIndex = window.temeInsertRows.length;

    // Store the row data with layer reference
    window.temeInsertRows.push({
        geometry: geometry,
        geometryType: layerType,
        layer: layer,
        data: {}
    });

    // Render the new row
    renderInsertRow(rowIndex);
}

// Function to render a specific insert row
function renderInsertRow(rowIndex) {
    // Get current dropdown values from search form or use cached logic if needed
    const razredOptions = $('#razred').html();
    const vrstaOptions = $('#vrsta').html();
    const podvrstaOptions = $('#podvrsta').html();
    const koristiBroj = isThemeKoristiBroj(window.tabela || window.lastSelectedTeme);

    // Create the row HTML
    const rowHtml = `
        <div class="teme_insert_row" data-row-index="${rowIndex}">
            <input type="text" class="form-control" placeholder="опис" data-field="opis" style="min-width: 150px;">
            ${koristiBroj ? '<input type="number" min="1" step="1" class="form-control" placeholder="број" data-field="broj" value="1" style="min-width: 85px; max-width: 95px;">' : ''}
            <select class="form-control" data-field="razred" style="min-width: 120px;">
                ${razredOptions}
            </select>
            <select class="form-control" data-field="vrsta" style="min-width: 120px;">
                ${vrstaOptions}
            </select>
            <select class="form-control" data-field="podvrsta" style="min-width: 120px;">
                ${podvrstaOptions}
            </select>
            <select class="form-control" data-field="prostorno" style="min-width: 120px;">
                <option value="">просторно</option>
                <option value="одређено">одређено</option>
                <option value="неодређено">неодређено</option>
            </select>
            <select class="form-control" data-field="vremenski" style="min-width: 120px;">
                <option value="">временски</option>
                <option value="одређено">одређено</option>
                <option value="неодређено">неодређено</option>
            </select>
            <input type="text" class="form-control flatpickr-input" data-field="pocetak" style="min-width: 180px;" placeholder="почетак">
            <input type="text" class="form-control flatpickr-input" data-field="kraj" style="min-width: 180px;" placeholder="крај">
            <input type="text" class="form-control" placeholder="извор" data-field="izvor" style="min-width: 120px;">
            <select class="form-control" data-field="zapis" style="min-width: 100px;">
                <option value="">запис</option>
            </select>
            <button type="button" class="btn btn-sm btn-danger" onclick="removeInsertRow(${rowIndex})">×</button>
        </div>
    `;

    $('#teme_insert_rows_container').append(rowHtml);

    // Initialize Flatpickr (with BC/AD era support) for the new row
    if (typeof window.initHistoricalFlatpickr === 'function') {
        const rowSelector = `.teme_insert_row[data-row-index="${rowIndex}"]`;
        window.initHistoricalFlatpickr(
            `${rowSelector} input[data-field="pocetak"], ${rowSelector} input[data-field="kraj"]`,
            {
                locale: SerbianCyrillic,
                strict: true,
                validateOnBlur: true
            }
        );
    }

    // Populate zapis dropdown
    populateZapisDropdown(rowIndex, window.tabela || window.lastSelectedTeme);

    // Add highlighting and state management on focus
    const newRow = $(`.teme_insert_row[data-row-index="${rowIndex}"]`);

    newRow.find('input, select').on('focus', function () {
        const rowData = window.temeInsertRows[rowIndex];
        if (rowData && rowData.geometry) {
            highlightMapObject(rowData.geometry);

            // Open popup for this row, closing others
            if (rowData.layer) {
                rowData.layer.openPopup();
            }
        }
        // Highlight row style
        $('.teme_insert_row').removeClass('table-active'); // table-active is bootstrap gray bg
        $(this).closest('.teme_insert_row').addClass('table-active');
    });

    // Sync changes to data object
    newRow.find('input, select').on('change', function () {
        const field = $(this).data('field');
        const val = $(this).val();
        if (window.temeInsertRows[rowIndex]) {
            window.temeInsertRows[rowIndex].data[field] = val;

            // Update popup if exists
            const layer = window.temeInsertRows[rowIndex].layer;
            if (layer && layer.getPopup() && layer.getPopup().isOpen()) {
                updatePopupContent(layer, rowIndex);
            }
        }
    });

    // Show the предложи row if there are insert rows
    if (window.temeInsertRows.length > 0) {
        $('#teme_predlozi_row').show();
    }

    // Show the novo section if collapsed
    $('#teme_novo_podaci').collapse('show');
}

// Function to bind popup and sync logic
function bindPopupToLayer(layer, rowIndex) {
    if (!layer) return;

    // Get options for dropdowns
    const razredOptions = $('#razred').html();
    const vrstaOptions = $('#vrsta').html();
    const podvrstaOptions = $('#podvrsta').html();
    const koristiBroj = isThemeKoristiBroj(window.tabela || window.lastSelectedTeme);

    // Try to get Zapis options from the sidebar row if available
    const zapisOptions = $(`.teme_insert_row[data-row-index="${rowIndex}"] select[data-field="zapis"]`).html() || '<option value="">запис</option>';

    // Create popup content
    const popupContent = document.createElement('div');
    popupContent.className = 'teme-popup-form';
    popupContent.style.margin = '-5px';

    popupContent.innerHTML = `
        <div style="min-width: 260px; line-height: normal !important; font-size: 13px;">
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                <input type="text" class="form-control form-control-sm popup-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="opis" placeholder="опис">
            </div>
            ${koristiBroj ? `<div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                <input type="number" min="1" step="1" class="form-control form-control-sm popup-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="broj" placeholder="број" value="1">
            </div>` : ''}
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                <select class="form-control form-control-sm popup-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="razred">${razredOptions}</select>
            </div>
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                 <select class="form-control form-control-sm popup-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="vrsta">${vrstaOptions}</select>
            </div>
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                 <select class="form-control form-control-sm popup-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="podvrsta">${podvrstaOptions}</select>
            </div>
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                 <select class="form-control form-control-sm popup-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="prostorno">
                    <option value="">просторно</option>
                    <option value="одређено">одређено</option>
                    <option value="неодређено">неодређено</option>
                 </select>
            </div>
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                 <select class="form-control form-control-sm popup-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="vremenski">
                    <option value="">временски</option>
                    <option value="одређено">одређено</option>
                    <option value="неодређено">неодређено</option>
                 </select>
            </div>
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                <input type="text" class="form-control form-control-sm popup-input flatpickr-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="pocetak" placeholder="почетак">
            </div>
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                <input type="text" class="form-control form-control-sm popup-input flatpickr-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="kraj" placeholder="крај">
            </div>
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                 <input type="text" class="form-control form-control-sm popup-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="izvor" placeholder="извор">
            </div>
            <div class="form-group mb-1" style="margin-bottom: 4px !important; line-height: 1 !important;">
                 <select class="form-control form-control-sm popup-input" style="height: 30px !important; font-size: 13px !important; padding: 2px 5px !important; line-height: normal !important; box-sizing: border-box !important;" data-field="zapis">${zapisOptions}</select>
            </div>
            <div class="form-group mb-0" style="margin-bottom: 0px !important; line-height: 1 !important;">
                 <button class="btn btn-sm btn-light w-100 border py-0" style="height: 30px !important; line-height: 1.5 !important;" onclick="$('.teme_insert_row[data-row-index=${rowIndex}]').get(0).scrollIntoView({behavior: 'smooth', block: 'center'}); $('.teme_insert_row[data-row-index=${rowIndex}]').find('input').first().focus();">Иди на ред</button>
            </div>
        </div>
    `;

    // Bind events to popup inputs to sync back to row
    $(popupContent).find('.popup-input').on('change keyup', function () {
        const field = $(this).data('field');
        const val = $(this).val();

        // Update data
        if (window.temeInsertRows[rowIndex]) {
            window.temeInsertRows[rowIndex].data[field] = val;
        }

        // Update row input
        $(`.teme_insert_row[data-row-index="${rowIndex}"] [data-field="${field}"]`).val(val);
    });

    layer.bindPopup(popupContent);

    // On popup open, sync values from data
    layer.on('popupopen', function () {
        // Initialize Flatpickr (with BC/AD era support) for popup inputs
        if (typeof window.initHistoricalFlatpickr === 'function') {
            window.initHistoricalFlatpickr(
                $(popupContent).find('.popup-input[data-field="pocetak"], .popup-input[data-field="kraj"]'),
                {
                    locale: SerbianCyrillic,
                    strict: true,
                    validateOnBlur: true
                }
            );
        }
        if (window.temeInsertRows[rowIndex]) {
            const data = window.temeInsertRows[rowIndex].data;
            $(popupContent).find('.popup-input').each(function () {
                const field = $(this).data('field');
                if (data[field]) $(this).val(data[field]);
                else if (field === 'broj') $(this).val('1');
                else $(this).val('');
            });

            // Also highlight row
            $('.teme_insert_row').removeClass('table-active');
            $(`.teme_insert_row[data-row-index="${rowIndex}"]`).addClass('table-active');

            highlightMapObject(window.temeInsertRows[rowIndex].geometry);
        }
    });
}

function updatePopupContent(layer, rowIndex) {
    if (layer.getPopup() && layer.getPopup().isOpen()) {
        const content = layer.getPopup().getContent();
        // content is the DOM element we passed
        const data = window.temeInsertRows[rowIndex].data;
        $(content).find('.popup-input').each(function () {
            const field = $(this).data('field');
            if (data[field]) $(this).val(data[field]);
        });
    }
}

// Function to populate zapis dropdown based on theme
function populateZapisDropdown(rowIndex, themeTable) {
    // Fetch zapisi from API
    $.ajax({
        url: '/api/zapisi/search',
        type: 'POST',
        data: JSON.stringify({ tema_id: themeTable }),
        contentType: 'application/json',
        success: function (response) {
            const select = $(`.teme_insert_row[data-row-index="${rowIndex}"] select[data-field="zapis"]`);

            select.empty();
            select.append('<option value="">запис</option>');

            if (response && response.results && response.results.length > 0) {
                response.results.forEach(zapis => {
                    select.append(`<option value="${zapis.id}">${zapis.naslov || zapis.opis || zapis.id}</option>`);
                });

                // Restore selected value if exists in data (handling async race condition)
                if (window.temeInsertRows[rowIndex] &&
                    window.temeInsertRows[rowIndex].data &&
                    window.temeInsertRows[rowIndex].data.zapis) {
                    select.val(window.temeInsertRows[rowIndex].data.zapis);
                }
            } else {
                // Strict filtering: if no results or not relevant, show nothing or "nema zapisa"
                // User requested strictly showing relevant options.
                select.append('<option value="0">нема записа</option>');
            }

            // Sync options to popup if it exists
            const rowData2 = window.temeInsertRows[rowIndex];
            if (rowData2 && rowData2.layer && rowData2.layer.getPopup()) {
                const popupContent = rowData2.layer.getPopup().getContent();
                // If content is string, we can't easily update. But we passed a DOM element in bindPopupToLayer?
                if (typeof popupContent === 'object') { // DOM element
                    const popupSelect = $(popupContent).find('select[data-field="zapis"]');
                    if (popupSelect.length > 0) {
                        // Copy options from sidebar select
                        popupSelect.html(select.html());
                        // Sync value
                        popupSelect.val(select.val());
                    }
                }
            }
        },
        error: function () {
            console.log('Error loading zapisi options');
            select.append('<option value="0">грешка</option>');
        }
    });
}


// Function to highlight map object
function highlightMapObject(geometry) {
    // Remove existing highlight if any
    if (window.temeHighlightLayer) {
        karta.removeLayer(window.temeHighlightLayer);
    }

    // Create highlight layer (yellow glow)
    if (geometry.type === 'Point') {
        window.temeHighlightLayer = L.circleMarker([geometry.coordinates[1], geometry.coordinates[0]], {
            radius: 15,
            color: '#ffcc00',
            fillColor: '#ffcc00',
            fillOpacity: 0.5,
            weight: 2
        }).addTo(karta);
    } else {
        window.temeHighlightLayer = L.geoJSON(geometry, {
            style: {
                color: '#ffcc00',
                weight: 8,
                opacity: 0.5
            }
        }).addTo(karta);
    }

    // Auto remove after 2 seconds
    setTimeout(() => {
        if (window.temeHighlightLayer) {
            karta.removeLayer(window.temeHighlightLayer);
            window.temeHighlightLayer = null;
        }
    }, 2000);
}

// Function to remove an insert row
function removeInsertRow(rowIndex) {
    try {
        // Remove from map
        const rowToRemove = window.temeInsertRows[rowIndex];
        if (rowToRemove && rowToRemove.layer) {
            try {
                // Ensure popup is closed
                karta.closePopup();

                if (typeof drawnItems !== 'undefined') drawnItems.removeLayer(rowToRemove.layer);
                if (typeof karta !== 'undefined') karta.removeLayer(rowToRemove.layer);
            } catch (e) {
                console.warn('Error removing layer from map:', e);
            }
            rowToRemove.layer = null;
        }

        // Remove from array
        window.temeInsertRows.splice(rowIndex, 1);

        // Re-render
        $('#teme_insert_rows_container').empty();

        // Safely re-render remaining rows
        window.temeInsertRows.forEach((row, index) => {
            try {
                // Re-render HTML with new index
                renderInsertRow(index);

                // Restore data into inputs
                const newRow = $(`.teme_insert_row[data-row-index="${index}"]`);
                if (row.data) {
                    Object.keys(row.data).forEach(key => {
                        newRow.find(`[data-field="${key}"]`).val(row.data[key]);
                    });
                }

                // Re-bind popup with new index
                if (row.layer) {
                    try {
                        row.layer.unbindPopup();
                        bindPopupToLayer(row.layer, index);
                    } catch (e) {
                        console.error('Error rebinding popup for row ' + index, e);
                    }
                }
            } catch (err) {
                console.error('Error re-rendering row ' + index, err);
            }
        });

        // Hide предложи row if no rows left
        if (window.temeInsertRows.length === 0) {
            $('#teme_predlozi_row').hide();
        }
    } catch (error) {
        console.error('Critical error in removeInsertRow:', error);
    }
}

// Function to clear all insert rows
function clearInsertRows() {
    window.temeInsertRows = [];
    $('#teme_insert_rows_container').empty();
    $('#teme_predlozi_row').hide();
    $('#teme_alert_area').hide().text('');

    // Clear drawn items from map
    if (typeof drawnItems !== 'undefined') {
        drawnItems.clearLayers();
    }
}





// Function to validate a single insert row
function validateInsertRow(rowIndex) {
    const row = window.temeInsertRows[rowIndex];
    const rowElement = $(`.teme_insert_row[data-row-index="${rowIndex}"]`);
    const data = row.data;
    let isValid = true;
    let errorMsg = null; // Store only the FIRST error message

    // Reset styles
    rowElement.find('input, select').css('border', '');

    // 1. Validate Opis (Required, max 255) - First visually
    if (!data.opis || data.opis.trim() === "") {
        rowElement.find('input[data-field="opis"]').css('border', '1px solid red');
        isValid = false;
        if (!errorMsg) errorMsg = "Унесите опис.";
    } else if (data.opis.length > 255) {
        rowElement.find('input[data-field="opis"]').css('border', '1px solid red');
        isValid = false;
        if (!errorMsg) errorMsg = "Опис је предугачак (макс 255).";
    }

    // 2. Validate Razred (Required)
    if (!data.razred || data.razred === "") {
        rowElement.find('select[data-field="razred"]').css('border', '1px solid red');
        isValid = false;
        if (!errorMsg) errorMsg = "Изаберите разред.";
    }

    // 3. Validate Vrsta (Required if options exist)
    const vrstaSelect = rowElement.find('select[data-field="vrsta"]');
    if (vrstaSelect.find('option').length > 1 && (!data.vrsta || data.vrsta === "")) {
        vrstaSelect.css('border', '1px solid red');
        isValid = false;
        if (!errorMsg) errorMsg = "Изаберите врсту.";
    }

    // 4. Validate Podvrsta (Required if options exist)
    const podvrstaSelect = rowElement.find('select[data-field="podvrsta"]');
    if (podvrstaSelect.find('option').length > 1 && (!data.podvrsta || data.podvrsta === "")) {
        podvrstaSelect.css('border', '1px solid red');
        isValid = false;
        if (!errorMsg) errorMsg = "Изаберите подврсту.";
    }

    // 5. Validate Pocetak (Required)
    if (!data.pocetak || data.pocetak === "") {
        rowElement.find('input[data-field="pocetak"]').css('border', '1px solid red');
        isValid = false;
        if (!errorMsg) errorMsg = "Унесите вријеме почетка.";
    }

    // Helper to parse historical date ("YYYY-MM-DD HH:mm [п.н.е.]" or ISO)
    const parseDate = (dateStr) => {
        if (!dateStr) return null;
        if (window.HistoricalDate) {
            return window.HistoricalDate.parseAny(dateStr);
        }
        let d = new Date(dateStr);
        if (!isNaN(d.getTime())) return d;
        const parts = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})\s(\d{2}):(\d{2})$/);
        if (parts) {
            return new Date(parts[1], parts[2] - 1, parts[3], parts[4], parts[5]);
        }
        return null;
    };

    // 6. Validate Time Window
    // Ensure we have search parameters to validate against
    if (window.temeSearchTimeSpan && window.temeSearchTimeSpan.od && window.temeSearchTimeSpan.do) {
        const searchOd = parseDate(window.temeSearchTimeSpan.od);
        const searchDo = parseDate(window.temeSearchTimeSpan.do);

        let timeError = false;

        if (searchOd && searchDo) {
            if (data.pocetak) {
                const pocetak = parseDate(data.pocetak);
                // Check for valid date
                if (pocetak) {
                    if (pocetak < searchOd || pocetak > searchDo) {
                        rowElement.find('input[data-field="pocetak"]').css('border', '1px solid red');
                        isValid = false;
                        timeError = true;
                    }
                }
            }

            if (data.kraj) {
                const kraj = parseDate(data.kraj);
                if (kraj) {
                    if (kraj < searchOd || kraj > searchDo) {
                        rowElement.find('input[data-field="kraj"]').css('border', '1px solid red');
                        isValid = false;
                        timeError = true;
                    }
                }
            }

            if (timeError && !errorMsg) {
                errorMsg = "Временски распон мора бити унутар изабраног у претрази!";
            }
        }
    }

    // 7. Validate kraj >= pocetak
    if (data.pocetak && data.kraj) {
        const pocetak = parseDate(data.pocetak);
        const kraj = parseDate(data.kraj);
        if (pocetak && kraj && kraj < pocetak) {
            rowElement.find('input[data-field="kraj"]').css('border', '1px solid red');
            isValid = false;
            if (!errorMsg) errorMsg = "Вријеме краја мора бити послије почетка!";
        }
    }

    return { isValid, errorMsg: errorMsg || "" };
}

// Function to handle предложи button click
function handlePredloziSubmit() {
    console.log('Предложи clicked');

    // Clear previous alerts
    $('#teme_novo_alert_area').hide().text('');

    // Check if theme is locked (owner and editors for this theme can still insert)
    const currentThemeId = window.tabela || window.lastSelectedTeme;
    if (currentThemeId && window.temeMetadata[currentThemeId] && window.temeMetadata[currentThemeId].zakljucano &&
        !canCurrentUserShowAll(currentThemeId)) {
        $('#teme_novo_alert_area').text("Тема је тренутно закључана!").show();
        return;
    }

    if (!window.temeInsertRows || window.temeInsertRows.length === 0) {
        return;
    }

    let allValid = true;
    let firstError = null;

    // Validate all rows
    for (let i = 0; i < window.temeInsertRows.length; i++) {
        const result = validateInsertRow(i);
        if (!result.isValid) {
            allValid = false;
            if (!firstError) firstError = result.errorMsg;
        }
    }

    if (!allValid) {
        $('#teme_novo_alert_area').text(firstError || "Попуните недостајуће вредности").show();
        return;
    }

    // Prepare data for submission
    const rowsToSubmit = window.temeInsertRows.map(row => {
        // Prepare WKT or GeoJSON geometry for backend to handle
        // We send the GeoJSON geometry object directly
        return {
            geometry: row.geometry,
            ...row.data
        };
    });

    // Disable button
    $('#teme_predlozi_button').prop('disabled', true).text('Слање...');

    // Post to API
    $.ajax({
        url: '/api/teme/insert',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({
            temaId: window.tabela || window.lastSelectedTeme,
            rows: rowsToSubmit
        }),
        success: function (response) {
            // Success handling

            // 1. Show success message
            const message = response.message || 'Подаци су послати';
            $('#teme_novo_alert_area').css('color', 'green').text(message).show();

            // Close any open popup globally
            karta.closePopup();

            // Initialize global submitted objects layer if not exists
            if (typeof window.submittedObjectsLayer === 'undefined' || !window.submittedObjectsLayer) {
                window.submittedObjectsLayer = L.featureGroup().addTo(karta);
            }

            // 2. Update map objects visual style (grey, non-interactive)
            window.temeInsertRows.forEach(row => {
                if (row.layer) {
                    // Update style based on layer type
                    if (row.geometryType === 'marker' && row.layer instanceof L.Marker) {
                        const latLng = row.layer.getLatLng();
                        // Remove original from map/drawnItems
                        karta.removeLayer(row.layer);
                        if (typeof drawnItems !== 'undefined') drawnItems.removeLayer(row.layer);

                        // Create grey persistent marker
                        const greyMarker = L.circleMarker(latLng, {
                            radius: 8,
                            fillColor: 'grey',
                            color: 'grey',
                            weight: 1,
                            opacity: 1,
                            fillOpacity: 0.8
                        }); // .addTo(window.submittedObjectsLayer); added below

                        window.submittedObjectsLayer.addLayer(greyMarker);

                    } else {
                        // Polyline / Polygon
                        if (row.layer.setStyle) {
                            row.layer.setStyle({ color: 'grey', fillColor: 'grey' });
                        }

                        // Remove from map/drawnItems
                        karta.removeLayer(row.layer);
                        if (typeof drawnItems !== 'undefined') drawnItems.removeLayer(row.layer);

                        // Add clone or same layer to persistent group
                        window.submittedObjectsLayer.addLayer(row.layer);
                    }
                }
            });

            // 3. Clear insert rows data
            window.temeInsertRows = [];
            $('#teme_insert_rows_container').empty();
            $('#teme_predlozi_button').hide(); // Hide the button instead of row to keep success msg

            // 4. Fade out success message and restore UI state
            setTimeout(() => {
                $('#teme_novo_alert_area').fadeOut(function () {
                    $(this).css('color', 'orange').text('');
                    $('#teme_predlozi_row').hide();
                    $('#teme_predlozi_button').show().prop('disabled', false).text('предложи');
                });
            }, 3000);

        },
        error: function (err) {
            console.error('Error submitting data:', err);
            $('#teme_novo_alert_area').text('Грешка при слању података: ' + (err.responseJSON?.error || err.statusText)).show();
            $('#teme_predlozi_button').prop('disabled', false).text('предложи');
        }
    });
}






// Initialization function
function initTemeSection() {
    console.log('Teme.js loaded, initializing section...');

    // Load themes from database
    loadThemesDropdown();

    // Initialize Flatpickr (Global Library) - robust init with retry
    function ensureFlatpickr() {
        if (typeof flatpickr === 'undefined') {
            console.warn("Flatpickr lib not loaded yet?");
            return;
        }

        const inputs = $(".flatpickr-datetime");
        if (inputs.length === 0) {
            console.warn("Flatpickr inputs not found in DOM yet. Retrying...");
            setTimeout(ensureFlatpickr, 200);
            return;
        }

        if (typeof window.initHistoricalFlatpickr === 'function') {
            window.initHistoricalFlatpickr(inputs, {
                locale: SerbianCyrillic,
                strict: false,
                onReady: function () { console.log("Flatpickr READY and mounted"); }
            });
        } else {
            inputs.flatpickr({
                enableTime: true,
                dateFormat: "Y-m-d H:i",
                time_24hr: true,
                locale: SerbianCyrillic,
                disableMobile: true, // Force custom picker even on touch devices
                allowInput: true,
                onReady: function () { console.log("Flatpickr READY and mounted"); }
            });
        }
        console.log(`Flatpickr initialized on ${inputs.length} inputs in teme.js`);
    }

    // Call it
    ensureFlatpickr();

    // Restore the previously selected theme when section reloads
    if (window.lastSelectedTeme && window.lastSelectedTeme != "0") {
        setTimeout(() => {
            $('#teme_izbor').val(window.lastSelectedTeme);

            // We load theme options unconditionally and wait for it
            loadTemeContent(window.lastSelectedTeme, true).then(() => {
                // Restore search criteria values AFTER options are loaded
                if (window.temeState && window.temeState.searchData) {
                    $('#razred').val(window.temeState.searchData.razred);
                    $('#vrsta').val(window.temeState.searchData.vrsta);
                    $('#podvrsta').val(window.temeState.searchData.podvrsta);

                    // Also ensure global tabela is set
                    window.tabela = window.lastSelectedTeme;
                }

                // RESTORE INSERT ROWS
                // Now options are loaded so this will render correctly
                if (window.temeInsertRows && window.temeInsertRows.length > 0) {
                    $('#teme_insert_rows_container').empty();
                    window.temeInsertRows.forEach((row, index) => {
                        renderInsertRow(index);
                        // Restore data into inputs
                        const newRow = $(`.teme_insert_row[data-row-index="${index}"]`);
                        if (row.data) {
                            Object.keys(row.data).forEach(key => {
                                newRow.find(`[data-field="${key}"]`).val(row.data[key]);
                            });
                        }
                        // Re-bind popup
                        if (row.layer) {
                            row.layer.unbindPopup();
                            bindPopupToLayer(row.layer, index);
                        }
                    });
                    $('#teme_predlozi_row').show();
                    $('#teme_novo_podaci').collapse('show');
                }
            });

            if (window.temeState && window.temeState.searchResults) {
                // Keep existing map layer and viewport intact (no re-rendering or fitBounds on tab switch)
                const isClusterActive = Boolean(
                    typeof window.temeClusterLayer !== 'undefined' &&
                    window.temeClusterLayer &&
                    typeof karta !== 'undefined' &&
                    karta.hasLayer(window.temeClusterLayer)
                );
                $('#gr_cluster_checkbox').prop('checked', isClusterActive);
                window.updatePrikaziSveVisibility();
                if ($('#teme_prikazi_sve_container').is(':visible')) {
                    $('#teme_prikazi_sve_checkbox').prop('checked', Boolean(window.temeState.searchResults.showAll));
                }

                $('#teme_alat_container').show();
                updateTemeResultsCount(window.temeState.searchResults);
            }

            // RESTORE THEME EXPLANATION (Persistence Fix)
            if (window.temeState && window.temeState.searchData && window.temeState.searchData.tabela) {
                const tabelaId = window.temeState.searchData.tabela;
                if (window.temeMetadata && window.temeMetadata[tabelaId] && window.temeMetadata[tabelaId].opis) {
                    $('#teme_objasnjenje_content').text(window.temeMetadata[tabelaId].opis);
                } else {
                    $('#teme_objasnjenje_content').text("тема није изабрана");
                }
            }

            if (window.temeState && window.temeState.alatVisible) {
                $('#teme_alat_checkbox').prop('checked', true).trigger('change');
            }

            // RESTORE DOGADJAJI RESULTS
            if (window.temeState && window.temeState.dogadjajiResults) {
                displayDogadjajiResults(window.temeState.dogadjajiResults);
            }

        }, 300);
    }

    console.log('Initializing teme section...');

    // Apply owner/editor visibility for "прикажи све"
    window.updatePrikaziSveVisibility();

    // Event handler for theme selection
    $('#teme_izbor').off('change').on('change', function () {
        var valueSelected = $(this).find("option:selected").val();
        loadTemeContent(valueSelected);
        window.updatePrikaziSveVisibility();
    });

    // Event handler for search form
    $('#form_trazi').off('submit').on('submit', function (e) {
        handleTemeSearch(e);
    });

    // Initialize drawing tool checkbox
    initializeDrawingToolCheckbox();

    // Event handler for предложи button
    $('#teme_predlozi_button').off('click').on('click', function () {
        handlePredloziSubmit();
    });

    // Initialize Bootstrap collapse properly
    console.log('=== Initializing collapse ===');
    // toggle: false prevents auto-toggling on init
    $('#teme_dogadjaji_podaci, #teme_novo_podaci, #teme_objasnjenje_podaci').collapse({ toggle: false });

    // Ensure dogadjaji section does NOT have inline display: block from previous show() calls
    $('#teme_dogadjaji_podaci').css('display', '');

    // Attach handlers directly to each specific icon
    $('#teme_dogadjaji span[data-target="#teme_dogadjaji_podaci"]').off('click').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        console.log('događaji icon clicked!');
        $('#teme_dogadjaji_podaci').collapse('toggle');
    });

    $('#teme_novo span[data-target="#teme_novo_podaci"]').off('click').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        console.log('ново icon clicked!');
        $('#teme_novo_podaci').collapse('toggle');
    });

    console.log('Handlers attached');

    // --- SYNC DELETION: Removed from map -> Remove from sidebar ---
    karta.off('draw:deleted').on('draw:deleted', function (e) {
        var layers = e.layers;
        layers.eachLayer(function (layer) {
            // Find index in temeInsertRows
            // Because removing items shifts indices, we must be careful.
            // However, Leaflet ID should be unique.
            if (window.temeInsertRows && window.temeInsertRows.length > 0) {
                // Find the index. We iterate assuming unique layers.
                let foundIndex = -1;
                for (let i = 0; i < window.temeInsertRows.length; i++) {
                    if (window.temeInsertRows[i].layer === layer || window.temeInsertRows[i].layer._leaflet_id === layer._leaflet_id) {
                        foundIndex = i;
                        break;
                    }
                }

                if (foundIndex !== -1) {
                    console.log(`Sync deletion: Removing row ${foundIndex} for layer ${layer._leaflet_id}`);
                    removeInsertRow(foundIndex);
                }
            }
        });
    });

    // --- SYNC EDITING: Modified on map -> Update sidebar coordinates ---
    karta.off('draw:edited').on('draw:edited', function (e) {
        var layers = e.layers;
        layers.eachLayer(function (layer) {
            if (window.temeInsertRows && window.temeInsertRows.length > 0) {
                let foundRow = null;
                let foundIndex = -1;

                for (let i = 0; i < window.temeInsertRows.length; i++) {
                    if (window.temeInsertRows[i].layer === layer || window.temeInsertRows[i].layer._leaflet_id === layer._leaflet_id) {
                        foundRow = window.temeInsertRows[i];
                        foundIndex = i;
                        break;
                    }
                }

                if (foundRow) {
                    console.log(`Sync editing: Updating coords for row ${foundIndex}`);

                    // Update geometry in GeoJSON format to match backend expectations
                    let geometry = null;
                    if (layer instanceof L.Marker) {
                        const latLng = layer.getLatLng();
                        geometry = {
                            type: 'Point',
                            coordinates: [latLng.lng, latLng.lat]
                        };
                    } else if (layer instanceof L.Polygon) {
                        geometry = layer.toGeoJSON().geometry;
                        if (typeof window.normalizePolygonGeometry === 'function') {
                            geometry = window.normalizePolygonGeometry(geometry);
                        }

                        // Re-apply overlap clipping on edit save when border theme + avoid-overlap are active
                        const editTemaId = (window.temeState && window.temeState.searchData && window.temeState.searchData.tabela) || window.tabela || window.lastSelectedTeme;
                        const isBorderEdit = typeof window.isBorderTheme === 'function' && window.isBorderTheme(editTemaId);
                        if (isBorderEdit && $('#teme_avoid_overlap_checkbox').is(':checked') && typeof window.clipBorderOverlaps === 'function') {
                            const existingFeatures = Array.isArray(window.currentVisibleBorderFeatures)
                                ? window.currentVisibleBorderFeatures
                                : ((window.temeState && window.temeState.searchResults && Array.isArray(window.temeState.searchResults.features))
                                    ? window.temeState.searchResults.features
                                    : []);
                            const otherPendingGeoms = window.temeInsertRows
                                .filter((_, idx) => idx !== foundIndex)
                                .map(r => r.geometry)
                                .filter(Boolean);

                            const clipRes = window.clipBorderOverlaps(geometry, existingFeatures, otherPendingGeoms, editTemaId);
                            if (clipRes.empty) {
                                $('#teme_novo_alert_area')
                                    .css('color', 'orange')
                                    .text('Измјењени полигон се у потпуности преклапа са постојећом границом (искључите „избјегни преклапање“ ако уносите област у саставу).')
                                    .show();
                            } else if (clipRes.clipped && clipRes.geometry) {
                                geometry = clipRes.geometry;
                                try {
                                    const stripClosing = (ring) => {
                                        if (!Array.isArray(ring) || ring.length < 2) return ring;
                                        const first = ring[0];
                                        const last = ring[ring.length - 1];
                                        if (first && last && first[0] === last[0] && first[1] === last[1]) {
                                            return ring.slice(0, -1);
                                        }
                                        return ring;
                                    };
                                    const leafletCoords = geometry.type === 'MultiPolygon'
                                        ? geometry.coordinates.map(poly => poly.map(ring => stripClosing(ring).map(pt => [pt[1], pt[0]])))
                                        : geometry.coordinates.map(ring => stripClosing(ring).map(pt => [pt[1], pt[0]]));

                                    const freshLayer = L.polygon(leafletCoords, Object.assign({}, layer.options));
                                    if (typeof drawnItems !== 'undefined') {
                                        drawnItems.removeLayer(layer);
                                        drawnItems.addLayer(freshLayer);
                                    }
                                    if (karta.hasLayer(layer)) {
                                        karta.removeLayer(layer);
                                    }
                                    layer = freshLayer;
                                    foundRow.layer = freshLayer;
                                    bindPopupToLayer(freshLayer, foundIndex);
                                } catch (clipErr) {
                                    console.warn('Could not rebuild edited layer after clipping:', clipErr);
                                }

                                $('#teme_novo_alert_area')
                                    .css('color', '#2e7d32')
                                    .text(`Измјењена граница је приљубљена без преклапања (усклађено са ${clipRes.clippedAgainstCount} сусједних граница).`)
                                    .show();
                                setTimeout(function () {
                                    $('#teme_novo_alert_area').fadeOut(function () {
                                        $(this).css('color', 'orange').text('');
                                    });
                                }, 4000);
                            }
                        }
                    } else if (layer instanceof L.Polyline) {
                        const latLngs = layer.getLatLngs();
                        geometry = {
                            type: 'LineString',
                            coordinates: latLngs.map(ll => [ll.lng, ll.lat])
                        };
                    }

                    if (geometry) {
                        foundRow.geometry = geometry;
                    }

                    // For backward compatibility if any legacy code uses .tacke
                    if (layer instanceof L.Marker) {
                        foundRow.tacke = JSON.stringify([layer.getLatLng().lat, layer.getLatLng().lng]);
                    } else {
                        const latlngs = layer.getLatLngs();
                        let points = [];
                        if (Array.isArray(latlngs[0])) {
                            latlngs[0].forEach(ll => points.push([ll.lat, ll.lng]));
                        } else {
                            latlngs.forEach(ll => points.push([ll.lat, ll.lng]));
                        }
                        foundRow.tacke = JSON.stringify(points);
                    }

                    // Update UI feedback in sidebar
                    const rowElement = $(`.teme_insert_row[data-row-index="${foundIndex}"]`);
                    if (rowElement.length) {
                        // Also highlight to indicate update
                        rowElement.css('background-color', '#fff3cd');
                        setTimeout(() => rowElement.css('background-color', ''), 500);
                    }
                }
            }
        });
    });

    // Initialize clustering toggle listener
    $('#gr_cluster_checkbox').off('change').on('change', function () {
        // If we have feature search results (not server clusters), re-render markers
        if (window.temeState && window.temeState.searchResults && window.temeState.searchResults.mode !== 'clusters') {
            const data = window.temeState.searchResults;
            const searchData = window.temeState.searchData || { tabela: window.lastSelectedTeme };
            renderTemeSearchResponse(data, searchData, { fitToBounds: false });
        }
    });

    // Initialize "прикажи све" toggle listener (owner/editor only)
    $('#teme_prikazi_sve_checkbox').off('change').on('change', function () {
        if (window.temeState && window.temeState.searchData && window.lastSelectedTeme && window.lastSelectedTeme !== '0') {
            handleTemeSearch();
        }
    });
    // Initialize playback UI
    if (typeof initPlaybackUI === 'function') {
        initPlaybackUI();
    }
}

// Export for dynamic section loading
window.initTemeSection = initTemeSection;

// ==========================================
// Playback (Time Lapse) Functionality
// ==========================================

if (typeof window.playbackState === 'undefined') {
    window.playbackState = {
        intervalId: null,
        isRunning: false,
        allMarkers: null,
        currentStep: 0,
        totalSteps: 100,
        stepSizeDays: 0,
        minDate: null,
        maxDate: null
    };
}

function initPlaybackUI() {
    console.log('Initializing Playback UI events');

    // Listen for collapse show to calculate min/max
    $('#teme_playback_podaci').off('show.bs.collapse').on('show.bs.collapse', function () {
        calculatePlaybackRange();
    });

    // Start button
    $('#playback_start_btn').off('click').on('click', function () {
        startPlayback();
    });

    // Toggle događaji visibility during playback
    $('#playback_show_dogadjaji_checkbox').off('change').on('change', function () {
        if (!$(this).is(':checked') && window.playbackState && window.playbackState.currentDogadjajId !== null) {
            window.playbackState.currentDogadjajId = null;
            if (typeof window.closeDogadjajLayer === 'function') {
                window.closeDogadjajLayer();
            } else {
                $('#dogadjaj_layer').removeClass('show');
            }
            if (typeof window.currentDogadjajiMarker !== 'undefined' && window.currentDogadjajiMarker !== null) {
                karta.removeLayer(window.currentDogadjajiMarker);
                window.currentDogadjajiMarker = null;
            }
        }
    });

    // Close layer button
    $(document).off('click', '#playback_close').on('click', '#playback_close', function () {
        stopPlayback();
    });

    // Pause/Resume button
    $(document).off('click', '#playback_pause_btn').on('click', '#playback_pause_btn', function () {
        togglePausePlayback();
    });

    // Stop button
    $(document).off('click', '#playback_stop_btn').on('click', '#playback_stop_btn', function () {
        stopPlayback();
    });

    // Scrubber (manual time seeking)
    $(document).off('input', '#playback_scrubber').on('input', '#playback_scrubber', function () {
        if (!window.playbackState || !window.playbackState.isRunning) return;
        const step = parseInt($(this).val(), 10);
        if (Number.isFinite(step) && step >= 0 && step < window.playbackState.totalSteps) {
            window.playbackState.currentStep = step;
            updatePlaybackStep();
        }
    });

    // Speed selector
    $(document).off('change', '#playback_speed_select').on('change', '#playback_speed_select', function () {
        if (!window.playbackState) return;
        const ms = parseInt($(this).val(), 10) || 3000;
        window.playbackState.stepMs = ms;
        if (window.playbackState.isRunning && !window.playbackState.isPaused) {
            startPlaybackTimer();
        }
    });
}

function parsePlaybackTimestamp(val) {
    if (!val && val !== 0) return null;
    if (window.HistoricalDate && typeof window.HistoricalDate.parseAny === 'function') {
        const d = window.HistoricalDate.parseAny(val);
        return d && !isNaN(d.getTime()) ? d.getTime() : null;
    }
    const d = new Date(val).getTime();
    return isNaN(d) ? null : d;
}

function startPlaybackTimer() {
    if (window.playbackState.intervalId) {
        clearInterval(window.playbackState.intervalId);
        window.playbackState.intervalId = null;
    }
    const delayMs = window.playbackState.stepMs || parseInt($('#playback_speed_select').val(), 10) || 3000;
    window.playbackState.intervalId = setInterval(function () {
        window.playbackState.currentStep++;
        if (window.playbackState.currentStep >= window.playbackState.totalSteps) {
            stopPlayback();
        } else {
            try {
                updatePlaybackStep();
            } catch (e) {
                console.error('Error in playback loop:', e);
                stopPlayback();
            }
        }
    }, delayMs);
}

function clampBorderTimeRange(minTime, maxTime, searchData) {
    if (minTime === null || maxTime === null || !searchData) {
        return { minTime, maxTime };
    }
    let clampedMin = minTime;
    let clampedMax = maxTime;
    if (searchData.od) {
        const odTs = parsePlaybackTimestamp(searchData.od);
        if (odTs !== null && odTs > clampedMin) {
            clampedMin = odTs;
        }
    }
    if (searchData.do) {
        const doTs = parsePlaybackTimestamp(searchData.do);
        if (doTs !== null && doTs < clampedMax) {
            clampedMax = doTs;
        }
    }
    if (clampedMin > clampedMax) {
        return { minTime, maxTime };
    }
    return { minTime: clampedMin, maxTime: clampedMax };
}

function calculatePlaybackRange() {
    if (!window.temeState || !window.temeState.searchResults || !window.temeState.searchResults.features) {
        // No search results - show empty state labels
        $('#playback_min_val').text('-');
        $('#playback_max_val').text('-');
        window.playbackState.minDate = null;
        window.playbackState.maxDate = null;
        return;
    }

    const features = window.temeState.searchResults.features;

    // Check if there are any features
    if (features.length === 0) {
        $('#playback_min_val').text('-');
        $('#playback_max_val').text('-');
        window.playbackState.minDate = null;
        window.playbackState.maxDate = null;
        return;
    }

    let minTime = null;
    let maxTime = null;

    features.forEach(f => {
        const v0 = f.properties.v0; // vrijeme0
        const v1 = f.properties.v1; // vrijeme1

        if (v0) {
            const d = parsePlaybackTimestamp(v0);
            if (d !== null) {
                if (minTime === null || d < minTime) minTime = d;
                if (maxTime === null || d > maxTime) maxTime = d;
            }
        }
        if (v1) {
            const d = parsePlaybackTimestamp(v1);
            if (d !== null) {
                if (minTime === null || d < minTime) minTime = d;
                if (maxTime === null || d > maxTime) maxTime = d;
            }
        }
    });

    if (minTime !== null && maxTime !== null) {
        const activeTabelaId = window.temeState && window.temeState.searchData ? window.temeState.searchData.tabela : null;
        if (typeof window.isBorderTheme === 'function' && window.isBorderTheme(activeTabelaId)) {
            const clamped = clampBorderTimeRange(minTime, maxTime, window.temeState.searchData);
            minTime = clamped.minTime;
            maxTime = clamped.maxTime;
        }

        // We have valid time data - show controls
        $('#playback_alert_row').hide();
        $('#playback_controls_container').show();

        window.playbackState.minDate = minTime;
        window.playbackState.maxDate = maxTime;

        // Format dates for display
        const minDateObj = new Date(minTime);
        const maxDateObj = new Date(maxTime);

        $('#playback_min_val').text(formatDateForDisplay(minDateObj));
        $('#playback_max_val').text(formatDateForDisplay(maxDateObj));
    } else {
        $('#playback_min_val').text('-');
        $('#playback_max_val').text('-');
        window.playbackState.minDate = null;
        window.playbackState.maxDate = null;
    }
}

function formatDateForDisplay(date) {
    if (window.HistoricalDate) {
        return window.HistoricalDate.formatForPlayback(date);
    }
    return date.getDate() + '.' + (date.getMonth() + 1) + '.' + date.getFullYear() + '.';
}

function startPlayback() {
    console.log('--- startPlayback called ---');

    // Ensure dogadjaji.js is loaded so window.viewDogadjaj / parseSerbianDate / closeDogadjajLayer exist
    // even if the user never opened the "Догађаји" tab before starting playback
    if (typeof window.viewDogadjaj !== 'function' || typeof window.parseSerbianDate !== 'function') {
        if (window.playbackState.isLoadingDogadjajiScript) return;
        window.playbackState.isLoadingDogadjajiScript = true;
        $.getScript('sections/dogadjaji.js?v=' + new Date().getTime())
            .always(function () {
                window.playbackState.isLoadingDogadjajiScript = false;
                runPlayback();
            });
        return;
    }

    runPlayback();
}

function runPlayback() {
    // Safety check: if already running, stop it first to reset
    if (window.playbackState.isRunning) {
        console.warn('Playback already running, stopping first...');
        stopPlayback();
    }

    // Check if currently in server cluster mode
    if (window.temeState && window.temeState.searchResults && window.temeState.searchResults.mode === 'clusters') {
        $('#playback_alert_msg').text("Зумирајте карту или сузите критеријуме (до 1.500 ставки) да бисте покренули снимак.");
        $('#playback_alert_row').show();
        return;
    }

    // Recalculate to be sure
    calculatePlaybackRange();

    if (window.playbackState.minDate === null || window.playbackState.maxDate === null || !window.temeState || !window.temeState.searchResults || !window.temeState.searchResults.features || window.temeState.searchResults.features.length === 0) {
        $('#playback_alert_msg').text("Нема ставки за приказ!");
        $('#playback_alert_row').show();
        return;
    }

    if (window.playbackState.minDate === window.playbackState.maxDate) {
        $('#playback_alert_msg').text("Вријеме почетка и краја је исто!");
        $('#playback_alert_row').show();
        return;
    }

    // Check for searchData availability (needed for icons)
    if (!window.temeState || !window.temeState.searchData) {
        $('#playback_alert_msg').text('Подаци о претрази недостају. Молимо поновите претрагу.');
        $('#playback_alert_row').show();
        return;
    }

    // Clear any previous alerts
    $('#playback_alert_row').hide();

    // Read step count or daily mode from dropdown
    const rawStepVal = String($('#playback_steps_select').val() || '100');
    const isDaily = rawStepVal === 'daily';
    const MS_PER_DAY = 86400000;

    let selectedSteps;
    let dailyStart = null;
    if (isDaily) {
        dailyStart = Math.floor(window.playbackState.minDate / MS_PER_DAY) * MS_PER_DAY;
        const dailyEnd = Math.floor(window.playbackState.maxDate / MS_PER_DAY) * MS_PER_DAY + MS_PER_DAY;
        selectedSteps = Math.max(1, Math.round((dailyEnd - dailyStart) / MS_PER_DAY));
        if (selectedSteps > 2000) {
            $('#playback_alert_msg').text('За корак „1 дан“ сузите временски опсег на највише 2.000 дана (~5 година). Тренутно: ' + selectedSteps + ' дана.');
            $('#playback_alert_row').show();
            return;
        }
    } else {
        selectedSteps = parseInt(rawStepVal, 10) || 100;
    }

    // Prepare state
    window.playbackState.isRunning = true;
    window.playbackState.isPaused = false;
    window.playbackState.currentStep = 0;
    window.playbackState.currentDogadjajId = null;
    window.playbackState.isDaily = isDaily;
    window.playbackState.dailyStart = dailyStart;
    window.playbackState.totalSteps = selectedSteps;

    // Configure scrubber and default speed (1s for borders/daily, 3s for other themes)
    const activeTabelaId = window.temeState.searchData ? window.temeState.searchData.tabela : null;
    const isBorder = typeof window.isBorderTheme === 'function' && window.isBorderTheme(activeTabelaId);
    const defaultMs = (isBorder || isDaily) ? 1000 : 3000;
    if ($('#playback_speed_select').length) {
        $('#playback_speed_select').val(String(defaultMs));
    }
    window.playbackState.stepMs = defaultMs;
    if ($('#playback_scrubber').length) {
        $('#playback_scrubber').attr('min', 0).attr('max', Math.max(0, selectedSteps - 1)).val(0);
    }

    // Reset Pause icon to Pause state (in case it was Play)
    $('#playback_pause_btn').removeClass('bi-play-btn-fill').addClass('bi-pause-btn-fill').attr('title', 'заустави');

    // Calculate step size
    const diff = window.playbackState.maxDate - window.playbackState.minDate;
    window.playbackState.stepSizeDays = isDaily ? MS_PER_DAY : (diff / window.playbackState.totalSteps);

    console.log('Starting playback: Steps', window.playbackState.totalSteps, 'Step Size', window.playbackState.stepSizeDays);

    try {
        // Close teme tab content (RIGHT PANEL)
        $('#section-content').removeClass('in');

        // Close sidebar (LEFT PANEL)
        if (typeof window.sidebarControl !== 'undefined') {
            window.sidebarControl.hide();
        } else if (typeof sidebar !== 'undefined') {
            sidebar.hide();
        }

        // Show bottom layer - Force visible styles just in case
        $('#playback_info_layer').css({
            'display': 'block',
            'z-index': 2000,
            'top': 'auto',
            'bottom': '0'
        }).show();

        console.log('Layer shown');

        // Start loop
        // Run first step immediately
        try {
            updatePlaybackStep();
        } catch (e) {
            console.error('Error in initial updatePlaybackStep:', e);
            throw e; // Re-throw to trigger stopPlayback
        }

        startPlaybackTimer();

        console.log('Interval started');

    } catch (err) {
        console.error('Critical error in startPlayback:', err);
        alert('Дошло је до грешке при покретању репродукције: ' + err.message);
        stopPlayback();
    }
}

function updatePlaybackStep() {
    // Check state validity
    if (!window.playbackState.isRunning) return;

    const tabelaId = window.temeState && window.temeState.searchData ? window.temeState.searchData.tabela : null;
    const isBorder = typeof window.isBorderTheme === 'function' && window.isBorderTheme(tabelaId);

    const isDaily = Boolean(window.playbackState.isDaily);
    const start = isDaily
        ? window.playbackState.dailyStart + (window.playbackState.currentStep * window.playbackState.stepSizeDays)
        : window.playbackState.minDate + (window.playbackState.currentStep * window.playbackState.stepSizeDays);
    const end = isDaily
        ? (start + window.playbackState.stepSizeDays - 1)
        : (start + window.playbackState.stepSizeDays);
    const totalSpan = window.playbackState.maxDate - window.playbackState.minDate;
    const snapshotTime = isDaily
        ? (start + 43200000)
        : (window.playbackState.totalSteps > 1
            ? window.playbackState.minDate + (window.playbackState.currentStep / (window.playbackState.totalSteps - 1)) * totalSpan
            : window.playbackState.minDate);
    const isLastStep = window.playbackState.currentStep >= (window.playbackState.totalSteps - 1);

    // Sync scrubber position
    if ($('#playback_scrubber').length) {
        $('#playback_scrubber').val(window.playbackState.currentStep);
    }

    // Update layer text
    let infoText;
    if (isBorder) {
        infoText = formatDateForDisplay(new Date(snapshotTime));
    } else if (isDaily) {
        infoText = formatDateForDisplay(new Date(start));
    } else {
        const startStr = formatDateForDisplay(new Date(start));
        const endStr = formatDateForDisplay(new Date(end));
        infoText = `${startStr} - ${endStr}`;
    }

    const layer = $('#playback_time_window');
    if (layer.length) {
        layer.text(infoText);
    } else {
        console.warn('Playback info layer text element not found!');
    }

    // Update markers/polygons on map
    if (!window.temeState || !window.temeState.searchResults || !window.temeState.searchResults.features) return;

    // Filter features:
    // - Border theme uses point-in-time snapshot (vrijeme0 <= t < vrijeme1) so consecutive border versions NEVER overlap
    // - All other themes keep the exact [start, end] window overlap behavior
    const matchingFeatures = isBorder
        ? window.temeState.searchResults.features.filter(f => isFeatureActiveAtPoint(f, snapshotTime, isLastStep))
        : window.temeState.searchResults.features.filter(f => isFeatureInWindow(f, start, end));

    const sortedMatching = isBorder
        ? sortGeoJSONFeatures({ type: "FeatureCollection", features: matchingFeatures.slice() }, tabelaId).features
        : matchingFeatures;

    // Display
    const koristiBroj = isThemeKoristiBroj(tabelaId, window.temeState.searchResults);

    if (window.temeClusterLayer) {
        // Using clustering
        window.temeClusterLayer.clearLayers();

        if (sortedMatching.length > 0) {
            const geoJsonLayer = L.geoJSON({
                type: "FeatureCollection",
                features: sortedMatching
            }, {
                pointToLayer: function (feature, latlng) {
                    return L.marker(latlng, {
                        icon: typeof window.createIcon === 'function' && tabelaId
                            ? window.createIcon(feature.properties.r, tabelaId, koristiBroj ? feature.properties.b : 1)
                            : new L.Icon.Default()
                    });
                },
                onEachFeature: typeof window.onEachFeature === 'function' ? window.onEachFeature : function () { }
            });
            window.temeClusterLayer.addLayer(geoJsonLayer);
        }

    } else if (window.addedGeoJSON) {
        // Standard Layer
        window.addedGeoJSON.clearLayers();
        if (sortedMatching.length > 0) {
            window.addedGeoJSON.addData({
                type: "FeatureCollection",
                features: sortedMatching
            });
        }
        if (isBorder) {
            window.currentVisibleBorderFeatures = sortedMatching;
            if (typeof window.renderBorderOuterOutlines === 'function') {
                window.renderBorderOuterOutlines(karta, sortedMatching, tabelaId);
            }
            if (typeof window.updateBorderLegend === 'function') {
                window.updateBorderLegend(karta, sortedMatching, tabelaId);
            }
        }
    }

    // Check for događaji in current time window (only when enabled in playback controls)
    const showPlaybackDogadjaji = $('#playback_show_dogadjaji_checkbox').is(':checked');
    if (!showPlaybackDogadjaji) {
        if (window.playbackState.currentDogadjajId !== null) {
            window.playbackState.currentDogadjajId = null;
            if (typeof window.closeDogadjajLayer === 'function') {
                window.closeDogadjajLayer();
            } else {
                $('#dogadjaj_layer').removeClass('show');
            }
            if (typeof window.currentDogadjajiMarker !== 'undefined' && window.currentDogadjajiMarker !== null) {
                karta.removeLayer(window.currentDogadjajiMarker);
                window.currentDogadjajiMarker = null;
            }
        }
    } else if (window.temeState && window.temeState.dogadjajiResults && window.temeState.dogadjajiResults.length > 0) {
        let matchingDogadjaj = null;

        for (const dogadjaj of window.temeState.dogadjajiResults) {
            // Use parseSerbianDate to handle Serbian date format
            let pocetakTime = null;
            let krajTime = null;

            if (dogadjaj.pocetak) {
                const pocetakDate = typeof window.parseSerbianDate === 'function'
                    ? window.parseSerbianDate(dogadjaj.pocetak)
                    : new Date(dogadjaj.pocetak);
                pocetakTime = pocetakDate ? pocetakDate.getTime() : null;
            }

            if (dogadjaj.kraj) {
                const krajDate = typeof window.parseSerbianDate === 'function'
                    ? window.parseSerbianDate(dogadjaj.kraj)
                    : new Date(dogadjaj.kraj);
                krajTime = krajDate ? krajDate.getTime() : null;
            }

            // Check if događaj overlaps with current window
            const overlaps = (pocetakTime && pocetakTime >= start && pocetakTime < end) ||
                (krajTime && krajTime >= start && krajTime < end) ||
                (pocetakTime && krajTime && pocetakTime <= start && krajTime >= end);

            if (overlaps) {
                matchingDogadjaj = dogadjaj;
                break; // Show first matching događaj
            }
        }

        if (matchingDogadjaj && matchingDogadjaj.id !== window.playbackState.currentDogadjajId) {
            // New događaj in window - show it without panning the map
            console.log('Showing događaj:', matchingDogadjaj.id, matchingDogadjaj.opis);
            window.playbackState.currentDogadjajId = matchingDogadjaj.id;

            // Call the global viewDogadjaj function without re-centering the map
            if (typeof window.viewDogadjaj === 'function') {
                window.viewDogadjaj(matchingDogadjaj.id, { panTo: false });
            } else {
                console.error('window.viewDogadjaj function not found');
            }
        } else if (!matchingDogadjaj && window.playbackState.currentDogadjajId !== null) {
            // No događaj in current window - close layer and remove marker
            console.log('Closing događaj layer and removing marker - no events in window');
            window.playbackState.currentDogadjajId = null;

            // Close layer using global function (also removes marker)
            if (typeof window.closeDogadjajLayer === 'function') {
                window.closeDogadjajLayer();
            } else {
                $('#dogadjaj_layer').removeClass('show');
            }

            // Remove marker (fallback if closeDogadjajLayer didn't handle it)
            if (typeof window.currentDogadjajiMarker !== 'undefined' && window.currentDogadjajiMarker !== null) {
                karta.removeLayer(window.currentDogadjajiMarker);
                window.currentDogadjajiMarker = null;
            }
        }
    }
}

function isFeatureActiveAtPoint(feature, timestamp, isLastStep) {
    const v0 = parsePlaybackTimestamp(feature.properties.v0);
    const v1 = parsePlaybackTimestamp(feature.properties.v1);

    if (v0 === null && v1 === null) return false;

    const featStart = v0 !== null ? v0 : v1;
    const featEnd = v1 !== null ? v1 : v0;

    if (featStart === featEnd) {
        const halfStep = (window.playbackState.stepSizeDays || 0) * 0.5;
        return Math.abs(timestamp - featStart) <= halfStep;
    }

    return isLastStep
        ? (timestamp >= featStart && timestamp <= featEnd)
        : (timestamp >= featStart && timestamp < featEnd);
}

function isFeatureInWindow(feature, start, end) {
    // If the "vrijme0" or "vrijeme1" of particular object are inside one of the calculated time windows
    // "vrijme0" or "vrijeme1" ... equal or higher of time when specific time window starts and less than end

    const v0 = parsePlaybackTimestamp(feature.properties.v0);
    const v1 = parsePlaybackTimestamp(feature.properties.v1);

    if (v0 === null && v1 === null) return false;

    // Determine the feature's full span
    const featStart = v0 !== null ? v0 : v1;
    const featEnd = v1 !== null ? v1 : v0;

    // Requirement: Object should be visible throughout all time windows until playback stops
    // This means we show it if there is ANY overlap between the feature span and the current window
    // Overlap condition: (featStart < end) && (featEnd >= start)
    return (featStart < end) && (featEnd >= start);
}

/**
 * Immediately display a single clean time slice for the border theme ("границе")
 * and open the bottom timeline scrubber in paused mode so different centuries
 * never stack on top of each other after clicking "тражи".
 */
function initBorderTimelinePreview(sortedData, searchData) {
    const features = (sortedData && Array.isArray(sortedData.features)) ? sortedData.features : [];
    const tabelaId = searchData ? searchData.tabela : (window.tabela || window.lastSelectedTeme);

    if (typeof window.temeState === 'undefined') window.temeState = {};
    window.temeState.searchResults = sortedData;
    window.temeState.searchData = searchData;

    if (features.length === 0) {
        window.currentVisibleBorderFeatures = [];
        $('#playback_info_layer').hide();
        return;
    }

    let minTime = null;
    let maxTime = null;
    features.forEach(f => {
        const v0 = parsePlaybackTimestamp(f.properties && f.properties.v0);
        const v1 = parsePlaybackTimestamp(f.properties && f.properties.v1);
        if (v0 !== null) {
            if (minTime === null || v0 < minTime) minTime = v0;
            if (maxTime === null || v0 > maxTime) maxTime = v0;
        }
        if (v1 !== null) {
            if (minTime === null || v1 < minTime) minTime = v1;
            if (maxTime === null || v1 > maxTime) maxTime = v1;
        }
    });

    if (minTime !== null && maxTime !== null) {
        const clamped = clampBorderTimeRange(minTime, maxTime, searchData);
        minTime = clamped.minTime;
        maxTime = clamped.maxTime;
    }

    // Fallback if no valid time range exists
    if (minTime === null || maxTime === null || minTime >= maxTime) {
        window.addedGeoJSON.clearLayers();
        window.addedGeoJSON.addData(sortedData);
        window.currentVisibleBorderFeatures = features;
        if (typeof window.renderBorderOuterOutlines === 'function') {
            window.renderBorderOuterOutlines(karta, features, tabelaId);
        }
        if (typeof window.updateBorderLegend === 'function') {
            window.updateBorderLegend(karta, features, tabelaId);
        }
        return;
    }

    // Stop any existing timer without restoring stacked polygons
    if (window.playbackState.intervalId) {
        clearInterval(window.playbackState.intervalId);
        window.playbackState.intervalId = null;
    }

    const spanYears = Math.max(1, (maxTime - minTime) / (365.25 * 24 * 3600 * 1000));
    const steps = Math.min(200, Math.max(20, Math.round(spanYears)));

    // If user typed a specific "od" date in the search form, jump the initial slider position to that date
    let initialStep = 0;
    if (searchData && searchData.od) {
        const odTs = parsePlaybackTimestamp(searchData.od);
        if (odTs !== null && odTs >= minTime && odTs <= maxTime) {
            initialStep = Math.round(((odTs - minTime) / (maxTime - minTime)) * (steps - 1));
        }
    }

    window.playbackState.minDate = minTime;
    window.playbackState.maxDate = maxTime;
    window.playbackState.totalSteps = steps;
    window.playbackState.stepSizeDays = (maxTime - minTime) / steps;
    window.playbackState.currentStep = initialStep;
    window.playbackState.isRunning = true;
    window.playbackState.isPaused = true; // Paused so user can scrub or press Play
    window.playbackState.stepMs = 1000;
    window.playbackState.currentDogadjajId = null;

    // Show Play icon (since paused/ready) and configure scrubber
    $('#playback_pause_btn').removeClass('bi-pause-btn-fill').addClass('bi-play-btn-fill').attr('title', 'покрени');
    if ($('#playback_speed_select').length) {
        $('#playback_speed_select').val('1000');
    }
    if ($('#playback_scrubber').length) {
        $('#playback_scrubber').attr('min', 0).attr('max', Math.max(0, steps - 1)).val(initialStep);
    }

    $('#playback_info_layer').css({
        'display': 'block',
        'z-index': 2000,
        'top': 'auto',
        'bottom': '0'
    }).show();

    updatePlaybackStep();
}

function stopPlayback() {
    console.log('--- stopPlayback called ---');
    if (window.playbackState.intervalId) {
        clearInterval(window.playbackState.intervalId);
    }
    window.playbackState.isRunning = false;
    window.playbackState.isPaused = false;
    window.playbackState.intervalId = null;

    // Hide layer
    $('#playback_info_layer').hide();

    // Close događaj layer if open
    if (window.playbackState.currentDogadjajId !== null) {
        window.playbackState.currentDogadjajId = null;
        if (typeof closeDogadjajLayer === 'function') {
            closeDogadjajLayer();
        } else {
            $('#dogadjaj_layer').removeClass('show');
        }
    }

    // Restore UI: Open teme tab content
    $('#section-content').addClass('in');

    // Restore all markers for non-border themes; for border theme keep the clean single-year slice
    if (window.temeState && window.temeState.searchResults) {
        const tabelaId = window.temeState.searchData ? window.temeState.searchData.tabela : null;
        const isBorder = typeof window.isBorderTheme === 'function' && window.isBorderTheme(tabelaId);
        if (isBorder) {
            return;
        }
        const koristiBroj = isThemeKoristiBroj(tabelaId, window.temeState.searchResults);

        if (window.temeClusterLayer) {
            window.temeClusterLayer.clearLayers();
            const geoJsonLayer = L.geoJSON(window.temeState.searchResults, {
                pointToLayer: function (feature, latlng) {
                    return L.marker(latlng, {
                        icon: typeof window.createIcon === 'function' && tabelaId
                            ? window.createIcon(feature.properties.r, tabelaId, koristiBroj ? feature.properties.b : 1)
                            : new L.Icon.Default()
                    });
                },
                onEachFeature: typeof window.onEachFeature === 'function' ? window.onEachFeature : function () { }
            });
            window.temeClusterLayer.addLayer(geoJsonLayer);
        } else if (window.addedGeoJSON) {
            window.addedGeoJSON.clearLayers();
            window.addedGeoJSON.addData(window.temeState.searchResults);
        }
    }
}

function togglePausePlayback() {
    if (!window.playbackState.isRunning) return;

    const btn = $('#playback_pause_btn');

    if (window.playbackState.isPaused) {
        // RESUME
        window.playbackState.isPaused = false;
        btn.removeClass('bi-play-btn-fill').addClass('bi-pause-btn-fill').attr('title', 'заустави');

        // Restart interval using selected speed
        startPlaybackTimer();

    } else {
        // PAUSE
        window.playbackState.isPaused = true;
        btn.removeClass('bi-pause-btn-fill').addClass('bi-play-btn-fill').attr('title', 'настави');

        if (window.playbackState.intervalId) {
            clearInterval(window.playbackState.intervalId);
            window.playbackState.intervalId = null;
        }
    }
}

$(function () {
    if (typeof window.updateDogadjajiClearButtons === 'function') {
        window.updateDogadjajiClearButtons();
    }
});
