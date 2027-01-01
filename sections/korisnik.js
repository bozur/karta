// Korisnik (User) section functionality

// Function to format date
function formatDate(dateString) {
    if (!dateString) return '-';
    // Ensure date is treated as UTC from server
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');

    // Get timezone offset in hours
    const offset = -date.getTimezoneOffset() / 60;
    const offsetStr = offset >= 0 ? `+${offset}` : `${offset}`;

    return `${day}.${month}.${year} ${hours}:${minutes} (UTC${offsetStr})`;
}

// Store user data globally for persistence across panel switches
if (typeof window.korisnikUserData === 'undefined') {
    window.korisnikUserData = null;
}

// Load user information
function loadUserInfo() {
    $.get('/api/user-info', function (data) {
        console.log('User info received:', data);
        if (data.user) {
            // Store globally for persistence
            window.korisnikUserData = data;

            displayUserData(data);
        }
    }).fail(function () {
        console.error('Failed to load user information');
    });
}

// Function to display user data and stats
function displayUserData(data) {
    const user = data.user;
    const stats = data.stats;

    // Display username or email (prioritize username)
    const displayName = user.username || user.email || 'Корисник';
    $('#user-display').text(displayName);

    // Display profile picture
    if (user.slika_url) {
        $('#user-profile-img').attr('src', avatarDisplayUrl(user.slika_url)).show();
    } else {
        $('#user-profile-img').hide();
    }
    const userRing = user.avatar_ring || (user.avatar_gold_ring ? 'gold' : null);
    $('#user-profile-img')
        .toggleClass('avatar-gold-ring', userRing === 'gold')
        .toggleClass('avatar-silver-ring', userRing === 'silver');

    // Keep global comment-widget avatar & ring in sync immediately (no full reload needed)
    window.currentUserProfilePic = user.slika_url || '';
    window.currentUserAvatarRing = userRing;

    // Display contributor points & support tier
    $('#user-points-count').text(user.points != null ? user.points : 0);
    const supportNames = {
        prijatelj: 'Пријатељ карте (Ниво 1)',
        dobrotvor: 'Добротвор (Ниво 2 — сребрни оквир)',
        zaduzbinar: 'Задужбинар (Ниво 3 — златни оквир)'
    };
    if (user.nivo_podrske && supportNames[user.nivo_podrske]) {
        $('#user-support-label').text(supportNames[user.nivo_podrske]);
        $('#user-support-row').show();
    } else {
        $('#user-support-row').hide();
    }

    // Display statistics - Pregled
    $('#first-visit').text(formatDate(user.pristup0));
    $('#last-visit').text(formatDate(user.pristup1));
    $('#login-count').text(user.brojac_pristupa || 0);

    if (stats) {
        $('#items-count').text(stats.total.stavki || 0);
        $('#events-count').text(stats.total.dogadjaji || 0);
        $('#records-count').text(stats.total.zapisi || 0);

        // Display statistics - Od posljednje posjete
        $('#news-since-last').text(stats.sinceLast.novosti || 0);
        $('#topics-since-last').text(stats.sinceLast.teme || 0);
        $('#items-since-last').text(stats.sinceLast.stavki || 0);
        $('#events-since-last').text(stats.sinceLast.dogadjaji || 0);
        $('#records-since-last').text(stats.sinceLast.zapisi || 0);
    }

    // Populate form fields with existing data
    populateEditForm(user);
}

// Populate edit form with user data
function populateEditForm(user) {
    // Use val() to set values, placeholder will show if empty
    $('#edit_ime').val(user.ime || '');
    $('#edit_prezime').val(user.prezime || '');
    $('#edit_korisnik').val(user.username || user.korisnik || '');
    $('#edit_eposta').val(user.email || user.eposta || '');
    $('#edit_slika_url').val(user.slika_url || '');
    if (user.slika_url) {
        if (user.slika_url.startsWith('/slike/avatari/')) {
            $('#edit_slika_label').text('Понуђена сличица');
        } else {
            // Extract filename from URL for display
            const filename = user.slika_url.split('/').pop();
            $('#edit_slika_label').text(filename);
        }
        $('#clear_slika_btn').show();
        $('#avatar_picker_collapse').addClass('show');
    } else {
        $('#edit_slika_label').text('Слика (max 100KB)');
        $('#clear_slika_btn').hide();
        $('#avatar_picker_collapse').addClass('show');
    }
    syncSelectedAvatar(user.slika_url || '');
    // Set notifications checkboxes & channel
    $('#edit_obavjestenja').prop('checked', user.obavjestenja == 1);
    const misljenjaNotif = (user.obavjestenja_misljenja === undefined || user.obavjestenja_misljenja === null)
        ? true
        : (user.obavjestenja_misljenja == 1 || user.obavjestenja_misljenja === true);
    $('#edit_obavjestenja_misljenja').prop('checked', misljenjaNotif);
    const nalaziNotif = (user.obavjestenja_nalazi === undefined || user.obavjestenja_nalazi === null)
        ? true
        : (user.obavjestenja_nalazi == 1 || user.obavjestenja_nalazi === true);
    $('#edit_obavjestenja_nalazi').prop('checked', nalaziNotif);
    $('#edit_kanal_obavjestenja').val(user.kanal_obavjestenja || 'email');
    if (typeof refreshPushUiState === 'function') {
        refreshPushUiState(user.push_devices_count);
    }

    // Password fields remain empty
    $('#edit_lozinka').val('');
    $('#edit_nova_lozinka').val('');
    $('#edit_potvrdi_lozinka').val('');
}

