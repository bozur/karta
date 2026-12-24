import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KartaSrbResearch/1.0';

// 1. Croatian WFS: fetch ProtectedSitesArchaeological (try application/json first, fallback GML)
console.log('--- 1. Croatian WFS GetFeature ---');
const wfsBase = 'https://geoportal.kulturnadobra.hr/servisi/grafika/ProtectedSites/wfs';
for (const layer of ['RKD_MK_INSPIRE:PS.ProtectedSitesArchaeological', 'RKD_MK_INSPIRE:PS.ProtectedSite']) {
  const url = `${wfsBase}?service=WFS&version=2.0.0&request=GetFeature&typeNames=${encodeURIComponent(layer)}&outputFormat=application/json&srsName=EPSG:4326`;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 45000);
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
    clearTimeout(t);
    const ct = res.headers.get('content-type') || '';
    const text = await res.text();
    console.log(`WFS ${layer}: status=${res.status} ct=${ct} len=${text.length}`);
    if (res.ok && ct.includes('json')) {
      const json = JSON.parse(text);
      const feats = json.features || [];
      console.log(`  Total features: ${feats.length}`);
      // Filter for stećci / megalithic / cyclopean / gradina
      const stecci = feats.filter(f => /steć|stec|mramor|srednjovjekovn.*groblj|megalit|kiklop|liburnsk|histarsk/i.test(JSON.stringify(f.properties)));
      console.log(`  Matching stećci/megalith features: ${stecci.length}`);
      fs.writeFileSync(path.join(RAW_DIR, `hr_wfs_${layer.split('.')[1]}.json`), JSON.stringify(stecci, null, 2), 'utf8');
      if (feats.length > 0 && layer.endsWith('ProtectedSitesArchaeological')) {
        console.log('  Sample props:', JSON.stringify(feats[0].properties).slice(0, 300));
      }
      if (stecci.length > 0) break;
    } else if (res.ok) {
      fs.writeFileSync(path.join(RAW_DIR, `hr_wfs_${layer.split('.')[1]}.xml`), text.slice(0, 5000), 'utf8');
    }
  } catch (e) {
    console.log(`WFS ${layer} error:`, e.message);
  }
}

// 2. Megalithic Portal: fetch all unique SIDs
console.log('--- 2. Megalithic Portal articles ---');
const mpSids = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'mp_sids.json'), 'utf8'));
const allSids = new Map();
for (const [country, obj] of Object.entries(mpSids)) {
  for (const sid of obj.sids) {
    if (!allSids.has(sid)) allSids.set(sid, { sid, searchCountry: obj.srName });
  }
}
const entries = [...allSids.values()];
console.log(`Fetching ${entries.length} Megalithic Portal pages...`);
const mpSites = [];
let idx = 0;

function parseMpHtml(html, sid, searchCountry) {
  const titleM = html.match(/<title>([^<]+)<\/title>/i);
  const title = (titleM ? titleM[1] : '').replace(/\s*[-|]\s*The Megalithic Portal.*$/i, '').trim();
  // Coordinates: Look for decimal lat/lon in Google Maps link or meta geo.position or Lat/Long text
  let lat = null, lon = null;
  const geoM = html.match(/name=["']geo\.position["']\s+content=["'](-?\d+\.\d+);\s*(-?\d+\.\d+)["']/i)
    || html.match(/Lat:\s*(-?\d+\.\d+)[°\s,]+Long:\s*(-?\d+\.\d+)/i)
    || html.match(/ll=(-?\d+\.\d+),(-?\d+\.\d+)/i)
    || html.match(/q=(-?\d+\.\d+),(-?\d+\.\d+)/i)
    || html.match(/Lat(?:itude)?\s*[:=]\s*(-?\d+\.\d+)[^-\d]+Lon(?:gitude)?\s*[:=]\s*(-?\d+\.\d+)/i);
  if (geoM) {
    lat = parseFloat(geoM[1]);
    lon = parseFloat(geoM[2]);
  }
  // Type and country
  const typeM = html.match(/Site Type[:\s]*<\/[^>]+>\s*<[^>]+>([^<]+)</i) || html.match(/in\s+([^<]+?)\s*:\s*([^<]+)/i);
  const metaDescM = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i);
  return {
    sid,
    url: `https://www.megalithic.co.uk/article.php?sid=${sid}`,
    searchCountry,
    title,
    lat,
    lon,
    metaDesc: metaDescM ? metaDescM[1] : '',
    typeHint: typeM ? typeM[1] : '',
  };
}

async function worker() {
  while (idx < entries.length) {
    const i = idx++;
    const { sid, searchCountry } = entries[i];
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(`https://www.megalithic.co.uk/article.php?sid=${sid}`, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) {
        const html = await res.text();
        const parsed = parseMpHtml(html, sid, searchCountry);
        if (parsed.lat !== null && parsed.lon !== null) mpSites.push(parsed);
      }
    } catch {}
    if ((i + 1) % 50 === 0 || i + 1 === entries.length) {
      console.log(`MP: ${i + 1}/${entries.length} (with coords: ${mpSites.length})`);
    }
  }
}

await Promise.all(Array.from({ length: 6 }, () => worker()));
fs.writeFileSync(path.join(RAW_DIR, 'megalithic_portal.json'), JSON.stringify(mpSites, null, 2), 'utf8');
console.log(`MP DONE: ${mpSites.length} sites with coords`);
