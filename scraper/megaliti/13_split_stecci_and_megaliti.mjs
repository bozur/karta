import fs from 'node:fs';

const IN_CSV = 'c:/karta/scraper/megaliti_balkan_objedinjeno.csv';
const STECAKMAP_RAW = 'c:/karta/scraper/megaliti/raw/stecakmap.json';
const OUT_STECCI = 'c:/karta/scraper/stecci.csv';
const OUT_MEGALITI = 'c:/karta/scraper/megaliti.csv';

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

// Build lookup of stecakmap structured fields by URL and ID
const smRaw = JSON.parse(fs.readFileSync(STECAKMAP_RAW, 'utf8'));
const smByUrl = new Map();
for (const item of smRaw) {
  const mf = item.acpt?.meta?.[0]?.meta_fields || [];
  const getF = name => String(mf.find(f => f.name === name)?.value || '').trim();
  const info = {
    stanje: getF('generalno_stanje'),
    natpisi: getF('natpisi'),
    ukrasi: getF('opis_ukrasa'),
  };
  if (item.link) smByUrl.set(item.link.trim(), info);
  smByUrl.set(`SM-${item.id}`, info);
}

function classifyPreservation(stanjeText, opisText) {
  const s = (stanjeText || '').toLowerCase();
  const o = (opisText || '').toLowerCase();
  const check = s || o;
  if (!check) return 'није одређено';

  // Priority: check explicit stanje first if present
  if (s) {
    if (/uništen|unisten|razoren|u tragovima|ostaci|fragment|nestal|ne postoj/.test(s)) return 'у траговима';
    if (/loš|los|ošteć|ostec|utonu|prevrn|zaras|ugrož|ugroz|napuk|slom|razbac|zapušt|zapust|kritič|kritic|oronul|nagnut|djelomič|delimic/.test(s)) return 'оштећено';
    if (/dobr|solidn|odlič|odlic|očuvan|ocuvan|vrlo dobr|zadovolj|uredn|održav|odrzav/.test(s)) return 'очувано';
  }
  // Fallback on description text (conservative — only clear keywords)
  if (/уништ|разор|у траговима|само остаци|више не постоји|преостали су само|фрагмент/.test(o)) return 'у траговима';
  if (/оштећ|утонул|преврнут|зарасл|сломљен|поломљен|напукл|отхлупен|порушен|разрушен|разбацан|запуштен/.test(o)) return 'оштећено';
  if (/добро очуван|одлично очуван|потпуно очуван|очуване усправне|солидно стање/.test(o)) return 'очувано';
  return 'није одређено';
}

function classifyStecakFeature(smInfo, opisText) {
  const nat = (smInfo?.natpisi || '').trim();
  const ukr = (smInfo?.ukrasi || '').trim();
  const o = (opisText || '').toLowerCase();

  const hasNatpis = (nat && !/^(nema|nije|ne|bez|nepoznato|\-|\/)\.?$/i.test(nat) && !/nema natpisa|nije zabilježen|nisu uočeni/i.test(nat))
    || (/натпис|епитаф/.test(o) && !/нема натпис|без натпис/.test(o));
  if (hasNatpis) return 'са натписом';

  const hasUkras = (ukr && !/^(nema|nije|ne|bez|nepoznato|\-|\/)\.?$/i.test(ukr) && !/nema ukrasa|nije ukrašen|nisu ukrašen|bez ukrasa/i.test(ukr))
    || (/украс|украшен|рељеф|мотив|крст|полумесец|розета|шти|мач|коло|лов/.test(o) && !/нема украс|без украс|неукрашен/.test(o));
  if (hasUkras) return 'украшени';

  const explicitPlain = (ukr && /^(nema|bez ukrasa)\.?$/i.test(ukr)) || /неукрашен|без украса|нема украса/.test(o);
  if (explicitPlain) return 'неукрашени';

  return 'није одређено';
}

