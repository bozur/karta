import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
const UA = 'KartaSrbMegalitiCollector/1.0 (https://karta.sr)';

// 1. Resolve exact Q-IDs for megalithic monument types via Wikidata API
const terms = ['dolmen', 'menhir', 'stone circle', 'cromlech', 'megalith', 'beehive tomb', 'rock-cut tomb', 'megalithic tomb', 'cyclopean masonry'];
const resolved = [];
for (const term of terms) {
  const r = await fetch(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(term)}&language=en&format=json&limit=3`, { headers: { 'User-Agent': UA } });
  const j = await r.json();
  const hit = (j.search || [])[0];
  if (hit) {
    resolved.push({ term, id: hit.id, desc: hit.description });
    console.log(`Resolved "${term}" => ${hit.id} (${hit.description})`);
  }
}

const COUNTRIES = 'wd:Q225 wd:Q224 wd:Q403 wd:Q236 wd:Q215 wd:Q222 wd:Q221 wd:Q219 wd:Q41 wd:Q218 wd:Q28 wd:Q43';
const typeIds = resolved.map(x => `wd:${x.id}`).join(' ');

const q = `
SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?countryLabel ?type ?typeLabel ?articleSr ?articleEn WHERE {
  VALUES ?type { ${typeIds} }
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
  console.log('WD-Megaliths HTTP', res.status);
  process.exit(1);
}
const data = await res.json();
const rows = data.results?.bindings || [];
fs.writeFileSync(path.join(RAW_DIR, 'wikidata_megaliths.json'), JSON.stringify(rows, null, 2), 'utf8');
const byType = {};
const byCountry = {};
for (const r of rows) {
  byType[r.typeLabel?.value || '?'] = (byType[r.typeLabel?.value || '?'] || 0) + 1;
  byCountry[r.countryLabel?.value || '?'] = (byCountry[r.countryLabel?.value || '?'] || 0) + 1;
}
console.log('WD-Megaliths OK:', rows.length);
console.log('By type:', byType);
console.log('By country:', byCountry);
