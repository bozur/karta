import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
fs.mkdirSync(RAW_DIR, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KartaSrbResearch/1.0';
const BASE = 'https://www.balkanmegaliths.bgjourney.com/';

async function getText(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // Check if windows-1251 or utf-8
    const latin = buf.toString('latin1');
    const is1251 = /charset\s*=\s*windows-1251/i.test(latin);
    if (is1251) {
      return new TextDecoder('windows-1251').decode(buf);
    }
    return buf.toString('utf8');
  } catch {
    clearTimeout(t);
    return null;
  }
}

function parseCoords(text) {
  const norm = text.replace(/&quot;/g, '"').replace(/&deg;/g, '°').replace(/&#176;/g, '°').replace(/&prime;/g, "'").replace(/&Prime;/g, '"');
  // 1. DMS with optional leading N/S and E/W, supporting ° º ˚ o
  const dmsRe = /(?:[NСn]\s*)?([34]\d)\s*[°º˚o]\s*(\d{1,2})\s*[′'’`]\s*(\d{1,2}(?:[.,]\d+)?)\s*[″"”']?\s*[NСn]?\s*[,;/\s]+\s*(?:[EИe]\s*)?([12]\d)\s*[°º˚o]\s*(\d{1,2})\s*[′'’`]\s*(\d{1,2}(?:[.,]\d+)?)\s*[″"”']?\s*[EИe]?/i;
  let m = norm.match(dmsRe);
  if (m) {
    const lat = parseInt(m[1], 10) + parseInt(m[2], 10) / 60 + parseFloat(m[3].replace(',', '.')) / 3600;
    const lon = parseInt(m[4], 10) + parseInt(m[5], 10) / 60 + parseFloat(m[6].replace(',', '.')) / 3600;
    if (lat >= 35 && lat <= 45 && lon >= 19 && lon <= 30) return { lat: +lat.toFixed(6), lon: +lon.toFixed(6), raw: m[0] };
  }
  // 2. Deg Min.dec
  const dmRe = /(?:[NСn]\s*)?([34]\d)\s*[°º˚o]\s*(\d{1,2}[.,]\d+)\s*[′'’]?\s*[NС]?\s*[,;/\s]+\s*(?:[EИe]\s*)?([12]\d)\s*[°º˚o]\s*(\d{1,2}[.,]\d+)\s*[′'’]?\s*[EИ]?/i;
  m = norm.match(dmRe);
  if (m) {
    const lat = parseInt(m[1], 10) + parseFloat(m[2].replace(',', '.')) / 60;
    const lon = parseInt(m[3], 10) + parseFloat(m[4].replace(',', '.')) / 60;
    if (lat >= 35 && lat <= 45 && lon >= 19 && lon <= 30) return { lat: +lat.toFixed(6), lon: +lon.toFixed(6), raw: m[0] };
  }
  // 3. Decimal
  const decRe = /(?:[NСn]\s*)?([34]\d\.\d{3,7})\s*[°º˚]?\s*[NС]?\s*[,;/\s]+\s*(?:[EИe]\s*)?([12]\d\.\d{3,7})\s*[°º˚]?\s*[EИ]?/i;
  m = norm.match(decRe);
  if (m) {
    const lat = parseFloat(m[1]);
    const lon = parseFloat(m[2]);
    if (lat >= 35 && lat <= 45 && lon >= 19 && lon <= 30) return { lat: +lat.toFixed(6), lon: +lon.toFixed(6), raw: m[0] };
  }
  return null;
}

const indexPages = [
  { country: 'Бугарска', url: BASE + 'Bulgaria/MegInBg.html' },
  { country: 'Бугарска', url: BASE + 'Bulgaria/MegInBg_2.html' },
  { country: 'Грчка', url: BASE + 'Greece/MegInGr.html' },
  { country: 'Турска', url: BASE + 'Turkey/MegInTur.html' },
];

const monumentUrls = new Map();
for (const idx of indexPages) {
  const html = await getText(idx.url);
  if (!html) { console.log('Index FAIL:', idx.url); continue; }
  const re = /href=["']([^"'#]+\.html?)["']/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[1];
    if (/^(Menhiri|Dolmeni|SpecMegObj|RockCut|Cromlehs)/i.test(href) || /\/(Menhiri|Dolmeni|SpecMegObj)\//i.test(href)) {
      const full = new URL(href, idx.url).href;
      if (!full.includes('geological_map') && !full.includes('expedition')) {
        monumentUrls.set(full, idx.country);
      }
    }
  }
}

console.log(`Found ${monumentUrls.size} balkanmegaliths monument pages`);
const entries = [...monumentUrls.entries()];
const results = [];
let cursor = 0;

async function worker() {
  while (cursor < entries.length) {
    const i = cursor++;
    const [url, country] = entries[i];
    const html = await getText(url);
    if (!html) continue;
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = (titleMatch ? titleMatch[1] : '').replace(/\s+/g, ' ').trim();
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    const coords = parseCoords(text);
    const codeMatch = text.match(/КОД\s+([A-Za-z0-9\-/]+)/i) || url.match(/\/([A-Za-z]+-\d+(?:BG|GR|TR))\//i);
    const bodyStart = Math.max(0, text.indexOf('Местоположение') - 120);
    const cleanBody = (bodyStart > 0 ? text.slice(bodyStart) : text.slice(350)).replace(/Ателие\s*"?DIGITALISIMUS"[\s\S]*$/i, '').trim();
    results.push({
      url,
      country,
      title,
      code: codeMatch ? codeMatch[1] : '',
      coords,
      textSnippet: cleanBody.slice(0, 2000),
    });
    if ((i + 1) % 30 === 0 || i + 1 === entries.length) {
      console.log(`balkanmegaliths: ${i + 1}/${entries.length} (with coords: ${results.filter(r => r.coords).length})`);
    }
  }
}

await Promise.all(Array.from({ length: 8 }, () => worker()));
fs.writeFileSync(path.join(RAW_DIR, 'balkanmegaliths.json'), JSON.stringify(results, null, 2), 'utf8');
console.log(`balkanmegaliths DONE: total=${results.length}, withCoords=${results.filter(r => r.coords).length}`);
