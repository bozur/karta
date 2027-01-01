// Pomoć (combined Kontakt + Uputstvo) section functionality

function formatirajVremePorukePomoc(isoString) {
    if (!isoString) return '';
    var d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    var dan = String(d.getDate()).padStart(2, '0');
    var mesec = String(d.getMonth() + 1).padStart(2, '0');
    var godina = d.getFullYear();
    var sati = String(d.getHours()).padStart(2, '0');
    var minuti = String(d.getMinutes()).padStart(2, '0');
    return dan + '.' + mesec + '.' + godina + '. ' + sati + ':' + minuti;
}

function prikaziPoslatePorukePomoc(poruke, ukupno) {
    var listaEl = $('#kontakt-poslate-lista');
    var ukupnoEl = $('#kontakt-poslate-ukupno');
    if (!listaEl.length) return;

    if (typeof ukupno === 'number' && ukupno > 0) {
        ukupnoEl.text('укупно: ' + ukupno);
    } else {
        ukupnoEl.text('');
    }

    listaEl.empty();

    if (!Array.isArray(poruke) || poruke.length === 0) {
        listaEl.append($('<div class="text-muted small">').text('Још увек нема послатих порука.'));
        return;
    }

    poruke.forEach(function (poruka) {
        var stavka = $('<div class="kontakt-poruka-stavka">');
        var vrh = $('<div class="kontakt-poruka-vrh">');
        var idNaslov = $('<div class="kontakt-poruka-id-naslov">');

        idNaslov.append($('<span class="kontakt-poruka-id">').text('#' + poruka.id));
        idNaslov.append($('<span class="kontakt-poruka-naslov">').text(poruka.naslov || ''));

        vrh.append(idNaslov);
        vrh.append($('<span class="kontakt-poruka-vreme">').text(formatirajVremePorukePomoc(poruka.poslato_u)));

        var isecak = $('<div class="kontakt-poruka-isecak">').text(poruka.isecak || '');

        stavka.append(vrh);
        stavka.append(isecak);
        listaEl.append(stavka);
    });
}

function ucitajPoslatePorukePomoc() {
    var listaEl = $('#kontakt-poslate-lista');
    if (!listaEl.length) return;

    $.ajax({
        url: '/api/kontakt/poruke?limit=10',
        method: 'GET',
        cache: false,
        success: function (response) {
            prikaziPoslatePorukePomoc(response.poruke || [], response.ukupno);
        },
        error: function () {
            listaEl.empty().append(
                $('<div class="text-muted small">').text('Није могуће учитати листу порука.')
            );
        }
    });
}

function refreshPomocPwaInstallUi() {
    var $panel = $('#uputstvo_pwa_install_panel');
    if (!$panel.length || !window.kartaPwa) return;

    if (window.kartaPwa.isStandalone()) {
        $panel.hide();
        return;
    }

    var $desc = $('#uputstvo_pwa_desc');
    var $btnWrap = $('#uputstvo_pwa_btn_wrap');
    var isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '') || window.kartaPwa.isIos();

    $panel.show();

    if (!isMobileUa) {
        $desc.html('За инсталацију мобилне апликације отворите <strong>карта.срб</strong> на телефону, или се одјавите и на почетној страни кликните на <strong>„Мобилна апликација“</strong> за детаљно упутство.');
        $btnWrap.hide();
    } else if (window.kartaPwa.canPromptInstall()) {
        $desc.html('Додајте <strong>Карта.СРБ</strong> на почетни екран телефона за бржи приступ преко цијелог екрана.');
        $btnWrap.show();
    } else if (window.kartaPwa.isIos()) {
        $desc.html('На iPhone/iPad уређају отворите сајт у <strong>Safari</strong> прегледачу, додирните <strong>Подијели (Share)</strong> и изаберите <strong>„Додај на почетни екран“</strong>.');
        $btnWrap.hide();
    } else {
        $desc.html('Додајте <strong>Карта.СРБ</strong> на почетни екран путем менија прегледача (<strong>⋮</strong> &rarr; <em>Инсталирај апликацију</em> / <em>Додај на почетни екран</em>), или се одјавите и на почетној страни кликните на <strong>„Мобилна апликација“</strong>.');
        $btnWrap.hide();
    }
}

