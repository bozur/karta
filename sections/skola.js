// Škola (School Corner) section functionality
// Phase 2: Primary (1-8) + High School (I-IV), Serbian Lands programs, dynamic question pool, and progress tracking.

(function () {
    var PASS_THRESHOLD = 80; // >= 80% counts as passed (✓)
    var LOCAL_PROGRESS_KEY = 'skola_local_progress_v1';
    var LOCAL_MASTERED_ITEMS_KEY = 'skola_mastered_items_v1';

    var PROGRAM_LABELS = {
        RS: 'Србија',
        SRP: 'Република Српска',
        CG: 'Црна Гора',
        MK: 'Македонија'
    };

    var RAZRED_LABELS = {
        1: '1.', 2: '2.', 3: '3.', 4: '4.', 5: '5.', 6: '6.', 7: '7.', 8: '8.',
        9: 'I', 10: 'II', 11: 'III', 12: 'IV'
    };

    var storedRazred = parseInt(localStorage.getItem('skola_razred') || '6', 10) || 6;
    if (storedRazred < 1 || storedRazred > 12) storedRazred = 6;

    var state = {
        nivo: storedRazred >= 9 ? 'srednja' : 'osnovna',
        razred: storedRazred,
        predmet: localStorage.getItem('skola_predmet') || 'istorija',
        program: localStorage.getItem('skola_program') || 'SVI',
        quizMode: localStorage.getItem('skola_quiz_mode') || 'brzi', // 'brzi' (6-8) | 'pun' (all)
        allOblasti: [],
        oblasti: [],
        progressMap: {}, // key: `${oblast_id}:${tip_testa}` -> { pct, passed }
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

    // ==================== PROGRESS & MASTERED ITEMS STORAGE ====================
    function loadLocalProgress() {
        try {
            return JSON.parse(localStorage.getItem(LOCAL_PROGRESS_KEY) || '{}') || {};
        } catch (e) {
            return {};
        }
    }

    function saveLocalProgressEntry(oblastId, tipTesta, pct) {
        var data = loadLocalProgress();
        var key = oblastId + ':' + tipTesta;
        var prev = data[key] ? data[key].pct : 0;
        var best = Math.max(prev, pct);
        data[key] = { pct: best, passed: best >= PASS_THRESHOLD };
        try { localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(data)); } catch (e) {}
        state.progressMap[key] = data[key];
    }

    function loadMasteredItems() {
        try {
            return JSON.parse(localStorage.getItem(LOCAL_MASTERED_ITEMS_KEY) || '{}') || {};
        } catch (e) {
            return {};
        }
    }

    function markItemMastered(stavkaId, isCorrect) {
        var map = loadMasteredItems();
        if (isCorrect) {
            map[stavkaId] = (map[stavkaId] || 0) + 1;
        } else {
            map[stavkaId] = 0; // Reset so missed items get prioritized next round!
        }
        try { localStorage.setItem(LOCAL_MASTERED_ITEMS_KEY, JSON.stringify(map)); } catch (e) {}
    }

    function getAvailableTestTypesForOblast(obl) {
        var types = [];
        var cnt = parseInt(obl.broj_stavki, 10) || 0;
        var yrs = parseInt(obl.broj_sa_godinom, 10) || 0;
        if (cnt >= 2) {
            types.push({ key: 'slepa_karta', short: 'Слијепа карта' });
            types.push({ key: 'pogodi_sa_karte', short: 'Погоди' });
        }
        if (yrs >= 2) {
            types.push({ key: 'godina_dogadjaj', short: 'Године' });
        }
        if (yrs >= 4) {
            types.push({ key: 'hronologija', short: 'Хронологија' });
        }
        return types;
    }

    function isTestPassed(oblastId, tipTesta) {
        var entry = state.progressMap[oblastId + ':' + tipTesta];
        return Boolean(entry && entry.passed);
    }

    function computeGradeStats(razredNum) {
        var total = 0;
        var passed = 0;
        var firstUnpassedOblast = null;

        state.allOblasti.forEach(function (obl) {
            if (obl.razred !== razredNum) return;
            var types = getAvailableTestTypesForOblast(obl);
            types.forEach(function (t) {
                total++;
                if (isTestPassed(obl.id, t.key)) {
                    passed++;
                } else if (!firstUnpassedOblast) {
                    firstUnpassedOblast = obl;
                }
            });
        });
        return { total: total, passed: passed, firstUnpassedOblast: firstUnpassedOblast };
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
            if (state.quiz.timerInterval) clearInterval(state.quiz.timerInterval);
            if (state.quiz.mapClickHandler && typeof karta !== 'undefined' && karta) {
                karta.off('click', state.quiz.mapClickHandler);
            }
            if (restoreLayers && state.quiz.prevLayersVisible !== undefined) {
                window.layersVisible = state.quiz.prevLayersVisible;
                if (typeof window.toggleMapLayers === 'function') window.toggleMapLayers();
            }
            state.quiz = null;
        }
    }

    function getStavkaCenterLatLng(stavka) {
        var g = stavka.geometrija;
        if (!g) return [44.0, 20.9];
        if (g.type === 'Point') return [g.coordinates[1], g.coordinates[0]];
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
                return { color: highlight ? '#d84315' : '#c68a1b', fillColor: highlight ? '#ff8a65' : '#f3d27a', weight: highlight ? 3 : 2, fillOpacity: highlight ? 0.48 : 0.34 };
            }
            if (kat === 'море' || kat === 'океан') {
                return { color: highlight ? '#d84315' : '#0277bd', fillColor: highlight ? '#ff8a65' : '#4fc3f7', weight: highlight ? 3 : 2, fillOpacity: highlight ? 0.45 : 0.28 };
            }
            if (kat === 'континент') {
                return { color: highlight ? '#d84315' : '#558b2f', fillColor: highlight ? '#ff8a65' : '#aed581', weight: highlight ? 3 : 2, fillOpacity: highlight ? 0.45 : 0.28 };
            }
            return { color: highlight ? '#d84315' : '#2e7d32', fillColor: highlight ? '#ff8a65' : '#66bb6a', weight: highlight ? 3 : 2, fillOpacity: highlight ? 0.42 : 0.28 };
        }
        return { radius: highlight ? 10 : 7, color: '#1c222d', weight: 2, fillColor: highlight ? '#ff5722' : '#f5a615', fillOpacity: 0.95 };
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

    // ==================== FILTERS & PROGRESS UI ====================
    function renderNivoAndRazredButtons() {
        $('#skola_nivo_bar .skola-tab-btn')
            .removeClass('active')
            .filter('[data-nivo="' + state.nivo + '"]').addClass('active');

        var $bar = $('#skola_razred_bar').empty().toggleClass('srednja', state.nivo === 'srednja');
        var list = state.nivo === 'srednja' ? [9, 10, 11, 12] : [1, 2, 3, 4, 5, 6, 7, 8];

        list.forEach(function (r) {
            var stats = computeGradeStats(r);
            var doneHtml = (stats.total > 0 && stats.passed === stats.total)
                ? '<span class="skola-done-mark" title="Сви тестови положени">✓</span>'
                : '';
            var $btn = $('<button type="button" class="skola-razred-btn">')
                .attr('data-razred', r)
                .html(RAZRED_LABELS[r] + doneHtml)
                .toggleClass('active', state.razred === r)
                .on('click', function () {
                    state.razred = r;
                    localStorage.setItem('skola_razred', String(state.razred));
                    stopActiveQuiz(true);
                    clearSkolaMap();
                    renderNivoAndRazredButtons();
                    renderPredmetButtons();
                    filterAndRenderOblasti();
                });
            $bar.append($btn);
        });
    }

    function renderPredmetButtons() {
        var $bar = $('#skola_predmet_bar').empty();
        if (state.razred <= 4) {
            state.predmet = 'svet_oko_nas';
            var label = state.razred <= 2 ? 'Свет око нас' : 'Природа и друштво';
            $bar.append($('<button type="button" class="skola-tab-btn active">').text(label));
        } else {
            if (state.predmet === 'svet_oko_nas') state.predmet = 'istorija';
            var items = [
                { key: 'istorija', label: 'Историја' },
                { key: 'geografija', label: 'Географија' }
            ];
            items.forEach(function (it) {
                var $btn = $('<button type="button" class="skola-tab-btn">')
                    .text(it.label)
                    .toggleClass('active', state.predmet === it.key)
                    .on('click', function () {
                        state.predmet = it.key;
                        localStorage.setItem('skola_predmet', state.predmet);
                        stopActiveQuiz(true);
                        renderPredmetButtons();
                        filterAndRenderOblasti();
                    });
                $bar.append($btn);
            });
        }
    }

    function renderGradeProgressBar() {
        var stats = computeGradeStats(state.razred);
        var $bar = $('#skola_grade_progress');
        if (!stats.total) {
            $bar.hide();
            return;
        }
        var pct = Math.round((stats.passed / stats.total) * 100);
        var gradeTitle = state.razred >= 9 ? (RAZRED_LABELS[state.razred] + ' раз. средње') : (state.razred + '. разред');
        var nextBtnHtml = stats.firstUnpassedOblast
            ? '<a href="#" id="skola_jump_next_unpassed" style="font-weight:600;color:#8a5600;text-decoration:underline;">Следећи неположени →</a>'
            : '<span style="color:#198754;font-weight:600;">Све положено ✓</span>';

        $bar.html(
            '<div class="d-flex justify-content-between align-items-center mb-1">' +
            '<span>Напредак (' + gradeTitle + '): <strong>' + stats.passed + ' / ' + stats.total + '</strong> (' + pct + '%)</span>' +
            nextBtnHtml +
            '</div>' +
            '<div class="skola-progress-bg"><div class="skola-progress-fill green" style="width:' + pct + '%;"></div></div>'
        ).show();

        $('#skola_jump_next_unpassed').off('click').on('click', function (e) {
            e.preventDefault();
            if (stats.firstUnpassedOblast) {
                if (state.predmet !== stats.firstUnpassedOblast.predmet) {
                    state.predmet = stats.firstUnpassedOblast.predmet;
                    renderPredmetButtons();
                }
                openOblastDetails(stats.firstUnpassedOblast.id);
            }
        });
    }

    function renderProgressOverviewByGrades() {
        var $list = $('#skola_napredak_po_razredima_lista').empty();
        for (var r = 1; r <= 12; r++) {
            (function (razredNum) {
                var st = computeGradeStats(razredNum);
                if (!st.total) return;
                var label = razredNum >= 9 ? ('Средња ' + RAZRED_LABELS[razredNum] + ' раз.') : (razredNum + '. разред ОШ');
                var remaining = st.total - st.passed;
                var statusHtml = remaining === 0
                    ? '<span style="color:#198754;font-weight:700;">' + st.passed + '/' + st.total + ' ✓</span>'
                    : '<span class="text-muted">' + st.passed + '/' + st.total + ' (преостало: <strong>' + remaining + '</strong>)</span>';
                var $row = $('<div class="skola-overview-row">')
                    .html('<span><strong>' + label + '</strong></span>' + statusHtml)
                    .on('click', function () {
                        state.nivo = razredNum >= 9 ? 'srednja' : 'osnovna';
                        state.razred = razredNum;
                        localStorage.setItem('skola_razred', String(razredNum));
                        renderNivoAndRazredButtons();
                        renderPredmetButtons();
                        filterAndRenderOblasti();
                    });
                $list.append($row);
            })(r);
        }
    }

    function loadAllOblastiAndProgress() {
        $('#skola_test_view').hide().empty();
        $('#skola_detalj_view').hide().empty();
        $('#skola_oblasti_view').show().html('<div class="text-muted small py-3 text-center">Учитавање школских области...</div>');

        // Merge local progress first
        state.progressMap = loadLocalProgress();

        var oblastiReq = $.get('/api/skola/oblasti', { program: state.program });
        var progressReq = window.guestSkolaMode
            ? $.Deferred().resolve({ napredak: [] }).promise()
            : $.get('/api/skola/napredak').catch(function () { return { napredak: [] }; });

        $.when(oblastiReq, progressReq)
            .done(function (oblRes, progRes) {
                var oblData = Array.isArray(oblRes) ? oblRes[0] : oblRes;
                var progData = Array.isArray(progRes) ? progRes[0] : progRes;

                state.allOblasti = (oblData && oblData.oblasti) ? oblData.oblasti : [];
                if (progData && Array.isArray(progData.napredak)) {
                    progData.napredak.forEach(function (row) {
                        var key = row.oblast_id + ':' + row.tip_testa;
                        var pct = parseInt(row.najbolji_procenat, 10) || 0;
                        var prev = state.progressMap[key] ? state.progressMap[key].pct : 0;
                        var best = Math.max(prev, pct);
                        state.progressMap[key] = { pct: best, passed: best >= PASS_THRESHOLD };
                    });
                }

                renderNivoAndRazredButtons();
                renderPredmetButtons();
                filterAndRenderOblasti();
                renderProgressOverviewByGrades();
            })
            .fail(function () {
                $('#skola_oblasti_view').html('<div class="text-danger small py-2">Грешка при учитавању школских области.</div>');
            });
    }

    function filterAndRenderOblasti() {
        $('#skola_test_view').hide().empty();
        $('#skola_detalj_view').hide().empty();
        $('#skola_oblasti_view').show();

        state.oblasti = state.allOblasti.filter(function (o) {
            return o.razred === state.razred && o.predmet === state.predmet;
        });

        renderGradeProgressBar();
        renderOblastiList();
    }

    function getProgramBadgeText(programi) {
        if (!Array.isArray(programi) || !programi.length || programi.indexOf('SVI') !== -1) return '';
        return programi.map(function (p) { return PROGRAM_LABELS[p] || p; }).join(', ');
    }

    function renderOblastiList() {
        var $wrap = $('#skola_oblasti_view').empty();
        if (!state.oblasti.length) {
            $wrap.html('<div class="text-muted small py-3 text-center">За овај избор разреда, предмета и програма тренутно нема области. Пробајте програм „Све српске земље“.</div>');
            return;
        }

        state.oblasti.forEach(function (obl) {
            var $card = $('<div class="skola-oblast-kartica">');
            var $top = $('<div class="skola-oblast-vrh">');
            $top.append($('<div class="skola-oblast-naslov">').text(obl.naziv));
            var badgeTxt = getProgramBadgeText(obl.programi);
            if (badgeTxt) {
                $top.append($('<span class="skola-program-oznaka">').text(badgeTxt));
            }
            $card.append($top);

            if (obl.kratak_opis) {
                $card.append($('<div class="skola-oblast-opis">').text(obl.kratak_opis));
            }

            var $prog = $('<div class="skola-progress-wrap">');
            $prog.append('<span>' + obl.broj_stavki + ' појмова</span>');
            $prog.append('<div class="skola-progress-bg"><div class="skola-progress-fill" style="width:' + (obl.pokrivenost || 0) + '%;"></div></div>');
            $prog.append('<span>' + (obl.pokrivenost || 0) + '%</span>');
            $card.append($prog);

            // Mini status badges for tests in this topic
            var types = getAvailableTestTypesForOblast(obl);
            if (types.length) {
                var $badges = $('<div class="skola-test-badges">');
                types.forEach(function (t) {
                    var passed = isTestPassed(obl.id, t.key);
                    $badges.append(
                        $('<span class="skola-test-badge">')
                            .toggleClass('passed', passed)
                            .text(t.short + (passed ? ' ✓' : ' ○'))
                    );
                });
                $card.append($badges);
            }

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

    function loadOblastLeaderboard(oblastId, tipTesta) {
        var $wrap = $('#skola_detalj_top_body');
        if (!$wrap.length) return;
        $wrap.html('<div class="text-muted small p-2">Учитавање листе...</div>');

        $.get('/api/skola/top', { oblast_id: oblastId, tip_testa: tipTesta })
            .done(function (data) {
                var rows = data.top || [];
                if (!rows.length) {
                    $wrap.html('<div class="text-muted small p-2">Још нема забележених резултата регистрованих корисника за овај тест. Будите први!</div>');
                    return;
                }
                var isSlepa = (tipTesta === 'slepa_karta');
                var html = '<table class="skola-top-table"><thead><tr><th>#</th><th>Корисник</th><th>Тачно</th>' +
                    (isSlepa ? '<th>Прос. одст.</th>' : '') +
                    '<th>Вријеме</th></tr></thead><tbody>';
                rows.forEach(function (r, idx) {
                    var m = Math.floor((r.vreme_sek || 0) / 60);
                    var s = String((r.vreme_sek || 0) % 60).padStart(2, '0');
                    html += '<tr>' +
                        '<td><strong>' + (idx + 1) + '.</strong></td>' +
                        '<td>' + escapeHtml(r.korisnik_ime) + '</td>' +
                        '<td><strong>' + r.procenat + '%</strong> <small class="text-muted">(' + r.tacnih + '/' + r.ukupno + ')</small></td>' +
                        (isSlepa ? '<td>' + (r.prosek_odstupanje_m !== null ? formatDistanceMeters(r.prosek_odstupanje_m) : '—') + '</td>' : '') +
                        '<td>' + m + ':' + s + '</td>' +
                        '</tr>';
                });
                html += '</tbody></table>';
                if (window.guestSkolaMode) {
                    html += '<div class="small text-muted p-1">Пријавите се бесплатно да би ваши резултати ушли на листу.</div>';
                }
                $wrap.html(html);
            })
            .fail(function () {
                $wrap.html('<div class="text-danger small p-2">Грешка при учитавању листе.</div>');
            });
    }

    function loadOverallLeaderboard() {
        var $wrap = $('#skola_overall_top_lista');
        if (!$wrap.length) return;
        $.get('/api/skola/top')
            .done(function (data) {
                var rows = data.top || [];
                if (!rows.length) {
                    $wrap.html('<div class="text-muted small p-1">Још нема положених тестова регистрованих корисника.</div>');
                    return;
                }
                var html = '<table class="skola-top-table"><thead><tr><th>#</th><th>Корисник</th><th>Положено</th><th>Просек</th></tr></thead><tbody>';
                rows.forEach(function (r, idx) {
                    html += '<tr>' +
                        '<td><strong>' + (idx + 1) + '.</strong></td>' +
                        '<td>' + escapeHtml(r.korisnik_ime) + '</td>' +
                        '<td><strong>' + r.polozeno_testova + '</strong></td>' +
                        '<td>' + r.prosek_procenat + '%</td>' +
                        '</tr>';
                });
                html += '</tbody></table>';
                $wrap.html(html);
            })
            .fail(function () {
                $wrap.html('<div class="text-muted small p-1">Није могуће учитати листу.</div>');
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
                renderGradeProgressBar();
                renderOblastiList();
                renderNivoAndRazredButtons();
                renderProgressOverviewByGrades();
            });
        $view.append($backBtn);

        $view.append($('<div style="font-weight:700;font-size:0.92rem;color:#1c222d;text-align:left;margin-bottom:3px;">').text(obl.naziv));
        if (obl.kratak_opis) {
            $view.append($('<div style="font-size:0.79rem;color:#555;text-align:left;margin-bottom:8px;">').text(obl.kratak_opis));
        }

        // Хармоника унутар наставне јединице (да сваки део има пун простор!)
        var $acc = $('<div id="skola_detalj_accordion">');

        // 1. Шта треба да знаш (иницијално отворено)
        var teze = Array.isArray(obl.teze) ? obl.teze : [];
        if (teze.length) {
            $acc.append(
                '<div class="skola-acc-header" data-toggle="collapse" data-target="#skola_acc_teze">' +
                '<i class="bi bi-lightbulb mr-1" style="color:#d98a00;"></i><strong>Шта треба да знаш</strong> ' +
                '<span class="bi bi-arrows-expand ml-1"></span></div>'
            );
            var $tezeCol = $('<div id="skola_acc_teze" class="collapse show" data-parent="#skola_detalj_accordion">');
            var $tezeBox = $('<div class="skola-teze-box mt-2">');
            var $ul = $('<ul>');
            teze.forEach(function (t) { $ul.append($('<li>').text(t)); });
            $tezeBox.append($ul);
            $tezeCol.append($tezeBox);
            $acc.append($tezeCol);
        }

        // 2. Провера знања
        var saGodinom = stavke.filter(function (s) { return s.godina !== null && s.godina !== undefined; });
        $acc.append(
            '<div class="skola-acc-header" data-toggle="collapse" data-target="#skola_acc_testovi">' +
            '<i class="bi bi-bullseye mr-1" style="color:#d98a00;"></i><strong>Провера знања</strong> ' +
            '<small class="text-muted">(праг ' + PASS_THRESHOLD + '%)</small> <span class="bi bi-arrows-expand ml-1"></span></div>'
        );
        var $testCol = $('<div id="skola_acc_testovi" class="collapse' + (teze.length ? '' : ' show') + '" data-parent="#skola_detalj_accordion">');
        var $testBody = $('<div class="mt-2">');

        if (stavke.length > 6) {
            var $modeBar = $('<div class="skola-tab-bar mb-2">');
            [
                { key: 'brzi', label: 'Брзи тест (6–8, мења питања)' },
                { key: 'pun', label: 'Пун тест (свих ' + stavke.length + ')' }
            ].forEach(function (m) {
                $modeBar.append(
                    $('<button type="button" class="skola-tab-btn">')
                        .text(m.label)
                        .toggleClass('active', state.quizMode === m.key)
                        .on('click', function () {
                            state.quizMode = m.key;
                            localStorage.setItem('skola_quiz_mode', m.key);
                            renderOblastDetails();
                            $('#skola_acc_teze').removeClass('show');
                            $('#skola_acc_testovi').addClass('show');
                        })
                );
            });
            $testBody.append($modeBar);
        }

        var $testGrid = $('<div class="skola-test-grid">');
        var availableTips = [];
        if (stavke.length >= 2) {
            availableTips.push({ key: 'slepa_karta', label: 'Слијепа карта' });
            availableTips.push({ key: 'pogodi_sa_karte', label: 'Погоди' });
            var p1 = isTestPassed(obl.id, 'slepa_karta');
            $testGrid.append(
                $('<button type="button" class="skola-test-btn">').toggleClass('passed', p1)
                    .html('<i class="bi bi-bullseye"></i><span>Слијепа карта' + (p1 ? ' ✓' : '') + '</span><small>Одступање у m/km</small>')
                    .on('click', function () { startSlepaKartaQuiz(); })
            );
            var p2 = isTestPassed(obl.id, 'pogodi_sa_karte');
            $testGrid.append(
                $('<button type="button" class="skola-test-btn">').toggleClass('passed', p2)
                    .html('<i class="bi bi-geo-alt"></i><span>Погоди са карте' + (p2 ? ' ✓' : '') + '</span><small>Кликни од понуђених</small>')
                    .on('click', function () { startPogodiSaKarteQuiz(); })
            );
        }
        if (saGodinom.length >= 2) {
            availableTips.push({ key: 'godina_dogadjaj', label: 'Године' });
            var p3 = isTestPassed(obl.id, 'godina_dogadjaj');
            $testGrid.append(
                $('<button type="button" class="skola-test-btn">').toggleClass('passed', p3)
                    .html('<i class="bi bi-calendar-event"></i><span>Година ↔ Догађај' + (p3 ? ' ✓' : '') + '</span><small>Упиши или изабери</small>')
                    .on('click', function () { startGodinaDogadjajQuiz(); })
            );
        }
        if (saGodinom.length >= 4) {
            availableTips.push({ key: 'hronologija', label: 'Хронологија' });
            var p4 = isTestPassed(obl.id, 'hronologija');
            $testGrid.append(
                $('<button type="button" class="skola-test-btn">').toggleClass('passed', p4)
                    .html('<i class="bi bi-signpost-split"></i><span>Хронолошка путања' + (p4 ? ' ✓' : '') + '</span><small>Поређај на карти</small>')
                    .on('click', function () { startHronologijaQuiz(); })
            );
        }
        $testBody.append($testGrid);
        $testCol.append($testBody);
        $acc.append($testCol);

        // 3. Прикажи на карти / Појмови на карти
        $acc.append(
            '<div class="skola-acc-header" data-toggle="collapse" data-target="#skola_acc_pojmovi">' +
            '<i class="bi bi-geo-alt mr-1" style="color:#d98a00;"></i><strong>Прикажи на карти — појмови (' + stavke.length + ')</strong> ' +
            '<span class="bi bi-arrows-expand ml-1"></span></div>'
        );
        var $pojmoviCol = $('<div id="skola_acc_pojmovi" class="collapse" data-parent="#skola_detalj_accordion">');
        var $list = $('<div class="border rounded bg-white mt-2 mb-2">');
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
        $pojmoviCol.append($list);
        $acc.append($pojmoviCol);

        // 4. 10 најбољих решавача (за ову наставну јединицу)
        if (availableTips.length) {
            $acc.append(
                '<div class="skola-acc-header" data-toggle="collapse" data-target="#skola_acc_top">' +
                '<i class="bi bi-award mr-1" style="color:#d98a00;"></i><strong>10 најбољих решавача</strong> ' +
                '<span class="bi bi-arrows-expand ml-1"></span></div>'
            );
            var $topCol = $('<div id="skola_acc_top" class="collapse" data-parent="#skola_detalj_accordion">');
            var $topInner = $('<div class="mt-2 mb-2">');
            var selectedTopTip = availableTips[0].key;
            var $tipBar = $('<div class="skola-tab-bar mb-2">');
            availableTips.forEach(function (tp) {
                $tipBar.append(
                    $('<button type="button" class="skola-tab-btn">')
                        .text(tp.label)
                        .toggleClass('active', tp.key === selectedTopTip)
                        .on('click', function () {
                            selectedTopTip = tp.key;
                            $tipBar.find('.skola-tab-btn').removeClass('active');
                            $(this).addClass('active');
                            loadOblastLeaderboard(obl.id, selectedTopTip);
                        })
                );
            });
            $topInner.append($tipBar, '<div id="skola_detalj_top_body" class="border rounded bg-white"></div>');
            $topCol.append($topInner);
            $topCol.on('show.bs.collapse', function () {
                loadOblastLeaderboard(obl.id, selectedTopTip);
            });
            $acc.append($topCol);
        }

        $view.append($acc);
    }

    // ==================== SMART QUESTION SELECTION (ROTATION) ====================
    function shuffle(arr) {
        var copy = arr.slice();
        for (var i = copy.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
        }
        return copy;
    }

    function pickQuestionsFromPool(pool) {
        if (state.quizMode === 'pun' || pool.length <= 6) {
            return shuffle(pool);
        }
        // Prioritize unmastered / previously missed items, then fill randomly up to 6-8
        var mastered = loadMasteredItems();
        var unmastered = shuffle(pool.filter(function (item) { return !(mastered[item.id] > 0); }));
        var known = shuffle(pool.filter(function (item) { return mastered[item.id] > 0; }));
        var targetCount = Math.min(pool.length, pool.length >= 10 ? 8 : 6);
        return shuffle(unmastered.concat(known).slice(0, targetCount));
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
            if (g.type === 'Point') return Math.round(turf.distance(clickPt, turf.point(g.coordinates), { units: 'meters' }));
            if (g.type === 'LineString') return Math.round(turf.pointToLineDistance(clickPt, turf.lineString(g.coordinates), { units: 'meters' }));
            if (g.type === 'Polygon') {
                var poly = turf.polygon(g.coordinates);
                if (turf.booleanPointInPolygon(clickPt, poly)) return 0;
                return Math.round(turf.pointToLineDistance(clickPt, turf.polygonToLine(poly), { units: 'meters' }));
            }
        } catch (e) {}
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
            if (typeof window.toggleMapLayers === 'function') window.toggleMapLayers();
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
            $('#skola_quiz_timer').text(Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'));
        }, 500);
    }

    // ==================== TEST 1: SLEPA KARTA ====================
    function startSlepaKartaQuiz() {
        var pitanja = pickQuestionsFromPool(state.activeStavke);
        beginQuizShell('slepa_karta', 'Слијепа карта (прецизност)', true);
        state.quiz.pitanja = pitanja;
        state.quiz.ukupno = pitanja.length;
        state.quiz.index = 0;

        var thresholdMeters = (state.activeOblast && (state.activeOblast.zum || 7) <= 3) ? 900000 : 45000;
        if (state.razred === 1) thresholdMeters = 120000;

        function showStep() {
            var q = state.quiz;
            if (!q || q.index >= q.pitanja.length) { finishQuiz(); return; }
            var item = q.pitanja[q.index];
            var $box = $('<div class="skola-quiz-box">');
            $box.append(
                '<div class="skola-quiz-header"><span>Задатак <strong>' + (q.index + 1) + ' / ' + q.ukupno + '</strong></span>' +
                '<span><i class="bi bi-clock mr-1"></i><span id="skola_quiz_timer">0:00</span></span></div>'
            );
            $box.append('<div class="skola-quiz-prompt">Кликни на карти где се налази:<br><span style="color:#b87000;">' + escapeHtml(item.naziv) + '</span></div>');
            $box.append('<div class="small text-muted">Подлога карте је без натписа. Кликни директно на карту!</div>');
            $box.append('<div id="skola_quiz_feedback_wrap"></div>');
            $box.append(
                $('<button type="button" class="btn btn-sm btn-outline-secondary mt-2" style="font-size:0.74rem;">Прекини тест</button>')
                    .on('click', function () { stopActiveQuiz(true); openOblastDetails(state.activeOblast.id); })
            );
            $('#skola_test_view').empty().append($box);

            if (q.mapClickHandler && karta) karta.off('click', q.mapClickHandler);
            q.mapClickHandler = function (e) {
                karta.off('click', q.mapClickHandler);
                q.mapClickHandler = null;

                var distM = computeDistanceToStavkaMeters(e.latlng, item);
                var isCorrect = distM <= thresholdMeters;
                if (isCorrect) q.tacnih++;
                markItemMastered(item.id, isCorrect);
                q.ukupnoOdstupanjeM += distM;

                var distTxt = formatDistanceMeters(distM);
                q.detalji.push({ pitanje: item.naziv, tacno: isCorrect, odstupanje_m: distM, odstupanje_tekst: distTxt });

                if (!window.skolaLayerGroup) window.skolaLayerGroup = L.layerGroup();
                window.skolaLayerGroup.clearLayers();
                L.circleMarker(e.latlng, { radius: 6, color: '#dc3545', fillColor: '#dc3545', fillOpacity: 0.9 }).addTo(window.skolaLayerGroup);
                createLayerForStavka(item, { highlight: true }).addTo(window.skolaLayerGroup);
                L.polyline([e.latlng, getStavkaCenterLatLng(item)], { color: isCorrect ? '#198754' : '#dc3545', weight: 2, dashArray: '5, 5' }).addTo(window.skolaLayerGroup);
                window.skolaLayerGroup.addTo(karta);

                var msg = isCorrect
                    ? '<strong>Одлично!</strong> Одступање: <strong>' + distTxt + '</strong>'
                    : '<strong>Ван опсега.</strong> Одступање: <strong>' + distTxt + '</strong>';
                var $fb = $('<div class="skola-quiz-feedback ' + (isCorrect ? 'ok' : 'err') + '">').html(msg + (item.opis ? '<div class="mt-1 small">' + escapeHtml(item.opis) + '</div>' : ''));
                var $nextBtn = $('<button type="button" class="btn btn-sm btn-warning font-weight-bold btn-block mt-2" style="color:#14181f;">')
                    .text(q.index + 1 < q.ukupno ? 'Следећи задатак →' : 'Погледај резултат')
                    .on('click', function () { q.index++; clearSkolaMap(); showStep(); });
                $('#skola_quiz_feedback_wrap').empty().append($fb, $nextBtn);
            };
            if (karta) karta.on('click', q.mapClickHandler);
        }
        showStep();
    }

    // ==================== TEST 2: POGODI SA KARTE ====================
    function startPogodiSaKarteQuiz() {
        var pitanja = pickQuestionsFromPool(state.activeStavke);
        beginQuizShell('pogodi_sa_karte', 'Погоди са карте', true);
        state.quiz.pitanja = pitanja;
        state.quiz.ukupno = pitanja.length;
        state.quiz.index = 0;

        function showStep() {
            var q = state.quiz;
            if (!q || q.index >= q.pitanja.length) { finishQuiz(); return; }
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
                    markItemMastered(target.id, isCorrect);
                    q.detalji.push({ pitanje: target.naziv, tacno: isCorrect, odstupanje_tekst: isCorrect ? 'погодак' : 'кликнуто: ' + st.naziv });

                    createLayerForStavka(target, { highlight: true }).addTo(window.skolaLayerGroup);
                    var $fb = $('<div class="skola-quiz-feedback ' + (isCorrect ? 'ok' : 'err') + '">').html(
                        isCorrect
                            ? '<strong>Тачно!</strong> То је ' + escapeHtml(target.naziv) + '.'
                            : '<strong>Нетачно.</strong> Кликнуо/ла си на <em>' + escapeHtml(st.naziv) + '</em>. Тачан одговор је означен наранџасто.'
                    );
                    var $nextBtn = $('<button type="button" class="btn btn-sm btn-warning font-weight-bold btn-block mt-2" style="color:#14181f;">')
                        .text(q.index + 1 < q.ukupno ? 'Следећи задатак →' : 'Погледај резултат')
                        .on('click', function () { q.index++; showStep(); });
                    $('#skola_quiz_feedback_wrap').empty().append($fb, $nextBtn);
                });
                lyr.addTo(window.skolaLayerGroup);
            });
            window.skolaLayerGroup.addTo(karta);

            var $box = $('<div class="skola-quiz-box">');
            $box.append(
                '<div class="skola-quiz-header"><span>Задатак <strong>' + (q.index + 1) + ' / ' + q.ukupno + '</strong></span>' +
                '<span><i class="bi bi-clock mr-1"></i><span id="skola_quiz_timer">0:00</span></span></div>'
            );
            $box.append('<div class="skola-quiz-prompt">Кликни на ознаку на карти која представља:<br><span style="color:#b87000;">' + escapeHtml(target.naziv) + '</span></div>');
            $box.append('<div id="skola_quiz_feedback_wrap"></div>');
            $box.append(
                $('<button type="button" class="btn btn-sm btn-outline-secondary mt-2" style="font-size:0.74rem;">Прекини тест</button>')
                    .on('click', function () { stopActiveQuiz(true); openOblastDetails(state.activeOblast.id); })
            );
            $('#skola_test_view').empty().append($box);
        }
        showStep();
    }

    // ==================== TEST 3: GODINA <-> DOGADJAJ ====================
    function startGodinaDogadjajQuiz() {
        var saGodinom = state.activeStavke.filter(function (s) { return s.godina !== null && s.godina !== undefined; });
        var pitanja = pickQuestionsFromPool(saGodinom);
        beginQuizShell('godina_dogadjaj', 'Година ↔ Догађај / Битка', false);
        state.quiz.pitanja = pitanja;
        state.quiz.ukupno = pitanja.length;
        state.quiz.index = 0;

        function showStep() {
            var q = state.quiz;
            if (!q || q.index >= q.pitanja.length) { finishQuiz(); return; }
            var item = q.pitanja[q.index];
            var askYear = (q.index % 2 === 1);

            clearSkolaMap();
            if (!window.skolaLayerGroup) window.skolaLayerGroup = L.layerGroup();
            createLayerForStavka(item, { highlight: true, hidePopup: true }).addTo(window.skolaLayerGroup);
            window.skolaLayerGroup.addTo(karta);
            if (karta) karta.panTo(getStavkaCenterLatLng(item));

            var $box = $('<div class="skola-quiz-box">');
            $box.append(
                '<div class="skola-quiz-header"><span>Задатак <strong>' + (q.index + 1) + ' / ' + q.ukupno + '</strong></span>' +
                '<span><i class="bi bi-clock mr-1"></i><span id="skola_quiz_timer">0:00</span></span></div>'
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
                    $inp.prop('disabled', true); $btn.prop('disabled', true);
                    var isCorrect = (val === item.godina);
                    if (isCorrect) q.tacnih++;
                    markItemMastered(item.id, isCorrect);
                    q.detalji.push({ pitanje: item.naziv + ' (година)', tacno: isCorrect, odstupanje_tekst: isCorrect ? String(item.godina) : 'унето ' + val + ', тачно ' + item.godina });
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

                var distractors = shuffle(saGodinom.filter(function (s) { return s.id !== item.id; })).slice(0, 3);
                var choices = shuffle([item].concat(distractors));
                var $choicesDiv = $('<div class="mt-2"><div class="small text-muted mb-1">Или изабери понуђени одговор:</div></div>');

                function resolveName(isCorrect, userAnswer) {
                    $inp.prop('disabled', true); $btn.prop('disabled', true);
                    $choicesDiv.find('button').prop('disabled', true);
                    if (isCorrect) q.tacnih++;
                    markItemMastered(item.id, isCorrect);
                    q.detalji.push({ pitanje: (item.godina_tekst || item.godina) + ' → ' + item.naziv, tacno: isCorrect, odstupanje_tekst: isCorrect ? 'тачно' : 'одговор: ' + userAnswer });
                    showFeedback(isCorrect, 'Тачан одговор: <strong>' + escapeHtml(item.naziv) + '</strong>.');
                }

                $btn.on('click', function () {
                    var raw = $inp.val().trim();
                    if (!raw) return;
                    var norm = normalizeText(raw);
                    var accepted = [item.naziv].concat((item.alternativni_nazivi || '').split('|')).map(normalizeText).filter(Boolean);
                    var isCorrect = accepted.some(function (a) {
                        return norm === a || (norm.length >= 4 && a.indexOf(norm) !== -1) || (a.length >= 4 && norm.indexOf(a) !== -1);
                    });
                    resolveName(isCorrect, raw);
                });
                $inp.on('keydown', function (e) { if (e.key === 'Enter') $btn.trigger('click'); });

                choices.forEach(function (ch) {
                    $choicesDiv.append($('<button type="button" class="skola-option-btn">').text(ch.naziv).on('click', function () { resolveName(ch.id === item.id, ch.naziv); }));
                });
                $box.append($choicesDiv);
            }

            function showFeedback(isCorrect, textHtml) {
                var $fb = $('<div class="skola-quiz-feedback ' + (isCorrect ? 'ok' : 'err') + '">').html((isCorrect ? '<strong>Тачно!</strong> ' : '<strong>Нетачно.</strong> ') + textHtml);
                var $nextBtn = $('<button type="button" class="btn btn-sm btn-warning font-weight-bold btn-block mt-2" style="color:#14181f;">')
                    .text(q.index + 1 < q.ukupno ? 'Следећи задатак →' : 'Погледај резултат')
                    .on('click', function () { q.index++; showStep(); });
                $('#skola_quiz_feedback_wrap').empty().append($fb, $nextBtn);
            }

            $box.append('<div id="skola_quiz_feedback_wrap"></div>');
            $box.append(
                $('<button type="button" class="btn btn-sm btn-outline-secondary mt-2" style="font-size:0.74rem;">Прекини тест</button>')
                    .on('click', function () { stopActiveQuiz(true); openOblastDetails(state.activeOblast.id); })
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
        var hadErrorOnStep = false;
        var pathCoords = [];

        clearSkolaMap();
        if (!window.skolaLayerGroup) window.skolaLayerGroup = L.layerGroup();

        var $box = $('<div class="skola-quiz-box">');
        $box.append(
            '<div class="skola-quiz-header"><span>Поређај <strong>4 догађаја</strong></span>' +
            '<span><i class="bi bi-clock mr-1"></i><span id="skola_quiz_timer">0:00</span></span></div>'
        );
        $box.append('<div class="skola-quiz-prompt">Кликни тачке на карти <span style="color:#b87000;">редом од најстарије ка најновијој</span>!</div>');
        $box.append('<div id="skola_hrono_progress" class="small text-muted mb-2">Изабери 1. (најстарији) догађај...</div>');
        $box.append('<div id="skola_quiz_feedback_wrap"></div>');
        $box.append(
            $('<button type="button" class="btn btn-sm btn-outline-secondary mt-2" style="font-size:0.74rem;">Прекини тест</button>')
                .on('click', function () { stopActiveQuiz(true); openOblastDetails(state.activeOblast.id); })
        );
        $('#skola_test_view').empty().append($box);

        chosen.forEach(function (st) {
            var center = getStavkaCenterLatLng(st);
            var marker = L.circleMarker(center, { radius: 9, color: '#1c222d', weight: 2, fillColor: '#f5a615', fillOpacity: 0.95 }).addTo(window.skolaLayerGroup);
            marker.bindTooltip(escapeHtml(st.naziv), { permanent: true, direction: 'top', offset: [0, -8] });

            marker.on('click', function () {
                if (stepIdx >= sorted.length) return;
                var expected = sorted[stepIdx];
                if (st.id === expected.id) {
                    if (!hadErrorOnStep) state.quiz.tacnih++;
                    hadErrorOnStep = false;
                    marker.setStyle({ fillColor: '#198754', color: '#0f5132' });
                    pathCoords.push(center);
                    if (pathCoords.length >= 2) {
                        L.polyline(pathCoords, { color: '#198754', weight: 3, dashArray: '6, 4' }).addTo(window.skolaLayerGroup);
                    }
                    state.quiz.detalji.push({ pitanje: (stepIdx + 1) + '. ' + expected.naziv, tacno: true, odstupanje_tekst: expected.godina_tekst || String(expected.godina) });
                    stepIdx++;
                    if (stepIdx >= sorted.length) {
                        finishQuiz();
                    } else {
                        $('#skola_hrono_progress').html('Одлично! Сада кликни <strong>' + (stepIdx + 1) + '.</strong> догађај по реду.');
                        $('#skola_quiz_feedback_wrap').empty();
                    }
                } else {
                    hadErrorOnStep = true;
                    $('#skola_quiz_feedback_wrap').html(
                        '<div class="skola-quiz-feedback err">Погрешан редослед — <strong>' + escapeHtml(st.naziv) + '</strong> је из <strong>' + escapeHtml(st.godina_tekst || String(st.godina)) + '</strong>. Покушај поново!</div>'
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
        var passed = procenat >= PASS_THRESHOLD;

        // Immediately record progress locally + refresh grade progress indicators
        saveLocalProgressEntry(state.activeOblast.id, q.tip, procenat);
        renderNivoAndRazredButtons();
        renderGradeProgressBar();
        renderProgressOverviewByGrades();

        // Automatically persist result for logged-in users so Top 10 leaderboard & history update right away
        if (!window.guestSkolaMode) {
            $.ajax({
                url: '/api/skola/rezultati',
                method: 'POST',
                contentType: 'application/json',
                data: JSON.stringify({
                    oblast_id: state.activeOblast.id,
                    tip_testa: q.tip,
                    tacnih: q.tacnih,
                    ukupno: q.ukupno,
                    ukupno_odstupanje_m: q.ukupnoOdstupanjeM,
                    vreme_sek: elapsedSek,
                    detalji: q.detalji
                }),
                success: function () {
                    loadMojiRezultati();
                    loadOverallLeaderboard();
                }
            });
        }

        if (q.prevLayersVisible !== undefined) {
            window.layersVisible = q.prevLayersVisible;
            if (typeof window.toggleMapLayers === 'function') window.toggleMapLayers();
        }

        var min = Math.floor(elapsedSek / 60);
        var sek = String(elapsedSek % 60).padStart(2, '0');

        var $box = $('<div class="skola-quiz-box">');
        $box.append(
            '<div style="font-weight:700;font-size:0.95rem;color:#1c222d;margin-bottom:4px;">' +
            '<i class="bi bi-award mr-1" style="color:#d98a00;"></i>Резултат теста ' +
            (passed ? '<span class="badge badge-success ml-1">Положено ✓</span>' : '<span class="badge badge-light border ml-1">Праг ' + PASS_THRESHOLD + '%</span>') +
            '</div>'
        );
        $box.append('<div class="small text-muted mb-2">' + escapeHtml(state.activeOblast.naziv) + ' — ' + escapeHtml(q.title) + '</div>');

        $box.append(
            '<div class="p-2 rounded mb-2" style="background:#fff8eb;border:1px solid #f0dfb8;">' +
            '<div>Тачних одговора: <strong>' + q.tacnih + ' / ' + q.ukupno + ' (' + procenat + '%)</strong></div>' +
            '<div>Вријеме: <strong>' + min + ':' + sek + '</strong></div>' +
            (q.ukupnoOdstupanjeM !== null ? '<div>Укупно одступање: <strong>' + formatDistanceMeters(q.ukupnoOdstupanjeM) + '</strong></div>' : '') +
            '</div>'
        );

        q.detalji.forEach(function (d, i) {
            $box.append(
                '<div class="skola-result-row">' +
                '<span>' + (i + 1) + '. ' + escapeHtml(d.pitanje) + '</span>' +
                '<span style="color:' + (d.tacno ? '#198754' : '#dc3545') + ';font-weight:600;white-space:nowrap;">' +
                (d.tacno ? '✓ ' : '✗ ') + escapeHtml(d.odstupanje_tekst || '') +
                '</span></div>'
            );
        });

        var $form = $('<div class="mt-3 pt-2 border-top">');
        $form.append('<div style="font-size:0.8rem;font-weight:700;margin-bottom:6px;">Подели резултат са наставником или родитељем:</div>');
        $form.append('<input type="text" id="skola_res_ime" class="form-control form-control-sm mb-1" placeholder="Име и презиме ученика" maxlength="100">');
        $form.append('<input type="text" id="skola_res_odeljenje" class="form-control form-control-sm mb-1" placeholder="Одељење (нпр. 7/2 — опционо)" maxlength="30">');
        $form.append('<input type="email" id="skola_res_eposta" class="form-control form-control-sm mb-2" placeholder="Е-пошта наставника или родитеља (опционо)" maxlength="120">');

        function buildPlainReportText() {
            var ime = $('#skola_res_ime').val().trim() || 'Ученик';
            var odeljenje = $('#skola_res_odeljenje').val().trim();
            var rLabel = state.activeOblast.razred >= 9
                ? ('Средња школа, ' + RAZRED_LABELS[state.activeOblast.razred] + ' разред')
                : (state.activeOblast.razred + '. разред ОШ');
            var lines = [
                'КАРТА.СРБ — Школски кутак (Извјештај теста)',
                'Ученик: ' + ime + (odeljenje ? ' (' + odeljenje + ')' : ''),
                'Разред: ' + rLabel,
                'Област: ' + state.activeOblast.naziv,
                'Тест: ' + q.title,
                'Резултат: ' + q.tacnih + ' / ' + q.ukupno + ' (' + procenat + '%)',
                'Вријеме: ' + min + ':' + sek
            ];
            if (q.ukupnoOdstupanjeM !== null) {
                lines.push('Укупно одступање: ' + formatDistanceMeters(q.ukupnoOdstupanjeM));
            }
            lines.push('');
            lines.push('Задаци:');
            q.detalji.forEach(function (d, i) {
                lines.push((i + 1) + '. ' + d.pitanje + ' — ' + (d.tacno ? 'Тачно' : 'Нетачно') + (d.odstupanje_tekst ? ' (' + d.odstupanje_tekst + ')' : ''));
            });
            return lines.join('\n');
        }

        var $btnRow = $('<div class="d-flex flex-wrap" style="gap:6px;">');
        var $copyBtn = $('<button type="button" class="btn btn-sm btn-warning font-weight-bold flex-fill" style="color:#14181f;">')
            .html('<i class="bi bi-clipboard mr-1"></i>Копирај извјештај');
        var $mailtoBtn = $('<button type="button" class="btn btn-sm btn-outline-secondary flex-fill">')
            .html('<i class="bi bi-envelope mr-1"></i>Пошаљи са своје е-поште');
        $btnRow.append($copyBtn, $mailtoBtn);

        var $status = $('<div id="skola_res_status" class="small mt-2" style="display:none;"></div>');

        $copyBtn.on('click', function () {
            var txt = buildPlainReportText();
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(txt).then(function () {
                    $status.text('Извјештај је копиран! Налепите га у Viber, WhatsApp или е-пошту.').css('color', '#198754').show();
                }).catch(function () {
                    $status.text('Копирање није успело.').css('color', '#dc3545').show();
                });
            } else {
                var ta = document.createElement('textarea');
                ta.value = txt;
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch (e) {}
                document.body.removeChild(ta);
                $status.text('Извјештај је копиран! Налепите га у Viber, WhatsApp или е-пошту.').css('color', '#198754').show();
            }
        });

        $mailtoBtn.on('click', function () {
            var to = $('#skola_res_eposta').val().trim();
            var ime = $('#skola_res_ime').val().trim() || 'Ученик';
            var subject = 'КАРТА.СРБ Школа: ' + ime + ' — ' + q.tacnih + '/' + q.ukupno + ' (' + procenat + '%)';
            var body = buildPlainReportText();
            window.location.href = 'mailto:' + encodeURIComponent(to) +
                '?subject=' + encodeURIComponent(subject) +
                '&body=' + encodeURIComponent(body);
        });

        $form.append($btnRow, $status);
        $box.append($form);

        var $actions = $('<div class="d-flex mt-3" style="gap:6px;">');
        $actions.append(
            $('<button type="button" class="btn btn-sm btn-outline-secondary flex-fill">Назад на лекцију</button>')
                .on('click', function () { state.quiz = null; openOblastDetails(state.activeOblast.id); })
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
                    var rLabel = r.razred >= 9 ? ('Ср. ' + RAZRED_LABELS[r.razred]) : ((r.razred || '') + '. раз.');
                    var odstup = r.ukupno_odstupanje_m !== null && r.ukupno_odstupanje_m !== undefined
                        ? ' | ' + formatDistanceMeters(r.ukupno_odstupanje_m)
                        : '';
                    $list.append(
                        '<div class="skola-result-row">' +
                        '<span><strong>' + rLabel + '</strong> ' + escapeHtml(r.oblast_naziv || '') + '</span>' +
                        '<span class="text-nowrap"><strong>' + r.tacnih + '/' + r.ukupno + '</strong>' + escapeHtml(odstup) + '</span>' +
                        '</div>'
                    );
                });
            });
    }

    function initSkolaSection() {
        console.log('Škola section initialized (Phase 2)');

        $('#skola_guest_banner').toggle(Boolean(window.guestSkolaMode));

        $('#skola_clear_map_btn').off('click.skola').on('click.skola', function () {
            stopActiveQuiz(true);
            clearSkolaMap();
        });

        $('#skola_nivo_bar .skola-tab-btn').off('click.skola').on('click.skola', function () {
            var newNivo = $(this).attr('data-nivo');
            if (newNivo === state.nivo) return;
            state.nivo = newNivo;
            state.razred = newNivo === 'srednja' ? 9 : 6;
            localStorage.setItem('skola_razred', String(state.razred));
            stopActiveQuiz(true);
            clearSkolaMap();
            renderNivoAndRazredButtons();
            renderPredmetButtons();
            filterAndRenderOblasti();
        });

        $('#skola_program_select').val(state.program).off('change.skola').on('change.skola', function () {
            state.program = $(this).val() || 'SVI';
            localStorage.setItem('skola_program', state.program);
            stopActiveQuiz(true);
            clearSkolaMap();
            loadAllOblastiAndProgress();
        });

        loadAllOblastiAndProgress();
        loadMojiRezultati();
        loadOverallLeaderboard();
    }

    window.initSkolaSection = initSkolaSection;
})();
