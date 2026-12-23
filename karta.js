var tilelayer2;
var drawnItems;
var drawnControl;
var tilelayer1_clean;
var tilelayer2_clean;

window.layersVisible = true;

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
    // Check authentication immediately
    $.get('api/check-auth')
        .done(function (data) {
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
            window.location.href = 'index.html';
        });

    // Logout handler
    $('#logout-link').click(function () {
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

        (window.layersVisible ? tilelayer1 : tilelayer1_clean).addTo(karta);
    }

    // Toggle function
    window.toggleMapLayers = function () {
        if (!karta || !tilelayer1 || !tilelayer2 || !tilelayer1_clean || !tilelayer2_clean) return;
        var isSatellite = karta.hasLayer(tilelayer2) || karta.hasLayer(tilelayer2_clean);
        if (karta.hasLayer(tilelayer1)) karta.removeLayer(tilelayer1);
        if (karta.hasLayer(tilelayer1_clean)) karta.removeLayer(tilelayer1_clean);
        if (karta.hasLayer(tilelayer2)) karta.removeLayer(tilelayer2);
        if (karta.hasLayer(tilelayer2_clean)) karta.removeLayer(tilelayer2_clean);
        if (isSatellite) {
            karta.addLayer(window.layersVisible ? tilelayer2 : tilelayer2_clean);
        } else {
            karta.addLayer(window.layersVisible ? tilelayer1 : tilelayer1_clean);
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

        if (dogadjajiMarkerActive && type === 'marker') {
            // Let događaji.js handle this marker
            console.log('Marker created - događaji tool active, skipping default handling');
            // Fire custom event for događaji section
            karta.fire('draw:created.dogadjaji', e);
            return; // Don't add to drawnItems or show popup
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

        // Add to drawnItems (except for događaji markers and teme drawings)
        if (!dogadjajiMarkerActive && !temeDrawingActive) {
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
    var dusanIntroCoords = [[[[44.82,15.92],[45.12,16.35],[45.27,16.92],[45.15,17.25],[45.11,17.52],[45.16,18.01],[45.01,18.67],[44.87,18.81],[44.89,19.35],[44.97,19.55],[44.77,19.7],[44.67,20.2],[44.82,20.45],[44.67,20.93],[44.75,21.18],[44.75,21.52],[44.65,21.63],[44.64,21.95],[44.47,22.24],[44.68,22.42],[44.61,22.61],[44.38,22.52],[44.21,22.67],[44,22.88],[43.82,23.23],[43.74,24.2],[43.71,24.89],[43.62,25.35],[43.85,25.95],[44.05,26.61],[44.12,27.26],[44.34,27.95],[44.78,28.03],[45.26,28.22],[45.22,28.8],[45.22,29.65],[45.1223,29.6712],[44.9796,29.6353],[44.8434,29.5575],[44.7576,29.0482],[44.7989,29.0811],[44.9257,29.0478],[44.9751,29.0952],[44.9929,28.9807],[44.9187,28.8915],[44.81,28.9262],[44.7163,28.849],[44.6369,28.8465],[44.5652,28.8071],[44.5748,28.8882],[44.5061,28.8518],[44.3742,28.6992],[44.2956,28.6454],[43.9838,28.6586],[43.7974,28.5907],[43.5013,28.5618],[43.3893,28.4654],[43.4269,28.3196],[43.3956,28.1337],[43.2683,28.0352],[43.1861,27.9289],[43.0207,27.8965],[42.7497,27.8889],[42.7065,27.7537],[42.4681,27.4849],[42.36,27.6948],[42.18,27.05],[41.92,25.85],[41.95,25.25],[42.02,24.65],[41.92,23.4502],[41.72,23.72],[41.48,23.95],[41.28,24.22],[41.12,24.55],[40.8623,24.7476],[40.9477,24.477],[40.9127,24.3838],[40.7861,24.2344],[40.7241,24.0823],[40.7478,23.7628],[40.677,23.7433],[40.5444,23.8789],[40.4815,23.8319],[40.4186,23.8668],[40.4093,24.0306],[40.3278,24.2128],[40.1655,24.3338],[40.28,24.1588],[40.3588,23.9132],[40.368,23.8234],[40.3298,23.728],[40.2862,23.7206],[40.1145,23.9675],[40.0246,24.0008],[39.9656,23.9471],[40.0223,23.8354],[40.2238,23.6645],[40.264,23.4263],[40.2219,23.3864],[40.1154,23.4332],[40.0739,23.4671],[39.9589,23.6741],[39.9241,23.6273],[39.9898,23.3956],[40.0899,23.3282],[40.2165,23.312],[40.3999,22.8965],[40.4906,22.8514],[40.5908,22.9222],[40.5786,22.8114],[40.4956,22.6295],[40.3666,22.6427],[40.1193,22.5693],[40.0369,22.5922],[39.8006,22.8357],[39.6289,22.919],[39.5638,22.9788],[39.492,23.1034],[39.3584,23.2334],[39.2888,23.2885],[39.1853,23.3241],[39.1044,23.2184],[39.1015,23.1547],[39.1328,23.1194],[39.2104,23.1687],[39.2578,23.1617],[39.3311,22.9929],[39.3064,22.9214],[39.2586,22.839],[39.17,22.886],[39.1115,22.939],[39.0309,22.9655],[39.0379,23.0667],[38.9477,22.9305],[38.9016,22.8026],[38.8906,22.5968],[38.8675,22.5693],[38.7419,23.0203],[38.7012,23.0849],[38.45,22.75],[38.3892,22.5069],[38.4385,22.4217],[38.3855,22.3852],[38.3528,22.2269],[38.4124,21.9653],[38.3669,21.8047],[38.3214,21.4726],[38.4872,21.3312],[38.3739,21.3033],[38.3456,21.1826],[38.3847,21.1132],[38.654,20.9922],[38.7757,20.8732],[38.8075,20.7769],[38.9279,20.7773],[38.9411,20.8932],[38.8852,21.0742],[38.922,21.1523],[39.03,21.1184],[39.0368,20.9227],[39.0085,20.7797],[39.0352,20.7134],[39.2553,20.4683],[39.3271,20.3008],[39.5458,20.1914],[39.7094,20.0013],[39.8723,19.9648],[40.0436,19.8519],[40.21,19.4846],[40.2849,19.3981],[40.4071,19.3223],[40.3757,19.4405],[40.4054,19.4592],[40.6638,19.3375],[40.9333,19.4612],[41.1061,19.4561],[41.2364,19.4801],[41.4248,19.4406],[41.5627,19.4974],[41.6404,19.5757],[41.7875,19.5775],[41.8561,19.4683],[41.8691,19.3424],[41.9486,19.1864],[42.0605,19.1223],[42.2495,18.8942],[42.3781,18.6329],[42.3984,18.619],[42.4427,18.6458],[42.4329,18.5175],[42.7974,17.8238],[42.8372,17.585],[42.918,17.3838],[42.9488,17.4415],[42.8509,17.7232],[43.2993,17.0194],[43.62,16.82],[44.02,16.45]]],[[[40.647,24.5155],[40.6872,24.5167],[40.7929,24.6233],[40.7863,24.7191],[40.7039,24.7863],[40.6152,24.7742],[40.5794,24.6459]]],[[[38.8705,22.8703],[39.0027,23.1458],[39.0316,23.2627],[38.8296,23.1818],[38.8734,23.0291],[38.8397,22.9357],[38.8477,22.8814]]],[[[38.5826,20.5547],[38.7602,20.5925],[38.8176,20.6347],[38.8442,20.6941],[38.7992,20.7196],[38.6383,20.7148],[38.6087,20.6867]]],[[[39.7671,19.6465],[39.8201,19.8386],[39.7737,19.9261],[39.7467,19.9368],[39.6681,19.8467],[39.6195,19.9041],[39.4704,19.9553],[39.4327,20.0779],[39.3766,20.0996],[39.4615,19.884],[39.5853,19.8089],[39.7262,19.6489]]]];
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
        if (karta.hasLayer(tilelayer1) || karta.hasLayer(tilelayer1_clean)) {
            karta.removeLayer(tilelayer1);
            karta.removeLayer(tilelayer1_clean);
            karta.addLayer(window.layersVisible ? tilelayer2 : tilelayer2_clean);
            $(this).text('терен');
        } else {
            karta.removeLayer(tilelayer2);
            karta.removeLayer(tilelayer2_clean);
            karta.addLayer(window.layersVisible ? tilelayer1 : tilelayer1_clean);
            $(this).text('сателит');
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
