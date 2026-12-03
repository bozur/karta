import fs from 'node:fs';

const p = 'c:/karta/data/troja.geojson';
const fc = JSON.parse(fs.readFileSync(p, 'utf8'));

const url = 'https://sr.wikipedia.org/wiki/%D0%98%D0%BB%D0%B8%D1%80%D0%B8';
if (!fc.features.some(f => f.properties?.izvor === url)) {
  fc.features.push({
    type: 'Feature',
    properties: {
      razred: '1', // назив
      vrsta: '1',  // претпоставка
      podvrsta: '',
      opis: 'Илири / Илирија – античка област источног Јадрана и западног Хелма (обухвата Габелу, Скадар и залеђе); у појединим хипотезама назив Илира доводи се у везу са Илионом (Тројом).',
      izvor: url,
    },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [14.5, 45.3], [16.5, 45.0], [18.5, 44.5], [19.8, 43.3], [20.3, 42.3],
        [20.2, 40.6], [19.4, 40.3], [19.1, 41.8], [18.2, 42.6], [16.8, 43.3],
        [15.2, 44.1], [14.5, 45.3]
      ]],
    },
  });
  fs.writeFileSync(p, JSON.stringify(fc, null, 2), 'utf8');
  console.log('Added Iliri polygon. Total features:', fc.features.length);
} else {
  console.log('Iliri polygon already present.');
}
