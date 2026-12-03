import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
const UA = 'KartaSrbMegalitiCollector/1.0 (https://karta.sr)';
const BBOX = '36.0,13.3,48.6,29.8';
const STECCI_BBOX = '42.0,15.0,45.5,21.0';

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

async function runOverpass(query, label) {
  for (const ep of ENDPOINTS) {
    console.log(`[${label}] Querying ${ep}...`);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 45000);
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: 'data=' + encodeURIComponent(query),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (!res.ok) {
        console.log(`[${label}] HTTP ${res.status}`);
        continue;
      }
      const data = await res.json();
      console.log(`[${label}] OK: ${(data.elements || []).length} elements`);
      return data.elements || [];
    } catch (e) {
      console.log(`[${label}] Error: ${e.message}`);
    }
  }
  return [];
}

const qStecci1 = `
[out:json][timeout:35];
(
  nwr["tomb"="stećak"](${STECCI_BBOX});
  nwr["tomb"="stecak"](${STECCI_BBOX});
  nwr["tomb"="stećci"](${STECCI_BBOX});
  nwr["historic"="stećak"](${STECCI_BBOX});
  nwr["historic"="stecak"](${STECCI_BBOX});
  nwr["archaeological_site"="necropolis"](${STECCI_BBOX});
);
out center tags;
`;

const qStecci2 = `
[out:json][timeout:35];
(
  nwr["historic"="tomb"]["name"~"steć|stec|mramor",i](${STECCI_BBOX});
  nwr["historic"="archaeological_site"]["name"~"steć|stec|mramor",i](${STECCI_BBOX});
  nwr["historic"="memorial"]["name"~"steć|stec|nekropol",i](${STECCI_BBOX});
  nwr["historic"="monument"]["name"~"steć|stec|nekropol",i](${STECCI_BBOX});
);
out center tags;
`;

const qMegaliths = `
[out:json][timeout:35];
(
  nwr["megalith_type"](${BBOX});
  nwr["archaeological_site"="megalith"](${BBOX});
  nwr["site_type"="megalith"](${BBOX});
  nwr["historic"="megalith"](${BBOX});
  nwr["historic"="dolmen"](${BBOX});
  nwr["historic"="menhir"](${BBOX});
  nwr["historic"="stone_circle"](${BBOX});
  nwr["historic"="cromlech"](${BBOX});
  nwr["tomb"="dolmen"](${BBOX});
  nwr["tomb"="tholos"](${BBOX});
);
out center tags;
`;

const s1 = await runOverpass(qStecci1, 'OSM-Stecci-Exact');
await new Promise(r => setTimeout(r, 2000));
const s2 = await runOverpass(qStecci2, 'OSM-Stecci-Name');
await new Promise(r => setTimeout(r, 2000));
const meg = await runOverpass(qMegaliths, 'OSM-Megaliths-Exact');

// Deduplicate OSM elements by type+id
const dedup = arr => {
  const m = new Map();
  for (const el of arr) m.set(`${el.type}/${el.id}`, el);
  return [...m.values()];
};

const stecciAll = dedup([...s1, ...s2]);
fs.writeFileSync(path.join(RAW_DIR, 'osm_stecci.json'), JSON.stringify(stecciAll, null, 2), 'utf8');
fs.writeFileSync(path.join(RAW_DIR, 'osm_megaliths.json'), JSON.stringify(dedup(meg), null, 2), 'utf8');
console.log('OSM FAST DONE:', { stecci: stecciAll.length, megaliths: dedup(meg).length });
