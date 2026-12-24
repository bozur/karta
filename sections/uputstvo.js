// Uputstvo (Instructions) section functionality

// Initialization function that can be called each time the section is loaded
function initUputstvoSection() {
    console.log('Uputstvo section initialized');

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

    $('#uputstvo_video_card')
        .off('click.uputstvoVideo keydown.uputstvoVideo')
        .on('click.uputstvoVideo keydown.uputstvoVideo', function (e) {
            if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            if (typeof window.openIntroVideoLightbox === 'function') {
                window.openIntroVideoLightbox();
            }
        });

    initUputstvoPwaInstall();
}

function refreshUputstvoPwaInstallUi() {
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

function initUputstvoPwaInstall() {
    refreshUputstvoPwaInstallUi();

    if (!window._uputstvoPwaListenersBound) {
        window._uputstvoPwaListenersBound = true;
        window.addEventListener('karta:pwa-install-available', refreshUputstvoPwaInstallUi);
        window.addEventListener('karta:pwa-install-consumed', refreshUputstvoPwaInstallUi);
        window.addEventListener('karta:pwa-installed', refreshUputstvoPwaInstallUi);
    }

    $('#btn_uputstvo_install_pwa').off('click.uputstvoPwa').on('click.uputstvoPwa', async function () {
        if (!window.kartaPwa) return;
        var $btn = $(this);
        $btn.prop('disabled', true);
        try {
            await window.kartaPwa.promptInstall();
        } finally {
            $btn.prop('disabled', false);
            refreshUputstvoPwaInstallUi();
        }
    });
}

// This code is executed when uputstvo section is loaded for the first time
$(document).ready(function () {
    initUputstvoSection();
});
