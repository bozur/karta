import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'c:/karta/scraper/megaliti/probe';
fs.mkdirSync(OUT_DIR, { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KartaSrbResearch/1.0';

async function fetchText(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept': '*/*' },
      signal: ctrl.signal,
      redirect: 'follow',
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, url: res.url, contentType: res.headers.get('content-type'), text };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    clearTimeout(t);
  }
}

function extractUrls(html) {
  const matches = new Set();
  const re = /(?:href|src|action|url)\s*[:=]\s*["']([^"'<>]+)["']/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const v = m[1];
    if (/(api|json|geojson|kml|map|data|ajax|wp-json|arcgis|nekropol|stec|marker|point|layer|script|\.js)/i.test(v)) {
      matches.add(v);
    }
  }
  const re2 = /https?:\/\/[^\s"'<>]+(?:json|geojson|kml|arcgis|api|wp-json|map)[^\s"'<>]*/gi;
  while ((m = re2.exec(html)) !== null) matches.add(m[0]);
  return [...matches].slice(0, 60);
}

const targets = [
  { name: 'arcgis_layers', url: 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Lokaliteti_nekropola_WFL1/FeatureServer/layers?f=json' },
  { name: 'arcgis_count', url: 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Lokaliteti_nekropola_WFL1/FeatureServer/0/query?where=1%3D1&returnCountOnly=true&f=json' },
  { name: 'nekropola_ba', url: 'https://www.nekropola.ba/bs' },
  { name: 'stecakmap_info', url: 'https://stecakmap.info/' },
  { name: 'stecci_stone_eu', url: 'https://www.stecci-stone.eu/' },
  { name: 'balkanmegaliths', url: 'https://www.balkanmegaliths.bgjourney.com/' },
  { name: 'balkanmegaliths_bg', url: 'https://www.balkanmegaliths.bgjourney.com/Bulgaria/Bulgaria.html' },
  { name: 'ran_cimec', url: 'https://ran.cimec.ro/' },
  { name: 'megalithic_ro', url: 'https://www.megalithic.co.uk/countries.php?country=Romania' },
  { name: 'megalithic_hu', url: 'https://www.megalithic.co.uk/countries.php?country=Hungary' },
];

const summary = {};
for (const t of targets) {
  const r = await fetchText(t.url);
  if (!r.ok) {
    summary[t.name] = { status: r.status, error: r.error, url: t.url };
    console.log(`[FAIL] ${t.name}: ${r.status || r.error}`);
    continue;
  }
  const ext = (r.contentType || '').includes('json') ? 'json' : 'html';
  fs.writeFileSync(path.join(OUT_DIR, `${t.name}.${ext}`), r.text, 'utf8');
  if (ext === 'json') {
    const obj = JSON.parse(r.text);
    if (t.name === 'arcgis_layers') {
      summary[t.name] = {
        status: r.status,
        layers: (obj.layers || []).map(l => ({
          id: l.id,
          name: l.name,
          geometryType: l.geometryType,
          copyrightText: l.copyrightText,
          maxRecordCount: l.maxRecordCount,
          fields: (l.fields || []).map(f => f.name),
        })),
      };
    } else {
      summary[t.name] = { status: r.status, data: obj };
    }
  } else {
    summary[t.name] = {
      status: r.status,
      finalUrl: r.url,
      length: r.text.length,
      interestingUrls: extractUrls(r.text),
    };
  }
  console.log(`[OK] ${t.name}: status=${r.status} len=${r.text.length}`);
}

fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2), 'utf8');
console.log('Saved summary to', path.join(OUT_DIR, 'summary.json'));
