import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
fs.mkdirSync(RAW_DIR, { recursive: true });
const UA = 'KartaSrbMegalitiCollector/1.0 (https://karta.sr)';

async function sparql(query, label) {
  console.log(`[${label}] Running Wikidata SPARQL...`);
  const url = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 90000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept': 'application/sparql-results+json' },
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!res.ok) {
      console.log(`[${label}] HTTP ${res.status}:`, (await res.text()).slice(0, 300));
      return [];
    }
    const json = await res.json();
    const rows = json.results?.bindings || [];
    console.log(`[${label}] OK: ${rows.length} rows`);
    return rows;
  } catch (e) {
    clearTimeout(t);
    console.log(`[${label}] Error:`, e.message);
    return [];
  }
}

// Countries: BiH Q225, HR Q224, RS Q403, ME Q236, SI Q215, AL Q222, MK Q221, BG Q219, GR Q41, RO Q218, HU Q28, TR Q43
const COUNTRIES = 'wd:Q225 wd:Q224 wd:Q403 wd:Q236 wd:Q215 wd:Q222 wd:Q221 wd:Q219 wd:Q41 wd:Q218 wd:Q28 wd:Q43';

const qStecci = `
SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?countryLabel ?typeLabel ?articleSr ?articleEn ?articleSh WHERE {
  VALUES ?country { wd:Q225 wd:Q224 wd:Q403 wd:Q236 wd:Q215 }
  {
    ?item wdt:P31/wdt:P279* wd:Q739775 .
  } UNION {
    ?item wdt:P31/wdt:P279* wd:Q12642598 .
  } UNION {
    ?item wdt:P361 wd:Q25915024 .
  } UNION {
    ?item wdt:P17 ?country .
    ?item wdt:P625 ?coord .
    ?item rdfs:label ?lbl .
    FILTER(REGEX(STR(?lbl), "steć|stecak|stecci|стећ", "i"))
  }
  ?item wdt:P17 ?country .
  ?item wdt:P625 ?coord .
  OPTIONAL { ?item wdt:P31 ?type . }
  OPTIONAL { ?articleSr schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> . }
  OPTIONAL { ?articleSh schema:about ?item ; schema:isPartOf <https://sh.wikipedia.org/> . }
  OPTIONAL { ?articleEn schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "sr,bs,hr,sh,en". }
}
LIMIT 2000
`;

const qMegaliths = `
SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?countryLabel ?type ?typeLabel ?articleSr ?articleEn WHERE {
  VALUES ?country { ${COUNTRIES} }
  VALUES ?type {
    wd:Q101676   # dolmen
    wd:Q180575   # menhir
    wd:Q163110   # stone circle
    wd:Q615044   # cromlech
    wd:Q174357   # megalith
    wd:Q1311670  # megalithic tomb
    wd:Q751876   # tholos
    wd:Q1405044  # rock-cut tomb
    wd:Q11612737 # megalithic monument
    wd:Q1578916  # stone row / alignment
  }
  ?item wdt:P31/wdt:P279* ?type .
  ?item wdt:P17 ?country .
  ?item wdt:P625 ?coord .
  OPTIONAL { ?articleSr schema:about ?item ; schema:isPartOf <https://sr.wikipedia.org/> . }
  OPTIONAL { ?articleEn schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "sr,bg,ro,hu,el,hr,bs,en". }
}
LIMIT 2000
`;

const stecci = await sparql(qStecci, 'WD-Stecci');
fs.writeFileSync(path.join(RAW_DIR, 'wikidata_stecci.json'), JSON.stringify(stecci, null, 2), 'utf8');

await new Promise(r => setTimeout(r, 2000));

const megaliths = await sparql(qMegaliths, 'WD-Megaliths');
fs.writeFileSync(path.join(RAW_DIR, 'wikidata_megaliths.json'), JSON.stringify(megaliths, null, 2), 'utf8');
console.log('Wikidata done:', { stecci: stecci.length, megaliths: megaliths.length });
