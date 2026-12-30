// Podrska (Support) section functionality

var PODRSKA_CONFIG = {
    // Подаци за НБС IPS QR код и уплатницу (име примаоца се декодира тек при приказу/плаћању)
    primalacKod: [1041, 1086, 1078, 1091, 1088, 32, 1042, 1091, 1112, 1080, 1095, 1080, 1115],
    primalacLatinicaKod: [66, 111, 122, 117, 114, 32, 86, 117, 106, 105, 99, 105, 99],
    racunPrikaz: '265-0000007648006-78',           // Динарски текући рачун (18 цифара за IPS се аутоматски генерише)
    sifraPlacanja: '289',
    svrhaPrikaz: 'подршка за развој карта.срб',    // Приказ на екрану
    svrhaLatinica: 'podrska za razvoj karta.srb',  // За копирање и IPS QR код (латиница без квачица)

    // Подаци за уплате из иностранства
    inostranstvo: {
        kofiUrl: 'https://ko-fi.com/kartasrb',
        iban: 'RS35265050000013318032',
        swift: 'RZBSRSBG',
        banka: 'Raiffeisen banka a.d. Beograd',
        svrha: 'podrska za razvoj karta.srb'
    }
};

function dobijPrimaocaPrikaz() {
    return String.fromCharCode.apply(null, PODRSKA_CONFIG.primalacKod);
}

function dobijPrimaocaLatinica() {
    return String.fromCharCode.apply(null, PODRSKA_CONFIG.primalacLatinicaKod);
}

var podrskaTrenutniQrDataUrl = '';
var podrskaKorisnikOznaka = '';

function transliterateZaIps(tekst) {
    var mapa = {
        'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Д': 'D', 'Ђ': 'Dj', 'Е': 'E', 'Ж': 'Z', 'З': 'Z', 'И': 'I',
        'Ј': 'J', 'К': 'K', 'Л': 'L', 'Љ': 'Lj', 'М': 'M', 'Н': 'N', 'Њ': 'Nj', 'О': 'O', 'П': 'P', 'Р': 'R',
        'С': 'S', 'Т': 'T', 'Ћ': 'C', 'У': 'U', 'Ф': 'F', 'Х': 'H', 'Ц': 'C', 'Ч': 'C', 'Џ': 'Dz', 'Ш': 'S',
        'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'ђ': 'dj', 'е': 'e', 'ж': 'z', 'з': 'z', 'и': 'i',
        'ј': 'j', 'к': 'k', 'л': 'l', 'љ': 'lj', 'м': 'm', 'н': 'n', 'њ': 'nj', 'о': 'o', 'п': 'p', 'р': 'r',
        'с': 's', 'т': 't', 'ћ': 'c', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'c', 'џ': 'dz', 'ш': 's',
        'Č': 'C', 'č': 'c', 'Ć': 'C', 'ć': 'c', 'Ž': 'Z', 'ž': 'z', 'Š': 'S', 'š': 's', 'Đ': 'Dj', 'đ': 'dj'
    };
    var out = '';
    var str = String(tekst || '');
    for (var i = 0; i < str.length; i++) {
        var ch = str.charAt(i);
        out += (mapa[ch] !== undefined) ? mapa[ch] : ch;
    }
    return out.replace(/[^A-Za-z0-9 ._\-#]/g, '').replace(/\s+/g, ' ').trim();
}

function dobijAktivnuSvrhuPrikaz() {
    if (podrskaKorisnikOznaka) {
        return 'подршка карта.срб - ' + podrskaKorisnikOznaka;
    }
    return PODRSKA_CONFIG.svrhaPrikaz;
}

function dobijAktivnuSvrhuLatinica() {
    if (podrskaKorisnikOznaka) {
        var asciiOznaka = transliterateZaIps(podrskaKorisnikOznaka);
        if (asciiOznaka) {
            var prefix = 'podrska karta.srb ';
            var maxLen = 35 - prefix.length; // 17 chars for "name #ID"
            if (asciiOznaka.length > maxLen) {
                var hashIdx = asciiOznaka.lastIndexOf(' #');
                if (hashIdx > 0) {
                    var idPart = asciiOznaka.slice(hashIdx); // e.g. " #123"
                    var namePart = asciiOznaka.slice(0, Math.max(1, maxLen - idPart.length)).trim();
                    asciiOznaka = namePart + idPart;
                } else {
                    asciiOznaka = asciiOznaka.slice(0, maxLen).trim();
                }
            }
            return (prefix + asciiOznaka).slice(0, 35);
        }
    }
    return PODRSKA_CONFIG.svrhaLatinica || PODRSKA_CONFIG.svrhaPrikaz;
}

function isMobileDevice() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
        window.innerWidth <= 768;
}

function formatirajIpsRacun(racun) {
    var delovi = String(racun || '').trim().split('-');
    if (delovi.length === 3) {
        var banka = delovi[0].replace(/\D/g, '').padStart(3, '0');
        var sredina = delovi[1].replace(/\D/g, '').padStart(13, '0');
        var kontrola = delovi[2].replace(/\D/g, '').padStart(2, '0');
        return banka + sredina + kontrola;
    }
    return String(racun || '').replace(/\D/g, '').padStart(18, '0');
}

function kreirajIpsQrString(iznosRsd) {
    var delovi = [
        'K:PR',
        'V:01',
        'C:1',
        'R:' + formatirajIpsRacun(PODRSKA_CONFIG.racunPrikaz),
        'N:' + dobijPrimaocaLatinica()
    ];

    var num = parseFloat(iznosRsd);
    if (!isNaN(num) && num > 0) {
        var formatiranIznos = num.toFixed(2).replace('.', ',');
        delovi.push('I:RSD' + formatiranIznos);
    }

    delovi.push('SF:' + PODRSKA_CONFIG.sifraPlacanja);
    delovi.push('S:' + dobijAktivnuSvrhuLatinica());

    return delovi.join('|');
}

function generisiIpsQr(iznosRsd) {
    var kontejner = document.getElementById('podrska_qr_kontejner');
    if (!kontejner) return;

    var num = parseFloat(iznosRsd);
    var imaIznos = !isNaN(num) && num > 0;
    // За замућени преглед користимо неутралан примерак (без личних података) док корисник не унесе износ
    var ipsTekst = imaIznos
        ? kreirajIpsQrString(num)
        : 'K:PR|V:01|C:1|R:000000000000000000|N:karta.srb|I:RSD1000,00|SF:289|S:podrska';

    if (typeof window.qrcode !== 'function') {
        kontejner.innerHTML = '<div style="font-size: 0.8rem; color: #666; padding: 12px;">QR библиотека се учитава...</div>';
        return;
    }

    try {
        if (window.qrcode.stringToBytesFuncs && window.qrcode.stringToBytesFuncs['UTF-8']) {
            window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
        }
        var qr = window.qrcode(0, 'M');
        qr.addData(ipsTekst, 'Byte');
        qr.make();

        var dataUrl = qr.createDataURL(6, 4);

        if (imaIznos) {
            podrskaTrenutniQrDataUrl = dataUrl;
            kontejner.classList.remove('zamucen');
            kontejner.innerHTML = '<img src="' + dataUrl + '" alt="НБС IPS QR код за уплату">';
        } else {
            podrskaTrenutniQrDataUrl = '';
            kontejner.classList.add('zamucen');
            kontejner.innerHTML =
                '<img src="' + dataUrl + '" alt="Унесите износ за QR код">' +
                '<div class="podrska-qr-poruka" id="podrska_qr_poruka_overlay">Унесите износ да бисте приказали QR код</div>';
            var overlay = document.getElementById('podrska_qr_poruka_overlay');
            if (overlay) {
                overlay.onclick = function () {
                    var inp = document.getElementById('podrska_iznos_input');
                    if (inp) inp.focus();
                };
            }
        }
    } catch (err) {
        console.error('Грешка при генерисању QR кода:', err);
        kontejner.innerHTML = '<div style="font-size: 0.8rem; color: #dc3545; padding: 10px;">Није могуће генерисати QR код.</div>';
    }
}

function kopirajUTekst(tekst, dugme) {
    var potvrdi = function () {
        if (!dugme) return;
        var originalHtml = dugme.innerHTML;
        dugme.innerHTML = '<i class="bi bi-check2"></i> Копирано';
        dugme.classList.remove('btn-outline-secondary');
        dugme.classList.add('btn-success');
        setTimeout(function () {
            dugme.innerHTML = originalHtml;
            dugme.classList.remove('btn-success');
            dugme.classList.add('btn-outline-secondary');
        }, 1600);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(tekst).then(potvrdi).catch(function () {
            fallbackKopiranje(tekst, potvrdi);
        });
    } else {
        fallbackKopiranje(tekst, potvrdi);
    }
}

function fallbackKopiranje(tekst, callback) {
    var textarea = document.createElement('textarea');
    textarea.value = tekst;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
        document.execCommand('copy');
        if (callback) callback();
    } catch (err) {
        console.error('Копирање није успело:', err);
    }
    document.body.removeChild(textarea);
}

