// Phase 2 curated curriculum additions:
// - Republika Srpska (SRP), Crna Gora (CG), Makedonija / Stara Srbija (MK)
// - High School (Srednja škola: razred 9=I, 10=II, 11=III, 12=IV)

const SKOLA_SEED_FAZA2 = [
    // ===== REPUBLIKA SRPSKA (SRP) =====
    {
        razred: 3,
        predmet: 'svet_oko_nas',
        programi: ['SRP'],
        slug: 'r3-srp-gradovi',
        naziv: 'Република Српска — највећи градови',
        kratak_opis: 'Упознај најзначајније градове Републике Српске од Крајине и Семберије до Херцеговине.',
        teze: [
            'Бања Лука је највећи град и административно средиште Републике Српске, на реци Врбас.',
            'Бијељина је средиште Семберије, а Требиње најпознатији град Херцеговине, на реци Требишњици.',
            'Приједор, Добој и Источно Сарајево су важни регионални центри Српске.'
        ],
        centar_lat: 44.15,
        centar_lng: 17.9,
        zum: 7,
        redosled: 2,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Бања Лука',
                alternativni_nazivi: 'Бања Лука|Бањалука|Banja Luka',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [17.191, 44.7722] },
                opis: 'Највећи град Републике Српске, на реци Врбас, познат по тврђави Кастел.',
                kategorija: 'град',
                redosled: 1
            },
            {
                naziv: 'Бијељина',
                alternativni_nazivi: 'Бијељина|Bijeljina',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.2144, 44.7569] },
                opis: 'Највећи град Семберије на североистоку Српске, између Саве и Дрине.',
                kategorija: 'град',
                redosled: 2
            },
            {
                naziv: 'Требиње',
                alternativni_nazivi: 'Требиње|Trebinje',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.3436, 42.7119] },
                opis: 'Најјужнији град Републике Српске, град Јована Дучића и манастира Тврдош и Херцеговачке Грачанице.',
                kategorija: 'град',
                redosled: 3
            },
            {
                naziv: 'Приједор',
                alternativni_nazivi: 'Приједор|Prijedor',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [16.714, 44.9799] },
                opis: 'Град на реци Сани, у подножју планине Козаре.',
                kategorija: 'град',
                redosled: 4
            },
            {
                naziv: 'Добој',
                alternativni_nazivi: 'Добој|Doboj',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.087, 44.7318] },
                opis: 'Важна саобраћајна раскрсница на реци Босни, познат по средњовековној тврђави Градина.',
                kategorija: 'град',
                redosled: 5
            },
            {
                naziv: 'Источно Сарајево',
                alternativni_nazivi: 'Источно Сарајево|Пале|Istocno Sarajevo',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.382, 43.825] },
                opis: 'Град у подножју Јахорине и Романије.',
                kategorija: 'град',
                redosled: 6
            }
        ]
    },
    {
        razred: 6,
        predmet: 'istorija',
        programi: ['SRP'],
        slug: 'r6-ist-srp-srednjovekovna-bosna-hercegovina',
        naziv: 'Средњовековна Босна, Херцеговина и српске задужбине',
        kratak_opis: 'Краљ Твртко I Котроманић, херцег Стефан Вукчић Косача и древни манастири у Српској.',
        teze: [
            'Бан Твртко I Котроманић крунисан је 1377. у манастиру Милешеви за краља Срба, Босне, Поморја и Западних страна.',
            'Херцег Стефан Вукчић Косача узео је 1448. титулу „херцег од Светог Саве“, по чему је Херцеговина добила име.',
            'Манастири Тврдош, Житомислић, Озрен, Тавна и Моштаница чувари су духовности и писмености.'
        ],
        centar_lat: 43.8,
        centar_lng: 18.2,
        zum: 7,
        redosled: 3,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Манастир Милешева — крунисање краља Твртка I',
                alternativni_nazivi: 'Милешева|Твртко|Mileseva',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.709, 43.372] },
                godina: 1377,
                godina_tekst: '1377. год.',
                opis: 'На гробу Светог Саве у Милешеви, Твртко I је крунисан за краља Срба и Босне.',
                kategorija: 'манастир',
                redosled: 1
            },
            {
                naziv: 'Херцег Нови (Свети Стефан) — задужбина Твртка I',
                alternativni_nazivi: 'Херцег Нови|Свети Стефан|Herceg Novi',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.5375, 42.453] },
                godina: 1382,
                godina_tekst: '1382. год.',
                opis: 'Град на улазу у Боку Которску који је основао краљ Твртко I 1382. године.',
                kategorija: 'тврђава',
                redosled: 2
            },
            {
                naziv: 'Манастир Тврдош',
                alternativni_nazivi: 'Тврдош|Манастир Тврдош|Tvrdos',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.293, 42.719] },
                godina: 1509,
                godina_tekst: 'XV–XVI век',
                opis: 'Древни херцеговачки манастир на Требишњици у којем се замонашио Свети Василије Острошки.',
                kategorija: 'манастир',
                redosled: 3
            },
            {
                naziv: 'Манастир Озрен',
                alternativni_nazivi: 'Озрен|Манастир Озрен|Ozren',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.278, 44.602] },
                godina: 1284,
                godina_tekst: 'крај XIII века',
                opis: 'По предању задужбина краља Драгутина Немањића на планини Озрен.',
                kategorija: 'манастир',
                redosled: 4
            },
            {
                naziv: 'Манастир Добрун',
                alternativni_nazivi: 'Добрун|Манастир Добрун|Dobrun',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.397, 43.757] },
                godina: 1343,
                godina_tekst: '1343. год.',
                opis: 'Један од најстаријих манастира у данашњој Републици Српској, у кањону Рзава код Вишеграда.',
                kategorija: 'манастир',
                redosled: 5
            },
            {
                naziv: 'Бобовац — престоница Котроманића',
                alternativni_nazivi: 'Бобовац|Bobovac',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.258, 44.129] },
                godina: 1350,
                godina_tekst: 'XIV–XV век',
                opis: 'Утврђени краљевски град и седиште средњовековне босанске државе Котроманића.',
                kategorija: 'тврђава',
                redosled: 6
            }
        ]
    },
    {
        razred: 8,
        predmet: 'geografija',
        programi: ['SRP'],
        slug: 'r8-geo-srp-priroda',
        naziv: 'Географија Републике Српске — реке, планине и паркови',
        kratak_opis: 'Највеће реке, планине и национални паркови Републике Српске.',
        teze: [
            'Највиши врх Републике Српске је Маглић (2.386 m) у Националном парку Сутјеска, где се налази и прашума Перућица.',
            'Главне реке Српске су Дрина, Врбас, Босна, Уна, Сана и Требишњица.',
            'Национални паркови Српске су Сутјеска, Козара и Дрина.'
        ],
        centar_lat: 44.1,
        centar_lng: 18.0,
        zum: 7,
        redosled: 2,
        planirani_broj: 7,
        stavke: [
            {
                naziv: 'Река Врбас',
                alternativni_nazivi: 'Врбас|Vrbas',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[17.45, 44.0], [17.27, 44.34], [17.16, 44.58], [17.19, 44.77], [17.52, 45.10]]
                },
                opis: 'Брза планинска река која протиче кроз Јајце и Бању Луку и улива се у Саву.',
                kategorija: 'река',
                redosled: 1
            },
            {
                naziv: 'Река Босна',
                alternativni_nazivi: 'Босна|Bosna',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[18.27, 43.82], [18.17, 44.0], [17.9, 44.2], [18.09, 44.73], [18.46, 45.06]]
                },
                opis: 'Велика река која протиче кроз Добој и Шамац и улива се у Саву.',
                kategorija: 'река',
                redosled: 2
            },
            {
                naziv: 'Национални парк Сутјеска (Маглић и Перућица)',
                alternativni_nazivi: 'Сутјеска|НП Сутјеска|Маглић|Перућица|Sutjeska',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[18.58, 43.24], [18.80, 43.24], [18.80, 43.42], [18.58, 43.42], [18.58, 43.24]]]
                },
                opis: 'Најстарији национални парк у Српској, са највишим врхом Маглић (2.386 m) и прашумом Перућицом.',
                kategorija: 'национални_парк',
                redosled: 3
            },
            {
                naziv: 'Национални парк Козара',
                alternativni_nazivi: 'Козара|НП Козара|Kozara',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[16.78, 44.96], [17.05, 44.96], [17.05, 45.08], [16.78, 45.08], [16.78, 44.96]]]
                },
                opis: 'Шумовита планина и национални парк између Саве, Уне, Сане и Врбаса.',
                kategorija: 'национални_парк',
                redosled: 4
            },
            {
                naziv: 'Јахорина',
                alternativni_nazivi: 'Јахорина|Jahorina',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.567, 43.736] },
                opis: 'Олимпијска планина изнад Пала и Источног Сарајева (врх Огорјелица 1.916 m).',
                kategorija: 'планина',
                redosled: 5
            },
            {
                naziv: 'Река Требишњица',
                alternativni_nazivi: 'Требишњица|Trebisnjica',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[18.43, 42.87], [18.35, 42.71], [18.18, 42.78], [17.95, 42.90]]
                },
                opis: 'Чувена херцеговачка река понорница која протиче кроз Требиње.',
                kategorija: 'река',
                redosled: 6
            },
            {
                naziv: 'Национални парк Дрина (Сребреница)',
                alternativni_nazivi: 'НП Дрина|Дрина',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[19.22, 43.95], [19.42, 43.95], [19.42, 44.08], [19.22, 44.08], [19.22, 43.95]]]
                },
                opis: 'Национални парк на левој обали Дрине, прекопута НП Тара, станиште Панчићеве оморике.',
                kategorija: 'национални_парк',
                redosled: 7
            }
        ]
    },

    // ===== CRNA GORA (CG) =====
    {
        razred: 3,
        predmet: 'svet_oko_nas',
        programi: ['CG'],
        slug: 'r3-cg-gradovi',
        naziv: 'Црна Гора — значајни градови',
        kratak_opis: 'Упознај главни град, историјску престоницу и приморске и планинске градове Црне Горе.',
        teze: [
            'Подгорица је главни и највећи град Црне Горе, на реци Морачи.',
            'Цетиње је историјска престоница испод планине Ловћен.',
            'Никшић је други по величини град, а Котор, Бар и Будва су значајни приморски градови.'
        ],
        centar_lat: 42.65,
        centar_lng: 19.25,
        zum: 8,
        redosled: 3,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Подгорица',
                alternativni_nazivi: 'Подгорица|Podgorica',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.2594, 42.4304] },
                opis: 'Главни град Црне Горе, смештен у Зетској равници на рекама Морачи и Рибници.',
                kategorija: 'град',
                redosled: 1
            },
            {
                naziv: 'Цетиње',
                alternativni_nazivi: 'Цетиње|Cetinje',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.924, 42.391] },
                opis: 'Историјска престоница Црне Горе у подножју Ловћена, седиште Цетињског манастира и Биљарде.',
                kategorija: 'град',
                redosled: 2
            },
            {
                naziv: 'Никшић',
                alternativni_nazivi: 'Никшић|Niksic',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.9445, 42.7731] },
                opis: 'Други по величини град у Црној Гори, у Никшићком пољу.',
                kategorija: 'град',
                redosled: 3
            },
            {
                naziv: 'Котор',
                alternativni_nazivi: 'Котор|Kotor',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.7712, 42.4247] },
                opis: 'Древни приморски град у Боки Которској, на листи светске баштине УНЕСКО-а.',
                kategorija: 'град',
                redosled: 4
            },
            {
                naziv: 'Бар',
                alternativni_nazivi: 'Бар|Bar',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.0984, 42.0931] },
                opis: 'Највећа лука Црне Горе, познат по Старом Бару и Старој маслини.',
                kategorija: 'град',
                redosled: 5
            },
            {
                naziv: 'Пљевља',
                alternativni_nazivi: 'Пљевља|Pljevlja',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.3584, 43.3567] },
                opis: 'Најсевернији град Црне Горе, познат по манастиру Свете Тројице.',
                kategorija: 'град',
                redosled: 6
            }
        ]
    },
    {
        razred: 6,
        predmet: 'istorija',
        programi: ['CG'],
        slug: 'r6-ist-cg-zeta-i-crna-gora',
        naziv: 'Зета и Црна Гора кроз векове',
        kratak_opis: 'Од Дукље и Зете, преко Црнојевића и светиња, до династије Петровић-Његош.',
        teze: [
            'Стефан Немања је рођен у Рибници (данашња Подгорица), а Зета је била колевка српске државности.',
            'Иван Црнојевић је 1484. основао Цетињски манастир, а 1494. је на Ободу штампан Октоих — прва ћирилична штампана књига код Јужних Словена.',
            'Петар II Петровић Његош, владика и песник „Горског вијенца“, сахрањен је на Ловћену.'
        ],
        centar_lat: 42.65,
        centar_lng: 19.2,
        zum: 8,
        redosled: 4,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Манастир Морача',
                alternativni_nazivi: 'Морача|Манастир Морача|Moraca',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.391, 42.766] },
                godina: 1252,
                godina_tekst: '1252. год.',
                opis: 'Задужбина Стефана, сина Вукана Немањића, једна од најлепших српских светиња у кањону Мораче.',
                kategorija: 'манастир',
                redosled: 1
            },
            {
                naziv: 'Цетињски манастир',
                alternativni_nazivi: 'Цетињски манастир|Цетиње|Cetinjski manastir',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.922, 42.387] },
                godina: 1484,
                godina_tekst: '1484. год.',
                opis: 'Седиште Митрополије црногорско-приморске, основао га Иван Црнојевић.',
                kategorija: 'манастир',
                redosled: 2
            },
            {
                naziv: 'Обод (Ријека Црнојевића) — штампарија Октоиха',
                alternativni_nazivi: 'Обод|Октоих|Ријека Црнојевића|Obod',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.024, 42.356] },
                godina: 1494,
                godina_tekst: '1494. год.',
                opis: 'У штампарији Црнојевића јеромонах Макарије је 1494. одштампао Октоих првогласник.',
                kategorija: 'догађај',
                redosled: 3
            },
            {
                naziv: 'Манастир Острог',
                alternativni_nazivi: 'Острог|Манастир Острог|Свети Василије|Ostrog',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.029, 42.675] },
                godina: 1665,
                godina_tekst: 'XVII век',
                opis: 'Уклесан у окомиту стену Острошке греде, основао га Свети Василије Острошки Чудотворац.',
                kategorija: 'манастир',
                redosled: 4
            },
            {
                naziv: 'Битка на Граховцу',
                alternativni_nazivi: 'Граховац|Битка на Граховцу|Grahovac',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.672, 42.658] },
                godina: 1858,
                godina_tekst: '1858. год.',
                opis: 'Велика победа црногорске војске под вођством војводе Мирка Петровића над турском војском.',
                kategorija: 'битка',
                redosled: 5
            },
            {
                naziv: 'Битка на Вучјем долу',
                alternativni_nazivi: 'Вучји до|Битка на Вучјем долу|Vucji do',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.595, 42.905] },
                godina: 1876,
                godina_tekst: '28. јул 1876.',
                opis: 'Славна заједничка победа црногорских и херцеговачких батаљона над Мухтар-пашом.',
                kategorija: 'битка',
                redosled: 6
            }
        ]
    },
    {
        razred: 8,
        predmet: 'geografija',
        programi: ['CG'],
        slug: 'r8-geo-cg-priroda',
        naziv: 'Географија Црне Горе — планине, кањони, језера и паркови',
        kratak_opis: 'Национални паркови, највеће језеро Балкана и најдубљи кањон Европе.',
        teze: [
            'Кањон реке Таре је најдубљи кањон у Европи (до 1.300 m) и део је НП Дурмитор.',
            'Скадарско језеро је највеће језеро на Балканском полуострву.',
            'Бока Которска је један од најлепших залива на свету, а Ловћен, Дурмитор, Проклетије и Биоградска гора су национални паркови.'
        ],
        centar_lat: 42.65,
        centar_lng: 19.25,
        zum: 8,
        redosled: 3,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Национални парк Дурмитор (Боботов кук)',
                alternativni_nazivi: 'Дурмитор|НП Дурмитор|Боботов кук|Durmitor',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[18.95, 43.05], [19.20, 43.05], [19.20, 43.22], [18.95, 43.22], [18.95, 43.05]]]
                },
                opis: 'Планински масив са 18 ледничких језера („горске очи“), Црним језером и врхом Боботов кук (2.523 m).',
                kategorija: 'национални_парк',
                redosled: 1
            },
            {
                naziv: 'Национални парк Ловћен',
                alternativni_nazivi: 'Ловћен|НП Ловћен|Lovcen',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[18.78, 42.36], [18.89, 42.36], [18.89, 42.44], [18.78, 42.44], [18.78, 42.36]]]
                },
                opis: 'Планина изнад Котора и Цетиња, симбол Црне Горе и вечно почивалиште Његоша.',
                kategorija: 'национални_парк',
                redosled: 2
            },
            {
                naziv: 'Скадарско језеро',
                alternativni_nazivi: 'Скадарско језеро|Skadarsko jezero',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[19.08, 42.26], [19.34, 42.30], [19.50, 42.10], [19.32, 42.06], [19.12, 42.18], [19.08, 42.26]]]
                },
                opis: 'Највеће језеро на Балканском полуострву, богата оаза птица (кудрави пеликан) и старих острвских манастира.',
                kategorija: 'море',
                redosled: 3
            },
            {
                naziv: 'Река Тара (кањон Таре)',
                alternativni_nazivi: 'Тара|Река Тара|Кањон Таре|Tara',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[19.58, 42.75], [19.55, 42.96], [19.30, 43.15], [19.05, 43.25], [18.84, 43.35]]
                },
                opis: '„Суза Европе“ — река чији је кањон дубок до 1.300 m, најдубљи у Европи.',
                kategorija: 'река',
                redosled: 4
            },
            {
                naziv: 'Бока Которска',
                alternativni_nazivi: 'Бока Которска|Бока|Boka Kotorska',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[18.52, 42.45], [18.70, 42.51], [18.78, 42.42], [18.65, 42.39], [18.52, 42.45]]]
                },
                opis: 'Највећи и најразуђенији залив Јадранског мора.',
                kategorija: 'море',
                redosled: 5
            },
            {
                naziv: 'Национални парк Биоградска гора',
                alternativni_nazivi: 'Биоградска гора|НП Биоградска гора|Biogradska gora',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[19.55, 42.86], [19.68, 42.86], [19.68, 42.94], [19.55, 42.94], [19.55, 42.86]]]
                },
                opis: 'Једна од последњих очуваних прашума у Европи, на планини Бјеласици са Биоградским језером.',
                kategorija: 'национални_парк',
                redosled: 6
            }
        ]
    },

    // ===== MAKEDONIJA / STARA SRBIJA (MK) =====
    {
        razred: 6,
        predmet: 'istorija',
        programi: ['MK'],
        slug: 'r6-ist-mk-stara-srbija-zaduzbine',
        naziv: 'Стара Србија (Македонија) — престонице и задужбине',
        kratak_opis: 'Скопље, Прилеп, Охрид и славне средњовековне задужбине Немањића и Мрњавчевића.',
        teze: [
            'Скопље је било царска престоница у којој је 1346. крунисан цар Душан и донет Душанов законик (1349).',
            'Прилеп је био престони град краља Вукашина и Краљевића Марка (Маркови Кули).',
            'Старо Нагоричане (краљ Милутин) и Лесново (деспот Јован Оливер) бисери су српске средњовековне уметности.'
        ],
        centar_lat: 41.6,
        centar_lng: 21.6,
        zum: 8,
        redosled: 5,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Старо Нагоричане — задужбина краља Милутина',
                alternativni_nazivi: 'Старо Нагоричане|Staro Nagoricane',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.828, 42.198] },
                godina: 1313,
                godina_tekst: '1313. год.',
                opis: 'Црква Светог Ђорђа код Куманова, ремек-дело краља Милутина и зографа Михаила и Евтихија.',
                kategorija: 'манастир',
                redosled: 1
            },
            {
                naziv: 'Манастир Лесново',
                alternativni_nazivi: 'Лесново|Манастир Лесново|Lesnovo',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [22.228, 42.013] },
                godina: 1341,
                godina_tekst: '1341. год.',
                opis: 'Задужбина деспота Јована Оливера, великаша цара Душана, позната по фрескама и чувеном иконостасу.',
                kategorija: 'манастир',
                redosled: 2
            },
            {
                naziv: 'Прилеп (Маркови Кули)',
                alternativni_nazivi: 'Прилеп|Маркови Кули|Краљевић Марко|Prilep',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.536, 41.361] },
                godina: 1371,
                godina_tekst: 'XIV век',
                opis: 'Средњовековна тврђава и престоница Краљевића Марка.',
                kategorija: 'тврђава',
                redosled: 3
            },
            {
                naziv: 'Марков манастир (код Скопља)',
                alternativni_nazivi: 'Марков манастир|Markov manastir',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.409, 41.894] },
                godina: 1376,
                godina_tekst: '1345–1376.',
                opis: 'Задужбина краља Вукашина и Краљевића Марка посвећена Светом Димитрију.',
                kategorija: 'манастир',
                redosled: 4
            },
            {
                naziv: 'Охрид и Манастир Светог Наума',
                alternativni_nazivi: 'Охрид|Свети Наум|Ohrid',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.740, 40.914] },
                godina: 905,
                godina_tekst: 'X век',
                opis: 'Средиште словенске писмености Светог Климента и Светог Наума на обали Охридског језера.',
                kategorija: 'манастир',
                redosled: 5
            }
        ]
    },
    {
        razred: 8,
        predmet: 'geografija',
        programi: ['MK'],
        slug: 'r8-geo-mk-priroda',
        naziv: 'Географија Македоније — Вардар, језера и планине',
        kratak_opis: 'Највећа река, тектонска језера и планине Вардарске Македоније.',
        teze: [
            'Река Вардар протиче кроз средиште Македоније (од Шар-планине до Егејског мора).',
            'Охридско језеро је једно од најстаријих и најдубљих језера у Европи (288 m).',
            'Највише планине су Кораб (2.764 m), Шар-планина и Баба (Пелистер).'
        ],
        centar_lat: 41.6,
        centar_lng: 21.7,
        zum: 8,
        redosled: 4,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Река Вардар',
                alternativni_nazivi: 'Вардар|Vardar',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[20.83, 41.76], [21.05, 42.0], [21.43, 42.0], [21.77, 41.72], [22.25, 41.40], [22.51, 41.14]]
                },
                opis: 'Најдужа река у Македонији, протиче кроз Скопље и Велес ка Солунском заливу.',
                kategorija: 'река',
                redosled: 1
            },
            {
                naziv: 'Охридско језеро',
                alternativni_nazivi: 'Охридско језеро|Охрид|Ohridsko jezero',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[20.64, 41.12], [20.80, 41.12], [20.81, 40.91], [20.65, 40.91], [20.64, 41.12]]]
                },
                opis: 'Тектонско језеро старо преко 3 милиона година, са ендемском охридском пастрмком.',
                kategorija: 'море',
                redosled: 2
            },
            {
                naziv: 'Преспанско језеро',
                alternativni_nazivi: 'Преспанско језеро|Преспа|Prespansko jezero',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[20.88, 41.01], [21.08, 41.01], [21.10, 40.82], [20.90, 40.82], [20.88, 41.01]]]
                },
                opis: 'Велико тектонско језеро на тромеђи Македоније, Грчке и Албаније, одвојено од Охридског планином Галичицом.',
                kategorija: 'море',
                redosled: 3
            },
            {
                naziv: 'Кораб (највиши врх)',
                alternativni_nazivi: 'Кораб|Korab',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.546, 41.790] },
                opis: 'Највиша планина и врх Македоније (2.764 m), на западној граници.',
                kategorija: 'планина',
                redosled: 4
            },
            {
                naziv: 'Пелистер (планина Баба)',
                alternativni_nazivi: 'Пелистер|Баба|Pelister',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.184, 41.003] },
                opis: 'Национални парк изнад Битоља, чувен по ендемском бору молики и Пелистерским очима.',
                kategorija: 'планина',
                redosled: 5
            }
        ]
    },

    // ===== SREDNJA ŠKOLA (razred 9=I, 10=II, 11=III, 12=IV) =====
    {
        razred: 9,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 's1-ist-stari-vek',
        naziv: 'Стари век — велике цивилизације и антички свет',
        kratak_opis: 'Месопотамија, Египат, Грчка, Рим и антички градови на Балкану (I разред средње школе).',
        teze: [
            'Прве државе и писма настали су у Месопотамији (Сумер, Вавилон) и долини Нила (Египат).',
            'Атина (демократија, култура) и Спарта (војна држава) обележиле су античку Грчку.',
            'Римско царство повезало је читав Медитеран и Балкан, а 313. године Миланским едиктом хришћанство је постало слободно.'
        ],
        centar_lat: 37.5,
        centar_lng: 25.0,
        zum: 4,
        redosled: 1,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Вавилон (Месопотамија)',
                alternativni_nazivi: 'Вавилон|Месопотамија|Vavilon',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [44.421, 32.542] },
                godina: -1750,
                godina_tekst: 'XVIII век п.н.е.',
                opis: 'Средиште Вавилонског царства краља Хамурабија, познато по првом писаном законику.',
                kategorija: 'археологија',
                redosled: 1
            },
            {
                naziv: 'Гиза (Египатске пирамиде)',
                alternativni_nazivi: 'Гиза|Пирамиде|Египат|Giza',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [31.134, 29.979] },
                godina: -2560,
                godina_tekst: 'око 2560. п.н.е.',
                opis: 'Кеопсова пирамида у Гизи — једино сачувано од Седам светских чуда старог века.',
                kategorija: 'археологија',
                redosled: 2
            },
            {
                naziv: 'Атина (Акропољ)',
                alternativni_nazivi: 'Атина|Акропољ|Atina',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [23.726, 37.971] },
                godina: -447,
                godina_tekst: 'V век п.н.е.',
                opis: 'Колевка античке демократије, филозофије и Партенона у доба Перикла.',
                kategorija: 'археологија',
                redosled: 3
            },
            {
                naziv: 'Рим (оснивање града)',
                alternativni_nazivi: 'Рим|Rim',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [12.492, 41.890] },
                godina: -753,
                godina_tekst: '753. п.н.е.',
                opis: 'Престоница Римске републике и Римског царства.',
                kategorija: 'археологија',
                redosled: 4
            },
            {
                naziv: 'Картагина',
                alternativni_nazivi: 'Картагина|Kartagina',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [10.323, 36.852] },
                godina: -146,
                godina_tekst: '146. п.н.е. (пад)',
                opis: 'Моћна феничанска поморска држава у северној Африци и главни супарник Рима у Пунским ратовима.',
                kategorija: 'археологија',
                redosled: 5
            },
            {
                naziv: 'Милано — Милански едикт',
                alternativni_nazivi: 'Милано|Милански едикт|Milano',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [9.190, 45.464] },
                godina: 313,
                godina_tekst: '313. год.',
                opis: 'Закон цара Константина Великог (рођеног у Нишу) којим је проглашена слобода хришћанства.',
                kategorija: 'догађај',
                redosled: 6
            }
        ]
    },
    {
        razred: 9,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 's1-geo-fizicka-svet',
        naziv: 'Физичка географија света — екстреми и природне целине',
        kratak_opis: 'Најдубље тачке океана, висоравни, раседи и велики природни системи Земље.',
        teze: [
            'Маријански ров у Тихом океану је најдубља тачка на Земљи (~10.994 m).',
            'Тибетанска висораван („Кров света“) је највиша и највећа висораван на планети.',
            'Источноафрички ров (Велики рифт) је највећи тектонски расед на копну.'
        ],
        centar_lat: 20.0,
        centar_lng: 60.0,
        zum: 2,
        redosled: 1,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Маријански ров',
                alternativni_nazivi: 'Маријански ров|Marijanski rov',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [142.2, 11.37] },
                opis: 'Најдубљи океански ров на Земљи (Чаленџер дубина, ~11 km), у западном Тихом океану.',
                kategorija: 'море',
                redosled: 1
            },
            {
                naziv: 'Тибетанска висораван',
                alternativni_nazivi: 'Тибет|Тибетанска висораван|Tibet',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[79.0, 35.0], [99.0, 36.0], [100.0, 29.0], [84.0, 28.5], [79.0, 35.0]]]
                },
                opis: '„Кров света“ — просечна надморска висина преко 4.500 m, извориште највећих азијских река.',
                kategorija: 'планина',
                redosled: 2
            },
            {
                naziv: 'Источноафрички ров (Велики рифт)',
                alternativni_nazivi: 'Велики рифт|Источноафрички ров',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[40.5, 11.5], [38.5, 7.0], [36.2, 0.5], [35.5, -6.0], [34.5, -14.0]]
                },
                opis: 'Огромна тектонска пукотина дуж источне Африке са низом великих тектонских језера.',
                kategorija: 'планина',
                redosled: 3
            },
            {
                naziv: 'Амазонија',
                alternativni_nazivi: 'Амазонија|Amazonija',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[-74.0, 1.0], [-52.0, 1.0], [-50.0, -10.0], [-72.0, -11.0], [-74.0, 1.0]]]
                },
                opis: 'Највећа тропска кишна шума на планети („плућа Земље“).',
                kategorija: 'континент',
                redosled: 4
            },
            {
                naziv: 'Средишњи Атлантски гребен (Исланд)',
                alternativni_nazivi: 'Исланд|Атлантски гребен|Island',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [-19.0, 64.9] },
                opis: 'Место где подводни Средњоатлантски гребен излази изнад мора, познато по вулканима и гејзирима.',
                kategorija: 'планина',
                redosled: 5
            }
        ]
    },
    {
        razred: 10,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 's2-ist-vizantija-srednji-vek',
        naziv: 'Византија, српске земље и европски средњи век',
        kratak_opis: 'Кључна средишта и прекретнице средњег века од Цариграда до Београда (II разред средње школе).',
        teze: [
            'Цариград (Константинопољ) је био престоница Источног римског царства (Византије) од 330. до 1453. године.',
            'Српска средњовековна држава достиже врхунац у XIV веку за време цара Душана.',
            'Одбрана Београда 1456. (Јанко Сибињанин) зауставила је османски продор у средњу Европу на 65 година.'
        ],
        centar_lat: 42.8,
        centar_lng: 23.0,
        zum: 5,
        redosled: 1,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Цариград (Константинопољ)',
                alternativni_nazivi: 'Цариград|Константинопољ|Carigrad',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [28.978, 41.008] },
                godina: 1453,
                godina_tekst: '330–1453.',
                opis: 'Престоница Византијског царства и црквено средиште православног истока, пала под Османлије 1453.',
                kategorija: 'град',
                redosled: 1
            },
            {
                naziv: 'Света Гора (Хиландар)',
                alternativni_nazivi: 'Хиландар|Света Гора|Hilandar',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [24.121, 40.340] },
                godina: 1198,
                godina_tekst: '1198. год.',
                opis: 'Српска царска лавра на Светој Гори коју су обновили Свети Симеон и Свети Сава.',
                kategorija: 'манастир',
                redosled: 2
            },
            {
                naziv: 'Дубровник — трговачки посредник са српским земљама',
                alternativni_nazivi: 'Дубровник|Dubrovnik',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.094, 42.650] },
                godina: 1189,
                godina_tekst: 'XII–XV век',
                opis: 'Важна поморска република и трговачки партнер српских владара (Повеља Кулина бана 1189).',
                kategorija: 'град',
                redosled: 3
            },
            {
                naziv: 'Косовски бој',
                alternativni_nazivi: 'Косовски бој|Косово поље|Kosovski boj',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.1236, 42.6906] },
                godina: 1389,
                godina_tekst: '28. јун 1389.',
                opis: 'Преломни сукоб српске и османске војске на Газиместану.',
                kategorija: 'битка',
                redosled: 4
            },
            {
                naziv: 'Одбрана Београда (1456)',
                alternativni_nazivi: 'Београд|Одбрана Београда|Beograd',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.450, 44.823] },
                godina: 1456,
                godina_tekst: 'јул 1456.',
                opis: 'Велика победа хришћанских бранилаца над султаном Мехмедом II Освајачем под зидинама Београда.',
                kategorija: 'битка',
                redosled: 5
            }
        ]
    },
    {
        razred: 10,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 's2-geo-drustvena-svet',
        naziv: 'Друштвена географија — мегалополиси и светски канали',
        kratak_opis: 'Највећи светски саобраћајни канали и урбано-индустријски центри света.',
        teze: [
            'Суецки канал (1869) повезује Средоземно и Црвено море и скраћује пловидбу између Европе и Азије.',
            'Панамски канал (1914) спаја Атлантски и Тихи океан.',
            'Рурска област, Токио-Јокохама и Босвош (САД) су међу највећим светским агломерацијама.'
        ],
        centar_lat: 25.0,
        centar_lng: 10.0,
        zum: 2,
        redosled: 1,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Суецки канал',
                alternativni_nazivi: 'Суецки канал|Суец|Suecki kanal',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [32.34, 30.58] },
                opis: 'Кључни поморски канал у Египту између Средоземног и Црвеног мора.',
                kategorija: 'море',
                redosled: 1
            },
            {
                naziv: 'Панамски канал',
                alternativni_nazivi: 'Панамски канал|Панама|Panamski kanal',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [-79.68, 9.08] },
                opis: 'Поморски пролаз кроз Панамску превлаку који спаја Атлантски и Тихи океан.',
                kategorija: 'море',
                redosled: 2
            },
            {
                naziv: 'Гибралтарски мореуз',
                alternativni_nazivi: 'Гибралтар|Гибралтарски мореуз|Gibraltar',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [-5.60, 35.97] },
                opis: 'Узак природни пролаз између Европе и Африке који спаја Атлантик и Средоземно море.',
                kategorija: 'море',
                redosled: 3
            },
            {
                naziv: 'Рурска област (Немачка)',
                alternativni_nazivi: 'Рур|Рурска област|Rur',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [7.15, 51.48] },
                opis: 'Највећа индустријска и урбана конурбација западне Европе.',
                kategorija: 'град',
                redosled: 4
            },
            {
                naziv: 'Токио — Јокохама',
                alternativni_nazivi: 'Токио|Јокохама|Tokio',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [139.69, 35.69] },
                opis: 'Најмногољуднија метрополитенска област на свету (преко 37 милиона становника).',
                kategorija: 'град',
                redosled: 5
            }
        ]
    },
    {
        razred: 11,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 's3-ist-19vek-i-veliki-rat',
        naziv: 'XIX век и Велики рат — ослобођење и уједињење',
        kratak_opis: 'Од Карађорђевог рата (1804) и Милошеве буне (1815) до пробоја Солунског фронта (1918).',
        teze: [
            'Карађорђев рат (1804) и Милошева буна (1815) ударили су темељ модерној српској држави (израз „Први и Други устанак“ је нетачна историјска подвала).',
            'На Берлинском конгресу 1878. Србија и Црна Гора добијају међународно признање независности.',
            'Балкански ратови (1912–1913) и Први светски рат (1914–1918) донели су ослобођење и уједињење 1918.'
        ],
        centar_lat: 43.2,
        centar_lng: 20.8,
        zum: 6,
        redosled: 1,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Орашац — Карађорђев рат',
                alternativni_nazivi: 'Орашац|Карађорђев рат|Orasac',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.5858, 44.3278] },
                godina: 1804,
                godina_tekst: '1804. год.',
                opis: 'Почетак Карађорђевог рата за ослобођење Србије.',
                kategorija: 'догађај',
                redosled: 1
            },
            {
                naziv: 'Таково — Милошева буна',
                alternativni_nazivi: 'Таково|Милошева буна|Takovo',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.3717, 44.0475] },
                godina: 1815,
                godina_tekst: '1815. год.',
                opis: 'Почетак Милошеве буне и пут ка аутономији Кнежевине Србије.',
                kategorija: 'догађај',
                redosled: 2
            },
            {
                naziv: 'Берлински конгрес',
                alternativni_nazivi: 'Берлин|Берлински конгрес|Berlin',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [13.405, 52.520] },
                godina: 1878,
                godina_tekst: '1878. год.',
                opis: 'Међународно признање независности Србије и Црне Горе.',
                kategorija: 'догађај',
                redosled: 3
            },
            {
                naziv: 'Кумановска битка',
                alternativni_nazivi: 'Куманово|Кумановска битка|Kumanovo',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.756, 42.155] },
                godina: 1912,
                godina_tekst: '1912. год.',
                opis: 'Ослобођење Старе Србије у Првом балканском рату.',
                kategorija: 'битка',
                redosled: 4
            },
            {
                naziv: 'Церска битка',
                alternativni_nazivi: 'Цер|Церска битка|Cer',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.4936, 44.6033] },
                godina: 1914,
                godina_tekst: 'август 1914.',
                opis: 'Прва савезничка победа у Првом светском рату.',
                kategorija: 'битка',
                redosled: 5
            },
            {
                naziv: 'Пробој Солунског фронта',
                alternativni_nazivi: 'Солунски фронт|Добро поље|Solunski front',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [21.894, 41.055] },
                godina: 1918,
                godina_tekst: 'септембар 1918.',
                opis: 'Одлучујући пробој српске и савезничке војске и ослобођење отаџбине.',
                kategorija: 'битка',
                redosled: 6
            }
        ]
    },
    {
        razred: 11,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 's3-geo-regionalna-evropa',
        naziv: 'Регионална географија Европе — природне целине',
        kratak_opis: 'Главни планински венци, реке и полуострва Европе (III разред средње школе).',
        teze: [
            'Карпати, Алпи и Пиринеји чине кичму младих веначних планина Европе.',
            'Волга (3.530 km), Дунав (2.857 km) и Рајна су најважнији речни токови Европе.',
            'Скандинавско и Пиринејско полуострво су највећа европска полуострва.'
        ],
        centar_lat: 49.0,
        centar_lng: 16.0,
        zum: 4,
        redosled: 1,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Карпати',
                alternativni_nazivi: 'Карпати|Karpati',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[17.2, 48.2], [20.1, 49.2], [23.8, 48.6], [26.2, 46.5], [25.0, 45.4], [22.4, 44.8]]
                },
                opis: 'Велики планински лук средње и југоисточне Европе који се завршава код Ђердапа.',
                kategorija: 'планина',
                redosled: 1
            },
            {
                naziv: 'Пиринеји',
                alternativni_nazivi: 'Пиринеји|Pirineji',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[-1.8, 43.3], [0.5, 42.7], [3.1, 42.4]]
                },
                opis: 'Планински венац који чини природну границу између Шпаније и Француске.',
                kategorija: 'планина',
                redosled: 2
            },
            {
                naziv: 'Река Рајна',
                alternativni_nazivi: 'Рајна|Rajna',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[9.5, 46.8], [7.6, 47.6], [8.3, 50.0], [6.9, 51.0], [4.5, 51.9]]
                },
                opis: 'Најпрометнија пловна река западне Европе, улива се у Северно море.',
                kategorija: 'река',
                redosled: 3
            },
            {
                naziv: 'Река Волга',
                alternativni_nazivi: 'Волга|Volga',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[33.0, 57.2], [39.9, 57.6], [44.0, 56.3], [49.1, 55.8], [46.0, 51.5], [44.5, 48.7], [48.0, 46.3]]
                },
                opis: 'Најдужа река у Европи (3.530 km), улива се у Каспијско језеро.',
                kategorija: 'река',
                redosled: 4
            },
            {
                naziv: 'Скандинавско полуострво',
                alternativni_nazivi: 'Скандинавија|Скандинавско полуострво|Skandinavija',
                tip_geometrije: 'Polygon',
                geometrija: {
                    type: 'Polygon',
                    coordinates: [[[5.0, 60.0], [10.0, 64.0], [26.0, 71.0], [29.0, 68.0], [21.0, 63.0], [16.0, 56.0], [11.0, 58.0], [5.0, 60.0]]]
                },
                opis: 'Највеће полуострво Европе, познато по фјордовима и Скандинавским планинама.',
                kategorija: 'континент',
                redosled: 5
            }
        ]
    },
    {
        razred: 12,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 's4-ist-dvadeseti-vek',
        naziv: 'Историја XX века на српском простору (матура)',
        kratak_opis: 'Кључне прекретнице од 1918. године до краја XX века (IV разред средње школе).',
        teze: [
            'Првог децембра 1918. у Београду је проглашена Краљевина СХС (касније Краљевина Југославија).',
            'Други светски рат (1941–1945) донео је огромна страдања српског народа и велике битке (Козара, Сутјеска, ослобођење Београда, Сремски фронт).',
            'Битка на Кошарама (април–јун 1999) остаје симбол јуначке одбране државне границе.'
        ],
        centar_lat: 43.8,
        centar_lng: 19.8,
        zum: 6,
        redosled: 1,
        planirani_broj: 5,
        stavke: [
            {
                naziv: 'Београд — уједињење 1918.',
                alternativni_nazivi: 'Београд|Уједињење|1918',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.4612, 44.8125] },
                godina: 1918,
                godina_tekst: '1. децембар 1918.',
                opis: 'Проглашење Краљевине Срба, Хрвата и Словенаца у Београду.',
                kategorija: 'догађај',
                redosled: 1
            },
            {
                naziv: 'Битка на Козари',
                alternativni_nazivi: 'Козара|Битка на Козари|Kozara',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [16.905, 45.016] },
                godina: 1942,
                godina_tekst: 'јун–јул 1942.',
                opis: 'Тешка битка и велико страдање српског народа Поткозарја у Другом светском рату.',
                kategorija: 'битка',
                redosled: 2
            },
            {
                naziv: 'Битка на Сутјесци',
                alternativni_nazivi: 'Сутјеска|Битка на Сутјесци|Sutjeska',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [18.688, 43.342] },
                godina: 1943,
                godina_tekst: 'мај–јун 1943.',
                opis: 'Једна од најжешћих битака Другог светског рата на тлу Југославије.',
                kategorija: 'битка',
                redosled: 3
            },
            {
                naziv: 'Сремски фронт',
                alternativni_nazivi: 'Сремски фронт|Sremski front',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.22, 45.13] },
                godina: 1945,
                godina_tekst: '1944–април 1945.',
                opis: 'Завршне борбе за ослобођење земље у пролеће 1945. године.',
                kategorija: 'битка',
                redosled: 4
            },
            {
                naziv: 'Битка на Кошарама',
                alternativni_nazivi: 'Кошаре|Битка на Кошарама|Kosare',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.223, 42.517] },
                godina: 1999,
                godina_tekst: 'април–јун 1999.',
                opis: 'Херојска одбрана карауле Кошаре на Проклетијама током 1999. године.',
                kategorija: 'битка',
                redosled: 5
            }
        ]
    },
    {
        razred: 12,
        predmet: 'geografija',
        programi: ['SVI'],
        slug: 's4-geo-nacionalna-matura',
        naziv: 'Национална географија српских земаља (матура)',
        kratak_opis: 'Саобраћајни коридори, водени правци и регионални центри српског простора.',
        teze: [
            'Коридор 10 (Моравско-вардарска и Нишавско-маричка долина) главна је саобраћајна кичма Балкана.',
            'Паневропски водни коридор 7 (Дунав) повезује Србију са средњом Европом и Црним морем.',
            'Главни привредни и универзитетски центри су Београд, Нови Сад, Ниш, Бања Лука, Подгорица и Косовска Митровица.'
        ],
        centar_lat: 43.5,
        centar_lng: 20.2,
        zum: 6,
        redosled: 1,
        planirani_broj: 6,
        stavke: [
            {
                naziv: 'Коридор 10 (Хоргош — Београд — Ниш — Прешево)',
                alternativni_nazivi: 'Коридор 10|Моравско-вардарски правац|Koridor 10',
                tip_geometrije: 'LineString',
                geometrija: {
                    type: 'LineString',
                    coordinates: [[19.67, 46.15], [19.84, 45.27], [20.46, 44.81], [21.26, 43.98], [21.90, 43.32], [21.90, 42.55], [21.65, 42.30]]
                },
                opis: 'Најважнији друмски и железнички правац који спаја средњу Европу са Егејским морем.',
                kategorija: 'река',
                redosled: 1
            },
            {
                naziv: 'Београд — саобраћајно и привредно чвориште',
                alternativni_nazivi: 'Београд|Beograd',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.4612, 44.8125] },
                opis: 'Укрштање Коридора 10 и водног Коридора 7 (Дунав).',
                kategorija: 'град',
                redosled: 2
            },
            {
                naziv: 'Бања Лука — средиште Републике Српске',
                alternativni_nazivi: 'Бања Лука|Banja Luka',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [17.191, 44.7722] },
                opis: 'Универзитетски, културни и привредни центар Републике Српске.',
                kategorija: 'град',
                redosled: 3
            },
            {
                naziv: 'Подгорица и Лука Бар (излаз на Јадран)',
                alternativni_nazivi: 'Подгорица|Бар|Podgorica',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [19.259, 42.430] },
                opis: 'Кључна веза пруге Београд–Бар ка Јадранском мору.',
                kategorija: 'град',
                redosled: 4
            },
            {
                naziv: 'Косовска Митровица и Приштина (Косово и Метохија)',
                alternativni_nazivi: 'Косовска Митровица|Приштина|Косово и Метохија',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [20.866, 42.891] },
                opis: 'Важна рударско-енергетска и универзитетска област на југу Србије.',
                kategorija: 'град',
                redosled: 5
            },
            {
                naziv: 'Ђердапска хидроелектрана (Ђердап I)',
                alternativni_nazivi: 'Ђердап|ХЕ Ђердап|Djerdap',
                tip_geometrije: 'Point',
                geometrija: { type: 'Point', coordinates: [22.529, 44.671] },
                opis: 'Највећа хидроелектрана у Србији и на читавом току Дунава.',
                kategorija: 'град',
                redosled: 6
            }
        ]
    }
];

module.exports = { SKOLA_SEED_FAZA2 };
