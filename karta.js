var tilelayer2;
var drawnItems;
var drawnControl;
var tilelayer1_clean;
var tilelayer2_clean;
var tilelayer_outdoors;
var tilelayer_dark;
var tilelayer_light;

window.layersVisible = true;
window.currentBasemap = 'teren';
window.pendingStartupBasemap = null;

// Конфигурација уводног видеа (9:16 за телефон, 16:9 за десктоп/таблет)
window.INTRO_VIDEO_CONFIG = {
    ready: true,
    desktopSrc: 'video/uvod-desktop.mp4',
    mobileSrc: 'video/uvod-mobile.mp4'
};

window.getIntroVideoMedia = function () {
    var isMobile = window.innerWidth <= 768;
    var src = isMobile ? window.INTRO_VIDEO_CONFIG.mobileSrc : window.INTRO_VIDEO_CONFIG.desktopSrc;
    return {
        isMobile: isMobile,
        src: src,
        previewSrc: src ? (src + '#t=0.5') : ''
    };
};

window.markIntroVideoSeen = function () {
    if (!window.INTRO_VIDEO_CONFIG.ready || window.currentUserIntroSeen) return;
    window.currentUserIntroSeen = true;
    $.post('api/user/intro-seen').fail(function (err) {
        console.error('Failed to mark intro as seen:', err);
    });
};

window.openIntroVideoLightbox = function () {
    var cfg = window.INTRO_VIDEO_CONFIG;
    var media = window.getIntroVideoMedia();
    var $lightbox = $('#intro_video_lightbox');
    var $video = $('#intro_video_player');
    var $placeholder = $('#intro_video_placeholder');

    if (cfg.ready && media.src) {
        $placeholder.hide();
        if ($video.attr('src') !== media.src) {
            $video.attr('src', media.src);
        }
        $video.show();
        $lightbox.addClass('show');
        var videoEl = $video[0];
        if (videoEl) {
            videoEl.muted = true;
            videoEl.currentTime = 0;
            var playPromise = videoEl.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch(function () { /* Корисник може покренути преко контрола */ });
            }
        }
    } else {
        $video.hide();
        $placeholder.show();
        $lightbox.addClass('show');
    }
};

window.closeIntroVideoLightbox = function () {
    var $lightbox = $('#intro_video_lightbox');
    var videoEl = $('#intro_video_player')[0];
    if (videoEl) {
        videoEl.pause();
        try { videoEl.currentTime = 0; } catch (e) { /* ignore */ }
    }
    $lightbox.removeClass('show');
};

window.openWelcomeIntroModal = function () {
    var cfg = window.INTRO_VIDEO_CONFIG;
    var media = window.getIntroVideoMedia();
    var $preview = $('#welcome_intro_poster_video');

    if (cfg.ready && media.previewSrc) {
        if ($preview.attr('src') !== media.previewSrc) {
            $preview.attr('src', media.previewSrc);
        }
        $preview.show();
        $('#welcome_intro_poster_caption').text('Покрени видео водич');
    } else {
        $preview.hide();
        $('#welcome_intro_poster_caption').text('Уводни видео — ускоро');
    }
    $('#welcome_intro_overlay').addClass('show');
};

window.closeWelcomeIntroModal = function (shouldMarkSeen) {
    $('#welcome_intro_overlay').removeClass('show');
    if (shouldMarkSeen) {
        window.markIntroVideoSeen();
    }
};

// LEGACY: Hardcoded dropdown options for themes
// This array is kept for backward compatibility and as a fallback if the API fails
// New implementation fetches options dynamically from /api/v2/theme-options/:tema_id
// Structure: table[tema_id][type][index] where type: 0=razred, 1=vrsta, 2=podvrsta
// Table definition moved to js/config/theme_config.js

