import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = 'c:/karta/scraper/megaliti/raw';
const EXISTING_CSV = 'c:/karta/scraper/megaliti_balkan_91.csv';
const OUT_CSV = 'c:/karta/scraper/megaliti_balkan_objedinjeno.csv';
const STATS_JSON = 'c:/karta/scraper/megaliti/build_stats.json';

// ---------- Helpers ----------
function decodeEntities(s) {
  return (s || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&ndash;|&#8211;/g, '–')
    .replace(/&mdash;|&#8212;/g, '—')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function latToSrCyr(text) {
  if (!text) return '';
  let s = String(text);
  // First normalize Bulgarian/Russian Cyrillic letters to Serbian Cyrillic if Cyrillic is present
  s = s
    .replace(/Щ/g, 'Шт').replace(/щ/g, 'шт')
    .replace(/Я/g, 'Ја').replace(/я/g, 'ја')
    .replace(/Ю/g, 'Ју').replace(/ю/g, 'ју')
    .replace(/Й/g, 'Ј').replace(/й/g, 'ј')
    .replace(/Ъ/g, 'А').replace(/ъ/g, 'а')
    .replace(/Ь/g, '').replace(/ь/g, '')
    .replace(/Ы/g, 'И').replace(/ы/g, 'и')
    .replace(/Э/g, 'Е').replace(/э/g, 'е');

  // Transliterate Latin digraphs then single letters (Serbian/Croatian/Bosnian/Hungarian/Romanian diacritics)
  const digraphs = [
    ['DŽ', 'Џ'], ['Dž', 'Џ'], ['dž', 'џ'],
    ['LJ', 'Љ'], ['Lj', 'Љ'], ['lj', 'љ'],
    ['NJ', 'Њ'], ['Nj', 'Њ'], ['nj', 'њ'],
    ['DJ', 'Ђ'], ['Dj', 'Ђ'], // only when uppercase/start? Keep safe: avoid dj in English
  ];
  // Don't transliterate standalone Roman numerals or catalog codes? Only apply to prose/names.
  for (const [a, b] of digraphs.slice(0, 9)) {
    s = s.split(a).join(b);
  }
  const map = {
    'A': 'А', 'B': 'Б', 'C': 'Ц', 'Č': 'Ч', 'Ć': 'Ћ', 'D': 'Д', 'Đ': 'Ђ', 'E': 'Е',
    'F': 'Ф', 'G': 'Г', 'H': 'Х', 'I': 'И', 'J': 'Ј', 'K': 'К', 'L': 'Л', 'M': 'М',
    'N': 'Н', 'O': 'О', 'P': 'П', 'Q': 'К', 'R': 'Р', 'S': 'С', 'Š': 'Ш', 'T': 'Т',
    'U': 'У', 'V': 'В', 'W': 'В', 'X': 'КС', 'Y': 'И', 'Z': 'З', 'Ž': 'Ж',
    'a': 'а', 'b': 'б', 'c': 'ц', 'č': 'ч', 'ć': 'ћ', 'd': 'д', 'đ': 'ђ', 'e': 'е',
    'f': 'ф', 'g': 'г', 'h': 'х', 'i': 'и', 'j': 'ј', 'k': 'к', 'l': 'л', 'm': 'м',
    'n': 'н', 'o': 'о', 'p': 'п', 'q': 'к', 'r': 'р', 's': 'с', 'š': 'ш', 't': 'т',
    'u': 'у', 'v': 'в', 'w': 'в', 'x': 'кс', 'y': 'и', 'z': 'з', 'ž': 'ж',
    // Romanian / Hungarian / Turkish / German / Greek-latin diacritics
    'Ă': 'А', 'ă': 'а', 'Â': 'А', 'â': 'а', 'Î': 'И', 'î': 'и', 'Ș': 'Ш', 'ș': 'ш', 'Ş': 'Ш', 'ş': 'ш',
    'Ț': 'Ц', 'ț': 'ц', 'Ţ': 'Ц', 'ţ': 'ц',
    'Á': 'А', 'á': 'а', 'É': 'Е', 'é': 'е', 'Í': 'И', 'í': 'и', 'Ó': 'О', 'ó': 'о',
    'Ö': 'Е', 'ö': 'е', 'Ő': 'Е', 'ő': 'е', 'Ú': 'У', 'ú': 'у', 'Ü': 'И', 'ü': 'и', 'Ű': 'И', 'ű': 'и',
    'Ğ': 'Г', 'ğ': 'г', 'İ': 'И', 'ı': 'и', 'Ç': 'Ч', 'ç': 'ч',
  };
  // Preserve standalone Roman numerals (II..XX) and UNESCO / GPS using Unicode letter boundaries
  const tokens = s.split(/((?<![\p{L}])(?:UNESCO|GPS|II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV|XVI|XVII|XVIII|XIX|XX)(?![\p{L}]))/u);
  return tokens.map((tok, idx) => {
    if (idx % 2 === 1 && tok.length > 0) {
      if (tok === 'UNESCO') return 'Унеско';
      if (tok === 'GPS') return 'GPS';
      return tok;
    }
    let out = '';
    for (const ch of tok) out += map[ch] ?? ch;
    return out;
  }).join('');
}

function normKey(s) {
  return latToSrCyr(s || '').toLowerCase().replace(/[^а-яђјљњћџ0-9]+/g, ' ').trim();
}

function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseCsvLine(line) {
  const fields = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ';') { fields.push(cur); cur = ''; }
      else cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

function csvEscape(v) {
  const s = (v ?? '').toString().replace(/\r?\n/g, ' ').trim();
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function normalizeCountry(raw, lat, lon) {
  const s = (raw || '').toLowerCase();
  if (/bosn|herceg|bih|fbih|република српска/.test(s)) return 'Босна и Херцеговина';
  if (/hrvat|croat/.test(s)) return 'Хрватска';
  if (/crn.*gor|montenegr/.test(s)) return 'Црна Гора';
  if (/srbij|serbi|србиј/.test(s)) return 'Србија';
  if (/bugar|bulgar|бугар/.test(s)) return 'Бугарска';
  if (/grčk|grck|greec|грчк/.test(s)) return 'Грчка';
  if (/rumun|roman|румун/.test(s)) return 'Румунија';
  if (/mađar|madjar|hungar|мађар/.test(s)) return 'Мађарска';
  if (/sloven|словен/.test(s)) return 'Словенија';
  if (/makedon|macedon|македон/.test(s)) return 'Северна Македонија';
  if (/alban|албан/.test(s)) return 'Албанија';
  if (/tursk|turk|турск/.test(s)) return 'Турска';

  // Fallback by coordinates (Balkans + RO + HU rough geographic boxes)
  if (lat >= 45.7 && lat <= 48.6 && lon >= 16.1 && lon <= 22.9) return 'Мађарска';
  if (lat >= 43.6 && lat <= 48.3 && lon >= 20.3 && lon <= 29.7) {
    if (lat < 44.2 && lon < 22.7) return 'Србија';
    if (lat < 44.2 && lon >= 22.7 && lon < 28.6) return 'Бугарска';
    return 'Румунија';
  }
  if (lat >= 41.2 && lat <= 44.2 && lon >= 22.35 && lon <= 28.6) return 'Бугарска';
  if (lat >= 40.0 && lat <= 42.1 && lon >= 26.05 && lon <= 29.2) return 'Турска';
  if (lat >= 34.8 && lat <= 41.7 && lon >= 19.3 && lon <= 26.6) return 'Грчка';
  if (lat >= 40.85 && lat <= 42.37 && lon >= 20.45 && lon <= 23.04) return 'Северна Македонија';
  if (lat >= 39.6 && lat <= 42.66 && lon >= 19.25 && lon <= 21.06) return 'Албанија';
  if (lat >= 45.4 && lat <= 46.9 && lon >= 13.37 && lon <= 16.6) return 'Словенија';
  if (lat >= 41.85 && lat <= 43.56 && lon >= 18.43 && lon <= 20.36) {
    if (lat > 43.25 && lon < 19.0) return 'Босна и Херцеговина';
    if (lon > 19.55 && lat > 42.9) return 'Србија';
    return 'Црна Гора';
  }
  if (lat >= 42.3 && lat <= 46.2 && lon >= 18.9 && lon <= 23.0) {
    if (lon < 19.3 && lat < 44.8 && lat > 43.3) return 'Босна и Херцеговина';
    return 'Србија';
  }
  if (lat >= 42.55 && lat <= 45.28 && lon >= 15.72 && lon <= 19.62) {
    // BiH vs Dalmatian coast of Croatia
    if (lat < 43.6 && lon < 17.0) return 'Хрватска';
    if (lat < 43.1 && lon < 17.65) return 'Хрватска';
    if (lat < 42.75 && lon < 18.45) return 'Хрватска';
    if (lat > 44.8 && lon < 16.0) return 'Хрватска';
    return 'Босна и Херцеговина';
  }
  if (lat >= 42.4 && lat <= 46.55 && lon >= 13.4 && lon <= 19.4) return 'Хрватска';
  return '';
}

function inTargetRegion(country, lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (lat < 35.0 || lat > 48.65 || lon < 13.3 || lon > 29.8) return false;
  // Exclude Asian Turkey (keep only European Turkey / Eastern Thrace)
  if (country === 'Турска' && (lon > 29.15 || lat < 40.0)) return false;
  const allowed = new Set([
    'Босна и Херцеговина', 'Бугарска', 'Грчка', 'Мађарска', 'Румунија',
    'Северна Македонија', 'Словенија', 'Србија', 'Турска', 'Хрватска', 'Црна Гора', 'Албанија'
  ]);
  return allowed.has(country);
}

// ---------- Record Collection ----------
// Priority: 1 (highest) to 9 (lowest)
const records = [];
const sourceCounts = {};

function addRec(r) {
  if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon)) return;
  if (!r.razred || !r.naziv) return;
  const country = normalizeCountry(r.vrsta, r.lat, r.lon);
  if (!inTargetRegion(country, r.lat, r.lon)) return;
  r.vrsta = country;
  // Enforce valid podvrsta per razred
  if (r.razred === 'Мешовите мегалитске грађевине' || r.razred === 'Мегалитске опсерваторије') {
    r.podvrsta = '';
  }
  records.push(r);
  sourceCounts[r.sourceTag] = (sourceCounts[r.sourceTag] || 0) + 1;
}

// 1. Existing 91 records (priority 1, never merge with each other!)
{
  const lines = fs.readFileSync(EXISTING_CSV, 'utf8').split(/\r?\n/).filter(l => l.trim());
  for (let i = 1; i < lines.length; i++) {
    const f = parseCsvLine(lines[i]);
    // Existing order: разред;врста;подврста;назив;ширина;дужина;време_од;време_до;опис;извор;каталошка_ознака
    const [razred, vrsta, podvrsta, naziv, lat, lon, vOd, vDo, opis, izvor, kat] = f;
    addRec({
      sourceTag: 'existing_91',
      priority: 1,
      isBaseline: true,
      razred: razred.trim(),
      vrsta: vrsta.trim(),
      podvrsta: podvrsta.trim(),
      naziv: naziv.trim(),
      opis: opis.trim(),
      lat: parseFloat(lat),
      lon: parseFloat(lon),
      vreme_od: vOd.trim(),
      vreme_до: vDo.trim(),
      izvor: izvor.trim(),
      kat: (kat || '').trim(),
      licenca: 'Постојећа збирка (91 запис – проверити наведени извор)',
    });
  }
}

// 2. stecakmap.info (priority 2)
{
  const arr = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'stecakmap.json'), 'utf8'));
  for (const item of arr) {
    const mf = item.acpt?.meta?.[0]?.meta_fields || [];
    const getF = name => mf.find(f => f.name === name)?.value || '';
    let lat = parseFloat(getF('lat'));
    let lon = parseFloat(getF('lng'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      const gps = String(getF('gps_koordinate'));
      const m = gps.match(/(-?\d+\.\d+)[,\s]+(-?\d+\.\d+)/);
      if (m) { lat = parseFloat(m[1]); lon = parseFloat(m[2]); }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const rawTitle = decodeEntities(getF('naziv_lokaliteta') || item.title?.rendered || '');
    const opcina = decodeEntities(String(getF('opcina') || ''));
    const drzava = decodeEntities(String(getF('drzava') || ''));
    const broj = decodeEntities(String(getF('broj_stecaka') || ''));
    const okolina = decodeEntities(String(getF('opis_okoline') || ''));
    const ukrasi = decodeEntities(String(getF('opis_ukrasa') || ''));
    const stanje = decodeEntities(String(getF('generalno_stanje') || ''));
    const natpisi = decodeEntities(String(getF('natpisi') || ''));
    const biljeske = decodeEntities(String(getF('ostale_biljeske') || ''));

    const parts = [];
    if (opcina) parts.push(`Општина: ${latToSrCyr(opcina)}.`);
    if (broj) parts.push(`Број стећака: ${latToSrCyr(broj)}`);
    if (ukrasi && !/^nema\.?$/i.test(ukrasi)) parts.push(`Украси: ${latToSrCyr(ukrasi)}`);
    if (natpisi && !/^nema\.?$/i.test(natpisi)) parts.push(`Натписи: ${latToSrCyr(natpisi)}`);
    if (stanje) parts.push(`Стање: ${latToSrCyr(stanje)}`);
    if (okolina) parts.push(latToSrCyr(okolina));
    if (biljeske) parts.push(latToSrCyr(biljeske));

    const isSingle = /^\s*1\b|један стећак|jedan stećak|samac|усамљени/i.test(broj + ' ' + rawTitle);
    const fullName = opcina && !rawTitle.toLowerCase().includes(opcina.toLowerCase())
      ? `${latToSrCyr(rawTitle)} – ${latToSrCyr(opcina)}`
      : latToSrCyr(rawTitle);

    addRec({
      sourceTag: 'stecakmap',
      priority: 2,
      razred: 'Стећци',
      vrsta: drzava,
      podvrsta: isSingle ? 'Појединачни' : 'Некропола',
      naziv: fullName,
      opis: parts.join(' ').replace(/\s+/g, ' ').trim(),
      lat,
      lon,
      vreme_od: '',
      vreme_до: '',
      izvor: item.link || 'https://stecakmap.info/',
      kat: `SM-${item.id}`,
      licenca: 'Ауторска права – stecakmap.info (сирови опис – преформулисати)',
    });
  }
}

// 3. Croatian WFS (priority 3) - official protected archaeological sites
{
  const arr = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'hr_wfs_ProtectedSitesArchaeological.json'), 'utf8'));
  for (const feat of arr) {
    const p = feat.properties || {};
    const textAll = `${p.naziv || ''} ${p.opis || ''} ${p.vrsta || ''}`;
    const isStecak = /steć|stec|mramor|bilig/i.test(textAll);
    const isCyclopean = /megalit|kiklop|liburnsk.*bedem|suhozid.*bedem.*gradin/i.test(textAll);
    if (!isStecak && !isCyclopean) continue;

    // Extract centroid from Point / Polygon / MultiPolygon
    let coords = [];
    const g = feat.geometry;
    if (!g) continue;
    if (g.type === 'Point') coords = [g.coordinates];
    else if (g.type === 'Polygon') coords = g.coordinates[0] || [];
    else if (g.type === 'MultiPolygon') coords = (g.coordinates[0] && g.coordinates[0][0]) || [];
    if (!coords.length) continue;
    const lon = coords.reduce((a, c) => a + c[0], 0) / coords.length;
    const lat = coords.reduce((a, c) => a + c[1], 0) / coords.length;

    const nazivRaw = decodeEntities(p.naziv || '');
    const mesto = decodeEntities(p.adresa || p.grad || '');
    const fullName = mesto && !nazivRaw.toLowerCase().includes(mesto.toLowerCase())
      ? `${latToSrCyr(nazivRaw)} – ${latToSrCyr(mesto)}`
      : latToSrCyr(nazivRaw);
    const opisParts = [];
    if (p.datacija) opisParts.push(`Датовање: ${latToSrCyr(decodeEntities(p.datacija))}.`);
    if (p.opis) opisParts.push(latToSrCyr(decodeEntities(p.opis)));
    const isSingle = /pojedinačni stećak|jedan stećak|stećak\b/i.test(nazivRaw) && !/stećci|stećaka|nekropol|groblj/i.test(nazivRaw);

    addRec({
      sourceTag: 'hr_wfs',
      priority: 3,
      razred: isStecak ? 'Стећци' : 'Киклопске грађевине',
      vrsta: 'Хрватска',
      podvrsta: isStecak ? (isSingle ? 'Појединачни' : 'Некропола') : 'Утврђење',
      naziv: fullName,
      opis: opisParts.join(' ').trim(),
      lat: +lat.toFixed(6),
      lon: +lon.toFixed(6),
      vreme_od: '',
      vreme_до: '',
      izvor: p.registarski_broj
        ? `https://registar.kulturnadobra.hr/#/details/${encodeURIComponent(p.registarski_broj)}`
        : 'https://geoportal.kulturnadobra.hr/',
      kat: p.registarski_broj || '',
      licenca: 'Отворени подаци РХ / НИПП WFS (Министарство културе и медија РХ)',
    });
  }
}

