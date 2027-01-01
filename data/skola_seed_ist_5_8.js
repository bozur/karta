// Rich map-friendly History curriculum units for 5th-8th grade (10 items with years per unit)
// Ideal for Blind Map, Click on Map, Year <-> Event, and Chronological Path quizzes.

const SKOLA_SEED_IST_5_8 = [
    // ===== 5. RAZRED =====
    {
        razred: 5,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 'r5-ist-anticki-rim',
        naziv: 'Антички Рим — Република, Царство и Балкан',
        kratak_opis: 'Од оснивања Рима и Пунских ратова до Трајановог моста, Миланског едикта и пада Западног царства.',
        teze: [
            'По предању Рим је основан 753. п.н.е. на седам брежуљака уз реку Тибар.',
            'После Пунских ратова (пад Картагине 146. п.н.е.) Рим постаје господар целог Средоземља.',
            'Цар Трајан је 105. подигао чувени мост преко Дунава код Кладова, а цар Константин (рођен у Нишу) донео је 313. Милански едикт и 330. основао Цариград.',
            'Западно римско царство пало је 476. године, чиме се завршава Стари век.'
        ],
        centar_lat: 41.5,
        centar_lng: 16.0,
        zum: 4,
        redosled: 3,
        planirani_broj: 10,
        stavke: [
            { naziv: 'Рим — оснивање града', alternativni_nazivi: 'Рим|Rim', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [12.492, 41.890] }, godina: -753, godina_tekst: '753. п.н.е.', opis: 'Град на реци Тибар, средиште Римске републике и Царства.', kategorija: 'град', redosled: 1 },
            { naziv: 'Картагина — крај Пунских ратова', alternativni_nazivi: 'Картагина|Пунски ратови', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [10.323, 36.852] }, godina: -146, godina_tekst: '146. п.н.е.', opis: 'Римљани руше Картагину у северној Африци и постају господари Средоземља.', kategorija: 'битка', redosled: 2 },
            { naziv: 'Река Рубикон — прелазак Јулија Цезара', alternativni_nazivi: 'Рубикон|Јулије Цезар|Цезар', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [12.395, 44.135] }, godina: -49, godina_tekst: '49. п.н.е.', opis: 'Цезар прелази Рубикон речима „Коцка је бачена“, чиме почиње грађански рат у Риму.', kategorija: 'догађај', redosled: 3 },
            { naziv: 'Помпеја — ерупција Везува', alternativni_nazivi: 'Помпеја|Везув|Pompeja', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [14.485, 40.750] }, godina: 79, godina_tekst: '79. год.', opis: 'Вулкан Везув затрпао је римске градове Помпеју и Херкуланеум.', kategorija: 'археологија', redosled: 4 },
            { naziv: 'Трајанов мост на Дунаву (Кладово)', alternativni_nazivi: 'Трајанов мост|Кладово|Трајан', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [22.667, 44.624] }, godina: 105, godina_tekst: '105. год.', opis: 'Једно од највећих градитељских чуда антике, дело архитекте Аполодора из Дамаска.', kategorija: 'археологија', redosled: 5 },
            { naziv: 'Хадријанов зид (Британија)', alternativni_nazivi: 'Хадријанов зид|Хадријан', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-2.33, 55.02] }, godina: 122, godina_tekst: '122. год.', opis: 'Северна утврђена граница Римског царства у Британији.', kategorija: 'тврђава', redosled: 6 },
            { naziv: 'Сирмијум — царска престоница', alternativni_nazivi: 'Сирмијум|Сремска Митровица', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [19.609, 44.971] }, godina: 294, godina_tekst: '294. год.', opis: 'Једна од четири престонице Римског царства у доба Диоклецијана.', kategorija: 'град', redosled: 7 },
            { naziv: 'Милано — Милански едикт', alternativni_nazivi: 'Милано|Милански едикт', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [9.190, 45.464] }, godina: 313, godina_tekst: '313. год.', opis: 'Цар Константин Велики проглашава верску слободу за хришћане.', kategorija: 'догађај', redosled: 8 },
            { naziv: 'Цариград (Константинопољ)', alternativni_nazivi: 'Цариград|Константинопољ', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [28.978, 41.008] }, godina: 330, godina_tekst: '330. год.', opis: 'Нова престоница Царства на Босфору коју је основао Константин Велики.', kategorija: 'град', redosled: 9 },
            { naziv: 'Равена — пад Западног римског царства', alternativni_nazivi: 'Равена|Пад Римског царства|476', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [12.203, 44.418] }, godina: 476, godina_tekst: '476. год.', opis: 'Свргавање последњег западноримског цара Ромула Августула — крај Старог века.', kategorija: 'догађај', redosled: 10 }
        ]
    },

    // ===== 6. RAZRED =====
    {
        razred: 6,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 'r6-ist-velika-otkrica-i-novi-vek',
        naziv: 'Велика географска открића и Нови век (XV–XVII век)',
        kratak_opis: 'Штампарија, ренесанса, путовања Колумба, Васка да Гаме и Магелана и велике прекретнице Европе.',
        teze: [
            'Јохан Гутенберг је око 1455. у Мајнцу изумео штампарску пресу са покретним словима.',
            'Кристофор Колумбо је 1492. стигао до Америке, Васко да Гама 1498. до Индије, а Магеланова експедиција (1519–1522) прва опловила Земљу.',
            'Фиренца је била колевка ренесансе, Витенберг центар реформације (1517), а под Бечом 1683. заустављено је ширење Османлија.'
        ],
        centar_lat: 28.0,
        centar_lng: 10.0,
        zum: 2,
        redosled: 6,
        planirani_broj: 10,
        stavke: [
            { naziv: 'Мајнц — Гутенбергова штампарија', alternativni_nazivi: 'Мајнц|Гутенберг|Штампарија', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [8.271, 49.993] }, godina: 1455, godina_tekst: '1455. год.', opis: 'Изум штампарске пресе са покретним словима који је променио ширење знања.', kategorija: 'догађај', redosled: 1 },
            { naziv: 'Фиренца — колевка ренесансе', alternativni_nazivi: 'Фиренца|Ренесанса|Firenca', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [11.255, 43.769] }, godina: 1469, godina_tekst: 'XV век', opis: 'Средиште уметности и хуманизма (Леонардо, Микеланђело, породица Медичи).', kategorija: 'град', redosled: 2 },
            { naziv: 'Рт добре наде — Бартоломео Дијас', alternativni_nazivi: 'Рт добре наде|Дијас', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [18.474, -34.357] }, godina: 1488, godina_tekst: '1488. год.', opis: 'Португалски морепловац први опловио јужни врх Африке.', kategorija: 'догађај', redosled: 3 },
            { naziv: 'Сан Салвадор (Бахами) — Колумбово откриће Америке', alternativni_nazivi: 'Колумбо|Америка|Сан Салвадор|1492', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-74.53, 24.06] }, godina: 1492, godina_tekst: '12. октобар 1492.', opis: 'Кристофор Колумбо искрцао се на острво у Карибима — симболички почетак Новог века.', kategorija: 'догађај', redosled: 4 },
            { naziv: 'Каликут (Индија) — Васко да Гама', alternativni_nazivi: 'Каликут|Васко да Гама|Индија', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [75.780, 11.258] }, godina: 1498, godina_tekst: '1498. год.', opis: 'Васко да Гама проналази поморски пут око Африке до Индије.', kategorija: 'догађај', redosled: 5 },
            { naziv: 'Витенберг — почетак реформације (Мартин Лутер)', alternativni_nazivi: 'Витенберг|Мартин Лутер|Реформација', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [12.643, 51.866] }, godina: 1517, godina_tekst: '1517. год.', opis: 'Објављивање 95 теза Мартина Лутера против продаје индулгенција.', kategorija: 'догађај', redosled: 6 },
            { naziv: 'Магеланов мореуз — прво путовање око света', alternativni_nazivi: 'Магелан|Магеланов мореуз', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-70.90, -53.50] }, godina: 1520, godina_tekst: '1519–1522.', opis: 'Фернандо Магелан пролази из Атлантика у Тихи океан на путовању које је доказало да је Земља округла.', kategorija: 'догађај', redosled: 7 },
            { naziv: 'Битка код Лепанта', alternativni_nazivi: 'Лепант|Битка код Лепанта', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [21.30, 38.20] }, godina: 1571, godina_tekst: '1571. год.', opis: 'Велика поморска победа хришћанске Свете лиге над османском флотом.', kategorija: 'битка', redosled: 8 },
            { naziv: 'Вестфалија (Минстер) — крај Тридесетогодишњег рата', alternativni_nazivi: 'Вестфалија|Вестфалски мир', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [7.626, 51.961] }, godina: 1648, godina_tekst: '1648. год.', opis: 'Вестфалски мир поставио је темеље модерних суверених држава у Европи.', kategorija: 'догађај', redosled: 9 },
            { naziv: 'Опсада Беча (1683)', alternativni_nazivi: 'Беч|Опсада Беча|1683', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [16.374, 48.208] }, godina: 1683, godina_tekst: '1683. год.', opis: 'Пораз Османлија под Бечом (Јан Собјески) и почетак Великог бечког рата.', kategorija: 'битка', redosled: 10 }
        ]
    },

    // ===== 7. RAZRED =====
    {
        razred: 7,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 'r7-ist-evropa-i-svet-18-19-vek',
        naziv: 'Европа и свет у XVIII и XIX веку (револуције и ратови)',
        kratak_opis: 'Индустријска, Америчка и Француска револуција, Наполеон и уједињења у XIX веку.',
        teze: [
            'Индустријска револуција (парна машина Џејмса Вата) започела је у Великој Британији у другој половини XVIII века.',
            'Француска револуција почела је падом Бастиље 14. јула 1789. године.',
            'Наполеон је доживео прекретницу у Русији (Бородино 1812) и коначан пораз код Ватерлоа 1815.',
            'Током 1870–1871. уједињују се Италија и Немачка, а 1878. одржава се Берлински конгрес.'
        ],
        centar_lat: 48.0,
        centar_lng: 12.0,
        zum: 4,
        redosled: 3,
        planirani_broj: 10,
        stavke: [
            { naziv: 'Филаделфија — Декларација независности САД', alternativni_nazivi: 'Филаделфија|САД|1776', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-75.165, 39.953] }, godina: 1776, godina_tekst: '4. јул 1776.', opis: 'Тринаест колонија проглашава независност и ствара Сједињене Америчке Државе.', kategorija: 'догађај', redosled: 1 },
            { naziv: 'Париз — пад Бастиље (Француска револуција)', alternativni_nazivi: 'Париз|Бастиља|Француска револуција', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [2.369, 48.853] }, godina: 1789, godina_tekst: '14. јул 1789.', opis: 'Почетак Француске револуције и Декларације о правима човека и грађанина.', kategorija: 'догађај', redosled: 2 },
            { naziv: 'Бородинска битка (Русија)', alternativni_nazivi: 'Бородино|Бородинска битка|Кутузов', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [35.821, 55.528] }, godina: 1812, godina_tekst: '1812. год.', opis: 'Највећа битка Наполеоновог похода на Русију, између Кутузова и Наполеона.', kategorija: 'битка', redosled: 3 },
            { naziv: 'Битка код Ватерлоа (Белгија)', alternativni_nazivi: 'Ватерло|Наполеон|1815', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [4.405, 50.680] }, godina: 1815, godina_tekst: '18. јун 1815.', opis: 'Коначни пораз Наполеона Бонапарте.', kategorija: 'битка', redosled: 4 },
            { naziv: 'Бечки конгрес', alternativni_nazivi: 'Бечки конгрес|Беч 1815', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [16.374, 48.208] }, godina: 1815, godina_tekst: '1814–1815.', opis: 'Нова политичка карта Европе после Наполеонових ратова.', kategorija: 'догађај', redosled: 5 },
            { naziv: 'Манчестер — средиште Индустријске револуције', alternativni_nazivi: 'Манчестер|Индустријска револуција', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-2.242, 53.480] }, godina: 1830, godina_tekst: 'XVIII–XIX век', opis: 'Прва железничка пруга Ливерпул–Манчестер (1830) и центар текстилне индустрије.', kategorija: 'град', redosled: 6 },
            { naziv: 'Рим — уједињење Италије', alternativni_nazivi: 'Уједињење Италије|Гарибалди|Рим 1870', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [12.496, 41.903] }, godina: 1870, godina_tekst: '1861–1870.', opis: 'Завршетак уједињења Италије (Гарибалди, Кавур) и проглашење Рима за престоницу.', kategorija: 'догађај', redosled: 7 },
            { naziv: 'Версај — проглашење Немачког царства', alternativni_nazivi: 'Версај|Бизмарк|Уједињење Немачке', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [2.120, 48.805] }, godina: 1871, godina_tekst: '1871. год.', opis: 'Ото фон Бизмарк уједињује Немачку након Француско-пруског рата.', kategorija: 'догађај', redosled: 8 },
            { naziv: 'Берлински конгрес', alternativni_nazivi: 'Берлински конгрес|1878', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [13.405, 52.520] }, godina: 1878, godina_tekst: '1878. год.', opis: 'Међународно признање независности Србије и Црне Горе и аустроугарска окупација БиХ.', kategorija: 'догађај', redosled: 9 },
            { naziv: 'Сарајево — Видовдански атентат (1914)', alternativni_nazivi: 'Сарајево|Гаврило Принцип|1914', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [18.429, 43.858] }, godina: 1914, godina_tekst: '28. јун 1914.', opis: 'Гаврило Принцип извршио атентат на Франца Фердинанда — повод за Први светски рат.', kategorija: 'догађај', redosled: 10 }
        ]
    },

    // ===== 8. RAZRED =====
    {
        razred: 8,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 'r8-ist-medjuratni-period-1918-1939',
        naziv: 'Свет и Краљевина Југославија између два рата (1918–1939)',
        kratak_opis: 'Версајски мир, стварање Краљевине СХС/Југославије, Велика криза и успон тоталитаризма.',
        teze: [
            '1. децембра 1918. у Београду је проглашена Краљевина СХС, а 1921. донет Видовдански устав.',
            'Слом Њујоршке берзе 1929. изазвао је Велику светску економску кризу.',
            'Краљ Александар I Карађорђевић убијен је у атентату у Марсеју 1934. године.',
            'Нападом Немачке на Пољску 1. септембра 1939. започео је Други светски рат.'
        ],
        centar_lat: 47.0,
        centar_lng: 14.0,
        zum: 4,
        redosled: 3,
        planirani_broj: 9,
        stavke: [
            { naziv: 'Београд — проглашење Краљевине СХС', alternativni_nazivi: 'Београд|Краљевина СХС|1918', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.461, 44.812] }, godina: 1918, godina_tekst: '1. децембар 1918.', opis: 'Уједињење и настанак заједничке државе Јужних Словена.', kategorija: 'догађај', redosled: 1 },
            { naziv: 'Версај — мировна конференција у Паризу', alternativni_nazivi: 'Версај|Версајски мир|1919', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [2.120, 48.805] }, godina: 1919, godina_tekst: '1919. год.', opis: 'Мировни уговори којима је уређена Европа после Првог светског рата.', kategorija: 'догађај', redosled: 2 },
            { naziv: 'Женева — седиште Друштва народа', alternativni_nazivi: 'Женева|Друштво народа', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [6.143, 46.204] }, godina: 1920, godina_tekst: '1920. год.', opis: 'Прва међународна организација за очување мира у свету.', kategorija: 'догађај', redosled: 3 },
            { naziv: 'Рим — долазак фашизма на власт (Мусолини)', alternativni_nazivi: 'Рим 1922|Мусолини|Фашизам', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [12.496, 41.903] }, godina: 1922, godina_tekst: '1922. год.', opis: '„Марш на Рим“ и успостављање фашистичког режима у Италији.', kategorija: 'догађај', redosled: 4 },
            { naziv: 'Њујорк — слом берзе (Велика криза)', alternativni_nazivi: 'Њујорк|Велика криза|1929', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-74.011, 40.707] }, godina: 1929, godina_tekst: 'октобар 1929.', opis: '„Црни уторак“ на Вол стриту покренуо је светску економску депресију.', kategorija: 'догађај', redosled: 5 },
            { naziv: 'Берлин — долазак нацизма на власт', alternativni_nazivi: 'Берлин 1933|Хитлер|Нацизам', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [13.405, 52.520] }, godina: 1933, godina_tekst: '1933. год.', opis: 'Адолф Хитлер постаје канцелар Немачке и уводи нацистичку диктатуру.', kategorija: 'догађај', redosled: 6 },
            { naziv: 'Марсеј — атентат на краља Александра I', alternativni_nazivi: 'Марсеј|Краљ Александар|1934', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [5.369, 43.296] }, godina: 1934, godina_tekst: '9. октобар 1934.', opis: 'Убиство југословенског краља Александра I Карађорђевића током посете Француској.', kategorija: 'догађај', redosled: 7 },
            { naziv: 'Минхен — Минхенски споразум', alternativni_nazivi: 'Минхен|Минхенски споразум|1938', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [11.582, 48.135] }, godina: 1938, godina_tekst: '1938. год.', opis: 'Уступак западних сила Немачкој на рачун Чехословачке уочи рата.', kategorija: 'догађај', redosled: 8 },
            { naziv: 'Гдањск (Пољска) — почетак Другог светског рата', alternativni_nazivi: 'Гдањск|Пољска|1939', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [18.646, 54.352] }, godina: 1939, godina_tekst: '1. септембар 1939.', opis: 'Напад Немачке на Пољску означио је почетак Другог светског рата.', kategorija: 'битка', redosled: 9 }
        ]
    },
    {
        razred: 8,
        predmet: 'istorija',
        programi: ['SVI'],
        slug: 'r8-ist-hladni-rat-i-sfrj',
        naziv: 'Хладни рат, СФРЈ и савремени свет (1945–1999)',
        kratak_opis: 'Оснивање УН, блоковска подела, Несврстани, лет у свемир и догађаји крајем XX века.',
        teze: [
            'Уједињене нације основане су 1945. у Сан Франциску, док је свет убрзо подељен на НАТО и Варшавски пакт.',
            'У Београду је 1961. одржана Прва конференција Покрета несврстаних.',
            'Берлински зид (1961–1989) био је симбол Хладног рата, а Јуриј Гагарин (1961) и Аполо 11 (1969) обележили су освајање свемира.',
            'Дејтонским споразумом 1995. окончан је рат у БиХ и потврђена Република Српска, а 1999. извршена је НАТО агресија на СРЈ.'
        ],
        centar_lat: 38.0,
        centar_lng: 20.0,
        zum: 2,
        redosled: 4,
        planirani_broj: 10,
        stavke: [
            { naziv: 'Сан Франциско — оснивање Уједињених нација', alternativni_nazivi: 'Сан Франциско|УН|Уједињене нације', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-122.419, 37.775] }, godina: 1945, godina_tekst: '1945. год.', opis: 'Потписивање Повеље Уједињених нација ради очувања светског мира.', kategorija: 'догађај', redosled: 1 },
            { naziv: 'Хирошима (Јапан) — прва атомска бомба', alternativni_nazivi: 'Хирошима|Hirosima', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [132.455, 34.385] }, godina: 1945, godina_tekst: '6. август 1945.', opis: 'Прва употреба нуклеарног оружја у историји и крај Другог светског рата на Пацифику.', kategorija: 'догађај', redosled: 2 },
            { naziv: 'Бајконур — први човек у свемиру (Јуриј Гагарин)', alternativni_nazivi: 'Бајконур|Гагарин|Јуриј Гагарин', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [63.305, 45.965] }, godina: 1961, godina_tekst: '12. април 1961.', opis: 'Совјетски космонаут Јуриј Гагарин први је човек који је облетео Земљу у свемиру.', kategorija: 'догађај', redosled: 3 },
            { naziv: 'Београд — Прва конференција несврстаних', alternativni_nazivi: 'Београд 1961|Несврстани', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.461, 44.812] }, godina: 1961, godina_tekst: 'септембар 1961.', opis: 'Оснивачки самит Покрета несврстаних земаља у Београду.', kategorija: 'догађај', redosled: 4 },
            { naziv: 'Берлински зид (подизање 1961, пад 1989)', alternativni_nazivi: 'Берлински зид|Берлин', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [13.377, 52.516] }, godina: 1961, godina_tekst: '1961–1989.', opis: 'Симбол поделе Европе у Хладном рату; његов пад 1989. означио је крај блоковске поделе.', kategorija: 'догађај', redosled: 5 },
            { naziv: 'Куба — Кубанска ракетна криза', alternativni_nazivi: 'Куба|Кубанска криза|1962', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-82.366, 23.113] }, godina: 1962, godina_tekst: 'октобар 1962.', opis: 'Најопаснија криза Хладног рата између САД и СССР-а.', kategorija: 'догађај', redosled: 6 },
            { naziv: 'Кејп Канаверал — мисија Аполо 11 (Месец)', alternativni_nazivi: 'Аполо 11|Кејп Канаверал|Месец|1969', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-80.604, 28.573] }, godina: 1969, godina_tekst: '20. јул 1969.', opis: 'Лансирање мисије Аполо 11 и прво спуштање људи на Месец.', kategorija: 'догађај', redosled: 7 },
            { naziv: 'Дејтон (САД) — Дејтонски мировни споразум', alternativni_nazivi: 'Дејтон|Дејтонски споразум|1995', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [-84.191, 39.759] }, godina: 1995, godina_tekst: 'новембар 1995.', opis: 'Споразум којим је окончан рат у БиХ и међународно потврђена Република Српска.', kategorija: 'догађај', redosled: 8 },
            { naziv: 'Београд — НАТО агресија на СР Југославију', alternativni_nazivi: 'НАТО агресија|1999|Бомбардовање', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.461, 44.812] }, godina: 1999, godina_tekst: '24. март – 10. јун 1999.', opis: '78 дана бомбардовања СР Југославије без одобрења Савета безбедности УН.', kategorija: 'догађај', redosled: 9 },
            { naziv: 'Битка на Кошарама', alternativni_nazivi: 'Кошаре|Битка на Кошарама', tip_geometrije: 'Point', geometrija: { type: 'Point', coordinates: [20.223, 42.517] }, godina: 1999, godina_tekst: 'април–јун 1999.', opis: 'Јуначка одбрана државне границе на Проклетијама током 1999. године.', kategorija: 'битка', redosled: 10 }
        ]
    }
];

module.exports = { SKOLA_SEED_IST_5_8 };
