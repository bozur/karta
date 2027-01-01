// Phase 3: Rich curriculum expansion across grades 1-8 + expanded question pools
// for existing topics so random rounds always offer fresh, varied questions.

const SKOLA_SEED_FAZA3_OBLASTI = [
    // ===== 1. RAZRED =====
    {
        razred: 1,
        predmet: 'svet_oko_nas',
        programi: ['SVI'],
        slug: 'r1-vode-i-planine-oko-nas',
        naziv: 'Реке, језера и планине око нас',
        kratak_opis: 'Први сусрет са највећим рекама, језерима и планинама на карти.',
        teze: [
            'Реке су текуће воде које теку од извора ка ушћу (на карти су плаве линије).',
            'Језера су стајаће воде окружене копном (нпр. Палићко и Скадарско језеро).',
            'Планине су висока узвишења (Копаоник, Златибор, Тара, Дурмитор, Јахорина).'
        ],
        centar_lat: 43.9,
        centar_lng: 20.3,
        zum: 7,
        redosled: 2,
        planirani_broj: 8,
        stavke: [
            {
                naziv: 'Река Дунав',
                alternativni_nazivi: 'Дунав|Dunav',
                tip_geometrije: 'LineString',
                geometrija: { type: 'LineString', coordinates: [[18.85, 45.88], [19.85, 45.25], [20.45, 44.83], [21.52, 44.77], [22.66, 44.21]] },
                opis: 'Највећа река која протиче кроз нашу земљу.',
                kategorija: 'река',
                redosled: 1
            },
            {
                naziv: 'Река Сава',
                alternativni_nazivi: 'Сава|Sava',
                tip_geometrije: 'LineString',
                geometrija: { type: 'LineString', coordinates: [[17.2, 45.15], [19.06, 44.91], [19.7, 44.76], [20.45, 44.83]] },
                opis: 'Велика река која се у Београду улива у Дунав.',
                kategorija: 'река',
                redosled: 2
            },
            {
                naziv: 'Река Дрина',
                alternativni_nazivi: 'Дрина|Drina',
                tip_geometrije: 'LineString',
                geometrija: { type: 'LineString', coordinates: [[18.85, 43.35], [19.3, 43.78], [19.15, 44.38], [19.35, 44.89]] },
                opis: 'Смарагдна река која спаја Србију и Републику Српску.',
                kategorija: 'река',
                redosled: 3
            },
            {
                naziv: 'Палићко језеро',
                alternativni_nazivi: 'Палић|Палићко језеро|Palic',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.758, 46.098] },
                opis: 'Познато равничарско језеро на северу, поред Суботице.',
                kategorija: 'море',
                redosled: 4
            },
            {
                naziv: 'Златибор',
                alternativni_nazivi: 'Златибор|Zlatibor',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.70, 43.73] },
                opis: 'Чувена планина са боровим шумама и пространим ливадама.',
                kategorija: 'планина',
                redosled: 5
            },
            {
                naziv: 'Копаоник',
                alternativni_nazivi: 'Копаоник|Kopaonik',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.82, 43.27] },
                opis: 'Висока планина на којој снег траје месецима.',
                kategorija: 'планина',
                redosled: 6
            },
            {
                naziv: 'Дурмитор',
                alternativni_nazivi: 'Дурмитор|Durmitor',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.04, 43.13] },
                opis: 'Велика планина са Црним језером у Црној Гори.',
                kategorija: 'планина',
                redosled: 7
            },
            {
                naziv: 'Јахорина',
                alternativni_nazivi: 'Јахорина|Jahorina',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.57, 43.74] },
                opis: 'Позната олимпијска планина у Републици Српској.',
                kategorija: 'планина',
                redosled: 8
            }
        ]
    },

    // ===== 2. RAZRED =====
    {
        razred: 2,
        predmet: 'svet_oko_nas',
        programi: ['RS'],
        slug: 'r2-srbija-i-susedi',
        naziv: 'Србија и суседне државе',
        kratak_opis: 'Упознај свих 8 држава са којима се граничи Србија на карти.',
        teze: [
            'Србија се граничи са 8 држава.',
            'На северу је Мађарска, на истоку Румунија и Бугарска, на југу Македонија и Албанија.',
            'На западу и југозападу су Црна Гора, Босна и Херцеговина (Република Српска) и Хрватска.'
        ],
        centar_lat: 44.0,
        centar_lng: 20.8,
        zum: 6,
        redosled: 2,
        planirani_broj: 8,
        stavke: [
            { naziv: 'Мађарска (север)', alternativni_nazivi: 'Мађарска|Madjarska', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.5, 47.0] }, opis: 'Суседна држава на северу Србије (главни град Будимпешта).', kategorija: 'град', redosled: 1 },
            { naziv: 'Румунија (североисток)', alternativni_nazivi: 'Румунија|Rumunija', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [23.2, 45.4] }, opis: 'Суседна држава на североистоку, преко Дунава (главни град Букурешт).', kategorija: 'град', redosled: 2 },
            { naziv: 'Бугарска (исток)', alternativni_nazivi: 'Бугарска|Bugarska', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [23.7, 42.9] }, opis: 'Суседна држава на истоку (главни град Софија).', kategorija: 'град', redosled: 3 },
            { naziv: 'Северна Македонија (југ)', alternativni_nazivi: 'Македонија|Северна Македонија|Makedonija', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.6, 41.6] }, opis: 'Суседна држава на југу (главни град Скопље).', kategorija: 'град', redosled: 4 },
            { naziv: 'Албанија (југозапад)', alternativni_nazivi: 'Албанија|Albanija', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.0, 41.3] }, opis: 'Суседна држава на југозападу (главни град Тирана).', kategorija: 'град', redosled: 5 },
            { naziv: 'Црна Гора (југозапад)', alternativni_nazivi: 'Црна Гора|Crna Gora', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.25, 42.7] }, opis: 'Суседна држава на југозападу, са излазом на Јадранско море.', kategorija: 'град', redosled: 6 },
            { naziv: 'Босна и Херцеговина / Република Српска (запад)', alternativni_nazivi: 'Босна|Република Српска|БиХ', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [18.1, 44.2] }, opis: 'Сусед на западу, преко реке Дрине.', kategorija: 'град', redosled: 7 },
            { naziv: 'Хрватска (северозапад)', alternativni_nazivi: 'Хрватска|Hrvatska', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [17.8, 45.5] }, opis: 'Суседна држава на северозападу, преко Дунава.', kategorija: 'град', redosled: 8 }
        ]
    },

    // ===== 4. RAZRED =====
    {
        razred: 4,
        predmet: 'svet_oko_nas',
        programi: ['RS'],
        slug: 'r4-znamenitosti-srbije',
        naziv: 'Историјске знаменитости и тврђаве Србије',
        kratak_opis: 'Припрема за 5. разред: најпознатије тврђаве, манастири и споменици Србије.',
        teze: [
            'Калемегдан (Београд), Петроварадин, Смедеревска и Голубачка тврђава чувају обале Дунава.',
            'Манастири Студеница, Жича, Грачаница и Опленац чувари су наше историје и уметности.',
            'Ћеле-кула у Нишу и Орашац подсећају на борбу за слободу.'
        ],
        centar_lat: 44.0,
        centar_lng: 20.9,
        zum: 7,
        redosled: 2,
        planirani_broj: 10,
        stavke: [
            { naziv: 'Београдска тврђава (Калемегдан)', alternativni_nazivi: 'Калемегдан|Београдска тврђава', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.450, 44.823] }, opis: 'Тврђава изнад ушћа Саве у Дунав, симбол Београда.', kategorija: 'тврђава', redosled: 1 },
            { naziv: 'Петроварадинска тврђава', alternativni_nazivi: 'Петроварадин|Петроварадинска тврђава', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.863, 45.253] }, opis: '„Гибралтар на Дунаву“ код Новог Сада, чувена по сату чија велика казаљка показује сате.', kategorija: 'тврђава', redosled: 2 },
            { naziv: 'Голубачка тврђава', alternativni_nazivi: 'Голубац|Голубачка тврђава', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.677, 44.661] }, opis: 'Средњовековна тврђава са 10 кула на самом улазу у Ђердапску клисуру.', kategorija: 'тврђава', redosled: 3 },
            { naziv: 'Смедеревска тврђава', alternativni_nazivi: 'Смедерево|Смедеревска тврђава', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.928, 44.668] }, opis: 'Једна од највећих равничарских тврђава у Европи, подигао је деспот Ђурађ Бранковић.', kategorija: 'тврђава', redosled: 4 },
            { naziv: 'Манастир Студеница', alternativni_nazivi: 'Студеница|Манастир Студеница', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.532, 43.486] }, opis: 'Задужбина Стефана Немање, на листи УНЕСКО-а.', kategorija: 'манастир', redosled: 5 },
            { naziv: 'Манастир Жича', alternativni_nazivi: 'Жича|Манастир Жича', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.647, 43.695] }, opis: 'Црвени манастир код Краљева, прво седиште Српске архиепископије.', kategorija: 'манастир', redosled: 6 },
            { naziv: 'Манастир Грачаница', alternativni_nazivi: 'Грачаница|Манастир Грачаница', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.193, 42.598] }, opis: 'Задужбина краља Милутина на Косову пољу.', kategorija: 'манастир', redosled: 7 },
            { naziv: 'Опленац (Топола)', alternativni_nazivi: 'Опленац|Топола', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.684, 44.247] }, opis: 'Црква Светог Ђорђа и задужбина династије Карађорђевић у Шумадији.', kategorija: 'манастир', redosled: 8 },
            { naziv: 'Ћеле-кула (Ниш)', alternativni_nazivi: 'Ћеле-кула|Cele kula', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.924, 43.312] }, opis: 'Споменик јунацима са Чегра (1809) у Нишу.', kategorija: 'догађај', redosled: 9 },
            { naziv: 'Манастир Манасија (Ресава)', alternativni_nazivi: 'Манасија|Ресава', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.469, 44.101] }, opis: 'Утврђени манастир деспота Стефана Лазаревића и центар Ресавске преписивачке школе.', kategorija: 'манастир', redosled: 10 }
        ]
    },

    // ===== 5. RAZRED =====
    {
        razred: 5,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 'r5-ist-stari-istok-i-grcka',
        naziv: 'Стари Исток и античка Грчка',
        kratak_opis: 'Прве велике цивилизације (Египат, Месопотамија, Феникија) и свет античке Грчке.',
        teze: [
            'Египат се развио у долини реке Нил, а Месопотамија између Тигра и Еуфрата.',
            'Атина (демократија) и Спарта (војна дисциплина) били су најмоћнији грчки полиси.',
            'Прве Олимпијске игре одржане су 776. п.н.е. у Олимпији, а Маратонска битка 490. п.н.е.'
        ],
        centar_lat: 35.0,
        centar_lng: 28.0,
        zum: 4,
        redosled: 2,
        planirani_broj: 10,
        stavke: [
            { naziv: 'Мемфис и Гиза (Стари Египат)', alternativni_nazivi: 'Египат|Гиза|Мемфис', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [31.134, 29.979] }, godina: -2560, godina_tekst: 'око 2560. п.н.е.', opis: 'Средиште Старог царства и великих пирамида уз реку Нил.', kategorija: 'археологија', redosled: 1 },
            { naziv: 'Вавилон (Месопотамија)', alternativni_nazivi: 'Вавилон|Месопотамија', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [44.421, 32.542] }, godina: -1750, godina_tekst: 'XVIII век п.н.е.', opis: 'Престоница краља Хамурабија на реци Еуфрат.', kategorija: 'археологија', redosled: 2 },
            { naziv: 'Тир (Феникија)', alternativni_nazivi: 'Тир|Феникија', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [35.203, 33.270] }, godina: -1000, godina_tekst: 'X век п.н.е.', opis: 'Славни феничански поморски и трговачки град на источној обали Медитерана.', kategorija: 'археологија', redosled: 3 },
            { naziv: 'Троја', alternativni_nazivi: 'Троја|Troja', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [26.239, 39.957] }, godina: -1200, godina_tekst: 'око 1200. п.н.е.', opis: 'Древни град у Малој Азији, опеван у Хомеровој „Илијади“.', kategorija: 'археологија', redosled: 4 },
            { naziv: 'Микена', alternativni_nazivi: 'Микена|Mikena', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [22.756, 37.731] }, godina: -1400, godina_tekst: 'XIV век п.н.е.', opis: 'Утврђени град на Пелопонезу, познат по Лављој капији и краљу Агамемнону.', kategorija: 'археологија', redosled: 5 },
            { naziv: 'Олимпија — прве Олимпијске игре', alternativni_nazivi: 'Олимпија|Олимпијске игре', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.630, 37.638] }, godina: -776, godina_tekst: '776. п.н.е.', opis: 'Светилиште Зевса где су 776. п.н.е. одржане прве античке Олимпијске игре.', kategorija: 'догађај', redosled: 6 },
            { naziv: 'Атина', alternativni_nazivi: 'Атина|Atina', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [23.726, 37.971] }, godina: -508, godina_tekst: 'V век п.н.е.', opis: 'Најпознатији грчки полис, колевка демократије, позоришта и филозофије.', kategorija: 'град', redosled: 7 },
            { naziv: 'Спарта', alternativni_nazivi: 'Спарта|Sparta', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [22.430, 37.075] }, godina: -480, godina_tekst: 'V век п.н.е.', opis: 'Војни полис на Пелопонезу, чувен по краљу Леониди и храбрости у Термопилима.', kategorija: 'град', redosled: 8 },
            { naziv: 'Маратонска битка', alternativni_nazivi: 'Маратон|Маратонска битка', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [23.978, 38.118] }, godina: -490, godina_tekst: '490. п.н.е.', opis: 'Велика победа Атињана над персијском војском краља Дарија.', kategorija: 'битка', redosled: 9 },
            { naziv: 'Александрија', alternativni_nazivi: 'Александрија|Aleksandrija', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [29.918, 31.200] }, godina: -331, godina_tekst: '331. п.н.е.', opis: 'Град који је основао Александар Македонски, чувен по библиотеци и светионику на Фаросу.', kategorija: 'град', redosled: 10 }
        ]
    },
    {
        razred: 5,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 'r5-geo-okeani-mora-ostrva',
        naziv: 'Океани, мора и највећа острва света',
        kratak_opis: 'Упознај главна мора и највећа острва на планети Земљи.',
        teze: [
            'Светски океан дели се на Тихи, Атлантски, Индијски, Северни ледени и Јужни океан.',
            'Гренланд је највеће острво на свету, а Мадагаскар највеће острво Африке.',
            'Средоземно море повезује Европу, Африку и Азију.'
        ],
        centar_lat: 22.0,
        centar_lng: 25.0,
        zum: 2,
        redosled: 2,
        planirani_broj: 9,
        stavke: [
            { naziv: 'Средоземно море', alternativni_nazivi: 'Средоземно море|Медитеран', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[-5.0, 36.0], [10.0, 43.0], [26.0, 38.0], [35.5, 36.5], [35.0, 31.5], [15.0, 33.0], [-5.0, 36.0]]] }, opis: 'Велико унутрашње море између Европе, Африке и Азије.', kategorija: 'море', redosled: 1 },
            { naziv: 'Црно море', alternativni_nazivi: 'Црно море|Crno more', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[28.0, 42.0], [30.5, 46.0], [39.0, 45.0], [41.5, 41.5], [33.0, 41.5], [28.0, 42.0]]] }, opis: 'Море у које се улива река Дунав.', kategorija: 'море', redosled: 2 },
            { naziv: 'Црвено море', alternativni_nazivi: 'Црвено море|Crveno more', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[32.6, 29.8], [35.5, 25.0], [38.5, 20.0], [41.5, 15.5], [43.3, 12.6]] }, opis: 'Топло и веома слано море између Африке и Арабијског полуострва.', kategorija: 'море', redosled: 3 },
            { naziv: 'Гренланд', alternativni_nazivi: 'Гренланд|Grenland', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[-52.0, 65.0], [-44.0, 60.0], [-20.0, 72.0], [-25.0, 82.0], [-65.0, 81.0], [-52.0, 65.0]]] }, opis: 'Највеће острво на Земљи, већим делом прекривено ледом.', kategorija: 'континент', redosled: 4 },
            { naziv: 'Мадагаскар', alternativni_nazivi: 'Мадагаскар|Madagaskar', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[44.0, -25.0], [47.0, -25.0], [50.0, -13.0], [44.5, -16.0], [44.0, -25.0]]] }, opis: 'Четврто највеће острво на свету, у Индијском океану источно од Африке.', kategorija: 'континент', redosled: 5 },
            { naziv: 'Јапанска острва', alternativni_nazivi: 'Јапан|Јапанска острва', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[130.5, 31.5], [135.5, 34.5], [139.7, 35.7], [141.0, 40.5], [143.5, 43.5]] }, opis: 'Острвски архипелаг у западном Тихом океану, познат по вулканима и земљотресима.', kategorija: 'планина', redosled: 6 },
            { naziv: 'Карипско море', alternativni_nazivi: 'Карипско море|Кариби', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[-84.0, 10.0], [-62.0, 11.0], [-64.0, 18.0], [-83.0, 21.0], [-84.0, 10.0]]] }, opis: 'Топло тропско море између Северне и Јужне Америке.', kategorija: 'море', redosled: 7 },
            { naziv: 'Британска острва', alternativni_nazivi: 'Велика Британија|Британска острва', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[-10.0, 51.5], [-5.5, 50.0], [1.7, 51.5], [-2.0, 58.5], [-9.5, 55.0], [-10.0, 51.5]]] }, opis: 'Највећа острвска група у Европи (Велика Британија и Ирска).', kategorija: 'континент', redosled: 8 },
            { naziv: 'Нови Зеланд', alternativni_nazivi: 'Нови Зеланд|Novi Zeland', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[167.5, -46.0], [172.0, -42.5], [175.0, -39.5], [174.8, -36.8]] }, opis: 'Два велика острва у југозападном Тихом океану.', kategorija: 'континент', redosled: 9 }
        ]
    },

    // ===== 6. RAZRED =====
    {
        razred: 6,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 'r6-geo-evropa-priroda',
        naziv: 'Реке, планине и полуострва Европе',
        kratak_opis: 'Физичка географија Европе за 6. разред — главни планински венци, реке и полуострва.',
        teze: [
            'Најдужа река Европе је Волга (3.530 km), а друга Дунав (2.857 km).',
            'Највиши врхови Европе су Елбрус (Кавказ) и Мон Блан (Алпи).',
            'Четири велика полуострва Европе: Скандинавско, Пиринејско, Апенинско и Балканско.'
        ],
        centar_lat: 48.0,
        centar_lng: 16.0,
        zum: 4,
        redosled: 2,
        planirani_broj: 10,
        stavke: [
            { naziv: 'Алпи', alternativni_nazivi: 'Алпи|Alpi', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[6.6, 44.3], [6.9, 45.8], [8.5, 46.5], [11.4, 47.1], [15.8, 47.6]] }, opis: 'Највиши планински венац средње Европе (Мон Блан 4.808 m).', kategorija: 'планина', redosled: 1 },
            { naziv: 'Карпати', alternativni_nazivi: 'Карпати|Karpati', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[17.2, 48.2], [20.1, 49.2], [23.8, 48.6], [26.2, 46.5], [22.4, 44.8]] }, opis: 'Велики планински лук од Словачке и Румуније до Ђердапа.', kategorija: 'планина', redosled: 2 },
            { naziv: 'Пиринеји', alternativni_nazivi: 'Пиринеји|Pirineji', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[-1.8, 43.3], [0.5, 42.7], [3.1, 42.4]] }, opis: 'Планинска граница између Шпаније и Француске.', kategorija: 'планина', redosled: 3 },
            { naziv: 'Апенини', alternativni_nazivi: 'Апенини|Apenini', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[9.0, 44.4], [11.5, 43.8], [13.5, 42.4], [15.5, 40.5], [16.0, 38.2]] }, opis: 'Планински венац дуж целог Апенинског полуострва (Италија).', kategorija: 'планина', redosled: 4 },
            { naziv: 'Река Волга', alternativni_nazivi: 'Волга|Volga', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[33.0, 57.2], [44.0, 56.3], [49.1, 55.8], [44.5, 48.7], [48.0, 46.3]] }, opis: 'Најдужа европска река (3.530 km), улива се у Каспијско језеро.', kategorija: 'река', redosled: 5 },
            { naziv: 'Река Дунав (Европа)', alternativni_nazivi: 'Дунав|Dunav', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[8.2, 48.0], [16.4, 48.2], [19.0, 47.5], [20.5, 44.8], [26.0, 44.0], [29.6, 45.2]] }, opis: 'Протиче кроз 10 европских држава и улива се у Црно море.', kategorija: 'река', redosled: 6 },
            { naziv: 'Река Рајна', alternativni_nazivi: 'Рајна|Rajna', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[9.5, 46.8], [7.6, 47.6], [8.3, 50.0], [6.9, 51.0], [4.5, 51.9]] }, opis: 'Најважнија пловна река западне Европе.', kategorija: 'река', redosled: 7 },
            { naziv: 'Пиринејско полуострво', alternativni_nazivi: 'Пиринејско полуострво|Иберијско полуострво', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[-9.3, 37.0], [-9.2, 43.3], [-1.8, 43.3], [3.1, 42.4], [-0.5, 38.0], [-5.5, 36.0], [-9.3, 37.0]]] }, opis: 'Југозападно полуострво Европе (Шпанија и Португалија).', kategorija: 'континент', redosled: 8 },
            { naziv: 'Балканско полуострво', alternativni_nazivi: 'Балкан|Балканско полуострво', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[13.7, 45.6], [20.5, 45.2], [28.5, 43.5], [29.0, 41.0], [23.7, 37.5], [19.4, 40.4], [15.5, 44.0], [13.7, 45.6]]] }, opis: 'Југоисточно полуострво Европе, наш завичај.', kategorija: 'континент', redosled: 9 },
            { naziv: 'Скандинавско полуострво', alternativni_nazivi: 'Скандинавија|Скандинавско полуострво', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[5.0, 60.0], [10.0, 64.0], [26.0, 71.0], [29.0, 68.0], [21.0, 63.0], [16.0, 56.0], [11.0, 58.0], [5.0, 60.0]]] }, opis: 'Највеће полуострво Европе (Норвешка и Шведска).', kategorija: 'континент', redosled: 10 }
        ]
    },

    // ===== 7. RAZRED =====
    {
        razred: 7,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 'r7-ist-velike-seobe-i-otpor',
        naziv: 'Срби под туђинском влашћу и Велике сеобе (XVI–XVIII век)',
        kratak_opis: 'Обнова Пећке патријаршије, Банатски устанак, Велика сеоба Срба и културни центри.',
        teze: [
            'Пећка патријаршија је обновљена 1557. године заслугом Мехмед-паше Соколовића и патријарха Макарија.',
            'Банатски устанак 1594. био је један од највећих раних српских устанака против Османлија (након чега је Синан-паша спалио мошти Светог Саве).',
            'У Великој сеоби Срба 1690. под патријархом Арсенијем III Чарнојевићем Срби насељавају просторе све до Сентандреје.',
            'Сремски Карловци и Нови Сад постају средишта српске просвете и културе.'
        ],
        centar_lat: 44.8,
        centar_lng: 20.3,
        zum: 6,
        redosled: 2,
        planirani_broj: 8,
        stavke: [
            { naziv: 'Обнова Пећке патријаршије', alternativni_nazivi: 'Пећка патријаршија|Пећ', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.261, 42.661] }, godina: 1557, godina_tekst: '1557. год.', opis: 'Обновом Пећке патријаршије српски народ је добио духовну и народну заштиту на читавом простору.', kategorija: 'манастир', redosled: 1 },
            { naziv: 'Банатски устанак (Вршац и Бечкерек)', alternativni_nazivi: 'Банатски устанак|Вршац|Банат', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.303, 45.117] }, godina: 1594, godina_tekst: '1594. год.', opis: 'Велики српски устанак под заставама са ликом Светог Саве, два века пре Карађорђевог рата.', kategorija: 'битка', redosled: 2 },
            { naziv: 'Врачар — спаљивање моштију Светог Саве', alternativni_nazivi: 'Врачар|Свети Сава|Београд', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.469, 44.798] }, godina: 1594, godina_tekst: '27. април 1594.', opis: 'Синан-паша је у знак одмазде за Банатски устанак спалио мошти Светог Саве на Врачару, где данас стоји Храм Светог Саве.', kategorija: 'догађај', redosled: 3 },
            { naziv: 'Сентандреја — Велика сеоба Срба', alternativni_nazivi: 'Сентандреја|Велика сеоба|Арсеније Чарнојевић', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.076, 47.669] }, godina: 1690, godina_tekst: '1690. год.', opis: 'Најсеверније средиште Срба после Велике сеобе под патријархом Арсенијем III Чарнојевићем.', kategorija: 'догађај', redosled: 4 },
            { naziv: 'Карловачки мир (Сремски Карловци)', alternativni_nazivi: 'Сремски Карловци|Карловачки мир', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.934, 45.203] }, godina: 1699, godina_tekst: '1699. год.', opis: 'Мировни споразум и будуће средиште Карловачке митрополије и прве српске гимназије (1791).', kategorija: 'догађај', redosled: 5 },
            { naziv: 'Нови Сад — слободни краљевски град', alternativni_nazivi: 'Нови Сад|Српска Атина', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.833, 45.267] }, godina: 1748, godina_tekst: '1748. год.', opis: 'Нови Сад добија статус слободног града и постаје „Српска Атина“.', kategorija: 'град', redosled: 6 },
            { naziv: 'Тршић — рођење Вука Стефановића Караџића', alternativni_nazivi: 'Тршић|Вук Караџић', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.272, 44.496] }, godina: 1787, godina_tekst: '1787. год.', opis: 'Родно место реформатора српског језика и правописа Вука Караџића.', kategorija: 'догађај', redosled: 7 },
            { naziv: 'Кочина крајина (Јагодина и Поморавље)', alternativni_nazivi: 'Кочина крајина|Коча Анђелковић', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.261, 43.977] }, godina: 1788, godina_tekst: '1788. год.', opis: 'Ослободилачки покрет капетана Коче Анђелковића у Поморављу — увод у Карађорђев рат.', kategorija: 'битка', redosled: 8 }
        ]
    },
    {
        razred: 7,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 'r7-geo-velike-reke-i-gradovi-sveta',
        naziv: 'Највеће реке, језера и метрополе света',
        kratak_opis: 'Проширена мапа ван-европских река, језера и великих светских градова.',
        teze: [
            'Мисисипи (Северна Америка), Амазон (Јужна Америка), Нил (Африка), Јангцекјанг и Ганг (Азија) спадају у највеће реке света.',
            'Велика језера у Северној Америци и Викторијино језеро у Африци највећи су слатководни басени.',
            'Каиро, Њујорк, Пекинг, Мумбај и Сиднеј су главне светске метрополе.'
        ],
        centar_lat: 20.0,
        centar_lng: 15.0,
        zum: 2,
        redosled: 2,
        planirani_broj: 10,
        stavke: [
            { naziv: 'Река Мисисипи', alternativni_nazivi: 'Мисисипи|Misisipi', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[-95.2, 47.2], [-91.0, 41.5], [-90.2, 38.6], [-90.1, 35.1], [-89.2, 29.1]] }, opis: 'Највећа река Северне Америке, улива се у Мексички залив.', kategorija: 'река', redosled: 1 },
            { naziv: 'Река Јангцекјанг', alternativni_nazivi: 'Јангцекјанг|Јангце|Jangcekjang', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[91.0, 33.5], [100.0, 27.5], [106.5, 29.5], [114.3, 30.6], [121.5, 31.2]] }, opis: 'Најдужа река у Азији (6.300 km), протиче кроз Кину.', kategorija: 'река', redosled: 2 },
            { naziv: 'Река Ганг', alternativni_nazivi: 'Ганг|Gang', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[78.9, 30.9], [80.3, 26.5], [83.0, 25.3], [88.3, 22.5]] }, opis: 'Света река Индије, извире на Хималајима и улива се у Бенгалски залив.', kategorija: 'река', redosled: 3 },
            { naziv: 'Викторијино језеро', alternativni_nazivi: 'Викторијино језеро|Viktorijino jezero', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[31.6, -2.5], [34.5, -2.5], [34.5, 0.3], [31.6, 0.3], [31.6, -2.5]]] }, opis: 'Највеће језеро у Африци и извориште Белог Нила.', kategorija: 'море', redosled: 4 },
            { naziv: 'Велика језера (Северна Америка)', alternativni_nazivi: 'Велика језера|Горње језеро', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[-92.0, 46.5], [-84.0, 48.5], [-76.0, 44.0], [-83.0, 41.5], [-88.0, 42.0], [-92.0, 46.5]]] }, opis: 'Пет међусобно повезаних језера на граници САД и Канаде.', kategorija: 'море', redosled: 5 },
            { naziv: 'Каиро (Египат)', alternativni_nazivi: 'Каиро|Kairo', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [31.235, 30.044] }, opis: 'Највећи град Африке и арапског света, на обали Нила.', kategorija: 'град', redosled: 6 },
            { naziv: 'Њујорк (САД)', alternativni_nazivi: 'Њујорк|Njujork', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-74.006, 40.713] }, opis: 'Један од највећих светских финансијских и културних центара на источној обали САД.', kategorija: 'град', redosled: 7 },
            { naziv: 'Пекинг (Кина)', alternativni_nazivi: 'Пекинг|Peking', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [116.407, 39.904] }, opis: 'Главни град Кине, познат по Забрањеном граду и Кинеском зиду.', kategorija: 'град', redosled: 8 },
            { naziv: 'Сиднеј (Аустралија)', alternativni_nazivi: 'Сиднеј|Sidnej', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [151.209, -33.868] }, opis: 'Највећи град Аустралије, чувен по згради Опере.', kategorija: 'град', redosled: 9 },
            { naziv: 'Рио де Жанеиро (Бразил)', alternativni_nazivi: 'Рио де Жанеиро|Рио', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-43.173, -22.907] }, opis: 'Чувени приморски град у Јужној Америци, на обали Атлантика.', kategorija: 'град', redosled: 10 }
        ]
    },

    // ===== 8. RAZRED =====
    {
        razred: 8,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 'r8-ist-drugi-svetski-rat',
        naziv: 'Други светски рат на српском простору (1941–1945)',
        kratak_opis: 'Кључни догађаји, отпор окупатору и борбе за ослобођење 1941–1945.',
        teze: [
            'Априлски рат започео је 6. априла 1941. бомбардовањем Београда.',
            'Већ у лето и јесен 1941. на тлу Србије развија се снажан антифашистички отпор (Равна гора, Ужице, Лозница).',
            'У октобру 1941. окупатор је извршио масовна стрељања цивила и ђака у Крагујевцу (Шумарице) и Краљеву.',
            'Београд је ослобођен 20. октобра 1944, а рат је завршен у мају 1945.'
        ],
        centar_lat: 44.0,
        centar_lng: 19.6,
        zum: 6,
        redosled: 2,
        planirani_broj: 9,
        stavke: [
            { naziv: 'Бомбардовање Београда (6. април 1941)', alternativni_nazivi: 'Београд|6. април|Априлски рат', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.461, 44.812] }, godina: 1941, godina_tekst: '6. април 1941.', opis: 'Немачки напад без објаве рата на Краљевину Југославију и разарање Народне библиотеке.', kategorija: 'догађај', redosled: 1 },
            { naziv: 'Равна гора — почетак отпора', alternativni_nazivi: 'Равна гора|Ravna gora', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.145, 44.113] }, godina: 1941, godina_tekst: 'мај 1941.', opis: 'Место окупљања Југословенске војске у отаџбини под командом пуковника Драгољуба Михаиловића.', kategorija: 'догађај', redosled: 2 },
            { naziv: 'Ужичка република', alternativni_nazivi: 'Ужице|Ужичка република|Кадињача', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.842, 43.855] }, godina: 1941, godina_tekst: 'јесен 1941.', opis: 'Прва већа ослобођена територија у окупираној Европи у јесен 1941.', kategorija: 'догађај', redosled: 3 },
            { naziv: 'Шумарице (Крагујевац) — 21. октобар 1941.', alternativni_nazivi: 'Шумарице|Крагујевац|21. октобар', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.888, 44.022] }, godina: 1941, godina_tekst: '21. октобар 1941.', opis: 'Место сећања на стрељане грађане и ђаке Крагујевачке гимназије.', kategorija: 'догађај', redosled: 4 },
            { naziv: 'Битка на Козари', alternativni_nazivi: 'Козара|Битка на Козари', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [16.905, 45.016] }, godina: 1942, godina_tekst: 'јун–јул 1942.', opis: 'Тешка битка на планини Козари у Босанској Крајини.', kategorija: 'битка', redosled: 5 },
            { naziv: 'Битка на Неретви', alternativni_nazivi: 'Неретва|Битка на Неретви|Јабланица', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [17.761, 43.660] }, godina: 1943, godina_tekst: 'фебруар–март 1943.', opis: '„Битка за рањенике“ у долини реке Неретве.', kategorija: 'битка', redosled: 6 },
            { naziv: 'Битка на Сутјесци', alternativni_nazivi: 'Сутјеска|Битка на Сутјесци|Тјентиште', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [18.688, 43.342] }, godina: 1943, godina_tekst: 'мај–јун 1943.', opis: 'Пробој обруча на Сутјесци и Зеленгори.', kategorija: 'битка', redosled: 7 },
            { naziv: 'Ослобођење Београда', alternativni_nazivi: 'Ослобођење Београда|20. октобар 1944', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.456, 44.818] }, godina: 1944, godina_tekst: '20. октобар 1944.', opis: 'Заједничка операција ослобођења главног града од немачке окупације.', kategorija: 'битка', redosled: 8 },
            { naziv: 'Сремски фронт', alternativni_nazivi: 'Сремски фронт|Sremski front', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.22, 45.13] }, godina: 1945, godina_tekst: '1944–април 1945.', opis: 'Завршне борбе у Срему пред коначно ослобођење земље.', kategorija: 'битка', redosled: 9 }
        ]
    },
    {
        razred: 8,
        predmet: 'geografija',
        programi: ['RS'],
        slug: 'r8-geo-srbija-gradovi-jezera-banje',
        naziv: 'Градови, бање и језера Србије (мала матура)',
        kratak_opis: 'Најважнији градови, бањска лечилишта и језера Србије за 8. разред.',
        teze: [
            'Србија има преко 40 бања — најпознатије су Врњачка Бања, Сокобања, Нишка Бања и Бања Ковиљача.',
            'Највећа вештачка језера су Ђердапско, Перућачко, Власинско и Заовинско, а природна Палићко и Бело језеро.',
            'Важни регионални центри: Београд, Нови Сад, Ниш, Крагујевац, Суботица, Чачак, Крушевац, Ужице и Призрен.'
        ],
        centar_lat: 44.0,
        centar_lng: 20.9,
        zum: 7,
        redosled: 5,
        planirani_broj: 12,
        stavke: [
            { naziv: 'Врњачка Бања', alternativni_nazivi: 'Врњачка Бања|Vrnjacka Banja', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.896, 43.624] }, opis: 'Најпознатија бања у Србији, у подножју планине Гоч.', kategorija: 'град', redosled: 1 },
            { naziv: 'Сокобања', alternativni_nazivi: 'Сокобања|Sokobanja', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.873, 43.644] }, opis: 'Чувена бања источне Србије између Озрена и Ртња.', kategorija: 'град', redosled: 2 },
            { naziv: 'Бања Ковиљача', alternativni_nazivi: 'Бања Ковиљача|Ковиљача', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.156, 44.513] }, opis: '„Краљевска бања“ у западној Србији, у подножју Гучева и крај Дрине.', kategorija: 'град', redosled: 3 },
            { naziv: 'Власинско језеро', alternativni_nazivi: 'Власинско језеро|Власина', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [22.342, 42.704] }, opis: 'Планинско језеро на 1.213 m надморске висине, чувено по плутајућим тресетним острвима.', kategorija: 'море', redosled: 4 },
            { naziv: 'Палићко језеро', alternativni_nazivi: 'Палић|Палићко језеро', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.758, 46.098] }, opis: 'Највеће природно језеро у Србији, поред Суботице.', kategorija: 'море', redosled: 5 },
            { naziv: 'Заовинско језеро (Тара)', alternativni_nazivi: 'Заовине|Заовинско језеро', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.406, 43.875] }, opis: 'Бистро планинско језеро на Тари, где је Јосиф Панчић открио Панчићеву оморику.', kategorija: 'море', redosled: 6 },
            { naziv: 'Крушевац', alternativni_nazivi: 'Крушевац|Krusevac', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.326, 43.580] }, opis: 'Престоница кнеза Лазара (1371), у Расинском округу.', kategorija: 'град', redosled: 7 },
            { naziv: 'Чачак', alternativni_nazivi: 'Чачак|Cacak', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.349, 43.891] }, opis: 'Град на Западној Морави, на излазу из Овчарско-кабларске клисуре.', kategorija: 'град', redosled: 8 },
            { naziv: 'Ужице', alternativni_nazivi: 'Ужице|Uzice', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.842, 43.855] }, opis: 'Центар Златиборског округа на реци Ђетињи.', kategorija: 'град', redosled: 9 },
            { naziv: 'Призрен', alternativni_nazivi: 'Призрен|Prizren', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.741, 42.213] }, opis: 'Царски град на Бистрици у подножју Шар-планине (Богородица Љевишка, Свети Архангели).', kategorija: 'град', redosled: 10 },
            { naziv: 'Ваљево', alternativni_nazivi: 'Ваљево|Valjevo', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.898, 44.275] }, opis: 'Град на реци Колубари, родно окружење Бранковине и Десанке Максимовић.', kategorija: 'град', redosled: 11 },
            { naziv: 'Зрењанин', alternativni_nazivi: 'Зрењанин|Петровград|Zrenjanin', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.389, 45.381] }, opis: 'Највећи град српског Баната, на реци Бегеј.', kategorija: 'град', redosled: 12 }
        ]
    }
];