// 4. nekropola.ba (priority 4)
{
  const arr = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'nekropola_ba_list.json'), 'utf8'));
  for (const item of arr) {
    const lat = parseFloat(item.latitude);
    const lon = parseFloat(item.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const naziv = latToSrCyr(decodeEntities(item.name || ''));
    if (!naziv) continue;
    addRec({
      sourceTag: 'nekropola_ba',
      priority: 4,
      razred: 'Стећци',
      vrsta: '', // determined by coordinates
      podvrsta: 'Некропола',
      naziv,
      opis: 'Средњовековна некропола стећака евидентирана на карти nekropola.ba.',
      lat,
      lon,
      vreme_od: '',
      vreme_до: '',
      izvor: `https://www.nekropola.ba/bs/map`,
      kat: `NEK-${item.id}`,
      licenca: 'Чињенични подаци (координате и назив са nekropola.ba)',
    });
  }
}

// 5. balkanmegaliths.bgjourney.com (priority 3)
{
  const arr = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'balkanmegaliths.json'), 'utf8'));
  for (const item of arr) {
    if (!item.coords) continue;
    const { lat, lon } = item.coords;
    const url = item.url;
    let razred = 'Долмени';
    let podvrsta = 'Појединачни';
    if (/\/Menhiri\/CROMLEHS\//i.test(url) || /\/SpecMegObj\/SC\//i.test(url)) {
      razred = 'Камени кругови';
      podvrsta = 'Појединачни';
    } else if (/\/Menhiri\//i.test(url)) {
      razred = 'Менхири';
      podvrsta = /GM-|Групирани/i.test(url + ' ' + item.title) ? 'Група' : 'Појединачни';
    } else if (/\/SpecMegObj\/RD\//i.test(url)) {
      razred = 'Клесани стенски објекти';
      podvrsta = 'Појединачни';
    } else if (/\/SpecMegObj\/CW\//i.test(url)) {
      razred = 'Киклопске грађевине';
      podvrsta = 'Зид';
    } else if (/\/SpecMegObj\/QM\//i.test(url)) {
      razred = 'Мешовите мегалитске грађевине';
      podvrsta = '';
    } else if (/\/Dolmeni\//i.test(url)) {
      razred = 'Долмени';
      podvrsta = /група|долмени/i.test(item.title) ? 'Група' : 'Појединачни';
    }

    // Extract clean factual summary from textSnippet
    const snip = decodeEntities(item.textSnippet || '');
    const infoM = snip.match(/Информация\s+([\s\S]{15,500}?)(?:Особености|Вид и хронология|История|Опазване|Литература|$)/i);
    const osobM = snip.match(/Особености\s+([\s\S]{15,400}?)(?:Вид и хронология|История|Опазване|Литература|$)/i);
    const mestoM = snip.match(/Местоположение\s+([\s\S]{5,200}?)(?:Локализация|Информация|$)/i);
    const opisParts = [];
    if (mestoM) opisParts.push(latToSrCyr(mestoM[1].trim()));
    if (infoM) opisParts.push(latToSrCyr(infoM[1].trim()));
    if (osobM) opisParts.push(latToSrCyr(osobM[1].trim()));

    addRec({
      sourceTag: 'balkanmegaliths',
      priority: 3,
      razred,
      vrsta: item.country,
      podvrsta,
      naziv: latToSrCyr(decodeEntities(item.title || item.code || 'Мегалит')),
      opis: opisParts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 600),
      lat,
      lon,
      vreme_od: '',
      vreme_до: '',
      izvor: url,
      kat: item.code || '',
      licenca: 'Ауторска права – balkanmegaliths.bgjourney.com (сирови опис – преформулисати)',
    });
  }
}