function popuniDomacePodatke() {
    var primalacEl = document.getElementById('podrska_primalac_tekst');
    var racunEl = document.getElementById('podrska_racun_tekst');
    var sifraEl = document.getElementById('podrska_sifra_tekst');
    var svrhaEl = document.getElementById('podrska_svrha_tekst');

    if (primalacEl) primalacEl.textContent = dobijPrimaocaPrikaz();
    if (racunEl) racunEl.textContent = PODRSKA_CONFIG.racunPrikaz;
    if (sifraEl) sifraEl.textContent = PODRSKA_CONFIG.sifraPlacanja;
    if (svrhaEl) svrhaEl.textContent = dobijAktivnuSvrhuPrikaz();
}

function pripremiPlacanje() {
    var desktopDiv = document.getElementById('podrska_desktop_qr');
    var mobileDiv = document.getElementById('podrska_mobile_placanje');
    var mobileDetalji = document.getElementById('podrska_mobile_detalji');
    var mobileDetaljiBtn = document.getElementById('podrska_mobile_prikazi_detalje_btn');

    if (desktopDiv && mobileDiv) {
        if (isMobileDevice()) {
            desktopDiv.style.display = 'none';
            mobileDiv.style.display = 'block';
        } else {
            desktopDiv.style.display = 'flex';
            mobileDiv.style.display = 'none';
        }
    }

    if (mobileDetaljiBtn && mobileDetalji) {
        mobileDetaljiBtn.onclick = function () {
            var jeOtvoren = mobileDetalji.style.display !== 'none';
            if (!jeOtvoren) {
                popuniDomacePodatke();
            }
            mobileDetalji.style.display = jeOtvoren ? 'none' : 'block';
            mobileDetaljiBtn.textContent = jeOtvoren
                ? 'Прикажи податке за ручну уплату'
                : 'Сакриј податке за ручну уплату';
        };
    }

    generisiIpsQr('');

    var iznosInput = document.getElementById('podrska_iznos_input');
    var mobileIznosInput = document.getElementById('podrska_mobile_iznos_input');
    var mobileQrUpozorenje = document.getElementById('podrska_mobile_qr_upozorenje');
    var cipovi = document.querySelectorAll('.podrska-iznos-cip');

    function osveziAktivniCip(vrednost) {
        for (var i = 0; i < cipovi.length; i++) {
            if (cipovi[i].getAttribute('data-iznos') === String(vrednost).trim()) {
                cipovi[i].classList.add('aktivan');
            } else {
                cipovi[i].classList.remove('aktivan');
            }
        }
    }

    function postaviIznos(vrednost, izvor) {
        if (iznosInput && izvor !== iznosInput) iznosInput.value = vrednost;
        if (mobileIznosInput && izvor !== mobileIznosInput) mobileIznosInput.value = vrednost;
        if (mobileQrUpozorenje) mobileQrUpozorenje.style.display = 'none';
        osveziAktivniCip(vrednost);
        generisiIpsQr(vrednost);
    }

    if (iznosInput) {
        iznosInput.oninput = function () {
            postaviIznos(this.value, iznosInput);
        };
    }

    if (mobileIznosInput) {
        mobileIznosInput.oninput = function () {
            postaviIznos(this.value, mobileIznosInput);
        };
    }

    for (var c = 0; c < cipovi.length; c++) {
        cipovi[c].onclick = function () {
            postaviIznos(this.getAttribute('data-iznos'), null);
        };
    }

    var prikaziPodatkeBtn = document.getElementById('podrska_prikazi_podatke_btn');
    if (prikaziPodatkeBtn) {
        prikaziPodatkeBtn.onclick = function () {
            popuniDomacePodatke();
            if (desktopDiv && mobileDiv) {
                desktopDiv.style.display = 'none';
                mobileDiv.style.display = 'block';
            }
            if (mobileDetalji) {
                mobileDetalji.style.display = 'block';
            }
            if (mobileDetaljiBtn) {
                mobileDetaljiBtn.textContent = 'Сакриј податке за ручну уплату';
            }
        };
    }

    var prikaziQrBtn = document.getElementById('podrska_prikazi_qr_btn');
    if (prikaziQrBtn) {
        prikaziQrBtn.onclick = function () {
            if (desktopDiv && mobileDiv) {
                mobileDiv.style.display = 'none';
                desktopDiv.style.display = 'flex';
            }
        };
    }

    var kopirajPrimalacBtn = document.getElementById('podrska_kopiraj_primalac');
    if (kopirajPrimalacBtn) {
        kopirajPrimalacBtn.onclick = function () {
            kopirajUTekst(dobijPrimaocaLatinica(), kopirajPrimalacBtn);
        };
    }

    var kopirajRacunBtn = document.getElementById('podrska_kopiraj_racun');
    if (kopirajRacunBtn) {
        kopirajRacunBtn.onclick = function () {
            kopirajUTekst(PODRSKA_CONFIG.racunPrikaz, kopirajRacunBtn);
        };
    }

    var kopirajSvrhuBtn = document.getElementById('podrska_kopiraj_svrhu');
    if (kopirajSvrhuBtn) {
        kopirajSvrhuBtn.onclick = function () {
            kopirajUTekst(dobijAktivnuSvrhuLatinica(), kopirajSvrhuBtn);
        };
    }

    var preuzmiQrBtn = document.getElementById('podrska_preuzmi_qr_btn');
    if (preuzmiQrBtn) {
        preuzmiQrBtn.onclick = function () {
            var trenutniIznos = (mobileIznosInput && mobileIznosInput.value) || (iznosInput && iznosInput.value) || '';
            var num = parseFloat(trenutniIznos);
            if (isNaN(num) || num <= 0) {
                if (mobileQrUpozorenje) mobileQrUpozorenje.style.display = 'block';
                if (mobileIznosInput) mobileIznosInput.focus();
                return;
            }
            if (!podrskaTrenutniQrDataUrl) {
                generisiIpsQr(num);
            }
            if (!podrskaTrenutniQrDataUrl) return;

            var link = document.createElement('a');
            link.href = podrskaTrenutniQrDataUrl;
            link.download = 'ips-qr-podrska-' + Math.round(num) + 'rsd.png';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        };
    }

    pripremiTaboveIInostranstvo();
}

function pripremiTaboveIInostranstvo() {
    var tabSrbija = document.getElementById('podrska_tab_srbija');
    var tabIno = document.getElementById('podrska_tab_inostranstvo');
    var sadrzajSrbija = document.getElementById('podrska_sadrzaj_srbija');
    var sadrzajIno = document.getElementById('podrska_sadrzaj_inostranstvo');

    if (tabSrbija && tabIno && sadrzajSrbija && sadrzajIno) {
        tabSrbija.onclick = function () {
            tabSrbija.classList.add('aktivan');
            tabSrbija.setAttribute('aria-selected', 'true');
            tabIno.classList.remove('aktivan');
            tabIno.setAttribute('aria-selected', 'false');
            sadrzajSrbija.style.display = 'block';
            sadrzajIno.style.display = 'none';
        };

        tabIno.onclick = function () {
            tabIno.classList.add('aktivan');
            tabIno.setAttribute('aria-selected', 'true');
            tabSrbija.classList.remove('aktivan');
            tabSrbija.setAttribute('aria-selected', 'false');
            sadrzajIno.style.display = 'block';
            sadrzajSrbija.style.display = 'none';
        };
    }

    var ino = PODRSKA_CONFIG.inostranstvo || {};

    var kofiBlok = document.getElementById('podrska_kofi_blok');
    var kofiLink = document.getElementById('podrska_kofi_link');
    if (kofiBlok && kofiLink) {
        if (ino.kofiUrl && ino.kofiUrl.trim() !== '') {
            kofiLink.href = ino.kofiUrl.trim();
            kofiBlok.style.display = 'block';
        } else {
            kofiBlok.style.display = 'none';
        }
    }

    function popuniInoPodatke() {
        var inoPrimalac = document.getElementById('podrska_ino_primalac');
        var inoIban = document.getElementById('podrska_ino_iban');
        var inoSwift = document.getElementById('podrska_ino_swift');
        var inoBanka = document.getElementById('podrska_ino_banka');
        var inoBankaRed = document.getElementById('podrska_ino_banka_red');
        var inoSvrha = document.getElementById('podrska_ino_svrha');

        if (inoPrimalac) inoPrimalac.textContent = dobijPrimaocaLatinica();
        if (inoIban) inoIban.textContent = ino.iban || '';
        if (inoSwift) inoSwift.textContent = ino.swift || '';
        if (inoSvrha) inoSvrha.textContent = ino.svrha || '';

        if (inoBanka && inoBankaRed) {
            if (ino.banka && ino.banka.trim() !== '') {
                inoBanka.textContent = ino.banka;
                inoBankaRed.style.display = 'flex';
            } else {
                inoBankaRed.style.display = 'none';
            }
        }
    }

    var prikaziSwiftBtn = document.getElementById('podrska_prikazi_swift_btn');
    var swiftBlok = document.getElementById('podrska_ino_swift_blok');
    if (prikaziSwiftBtn && swiftBlok) {
        prikaziSwiftBtn.onclick = function () {
            var jeOtvoren = swiftBlok.style.display !== 'none';
            if (!jeOtvoren) {
                popuniInoPodatke();
            }
            swiftBlok.style.display = jeOtvoren ? 'none' : 'block';
            prikaziSwiftBtn.textContent = jeOtvoren
                ? 'Непосредан банковни трансфер (IBAN / SWIFT) — преко 400 €'
                : 'Сакриј податке за банковни трансфер (IBAN / SWIFT)';
        };
    }

    var btnInoPrimalac = document.getElementById('podrska_kopiraj_ino_primalac');
    if (btnInoPrimalac) {
        btnInoPrimalac.onclick = function () {
            kopirajUTekst(dobijPrimaocaLatinica(), btnInoPrimalac);
        };
    }

    var btnIban = document.getElementById('podrska_kopiraj_iban');
    if (btnIban) {
        btnIban.onclick = function () {
            kopirajUTekst((ino.iban || '').replace(/\s+/g, ''), btnIban);
        };
    }

    var btnSwift = document.getElementById('podrska_kopiraj_swift');
    if (btnSwift) {
        btnSwift.onclick = function () {
            kopirajUTekst((ino.swift || '').trim(), btnSwift);
        };
    }

    var btnInoSvrha = document.getElementById('podrska_kopiraj_ino_svrhu');
    if (btnInoSvrha) {
        btnInoSvrha.onclick = function () {
            kopirajUTekst(dobijAktivnuSvrhuLatinica(), btnInoSvrha);
        };
    }
}

