import fs from 'node:fs';

const p = 'c:/karta/data/troja.geojson';
const fc = JSON.parse(fs.readFileSync(p, 'utf8'));

// 1. Add ancient chronology to Danaus route description
for (const f of fc.features) {
  if ((f.properties?.opis || '').startsWith('Предање о доласку Данаја')) {
    f.properties.opis = 'Предање о доласку Данаја из Египта у Аргос (Херодот, Есхил; по античкој Парској хроници ~1511. п. н. е., XVI–XV век п. н. е.). Почетак: делта Нила → Крај: Аргос.';
  }
}

// 2. Add 4 key Homeric/Trojan-cycle tribe polygons
const tribes = [
  {
    opis: 'Венети / Енети (северни Јадран) – античко племе у области данашњег Венета; по Титу Ливију и Вергилију потомци тројанских савезника Енета које је довео Антенор.',
    izvor: 'https://sr.wikipedia.org/wiki/%D0%88%D0%B0%D0%B4%D1%80%D0%B0%D0%BD%D1%81%D0%BA%D0%B8_%D0%92%D0%B5%D0%BD%D0%B5%D1%82%D0%B8',
    ring: [[10.8, 45.7], [12.3, 46.1], [13.5, 45.85], [13.3, 45.55], [12.3, 45.2], [11.2, 45.0], [10.7, 45.35], [10.8, 45.7]],
  },
  {
    opis: 'Трачани (Кикони и трачка племена) – савезници Тројанаца у Илијади (краљ Рес, Кикони код Исмара), насељени од Егеја до Старе планине.',
    izvor: 'https://sr.wikipedia.org/wiki/%D0%A2%D1%80%D0%B0%D1%87%D0%B0%D0%BD%D0%B8',
    ring: [[23.6, 42.6], [26.8, 42.6], [27.9, 41.9], [26.5, 40.9], [24.2, 40.9], [23.4, 41.7], [23.6, 42.6]],
  },
  {
    opis: 'Етрурци / Тирсени (Етрурија, Италија) – антички народ на Апенинском полуострву; према Херодоту (I, 94) досељени из Мале Азије (Лидије), у антици везивани за пелашко-тројански круг.',
    izvor: 'https://sr.wikipedia.org/wiki/%D0%95%D1%82%D1%80%D1%83%D1%80%D1%86%D0%B8',
    ring: [[10.3, 43.9], [11.9, 43.9], [12.4, 42.2], [11.2, 42.3], [10.5, 43.1], [10.3, 43.9]],
  },
  {
    opis: 'Фрижани (Фригија, средишња Мала Азија) – савезници Тројанаца у Илијади; по Херодоту пореклом од балканских Брига који су прешли у Малу Азију.',
    izvor: 'https://sr.wikipedia.org/wiki/%D0%A4%D1%80%D0%B8%D0%B3%D0%B8%D1%98%D0%B0',
    ring: [[29.2, 40.1], [31.8, 40.2], [32.0, 38.6], [29.5, 38.5], [29.0, 39.3], [29.2, 40.1]],
  },
];

let added = 0;
for (const tr of tribes) {
  if (!fc.features.some(f => f.properties?.izvor === tr.izvor)) {
    fc.features.push({
      type: 'Feature',
      properties: { razred: '1', vrsta: '1', podvrsta: '', opis: tr.opis, izvor: tr.izvor },
      geometry: { type: 'Polygon', coordinates: [tr.ring] },
    });
    added++;
  }
}

fs.writeFileSync(p, JSON.stringify(fc, null, 2), 'utf8');
console.log({ added, total: fc.features.length });
