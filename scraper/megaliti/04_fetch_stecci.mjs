import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
fs.mkdirSync(RAW_DIR, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KartaSrbResearch/1.0';

async function getJson(url, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept': 'application/json' },
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, status: res.status, text: text.slice(0, 300) };
    return { ok: true, status: res.status, headers: Object.fromEntries(res.headers.entries()), data: JSON.parse(text) };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    clearTimeout(t);
  }
}

// 1. ArcGIS FeatureServers (all layers)
console.log('--- 1. ArcGIS ---');
const arcgisUrls = {
  evidentirane: 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Evidentirane_nekropole/FeatureServer/6/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',
  madjarska: 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Madjarska_groblja/FeatureServer/21/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',
  karta2: 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Lokaliteti_nekropola_WFL1/FeatureServer/17/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',
  karta3: 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Lokaliteti_nekropola_WFL1/FeatureServer/18/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',
  karta4: 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Lokaliteti_nekropola_WFL1/FeatureServer/19/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',
};
const arcgisAll = {};
for (const [k, u] of Object.entries(arcgisUrls)) {
  const r = await getJson(u);
  if (r.ok) {
    arcgisAll[k] = r.data.features || [];
    console.log(`ArcGIS ${k}: ${arcgisAll[k].length} features`);
  } else {
    console.log(`ArcGIS ${k} FAIL:`, r.status || r.error);
  }
}
fs.writeFileSync(path.join(RAW_DIR, 'arcgis.json'), JSON.stringify(arcgisAll, null, 2), 'utf8');

// 2. stecakmap.info (WP REST API: all pages of nekropola)
console.log('--- 2. stecakmap.info ---');
const stecakmapItems = [];
let page = 1;
let totalPages = 1;
while (page <= totalPages) {
  const r = await getJson(`https://stecakmap.info/wp-json/wp/v2/nekropola?per_page=100&page=${page}`);
  if (!r.ok) {
    console.log(`stecakmap page ${page} FAIL:`, r.status || r.error);
    break;
  }
  totalPages = parseInt(r.headers['x-wp-totalpages'] || '1', 10);
  stecakmapItems.push(...r.data);
  console.log(`stecakmap page ${page}/${totalPages}: +${r.data.length} (total ${stecakmapItems.length})`);
  page++;
}
fs.writeFileSync(path.join(RAW_DIR, 'stecakmap.json'), JSON.stringify(stecakmapItems, null, 2), 'utf8');

// 3. nekropola.ba API probe & fetch
console.log('--- 3. nekropola.ba ---');
const nekTests = [
  'https://www.nekropola.ba/api/v1/statistics',
  'https://www.nekropola.ba/api/v1/necropolis?per_page=5&page=1',
  'https://www.nekropola.ba/bs/necropolis.json',
  'https://www.nekropola.ba/api/v1/countries',
];
for (const u of nekTests) {
  const r = await getJson(u);
  console.log(`nekropola ${u}:`, r.ok ? `OK (${JSON.stringify(r.data).slice(0, 250)})` : `FAIL ${r.status || r.error} ${r.text || ''}`);
}

// 4. stecci-stone.eu (already fetched 5 posts in probe3, save full copy)
console.log('--- 4. stecci-stone.eu ---');
const rStone = await getJson('https://www.stecci-stone.eu/wp-json/wp/v2/posts?per_page=100');
if (rStone.ok) {
  fs.writeFileSync(path.join(RAW_DIR, 'stecci_stone.json'), JSON.stringify(rStone.data, null, 2), 'utf8');
  console.log(`stecci-stone.eu: ${rStone.data.length} posts`);
}