// Email validation function
function validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Password strength validation
// Min 7 chars, max 50, at least one number, one capital letter, one special char
function validatePasswordStrength(password) {
    if (password.length < 7) return false;
    if (password.length > 50) return false;

    const hasNumber = /\d/.test(password);
    const hasCapital = /[A-Z]/.test(password);
    const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password);

    return hasNumber && hasCapital && hasSpecial;
}

// Check username availability
function checkUsernameAvailability(username, callback) {
    if (!username) {
        if (callback) callback(true);
        return;
    }

    // Don't check if username hasn't changed from current user data
    if (window.korisnikUserData && window.korisnikUserData.username === username) {
        if (callback) callback(true);
        return;
    }

    $.post('/api/user/check-username', { username: username })
        .done(function (response) {
            if (response.available) {
                clearError('edit_korisnik');
                $('#form_error').hide();
                if (callback) callback(true);
            } else {
                showError('edit_korisnik');
                $('#form_error').text('Корисничко име је већ у употреби').show();
                if (callback) callback(false);
            }
        })
        .fail(function () {
            // If check fails, we generally allow submission and let backend handle it, or show error
            console.error('Failed to check username availability');
            if (callback) callback(true);
        });
}

// Check email availability
function checkEmailAvailability(email, callback) {
    if (!email || !validateEmail(email)) {
        if (callback) callback(true);
        return;
    }

    // Don't check if email hasn't changed from current user data
    if (window.korisnikUserData && window.korisnikUserData.user && window.korisnikUserData.user.email === email) {
        if (callback) callback(true);
        return;
    }

    $.post('/api/user/check-email', { email: email })
        .done(function (response) {
            if (response.available) {
                clearError('edit_eposta');
                $('#form_error').hide();
                if (callback) callback(true);
            } else {
                showError('edit_eposta');
                $('#form_error').text('Адреса е-поште се већ користи').show();
                if (callback) callback(false);
            }
        })
        .fail(function () {
            console.error('Failed to check email availability');
            if (callback) callback(true);
        });
}

// Clear error styling
function clearError(fieldId) {
    $(`#${fieldId}`).css('border-color', '');
}

// Show error styling
function showError(fieldId) {
    $(`#${fieldId}`).css('border-color', 'red');
}

// State for avatar picker tabs, category filter & catalog
if (typeof window.korisnikAvatarTab === 'undefined') {
    window.korisnikAvatarTab = 'kolekcija';
}
if (typeof window.korisnikAvatarCat === 'undefined') {
    window.korisnikAvatarCat = 'sve';
}
if (typeof window.presetAvatarsData === 'undefined') {
    window.presetAvatarsData = null;
}

var AVATAR_ASSET_VERSION = '20261229';
function avatarDisplayUrl(url) {
    if (!url || !url.startsWith('/slike/avatari/kolekcija/')) return url;
    return url.includes('?') ? url : `${url}?v=${AVATAR_ASSET_VERSION}`;
}

var AVATAR_CATEGORY_ORDER = ['nosnje', 'vladari', 'ustanici', 'duhovnost', 'zanimanja', 'licnosti', 'kape', 'kokarde', 'zastave', 'oruzje', 'zivotinje'];
var AVATAR_CATEGORY_LABELS = {
    sve: 'Све',
    nosnje: 'Ношње',
    vladari: 'Владари',
    ustanici: 'Устаници',
    duhovnost: 'Духовност',
    zanimanja: 'Занимања',
    licnosti: 'Личности',
    kape: 'Капе',
    kokarde: 'Кокарде',
    zastave: 'Заставе',
    oruzje: 'Оружје',
    zivotinje: 'Животиње'
};

function normalizeAvatarCategory(cat) {
    if (cat === 'zavicajni') return 'nosnje';
    if (cat === 'istorijski') return 'vladari';
    return AVATAR_CATEGORY_LABELS[cat] ? cat : 'nosnje';
}

// Highlight matching preset avatar in the grid
function syncSelectedAvatar(url) {
    $('#avatar_picker_grid .avatar-option').removeClass('selected');
    if (url) {
        $('#avatar_picker_grid .avatar-option').each(function () {
            if ($(this).attr('data-url') === url) {
                $(this).addClass('selected');
            }
        });
    }
}

function showLockedAvatarInfo(item, progress) {
    const box = $('#avatar_locked_info');
    if (!box.length) return;
    const pts = (progress && progress.points) ? progress.points : 0;
    const needed = (progress && progress.tier1Points) ? progress.tier1Points : 150;
    const remaining = Math.max(0, needed - pts);
    const pct = Math.min(100, Math.round((pts / needed) * 100));

    box.html(`
        <div style="display: flex; align-items: center; gap: 10px;">
            <img src="${avatarDisplayUrl(item.url)}" alt="${item.naziv}" style="width: 54px; height: 54px; border-radius: 50%; object-fit: cover; border: 2px solid #f5a615; flex-shrink: 0;">
            <div style="flex: 1; min-width: 0;">
                <div style="font-weight: 600; color: #222;">${item.naziv} <span style="font-weight: 400; color: #666;">— ${item.opis || 'ризница аватара'}</span></div>
                <div style="font-size: 0.75rem; color: #444; margin-top: 2px;">
                    Откључава се са <strong>${needed} бодова</strong> сарадника или подршком пројекту.
                    Имате <strong>${pts} / ${needed}</strong> бодова${remaining > 0 ? ` (недостаје још ${remaining})` : ''}.
                </div>
                <div class="avatar-progress-bar-bg">
                    <div class="avatar-progress-bar-fill" style="width: ${pct}%;"></div>
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 5px;">
                    <button type="button" class="btn btn-sm btn-warning" id="btn_avatar_go_podrska" style="font-size: 0.74rem; padding: 2px 8px; font-weight: 600;">
                        <i class="bi bi-heart-fill"></i> Подржи пројекат
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-secondary" id="btn_avatar_go_opste" style="font-size: 0.74rem; padding: 2px 8px;">
                        <i class="bi bi-lightbulb"></i> Како до бодова
                    </button>
                </div>
            </div>
        </div>
    `).show();

    $('#btn_avatar_go_podrska').off('click').on('click', function () {
        $('.nav-item.izbor[title2="podrska"]').trigger('click');
    });
    $('#btn_avatar_go_opste').off('click').on('click', function () {
        $('.nav-item.izbor[title2="opste"]').trigger('click');
    });
}