// 6. ArcGIS (priority 6) - ONLY medieval (14-16/17th c.) or Mađarska groblja (karta2 + medieval evidentirane + madjarska)
{
  const ag = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'arcgis.json'), 'utf8'));
  const karta2Brs = new Set((ag.karta2 || []).map(f => String(f.properties?.br || '').trim()));
  const seenArc = new Set();
  for (const feat of [...(ag.evidentirane || []), ...(ag.madjarska || [])]) {
    const p = feat.properties || {};
    const rb = String(p.redni_broj || '').trim();
    if (seenArc.has(rb)) continue;
    const dat = String(p.DATOVANJE || '');
    const lok = String(p.LOKALITET || '');
    const isMedieval = karta2Brs.has(rb) || /1[2-6]\./.test(dat) || (/mađarsk|madžar/i.test(lok) && !/18\/19|19\./.test(dat));
    if (!isMedieval) continue;
    seenArc.add(rb);
    const [lon, lat] = feat.geometry?.coordinates || [];
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const mesto = latToSrCyr(decodeEntities(p.MESTO || ''));
    const lokSr = latToSrCyr(decodeEntities(lok));
    const naziv = mesto ? `${lokSr} – ${mesto}` : lokSr;
    addRec({
      sourceTag: 'arcgis',
      priority: 6,
      razred: 'Стећци',
      vrsta: 'Србија',
      podvrsta: 'Некропола',
      naziv,
      opis: `Средњовековна некропола у сливу реке Љиг.${dat && dat !== '/' ? ` Датовање: ${latToSrCyr(dat)}.` : ''}`,
      lat: +lat.toFixed(6),
      lon: +lon.toFixed(6),
      vreme_od: '',
      vreme_до: '',
      izvor: 'https://services6.arcgis.com/whyzrfIKscDGIbPm/ArcGIS/rest/services/Evidentirane_nekropole/FeatureServer/6',
      kat: rb ? `LJIG-${rb}` : '',
      licenca: 'Јавни ArcGIS сервис (слив реке Љиг – проверити услове коришћења)',
    });
  }
}

