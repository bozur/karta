import fs from 'node:fs';

const fc = JSON.parse(fs.readFileSync('c:/karta/data/troja.geojson', 'utf8'));

// Deduplicated, curated European & Mediterranean toponyms named Троја / Тројан / Троада / Илион
// razred: 1 = назив, vrsta: 0 = стварно на терену, podvrsta: ''
const toponyms = [
  { name: 'Илион (Деспотико, Епир)', lat: 39.73887, lon: 20.56576, opis: 'Илион (Ilium) – антички локалитет код Деспотика близу Јањине у Епиру, Грчка.', url: 'https://www.wikidata.org/wiki/Q13527270' },
  { name: 'Троја (Спас, Дебар)', lat: 41.55000, lon: 20.48167, opis: 'Троја (Спас) – археолошко налазиште код Дебра у западној Северној Македонији.', url: 'https://www.wikidata.org/wiki/Q12911093' },
  { name: 'Тројани (Оровник, Охрид)', lat: 41.17833, lon: 20.77333, opis: 'Тројани (Оровник) – археолошко налазиште и некадашње село код Охрида.', url: 'https://www.wikidata.org/wiki/Q98359782' },
  { name: 'Тројаци (Прилеп)', lat: 41.37250, lon: 21.73972, opis: 'Тројаци – насеље код Прилепа у Пелагонији (Северна Македонија).', url: 'https://www.wikidata.org/wiki/Q3074224' },
  { name: 'Тројак (Дебар, Албанија)', lat: 41.79361, lon: 20.39250, opis: 'Тројак – село у области Дебра, Албанија.', url: 'https://www.wikidata.org/wiki/Q16360107' },
  { name: 'Тројан (Проклетије)', lat: 42.55110, lon: 19.74970, opis: 'Тројан – планински врх на Проклетијама (Црна Гора / Албанија), недалеко од Скадра.', url: 'https://www.wikidata.org/wiki/Q6737351' },
  { name: 'Тројани (планина, БиХ)', lat: 43.57444, lon: 18.22028, opis: 'Тројани – планина у Херцеговини / Босни и Херцеговини.', url: 'https://www.wikidata.org/wiki/Q21733894' },
  { name: 'Тројанов Град (Цер)', lat: 44.58833, lon: 19.52361, opis: 'Тројанов Град – античко/средњовековно утврђење на планини Цер у западној Србији.', url: 'https://www.wikidata.org/wiki/Q283402' },
  { name: 'Тројане (Словенија)', lat: 46.18808, lon: 14.88302, opis: 'Тројане – насеље и превој у централној Словенији (античка Atrans).', url: 'https://www.wikidata.org/wiki/Q841428' },
  { name: 'Тројан и Тројанска планина (Бугарска)', lat: 42.72000, lon: 24.78100, opis: 'Тројанска планина (и град Тројан) на Старој планини у Бугарској.', url: 'https://www.wikidata.org/wiki/Q20499169' },
  { name: 'Тројанул (Румунија)', lat: 44.00143, lon: 25.02106, opis: 'Тројанул – насеље у округу Телеорман у јужној Румунији.', url: 'https://www.wikidata.org/wiki/Q2721535' },
  { name: 'Тројан (Валча, Румунија)', lat: 45.07848, lon: 24.34895, opis: 'Тројан – локалитет у округу Валча у Румунији.', url: 'https://www.wikidata.org/wiki/Q12742573' },
  { name: 'Троада (област, Мала Азија)', lat: 39.80000, lon: 26.40000, opis: 'Троада – историјска област у северозападној Малој Азији око Хисарлика.', url: 'https://sr.wikipedia.org/wiki/%D0%A2%D1%80%D0%BE%D0%B0%D0%B4%D0%B0' },
  { name: 'Илион (Атика, Грчка)', lat: 38.03333, lon: 23.70000, opis: 'Илион – насеље у области Атике код Атине, Грчка.', url: 'https://www.wikidata.org/wiki/Q556471' },
  { name: 'Троја (Фођа, Италија)', lat: 41.36313, lon: 15.31235, opis: 'Троја (Troia) – историјски град у Апулији, јужна Италија.', url: 'https://www.wikidata.org/wiki/Q33721935' },
  { name: 'Троја (полуострво, Португалија)', lat: 38.49100, lon: -8.90300, opis: 'Троја (Tróia) – полуострво и антички локалитет на атлантској обали Португалије.', url: 'https://www.wikidata.org/wiki/Q30938979' },
  { name: 'Троа (Француска)', lat: 48.29730, lon: 4.07440, opis: 'Троа (Troyes) – град у Француској (име по келтском племену Трикаси, често навођен у прегледима топонима).', url: 'https://en.wikipedia.org/wiki/Troyes' },
  { name: 'Троја (Праг, Чешка)', lat: 50.11800, lon: 14.41400, opis: 'Троја – четврт у Прагу, Чешка.', url: 'https://en.wikipedia.org/wiki/Troja_(Prague)' },
  { name: 'Тројановице (Чешка)', lat: 49.52038, lon: 18.23803, opis: 'Тројановице – село у Моравско-шлеском крају, Чешка.', url: 'https://www.wikidata.org/wiki/Q973536' },
  { name: 'Река Троја (Пољска)', lat: 50.16417, lon: 17.71944, opis: 'Троја – река у јужној Пољској (Опољско војводство).', url: 'https://www.wikidata.org/wiki/Q2455065' },
  { name: 'Троја (Немачка)', lat: 53.24810, lon: 12.72310, opis: 'Троја – насеље у североисточној Немачкој (Мекленбург).', url: 'https://www.wikidata.org/wiki/Q1741354' },
  { name: 'Тројан (Молдавија)', lat: 46.54056, lon: 28.46972, opis: 'Тројан – село у округу Леова, Молдавија.', url: 'https://www.wikidata.org/wiki/Q4464036' },
  { name: 'Тројани (Лавовска област, Украјина)', lat: 49.44389, lon: 23.26639, opis: 'Тројани – село у Лавовској области, западна Украјина.', url: 'https://www.wikidata.org/wiki/Q4464105' },
  { name: 'Тројанивка (Волињ, Украјина)', lat: 51.33361, lon: 25.28556, opis: 'Тројанивка – село у Волињској области, Украјина.', url: 'https://www.wikidata.org/wiki/Q4464060' },
  { name: 'Тројанив (Житомир, Украјина)', lat: 50.11333, lon: 28.52306, opis: 'Тројанив – село у Житомирској области, Украјина.', url: 'https://www.wikidata.org/wiki/Q4464054' },
  { name: 'Тројанка (Кировоград, Украјина)', lat: 48.40583, lon: 30.64639, opis: 'Тројанка – село у Кировоградској области, Украјина.', url: 'https://www.wikidata.org/wiki/Q4464046' },
  { name: 'Тројани (Николајев, Украјина)', lat: 47.53333, lon: 32.45806, opis: 'Тројани – село у Николајевској области, јужна Украјина.', url: 'https://www.wikidata.org/wiki/Q4464106' },
];

// Avoid duplicating any already-added URL
const existingUrls = new Set(fc.features.map(f => f.properties?.izvor));
let added = 0;
for (const t of toponyms) {
  if (existingUrls.has(t.url)) continue;
  fc.features.push({
    type: 'Feature',
    properties: {
      razred: '1', // назив
      vrsta: '0',  // стварно на терену
      podvrsta: '',
      opis: t.opis,
      izvor: t.url,
    },
    geometry: { type: 'Point', coordinates: [t.lon, t.lat] },
  });
  added++;
}

fs.writeFileSync('c:/karta/data/troja.geojson', JSON.stringify(fc, null, 2), 'utf8');
console.log(`Added ${added} Troy-related toponyms. Total features in data/troja.geojson: ${fc.features.length}`);