function primeniPersonalizacijuUplate(oznaka) {
    podrskaKorisnikOznaka = oznaka || '';
    var svrhaEl = document.getElementById('podrska_svrha_tekst');
    if (svrhaEl) svrhaEl.textContent = dobijAktivnuSvrhuPrikaz();

    var inoSvrha = document.getElementById('podrska_ino_svrha');
    if (inoSvrha) inoSvrha.textContent = dobijAktivnuSvrhuLatinica();

    var autoNapomena = document.getElementById('podrska_svrha_auto_napomena');
    if (autoNapomena) {
        if (podrskaKorisnikOznaka) {
            autoNapomena.innerHTML =
                'У сврху уплате и IPS QR код аутоматски је уписано ваше име: <strong>' +
                $('<div>').text(podrskaKorisnikOznaka).html() +
                '</strong> (ради откључавања аватара).';
            autoNapomena.style.display = 'block';
        } else {
            autoNapomena.innerHTML =
                'Ако желите да вам након уплате откључамо посебну колекцију аватара, пријавите се пре уплате или у сврху уплате додајте своје корисничко име.';
            autoNapomena.style.display = 'block';
        }
    }

    var kofiNapomena = document.getElementById('podrska_kofi_user_napomena');
    if (kofiNapomena) {
        if (podrskaKorisnikOznaka) {
            kofiNapomena.innerHTML =
                'У пољу за поруку на Ko-fi наведите своје корисничко име: <strong>' +
                $('<div>').text(podrskaKorisnikOznaka).html() +
                '</strong> да бисмо вам откључали аватаре.';
            kofiNapomena.style.display = 'block';
        } else {
            kofiNapomena.style.display = 'none';
        }
    }

    // Regenerate IPS QR with updated purpose
    var inp = document.getElementById('podrska_iznos_input');
    var mobInp = document.getElementById('podrska_mobile_iznos_input');
    var trenutniIznos = (inp && inp.value) || (mobInp && mobInp.value) || '';
    generisiIpsQr(trenutniIznos);
}

function osveziPersonalizacijuUplate() {
    var formatOznaka = function (u) {
        if (!u) return '';
        var name = String(u.username || '').trim();
        var idPart = u.id ? ('#' + u.id) : '';
        if (name && idPart) return name + ' ' + idPart;
        return name || idPart;
    };

    if (window.korisnikUserData && window.korisnikUserData.user) {
        primeniPersonalizacijuUplate(formatOznaka(window.korisnikUserData.user));
        return;
    }
    fetch('/api/user-info')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
            if (data && data.user) {
                primeniPersonalizacijuUplate(formatOznaka(data.user));
            } else {
                primeniPersonalizacijuUplate('');
            }
        })
        .catch(function () {
            primeniPersonalizacijuUplate('');
        });
}

function initPodrskaSection() {
    console.log('Podrska section initialized');
    pripremiPlacanje();
    osveziPersonalizacijuUplate();
    pripremiDrustveneMreze();

    var avatariLink = document.getElementById('podrska_otvori_avatare_link');
    if (avatariLink) {
        avatariLink.onclick = function () {
            window.scrollToAvatarsOnOpen = true;
            $('.nav-item.izbor[title2="korisnik"]').trigger('click');
        };
    }

    var saradniciLink = document.getElementById('podrska_otvori_saradnike_link');
    if (saradniciLink) {
        saradniciLink.onclick = function () {
            window.openOpsteSectionTarget = 'opste_izbor_sadrzaj';
            $('.nav-item.izbor[title2="opste"]').trigger('click');
        };
    }

    var izborPodrskeLink = document.getElementById('podrska_otvori_izbor_podrske_link');
    if (izborPodrskeLink) {
        izborPodrskeLink.onclick = function () {
            window.openOpsteSectionTarget = 'opste_podrska_sadrzaj';
            $('.nav-item.izbor[title2="opste"]').trigger('click');
        };
    }
}

// ============================================
// Друштвене мреже — генерисање слика и видеа карте
// ============================================

function dohvatiNazivAktivneTeme() {
    if (window.lastSelectedTeme && window.lastSelectedTeme !== '0' &&
        window.temeMetadata && window.temeMetadata[window.lastSelectedTeme]) {
        return window.temeMetadata[window.lastSelectedTeme].naziv || '';
    }
    return '';
}

function postaviMrezeStatus(poruka, jeGreska) {
    var el = document.getElementById('podrska_mreze_status');
    if (!el) return;
    el.style.color = jeGreska ? '#dc3545' : '#28a745';
    el.textContent = poruka || '';
    el.style.display = poruka ? 'block' : 'none';
}

function ucitajSvgKaoSliku(svgEl) {
    return new Promise(function (resolve) {
        try {
            // Clone SVG and strip Leaflet's CSS transform (translate3d) because
            // snimiKartuKaoCanvas already positions the image using getBoundingClientRect().
            // Keeping style="transform: translate3d(...)" inside the serialized SVG causes
            // a double offset whenever the map has been panned/centered.
            var clone = svgEl.cloneNode(true);
            clone.style.transform = '';
            clone.style.webkitTransform = '';
            clone.style.left = '';
            clone.style.top = '';
            clone.style.position = '';

            var rect = svgEl.getBoundingClientRect();
            if (!clone.getAttribute('width') && rect.width > 0) {
                clone.setAttribute('width', String(Math.round(rect.width)));
            }
            if (!clone.getAttribute('height') && rect.height > 0) {
                clone.setAttribute('height', String(Math.round(rect.height)));
            }

            var serializer = new XMLSerializer();
            var svgStr = serializer.serializeToString(clone);
            if (svgStr.indexOf('xmlns=') === -1) {
                svgStr = svgStr.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
            }
            var img = new Image();
            img.onload = function () { resolve(img); };
            img.onerror = function () { resolve(null); };
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
        } catch (e) {
            resolve(null);
        }
    });
}

function nacrtajZaobljeniPravougaonik(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
}

function prelomiTekst(ctx, tekst, maksSirina, maksLinija) {
    var linije = [];
    var paragrafi = String(tekst || '').split(/\r?\n/);
    for (var p = 0; p < paragrafi.length; p++) {
        var reci = paragrafi[p].trim().split(/\s+/);
        if (reci.length === 1 && reci[0] === '') continue;
        var trenutna = '';
        for (var i = 0; i < reci.length; i++) {
            var test = trenutna ? trenutna + ' ' + reci[i] : reci[i];
            if (ctx.measureText(test).width > maksSirina && trenutna) {
                linije.push(trenutna);
                trenutna = reci[i];
                if (maksLinija && linije.length >= maksLinija) {
                    linije[maksLinija - 1] = linije[maksLinija - 1].replace(/\s*\S*$/, '') + '…';
                    return linije;
                }
            } else {
                trenutna = test;
            }
        }
        if (trenutna) {
            linije.push(trenutna);
            if (maksLinija && linije.length >= maksLinija) {
                if (p < paragrafi.length - 1) {
                    linije[maksLinija - 1] = linije[maksLinija - 1] + '…';
                }
                return linije;
            }
        }
    }
    return linije;
}