// 7. Wikidata Stećci & Megaliths (priority 5 - CC0!)
{
  const parseWkt = wkt => {
    const m = (wkt || '').match(/Point\((-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\)/i);
    return m ? { lon: parseFloat(m[1]), lat: parseFloat(m[2]) } : null;
  };

  // 7a. Wikidata Stećci
  const wds = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'wikidata_stecci.json'), 'utf8'));
  const seenWd = new Set();
  for (const r of wds) {
    const qid = (r.item?.value || '').split('/').pop();
    if (!qid || seenWd.has(qid)) continue;
    seenWd.add(qid);
    const pt = parseWkt(r.coord?.value);
    if (!pt) continue;
    const label = r.itemLabel?.value || '';
    if (/^Q\d+$/.test(label)) continue;
    const desc = r.itemDescription?.value || '';
    const isSingle = /појединачни|један стећак|pojedinačni/i.test(label + ' ' + desc);
    const link = r.articleSr?.value || r.articleSh?.value || r.articleEn?.value || r.item.value;
    addRec({
      sourceTag: 'wikidata',
      priority: 5,
      razred: 'Стећци',
      vrsta: r.countryLabel?.value || '',
      podvrsta: isSingle ? 'Појединачни' : 'Некропола',
      naziv: latToSrCyr(label),
      opis: desc ? latToSrCyr(desc) : 'Некропола стећака (Википодаци).',
      lat: +pt.lat.toFixed(6),
      lon: +pt.lon.toFixed(6),
      vreme_od: '',
      vreme_до: '',
      izvor: link !== r.item.value ? `${r.item.value} | ${link}` : r.item.value,
      kat: qid,
      licenca: 'CC0 1.0 (Wikidata)',
    });
  }

  // 7b. Wikidata Megaliths
  const wdm = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'wikidata_megaliths.json'), 'utf8'));
  for (const r of wdm) {
    const qid = (r.item?.value || '').split('/').pop();
    if (!qid || seenWd.has(qid)) continue;
    seenWd.add(qid);
    const pt = parseWkt(r.coord?.value);
    if (!pt) continue;
    const label = r.itemLabel?.value || '';
    if (/^Q\d+$/.test(label)) continue;
    const desc = r.itemDescription?.value || '';
    const typeQ = (r.type?.value || '').split('/').pop();
    let razred = 'Мешовите мегалитске грађевине';
    let podvrsta = '';
    if (typeQ === 'Q101659') { razred = 'Долмени'; podvrsta = 'Појединачни'; }
    else if (typeQ === 'Q193475') { razred = 'Менхири'; podvrsta = 'Појединачни'; }
    else if (typeQ === 'Q1935728' || typeQ === 'Q935773') { razred = 'Камени кругови'; podvrsta = 'Појединачни'; }
    else if (typeQ === 'Q1404229') { razred = 'Клесани стенски објекти'; podvrsta = 'Појединачни'; }
    else if (typeQ === 'Q245580') { razred = 'Киклопске грађевине'; podvrsta = 'Зид'; }
    else if (typeQ === 'Q261201' || typeQ === 'Q10521078' || typeQ === 'Q164240') {
      if (/долмен|dolmen/i.test(label + ' ' + desc)) { razred = 'Долмени'; podvrsta = 'Појединачни'; }
      else if (/менхир|menhir/i.test(label + ' ' + desc)) { razred = 'Менхири'; podvrsta = 'Појединачни'; }
      else if (/кромлех|cromlech|круг|circle/i.test(label + ' ' + desc)) { razred = 'Камени кругови'; podvrsta = 'Појединачни'; }
      else if (/опсерватор|observator/i.test(label + ' ' + desc)) { razred = 'Мегалитске опсерваторије'; podvrsta = ''; }
      else if (/скал|стен|rock/i.test(label + ' ' + desc)) { razred = 'Клесани стенски објекти'; podvrsta = 'Појединачни'; }
      else { razred = 'Мешовите мегалитске грађевине'; podvrsta = ''; }
    }
    const link = r.articleSr?.value || r.articleEn?.value || r.item.value;
    addRec({
      sourceTag: 'wikidata',
      priority: 5,
      razred,
      vrsta: r.countryLabel?.value || '',
      podvrsta,
      naziv: latToSrCyr(label),
      opis: desc ? latToSrCyr(desc) : `${razred} (Википодаци).`,
      lat: +pt.lat.toFixed(6),
      lon: +pt.lon.toFixed(6),
      vreme_od: '',
      vreme_до: '',
      izvor: link !== r.item.value ? `${r.item.value} | ${link}` : r.item.value,
      kat: qid,
      licenca: 'CC0 1.0 (Wikidata)',
    });
  }
}

