import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'c:/karta/scraper/megaliti/probe2';
fs.mkdirSync(OUT_DIR, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KartaSrbResearch/1.0';

async function get(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    const text = await res.text();
    return { ok: res.ok, status: res.status, url: res.url, ct: res.headers.get('content-type') || '', text };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    clearTimeout(t);
  }
}

const checks = [
  ['arcgis_root', 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services?f=json'],
  ['arcgis_l17', 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Lokaliteti_nekropola_WFL1/FeatureServer/17/query?where=1%3D1&outFields=*&outSR=4326&f=geojson'],
  ['arcgis_l18', 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Lokaliteti_nekropola_WFL1/FeatureServer/18/query?where=1%3D1&outFields=*&outSR=4326&f=geojson'],
  ['arcgis_l19', 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Lokaliteti_nekropola_WFL1/FeatureServer/19/query?where=1%3D1&outFields=*&outSR=4326&f=geojson'],
  ['nekropola_map', 'https://www.nekropola.ba/bs/map'],
  ['nekropola_platforma', 'https://platforma.nekropola.ba/'],
  ['stecakmap_karta', 'https://stecakmap.info/karta/'],
  ['stecakmap_wp_types', 'https://stecakmap.info/wp-json/wp/v2/types'],
  ['stecakmap_wp_root', 'https://stecakmap.info/wp-json/'],
  ['stecakmap_o_projektu', 'https://stecakmap.info/o-projektu/'],
  ['stecci_stone_sites', 'https://www.stecci-stone.eu/sites/'],
  ['stecci_stone_wp_types', 'https://www.stecci-stone.eu/wp-json/wp/v2/types'],
  ['stecci_stone_wp_root', 'https://www.stecci-stone.eu/wp-json/'],
  ['data_gov_rs', 'https://data.gov.rs/api/1/datasets/?q=nepokretna+kulturna+dobra'],
  ['megalithic_countries', 'https://www.megalithic.co.uk/topics.php'],
];

const report = {};
for (const [name, url] of checks) {
  const r = await get(url);
  if (!r.ok) {
    report[name] = { status: r.status, error: r.error };
    console.log(`[FAIL] ${name}: ${r.status || r.error}`);
    continue;
  }
  const ext = r.ct.includes('json') ? 'json' : 'html';
  fs.writeFileSync(path.join(OUT_DIR, `${name}.${ext}`), r.text, 'utf8');
  if (ext === 'json') {
    const obj = JSON.parse(r.text);
    if (obj.features) {
      report[name] = { count: obj.features.length, sample: obj.features.slice(0, 2) };
    } else if (name.endsWith('_wp_root')) {
      report[name] = { namespaces: obj.namespaces, routesCount: Object.keys(obj.routes || {}).length, customRoutes: Object.keys(obj.routes || {}).filter(k => !k.startsWith('/wp/v2/posts') && !k.startsWith('/oembed') && /nekrop|stec|map|site|marker|geo|point|cpt|loc/i.test(k)).slice(0, 40) };
    } else if (name.endsWith('_wp_types')) {
      report[name] = Object.keys(obj);
    } else if (name === 'arcgis_root') {
      report[name] = obj.services;
    } else if (name === 'data_gov_rs') {
      report[name] = (obj.data || []).slice(0, 5).map(d => ({ title: d.title, slug: d.slug, resources: (d.resources || []).map(x => ({ title: x.title, format: x.format, url: x.url })) }));
    } else {
      report[name] = { keys: Object.keys(obj).slice(0, 20) };
    }
  } else {
    // find json/api/geojson/leaflet/marker patterns
    const urls = [...new Set((r.text.match(/https?:\/\/[^\s"'<>]+/g) || []).filter(u => /api|json|geojson|kml|map|nekrop|stec|arcgis|leaflet|marker|tile|platforma|data/i.test(u)))].slice(0, 30);
    const scripts = [...new Set((r.text.match(/<script[^>]+src=["']([^"']+)["']/gi) || []))].slice(0, 20);
    report[name] = { status: r.status, len: r.text.length, urls, scripts };
  }
  console.log(`[OK] ${name}: len=${r.text.length}`);
}
fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log('Done.');
