$(document).ready(function () {

    // Set current year in copyright
    const currentYear = new Date().getFullYear();
    $('#current-year').text(currentYear);

    // Show notice if redirected from an expired/invalid public share link & preserve optional safe "next" target
    let pendingNextPath = '';
    function sanitizeNextPath(raw) {
        if (!raw || typeof raw !== 'string') return '';
        const trimmed = raw.trim();
        if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '';
        if (/^\/(p\/\d+\/\d+\/[a-f0-9]+|s\/[a-z0-9-]+|karta\.html)(\?.*)?$/i.test(trimmed)) {
            return trimmed.slice(0, 300);
        }
        return '';
    }
    try {
        const params = new URLSearchParams(window.location.search || '');
        if (params.get('veza') === 'istekla') {
            $('#veza-istekla-alert').show();
        }
        const nextParam = sanitizeNextPath(params.get('next') || '');
        if (nextParam) {
            pendingNextPath = nextParam;
            sessionStorage.setItem('karta_pending_next', nextParam);
        } else {
            const storedNext = sanitizeNextPath(sessionStorage.getItem('karta_pending_next') || '');
            if (storedNext) pendingNextPath = storedNext;
        }
        if (params.get('veza') === 'istekla' && !params.get('next')) {
            if (window.history && window.history.replaceState) {
                window.history.replaceState({}, '', window.location.pathname);
            }
        }
    } catch (e) {}

    // Mobile PWA Info Modal & Install Prompt
    const $pwaOverlay = $('#pwa-info-overlay');
    const $pwaTriggerWrap = $('#pwa-trigger-wrap');
    const $pwaTriggerLabel = $('#pwa-trigger-label');
    const $pwaInstallWrap = $('#pwa-install-action-wrap');
    const $pwaInstallBtn = $('#pwa-install-now-btn');

    function syncPwaInstallUi() {
        if (!window.kartaPwa) return;
        if (window.kartaPwa.isStandalone()) {
            $pwaTriggerWrap.hide();
            $pwaInstallWrap.hide();
            return;
        }
        if (window.kartaPwa.canPromptInstall()) {
            $pwaInstallWrap.show();
        } else {
            $pwaInstallWrap.hide();
        }
    }

    function openPwaModal() {
        syncPwaInstallUi();
        $pwaOverlay.addClass('show');
    }
    function closePwaModal() {
        $pwaOverlay.removeClass('show');
    }

    $('#pwa-info-trigger').on('click', openPwaModal);
    $('#pwa-info-close, #pwa-info-close-btn').on('click', closePwaModal);
    $pwaInstallBtn.on('click', async function () {
        if (!window.kartaPwa) return;
        $pwaInstallBtn.prop('disabled', true);
        try {
            const result = await window.kartaPwa.promptInstall();
            if (result && result.outcome === 'accepted') {
                closePwaModal();
            }
        } finally {
            $pwaInstallBtn.prop('disabled', false);
            syncPwaInstallUi();
        }
    });

    window.addEventListener('karta:pwa-install-available', syncPwaInstallUi);
    window.addEventListener('karta:pwa-install-consumed', syncPwaInstallUi);
    window.addEventListener('karta:pwa-installed', function () {
        closePwaModal();
        syncPwaInstallUi();
    });
    syncPwaInstallUi();

    $pwaOverlay.on('click', function (e) {
        if (e.target === this) {
            closePwaModal();
        }
    });
    $(document).on('keydown', function (e) {
        if (e.key === 'Escape' && $pwaOverlay.hasClass('show')) {
            closePwaModal();
        }
    });

    // Cookie Consent
    if (!localStorage.getItem('cookieConsent')) {
        let consentHtml = `
        <div id="cookie-consent" style="position: fixed; bottom: 0; width: 100%; background: rgba(0,0,0,0.8); color: white; padding: 15px; text-align: center; z-index: 9999;">
            <p style="display: inline-block; margin: 0;">Ова страница користи колачиће за побољшање корисничког искуства. Да ли прихватате?</p>
            <button id="accept-cookies" class="btn btn-sm btn-warning ml-3">Прихватам</button>
        </div>
    `;
        $('body').append(consentHtml);

        $('#accept-cookies').click(function () {
            localStorage.setItem('cookieConsent', 'true');
            $('#cookie-consent').remove();
        });
    }

    // Password Visibility Toggle
    $('#togglePassword').click(function () {
        const passwordInput = $('#password');
        const type = passwordInput.attr('type') === 'password' ? 'text' : 'password';
        passwordInput.attr('type', type);

        // Toggle the eye icon
        $(this).toggleClass('bi-eye bi-eye-slash');
    });

    $("#logging").show();
    $("#passwordchange").hide();
    $("#passwordforgotten").hide();
    $("#newuser").hide();

    $("#logging0").click(function () {
        $("#logging").show();
        $("#passwordchange").hide();
        $("#passwordforgotten").hide();
        $("#newuser").hide();
    });
    $("#passwordchange0").click(function () {
        $("#logging").hide();
        $("#passwordchange").show();
        $("#passwordforgotten").hide();
        $("#newuser").hide();
    });
    $("#passwordforgotten0").click(function () {
        $("#logging").hide();
        $("#passwordchange").hide();
        $("#passwordforgotten").show();
        $("#newuser").hide();
    });
    $("#newuser0").click(function () {
        $("#logging").hide();
        $("#passwordchange").hide();
        $("#passwordforgotten").hide();
        $("#newuser").show();
    });

    // Login Form Submission
    // Login Form Submission
    $('#change-logging').submit(function (e) {
        e.preventDefault();
        const username = $('#username').val();
        const password = $('#password').val();
        const remember = $('#remember').is(':checked');

        // Validation first
        if (!username) {
            $('#username').css('border-color', 'red');
        } else {
            $('#username').css('border-color', '');
        }
        if (!password) {
            $('#password').css('border-color', 'red');
        } else {
            $('#password').css('border-color', '');
        }

        if (username && password) {
            // Helper function to submit login
            const submitLogin = (token) => {
                const _hp_check = $('#change-logging').find('input[name="_hp_check"]').val();
                const data = { username, password, remember, _hp_check };
                if (pendingNextPath) {
                    data.next = pendingNextPath;
                }
                if (token) {
                    data['g-recaptcha-response'] = token;
                }

                $.post('/api/login', data, function (response) {
                    if (response.success) {
                        try { sessionStorage.removeItem('karta_pending_next'); } catch (e) {}
                        window.location.href = response.redirect;
                    }
                }).fail(function (xhr) {
                    let errorMsg = 'погрешно корисничко име/е-пошта или лозинка';
                    if (xhr.responseJSON && xhr.responseJSON.error) {
                        errorMsg = xhr.responseJSON.error;
                    }
                    $('#loggingenter0').text(errorMsg).css('color', '#f5a615');
                    $('#username').css('border-color', 'red');
                    $('#password').css('border-color', 'red');
                });
            };

            // Execute reCAPTCHA with fallback
            if (typeof grecaptcha !== 'undefined') {
                grecaptcha.ready(function () {
                    grecaptcha.execute('6LfZgTwsAAAAAHh1E-UJF5VokZKu2Ujh68gVaxVR', { action: 'login' })
                        .then(function (token) {
                            submitLogin(token);
                        })
                        .catch(function (err) {
                            console.warn('reCAPTCHA execution failed (likely domain mismatch), proceeding without it:', err);
                            submitLogin(null);
                        });
                });
            } else {
                // If script didn't load at all
                console.warn('reCAPTCHA library not loaded, proceeding without it');
                submitLogin(null);
            }
        }
    });

    // Registration Form Submission
    $('#change-newuser').submit(function (e) {
        e.preventDefault();
        const email = $('#asign').val();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!email || !emailRegex.test(email)) {
            $('#asign').css('border-color', 'red');
            $('#newuserenter0').text('неисправна адреса е-поште').css('color', '#f5a615');
            return;
        } else {
            $('#asign').css('border-color', '');
            $('#newuserenter0').text('');
        }

        const _hp_check = $(this).find('input[name="_hp_check"]').val();
        $.post('/api/register', { email, _hp_check }, function (response) {
            if (response.success) {
                $('#newuserenter0').text('лозинка је послата на е-пошту').css('color', '#f5a615'); // Using orange
            }
        }).fail(function (xhr) {
            if (xhr.status === 409) {
                const errorMsg = xhr.responseJSON && xhr.responseJSON.error ? xhr.responseJSON.error : 'Адреса е-поште се већ користи';
                $('#newuserenter0').text(errorMsg).css('color', '#f5a615');
                $('#asign').css('border-color', 'red');
            } else {
                $('#newuserenter0').text('Грешка на серверу').css('color', '#f5a615');
            }
        });
    });

    // Forgot Password
    $('#change-forgotten').submit(function (e) {
        e.preventDefault();
        const email = $('#email2').val();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!email || !emailRegex.test(email)) {
            $('#email2').css('border-color', 'red');
            $('#passwordforgottenenter0').text('неисправна адреса е-поште').css('color', '#f5a615');
            return;
        }

        const _hp_check = $(this).find('input[name="_hp_check"]').val();
        $.post('/api/forgot-password', { email, _hp_check }, function (response) {
            console.log('Forgot password response:', response);
            if (response.success) {
                $('#passwordforgottenenter0').text('нова лозинка је прослијеђена на е-пошту').css('color', '#f5a615');
                $('#email2').css('border-color', '');
            }
        }).fail(function (xhr) {
            console.log('Forgot password error:', xhr.status, xhr.responseJSON);
            $('#passwordforgottenenter0').text('корисник није пронађен').css('color', '#f5a615');
            $('#email2').css('border-color', 'red');
        });
    });

    // --- Google Sign-In Integration (Custom Transparent Button) ---
    let googleTokenClient = null;

    function initGoogleSignIn() {
        if (typeof google !== 'undefined' && google.accounts && google.accounts.oauth2) {
            googleTokenClient = google.accounts.oauth2.initTokenClient({
                client_id: '757790338568-trsirv20rq325n3skevc3mj0immi2q16.apps.googleusercontent.com',
                scope: 'email profile openid',
                callback: function (tokenResponse) {
                    if (tokenResponse && tokenResponse.access_token) {
                        $('#loggingenter0').text('Пријављивање путем Google-а...').css('color', '#ffc107');

                        $.ajax({
                            url: '/api/auth/google',
                            type: 'POST',
                            contentType: 'application/json',
                            data: JSON.stringify({
                                access_token: tokenResponse.access_token,
                                next: pendingNextPath || undefined
                            }),
                            success: function (res) {
                                if (res.success) {
                                    try { sessionStorage.removeItem('karta_pending_next'); } catch (e) {}
                                    window.location.href = res.redirect || '/karta.html';
                                }
                            },
                            error: function (xhr) {
                                let errorMsg = 'Грешка приликом Google пријаве.';
                                if (xhr.responseJSON && xhr.responseJSON.error) {
                                    errorMsg = xhr.responseJSON.error;
                                }
                                $('#loggingenter0').text(errorMsg).css('color', '#f5a615');
                                $('#newuserenter0').text(errorMsg).css('color', '#f5a615');
                            }
                        });
                    } else if (tokenResponse && tokenResponse.error) {
                        console.warn('Google Auth popup closed or cancelled:', tokenResponse.error);
                    }
                }
            });
        } else {
            setTimeout(initGoogleSignIn, 150);
        }
    }

    initGoogleSignIn();

    $(document).on('click', '#custom-google-btn', function (e) {
        e.preventDefault();
        if (googleTokenClient) {
            googleTokenClient.requestAccessToken();
        } else {
            console.warn('Google client not initialized yet, retrying...');
            initGoogleSignIn();
        }
    });

});