function initPomocSection() {
    console.log('Pomoć section initialized');

    // 1. Intro Video card
    var cfg = window.INTRO_VIDEO_CONFIG || { ready: false };
    var media = typeof window.getIntroVideoMedia === 'function'
        ? window.getIntroVideoMedia()
        : { previewSrc: '' };

    var $preview = $('#uputstvo_video_poster_video');
    if (cfg.ready && media.previewSrc) {
        if ($preview.attr('src') !== media.previewSrc) {
            $preview.attr('src', media.previewSrc);
        }
        $preview.show();
        $('#uputstvo_video_title').text('Покрени видео водич');
        $('#uputstvo_video_subtitle').text('Кликните за приказ преко цијелог екрана');
    } else {
        $preview.hide();
        $('#uputstvo_video_title').text('Уводни видео — ускоро');
        $('#uputstvo_video_subtitle').text('Брзи преглед основних могућности на Карта.СРБ');
    }

    // Show video expanded only if user hasn't seen intro video yet; otherwise keep it collapsed so Kontakt is immediately visible
    if (!window.currentUserIntroSeen) {
        $('#uputstvo_video_sadrzaj').addClass('show');
        $('#pomoc_kontakt_sadrzaj').removeClass('show');
    } else {
        $('#uputstvo_video_sadrzaj').removeClass('show');
        $('#pomoc_kontakt_sadrzaj').addClass('show');
    }

    $('#uputstvo_video_card')
        .off('click.pomocVideo keydown.pomocVideo')
        .on('click.pomocVideo keydown.pomocVideo', function (e) {
            if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            if (typeof window.markIntroVideoSeen === 'function') {
                window.markIntroVideoSeen();
            }
            if (typeof window.openIntroVideoLightbox === 'function') {
                window.openIntroVideoLightbox();
            }
        });

    // 2. PWA Install panel
    refreshPomocPwaInstallUi();
    if (!window._pomocPwaListenersBound) {
        window._pomocPwaListenersBound = true;
        window.addEventListener('karta:pwa-install-available', refreshPomocPwaInstallUi);
        window.addEventListener('karta:pwa-install-consumed', refreshPomocPwaInstallUi);
        window.addEventListener('karta:pwa-installed', refreshPomocPwaInstallUi);
    }

    $('#btn_uputstvo_install_pwa').off('click.pomocPwa').on('click.pomocPwa', async function () {
        if (!window.kartaPwa) return;
        var $btn = $(this);
        $btn.prop('disabled', true);
        try {
            await window.kartaPwa.promptInstall();
        } finally {
            $btn.prop('disabled', false);
            refreshPomocPwaInstallUi();
        }
    });

    // 3. Kontakt form & recent messages
    $('#kontakt_izbor').off('change.pomocKontakt').on('change.pomocKontakt', function () {
        $('#kontakt_opis > div').hide();
        $('#kontakt_p' + this.value).show();
    });

    $('#kontakt-form').off('submit.pomocKontakt').on('submit.pomocKontakt', function (e) {
        e.preventDefault();

        var subjectVal = $('#kontakt_izbor').val();
        var subjectText = $('#kontakt_izbor option:selected').text();
        var message = $('#kontakt_poruka').val();
        var statusDiv = $('#kontakt-status');

        if (subjectVal === '0') {
            statusDiv.text('Молимо изаберите наслов поруке.').css('color', 'red').show();
            return;
        }

        var submitBtn = $(this).find('button[type="submit"]');
        submitBtn.prop('disabled', true).text('слање...');

        $.ajax({
            url: '/api/kontakt',
            method: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({
                subject: subjectText,
                message: message
            }),
            success: function (response) {
                var porukaBroj = response && response.poruka && response.poruka.id
                    ? ' (#' + response.poruka.id + ')'
                    : '';
                statusDiv.text('Порука је успјешно послата' + porukaBroj + '!').css('color', 'green').show();
                setTimeout(function () {
                    statusDiv.fadeOut();
                }, 5000);
                $('#kontakt-form')[0].reset();
                $('#kontakt_opis > div').hide();
                submitBtn.prop('disabled', false).text('пошаљи');
                ucitajPoslatePorukePomoc();
            },
            error: function (xhr) {
                var errorMsg = xhr.responseJSON ? xhr.responseJSON.error : 'Грешка при слању поруке.';
                statusDiv.text(errorMsg).css('color', 'red').show();
                submitBtn.prop('disabled', false).text('пошаљи');
            }
        });
    });

    // Load sent messages immediately since Kontakt is open by default at the bottom
    ucitajPoslatePorukePomoc();
    $('#pomoc_kontakt_sadrzaj')
        .off('show.bs.collapse.pomocKontakt')
        .on('show.bs.collapse.pomocKontakt', function () {
            ucitajPoslatePorukePomoc();
        });
}

window.initPomocSection = initPomocSection;
