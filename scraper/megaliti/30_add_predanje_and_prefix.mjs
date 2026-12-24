import fs from 'node:fs';

const p = 'c:/karta/data/troja.geojson';
const fc = JSON.parse(fs.readFileSync(p, 'utf8'));

const PREFIX = 'По једној од теорија ово је Хомерова Троја; ';
let prefixed = 0;
for (const f of fc.features) {
  if (f.properties?.razred === '0') {
    const opis = f.properties.opis || '';
    if (!opis.startsWith(PREFIX)) {
      f.properties.opis = PREFIX + opis;
      prefixed++;
    }
  }
}

// Add 3 starter entries for razred = 5 (предање)
const predanja = [
  {
    opis: 'Бијело Поље (Црна Гора) – теренска истраживања Милмана Перија и Алберта Лорда (1933–1935); гуслар Авдо Међедовић извео је епске песме од преко 12.000 стихова, кључан доказ за хомерску усмену епику.',
    izvor: 'https://chs.harvard.edu/curated-article/milman-parry-collection/',
    coords: [19.7476, 43.0383],
  },
  {
    opis: 'Фрушка гора – народно предање о некадашњем Панонском мору и „гвозденим алкама“ за везивање бродова на обронцима планине.',
    izvor: 'https://sr.wikipedia.org/wiki/%D0%A4%D1%80%D1%83%D1%88%D0%BA%D0%B0_%D0%B3%D0%BE%D1%80%D0%B0',
    coords: [19.71, 45.15],
  },
  {
    opis: 'Авала (Шумадија) – народно предање о некадашњем мору у Панонији и везивању лађа за алке на висовима изнад Дунава.',
    izvor: 'https://sr.wikipedia.org/wiki/%D0%90%D0%B2%D0%B0%D0%BB%D0%B0',
    coords: [20.5161, 44.6889],
  },
];

let added = 0;
for (const pr of predanja) {
  if (!fc.features.some(f => f.properties?.izvor === pr.izvor)) {
    fc.features.push({
      type: 'Feature',
      properties: { razred: '5', vrsta: '0', podvrsta: '', opis: pr.opis, izvor: pr.izvor },
      geometry: { type: 'Point', coordinates: pr.coords },
    });
    added++;
  }
}

fs.writeFileSync(p, JSON.stringify(fc, null, 2), 'utf8');
console.log({ prefixed, added, total: fc.features.length });
