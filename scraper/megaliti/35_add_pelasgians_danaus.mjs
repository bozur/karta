import fs from 'node:fs';

const p = 'c:/karta/data/troja.geojson';
const fc = JSON.parse(fs.readFileSync(p, 'utf8'));

const additions = [
  {
    type: 'Feature',
    properties: {
      razred: '1', vrsta: '1', podvrsta: '',
      opis: 'Пелазги / Пеласти – предхеленско становништво Тесалије, Епира, Аркадије и северног Егеја; у Илијади савезници Тројанаца, а по Херодоту старији становници Хеладе.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%9F%D0%B5%D0%BB%D0%B0%D0%B7%D0%B3%D0%B8',
    },
    geometry: {
      type: 'Polygon',
      coordinates: [[[20.3, 39.9], [22.8, 40.0], [23.3, 39.0], [22.9, 38.2], [22.5, 37.2], [21.5, 37.3], [20.7, 38.8], [20.3, 39.9]]],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '4', vrsta: '1', podvrsta: '',
      opis: 'Предање о доласку Данаја из Египта у Аргос (Херодот, Есхил). Почетак: делта Нила (Египат) → Крај: Аргос / Пелопонез (преко Родоса и Егеја).',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%94%D0%B0%D0%BD%D0%B0%D1%98',
    },
    geometry: {
      type: 'LineString',
      coordinates: [[30.05, 31.35], [29.40, 33.80], [28.20, 36.10], [26.80, 36.60], [24.60, 36.85], [23.15, 37.18], [22.80, 37.55]],
    },
  },
  {
    type: 'Feature',
    properties: {
      razred: '5', vrsta: '0', podvrsta: '',
      opis: 'Аргос (Пелопонез) – античко средиште Данајаца; по предању овде је из Египта допловио Данај, по коме Хомер Ахејце назива Данајцима.',
      izvor: 'https://sr.wikipedia.org/wiki/%D0%90%D1%80%D0%B3%D0%BE%D1%81',
    },
    geometry: { type: 'Point', coordinates: [22.728, 37.633] },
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
