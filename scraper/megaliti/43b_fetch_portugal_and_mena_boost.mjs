import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
const WD_FILE = path.join(RAW_DIR, 'wikidata_europe_mena_megaliths.json');
const OSM_MENA_FILE = path.join(RAW_DIR, 'osm_mena_caucasus_megaliths.json');
const UA = 'KartaSrbMegalitiCollector/2.0 (https://karta.sr)';

const sleep = ms => new Promise(r => setTimeout(r, ms));

// 1. Retry Portugal on Wikidata
const TYPE_IDS = 'wd:Q101659 wd:Q193475 wd:Q1935728 wd:Q935773 wd:Q164240 wd:Q10521078 wd:Q1426772 wd:Q1428504 wd:Q261201 wd:Q688292 wd:Q1234523 wd:Q1193753 wd:Q1404229 wd:Q7321974 wd:Q358316 wd:Q753383';

async function fetchPortugal() {
  const q = `
SELECT ?item ?itemLabel ?itemDescription ?coord ?type ?typeLabel ?sitelinks ?articleSr ?articleEn WHERE {
  VALUES ?type { ${TYPE_IDS} }
  ?item wdt:P17 wd:Q45 .
  ?item wdt:P31 ?type .
  ?item wdt:P625 ?coord .
  ?item wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= 2)
  OPTIONAL { ?articleSr schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> . }
  OPTIONAL { ?articleEn schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "sr,en,pt,es". }
}
ORDER BY DESC(?sitelinks)
LIMIT 140
`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 45000);
      const res = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), {
        headers: { 'User-Agent': UA, 'Accept': 'application/sparql-results+json' },
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (!res.ok) {
        console.log(`[Portugal] HTTP ${res.status}, attempt ${attempt}`);
        await sleep(4000 * attempt);
        continue;
      }
      const data = await res.json();
      const byItem = new Map();
      for (const r of data.results?.bindings || []) {
        const uri = r.item?.value;
        if (uri && !byItem.has(uri)) byItem.set(uri, { ...r, countryName: 'Portugal', countryQid: 'Q45' });
      }
      const rows = [...byItem.values()];
      console.log(`[Portugal] fetched: ${rows.length}`);
      return rows;
    } catch (e) {
      console.log(`[Portugal] Error: ${e.message}, attempt ${attempt}`);
      await sleep(4000 * attempt);
    }
  }
  return [];
}

// 2. Query OSM Overpass for North Africa, Levant, and Caucasus megaliths (named items)
const OVERPASS_EPS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const REGIONS = [
  { name: 'Maghreb (MA/DZ/TN)', bbox: '30.0,-10.0,37.5,12.0' },
  { name: 'Libya & Egypt', bbox: '22.0,12.0,33.5,35.0' },
  { name: 'Levant & Cyprus', bbox: '30.0,32.0,37.5,39.5' },
  { name: 'Caucasus & Black Sea East', bbox: '38.5,37.0,45.5,50.5' },
  { name: 'Anatolia (Turkey)', bbox: '36.0,26.0,42.0,44.5' },
];

async function queryOverpass(region) {
  const q = `
[out:json][timeout:35];
(
  nwr["megalith_type"](${region.bbox});
  nwr["archaeological_site"="megalith"](${region.bbox});
  nwr["historic"="dolmen"](${region.bbox});
  nwr["historic"="menhir"](${region.bbox});
  nwr["historic"="stone_circle"](${region.bbox});
  nwr["historic"="cromlech"](${region.bbox});
  nwr["tomb"="dolmen"](${region.bbox});
);
out center tags;
`;
  for (const ep of OVERPASS_EPS) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 45000);
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: 'data=' + encodeURIComponent(q),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (!res.ok) {
        console.log(`  [${region.name}] ${ep} HTTP ${res.status}`);
        continue;
      }
      const data = await res.json();
      const els = data.elements || [];
      console.log(`  [${region.name}] OK: ${els.length} OSM elements`);
      return els;
    } catch (e) {
      console.log(`  [${region.name}] ${ep} Error: ${e.message}`);
    }
  }
  return [];
}

const wdAll = JSON.parse(fs.readFileSync(WD_FILE, 'utf8'));
if (!wdAll['Portugal'] || wdAll['Portugal'].length === 0) {
  wdAll['Portugal'] = await fetchPortugal();
  fs.writeFileSync(WD_FILE, JSON.stringify(wdAll, null, 2), 'utf8');
}

const osmResults = {};
for (const reg of REGIONS) {
  osmResults[reg.name] = await queryOverpass(reg);
  await sleep(2500);
}
fs.writeFileSync(OSM_MENA_FILE, JSON.stringify(osmResults, null, 2), 'utf8');
console.log('DONE 43b!');
