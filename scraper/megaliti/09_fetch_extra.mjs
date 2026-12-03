import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
fs.mkdirSync(RAW_DIR, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KartaSrbResearch/1.0';

async function get(url, timeoutMs = 25000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    clearTimeout(t);
  }
}

// 1. Croatian WFS GetCapabilities
console.log('--- 1. Croatian WFS ---');
const wfsCap = await get('https://geoportal.kulturnadobra.hr/servisi/grafika/ProtectedSites/wfs?service=WFS&request=GetCapabilities');
if (wfsCap.ok) {
  fs.writeFileSync(path.join(RAW_DIR, 'hr_wfs_cap.xml'), wfsCap.text, 'utf8');
  const names = [...wfsCap.text.matchAll(/<Name>([^<]+)<\/Name>/gi)].map(m => m[1]);
  console.log('HR WFS OK, layers:', names.slice(0, 15));
} else {
  console.log('HR WFS FAIL:', wfsCap.status || wfsCap.error);
}

// 2. Megalithic Portal KML/search for Romania, Hungary, Bulgaria, Serbia, Croatia, BiH, Greece, Turkey, Montenegro, Albania, Macedonia, Slovenia
console.log('--- 2. Megalithic Portal ---');
const mpCountries = [
  ['Romania', 'Румунија'],
  ['Hungary', 'Мађарска'],
  ['Bulgaria', 'Бугарска'],
  ['Serbia', 'Србија'],
  ['Croatia', 'Хрватска'],
  ['Bosnia', 'Босна и Херцеговина'],
  ['Montenegro', 'Црна Гора'],
  ['Albania', 'Албанија'],
  ['Macedonia', 'Северна Македонија'],
  ['Slovenia', 'Словенија'],
];
const mpResults = {};
for (const [c, srName] of mpCountries) {
  const r = await get(`https://www.megalithic.co.uk/asb_mapsquare.php?country=${encodeURIComponent(c)}`);
  // Also try search.php
  const r2 = await get(`https://www.megalithic.co.uk/search.php?query=${encodeURIComponent(c)}&topic=0`);
  const sids = new Set();
  for (const txt of [r.text || '', r2.text || '']) {
    for (const m of txt.matchAll(/article\.php\?sid=(\d+)/g)) sids.add(m[1]);
  }
  mpResults[c] = { srName, sids: [...sids] };
  console.log(`MP ${c}: ${sids.size} sids found`);
}
fs.writeFileSync(path.join(RAW_DIR, 'mp_sids.json'), JSON.stringify(mpResults, null, 2), 'utf8');

// 3. Vici.org (Cyclopean/fortifications/sanctuaries in Balkans/RO/HU)
console.log('--- 3. Vici.org ---');
const vici = await get('https://vici.org/data.php?bounds=36.5,13.5,48.5,29.5&zoom=6&kind=sanctuary,megalith,tumulus');
console.log('Vici:', vici.ok ? `OK len=${vici.text.length}` : `FAIL ${vici.status || vici.error}`);
if (vici.ok && vici.text.length > 50) {
  fs.writeFileSync(path.join(RAW_DIR, 'vici.json'), vici.text, 'utf8');
}
