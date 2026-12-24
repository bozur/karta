import fs from 'node:fs';

const MEGALITI_CSV = 'c:/karta/scraper/megaliti.csv';

function parseCsvLine(line) {
  const f = []; let c = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
    else { if (ch === '"') q = true; else if (ch === ';') { f.push(c); c = ''; } else c += ch; }
  }
  f.push(c); return f;
}

function csvEscape(v) {
  const s = (v ?? '').toString().replace(/\r?\n/g, ' ').trim();
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

const lines = fs.readFileSync(MEGALITI_CSV, 'utf8').split(/\r?\n/).filter(Boolean);
const header = lines[0];
const rows = [];
let polished = 0, movedToSanctuary = 0;

for (let i = 1; i < lines.length; i++) {
  const f = parseCsvLine(lines[i]);
  let [razred, vrsta, podvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca] = f;

  const origOpis = opis;
  // Move Bulgarian/Thracian rock sanctuaries from "долмени и гробнице" -> "клесане стене и светилишта"
  if (razred === 'долмени и гробнице' && /светилиште|светилишта|sanctuar|скално|скален/i.test(opis + ' ' + naziv)) {
    razred = 'клесане стене и светилишта';
    movedToSanctuary++;
  }

  // Clean Bulgarian / Greek / English Wikidata & OSM boilerplate into pure Serbian Cyrillic
  opis = opis
    .replace(/^мегалитно светилиште в Балгарија$/i, 'Мегалитно светилиште у Бугарској.')
    .replace(/^тракијско светилиште в Балгарија$/i, 'Трачко светилиште у Бугарској.')
    .replace(/^скално светилиште в Балгарија$/i, 'Стенско светилиште у Бугарској.')
    .replace(/^мегалит в Балгарија$/i, 'Мегалитски објекат у Бугарској.')
    .replace(/^долмен в Балгарија$/i, 'Долмен у Бугарској.')
    .replace(/^кромлех в Балгарија$/i, 'Мегалитски камени круг (кромлех) у Бугарској.')
    .replace(/^менхир в Балгарија$/i, 'Менхир у Бугарској.')
    .replace(/θολωτός τάφος/gi, 'Куполаста гробница (толос) у Грчкој.')
    .replace(/μυκηναϊκός τάφος/gi, 'Микенска гробница у Грчкој.')
    .replace(/αρχαιολογικός χώρος/gi, 'Археолошко налазиште у Грчкој.')
    .replace(/^Тип \(ОСМ\):\s*dolmen\.?$/i, 'Долмен (OpenStreetMap).')
    .replace(/^Тип \(ОСМ\):\s*долмен\.?$/i, 'Долмен (OpenStreetMap).')
    .replace(/^Тип \(ОСМ\):\s*менхир\.?$/i, 'Менхир (OpenStreetMap).')
    .replace(/^Тип \(ОСМ\):\s*стоне_цирцле\.?$/i, 'Камени круг (OpenStreetMap).')
    .replace(/^Тип \(ОСМ\):\s*тхолос\.?$/i, 'Куполаста гробница – толос (OpenStreetMap).')
    .replace(/^Тип \(ОСМ\):\s*цхамбер\.?$/i, 'Мегалитска гробна комора (OpenStreetMap).')
    .replace(/^Тип \(ОСМ\):\s*пассаге_граве\.?$/i, 'Мегалитска гробница са ходником (OpenStreetMap).')
    .replace(/^Тип \(ОСМ\):\s*([^\.]+)\.?$/i, 'Мегалитски објекат (OpenStreetMap).')
    .replace(/\bв Балгарија\b/gi, 'у Бугарској')
    .replace(/\bв Грција\b/gi, 'у Грчкој')
    .replace(/\bв Турција\b/gi, 'у Турској')
    .replace(/тракијско/gi, 'трачко');

  if (opis !== origOpis) polished++;
  rows.push({ razred, vrsta, podvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca });
}

const collator = new Intl.Collator('sr-Cyrl-RS', { sensitivity: 'base' });
rows.sort((a, b) =>
  collator.compare(a.razred, b.razred) ||
  collator.compare(a.vrsta, b.vrsta) ||
  collator.compare(a.podvrsta, b.podvrsta) ||
  collator.compare(a.naziv, b.naziv)
);

const out = [header, ...rows.map(r => [
  r.razred, r.vrsta, r.podvrsta, r.naziv, r.opis, r.lat, r.lon, r.vOd, r.vDo, r.izvor, r.kat, r.licenca,
].map(csvEscape).join(';'))].join('\r\n') + '\r\n';

fs.writeFileSync(MEGALITI_CSV, out, 'utf8');

const byR = {};
for (const r of rows) byR[r.razred] = (byR[r.razred] || 0) + 1;
console.log({ total: rows.length, polished, movedToSanctuary, byRazred: byR });