// 8. OpenStreetMap Overpass (priority 6 - ODbL!)
{
  const osmS = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'osm_stecci.json'), 'utf8'));
  for (const el of osmS) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    const t = el.tags || {};
    const nameRaw = t['name:sr'] || t.name || t['name:bs'] || t['name:hr'] || t['name:en'] || '';
    const isStecak = /steć|stec|mramor|grčko|grcko|svatovsk/i.test(JSON.stringify(t));
    if (!isStecak) continue;
    const isSingle = t.tomb === 'stećak' || t.tomb === 'stecak' || (/^stećak\b|^stecak\b/i.test(nameRaw) && !/nekropol|groblj|stećci/i.test(nameRaw));
    const naziv = nameRaw ? latToSrCyr(nameRaw) : (isSingle ? 'Стећак (OSM)' : 'Некропола стећака (OSM)');
    const desc = t['description:sr'] || t.description || t.note || '';
    addRec({
      sourceTag: 'osm',
      priority: 6,
      razred: 'Стећци',
      vrsta: '',
      podvrsta: isSingle ? 'Појединачни' : 'Некропола',
      naziv,
      opis: desc ? latToSrCyr(desc) : 'Евидентирано на OpenStreetMap-у.',
      lat: +lat.toFixed(6),
      lon: +lon.toFixed(6),
      vreme_od: '',
      vreme_до: '',
      izvor: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      kat: `OSM-${el.type[0].toUpperCase()}${el.id}`,
      licenca: 'ODbL 1.0 (OpenStreetMap)',
    });
  }

  const osmM = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'osm_megaliths.json'), 'utf8'));
  for (const el of osmM) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    const t = el.tags || {};
    const mt = (t.megalith_type || t.historic || t.tomb || t.archaeological_site || '').toLowerCase();
    const nameRaw = t['name:sr'] || t.name || t['name:bg'] || t['name:ro'] || t['name:hu'] || t['name:en'] || '';
    let razred = 'Мешовите мегалитске грађевине';
    let podvrsta = '';
    if (/dolmen|chamber|passage_grave/.test(mt) || /dolmen|долмен/i.test(nameRaw)) { razred = 'Долмени'; podvrsta = 'Појединачни'; }
    else if (/menhir|standing_stone|alignment/.test(mt) || /menhir|менхир/i.test(nameRaw)) { razred = 'Менхири'; podvrsta = /alignment|group|група/i.test(mt + ' ' + nameRaw) ? 'Група' : 'Појединачни'; }
    else if (/stone_circle|cromlech|henge/.test(mt) || /cromlech|кромлех|круг/i.test(nameRaw)) { razred = 'Камени кругови'; podvrsta = 'Појединачни'; }
    else if (/tholos/.test(mt) || /tholos|толос/i.test(nameRaw)) { razred = 'Мешовите мегалитске грађевине'; podvrsta = ''; }
    else if (/rock|carv/.test(mt)) { razred = 'Клесани стенски објекти'; podvrsta = 'Појединачни'; }
    else if (/nuraghe|cyclop|wall/.test(mt)) { razred = 'Киклопске грађевине'; podvrsta = 'Утврђење'; }
    else if (/grosssteingrab|megalith|cist/.test(mt)) { razred = 'Мешовите мегалитске грађевине'; podvrsta = ''; }
    else continue;

    const naziv = nameRaw ? latToSrCyr(nameRaw) : `${razred} (OSM)`;
    const desc = t['description:sr'] || t.description || t.note || (t.megalith_type ? `Тип (OSM): ${t.megalith_type}.` : '');
    addRec({
      sourceTag: 'osm',
      priority: 6,
      razred,
      vrsta: '',
      podvrsta,
      naziv,
      opis: desc ? latToSrCyr(desc) : 'Евидентирано на OpenStreetMap-у.',
      lat: +lat.toFixed(6),
      lon: +lon.toFixed(6),
      vreme_od: '',
      vreme_до: '',
      izvor: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      kat: `OSM-${el.type[0].toUpperCase()}${el.id}`,
      licenca: 'ODbL 1.0 (OpenStreetMap)',
    });
  }
}

