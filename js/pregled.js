(function () {
    'use strict';

    // Preserve current preview path on all login CTA links so users return to the exact item/set after signing in
    var currentLoginUrl = '/';
    var loggedInBackUrl = '/karta.html';
    var isViewerLoggedIn = false;
    try {
        var curParams = new URLSearchParams(window.location.search || '');
        var cleanNextPath = window.location.pathname || '';
        var pMatch = cleanNextPath.match(/^\/p\/(\d+)\/(\d+)\/[a-f0-9]+/i);
        var sMatch = cleanNextPath.match(/^\/s\/([a-z0-9-]+)/i);
        if (pMatch) loggedInBackUrl = '/karta.html?open=p:' + pMatch[1] + ':' + pMatch[2];
        else if (sMatch) loggedInBackUrl = '/karta.html?open=s:' + sMatch[1].toLowerCase();

        if (curParams.get('autoplay') === '1') {
            cleanNextPath += '?autoplay=1';
        }
        if (/^\/(p\/\d+\/\d+\/[a-f0-9]+|s\/[a-z0-9-]+)/i.test(cleanNextPath)) {
            currentLoginUrl = '/?next=' + encodeURIComponent(cleanNextPath);
        }
        var loginLinks = document.querySelectorAll('a[data-login-cta="1"]');
        for (var li = 0; li < loginLinks.length; li++) {
            loginLinks[li].setAttribute('href', currentLoginUrl);
        }

        // If the viewer is already logged in (e.g. clicked "Филм" from the main map), show "Назад на пуну карту" instead of "Пријави се"
        fetch('/api/check-auth', { credentials: 'same-origin' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (auth) {
                if (auth && auth.user) {
                    isViewerLoggedIn = true;
                    var ctas = document.querySelectorAll('a[data-login-cta="1"]');
                    for (var ci = 0; ci < ctas.length; ci++) {
                        ctas[ci].setAttribute('href', loggedInBackUrl);
                        if (ci === 0) {
                            ctas[ci].innerHTML = '<i class="bi bi-arrow-left"></i> <span class="cta-full">Назад на пуну карту</span><span class="cta-short">На карту</span>';
                        } else {
                            ctas[ci].innerHTML = '<i class="bi bi-compass"></i> Назад на пуну карту';
                        }
                    }
                    var footerHint = document.getElementById('pregled_footer_hint');
                    if (footerHint) {
                        footerHint.textContent = 'Пријављени сте. Вратите се на пуну карту за све описе, изворе, мишљења и претрагу.';
                    }
                }
            })
            .catch(function () {});
    } catch (e) {}

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function linkifyIzvor(text) {
        var escaped = escapeHtml(text || '');
        return escaped.replace(/(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi, function (url) {
            var href = /^https?:\/\//i.test(url) ? url : 'https://' + url;
            return '<a href="' + href + '" target="_blank" rel="noopener noreferrer" style="color:#c87800;text-decoration:underline;">' + url + '</a>';
        });
    }

    function formatDate(dateStr) {
        if (!dateStr) return '';
        if (window.HistoricalDate && typeof window.HistoricalDate.formatForDisplay === 'function') {
            var formatted = window.HistoricalDate.formatForDisplay(dateStr, false);
            if (formatted) return formatted;
        }
        var datePart = String(dateStr).split('T')[0];
        var parts = datePart.split('-');
        if (parts.length === 3) {
            return parts[2] + '.' + parts[1] + '.' + parts[0] + '.';
        }
        return datePart;
    }

    function formatCommentDate(iso) {
        if (!iso) return '';
        try {
            return new Date(iso).toLocaleDateString('sr-RS').replace(/\/$/, '') + '.';
        } catch (e) {
            return '';
        }
    }

    function makeIcon(temaId, razredIdx, broj, koristiBroj) {
        var iconUrl = '/ikone/' + encodeURIComponent(temaId) + '/' + encodeURIComponent(razredIdx || 0) + '.png';
        var n = parseInt(broj, 10) || 1;
        if (!koristiBroj || n <= 1) {
            return L.icon({
                iconUrl: iconUrl,
                iconSize: [32, 37],
                iconAnchor: [16, 37],
                popupAnchor: [0, -32]
            });
        }
        var scale = Math.min(1.7, 1 + 0.14 * Math.log10(n));
        var w = Math.round(32 * scale);
        var h = Math.round(37 * scale);
        var label = n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
        return L.divIcon({
            className: 'karta-weighted-icon',
            html: '<div style="position:relative;width:' + w + 'px;height:' + h + 'px;">' +
                '<img src="' + iconUrl + '" style="width:' + w + 'px;height:' + h + 'px;display:block;" onerror="this.src=\'/slike/icon.png\'" />' +
                '<span style="position:absolute;right:-5px;bottom:-3px;background:#222;color:#fff;font-size:10px;font-weight:700;padding:1px 4px;border-radius:7px;border:1px solid #fff;">' + label + '</span>' +
                '</div>',
            iconSize: [w, h],
            iconAnchor: [Math.round(w / 2), h],
            popupAnchor: [0, -Math.round(h * 0.8)]
        });
    }

    // Initialize Leaflet map with Mapbox (same as karta.html), falling back to OSM/Esri if token unavailable
    var streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
    });
    var satLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18,
        attribution: '&copy; Esri World Imagery'
    });

    var map = L.map('pregled_map', {
        center: [44.0, 20.5],
        zoom: 7,
        zoomControl: true
    });

    var activeBaseLayer = null;
    var isSat = false;

    function applyBaseLayer() {
        var nextLayer = isSat ? satLayer : streetLayer;
        if (activeBaseLayer && map.hasLayer(activeBaseLayer)) {
            map.removeLayer(activeBaseLayer);
        }
        nextLayer.addTo(map);
        activeBaseLayer = nextLayer;
    }

    var mapboxReadyPromise = fetch('/api/public/mapbox')
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (cfg) {
            if (cfg && cfg.tokenDefault) {
                streetLayer = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(cfg.tokenDefault), {
                    tileSize: 512,
                    zoomOffset: -1,
                    maxZoom: 19,
                    attribution: '&copy; Mapbox &copy; OpenStreetMap'
                });
                satLayer = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(cfg.tokenDefault), {
                    tileSize: 512,
                    zoomOffset: -1,
                    maxZoom: 19,
                    attribution: '&copy; Mapbox &copy; OpenStreetMap'
                });
            }
            applyBaseLayer();
        })
        .catch(function () {
            applyBaseLayer();
        });

    var smallPolygonHelpers = [];

    function clearSmallPolygonHelpers() {
        for (var i = 0; i < smallPolygonHelpers.length; i++) {
            var h = smallPolygonHelpers[i];
            map.off('zoomend', h.update);
            if (h.marker && map.hasLayer(h.marker)) {
                map.removeLayer(h.marker);
            }
        }
        smallPolygonHelpers = [];
    }

    function attachSmallPolygonHelper(layer, temaId, razredIdx, broj, koristiBroj, popupHtml) {
        if (Number(temaId) === 6 || typeof layer.getBounds !== 'function') return;
        var helper = { marker: null, update: null };
        var SMALL_POLY_PX = 36;
        helper.update = function () {
            if (!map.hasLayer(layer)) {
                if (helper.marker && map.hasLayer(helper.marker)) {
                    map.removeLayer(helper.marker);
                }
                return;
            }
            var bounds = layer.getBounds();
            if (!bounds || !bounds.isValid()) return;
            var nw = map.latLngToContainerPoint(bounds.getNorthWest());
            var se = map.latLngToContainerPoint(bounds.getSouthEast());
            var maxDimPx = Math.max(Math.abs(se.x - nw.x), Math.abs(se.y - nw.y));
            if (maxDimPx < SMALL_POLY_PX) {
                if (!helper.marker) {
                    helper.marker = L.marker(bounds.getCenter(), {
                        icon: makeIcon(temaId, razredIdx, broj, koristiBroj)
                    });
                    if (popupHtml) {
                        helper.marker.bindPopup(popupHtml);
                    }
                }
                if (!map.hasLayer(helper.marker)) {
                    helper.marker.addTo(map);
                }
            } else if (helper.marker && map.hasLayer(helper.marker)) {
                map.removeLayer(helper.marker);
            }
        };
        map.on('zoomend', helper.update);
        smallPolygonHelpers.push(helper);
        setTimeout(helper.update, 0);
    }

    var toggleBtn = document.getElementById('pregled_toggle_layer');
    var layerLabel = document.getElementById('pregled_layer_label');
    if (toggleBtn) {
        toggleBtn.addEventListener('click', function () {
            isSat = !isSat;
            layerLabel.textContent = isSat ? 'Карта' : 'Сателит';
            applyBaseLayer();
        });
    }

    var panel = document.getElementById('pregled_panel');
    var closeBtn = document.getElementById('pregled_close_btn');
    var reopenBtn = document.getElementById('pregled_reopen_btn');
    var reopenLabel = document.getElementById('pregled_reopen_label');

    function setPanelCollapsed(collapsed) {
        if (collapsed) {
            panel.classList.add('collapsed');
            reopenBtn.classList.add('visible');
        } else {
            panel.classList.remove('collapsed');
            reopenBtn.classList.remove('visible');
        }
    }

    closeBtn.addEventListener('click', function () { setPanelCollapsed(true); });
    reopenBtn.addEventListener('click', function () { setPanelCollapsed(false); });

    function renderCommentsHtml(comments) {
        var list = Array.isArray(comments) ? comments : [];
        var html = '<div class="pregled-comments-section">';
        html += '<div class="pregled-comments-title"><i class="bi bi-chat-dots"></i> Мишљења (' + list.length + ')</div>';

        if (list.length === 0) {
            html += '<div class="pregled-empty-comments">Још увијек нема мишљења за ову ставку. Пријавите се да оставите прво мишљење.</div>';
        } else {
            // Order top-level comments and their replies cleanly
            var byParent = {};
            var roots = [];
            list.forEach(function (c) {
                if (c.parent) {
                    if (!byParent[c.parent]) byParent[c.parent] = [];
                    byParent[c.parent].push(c);
                } else {
                    roots.push(c);
                }
            });

            function renderOne(c, isReply) {
                var ringClass = c.avatar_ring === 'gold' ? ' ring-gold' : (c.avatar_ring === 'silver' ? ' ring-silver' : '');
                var pic = c.profile_picture_url || '/slike/user-icon.png';
                if (pic && !pic.startsWith('/') && !/^https?:\/\//i.test(pic)) {
                    pic = '/' + pic;
                }
                var out = '<div class="pregled-comment-item' + (isReply ? ' reply' : '') + '">';
                out += '<img class="pregled-comment-avatar' + ringClass + '" src="' + escapeHtml(pic) + '" alt="" onerror="this.src=\'/slike/user-icon.png\'">';
                out += '<div class="pregled-comment-content">';
                out += '<div class="pregled-comment-head">' +
                    '<span class="pregled-comment-author">' + escapeHtml(c.fullname || 'Корисник') + '</span>' +
                    '<span class="pregled-comment-date">' + escapeHtml(formatCommentDate(c.created)) + '</span>' +
                    '</div>';
                out += '<div class="pregled-comment-text">' + escapeHtml(c.content || '') + '</div>';
                if ((c.upvote_count || 0) > 0 || (c.downvote_count || 0) > 0) {
                    out += '<div class="pregled-comment-votes">' +
                        '<span><i class="bi bi-hand-thumbs-up"></i> ' + (c.upvote_count || 0) + '</span>' +
                        '<span><i class="bi bi-hand-thumbs-down"></i> ' + (c.downvote_count || 0) + '</span>' +
                        '</div>';
                }
                out += '</div></div>';
                return out;
            }

            roots.forEach(function (root) {
                html += renderOne(root, false);
                var replies = byParent[root.id] || [];
                replies.forEach(function (rep) {
                    html += renderOne(rep, true);
                });
            });
        }

        html += '</div>';
        return html;
    }

    function renderPointMode(data) {
        var titleText = [data.vrsta, data.podvrsta].filter(Boolean).join(' — ') || data.temaNaziv || 'Ставка на карти';
        document.getElementById('pregled_title').textContent = titleText;
        document.getElementById('pregled_meta').textContent = (data.temaNaziv ? 'Тема: ' + data.temaNaziv : '') + ' • ID #' + data.id;
        document.getElementById('pregled_top_sub').textContent = data.temaNaziv || 'Јавни преглед ставке';
        reopenLabel.textContent = 'Детаљи и мишљења (' + ((data.comments && data.comments.length) || 0) + ')';

        var vrem = String(data.vremenski) === '1' ? 'одређено' : 'неодређено';
        var pros = String(data.prostorno) === '1' ? 'одређено' : 'неодређено';

        var bodyHtml = '';
        if (data.razred) bodyHtml += '<span class="pregled-badge">' + escapeHtml(data.razred) + '</span>';
        if (data.vrsta) bodyHtml += '<span class="pregled-badge">' + escapeHtml(data.vrsta) + '</span>';
        if (data.podvrsta) bodyHtml += '<span class="pregled-badge">' + escapeHtml(data.podvrsta) + '</span>';

        if (data.koristiBroj || Number(data.broj) > 1) {
            bodyHtml += '<div class="pregled-field"><span class="pregled-field-label">Број:</span> ' + (Number(data.broj) || 1).toLocaleString('sr-RS') + '</div>';
        }
        if (data.vrijeme0 || data.vrijeme1) {
            bodyHtml += '<div class="pregled-field"><span class="pregled-field-label">Вријеме:</span> ' +
                escapeHtml(formatDate(data.vrijeme0)) + (data.vrijeme1 ? ' — ' + escapeHtml(formatDate(data.vrijeme1)) : '') +
                ' <span style="color:#666;font-size:0.8rem;">(' + vrem + ')</span></div>';
        }
        bodyHtml += '<div class="pregled-field"><span class="pregled-field-label">Просторно:</span> ' + pros + '</div>';

        if (data.opis) {
            bodyHtml += '<div class="pregled-opis-box">' + escapeHtml(data.opis) + '</div>';
        }
        if (data.izvor) {
            bodyHtml += '<div class="pregled-field"><span class="pregled-field-label">Извор:</span> ' + linkifyIzvor(data.izvor) + '</div>';
        }
        if (data.zapisNaziv) {
            bodyHtml += '<div class="pregled-field"><span class="pregled-field-label">Повезан запис:</span> ' + escapeHtml(data.zapisNaziv) +
                ' <span style="color:#777;font-size:0.78rem;">(доступно након пријаве)</span></div>';
        }

        bodyHtml += renderCommentsHtml(data.comments);
        document.getElementById('pregled_body').innerHTML = bodyHtml;

        // Render geometry on map
        if (data.geometry) {
            var feat = {
                type: 'Feature',
                geometry: data.geometry,
                properties: { id: data.id }
            };
            var layer = L.geoJSON(feat, {
                style: function () {
                    return {
                        color: data.boja || '#3388ff',
                        weight: 3,
                        fillOpacity: 0.22
                    };
                },
                pointToLayer: function (feature, latlng) {
                    return L.marker(latlng, {
                        icon: makeIcon(data.temaId, data.razredIdx, data.broj, data.koristiBroj)
                    });
                }
            }).addTo(map);

            try {
                var bounds = layer.getBounds();
                if (bounds && bounds.isValid()) {
                    if (data.geometry.type === 'Point') {
                        map.setView(bounds.getCenter(), 13);
                    } else {
                        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 13 });
                    }
                }
            } catch (e) { }
        }
    }

    function renderSetMode(data) {
        document.getElementById('pregled_title').textContent = data.naslov || data.temaNaziv || 'Јавни приказ';
        document.getElementById('pregled_meta').textContent = (data.temaNaziv ? 'Тема: ' + data.temaNaziv + ' • ' : '') +
            'Приказано ставки: ' + (data.brojStavki || 0).toLocaleString('sr-RS');
        var countSuffix = ' (' + (data.brojStavki || 0) + ')';
        var topTitle = data.naslov || data.temaNaziv || 'Јавни приказ';
        document.getElementById('pregled_top_sub').textContent = topTitle.endsWith(countSuffix) ? topTitle : (topTitle + countSuffix);
        reopenLabel.textContent = 'О приказу (' + (data.brojStavki || 0) + ')';

        var bodyHtml = '';
        if (data.opis) {
            bodyHtml += '<div class="pregled-opis-box">' + escapeHtml(data.opis) + '</div>';
        }
        bodyHtml += '<div class="pregled-field">' +
            '<span class="pregled-badge"><i class="bi bi-geo-alt-fill"></i> ' + (data.brojStavki || 0).toLocaleString('sr-RS') + ' ставки на карти</span>' +
            (data.temaNaziv ? '<span class="pregled-badge">' + escapeHtml(data.temaNaziv) + '</span>' : '') +
            '</div>';
        bodyHtml += '<p style="font-size:0.84rem;color:#444;margin-top:8px;">' +
            'Кликните на било коју тачку или област на карти за преглед основних података. ' +
            (data.punOpis
                ? 'За претрагу других тема, филтере, мишљења и додавање нових ставки, пријавите се бесплатно.'
                : 'За пун опис, изворе, мишљења и претрагу свих тема, пријавите се бесплатно у 1 клик.') +
            '</p>';
        document.getElementById('pregled_body').innerHTML = bodyHtml;

        var opts = data.options || { razred: [], vrsta: [], podvrsta: [] };
        var colors = data.colors || { razred: [], vrsta: [], podvrsta: [] };
        var features = Array.isArray(data.features) ? data.features : [];

        // Populate caches used by js/borders.js so border theme (ID 6) renders identically to karta.html
        window.themeOptionsCache = window.themeOptionsCache || {};
        window.themeOptionColorsCache = window.themeOptionColorsCache || {};
        window.themeOptionsCache[String(data.temaId)] = [
            opts.razred || [],
            opts.vrsta || [],
            opts.podvrsta || []
        ];
        window.themeOptionColorsCache[String(data.temaId)] = colors;
        var isBorder = typeof window.isBorderTheme === 'function' && window.isBorderTheme(data.temaId);

        var hasPoints = features.some(function (f) { return f.geometry && f.geometry.type === 'Point'; });
        var hasShapes = features.some(function (f) { return f.geometry && f.geometry.type !== 'Point'; });

        var pointFeatures = features.filter(function (f) { return f.geometry && f.geometry.type === 'Point'; });
        var shapeFeatures = features.filter(function (f) { return f.geometry && f.geometry.type !== 'Point'; });

        function buildFeaturePopup(feature) {
            var p = feature.properties || {};
            var razLabel = (opts.razred && opts.razred[p.r]) ? opts.razred[p.r] : '';
            var vrsLabel = (opts.vrsta && opts.vrsta[p.v]) ? opts.vrsta[p.v] : '';
            var podLabel = (opts.podvrsta && opts.podvrsta[p.p]) ? opts.podvrsta[p.p] : '';
            var header = [vrsLabel, podLabel].filter(Boolean).join(' — ') || razLabel || ('Ставка #' + p.id);

            var html = '<div style="max-width:260px;font-size:0.84rem;line-height:1.4;">';
            html += '<div style="font-weight:700;color:#1c222d;margin-bottom:4px;">' + escapeHtml(header) + '</div>';
            if (razLabel && razLabel !== header) {
                html += '<div style="font-size:0.75rem;color:#666;margin-bottom:3px;">' + escapeHtml(razLabel) + '</div>';
            }
            if (p.v0 || p.v1) {
                html += '<div style="font-size:0.76rem;color:#555;margin-bottom:4px;"><b>Вријеме:</b> ' +
                    escapeHtml(formatDate(p.v0)) + (p.v1 ? ' — ' + escapeHtml(formatDate(p.v1)) : '') + '</div>';
            }
            if (data.koristiBroj && Number(p.b) > 1) {
                html += '<div style="font-size:0.76rem;color:#555;margin-bottom:4px;"><b>Број:</b> ' + Number(p.b).toLocaleString('sr-RS') + '</div>';
            }
            if (p.o) {
                html += '<div style="margin:5px 0;color:#2b2b2b;">' + escapeHtml(p.o) + '</div>';
            }
            if (data.punOpis && p.izv) {
                html += '<div style="font-size:0.75rem;color:#555;margin-top:4px;"><b>Извор:</b> ' + linkifyIzvor(p.izv) + '</div>';
            }
            if (isViewerLoggedIn) {
                html += '<a href="' + loggedInBackUrl + '" class="pregled-popup-cta">Назад на пуну карту</a>';
            } else if (!data.punOpis) {
                html += '<a href="' + currentLoginUrl + '" class="pregled-popup-cta">Пријави се за пун опис и изворе</a>';
            } else {
                html += '<a href="' + currentLoginUrl + '" class="pregled-popup-cta">Отвори у КАРТА.СРБ</a>';
            }
            html += '</div>';
            return html;
        }

        var activeShapeLayer = null;
        var activeClusterGroup = null;
        var pointMarkerById = new Map();
        var visiblePointIds = new Set();

        // Pre-build markers once for all point features so film playback is instant and flicker-free
        features.forEach(function (feature) {
            if (!feature.geometry || feature.geometry.type !== 'Point') return;
            var coords = feature.geometry.coordinates;
            if (!Array.isArray(coords) || coords.length < 2) return;
            var p = feature.properties || {};
            var m = L.marker([coords[1], coords[0]], {
                icon: makeIcon(data.temaId, p.r, p.b, data.koristiBroj)
            });
            m.bindPopup(buildFeaturePopup(feature));
            pointMarkerById.set(p.id, m);
        });

        function renderFeatureSubset(subsetFeatures, shouldFitBounds) {
            var shps = subsetFeatures.filter(function (f) { return f.geometry && f.geometry.type !== 'Point'; });
            var pts = subsetFeatures.filter(function (f) { return f.geometry && f.geometry.type === 'Point'; });
            var boundsAcc = L.latLngBounds([]);

            // Update shapes (borders/polygons/lines)
            clearSmallPolygonHelpers();
            if (activeShapeLayer) {
                map.removeLayer(activeShapeLayer);
                activeShapeLayer = null;
            }
            if (isBorder && typeof window.clearBorderOuterOutlines === 'function') {
                window.clearBorderOuterOutlines(map);
            }
            if (shps.length > 0) {
                var orderedShps = shps;
                if (isBorder && typeof window.getBorderStatusRank === 'function') {
                    orderedShps = shps.slice().sort(function (a, b) {
                        return window.getBorderStatusRank(a, data.temaId) - window.getBorderStatusRank(b, data.temaId);
                    });
                }
                activeShapeLayer = L.geoJSON({ type: 'FeatureCollection', features: orderedShps }, {
                    style: function (feature) {
                        if (isBorder && typeof window.getBorderFeatureStyle === 'function') {
                            return window.getBorderFeatureStyle(feature, data.temaId);
                        }
                        var p = feature.properties || {};
                        var col = (colors.razred && colors.razred[p.r]) || (colors.vrsta && colors.vrsta[p.v]) || '#3388ff';
                        return {
                            color: col,
                            weight: 2.5,
                            fillOpacity: 0.2
                        };
                    },
                    onEachFeature: function (feature, layer) {
                        var popupHtml = buildFeaturePopup(feature);
                        layer.bindPopup(popupHtml);
                        var gType = feature && feature.geometry && feature.geometry.type;
                        if (!isBorder && (gType === 'Polygon' || gType === 'MultiPolygon')) {
                            var p = feature.properties || {};
                            attachSmallPolygonHelper(layer, data.temaId, p.r, p.b, data.koristiBroj, popupHtml);
                        }
                    }
                }).addTo(map);
                if (isBorder && typeof window.renderBorderOuterOutlines === 'function') {
                    window.renderBorderOuterOutlines(map, orderedShps, data.temaId);
                }

                // Add invisible wide touch/click hit-area over thin lines (e.g. rivers) so mobile users can tap them easily
                var lineShps = orderedShps.filter(function (f) {
                    return f.geometry && (f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString');
                });
                if (lineShps.length > 0) {
                    var lineHitGeo = L.geoJSON({ type: 'FeatureCollection', features: lineShps }, {
                        style: function () {
                            return { color: '#000', weight: 22, opacity: 0, fill: false, interactive: true };
                        },
                        onEachFeature: function (feature, hitLayer) {
                            hitLayer.bindPopup(buildFeaturePopup(feature));
                        }
                    });
                    activeShapeLayer.addLayer(lineHitGeo);
                }
                if (shouldFitBounds) {
                    try {
                        var sb = activeShapeLayer.getBounds();
                        if (sb && sb.isValid()) boundsAcc.extend(sb);
                    } catch (e) { }
                }
            }

            // Incrementally update points in a single persistent cluster group (no chunkedLoading race!)
            if (pointMarkerById.size > 0) {
                if (!activeClusterGroup) {
                    activeClusterGroup = L.markerClusterGroup({
                        chunkedLoading: false,
                        maxClusterRadius: 50,
                        animate: false
                    });
                    map.addLayer(activeClusterGroup);
                }

                var nextIds = new Set();
                var toAdd = [];
                for (var i = 0; i < pts.length; i++) {
                    var pid = pts[i].properties && pts[i].properties.id;
                    if (pid === undefined || !pointMarkerById.has(pid)) continue;
                    nextIds.add(pid);
                    if (!visiblePointIds.has(pid)) {
                        toAdd.push(pointMarkerById.get(pid));
                    }
                }

                var toRemove = [];
                visiblePointIds.forEach(function (oldId) {
                    if (!nextIds.has(oldId) && pointMarkerById.has(oldId)) {
                        toRemove.push(pointMarkerById.get(oldId));
                    }
                });

                if (toRemove.length > 0) {
                    activeClusterGroup.removeLayers(toRemove);
                }
                if (toAdd.length > 0) {
                    activeClusterGroup.addLayers(toAdd);
                }
                visiblePointIds = nextIds;

                if (shouldFitBounds && visiblePointIds.size > 0) {
                    try {
                        var pb = activeClusterGroup.getBounds();
                        if (pb && pb.isValid()) boundsAcc.extend(pb);
                    } catch (e) { }
                }
            }

            if (shouldFitBounds && boundsAcc.isValid()) {
                map.fitBounds(boundsAcc, { padding: [45, 45], maxZoom: 12 });
            }
        }

        // Initial render of full set — preserve saved camera (center + zoom) if provided
        var hasSavedView = Boolean(
            data.view &&
            Number.isFinite(Number(data.view.lat)) &&
            Number.isFinite(Number(data.view.lng)) &&
            Number.isFinite(Number(data.view.zoom))
        );
        renderFeatureSubset(features, !hasSavedView);
        if (hasSavedView) {
            map.setView([Number(data.view.lat), Number(data.view.lng)], Number(data.view.zoom));
        }

        // --- Film / Timeline Playback (with optional ?autoplay=1) ---
        function parseHistTimestamp(rawVal) {
            if (!rawVal && rawVal !== 0) return null;
            if (window.HistoricalDate && typeof window.HistoricalDate.parseAny === 'function') {
                var parsedAny = window.HistoricalDate.parseAny(rawVal);
                if (parsedAny && !isNaN(parsedAny.getTime())) return parsedAny.getTime();
            }
            if (window.HistoricalDate && typeof window.HistoricalDate.parseInput === 'function') {
                var parsed = window.HistoricalDate.parseInput(rawVal, { strict: false });
                if (parsed && !isNaN(parsed.getTime())) return parsed.getTime();
            }
            var d = new Date(rawVal);
            return isNaN(d.getTime()) ? null : d.getTime();
        }

        function formatYearFromTs(ts) {
            var d = new Date(ts);
            if (isNaN(d.getTime())) return '';
            var y = d.getFullYear();
            if (y <= 0) return (1 - y) + '. п.н.е.';
            return y + '. год.';
        }

        var datedItems = [];
        var minTs = Infinity;
        var maxTs = -Infinity;
        features.forEach(function (f) {
            var p = f.properties || {};
            var t0 = parseHistTimestamp(p.v0);
            var t1 = parseHistTimestamp(p.v1);
            if (t0 !== null) {
                var hasEnd = (t1 !== null && t1 >= t0);
                var endTs = hasEnd ? t1 : Infinity;
                datedItems.push({ feature: f, start: t0, end: endTs });
                if (t0 < minTs) minTs = t0;
                if (hasEnd && t1 > maxTs) maxTs = t1;
                else if (t0 > maxTs) maxTs = t0;
            }
        });

        var isIntervalMode = (Number(data.temaId) === 6) || (hasShapes && !hasPoints);
        var filmBar = document.getElementById('pregled_film_bar');
        var playBtn = document.getElementById('pregled_film_play_btn');
        var playLabel = document.getElementById('pregled_film_play_label');
        var sliderEl = document.getElementById('pregled_film_slider');
        var yearEl = document.getElementById('pregled_film_year');
        var countEl = document.getElementById('pregled_film_count');
        var resetBtn = document.getElementById('pregled_film_reset_btn');

        if (filmBar && datedItems.length >= 2 && Number.isFinite(minTs) && Number.isFinite(maxTs) && maxTs > minTs) {
            filmBar.classList.add('visible');
            if (countEl) countEl.textContent = features.length + ' укупно';

            // For point themes, build timeline frames from actual sorted timestamps so the film
            // never stalls for 10 seconds over empty centuries (e.g. 1 outlier in 1400 and 500 items in 1941-1945)
            var timelineFrames = null;
            if (!isIntervalMode) {
                var sortedStarts = datedItems.map(function (it) { return it.start; }).sort(function (a, b) { return a - b; });
                var uniqueStarts = [];
                for (var u = 0; u < sortedStarts.length; u++) {
                    if (u === 0 || sortedStarts[u] !== sortedStarts[u - 1]) {
                        uniqueStarts.push(sortedStarts[u]);
                    }
                }
                var maxFrames = 90;
                if (uniqueStarts.length <= maxFrames) {
                    timelineFrames = uniqueStarts;
                } else {
                    timelineFrames = [];
                    for (var k = 0; k < maxFrames; k++) {
                        var idx = Math.round((k / (maxFrames - 1)) * (uniqueStarts.length - 1));
                        timelineFrames.push(uniqueStarts[idx]);
                    }
                }
            }

            var filmTimer = null;
            var totalSteps = timelineFrames ? (timelineFrames.length - 1) : 100;
            var currentStep = totalSteps;
            if (sliderEl) {
                sliderEl.max = String(totalSteps);
                sliderEl.value = String(totalSteps);
            }

            function applyStep(step) {
                currentStep = Math.max(0, Math.min(totalSteps, Number(step)));
                if (sliderEl) sliderEl.value = String(currentStep);
                var currentTs = timelineFrames
                    ? timelineFrames[currentStep]
                    : (minTs + ((maxTs - minTs) * (currentStep / totalSteps)));
                var visible = [];
                for (var i = 0; i < datedItems.length; i++) {
                    var it = datedItems[i];
                    if (isIntervalMode) {
                        if (it.start <= currentTs && it.end >= currentTs) visible.push(it.feature);
                    } else {
                        if (it.start <= currentTs) visible.push(it.feature);
                    }
                }
                renderFeatureSubset(visible, false);
                if (yearEl) yearEl.textContent = formatYearFromTs(currentTs);
                if (countEl) countEl.textContent = visible.length + ' / ' + features.length;
            }

            function stopFilm() {
                if (filmTimer) {
                    clearInterval(filmTimer);
                    filmTimer = null;
                }
                if (playBtn) {
                    var ic = playBtn.querySelector('i');
                    if (ic) ic.className = 'bi bi-play-fill';
                }
                if (playLabel) playLabel.textContent = 'Филм';
            }

            function startFilm() {
                if (filmTimer) return;
                if (currentStep >= totalSteps) {
                    currentStep = 0;
                }
                if (playBtn) {
                    var ic = playBtn.querySelector('i');
                    if (ic) ic.className = 'bi bi-pause-fill';
                }
                if (playLabel) playLabel.textContent = 'Пауза';
                applyStep(currentStep);
                filmTimer = setInterval(function () {
                    currentStep += 1;
                    if (currentStep > totalSteps) {
                        stopFilm();
                        return;
                    }
                    applyStep(currentStep);
                }, 130);
            }

            if (playBtn) {
                playBtn.addEventListener('click', function () {
                    if (filmTimer) {
                        stopFilm();
                    } else {
                        startFilm();
                    }
                });
            }

            if (sliderEl) {
                sliderEl.addEventListener('input', function () {
                    stopFilm();
                    applyStep(sliderEl.value);
                });
            }

            if (resetBtn) {
                resetBtn.addEventListener('click', function () {
                    stopFilm();
                    currentStep = totalSteps;
                    if (sliderEl) sliderEl.value = String(totalSteps);
                    if (yearEl) yearEl.textContent = 'Све';
                    if (countEl) countEl.textContent = features.length + ' укупно';
                    renderFeatureSubset(features, false);
                });
            }

            var urlParams = new URLSearchParams(window.location.search || '');
            if (urlParams.get('autoplay') === '1') {
                setPanelCollapsed(true);
                setTimeout(function () {
                    currentStep = 0;
                    startFilm();
                }, 650);
            } else if (isIntervalMode) {
                // For borders/intervals, avoid stacking all centuries at once on initial load
                applyStep(0);
            }
        }
    }

    // Parse current URL path: /p/:temaId/:itemId/:sig OR /s/:slug
    var pathname = window.location.pathname || '';
    var pointMatch = pathname.match(/^\/p\/(\d+)\/(\d+)\/([a-f0-9]+)\/?$/i);
    var setMatch = pathname.match(/^\/s\/([a-z0-9-]+)\/?$/i);

    var apiUrl = null;
    if (pointMatch) {
        apiUrl = '/api/public/point/' + pointMatch[1] + '/' + pointMatch[2] + '/' + pointMatch[3];
    } else if (setMatch) {
        apiUrl = '/api/public/set/' + encodeURIComponent(setMatch[1]);
    }

    if (!apiUrl) {
        window.location.replace('/');
        return;
    }

    var dataPromise = fetch(apiUrl, { cache: 'no-store' })
        .then(function (resp) {
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            return resp.json();
        });

    Promise.all([mapboxReadyPromise, dataPromise])
        .then(function (results) {
            var data = results[1];
            map.invalidateSize(false);
            if (data.mode === 'point') {
                renderPointMode(data);
            } else if (data.mode === 'set') {
                renderSetMode(data);
            } else {
                window.location.replace('/');
            }
            setTimeout(function () { map.invalidateSize(false); }, 150);
        })
        .catch(function (err) {
            console.error('Pregled load error:', err);
            document.getElementById('pregled_title').textContent = 'Приказ није доступан';
            document.getElementById('pregled_body').innerHTML =
                '<p style="color:#666;">Овај линк није исправан или више није активан. Пријавите се на КАРТА.СРБ да претражите цијелу карту.</p>';
        });
})();