// Render preset avatars into the picker grid based on active tab
function renderPresetAvatars(data) {
    const grid = $('#avatar_picker_grid');
    const tierNote = $('#avatar_tier_note');
    grid.empty();
    $('#avatar_locked_info').hide();

    const basicList = (data && Array.isArray(data.avatars)) ? data.avatars : [];
    const collection = (data && Array.isArray(data.collection)) ? data.collection : [];
    const progress = (data && data.userProgress) ? data.userProgress : { points: 0, unlockedTier: 0, goldRing: false, tier1Points: 150, tier2Points: 500 };

    // Update tab labels with counts
    $('#avatar_tab_kolekcija').html(`<i class="bi bi-stars" style="color: #d98a00;"></i> Ризница (${collection.length})`);
    $('#avatar_tab_osnovni').text(`Основни (${basicList.length})`);

    // Fallback to basic if collection is empty
    if (window.korisnikAvatarTab === 'kolekcija' && collection.length === 0) {
        window.korisnikAvatarTab = 'osnovni';
    }

    $('#avatar_tab_kolekcija').toggleClass('active', window.korisnikAvatarTab === 'kolekcija');
    $('#avatar_tab_osnovni').toggleClass('active', window.korisnikAvatarTab === 'osnovni');

    const currentUrl = $('#edit_slika_url').val().trim();

    const effectiveRing = progress.ringType || ((progress.goldRing || progress.is_owner) ? 'gold' : null);
    const catBar = $('#avatar_cat_bar');

    if (window.korisnikAvatarTab === 'kolekcija') {
        // Count items per category and render filter pills
        const catCounts = {};
        collection.forEach(function (item) {
            const c = normalizeAvatarCategory(item.kategorija);
            catCounts[c] = (catCounts[c] || 0) + 1;
        });
        const activeCats = AVATAR_CATEGORY_ORDER.filter(c => catCounts[c] > 0);

        if (activeCats.length > 1) {
            if (window.korisnikAvatarCat !== 'sve' && !catCounts[window.korisnikAvatarCat]) {
                window.korisnikAvatarCat = 'sve';
            }
            catBar.empty();
            const makePill = (key, label, count) => {
                const btn = $('<button type="button" class="avatar-cat-pill">')
                    .text(`${label} (${count})`)
                    .toggleClass('active', window.korisnikAvatarCat === key)
                    .on('click', function () {
                        window.korisnikAvatarCat = key;
                        renderPresetAvatars(data);
                    });
                catBar.append(btn);
            };
            makePill('sve', AVATAR_CATEGORY_LABELS.sve, collection.length);
            activeCats.forEach(c => makePill(c, AVATAR_CATEGORY_LABELS[c], catCounts[c]));
            catBar.css('display', 'flex');
        } else {
            catBar.hide();
        }

        const filteredCollection = (window.korisnikAvatarCat === 'sve')
            ? collection
            : collection.filter(item => normalizeAvatarCategory(item.kategorija) === window.korisnikAvatarCat);

        filteredCollection.forEach(function (item) {
            const wrap = $('<div>').addClass('avatar-option-wrap');
            if (!item.unlocked) wrap.addClass('locked');

            const img = $('<img>')
                .attr('src', avatarDisplayUrl(item.url))
                .attr('alt', item.naziv)
                .attr('title', item.unlocked ? `${item.naziv} — ${item.opis}` : `${item.naziv} (закључано — кликните за детаље)`)
                .attr('data-url', item.url)
                .attr('loading', 'lazy')
                .attr('decoding', 'async')
                .addClass('avatar-option');

            if (effectiveRing === 'gold') {
                img.addClass('avatar-gold-ring');
            } else if (effectiveRing === 'silver') {
                img.addClass('avatar-silver-ring');
            }
            if (currentUrl === item.url) {
                img.addClass('selected');
            }

            img.on('click', function () {
                if (!item.unlocked) {
                    showLockedAvatarInfo(item, progress);
                    return;
                }
                $('#avatar_locked_info').hide();
                $('#edit_slika_url').val(item.url);
                $('#edit_slika_file').val('');
                $('#edit_slika_label').text(item.naziv);
                $('#user-profile-img').attr('src', avatarDisplayUrl(item.url)).show();
                $('#clear_slika_btn').show();
                syncSelectedAvatar(item.url);
                $('#form_error').hide();
            });

            wrap.append(img);
            if (!item.unlocked) {
                wrap.append('<span class="avatar-lock-badge"><i class="bi bi-lock-fill"></i></span>');
            }
            grid.append(wrap);
        });

        // Show subtle Tier 2 (Silver) / Tier 3 (Gold) status note
        if (effectiveRing === 'gold') {
            tierNote.html('<i class="bi bi-award-fill" style="color: #d98a00;"></i> <strong>Златни оквир (Ниво 3)</strong> је активан око вашег аватара — важи за било који лик који изаберете.').show();
        } else if (effectiveRing === 'silver') {
            const rem3 = Math.max(0, (progress.tier3Points || 1000) - (progress.points || 0));
            tierNote.html(`<i class="bi bi-award-fill" style="color: #7c8798;"></i> <strong>Сребрни оквир (Ниво 2)</strong> је активан! За <strong>златни оквир</strong>: још ${rem3} бодова (до ${progress.tier3Points || 1000}) или статус Задужбинар.`).show();
        } else if (progress.unlockedTier >= 1) {
            const rem2 = Math.max(0, (progress.tier2Points || 500) - (progress.points || 0));
            tierNote.html(`<i class="bi bi-award" style="color: #7c8798;"></i> Ризница је откључана! За <strong>сребрни оквир</strong>: још ${rem2} бодова (до ${progress.tier2Points || 500}) или статус Добротвор; за <strong>златни</strong>: ${progress.tier3Points || 1000} бодова или Задужбинар.`).show();
        } else {
            tierNote.html(`<i class="bi bi-info-circle" style="color: #d98a00;"></i> Кликните на било који лик да видите напредак (<strong>${progress.points || 0} / ${progress.tier1Points || 150}</strong> бодова или подршка пројекту).`).show();
        }
    } else {
        catBar.hide();
        tierNote.hide();
        if (basicList.length === 0) {
            grid.append('<div class="text-muted small" style="grid-column: 1 / -1;">Нема понуђених сличица.</div>');
            return;
        }
        basicList.forEach(function (url, idx) {
            const img = $('<img>')
                .attr('src', url)
                .attr('alt', 'Аватар ' + (idx + 1))
                .attr('data-url', url)
                .addClass('avatar-option');

            if (currentUrl === url) {
                img.addClass('selected');
            }

            img.on('click', function () {
                $('#avatar_locked_info').hide();
                $('#edit_slika_url').val(url);
                $('#edit_slika_file').val('');
                $('#edit_slika_label').text('Понуђена сличица');
                $('#user-profile-img').attr('src', url).show();
                $('#clear_slika_btn').show();
                syncSelectedAvatar(url);
                $('#form_error').hide();
            });

            grid.append(img);
        });
    }
}

