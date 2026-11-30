import fs from 'node:fs';
import path from 'node:path';

const CSV_PATH = 'c:/karta/scraper/megaliti.csv';
const BACKUP_PATH = 'c:/karta/scraper/megaliti_balkan_backup.csv';
const CURATED_PATH = 'c:/karta/scraper/megaliti/curated_europe_mena_megaliths.json';
const WD_PATH = 'c:/karta/scraper/megaliti/raw/wikidata_europe_mena_megaliths.json';
const OSM_MENA_PATH = 'c:/karta/scraper/megaliti/raw/osm_mena_caucasus_megaliths.json';

function parseCsvLine(line) {
  const f = [];
  let c = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { c += '"'; i++; }
      else if (ch === '"') q = false;
      else c += ch;
    } else {
      if (ch === '"') q = true;
      else if (ch === ';') { f.push(c); c = ''; }
      else c += ch;
    }
  }
  f.push(c);
  return f;
}

function csvEscape(v) {
  const s = (v ?? '').toString().replace(/\r?\n/g, ' ').trim();
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeCyrillic(s) {
  if (!s) return '';
  return String(s)
    .replace(/Щ/g, 'Шт').replace(/щ/g, 'шт')
    .replace(/Я/g, 'Ја').replace(/я/g, 'ја')
    .replace(/Ю/g, 'Ју').replace(/ю/g, 'ју')
    .replace(/Й/g, 'Ј').replace(/й/g, 'ј')
    .replace(/Ъ/g, 'А').replace(/ъ/g, 'а')
    .replace(/Ь/g, '').replace(/ь/g, '')
    .replace(/Ы/g, 'И').replace(/ы/g, 'и')
    .replace(/Э/g, 'Е').replace(/э/g, 'е')
    .replace(/Ё/g, 'Јо').replace(/ё/g, 'јо')
    .replace(/І/g, 'И').replace(/і/g, 'и')
    .replace(/Ї/g, 'Ји').replace(/ї/g, 'ји')
    .replace(/Є/g, 'Је').replace(/є/g, 'је')
    .replace(/Ґ/g, 'Г').replace(/ґ/g, 'г');
}

const COUNTRY_SR_LOC = {
  'France': 'у Француској',
  'United Kingdom': 'у Уједињеном Краљевству',
  'Ireland': 'у Ирској',
  'Spain': 'у Шпанији',
  'Portugal': 'у Португалији',
  'Italy': 'у Италији',
  'Germany': 'у Немачкој',
  'Denmark': 'у Данској',
  'Sweden': 'у Шведској',
  'Netherlands': 'у Холандији',
  'Malta': 'на Малти',
  'Belgium': 'у Белгији',
  'Luxembourg': 'у Луксембургу',
  'Switzerland': 'у Швајцарској',
  'Austria': 'у Аустрији',
  'Norway': 'у Норвешкој',
  'Finland': 'у Финској',
  'Poland': 'у Пољској',
  'Czechia': 'у Чешкој',
  'Slovakia': 'у Словачкој',
  'Ukraine': 'у Украјини',
  'Belarus': 'у Белорусији',
  'Lithuania': 'у Литванији',
  'Latvia': 'у Летонији',
  'Estonia': 'у Естонији',
  'Moldova': 'у Молдавији',
  'Russia': 'у Русији',
  'Turkey': 'у Турској',
  'Cyprus': 'на Кипру',
  'Georgia': 'у Грузији',
  'Armenia': 'у Јерменији',
  'Azerbaijan': 'у Азербејџану',
  'Syria': 'у Сирији',
  'Lebanon': 'у Либану',
  'Jordan': 'у Јордану',
  'Israel': 'у Израелу',
  'Palestine': 'у Палестини',
  'Morocco': 'у Мароку',
  'Algeria': 'у Алжиру',
  'Tunisia': 'у Тунису',
  'Libya': 'у Либији',
  'Egypt': 'у Египту',
};

const TYPE_INFO = {
  'Q101659': { razred: 'долмени и гробнице', srType: 'Долмен', podvrsta: 'појединачни' },
  'Q10521078': { razred: 'долмени и гробнице', srType: 'Мегалитска гробница', podvrsta: 'појединачни' },
  'Q1426772': { razred: 'долмени и гробнице', srType: 'Пролазна мегалитска гробница', podvrsta: 'појединачни' },
  'Q1428504': { razred: 'долмени и гробнице', srType: 'Галеријска мегалитска гробница', podvrsta: 'појединачни' },
  'Q261201': { razred: 'долмени и гробнице', srType: 'Портални долмен', podvrsta: 'појединачни' },
  'Q1234523': { razred: 'долмени и гробнице', srType: 'Навета (мегалитска гробница)', podvrsta: 'појединачни' },
  'Q358316': { razred: 'долмени и гробнице', srType: 'Коморна мегалитска гробница', podvrsta: 'појединачни' },
  'Q7321974': { razred: 'долмени и гробнице', srType: 'Камена хумка (керн)', podvrsta: 'појединачни' },
  'Q193475': { razred: 'менхири и кругови', srType: 'Менхир (усправни монолит)', podvrsta: 'појединачни' },
  'Q1935728': { razred: 'менхири и кругови', srType: 'Камени круг', podvrsta: 'групни' },
  'Q935773': { razred: 'менхири и кругови', srType: 'Кромлех (мегалитски круг)', podvrsta: 'групни' },
  'Q1193753': { razred: 'менхири и кругови', srType: 'Мегалитски камени ред', podvrsta: 'групни' },
  'Q688292': { razred: 'мегалитски бедеми и куле', srType: 'Нураги (мегалитска кула-утврђење)', podvrsta: 'појединачни' },
  'Q1404229': { razred: 'клесане стене и светилишта', srType: 'Стенска гробница уклесана у живу стену', podvrsta: 'појединачни' },
  'Q753383': { razred: 'клесане стене и светилишта', srType: 'Мегалитски храм', podvrsta: 'групни' },
  'Q164240': { razred: 'долмени и гробнице', srType: 'Мегалитски споменик', podvrsta: 'појединачни' },
};

function classifyWdItem(typeQid, label, desc) {
  const base = TYPE_INFO[typeQid] || { razred: 'долмени и гробнице', srType: 'Мегалитски споменик', podvrsta: 'појединачни' };
  const text = `${label} ${desc}`.toLowerCase();
  let { razred, srType, podvrsta } = base;

  if (typeQid !== 'Q1404229' && /\bpyramid|пирамид/.test(text) && !/dolmen|kaya mezar|rock-cut/.test(text)) {
    razred = 'пирамиде';
    srType = 'Пирамида';
  } else if (typeQid === 'Q164240' || !TYPE_INFO[typeQid]) {
    if (/menhir|standing stone|stone circle|cromlech|align|stone row|henge|bautasten|steen|steinkreis/.test(text)) {
      razred = 'менхири и кругови';
      srType = /circle|cromlech|kreis|ring/.test(text) ? 'Камени круг'
        : /align|row/.test(text) ? 'Мегалитски камени ред' : 'Менхир';
    } else if (/nuragh|talayot|cyclop|wall|fort|acropol|bastion|tower/.test(text)) {
      razred = 'мегалитски бедеми и куле';
      srType = /nuragh/.test(text) ? 'Нураги (мегалитска кула)' : 'Мегалитски бедеми';
    } else if (/temple|sanctuar|shrine|altar|hypogeum|rock-cut|observator|светилиш|храм/.test(text)) {
      razred = 'клесане стене и светилишта';
      srType = 'Мегалитско светилиште';
    } else if (/dolmen|anta |mamoa|hunebed|großsteingrab|tomb|grave|barrow|cairn|tholos|naveta/.test(text)) {
      razred = 'долмени и гробнице';
      srType = /dolmen|anta |hunebed/.test(text) ? 'Долмен' : 'Мегалитска гробница';
    }
  }

  if (/circle|cromlech|align|rows|stones|complex|necropolis|field|group|temples|dolmens|menhirs|кругов|група|некропол|поље/.test(text)) {
    podvrsta = 'групни';
  }
  return { razred, srType, podvrsta };
}

function isModernNonMegalithCairn(typeQid, label, desc) {
  if (typeQid !== 'Q7321974') return false;
  const text = `${label} ${desc}`.toLowerCase();
  // Exclude modern trail markers / border cairns / war memorials
  if (/border|boundary|tripoint|treriksrös|summit|mountain|peak|memorial|war|trail|hiking|modern|20th|19th|grenz|gräns|röse.*border/.test(text)) {
    return true;
  }
  // Keep prehistoric/neolithic/bronze/burial/chambered/megalithic cairns
  if (/neolithic|bronze|prehistoric|burial|tomb|chamber|passage|megalith|ancient|cairn|grave|barrow|tumulus|гроб|хумк|праистор|мегалит/.test(text)) {
    return false;
  }
  // If generic cairn without any archaeological hint, skip to avoid trail markers
  return true;
}

// 1. Ensure backup of original 390 Balkan rows
if (!fs.existsSync(BACKUP_PATH)) {
  fs.copyFileSync(CSV_PATH, BACKUP_PATH);
  console.log(`Backed up original Balkan CSV to ${BACKUP_PATH}`);
}

const balkanLines = fs.readFileSync(BACKUP_PATH, 'utf8').split(/\r?\n/).filter(Boolean);
const HEADER = balkanLines[0];
const finalRows = [];
const seenQids = new Set();

for (let i = 1; i < balkanLines.length; i++) {
  const f = parseCsvLine(balkanLines[i]);
  const lat = parseFloat(f[5]), lon = parseFloat(f[6]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  const kat = (f[10] || '').trim();
  if (/^Q\d+$/.test(kat)) seenQids.add(kat);
  const qMatch = (f[9] || '').match(/entity\/(Q\d+)/);
  if (qMatch) seenQids.add(qMatch[1]);
  finalRows.push({
    razred: f[0] === 'мегалитски бедеми' ? 'мегалитски бедеми и куле' : f[0],
    vrsta: f[1], podvrsta: f[2], naziv: f[3], opis: f[4],
    lat, lon, vOd: f[7] || '', vDo: f[8] || '', izvor: f[9] || '', kat, licenca: f[11] || '',
    sourceGroup: 'Balkan (постојеће)',
  });
}
const balkanCount = finalRows.length;
console.log(`Loaded ${balkanCount} existing Balkan records.`);

// 2. Add curated iconic sites (Europe, Asia Minor, Caucasus, Levant, North Africa)
const curated = JSON.parse(fs.readFileSync(CURATED_PATH, 'utf8'));
let curatedAdded = 0;
for (const c of curated) {
  const dup = finalRows.some(r => haversineM(r.lat, r.lon, c.lat, c.lon) < 200);
  if (dup) continue;
  finalRows.push({
    razred: c.razred,
    vrsta: c.vrsta || 'очувано',
    podvrsta: c.podvrsta || 'појединачни',
    naziv: c.naziv,
    opis: c.opis,
    lat: c.lat,
    lon: c.lon,
    vOd: '',
    vDo: '',
    izvor: c.izvor,
    kat: c.kat,
    licenca: 'Уређени сажетак (УНЕСКО / Википедија)',
    sourceGroup: 'Истакнути локалитети',
  });
  curatedAdded++;
}
console.log(`Added ${curatedAdded} curated iconic records.`);

// 3. Process Wikidata Europe + Asia Minor + North Africa
const wdData = JSON.parse(fs.readFileSync(WD_PATH, 'utf8'));
let wdAdded = 0, wdSkippedDup = 0, wdSkippedFilter = 0;
const byCountryAdded = {};

for (const [countryName, rows] of Object.entries(wdData)) {
  const locSr = COUNTRY_SR_LOC[countryName] || `(${countryName})`;
  for (const r of rows) {
    const uri = r.item?.value || '';
    const qid = uri.split('/').pop();
    if (!qid || !/^Q\d+$/.test(qid) || seenQids.has(qid)) { wdSkippedDup++; continue; }

    const m = (r.coord?.value || '').match(/Point\(([-\d.]+)\s+([-\d.]+)\)/);
    if (!m) { wdSkippedFilter++; continue; }
    const lon = parseFloat(m[1]), lat = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) { wdSkippedFilter++; continue; }

    // Bounding box: Europe + Asia Minor + Caucasus + Levant + North Africa
    // Exclude overseas territories (French Guiana, Réunion, Canary? Keep Canary/Azores/Madeira if >=20N, >=-18W; exclude <20N or <-18W or >52E)
    if (lat < 20.0 || lat > 71.5 || lon < -18.5 || lon > 52.0) { wdSkippedFilter++; continue; }

    let label = (r.itemLabel?.value || '').trim();
    if (!label || /^Q\d+$/.test(label)) { wdSkippedFilter++; continue; }
    // Normalize non-Serbian Cyrillic if label is Cyrillic
    if (/[А-Яа-яЁёІіЇїЄєҐґЪъЬьЫыЭэ]/.test(label)) {
      label = normalizeCyrillic(label);
    }

    const typeQid = (r.type?.value || '').split('/').pop();
    const rawDesc = (r.itemDescription?.value || '').trim();
    if (isModernNonMegalithCairn(typeQid, label, rawDesc)) { wdSkippedFilter++; continue; }

    // Skip if close to existing Balkan/curated/already-added point
    const isNear = finalRows.some(ex => haversineM(ex.lat, ex.lon, lat, lon) < 250);
    if (isNear) { wdSkippedDup++; continue; }

    const { razred, srType, podvrsta } = classifyWdItem(typeQid, label, rawDesc);

    // Build clean Serbian Cyrillic description
    let opis = `${srType} ${locSr}.`;
    // If Wikidata returned a Serbian Cyrillic description (starts with Cyrillic and has >12 chars), use it if informative
    if (rawDesc && /[ЂЈЉЊЋЏа-яА-Я]/.test(rawDesc) && !/[A-Za-z]/.test(rawDesc) && rawDesc.length >= 12) {
      const cleanSrDesc = normalizeCyrillic(rawDesc);
      opis = cleanSrDesc.charAt(0).toUpperCase() + cleanSrDesc.slice(1);
      if (!/[.!?]$/.test(opis)) opis += '.';
    }

    const urls = [];
    if (r.articleSr?.value) urls.push(r.articleSr.value);
    if (r.articleEn?.value) urls.push(r.articleEn.value);
    urls.push(uri);
    const izvor = urls.join(' | ');

    seenQids.add(qid);
    finalRows.push({
      razred,
      vrsta: 'није одређено',
      podvrsta,
      naziv: label,
      opis,
      lat,
      lon,
      vOd: '',
      vDo: '',
      izvor,
      kat: qid,
      licenca: 'CC0 1.0 (Wikidata)',
      sourceGroup: countryName,
    });
    wdAdded++;
    byCountryAdded[countryName] = (byCountryAdded[countryName] || 0) + 1;
  }
}

console.log(`Wikidata added: ${wdAdded}, skipped dup: ${wdSkippedDup}, skipped filter: ${wdSkippedFilter}`);

// 4. Process OSM North Africa & Caucasus boost (deduplicated at 600m to avoid dense unnamed micro-clusters)
let osmAdded = 0, osmSkipped = 0;
if (fs.existsSync(OSM_MENA_PATH)) {
  const osmData = JSON.parse(fs.readFileSync(OSM_MENA_PATH, 'utf8'));
  const allOsm = [];
  for (const [regionName, els] of Object.entries(osmData)) {
    for (const el of els || []) {
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      // Exclude Spain/Italy/Sicily/Sardinia/Malta accidentally caught inside Maghreb bbox
      if (regionName.startsWith('Maghreb')) {
        if (lat > 36.0 && lon < -2.0) continue; // southern Spain / Gibraltar
        if (lat > 36.8 && lon > 11.2) continue; // Pantelleria / Sicily
        if (lat > 37.3) continue;
      }
      const tags = el.tags || {};
      const name = (tags['name:sr'] || tags['name:en'] || tags['name:fr'] || tags['name:ru'] || tags.name || '').trim();
      allOsm.push({ el, regionName, lat, lon, tags, name, hasName: name.length > 0 });
    }
  }
  // Prefer named items first
  allOsm.sort((a, b) => (b.hasName ? 1 : 0) - (a.hasName ? 1 : 0));

  for (const item of allOsm) {
    const { el, regionName, lat, lon, tags, name } = item;
    // Skip unnamed in Caucasus if too dense; keep named or spaced >= 1500m
    const minDist = item.hasName ? 400 : 1500;
    const isNear = finalRows.some(ex => haversineM(ex.lat, ex.lon, lat, lon) < minDist);
    if (isNear) { osmSkipped++; continue; }

    const mt = (tags.megalith_type || tags.historic || tags.tomb || '').toLowerCase();
    let razred = 'долмени и гробнице';
    let srType = 'Долмен';
    let podvrsta = 'појединачни';

    if (/menhir|standing_stone/.test(mt)) {
      razred = 'менхири и кругови'; srType = 'Менхир';
    } else if (/stone_circle|cromlech|alignment|stone_row/.test(mt)) {
      razred = 'менхири и кругови'; srType = 'Камени круг'; podvrsta = 'групни';
    } else if (/nuraghe|talayot|wall|cyclop/.test(mt)) {
      razred = 'мегалитски бедеми и куле'; srType = 'Мегалитски бедеми'; podvrsta = 'групни';
    } else if (/temple|sanctuary|rock_cut|hypogeum/.test(mt)) {
      razred = 'клесане стене и светилишта'; srType = 'Мегалитско светилиште';
    } else if (/dolmen|chamber|passage|gallery|grosssteingrab|tholos/.test(mt)) {
      razred = 'долмени и гробнице'; srType = 'Долмен';
    } else {
      srType = 'Мегалитски споменик';
    }

    let locSr = 'у северној Африци';
    if (regionName.startsWith('Maghreb')) {
      if (lon < -1.2) locSr = 'у Мароку';
      else if (lon < 8.5) locSr = 'у Алжиру';
      else locSr = 'у Тунису';
    } else if (regionName.startsWith('Libya')) {
      locSr = lon < 25.0 ? 'у Либији' : 'у Египту';
    } else if (regionName.startsWith('Caucasus')) {
      if (lat > 43.4 && lon < 40.2) locSr = 'на Западном Кавказу (Русија)';
      else if (lat < 41.3 && lon > 43.3 && lon < 46.7) locSr = 'у Јерменији';
      else if (lon >= 46.7) locSr = 'у Азербејџану';
      else locSr = 'на Кавказу';
    }

    let naziv = name || `${srType} (${locSr.replace(/^у |^на /, '')})`;
    if (/[А-Яа-яЁёІіЇїЄєҐґЪъЬьЫыЭэ]/.test(naziv)) {
      naziv = normalizeCyrillic(naziv);
    }

    const opis = `${srType} ${locSr} (OpenStreetMap).`;
    const osmPrefix = el.type === 'node' ? 'N' : el.type === 'way' ? 'W' : 'R';
    const izvor = `https://www.openstreetmap.org/${el.type}/${el.id}`;

    finalRows.push({
      razred,
      vrsta: 'није одређено',
      podvrsta,
      naziv,
      opis,
      lat,
      lon,
      vOd: '',
      vDo: '',
      izvor,
      kat: `OSM-${osmPrefix}${el.id}`,
      licenca: 'ODbL 1.0 (OpenStreetMap)',
      sourceGroup: `OSM ${regionName}`,
    });
    osmAdded++;
    byCountryAdded[`OSM ${regionName}`] = (byCountryAdded[`OSM ${regionName}`] || 0) + 1;
  }
  console.log(`OSM MENA/Caucasus added: ${osmAdded}, skipped dup/dense: ${osmSkipped}`);
}

// Sort with Serbian Cyrillic collator
const collator = new Intl.Collator('sr-Cyrl-RS', { sensitivity: 'base' });
finalRows.sort((a, b) =>
  collator.compare(a.razred, b.razred) ||
  collator.compare(a.vrsta, b.vrsta) ||
  collator.compare(a.podvrsta, b.podvrsta) ||
  collator.compare(a.naziv, b.naziv)
);

const outLines = [
  HEADER,
  ...finalRows.map(r => [
    r.razred, r.vrsta, r.podvrsta, r.naziv, r.opis,
    r.lat.toFixed(6), r.lon.toFixed(6),
    r.vOd, r.vDo, r.izvor, r.kat, r.licenca,
  ].map(csvEscape).join(';')),
];

fs.writeFileSync(CSV_PATH, outLines.join('\r\n') + '\r\n', 'utf8');

const byRazred = {};
for (const r of finalRows) byRazred[r.razred] = (byRazred[r.razred] || 0) + 1;

console.log(`\nFINAL TOTAL in ${CSV_PATH}: ${finalRows.length}`);
console.log('By razred:', byRazred);
console.log('Wikidata added by country:', byCountryAdded);
