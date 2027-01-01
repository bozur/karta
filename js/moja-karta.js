// Moja karta (Personal Maps, Custom Home View, Extra Basemaps & Personal Film)
(function (global, $) {
    'use strict';

    var TEMPLATES = [
        { id: 'putovanja', name: 'Моја путовања', icon: 'compass-fill', emoji: '🌍', color: '#f39c12', hint: 'Градови и државе са датумима — пусти као филм' },
        { id: 'restorani', name: 'Омиљена места', icon: 'heart-fill', emoji: '❤️', color: '#e74c3c', hint: 'Ресторани, кафићи, видиковци, плаже које вреди памтити' },
        { id: 'koreni', name: 'Родбина и породични корени', icon: 'tree-fill', emoji: '🌳', color: '#27ae60', hint: 'Где живе рођаци и кумови, у ком сте сродству, села порекла и сеобе' },
        { id: 'nekretnine', name: 'Некретнине и планови', icon: 'house-fill', emoji: '🏠', color: '#2980b9', hint: 'Куће, плацеви, њиве и међе полигоном' },
        { id: 'izleti', name: 'Излети и стазе', icon: 'signpost-2-fill', emoji: '⛰️', color: '#16a085', hint: 'Руте линијама, врхови, извори и кампови' },
        { id: 'custom', name: 'Празна карта', icon: 'geo-alt-fill', emoji: '📍', color: '#9b59b6', hint: 'Пустите машти на вољу — представите шта год вама треба или значи' }
    ];

    var COLORS = [
        '#e67e22', '#e74c3c', '#2e7d32', '#1565c0', '#8e24aa',
        '#00838f', '#c2185b', '#d4a017', '#5d4037', '#37474f'
    ];

    var ICONS = [
        { id: 'geo-alt-fill', label: 'Локација' },
        { id: 'house-fill', label: 'Кућа' },
        { id: 'cup-straw', label: 'Ресторан / кафић' },
        { id: 'heart-fill', label: 'Срце' },
        { id: 'star-fill', label: 'Звезда' },
        { id: 'compass-fill', label: 'Путовање' },
        { id: 'tree-fill', label: 'Природа / корени' },
        { id: 'signpost-2-fill', label: 'Стаза / излет' },
        { id: 'flag-fill', label: 'Заставица' },
        { id: 'camera-fill', label: 'Фотографија' },
        { id: 'building', label: 'Град / објекат' },
        { id: 'book-fill', label: 'Белешка / књига' }
    ];

    var BASEMAP_LABELS = {
        teren: 'Терен',
        teren_clean: 'Чист терен',
        satelit: 'Сателит',
        outdoors: 'Рељеф / Топо',
        dark: 'Тамна',
        light: 'Светла'
    };

    var state = {
        loaded: false,
        loadingPromise: null,
        saving: false,
        homeView: {},
        maps: [],
        quota: { tier: 0, label: 'Основни налог', maxItems: 200, maxMaps: 15, maxBytes: 500 * 1024 },
        activeMapId: null,
        layerVisible: false,
        drawingActive: false,
        personalLayer: null,
        drawControl: null,
        drawEventsBound: false,
        film: {
            active: false,
            paused: false,
            timerId: null,
            stepIndex: 0,
            steps: [],
            speedMs: 1800,
            connectPath: true,
            filmLayer: null,
            pathLayer: null
        }
    };

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function genId(prefix) {
        return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    }

    function getActiveMap() {
        if (!state.activeMapId) return null;
        for (var i = 0; i < state.maps.length; i++) {
            if (state.maps[i].id === state.activeMapId) return state.maps[i];
        }
        return null;
    }

    function findFeatureById(featureId) {
        var activeMap = getActiveMap();
        if (!activeMap || !Array.isArray(activeMap.features)) return null;
        for (var i = 0; i < activeMap.features.length; i++) {
            if (activeMap.features[i].properties && activeMap.features[i].properties.id === featureId) {
                return activeMap.features[i];
            }
        }
        return null;
    }

    function getTotalFeatureCount() {
        var total = 0;
        for (var i = 0; i < state.maps.length; i++) {
            total += Array.isArray(state.maps[i].features) ? state.maps[i].features.length : 0;
        }
        return total;
    }

    function parseDateValue(str) {
        if (!str) return null;
        var s = String(str).trim();
        if (!s) return null;
        if (global.HistoricalDate && typeof global.HistoricalDate.parseAny === 'function') {
            var d = global.HistoricalDate.parseAny(s);
            if (d && !isNaN(d.getTime())) return d;
        }
        var mYear = s.match(/^(\d{4})$/);
        if (mYear) return new Date(parseInt(mYear[1], 10), 0, 1);
        var fallback = new Date(s);
        return isNaN(fallback.getTime()) ? null : fallback;
    }

    function formatDateShort(str) {
        if (!str) return '';
        var d = parseDateValue(str);
        if (!d) return String(str);
        if (global.HistoricalDate && typeof global.HistoricalDate.formatForDisplay === 'function') {
            var fmt = global.HistoricalDate.formatForDisplay(d, false);
            if (fmt) return fmt;
        }
        return d.toLocaleDateString('sr-RS');
    }

    function formatDateRange(d0, d1) {
        var s0 = formatDateShort(d0);
        var s1 = formatDateShort(d1);
        if (s0 && s1) return s0 + ' – ' + s1;
        if (s0) return s0;
        if (s1) return 'до ' + s1;
        return '';
    }

    function ensurePersonalLayer() {
        if (!state.personalLayer && typeof L !== 'undefined') {
            state.personalLayer = L.featureGroup();
            global.userPersonalLayer = state.personalLayer;
        }
        return state.personalLayer;
    }

    function createPersonalMarkerIcon(color, iconName) {
        var safeColor = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#e67e22';
        var safeIcon = /^[a-z0-9-]+$/i.test(iconName || '') ? iconName : 'geo-alt-fill';
        return L.divIcon({
            className: 'mojakarta-marker-icon',
            html: '<div class="mojakarta-pin" style="background:#ffffff; border-color:' + safeColor + ';"><i class="bi bi-' + safeIcon + '" style="color:' + safeColor + ' !important;"></i></div>',
            iconSize: [32, 38],
            iconAnchor: [16, 38],
            popupAnchor: [0, -34]
        });
    }

    function styleForShape(color, geomType) {
        var safeColor = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#e67e22';
        if (geomType === 'LineString' || geomType === 'MultiLineString') {
            return { color: safeColor, weight: 3.5, opacity: 0.9 };
        }
        return { color: safeColor, weight: 2.5, opacity: 0.9, fillColor: safeColor, fillOpacity: 0.24 };
    }

    function showStatus(msg, isError) {
        var $el = $('#mojakarta_status');
        if (!$el.length) return;
        $el.css('color', isError ? '#c0392b' : '#1f7a33').text(msg || '').show();
        clearTimeout($el.data('hideTimer'));
        if (msg) {
            $el.data('hideTimer', setTimeout(function () {
                $el.fadeOut(250);
            }, isError ? 5500 : 3200));
        }
    }

    function saveToServer(payload, successMsg) {
        state.saving = true;
        return $.ajax({
            url: '/api/user/my-maps',
            type: 'PUT',
            contentType: 'application/json',
            data: JSON.stringify(payload)
        }).done(function (res) {
            if (res && res.home_view) state.homeView = res.home_view;
            if (res && Array.isArray(res.maps)) state.maps = res.maps;
            if (res && res.quota) state.quota = res.quota;
            if (successMsg) showStatus(successMsg, false);
            renderPanelUI();
        }).fail(function (xhr) {
            var errMsg = (xhr && xhr.responseJSON && xhr.responseJSON.error) || 'Грешка при чувању.';
            showStatus(errMsg, true);
        }).always(function () {
            state.saving = false;
        });
    }

    // Build interactive popup for a personal feature (both view and edit mode)
    function buildFeaturePopup(feature, layer, forceEdit) {
        var featureId = (feature && feature.properties && feature.properties.id) || (layer && layer._mkFeatureId);
        var liveFeature = findFeatureById(featureId) || feature;
        var props = liveFeature.properties || {};
        var isPoint = liveFeature.geometry && liveFeature.geometry.type === 'Point';
        var editMode = Boolean(forceEdit || state.drawingActive);

        var wrap = document.createElement('div');
        wrap.className = 'mojakarta-popup';

        if (!editMode) {
            var title = escapeHtml(props.title || '');
            var range = formatDateRange(props.datum0, props.datum1);
            var desc = escapeHtml(props.description || '').replace(/\n/g, '<br>');
            wrap.innerHTML =
                (title ? '<div class="mojakarta-popup-title">' + title + '</div>' : '') +
                (range ? '<div class="mojakarta-popup-date"><i class="bi bi-calendar3 mr-1"></i>' + escapeHtml(range) + '</div>' : '') +
                (desc ? '<div class="mojakarta-popup-desc">' + desc + '</div>' : '') +
                '<div class="mojakarta-popup-actions">' +
                '<button type="button" class="btn btn-xs btn-white border border-dark mk-popup-edit-btn"><i class="bi bi-pencil mr-1"></i>Уреди</button>' +
                '</div>';

            $(wrap).find('.mk-popup-edit-btn').on('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                layer.setPopupContent(buildFeaturePopup(liveFeature, layer, true));
                setTimeout(function () { initPopupDatePickers(layer); }, 30);
            });
            return wrap;
        }

        // Edit mode popup (same familiar pattern as teme.js, compact & mobile-friendly)
        var colorDotsHtml = COLORS.map(function (c) {
            var active = (props.color || '#e67e22').toLowerCase() === c.toLowerCase() ? ' active' : '';
            return '<span class="mk-color-dot' + active + '" data-color="' + c + '" style="background:' + c + ';" title="' + c + '"></span>';
        }).join('');

        var iconBtnsHtml = '';
        if (isPoint) {
            iconBtnsHtml = '<div class="mk-icon-picker">' + ICONS.map(function (ic) {
                var active = (props.icon || 'geo-alt-fill') === ic.id ? ' active' : '';
                return '<button type="button" class="mk-icon-btn' + active + '" data-icon="' + ic.id + '" title="' + ic.label + '"><i class="bi bi-' + ic.id + '"></i></button>';
            }).join('') + '</div>';
        }

        wrap.innerHTML =
            '<div class="mojakarta-popup-form">' +
            '<input type="text" class="form-control form-control-sm mb-1 mk-f-title" placeholder="Назив ставке" maxlength="120" value="' + escapeHtml(props.title || '') + '">' +
            '<textarea class="form-control form-control-sm mb-1 mk-f-desc" rows="2" placeholder="Опис / белешка (опционо)" maxlength="2000">' + escapeHtml(props.description || '') + '</textarea>' +
            '<div class="d-flex mb-1" style="gap:4px;">' +
            '<input type="text" class="form-control form-control-sm flatpickr-input mk-f-d0" placeholder="почетак" value="' + escapeHtml(props.datum0 || '') + '">' +
            '<input type="text" class="form-control form-control-sm flatpickr-input mk-f-d1" placeholder="крај" value="' + escapeHtml(props.datum1 || '') + '">' +
            '</div>' +
            '<div class="mk-color-row mb-1">' + colorDotsHtml + '</div>' +
            iconBtnsHtml +
            '<div class="d-flex justify-content-between mt-2" style="gap:6px;">' +
            '<button type="button" class="btn btn-sm btn-warning font-weight-bold flex-fill mk-popup-save-btn">Сачувај</button>' +
            '<button type="button" class="btn btn-sm btn-outline-danger mk-popup-del-btn" title="Обриши ставку"><i class="bi bi-trash"></i></button>' +
            '</div>' +
            '</div>';

        var selectedColor = props.color || '#e67e22';
        var selectedIcon = props.icon || 'geo-alt-fill';

        $(wrap).find('.mk-color-dot').on('click', function () {
            $(wrap).find('.mk-color-dot').removeClass('active');
            $(this).addClass('active');
            selectedColor = $(this).data('color');
            applyVisualStyleToLayer(layer, feature.geometry.type, selectedColor, selectedIcon);
        });

        $(wrap).find('.mk-icon-btn').on('click', function () {
            $(wrap).find('.mk-icon-btn').removeClass('active');
            $(this).addClass('active');
            selectedIcon = $(this).data('icon');
            applyVisualStyleToLayer(layer, feature.geometry.type, selectedColor, selectedIcon);
        });

        $(wrap).find('.mk-popup-save-btn').on('click', function () {
            var targetFeature = findFeatureById(featureId) || liveFeature;
            var targetProps = targetFeature.properties || {};
            targetProps.title = $(wrap).find('.mk-f-title').val().trim();
            targetProps.description = $(wrap).find('.mk-f-desc').val().trim();
            targetProps.datum0 = $(wrap).find('.mk-f-d0').val().trim();
            targetProps.datum1 = $(wrap).find('.mk-f-d1').val().trim();
            targetProps.color = selectedColor;
            targetProps.icon = selectedIcon;
            targetFeature.properties = targetProps;
            layer._mkFeatureRef = targetFeature;

            applyVisualStyleToLayer(layer, targetFeature.geometry.type, selectedColor, selectedIcon);
            if (typeof layer.unbindTooltip === 'function') layer.unbindTooltip();
            if (targetProps.title) {
                var tipRange = formatDateRange(targetProps.datum0, targetProps.datum1);
                var tipText = escapeHtml(targetProps.title) + (tipRange ? (' (' + escapeHtml(tipRange) + ')') : '');
                layer.bindTooltip(tipText, { direction: 'top', offset: [0, targetFeature.geometry.type === 'Point' ? -36 : -4], sticky: targetFeature.geometry.type !== 'Point' });
            }
            renderPanelUI();
            saveToServer({ maps: state.maps }, 'Ставка сачувана.').done(function () {
                if (!state.drawingActive) {
                    layer.setPopupContent(buildFeaturePopup(targetFeature, layer, false));
                }
            });
        });

        $(wrap).find('.mk-popup-del-btn').on('click', function () {
            if (!confirm('Обрисати ову ставку?')) return;
            var activeMap = getActiveMap();
            if (!activeMap) return;
            activeMap.features = activeMap.features.filter(function (f) {
                return f.properties && f.properties.id !== featureId;
            });
            renderActiveMapOnLeaflet(false);
            saveToServer({ maps: state.maps }, 'Ставка обрисана.');
        });

        return wrap;
    }

    function initPopupDatePickers(layer) {
        if (!layer || !layer.getPopup) return;
        var popup = layer.getPopup();
        if (!popup) return;
        var el = popup.getElement && popup.getElement();
        if (!el) return;
        var inputs = el.querySelectorAll('.mk-f-d0, .mk-f-d1');
        if (!inputs.length) return;
        if (typeof global.initHistoricalFlatpickr === 'function') {
            global.initHistoricalFlatpickr(inputs, {
                locale: global.SerbianCyrillic || 'sr',
                strict: false,
                validateOnBlur: true
            });
        }
    }

    function applyVisualStyleToLayer(layer, geomType, color, iconName) {
        if (!layer) return;
        if (geomType === 'Point' && typeof layer.setIcon === 'function') {
            layer.setIcon(createPersonalMarkerIcon(color, iconName));
        } else if (typeof layer.setStyle === 'function') {
            layer.setStyle(styleForShape(color, geomType));
        }
    }

    function renderActiveMapOnLeaflet(fitBounds) {
        if (typeof karta === 'undefined' || !karta) return;
        var grp = ensurePersonalLayer();
        grp.clearLayers();

        var activeMap = getActiveMap();
        if (!activeMap || !state.layerVisible) {
            if (karta.hasLayer(grp)) karta.removeLayer(grp);
            return;
        }

        var features = Array.isArray(activeMap.features) ? activeMap.features : [];
        features.forEach(function (feature) {
            if (!feature || !feature.geometry) return;
            var props = feature.properties || {};
            var color = props.color || activeMap.color || '#e67e22';
            var iconName = props.icon || 'geo-alt-fill';

            var geo = L.geoJSON(feature, {
                style: function () {
                    return styleForShape(color, feature.geometry.type);
                },
                pointToLayer: function (f, latlng) {
                    return L.marker(latlng, {
                        icon: createPersonalMarkerIcon(color, iconName)
                    });
                }
            });

            geo.eachLayer(function (lyr) {
                lyr._mkFeatureId = props.id;
                lyr._mkFeatureRef = feature;
                if (props.title) {
                    var tipRange = formatDateRange(props.datum0, props.datum1);
                    var tipText = escapeHtml(props.title) + (tipRange ? (' (' + escapeHtml(tipRange) + ')') : '');
                    lyr.bindTooltip(tipText, {
                        direction: 'top',
                        offset: [0, feature.geometry.type === 'Point' ? -36 : -4],
                        sticky: feature.geometry.type !== 'Point'
                    });
                }
                lyr.bindPopup(function () {
                    return buildFeaturePopup(feature, lyr, false);
                }, { maxWidth: 270, minWidth: 220 });
                lyr.on('popupopen', function () {
                    initPopupDatePickers(lyr);
                });
                grp.addLayer(lyr);
            });
        });

        if (!karta.hasLayer(grp)) {
            grp.addTo(karta);
        }

        if (fitBounds && features.length > 0) {
            try {
                var b = grp.getBounds();
                if (b && b.isValid()) {
                    karta.fitBounds(b, { padding: [40, 40], maxZoom: 13 });
                }
            } catch (e) {}
        }
    }

    function updateMobileDrawBar() {
        $('#mojakarta_mobile_draw_bar').remove();
        if (!state.drawingActive) return;
        if (window.innerWidth > 768) return;
        var activeMap = getActiveMap();
        var mapTitle = activeMap ? escapeHtml(activeMap.name) : 'Моја карта';
        var bar = $(
            '<div id="mojakarta_mobile_draw_bar" class="mojakarta-mobile-draw-bar">' +
            '<span class="mk-mob-label"><i class="bi bi-pencil-square mr-1"></i>' + mapTitle + '</span>' +
            '<button type="button" class="btn btn-sm btn-warning font-weight-bold mk-mob-done-btn">Заврши и врати се</button>' +
            '</div>'
        );
        bar.find('.mk-mob-done-btn').on('click', function () {
            setDrawingActive(false);
            $('#section-content').addClass('in');
        });
        $('body').append(bar);
    }

    function ensureDrawEventsBound() {
        if (state.drawEventsBound || typeof karta === 'undefined' || !karta) return;
        state.drawEventsBound = true;

        karta.on('draw:created.mojakarta', function (e) {
            var activeMap = getActiveMap();
            if (!activeMap) return;
            if (getTotalFeatureCount() >= state.quota.maxItems) {
                showStatus('Достигнут је лимит од ' + state.quota.maxItems + ' ставки за ваш статус (' + state.quota.label + ').', true);
                return;
            }
            var lyr = e.layer;
            var gj = lyr.toGeoJSON();
            if (!gj || !gj.geometry) return;

            var defaultIcon = 'geo-alt-fill';
            for (var i = 0; i < TEMPLATES.length; i++) {
                if (TEMPLATES[i].id === activeMap.template) {
                    defaultIcon = TEMPLATES[i].icon;
                    break;
                }
            }

            var newFeature = {
                type: 'Feature',
                geometry: gj.geometry,
                properties: {
                    id: genId('f'),
                    title: '',
                    description: '',
                    datum0: '',
                    datum1: '',
                    color: activeMap.color || '#e67e22',
                    icon: defaultIcon
                }
            };

            activeMap.features.push(newFeature);
            state.layerVisible = true;
            renderActiveMapOnLeaflet(false);
            renderPanelUI();

            // Open edit popup immediately on the newly created layer
            var grp = ensurePersonalLayer();
            grp.eachLayer(function (child) {
                if (child._mkFeatureId === newFeature.properties.id) {
                    child.openPopup();
                }
            });

            saveToServer({ maps: state.maps });
        });

        karta.on('draw:edited', function (e) {
            if (!state.drawingActive) return;
            var activeMap = getActiveMap();
            if (!activeMap || !e.layers) return;
            var changed = false;
            e.layers.eachLayer(function (lyr) {
                if (!lyr._mkFeatureId) return;
                var gj = lyr.toGeoJSON();
                if (!gj || !gj.geometry) return;
                for (var i = 0; i < activeMap.features.length; i++) {
                    if (activeMap.features[i].properties && activeMap.features[i].properties.id === lyr._mkFeatureId) {
                        activeMap.features[i].geometry = gj.geometry;
                        changed = true;
                        break;
                    }
                }
            });
            if (changed) {
                saveToServer({ maps: state.maps }, 'Измене на карти су сачуване.');
            }
        });

        karta.on('draw:deleted', function (e) {
            if (!state.drawingActive) return;
            var activeMap = getActiveMap();
            if (!activeMap || !e.layers) return;
            var deletedIds = {};
            var any = false;
            e.layers.eachLayer(function (lyr) {
                if (lyr._mkFeatureId) {
                    deletedIds[lyr._mkFeatureId] = true;
                    any = true;
                }
            });
            if (any) {
                activeMap.features = activeMap.features.filter(function (f) {
                    return !(f.properties && deletedIds[f.properties.id]);
                });
                renderPanelUI();
                saveToServer({ maps: state.maps }, 'Обрисане ставке су уклоњене.');
            }
        });
    }

    function setDrawingActive(enable) {
        if (typeof karta === 'undefined' || !karta) return;
        ensureDrawEventsBound();
        var grp = ensurePersonalLayer();

        if (enable) {
            if (!getActiveMap()) {
                showStatus('Прво изаберите или направите личну карту.', true);
                $('#mojakarta_alat_checkbox').prop('checked', false);
                return;
            }
            // Stop film if running
            stopFilm();

            // Turn off conflicting draw tools from Teme / Dogadjaji
            if ($('#teme_alat_checkbox').is(':checked')) {
                $('#teme_alat_checkbox').prop('checked', false).trigger('change');
            }
            if ($('#dogadjaji_marker_tool').is(':checked')) {
                $('#dogadjaji_marker_tool').prop('checked', false).trigger('change');
            }
            if (typeof drawnControl !== 'undefined' && drawnControl) {
                try { karta.removeControl(drawnControl); } catch (e) {}
            }

            state.layerVisible = true;
            state.drawingActive = true;
            renderActiveMapOnLeaflet(false);

            if (!state.drawControl) {
                var opts = $.extend(true, {}, global.drawControlOptions || { draw: {}, edit: {} });
                opts.edit = opts.edit || {};
                opts.edit.featureGroup = grp;
                state.drawControl = new L.Control.Draw(opts);
            }
            try { karta.addControl(state.drawControl); } catch (e) {}

            // On mobile, collapse panel so user has full map to draw
            if (window.innerWidth <= 768) {
                $('#section-content').removeClass('in');
            }
            updateMobileDrawBar();
        } else {
            state.drawingActive = false;
            if (state.drawControl) {
                try { karta.removeControl(state.drawControl); } catch (e) {}
            }
            updateMobileDrawBar();
        }
        $('#mojakarta_alat_checkbox').prop('checked', state.drawingActive);
    }

    // ========================================================================
    // Personal Film Playback ("Пусти као филм")
    // ========================================================================
    function getDatedFeatures(mapObj) {
        if (!mapObj || !Array.isArray(mapObj.features)) return [];
        var list = [];
        mapObj.features.forEach(function (f) {
            var p = f.properties || {};
            var d0 = parseDateValue(p.datum0);
            var d1 = parseDateValue(p.datum1);
            if (!d0 && !d1) return;
            var start = d0 || d1;
            var end = d1 || null;
            if (end && end.getTime() < start.getTime()) end = start;
            list.push({ feature: f, start: start, end: end });
        });
        list.sort(function (a, b) { return a.start.getTime() - b.start.getTime(); });
        return list;
    }

    function stopFilm() {
        var film = state.film;
        if (film.timerId) {
            clearInterval(film.timerId);
            film.timerId = null;
        }
        if (typeof karta !== 'undefined' && karta) {
            if (film.filmLayer && karta.hasLayer(film.filmLayer)) karta.removeLayer(film.filmLayer);
            if (film.pathLayer && karta.hasLayer(film.pathLayer)) karta.removeLayer(film.pathLayer);
        }
        film.active = false;
        film.paused = false;
        film.steps = [];
        film.stepIndex = 0;
        $('#mojakarta_film_bar').remove();

        // Restore normal personal layer if it was visible
        if (state.layerVisible) {
            renderActiveMapOnLeaflet(false);
        }
    }

    function renderFilmStep(idx) {
        var film = state.film;
        if (!film.active || !film.steps.length) return;
        idx = Math.max(0, Math.min(film.steps.length - 1, idx));
        film.stepIndex = idx;

        var step = film.steps[idx];
        var currentTs = step.ts;
        var activeMap = getActiveMap();

        if (!film.filmLayer) film.filmLayer = L.featureGroup();
        if (!film.pathLayer) film.pathLayer = L.layerGroup();
        film.filmLayer.clearLayers();
        film.pathLayer.clearLayers();

        var pathCoords = [];
        var latestTitles = [];

        film.datedItems.forEach(function (item) {
            var started = item.start.getTime() <= currentTs;
            var notEnded = !item.end || item.end.getTime() >= currentTs;
            if (!started) return;

            var f = item.feature;
            var p = f.properties || {};
            var color = p.color || (activeMap && activeMap.color) || '#e67e22';
            var iconName = p.icon || 'geo-alt-fill';

            if (f.geometry && f.geometry.type === 'Point') {
                pathCoords.push([f.geometry.coordinates[1], f.geometry.coordinates[0]]);
            }

            if (notEnded) {
                var isNewThisStep = item.start.getTime() === currentTs;
                if (isNewThisStep && p.title) latestTitles.push(p.title);

                var geo = L.geoJSON(f, {
                    style: function () { return styleForShape(color, f.geometry.type); },
                    pointToLayer: function (ft, latlng) {
                        return L.marker(latlng, { icon: createPersonalMarkerIcon(color, iconName) });
                    }
                });
                geo.eachLayer(function (lyr) {
                    var range = formatDateRange(p.datum0, p.datum1);
                    lyr.bindPopup(
                        '<div class="mojakarta-popup-title">' + escapeHtml(p.title || 'Без назива') + '</div>' +
                        (range ? '<div class="mojakarta-popup-date">' + escapeHtml(range) + '</div>' : '') +
                        (p.description ? '<div class="mojakarta-popup-desc">' + escapeHtml(p.description) + '</div>' : '')
                    );
                    film.filmLayer.addLayer(lyr);
                });
            }
        });

        if (film.connectPath && pathCoords.length >= 2) {
            L.polyline(pathCoords, {
                color: (activeMap && activeMap.color) || '#e67e22',
                weight: 2.5,
                dashArray: '6, 6',
                opacity: 0.75
            }).addTo(film.pathLayer);
        }

        if (!karta.hasLayer(film.pathLayer)) film.pathLayer.addTo(karta);
        if (!karta.hasLayer(film.filmLayer)) film.filmLayer.addTo(karta);

        // Update bottom bar UI
        var dateLabel = formatDateShort(step.date);
        $('#mk_film_date').text(dateLabel);
        $('#mk_film_caption').text(latestTitles.length ? latestTitles.join(' · ') : (activeMap ? activeMap.name : ''));
        $('#mk_film_scrubber').val(idx);
    }

    function startFilm() {
        var activeMap = getActiveMap();
        if (!activeMap) return;
        var dated = getDatedFeatures(activeMap);
        if (dated.length < 2) {
            showStatus('За филм је потребно бар 2 ставке са унетим датумом.', true);
            return;
        }

        // Stop any running theme playback or drawing mode
        if (typeof global.stopPlayback === 'function') {
            try { global.stopPlayback(); } catch (e) {}
        }
        if (state.drawingActive) setDrawingActive(false);
        stopFilm();

        // Hide static personal layer during film
        var grp = ensurePersonalLayer();
        if (karta && karta.hasLayer(grp)) karta.removeLayer(grp);

        // Build unique chronological timeline steps from all start dates
        var seenTs = {};
        var steps = [];
        dated.forEach(function (item) {
            var ts = item.start.getTime();
            if (!seenTs[ts]) {
                seenTs[ts] = true;
                steps.push({ ts: ts, date: item.start });
            }
        });

        var film = state.film;
        film.active = true;
        film.paused = false;
        film.datedItems = dated;
        film.steps = steps;
        film.stepIndex = 0;

        // Fit map to all dated items first
        try {
            var allLayer = L.geoJSON({ type: 'FeatureCollection', features: dated.map(function (d) { return d.feature; }) });
            var b = allLayer.getBounds();
            if (b && b.isValid()) karta.fitBounds(b, { padding: [50, 50], maxZoom: 12 });
        } catch (e) {}

        // On mobile, collapse side panel so user watches the film full-screen
        if (window.innerWidth <= 768) {
            $('#section-content').removeClass('in');
        }

        // Create bottom film bar
        var barHtml =
            '<div id="mojakarta_film_bar" class="mojakarta-film-bar">' +
            '<div class="mk-film-top">' +
            '<span id="mk_film_date" class="mk-film-date">-</span>' +
            '<span id="mk_film_caption" class="mk-film-caption"></span>' +
            '<button type="button" id="mk_film_close" class="mk-film-close" title="Затвори">&times;</button>' +
            '</div>' +
            '<div class="mk-film-controls">' +
            '<input type="range" id="mk_film_scrubber" min="0" max="' + (steps.length - 1) + '" value="0" class="mk-film-scrubber">' +
            '<select id="mk_film_speed" class="form-control form-control-sm mk-film-speed" title="Брзина">' +
            '<option value="800">0.8s</option>' +
            '<option value="1800" selected>1.8s</option>' +
            '<option value="3000">3s</option>' +
            '</select>' +
            '<label class="mk-film-path-toggle" title="Повежи тачке путањом">' +
            '<input type="checkbox" id="mk_film_path_cb" ' + (film.connectPath ? 'checked' : '') + '> путања' +
            '</label>' +
            '<button type="button" id="mk_film_pause" class="btn btn-sm btn-outline-secondary" title="Пауза / настави"><i class="bi bi-pause-fill"></i></button>' +
            '<button type="button" id="mk_film_stop" class="btn btn-sm btn-outline-danger" title="Заустави"><i class="bi bi-stop-fill"></i></button>' +
            '</div>' +
            '</div>';

        $('body').append(barHtml);

        function scheduleNext() {
            if (film.timerId) clearInterval(film.timerId);
            film.timerId = setInterval(function () {
                if (film.paused || !film.active) return;
                if (film.stepIndex + 1 < film.steps.length) {
                    renderFilmStep(film.stepIndex + 1);
                } else {
                    film.paused = true;
                    $('#mk_film_pause i').removeClass('bi-pause-fill').addClass('bi-play-fill');
                }
            }, film.speedMs);
        }

        $('#mk_film_close, #mk_film_stop').on('click', stopFilm);
        $('#mk_film_pause').on('click', function () {
            if (film.stepIndex >= film.steps.length - 1 && film.paused) {
                film.paused = false;
                renderFilmStep(0);
                $('#mk_film_pause i').removeClass('bi-play-fill').addClass('bi-pause-fill');
                return;
            }
            film.paused = !film.paused;
            $('#mk_film_pause i').toggleClass('bi-pause-fill', !film.paused).toggleClass('bi-play-fill', film.paused);
        });
        $('#mk_film_scrubber').on('input change', function () {
            renderFilmStep(parseInt($(this).val(), 10) || 0);
        });
        $('#mk_film_speed').on('change', function () {
            film.speedMs = parseInt($(this).val(), 10) || 1800;
            scheduleNext();
        });
        $('#mk_film_path_cb').on('change', function () {
            film.connectPath = $(this).is(':checked');
            renderFilmStep(film.stepIndex);
        });

        renderFilmStep(0);
        scheduleNext();
    }

    // ========================================================================
    // GeoJSON Export & Import
    // ========================================================================
    function exportActiveMapGeoJSON() {
        var activeMap = getActiveMap();
        if (!activeMap) {
            showStatus('Изаберите личну карту за извоз.', true);
            return;
        }
        var fc = {
            type: 'FeatureCollection',
            name: activeMap.name,
            features: activeMap.features || []
        };
        var blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        var safeName = (activeMap.name || 'moja-karta').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 50) || 'moja-karta';
        a.href = url;
        a.download = safeName + '.geojson';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        showStatus('GeoJSON фајл је преузет.', false);
    }

    function importGeoJSONFile(file) {
        if (!file) return;
        if (file.size > state.quota.maxBytes) {
            showStatus('Фајл је превелик за ваш тренутни лимит (' + Math.round(state.quota.maxBytes / 1024) + ' KB).', true);
            return;
        }
        var reader = new FileReader();
        reader.onload = function (ev) {
            try {
                var parsed = JSON.parse(ev.target.result);
                var rawFeatures = [];
                if (parsed && parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
                    rawFeatures = parsed.features;
                } else if (parsed && parsed.type === 'Feature' && parsed.geometry) {
                    rawFeatures = [parsed];
                } else if (parsed && parsed.type && parsed.coordinates) {
                    rawFeatures = [{ type: 'Feature', geometry: parsed, properties: {} }];
                } else {
                    showStatus('Неисправан GeoJSON фајл.', true);
                    return;
                }

                var activeMap = getActiveMap();
                if (!activeMap) {
                    var baseName = (file.name || 'Увезена карта').replace(/\.(geo)?json$/i, '').slice(0, 60) || 'Увезена карта';
                    activeMap = {
                        id: genId('map'),
                        name: baseName,
                        template: 'custom',
                        color: '#1565c0',
                        view: null,
                        features: []
                    };
                    state.maps.push(activeMap);
                    state.activeMapId = activeMap.id;
                }

                var validTypes = { Point: 1, LineString: 1, MultiLineString: 1, Polygon: 1, MultiPolygon: 1 };
                var added = 0;
                var remaining = state.quota.maxItems - getTotalFeatureCount();

                for (var i = 0; i < rawFeatures.length; i++) {
                    if (added >= remaining) break;
                    var rf = rawFeatures[i];
                    if (!rf || !rf.geometry || !validTypes[rf.geometry.type]) continue;
                    var p = rf.properties || {};
                    var title = String(p.title || p.name || p.naziv || p.TITLE || p.NAME || '').trim().slice(0, 120);
                    var desc = String(p.description || p.opis || p.desc || p.note || '').trim().slice(0, 2000);
                    var d0 = String(p.datum0 || p.pocetak || p.start || p.date || p.vri0 || '').trim().slice(0, 40);
                    var d1 = String(p.datum1 || p.kraj || p.end || p.vri1 || '').trim().slice(0, 40);
                    var col = /^#[0-9a-fA-F]{6}$/.test(p.color || p.stroke || p.fill || '') ? (p.color || p.stroke || p.fill) : (activeMap.color || '#e67e22');
                    var ic = (typeof p.icon === 'string' && /^[a-z0-9-]+$/i.test(p.icon)) ? p.icon : 'geo-alt-fill';

                    activeMap.features.push({
                        type: 'Feature',
                        geometry: rf.geometry,
                        properties: {
                            id: genId('f'),
                            title: title,
                            description: desc,
                            datum0: d0,
                            datum1: d1,
                            color: col,
                            icon: ic
                        }
                    });
                    added++;
                }

                if (added === 0) {
                    showStatus('Није пронађена ниједна подржана ставка (или је достигнут лимит).', true);
                    return;
                }

                state.layerVisible = true;
                renderActiveMapOnLeaflet(true);
                saveToServer({ maps: state.maps }, 'Увезено ставки: ' + added + (added < rawFeatures.length ? ' (остатак прескочен због лимита или типа).' : '.'));
            } catch (err) {
                showStatus('Грешка при читању GeoJSON фајла.', true);
            }
        };
        reader.readAsText(file, 'utf-8');
    }

    // ========================================================================
    // Startup Home View Application
    // ========================================================================
    function applyStartupHomeView(hasDeepLink) {
        var hv = state.homeView || {};
        if (hasDeepLink) {
            // Deep links always take precedence, just preselect map in state if any
            if (hv.autoOpenMapId) state.activeMapId = hv.autoOpenMapId;
            else if (state.maps.length > 0) state.activeMapId = state.maps[0].id;
            return;
        }

        if (hv.enabled && typeof karta !== 'undefined' && karta) {
            if (typeof hv.layersVisible === 'boolean') {
                global.layersVisible = hv.layersVisible;
            }
            if (hv.basemap && typeof global.setMapBasemap === 'function') {
                global.setMapBasemap(hv.basemap);
            } else if (hv.basemap) {
                global.pendingStartupBasemap = hv.basemap;
            }

            if (Number.isFinite(Number(hv.lat)) && Number.isFinite(Number(hv.lng)) && Number.isFinite(Number(hv.zoom))) {
                karta.setView([Number(hv.lat), Number(hv.lng)], Number(hv.zoom));
            }

            // Skip default Skadar / Dusan intro when user saved a custom home view
            if (global.skadarMarker && karta.hasLayer(global.skadarMarker)) {
                try { karta.removeLayer(global.skadarMarker); } catch (e) {}
            }
            if (global.vardilPolygon && karta.hasLayer(global.vardilPolygon)) {
                try { karta.removeLayer(global.vardilPolygon); } catch (e) {}
            }
        }

        if (hv.autoOpenMapId) {
            state.activeMapId = hv.autoOpenMapId;
            state.layerVisible = true;
            renderActiveMapOnLeaflet(!hv.enabled);
        } else if (state.maps.length > 0 && !state.activeMapId) {
            state.activeMapId = state.maps[0].id;
        }
    }

    function loadData() {
        if (state.loadingPromise) return state.loadingPromise;
        state.loadingPromise = $.getJSON('/api/user/my-maps')
            .done(function (res) {
                state.loaded = true;
                state.homeView = (res && res.home_view && typeof res.home_view === 'object') ? res.home_view : {};
                state.maps = (res && Array.isArray(res.maps)) ? res.maps : [];
                if (res && res.quota) state.quota = res.quota;
                if (!state.activeMapId && state.maps.length > 0) {
                    state.activeMapId = state.homeView.autoOpenMapId || state.maps[0].id;
                }
            })
            .always(function () {
                state.loadingPromise = null;
            });
        return state.loadingPromise;
    }

    // ========================================================================
    // Panel UI Rendering (inside sections/korisnik.html -> #korisnik_mojakarta_podaci)
    // ========================================================================
    function renderPanelUI() {
        var $root = $('#korisnik_mojakarta_podaci');
        if (!$root.length) return;

        // 1. Quota badge
        var total = getTotalFeatureCount();
        $('#mk_quota_badge').text(total + ' / ' + state.quota.maxItems + ' ставки (' + state.quota.label + ')');

        // 2. Basemap selector
        var curBase = global.currentBasemap || 'teren';
        $('#mk_basemap_pills .mk-basemap-btn').removeClass('active');
        $('#mk_basemap_pills .mk-basemap-btn[data-basemap="' + curBase + '"]').addClass('active');

        // 3. Home view summary
        var hv = state.homeView || {};
        if (hv.enabled && Number.isFinite(Number(hv.lat)) && Number.isFinite(Number(hv.lng))) {
            var bLabel = BASEMAP_LABELS[hv.basemap || 'teren'] || 'Терен';
            $('#mk_home_summary').html(
                '<i class="bi bi-check-circle-fill text-success mr-1"></i>Сачуван почетни поглед: <strong>' +
                bLabel + '</strong>, увећање <strong>' + hv.zoom + '</strong>'
            );
            $('#mk_reset_home_btn').show();
        } else {
            $('#mk_home_summary').text('Тренутно се користи подразумевани почетни приказ (Скадар).');
            $('#mk_reset_home_btn').hide();
        }

        // 4. Templates vs Active Maps view
        var hasMaps = state.maps.length > 0;
        $('#mk_templates_box').toggle(!hasMaps || $('#mk_templates_box').data('forceShow') === true);
        $('#mk_workspace_box').toggle(hasMaps);

        if (!hasMaps) return;

        // Ensure activeMapId is valid
        if (!getActiveMap()) {
            state.activeMapId = state.maps[0].id;
        }
        var activeMap = getActiveMap();

        // Populate map select dropdown
        var $sel = $('#mk_map_select').empty();
        state.maps.forEach(function (m) {
            var cnt = Array.isArray(m.features) ? m.features.length : 0;
            $sel.append($('<option>').val(m.id).text(m.name + ' (' + cnt + ')'));
        });
        $sel.val(activeMap.id);

        // Toggle states
        $('#mk_visible_checkbox').prop('checked', state.layerVisible);
        $('#mk_auto_open_checkbox').prop('checked', Boolean(state.homeView && state.homeView.autoOpenMapId === activeMap.id));
        $('#mojakarta_alat_checkbox').prop('checked', state.drawingActive);

        // Film button state
        var dated = getDatedFeatures(activeMap);
        var $filmBtn = $('#mk_play_film_btn');
        if (dated.length >= 2) {
            var minYear = formatDateShort(dated[0].start);
            var maxYear = formatDateShort(dated[dated.length - 1].end || dated[dated.length - 1].start);
            $filmBtn.prop('disabled', false).attr('title', 'Пусти хронолошки филм (' + dated.length + ' ставки)');
            $('#mk_map_stats').text(activeMap.features.length + ' ставки · ' + minYear + ' – ' + maxYear);
        } else {
            $filmBtn.prop('disabled', true).attr('title', 'Додајте датум на бар 2 ставке за филм');
            $('#mk_map_stats').text(activeMap.features.length + ' ставки (додајте датуме за филм)');
        }

        // Feature list (clean vertical mobile-friendly cards)
        var $list = $('#mk_features_list').empty();
        if (!activeMap.features || activeMap.features.length === 0) {
            $list.html('<div class="mk-empty-hint">Ова карта је празна. Укључите <strong>алат</strong> на дугме изнад (појавиће се са лијеве стране карте) и нацртајте прву тачку, линију или полигон на карти (или увезите GeoJSON).</div>');
        } else {
            activeMap.features.forEach(function (f) {
                var p = f.properties || {};
                var gType = f.geometry ? f.geometry.type : 'Point';
                var typeIcon = gType === 'Point' ? ('bi-' + (p.icon || 'geo-alt-fill')) : (gType.indexOf('Line') !== -1 ? 'bi-slash-lg' : 'bi-pentagon-fill');
                var range = formatDateRange(p.datum0, p.datum1);
                var titleHtml = p.title ? escapeHtml(p.title) : '&nbsp;';
                var itemColor = escapeHtml(p.color || activeMap.color || '#e67e22');
                var $card = $(
                    '<div class="mk-feature-card" data-fid="' + escapeHtml(p.id) + '" style="border-left: 3px solid ' + itemColor + ';">' +
                    '<span class="mk-feature-icon"><i class="bi ' + typeIcon + '" style="color:' + itemColor + ' !important;"></i></span>' +
                    '<div class="mk-feature-info">' +
                    '<div class="mk-feature-title">' + titleHtml + '</div>' +
                    (range ? '<div class="mk-feature-date">' + escapeHtml(range) + '</div>' : '') +
                    '</div>' +
                    '<button type="button" class="btn btn-sm btn-link text-danger p-0 px-1 mk-feature-del" title="Обриши"><i class="bi bi-x-lg"></i></button>' +
                    '</div>'
                );
                $card.on('click', function (ev) {
                    if ($(ev.target).closest('.mk-feature-del').length) return;
                    focusFeatureOnMap(p.id);
                });
                $card.find('.mk-feature-del').on('click', function (ev) {
                    ev.stopPropagation();
                    var delLabel = p.title ? ('ставку „' + p.title + '“') : 'ову ставку';
                    if (!confirm('Обрисати ' + delLabel + '?')) return;
                    activeMap.features = activeMap.features.filter(function (item) {
                        return !(item.properties && item.properties.id === p.id);
                    });
                    renderActiveMapOnLeaflet(false);
                    saveToServer({ maps: state.maps }, 'Ставка обрисана.');
                });
                $list.append($card);
            });
        }
    }

    function focusFeatureOnMap(featureId) {
        if (!state.layerVisible) {
            state.layerVisible = true;
            renderActiveMapOnLeaflet(false);
            $('#mk_visible_checkbox').prop('checked', true);
        }
        var isMobile = window.innerWidth <= 768;
        if (isMobile) {
            $('#section-content').removeClass('in');
        }
        var panelOpenDesktop = !isMobile && $('#section-content').hasClass('in');
        var rightPad = panelOpenDesktop ? ($('#section-content').outerWidth() || 460) : 0;

        var grp = ensurePersonalLayer();
        grp.eachLayer(function (lyr) {
            if (lyr._mkFeatureId === featureId) {
                karta.closePopup();
                var targetZoom = karta.getZoom();
                var ll = null;
                if (typeof lyr.getLatLng === 'function') {
                    ll = lyr.getLatLng();
                } else if (typeof lyr.getBounds === 'function') {
                    var b = lyr.getBounds();
                    if (b && b.isValid()) ll = b.getCenter();
                }
                if (ll) {
                    if (rightPad > 0) {
                        var pt = karta.project(ll, targetZoom);
                        var shifted = karta.unproject(L.point(pt.x + rightPad / 2, pt.y), targetZoom);
                        karta.setView(shifted, targetZoom, { animate: false });
                    } else {
                        karta.setView(ll, targetZoom, { animate: false });
                    }
                }
                setTimeout(function () {
                    lyr.openPopup();
                }, 40);
            }
        });
    }

    function createMapFromTemplate(tplId) {
        if (state.maps.length >= state.quota.maxMaps) {
            showStatus('Достигнут је максималан број личних карата (' + state.quota.maxMaps + ').', true);
            return;
        }
        var tpl = TEMPLATES[TEMPLATES.length - 1];
        for (var i = 0; i < TEMPLATES.length; i++) {
            if (TEMPLATES[i].id === tplId) { tpl = TEMPLATES[i]; break; }
        }
        var name = tpl.id === 'custom'
            ? (prompt('Назив нове личне карте:', 'Моја карта') || '').trim()
            : tpl.name;
        if (!name) return;

        var newMap = {
            id: genId('map'),
            name: name.slice(0, 80),
            template: tpl.id,
            color: tpl.color,
            view: null,
            features: []
        };
        state.maps.push(newMap);
        state.activeMapId = newMap.id;
        state.layerVisible = true;
        $('#mk_templates_box').data('forceShow', false);
        renderActiveMapOnLeaflet(false);
        saveToServer({ maps: state.maps }, 'Креирана је карта „' + newMap.name + '“.');
    }

    function bindPanelUI() {
        var $root = $('#korisnik_mojakarta_podaci');
        if (!$root.length) return;

        // Render starter template buttons once
        var $tplGrid = $('#mk_templates_grid').empty();
        TEMPLATES.forEach(function (t) {
            var $btn = $(
                '<button type="button" class="mk-tpl-card" data-tpl="' + t.id + '" style="border-left: 4px solid ' + t.color + ';">' +
                '<span class="mk-tpl-emoji" aria-hidden="true">' + (t.emoji || '📍') + '</span>' +
                '<span class="mk-tpl-text"><strong>' + escapeHtml(t.name) + '</strong><small>' + escapeHtml(t.hint) + '</small></span>' +
                '</button>'
            );
            $btn.on('click', function () { createMapFromTemplate(t.id); });
            $tplGrid.append($btn);
        });

        // Link to Podrska -> Drustvene mreze (same pattern as karta.js)
        $('#mk_open_podrska_mreze').off('click').on('click', function (e) {
            e.preventDefault();
            var expandMreze = function () {
                var $mreze = $('#podrska_drustvene_mreze_sadrzaj');
                if ($mreze.length) {
                    if (!$mreze.hasClass('show')) {
                        $mreze.collapse('show');
                    }
                    var headerEl = document.getElementById('podrska_drustvene_mreze');
                    if (headerEl && typeof headerEl.scrollIntoView === 'function') {
                        headerEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }
            };
            $('.izbor[title2="podrska"]').trigger('click');
            setTimeout(expandMreze, 380);
        });

        // Basemap pills
        $('#mk_basemap_pills .mk-basemap-btn').off('click').on('click', function () {
            var key = $(this).data('basemap');
            if (typeof global.setMapBasemap === 'function') {
                global.setMapBasemap(key);
            }
            renderPanelUI();
        });

        // Keep basemap pills synced if user clicks top-left #promjena_karte
        $(document).off('karta:basemapChanged.mojakarta').on('karta:basemapChanged.mojakarta', function () {
            renderPanelUI();
        });

        // Save current viewport as home view
        $('#mk_save_home_btn').off('click').on('click', function () {
            if (typeof karta === 'undefined' || !karta) return;
            var center = karta.getCenter();
            var nextHv = $.extend({}, state.homeView, {
                enabled: true,
                lat: Math.round(center.lat * 1e6) / 1e6,
                lng: Math.round(center.lng * 1e6) / 1e6,
                zoom: karta.getZoom(),
                basemap: global.currentBasemap || 'teren',
                layersVisible: Boolean(global.layersVisible)
            });
            saveToServer({ home_view: nextHv }, 'Почетни поглед је сачуван!');
        });

        // Reset home view to default
        $('#mk_reset_home_btn').off('click').on('click', function () {
            $.ajax({ url: '/api/user/my-maps/home-view', type: 'DELETE' })
                .done(function () {
                    state.homeView = {};
                    showStatus('Враћено на подразумевани почетни приказ.', false);
                    renderPanelUI();
                })
                .fail(function () {
                    showStatus('Грешка при враћању почетног приказа.', true);
                });
        });

        // Map selector
        $('#mk_map_select').off('change').on('change', function () {
            stopFilm();
            state.activeMapId = $(this).val();
            state.layerVisible = true;
            renderActiveMapOnLeaflet(true);
            renderPanelUI();
        });

        // New map / Ideas & templates buttons (toggles templates picker)
        $('#mk_new_map_btn, #mk_show_templates_btn').off('click').on('click', function (e) {
            e.preventDefault();
            var cur = $('#mk_templates_box').data('forceShow') === true;
            var next = !cur;
            $('#mk_templates_box').data('forceShow', next);
            renderPanelUI();
            if (next) {
                var el = document.getElementById('mk_templates_box');
                if (el && typeof el.scrollIntoView === 'function') {
                    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        });

        // Rename active map
        $('#mk_rename_map_btn').off('click').on('click', function () {
            var activeMap = getActiveMap();
            if (!activeMap) return;
            var nextName = prompt('Нови назив карте:', activeMap.name);
            if (!nextName || !nextName.trim()) return;
            activeMap.name = nextName.trim().slice(0, 80);
            saveToServer({ maps: state.maps }, 'Назив карте је промењен.');
        });

        // Delete active map
        $('#mk_delete_map_btn').off('click').on('click', function () {
            var activeMap = getActiveMap();
            if (!activeMap) return;
            if (!confirm('Обрисати целу личну карту „' + activeMap.name + '“ и све њене ставке?')) return;
            stopFilm();
            setDrawingActive(false);
            state.maps = state.maps.filter(function (m) { return m.id !== activeMap.id; });
            state.activeMapId = state.maps.length ? state.maps[0].id : null;
            if (state.homeView && state.homeView.autoOpenMapId === activeMap.id) {
                state.homeView.autoOpenMapId = null;
            }
            renderActiveMapOnLeaflet(false);
            saveToServer({ maps: state.maps, home_view: state.homeView }, 'Карта је обрисана.');
        });

        // Show/hide layer checkbox
        $('#mk_visible_checkbox').off('change').on('change', function () {
            state.layerVisible = $(this).is(':checked');
            renderActiveMapOnLeaflet(false);
        });

        // Auto-open on startup checkbox
        $('#mk_auto_open_checkbox').off('change').on('change', function () {
            var activeMap = getActiveMap();
            if (!activeMap) return;
            var checked = $(this).is(':checked');
            var nextHv = $.extend({}, state.homeView, {
                autoOpenMapId: checked ? activeMap.id : null
            });
            saveToServer({ home_view: nextHv }, checked ? 'Ова карта ће се аутоматски отварати при уласку.' : 'Аутоматско отварање је искључено.');
        });

        // Draw tool checkbox ("алат" — same familiar pattern as Teme!)
        $('#mojakarta_alat_checkbox').off('change').on('change', function () {
            setDrawingActive($(this).is(':checked'));
        });

        // Play film button
        $('#mk_play_film_btn').off('click').on('click', function () {
            startFilm();
        });

        // Export & Import GeoJSON
        $('#mk_export_geojson_btn').off('click').on('click', exportActiveMapGeoJSON);
        $('#mk_import_geojson_btn').off('click').on('click', function () {
            $('#mk_import_geojson_input').val('').trigger('click');
        });
        $('#mk_import_geojson_input').off('change').on('change', function () {
            if (this.files && this.files[0]) {
                importGeoJSONFile(this.files[0]);
            }
        });

        if (state.loaded) {
            renderPanelUI();
        } else {
            loadData().done(renderPanelUI);
        }
    }

    global.MyMaps = {
        loadAndApplyStartup: function (hasDeepLink) {
            return loadData().done(function () {
                applyStartupHomeView(hasDeepLink);
                renderPanelUI();
            });
        },
        bindPanelUI: bindPanelUI,
        isDrawingActive: function () { return state.drawingActive; },
        setDrawingActive: setDrawingActive,
        stopFilm: stopFilm
    };
})(window, window.jQuery);
