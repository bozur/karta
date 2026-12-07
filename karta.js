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
                if (window.INTRO_VIDEO_CONFIG.ready && !window.currentUserIntroSeen) {
                    window.openWelcomeIntroModal();
                }

                // Gradually fade out Skadar marker and Vardil polygon after 5 seconds
                setTimeout(function () {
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
                    '<hr style="border-top: 1px solid #ccc; margin-top: 10px;">' +
                    '<div id="teme_comments_container"></div>';

                $('#sidebar').html(htmlContent);
                if (!sidebar.isVisible()) { sidebar.show(); }
                idpointinfo = String(idpoint);
                idpointtable = activeTabela;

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
                                return L.marker(latlng, { icon: window.createIcon(feature.properties.r, cleanTabela) });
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

    // Konture drzave kralja Vardila (postepeno nestaju zajedno sa pokazivacem za Skadar)
    var vardilCoords = [
        [46.7724, 14.3883], [46.7703, 14.5667], [46.5904, 14.7237], [46.4246, 15.0002],
        [46.3083, 15.7401], [45.9384, 16.2625], [45.9234, 16.3668], [45.7912, 16.5483],
        [45.6567, 17.0052], [45.595, 17.4965], [45.5111, 17.7146], [45.5552, 18.4393],
        [45.3976, 18.7464], [45.5065, 18.9557], [45.5388, 19.1279], [45.4947, 19.2629],
        [45.3041, 19.4728], [45.2122, 19.6907], [45.3164, 19.853], [45.346, 20.027],
        [45.1835, 20.563], [45.2609, 20.7569], [45.3364, 20.8228], [45.3634, 21.0244],
        [45.2406, 21.2483], [45.2164, 21.5352], [45.1413, 21.7518], [45.1906, 21.8746],
        [45.3391, 22.0355], [45.3122, 22.2468], [45.2353, 22.4131], [45.1083, 22.5593],
        [44.9576, 22.6033], [44.8334, 22.5651], [44.7072, 22.63], [44.4508, 22.9127],
        [44.3686, 23.179], [44.3874, 23.3859], [44.3319, 23.5464], [44.3223, 23.8082],
        [44.33, 24.2269], [44.3744, 24.3551], [44.3629, 24.5927], [44.3055, 24.7284],
        [44.2909, 25.4169], [44.6247, 26.433], [44.6523, 26.7259], [44.6137, 27.1865],
        [44.7733, 27.3892], [44.8558, 27.5982], [44.9785, 27.6406], [45.1342, 27.5973],
        [45.377, 27.7047], [45.7012, 27.7432], [46.0837, 27.6844], [46.1782, 27.7501],
        [46.2395, 27.9027], [46.1114, 28.1968], [46.2008, 28.564], [46.4075, 28.9929],
        [46.3905, 29.3805], [46.3011, 29.5067], [46.1665, 29.585], [45.6398, 29.7761],
        [45.5179, 29.7374], [45.2125, 29.747], [44.9912, 29.4678], [44.8433, 29.427],
        [44.7691, 29.1865], [44.5851, 29.0095], [44.552, 28.8478], [44.484, 28.7707],
        [44.3615, 28.7241], [43.9728, 28.7714], [43.7533, 28.6694], [43.5731, 28.6734],
        [43.4247, 28.6206], [43.3832, 28.2938], [43.2461, 28.1309], [43.1631, 27.9404],
        [43.1834, 27.2109], [43.0823, 26.9143], [42.9149, 26.7773], [42.6634, 26.7164],
        [42.4767, 26.789], [42.3923, 26.8653], [42.3234, 27.0495], [42.205, 27.2039],
        [42.1199, 27.2791], [42.0143, 27.2985], [41.7825, 27.2797], [41.5938, 27.3431],
        [41.2528, 27.3601], [40.9479, 27.0248], [40.9463, 26.7827], [41.11, 25.552],
        [41.0106, 25.1698], [41.0223, 25.0136], [41.1433, 24.7666], [41.3037, 24.6809],
        [41.4687, 24.5158], [41.6266, 24.453], [41.996, 24.693], [42.1489, 24.7034],
        [42.4174, 24.4827], [42.5206, 24.4611], [42.6322, 24.2824], [42.4984, 23.9128],
        [42.2811, 23.6691], [42.1877, 23.4828], [41.9673, 23.288], [41.9451, 23.2092],
        [42.0929, 22.603], [42.1988, 22.4301], [42.2032, 22.2517], [42.4899, 21.7043],
        [42.4921, 21.5016], [42.3927, 21.372], [41.9671, 21.1752], [41.8426, 20.9664],
        [41.8178, 20.8145], [41.7173, 20.6077], [41.5415, 20.4944], [41.3159, 20.5489],
        [40.889, 20.5022], [40.7128, 20.5541], [40.2026, 21.0992], [39.5397, 21.2242],
        [39.3629, 21.1615], [39.2891, 21.0456], [39.1951, 20.6523], [39.2208, 20.6334],
        [39.1736, 20.3759], [39.2779, 20.006], [39.4044, 19.8128], [39.3787, 19.5878],
        [39.5032, 19.4188], [39.7269, 19.2435], [39.9269, 19.2308], [40.1529, 19.2928],
        [40.4012, 19.2089], [40.6014, 19.2364], [40.7254, 19.2035], [40.8962, 19.0531],
        [40.9954, 19.0395], [41.2461, 19.1128], [41.7865, 18.9077], [41.8825, 18.8148],
        [42.1191, 18.5308], [42.2506, 18.1681], [42.2456, 18.0706], [42.1349, 17.8497],
        [42.1252, 17.6799], [42.2781, 17.3678], [42.2757, 16.9819], [42.7323, 16.5425],
        [42.8539, 16.249], [43.0451, 16.1916], [43.2999, 16.0304], [43.4735, 15.7987],
        [43.6096, 15.6892], [43.6621, 15.4901], [43.6273, 15.3969], [43.6517, 15.1768],
        [43.9935, 14.7479], [44.0778, 14.4452], [44.1795, 14.2844], [44.4524, 14.1176],
        [44.9334, 14.0249], [45.1155, 13.9119], [45.1772, 13.8241], [45.2937, 13.7724],
        [45.4205, 13.7914], [45.6123, 13.9171], [45.6904, 14.121], [45.7755, 14.1987],
        [45.9021, 14.2153], [46.0635, 14.1212], [46.2346, 14.0976], [46.4351, 14.2902],
        [46.6845, 14.2894], [46.7453, 14.3716]
    ];
    window.vardilPolygon = L.polygon(vardilCoords, {
        color: '#902783',
        weight: 2,
        opacity: 0.65,
        fillColor: '#C259B5',
        fillOpacity: 0.22
    }).addTo(karta).bindPopup('Србија за вријеме краља Вардила (око 400. г. п. н. е.)');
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

        // does this feature have a property named popupContent?
        if (feature.properties && feature.properties.v) {
            var popupLabel = feature.properties.v; // Default to raw value/index
            // Try to resolve using dynamic cache
            if (typeof window.themeOptionsCache !== 'undefined' &&
                window.themeOptionsCache[currentTabela] &&
                window.themeOptionsCache[currentTabela][1]) {
                popupLabel = window.themeOptionsCache[currentTabela][1][feature.properties.v] || feature.properties.v;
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
                        helperMarker = L.marker(bounds.getCenter(), {
                            icon: window.createIcon(feature.properties.r, currentTabela)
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
        var iconUrl = 'ikone/' + tabela + '/' + r + '.png';
        if (n <= 1) {
            return new LeafIcon({
                iconUrl: iconUrl
            });
        }
        var scale = Math.min(1.85, 1 + 0.14 * Math.log10(n));
        var w = Math.round(32 * scale);
        var h = Math.round(37 * scale);
        var haloSize = Math.round(w * 1.15);
        var label = window.formatCompactBroj(n);
        var exact = n.toLocaleString('sr-RS');
        return L.divIcon({
            className: 'karta-weighted-icon',
            html: '<div title="' + exact + '" style="position:relative; width:' + w + 'px; height:' + h + 'px; display:flex; align-items:center; justify-content:center;">' +
                '<span style="position:absolute; width:' + haloSize + 'px; height:' + haloSize + 'px; border-radius:50%; background:rgba(217,83,79,0.22); border:1px solid rgba(217,83,79,0.45); pointer-events:none;"></span>' +
                '<img src="' + iconUrl + '" style="position:relative; width:' + w + 'px; height:' + h + 'px; display:block;" />' +
                '<span style="position:absolute; right:-6px; bottom:-4px; background:#222; color:#fff; font-size:10px; font-weight:700; line-height:1; padding:2px 4px; border-radius:8px; border:1px solid #fff; white-space:nowrap; box-shadow:0 1px 3px rgba(0,0,0,0.4);">' + label + '</span>' +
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
                            return L.marker(latlng, { icon: window.createIcon(feature.properties.r, tabela) });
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