function nacrtajLeafletPopup(ctx, popupEl, mapRect) {
    var wrapper = popupEl.querySelector('.leaflet-popup-content-wrapper');
    var content = popupEl.querySelector('.leaflet-popup-content');
    if (!wrapper || !content) return null;

    var wr = wrapper.getBoundingClientRect();
    if (wr.width <= 0 || wr.height <= 0) return null;

    var x = wr.left - mapRect.left;
    var y = wr.top - mapRect.top;
    var w = wr.width;
    var h = wr.height;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;

    // Бели заобљени балончић
    nacrtajZaobljeniPravougaonik(ctx, x, y, w, h, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Стрелица на дну балончића
    var tipX = x + w / 2;
    var tipY = y + h;
    ctx.beginPath();
    ctx.moveTo(tipX - 8, tipY - 1);
    ctx.lineTo(tipX + 8, tipY - 1);
    ctx.lineTo(tipX, tipY + 10);
    ctx.closePath();
    ctx.fill();

    // Танки оквир без сенке
    ctx.shadowColor = 'transparent';
    nacrtajZaobljeniPravougaonik(ctx, x, y, w, h, 8);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Текст унутар балончића
    var rawText = (content.innerText || content.textContent || '').trim();
    var padX = 14;
    var padY = 12;
    var fontSize = 12;
    var lineHeight = 16;

    ctx.fillStyle = '#222222';
    ctx.font = fontSize + 'px Lato, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    var maksLinija = Math.max(1, Math.floor((h - padY * 2) / lineHeight));
    var linije = prelomiTekst(ctx, rawText, Math.max(40, w - padX * 2), maksLinija);

    for (var i = 0; i < linije.length; i++) {
        ctx.fillText(linije[i], x + padX, y + padY + i * lineHeight);
    }

    ctx.restore();

    return {
        centerX: x + w / 2,
        centerY: y + h / 2 + 12
    };
}

function dohvatiInfoDogadjaja() {
    var dogadjajEl = document.getElementById('dogadjaj_layer');
    if (dogadjajEl && (dogadjajEl.classList.contains('show') || window.getComputedStyle(dogadjajEl).display !== 'none')) {
        var opisEl = document.getElementById('dogadjaj_opis');
        var vremeEl = document.getElementById('dogadjaj_vrijeme');
        var opis = opisEl ? (opisEl.innerText || opisEl.textContent || '').trim() : '';
        var vreme = vremeEl ? (vremeEl.innerText || vremeEl.textContent || '').trim() : '';
        if (opis || vreme) {
            return { opis: opis, vreme: vreme };
        }
    }

    var playbackEl = document.getElementById('playback_info_layer');
    if (playbackEl && window.getComputedStyle(playbackEl).display !== 'none') {
        var twEl = document.getElementById('playback_time_window');
        var tw = twEl ? (twEl.innerText || twEl.textContent || '').trim() : '';
        if (tw && tw !== '-') {
            return { opis: '', vreme: tw };
        }
    }

    return null;
}

async function snimiKartuKaoCanvas() {
    var mapEl = document.getElementById('kartaid');
    if (!mapEl) {
        throw new Error('Карта није пронађена.');
    }

    var mapRect = mapEl.getBoundingClientRect();
    var w = Math.max(1, Math.round(mapRect.width));
    var h = Math.max(1, Math.round(mapRect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    var srcCanvas = document.createElement('canvas');
    srcCanvas.width = Math.round(w * dpr);
    srcCanvas.height = Math.round(h * dpr);

    var ctx = srcCanvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#e5e3df';
    ctx.fillRect(0, 0, w, h);

    // 1. Плочице карте (tiles)
    var tiles = mapEl.querySelectorAll('.leaflet-tile-pane img.leaflet-tile-loaded');
    for (var i = 0; i < tiles.length; i++) {
        var tile = tiles[i];
        if (!tile.complete || tile.naturalWidth === 0) continue;
        var tr = tile.getBoundingClientRect();
        if (tr.width <= 0 || tr.height <= 0) continue;
        try {
            ctx.drawImage(tile, tr.left - mapRect.left, tr.top - mapRect.top, tr.width, tr.height);
        } catch (e) {
            // Игнориши појединачну плочицу ако није доступна
        }
    }

    // 2. Canvas слојеви (ако постоје)
    var overlayCanvases = mapEl.querySelectorAll('.leaflet-overlay-pane canvas');
    for (var c = 0; c < overlayCanvases.length; c++) {
        var oc = overlayCanvases[c];
        var ocr = oc.getBoundingClientRect();
        try {
            ctx.drawImage(oc, ocr.left - mapRect.left, ocr.top - mapRect.top, ocr.width, ocr.height);
        } catch (e) {}
    }

    // 3. SVG векторски слојеви (полигони, линије, кругови)
    var svgs = mapEl.querySelectorAll('.leaflet-overlay-pane svg');
    for (var s = 0; s < svgs.length; s++) {
        var svg = svgs[s];
        var sr = svg.getBoundingClientRect();
        if (sr.width <= 0 || sr.height <= 0) continue;
        var svgImg = await ucitajSvgKaoSliku(svg);
        if (svgImg) {
            try {
                ctx.drawImage(svgImg, sr.left - mapRect.left, sr.top - mapRect.top, sr.width, sr.height);
            } catch (e) {}
        }
    }

    // 4. Кластери маркера (.marker-cluster)
    var clusters = mapEl.querySelectorAll('.leaflet-marker-pane .marker-cluster');
    for (var cl = 0; cl < clusters.length; cl++) {
        var cluster = clusters[cl];
        var clr = cluster.getBoundingClientRect();
        if (clr.width <= 0 || clr.height <= 0) continue;
        var cx = clr.left - mapRect.left + clr.width / 2;
        var cy = clr.top - mapRect.top + clr.height / 2;
        var rad = Math.min(clr.width, clr.height) / 2;

        var outerColor = 'rgba(181, 226, 140, 0.7)';
        var innerColor = 'rgba(110, 204, 57, 0.85)';
        if (cluster.classList.contains('marker-cluster-medium')) {
            outerColor = 'rgba(241, 211, 87, 0.7)';
            innerColor = 'rgba(240, 194, 12, 0.85)';
        } else if (cluster.classList.contains('marker-cluster-large')) {
            outerColor = 'rgba(253, 156, 115, 0.7)';
            innerColor = 'rgba(241, 128, 23, 0.85)';
        }

        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fillStyle = outerColor;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, rad * 0.75, 0, Math.PI * 2);
        ctx.fillStyle = innerColor;
        ctx.fill();

        var countText = (cluster.textContent || '').trim();
        ctx.fillStyle = '#222';
        ctx.font = 'bold 12px Lato, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(countText, cx, cy);
    }

    // 5. Иконице маркера (укључујући и тежинске L.divIcon маркере са бројем)
    var markers = mapEl.querySelectorAll('.leaflet-marker-pane img.leaflet-marker-icon, .leaflet-marker-pane .leaflet-marker-icon img');
    for (var m = 0; m < markers.length; m++) {
        var marker = markers[m];
        if (!marker.complete || marker.naturalWidth === 0) continue;
        var mr = marker.getBoundingClientRect();
        if (mr.width <= 0 || mr.height <= 0) continue;
        try {
            ctx.save();
            if (marker.classList.contains('marker-orange')) {
                ctx.filter = 'hue-rotate(165deg) saturate(1.8) brightness(0.9)';
            }
            ctx.drawImage(marker, mr.left - mapRect.left, mr.top - mapRect.top, mr.width, mr.height);
            ctx.restore();
        } catch (e) {}
    }

    // 6. Отворени Leaflet балончић (popup) изнад маркера
    var focusPoint = null;
    var popups = mapEl.querySelectorAll('.leaflet-popup-pane .leaflet-popup');
    for (var p = 0; p < popups.length; p++) {
        var popupInfo = nacrtajLeafletPopup(ctx, popups[p], mapRect);
        if (popupInfo) {
            focusPoint = popupInfo;
        }
    }

    // Одреди видљиви део карте (лево од отвореног панела Подршка, ако има простора)
    var panelEl = document.getElementById('section-content');
    var vidljivaSirina = w;
    if (panelEl && panelEl.classList.contains('in')) {
        var panelRect = panelEl.getBoundingClientRect();
        if (panelRect.width > 0 && w - panelRect.width > 240) {
            vidljivaSirina = w - panelRect.width;
        }
    }

    return {
        canvas: srcCanvas,
        dpr: dpr,
        visibleWidth: vidljivaSirina * dpr,
        visibleHeight: h * dpr,
        focusX: focusPoint ? focusPoint.centerX * dpr : null,
        focusY: focusPoint ? focusPoint.centerY * dpr : null,
        dogadjajInfo: dohvatiInfoDogadjaja()
    };
}

function nacrtajFrejmZaMreze(outCanvas, snap, natpis, zoomFaktor, alphaNatpisa, panXRatio, panYRatio) {
    var outW = outCanvas.width;
    var outH = outCanvas.height;
    var ctx = outCanvas.getContext('2d');

    var visW = snap.visibleWidth;
    var visH = snap.visibleHeight;
    var targetRatio = outW / outH;
    var srcRatio = visW / visH;

    var cropW, cropH;
    if (srcRatio > targetRatio) {
        cropH = visH;
        cropW = visH * targetRatio;
    } else {
        cropW = visW;
        cropH = visW / targetRatio;
    }

    var z = zoomFaktor || 1;
    var zCropW = cropW / z;
    var zCropH = cropH / z;

    var px = typeof panXRatio === 'number' ? panXRatio : 0;
    var py = typeof panYRatio === 'number' ? panYRatio : 0;
    var baseCenterX = snap.focusX !== null && snap.focusX !== undefined ? snap.focusX : visW / 2;
    var baseCenterY = snap.focusY !== null && snap.focusY !== undefined ? snap.focusY : visH / 2;
    var centerX = baseCenterX + px * (cropW - zCropW) * 0.45;
    var centerY = baseCenterY + py * (cropH - zCropH) * 0.35;
    var sx = Math.max(0, Math.min(snap.canvas.width - zCropW, centerX - zCropW / 2));
    var sy = Math.max(0, Math.min(snap.canvas.height - zCropH, centerY - zCropH / 2));

    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(snap.canvas, sx, sy, zCropW, zCropH, 0, 0, outW, outH);

    // Горња картица за отворени догађај (ако је слој догађаја отворен)
    if (snap.dogadjajInfo && (snap.dogadjajInfo.opis || snap.dogadjajInfo.vreme)) {
        var cardPadX = Math.round(outW * 0.045);
        var cardTop = Math.round(outH * 0.035);
        var cardW = outW - cardPadX * 2;
        var innerPad = Math.round(Math.min(outW, outH) * 0.024);
        var opisFont = Math.max(18, Math.round(Math.min(outW, outH) * 0.027));
        var vremeFont = Math.max(15, Math.round(opisFont * 0.85));
        var opisLH = Math.round(opisFont * 1.32);
        var vremeLH = Math.round(vremeFont * 1.3);

        ctx.save();
        ctx.globalAlpha = typeof alphaNatpisa === 'number' ? alphaNatpisa : 1;

        ctx.font = '600 ' + opisFont + 'px Lato, Arial, sans-serif';
        var opisLinije = snap.dogadjajInfo.opis
            ? prelomiTekst(ctx, snap.dogadjajInfo.opis, cardW - innerPad * 2, outH > outW ? 5 : 3)
            : [];

        ctx.font = '500 ' + vremeFont + 'px Lato, Arial, sans-serif';
        var vremeLinije = snap.dogadjajInfo.vreme
            ? prelomiTekst(ctx, snap.dogadjajInfo.vreme, cardW - innerPad * 2, 2)
            : [];

        var cardH = innerPad * 2 + opisLinije.length * opisLH +
            (opisLinije.length > 0 && vremeLinije.length > 0 ? Math.round(innerPad * 0.45) : 0) +
            vremeLinije.length * vremeLH;

        ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 4;

        nacrtajZaobljeniPravougaonik(ctx, cardPadX, cardTop, cardW, cardH, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.fill();

        ctx.shadowColor = 'transparent';
        nacrtajZaobljeniPravougaonik(ctx, cardPadX, cardTop, cardW, cardH, 12);
        ctx.strokeStyle = 'rgba(245, 166, 21, 0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();

        var currY = cardTop + innerPad;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';

        if (opisLinije.length > 0) {
            ctx.fillStyle = '#1a1a1a';
            ctx.font = '600 ' + opisFont + 'px Lato, Arial, sans-serif';
            for (var oi = 0; oi < opisLinije.length; oi++) {
                ctx.fillText(opisLinije[oi], cardPadX + innerPad, currY);
                currY += opisLH;
            }
        }

        if (vremeLinije.length > 0) {
            if (opisLinije.length > 0) currY += Math.round(innerPad * 0.45);
            ctx.fillStyle = '#b57600';
            ctx.font = '600 ' + vremeFont + 'px Lato, Arial, sans-serif';
            for (var vi = 0; vi < vremeLinije.length; vi++) {
                ctx.fillText(vremeLinije[vi], cardPadX + innerPad, currY);
                currY += vremeLH;
            }
        }

        ctx.restore();
    }

    // Доња градијентна трака са потписом карта.срб
    var barH = Math.round(outH * (outH > outW ? 0.16 : 0.24));
    var grad = ctx.createLinearGradient(0, outH - barH, 0, outH);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.58)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.84)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, outH - barH, outW, barH);

    var padX = Math.round(outW * 0.045);
    var padY = Math.round(outH * 0.035);
    var titleSize = Math.round(Math.min(outW, outH) * 0.052);
    var subSize = Math.round(titleSize * 0.58);
    var attrSize = Math.max(12, Math.round(titleSize * 0.34));

    ctx.save();
    ctx.globalAlpha = typeof alphaNatpisa === 'number' ? alphaNatpisa : 1;

    // Златна вертикална црта лево
    var barTop = outH - padY - titleSize - subSize - 10;
    var barBottom = outH - padY + 4;
    ctx.fillStyle = '#f5a615';
    ctx.fillRect(padX, barTop, Math.max(4, Math.round(outW * 0.006)), barBottom - barTop);

    var textX = padX + Math.max(14, Math.round(outW * 0.02));

    // Назив сајта
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + titleSize + 'px Lato, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('карта.срб', textX, outH - padY - subSize - 6);

    // Поднаслов (натпис корисника или активна тема)
    var podnaslov = (natpis && natpis.trim()) ? natpis.trim() : 'карта кроз векове, изнад митова и легенди';
    ctx.fillStyle = '#f5d28b';
    ctx.font = '600 ' + subSize + 'px Lato, Arial, sans-serif';
    ctx.fillText(podnaslov, textX, outH - padY);

    // Дискретна атрибуција доле десно
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.font = attrSize + 'px Lato, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('© OpenStreetMap / Mapbox', outW - padX, outH - padY);

    ctx.restore();
}