// Load preset avatars + collection eligibility from server
function loadPresetAvatars(forceRefresh) {
    $('#avatar_tab_kolekcija').off('click').on('click', function () {
        window.korisnikAvatarTab = 'kolekcija';
        if (window.presetAvatarsData) renderPresetAvatars(window.presetAvatarsData);
    });
    $('#avatar_tab_osnovni').off('click').on('click', function () {
        window.korisnikAvatarTab = 'osnovni';
        if (window.presetAvatarsData) renderPresetAvatars(window.presetAvatarsData);
    });

    if (!forceRefresh && window.presetAvatarsData) {
        renderPresetAvatars(window.presetAvatarsData);
        return;
    }

    $.get('/api/avatars', function (data) {
        window.presetAvatarsData = data || { avatars: [], collection: [], userProgress: {} };
        renderPresetAvatars(window.presetAvatarsData);
    }).fail(function () {
        console.error('Failed to load preset avatars');
    });
}

// Initialization function that runs each time section is loaded
function initKorisnikSection() {
    console.log('Korisnik section initialized');

    if (window.MyMaps && typeof window.MyMaps.bindPanelUI === 'function') {
        window.MyMaps.bindPanelUI();
    }

    // Load preset avatars into picker (always refresh eligibility)
    loadPresetAvatars(true);

    // If opened from Podrska -> "Погледај колекцију у профилу", scroll right to the avatar collection
    if (window.scrollToAvatarsOnOpen) {
        window.scrollToAvatarsOnOpen = false;
        window.korisnikAvatarTab = 'kolekcija';
        $('#korisnik_mojakarta_podaci').removeClass('show');
        $('#korisnik_izmjeni_podaci').addClass('show');
        $('#avatar_picker_collapse').addClass('show');
        setTimeout(function () {
            const el = document.getElementById('avatar_picker_collapse');
            if (el && typeof el.scrollIntoView === 'function') {
                el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }, 180);
    }

    // Clear profile picture handler
    $('#clear_slika_btn').off('click').on('click', function () {
        $('#edit_slika_url').val('');
        $('#edit_slika_file').val('');
        $('#edit_slika_label').text('Слика (max 100KB)');
        $('#user-profile-img').hide().attr('src', '');
        $('#clear_slika_btn').hide();
        syncSelectedAvatar('');
    });

    // Restore user display if data exists
    if (window.korisnikUserData) {
        displayUserData(window.korisnikUserData);
    } else {
        // Load fresh data if not in cache
        loadUserInfo();
    }

    // Load user's contributed themes for download
    loadUserContributedThemes();

    // Initialize Web Push & notification channel controls
    initPushNotificationControls();

    $('#edit_obavjestenja').off('change').on('change', function () {
        // Alert messages removed per user request
    });

    // Password visibility toggle handlers
    $('#toggle_lozinka').off('click').on('click', function () {
        const passwordField = $('#edit_lozinka');
        const type = passwordField.attr('type') === 'password' ? 'text' : 'password';
        passwordField.attr('type', type);
        $(this).toggleClass('bi-eye bi-eye-slash');
    });

    $('#toggle_nova_lozinka').off('click').on('click', function () {
        const passwordField = $('#edit_nova_lozinka');
        const type = passwordField.attr('type') === 'password' ? 'text' : 'password';
        passwordField.attr('type', type);
        $(this).toggleClass('bi-eye bi-eye-slash');
    });

    $('#toggle_potvrdi_lozinka').off('click').on('click', function () {
        const passwordField = $('#edit_potvrdi_lozinka');
        const type = passwordField.attr('type') === 'password' ? 'text' : 'password';
        passwordField.attr('type', type);
        $(this).toggleClass('bi-eye bi-eye-slash');
    });

    // Username validation on blur
    $('#edit_korisnik').off('blur').on('blur', function () {
        checkUsernameAvailability($(this).val().trim());
    });

    // Clear username error on input
    $('#edit_korisnik').off('input').on('input', function () {
        clearError('edit_korisnik');
        $('#form_error').hide();
    });

    // Email validation on blur
    $('#edit_eposta').off('blur').on('blur', function () {
        const email = $(this).val().trim();
        if (email && !validateEmail(email)) {
            showError('edit_eposta');
            $('#form_error').text('неисправна е-пошта').show();
        } else {
            checkEmailAvailability(email);
        }
    });

    // Clear email error on input
    $('#edit_eposta').off('input').on('input', function () {
        clearError('edit_eposta');
        $('#eposta_error').hide();
    });

    // Password confirmation validation
    $('#edit_potvrdi_lozinka').off('blur').on('blur', function () {
        const novaLozinka = $('#edit_nova_lozinka').val();
        const potvrdiLozinka = $(this).val();

        if (novaLozinka || potvrdiLozinka) {
            if (novaLozinka !== potvrdiLozinka) {
                showError('edit_nova_lozinka');
                showError('edit_potvrdi_lozinka');
                $('#potvrdi_lozinka_error').show();
            } else {
                clearError('edit_nova_lozinka');
                clearError('edit_potvrdi_lozinka');
                $('#potvrdi_lozinka_error').hide();
            }
        }
    });

    // Clear password confirmation error on input
    $('#edit_nova_lozinka, #edit_potvrdi_lozinka').off('input').on('input', function () {
        clearError('edit_nova_lozinka');
        clearError('edit_potvrdi_lozinka');
        $('#potvrdi_lozinka_error').hide();
        $('#nova_lozinka_error').hide();
    });

    // File Upload Handling
    $('#edit_slika_file').off('change').on('change', function () {
        const file = this.files[0];
        const label = $('#edit_slika_label');
        const hiddenInput = $('#edit_slika_url');
        const errorDiv = $('#form_error');

        // Reset
        errorDiv.hide();

        if (file) {
            // Validate size (100KB = 102400 bytes)
            if (file.size > 102400) {
                // Inline error instead of alert
                errorDiv.text('Слика је превелика, највише 100KB!').show();
                this.value = ''; // Clear selection
                label.text('Слика (max 100KB)');
                return;
            }

            // Update label
            label.text(file.name);

            // Create FormData
            const formData = new FormData();
            formData.append('profile_picture', file);

            // Show uploading state (optional, or just disable submit)
            $('#submit_izmjeni').prop('disabled', true);

            // Show virus check message
            errorDiv.css('color', 'orange').text('Провјера на вирусе ... ово може потрајати 1 min.').show();

            // Upload
            $.ajax({
                url: '/api/upload-profile-picture',
                type: 'POST',
                data: formData,
                processData: false,
                contentType: false,
                success: function (response) {
                    if (response.url) {
                        hiddenInput.val(response.url);
                        // Optional: Show success indicator
                        label.text(file.name + ' (Успјешно)');
                        $('#user-profile-img').attr('src', response.url).show();
                        $('#clear_slika_btn').show();
                        syncSelectedAvatar('');
                        $('#submit_izmjeni').prop('disabled', false).text('измјени');

                        // Show success message
                        errorDiv.css('color', 'green').text('Запис је провјерен').show();
                        setTimeout(function () {
                            errorDiv.hide();
                        }, 3000);
                    }
                },
                error: function (jqXHR, textStatus, errorThrown) {
                    console.error('Upload failed:', textStatus, errorThrown);
                    // Override specific error message if it matches server output
                    let msg = jqXHR.responseJSON && jqXHR.responseJSON.error ? jqXHR.responseJSON.error : 'Грешка при отпремању слике.';
                    if (msg.includes('Није дозвољен формат фајла')) {
                        msg = 'Само слике су дозвољене.';
                    }
                    // Inline error instead of alert
                    errorDiv.text(msg).show();

                    $('#submit_izmjeni').prop('disabled', false).text('измјени');
                    // Clear input on error
                    $('#edit_slika_file').val('');
                    label.text('Слика (max 100KB)');
                }
            });
        } else {
            label.text('Слика (max 100KB)');
        }
    });

    // Form submission
    $('#form_izmjeni_korisnik').off('submit').on('submit', function (e) {
        e.preventDefault();

        // Clear all previous errors
        $('#form_error').hide();
        $('#eposta_error').hide();
        $('#nova_lozinka_error').hide();
        $('#potvrdi_lozinka_error').hide();
        clearError('edit_eposta');
        clearError('edit_lozinka');
        clearError('edit_nova_lozinka');
        clearError('edit_potvrdi_lozinka');

        // Get form values
        const ime = $('#edit_ime').val().trim();
        const prezime = $('#edit_prezime').val().trim();
        const korisnik = $('#edit_korisnik').val().trim();
        const eposta = $('#edit_eposta').val().trim();
        const slika_url = $('#edit_slika_url').val().trim();
        const lozinka = $('#edit_lozinka').val();
        const nova_lozinka = $('#edit_nova_lozinka').val();
        const potvrdi_lozinka = $('#edit_potvrdi_lozinka').val();
        const obavjestenja = $('#edit_obavjestenja').is(':checked') ? 1 : 0;
        const obavjestenja_misljenja = $('#edit_obavjestenja_misljenja').is(':checked') ? 1 : 0;
        const obavjestenja_nalazi = $('#edit_obavjestenja_nalazi').is(':checked') ? 1 : 0;

        let hasError = false;

        // Validate mandatory fields
        if (!eposta || !lozinka) {
            if (!eposta && !lozinka) {
                $('#form_error').text('лозинка/е-пошта су обавезни').show();
            } else if (!eposta) {
                $('#form_error').text('е-пошта је обавезно поље').show();
            } else if (!lozinka) {
                $('#form_error').text('лозинка је обавезно поље').show();
            }
            if (!eposta) showError('edit_eposta');
            if (!lozinka) showError('edit_lozinka');
            hasError = true;
        }

        // Validate email format
        if (eposta && !validateEmail(eposta)) {
            showError('edit_eposta');
            $('#form_error').text('неисправна е-пошта').show();
            hasError = true;
        }

        // Validate new password if provided
        if (nova_lozinka || potvrdi_lozinka) {
            // Check if passwords match
            if (nova_lozinka !== potvrdi_lozinka) {
                showError('edit_nova_lozinka');
                showError('edit_potvrdi_lozinka');
                $('#form_error').text('нова лозинка мора да буде иста у оба поља').show();
                hasError = true;
            } else if (nova_lozinka) {
                // Check password strength
                if (!validatePasswordStrength(nova_lozinka)) {
                    showError('edit_nova_lozinka');
                    showError('edit_potvrdi_lozinka');
                    $('#form_error').text('лозинка је преслаба (мин. 7 карактера, број, велико слово, специјални карактер)').show();
                    hasError = true;
                }
            }
        }

        // If basic validation errors, don't submit
        if (hasError) {
            return false;
        }

        // Check username availability before final submission
        checkUsernameAvailability(korisnik, function (isUserAvailable) {
            if (!isUserAvailable) {
                showError('edit_korisnik');
                $('#form_error').text('Корисничко име је већ у употреби').show();
                return;
            }

            // Check email availability before final submission
            checkEmailAvailability(eposta, function (isEmailAvailable) {
                if (!isEmailAvailable) {
                    showError('edit_eposta');
                    $('#form_error').text('Адреса е-поште се већ користи').show();
                    return;
                }

                // Show loading spinner
                $('#form_izmjeni_cekanje').css('visibility', 'visible');
                $('#submit_izmjeni').prop('disabled', true);

                // Prepare data for submission
                const formData = {
                    ime: ime || null,
                    prezime: prezime || null,
                    korisnik: korisnik || null,
                    eposta: eposta,
                    slika_url: slika_url,
                    lozinka: lozinka,
                    nova_lozinka: nova_lozinka || null,
                    obavjestenja: obavjestenja,
                    obavjestenja_misljenja: obavjestenja_misljenja,
                    obavjestenja_nalazi: obavjestenja_nalazi,
                    kanal_obavjestenja: $('#edit_kanal_obavjestenja').val() || 'email'
                };

                // Submit to server
                $.ajax({
                    url: '/api/user/update',
                    method: 'PUT',
                    contentType: 'application/json',
                    data: JSON.stringify(formData),
                    success: function (response) {
                        console.log('User updated successfully:', response);

                        // Hide loading spinner
                        $('#form_izmjeni_cekanje').css('visibility', 'hidden');
                        $('#submit_izmjeni').prop('disabled', false);

                        // Show success message
                        $('#form_error').css('color', 'green').text('Подаци су снимљени').show();

                        // Clear password fields
                        $('#edit_lozinka').val('');
                        $('#edit_nova_lozinka').val('');
                        $('#edit_potvrdi_lozinka').val('');

                        // Reload user info
                        loadUserInfo();

                        // Hide success message after 3 seconds
                        setTimeout(function () {
                            $('#form_error').hide().css('color', 'orange');
                        }, 3000);
                    },
                    error: function (xhr) {
                        console.error('Error updating user:', xhr);

                        // Hide loading spinner
                        $('#form_izmjeni_cekanje').css('visibility', 'hidden');
                        $('#submit_izmjeni').prop('disabled', false);

                        // Show error message
                        let errorMessage = 'Грешка при ажурирању података';
                        if (xhr.responseJSON && xhr.responseJSON.error) {
                            errorMessage = xhr.responseJSON.error;
                        }
                        $('#form_error').text(errorMessage).show();

                        // Highlight username field if that was the error (409 Conflict)
                        if (xhr.status === 409) {
                            if (errorMessage.includes('Корисничко')) {
                                showError('edit_korisnik');
                            } else if (errorMessage.includes('е-поште')) {
                                showError('edit_eposta');
                            }
                        }
                    }
                });
            });
        });
        return false;
    });
}

// Function to load themes where the user has contributed
function loadUserContributedThemes() {
    console.log('Loading user contributed themes...');
    const listContainer = $('#user_themes_list');
    listContainer.empty().append('<div class="spinner-border spinner-border-sm text-secondary" role="status"><span class="sr-only">Loading...</span></div>');

    $.get('/api/user/contributed-themes', function (data) {
        listContainer.empty();
        if (data && data.themes && data.themes.length > 0) {
            const list = $('<ul class="list-unstyled mb-0"></ul>');
            data.themes.forEach(theme => {
                const li = $('<li class="mb-1"></li>');
                const link = $(` <a href="/api/user/download-geojson/${theme.id}" class="text-primary"><i class="bi bi-download mr-1"></i>${theme.naziv}</a>`);
                li.append(link);
                list.append(li);
            });
            listContainer.append(list);
        } else {
            listContainer.append('<div class="text-muted small">Нисте пронашли своје уносе у темама.</div>');
        }
    }).fail(function () {
        console.error('Failed to load contributed themes');
        listContainer.empty().append('<div class="text-danger small">Грешка при учитавању листа тема.</div>');
    });
}

// --- Web Push & Notification Channel Controls ---
function escapePushHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatPushDate(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '—';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}.${mm}.${d.getFullYear()}. ${hh}:${min}`;
}

function renderPushDevicesList(devices, currentEndpointTail) {
    const $list = $('#push_devices_list');
    if (!$list.length) return;
    if (!Array.isArray(devices) || devices.length === 0) {
        $list.hide().empty();
        return;
    }

    let html = '<div style="font-size:0.74rem;font-weight:600;color:#555;margin-bottom:4px;">Пријављени уређаји на налогу:</div>';
    devices.forEach(function (dev) {
        const isCurrent = Boolean(currentEndpointTail && dev.endpoint_tail && dev.endpoint_tail === currentEndpointTail);
        const iconClass = dev.isMobile ? 'bi-phone' : 'bi-laptop';
        const currentPill = isCurrent
            ? ' <div style="display:inline-block;padding:0 5px;border-radius:999px;font-size:0.64rem;font-weight:700;background:#d4edda;color:#155724;border:1px solid #b8dfca;white-space:nowrap;">овај уређај</div>'
            : '';
        html += `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 6px;background:#fff;border:1px solid ${isCurrent ? '#b8dfca' : '#dee2e6'};border-radius:4px;margin-bottom:3px;font-size:0.74rem;color:#222;">` +
            `<div style="min-width:0;flex:1;">` +
                `<div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px;">` +
                    `<i class="bi ${iconClass}" style="color:#555;"></i>` +
                    `<strong>${escapePushHtml(dev.label || 'Уређај')}</strong>` +
                    currentPill +
                `</div>` +
                `<div style="font-size:0.68rem;color:#666;">${escapePushHtml(dev.service || '—')} · ${formatPushDate(dev.last_used_at || dev.created_at)}</div>` +
            `</div>` +
            `<button type="button" class="btn btn-sm btn-outline-danger py-0 px-1 btn-remove-push-device" data-sub-id="${Number(dev.id)}" data-is-current="${isCurrent ? '1' : '0'}" title="Уклони уређај" style="font-size:0.72rem;line-height:1.2;">&times;</button>` +
        `</div>`;
    });

    $list.html(html).show();
    $list.find('.btn-remove-push-device').off('click').on('click', async function () {
        const subId = Number($(this).data('sub-id'));
        const isCurrent = String($(this).data('is-current')) === '1';
        if (!confirm('Уклонити овај уређај са листе за „пуш“ обавјештења?')) return;
        const $btn = $(this);
        $btn.prop('disabled', true);
        try {
            if (isCurrent && window.kartaPwa && typeof window.kartaPwa.unsubscribePush === 'function') {
                await window.kartaPwa.unsubscribePush();
            } else {
                const r = await fetch(`/api/push/subscriptions/${subId}`, { method: 'DELETE', credentials: 'same-origin' });
                if (!r.ok) throw new Error('Грешка при уклањању уређаја.');
            }
            showPushFeedback('Уређај је уклоњен.', false);
            await refreshPushUiState();
        } catch (err) {
            showPushFeedback(err.message || 'Грешка при уклањању уређаја.', true);
            $btn.prop('disabled', false);
        }
    });
}