// 9. Megalithic Portal (priority 7) - strictly filter to true megalithic/stećci types!
{
  const mp = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'megalithic_portal.json'), 'utf8'));
  for (const x of mp) {
    const desc = decodeEntities(x.metaDesc || '');
    const title = decodeEntities(x.title || '').replace(/\s*\|\s*Megalithic Portal.*$/i, '').trim();
    const combined = `${title} ${desc}`;

    // Exclude modern art/replicas and non-megalithic entries
    if (/\b(Modern Stone Circle|Modern|Replica|Museum|Cave|Natural Stone|Rock Outcrop|Holy Well|Spring|Ancient Village|Ancient Settlement|Roman Villa|Roman Fort|Roman Bath|Amphitheatre|Theatre|Church|Monastery|Castle|Bridge|Misc\.)\b/i.test(desc + ' ' + title)
      && !/\b(Dolmen|Menhir|Standing Stone|Cromlech|Chambered Tomb|Burial Chamber|Tholos|Cyclopean|Observatory|Steć|Stec|Rock Art|Rock-Cut|Rock Cut)\b/i.test(combined)) {
      continue;
    }
    if (/\bModern Stone Circle\b/i.test(desc + ' ' + title)) continue;

    let razred = null, podvrsta = '';
    if (/\b(Dolmen|Burial Chamber|Portal Tomb|Chambered Tomb|Passage Grave)\b/i.test(combined)) {
      razred = 'Долмени'; podvrsta = 'Појединачни';
    } else if (/\b(Standing Stone|Menhir|Stone Row|Alignment)\b/i.test(combined)) {
      razred = 'Менхири'; podvrsta = /Row|Alignment|Stones/i.test(combined) ? 'Група' : 'Појединачни';
    } else if (/\b(Stone Circle|Cromlech|Sanctuary.*Circle|Circle)\b/i.test(combined) && !/Round Barrow/i.test(desc)) {
      razred = 'Камени кругови'; podvrsta = 'Појединачни';
    } else if (/\b(Cyclopean|Megalithic Wall|Mycenaean.*Fort|Hillfort.*megalith|Daorson|Asseria|Varvaria)\b/i.test(combined)) {
      razred = 'Киклопске грађевине'; podvrsta = 'Утврђење';
    } else if (/\b(Rock Cut|Rock-Cut|Carved Rock|Rock Sanctuary|Rock Tomb|Rock Art)\b/i.test(combined)) {
      razred = 'Клесани стенски објекти'; podvrsta = 'Појединачни';
    } else if (/\b(Observatory|Kokino|Astronom)\b/i.test(combined)) {
      razred = 'Мегалитске опсерваторије'; podvrsta = '';
    } else if (/\b(Tholos|Megalithic|Cist|Chambered Cairn|Beehive Tomb)\b/i.test(combined)) {
      razred = 'Мешовите мегалитске грађевине'; podvrsta = '';
    } else if (/steć|stec|radimlja|boljuni/i.test(combined)) {
      razred = 'Стећци'; podvrsta = 'Некропола';
    } else {
      continue;
    }

    // Parse country from title suffix ", Romania" and strip English type suffixes
    const cm = title.match(/,\s*([A-Za-z\s]+)$/);
    let cleanTitle = (cm ? title.slice(0, cm.index) : title)
      .replace(/\s+(Standing Stone|Stone Circle|Rock Art|Rock Carving|Burial Chamber|Chambered Tomb|Portal Tomb|Ancient Sanctuary|Hillfort|Dolmen|Menhir|Cromlech)$/i, '')
      .trim();
    const countryHint = cm ? cm[1].trim() : x.searchCountry;

    addRec({
      sourceTag: 'megalithic_portal',
      priority: 7,
      razred,
      vrsta: countryHint,
      podvrsta,
      naziv: latToSrCyr(cleanTitle),
      opis: latToSrCyr(desc.replace(/\(\d+ visitor comments.*?\)/i, '').trim()),
      lat: +x.lat.toFixed(6),
      lon: +x.lon.toFixed(6),
      vreme_od: '',
      vreme_до: '',
      izvor: x.url,
      kat: `MP-${x.sid}`,
      licenca: 'Ауторска права – Megalithic Portal (сирови опис – преформулисати)',
    });
  }
}