function preuzmiBlob(blob, nazivFajla) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nazivFajla;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
}

async function napraviSlikuZaMrezu(sirina, visina, sufiks, dugme) {
    if (dugme) dugme.disabled = true;
    postaviMrezeStatus('Припремам слику...', false);

    try {
        var snap = await snimiKartuKaoCanvas();
        var outCanvas = document.createElement('canvas');
        outCanvas.width = sirina;
        outCanvas.height = visina;

        var natpisInput = document.getElementById('podrska_mreze_natpis');
        var natpis = natpisInput ? natpisInput.value : '';
        nacrtajFrejmZaMreze(outCanvas, snap, natpis, 1, 1);

        var blob = await new Promise(function (resolve, reject) {
            try {
                outCanvas.toBlob(function (b) {
                    if (b) resolve(b);
                    else reject(new Error('Није могуће креирати слику.'));
                }, 'image/png');
            } catch (err) {
                reject(err);
            }
        });

        preuzmiBlob(blob, 'karta-srb-' + sufiks + '.png');
        postaviMrezeStatus('Слика је преузета (' + sirina + '×' + visina + ').', false);
    } catch (err) {
        console.error('Грешка при прављењу слике карте:', err);
        postaviMrezeStatus('Није могуће направити слику (освежите страницу Ctrl+Shift+R и покушајте поново).', true);
    } finally {
        if (dugme) dugme.disabled = false;
    }
}

async function napraviVideoZaTikTok(dugme) {
    if (typeof window.MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
        postaviMrezeStatus('Ваш прегледач не подржава снимање видеа — користите дугме „Story / TikTok“ за слику.', true);
        return;
    }

    if (dugme) dugme.disabled = true;
    postaviMrezeStatus('Снимање видеа... 0/10 сек', false);

    try {
        var snap = await snimiKartuKaoCanvas();
        var outCanvas = document.createElement('canvas');
        outCanvas.width = 720;
        outCanvas.height = 1280;

        var natpisInput = document.getElementById('podrska_mreze_natpis');
        var natpis = natpisInput ? natpisInput.value : '';

        var kandidati = [
            'video/mp4;codecs=avc1.42E01E',
            'video/mp4',
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm'
        ];
        var mimeType = '';
        for (var i = 0; i < kandidati.length; i++) {
            if (MediaRecorder.isTypeSupported(kandidati[i])) {
                mimeType = kandidati[i];
                break;
            }
        }

        var stream = outCanvas.captureStream(30);
        var recorder = mimeType
            ? new MediaRecorder(stream, { mimeType: mimeType, videoBitsPerSecond: 3500000 })
            : new MediaRecorder(stream);

        var chunks = [];
        recorder.ondataavailable = function (e) {
            if (e.data && e.data.size > 0) chunks.push(e.data);
        };

        var zavrseno = new Promise(function (resolve) {
            recorder.onstop = function () {
                var tip = mimeType || 'video/webm';
                var ext = tip.indexOf('mp4') !== -1 ? 'mp4' : 'webm';
                resolve({ blob: new Blob(chunks, { type: tip }), ext: ext });
            };
        });

        var trajanjeMs = 10000;
        var pocetak = performance.now();
        recorder.start();

        await new Promise(function (resolveAnim) {
            function frejm(sad) {
                var proteklo = sad - pocetak;
                var t = Math.min(1, proteklo / trajanjeMs);
                // Глатко убрзање/успорење (Ken Burns: лагани зум + благо клизање кадра)
                var ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
                var zoom = 1.04 + ease * 0.18;
                var panX = -0.6 + ease * 1.2;
                var panY = 0.25 - ease * 0.5;
                var alpha = Math.min(1, t * 5);

                nacrtajFrejmZaMreze(outCanvas, snap, natpis, zoom, alpha, panX, panY);

                var sek = Math.min(10, Math.ceil(proteklo / 1000));
                postaviMrezeStatus('Снимање видеа... ' + sek + '/10 сек', false);

                if (t < 1) {
                    requestAnimationFrame(frejm);
                } else {
                    resolveAnim();
                }
            }
            requestAnimationFrame(frejm);
        });

        recorder.stop();
        var rezultat = await zavrseno;
        preuzmiBlob(rezultat.blob, 'karta-srb-tiktok.' + rezultat.ext);
        postaviMrezeStatus('Видео је преузет! Додајте музику по избору у TikTok / Instagram апликацији.', false);
    } catch (err) {
        console.error('Грешка при снимању видеа:', err);
        postaviMrezeStatus('Грешка при снимању видеа (освежите страницу Ctrl+Shift+R и покушајте поново).', true);
    } finally {
        if (dugme) dugme.disabled = false;
    }
}