const lines = fs.readFileSync(IN_CSV, 'utf8').split(/\r?\n/).filter(Boolean);
const stecciRows = [];
const megalitiRows = [];

for (let i = 1; i < lines.length; i++) {
  const f = parseCsvLine(lines[i]);
  const [oldRazred, oldVrstaDrzava, oldPodvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca] = f;

  if (oldRazred === 'Стећци') {
    // Find stecakmap metadata if linked
    let smInfo = smByUrl.get(kat) || null;
    if (!smInfo) {
      for (const u of izvor.split('|').map(x => x.trim())) {
        if (smByUrl.has(u)) { smInfo = smByUrl.get(u); break; }
      }
    }
    const razred = oldPodvrsta === 'Појединачни' ? 'појединачни' : 'гробље';
    const vrsta = classifyStecakFeature(smInfo, opis);
    const podvrsta = classifyPreservation(smInfo?.stanje, opis);
    stecciRows.push({
      razred, vrsta, podvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca,
    });
  } else {
    // Map old 7 megalith classes into 4 clean classes
    let razred = 'долмени и гробнице';
    if (oldRazred === 'Долмени' || oldRazred === 'Мешовите мегалитске грађевине') {
      razred = 'долмени и гробнице';
    } else if (oldRazred === 'Менхири' || oldRazred === 'Камени кругови') {
      razred = 'менхири и кругови';
    } else if (oldRazred === 'Киклопске грађевине') {
      razred = 'мегалитски бедеми';
    } else if (oldRazred === 'Клесани стенски објекти' || oldRazred === 'Мегалитске опсерваторије') {
      razred = 'клесане стене и светилишта';
    }

    const vrsta = classifyPreservation('', opis);
    let podvrsta = 'појединачни';
    if (oldPodvrsta === 'Група' || /група|комплекс|бедеми|утврђен|кругова|менхира/i.test(naziv + ' ' + opis)) {
      podvrsta = oldPodvrsta === 'Група' || oldRazred === 'Киклопске грађевине' ? 'групни' : 'појединачни';
    }
    if (oldPodvrsta === 'Група') podvrsta = 'групни';

    megalitiRows.push({
      razred, vrsta, podvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca,
    });
  }
}

const collator = new Intl.Collator('sr-Cyrl-RS', { sensitivity: 'base' });
const sortFn = (a, b) =>
  collator.compare(a.razred, b.razred) ||
  collator.compare(a.vrsta, b.vrsta) ||
  collator.compare(a.podvrsta, b.podvrsta) ||
  collator.compare(a.naziv, b.naziv);

stecciRows.sort(sortFn);
megalitiRows.sort(sortFn);

const HEADER = 'разред;врста;подврста;назив;опис;ширина;дужина;време_од;време_до;извор;каталошка_ознака;лиценца';
const toCsv = rows => [HEADER, ...rows.map(r => [
  r.razred, r.vrsta, r.podvrsta, r.naziv, r.opis, r.lat, r.lon, r.vOd, r.vDo, r.izvor, r.kat, r.licenca,
].map(csvEscape).join(';'))].join('\r\n') + '\r\n';

fs.writeFileSync(OUT_STECCI, toCsv(stecciRows), 'utf8');
fs.writeFileSync(OUT_MEGALITI, toCsv(megalitiRows), 'utf8');

function summarize(rows) {
  const byR = {}, byV = {}, byP = {};
  for (const r of rows) {
    byR[r.razred] = (byR[r.razred] || 0) + 1;
    byV[r.vrsta] = (byV[r.vrsta] || 0) + 1;
    byP[r.podvrsta] = (byP[r.podvrsta] || 0) + 1;
  }
  return { total: rows.length, razred: byR, vrsta: byV, podvrsta: byP };
}

console.log('STECCI:', JSON.stringify(summarize(stecciRows), null, 2));
console.log('MEGALITI:', JSON.stringify(summarize(megalitiRows), null, 2));