console.log('Raw collected before dedup:', records.length, sourceCounts);

// ---------- Deduplication ----------
// Sort by priority asc so higher-priority records become canonical
records.sort((a, b) => a.priority - b.priority);

const merged = [];
let dupCount = 0;

function mergeInto(target, incoming) {
  // Append direct URLs if not already present
  const existingUrls = new Set(target.izvor.split('|').map(u => u.trim()).filter(Boolean));
  for (const u of incoming.izvor.split('|').map(x => x.trim()).filter(Boolean)) {
    if (!existingUrls.has(u)) {
      existingUrls.add(u);
      target.izvor = target.izvor ? `${target.izvor} | ${u}` : u;
    }
  }
  // Enrich empty fields
  if ((!target.opis || target.opis.length < 40) && incoming.opis && incoming.opis.length > target.opis.length) {
    target.opis = incoming.opis;
  }
  if (!target.kat && incoming.kat) target.kat = incoming.kat;
  if (!target.vreme_od && incoming.vreme_od) target.vreme_od = incoming.vreme_od;
  if (!target.vreme_до && incoming.vreme_до) target.vreme_до = incoming.vreme_до;
  // Combine license info if different
  if (incoming.licenca && !target.licenca.includes(incoming.licenca)) {
    target.licenca = `${target.licenca} | ${incoming.licenca}`;
  }
}

