// Initial curated seed data for the "Škola" (1st-8th grade) section.
// Kept completely separate from adult user-contributed themes (table_1..table_N).

const SKOLA_SEED_OBLASTI = [
    // ===== 1. RAZRED (Svet oko nas) =====
    {
        razred: 1,
        predmet: 'svet_oko_nas',
        slug: 'r1-strane-sveta',
        naziv: 'Стране света — север, југ, исток, запад',
        kratak_opis: 'Упознај главне стране света и научи да се снађеш на карти Србије.',
        teze: [
            'Главне стране света су: СЕВЕР (горе на карти), ЈУГ (доле), ИСТОК (десно) и ЗАПАД (лево).',
            'Сунце ујутру излази на истоку, а увече залази на западу.',
            'Када гледаш ка северу, иза леђа ти је југ, десно је исток, а лево запад.'
        ],
        centar_lat: 44.0,
        centar_lng: 20.9,
        zum: 7,
        redosled: 1,
        planirani_broj: 4,
        stavke: [
            {
                naziv: 'Север (Суботица — север Србије)',
                alternativni_nazivi: 'Север|Север Србије|Суботица',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.667, 46.1] },
                opis: 'Север је на врху карте. Најсевернији већи град у Србији је Суботица.',
                kategorija: 'страна_света',
                redosled: 1
            },
            {
                naziv: 'Југ (Врање — југ Србије)',
                alternativni_nazivi: 'Југ|Југ Србије|Врање',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.9, 42.55] },
                opis: 'Југ је на дну карте, супротно од севера. На југу Србије налази се Врање.',
                kategorija: 'страна_света',
                redosled: 2
            },
            {
                naziv: 'Исток (Зајечар — исток Србије)',
                alternativni_nazivi: 'Исток|Исток Србије|Зајечар',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [22.28, 43.9] },
                opis: 'Исток је са десне стране карте. Тамо Сунце ујутру излази.',
                kategorija: 'страна_света',
                redosled: 3
            },
            {
                naziv: 'Запад (Ужице — запад Србије)',
                alternativni_nazivi: 'Запад|Запад Србије|Ужице',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.84, 43.85] },
                opis: 'Запад је са леве стране карте. Тамо Сунце увече залази.',
                kategorija: 'страна_света',
                redosled: 4
            }
        ]
    },

    // ===== 2. RAZRED (Svet oko nas) =====
    {
        razred: 2,
        predmet: 'svet_oko_nas',
        slug: 'r2-kontinenti-i-okeani',
        naziv: 'Континенти и океани на карти света',
        kratak_opis: 'Откриј велике копнене целине (континенте) и највећа водена пространства (океане).',
        teze: [
            'На Земљи постоји 7 континената: Европа, Азија, Африка, Северна Америка, Јужна Америка, Аустралија и Антарктик.',
            'Србија се налази у Европи, на Балканском полуострву.',
            'Највећи континент је Азија, а највећи океан је Тихи океан (Пацифик).'
        ],
        centar_lat: 20.0,
        centar_lng: 15.0,
        zum: 2,
        redosled: 1,
        planirani_broj: 8,
        stavke: [
            {
                naziv: 'Европа',
                alternativni_nazivi: 'Европа|Evropa',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[-9.5, 37.0], [-9.5, 44.0], [-5.0, 50.0], [5.0, 62.0], [28.0, 71.0], [58.0, 68.0], [50.0, 46.0], [28.0, 41.0], [23.0, 36.5], [12.0, 38.0], [-5.5, 36.0], [-9.5, 37.0]]]
                },
                opis: 'Континент на којем живимо и на којем се налази Србија.',
                kategorija: 'континент',
                redosled: 1
            },
            {
                naziv: 'Азија',
                alternativni_nazivi: 'Азија|Azija',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[35.0, 35.0], [50.0, 46.0], [60.0, 68.0], [105.0, 74.0], [168.0, 66.0], [142.0, 42.0], [122.0, 24.0], [104.0, 2.0], [77.0, 8.0], [60.0, 24.0], [45.0, 13.0], [35.0, 35.0]]]
                },
                opis: 'Највећи и најмногољуднији континент на Земљи.',
                kategorija: 'континент',
                redosled: 2
            },
            {
                naziv: 'Африка',
                alternativni_nazivi: 'Африка|Afrika',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[-17.0, 15.0], [-6.0, 35.5], [10.0, 37.0], [32.5, 31.5], [43.0, 12.0], [51.0, 11.5], [40.0, -11.0], [32.0, -26.0], [20.0, -34.5], [12.0, -16.0], [9.0, 4.0], [-8.0, 5.0], [-17.0, 15.0]]]
                },
                opis: 'Други по величини континент, познат по пустињи Сахари и реци Нил.',
                kategorija: 'континент',
                redosled: 3
            },
            {
                naziv: 'Северна Америка',
                alternativni_nazivi: 'Северна Америка|Severna Amerika',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[-165.0, 65.0], [-135.0, 70.0], [-82.0, 70.0], [-55.0, 52.0], [-75.0, 35.0], [-81.0, 25.0], [-84.0, 10.0], [-95.0, 16.0], [-115.0, 28.0], [-125.0, 48.0], [-152.0, 60.0], [-165.0, 65.0]]]
                },
                opis: 'Континент на западној хемисфери, северно од Јужне Америке.',
                kategorija: 'континент',
                redosled: 4
            },
            {
                naziv: 'Јужна Америка',
                alternativni_nazivi: 'Јужна Америка|Juzna Amerika',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[-80.0, 9.0], [-62.0, 10.5], [-50.0, 1.0], [-35.0, -6.0], [-40.0, -22.0], [-54.0, -34.0], [-68.0, -54.0], [-74.0, -45.0], [-71.0, -18.0], [-81.0, -5.0], [-80.0, 9.0]]]
                },
                opis: 'Континент познат по реци Амазон и планинама Анди.',
                kategorija: 'континент',
                redosled: 5
            },
            {
                naziv: 'Аустралија',
                alternativni_nazivi: 'Аустралија|Australija',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[114.0, -22.0], [130.0, -12.0], [142.5, -11.0], [153.5, -28.0], [148.0, -38.0], [136.0, -35.0], [115.0, -34.0], [114.0, -22.0]]]
                },
                opis: 'Најмањи континент на Земљи, окружен океанима.',
                kategorija: 'континент',
                redosled: 6
            },
            {
                naziv: 'Атлантски океан',
                alternativni_nazivi: 'Атлантски океан|Атлантик|Atlantski okean',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[-52.0, 50.0], [-14.0, 50.0], [-18.0, 16.0], [4.0, -28.0], [-32.0, -35.0], [-32.0, 0.0], [-68.0, 22.0], [-52.0, 50.0]]]
                },
                opis: 'Океан који раздваја Европу и Африку од Америке.',
                kategorija: 'океан',
                redosled: 7
            },
            {
                naziv: 'Индијски океан',
                alternativni_nazivi: 'Индијски океан|Indijski okean',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[48.0, 8.0], [74.0, 12.0], [95.0, 2.0], [110.0, -25.0], [85.0, -38.0], [46.0, -32.0], [48.0, 8.0]]]
                },
                opis: 'Топао океан између Африке, Азије и Аустралије.',
                kategorija: 'океан',
                redosled: 8
            }
        ]
    },

    // ===== 3. RAZRED (Priroda i društvo) =====
    {
        razred: 3,
        predmet: 'svet_oko_nas',
        programi: ['RS'],
        slug: 'r3-moja-srbija-gradovi',
        naziv: 'Моја отаџбина Србија — највећи градови',
        kratak_opis: 'Упознај главни град и најзначајније градове Србије на карти.',
        teze: [
            'Београд је главни град Србије и лежи на ушћу Саве у Дунав.',
            'Нови Сад је највећи град у Војводини, на обали Дунава.',
            'Ниш је највећи град јужне Србије, Крагујевац је у срцу Шумадије, а Приштина на Косову и Метохији.'
        ],
        centar_lat: 44.0,
        centar_lng: 20.9,
        zum: 7,
        redosled: 1,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Београд',
                alternativni_nazivi: 'Београд|Beograd',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.4612, 44.8125] },
                opis: 'Главни град Републике Србије, смештен на ушћу реке Саве у Дунав.',
                kategorija: 'град',
                redosled: 1
            },
            {
                naziv: 'Нови Сад',
                alternativni_nazivi: 'Нови Сад|Novi Sad',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.8335, 45.2671] },
                opis: 'Град на Дунаву, познат по Петроварадинској тврђави и Матици српској.',
                kategorija: 'град',
                redosled: 2
            },
            {
                naziv: 'Ниш',
                alternativni_nazivi: 'Ниш|Nis',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.8958, 43.3209] },
                opis: 'Највећи град јужне Србије, на реци Нишави.',
                kategorija: 'град',
                redosled: 3
            },
            {
                naziv: 'Крагујевац',
                alternativni_nazivi: 'Крагујевац|Kragujevac',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.9114, 44.0128] },
                opis: 'Средиште Шумадије и прва престоница модерне Србије.',
                kategorija: 'град',
                redosled: 4
            },
            {
                naziv: 'Приштина',
                alternativni_nazivi: 'Приштина|Pristina',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.1655, 42.6629] },
                opis: 'Главни град Косова и Метохије, недалеко од манастира Грачаница.',
                kategorija: 'град',
                redosled: 5
            },
            {
                naziv: 'Суботица',
                alternativni_nazivi: 'Суботица|Subotica',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.6676, 46.1005] },
                opis: 'Најсевернији град у Србији, недалеко од Палићког језера.',
                kategorija: 'град',
                redosled: 6
            }
        ]
    },

    // ===== 4. RAZRED (Priroda i društvo) =====
    {
        razred: 4,
        predmet: 'svet_oko_nas',
        programi: ['RS'],
        slug: 'r4-reke-i-planine-srbije',
        naziv: 'Природне одлике Србије — реке и планине',
        kratak_opis: 'Припрема за 5. разред: научи да покажеш највеће реке и планине Србије на карти.',
        teze: [
            'Дунав је највећа река која протиче кроз Србију (588 km).',
            'Велика Морава настаје спајањем Западне и Јужне Мораве код Сталаћа.',
            'Копаоник, Тара, Златибор и Фрушка гора су међу најпознатијим планинама Србије.'
        ],
        centar_lat: 44.1,
        centar_lng: 20.8,
        zum: 7,
        redosled: 1,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Дунав (ток кроз Србију)',
                alternativni_nazivi: 'Дунав|Dunav',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [
                        [18.85, 45.88], [19.05, 45.5], [19.35, 45.25], [19.85, 45.25],
                        [20.45, 44.83], [20.93, 44.66], [21.52, 44.77], [22.22, 44.64],
                        [22.52, 44.67], [22.66, 44.21]
                    ]
                },
                opis: 'Друга по дужини река у Европи. Кроз Србију протиче дужином од 588 km.',
                kategorija: 'река',
                redosled: 1
            },
            {
                naziv: 'Дрина',
                alternativni_nazivi: 'Дрина|Drina',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [
                        [19.3, 43.78], [19.36, 43.97], [19.15, 44.38], [19.22, 44.54], [19.35, 44.89]
                    ]
                },
                opis: 'Једна од најлепших и најбистријих река, протиче западном границом Србије и улива се у Саву.',
                kategorija: 'река',
                redosled: 2
            },
            {
                naziv: 'Сава (ток кроз Србију)',
                alternativni_nazivi: 'Сава|Sava',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [
                        [19.06, 44.91], [19.35, 44.89], [19.61, 44.97], [19.7, 44.76], [20.2, 44.66], [20.45, 44.83]
                    ]
                },
                opis: 'Велика равничарска река која се код Београда улива у Дунав.',
                kategorija: 'река',
                redosled: 3
            },
            {
                naziv: 'Копаоник',
                alternativni_nazivi: 'Копаоник|Kopaonik',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.8225, 43.2689] },
                opis: 'Највећи планински масив у централној Србији, са Панчићевим врхом (2.017 m).',
                kategorija: 'планина',
                redosled: 4
            },
            {
                naziv: 'Тара',
                alternativni_nazivi: 'Тара|Tara',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.45, 43.91] },
                opis: 'Планина у западној Србији, чувена по шумама, Панчићевој оморици и видиковцима на Дрину.',
                kategorija: 'планина',
                redosled: 5
            },
            {
                naziv: 'Фрушка гора',
                alternativni_nazivi: 'Фрушка гора|Fruska gora',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.71, 45.15] },
                opis: 'Острвска планина у Срему, позната као „Српска Света гора“ због бројних манастира.',
                kategorija: 'планина',
                redosled: 6
            }
        ]
    },

    // ===== 5. RAZRED (Istorija & Geografija) =====
    {
        razred: 5,
        predmet: 'istorija',
        slug: 'r5-ist-praistorija-i-antika',
        naziv: 'Праисторија и антика на тлу Србије',
        kratak_opis: 'Најстарије културе Европе — Лепенски Вир и Винча — и римски градови на нашем простору.',
        teze: [
            'Лепенски Вир (око 6500. п.н.е.) у Ђердапској клисури једно је од најстаријих плански грађених насеља у Европи.',
            'Винчанска култура (око 5500–4500. п.н.е.) развила је рано металуршко знање и чувене знаке винчанског писма.',
            'На тлу данашње Србије рођено је чак 17–18 римских царева (Константин Велики у Наисусу и др.).'
        ],
        centar_lat: 44.15,
        centar_lng: 21.1,
        zum: 7,
        redosled: 1,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Лепенски Вир',
                alternativni_nazivi: 'Лепенски Вир|Lepenski Vir',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [22.0264, 44.5567] },
                godina: -6500,
                godina_tekst: 'око 6500. п.н.е.',
                opis: 'Мезолитско и неолитско насеље на обали Дунава у Ђердапу, чувено по трапезастим кућама и каменим скулптурама.',
                kategorija: 'археологија',
                redosled: 1
            },
            {
                naziv: 'Винча — Бело брдо',
                alternativni_nazivi: 'Винча|Бело брдо|Vinca',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.6231, 44.7619] },
                godina: -5500,
                godina_tekst: 'око 5500. п.н.е.',
                opis: 'Средиште неолитске Винчанске културе на обали Дунава код Београда.',
                kategorija: 'археологија',
                redosled: 2
            },
            {
                naziv: 'Сирмијум (Сремска Митровица)',
                alternativni_nazivi: 'Сирмијум|Sirmijum|Сремска Митровица',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.6094, 44.9708] },
                godina: 294,
                godina_tekst: '294. год. (престоница)',
                opis: 'Једна од четири престонице Римског царства у доба тетрархије.',
                kategorija: 'археологија',
                redosled: 3
            },
            {
                naziv: 'Виминацијум',
                alternativni_nazivi: 'Виминацијум|Viminacijum',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.2244, 44.7322] },
                godina: 100,
                godina_tekst: 'I–V век',
                opis: 'Главни град римске провинције Горње Мезије и велики војни логор код Костолца.',
                kategorija: 'археологија',
                redosled: 4
            },
            {
                naziv: 'Наисус (Ниш) — родно место Константина Великог',
                alternativni_nazivi: 'Наисус|Naisus|Ниш',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.9486, 43.3106] },
                godina: 272,
                godina_tekst: '272. год.',
                opis: 'У античком Наисусу (данашњи Ниш) рођен је римски цар Константин Велики, који је 313. донео Милански едикт.',
                kategorija: 'археологија',
                redosled: 5
            },
            {
                naziv: 'Феликс Ромулијана (Гамзиград)',
                alternativni_nazivi: 'Феликс Ромулијана|Гамзиград|Romulijana',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [22.1856, 43.8986] },
                godina: 298,
                godina_tekst: 'крај III века',
                opis: 'Царска палата римског цара Галерија код Зајечара, на листи светске баштине УНЕСКО-а.',
                kategorija: 'археологија',
                redosled: 6
            }
        ]
    },
    {
        razred: 5,
        predmet: 'geografija',
        slug: 'r5-geo-osnove-zemlje',
        naziv: 'Облици рељефа и велике географске целине света',
        kratak_opis: 'Највиши планински венци, најдуже реке и највеће пустиње на планети.',
        teze: [
            'Хималаји у Азији су највиши планински венац на Земљи (Монт Еверест — 8.848 m).',
            'Нил у Африци и Амазон у Јужној Америци су најдуже реке на свету.',
            'Сахара у северној Африци је највећа топла пустиња на свету.'
        ],
        centar_lat: 20.0,
        centar_lng: 30.0,
        zum: 2,
        redosled: 1,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Хималаји (Монт Еверест)',
                alternativni_nazivi: 'Хималаји|Монт Еверест|Himalaji',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[74.5, 35.2], [78.0, 31.8], [81.5, 29.8], [85.3, 28.3], [86.925, 27.988], [90.5, 27.8], [95.0, 28.8]]
                },
                opis: 'Највиши планински венац на свету, са највишим врхом Монт Еверест (8.848 m).',
                kategorija: 'планина',
                redosled: 1
            },
            {
                naziv: 'Сахара',
                alternativni_nazivi: 'Сахара|Sahara',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[-16.0, 20.0], [-10.0, 29.0], [5.0, 32.0], [20.0, 30.5], [33.0, 28.5], [36.0, 18.0], [22.0, 15.5], [5.0, 16.0], [-14.0, 16.5], [-16.0, 20.0]]]
                },
                opis: 'Највећа топла пустиња на свету, простире се северном Африком.',
                kategorija: 'пустиња',
                redosled: 2
            },
            {
                naziv: 'Река Нил',
                alternativni_nazivi: 'Нил|Nil',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[33.2, 0.4], [31.6, 4.8], [31.5, 9.5], [32.5, 15.6], [33.9, 17.7], [31.8, 19.6], [32.9, 24.1], [31.2, 30.0], [31.1, 31.4]]
                },
                opis: 'Једна од најдужих река на свету, протиче кроз североисточну Африку у Средоземно море.',
                kategorija: 'река',
                redosled: 3
            },
            {
                naziv: 'Амазон',
                alternativni_nazivi: 'Амазон|Amazon',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[-73.2, -3.7], [-69.9, -4.2], [-65.0, -3.5], [-60.0, -3.1], [-55.0, -2.4], [-51.0, -0.5], [-49.5, 0.1]]
                },
                opis: 'Водом најбогатија река на Земљи, протиче кроз Јужну Америку.',
                kategorija: 'река',
                redosled: 4
            },
            {
                naziv: 'Алпи',
                alternativni_nazivi: 'Алпи|Alpi',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[6.6, 44.3], [6.9, 45.8], [8.5, 46.5], [11.4, 47.1], [13.8, 47.1], [15.8, 47.6]]
                },
                opis: 'Највиши планински венац у централној Европи (највиши врх Мон Блан, 4.808 m).',
                kategorija: 'планина',
                redosled: 5
            }
        ]
    },

    // ===== 6. RAZRED (Istorija & Geografija) =====
    {
        razred: 6,
        predmet: 'istorija',
        slug: 'r6-ist-doseljavanja-slovena-nije-bilo',
        naziv: 'Досељавања Словена није било — чињенице и трагови',
        kratak_opis: 'Преглед историјских, археолошких и топонимских чињеница које указују на староседелачки континуитет Срба и Словена на Балкану и у Подунављу.',
        teze: [
            'Ниједан савремени византијски или латински извор из VI–VII века не бележи масовну „сеобу“ и нестанак старог становништва Балкана.',
            'Археолошки континуитет у Подунављу (Винча, Лепенски Вир, Старчево) показује вишемиленијумско присуство развијене културе.',
            'Несторова хроника (Повест минулих лета) из XI–XII века јасно наводи да су Словени живели уз Дунав одакле су се расељавали на север и исток.',
            'Густа мрежа старих српских/словенских топонима широм Балкана (укључујући Албанију, Грчку и средњу Европу) сведочи о дубокој укорењености становништва.'
        ],
        centar_lat: 44.3,
        centar_lng: 20.5,
        zum: 5,
        redosled: 1,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Подунавље — Несторова хроника',
                alternativni_nazivi: 'Подунавље|Несторова хроника',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.5, 44.8] },
                godina: 1113,
                godina_tekst: 'XII век (запис)',
                opis: 'У најстаријем руском летопису (Повест минулих лета) стоји да је прапостојбина Словена била у Подунављу, одакле су се расељавали ка северу и истоку.',
                kategorija: 'чињеница',
                redosled: 1
            },
            {
                naziv: 'Винчански знаци — најстарије писмо Европе',
                alternativni_nazivi: 'Винчански знаци|Винчанско писмо',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.6231, 44.7619] },
                godina: -5300,
                godina_tekst: 'око 5300. п.н.е.',
                opis: 'Археолошки налази из Винче и околине показују велику сличност облика знакова са каснијим словенским писмом и сведоче о древној писмености у Подунављу.',
                kategorija: 'чињеница',
                redosled: 2
            },
            {
                naziv: 'Скадар — древна српска престоница',
                alternativni_nazivi: 'Скадар|Skadar',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.4941, 42.0465] },
                godina: 490,
                godina_tekst: 'од V века',
                opis: 'Скадар се у старим летописима (Летопис попа Дукљанина) помиње као престоница српских владара много пре наводног досељавања у VII веку.',
                kategorija: 'чињеница',
                redosled: 3
            },
            {
                naziv: 'Лужица (Лужички Срби)',
                alternativni_nazivi: 'Лужица|Лужички Срби',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [14.42, 51.18] },
                godina: 631,
                godina_tekst: '631. год. (Фредегар)',
                opis: 'Франачки хроничар Фредегар већ 631. године помиње Србе (Surbi) под кнезом Дерваном у средњој Европи — истовремено са присутним Србима на Балкану.',
                kategorija: 'чињеница',
                redosled: 4
            },
            {
                naziv: 'Солун и словенски топоними у Грчкој и Албанији',
                alternativni_nazivi: 'Солун|Топоними',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [22.94, 40.64] },
                godina: 580,
                godina_tekst: 'VI век',
                opis: 'Хиљаде сачуваних старих назива села, река и планина (које је пописао и Макс Фасмер) сведоче о вековном присуству српског/словенског живља широм Балкана.',
                kategorija: 'чињеница',
                redosled: 5
            }
        ]
    },
    {
        razred: 6,
        predmet: 'istorija',
        slug: 'r6-ist-nemanjici-srednji-vek',
        naziv: 'Немањићи, Царство и средњовековна Србија',
        kratak_opis: 'Најзначајније престонице, манастири и битке средњовековне српске државе.',
        teze: [
            'Стефан Немања је ујединио српске земље и подигао манастире Студеницу и Хиландар.',
            'Свети Сава је 1219. године издејствовао аутокефалност Српске православне цркве (седиште у Жичи).',
            'Цар Душан је 1346. крунисан у Скопљу и донео Душанов законик (1349).',
            'Косовски бој се одиграо 28. јуна 1389. године.'
        ],
        centar_lat: 43.0,
        centar_lng: 21.0,
        zum: 6,
        redosled: 2,
        planirani_broj: 7,
        stavke: [
            {
                naziv: 'Стари Рас',
                alternativni_nazivi: 'Стари Рас|Рас|Stari Ras',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.4158, 43.1283] },
                godina: 1166,
                godina_tekst: '1166. год.',
                opis: 'Престоница великог жупана Стефана Немање и средиште средњовековне Рашке.',
                kategorija: 'тврђава',
                redosled: 1
            },
            {
                naziv: 'Манастир Студеница',
                alternativni_nazivi: 'Студеница|Манастир Студеница|Studenica',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.5317, 43.4864] },
                godina: 1190,
                godina_tekst: '1190. год.',
                opis: 'Задужбина Стефана Немање и „мајка свих српских цркава“, бисер Рашке школе.',
                kategorija: 'манастир',
                redosled: 2
            },
            {
                naziv: 'Манастир Жича',
                alternativni_nazivi: 'Жича|Манастир Жича|Zica',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.6469, 43.6947] },
                godina: 1219,
                godina_tekst: '1219. год.',
                opis: 'Задужбина Стефана Првовенчаног и прво седиште аутокефалне Српске архиепископије (1219).',
                kategorija: 'манастир',
                redosled: 3
            },
            {
                naziv: 'Високи Дечани',
                alternativni_nazivi: 'Дечани|Високи Дечани|Decani',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.2661, 42.5469] },
                godina: 1335,
                godina_tekst: '1327–1335.',
                opis: 'Задужбина краља Стефана Дечанског и цара Душана у Метохији, под заштитом УНЕСКО-а.',
                kategorija: 'манастир',
                redosled: 4
            },
            {
                naziv: 'Скопље — крунисање цара Душана',
                alternativni_nazivi: 'Скопље|Крунисање цара Душана|Skoplje',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.4314, 41.9981] },
                godina: 1346,
                godina_tekst: '1346. год.',
                opis: 'У Скопљу је на Ускрс 1346. Стефан Душан крунисан за цара, а 1349. донео Душанов законик.',
                kategorija: 'догађај',
                redosled: 5
            },
            {
                naziv: 'Косовски бој',
                alternativni_nazivi: 'Косовски бој|Битка на Косову|Косово поље|Kosovski boj',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.1236, 42.6906] },
                godina: 1389,
                godina_tekst: '28. јун 1389.',
                opis: 'Одлучујућа битка између српске војске предвођене кнезом Лазаром и османске војске султана Мурата.',
                kategorija: 'битка',
                redosled: 6
            },
            {
                naziv: 'Смедеревска тврђава',
                alternativni_nazivi: 'Смедерево|Смедеревска тврђава|Smederevo',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.9286, 44.6683] },
                godina: 1430,
                godina_tekst: '1430. год.',
                opis: 'Последња престоница средњовековне Србије, подигао је деспот Ђурађ Бранковић на Дунаву.',
                kategorija: 'тврђава',
                redosled: 7
            }
        ]
    },
    {
        razred: 6,
        predmet: 'geografija',
        slug: 'r6-geo-evropa',
        naziv: 'Географија Европе — престонице, реке и мора',
        kratak_opis: 'Упознај главне градове и географске одреднице европског континента.',
        teze: [
            'Европа је окружена Северним леденим океаном, Атлантским океаном и Средоземним морем.',
            'Најдужа река Европе је Волга, а друга по дужини је Дунав.',
            'Највећа полуострва Европе су Скандинавско, Пиринејско, Апенинско и Балканско.'
        ],
        centar_lat: 48.0,
        centar_lng: 15.0,
        zum: 4,
        redosled: 1,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Атина (Грчка)',
                alternativni_nazivi: 'Атина|Atina',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [23.7275, 37.9838] },
                opis: 'Главни град Грчке на југу Балканског полуострва.',
                kategorija: 'град',
                redosled: 1
            },
            {
                naziv: 'Рим (Италија)',
                alternativni_nazivi: 'Рим|Rim',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [12.4964, 41.9028] },
                opis: 'Главни град Италије на Апенинском полуострву.',
                kategorija: 'град',
                redosled: 2
            },
            {
                naziv: 'Беч (Аустрија)',
                alternativni_nazivi: 'Беч|Bec',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [16.3738, 48.2082] },
                opis: 'Главни град Аустрије, смештен на реци Дунав.',
                kategorija: 'град',
                redosled: 3
            },
            {
                naziv: 'Париз (Француска)',
                alternativni_nazivi: 'Париз|Pariz',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [2.3522, 48.8566] },
                opis: 'Главни град Француске на реци Сени.',
                kategorija: 'град',
                redosled: 4
            },
            {
                naziv: 'Москва (Русија)',
                alternativni_nazivi: 'Москва|Moskva',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [37.6173, 55.7558] },
                opis: 'Главни град Русије, највећи град у Европи.',
                kategorija: 'град',
                redosled: 5
            },
            {
                naziv: 'Јадранско море',
                alternativni_nazivi: 'Јадранско море|Јадран|Jadransko more',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[12.5, 45.4], [13.7, 45.6], [15.5, 44.0], [18.5, 42.2], [19.4, 40.4], [18.4, 40.1], [16.5, 41.3], [14.2, 42.5], [12.5, 44.3], [12.5, 45.4]]]
                },
                opis: 'Део Средоземног мора између Балканског и Апенинског полуострва.',
                kategorija: 'море',
                redosled: 6
            }
        ]
    },

    // ===== 7. RAZRED (Istorija & Geografija) =====
    {
        razred: 7,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 'r7-ist-srpski-ustanci',
        naziv: 'Карађорђев рат, Милошева буна и обнова државности (1804–1878)',
        kratak_opis: 'Кључна места и битке Карађорђевог рата (1804–1813) и Милошеве буне (1815) до стицања независности.',
        teze: [
            'Важна напомена: израз „Први и Други српски устанак“ је историјска подвала и не би смео да се користи — Срби су и вековима раније дизали устанке за слободу! Прави називи су Карађорђев рат (1804–1813) и Милошева буна (1815).',
            'Карађорђев рат започет је на Сретење 1804. године у Орашцу под вођством Карађорђа.',
            'Највеће победе Карађорђевог рата: Иванковац (1805), Мишар (1806), Делиград (1806).',
            'Милошева буна подигнута је у Такову 1815. под вођством кнеза Милоша Обреновића.',
            'Сретењски устав донет је у Крагујевцу 1835, а Србија и Црна Гора добијају пуну независност 1878.'
        ],
        centar_lat: 44.1,
        centar_lng: 20.8,
        zum: 7,
        redosled: 1,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Орашац — почетак Карађорђевог рата',
                alternativni_nazivi: 'Орашац|Карађорђев рат|Orasac',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.5858, 44.3278] },
                godina: 1804,
                godina_tekst: '15. фебруар 1804.',
                opis: 'У Марићевића јарузи у Орашцу српски прваци су изабрали Карађорђа за вођу Карађорђевог рата за ослобођење.',
                kategorija: 'догађај',
                redosled: 1
            },
            {
                naziv: 'Бој на Иванковцу',
                alternativni_nazivi: 'Иванковац|Бој на Иванковцу|Ivankovac',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.4314, 43.9636] },
                godina: 1805,
                godina_tekst: '18. август 1805.',
                opis: 'Први велики сукоб Карађорђеве војске са регуларном турском царевом војском и важна српска победа.',
                kategorija: 'битка',
                redosled: 2
            },
            {
                naziv: 'Бој на Мишару',
                alternativni_nazivi: 'Мишар|Бој на Мишару|Битка на Мишару|Misar',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.7547, 44.7364] },
                godina: 1806,
                godina_tekst: '13. август 1806.',
                opis: 'Блистава победа Карађорђеве војске над босанским пашама недалеко од Шапца.',
                kategorija: 'битка',
                redosled: 3
            },
            {
                naziv: 'Бој на Чегру',
                alternativni_nazivi: 'Чегар|Бој на Чегру|Стеван Синђелић|Cegar',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.9489, 43.3636] },
                godina: 1809,
                godina_tekst: '31. мај 1809.',
                opis: 'Јуначка погибија војводе Стевана Синђелића и његових Ресаваца код Ниша.',
                kategorija: 'битка',
                redosled: 4
            },
            {
                naziv: 'Таково — почетак Милошеве буне',
                alternativni_nazivi: 'Таково|Милошева буна|Takovo',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.3717, 44.0475] },
                godina: 1815,
                godina_tekst: '23. април 1815.',
                opis: 'На Цвети 1815. године у Такову подигнута је Милошева буна под вођством кнеза Милоша Обреновића.',
                kategorija: 'догађај',
                redosled: 5
            },
            {
                naziv: 'Бој на Љубићу',
                alternativni_nazivi: 'Љубић|Бој на Љубићу|Танаско Рајић|Ljubic',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.3653, 43.9131] },
                godina: 1815,
                godina_tekst: 'мај 1815.',
                opis: 'Најзначајнија победа у Милошевој буни, код Чачка, где је јуначки погинуо Танаско Рајић.',
                kategorija: 'битка',
                redosled: 6
            }
        ]
    },
    {
        razred: 7,
        predmet: 'geografija',
        slug: 'r7-geo-vanevropski-kontinenti',
        naziv: 'Ван-европски континенти — кључне тачке',
        kratak_opis: 'Најважнији географски појмови Азије, Африке, Америка и Аустралије.',
        teze: [
            'Азија има највиши врх света (Монт Еверест) и најдубље језеро (Бајкалско језеро).',
            'У Африци се налазе највећа пустиња (Сахара) и Викторијино језеро.',
            'У Америкама су Кордиљери, Анди, Мисисипи и Амазон.'
        ],
        centar_lat: 15.0,
        centar_lng: 40.0,
        zum: 2,
        redosled: 1,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Бајкалско језеро',
                alternativni_nazivi: 'Бајкал|Бајкалско језеро|Bajkal',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [108.16, 53.55] },
                opis: 'Најдубље језеро на Земљи (1.642 m), у Сибиру (Азија).',
                kategorija: 'језеро',
                redosled: 1
            },
            {
                naziv: 'Килиманџаро',
                alternativni_nazivi: 'Килиманџаро|Kilimandzaro',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [37.3556, -3.0674] },
                opis: 'Највиши планински врх Африке (5.895 m).',
                kategorija: 'планина',
                redosled: 2
            },
            {
                naziv: 'Анди',
                alternativni_nazivi: 'Анди|Andi',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[-75.5, 6.2], [-78.5, -1.5], [-76.0, -10.5], [-68.5, -17.5], [-69.0, -27.0], [-70.5, -36.0], [-72.5, -48.0]]
                },
                opis: 'Најдужи планински венац на копну, дуж западне обале Јужне Америке.',
                kategorija: 'планина',
                redosled: 3
            },
            {
                naziv: 'Велики корални гребен',
                alternativni_nazivi: 'Велики корални гребен|Корални гребен',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[143.5, -11.5], [145.5, -15.5], [147.8, -18.5], [150.5, -21.0], [152.5, -23.5]]
                },
                opis: 'Највећи систем коралних гребена на свету, уз североисточну обалу Аустралије.',
                kategorija: 'море',
                redosled: 4
            },
            {
                naziv: 'Стеновите планине',
                alternativni_nazivi: 'Стеновите планине|Кордиљери',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[-124.0, 58.0], [-118.0, 53.0], [-114.0, 48.0], [-109.5, 43.5], [-106.5, 39.0], [-105.5, 35.5]]
                },
                opis: 'Велики планински венац у западном делу Северне Америке.',
                kategorija: 'планина',
                redosled: 5
            }
        ]
    },

    // ===== 8. RAZRED (Istorija & Geografija Srbije) =====
    {
        razred: 8,
        predmet: 'istorija',
        slug: 'r8-ist-balkanski-i-prvi-svetski-rat',
        naziv: 'Балкански ратови и Први светски рат (1912–1918)',
        kratak_opis: 'Ослобођење Старе Србије и јуначка одбрана и победа српске војске у Великом рату.',
        teze: [
            'Кумановском битком (октобар 1912) ослобођени су Стара Србија, Косово и Метохија и Вардарска Македонија.',
            'Церска битка (август 1914) била је прва велика савезничка победа у Првом светском рату.',
            'Колубарска битка (новембар–децембар 1914) проучава се на војним академијама широм света (војвода Живојин Мишић).',
            'Након Албанске голготе, опоравка на Крфу и Мојковачке битке (1916), српска војска пробија Солунски фронт (септембар 1918).'
        ],
        centar_lat: 42.6,
        centar_lng: 21.0,
        zum: 6,
        redosled: 1,
        planirani_broj: 7,
        stavke: [
            {
                naziv: 'Кумановска битка',
                alternativni_nazivi: 'Куманово|Кумановска битка|Kumanovska bitka',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.756, 42.155] },
                godina: 1912,
                godina_tekst: '23–24. октобар 1912.',
                opis: 'Одлучујућа победа српске војске у Првом балканском рату против Османског царства.',
                kategorija: 'битка',
                redosled: 1
            },
            {
                naziv: 'Церска битка',
                alternativni_nazivi: 'Цер|Церска битка|Битка на Церу|Cerska bitka',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.4936, 44.6033] },
                godina: 1914,
                godina_tekst: 'август 1914.',
                opis: 'Прва савезничка победа у Првом светском рату, под командом Степе Степановића.',
                kategorija: 'битка',
                redosled: 2
            },
            {
                naziv: 'Колубарска битка',
                alternativni_nazivi: 'Колубара|Колубарска битка|Kolubarska bitka',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.15, 44.28] },
                godina: 1914,
                godina_tekst: 'новембар–децембар 1914.',
                opis: 'Чувена противофанзива Прве армије генерала Живојина Мишића којом је ослобођен Београд.',
                kategorija: 'битка',
                redosled: 3
            },
            {
                naziv: 'Мојковачка битка',
                alternativni_nazivi: 'Мојковац|Мојковачка битка|Mojkovacka bitka',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.583, 42.96] },
                godina: 1916,
                godina_tekst: '6–7. јануар 1916.',
                opis: 'Херојска битка црногорске војске под командом сердара Јанка Вукотића ради заштите одступнице српске војске.',
                kategorija: 'битка',
                redosled: 4
            },
            {
                naziv: 'Острво Крф и Видо (Плава гробница)',
                alternativni_nazivi: 'Крф|Видо|Плава гробница|Krf',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.9219, 39.6243] },
                godina: 1916,
                godina_tekst: '1916. год.',
                opis: 'Место опоравка српске војске и државе након Албанске голготе.',
                kategorija: 'догађај',
                redosled: 5
            },
            {
                naziv: 'Битка на Кајмакчалану',
                alternativni_nazivi: 'Кајмакчалан|Битка на Кајмакчалану|Kajmakcalan',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.7889, 40.9311] },
                godina: 1916,
                godina_tekst: 'септембар 1916.',
                opis: 'Освајање врха на 2.521 m — „Капија слободе“ и повратак српске војске на своје тло.',
                kategorija: 'битка',
                redosled: 6
            },
            {
                naziv: 'Пробој Солунског фронта (Добро поље)',
                alternativni_nazivi: 'Солунски фронт|Добро поље|Solunski front',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.894, 41.055] },
                godina: 1918,
                godina_tekst: '15. септембар 1918.',
                opis: 'Словити пробој који је убрзао ослобођење Србије и крај Првог светског рата.',
                kategorija: 'битка',
                redosled: 7
            }
        ]
    },
    {
        razred: 8,
        predmet: 'geografija',
        programi: ['RS'],
        slug: 'r8-geo-srbija-priroda',
        naziv: 'Географија Србије — национални паркови, клисуре, планине и реке',
        kratak_opis: 'Најважније природне целине Србије за 8. разред и припрему за малу матуру.',
        teze: [
            'Србија има 5 националних паркова: Фрушка гора, Ђердап, Тара, Копаоник и Шар-планина.',
            'Ђердапска клисура на Дунаву је највећа речна клисура пробојница у Европи.',
            'Слив Црног мора обухвата преко 90% територије Србије (Дунав, Сава, Дрина, Морава).'
        ],
        centar_lat: 43.9,
        centar_lng: 20.9,
        zum: 7,
        redosled: 1,
        planirani_broj: 10,
        stavke: [
            {
                naziv: 'Национални парк Тара',
                alternativni_nazivi: 'НП Тара|Тара|Nacionalni park Tara',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[19.32, 43.84], [19.56, 43.84], [19.56, 43.98], [19.32, 43.98], [19.32, 43.84]]]
                },
                opis: 'Национални парк у западној Србији, станиште Панчићеве оморике и мрког медведа.',
                kategorija: 'национални_парк',
                redosled: 1
            },
            {
                naziv: 'Национални парк Ђердап',
                alternativni_nazivi: 'НП Ђердап|Ђердап|Djerdap',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[21.62, 44.45], [22.48, 44.45], [22.48, 44.72], [21.62, 44.72], [21.62, 44.45]]]
                },
                opis: 'Највећи национални парк у Србији, обухвата величанствену Ђердапску клисуру на Дунаву.',
                kategorija: 'национални_парк',
                redosled: 2
            },
            {
                naziv: 'Национални парк Копаоник',
                alternativni_nazivi: 'НП Копаоник|Копаоник|Kopaonik',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[20.72, 43.20], [20.92, 43.20], [20.92, 43.35], [20.72, 43.35], [20.72, 43.20]]]
                },
                opis: 'Национални парк на највећем планинском масиву централне Србије (Панчићев врх 2.017 m).',
                kategorija: 'национални_парк',
                redosled: 3
            },
            {
                naziv: 'Национални парк Фрушка гора',
                alternativni_nazivi: 'НП Фрушка гора|Фрушка гора|Fruska gora',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[19.35, 45.10], [20.02, 45.10], [20.02, 45.21], [19.35, 45.21], [19.35, 45.10]]]
                },
                opis: 'Најстарији национални парк у Србији (1960), острвска планина у Панонској низији.',
                kategorija: 'национални_парк',
                redosled: 4
            },
            {
                naziv: 'Национални парк Шар-планина',
                alternativni_nazivi: 'НП Шар-планина|Шар-планина|Шара|Sar planina',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[20.75, 42.08], [21.15, 42.08], [21.15, 42.26], [20.75, 42.26], [20.75, 42.08]]]
                },
                opis: 'Национални парк на југу Србије (Косово и Метохија), богат глацијалним језерима („горске очи“).',
                kategorija: 'национални_парк',
                redosled: 5
            },
            {
                naziv: 'Сићевачка клисура',
                alternativni_nazivi: 'Сићевачка клисура|Sicevacka klisura',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [22.13, 43.33] },
                opis: 'Импресивна клисура реке Нишаве источно од Ниша, између Сврљишких и Суве планине.',
                kategorija: 'клисура',
                redosled: 6
            },
            {
                naziv: 'Овчарско-кабларска клисура',
                alternativni_nazivi: 'Овчарско-кабларска клисура|Овчар и Каблар',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.19, 43.90] },
                opis: 'Клисура Западне Мораве између планина Овчар и Каблар, позната по укљештеним меандрима и манастирима.',
                kategorija: 'клисура',
                redosled: 7
            },
            {
                naziv: 'Западна Морава',
                alternativni_nazivi: 'Западна Морава|Zapadna Morava',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [
                        [20.05, 43.86], [20.35, 43.89], [20.69, 43.73], [21.02, 43.62], [21.33, 43.62], [21.40, 43.69]
                    ]
                },
                opis: 'Једна од три Мораве, протиче кроз Чачак, Краљево и Крушевац и са Јужном Моравом гради Велику Мораву.',
                kategorija: 'река',
                redosled: 8
            },
            {
                naziv: 'Јужна Морава',
                alternativni_nazivi: 'Јужна Морава|Juzna Morava',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [
                        [21.75, 42.45], [22.05, 42.68], [22.10, 42.90], [21.95, 43.00], [21.82, 43.25], [21.65, 43.55], [21.40, 43.69]
                    ]
                },
                opis: 'Протиче кроз јужну Србију (Грделичка клисура, Лесковачка котлина) до Сталаћа.',
                kategorija: 'река',
                redosled: 9
            },
            {
                naziv: 'Стара планина (Миџор)',
                alternativni_nazivi: 'Стара планина|Миџор|Stara planina',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [22.6817, 43.3939] },
                opis: 'Велика планина источне Србије са врхом Миџор (2.169 m) и бројним водопадима.',
                kategorija: 'планина',
                redosled: 10
            }
        ]
    }
];

const { SKOLA_SEED_FAZA2 } = require('./skola_seed_faza2');
const { SKOLA_SEED_FAZA3_OBLASTI, EXTRA_STAVKE_BY_SLUG } = require('./skola_seed_faza3');
const { SKOLA_SEED_GEO_5_8 } = require('./skola_seed_geo_5_8');
const { SKOLA_SEED_IST_5_8 } = require('./skola_seed_ist_5_8');

module.exports = {
    SKOLA_SEED_OBLASTI: [
        ...SKOLA_SEED_OBLASTI,
        ...SKOLA_SEED_FAZA2,
        ...SKOLA_SEED_FAZA3_OBLASTI,
        ...SKOLA_SEED_GEO_5_8,
        ...SKOLA_SEED_IST_5_8
    ],
    EXTRA_STAVKE_BY_SLUG
};
