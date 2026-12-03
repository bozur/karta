import fs from 'node:fs';

const fc = JSON.parse(fs.readFileSync('c:/karta/data/troja.geojson', 'utf8'));
const pannonianWithIslands = JSON.parse(fs.readFileSync('c:/karta/scraper/megaliti/pannonian_100m_with_islands.json', 'utf8'));

// 1. Replace Pannonian 100m polygon with the multi-ring (islands/holes) version
for (const f of fc.features) {
  if ((f.properties?.opis || '').startsWith('Контура Панонског басена на 100 м')) {
    f.geometry.coordinates = pannonianWithIslands;
    f.properties.opis = 'Контура Панонског басена на 100 м н.в. (SRTM модел терена, са острвима изнад 100 м попут Фрушке горе, Тителског брега и Делиблатске пешчаре).';
  }
}

// 2. Add Корнешти–Јаркури (Cornești-Iarcuri) if not already present
const cornestiUrl = 'https://en.wikipedia.org/wiki/Corne%C8%99ti-Iarcuri';
if (!fc.features.some(f => f.properties?.izvor === cornestiUrl)) {
  fc.features.push({
    type: 'Feature',
    properties: {
      razred: '3', // археолошки траг
      vrsta: '0',  // стварно на терену
      podvrsta: '',
      opis: 'Корнешти–Јаркури (Банат, Румунија) – највеће познато бронзанодопско утврђење у Европи (~1500–1000. п. н. е.), четири концентрична бедема пречника преко 5 км.',
      izvor: cornestiUrl,
    },
    geometry: { type: 'Point', coordinates: [21.2264, 45.9219] },
  });
}

fs.writeFileSync('c:/karta/data/troja.geojson', JSON.stringify(fc, null, 2), 'utf8');
console.log('Updated data/troja.geojson: total=', fc.features.length);
