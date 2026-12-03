import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
const OUT_FILE = path.join(RAW_DIR, 'wikidata_europe_mena_megaliths.json');
const UA = 'KartaSrbMegalitiCollector/2.0 (https://karta.sr)';

const sleep = ms => new Promise(r => setTimeout(r, ms));

// 1. Resolve exact Q-IDs for megalithic monument types via Wikidata API
const TERMS = [
  'dolmen',
  'menhir',
  'stone circle',
  'cromlech',
  'megalith',
  'megalithic tomb',
  'passage grave',
  'gallery grave',
  'portal tomb',
  'beehive tomb',
  'nuraghe',
  'talayot',
  'naveta',
  'taula',
  'henge',
  'stone row',
  'rock-cut tomb',
  'cairn',
  'chamber tomb',
  'Megalithic Temples of Malta',
];

async function resolveTypeIds() {
  const resolved = [];
  const seen = new Set();
  for (const term of TERMS) {
    try {
      const r = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(term)}&language=en&format=json&limit=3`,
        { headers: { 'User-Agent': UA } }
      );
      const j = await r.json();
      const hit = (j.search || [])[0];
      if (hit && !seen.has(hit.id)) {
        seen.add(hit.id);
        resolved.push({ term, id: hit.id, desc: hit.description || '' });
        console.log(`  Type "${term}" => ${hit.id} (${hit.description || ''})`);
      }
    } catch (e) {
      console.log(`  Failed resolving "${term}": ${e.message}`);
    }
    await sleep(150);
  }
  return resolved;
}

// Country groups with per-country cap and minimum sitelinks so dense Western European countries
// don't flood the 5000-point map limit while sparser regions get full coverage.
const COUNTRY_GROUPS = [
  // Dense Western Europe (cap + minSitelinks)
  { name: 'France', qid: 'Q142', minSL: 4, limit: 280 },
  { name: 'United Kingdom', qid: 'Q145', minSL: 4, limit: 250 },
  { name: 'Ireland', qid: 'Q27', minSL: 3, limit: 160 },
  { name: 'Spain', qid: 'Q29', minSL: 3, limit: 200 },
  { name: 'Portugal', qid: 'Q45', minSL: 2, limit: 140 },
  { name: 'Italy', qid: 'Q38', minSL: 3, limit: 180 },
  { name: 'Germany', qid: 'Q183', minSL: 3, limit: 160 },
  { name: 'Denmark', qid: 'Q35', minSL: 3, limit: 100 },
  { name: 'Sweden', qid: 'Q34', minSL: 3, limit: 100 },
  { name: 'Netherlands', qid: 'Q55', minSL: 2, limit: 70 },

  // Rest of Europe (lower threshold, generous limits)
  { name: 'Malta', qid: 'Q233', minSL: 1, limit: 80 },
  { name: 'Belgium', qid: 'Q31', minSL: 1, limit: 60 },
  { name: 'Luxembourg', qid: 'Q32', minSL: 0, limit: 40 },
  { name: 'Switzerland', qid: 'Q39', minSL: 1, limit: 70 },
  { name: 'Austria', qid: 'Q40', minSL: 1, limit: 60 },
  { name: 'Norway', qid: 'Q20', minSL: 1, limit: 60 },
  { name: 'Finland', qid: 'Q33', minSL: 1, limit: 50 },
  { name: 'Poland', qid: 'Q36', minSL: 1, limit: 80 },
  { name: 'Czechia', qid: 'Q213', minSL: 1, limit: 70 },
  { name: 'Slovakia', qid: 'Q214', minSL: 0, limit: 50 },
  { name: 'Ukraine', qid: 'Q212', minSL: 1, limit: 80 },
  { name: 'Belarus', qid: 'Q184', minSL: 0, limit: 40 },
  { name: 'Lithuania', qid: 'Q37', minSL: 0, limit: 40 },
  { name: 'Latvia', qid: 'Q211', minSL: 0, limit: 40 },
  { name: 'Estonia', qid: 'Q191', minSL: 0, limit: 40 },
  { name: 'Moldova', qid: 'Q217', minSL: 0, limit: 40 },
  { name: 'Russia', qid: 'Q159', minSL: 1, limit: 120, bbox: { latMin: 40, latMax: 70, lonMin: 19, lonMax: 60 } },

  // Asia Minor, Caucasus & Eastern Mediterranean
  { name: 'Turkey', qid: 'Q43', minSL: 0, limit: 200 },
  { name: 'Cyprus', qid: 'Q229', minSL: 0, limit: 80 },
  { name: 'Georgia', qid: 'Q230', minSL: 0, limit: 80 },
  { name: 'Armenia', qid: 'Q399', minSL: 0, limit: 80 },
  { name: 'Azerbaijan', qid: 'Q227', minSL: 0, limit: 60 },
  { name: 'Syria', qid: 'Q858', minSL: 0, limit: 80 },
  { name: 'Lebanon', qid: 'Q822', minSL: 0, limit: 80 },
  { name: 'Jordan', qid: 'Q810', minSL: 0, limit: 100 },
  { name: 'Israel', qid: 'Q801', minSL: 0, limit: 100 },
  { name: 'Palestine', qid: 'Q219060', minSL: 0, limit: 80 },

  // North Africa
  { name: 'Morocco', qid: 'Q1028', minSL: 0, limit: 120 },
  { name: 'Algeria', qid: 'Q262', minSL: 0, limit: 120 },
  { name: 'Tunisia', qid: 'Q948', minSL: 0, limit: 120 },
  { name: 'Libya', qid: 'Q1016', minSL: 0, limit: 100 },
  { name: 'Egypt', qid: 'Q79', minSL: 0, limit: 120 },
];

async function queryCountry(country, typeIdsStr, attempt = 1) {
  const slFilter = country.minSL > 0 ? `FILTER(?sitelinks >= ${country.minSL})` : '';
  const q = `
SELECT ?item ?itemLabel ?itemDescription ?coord ?type ?typeLabel ?sitelinks ?articleSr ?articleEn WHERE {
  VALUES ?type { ${typeIdsStr} }
  ?item wdt:P17 wd:${country.qid} .
  ?item wdt:P31 ?type .
  ?item wdt:P625 ?coord .
  ?item wikibase:sitelinks ?sitelinks .
  ${slFilter}
  OPTIONAL { ?articleSr schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> . }
  OPTIONAL { ?articleEn schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "sr,en,fr,de,es,it,pt,ru,tr". }
}
ORDER BY DESC(?sitelinks)
LIMIT ${country.limit}
`;

  const url = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q);
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 45000);
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept': 'application/sparql-results+json' },
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (res.status === 429 || res.status === 503 || res.status === 504) {
      if (attempt <= 3) {
        const wait = attempt * 5000;
        console.log(`  [${country.name}] HTTP ${res.status}, retrying in ${wait / 1000}s...`);
        await sleep(wait);
        return queryCountry(country, typeIdsStr, attempt + 1);
      }
      console.log(`  [${country.name}] Failed after ${attempt} attempts (HTTP ${res.status})`);
      return [];
    }
    if (!res.ok) {
      console.log(`  [${country.name}] HTTP ${res.status}`);
      return [];
    }
    const data = await res.json();
    let rows = data.results?.bindings || [];

    // Optional bbox filter (for European Russia / Caucasus)
    if (country.bbox) {
      const { latMin, latMax, lonMin, lonMax } = country.bbox;
      rows = rows.filter(r => {
        const m = (r.coord?.value || '').match(/Point\(([-\d.]+)\s+([-\d.]+)\)/);
        if (!m) return false;
        const lon = parseFloat(m[1]), lat = parseFloat(m[2]);
        return lat >= latMin && lat <= latMax && lon >= lonMin && lon <= lonMax;
      });
    }

    // Deduplicate by item URI within country
    const byItem = new Map();
    for (const r of rows) {
      const uri = r.item?.value;
      if (!uri || byItem.has(uri)) continue;
      byItem.set(uri, { ...r, countryName: country.name, countryQid: country.qid });
    }
    return [...byItem.values()];
  } catch (e) {
    if (attempt <= 2) {
      console.log(`  [${country.name}] Error (${e.message}), retrying...`);
      await sleep(4000);
      return queryCountry(country, typeIdsStr, attempt + 1);
    }
    console.log(`  [${country.name}] Failed: ${e.message}`);
    return [];
  }
}

console.log('Resolving Wikidata megalithic type Q-IDs...');
const resolvedTypes = await resolveTypeIds();
const typeIdsStr = resolvedTypes.map(x => `wd:${x.id}`).join(' ');
console.log(`Resolved ${resolvedTypes.length} types: ${typeIdsStr}\n`);

// Resume support if partial file exists
let allResults = {};
if (fs.existsSync(OUT_FILE)) {
  try {
    allResults = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
    console.log(`Loaded existing cache with ${Object.keys(allResults).length} countries.`);
  } catch {}
}

let grandTotal = 0;
for (const c of COUNTRY_GROUPS) {
  if (allResults[c.name] && allResults[c.name].length > 0) {
    console.log(`[${c.name}] cached: ${allResults[c.name].length}`);
    grandTotal += allResults[c.name].length;
    continue;
  }
  const rows = await queryCountry(c, typeIdsStr);
  allResults[c.name] = rows;
  grandTotal += rows.length;
  console.log(`[${c.name}] fetched: ${rows.length} (running total: ${grandTotal})`);
  fs.writeFileSync(OUT_FILE, JSON.stringify(allResults, null, 2), 'utf8');
  await sleep(1200);
}

console.log(`\nDONE! Total fetched across ${COUNTRY_GROUPS.length} countries: ${grandTotal}`);