for (const rec of records) {
  let matched = null;
  if (!rec.isBaseline) {
    const recKey = normKey(rec.naziv);
    for (const ex of merged) {
      if (ex.razred !== rec.razred) continue;
      // Don't merge two distinct entries from the exact same source unless virtually identical coords (< 25m) AND same name
      const sameSource = ex.sourceTag === rec.sourceTag;
      const dist = haversineM(ex.lat, ex.lon, rec.lat, rec.lon);
      if (sameSource) {
        if (dist < 25 && normKey(ex.naziv) === recKey) { matched = ex; break; }
        continue;
      }
      const threshold = rec.razred === 'Стећци' ? 350 : 200;
      if (dist <= threshold) {
        matched = ex;
        break;
      }
      if (dist <= 900) {
        const exKey = normKey(ex.naziv);
        const w1 = new Set(exKey.split(' ').filter(w => w.length >= 4 && !/некропола|стећци|стећак|гробље|грчко|мрамор|долмен|менхир/.test(w)));
        const w2 = new Set(recKey.split(' ').filter(w => w.length >= 4 && !/некропола|стећци|стећак|гробље|грчко|мрамор|долмен|менхир/.test(w)));
        let overlap = 0;
        for (const w of w1) if (w2.has(w)) overlap++;
        if (overlap >= 1) { matched = ex; break; }
      }
    }
  }
  if (matched) {
    mergeInto(matched, rec);
    dupCount++;
  } else {
    merged.push({ ...rec });
  }
}

// Sort by разред, врста, подврста, назив
const collator = new Intl.Collator('sr-Cyrl-RS', { sensitivity: 'base' });
merged.sort((a, b) =>
  collator.compare(a.razred, b.razred) ||
  collator.compare(a.vrsta, b.vrsta) ||
  collator.compare(a.podvrsta, b.podvrsta) ||
  collator.compare(a.naziv, b.naziv)
);

// Write UTF-8 CSV
const HEADER = 'разред;врста;подврста;назив;опис;ширина;дужина;време_од;време_до;извор;каталошка_ознака;лиценца';
const outLines = [HEADER];
for (const r of merged) {
  outLines.push([
    r.razred,
    r.vrsta,
    r.podvrsta,
    r.naziv,
    r.opis,
    r.lat.toFixed(6),
    r.lon.toFixed(6),
    r.vreme_od,
    r.vreme_до,
    r.izvor,
    r.kat,
    r.licenca,
  ].map(csvEscape).join(';'));
}

fs.writeFileSync(OUT_CSV, outLines.join('\r\n') + '\r\n', 'utf8');

// Stats
const byRazred = {};
const byVrsta = {};
const byRazredVrsta = {};
for (const r of merged) {
  byRazred[r.razred] = (byRazred[r.razred] || 0) + 1;
  byVrsta[r.vrsta] = (byVrsta[r.vrsta] || 0) + 1;
  const k = `${r.razred} | ${r.vrsta}`;
  byRazredVrsta[k] = (byRazredVrsta[k] || 0) + 1;
}

const stats = {
  rawCollected: records.length,
  sourceCounts,
  duplicatesMerged: dupCount,
  finalTotal: merged.length,
  byRazred,
  byVrsta,
  outputPath: OUT_CSV,
};
fs.writeFileSync(STATS_JSON, JSON.stringify(stats, null, 2), 'utf8');
console.log(JSON.stringify(stats, null, 2));
