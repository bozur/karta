import fs from 'node:fs';

const p = 'c:/karta/data/troja.geojson';
const fc = JSON.parse(fs.readFileSync(p, 'utf8'));

const scyllaPoints = [
  {
    opis: 'Ђердапска клисура – Казан (Скила и Харибда?) – најужи речни кланац Дунава са стрмим литицама и снажним вировима; у подунавским хипотезама доводи се у везу са Скилом и Харибдом из Одисеје.',
    izvor: 'https://sr.wikipedia.org/wiki/%D0%82%D0%B5%D1%80%D0%B4%D0%B0%D0%BF%D1%81%D0%BA%D0%B0_%D0%BA%D0%BB%D0%B8%D1%81%D1%83%D1%80%D0%B0',
    coords: [22.295, 44.637],
  },
  {
    opis: 'Месински мореуз (Скила и Харибда?) – традиционална античка идентификација Скиле (калабријска стена Сцила) и Харибде (морски вирови између Сицилије и Италије) из Одисеје.',
    izvor: 'https://sr.wikipedia.org/wiki/%D0%A1%D0%BA%D0%B8%D0%BB%D0%B0_%D0%B8_%D0%A5%D0%B0%D1%80%D0%B8%D0%B1%D0%B4%D0%B0',
    coords: [15.637, 38.248],
  },
  {
    opis: 'Гибралтарски мореуз (Скила и Харибда?) – антички Херкулови стубови, у атлантским хипотезама довођен у везу са Скилом и Харибдом и пролазом ка океану у Одисеји.',
    izvor: 'https://sr.wikipedia.org/wiki/%D0%93%D0%B8%D0%B1%D1%80%D0%B0%D0%BB%D1%82%D0%B0%D1%80%D1%81%D0%BA%D0%B8_%D0%BC%D0%BE%D1%80%D0%B5%D1%83%D0%B7',
    coords: [-5.60, 35.98],
  },
];

let added = 0;
for (const sp of scyllaPoints) {
  if (!fc.features.some(f => f.properties?.izvor === sp.izvor)) {
    fc.features.push({
      type: 'Feature',
      properties: { razred: '2', vrsta: '1', podvrsta: '', opis: sp.opis, izvor: sp.izvor },
      geometry: { type: 'Point', coordinates: sp.coords },
    });
    added++;
  }
}

fs.writeFileSync(p, JSON.stringify(fc, null, 2), 'utf8');
console.log({ added, total: fc.features.length });