function showPushFeedback(message, isError) {
    const $fb = $('#push_action_feedback');
    $fb.css('color', isError ? '#c0392b' : '#2e7d32').text(message).show();
    clearTimeout(window._pushFeedbackTimer);
    window._pushFeedbackTimer = setTimeout(function () {
        $fb.fadeOut(300);
    }, 5000);
}

async function refreshPushUiState(knownDeviceCount) {
    const $status = $('#push_device_status');
    const $toggleBtn = $('#btn_toggle_push');
    const $testBtn = $('#btn_test_push');
    const $badge = $('#push_devices_badge');

    if (typeof knownDeviceCount === 'number') {
        $badge.text(knownDeviceCount > 0 ? `Активних уређаја: ${knownDeviceCount}` : '');
    }

    if (!window.kartaPwa || !window.kartaPwa.isPushSupported()) {
        $status.text('Овај прегледач не подржава „пуш“ обавјештења.');
        $toggleBtn.hide();
        $testBtn.hide();
        return;
    }

    if (window.kartaPwa.isIos() && !window.kartaPwa.isStandalone()) {
        $status.text('На iPhone/iPad уређају прво додајте Карта.СРБ на почетни екран (Safari → Подијели → Додај на почетни екран), па овдје укључите „пуш“ обавјештења.');
        $toggleBtn.hide();
        $testBtn.hide();
        return;
    }

    const permission = window.kartaPwa.getNotificationPermission();
    if (permission === 'denied') {
        $status.text('„Пуш“ обавјештења су блокирана у подешавањима прегледача. Дозволите их у подешавањима сајта да бисте их укључили.');
        $toggleBtn.hide();
        $testBtn.hide();
        return;
    }

    try {
        const [config, statusResp] = await Promise.all([
            window.kartaPwa.fetchPushConfig(),
            fetch('/api/push/status', { cache: 'no-store', credentials: 'same-origin' })
                .then(r => r.ok ? r.json() : null)
                .catch(() => null)
        ]);
        const serverDevices = (statusResp && Array.isArray(statusResp.devices)) ? statusResp.devices : null;
        if (serverDevices) {
            $badge.text(serverDevices.length > 0 ? `Активних уређаја: ${serverDevices.length}` : '');
        }

        if (!config.enabled) {
            $status.text('„Пуш“ обавјештења тренутно нису активна на серверу.');
            $toggleBtn.hide();
            $testBtn.hide();
            if (serverDevices) renderPushDevicesList(serverDevices, '');
            return;
        }

        const sub = await window.kartaPwa.getCurrentPushSubscription();
        const currentTail = sub && sub.endpoint ? String(sub.endpoint).slice(-16) : '';
        const matchedOnServer = Boolean(currentTail && serverDevices && serverDevices.some(d => d.endpoint_tail === currentTail));

        if (serverDevices) {
            renderPushDevicesList(serverDevices, currentTail);
        }

        if (sub) {
            if (serverDevices && !matchedOnServer) {
                $status.html('<span style="color: #856404;"><i class="bi bi-exclamation-triangle-fill mr-1"></i>Овај прегледач има локалну дозволу, али није уписан на серверу — кликните „Искључи“ па поново „Укључи“.</span>');
            } else {
                $status.html('<span style="color: #2e7d32;"><i class="bi bi-check-circle-fill mr-1"></i>„Пуш“ обавјештења су укључена на овом уређају.</span>');
            }
            $toggleBtn
                .data('subscribed', true)
                .removeClass('btn-outline-warning')
                .addClass('btn-outline-danger')
                .css('color', '')
                .text('Искључи на овом уређају')
                .show();
            $testBtn.show();
        } else {
            $status.text('„Пуш“ обавјештења нису укључена на овом уређају.');
            $toggleBtn
                .data('subscribed', false)
                .removeClass('btn-outline-danger')
                .addClass('btn-outline-warning')
                .css('color', '#333')
                .text('Укључи „пуш“ на овом уређају')
                .show();
            $testBtn.hide();
        }
    } catch (err) {
        console.warn('Push UI refresh error:', err);
        $status.text('Није могуће провјерити статус „пуш“ обавјештења.');
    }
}

