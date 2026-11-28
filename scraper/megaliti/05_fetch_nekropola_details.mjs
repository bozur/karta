import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
const list = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'nekropola_ba_list.json'), 'utf8'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KartaSrbResearch/1.0';

function parseDetailsHtml(html) {
  const clean = s => (s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  // Extract all text blocks and key-value patterns
  const text = clean(html);
  // Try structured extraction of labels/values if present
  const fields = {};
  const rePair = /<(?:dt|th|strong|b|span[^>]*class="[^"]*label[^"]*"|h[1-6]|p[^>]*class="[^"]*title[^"]*")[^>]*>([\s\S]*?)<\/(?:dt|th|strong|b|span|h[1-6]|p)>\s*<(?:dd|td|p|span|div)[^>]*>([\s\S]*?)<\/(?:dd|td|p|span|div)>/gi;
  let m;
  while ((m = rePair.exec(html)) !== null) {
    const k = clean(m[1]).replace(/:$/, '');
    const v = clean(m[2]);
    if (k && v && k.length < 60) fields[k] = v;
  }
  return { rawText: text, fields };
}

const results = [];
const CONCURRENCY = 10;
let idx = 0;

async function worker() {
  while (idx < list.length) {
    const i = idx++;
    const item = list[i];
    const url = `https://www.nekropola.ba/bs/map/necropolis/${item.id}/details`;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) {
        const html = await res.text();
        const parsed = parseDetailsHtml(html);
        results[i] = { ...item, detailsUrl: url, ...parsed };
      } else {
        results[i] = { ...item, detailsUrl: url, error: res.status };
      }
    } catch (e) {
      results[i] = { ...item, detailsUrl: url, error: e.message };
    }
    if ((i + 1) % 100 === 0 || i + 1 === list.length) {
      console.log(`nekropola.ba details: ${i + 1}/${list.length}`);
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
fs.writeFileSync(path.join(RAW_DIR, 'nekropola_ba_details.json'), JSON.stringify(results, null, 2), 'utf8');
console.log('Sample parsed detail:', JSON.stringify(results[0], null, 2));
console.log('Done.');
