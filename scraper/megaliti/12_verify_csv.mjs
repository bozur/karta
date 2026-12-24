import fs from 'node:fs';

const CSV_PATH = 'c:/karta/scraper/megaliti_balkan_objedinjeno.csv';
const lines = fs.readFileSync(CSV_PATH, 'utf8').split(/\r?\n/).filter(Boolean);

function parseCsvLine(line) {
  const fields = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ';') { fields.push(cur); cur = ''; }
      else cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

const VALID = {
  'Менхири': ['Појединачни', 'Група'],
  'Долмени': ['Појединачни', 'Група'],
  'Стећци': ['Појединачни', 'Некропола'],
  'Камени кругови': ['Појединачни', 'Група'],
  'Киклопске грађевине': ['Зид', 'Утврђење'],
  'Клесани стенски објекти': ['Појединачни', 'Група'],
  'Мешовите мегалитске грађевине': [''],
  'Мегалитске опсерваторије': [''],
};

const header = parseCsvLine(lines[0]);
console.log('Header cols:', header.length, header.join(' | '));
let badCols = 0, badCoords = 0, badTax = 0, emptyUrl = 0;
const roRows = [], huRows = [], obsRows = [], sampleStecci = [];

for (let i = 1; i < lines.length; i++) {
  const f = parseCsvLine(lines[i]);
  if (f.length !== 12) { badCols++; continue; }
  const [razred, vrsta, podvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca] = f;
  if (!VALID[razred] || !VALID[razred].includes(podvrsta)) badTax++;
  const la = parseFloat(lat), lo = parseFloat(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || la < 34 || la > 49 || lo < 13 || lo > 30) badCoords++;
  if (!izvor) emptyUrl++;
  if (vrsta === 'Румунија') roRows.push(`${razred} | ${podvrsta} | ${naziv} | ${lat},${lon} | ${izvor}`);
  if (vrsta === 'Мађарска') huRows.push(`${razred} | ${podvrsta} | ${naziv} | ${lat},${lon} | ${izvor}`);
  if (razred === 'Мегалитске опсерваторије') obsRows.push(`${vrsta} | ${naziv} | ${lat},${lon}`);
  if (razred === 'Стећци' && izvor.includes('stecakmap.info') && sampleStecci.length < 5) {
    sampleStecci.push(`${vrsta} | ${naziv} | ${lat},${lon} | ${izvor}`);
  }
}

console.log('Total data rows:', lines.length - 1);
console.log({ badCols, badCoords, badTax, emptyUrl });
console.log('\n--- Romania rows ---\n' + roRows.join('\n'));
console.log('\n--- Hungary rows ---\n' + huRows.join('\n'));
console.log('\n--- Observatories ---\n' + obsRows.join('\n'));
console.log('\n--- Sample Stećci with direct stecakmap.info URL ---\n' + sampleStecci.join('\n'));