// Additional pool items appended to existing topics so every topic has a rich 10-14 item pool
const EXTRA_STAVKE_BY_SLUG = {
    'r6-ist-nemanjici-srednji-vek': [
        { naziv: 'Манастир Милешева (Бели анђео)', alternativni_nazivi: 'Милешева|Бели анђео|Mileseva', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.709, 43.372] }, godina: 1219, godina_tekst: '1219–1235.', opis: 'Задужбина краља Владислава, чувена по фресци Белог анђела и гробу Светог Саве.', kategorija: 'манастир', redosled: 8 },
        { naziv: 'Манастир Сопоћани', alternativni_nazivi: 'Сопоћани|Sopocani', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.374, 43.118] }, godina: 1265, godina_tekst: 'око 1265.', opis: 'Задужбина краља Уроша I, светски врхунац средњовековног фрескосликарства (УНЕСКО).', kategorija: 'манастир', redosled: 9 },
        { naziv: 'Манастир Грачаница', alternativni_nazivi: 'Грачаница|Gracanica', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.193, 42.598] }, godina: 1321, godina_tekst: '1321. год.', opis: 'Најлепша задужбина краља Милутина на Косову пољу.', kategorija: 'манастир', redosled: 10 },
        { naziv: 'Пећка патријаршија', alternativni_nazivi: 'Пећка патријаршија|Пећ', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.261, 42.661] }, godina: 1346, godina_tekst: '1346. год. (патријаршија)', opis: 'Вековно седиште српских архиепископа и патријараха у Руговској клисури.', kategorija: 'манастир', redosled: 11 },
        { naziv: 'Манастир Манасија (Ресава)', alternativni_nazivi: 'Манасија|Ресава', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.469, 44.101] }, godina: 1418, godina_tekst: '1407–1418.', opis: 'Задужбина деспота Стефана Лазаревића и центар Ресавске школе.', kategorija: 'манастир', redosled: 12 }
    ],
    'r7-ist-srpski-ustanci': [
        { naziv: 'Бој на Делиграду', alternativni_nazivi: 'Делиград|Бој на Делиграду', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.584, 43.611] }, godina: 1806, godina_tekst: 'септембар 1806.', opis: 'Утврђење на Јужној Морави где је Петар Добрњац зауставио велику турску војску.', kategorija: 'битка', redosled: 7 },
        { naziv: 'Ослобођење Београда (Карађорђев рат)', alternativni_nazivi: 'Београд 1806|Ослобођење Београда', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.450, 44.823] }, godina: 1806, godina_tekst: 'децембар 1806.', opis: 'Карађорђеви устаници ослобађају Београдску варош и тврђаву.', kategorija: 'битка', redosled: 8 },
        { naziv: 'Сретењски устав (Крагујевац)', alternativni_nazivi: 'Сретењски устав|Крагујевац 1835|Димитрије Давидовић', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.911, 44.013] }, godina: 1835, godina_tekst: '15. фебруар 1835.', opis: 'Први модерни устав Србије, један од најлибералнијих у Европи тог доба (писац Димитрије Давидовић).', kategorija: 'догађај', redosled: 9 },
        { naziv: 'Предаја кључева градова (Београд)', alternativni_nazivi: 'Предаја кључева|Кнез Михаило|1867', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.453, 44.821] }, godina: 1867, godina_tekst: '1867. год.', opis: 'Турска војска мирно напушта српске тврђаве за време кнеза Михаила Обреновића.', kategorija: 'догађај', redosled: 10 }
    ],
    'r8-ist-balkanski-i-prvi-svetski-rat': [
        { naziv: 'Битољска битка', alternativni_nazivi: 'Битољ|Битољска битка', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.334, 41.031] }, godina: 1912, godina_tekst: 'новембар 1912.', opis: 'Коначна победа српске Прве армије у Првом балканском рату.', kategorija: 'битка', redosled: 8 },
        { naziv: 'Брегалничка битка', alternativni_nazivi: 'Брегалница|Брегалничка битка', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [22.195, 41.745] }, godina: 1913, godina_tekst: 'јун–јул 1913.', opis: 'Одлучујућа српска победа у Другом балканском рату.', kategorija: 'битка', redosled: 9 },
        { naziv: 'Ниш — ратна престоница Србије (Нишка декларација)', alternativni_nazivi: 'Ниш|Нишка декларација|1914', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.896, 43.321] }, godina: 1914, godina_tekst: '7. децембар 1914.', opis: 'Седиште Владе и Скупштине Србије 1914–1915, где је усвојена Нишка декларација.', kategorija: 'догађај', redosled: 10 }
    ]
};

module.exports = { SKOLA_SEED_FAZA3_OBLASTI, EXTRA_STAVKE_BY_SLUG };
