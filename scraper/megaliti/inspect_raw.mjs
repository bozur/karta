import fs from 'node:fs';
import path from 'node:path';

const RAW = 'c:/karta/scraper/megaliti/raw';
const load = f => JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));

// 1. stecakmap
const sm = load('stecakmap.json');
let smWithCoords = 0;
for (const x of sm) {
  const mf = x.acpt?.meta?.[0]?.meta_fields || [];
  const lat = mf.find(f => f.name === 'lat')?.value;
  const lng = mf.find(f => f.name === 'lng')?.value;
  const gps = mf.find(f => f.name === 'gps_koordinate')?.value;
  if ((lat && lng) || (gps && /\d+\.\d+/.test(gps))) smWithCoords++;
}
console.log('1. stecakmap:', sm.length, 'withCoords:', smWithCoords);

// 2. nekropola.ba
const nek = load('nekropola_ba_list.json');
console.log('2. nekropola.ba:', nek.length, 'sample:', nek[0]);

// 3. stecci_stone
const ss = load('stecci_stone.json');
console.log('3. stecci_stone:', ss.length);
for (const p of ss) {
  const txt = (p.content?.rendered || '').replace(/<[^>]+>/g, ' ');
  const m = txt.match(/4[234]\.\d{3,}/g);
  console.log('  -', p.title?.rendered, '| coords in text:', m ? m.slice(0, 4) : 'NONE');
}

// 4. balkanmegaliths
const bm = load('balkanmegaliths.json');
console.log('4. balkanmegaliths:', bm.length, 'withCoords:', bm.filter(x => x.coords).length);
const bmTypes = {};
for (const x of bm.filter(r => r.coords)) {
  const k = x.url.split('/').slice(4, 6).join('/');
  bmTypes[k] = (bmTypes[k] || 0) + 1;
}
console.log('  BM types:', bmTypes);

// 5. wikidata_stecci & wikidata_megaliths
const wds = load('wikidata_stecci.json');
const wdm = load('wikidata_megaliths.json');
console.log('5. wikidata_stecci:', wds.length, 'unique items:', new Set(wds.map(r => r.item.value)).size);
console.log('6. wikidata_megaliths:', wdm.length, 'unique items:', new Set(wdm.map(r => r.item.value)).size);
const wdmByCountry = {};
const wdmByType = {};
for (const r of wdm) {
  const c = r.countryLabel?.value || '?';
  const t = r.typeLabel?.value || '?';
  wdmByCountry[c] = (wdmByCountry[c] || 0) + 1;
  wdmByType[t] = (wdmByType[t] || 0) + 1;
}
console.log('  WD megaliths by country:', wdmByCountry);
console.log('  WD megaliths by type:', wdmByType);

// 7. hr_wfs
const hr = load('hr_wfs_ProtectedSitesArchaeological.json');
console.log('7. hr_wfs matching:', hr.length, 'sample:', JSON.stringify(hr[0]?.properties));

// 8. megalithic_portal
const mp = load('megalithic_portal.json');
console.log('8. megalithic_portal:', mp.length);
const mpByCountry = {};
for (const x of mp) mpByCountry[x.searchCountry] = (mpByCountry[x.searchCountry] || 0) + 1;
console.log('  MP by country:', mpByCountry);
console.log('  MP sample RO:', mp.filter(x => x.searchCountry === 'Румунија').slice(0, 3));
console.log('  MP sample HU:', mp.filter(x => x.searchCountry === 'Мађарска').slice(0, 3));