function initPushNotificationControls() {
    refreshPushUiState(window.korisnikUserData?.user?.push_devices_count);

    $('#edit_kanal_obavjestenja').off('change').on('change', function () {
        const selectedChannel = $(this).val();
        $.ajax({
            url: '/api/push/channel',
            method: 'PUT',
            contentType: 'application/json',
            data: JSON.stringify({ kanal_obavjestenja: selectedChannel }),
            success: function (resp) {
                if (window.korisnikUserData && window.korisnikUserData.user) {
                    window.korisnikUserData.user.kanal_obavjestenja = resp.kanal_obavjestenja;
                }
                showPushFeedback('Начин пријема обавјештења је сачуван.', false);
            },
            error: function (xhr) {
                const msg = (xhr.responseJSON && xhr.responseJSON.error) || 'Грешка при чувању подешавања.';
                showPushFeedback(msg, true);
            }
        });
    });

    $('#btn_toggle_push').off('click').on('click', async function () {
        if (!window.kartaPwa) return;
        const $btn = $(this);
        const isSubscribed = Boolean($btn.data('subscribed'));
        $btn.prop('disabled', true);

        try {
            if (isSubscribed) {
                const res = await window.kartaPwa.unsubscribePush();
                if (window.korisnikUserData && window.korisnikUserData.user) {
                    window.korisnikUserData.user.push_devices_count = res.subscriptionCount || 0;
                }
                await refreshPushUiState(res.subscriptionCount || 0);
                showPushFeedback('„Пуш“ обавјештења су искључена на овом уређају.', false);
            } else {
                const res = await window.kartaPwa.subscribePush();
                if (window.korisnikUserData && window.korisnikUserData.user) {
                    window.korisnikUserData.user.push_devices_count = res.subscriptionCount || 1;
                }
                // If user was on email-only, switch channel to push automatically for convenience
                if ($('#edit_kanal_obavjestenja').val() === 'email') {
                    $('#edit_kanal_obavjestenja').val('push');
                    $.ajax({
                        url: '/api/push/channel',
                        method: 'PUT',
                        contentType: 'application/json',
                        data: JSON.stringify({ kanal_obavjestenja: 'push' }),
                        success: function () {
                            if (window.korisnikUserData && window.korisnikUserData.user) {
                                window.korisnikUserData.user.kanal_obavjestenja = 'push';
                            }
                        }
                    });
                    showPushFeedback('„Пуш“ обавјештења су укључена и изабрана као начин пријема.', false);
                } else {
                    showPushFeedback('„Пуш“ обавјештења су укључена на овом уређају.', false);
                }
                await refreshPushUiState(res.subscriptionCount || 1);
            }
        } catch (err) {
            showPushFeedback(err.message || 'Грешка при промјени „пуш“ обавјештења.', true);
            await refreshPushUiState();
        } finally {
            $btn.prop('disabled', false);
        }
    });

    $('#btn_test_push').off('click').on('click', async function () {
        if (!window.kartaPwa) return;
        const $btn = $(this);
        $btn.prop('disabled', true);
        try {
            const res = await window.kartaPwa.sendTestPush();
            const devs = (res && Array.isArray(res.deliveredDevices) && res.deliveredDevices.length > 0)
                ? ` (${res.deliveredDevices.join(', ')})`
                : '';
            showPushFeedback(`Пробно „пуш“ обавјештење је послато${devs}!`, false);
            await refreshPushUiState();
        } catch (err) {
            showPushFeedback(err.message || 'Слање пробног обавјештења није успјело.', true);
        } finally {
            $btn.prop('disabled', false);
        }
    });
}

// This code is executed when korisnik section is loaded
$(document).ready(function () {
    initKorisnikSection();
});