var podrskaPromoLightboxState = {
    open: false,
    pushedHistory: false
};

function ensurePromoLightbox() {
    var existing = document.getElementById('podrska_promo_lightbox');
    if (existing) return existing;

    if (!document.getElementById('podrska_promo_lightbox_style')) {
        var style = document.createElement('style');
        style.id = 'podrska_promo_lightbox_style';
        style.textContent = [
            '.podrska-promo-lightbox {',
            '  position: fixed; inset: 0; z-index: 10050;',
            '  background: rgba(10, 14, 20, 0.92);',
            '  display: none; flex-direction: column; align-items: center; justify-content: center;',
            '  padding: 56px 16px 24px 16px; box-sizing: border-box;',
            '}',
            '.podrska-promo-lightbox.open { display: flex; }',
            '.podrska-promo-lightbox-close {',
            '  position: fixed; top: 14px; right: 14px; z-index: 10052;',
            '  width: 42px; height: 42px; border-radius: 50%;',
            '  border: 1px solid rgba(255, 255, 255, 0.35);',
            '  background: rgba(20, 24, 31, 0.85); color: #fff;',
            '  font-size: 1.25rem; display: flex; align-items: center; justify-content: center;',
            '  cursor: pointer;',
            '}',
            '.podrska-promo-lightbox-close:hover { background: rgba(245, 166, 21, 0.25); border-color: #f5a615; color: #ffd57a; }',
            '.podrska-promo-lightbox-media {',
            '  max-width: 100%; max-height: calc(100vh - 150px);',
            '  display: flex; align-items: center; justify-content: center;',
            '}',
            '.podrska-promo-lightbox-media img, .podrska-promo-lightbox-media video {',
            '  max-width: 100%; max-height: calc(100vh - 150px);',
            '  border-radius: 8px; box-shadow: 0 8px 30px rgba(0,0,0,0.6); object-fit: contain;',
            '}',
            '.podrska-promo-lightbox-bar {',
            '  margin-top: 14px; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px;',
            '  color: #f1f1f1; text-align: center;',
            '}',
            '.podrska-promo-lightbox-title { font-size: 0.92rem; font-weight: 600; color: #fff; }',
            '.podrska-promo-lightbox-dl {',
            '  display: inline-flex; align-items: center; gap: 6px;',
            '  padding: 6px 14px; border-radius: 18px;',
            '  background: rgba(245, 166, 21, 0.18); border: 1px solid #f5a615; color: #ffd57a;',
            '  font-size: 0.85rem; text-decoration: none; cursor: pointer;',
            '}',
            '.podrska-promo-lightbox-dl:hover { background: rgba(245, 166, 21, 0.32); color: #fff; text-decoration: none; }'
        ].join('\n');
        document.head.appendChild(style);
    }

    var overlay = document.createElement('div');
    overlay.id = 'podrska_promo_lightbox';
    overlay.className = 'podrska-promo-lightbox';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Преглед слике');

    overlay.innerHTML =
        '<button type="button" class="podrska-promo-lightbox-close" id="podrska_promo_lightbox_close" aria-label="Затвори">' +
            '<i class="bi bi-x-lg"></i>' +
        '</button>' +
        '<div class="podrska-promo-lightbox-media" id="podrska_promo_lightbox_media"></div>' +
        '<div class="podrska-promo-lightbox-bar">' +
            '<span class="podrska-promo-lightbox-title" id="podrska_promo_lightbox_title"></span>' +
            '<a class="podrska-promo-lightbox-dl" id="podrska_promo_lightbox_dl" href="#" download>' +
                '<i class="bi bi-download"></i> Преузми' +
            '</a>' +
        '</div>';

    document.body.appendChild(overlay);

    var closeBtn = document.getElementById('podrska_promo_lightbox_close');
    if (closeBtn) {
        closeBtn.addEventListener('click', function () {
            closePromoLightbox(false);
        });
    }

    overlay.addEventListener('click', function (e) {
        if (e.target === overlay) {
            closePromoLightbox(false);
        }
    });

    if (!window._podrskaPromoLightboxGlobalListeners) {
        window._podrskaPromoLightboxGlobalListeners = true;
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && podrskaPromoLightboxState.open) {
                closePromoLightbox(false);
            }
        });
        window.addEventListener('popstate', function () {
            if (podrskaPromoLightboxState.open) {
                podrskaPromoLightboxState.pushedHistory = false;
                closePromoLightbox(true);
            }
        });
    }

    return overlay;
}

function openPromoLightbox(file) {
    var overlay = ensurePromoLightbox();
    var mediaEl = document.getElementById('podrska_promo_lightbox_media');
    var titleEl = document.getElementById('podrska_promo_lightbox_title');
    var dlEl = document.getElementById('podrska_promo_lightbox_dl');

    if (mediaEl) {
        mediaEl.innerHTML = '';
        if (file.isVideo) {
            var vid = document.createElement('video');
            vid.src = file.url;
            vid.controls = true;
            vid.playsInline = true;
            vid.autoplay = true;
            mediaEl.appendChild(vid);
        } else {
            var img = document.createElement('img');
            img.src = file.url;
            img.alt = file.title || file.filename || '';
            mediaEl.appendChild(img);
        }
    }

    if (titleEl) {
        titleEl.textContent = file.title || file.filename || '';
    }
    if (dlEl) {
        dlEl.href = file.url;
        dlEl.setAttribute('download', file.filename || 'karta-srb');
    }

    overlay.classList.add('open');
    podrskaPromoLightboxState.open = true;

    try {
        window.history.pushState({ podrskaPromoLightbox: true }, '');
        podrskaPromoLightboxState.pushedHistory = true;
    } catch (err) {
        podrskaPromoLightboxState.pushedHistory = false;
    }
}

function closePromoLightbox(fromPopstate) {
    var overlay = document.getElementById('podrska_promo_lightbox');
    if (overlay) {
        overlay.classList.remove('open');
        var mediaEl = document.getElementById('podrska_promo_lightbox_media');
        if (mediaEl) {
            mediaEl.innerHTML = '';
        }
    }
    podrskaPromoLightboxState.open = false;

    if (!fromPopstate && podrskaPromoLightboxState.pushedHistory) {
        podrskaPromoLightboxState.pushedHistory = false;
        try {
            window.history.back();
        } catch (err) {
            // ignore
        }
    }
}

function ucitajPromoSlike() {
    var listaEl = document.getElementById('podrska_promo_lista');
    if (!listaEl) return;

    fetch('/api/podrska/promo-slike', { cache: 'no-store' })
        .then(function (resp) {
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            return resp.json();
        })
        .then(function (data) {
            var files = (data && Array.isArray(data.files)) ? data.files : [];
            listaEl.innerHTML = '';

            if (!files.length) {
                var prazno = document.createElement('div');
                prazno.className = 'podrska-promo-prazno';
                prazno.textContent = 'тренутно празно';
                listaEl.appendChild(prazno);
                return;
            }

            files.forEach(function (file) {
                var kartica = document.createElement('div');
                kartica.className = 'podrska-promo-kartica';

                var pregledLink = document.createElement('a');
                pregledLink.className = 'podrska-promo-pregled';
                pregledLink.href = file.url;
                pregledLink.title = 'Отвори у пуној величини';
                pregledLink.addEventListener('click', function (e) {
                    e.preventDefault();
                    openPromoLightbox(file);
                });

                if (file.isVideo) {
                    var vidBox = document.createElement('div');
                    vidBox.className = 'podrska-promo-video-ikonica';
                    vidBox.innerHTML = '<i class="bi bi-film"></i>';
                    pregledLink.appendChild(vidBox);
                } else {
                    var img = document.createElement('img');
                    img.src = file.url;
                    img.alt = file.title || file.filename;
                    img.loading = 'lazy';
                    pregledLink.appendChild(img);
                }

                var telo = document.createElement('div');
                telo.className = 'podrska-promo-telo';

                var naslov = document.createElement('div');
                naslov.className = 'podrska-promo-naslov';
                naslov.textContent = file.title || file.filename;

                var dlBtn = document.createElement('a');
                dlBtn.className = 'podrska-promo-preuzmi';
                dlBtn.href = file.url;
                dlBtn.setAttribute('download', file.filename);
                dlBtn.innerHTML = '<i class="bi bi-download"></i> Преузми';

                telo.appendChild(naslov);
                telo.appendChild(dlBtn);

                kartica.appendChild(pregledLink);
                kartica.appendChild(telo);
                listaEl.appendChild(kartica);
            });
        })
        .catch(function (err) {
            console.warn('Није могуће учитати припремљене слике:', err);
            listaEl.innerHTML = '<div class="podrska-promo-prazno">Припремљене слике тренутно нису доступне.</div>';
        });
}