//da se karta i sloj prilagode promenama
$(document).ready(function () {
    var isSkolaEntry = false;
    try {
        var entryParams = new URLSearchParams(window.location.search || '');
        isSkolaEntry = entryParams.get('skola') === '1';
    } catch (e) {}

    function enterGuestSkolaMode() {
        window.guestSkolaMode = true;
        window.currentUserId = 0;
        // Hide all tabs except Škola and Exit/Login
        $('#navodi .nav-item').not('#skola_tab_icon, #logout-link').hide();
        $('#logout-link').attr('title', 'пријава / излаз');
        $('#logout-link .nav-label').text('Пријава / Излаз');
        // Remove intro overlays quickly so map is clean for learning
        setTimeout(function () {
            if (window.skadarMarker && karta && karta.hasLayer(window.skadarMarker)) {
                karta.removeLayer(window.skadarMarker);
            }
            if (window.vardilPolygon && karta && karta.hasLayer(window.vardilPolygon)) {
                karta.removeLayer(window.vardilPolygon);
            }
            $('#skola_tab_icon').trigger('click');
        }, 250);
    }

    // Check authentication immediately (use optional=1 in ?skola=1 mode to avoid console 401)
    $.get(isSkolaEntry ? 'api/check-auth?optional=1' : 'api/check-auth')
        .done(function (data) {
            if (!data || !data.user) {
                if (isSkolaEntry) {
                    enterGuestSkolaMode();
                } else {
                    window.location.href = 'index.html';
                }
                return;
            }
            window.currentUserIsOwner = Boolean(data.is_owner);
            window.currentUserEditorTemaIds = Array.isArray(data.editor_tema_ids)
                ? data.editor_tema_ids.map(Number)
                : [];
            if (data.is_admin) {
                $('#urednik_tab_icon').show();
            }
            if (typeof window.applyUrednikRoleVisibility === 'function') {
                window.applyUrednikRoleVisibility();
            }
            if (typeof window.updatePrikaziSveVisibility === 'function') {
                window.updatePrikaziSveVisibility();
            }
            if (data.user) {
                window.currentUserId = data.user.id;
                window.currentUserProfilePic = data.user.slika_url; // Global storage
                window.currentUserAvatarRing = data.user.avatar_ring || null;
                window.currentUserIntroSeen = Boolean(data.user.vidio_uvod);

                // Прикажи слој добродошлице само при првом уласку када су видеи спремни
                // (preskoči ako korisnik dolazi direktno preko ?open=... linka da mu odmah pokažemo traženi prikaz)
                var initialOpenParam = null;
                var initialAutoplay = false;
                try {
                    var urlParams = new URLSearchParams(window.location.search || '');
                    initialOpenParam = urlParams.get('open');
                    initialAutoplay = urlParams.get('autoplay') === '1';
                } catch (e) {}

                if (window.INTRO_VIDEO_CONFIG.ready && !window.currentUserIntroSeen && !initialOpenParam) {
                    window.openWelcomeIntroModal();
                }

                // If user arrived via a shared link, Push notification, or email finding link (?open=p:tema:id or ?open=s:slug)
                if (initialOpenParam) {
                    handleDeepLinkOpen(initialOpenParam, initialAutoplay);
                    if (window.history && window.history.replaceState) {
                        window.history.replaceState({}, '', window.location.pathname);
                    }
                }

                // Load user's personal maps & custom home view (deep links always take precedence)
                if (window.MyMaps && typeof window.MyMaps.loadAndApplyStartup === 'function') {
                    window.MyMaps.loadAndApplyStartup(Boolean(initialOpenParam));
                }

                // If user opened karta.html?skola=1 while logged in, open Škola tab automatically
                var initialSkolaParam = false;
                try {
                    var skolaUrlParams = new URLSearchParams(window.location.search || '');
                    initialSkolaParam = skolaUrlParams.get('skola') === '1';
                } catch (e) {}
                if (initialSkolaParam && !initialOpenParam) {
                    setTimeout(function () {
                        $('#skola_tab_icon').trigger('click');
                    }, 350);
                }

                // Gradually fade out Skadar marker and Vardil polygon after 5 seconds (only if no deep link opened)
                if (!initialOpenParam) setTimeout(function () {
                    var fadeDurationMs = 3500;
                    var startStrokeOpacity = 0.65;
                    var startFillOpacity = 0.22;
                    var fadeStart = null;

                    function stepFade(timestamp) {
                        if (!fadeStart) fadeStart = timestamp;
                        var progress = Math.min(1, (timestamp - fadeStart) / fadeDurationMs);
                        var factor = 1 - progress;

                        if (window.skadarMarker && karta && karta.hasLayer(window.skadarMarker)) {
                            window.skadarMarker.setOpacity(factor);
                        }
                        if (window.vardilPolygon && karta && karta.hasLayer(window.vardilPolygon)) {
                            window.vardilPolygon.setStyle({
                                opacity: startStrokeOpacity * factor,
                                fillOpacity: startFillOpacity * factor
                            });
                        }

                        if (progress < 1) {
                            requestAnimationFrame(stepFade);
                        } else {
                            if (window.skadarMarker && karta) {
                                karta.removeLayer(window.skadarMarker);
                            }
                            if (window.vardilPolygon && karta) {
                                karta.removeLayer(window.vardilPolygon);
                            }
                        }
                    }

                    requestAnimationFrame(stepFade);
                }, 5000);
            }
        })
        .fail(function () {
            if (isSkolaEntry) {
                enterGuestSkolaMode();
            } else {
                window.location.href = 'index.html';
            }
        });

    // Logout handler
    $('#logout-link').click(function () {
        if (window.guestSkolaMode) {
            window.location.href = 'index.html';
            return;
        }
        $.post('api/logout', function () {
            window.location.href = 'index.html';
        });
    });
    $('#kartaid').height(window.innerHeight)
    $('.sloj_vidi').height(window.innerHeight - 78)
    $(window).resize(function () {
        $('#kartaid').height(window.innerHeight)
        $('.sloj_vidi').height(window.innerHeight - 78)
    });
    //za gornji desni ugao tumačenja (samo na većim ekranima)
    if (window.innerWidth > 768) {
        $('[data-toggle="tooltip"]').tooltip();
    }

    // Mobile hamburger menu toggle
    function closeMobileMenu() {
        $('#navodi').removeClass('open');
        $('#mobile-menu-toggle').attr('aria-expanded', 'false');
        $('#mobile-menu-toggle i').removeClass('bi-x-lg').addClass('bi-list');
    }

    $('#mobile-menu-toggle').on('click', function (e) {
        e.stopPropagation();
        var isOpen = $('#navodi').toggleClass('open').hasClass('open');
        $(this).attr('aria-expanded', isOpen ? 'true' : 'false');
        $(this).find('i').toggleClass('bi-list', !isOpen).toggleClass('bi-x-lg', isOpen);
    });

    $(document).on('click', '#navodi .nav-item', function () {
        closeMobileMenu();
    });

    $(document).on('click', function (e) {
        if ($('#navodi').hasClass('open') &&
            !$(e.target).closest('#navodi, #mobile-menu-toggle').length) {
            closeMobileMenu();
        }
    });

    $('#mobile-panel-close').on('click', function () {
        $('#section-content').removeClass('in');
        currentSection = null;
    });

    // Welcome intro overlay & fullscreen video lightbox handlers
    $('#welcome_intro_close, #welcome_intro_skip').on('click', function () {
        window.closeWelcomeIntroModal(true);
    });

    $('#welcome_intro_overlay').on('click', function (e) {
        if (e.target === this) {
            window.closeWelcomeIntroModal(true);
        }
    });

    $('#welcome_intro_poster_btn').on('click keydown', function (e) {
        if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        window.closeWelcomeIntroModal(true);
        window.openIntroVideoLightbox();
    });

    $('#intro_video_lightbox_close').on('click', function () {
        window.closeIntroVideoLightbox();
    });

    $('#intro_video_lightbox').on('click', function (e) {
        if (e.target === this || $(e.target).hasClass('intro-video-lightbox-inner')) {
            window.closeIntroVideoLightbox();
        }
    });

    $(document).on('keydown', function (e) {
        if (e.key === 'Escape') {
            if ($('#intro_video_lightbox').hasClass('show')) {
                window.closeIntroVideoLightbox();
            } else if ($('#welcome_intro_overlay').hasClass('show')) {
                window.closeWelcomeIntroModal(true);
            }
        }
    });

    // Initialize map after height is set - centered on Skadar
    // Disable default zoom control to add custom Serbian one
    karta = L.map('kartaid', {
        zoomControl: false,
        tap: false
    }).setView([42.046475, 19.494058], 6);

    // Add custom zoom control with Serbian text
    L.control.zoom({
        zoomInTitle: 'Приближи',
        zoomOutTitle: 'Удаљи'
    }).addTo(karta);

    // Load Mapbox public tokens from backend (.env) so no tokens are hardcoded in git
    function initMapboxTileLayers(tokenDefault, tokenClean) {
        tilelayer1 = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(tokenDefault), {
        maxZoom: 18,
        attribution: '<a target="_blank" href="https://mapicons.mapsmarker.com/">Map Icons Collection</a> | Map data &copy; <a target="_blank" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
            'Imagery © <a target="_blank" href="https://www.mapbox.com/">Mapbox</a>',
        id: 'mapbox/streets-v11',
        tileSize: 512,
        zoomOffset: -1,
        crossOrigin: 'anonymous'
    });
        tilelayer2 = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(tokenDefault), {
        maxZoom: 18,
        attribution: '<a href="https://mapicons.mapsmarker.com/">Map Icons Collection</a> | Map data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
            'Imagery © <a href="https://www.mapbox.com/">Mapbox</a>',
        id: 'mapbox/streets-v11',
        tileSize: 512,
        zoomOffset: -1,
        crossOrigin: 'anonymous'
    });

    // Clean terrain layer (terenx)
        tilelayer1_clean = L.tileLayer('https://api.mapbox.com/styles/v1/krajisnik/cmioh6qyt00n601s96mry52fh/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(tokenClean), {
        maxZoom: 18,
        attribution: '<a target="_blank" href="https://mapicons.mapsmarker.com/">Map Icons Collection</a> | Map data &copy; <a target="_blank" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
            'Imagery © <a target="_blank" href="https://www.mapbox.com/">Mapbox</a>',
        tileSize: 512,
        zoomOffset: -1,
        crossOrigin: 'anonymous'
    });

    // Clean satellite layer (satelitx)
        tilelayer2_clean = L.tileLayer('https://api.mapbox.com/styles/v1/krajisnik/cmiogi93c015f01s61utu9qg8/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(tokenClean), {
        maxZoom: 18,
        attribution: '<a href="https://mapicons.mapsmarker.com/">Map Icons Collection</a> | Map data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
            'Imagery © <a href="https://www.mapbox.com/">Mapbox</a>',
        tileSize: 512,
        zoomOffset: -1,
        crossOrigin: 'anonymous'
    });

    // Extra basemaps using existing Mapbox token
        tilelayer_outdoors = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(tokenDefault), {
        maxZoom: 18,
        attribution: '<a target="_blank" href="https://mapicons.mapsmarker.com/">Map Icons Collection</a> | Map data &copy; <a target="_blank" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
            'Imagery © <a href="https://www.mapbox.com/">Mapbox</a>',
        tileSize: 512,
        zoomOffset: -1,
        crossOrigin: 'anonymous'
    });

        tilelayer_dark = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/dark-v11/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(tokenDefault), {
        maxZoom: 18,
        attribution: '<a target="_blank" href="https://mapicons.mapsmarker.com/">Map Icons Collection</a> | Map data &copy; <a target="_blank" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
            'Imagery © <a href="https://www.mapbox.com/">Mapbox</a>',
        tileSize: 512,
        zoomOffset: -1,
        crossOrigin: 'anonymous'
    });

        tilelayer_light = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/light-v11/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(tokenDefault), {
        maxZoom: 18,
        attribution: '<a target="_blank" href="https://mapicons.mapsmarker.com/">Map Icons Collection</a> | Map data &copy; <a target="_blank" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
            'Imagery © <a href="https://www.mapbox.com/">Mapbox</a>',
        tileSize: 512,
        zoomOffset: -1,
        crossOrigin: 'anonymous'
    });

        var initialKey = window.pendingStartupBasemap || window.currentBasemap || 'teren';
        window.pendingStartupBasemap = null;
        window.setMapBasemap(initialKey);
    }

    window.setMapBasemap = function (basemapKey) {
        var validKeys = ['teren', 'teren_clean', 'satelit', 'outdoors', 'dark', 'light'];
        var key = validKeys.indexOf(basemapKey) !== -1 ? basemapKey : 'teren';
        window.currentBasemap = key;

        if (!karta || !tilelayer1 || !tilelayer2 || !tilelayer1_clean || !tilelayer2_clean) {
            window.pendingStartupBasemap = key;
            return;
        }

        [tilelayer1, tilelayer1_clean, tilelayer2, tilelayer2_clean, tilelayer_outdoors, tilelayer_dark, tilelayer_light].forEach(function (tl) {
            if (tl && karta.hasLayer(tl)) karta.removeLayer(tl);
        });

        if (key === 'teren_clean') {
            window.layersVisible = false;
            karta.addLayer(tilelayer1_clean);
            $('#promjena_karte').text('сателит');
            $('#switch_slojevi').prop('checked', false);
        } else if (key === 'satelit') {
            karta.addLayer(window.layersVisible ? tilelayer2 : tilelayer2_clean);
            $('#promjena_karte').text('терен');
        } else if (key === 'outdoors' && tilelayer_outdoors) {
            karta.addLayer(tilelayer_outdoors);
            $('#promjena_karte').text('сателит');
        } else if (key === 'dark' && tilelayer_dark) {
            karta.addLayer(tilelayer_dark);
            $('#promjena_karte').text('сателит');
        } else if (key === 'light' && tilelayer_light) {
            karta.addLayer(tilelayer_light);
            $('#promjena_karte').text('сателит');
        } else {
            window.layersVisible = true;
            karta.addLayer(tilelayer1);
            $('#promjena_karte').text('сателит');
            $('#switch_slojevi').prop('checked', true);
        }

        $(document).trigger('karta:basemapChanged', [key]);
    };

    // Toggle function
    window.toggleMapLayers = function () {
        if (!karta || !tilelayer1 || !tilelayer2 || !tilelayer1_clean || !tilelayer2_clean) return;
        if (window.currentBasemap === 'teren' || window.currentBasemap === 'teren_clean') {
            window.setMapBasemap(window.layersVisible ? 'teren' : 'teren_clean');
        } else if (window.currentBasemap === 'satelit') {
            window.setMapBasemap('satelit');
        }
    };

    fetch('/api/config/mapbox')
        .then(function (r) { return r.json(); })
        .then(function (cfg) {
            initMapboxTileLayers(cfg.tokenDefault || '', cfg.tokenClean || cfg.tokenDefault || '');
        })
        .catch(function (err) {
            console.error('Failed to load Mapbox config:', err);
        });

    var idpointinfo = 0;
    var idpointtable = null;
    var sidebar = L.control.sidebar('sidebar', {
        position: 'left'
    });
    karta.addControl(sidebar);
    window.sidebarControl = sidebar;

    function ensureThemeOptionsLoaded(themeId) {
        if (typeof window.themeOptionsCache === 'undefined') {
            window.themeOptionsCache = {};
        }
        if (!themeId || window.themeOptionsCache[themeId]) {
            return Promise.resolve();
        }
        return fetch('/api/v2/theme-options/' + themeId)
            .then(function (r) {
                if (!r.ok) {
                    throw new Error('Failed to fetch theme options');
                }
                return r.json();
            })
            .then(function (data) {
                var options = (data && data.options) ? data.options : (data || {});
                window.themeOptionsCache[themeId] = [
                    options.razred || [],
                    options.vrsta || [],
                    options.podvrsta || []
                ];
                if (data && data.colors) {
                    if (typeof window.themeOptionColorsCache === 'undefined') {
                        window.themeOptionColorsCache = {};
                    }
                    window.themeOptionColorsCache[String(themeId)] = data.colors;
                }
            })
            .catch(function (err) {
                console.error('Error loading theme options:', err);
            });
    }

    function showPointDetails(idpoint, targetTabela, highlightCommentId) {
        var activeTabela = String(targetTabela || (typeof window.tabela !== 'undefined' && window.tabela !== null ? window.tabela : tabela));
        window.tabela = activeTabela;
        tabela = activeTabela;

        $('#sidebar').html('<div style="padding: 12px; color: #666; font-size: 0.9rem;">Учитавање детаља...</div>');
        if (!sidebar.isVisible()) {
            sidebar.show();
        }

        ensureThemeOptionsLoaded(activeTabela).then(function () {
            $.getJSON('api/points/' + idpoint + '?table=' + activeTabela, function (data) {
                console.log(data);
                var vrem, pros;
                if (data.vremenski == '1') { vrem = "одређено"; } else { vrem = "неодређено"; }
                if (data.prostorno == '1') { pros = "одређено"; } else { pros = "неодређено"; }

                // Utility to linkify web addresses in "izvor" field
                window.formatIzvorLinks = function (text) {
                    if (!text) return '';
                    // Regex to find URLs (http, https, or starting with www.)
                    const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
                    return text.replace(urlRegex, function (url) {
                        let href = url;
                        if (!url.toLowerCase().startsWith('http')) {
                            href = 'http://' + url;
                        }
                        return '<a href="' + href + '" target="_blank" style="color: darkorange; text-decoration: underline;">' + url + '</a>';
                    });
                };

                function formatDate(dateStr) {
                    if (!dateStr) return '';
                    if (window.HistoricalDate) {
                        const formatted = window.HistoricalDate.formatForDisplay(dateStr, false);
                        if (formatted) return formatted;
                    }
                    var datePart = String(dateStr).split('T')[0];
                    var parts = datePart.split('-');
                    return parts[2] + '.' + parts[1] + '.' + parts[0] + '.';
                }

                // Use cached theme options if available, otherwise fallback to index or empty
                // window.themeOptionsCache[activeTabela] = [razredArray, vrstaArray, podvrstaArray]
                var htmlContent = '';
                if (window.themeOptionsCache && window.themeOptionsCache[activeTabela]) {
                    htmlContent = '<div style="margin-bottom: 5px;"><b>ID:</b> ' + idpoint + ' &nbsp;&nbsp;<b>разред:</b> ' + (window.themeOptionsCache[activeTabela][0][data.raz] || data.raz) + '</div>';
                    htmlContent += '<div style="margin-bottom: 5px;"><b>врста:</b> ' + (window.themeOptionsCache[activeTabela][1][data.vrs] || data.vrs) + ' &nbsp;&nbsp;<b>подврста:</b> ' + (window.themeOptionsCache[activeTabela][2][data.pod] || data.pod) + '</div>';
                } else {
                    // Fallback to raw indices if cache not loaded (should not happen in normal flow)
                    htmlContent = '<div style="margin-bottom: 5px;"><b>ID:</b> ' + idpoint + ' &nbsp;&nbsp;<b>разред:</b> ' + data.raz + '</div>';
                    htmlContent += '<div style="margin-bottom: 5px;"><b>врста:</b> ' + data.vrs + ' &nbsp;&nbsp;<b>подврста:</b> ' + data.pod + '</div>';
                }

                htmlContent += '<div style="margin-bottom: 5px;"><b>просторно:</b> ' + pros + ' &nbsp;&nbsp;<b>временски:</b> ' + vrem + '</div>' +
                    ((data.koristi_broj || Number(data.broj) > 1) ? '<div style="margin-bottom: 5px;"><b>број:</b> ' + (Number(data.broj) || 1).toLocaleString('sr-RS') + '</div>' : '') +
                    '<div style="margin-bottom: 5px;"><b>вријеме:</b> ' + formatDate(data.vri0) + ' - ' + formatDate(data.vri1) + ' (' + vrem + ')</div>' +
                    '<div style="margin-bottom: 5px; background-color: #f0f0f0;"><b>опис:</b> ' + data.opi + '</div>' +
                    '<div style="margin-bottom: 5px;"><b>извор:</b> ' + window.formatIzvorLinks(data.izv) + '</div>' +
                    '<div style="margin-bottom: 5px;"><b>запис:</b> ' + (data.zapis ? '<a href="/api/zapisi/' + data.zapis + '" target="_blank" style="color: darkorange;">' + (data.zapis_naziv || data.zapis) + '</a>' : '') + '</div>' +
                    '<div style="margin-bottom: 5px;"><b>унето:</b> ' + formatDate(data.dodao_vrijeme) + ' &nbsp;&nbsp;<b>измјењено:</b> ' + formatDate(data.izmjenio_vrijeme) + '</div>' +
                    '<div style="margin: 10px 0 8px 0; padding: 8px 10px; background: #f8f9fa; border: 1px solid #dee2e6; border-radius: 6px;">' +
                    '<button type="button" id="btn_share_point_link" class="btn btn-sm btn-block" style="background: #fff4db; color: #7a4c00; border: 1px solid #e0b861; font-weight: 600; font-size: 0.79rem; padding: 5px 8px; border-radius: 5px;">' +
                    '<i class="bi bi-share-fill mr-1"></i> Подијели ставку као јавну везу за брзи приступ</button>' +
                    '<div id="share_point_status" style="font-size: 0.76rem; font-weight: 600; color: #1f7a33; margin-top: 5px; display: none;"></div>' +
                    '<div style="font-size: 0.74rem; color: #3a3a3a; margin-top: 6px; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' +
                    'За видео или више ставки: ' +
                    '<a href="#" id="link_open_podrska_mreze" style="color: #8a5600; font-weight: 600; text-decoration: underline;">Подршка &rarr; друштвене мреже</a>' +
                    '</div>' +
                    '</div>' +
                    '<hr style="border-top: 1px solid #ccc; margin-top: 10px;">' +
                    '<div id="teme_comments_container"></div>';

                $('#sidebar').html(htmlContent);
                if (!sidebar.isVisible()) { sidebar.show(); }
                idpointinfo = String(idpoint);
                idpointtable = activeTabela;

                $('#link_open_podrska_mreze').off('click').on('click', function (e) {
                    e.preventDefault();
                    var alreadyOpen = (currentSection === 'podrska' && $('#section-content').hasClass('in'));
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
                    if (alreadyOpen) {
                        expandMreze();
                    } else {
                        $('.izbor[title2="podrska"]').trigger('click');
                        setTimeout(expandMreze, 350);
                    }
                });

                $('#btn_share_point_link').off('click').on('click', function () {
                    var $btn = $(this);
                    var $st = $('#share_point_status');
                    $btn.prop('disabled', true);
                    fetch('/api/share-link?tema=' + encodeURIComponent(activeTabela) + '&id=' + encodeURIComponent(idpoint))
                        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Грешка'); return j; }); })
                        .then(function (resData) {
                            var linkToCopy = resData.displayUrl || resData.punycodeUrl;
                            if (navigator.clipboard && navigator.clipboard.writeText) {
                                return navigator.clipboard.writeText(linkToCopy).then(function () { return linkToCopy; });
                            }
                            var ta = document.createElement('textarea');
                            ta.value = linkToCopy;
                            document.body.appendChild(ta);
                            ta.select();
                            document.execCommand('copy');
                            document.body.removeChild(ta);
                            return linkToCopy;
                        })
                        .then(function () {
                            $st.css('color', '#28a745').text('Јавна веза копирана (детаљи и мишљења видљиви без пријаве)!').show();
                            setTimeout(function () { $st.fadeOut(300); }, 4000);
                        })
                        .catch(function (err) {
                            $st.css('color', '#dc3545').text(err.message || 'Није могуће креирати јавну везу.').show();
                        })
                        .finally(function () {
                            $btn.prop('disabled', false);
                        });
                });

                // Initialize comments plugin
                const userProfilePic = window.currentUserProfilePic || 'slike/user-icon.png';

                $('#teme_comments_container').comments({
                    profilePictureURL: userProfilePic,
                    fieldMappings: {
                        id: 'id',
                        parent: 'parent',
                        created: 'created',
                        modified: 'modified',
                        content: 'content',
                        file_url: 'file_url',
                        file_mime_type: 'file_mime_type',
                        creator: 'creator',
                        fullname: 'fullname',
                        profilePictureURL: 'profile_picture_url', // Map server response field
                        is_new: 'is_new',
                        createdByAdmin: 'created_by_admin',
                        createdByCurrentUser: 'created_by_current_user',
                        upvoteCount: 'upvote_count',
                        userHasUpvoted: 'user_has_upvoted',
                        downvoteCount: 'downvote_count', // Custom
                        userHasDownvoted: 'user_has_downvoted' // Custom
                    },
                    timeFormatter: function (time) {
                        return new Date(time).toLocaleDateString('sr-RS').replace(/\/$/, '') + '.';
                    },
                    currentUserId: window.currentUserId || 0, // Need to ensure this is set in check-auth
                    roundProfilePictures: true,
                    textareaRows: 1,
                    enableAttachments: false,
                    enableHashtags: true,
                    enablePinging: true,
                    scrollContainer: $('.leaflet-sidebar-content'), // Important for scroll handling
                    searchUsers: function (term, success, error) {
                        $.ajax({
                            type: 'get',
                            dataType: 'json',
                            url: '/api/users',
                            success: function (usersArray) {
                                success(usersArray.filter(function (user) {
                                    var containsSearchTerm = user.fullname.toLowerCase().indexOf(term.toLowerCase()) != -1;
                                    var isNotSelf = user.id != window.currentUserId;
                                    return containsSearchTerm && isNotSelf;
                                }));
                            },
                            error: error
                        });
                    },
                    getComments: function (success, error) {
                        $.ajax({
                            type: 'get',
                            dataType: 'json',
                            contentType: 'application/json',
                            cache: false,
                            url: '/api/comments',
                            data: { table: activeTabela, id: idpoint },
                            success: function (commentsArray) {
                                // Manual mapping to ensure profile picture works
                                var mapped = commentsArray.map(function (c) {
                                    c.profilePictureURL = c.profile_picture_url;
                                    return c;
                                });
                                success(mapped);

                                if (highlightCommentId) {
                                    setTimeout(function () {
                                        var commentEl = $('#teme_comments_container li.comment[data-id="' + highlightCommentId + '"]');
                                        if (commentEl.length) {
                                            commentEl[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
                                            commentEl.css('background-color', '#fff3cd');
                                            setTimeout(function () {
                                                commentEl.css('background-color', '');
                                            }, 3000);
                                        }
                                    }, 250);
                                }
                            },
                            error: error
                        });
                    },
                    postComment: function (data, success, error) {
                        data.table = activeTabela;
                        data.id = idpoint;
                        $.ajax({
                            type: 'post',
                            dataType: 'json',
                            contentType: 'application/json',
                            url: '/api/comments',
                            data: JSON.stringify(data),
                            success: function (comment) {
                                success(comment);
                            },
                            error: error
                        });
                    },
                    putComment: function (data, success, error) {
                        $.ajax({
                            type: 'put',
                            dataType: 'json',
                            contentType: 'application/json',
                            url: '/api/comments/' + data.id,
                            data: JSON.stringify(data),
                            success: function (comment) {
                                success(comment);
                            },
                            error: error
                        });
                    },
                    deleteComment: function (data, success, error) {
                        $.ajax({
                            type: 'delete',
                            url: '/api/comments/' + data.id,
                            success: function () {
                                success();
                            },
                            error: error
                        });
                    },
                    upvoteComment: function (data, success, error) {
                        $.ajax({
                            type: 'post',
                            dataType: 'json',
                            contentType: 'application/json',
                            url: '/api/comments/' + data.id + '/upvote',
                            data: JSON.stringify(data),
                            success: function (comment) {
                                success(comment);
                            },
                            error: error
                        });
                    },
                    downvoteComment: function (data, success, error) {
                        $.ajax({
                            type: 'post',
                            dataType: 'json',
                            contentType: 'application/json',
                            url: '/api/comments/' + data.id + '/downvote',
                            data: JSON.stringify(data),
                            success: function (comment) {
                                success(comment);
                            },
                            error: error
                        });
                    }
                });
            }).fail(function (jqXHR) {
                var msg = (jqXHR && jqXHR.status === 404)
                    ? 'Ова ставка више није пронађена у бази (могуће је да је у међувремену ажурирана). Освјежите претрагу или страницу (Ctrl+F5) и покушајте поново.'
                    : 'Грешка при учитавању детаља ставке. Покушајте поново.';
                $('#sidebar').html('<div style="padding: 14px; color: #842029; background: #f8d7da; border: 1px solid #f5c2c7; border-radius: 6px; font-size: 0.9rem; line-height: 1.4;">' + msg + '</div>');
            });
        });
    }

    window.showPointDetails = showPointDetails;

    window.openPointOnMapAndSidebar = function (targetTabela, idpoint, highlightCommentId) {
        var cleanTabela = String(targetTabela || '').replace(/^Table_/i, '');
        if (!/^\d+$/.test(cleanTabela)) {
            return;
        }

        window.tabela = cleanTabela;
        tabela = cleanTabela;

        ensureThemeOptionsLoaded(cleanTabela).then(function () {
            $.ajax({
                url: 'api/search',
                type: 'post',
                dataType: 'json',
                data: { tabela: cleanTabela, id: idpoint },
                success: function (data) {
                    if (typeof window.stopTemeViewportRefresh === 'function') {
                        window.stopTemeViewportRefresh();
                    }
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

                    if (data && data.features && data.features.length > 0) {
                        var isBorder = typeof window.isBorderTheme === 'function' && window.isBorderTheme(cleanTabela);
                        window.addedGeoJSON = L.geoJSON(data, {
                            style: isBorder ? function (feature) {
                                return window.getBorderFeatureStyle(feature, cleanTabela);
                            } : undefined,
                            pointToLayer: function (feature, latlng) {
                                var bVal = (feature.properties && feature.properties.b) || 1;
                                return L.marker(latlng, {
                                    icon: window.createIcon(feature.properties.r, cleanTabela, bVal),
                                    zIndexOffset: bVal > 1 ? Math.min(900, Math.round(Math.log10(bVal) * 140)) : 0
                                });
                            },
                            onEachFeature: window.onEachFeature
                        }).addTo(karta);

                        try {
                            var bounds = window.addedGeoJSON.getBounds();
                            if (bounds && bounds.isValid()) {
                                karta.fitBounds(bounds, { maxZoom: 13 });
                            }
                        } catch (e) {
                            console.warn('Could not fit bounds for point:', e);
                        }

                        window.addedGeoJSON.eachLayer(function (layer) {
                            if (typeof layer.openPopup === 'function') {
                                layer.openPopup();
                            }
                        });
                    }

                    showPointDetails(idpoint, cleanTabela, highlightCommentId);
                },
                error: function (err) {
                    console.error('Error loading point on map:', err);
                    showPointDetails(idpoint, cleanTabela, highlightCommentId);
                }
            });
        });
    };

    function showDeepLinkBanner(title, metaText, slug, showFilmBtn) {
        $('#deeplink_banner').remove();
        var safeTitle = $('<div>').text(title || '').html();
        var safeMeta = $('<div>').text(metaText || '').html();
        var filmHref = (showFilmBtn && slug) ? ('/s/' + encodeURIComponent(slug) + '?autoplay=1&preview=1') : '';
        var bannerHtml = '<div id="deeplink_banner" style="position:fixed;top:62px;left:50%;transform:translateX(-50%);z-index:1150;background:rgba(20,24,31,0.94);color:#fff;border:1px solid rgba(245,166,21,0.65);border-radius:10px;padding:8px 14px;display:flex;align-items:center;gap:12px;box-shadow:0 6px 20px rgba(0,0,0,0.35);max-width:calc(100vw - 28px);font-size:0.84rem;">' +
            '<div style="min-width:0;">' +
            '<div style="font-weight:700;color:#f5a615;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:58vw;">' + safeTitle + '</div>' +
            (safeMeta ? '<div style="font-size:0.75rem;color:#d6dde8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:58vw;">' + safeMeta + '</div>' : '') +
            '</div>' +
            (filmHref ? '<a href="' + filmHref + '" style="background:#f5a615;color:#14181f;font-weight:700;font-size:0.76rem;padding:4px 9px;border-radius:6px;text-decoration:none;white-space:nowrap;"><i class="bi bi-play-fill"></i> Филм</a>' : '') +
            '<button type="button" id="deeplink_banner_close" style="background:transparent;border:none;color:#cfd6e0;font-size:1.1rem;line-height:1;cursor:pointer;padding:0 2px;" title="Затвори">&times;</button>' +
            '</div>';
        $('body').append(bannerHtml);
        $('#deeplink_banner_close').on('click', function () {
            $('#deeplink_banner').fadeOut(180, function () { $(this).remove(); });
        });
    }

    function handleDeepLinkOpen(openParam, autoplay) {
        var raw = String(openParam || '').trim();
        var pointMatch = raw.match(/^p:(\d+):(\d+)$/i);
        if (pointMatch) {
            var pTema = pointMatch[1];
            var pId = pointMatch[2];
            setTimeout(function () {
                if (typeof window.openPointOnMapAndSidebar === 'function') {
                    window.openPointOnMapAndSidebar(pTema, pId);
                }
            }, 250);
            return;
        }

        var setMatch = raw.match(/^s:([a-z0-9-]{3,80})$/i);
        if (setMatch) {
            var slug = setMatch[1].toLowerCase();
            if (autoplay) {
                // If link specifically requests film autoplay, open directly on the full map film preview
                window.location.replace('/s/' + encodeURIComponent(slug) + '?autoplay=1&preview=1');
                return;
            }
            fetch('/api/public/set/' + encodeURIComponent(slug), { cache: 'no-store' })
                .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
                .then(function (data) {
                    var cleanTema = String(data.temaId);
                    window.tabela = cleanTema;
                    tabela = cleanTema;
                    window.lastSelectedTeme = cleanTema;

                    // Populate caches so full popups, borders, and sidebar details work immediately
                    window.themeOptionsCache = window.themeOptionsCache || {};
                    window.themeOptionColorsCache = window.themeOptionColorsCache || {};
                    var opts = data.options || { razred: [], vrsta: [], podvrsta: [] };
                    var colors = data.colors || { razred: [], vrsta: [], podvrsta: [] };
                    window.themeOptionsCache[cleanTema] = [opts.razred || [], opts.vrsta || [], opts.podvrsta || []];
                    window.themeOptionColorsCache[cleanTema] = colors;

                    window.temeState = window.temeState || {};
                    window.temeState.searchResults = {
                        type: 'FeatureCollection',
                        koristiBroj: Boolean(data.koristiBroj),
                        features: data.features || []
                    };

                    if (typeof window.addedGeoJSON !== 'undefined' && window.addedGeoJSON && karta) {
                        try { karta.removeLayer(window.addedGeoJSON); } catch (e) {}
                        window.addedGeoJSON = null;
                    }
                    if (typeof window.clearBorderOuterOutlines === 'function' && karta) {
                        window.clearBorderOuterOutlines(karta);
                    }
                    if (window.skadarMarker && karta) {
                        try { karta.removeLayer(window.skadarMarker); } catch (e) {}
                    }
                    if (window.vardilPolygon && karta) {
                        try { karta.removeLayer(window.vardilPolygon); } catch (e) {}
                    }

                    var isBorder = typeof window.isBorderTheme === 'function' && window.isBorderTheme(cleanTema);
                    var features = Array.isArray(data.features) ? data.features : [];
                    var pts = features.filter(function (f) { return f.geometry && f.geometry.type === 'Point'; });
                    var shps = features.filter(function (f) { return f.geometry && f.geometry.type !== 'Point'; });

                    var groupLayer = L.featureGroup();
                    if (shps.length > 0) {
                        var orderedShps = (isBorder && typeof window.getBorderStatusRank === 'function')
                            ? shps.slice().sort(function (a, b) { return window.getBorderStatusRank(a, cleanTema) - window.getBorderStatusRank(b, cleanTema); })
                            : shps;
                        var shpGeo = L.geoJSON({ type: 'FeatureCollection', features: orderedShps }, {
                            style: function (feature) {
                                if (isBorder && typeof window.getBorderFeatureStyle === 'function') {
                                    return window.getBorderFeatureStyle(feature, cleanTema);
                                }
                                var p = feature.properties || {};
                                var col = (colors.razred && colors.razred[p.r]) || (colors.vrsta && colors.vrsta[p.v]) || '#3388ff';
                                return { color: col, weight: 2.5, fillOpacity: 0.2 };
                            },
                            onEachFeature: window.onEachFeature
                        });
                        groupLayer.addLayer(shpGeo);

                        // Add invisible wide touch/click hit-area over thin lines (e.g. rivers) so mobile users can tap them easily
                        var lineFeatures = orderedShps.filter(function (f) {
                            return f.geometry && (f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString');
                        });
                        if (lineFeatures.length > 0) {
                            var lineHitLayer = L.geoJSON({ type: 'FeatureCollection', features: lineFeatures }, {
                                style: function () {
                                    return { color: '#000', weight: 22, opacity: 0, fill: false, interactive: true };
                                },
                                onEachFeature: function (feature, hitLayer) {
                                    var popupLabel = (feature.properties && feature.properties.v !== undefined &&
                                        window.themeOptionsCache && window.themeOptionsCache[cleanTema] && window.themeOptionsCache[cleanTema][1])
                                        ? (window.themeOptionsCache[cleanTema][1][feature.properties.v] || feature.properties.v)
                                        : '';
                                    if (feature.properties && feature.properties.id !== undefined) {
                                        hitLayer.bindPopup('<a href="#" class="detalji" pointinfo="' + feature.properties.id + '"><i class="bi bi-book"></i></a> ' + (popupLabel || ('Ставка #' + feature.properties.id)));
                                    }
                                }
                            });
                            groupLayer.addLayer(lineHitLayer);
                        }

                        if (isBorder && typeof window.renderBorderOuterOutlines === 'function') {
                            window.renderBorderOuterOutlines(karta, orderedShps, cleanTema);
                        }
                    }

                    if (pts.length > 0) {
                        var cluster = L.markerClusterGroup({ chunkedLoading: false, maxClusterRadius: 50, animate: false });
                        var ptGeo = L.geoJSON({ type: 'FeatureCollection', features: pts }, {
                            pointToLayer: function (feature, latlng) {
                                var bVal = (feature.properties && feature.properties.b) || 1;
                                return L.marker(latlng, {
                                    icon: window.createIcon(feature.properties.r, cleanTema, data.koristiBroj ? bVal : 1),
                                    zIndexOffset: (data.koristiBroj && bVal > 1) ? Math.min(900, Math.round(Math.log10(bVal) * 140)) : 0
                                });
                            },
                            onEachFeature: window.onEachFeature
                        });
                        cluster.addLayer(ptGeo);
                        groupLayer.addLayer(cluster);
                    }

                    karta.invalidateSize(false);
                    groupLayer.addTo(karta);
                    window.addedGeoJSON = groupLayer;

                    if (data.view && Number.isFinite(Number(data.view.lat)) && Number.isFinite(Number(data.view.lng)) && Number.isFinite(Number(data.view.zoom))) {
                        karta.setView([Number(data.view.lat), Number(data.view.lng)], Number(data.view.zoom));
                    } else {
                        try {
                            var b = groupLayer.getBounds();
                            if (b && b.isValid()) karta.fitBounds(b, { padding: [45, 45], maxZoom: 12 });
                        } catch (e) {}
                    }

                    // Pick accurate wording for the geometry types actually present in this set
                    var hasPts = pts.length > 0;
                    var hasLines = shps.some(function (f) { return f.geometry && (f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString'); });
                    var hasPolys = shps.some(function (f) { return f.geometry && (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon'); });
                    var clickHint = 'кликните на ставку за пун опис и мишљења';
                    if (hasPts && !hasLines && !hasPolys) clickHint = 'кликните на тачку за пун опис и мишљења';
                    else if (!hasPts && hasLines && !hasPolys) clickHint = 'кликните на линију за пун опис и мишљења';
                    else if (!hasPts && !hasLines && hasPolys) clickHint = 'кликните на област за пун опис и мишљења';

                    // Only show the "Филм" button when there are at least 2 distinct dated items
                    var uniqueDates = new Set();
                    features.forEach(function (f) {
                        var v0 = f.properties && f.properties.v0;
                        if (v0) {
                            var ts = (window.HistoricalDate && typeof window.HistoricalDate.parseAny === 'function')
                                ? (window.HistoricalDate.parseAny(v0) || null)
                                : new Date(v0);
                            if (ts && !isNaN(ts.getTime())) uniqueDates.add(ts.getTime());
                        }
                    });
                    var canPlayFilm = uniqueDates.size >= 2;

                    var metaText = (data.temaNaziv ? ('Тема: ' + data.temaNaziv + ' · ') : '') +
                        (data.brojStavki || features.length) + ' ставки · ' + clickHint;
                    showDeepLinkBanner(data.naslov || data.temaNaziv || 'Приказ са карте', metaText, slug, canPlayFilm);

                    // If a shared set contains only 1 item (e.g. a single polygon), open its details automatically
                    if (features.length === 1 && features[0].properties && features[0].properties.id !== undefined) {
                        var onlyId = String(features[0].properties.id);
                        setTimeout(function () {
                            if (typeof showPointDetails === 'function') {
                                showPointDetails(onlyId, cleanTema);
                            }
                        }, 200);
                    }
                })
                .catch(function (err) {
                    console.warn('Could not open deep-linked set:', err);
                });
        }
    }

    window.refreshCurrentPointDetails = function () {
        if (idpointinfo && idpointtable) {
            if (sidebar.isVisible()) {
                showPointDetails(idpointinfo, idpointtable);
            } else {
                idpointinfo = null;
                idpointtable = null;
            }
        }
    };

    $(document).on('click', '.detalji', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var idpoint = String($(this).attr("pointinfo"));
        var activeTabela = String((typeof window.tabela !== 'undefined' && window.tabela !== null) ? window.tabela : tabela);
        if (idpointinfo === idpoint && idpointtable === activeTabela && sidebar.isVisible()) {
            sidebar.hide();
        } else {
            showPointDetails(idpoint, activeTabela);
        }
    });

    // Create feature group for drawn items
    drawnItems = L.featureGroup(); //.addTo(karta);

    // Draw configuration moved to js/config/draw_config.js

    // Add draw control
    // Configure featureGroup dynamically
    if (window.drawControlOptions && window.drawControlOptions.edit) {
        window.drawControlOptions.edit.featureGroup = drawnItems;
        drawnControl = new L.Control.Draw(window.drawControlOptions);
    } else {
        console.error('Draw control options not loaded!');
        // Fallback or empty initialization to prevent crash
        drawnControl = new L.Control.Draw({ edit: { featureGroup: drawnItems } });
    }
    // .addTo(karta);

    // On draw - add drawing to 'drawnItems'
    karta.on("draw:created", function (e) {
        var type = e.layerType;
        var layer = e.layer;

        // Check if događaji marker tool is active
        var dogadjajiMarkerActive = $('#dogadjaji_marker_tool').is(':checked');

        // Check if teme drawing tool is active
        var temeDrawingActive = $('#teme_alat_checkbox').is(':checked');

        // Check if Moja karta drawing tool is active
        var mojaKartaDrawingActive = Boolean(window.MyMaps && typeof window.MyMaps.isDrawingActive === 'function' && window.MyMaps.isDrawingActive());

        if (dogadjajiMarkerActive && type === 'marker') {
            // Let događaji.js handle this marker
            console.log('Marker created - događaji tool active, skipping default handling');
            // Fire custom event for događaji section
            karta.fire('draw:created.dogadjaji', e);
            return; // Don't add to drawnItems or show popup
        } else if (mojaKartaDrawingActive) {
            karta.fire('draw:created.mojakarta', e);
            return;
        } else if (temeDrawingActive) {
            // Let teme.js handle this drawing
            console.log('Drawing created - teme tool active, firing teme event');
            karta.fire('draw:created.teme', e);
            return; // Don't add to drawnItems
        } else if (type === 'marker') {
            // Default marker handling
            var lat = parseFloat(layer.getLatLng().lat).toFixed(5);
            var lng = parseFloat(layer.getLatLng().lng).toFixed(5);
            layer.bindPopup('LatLng: ' + lat + ',' + lng).openPopup();
        }

        // Add to drawnItems (except for događaji markers, moja karta, and teme drawings)
        if (!dogadjajiMarkerActive && !temeDrawingActive && !mojaKartaDrawingActive) {
            e.layer.addTo(drawnItems);
        }
    });

    var scale = L.control.scale(); // Creating scale control
    scale.addTo(karta); // Adding scale control to the map

    // Skadar marker with custom icon
    var iconSkadar = L.icon({
        iconUrl: '/ikone/skadar.png',
        iconSize: [32, 37], // size of the icon
        iconAnchor: [16, 37], // point of the icon which will correspond to marker's location
        popupAnchor: [0, -30] // point from which the popup should open relative to the iconAnchor
    });

    window.skadarMarker = L.marker([42.046475, 19.494058], { icon: iconSkadar }).addTo(karta).bindPopup('Скадар - најдуже престони град Срба')

    // Спољна пуна контура Српског царства са вазалним државама за вријеме цара Стефана Душана (1346–1355)
    // (постепено нестаје заједно са показивачем за Скадар)
    var dusanIntroCoords = [[[[44.057,16.3796],[44.35,16.28],[44.78,16.32],[45.2221,16.5575],[45.1818,16.8113],[45.285,16.9244],[45.2364,16.9476],[45.2446,17.0084],[45.218,17.0099],[45.2309,17.0365],[45.2008,17.0562],[45.1491,17.187],[45.1559,17.2452],[45.19,17.269],[45.1402,17.3824],[45.1625,17.4435],[45.1347,17.4491],[45.142,17.4966],[45.1153,17.4846],[45.1209,17.5722],[45.1644,17.6848],[45.065,17.8358],[45.0815,17.9109],[45.1498,18.0034],[45.0981,18.1537],[45.1579,18.2379],[45.1129,18.4122],[45.0564,18.5171],[45.0562,18.5402],[45.0953,18.5496],[45.0981,18.6168],[45.0634,18.6488],[45.0852,18.6843],[45.0165,18.7385],[45.006,18.7894],[44.9738,18.8051],[44.9425,18.7734],[44.9139,18.784],[44.869,18.859],[44.8638,19.0048],[44.9153,18.9912],[44.9063,19.0667],[44.9533,19.1308],[44.9769,19.0868],[45.0847,19.0818],[45.1373,19.0444],[45.1466,19.1367],[45.1963,19.1217],[45.1634,19.2045],[45.1721,19.3939],[45.1468,19.4272],[45.1746,19.4624],[45.1387,19.6032],[45.1676,19.7731],[45.1459,19.7956],[45.1451,19.9296],[45.1601,19.9797],[45.1903,19.9856],[45.176,20.2225],[45.0809,20.3392],[45.0671,20.3941],[45.0227,20.4045],[44.891,20.5982],[44.8585,20.5958],[44.8495,20.6369],[44.7655,20.6338],[44.6689,20.7639],[44.6732,20.8831],[44.7173,20.9894],[44.7483,21.1634],[44.8141,21.2693],[44.8272,21.3598],[44.7853,21.4124],[44.7781,21.5782],[44.6881,21.6567],[44.6778,21.7568],[44.699,21.8555],[44.659,21.9946],[44.5696,22.0456],[44.5032,22.1268],[44.5156,22.1849],[44.6778,22.3046],[44.7341,22.426],[44.7244,22.4839],[44.6498,22.5877],[44.6235,22.7149],[44.5829,22.7656],[44.5514,22.7419],[44.5649,22.5809],[44.5113,22.5487],[44.4895,22.4805],[44.4042,22.5056],[44.3494,22.5496],[44.3056,22.6819],[44.2287,22.6923],[44.1234,22.9065],[44.0933,23.0314],[44.0312,23.0233],[43.9939,22.8862],[43.8968,22.8511],[43.8401,22.8889],[43.8484,23.1317],[43.8871,23.3251],[43.8811,23.4847],[43.8379,23.5928],[43.8432,23.743],[43.7535,24.1593],[43.7605,24.3582],[43.8029,24.4664],[43.7443,24.7058],[43.7501,24.9638],[43.7124,25.2114],[43.6548,25.3599],[43.6709,25.5564],[43.7324,25.7808],[43.8707,25.9337],[44.0129,26.1506],[44.0531,26.3104],[44.1086,26.7535],[44.157,26.8841],[44.1775,27.0274],[44.1213,27.2267],[44.1521,27.2924],[44.1347,27.4448],[44.196,27.5689],[44.2104,27.7328],[44.2811,27.9673],[44.458,28.1084],[44.5042,28.0857],[44.5318,28.0068],[44.6369,28.0301],[44.6941,27.9161],[44.7444,27.8764],[44.7783,27.9266],[44.7638,28.0345],[44.7961,28.0696],[44.9601,28.1408],[45.0892,28.131],[45.1344,28.1769],[45.1839,28.0973],[45.2493,28.1215],[45.258,28.0412],[45.2921,27.9863],[45.4155,28.0509],[45.4136,28.1816],[45.4525,28.2378],[45.422,28.2868],[45.3233,28.3307],[45.2275,28.7101],[45.244,28.8003],[45.2741,28.7592],[45.2924,28.7895],[45.3219,28.7896],[45.2797,28.9302],[45.3242,28.9735],[45.4443,29.3221],[45.3954,29.5698],[45.3464,29.6507],[45.2306,29.667],[45.2102,29.6251],[45.1636,29.6816],[44.9797,29.6354],[44.8434,29.5575],[44.7576,29.0483],[44.787,29.1202],[44.8263,29.144],[44.872,29.0988],[44.84,29.1042],[44.8356,29.075],[44.9256,29.0478],[44.9798,29.1012],[45.0104,28.9734],[44.9431,28.87],[44.8831,28.867],[44.8584,28.9107],[44.81,28.9262],[44.706,28.7895],[44.6963,28.8088],[44.6498,28.7848],[44.6527,28.847],[44.6369,28.8465],[44.6003,28.7743],[44.6331,28.7931],[44.6263,28.7585],[44.5964,28.7648],[44.5865,28.7883],[44.5672,28.7332],[44.5524,28.7747],[44.4704,28.752],[44.5748,28.8882],[44.5061,28.8517],[44.3161,28.6356],[44.1724,28.6506],[44.154,28.6315],[43.9838,28.6586],[43.8009,28.585],[43.5013,28.5618],[43.3893,28.4654],[43.4278,28.3216],[43.3911,28.1193],[43.2683,28.0352],[43.202,27.9057],[43.1828,27.9282],[43.0309,27.8841],[42.7497,27.8889],[42.7167,27.8184],[42.7139,27.7329],[42.6497,27.6896],[42.6287,27.6292],[42.599,27.6324],[42.564,27.593],[42.5526,27.512],[42.4826,27.4806],[42.4796,27.4537],[42.4328,27.4652],[42.4623,27.4725],[42.4379,27.5041],[42.4488,27.5293],[42.3499,27.7082],[42.2361,27.7744],[42.0474,27.9827],[41.9727,28.013],[41.9941,27.8128],[41.9463,27.8155],[41.9681,27.687],[41.953,27.6096],[41.9007,27.5464],[41.9889,27.3966],[42.0771,27.305],[42.0973,27.2384],[42.0566,27.1738],[42.0823,27.0466],[41.9958,26.9392],[41.9652,26.8196],[41.9828,26.7806],[41.9585,26.7368],[41.9669,26.6059],[41.9206,26.544],[41.9017,26.5595],[41.8238,26.5264],[41.8161,26.3757],[41.7892,26.3346],[41.7438,26.3169],[41.7126,26.3336],[41.7144,26.2738],[41.7499,26.2118],[41.7011,26.0543],[41.649,26.0556],[41.617,26.1156],[41.5532,26.1316],[41.5293,26.1636],[41.4781,26.1465],[41.4318,26.1761],[41.3573,26.1211],[41.3036,25.8821],[41.3405,25.811],[41.2967,25.68],[41.3151,25.5517],[41.283,25.515],[41.257,25.3605],[40.9343,25.2611],[40.9947,25.1042],[40.9675,25.0046],[40.8575,24.7929],[40.8695,24.6787],[40.9356,24.5565],[40.9477,24.477],[40.9127,24.3838],[40.7861,24.2344],[40.7241,24.0823],[40.7477,23.7631],[40.6995,23.7495],[40.6984,23.6941],[40.5884,23.793],[40.5444,23.8789],[40.4877,23.8198],[40.414,23.8685],[40.3801,23.9639],[40.4093,24.0306],[40.3665,24.086],[40.337,24.1922],[40.2418,24.2925],[40.1477,24.3434],[40.2749,24.1687],[40.3646,23.9364],[40.3582,23.7307],[40.3092,23.6943],[40.2555,23.7168],[40.2031,23.7789],[40.1762,23.878],[40.1145,23.9675],[40.0246,24.0008],[39.9656,23.9471],[40.0258,23.8324],[40.2175,23.6752],[40.2787,23.4384],[40.2613,23.3655],[40.228,23.3407],[40.1511,23.364],[40.1444,23.401],[40.0428,23.4991],[39.9589,23.6741],[39.9241,23.6273],[39.9898,23.3956],[40.0899,23.3282],[40.2349,23.2988],[40.3999,22.8965],[40.4906,22.8514],[40.5112,22.8767],[40.4596,22.92],[40.48,23.1802],[40.6605,23.1597],[40.68,22.82],[40.5817,22.8197],[40.4683,22.5806],[40.3666,22.6427],[40.1665,22.553],[40.0546,22.5718],[39.8006,22.8357],[39.581,22.9399],[39.492,23.1034],[39.3426,23.2459],[39.1749,23.3277],[39.1322,23.2124],[39.1181,23.2307],[39.1041,23.2038],[39.1027,23.1533],[39.1195,23.1344],[39.1797,23.2164],[39.2682,23.1687],[39.307,23.1152],[39.3195,23.0196],[39.3566,22.9977],[39.36,22.937],[39.3109,22.9345],[39.2718,22.8268],[39.2212,22.8267],[39.1604,22.8541],[39.183,22.8791],[39.1115,22.939],[39.0101,22.9642],[39.0379,23.0667],[38.9477,22.9305],[38.9016,22.8027],[38.8963,22.652],[38.9139,22.6213],[38.8847,22.5259],[38.8591,22.5258],[38.8648,22.5731],[38.8478,22.5553],[38.8327,22.5823],[38.8492,22.6875],[38.794,22.7624],[38.3805,22.1499],[38.3787,22.1168],[38.3554,22.2158],[38.4124,21.9654],[38.3813,21.8553],[38.396,21.8313],[38.368,21.7895],[38.3653,21.4307],[38.4957,21.3223],[38.4244,21.3298],[38.3726,21.2976],[38.3456,21.1826],[38.3793,21.1227],[38.3984,21.1386],[38.3988,21.1068],[38.4363,21.0899],[38.4262,21.1067],[38.4364,21.1163],[38.4806,21.1057],[38.4875,21.0785],[38.5306,21.0948],[38.5154,21.0543],[38.6637,20.9877],[38.7948,20.8731],[38.8075,20.7769],[38.8648,20.7698],[38.8685,20.8029],[38.8889,20.7709],[38.9279,20.7773],[38.9384,20.8694],[38.8654,21.0846],[38.9071,21.1286],[38.8744,21.1727],[38.92,21.1491],[38.9977,21.1592],[39.0616,21.0858],[39.0359,21.0793],[39.0263,21.034],[39.0339,20.9532],[39.0693,20.9467],[39.0767,20.8944],[39.0531,20.8677],[39.0361,20.8868],[39.0365,20.8447],[39.0589,20.8571],[39.0695,20.8253],[39.1136,20.8224],[39.0906,20.7781],[39.0609,20.7881],[39.0216,20.7578],[39.0351,20.7134],[39.247,20.4762],[39.2818,20.4814],[39.3271,20.3008],[39.4449,20.2419],[39.4603,20.2635],[39.4954,20.2166],[39.5082,20.2628],[39.5185,20.2051],[39.5703,20.1678],[39.6243,20.1809],[39.7094,20.0013],[39.865,20.0093],[39.8782,19.9613],[40.0449,19.8631],[40.21,19.4846],[40.2849,19.3981],[40.4071,19.3223],[40.3983,19.3836],[40.3308,19.4237],[40.3489,19.4744],[40.4534,19.4783],[40.5232,19.4063],[40.5118,19.4455],[40.5537,19.454],[40.5829,19.4155],[40.5534,19.3874],[40.6638,19.3375],[40.8868,19.4374],[40.921,19.5228],[40.9976,19.4961],[40.9291,19.459],[40.975,19.4766],[41.1061,19.4561],[41.1922,19.4719],[41.2566,19.516],[41.2937,19.5025],[41.3106,19.4567],[41.429,19.4424],[41.4871,19.5081],[41.5627,19.4974],[41.5855,19.5647],[41.62,19.5846],[41.6069,19.6116],[41.6477,19.5758],[41.8182,19.5911],[41.868,19.433],[41.8691,19.3424],[41.9486,19.1864],[42.1103,19.0827],[42.245,18.8996],[42.2837,18.8856],[42.2793,18.8336],[42.3421,18.7081],[42.3851,18.6784],[42.3781,18.6329],[42.4219,18.6327],[42.3947,18.7],[42.4804,18.6862],[42.4513,18.6542],[42.4549,18.5042],[42.4326,18.5202],[42.5964,18.2217],[42.6196,18.2171],[42.7698,17.8808],[42.7904,17.891],[42.8354,17.5957],[42.9684,17.2583],[43.0149,17.0454],[43.0251,17.2221],[42.9461,17.4492],[42.9223,17.4607],[42.9205,17.5228],[42.8427,17.7347],[42.886,17.7064],[43.011,17.4711],[43.0302,17.4973],[43.0229,17.4549],[43.064,17.4261],[43.2112,17.1294],[43.4055,16.8805],[43.505,16.496],[43.9374,16.4203],[43.9693,16.5241],[44.0136,16.4394],[44.0552,16.4137],[44.057,16.3796]]],[[[39.2086,23.594],[39.1319,23.7273],[39.1144,23.7798],[39.0806,23.7352],[39.0954,23.6661],[39.2086,23.594]]],[[[38.9271,23.0357],[39.0027,23.1458],[39.0349,23.3127],[38.9563,23.4166],[38.8474,23.4759],[38.9561,23.4163],[38.9271,23.0357]]],[[[37.8599,20.6242],[37.9289,20.692],[37.8627,20.7424],[37.8398,20.8411],[37.7119,20.9828],[37.7328,20.8939],[37.6648,20.8186],[37.7435,20.7038],[37.8599,20.6242]]],[[[38.1799,20.3525],[38.3368,20.4087],[38.3562,20.4351],[38.3102,20.4792],[38.3379,20.5294],[38.4744,20.5628],[38.3833,20.6123],[38.3189,20.6192],[38.302,20.6003],[38.2584,20.6309],[38.2462,20.6952],[38.1418,20.7888],[38.0706,20.7613],[38.1107,20.6528],[38.107,20.5234],[38.1642,20.4955],[38.1798,20.509],[38.2766,20.4363],[38.221,20.4345],[38.1799,20.3525]]],[[[38.4796,20.6239],[38.451,20.7013],[38.3782,20.6759],[38.3724,20.7133],[38.3925,20.7156],[38.3294,20.7587],[38.3186,20.7093],[38.4143,20.6464],[38.4796,20.6239]]],[[[38.5826,20.5547],[38.7246,20.5808],[38.8176,20.6347],[38.8395,20.6968],[38.7992,20.7196],[38.6927,20.7],[38.7013,20.7167],[38.6383,20.7148],[38.6018,20.6428],[38.6259,20.6019],[38.5826,20.5547]]],[[[39.7671,19.6465],[39.8194,19.8402],[39.7737,19.9261],[39.7467,19.9368],[39.7038,19.8423],[39.6525,19.8466],[39.6195,19.9041],[39.4735,19.9369],[39.4327,20.0779],[39.3766,20.0996],[39.4615,19.884],[39.572,19.8285],[39.7227,19.6529],[39.7671,19.6465]]],[[[42.9678,16.7955],[42.9797,16.9836],[42.9644,17.0936],[42.917,17.1883],[42.9278,16.9775],[42.9092,16.9044],[42.9678,16.7955]]],[[[43.2279,16.5329],[43.2138,16.656],[43.1651,16.728],[43.1268,17.1868],[43.125,16.6701],[43.1469,16.5437],[43.1992,16.5368],[43.1908,16.5794],[43.2279,16.5329]]],[[[43.3823,16.5124],[43.3537,16.8099],[43.3146,16.8912],[43.2707,16.7852],[43.2815,16.5258],[43.3823,16.5124]]]];
    window.vardilPolygon = L.polygon(dusanIntroCoords, {
        color: '#7B1FA2',
        weight: 2.5,
        opacity: 0.72,
        fillColor: '#7B1FA2',
        fillOpacity: 0.18
    }).addTo(karta).bindPopup('Српско царство са вазалним државама за вријеме цара Стефана Душана (1346–1355)');
    var currentSection = null;
    var loadedScripts = {};

    $(document).on('click', '.izbor', function () {
        var sectionName = $(this).attr('title2');

        if (currentSection === sectionName && $('#section-content').hasClass('in')) {
            // Toggle off if clicking the same section
            $('#section-content').removeClass('in');
            currentSection = null;
        } else {
            // Load new section
            currentSection = sectionName;

            // Load HTML content
            $.ajax({
                url: 'sections/' + sectionName + '.html?v=' + new Date().getTime(),
                cache: false,
                dataType: 'html',
                success: function (html) {
                    $('#section-content').html(html);
                    $('#section-content').addClass('in');

                    // Debug: Check if col-auto exists
                    console.log('Teme HTML loaded. col-auto divs found:', $('#section-content').find('.col-auto').length);
                    console.log('Search button parent classes:', $('#section-content').find('button[type="submit"]').parent().attr('class'));

                    // Load and execute section-specific JavaScript
                    if (!loadedScripts[sectionName]) {
                        $.getScript('sections/' + sectionName + '.js?v=' + new Date().getTime())
                            .done(function () {
                                loadedScripts[sectionName] = true;
                                console.log(sectionName + '.js loaded successfully');

                                // Call init function after a short delay to ensure DOM is ready
                                setTimeout(function () {
                                    var initFunctionName = 'init' + sectionName.charAt(0).toUpperCase() + sectionName.slice(1) + 'Section';
                                    if (typeof window[initFunctionName] === 'function') {
                                        window[initFunctionName]();
                                    }
                                }, 100);
                            })
                            .fail(function () {
                                console.error('Failed to load ' + sectionName + '.js');
                            });
                    } else {
                        // Force reload the script to get latest changes
                        delete loadedScripts[sectionName];
                        $.getScript('sections/' + sectionName + '.js?v=' + new Date().getTime())
                            .done(function () {
                                loadedScripts[sectionName] = true;
                                console.log(sectionName + '.js reloaded successfully');

                                // Re-trigger initialization for reloaded scripts
                                setTimeout(function () {
                                    var initFunctionName = 'init' + sectionName.charAt(0).toUpperCase() + sectionName.slice(1) + 'Section';
                                    if (typeof window[initFunctionName] === 'function') {
                                        window[initFunctionName]();
                                    }
                                }, 100);
                            })
                            .fail(function () {
                                console.error('Failed to reload ' + sectionName + '.js');
                            });
                    }
                },
                error: function () {
                    console.error('Failed to load section: ' + sectionName);
                    $('#section-content').html('<p>Грешка при учитавању садржаја.</p>');
                    $('#section-content').addClass('in');
                }
            });
        }
    });

    $(document).on('click', '#promjena_karte', function () {
        if (window.currentBasemap === 'satelit') {
            window.setMapBasemap('teren');
        } else {
            window.setMapBasemap('satelit');
        }
    });

    // Section-specific event handlers are now in individual section JS files
    // (teme.js, kontakt.js, uputstvo.js, etc.)


    function LoadWithoutCache(url, dest) {
        $.ajax({
            url: url,
            cache: false,
            dataType: "html",
            success: function (data) {
                $("#" + dest).html(data);
                return false;
            }
        });
    }

    window.onEachFeature = function (feature, layer) {
        // Use global window.tabela if available to ensure sync with teme.js, otherwise fallback to local closure
        var currentTabela = (typeof window.tabela !== 'undefined' && window.tabela !== null) ? window.tabela : tabela;
        var popupHtml = null;

        // Specialized hover tooltip, highlight, and rich popup for border theme polygons only
        if (typeof window.isBorderTheme === 'function' &&
            window.isBorderTheme(currentTabela) &&
            typeof window.attachBorderInteractions === 'function' &&
            window.attachBorderInteractions(feature, layer, currentTabela)) {
            return;
        }

        // Bind popup for ALL items (note: v === 0 is falsy in JS, so check !== undefined/null)
        if (feature.properties && ((feature.properties.v !== undefined && feature.properties.v !== null && feature.properties.v !== '') || feature.properties.id !== undefined)) {
            var popupLabel = (feature.properties.v !== undefined && feature.properties.v !== null && feature.properties.v !== '')
                ? String(feature.properties.v)
                : ('Ставка #' + feature.properties.id);
            if (typeof window.themeOptionsCache !== 'undefined' &&
                window.themeOptionsCache[currentTabela] &&
                window.themeOptionsCache[currentTabela][1] &&
                feature.properties.v !== undefined && feature.properties.v !== null && feature.properties.v !== '') {
                var resolved = window.themeOptionsCache[currentTabela][1][feature.properties.v];
                if (resolved !== undefined && resolved !== null && resolved !== '') {
                    popupLabel = resolved;
                }
            }

            popupHtml = '<a href="#" class="detalji" pointinfo="' + feature.properties.id + '"><i class="bi bi-book"></i></a> ' + popupLabel;
            layer.bindPopup(popupHtml);
        }

        // Auto-show a centroid pin icon when a Polygon/MultiPolygon is too small on screen (< 36px),
        // and automatically hide it as soon as the user zooms in enough to see the polygon clearly.
        var geomType = feature && feature.geometry && feature.geometry.type;
        if ((geomType === 'Polygon' || geomType === 'MultiPolygon') &&
            String(currentTabela) !== '6' &&
            feature.properties && feature.properties.r !== undefined && feature.properties.r !== null &&
            typeof window.createIcon === 'function' &&
            typeof layer.getBounds === 'function') {

            var helperMarker = null;
            var SMALL_POLY_PX = 36;

            var updateSmallPolygonMarker = function () {
                if (!karta || !karta.hasLayer(layer)) {
                    if (helperMarker && karta && karta.hasLayer(helperMarker)) {
                        karta.removeLayer(helperMarker);
                    }
                    return;
                }
                var bounds = layer.getBounds();
                if (!bounds || !bounds.isValid()) return;
                var nw = karta.latLngToContainerPoint(bounds.getNorthWest());
                var se = karta.latLngToContainerPoint(bounds.getSouthEast());
                var maxDimPx = Math.max(Math.abs(se.x - nw.x), Math.abs(se.y - nw.y));

                if (maxDimPx < SMALL_POLY_PX) {
                    if (!helperMarker) {
                        var polyBroj = (feature.properties && feature.properties.b) || 1;
                        helperMarker = L.marker(bounds.getCenter(), {
                            icon: window.createIcon(feature.properties.r, currentTabela, polyBroj),
                            zIndexOffset: polyBroj > 1 ? Math.min(900, Math.round(Math.log10(polyBroj) * 140)) : 0
                        });
                        if (popupHtml) {
                            helperMarker.bindPopup(popupHtml);
                        }
                    }
                    if (!karta.hasLayer(helperMarker)) {
                        helperMarker.addTo(karta);
                    }
                } else {
                    if (helperMarker && karta.hasLayer(helperMarker)) {
                        karta.removeLayer(helperMarker);
                    }
                }
            };

            layer.on('add', function () {
                // Defer slightly so Leaflet finishes fitting bounds on initial load
                setTimeout(updateSmallPolygonMarker, 50);
                karta.on('zoomend', updateSmallPolygonMarker);
            });

            layer.on('remove', function () {
                karta.off('zoomend', updateSmallPolygonMarker);
                if (helperMarker && karta && karta.hasLayer(helperMarker)) {
                    karta.removeLayer(helperMarker);
                }
                helperMarker = null;
            });
        }
    }

    var LeafIcon = L.Icon.extend({
        options: {
            iconSize: [32, 37], // size of the icon
            iconAnchor: [16, 37], // point of the icon which will correspond to marker's location
            popupAnchor: [0, -30] // point from which the popup should open relative to the iconAnchor
        }
    });

    window.formatCompactBroj = function (n) {
        var val = Number(n) || 0;
        if (val >= 1000000) return (val / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
        if (val >= 10000) return Math.round(val / 1000) + 'k';
        if (val >= 1000) return (val / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
        return String(val);
    };

    window.createIcon = function (r, tabela, broj) {
        var n = parseInt(broj, 10) || 1;
        var cleanT = String(tabela || '').replace(/^Table_/i, '').trim();
        var iconUrl = 'ikone/' + tabela + '/' + r + '.png';
        if (n <= 1) {
            if (cleanT === '4' || cleanT === '5') {
                return new LeafIcon({
                    iconUrl: iconUrl,
                    iconSize: [19, 22],
                    iconAnchor: [10, 22],
                    popupAnchor: [0, -18]
                });
            }
            return new LeafIcon({
                iconUrl: iconUrl
            });
        }
        var scale;
        var showHalo = true;
        var haloScale = 1.18;
        var haloBg = 'rgba(217,83,79,0.20)';
        var haloBorder = '1px solid rgba(217,83,79,0.45)';
        var badgeBg = '#222';
        var badgeBorder = '1px solid #fff';
        var badgeFont = '10px';
        var badgePad = '2px 4px';

        if (cleanT === '4' || cleanT === '5') {
            // Steep dynamic range for camps & casualties (1 .. 1,000,000):
            // 1 -> 19px, 3-30 -> ~21px (compact), 1.5k -> ~29px, 10k -> ~37px, 100k -> ~52px + halo, 220k -> ~58px + halo
            var logN4 = Math.log10(Math.max(10, n));
            var t4 = Math.max(0, Math.min(1, (logN4 - 1.5) / 4.5));
            scale = 0.65 + 1.60 * Math.pow(t4, 1.9);
            showHalo = n >= 20000;
            if (n >= 100000) {
                haloScale = 1.38;
                haloBg = 'rgba(183,28,28,0.26)';
                haloBorder = '2px solid rgba(183,28,28,0.62)';
                badgeBg = '#7f0000';
                badgeBorder = '1.5px solid #ffd54f';
                badgeFont = '11px';
                badgePad = '2px 5px';
            } else if (n >= 20000) {
                haloScale = 1.24;
                haloBg = 'rgba(217,83,79,0.20)';
                haloBorder = '1.5px solid rgba(217,83,79,0.48)';
                badgeBg = '#a93226';
                badgeFont = '10px';
                badgePad = '1px 4px';
            } else {
                badgeFont = '9px';
                badgePad = '1px 3px';
            }
        } else if (cleanT === '14') {
            // Wider dynamic range for battles (from ~50 to 250,000 fighters) so small skirmishes stay compact
            // while major army battles stand out clearly on the map
            var logN = Math.log10(Math.max(10, n));
            var t = Math.max(0, Math.min(1, (logN - 2) / 3.4));
            scale = 0.68 + 0.92 * Math.pow(t, 1.35);
            showHalo = n >= 10000;
            badgeFont = '9px';
            badgePad = '1px 3px';
        } else {
            scale = Math.min(1.85, 1 + 0.14 * Math.log10(n));
        }
        var w = Math.round(32 * scale);
        var h = Math.round(37 * scale);
        var haloSize = Math.round(w * haloScale);
        var label = window.formatCompactBroj(n);
        var exact = n.toLocaleString('sr-RS');
        return L.divIcon({
            className: 'karta-weighted-icon',
            html: '<div title="' + exact + '" style="position:relative; width:' + w + 'px; height:' + h + 'px; display:flex; align-items:center; justify-content:center;">' +
                (showHalo ? '<span style="position:absolute; width:' + haloSize + 'px; height:' + haloSize + 'px; border-radius:50%; background:' + haloBg + '; border:' + haloBorder + '; pointer-events:none;"></span>' : '') +
                '<img src="' + iconUrl + '" style="position:relative; width:' + w + 'px; height:' + h + 'px; display:block;" />' +
                '<span style="position:absolute; right:-5px; bottom:-3px; background:' + badgeBg + '; color:#fff; font-size:' + badgeFont + '; font-weight:700; line-height:1; padding:' + badgePad + '; border-radius:7px; border:' + badgeBorder + '; white-space:nowrap; box-shadow:0 1px 3px rgba(0,0,0,0.45);">' + label + '</span>' +
                '</div>',
            iconSize: [w, h],
            iconAnchor: [Math.round(w / 2), h],
            popupAnchor: [0, -Math.round(h * 0.8)]
        });
    };

    function pretrazi() {
        $("#form_trazi").submit(function (e) {
            e.preventDefault();
            tabela = $('#teme_izbor').val();
            $("#form_trazi_cekanje").css('visibility', 'visible');
            var formData = {
                'tabela': tabela,
                'vrsta': $('#vrsta').val(),
                'podvrsta': $('#podvrsta').val(),
                'razred': $('#razred').val(),
                'prostorno': $('#prostorno').val(),
                'vremenski': $('#vremenski').val(),
                'izvor': $('#izvor').val(),
                'opis': $('#opis').val(),
            };
            $.ajax({
                url: 'api/search',
                type: 'post',
                dataType: 'json',
                data: formData,
                success: function (data) {
                    $("#form_trazi_cekanje").css('visibility', 'hidden');
                    if (!$.isEmptyObject(addedGeoJSON)) {
                        karta.removeLayer(addedGeoJSON);
                    }
                    addedGeoJSON = L.geoJSON(data, {
                        pointToLayer: function (feature, latlng) {
                            var bVal = (feature.properties && feature.properties.b) || 1;
                            return L.marker(latlng, {
                                icon: window.createIcon(feature.properties.r, tabela, bVal),
                                zIndexOffset: bVal > 1 ? Math.min(900, Math.round(Math.log10(bVal) * 140)) : 0
                            });
                        },
                        onEachFeature: window.onEachFeature
                    }).addTo(karta);

                    if (!$.isEmptyObject(addedGeoJSON)) {
                        karta.fitBounds(addedGeoJSON.getBounds());
                    }
                }
            });
        });
    }
});
