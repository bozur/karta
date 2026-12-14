// Opste (General) section functionality

// This code is executed when opste section is loaded
$(document).ready(function () {
    console.log('Opste section loaded');
    ucitajNovosti();
    ucitajStatistiku();
    ucitajIzborPodrske();

    if (window.openOpsteSectionTarget) {
        const targetId = window.openOpsteSectionTarget;
        window.openOpsteSectionTarget = null;
        const $target = $('#' + targetId);
        if ($target.length) {
            $('#opste_accordion .collapse.show').removeClass('show');
            $target.addClass('show');
        }
    }
});

async function ucitajNovosti() {
    const tabela = document.getElementById('opste_novosti_tabela');
    if (!tabela) return;

    try {
        const response = await fetch('/api/novosti');
        if (!response.ok) throw new Error('Failed to fetch news');

        const data = await response.json();

        tabela.innerHTML = ''; // Clear loading/placeholder

        if (data.length === 0) {
            tabela.innerHTML = '<tr><td colspan="2" style="padding: 5px;">Нема новости.</td></tr>';
            return;
        }

        data.forEach(item => {
            const row = document.createElement('tr');
            const vaznost = Number(item.vaznost) || 0;

            if (vaznost === 2) {
                row.className = 'novost-jako-vazna';
            } else if (vaznost === 1) {
                row.className = 'novost-vazna';
            } else {
                row.className = 'novost-obicna';
            }

            const date = new Date(item.vrijeme);
            const day = String(date.getDate()).padStart(2, '0');
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const year = date.getFullYear();
            const dateStr = `${day}.${month}.${year}.`;

            const iconHtml = vaznost === 2
                ? '<i class="bi bi-star-fill mr-1" style="color: #e09100; font-size: 0.78rem;" title="јако важна новост"></i>'
                : (vaznost === 1
                    ? '<i class="bi bi-bookmark-fill mr-1" style="color: #2b7a78; font-size: 0.75rem;" title="важна новост"></i>'
                    : '');
            const opisStyle = vaznost === 2 ? 'font-weight: 500;' : '';

            row.innerHTML = `
                <td style="padding: 6px 10px 6px 6px; width: 1%; white-space: nowrap; vertical-align: top; color: #555; font-size: 0.85rem; border-bottom: 1px solid #eee;">${dateStr}</td>
                <td style="padding: 6px 6px 6px 4px; vertical-align: top; border-bottom: 1px solid #eee; ${opisStyle}">${iconHtml}${item.opis}</td>
            `;

            tabela.appendChild(row);
        });

    } catch (err) {
        console.error('Error loading novosti:', err);
        tabela.innerHTML = '<tr><td colspan="2" style="padding: 5px; color: red;">Грешка при учитавању новости.</td></tr>';
    }
}

async function ucitajStatistiku() {
    try {
        const response = await fetch('/api/opste/stats');
        if (!response.ok) throw new Error('Failed to fetch stats');

        const data = await response.json();

        // Populate Pregled section
        const pregled = data.pregled;
        document.getElementById('pregled-novosti').innerText = pregled.novosti;
        document.getElementById('pregled-tema').innerText = pregled.tema;
        document.getElementById('pregled-stavki').innerText = pregled.stavki;
        document.getElementById('pregled-dogadjaja').innerText = pregled.dogadjaja;
        document.getElementById('pregled-zapisa').innerText = pregled.zapisa;
        document.getElementById('pregled-korisnika').innerText = pregled.korisnika;

        // Populate Izbor Saradnika section
        const lista = document.getElementById('opste_izbor_lista');
        if (lista) {
            lista.innerHTML = '';
            if (!data.izbor || data.izbor.length === 0) {
                lista.innerHTML = '<div class="opste-podrska-prazno">Тренутно нема евидентираних бодова.</div>';
            } else {
                data.izbor.forEach((u, index) => {
                    const div = document.createElement('div');
                    div.style.display = 'flex';
                    div.style.alignItems = 'center';
                    div.style.gap = '7px';
                    div.style.marginBottom = '6px';

                    const rankSpan = document.createElement('span');
                    rankSpan.style.fontWeight = '600';
                    rankSpan.style.minWidth = '16px';
                    rankSpan.textContent = `${index + 1}.`;
                    div.appendChild(rankSpan);

                    let avatarEl;
                    if (u.slika_url) {
                        avatarEl = document.createElement('img');
                        avatarEl.src = u.slika_url;
                        avatarEl.alt = u.username || '';
                        avatarEl.style.width = '30px';
                        avatarEl.style.height = '30px';
                        avatarEl.style.borderRadius = '50%';
                        avatarEl.style.objectFit = 'cover';
                        avatarEl.style.flexShrink = '0';
                        avatarEl.style.border = '1px solid #ddd';
                    } else {
                        avatarEl = document.createElement('span');
                        avatarEl.style.width = '30px';
                        avatarEl.style.height = '30px';
                        avatarEl.style.borderRadius = '50%';
                        avatarEl.style.flexShrink = '0';
                        avatarEl.style.display = 'inline-flex';
                        avatarEl.style.alignItems = 'center';
                        avatarEl.style.justifyContent = 'center';
                        avatarEl.style.background = '#e9ecef';
                        avatarEl.style.color = '#6c757d';
                        avatarEl.style.border = '1px solid #d6dce2';
                        avatarEl.style.fontSize = '1rem';
                        avatarEl.innerHTML = '<i class="bi bi-person-fill"></i>';
                    }
                    if (u.avatar_ring === 'gold' || u.gold_ring) {
                        avatarEl.classList.add('avatar-gold-ring');
                        avatarEl.title = 'Златни оквир (1000+ бодова, Задужбинар или Власник)';
                    } else if (u.avatar_ring === 'silver') {
                        avatarEl.classList.add('avatar-silver-ring');
                        avatarEl.title = 'Сребрни оквир (500+ бодова или Добротвор)';
                    }
                    div.appendChild(avatarEl);

                    const textSpan = document.createElement('span');
                    textSpan.style.lineHeight = '1.3';
                    const misljenjaPart = (u.misljenja_poeni && u.misljenja_poeni > 0)
                        ? `, мишљења: ${u.misljenja_poeni}`
                        : '';
                    textSpan.innerHTML = `<strong>${u.points}</strong> ${u.username} <span style="color: #555; font-size: 0.8rem;">(ставки: ${u.stavki}, догађаја: ${u.dogadjaja}, записа: ${u.zapisa}${misljenjaPart})</span>`;
                    div.appendChild(textSpan);

                    lista.appendChild(div);
                });
            }
        }

    } catch (err) {
        console.error('Error loading statistics:', err);
    }
}

