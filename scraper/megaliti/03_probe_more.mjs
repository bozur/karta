import fs from 'node:fs';
import path from 'node:path';

const OUT = 'c:/karta/scraper/megaliti/probe3';
fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KartaSrbResearch/1.0';

async function get(url, timeoutMs = 25000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    const text = await res.text();
    return { ok: res.ok, status: res.status, ct: res.headers.get('content-type') || '', text, headers: Object.fromEntries(res.headers.entries()) };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    clearTimeout(t);
  }
}

const targets = [
  ['arcgis_evidentirane', 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Evidentirane_nekropole/FeatureServer/layers?f=json'],
  ['arcgis_madjarska', 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Madjarska_groblja/FeatureServer/layers?f=json'],
  ['arcgis_nekropole_wfl1', 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Nekropole_WFL1/FeatureServer/layers?f=json'],
  ['nekropola_app_js', 'https://www.nekropola.ba/assets/application-e4b9c9b7d50b3e43ee20a65066f3ef869dbc35a0a9786928e2e8a6ef3cf358df.js'],
  ['nekropola_platforma_main', 'https://platforma.nekropola.ba/main.62eae6f5e2f90d0a32da.js'],
  ['stecakmap_wp_nekropola_1', 'https://stecakmap.info/wp-json/wp/v2/nekropola?per_page=5'],
  ['stecci_stone_posts', 'https://www.stecci-stone.eu/wp-json/wp/v2/posts?per_page=100'],
  ['bm_bg', 'https://www.balkanmegaliths.bgjourney.com/Bulgaria/MegInBg.html'],
  ['bm_gr', 'https://www.balkanmegaliths.bgjourney.com/Greece/MegInGr.html'],
  ['bm_tr', 'https://www.balkanmegaliths.bgjourney.com/Turkey/MegInTur.html'],
];

const report = {};
for (const [name, url] of targets) {
  const r = await get(url);
  if (!r.ok) {
    report[name] = { status: r.status, error: r.error };
    console.log(`[FAIL] ${name}: ${r.status || r.error}`);
    continue;
  }
  const ext = r.ct.includes('json') ? 'json' : (url.endsWith('.js') ? 'js' : 'html');
  fs.writeFileSync(path.join(OUT, `${name}.${ext}`), r.text, 'utf8');
  if (name.startsWith('arcgis_')) {
    const obj = JSON.parse(r.text);
    report[name] = (obj.layers || []).map(l => ({ id: l.id, name: l.name, geom: l.geometryType, fields: (l.fields || []).map(f => f.name) }));
  } else if (name === 'stecakmap_wp_nekropola_1') {
    const arr = JSON.parse(r.text);
    report[name] = {
      total: r.headers['x-wp-total'],
      totalPages: r.headers['x-wp-totalpages'],
      sampleKeys: arr[0] ? Object.keys(arr[0]) : [],
      sampleTitle: arr[0]?.title?.rendered,
      sampleLink: arr[0]?.link,
      sampleAcfOrMeta: arr[0]?.acf || arr[0]?.meta || arr[0]?.acpt || null,
    };
  } else if (name === 'stecci_stone_posts') {
    const arr = JSON.parse(r.text);
    report[name] = { total: r.headers['x-wp-total'], titles: arr.map(p => ({ id: p.id, title: p.title?.rendered, link: p.link })) };
  } else if (ext === 'js') {
    const apiUrls = [...new Set((r.text.match(/https?:\/\/[^\s"'`<>]+/g) || []).filter(u => /nekropola|api|json|geojson|map|stecci|platforma/i.test(u)))];
    const relPaths = [...new Set((r.text.match(/["'`](\/api\/[^"'`]+|\/bs\/[^"'`]+|\/necropol[^"'`]+|\/locations[^"'`]+|\/markers[^"'`]+)["'`]/gi) || []))].slice(0, 40);
    report[name] = { len: r.text.length, apiUrls, relPaths };
  } else {
    const links = [...new Set([...r.text.matchAll(/href=["']([^"'#]+)["']/gi)].map(m => m[1]))];
    report[name] = { len: r.text.length, links: links.slice(0, 50) };
  }
  console.log(`[OK] ${name}: len=${r.text.length}`);
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log('Done.');
