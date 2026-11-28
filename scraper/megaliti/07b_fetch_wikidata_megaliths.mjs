import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
const UA = 'KartaSrbMegalitiCollector/1.0 (https://karta.sr)';

const COUNTRIES = 'wd:Q225 wd:Q224 wd:Q403 wd:Q236 wd:Q215 wd:Q222 wd:Q221 wd:Q219 wd:Q41 wd:Q218 wd:Q28 wd:Q43';
const TYPES = [
  'wd:Q101676',   // dolmen
  'wd:Q180575',   // menhir
  'wd:Q163110',   // stone circle
  'wd:Q615044',   // cromlech
  'wd:Q174357',   // megalith
  'wd:Q1311670',  // megalithic tomb
  'wd:Q751876',   // tholos
  'wd:Q1405044',  // rock-cut tomb
  'wd:Q11612737', // megalithic monument
  'wd:Q1578916',  // stone row
  'wd:Q10729054', // beehive tomb / tholos
  'wd:Q745689',   // cyclopean masonry
];

const q = `
SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?countryLabel ?type ?typeLabel ?articleSr ?articleEn WHERE {
  VALUES ?type { ${TYPES.join(' ')} }
  VALUES ?country { ${COUNTRIES} }
  ?item wdt:P31 ?type .
  ?item wdt:P17 ?country .
  ?item wdt:P625 ?coord .
  OPTIONAL { ?articleSr schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> . }
  OPTIONAL { ?articleEn schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "sr,bg,ro,hu,el,hr,bs,en". }
}
LIMIT 2000
`;

const url = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q);
const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/sparql-results+json' } });
if (!res.ok) {
  console.log('WD-Megaliths HTTP', res.status, (await res.text()).slice(0, 300));
  process.exit(1);
}
const data = await res.json();
const rows = data.results?.bindings || [];
fs.writeFileSync(path.join(RAW_DIR, 'wikidata_megaliths.json'), JSON.stringify(rows, null, 2), 'utf8');
console.log('WD-Megaliths OK:', rows.length);
