import fs from 'node:fs';

const p = 'c:/karta/data/troja.geojson';
const fc = JSON.parse(fs.readFileSync(p, 'utf8'));

const additions = [
  // --- 3 НОВЕ АНТИЧКЕ ПУТАЊЕ (razred=4: путања, vrsta=1: претпоставка) ---
  {
    type: 'Feature',
    properties: {
      razred: '4', vrsta: '1', podvrsta: '',
      opis: 'Путања Аргонаута (Аполоније са Родоса, Аргонаутика) – повратак са Црног мора узводно Истром (Дунавом) и Савом до Емоне (Љубљане) и силазак у Јадранско море.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%90%D1%80%D0%B3%D0%BE%D0%BD%D0%B0%D1%83%D1%82%D0%B8',
    },
    geometry: {
      type: 'LineString',
      coordinates: [
        [29.65, 45.20], [28.80, 45.18], [28.00, 45.27], [25.95, 43.88], [22.88, 43.98],
        [22.29, 44.64], [20.45, 44.82], [19.61, 44.97], [18.01, 45.15], [16.38, 45.48],
        [14.51, 46.05], [13.72, 45.65], [13.45, 45.25], [15.10, 43.60], [17.40, 41.80],
        [19.05, 40.40], [20.15, 39.10], [20.68, 38.43]
      ],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '4', vrsta: '1', podvrsta: '',
      opis: 'Енејин пут из Троје до Лацијума/Рима (Вергилије, Енејида) – пловидба преко Делоса, Крита, Бутринта („Мале Троје“ у Епиру), Картагине и Сицилије до ушћа Тибра.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%95%D0%BD%D0%B5%D1%98%D0%B8%D0%B4%D0%B0',
    },
    geometry: {
      type: 'LineString',
      coordinates: [
        [26.10, 40.00], [25.60, 38.70], [25.27, 37.40], [25.10, 35.80], [23.30, 35.20],
        [21.10, 36.60], [20.30, 38.60], [20.00, 39.74], [19.10, 40.10], [17.20, 38.40],
        [16.05, 37.65], [14.60, 36.60], [12.30, 37.30], [10.35, 36.85], [12.35, 38.10],
        [13.40, 40.30], [12.42, 41.66]
      ],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '4', vrsta: '1', podvrsta: '',
      opis: 'Антеноров пут (Тит Ливије, Вергилије) – пловидба тројанских Енета/Венета након пада Троје ка северном Јадрану и оснивање Падове (Патавијума).',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%90%D0%BD%D1%82%D0%B5%D0%BD%D0%BE%D1%80',
    },
    geometry: {
      type: 'LineString',
      coordinates: [
        [26.10, 40.00], [25.00, 38.70], [24.65, 38.05], [23.30, 36.35], [20.10, 38.30],
        [19.05, 40.40], [16.80, 42.20], [14.50, 43.80], [12.70, 45.10], [12.25, 45.38], [11.88, 45.41]
      ],
    },
  },

  // --- ПРЕДАЊА О ЕНЕЈИ, АНТЕНОРУ И ХЕРАКЛУ (razred=5: предање, vrsta=0: стварно на терену) ---
  {
    type: 'Feature',
    properties: {
      razred: '5', vrsta: '0', podvrsta: '',
      opis: 'Лавинијум / Рим (Лацијум, Италија) – према Енејиди и римском предању, тројански јунак Енеја се искрцао овде након пада Троје, а његови потомци основали су Рим.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%95%D0%BD%D0%B5%D1%98%D0%B0',
    },
    geometry: { type: 'Point', coordinates: [12.482, 41.662] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '5', vrsta: '0', podvrsta: '',
      opis: 'Падова / Патавијум (Италија) – према античком предању (Ливије, Вергилије), град је основао тројански старешина Антенор са Енетима/Венетима након пада Троје.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%9F%D0%B0%D0%B4%D0%BE%D0%B2%D0%B0',
    },
    geometry: { type: 'Point', coordinates: [11.877, 45.406] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '5', vrsta: '0', podvrsta: '',
      opis: 'Баиле Херкулане (Херкулова бања, долина Черне код Ђердапа) – римска бања из 2. века н. е. (Ad Aquas Herculis) са локалним предањем о Херакловом одмору у овом крају.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%91%D0%B0%D0%B8%D0%BB%D0%B5_%D0%A5%D0%B5%D1%80%D0%BA%D1%83%D0%BB%D0%B0%D0%BD%D0%B5',
    },
    geometry: { type: 'Point', coordinates: [22.414, 44.878] },
  },

  // --- ПЕЛЕЈ, ТЕЛАМОН И ХЕРАКЛЕ (razred=1: назив, vrsta=0: стварно на терену) ---
  {
    type: 'Feature',
    properties: {
      razred: '1', vrsta: '0', podvrsta: '',
      opis: 'Фтија (Тесалија) – краљевство Пелеја (Аргонаута и оца Ахиловог) и домовина Мирмидонаца из Илијаде.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%9F%D0%B5%D0%BB%D0%B5%D1%98',
    },
    geometry: { type: 'Point', coordinates: [22.43, 38.90] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '1', vrsta: '0', podvrsta: '',
      opis: 'Саламина – острво краља Теламона (саборца Херакловог у првом походу на Троју и Аргонаута, оца Ајантовог у Илијади).',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%A2%D0%B5%D0%BB%D0%B0%D0%BC%D0%BE%D0%BD',
    },
    geometry: { type: 'Point', coordinates: [23.50, 37.95] },
  },
  {
    type: 'Feature',
    properties: {
      razred: '1', vrsta: '0', podvrsta: '',
      opis: 'Хераклеја Линкестис (код Битоља, Пелагонија) – антички град назван по Хераклу на простору Брига/Пелагоније.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%A5%D0%B5%D1%80%D0%B0%D0%BA%D0%BB%D0%B5%D1%98%D0%B0_%D0%9B%D0%B8%D0%BD%D0%BA%D0%B5%D1%81%D1%82%D0%B8%D1%81',
    },
    geometry: { type: 'Point', coordinates: [21.342, 41.011] },
  },
];

let added = 0;
for (const a of additions) {
  if (!fc.features.some(f => f.properties?.izvor === a.properties.izvor)) {
    fc.features.push(a);
    added++;
  }
}

fs.writeFileSync(p, JSON.stringify(fc, null, 2), 'utf8');
console.log({ added, total: fc.features.length });
