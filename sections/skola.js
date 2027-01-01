// Škola (School Corner) section functionality
// Separate curated topics, map rendering, and 4 original interactive test modes.

(function () {
    var state = {
        razred: parseInt(localStorage.getItem('skola_razred') || '6', 10) || 6,
        predmet: localStorage.getItem('skola_predmet') || 'istorija',
        oblasti: [],
        activeOblast: null,
        activeStavke: [],
        quiz: null
    };

    if (!window.skolaLayerGroup && typeof L !== 'undefined') {
        window.skolaLayerGroup = L.layerGroup();
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function normalizeText(str) {
        var map = {
            'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'ђ': 'dj', 'е': 'e',
            'ж': 'z', 'з': 'z', 'и': 'i', 'ј': 'j', 'к': 'k', 'л': 'l', 'љ': 'lj',
            'м': 'm', 'н': 'n', 'њ': 'nj', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's',
            'т': 't', 'ћ': 'c', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'c',
            'џ': 'dz', 'ш': 's',
            'č': 'c', 'ć': 'c', 'ž': 'z', 'š': 's', 'đ': 'dj'
        };
        return String(str || '')
            .toLowerCase()
            .replace(/./g, function (ch) { return map[ch] || ch; })
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function clearSkolaMap() {
        if (window.skolaLayerGroup && typeof karta !== 'undefined' && karta) {
            window.skolaLayerGroup.clearLayers();
            if (karta.hasLayer(window.skolaLayerGroup)) {
                karta.removeLayer(window.skolaLayerGroup);
            }
        }
        $('#skola_clear_map_btn').hide();
    }

    function stopActiveQuiz(restoreLayers) {
        if (state.quiz) {
            if (state.quiz.timerInterval) {
                clearInterval(state.quiz.timerInterval);
            }
            if (state.quiz.mapClickHandler && typeof karta !== 'undefined' && karta) {
                karta.off('click', state.quiz.mapClickHandler);
            }
            if (restoreLayers && state.quiz.prevLayersVisible !== undefined) {
                window.layersVisible = state.quiz.prevLayersVisible;
                if (typeof window.toggleMapLayers === 'function') {
                    window.toggleMapLayers();
                }
            }
            state.quiz = null;
        }
    }

    function getStavkaCenterLatLng(stavka) {
        var g = stavka.geometrija;
        if (!g) return [44.0, 20.9];
        if (g.type === 'Point') {
            return [g.coordinates[1], g.coordinates[0]];
        }
        try {
            var c = turf.centroid({ type: 'Feature', geometry: g });
            return [c.geometry.coordinates[1], c.geometry.coordinates[0]];
        } catch (e) {
            return [44.0, 20.9];
        }
    }

    function getStyleForStavka(stavka, highlight) {
        var kat = stavka.kategorija || '';
        if (stavka.tip_geometrije === 'LineString') {
            if (kat === 'планина') {
                return { color: highlight ? '#ff5722' : '#8d5524', weight: highlight ? 7 : 5, opacity: 0.92 };
            }
            if (kat === 'море') {
                return { color: highlight ? '#ff5722' : '#00838f', weight: highlight ? 7 : 5, opacity: 0.92 };
            }
            return { color: highlight ? '#ff5722' : '#1565c0', weight: highlight ? 7 : 5, opacity: 0.92 };
        }
        if (stavka.tip_geometrije === 'Polygon') {
            if (kat === 'пустиња') {
                return {
                    color: highlight ? '#d84315' : '#c68a1b',
                    fillColor: highlight ? '#ff8a65' : '#f3d27a',
                    weight: highlight ? 3 : 2,
                    fillOpacity: highlight ? 0.48 : 0.34
                };
            }
            if (kat === 'море' || kat === 'океан') {
                return {
                    color: highlight ? '#d84315' : '#0277bd',
                    fillColor: highlight ? '#ff8a65' : '#4fc3f7',
                    weight: highlight ? 3 : 2,
                    fillOpacity: highlight ? 0.45 : 0.28
                };
            }
            if (kat === 'континент') {
                return {
                    color: highlight ? '#d84315' : '#558b2f',
                    fillColor: highlight ? '#ff8a65' : '#aed581',
                    weight: highlight ? 3 : 2,
                    fillOpacity: highlight ? 0.45 : 0.28
                };
            }
            return {
                color: highlight ? '#d84315' : '#2e7d32',
                fillColor: highlight ? '#ff8a65' : '#66bb6a',
                weight: highlight ? 3 : 2,
                fillOpacity: highlight ? 0.42 : 0.28
            };
        }
        return {
            radius: highlight ? 10 : 7,
            color: '#1c222d',
            weight: 2,
            fillColor: highlight ? '#ff5722' : '#f5a615',
            fillOpacity: 0.95
        };
    }

    function createLayerForStavka(stavka, opts) {
        opts = opts || {};
        var g = stavka.geometrija;
        var layer;
        if (g.type === 'Point') {
            layer = L.circleMarker([g.coordinates[1], g.coordinates[0]], getStyleForStavka(stavka, opts.highlight));
        } else {
            layer = L.geoJSON({ type: 'Feature', geometry: g }, {
                style: function () { return getStyleForStavka(stavka, opts.highlight); }
            });
        }
        if (!opts.hidePopup) {
            var titleHtml = '<strong>' + escapeHtml(stavka.naziv) + '</strong>';
            var yearHtml = stavka.godina_tekst ? '<div style="font-size:0.78rem;color:#8a5600;font-weight:600;">' + escapeHtml(stavka.godina_tekst) + '</div>' : '';
            var descHtml = stavka.opis ? '<div style="font-size:0.8rem;margin-top:4px;">' + escapeHtml(stavka.opis) + '</div>' : '';
            layer.bindPopup(titleHtml + yearHtml + descHtml);
        }
        return layer;
    }

    function renderOblastOnMap(oblast, stavke) {
        if (typeof karta === 'undefined' || !karta) return;
        clearSkolaMap();
        if (!window.skolaLayerGroup) window.skolaLayerGroup = L.layerGroup();

        var layerMap = {};
        stavke.forEach(function (st) {
            var lyr = createLayerForStavka(st);
            lyr.addTo(window.skolaLayerGroup);
            layerMap[st.id] = lyr;
        });

        window.skolaLayerGroup.addTo(karta);
        $('#skola_clear_map_btn').show();

        if (oblast.centar_lat && oblast.centar_lng) {
            karta.setView([oblast.centar_lat, oblast.centar_lng], oblast.zum || 7);
        }
        state.layerMap = layerMap;
    }

    function renderPredmetButtons() {
        var $bar = $('#skola_predmet_bar').empty();
        if (state.razred <= 4) {
            state.predmet = 'svet_oko_nas';
            var label = state.razred <= 2 ? 'Свет око нас' : 'Природа и друштво';
            $bar.append(
                $('<button type="button" class="skola-predmet-btn active">').text(label)
            );
        } else {
            if (state.predmet === 'svet_oko_nas') state.predmet = 'istorija';
            var items = [
                { key: 'istorija', label: 'Историја' },
                { key: 'geografija', label: 'Географија' }
            ];
            items.forEach(function (it) {
                var $btn = $('<button type="button" class="skola-predmet-btn">')
                    .text(it.label)
                    .toggleClass('active', state.predmet === it.key)
                    .on('click', function () {
                        state.predmet = it.key;
                        localStorage.setItem('skola_predmet', state.predmet);
                        stopActiveQuiz(true);
                        renderPredmetButtons();
                        loadOblasti();
                    });
                $bar.append($btn);
            });
        }
    }

    function loadOblasti() {
        $('#skola_test_view').hide().empty();
        $('#skola_detalj_view').hide().empty();
        $('#skola_oblasti_view').show().html('<div class="text-muted small py-3 text-center">Учитавање области...</div>');

        $.get('/api/skola/oblasti', { razred: state.razred, predmet: state.predmet })
            .done(function (data) {
                state.oblasti = data.oblasti || [];
                renderOblastiList();
            })
            .fail(function () {
                $('#skola_oblasti_view').html('<div class="text-danger small py-2">Грешка при учитавању школских области.</div>');
            });
    }

    function renderOblastiList() {
        var $wrap = $('#skola_oblasti_view').empty();
        if (!state.oblasti.length) {
            $wrap.html('<div class="text-muted small py-3 text-center">За овај разред и предмет тренутно припремамо области.</div>');
            return;
        }

        state.oblasti.forEach(function (obl) {
            var $card = $('<div class="skola-oblast-kartica">');
            $card.append($('<div class="skola-oblast-naslov">').text(obl.naziv));
            if (obl.kratak_opis) {
                $card.append($('<div class="skola-oblast-opis">').text(obl.kratak_opis));
            }
            var $prog = $('<div class="skola-progress-wrap">');
            $prog.append('<span>' + obl.broj_stavki + ' појмова</span>');
            $prog.append(
                '<div class="skola-progress-bg"><div class="skola-progress-fill" style="width:' + (obl.pokrivenost || 0) + '%;"></div></div>'
            );
            $prog.append('<span>' + (obl.pokrivenost || 0) + '%</span>');
            $card.append($prog);

            $card.on('click', function () {
                openOblastDetails(obl.id);
            });
            $wrap.append($card);
        });
    }

    function openOblastDetails(oblastId) {
        stopActiveQuiz(true);
        $('#skola_oblasti_view').hide();
        $('#skola_test_view').hide().empty();
        $('#skola_detalj_view').show().html('<div class="text-muted small py-3 text-center">Учитавање лекције...</div>');

        $.get('/api/skola/oblasti/' + oblastId)
            .done(function (data) {
                state.activeOblast = data.oblast;
                state.activeStavke = data.stavke || [];
                renderOblastDetails();
                renderOblastOnMap(state.activeOblast, state.activeStavke);
            })
            .fail(function () {
                $('#skola_detalj_view').html('<div class="text-danger small py-2">Грешка при учитавању лекције.</div>');
            });
    }

    function renderOblastDetails() {
        var obl = state.activeOblast;
        var stavke = state.activeStavke;
        var $view = $('#skola_detalj_view').empty();

        var $backBtn = $('<button type="button" class="btn btn-sm btn-outline-secondary mb-2" style="font-size:0.76rem;padding:2px 8px;">')
            .html('<i class="bi bi-arrow-left mr-1"></i>Назад на области')
            .on('click', function () {
                clearSkolaMap();
                $('#skola_detalj_view').hide().empty();
                $('#skola_oblasti_view').show();
            });
        $view.append($backBtn);

        $view.append($('<div style="font-weight:700;font-size:0.92rem;color:#1c222d;text-align:left;margin-bottom:4px;">').text(obl.naziv));
        if (obl.kratak_opis) {
            $view.append($('<div style="font-size:0.79rem;color:#555;text-align:left;margin-bottom:8px;">').text(obl.kratak_opis));
        }

        // Шта треба да знаш (тезе)
        var teze = Array.isArray(obl.teze) ? obl.teze : [];
        if (teze.length) {
            var $tezeBox = $('<div class="skola-teze-box">');
            $tezeBox.append('<strong><i class="bi bi-lightbulb mr-1" style="color:#d98a00;"></i>Шта треба да знаш:</strong>');
            var $ul = $('<ul>');
            teze.forEach(function (t) { $ul.append($('<li>').text(t)); });
            $tezeBox.append($ul);
            $view.append($tezeBox);
        }

        // Тестови
        var saGodinom = stavke.filter(function (s) { return s.godina !== null && s.godina !== undefined; });
        $view.append('<div style="font-size:0.78rem;font-weight:700;text-align:left;color:#333;margin-top:6px;">Провери знање (оригинални тестови):</div>');
        var $testGrid = $('<div class="skola-test-grid">');

        if (stavke.length >= 2) {
            $testGrid.append(
                $('<button type="button" class="skola-test-btn">')
                    .html('<i class="bi bi-crosshair"></i><span>Слијепа карта</span><small>Одступање у m/km</small>')
                    .on('click', function () { startSlepaKartaQuiz(); })
            );
            $testGrid.append(
                $('<button type="button" class="skola-test-btn">')
                    .html('<i class="bi bi-geo-alt"></i><span>Погоди са карте</span><small>Кликни од понуђених</small>')
                    .on('click', function () { startPogodiSaKarteQuiz(); })
            );
        }
        if (saGodinom.length >= 2) {
            $testGrid.append(
                $('<button type="button" class="skola-test-btn">')
                    .html('<i class="bi bi-calendar-event"></i><span>Година ↔ Догађај</span><small>Упиши или изабери</small>')
                    .on('click', function () { startGodinaDogadjajQuiz(); })
            );
        }
        if (saGodinom.length >= 4) {
            $testGrid.append(
                $('<button type="button" class="skola-test-btn">')
                    .html('<i class="bi bi-signpost-split"></i><span>Хронолошка путања</span><small>Поређај на карти</small>')
                    .on('click', function () { startHronologijaQuiz(); })
            );
        }
        $view.append($testGrid);

        // Листа појмова на карти
        $view.append('<div style="font-size:0.78rem;font-weight:700;text-align:left;color:#333;margin:8px 0 4px 0;">Појмови на карти (' + stavke.length + '):</div>');
        var $list = $('<div class="border rounded bg-white">');
        stavke.forEach(function (st) {
            var $row = $('<div class="skola-stavka-red">');
            var left = '<span>' + escapeHtml(st.naziv) + '</span>';
            var right = st.godina_tekst ? '<small class="text-muted text-nowrap">' + escapeHtml(st.godina_tekst) + '</small>' : '<i class="bi bi-geo-alt text-warning"></i>';
            $row.html(left + right);
            $row.on('click', function () {
                var center = getStavkaCenterLatLng(st);
                if (typeof karta !== 'undefined' && karta) {
                    karta.panTo(center);
                    if (state.layerMap && state.layerMap[st.id] && typeof state.layerMap[st.id].openPopup === 'function') {
                        state.layerMap[st.id].openPopup();
                    }
                }
            });
            $list.append($row);
        });
        $view.append($list);
    }

    // ==================== HELPER: SHUFFLE & DISTANCE ====================
    function shuffle(arr) {
        var copy = arr.slice();
        for (var i = copy.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
        }
        return copy;
    }

    function formatDistanceMeters(meters) {
        if (meters <= 0) return '0 m (у мету!)';
        if (meters < 1000) return Math.round(meters) + ' m';
        return (meters / 1000).toFixed(1) + ' km';
    }

    function computeDistanceToStavkaMeters(clickLatLng, stavka) {
        var clickPt = turf.point([clickLatLng.lng, clickLatLng.lat]);
        var g = stavka.geometrija;
        try {
            if (g.type === 'Point') {
                return Math.round(turf.distance(clickPt, turf.point(g.coordinates), { units: 'meters' }));
            }
            if (g.type === 'LineString') {
                return Math.round(turf.pointToLineDistance(clickPt, turf.lineString(g.coordinates), { units: 'meters' }));
            }
            if (g.type === 'Polygon') {
                var poly = turf.polygon(g.coordinates);
                if (turf.booleanPointInPolygon(clickPt, poly)) return 0;
                var line = turf.polygonToLine(poly);
                return Math.round(turf.pointToLineDistance(clickPt, line, { units: 'meters' }));
            }
        } catch (e) {
            console.warn('Distance calc fallback:', e);
        }
        var c = getStavkaCenterLatLng(stavka);
        return Math.round(turf.distance(clickPt, turf.point([c[1], c[0]]), { units: 'meters' }));
    }

    function beginQuizShell(tipTesta, title, useCleanMap) {
        stopActiveQuiz(true);
        clearSkolaMap();
        $('#skola_detalj_view').hide();
        $('#skola_test_view').show().empty();

        var prevLayers = window.layersVisible;
        if (useCleanMap) {
            window.layersVisible = false;
            if (typeof window.toggleMapLayers === 'function') {
                window.toggleMapLayers();
            }
        }

        state.quiz = {
            tip: tipTesta,
            title: title,
            startedAt: Date.now(),
            prevLayersVisible: prevLayers,
            tacnih: 0,
            ukupno: 0,
            ukupnoOdstupanjeM: tipTesta === 'slepa_karta' ? 0 : null,
            detalji: [],
            timerInterval: null,
            mapClickHandler: null
        };

        state.quiz.timerInterval = setInterval(function () {
            if (!state.quiz) return;
            var sec = Math.floor((Date.now() - state.quiz.startedAt) / 1000);
            var m = Math.floor(sec / 60);
            var s = String(sec % 60).padStart(2, '0');
            $('#skola_quiz_timer').text(m + ':' + s);
        }, 500);
    }

    // ==================== TEST 1: SLEPA KARTA ====================
    function startSlepaKartaQuiz() {
        var pitanja = shuffle(state.activeStavke).slice(0, Math.min(8, state.activeStavke.length));
        beginQuizShell('slepa_karta', 'Слијепа карта (прецизност)', true);
        state.quiz.pitanja = pitanja;
        state.quiz.ukupno = pitanja.length;
        state.quiz.index = 0;

        var thresholdMeters = (state.activeOblast && (state.activeOblast.zum || 7) <= 3) ? 900000 : 45000;
        if (state.razred === 1) thresholdMeters = 120000;

        function showStep() {
            var q = state.quiz;
            if (!q || q.index >= q.pitanja.length) {
                finishQuiz();
                return;
            }
            var item = q.pitanja[q.index];
            var $box = $('<div class="skola-quiz-box">');
            $box.append(
                '<div class="skola-quiz-header">' +
                '<span>Задатак <strong>' + (q.index + 1) + ' / ' + q.ukupno + '</strong></span>' +
                '<span><i class="bi bi-clock mr-1"></i><span id="skola_quiz_timer">0:00</span></span>' +
                '</div>'
            );
            $box.append('<div class="skola-quiz-prompt">Кликни на карти где се налази:<br><span style="color:#b87000;">' + escapeHtml(item.naziv) + '</span></div>');
            $box.append('<div class="small text-muted">Подлога карте је без натписа. Кликни директно на карту!</div>');
            $box.append('<div id="skola_quiz_feedback_wrap"></div>');
            $box.append(
                $('<button type="button" class="btn btn-sm btn-outline-secondary mt-2" style="font-size:0.74rem;">Прекини тест</button>')
                    .on('click', function () {
                        stopActiveQuiz(true);
                        openOblastDetails(state.activeOblast.id);
                    })
            );
            $('#skola_test_view').empty().append($box);

            if (q.mapClickHandler && karta) karta.off('click', q.mapClickHandler);
            q.mapClickHandler = function (e) {
                karta.off('click', q.mapClickHandler);
                q.mapClickHandler = null;

                var distM = computeDistanceToStavkaMeters(e.latlng, item);
                var isCorrect = distM <= thresholdMeters;
                if (isCorrect) q.tacnih++;
                q.ukupnoOdstupanjeM += distM;

                var distTxt = formatDistanceMeters(distM);
                q.detalji.push({
                    pitanje: item.naziv,
                    tacno: isCorrect,
                    odstupanje_m: distM,
                    odstupanje_tekst: distTxt
                });

                // Show user click + real target + line on map
                if (!window.skolaLayerGroup) window.skolaLayerGroup = L.layerGroup();
                window.skolaLayerGroup.clearLayers();
                L.circleMarker(e.latlng, { radius: 6, color: '#dc3545', fillColor: '#dc3545', fillOpacity: 0.9 }).addTo(window.skolaLayerGroup);
                createLayerForStavka(item, { highlight: true }).addTo(window.skolaLayerGroup);
                var targetCenter = getStavkaCenterLatLng(item);
                L.polyline([e.latlng, targetCenter], { color: isCorrect ? '#198754' : '#dc3545', weight: 2, dashArray: '5, 5' }).addTo(window.skolaLayerGroup);
                window.skolaLayerGroup.addTo(karta);

                var cls = distM === 0 ? 'ok' : (isCorrect ? 'ok' : 'err');
                var msg = isCorrect
                    ? '<strong>Одлично!</strong> Одступање: <strong>' + distTxt + '</strong>'
                    : '<strong>Близу, али ван опсега.</strong> Одступање: <strong>' + distTxt + '</strong>';
                var $fb = $('<div class="skola-quiz-feedback ' + cls + '">').html(msg + (item.opis ? '<div class="mt-1 small">' + escapeHtml(item.opis) + '</div>' : ''));
                var $nextBtn = $('<button type="button" class="btn btn-sm btn-warning font-weight-bold btn-block mt-2" style="color:#14181f;">')
                    .text(q.index + 1 < q.ukupno ? 'Следећи задатак →' : 'Погледај резултат')
                    .on('click', function () {
                        q.index++;
                        clearSkolaMap();
                        showStep();
                    });
                $('#skola_quiz_feedback_wrap').empty().append($fb, $nextBtn);
            };
            if (karta) karta.on('click', q.mapClickHandler);
        }

        showStep();
    }

    // ==================== TEST 2: POGODI SA KARTE ====================
    function startPogodiSaKarteQuiz() {
        var pitanja = shuffle(state.activeStavke).slice(0, Math.min(8, state.activeStavke.length));
        beginQuizShell('pogodi_sa_karte', 'Погоди са карте', true);
        state.quiz.pitanja = pitanja;
        state.quiz.ukupno = pitanja.length;
        state.quiz.index = 0;

        function showStep() {
            var q = state.quiz;
            if (!q || q.index >= q.pitanja.length) {
                finishQuiz();
                return;
            }
            var target = q.pitanja[q.index];
            var answered = false;

            clearSkolaMap();
            if (!window.skolaLayerGroup) window.skolaLayerGroup = L.layerGroup();

            state.activeStavke.forEach(function (st) {
                var lyr = createLayerForStavka(st, { hidePopup: true });
                lyr.on('click', function () {
                    if (answered) return;
                    answered = true;
                    var isCorrect = st.id === target.id;
                    if (isCorrect) q.tacnih++;
                    q.detalji.push({
                        pitanje: target.naziv,
                        tacno: isCorrect,
                        odstupanje_tekst: isCorrect ? 'погодак' : 'кликнуто: ' + st.naziv
                    });

                    // Highlight real target
                    createLayerForStavka(target, { highlight: true }).addTo(window.skolaLayerGroup);

                    var $fb = $('<div class="skola-quiz-feedback ' + (isCorrect ? 'ok' : 'err') + '">').html(
                        isCorrect
                            ? '<strong>Тачно!</strong> То је ' + escapeHtml(target.naziv) + '.'
                            : '<strong>Нетачно.</strong> Кликнуо/ла си на <em>' + escapeHtml(st.naziv) + '</em>. Тачан одговор је означен наранџасто.'
                    );
                    var $nextBtn = $('<button type="button" class="btn btn-sm btn-warning font-weight-bold btn-block mt-2" style="color:#14181f;">')
                        .text(q.index + 1 < q.ukupno ? 'Следећи задатак →' : 'Погледај резултат')
                        .on('click', function () {
                            q.index++;
                            showStep();
                        });
                    $('#skola_quiz_feedback_wrap').empty().append($fb, $nextBtn);
                });
                lyr.addTo(window.skolaLayerGroup);
            });
            window.skolaLayerGroup.addTo(karta);

            var $box = $('<div class="skola-quiz-box">');
            $box.append(
                '<div class="skola-quiz-header">' +
                '<span>Задатак <strong>' + (q.index + 1) + ' / ' + q.ukupno + '</strong></span>' +
                '<span><i class="bi bi-clock mr-1"></i><span id="skola_quiz_timer">0:00</span></span>' +
                '</div>'
            );
            $box.append('<div class="skola-quiz-prompt">Кликни на ознаку на карти која представља:<br><span style="color:#b87000;">' + escapeHtml(target.naziv) + '</span></div>');
            $box.append('<div id="skola_quiz_feedback_wrap"></div>');
            $box.append(
                $('<button type="button" class="btn btn-sm btn-outline-secondary mt-2" style="font-size:0.74rem;">Прекини тест</button>')
                    .on('click', function () {
                        stopActiveQuiz(true);
                        openOblastDetails(state.activeOblast.id);
                    })
            );
            $('#skola_test_view').empty().append($box);
        }

        showStep();
    }

    // ==================== TEST 3: GODINA <-> DOGADJAJ ====================
    function startGodinaDogadjajQuiz() {
        var saGodinom = state.activeStavke.filter(function (s) { return s.godina !== null && s.godina !== undefined; });
        var pitanja = shuffle(saGodinom).slice(0, Math.min(8, saGodinom.length));
        beginQuizShell('godina_dogadjaj', 'Година ↔ Догађај / Битка', false);
        state.quiz.pitanja = pitanja;
        state.quiz.ukupno = pitanja.length;
        state.quiz.index = 0;

        function showStep() {
            var q = state.quiz;
            if (!q || q.index >= q.pitanja.length) {
                finishQuiz();
                return;
            }
            var item = q.pitanja[q.index];
            var askYear = (q.index % 2 === 1); // Alternate: Year -> Event, then Event -> Year

            clearSkolaMap();
            if (!window.skolaLayerGroup) window.skolaLayerGroup = L.layerGroup();
            createLayerForStavka(item, { highlight: true, hidePopup: true }).addTo(window.skolaLayerGroup);
            window.skolaLayerGroup.addTo(karta);
            if (karta) karta.panTo(getStavkaCenterLatLng(item));

            var $box = $('<div class="skola-quiz-box">');
            $box.append(
                '<div class="skola-quiz-header">' +
                '<span>Задатак <strong>' + (q.index + 1) + ' / ' + q.ukupno + '</strong></span>' +
                '<span><i class="bi bi-clock mr-1"></i><span id="skola_quiz_timer">0:00</span></span>' +
                '</div>'
            );

            if (askYear) {
                $box.append('<div class="skola-quiz-prompt">Које године се одиграо догађај:<br><span style="color:#b87000;">' + escapeHtml(item.naziv) + '</span>?</div>');
                var $inputWrap = $('<div class="input-group input-group-sm mb-2">');
                var $inp = $('<input type="number" class="form-control" placeholder="Упиши годину (нпр. 1389)">');
                var $btn = $('<button type="button" class="btn btn-warning font-weight-bold" style="color:#14181f;">Провери</button>');
                $inputWrap.append($inp, $('<div class="input-group-append">').append($btn));
                $box.append($inputWrap);

                function checkYear() {
                    var val = parseInt($inp.val(), 10);
                    if (isNaN(val)) return;
                    $inp.prop('disabled', true);
                    $btn.prop('disabled', true);
                    var isCorrect = (val === item.godina);
                    if (isCorrect) q.tacnih++;
                    q.detalji.push({
                        pitanje: item.naziv + ' (година)',
                        tacno: isCorrect,
                        odstupanje_tekst: isCorrect ? String(item.godina) : 'унето ' + val + ', тачно ' + item.godina
                    });
                    showFeedback(isCorrect, 'Тачан одговор: <strong>' + escapeHtml(item.godina_tekst || String(item.godina)) + '</strong>.');
                }
                $btn.on('click', checkYear);
                $inp.on('keydown', function (e) { if (e.key === 'Enter') checkYear(); });
            } else {
                $box.append('<div class="skola-quiz-prompt">Шта се догодило године <span style="color:#b87000;">' + escapeHtml(item.godina_tekst || String(item.godina)) + '</span> на означеном месту?</div>');
                var $inputWrap = $('<div class="input-group input-group-sm mb-2">');
                var $inp = $('<input type="text" class="form-control" placeholder="Упиши назив битке или догађаја...">');
                var $btn = $('<button type="button" class="btn btn-warning font-weight-bold" style="color:#14181f;">Провери</button>');
                $inputWrap.append($inp, $('<div class="input-group-append">').append($btn));
                $box.append($inputWrap);

                // Also offer 4 quick choice buttons for easier play on mobile
                var distractors = shuffle(saGodinom.filter(function (s) { return s.id !== item.id; })).slice(0, 3);
                var choices = shuffle([item].concat(distractors));
                var $choicesDiv = $('<div class="mt-2"><div class="small text-muted mb-1">Или изабери понуђени одговор:</div></div>');

                function resolveName(isCorrect, userAnswer) {
                    $inp.prop('disabled', true);
                    $btn.prop('disabled', true);
                    $choicesDiv.find('button').prop('disabled', true);
                    if (isCorrect) q.tacnih++;
                    q.detalji.push({
                        pitanje: (item.godina_tekst || item.godina) + ' → ' + item.naziv,
                        tacno: isCorrect,
                        odstupanje_tekst: isCorrect ? 'тачно' : 'одговор: ' + userAnswer
                    });
                    showFeedback(isCorrect, 'Тачан одговор: <strong>' + escapeHtml(item.naziv) + '</strong>.');
                }

                $btn.on('click', function () {
                    var raw = $inp.val().trim();
                    if (!raw) return;
                    var norm = normalizeText(raw);
                    var accepted = [item.naziv].concat((item.alternativni_nazivi || '').split('|'))
                        .map(normalizeText).filter(Boolean);
                    var isCorrect = accepted.some(function (a) {
                        return norm === a || (norm.length >= 4 && a.indexOf(norm) !== -1) || (a.length >= 4 && norm.indexOf(a) !== -1);
                    });
                    resolveName(isCorrect, raw);
                });
                $inp.on('keydown', function (e) { if (e.key === 'Enter') $btn.trigger('click'); });

                choices.forEach(function (ch) {
                    $choicesDiv.append(
                        $('<button type="button" class="skola-option-btn">')
                            .text(ch.naziv)
                            .on('click', function () { resolveName(ch.id === item.id, ch.naziv); })
                    );
                });
                $box.append($choicesDiv);
            }

            function showFeedback(isCorrect, textHtml) {
                var $fb = $('<div class="skola-quiz-feedback ' + (isCorrect ? 'ok' : 'err') + '">').html(
                    (isCorrect ? '<strong>Тачно!</strong> ' : '<strong>Нетачно.</strong> ') + textHtml
                );
                var $nextBtn = $('<button type="button" class="btn btn-sm btn-warning font-weight-bold btn-block mt-2" style="color:#14181f;">')
                    .text(q.index + 1 < q.ukupno ? 'Следећи задатак →' : 'Погледај резултат')
                    .on('click', function () {
                        q.index++;
                        showStep();
                    });
                $('#skola_quiz_feedback_wrap').empty().append($fb, $nextBtn);
            }

            $box.append('<div id="skola_quiz_feedback_wrap"></div>');
            $box.append(
                $('<button type="button" class="btn btn-sm btn-outline-secondary mt-2" style="font-size:0.74rem;">Прекини тест</button>')
                    .on('click', function () {
                        stopActiveQuiz(true);
                        openOblastDetails(state.activeOblast.id);
                    })
            );
            $('#skola_test_view').empty().append($box);
        }

        showStep();
    }

    // ==================== TEST 4: HRONOLOSKA PUTANJA ====================
    function startHronologijaQuiz() {
        var saGodinom = state.activeStavke.filter(function (s) { return s.godina !== null && s.godina !== undefined; });
        var chosen = shuffle(saGodinom).slice(0, 4);
        var sorted = chosen.slice().sort(function (a, b) { return a.godina - b.godina; });

        beginQuizShell('hronologija', 'Хронолошка путања на карти', false);
        state.quiz.ukupno = sorted.length;
        var stepIdx = 0;
        var pathCoords = [];

        clearSkolaMap();
        if (!window.skolaLayerGroup) window.skolaLayerGroup = L.layerGroup();

        var $box = $('<div class="skola-quiz-box">');
        $box.append(
            '<div class="skola-quiz-header">' +
            '<span>Поређај <strong>4 догађаја</strong></span>' +
            '<span><i class="bi bi-clock mr-1"></i><span id="skola_quiz_timer">0:00</span></span>' +
            '</div>'
        );
        $box.append('<div class="skola-quiz-prompt">Кликни тачке на карти <span style="color:#b87000;">редом од најстарије ка најновијој</span>!</div>');
        $box.append('<div id="skola_hrono_progress" class="small text-muted mb-2">Изабери 1. (најстарији) догађај...</div>');
        $box.append('<div id="skola_quiz_feedback_wrap"></div>');
        $box.append(
            $('<button type="button" class="btn btn-sm btn-outline-secondary mt-2" style="font-size:0.74rem;">Прекини тест</button>')
                .on('click', function () {
                    stopActiveQuiz(true);
                    openOblastDetails(state.activeOblast.id);
                })
        );
        $('#skola_test_view').empty().append($box);

        chosen.forEach(function (st) {
            var center = getStavkaCenterLatLng(st);
            var marker = L.circleMarker(center, {
                radius: 9,
                color: '#1c222d',
                weight: 2,
                fillColor: '#f5a615',
                fillOpacity: 0.95
            }).addTo(window.skolaLayerGroup);

            marker.bindTooltip(escapeHtml(st.naziv), { permanent: true, direction: 'top', offset: [0, -8] });

            marker.on('click', function () {
                if (stepIdx >= sorted.length) return;
                var expected = sorted[stepIdx];
                var isCorrect = (st.id === expected.id);
                if (isCorrect) {
                    state.quiz.tacnih++;
                    marker.setStyle({ fillColor: '#198754', color: '#0f5132' });
                    pathCoords.push(center);
                    if (pathCoords.length >= 2) {
                        L.polyline(pathCoords, { color: '#198754', weight: 3, dashArray: '6, 4' }).addTo(window.skolaLayerGroup);
                    }
                    state.quiz.detalji.push({
                        pitanje: (stepIdx + 1) + '. ' + expected.naziv,
                        tacno: true,
                        odstupanje_tekst: expected.godina_tekst || String(expected.godina)
                    });
                    stepIdx++;
                    if (stepIdx >= sorted.length) {
                        finishQuiz();
                    } else {
                        $('#skola_hrono_progress').html('Одлично! Сада кликни <strong>' + (stepIdx + 1) + '.</strong> догађај по реду.');
                    }
                } else {
                    state.quiz.detalji.push({
                        pitanje: (stepIdx + 1) + '. ' + expected.naziv,
                        tacno: false,
                        odstupanje_tekst: 'кликнуто: ' + st.naziv + ' (' + (st.godina_tekst || st.godina) + ')'
                    });
                    $('#skola_quiz_feedback_wrap').html(
                        '<div class="skola-quiz-feedback err">Погрешан редослед — <strong>' + escapeHtml(st.naziv) + '</strong> је из <strong>' + escapeHtml(st.godina_tekst || String(st.godina)) + '</strong>. Покушај поново да нађеш ' + (stepIdx + 1) + '. догађај!</div>'
                    );
                }
            });
        });

        window.skolaLayerGroup.addTo(karta);
    }

    // ==================== FINISH QUIZ & REPORT / EMAIL ====================
    function finishQuiz() {
        var q = state.quiz;
        if (!q) return;
        if (q.timerInterval) clearInterval(q.timerInterval);
        if (q.mapClickHandler && karta) karta.off('click', q.mapClickHandler);
        var elapsedSek = Math.max(1, Math.round((Date.now() - q.startedAt) / 1000));
        var procenat = Math.round((q.tacnih / Math.max(1, q.ukupno)) * 100);

        // Restore normal map layers after quiz ends
        if (q.prevLayersVisible !== undefined) {
            window.layersVisible = q.prevLayersVisible;
            if (typeof window.toggleMapLayers === 'function') window.toggleMapLayers();
        }

        var min = Math.floor(elapsedSek / 60);
        var sek = String(elapsedSek % 60).padStart(2, '0');

        var $box = $('<div class="skola-quiz-box">');
        $box.append('<div style="font-weight:700;font-size:0.95rem;color:#1c222d;margin-bottom:4px;"><i class="bi bi-award mr-1" style="color:#d98a00;"></i>Резултат теста</div>');
        $box.append('<div class="small text-muted mb-2">' + escapeHtml(state.activeOblast.naziv) + ' — ' + escapeHtml(q.title) + '</div>');

        var summaryHtml =
            '<div class="p-2 rounded mb-2" style="background:#fff8eb;border:1px solid #f0dfb8;">' +
            '<div>Тачних одговора: <strong>' + q.tacnih + ' / ' + q.ukupno + ' (' + procenat + '%)</strong></div>' +
            '<div>Вријеме: <strong>' + min + ':' + sek + '</strong></div>' +
            (q.ukupnoOdstupanjeM !== null ? '<div>Укупно одступање: <strong>' + formatDistanceMeters(q.ukupnoOdstupanjeM) + '</strong></div>' : '') +
            '</div>';
        $box.append(summaryHtml);

        // Detailed breakdown
        q.detalji.forEach(function (d, i) {
            $box.append(
                '<div class="skola-result-row">' +
                '<span>' + (i + 1) + '. ' + escapeHtml(d.pitanje) + '</span>' +
                '<span style="color:' + (d.tacno ? '#198754' : '#dc3545') + ';font-weight:600;white-space:nowrap;">' +
                (d.tacno ? '✓ ' : '✗ ') + escapeHtml(d.odstupanje_tekst || '') +
                '</span></div>'
            );
        });

        // Send to teacher / save result form
        var $form = $('<div class="mt-3 pt-2 border-top">');
        $form.append('<div style="font-size:0.8rem;font-weight:700;margin-bottom:6px;">Пошаљи резултат наставнику или сачувај:</div>');
        $form.append('<input type="text" id="skola_res_ime" class="form-control form-control-sm mb-1" placeholder="Име и презиме ученика" maxlength="100">');
        $form.append('<input type="text" id="skola_res_odeljenje" class="form-control form-control-sm mb-1" placeholder="Одељење (нпр. 7/2 — опционо)" maxlength="30">');
        $form.append('<input type="email" id="skola_res_eposta" class="form-control form-control-sm mb-2" placeholder="Е-пошта наставника или родитеља (опционо)" maxlength="120">');

        var $sendBtn = $('<button type="button" class="btn btn-sm btn-warning font-weight-bold btn-block" style="color:#14181f;">')
            .html('<i class="bi bi-send mr-1"></i>Пошаљи / сачувај резултат');
        var $status = $('<div id="skola_res_status" class="small mt-2" style="display:none;"></div>');

        $sendBtn.on('click', function () {
            var ime = $('#skola_res_ime').val().trim();
            var odeljenje = $('#skola_res_odeljenje').val().trim();
            var eposta = $('#skola_res_eposta').val().trim();

            if (!window.guestSkolaMode || eposta) {
                $sendBtn.prop('disabled', true).text('Слање...');
                $.ajax({
                    url: '/api/skola/rezultati',
                    method: 'POST',
                    contentType: 'application/json',
                    data: JSON.stringify({
                        oblast_id: state.activeOblast.id,
                        tip_testa: q.tip,
                        ime_ucenika: ime,
                        odeljenje: odeljenje,
                        nastavnik_eposta: eposta,
                        tacnih: q.tacnih,
                        ukupno: q.ukupno,
                        ukupno_odstupanje_m: q.ukupnoOdstupanjeM,
                        vreme_sek: elapsedSek,
                        detalji: q.detalji
                    }),
                    success: function (res) {
                        var msg = 'Резултат је забележен (код: <strong>' + escapeHtml(res.kod) + '</strong>).';
                        if (res.email_sent) msg += ' Извјештај је послат на е-пошту!';
                        $status.html(msg).css('color', '#198754').show();
                        $sendBtn.text('Послато ✓');
                        if (!window.guestSkolaMode) loadMojiRezultati();
                    },
                    error: function (xhr) {
                        var errMsg = (xhr.responseJSON && xhr.responseJSON.error) || 'Грешка при слању резултата.';
                        $status.text(errMsg).css('color', '#dc3545').show();
                        $sendBtn.prop('disabled', false).html('<i class="bi bi-send mr-1"></i>Пошаљи / сачувај резултат');
                    }
                });
            } else {
                $status.text('Унесите е-пошту наставника/родитеља за слање потврде, или се пријавите да сачувате резултат на налогу.').css('color', '#b87000').show();
            }
        });

        $form.append($sendBtn, $status);
        $box.append($form);

        var $actions = $('<div class="d-flex mt-3" style="gap:6px;">');
        $actions.append(
            $('<button type="button" class="btn btn-sm btn-outline-secondary flex-fill">Назад на лекцију</button>')
                .on('click', function () {
                    state.quiz = null;
                    openOblastDetails(state.activeOblast.id);
                })
        );
        $box.append($actions);

        $('#skola_test_view').empty().append($box);
    }

    function loadMojiRezultati() {
        if (window.guestSkolaMode) {
            $('#skola_moji_rezultati_wrap').hide();
            return;
        }
        $('#skola_moji_rezultati_wrap').show();
        $.get('/api/skola/moji-rezultati')
            .done(function (data) {
                var $list = $('#skola_moji_rezultati_lista').empty();
                var rows = data.rezultati || [];
                if (!rows.length) {
                    $list.html('<div class="text-muted small">Још нема сачуваних тестова.</div>');
                    return;
                }
                rows.forEach(function (r) {
                    var odstup = r.ukupno_odstupanje_m !== null && r.ukupno_odstupanje_m !== undefined
                        ? ' | ' + formatDistanceMeters(r.ukupno_odstupanje_m)
                        : '';
                    $list.append(
                        '<div class="skola-result-row">' +
                        '<span><strong>' + (r.razred || '') + '. раз.</strong> ' + escapeHtml(r.oblast_naziv || '') + '</span>' +
                        '<span class="text-nowrap"><strong>' + r.tacnih + '/' + r.ukupno + '</strong>' + escapeHtml(odstup) + '</span>' +
                        '</div>'
                    );
                });
            });
    }

    function initSkolaSection() {
        console.log('Škola section initialized');

        if (window.guestSkolaMode) {
            $('#skola_guest_banner').show();
        } else {
            $('#skola_guest_banner').hide();
        }

        $('#skola_clear_map_btn').off('click.skola').on('click.skola', function () {
            stopActiveQuiz(true);
            clearSkolaMap();
        });

        $('#skola_razred_bar .skola-razred-btn')
            .removeClass('active')
            .filter('[data-razred="' + state.razred + '"]').addClass('active');

        $('#skola_razred_bar .skola-razred-btn').off('click.skola').on('click.skola', function () {
            state.razred = parseInt($(this).attr('data-razred'), 10);
            localStorage.setItem('skola_razred', String(state.razred));
            $('#skola_razred_bar .skola-razred-btn').removeClass('active');
            $(this).addClass('active');
            stopActiveQuiz(true);
            clearSkolaMap();
            renderPredmetButtons();
            loadOblasti();
        });

        renderPredmetButtons();
        loadOblasti();
        loadMojiRezultati();
    }

    window.initSkolaSection = initSkolaSection;
})();
