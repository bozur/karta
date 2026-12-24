import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
fs.mkdirSync(RAW_DIR, { recursive: true });
const UA = 'KartaSrbMegalitiCollector/1.0 (https://karta.sr)';

// Bounding box: Balkans + Romania + Hungary (S=36.0, W=13.3, N=48.6, E=29.8)
const BBOX = '36.0,13.3,48.6,29.8';
// Stećci core bbox (BiH, HR, ME, RS, SI): S=41.8, W=13.4, N=46.6, E=23.0
const STECCI_BBOX = '41.8,13.4,46.6,23.0';

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

async function runOverpass(query, label) {
  for (const ep of ENDPOINTS) {
    console.log(`[${label}] Querying ${ep}...`);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 120000);
      const res = await fetch(ep, {
        method: 'POST',
        headers: {
          'User-Agent': UA,
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: 'data=' + encodeURIComponent(query),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (!res.ok) {
        console.log(`[${label}] HTTP ${res.status} from ${ep}`);
        continue;
      }
      const data = await res.json();
      console.log(`[${label}] OK: ${(data.elements || []).length} elements`);
      return data.elements || [];
    } catch (e) {
      console.log(`[${label}] Error from ${ep}: ${e.message}`);
    }
  }
  return [];
}

// Query 1: Stećci in Western Balkans
const qStecci = `
[out:json][timeout:90];
(
  nwr["tomb"~"steć|stec",i](${STECCI_BBOX});
  nwr["historic"~"steć|stec",i](${STECCI_BBOX});
  nwr["archaeological_site"~"steć|stec",i](${STECCI_BBOX});
  nwr["site_type"~"steć|stec",i](${STECCI_BBOX});
  nwr["historic"~"archaeological_site|tomb|memorial|monument|cemetery|wayside_shrine|stone"]["name"~"steć|stec|mramorj|nekropol",i](${STECCI_BBOX});
  nwr["historic"="archaeological_site"]["description"~"steć|stec",i](${STECCI_BBOX});
  nwr["historic"="tomb"]["description"~"steć|stec",i](${STECCI_BBOX});
);
out center tags;
`;

// Query 2: Megaliths (dolmens, menhirs, stone circles, cromlechs, megaliths, cyclopean, tholos) across Balkans + RO + HU
const qMegaliths = `
[out:json][timeout:90];
(
  nwr["megalith_type"](${BBOX});
  nwr["archaeological_site"~"megalith|dolmen|menhir|stone_circle|cromlech|tholos",i](${BBOX});
  nwr["site_type"~"megalith|dolmen|menhir|stone_circle|cromlech|tholos",i](${BBOX});
  nwr["historic"~"megalith|dolmen|menhir|stone_circle|cromlech",i](${BBOX});
  nwr["tomb"~"dolmen|tholos|megalith",i](${BBOX});
  nwr["historic"~"archaeological_site|monument|memorial|ruins|stone|tomb"]["name"~"dolmen|долмен|menhir|менхир|cromlech|кромлех|megalit|мегалит|kiklop|киклоп|cyclopean|tholos|толос",i](${BBOX});
);
out center tags;
`;

const stecci = await runOverpass(qStecci, 'OSM-Stecci');
fs.writeFileSync(path.join(RAW_DIR, 'osm_stecci.json'), JSON.stringify(stecci, null, 2), 'utf8');

await new Promise(r => setTimeout(r, 3000));

const megaliths = await runOverpass(qMegaliths, 'OSM-Megaliths');
fs.writeFileSync(path.join(RAW_DIR, 'osm_megaliths.json'), JSON.stringify(megaliths, null, 2), 'utf8');
console.log('OSM done:', { stecci: stecci.length, megaliths: megaliths.length });