function pripremiDrustveneMreze() {
    ucitajPromoSlike();
    var natpisInput = document.getElementById('podrska_mreze_natpis');
    if (natpisInput && !natpisInput.value) {
        var aktivnaTema = dohvatiNazivAktivneTeme();
        if (aktivnaTema) {
            natpisInput.value = aktivnaTema;
        }
    }

    var btnFb = document.getElementById('podrska_btn_slika_fb');
    if (btnFb) {
        btnFb.onclick = function () { napraviSlikuZaMrezu(1200, 630, 'facebook-viber', btnFb); };
    }

    var btnIg = document.getElementById('podrska_btn_slika_ig');
    if (btnIg) {
        btnIg.onclick = function () { napraviSlikuZaMrezu(1080, 1080, 'instagram', btnIg); };
    }

    var btnStory = document.getElementById('podrska_btn_slika_story');
    if (btnStory) {
        btnStory.onclick = function () { napraviSlikuZaMrezu(1080, 1920, 'story-tiktok', btnStory); };
    }

    var btnVideo = document.getElementById('podrska_btn_video_tiktok');
    if (btnVideo) {
        btnVideo.onclick = function () { napraviVideoZaTikTok(btnVideo); };
    }

    var aktivniJavniUrlDisplay = 'https://карта.срб';
    var aktivniJavniUrlPunycode = 'https://www.xn--80aa2azak.xn--90a3ac';
    var aktivniJavniNaslov = 'карта.срб — карта кроз векове, изнад митова и легенди';

    function jeKorisnikUrednik() {
        return Boolean(window.currentUserIsOwner) ||
            (Array.isArray(window.currentUserEditorTemaIds) && window.currentUserEditorTemaIds.length > 0);
    }

    function ucitajUrednikJavnePrikaze() {
        var wrap = document.getElementById('podrska_urednik_prikazi_lista_wrap');
        var lista = document.getElementById('podrska_urednik_prikazi_lista');
        if (!wrap || !lista || !jeKorisnikUrednik()) return;

        fetch('/api/urednik/javni-prikazi')
            .then(function (r) { if (!r.ok) throw new Error('err'); return r.json(); })
            .then(function (data) {
                var items = Array.isArray(data.prikazi) ? data.prikazi : [];
                if (items.length === 0) {
                    wrap.style.display = 'none';
                    return;
                }
                wrap.style.display = 'block';
                lista.innerHTML = '';
                items.slice(0, 15).forEach(function (it) {
                    var row = document.createElement('div');
                    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 6px;background:#fff;border:1px solid #e5e7eb;border-radius:4px;margin-bottom:4px;';
                    var info = document.createElement('div');
                    info.style.cssText = 'min-width:0;flex:1;';
                    var safeTitle = (it.naslov || it.slug).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
                    var inNalazi = Number(it.u_nalazima_count) > 0;
                    var nalazTag = inNalazi
                        ? '<span style="display:inline-block;padding:0 5px;border-radius:4px;font-size:0.65rem;font-weight:700;background:#d4edda;color:#155724;border:1px solid #b8dfca;vertical-align:middle;white-space:nowrap;" title="Користи се у Посебним налазима — заштићено од брисања">у налазима</span>'
                        : '';
                    info.innerHTML =
                        '<div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + safeTitle + '"><strong>' + safeTitle + '</strong></div>' +
                        '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:5px;line-height:1.35;">' +
                            '<a href="/s/' + encodeURIComponent(it.slug) + '?preview=1" target="_blank" style="color:#c87800;white-space:nowrap;" title="Отвори као гост (без пријаве)">/s/' + it.slug.replace(/</g, '&lt;') + '</a>' +
                            '<span style="color:#666;white-space:nowrap;">(' + (it.broj_stavki || 0) + ' · <i class="bi bi-eye"></i> ' + (it.pregleda || 0) + ')</span>' +
                            nalazTag +
                        '</div>';
                    var actions = document.createElement('div');
                    actions.style.cssText = 'display:flex;gap:4px;flex-shrink:0;';

                    var copyBtn = document.createElement('button');
                    copyBtn.type = 'button';
                    copyBtn.className = 'btn btn-xs btn-outline-secondary';
                    copyBtn.style.cssText = 'padding:1px 6px;font-size:0.72rem;';
                    copyBtn.innerHTML = '<i class="bi bi-clipboard"></i>';
                    copyBtn.title = 'Копирај линк';
                    copyBtn.onclick = function () {
                        kopirajUTekst('https://карта.срб/s/' + it.slug, copyBtn);
                    };

                    var delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    if (inNalazi) {
                        delBtn.className = 'btn btn-xs btn-outline-secondary';
                        delBtn.style.cssText = 'padding:1px 6px;font-size:0.72rem;opacity:0.6;';
                        delBtn.innerHTML = '<i class="bi bi-lock-fill"></i>';
                        delBtn.title = 'Заштићено — веза се користи у Посебним налазима';
                        delBtn.onclick = function () {
                            alert('Ова јавна веза се користи у „Уредник → посебни налази“ и не може се обрисати док се тамо не замијени или обрише.');
                        };
                    } else {
                        delBtn.className = 'btn btn-xs btn-outline-danger';
                        delBtn.style.cssText = 'padding:1px 6px;font-size:0.72rem;';
                        delBtn.innerHTML = '<i class="bi bi-trash"></i>';
                        delBtn.title = 'Обриши приказ';
                        delBtn.onclick = function () {
                            if (!confirm('Обрисати јавни приказ „' + (it.naslov || it.slug) + '“?')) return;
                            fetch('/api/urednik/javni-prikazi/' + encodeURIComponent(it.id), { method: 'DELETE' })
                                .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'Грешка'); return d; }); })
                                .then(function () { ucitajUrednikJavnePrikaze(); })
                                .catch(function (err) { alert(err.message || 'Није могуће обрисати приказ.'); });
                        };
                    }

                    actions.appendChild(copyBtn);
                    actions.appendChild(delBtn);
                    row.appendChild(info);
                    row.appendChild(actions);
                    lista.appendChild(row);
                });
            })
            .catch(function () { wrap.style.display = 'none'; });
    }

    var urednikOpcijeBox = document.getElementById('podrska_urednik_prikaz_opcije');
    if (urednikOpcijeBox) {
        if (jeKorisnikUrednik()) {
            urednikOpcijeBox.style.display = 'block';
            ucitajUrednikJavnePrikaze();
        } else {
            urednikOpcijeBox.style.display = 'none';
        }
    }

    var btnJavniLink = document.getElementById('podrska_btn_javni_link');
    if (btnJavniLink) {
        btnJavniLink.onclick = async function () {
            var temaId = String(window.lastSelectedTeme || '').trim();
            if (!temaId || temaId === '0') {
                postaviMrezeStatus('Прво изаберите тему и покрените претрагу на карти.', true);
                return;
            }
            var features = [];
            if (window.temeState && window.temeState.searchResults && Array.isArray(window.temeState.searchResults.features) && window.temeState.searchResults.features.length > 0) {
                features = window.temeState.searchResults.features;
            } else if (Array.isArray(window.currentVisibleBorderFeatures) && window.currentVisibleBorderFeatures.length > 0) {
                features = window.currentVisibleBorderFeatures;
            }

            // Capture current map view (center + zoom) and optionally filter features to visible map area
            var mapObj = (typeof karta !== 'undefined' && karta) ? karta : window.karta;
            var savedView = null;
            var samoVidljivoEl = document.getElementById('podrska_javni_samo_vidljivo');
            var samoVidljivo = Boolean(samoVidljivoEl && samoVidljivoEl.checked);

            function featureIntersectsBounds(feat, bnd) {
                if (!feat || !feat.geometry || !feat.geometry.coordinates) return false;
                var minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
                function walk(node) {
                    if (!Array.isArray(node) || node.length === 0) return;
                    if (typeof node[0] === 'number' && typeof node[1] === 'number') {
                        var lng = node[0], lat = node[1];
                        if (lat < minLat) minLat = lat;
                        if (lat > maxLat) maxLat = lat;
                        if (lng < minLng) minLng = lng;
                        if (lng > maxLng) maxLng = lng;
                        return;
                    }
                    for (var k = 0; k < node.length; k++) walk(node[k]);
                }
                walk(feat.geometry.coordinates);
                if (!Number.isFinite(minLat) || !Number.isFinite(minLng)) return false;
                return maxLat >= bnd.getSouth() && minLat <= bnd.getNorth() && maxLng >= bnd.getWest() && minLng <= bnd.getEast();
            }

            if (mapObj && typeof mapObj.getCenter === 'function' && typeof mapObj.getZoom === 'function') {
                var c = mapObj.getCenter();
                savedView = {
                    lat: Number(c.lat.toFixed(5)),
                    lng: Number(c.lng.toFixed(5)),
                    zoom: mapObj.getZoom()
                };
                if (samoVidljivo && typeof mapObj.getBounds === 'function') {
                    var bnd = mapObj.getBounds();
                    features = features.filter(function (f) { return featureIntersectsBounds(f, bnd); });
                }
            }

            var ids = [];
            for (var i = 0; i < features.length; i++) {
                var fid = features[i] && features[i].properties && features[i].properties.id;
                if (fid !== undefined && fid !== null) ids.push(fid);
            }
            if (ids.length === 0) {
                postaviMrezeStatus(samoVidljivo
                    ? 'У тренутно видљивом дијелу карте нема ставки. Одзумирајте или искључите опцију „Само тренутно видљиви дио карте“.'
                    : 'На карти тренутно нема приказаних ставки. Покрените претрагу у дијелу Теме.', true);
                return;
            }

            var payload = {
                temaId: temaId,
                ids: ids,
                view: savedView
            };

            var naslovZaSliku = dohvatiNazivAktivneTeme() || 'КАРТА.СРБ';
            if (jeKorisnikUrednik()) {
                var nEl = document.getElementById('podrska_javni_naslov');
                var oEl = document.getElementById('podrska_javni_opis');
                var sEl = document.getElementById('podrska_javni_slug');
                var pEl = document.getElementById('podrska_javni_pun_opis');
                if (nEl && nEl.value.trim()) {
                    payload.naslov = nEl.value.trim();
                    naslovZaSliku = payload.naslov;
                }
                if (oEl && oEl.value.trim()) payload.opis = oEl.value.trim();
                if (sEl && sEl.value.trim()) payload.slug = sEl.value.trim();
                if (pEl) payload.punOpis = Boolean(pEl.checked);
            } else if (natpisInput && natpisInput.value.trim()) {
                payload.filterHint = natpisInput.value.trim();
                naslovZaSliku = payload.filterHint;
            }

            btnJavniLink.disabled = true;
            postaviMrezeStatus('Припремам слику прегледа и јавну везу...', false);

            // If film playback is currently running on the map, restore full map before capturing preview image
            try {
                if (window.playbackState && window.playbackState.isRunning && typeof stopPlayback === 'function') {
                    stopPlayback();
                    await new Promise(function (resolve) { setTimeout(resolve, 120); });
                }
            } catch (pbErr) {}

            // Automatically capture 1200x630 JPEG preview of the current map for Viber/FB/Telegram Open Graph
            try {
                if (typeof snimiKartuKaoCanvas === 'function' && typeof nacrtajFrejmZaMreze === 'function') {
                    var snap = await snimiKartuKaoCanvas();
                    var ogCanvas = document.createElement('canvas');
                    ogCanvas.width = 1200;
                    ogCanvas.height = 630;
                    nacrtajFrejmZaMreze(ogCanvas, snap, naslovZaSliku, 1, 1);
                    var jpegDataUrl = ogCanvas.toDataURL('image/jpeg', 0.78);
                    if (jpegDataUrl && jpegDataUrl.indexOf('data:image/jpeg;base64,') === 0 && jpegDataUrl.length <= 620000) {
                        payload.ogImageBase64 = jpegDataUrl;
                    }
                }
            } catch (imgErr) {
                console.warn('OG slika nije snimljena (koristi se podrazumevana):', imgErr);
            }

            fetch('/api/share-set', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
                .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Грешка'); return j; }); })
                .then(function (resData) {
                    var autoplayEl = document.getElementById('podrska_javni_autoplay');
                    var autoplaySuffix = (autoplayEl && autoplayEl.checked) ? '?autoplay=1' : '';

                    aktivniJavniUrlDisplay = (resData.displayUrl || ('https://карта.срб' + resData.path)) + autoplaySuffix;
                    aktivniJavniUrlPunycode = (resData.punycodeUrl || ('https://www.xn--80aa2azak.xn--90a3ac' + resData.path)) + autoplaySuffix;
                    aktivniJavniNaslov = (resData.naslov || dohvatiNazivAktivneTeme() || 'КАРТА.СРБ') + ' (' + resData.brojStavki + ' ставки)';

                    var rezBox = document.getElementById('podrska_javni_link_rezultat');
                    var rezInp = document.getElementById('podrska_javni_link_input');
                    var rezOpen = document.getElementById('podrska_javni_link_otvori');
                    var guestPreviewSuffix = autoplaySuffix ? (autoplaySuffix + '&preview=1') : '?preview=1';
                    if (rezInp) rezInp.value = aktivniJavniUrlDisplay;
                    if (rezOpen) rezOpen.href = resData.path + guestPreviewSuffix;
                    if (rezBox) rezBox.style.display = 'block';

                    kopirajUTekst(aktivniJavniUrlDisplay, document.getElementById('podrska_javni_link_kopiraj'));
                    postaviMrezeStatus('Јавна веза за ' + resData.brojStavki + ' ставки је спремна и копирана! Дугмад испод сада дијеле овај приказ.', false);

                    if (jeKorisnikUrednik()) {
                        ucitajUrednikJavnePrikaze();
                    }
                })
                .catch(function (err) {
                    postaviMrezeStatus(err.message || 'Није могуће креирати јавну везу.', true);
                })
                .finally(function () {
                    btnJavniLink.disabled = false;
                });
        };
    }

    var btnKopirajJavni = document.getElementById('podrska_javni_link_kopiraj');
    if (btnKopirajJavni) {
        btnKopirajJavni.onclick = function () {
            var rezInp = document.getElementById('podrska_javni_link_input');
            if (rezInp && rezInp.value) {
                kopirajUTekst(rezInp.value, btnKopirajJavni);
            }
        };
    }

    var btnViber = document.getElementById('podrska_deli_viber');
    if (btnViber) {
        btnViber.onclick = function () {
            var tekst = aktivniJavniNaslov + ': ' + aktivniJavniUrlDisplay;
            var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
            if (isMobile) {
                window.location.href = 'viber://forward?text=' + encodeURIComponent(tekst);
            } else {
                window.open('/api/public/share-viber?text=' + encodeURIComponent(tekst), '_blank', 'noopener,noreferrer');
            }
        };
    }

    var btnWa = document.getElementById('podrska_deli_wa');
    if (btnWa) {
        btnWa.onclick = function () {
            var tekst = aktivniJavniNaslov + ': ' + aktivniJavniUrlDisplay;
            window.open('https://wa.me/?text=' + encodeURIComponent(tekst), '_blank', 'noopener,noreferrer');
        };
    }

    var btnTgShare = document.getElementById('podrska_deli_tg');
    if (btnTgShare) {
        btnTgShare.onclick = function () {
            window.open('https://t.me/share/url?url=' + encodeURIComponent(aktivniJavniUrlPunycode) + '&text=' + encodeURIComponent(aktivniJavniNaslov), '_blank', 'noopener,noreferrer');
        };
    }

    var btnFbShare = document.getElementById('podrska_deli_fb');
    if (btnFbShare) {
        btnFbShare.onclick = function () {
            window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(aktivniJavniUrlPunycode), '_blank', 'noopener,noreferrer');
        };
    }

    var btnXShare = document.getElementById('podrska_deli_x');
    if (btnXShare) {
        btnXShare.onclick = function () {
            window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(aktivniJavniNaslov) + '&url=' + encodeURIComponent(aktivniJavniUrlPunycode), '_blank', 'noopener,noreferrer');
        };
    }

    var btnShareLink = document.getElementById('podrska_deli_link');
    if (btnShareLink) {
        btnShareLink.onclick = function () {
            if (navigator.share) {
                navigator.share({
                    title: aktivniJavniNaslov,
                    text: 'Погледај овај приказ на КАРТА.СРБ',
                    url: aktivniJavniUrlDisplay
                }).catch(function () {});
            } else {
                kopirajUTekst(aktivniJavniUrlDisplay, btnShareLink);
                postaviMrezeStatus('Линк ' + aktivniJavniUrlDisplay + ' је копиран!', false);
            }
        };
    }
}

window.initPodrskaSection = initPodrskaSection;
