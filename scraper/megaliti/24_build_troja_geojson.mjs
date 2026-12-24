import fs from 'node:fs';

const pannonian100m = JSON.parse(fs.readFileSync('c:/karta/scraper/megaliti/pannonian_100m.json', 'utf8'));

// razred: 0=Хисарлик, 1=Габела, 2=Скадар, 3=Панонија/Подунавље, 4=Епир, 5=Енглеска, 6=остале теорије и општи трагови
// vrsta:  0=Троја, 1=назив, 2=природна одлика, 3=археолошки траг, 4=путања
// podvrsta: 0=поткрепљује (за), 1=оспорава (против), 2=неутрална чињеница

const features = [
  // --- 1. ПРЕДЛОЖЕНЕ ТРОЈЕ (Points) ---
  {
    type: 'Feature',
    properties: {
      razred: '0', vrsta: '0', podvrsta: '0',
      opis: 'Хисарлик (Мала Азија) – предложена локација Троје по Шлиману, Дерпфелду и Корфману. Вишеслојно бронзанодопско утврђење код Дарданела.',
      izvor: 'https://whc.unesco.org/en/list/849/',
    },
    geometry: { type: 'Point', coordinates: [26.2389, 39.9575] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '1', vrsta: '0', podvrsta: '0',
      opis: 'Габела на Неретви – предложена локација Троје по Роберту Салинасу Прајсу („Хомерова слепа публика“). Остаци древних бедема и топографска подударност са реком и пољем.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%93%D0%B0%D0%B1%D0%B5%D0%BB%D0%B0',
    },
    geometry: { type: 'Point', coordinates: [17.6869, 43.0636] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '2', vrsta: '0', podvrsta: '0',
      opis: 'Скадар (ушће Бојане и Дрима) – предложена локација Троје у скадарској хипотези; близина Јадранског мора, Скадарског језера и античких племена Дарданаца и Брига.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%A1%D0%BA%D0%B0%D0%B4%D0%B0%D1%80',
    },
    geometry: { type: 'Point', coordinates: [19.4936, 42.0465] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '3', vrsta: '0', podvrsta: '0',
      opis: 'Подунавско-панонски кандидат (Ђердап / Банат) – оквирно подручје хипотеза које Троју и хомерску географију повезују са Подунављем и воденим површинама Паноније.',
      izvor: 'https://karta.sr',
    },
    geometry: { type: 'Point', coordinates: [21.3917, 44.8125] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '4', vrsta: '0', podvrsta: '0',
      opis: 'Бутринт / Цестрија („Мала Троја“ – Parva Troia у Епиру) – Вергилије у III књизи Енејиде описује епирски Илион који су основали Хелен и Андромаха, са „Скејским вратима“.',
      izvor: 'https://en.wikipedia.org/wiki/Butrint',
    },
    geometry: { type: 'Point', coordinates: [20.0203, 39.7458] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '5', vrsta: '0', podvrsta: '0',
      opis: 'Гог Магог брда код Кембриџа (Енглеска) – предложена локација Троје по Иману Вилкенсу („Where Troy Once Stood“), уз претпоставку атлантске хомерске географије.',
      izvor: 'https://en.wikipedia.org/wiki/Iman_Wilkens',
    },
    geometry: { type: 'Point', coordinates: [0.1819, 52.1592] },
  },

  // --- 2. КЉУЧНИ АРГУМЕНТИ, ТОПОНИМИ И ПРИРОДНЕ ОДЛИКЕ (Points) ---
  {
    type: 'Feature',
    properties: {
      razred: '0', vrsta: '2', podvrsta: '1',
      opis: 'Излазак Сунца из мора – хомерски опис који се наводи као географски аргумент ПРОТИВ Хисарлика (где је море западно од града, а копно на истоку).',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%98%D0%BB%D0%B8%D1%98%D0%B0%D0%B4%D0%B0',
    },
    geometry: { type: 'Point', coordinates: [26.05, 39.96] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '0', vrsta: '2', podvrsta: '0',
      opis: 'Планина Ида (Каз Даги, Мала Азија) – планина југоисточно од Хисарлика, истог имена као Хомерова Ида са које богови посматрају битку.',
      izvor: 'https://en.wikipedia.org/wiki/Mount_Ida_(Turkey)',
    },
    geometry: { type: 'Point', coordinates: [26.8333, 39.7] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '1', vrsta: '1', podvrsta: '0',
      opis: 'Мљет (Мелита / Огигија) – јадранско острво које се у јадранској хипотези доводи у везу са Калипсиним острвом Огигијом из Одисеје.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%9C%D1%99%D0%B5%D1%82',
    },
    geometry: { type: 'Point', coordinates: [17.52, 42.745] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '1', vrsta: '1', podvrsta: '0',
      opis: 'Корчула (Керкира Мелена) – острво на Јадрану које се у јадранским тумачењима Одисеје повезује са земљом Феачана и пловидбом ка Итаки.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%9A%D0%BE%D1%80%D1%87%D1%83%D0%BB%D0%B0',
    },
    geometry: { type: 'Point', coordinates: [16.9, 42.95] },
  },
  // Епирски трагови
  {
    type: 'Feature',
    properties: {
      razred: '4', vrsta: '1', podvrsta: '0',
      opis: 'Додона (Епир) – најстарије хеленско пророчиште Зевса, директно поменуто у Илијади и Одисеји, у непосредном залеђу епирске „Мале Троје“.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%94%D0%BE%D0%B4%D0%BE%D0%BD%D0%B0',
    },
    geometry: { type: 'Point', coordinates: [20.7878, 39.5464] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '4', vrsta: '2', podvrsta: '0',
      opis: 'Река Тијамис / Каламас (епирски Ксант и Симоис) – река у Теспротији/Цестрији која се у епирском предању (Енејида III) повезује са тројанским рекама.',
      izvor: 'https://en.wikipedia.org/wiki/Thyamis',
    },
    geometry: { type: 'Point', coordinates: [20.25, 39.55] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '4', vrsta: '2', podvrsta: '0',
      opis: 'Река Ахерон и Некромантејон (Епир) – античка река подземног света и светилиште из Одисеје, смештени у Епиру недалеко од Цестрије и Итаке.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%90%D1%85%D0%B5%D1%80%D0%BE%D0%BD',
    },
    geometry: { type: 'Point', coordinates: [20.534, 39.236] },
  },
  // Општи референтни локалитети
  {
    type: 'Feature',
    properties: {
      razred: '6', vrsta: '1', podvrsta: '2',
      opis: 'Итака (Јонско море) – острво Одисеја у Одисеји, кључна референтна тачка за реконструкцију правца повратка из Троје.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%98%D1%82%D0%B0%D0%BA%D0%B0',
    },
    geometry: { type: 'Point', coordinates: [20.6767, 38.4285] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '6', vrsta: '3', podvrsta: '2',
      opis: 'Микена – седиште краља Агамемнона и главно бронзанодопско упориште Ахејаца (Данајаца) у Илијади.',
      izvor: 'https://whc.unesco.org/en/list/941/',
    },
    geometry: { type: 'Point', coordinates: [22.7561, 37.7308] },
  },

  // --- 3. ПОЛИГОНИ АНТИЧКИХ ПЛЕМЕНА / САВЕЗНИКА ТРОЈЕ (Polygons) ---
  {
    type: 'Feature',
    properties: {
      razred: '6', vrsta: '1', podvrsta: '2',
      opis: 'Дарданци – један од главних савезника Тројанаца у Илијади, историјски посведочени на централном Хелму (Стара Србија).',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%94%D0%B0%D1%80%D0%B4%D0%B0%D0%BD%D1%86%D0%B8',
    },
    geometry: {
      type: 'Polygon',
      coordinates: [[[20.3, 42.9], [21.3, 43.35], [22.25, 43.2], [22.35, 42.4], [21.7, 41.9], [20.85, 42.0], [20.25, 42.45], [20.3, 42.9]]],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '6', vrsta: '1', podvrsta: '2',
      opis: 'Бриги (Фриги) – античко племе на простору Пелагоније, западне Македоније и јужне Албаније; савезници Троје (Фрижани) према Херодоту пореклом са Хелма.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%91%D1%80%D0%B8%D0%B3%D0%B8',
    },
    geometry: {
      type: 'Polygon',
      coordinates: [[[19.9, 41.2], [20.9, 41.5], [21.7, 41.35], [21.6, 40.75], [20.6, 40.55], [19.8, 40.8], [19.9, 41.2]]],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '6', vrsta: '1', podvrsta: '2',
      opis: 'Пеонци – савезници Тројанаца из Илијаде који долазе „са широког Аксија“ (река Вардар), насељени у долини Вардара и Брегалнице.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%9F%D0%B5%D0%BE%D0%BD%D1%86%D0%B8',
    },
    geometry: {
      type: 'Polygon',
      coordinates: [[[21.65, 42.0], [22.5, 42.1], [22.8, 41.45], [22.2, 41.05], [21.6, 41.3], [21.65, 42.0]]],
    },
  },

  // --- 4. ЈЕДНА РЕАЛНА SRTM КОНТУРА ПАНОНСКОГ БАСЕНА (100м) ---
  {
    type: 'Feature',
    properties: {
      razred: '3', vrsta: '2', podvrsta: '0',
      opis: 'Контура Панонског басена на 100 м н.в. (SRTM модел терена) – илустрација хипотетичког нивоа воде у панонској теорији о Троји.',
      izvor: 'https://registry.opendata.aws/terrain-tiles/',
    },
    geometry: { type: 'Polygon', coordinates: [pannonian100m] },
  },

  // --- 5. ПУТАЊЕ ПОХОДА И ОДИСЕЈЕВОГ ПОВРАТКА (100% преко мора!) ---
  {
    type: 'Feature',
    properties: {
      razred: '0', vrsta: '4', podvrsta: '0',
      opis: 'Поход Ахејаца (Арголски залив – рт Сунион – Аулида – Скирос – Лемнос – Дарданели/Хисарлик).',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%A2%D1%80%D0%BE%D1%98%D0%B0%D0%BD%D1%81%D0%BA%D0%B8_%D1%80%D0%B0%D1%82',
    },
    geometry: {
      type: 'LineString',
      coordinates: [[22.80, 37.55], [23.35, 37.25], [24.08, 37.62], [24.15, 38.05], [23.65, 38.44], [24.55, 38.90], [25.25, 39.90], [26.16, 40.00]],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '0', vrsta: '4', podvrsta: '0',
      opis: 'Одисејев повратак (средоземна путања: Дарданели – трачка обала – Егеј – рт Малеја – Сицилија – Месински мореуз – Јонско море – Итака).',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%9E%D0%B4%D0%B8%D1%81%D0%B5%D1%98%D0%B0',
    },
    geometry: {
      type: 'LineString',
      coordinates: [
        [26.16, 40.00], [25.55, 40.82], [24.85, 39.30], [24.30, 37.50], [23.30, 36.38],
        [20.20, 35.60], [16.50, 36.10], [15.20, 36.60], [15.65, 38.22], [16.15, 37.85],
        [17.30, 38.80], [19.40, 38.55], [20.68, 38.43]
      ],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '1', vrsta: '4', podvrsta: '0',
      opis: 'Одисејев повратак (јадранска путања: ушће Неретве – Пељешки канал – Корчула – Мљет – Палагружа – Отрант – Јонско море – Итака).',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%93%D0%B0%D0%B1%D0%B5%D0%BB%D0%B0',
    },
    geometry: {
      type: 'LineString',
      coordinates: [
        [17.687, 43.064], [17.44, 43.02], [17.15, 42.99], [16.85, 42.94], [17.52, 42.79],
        [16.26, 42.39], [18.90, 40.40], [19.65, 39.45], [20.68, 38.43]
      ],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '2', vrsta: '4', podvrsta: '0',
      opis: 'Пловна путања Итака – Отрантска врата – ушће Бојане – Скадар.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%A1%D0%BA%D0%B0%D0%B4%D0%B0%D1%80',
    },
    geometry: {
      type: 'LineString',
      coordinates: [[20.68, 38.43], [19.65, 39.50], [19.10, 40.45], [19.22, 41.30], [19.37, 41.86], [19.494, 42.047]],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '4', vrsta: '4', podvrsta: '0',
      opis: 'Пловна путања Бутринт (Епир) – Крфски мореуз – Јонско море – Итака.',
      izvor: 'https://en.wikipedia.org/wiki/Butrint',
    },
    geometry: {
      type: 'LineString',
      coordinates: [[20.00, 39.74], [19.95, 39.60], [20.08, 39.35], [20.30, 38.90], [20.68, 38.43]],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '5', vrsta: '4', podvrsta: '0',
      opis: 'Атлантска путања повратка (залив Вош / Енглеска – Северно море – Ламанш – Бискај – Гибралтар – Средоземље – Итака, по Вилкенсу).',
      izvor: 'https://en.wikipedia.org/wiki/Iman_Wilkens',
    },
    geometry: {
      type: 'LineString',
      coordinates: [
        [0.35, 52.95], [1.85, 52.40], [1.45, 51.05], [-1.50, 49.90], [-5.20, 48.60],
        [-7.50, 45.50], [-9.60, 43.20], [-9.60, 38.70], [-9.20, 36.80], [-5.60, 35.95],
        [-1.00, 36.60], [5.50, 37.80], [11.50, 37.50], [15.00, 36.50], [18.50, 37.50], [20.68, 38.43]
      ],
    },
  },
];

const fc = { type: 'FeatureCollection', features };
fs.writeFileSync('c:/karta/data/troja.geojson', JSON.stringify(fc, null, 2), 'utf8');
console.log(`Updated data/troja.geojson: total=${features.length} (Points=${features.filter(f => f.geometry.type === 'Point').length}, Polygons=${features.filter(f => f.geometry.type === 'Polygon').length}, LineStrings=${features.filter(f => f.geometry.type === 'LineString').length})`);
