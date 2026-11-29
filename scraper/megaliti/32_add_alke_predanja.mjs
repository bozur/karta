import fs from 'node:fs';

const p = 'c:/karta/data/troja.geojson';
const fc = JSON.parse(fs.readFileSync(p, 'utf8'));

const alke = [
  { name: 'Повлен', coords: [19.747, 44.132], opis: 'Повлен (западна Србија) – народно предање о гвозденим алкама у стенама за везивање бродова на некадашњем Панонском мору.', izvor: 'https://sr.wikipedia.org/wiki/%D0%9F%D0%BE%D0%B2%D0%BB%D0%B5%D0%BD' },
  { name: 'Космај', coords: [20.563, 44.465], opis: 'Космај (Шумадија) – народно предање о некадашњем Панонском мору и алкама за везивање лађа на обронцима планине.', izvor: 'https://sr.wikipedia.org/wiki/%D0%9A%D0%BE%D1%81%D0%BC%D0%B0%D1%98' },
  { name: 'Рудник', coords: [20.535, 44.133], opis: 'Рудник (Шумадија) – народно предање о мору које је допирало до обронака планине и алкама у стенама.', izvor: 'https://sr.wikipedia.org/wiki/%D0%A0%D1%83%D0%B4%D0%BD%D0%B8%D0%BA_(%D0%BF%D0%BB%D0%B0%D0%BD%D0%B8%D0%BD%D0%B0)' },
  { name: 'Вршачке планине', coords: [21.375, 45.125], opis: 'Вршачке планине (Банат) – народно предање о некадашњем острву у Панонском мору и алкама за везивање бродова.', izvor: 'https://sr.wikipedia.org/wiki/%D0%92%D1%80%D1%88%D0%B0%D1%87%D0%BA%D0%B5_%D0%BF%D0%BB%D0%B0%D0%BD%D0%B8%D0%BD%D0%B5' },
  { name: 'Козара', coords: [16.908, 45.012], opis: 'Козара (Република Српска) – народно предање о гвозденим алкама на стенама које се у фолклору везују за Панонско море.', izvor: 'https://sr.wikipedia.org/wiki/%D0%9A%D0%BE%D0%B7%D0%B0%D1%80%D0%B0' },
  { name: 'Мајевица', coords: [18.885, 44.575], opis: 'Мајевица (Црна пећина и обронци) – народно предање о гвозденим алкама у стенама из времена Панонског мора.', izvor: 'https://sr.wikipedia.org/wiki/%D0%9C%D0%B0%D1%98%D0%B5%D0%B2%D0%B8%D1%86%D0%B0' },
  { name: 'Озрен', coords: [18.292, 44.622], opis: 'Озрен (код Добоја) – забележено народно предање о гвозденим алкама за везивање лађа на планинским литицама.', izvor: 'https://sr.wikipedia.org/wiki/%D0%9E%D0%B7%D1%80%D0%B5%D0%BD_(%D0%BF%D0%BB%D0%B0%D0%BD%D0%B8%D0%BD%D0%B0_%D1%83_%D0%91%D0%B8%D0%A5)' },
  { name: 'Влашић', coords: [17.638, 44.289], opis: 'Влашић (околина Травника – Козица, Буковица) – познато народно предање о алкама у стенама из времена некадашњег мора.', izvor: 'https://sr.wikipedia.org/wiki/%D0%92%D0%BB%D0%B0%D1%88%D0%B8%D1%9B' },
  { name: 'Бјелашница', coords: [18.257, 43.704], opis: 'Бјелашница (изнад Умољана) – народно предање о гвозденим алкама на високим литицама.', izvor: 'https://sr.wikipedia.org/wiki/%D0%91%D1%98%D0%B5%D0%BB%D0%B0%D1%88%D0%BD%D0%B8%D1%86%D0%B0' },
  { name: 'Враница', coords: [17.752, 43.954], opis: 'Враница (изнад Прокошког језера) – народно предање о гвозденим алкама у стенама.', izvor: 'https://sr.wikipedia.org/wiki/%D0%92%D1%80%D0%B0%D0%BD%D0%B8%D1%86%D0%B0' },
  { name: 'Вележ', coords: [18.015, 43.332], opis: 'Вележ (изнад Кљуна, Херцеговина) – народно предање о гвозденим алкама у планинским стенама.', izvor: 'https://sr.wikipedia.org/wiki/%D0%92%D0%B5%D0%BB%D0%B5%D0%B6_(%D0%BF%D0%BB%D0%B0%D0%BD%D0%B8%D0%BD%D0%B0)' },
  { name: 'Папук', coords: [17.651, 45.524], opis: 'Папук (Славонија) – народно предање о некадашњем острву у Панонском мору и алкама за везивање лађа.', izvor: 'https://sr.wikipedia.org/wiki/%D0%9F%D0%B0%D0%BF%D1%83%D0%BA' },
];

let added = 0;
for (const a of alke) {
  if (!fc.features.some(f => f.properties?.izvor === a.izvor)) {
    fc.features.push({
      type: 'Feature',
      properties: { razred: '5', vrsta: '0', podvrsta: '', opis: a.opis, izvor: a.izvor },
      geometry: { type: 'Point', coordinates: a.coords },
    });
    added++;
  }
}

fs.writeFileSync(p, JSON.stringify(fc, null, 2), 'utf8');
console.log({ added, total: fc.features.length });
