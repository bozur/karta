// Rich map-friendly Geography curriculum units for 5th-8th grade (10-14 items per unit)
// Focused strictly on spatial/cartographic concepts (rivers as LineString, regions/deserts/seas as Polygon, peaks/cities/volcanoes as Point).

const SKOLA_SEED_GEO_5_8 = [
    // ===== 5. RAZRED =====
    {
        razred: 5,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 'r5-geo-vulkani-i-ekstremi-reljefa',
        naziv: 'Вулкани и екстреми рељефа Земље',
        kratak_opis: 'Најпознатији светски вулкани, највиша и најнижа тачка Земље на карти.',
        teze: [
            'Највише активних вулкана налази се у „Ватреном појасу Пацифика“ и у Средоземљу.',
            'Најпознатији европски вулкани су Етна (Сицилија), Везув (код Напуља) и Хекла (Исланд).',
            'Највиша тачка копна је Монт Еверест (8.848 m), најнижа копнена тачка је обала Мртвог мора (-430 m), а најдубља тачка океана је Маријански ров (~11 km).'
        ],
        centar_lat: 25.0,
        centar_lng: 25.0,
        zum: 2,
        redosled: 3,
        planirani_broj: 12,
        stavke: [
            { naziv: 'Вулкан Етна (Италија)', alternativni_nazivi: 'Етна|Etna', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [14.999, 37.751] }, opis: 'Највиши активни вулкан у Европи (3.357 m), на острву Сицилија.', kategorija: 'планина', redosled: 1 },
            { naziv: 'Вулкан Везув (Италија)', alternativni_nazivi: 'Везув|Vezuv', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [14.426, 40.822] }, opis: 'Чувени вулкан код Напуља чија је ерупција 79. године затрпала Помпеју.', kategorija: 'планина', redosled: 2 },
            { naziv: 'Санторини (Грчка)', alternativni_nazivi: 'Санторини|Santorini', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [25.432, 36.416] }, opis: 'Вулканско острво у Егејском мору, остатак огромне античке ерупције.', kategorija: 'планина', redosled: 3 },
            { naziv: 'Вулкан Фуџи (Јапан)', alternativni_nazivi: 'Фуџи|Fudzi', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [138.727, 35.361] }, opis: 'Највиша планина и симбол Јапана (3.776 m), део Ватреног појаса Пацифика.', kategorija: 'планина', redosled: 4 },
            { naziv: 'Вулкан Кракатау (Индонезија)', alternativni_nazivi: 'Кракатау|Krakatau', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [105.423, -6.102] }, opis: 'Вулканско острво између Јаве и Суматре, познато по снажној ерупцији 1883.', kategorija: 'планина', redosled: 5 },
            { naziv: 'Килиманџаро (Танзанија)', alternativni_nazivi: 'Килиманџаро|Kilimandzaro', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [37.355, -3.067] }, opis: 'Највиши угашени вулкан и највиши врх Африке (5.895 m).', kategorija: 'планина', redosled: 6 },
            { naziv: 'Попокатепетл (Мексико)', alternativni_nazivi: 'Попокатепетл|Popokatepetl', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-98.628, 19.022] }, opis: 'Велики активни вулкан у Мексику (5.426 m), недалеко од Мексико Ситија.', kategorija: 'планина', redosled: 7 },
            { naziv: 'Мауна Кеа (Хаваји)', alternativni_nazivi: 'Хаваји|Мауна Кеа|Havaji', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-155.468, 19.821] }, opis: 'Вулканско острво у Тихом океану — мерено од океанског дна, највиша планина на Земљи (>10 km).', kategorija: 'планина', redosled: 8 },
            { naziv: 'Хекла (Исланд)', alternativni_nazivi: 'Хекла|Исланд|Hekla', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-19.666, 63.992] }, opis: 'Један од најактивнијих вулкана на Исланду, на Средњоатлантском гребену.', kategorija: 'планина', redosled: 9 },
            { naziv: 'Монт Еверест (Хималаји)', alternativni_nazivi: 'Монт Еверест|Еверест|Everest', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [86.925, 27.988] }, opis: 'Највиши планински врх на Земљи (8.848 m), на граници Непала и Кине.', kategorija: 'планина', redosled: 10 },
            { naziv: 'Мртво море (најнижа копнена тачка)', alternativni_nazivi: 'Мртво море|Mrtvo more', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [35.473, 31.559] }, opis: 'Слана депресија на око 430 m испод нивоа мора — најнижа тачка на копну Земље.', kategorija: 'море', redosled: 11 },
            { naziv: 'Маријански ров (Тихи океан)', alternativni_nazivi: 'Маријански ров|Marijanski rov', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [142.20, 11.37] }, opis: 'Најдубља тачка светских океана (~10.994 m).', kategorija: 'море', redosled: 12 }
        ]
    },

    // ===== 6. RAZRED (Regije Evrope) =====
    {
        razred: 6,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 'r6-geo-juzna-i-srednja-evropa',
        naziv: 'Јужна и Средња Европа — престонице и мора',
        kratak_opis: 'Регионална географија Јужне и Средње Европе за 6. разред (12 кључних појмова).',
        teze: [
            'Јужна Европа обухвата Пиринејско, Апенинско и Балканско полуострво (Шпанија, Португалија, Италија, Грчка, Србија и др.).',
            'Средња Европа обухвата Немачку, Пољску, Чешку, Словачку, Мађарску, Аустрију, Швајцарску и Словенију.',
            'Главна мора Јужне Европе су Средоземно, Јадранско, Јонско, Егејско и Тиренско море.'
        ],
        centar_lat: 45.5,
        centar_lng: 13.0,
        zum: 4,
        redosled: 3,
        planirani_broj: 12,
        stavke: [
            { naziv: 'Мадрид (Шпанија)', alternativni_nazivi: 'Мадрид|Madrid', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-3.703, 40.417] }, opis: 'Главни град Шпаније у средишту Пиринејског полуострва.', kategorija: 'град', redosled: 1 },
            { naziv: 'Лисабон (Португалија)', alternativni_nazivi: 'Лисабон|Lisabon', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-9.139, 38.722] }, opis: 'Најзападнија престоница континенталне Европе, на ушћу реке Тахо у Атлантик.', kategorija: 'град', redosled: 2 },
            { naziv: 'Рим (Италија)', alternativni_nazivi: 'Рим|Rim', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [12.496, 41.903] }, opis: '„Вечни град“ и престоница Италије на реци Тибар.', kategorija: 'град', redosled: 3 },
            { naziv: 'Атина (Грчка)', alternativni_nazivi: 'Атина|Atina', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [23.727, 37.984] }, opis: 'Главни град Грчке на полуострву Атика.', kategorija: 'град', redosled: 4 },
            { naziv: 'Берлин (Немачка)', alternativni_nazivi: 'Берлин|Berlin', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [13.405, 52.520] }, opis: 'Главни и највећи град Немачке.', kategorija: 'град', redosled: 5 },
            { naziv: 'Варшава (Пољска)', alternativni_nazivi: 'Варшава|Varsava', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.012, 52.230] }, opis: 'Главни град Пољске, смештен на реци Висли.', kategorija: 'град', redosled: 6 },
            { naziv: 'Праг (Чешка)', alternativni_nazivi: 'Праг|Prag', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [14.438, 50.075] }, opis: '„Златни град“ — престоница Чешке на реци Влтави.', kategorija: 'град', redosled: 7 },
            { naziv: 'Будимпешта (Мађарска)', alternativni_nazivi: 'Будимпешта|Budimpesta', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.040, 47.498] }, opis: 'Главни град Мађарске на Дунаву, настао спајањем Будима и Пеште.', kategorija: 'град', redosled: 8 },
            { naziv: 'Беч (Аустрија)', alternativni_nazivi: 'Беч|Bec', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [16.374, 48.208] }, opis: 'Престоница Аустрије на Дунаву.', kategorija: 'град', redosled: 9 },
            { naziv: 'Берн (Швајцарска)', alternativni_nazivi: 'Берн|Швајцарска|Bern', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [7.447, 46.948] }, opis: 'Главни град Швајцарске, алпске државе Средње Европе.', kategorija: 'град', redosled: 10 },
            { naziv: 'Егејско море', alternativni_nazivi: 'Егејско море|Егеј|Egejsko more', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[23.0, 40.5], [26.5, 40.5], [27.0, 36.5], [23.5, 36.5], [23.0, 40.5]]] }, opis: 'Море између Грчке и Мале Азије са хиљадама острва.', kategorija: 'море', redosled: 11 },
            { naziv: 'Апенинско полуострво', alternativni_nazivi: 'Апенинско полуострво|Италија', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[8.5, 44.4], [12.5, 44.4], [18.5, 40.2], [15.8, 38.0], [12.5, 41.5], [8.5, 44.4]]] }, opis: 'Полуострво карактеристичног облика „чизме“ у Средоземном мору.', kategorija: 'континент', redosled: 12 }
        ]
    },
    {
        razred: 6,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 'r6-geo-zapadna-severna-istocna-evropa',
        naziv: 'Западна, Северна и Источна Европа',
        kratak_opis: 'Престонице, Балтичко море и источна граница Европе (планина Урал).',
        teze: [
            'Западну Европу чине Француска, Велика Британија, Ирска и земље Бенелукса (Белгија, Холандија, Луксембург).',
            'Северну Европу чине нордијске државе (Норвешка, Шведска, Финска, Данска, Исланд) и балтичке државе.',
            'Источна Европа је највећа регија по површини, а планина и река Урал чине природну границу према Азији.'
        ],
        centar_lat: 55.0,
        centar_lng: 16.0,
        zum: 3,
        redosled: 4,
        planirani_broj: 12,
        stavke: [
            { naziv: 'Лондон (Велика Британија)', alternativni_nazivi: 'Лондон|London', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-0.128, 51.507] }, opis: 'Престоница Велике Британије на реци Темзи, кроз који пролази почетни меридијан (Гринич).', kategorija: 'град', redosled: 1 },
            { naziv: 'Париз (Француска)', alternativni_nazivi: 'Париз|Pariz', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [2.352, 48.857] }, opis: 'Главни град Француске на реци Сени.', kategorija: 'град', redosled: 2 },
            { naziv: 'Амстердам (Холандија)', alternativni_nazivi: 'Амстердам|Amsterdam', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [4.904, 52.368] }, opis: 'Главни град Холандије, познат по каналима и низијама испод нивоа мора (полдери).', kategorija: 'град', redosled: 3 },
            { naziv: 'Брисел (Белгија)', alternativni_nazivi: 'Брисел|Brisel', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [4.352, 50.850] }, opis: 'Главни град Белгије у Западној Европи.', kategorija: 'град', redosled: 4 },
            { naziv: 'Осло (Норвешка)', alternativni_nazivi: 'Осло|Oslo', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [10.752, 59.914] }, opis: 'Престоница Норвешке, земље фјордова.', kategorija: 'град', redosled: 5 },
            { naziv: 'Стокхолм (Шведска)', alternativni_nazivi: 'Стокхолм|Stokholm', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [18.069, 59.329] }, opis: 'Главни град Шведске, подигнут на 14 острва на Балтичком мору.', kategorija: 'град', redosled: 6 },
            { naziv: 'Хелсинки (Финска)', alternativni_nazivi: 'Хелсинки|Helsinki', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [24.938, 60.170] }, opis: 'Главни град Финске („земље хиљаду језера“).', kategorija: 'град', redosled: 7 },
            { naziv: 'Копенхаген (Данска)', alternativni_nazivi: 'Копенхаген|Kopenhagen', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [12.568, 55.676] }, opis: 'Престоница Данске на улазу у Балтичко море.', kategorija: 'град', redosled: 8 },
            { naziv: 'Москва (Русија)', alternativni_nazivi: 'Москва|Moskva', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [37.617, 55.756] }, opis: 'Највећи град у Европи и престоница Русије.', kategorija: 'град', redosled: 9 },
            { naziv: 'Кијев (Украјина)', alternativni_nazivi: 'Кијев|Kijev', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [30.523, 50.450] }, opis: 'Главни град Украјине на реци Дњепар.', kategorija: 'град', redosled: 10 },
            { naziv: 'Балтичко море', alternativni_nazivi: 'Балтичко море|Балтик', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[13.0, 54.5], [19.5, 55.0], [24.0, 60.0], [22.0, 65.0], [18.5, 60.0], [13.0, 54.5]]] }, opis: 'Унутрашње море Северне Европе са ниским салинитетом.', kategorija: 'море', redosled: 11 },
            { naziv: 'Планина Урал (граница Европе и Азије)', alternativni_nazivi: 'Урал|Ural', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[65.0, 68.0], [60.0, 63.0], [59.5, 58.0], [58.5, 53.0], [57.5, 50.0]] }, opis: 'Дуги планински венац који дели Европу од Азије.', kategorija: 'планина', redosled: 12 }
        ]
    },

    // ===== 7. RAZRED (Kontinenti zasebno — po 10-12 pojmova) =====
    {
        razred: 7,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 'r7-geo-afrika',
        naziv: 'Африка — реке, пустиње, планине и градови',
        kratak_opis: 'Детаљна карта Африке за 7. разред (12 географских појмова).',
        teze: [
            'Африку пресецају и екватор и оба повратника — то је најтоплији континент.',
            'Највеће реке Африке су Нил, Конго, Нигер и Замбези (Викторијини водопади).',
            'Највеће пустиње су Сахара на северу и Калахари и Намиб на југу.'
        ],
        centar_lat: 2.0,
        centar_lng: 20.0,
        zum: 3,
        redosled: 3,
        planirani_broj: 12,
        stavke: [
            { naziv: 'Река Нил', alternativni_nazivi: 'Нил|Nil', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[33.2, 0.4], [31.5, 9.5], [32.5, 15.6], [32.9, 24.1], [31.1, 31.4]] }, opis: 'Најдужа река Африке, улива се делтом у Средоземно море.', kategorija: 'река', redosled: 1 },
            { naziv: 'Река Конго', alternativni_nazivi: 'Конго|Kongo', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[26.0, -9.0], [25.2, 0.5], [21.0, 2.0], [15.3, -4.3], [12.3, -6.0]] }, opis: 'Водом најбогатија река Африке, двапут пресеца екватор.', kategorija: 'река', redosled: 2 },
            { naziv: 'Река Замбези (Викторијини водопади)', alternativni_nazivi: 'Замбези|Викторијини водопади', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[23.0, -13.0], [25.85, -17.92], [30.0, -15.6], [34.5, -17.5], [36.3, -18.8]] }, opis: 'Велика река јужне Африке чувена по Викторијиним водопадима.', kategorija: 'река', redosled: 3 },
            { naziv: 'Пустиња Сахара', alternativni_nazivi: 'Сахара|Sahara', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[-16.0, 20.0], [-10.0, 29.0], [15.0, 31.0], [33.0, 28.5], [36.0, 18.0], [15.0, 15.5], [-14.0, 16.5], [-16.0, 20.0]]] }, opis: 'Највећа топла пустиња на Земљи (~9 милиона km²).', kategorija: 'пустиња', redosled: 4 },
            { naziv: 'Пустиња Калахари', alternativni_nazivi: 'Калахари|Kalahari', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[19.0, -20.0], [26.0, -20.0], [25.5, -27.5], [19.5, -27.5], [19.0, -20.0]]] }, opis: 'Пространа полупустиња и пустиња у јужној Африци.', kategorija: 'пустиња', redosled: 5 },
            { naziv: 'Планине Атлас', alternativni_nazivi: 'Атлас|Atlas', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[-9.5, 30.8], [-5.0, 32.8], [2.0, 35.5], [9.5, 36.5]] }, opis: 'Младе веначне планине на северозападу Африке (Мароко, Алжир, Тунис).', kategorija: 'планина', redosled: 6 },
            { naziv: 'Килиманџаро', alternativni_nazivi: 'Килиманџаро|Kilimandzaro', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [37.355, -3.067] }, opis: 'Највиши врх Африке (5.895 m) у Танзанији.', kategorija: 'планина', redosled: 7 },
            { naziv: 'Викторијино језеро', alternativni_nazivi: 'Викторијино језеро', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[31.6, -2.5], [34.5, -2.5], [34.5, 0.3], [31.6, 0.3], [31.6, -2.5]]] }, opis: 'Највеће језеро Африке (извориште Белог Нила).', kategorija: 'море', redosled: 8 },
            { naziv: 'Острво Мадагаскар', alternativni_nazivi: 'Мадагаскар|Madagaskar', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[44.0, -25.0], [47.0, -25.0], [50.0, -13.0], [44.5, -16.0], [44.0, -25.0]]] }, opis: 'Највеће афричко острво, познато по јединственом живом свету (лемури, баобаб).', kategorija: 'континент', redosled: 9 },
            { naziv: 'Суецки канал', alternativni_nazivi: 'Суец|Суецки канал', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [32.34, 30.58] }, opis: 'Вештачки поморски канал који одваја Африку од Азије.', kategorija: 'море', redosled: 10 },
            { naziv: 'Каиро (Египат)', alternativni_nazivi: 'Каиро|Kairo', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [31.235, 30.044] }, opis: 'Највећи град Африке, на врху делте Нила.', kategorija: 'град', redosled: 11 },
            { naziv: 'Кејптаун и Рт добре наде', alternativni_nazivi: 'Кејптаун|Рт добре наде', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [18.424, -33.925] }, opis: 'Чувени лучки град на крајњем југу Африке (ЈАР).', kategorija: 'град', redosled: 12 }
        ]
    },
    {
        razred: 7,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 'r7-geo-azija',
        naziv: 'Азија — планине, пустиње, реке и метрополе',
        kratak_opis: 'Детаљна карта највећег континента Земље за 7. разред (12 појмова).',
        teze: [
            'Азија заузима скоро трећину копна и у њој живи око 60% светског становништва.',
            'Овде су највиши врх света (Монт Еверест), најдубље језеро (Бајкал) и највеће језеро (Каспијско).',
            'Најважније реке су Јангцекјанг, Хоангхо, Ганг, Инд, Меконг, Об, Јенисеј и Лена.'
        ],
        centar_lat: 34.0,
        centar_lng: 92.0,
        zum: 3,
        redosled: 4,
        planirani_broj: 12,
        stavke: [
            { naziv: 'Хималаји (Монт Еверест)', alternativni_nazivi: 'Хималаји|Еверест', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[74.5, 35.2], [81.5, 29.8], [86.925, 27.988], [95.0, 28.8]] }, opis: 'Највиши планински венац на планети (Монт Еверест 8.848 m).', kategorija: 'планина', redosled: 1 },
            { naziv: 'Тибетанска висораван', alternativni_nazivi: 'Тибет|Тибетанска висораван', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[79.0, 35.0], [99.0, 36.0], [100.0, 29.0], [84.0, 28.5], [79.0, 35.0]]] }, opis: 'Највиша висораван на свету („Кров света“).', kategorija: 'планина', redosled: 2 },
            { naziv: 'Пустиња Гоби', alternativni_nazivi: 'Гоби|Пустиња Гоби|Gobi', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[95.0, 43.5], [112.0, 45.0], [113.0, 40.5], [97.0, 40.0], [95.0, 43.5]]] }, opis: 'Велика хладна пустиња између Монголије и Кине.', kategorija: 'пустиња', redosled: 3 },
            { naziv: 'Река Јангцекјанг', alternativni_nazivi: 'Јангцекјанг|Јангце', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[91.0, 33.5], [100.0, 27.5], [106.5, 29.5], [114.3, 30.6], [121.5, 31.2]] }, opis: 'Најдужа река Азије (6.300 km), протиче кроз Кину.', kategorija: 'река', redosled: 4 },
            { naziv: 'Река Хоангхо (Жута река)', alternativni_nazivi: 'Хоангхо|Жута река', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[96.0, 35.0], [105.0, 38.0], [111.0, 40.2], [113.5, 35.0], [119.0, 37.8]] }, opis: 'Колевка кинеске цивилизације, добила име по жутом лесу.', kategorija: 'река', redosled: 5 },
            { naziv: 'Река Ганг', alternativni_nazivi: 'Ганг|Gang', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[78.9, 30.9], [80.3, 26.5], [83.0, 25.3], [88.3, 22.5]] }, opis: 'Света река Индије, са Брамапутром гради највећу делту на свету.', kategorija: 'река', redosled: 6 },
            { naziv: 'Река Меконг', alternativni_nazivi: 'Меконг|Mekong', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[94.5, 33.0], [100.5, 21.5], [105.0, 15.0], [106.5, 9.8]] }, opis: 'Најважнија река Југоисточне Азије (Индокина).', kategorija: 'река', redosled: 7 },
            { naziv: 'Бајкалско језеро', alternativni_nazivi: 'Бајкал|Бајкалско језеро', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [108.16, 53.55] }, opis: 'Најдубље језеро на свету (1.642 m), у Сибиру.', kategorija: 'море', redosled: 8 },
            { naziv: 'Каспијско језеро', alternativni_nazivi: 'Каспијско језеро|Каспијско море', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[47.0, 46.5], [53.5, 45.0], [54.0, 37.0], [49.0, 37.0], [47.0, 46.5]]] }, opis: 'Највеће језеро на Земљи (слано, без отицања у океан).', kategorija: 'море', redosled: 9 },
            { naziv: 'Пекинг (Кина)', alternativni_nazivi: 'Пекинг|Peking', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [116.407, 39.904] }, opis: 'Главни град Кине.', kategorija: 'град', redosled: 10 },
            { naziv: 'Токио (Јапан)', alternativni_nazivi: 'Токио|Tokio', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [139.692, 35.690] }, opis: 'Престоница Јапана и највећа светска метропола.', kategorija: 'град', redosled: 11 },
            { naziv: 'Мумбај (Индија)', alternativni_nazivi: 'Мумбај|Бомбај|Mumbaj', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [72.878, 19.076] }, opis: 'Највећи лучки и привредни град Индије на Арабијском мору.', kategorija: 'град', redosled: 12 }
        ]
    },
    {
        razred: 7,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 'r7-geo-amerike',
        naziv: 'Северна и Јужна Америка — рељеф, воде и градови',
        kratak_opis: 'Кордиљери, Анди, Амазон, Мисисипи, Панамски канал и велики градови Америка.',
        teze: [
            'Западном обалом обе Америке пружа се најдужи планински систем Земље: Кордиљери (Стеновите планине) и Анди.',
            'Амазон је водом најбогатија река света, а Мисисипи највећа река Северне Америке.',
            'Атакама у Чилеу је најсувља пустиња на планети, а Панамски канал спаја Атлантик и Пацифик.'
        ],
        centar_lat: 8.0,
        centar_lng: -78.0,
        zum: 2,
        redosled: 5,
        planirani_broj: 12,
        stavke: [
            { naziv: 'Стеновите планине (Кордиљери)', alternativni_nazivi: 'Стеновите планине|Кордиљери', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[-124.0, 58.0], [-114.0, 48.0], [-109.5, 43.5], [-105.5, 35.5]] }, opis: 'Велики планински венац запада Северне Америке.', kategorija: 'планина', redosled: 1 },
            { naziv: 'Анди (Аконкагва)', alternativni_nazivi: 'Анди|Аконкагва', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[-75.5, 6.2], [-76.0, -10.5], [-69.0, -27.0], [-72.5, -48.0]] }, opis: 'Најдужи планински венац на копну (највиши врх Аконкагва 6.961 m).', kategorija: 'планина', redosled: 2 },
            { naziv: 'Река Мисисипи', alternativni_nazivi: 'Мисисипи|Misisipi', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[-95.2, 47.2], [-91.0, 41.5], [-90.2, 38.6], [-89.2, 29.1]] }, opis: 'Главна река САД, са Мисуријем чини један од најдужих речних система света.', kategorija: 'река', redosled: 3 },
            { naziv: 'Река Амазон', alternativni_nazivi: 'Амазон|Amazon', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[-73.2, -3.7], [-65.0, -3.5], [-60.0, -3.1], [-49.5, 0.1]] }, opis: 'Водом најбогатија река света, протиче кроз прашуму Амазонију.', kategorija: 'река', redosled: 4 },
            { naziv: 'Велика језера', alternativni_nazivi: 'Велика језера', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[-92.0, 46.5], [-84.0, 48.5], [-76.0, 44.0], [-83.0, 41.5], [-92.0, 46.5]]] }, opis: 'Пет великих ледничких језера (Горње, Мичиген, Хјурон, Ири, Онтарио) између САД и Канаде.', kategorija: 'море', redosled: 5 },
            { naziv: 'Пустиња Атакама', alternativni_nazivi: 'Атакама|Atakama', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[-71.0, -18.5], [-68.5, -18.5], [-69.5, -26.5], [-71.0, -26.5], [-71.0, -18.5]]] }, opis: 'Најсувља пустиња на Земљи, дуж пацифичке обале Чилеа.', kategorija: 'пустиња', redosled: 6 },
            { naziv: 'Панамски канал', alternativni_nazivi: 'Панамски канал|Панама', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-79.68, 9.08] }, opis: 'Поморски пролаз који спаја Атлантски и Тихи океан.', kategorija: 'море', redosled: 7 },
            { naziv: 'Њујорк (САД)', alternativni_nazivi: 'Њујорк|Njujork', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-74.006, 40.713] }, opis: 'Највећи град САД, на ушћу реке Хадсон у Атлантик.', kategorija: 'град', redosled: 8 },
            { naziv: 'Вашингтон (САД)', alternativni_nazivi: 'Вашингтон|Vasington', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-77.037, 38.907] }, opis: 'Главни град Сједињених Америчких Држава.', kategorija: 'град', redosled: 9 },
            { naziv: 'Мексико Сити (Мексико)', alternativni_nazivi: 'Мексико Сити|Мексико', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-99.133, 19.433] }, opis: 'Престоница Мексика на високој Мексичкој висоравни (преко 2.200 m).', kategorija: 'град', redosled: 10 },
            { naziv: 'Рио де Жанеиро (Бразил)', alternativni_nazivi: 'Рио де Жанеиро|Рио', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-43.173, -22.907] }, opis: 'Чувени бразилски град на Атлантском океану.', kategorija: 'град', redosled: 11 },
            { naziv: 'Буенос Ајрес (Аргентина)', alternativni_nazivi: 'Буенос Ајрес|Buenos Ajres', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-58.382, -34.604] }, opis: 'Главни град Аргентине на естуару Ла Плате.', kategorija: 'град', redosled: 12 }
        ]
    },

    // ===== 8. RAZRED (Detaljna geografija Srbije za malu maturu) =====
    {
        razred: 8,
        predmet: 'geografija',
        programi: ['RS'],
        slug: 'r8-geo-srbija-planine-i-reljef',
        naziv: 'Планине и рељефне целине Србије (мала матура)',
        kratak_opis: 'Детаљна карта главних планина и низија Србије (14 појмова).',
        teze: [
            'Северни део Србије заузима плодна Панонска низија (Војводина) са две острвске планине: Фрушком гором и Вршачким планинама.',
            'Највиши врхови Србије су на Проклетијама (Ђеравица 2.656 m), Шар-планини и Старој планини (Миџор 2.169 m).',
            'У југозападној Србији су Динарске планине (Тара, Златибор, Голија), у централној Родопске (Копаоник, Рудник), а на истоку Карпатско-балканске (Ртањ, Сува и Стара планина).'
        ],
        centar_lat: 44.0,
        centar_lng: 20.9,
        zum: 7,
        redosled: 6,
        planirani_broj: 14,
        stavke: [
            { naziv: 'Панонска низија (Војводина)', alternativni_nazivi: 'Панонска низија|Војводина', tip_geometrije: 'Polygon', geometrija: { type: 'Polygon', coordinates: [[[19.0, 46.1], [21.3, 45.8], [21.4, 44.8], [19.2, 44.8], [19.0, 46.1]]] }, opis: 'Најплоднија равница Србије, некадашње дно Панонског мора.', kategorija: 'континент', redosled: 1 },
            { naziv: 'Фрушка гора', alternativni_nazivi: 'Фрушка гора', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.71, 45.15] }, opis: 'Острвска планина у Срему (врх Црвени чот 539 m).', kategorija: 'планина', redosled: 2 },
            { naziv: 'Вршачке планине', alternativni_nazivi: 'Вршачке планине|Гудурички врх', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.41, 45.12] }, opis: 'Острвска планина у Банату са највишим врхом Војводине (Гудурички врх 641 m).', kategorija: 'планина', redosled: 3 },
            { naziv: 'Рудник', alternativni_nazivi: 'Рудник|Rudnik', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.54, 44.13] }, opis: 'Највиша планина Шумадије (Цвијићев врх 1.132 m).', kategorija: 'планина', redosled: 4 },
            { naziv: 'Тара', alternativni_nazivi: 'Тара|Tara', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.45, 43.91] }, opis: 'Динарска планина у западној Србији изнад Дрине.', kategorija: 'планина', redosled: 5 },
            { naziv: 'Златибор', alternativni_nazivi: 'Златибор|Торник', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.65, 43.65] }, opis: 'Таласаста планина и ваздушна бања западне Србије (врх Торник 1.496 m).', kategorija: 'планина', redosled: 6 },
            { naziv: 'Голија', alternativni_nazivi: 'Голија|Јанков камен', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.28, 43.34] }, opis: 'Шумовита планина и резерват биосфере УНЕСКО-а (Јанков камен 1.833 m).', kategorija: 'планина', redosled: 7 },
            { naziv: 'Копаоник (Панчићев врх)', alternativni_nazivi: 'Копаоник|Панчићев врх', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.822, 43.269] }, opis: 'Највећи планински масив централне Србије (2.017 m).', kategorija: 'планина', redosled: 8 },
            { naziv: 'Ртањ', alternativni_nazivi: 'Ртањ|Шиљак', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.894, 43.776] }, opis: 'Карпатска планина у источној Србији, чувена по пирамидалном врху Шиљак (1.565 m).', kategorija: 'планина', redosled: 9 },
            { naziv: 'Стара планина (Миџор)', alternativni_nazivi: 'Стара планина|Миџор', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [22.682, 43.394] }, opis: 'Велика планина источне Србије са врхом Миџор (2.169 m).', kategorija: 'планина', redosled: 10 },
            { naziv: 'Сува планина (Трем)', alternativni_nazivi: 'Сува планина|Трем', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [22.172, 43.183] }, opis: 'Крашка планина југоисточно од Ниша (врх Трем 1.810 m).', kategorija: 'планина', redosled: 11 },
            { naziv: 'Проклетије (Ђеравица)', alternativni_nazivi: 'Проклетије|Ђеравица', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.141, 42.533] }, opis: 'Високи планински венац на југозападу Метохије са врхом Ђеравица (2.656 m).', kategorija: 'планина', redosled: 12 },
            { naziv: 'Шар-планина', alternativni_nazivi: 'Шар-планина|Шара', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.95, 42.16] }, opis: 'Висока планина на крајњем југу Србије (Косово и Метохија).', kategorija: 'планина', redosled: 13 },
            { naziv: 'Авала', alternativni_nazivi: 'Авала|Avala', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.516, 44.689] }, opis: 'Ниска шумадијска планина јужно од Београда (511 m), са Спомеником Незнаном јунаку.', kategorija: 'планина', redosled: 14 }
        ]
    },
    {
        razred: 8,
        predmet: 'geografija',
        programi: ['RS'],
        slug: 'r8-geo-srbija-reke-i-slivovi',
        naziv: 'Реке и сливови Србије (све као линије)',
        kratak_opis: 'Главни речни токови црноморског, јадранског и егејског слива Србије (10 река).',
        teze: [
            'Србија припада трима морским сливовима: Црноморском (преко 92%), Јадранском (Бели Дрим) и Егејском (Лепенац, Пчиња, Драговиштица).',
            'Велика Морава настаје код Сталаћа спајањем Западне и Јужне Мораве.',
            'Тиса, Сава, Дрина, Ибар, Нишава, Тимок и Тамиш чине густу речну мрежу Србије.'
        ],
        centar_lat: 44.0,
        centar_lng: 20.9,
        zum: 7,
        redosled: 7,
        planirani_broj: 10,
        stavke: [
            { naziv: 'Дунав', alternativni_nazivi: 'Дунав|Dunav', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[18.85, 45.88], [19.85, 45.25], [20.45, 44.83], [21.52, 44.77], [22.66, 44.21]] }, opis: 'Највећа пловна река кроз Србију (588 km).', kategorija: 'река', redosled: 1 },
            { naziv: 'Сава', alternativni_nazivi: 'Сава|Sava', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[19.06, 44.91], [19.61, 44.97], [19.70, 44.76], [20.20, 44.66], [20.45, 44.83]] }, opis: 'Равничарска река, улива се у Дунав у Београду.', kategorija: 'река', redosled: 2 },
            { naziv: 'Тиса', alternativni_nazivi: 'Тиса|Tisa', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[20.12, 46.15], [20.08, 45.92], [20.15, 45.58], [20.28, 45.14]] }, opis: 'Најдужа притока Дунава, дели Бачку од Баната.', kategorija: 'река', redosled: 3 },
            { naziv: 'Дрина', alternativni_nazivi: 'Дрина|Drina', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[19.30, 43.78], [19.36, 43.97], [19.15, 44.38], [19.35, 44.89]] }, opis: 'Највећа притока Саве, на западној граници Србије.', kategorija: 'река', redosled: 4 },
            { naziv: 'Велика Морава', alternativni_nazivi: 'Велика Морава', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[21.40, 43.69], [21.30, 43.98], [21.15, 44.20], [21.05, 44.50], [21.04, 44.71]] }, opis: 'Највећа српска река, настаје код Сталаћа и улива се у Дунав код Смедерева.', kategorija: 'река', redosled: 5 },
            { naziv: 'Западна Морава', alternativni_nazivi: 'Западна Морава', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[20.05, 43.86], [20.35, 43.89], [20.69, 43.73], [21.02, 43.62], [21.40, 43.69]] }, opis: 'Протиче кроз Овчарско-кабларску клисуру, Чачак, Краљево и Крушевац.', kategorija: 'река', redosled: 6 },
            { naziv: 'Јужна Морава', alternativni_nazivi: 'Јужна Морава', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[21.75, 42.45], [22.05, 42.68], [22.10, 42.90], [21.82, 43.25], [21.40, 43.69]] }, opis: 'Протиче кроз Врање, Грделичку клисуру и Лесковачку котлину до Сталаћа.', kategorija: 'река', redosled: 7 },
            { naziv: 'Ибар', alternativni_nazivi: 'Ибар|Ibar', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[20.86, 42.89], [20.68, 43.10], [20.62, 43.40], [20.69, 43.73]] }, opis: 'Највећа притока Западне Мораве („Долина јоргована“, Косовска Митровица, Рашка, Краљево).', kategorija: 'река', redosled: 8 },
            { naziv: 'Нишава', alternativni_nazivi: 'Нишава|Nisava', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[22.78, 43.02], [22.58, 43.15], [22.13, 43.33], [21.89, 43.32], [21.76, 43.36]] }, opis: 'Највећа притока Јужне Мораве, протиче кроз Пирот, Сићевачку клисуру и Ниш.', kategorija: 'река', redosled: 9 },
            { naziv: 'Бели Дрим (Јадрански слив)', alternativni_nazivi: 'Бели Дрим|Beli Drim', tip_geometrije: 'LineString', geometrija: { type: 'LineString', coordinates: [[20.31, 42.74], [20.52, 42.55], [20.58, 42.36], [20.53, 42.16]] }, opis: 'Главна река Метохије и најзначајнији представник Јадранског слива у Србији.', kategorija: 'река', redosled: 10 }
        ]
    }
];

module.exports = { SKOLA_SEED_GEO_5_8 };