async function ucitajIzborPodrske() {
    const kontejner = document.getElementById('opste_podrska_lista');
    if (!kontejner) return;

    const grupe = [
        {
            kljuc: 'zaduzbinar',
            naslov: 'Задужбинари',
            opis: 'већа или дугорочна подршка',
            ikona: 'bi-award-fill',
            bojaIkone: '#b83b28'
        },
        {
            kljuc: 'dobrotvor',
            naslov: 'Добротвори',
            opis: 'стална месечна подршка',
            ikona: 'bi-heart-fill',
            bojaIkone: '#e08e00'
        },
        {
            kljuc: 'prijatelj',
            naslov: 'Пријатељи карте',
            opis: 'једнократна новчана подршка',
            ikona: 'bi-star-fill',
            bojaIkone: '#3b7a9e'
        }
    ];

    let dobrotvori = [];
    try {
        const response = await fetch('/api/opste/podrska');
        if (response.ok) {
            const data = await response.json();
            if (data && data.success && Array.isArray(data.dobrotvori)) {
                dobrotvori = data.dobrotvori;
            }
        }
    } catch (err) {
        console.error('Error loading izbor podrske:', err);
    }

    kontejner.innerHTML = '';

    grupe.forEach(g => {
        const clanovi = dobrotvori.filter(d => d.nivo === g.kljuc);

        const grupaDiv = document.createElement('div');
        grupaDiv.className = 'opste-podrska-grupa ' + g.kljuc;

        const naslovDiv = document.createElement('div');
        naslovDiv.className = 'opste-podrska-naslov';

        const icon = document.createElement('i');
        icon.className = 'bi ' + g.ikona;
        icon.style.color = g.bojaIkone;
        naslovDiv.appendChild(icon);

        const naslovSpan = document.createElement('span');
        naslovSpan.textContent = g.naslov;
        naslovDiv.appendChild(naslovSpan);

        const opisSpan = document.createElement('span');
        opisSpan.className = 'opste-podrska-opis';
        opisSpan.textContent = '— ' + g.opis;
        naslovDiv.appendChild(opisSpan);

        grupaDiv.appendChild(naslovDiv);

        if (clanovi.length === 0) {
            const praznoDiv = document.createElement('div');
            praznoDiv.className = 'opste-podrska-prazno';
            praznoDiv.textContent = 'Још нема објављених — будите међу првима.';
            grupaDiv.appendChild(praznoDiv);
        } else {
            const ul = document.createElement('ul');
            ul.className = 'opste-podrska-imena';

            clanovi.forEach(c => {
                const li = document.createElement('li');
                const imeStrong = document.createElement('strong');
                imeStrong.textContent = c.ime;
                li.appendChild(imeStrong);

                if (c.napomena) {
                    const napSpan = document.createElement('span');
                    napSpan.className = 'opste-podrska-napomena-stavka';
                    napSpan.textContent = '(' + c.napomena + ')';
                    li.appendChild(napSpan);
                }
                ul.appendChild(li);
            });

            grupaDiv.appendChild(ul);
        }

        kontejner.appendChild(grupaDiv);
    });
}

// Ensure the functions are checking on global scope if needed
window.ucitajNovosti = ucitajNovosti;
window.ucitajStatistiku = ucitajStatistiku;
window.ucitajIzborPodrske = ucitajIzborPodrske;
