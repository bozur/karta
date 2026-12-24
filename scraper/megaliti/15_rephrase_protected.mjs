import fs from 'node:fs';

const STECCI_CSV = 'c:/karta/scraper/stecci.csv';
const MEGALITI_CSV = 'c:/karta/scraper/megaliti.csv';
const SM_RAW = 'c:/karta/scraper/megaliti/raw/stecakmap.json';
const BM_RAW = 'c:/karta/scraper/megaliti/raw/balkanmegaliths.json';

function parseCsvLine(line) {
  const f = []; let c = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
    else { if (ch === '"') q = true; else if (ch === ';') { f.push(c); c = ''; } else c += ch; }
  }
  f.push(c); return f;
}

function csvEscape(v) {
  const s = (v ?? '').toString().replace(/\r?\n/g, ' ').trim();
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function latToSrCyr(text) {
  if (!text) return '';
  let s = String(text)
    .replace(/Щ/g, 'Шт').replace(/щ/g, 'шт')
    .replace(/Я/g, 'Ја').replace(/я/g, 'ја')
    .replace(/Ю/g, 'Ју').replace(/ю/g, 'ју')
    .replace(/Й/g, 'Ј').replace(/й/g, 'ј')
    .replace(/Ъ/g, 'А').replace(/ъ/g, 'а')
    .replace(/Ь/g, '').replace(/ь/g, '');
  for (const [a, b] of [['DŽ', 'Џ'], ['Dž', 'Џ'], ['dž', 'џ'], ['LJ', 'Љ'], ['Lj', 'Љ'], ['lj', 'љ'], ['NJ', 'Њ'], ['Nj', 'Њ'], ['nj', 'њ']]) {
    s = s.split(a).join(b);
  }
  const map = {
    A:'А',B:'Б',C:'Ц',Č:'Ч',Ć:'Ћ',D:'Д',Đ:'Ђ',E:'Е',F:'Ф',G:'Г',H:'Х',I:'И',J:'Ј',K:'К',L:'Л',M:'М',N:'Н',O:'О',P:'П',R:'Р',S:'С',Š:'Ш',T:'Т',U:'У',V:'В',Z:'З',Ž:'Ж',
    a:'а',b:'б',c:'ц',č:'ч',ć:'ћ',d:'д',đ:'ђ',e:'е',f:'ф',g:'г',h:'х',i:'и',j:'ј',k:'к',l:'л',m:'м',n:'н',o:'о',p:'п',r:'р',s:'с',š:'ш',t:'т',u:'у',v:'в',z:'з',ž:'ж',
  };
  let out = '';
  for (const ch of s) out += map[ch] ?? ch;
  return out;
}

// ---------- Load raw lookups ----------
const smRaw = JSON.parse(fs.readFileSync(SM_RAW, 'utf8'));
const smMap = new Map();
for (const item of smRaw) {
  const mf = item.acpt?.meta?.[0]?.meta_fields || [];
  const getF = name => String(mf.find(f => f.name === name)?.value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const obj = {
    opcina: getF('opcina'),
    drzava: getF('drzava'),
    broj: getF('broj_stecaka'),
    okolina: getF('opis_okoline'),
    ukrasi: getF('opis_ukrasa'),
    stanje: getF('generalno_stanje'),
    natpisi: getF('natpisi'),
    biljeske: getF('ostale_biljeske'),
  };
  if (item.link) smMap.set(item.link.trim(), obj);
  smMap.set(`SM-${item.id}`, obj);
}

const bmRaw = JSON.parse(fs.readFileSync(BM_RAW, 'utf8'));
const bmMap = new Map();
for (const item of bmRaw) {
  if (item.url) bmMap.set(item.url.trim(), item);
  if (item.code) bmMap.set(item.code.trim(), item);
}

// ---------- Factual summary builders ----------
function buildStecakSummary(razred, vrsta, podvrsta, sm) {
  const parts = [];
  const baseLabel = razred === 'појединачни' ? 'Појединачни стећак' : 'Средњовековно гробље стећака';
  if (sm.opcina) {
    parts.push(`${baseLabel} на подручју општине ${latToSrCyr(sm.opcina)}.`);
  } else {
    parts.push(`${baseLabel}.`);
  }

  // Extract factual count without copying prose
  if (sm.broj) {
    const b = sm.broj.toLowerCase();
    const rangeM = b.match(/(\d+)\s*[-–]\s*(\d+)/);
    const approxM = b.match(/(?:oko|preko|više od|vise od|najmanje|cca|~)\s*(\d+)/);
    const numM = b.match(/\b(\d+)\b/);
    if (rangeM) parts.push(`Евидентирано ${rangeM[1]}–${rangeM[2]} споменика.`);
    else if (approxM) {
      const pref = /preko|više|vise|najmanje/.test(approxM[0]) ? 'Више од' : 'Око';
      parts.push(`${pref} ${approxM[1]} споменика.`);
    } else if (numM) {
      const n = parseInt(numM[1], 10);
      if (n === 1) parts.push('Један споменик.');
      else if (n < 2000) parts.push(`Евидентирано ${n} споменика.`);
    }
  }

  // Extract monument shapes mentioned anywhere in raw fields
  const allTxt = `${sm.broj} ${sm.okolina} ${sm.ukrasi} ${sm.stanje} ${sm.biljeske}`.toLowerCase();
  const shapes = [];
  if (/\bploč|\bploc/.test(allTxt)) shapes.push('плоче');
  if (/sanduk|sanduc/.test(allTxt)) shapes.push('сандуци');
  if (/sljemen|slemen/.test(allTxt)) shapes.push('слемењаци');
  if (/krstač|krstac|križ|kriz/.test(allTxt) && !/krst(?:\s|,|\.)/.test(allTxt) || /krstač|krstac/.test(allTxt)) shapes.push('крстаче');
  if (/\bstup|\bstub/.test(allTxt)) shapes.push('стубови');
  if (/amorfn/.test(allTxt)) shapes.push('аморфни облици');
  if (shapes.length) parts.push(`Заступљени облици: ${shapes.join(', ')}.`);

  // Extract factual decorative motifs
  const motifs = [];
  const u = (sm.ukrasi || '').toLowerCase();
  if (/krst|križ|kriz/.test(u)) motifs.push('крст');
  if (/polumjesec|polumesec/.test(u)) motifs.push('полумесец');
  if (/rozet|zvijezd|zvezd/.test(u)) motifs.push('розета/звезда');
  if (/štit|stit/.test(u)) motifs.push('штит');
  if (/mač|mac/.test(u)) motifs.push('мач');
  if (/luk|strijel|strel|koplj/.test(u)) motifs.push('оружје');
  if (/kolo|ples/.test(u)) motifs.push('коло');
  if (/lov|jelen|konj|konjanik/.test(u)) motifs.push('сцене лова/животиње');
  if (/bordur|tordir|užet|uzet|loz|spir/.test(u)) motifs.push('бордуре и орнаменти');
  if (/ljudsk|ruka|ruke|antropomorf/.test(u)) motifs.push('људске фигуре');
  if (/arkad/.test(u)) motifs.push('аркаде');
  if (/jabuk/.test(u)) motifs.push('јабуке');

  if (motifs.length) {
    parts.push(`Забележени рељефни мотиви: ${motifs.join(', ')}.`);
  } else if (vrsta === 'украшени') {
    parts.push('Присутни су рељефни украси.');
  } else if (vrsta === 'неукрашени') {
    parts.push('Без видљивих украса.');
  }

  if (vrsta === 'са натписом') parts.push('Сачуван је средњовековни натпис.');
  if (/unesco|унеско/i.test(allTxt)) parts.push('Уврштено на Унескову листу светске баштине.');
  if (podvrsta && podvrsta !== 'није одређено') parts.push(`Стање очуваности: ${podvrsta}.`);

  return parts.join(' ');
}

function buildBalkanMegalithSummary(razred, podvrsta, bm) {
  const txt = (bm?.textSnippet || '').toLowerCase();
  const parts = [];

  // Region
  let region = '';
  if (/странджа|странџа/.test(txt)) region = 'у области Странџе';
  else if (/сакар/.test(txt)) region = 'у области Сакара';
  else if (/източни родопи/.test(txt)) region = 'у Источним Родопима';
  else if (/западни родопи/.test(txt)) region = 'у Западним Родопима';
  else if (/родопи/.test(txt)) region = 'на Родопима';
  else if (/плевен/.test(txt)) region = 'у Плевенској области';
  else if (/хасков/.test(txt)) region = 'у Хасковској области';
  else if (/бургас/.test(txt)) region = 'у Бургаској области';
  else if (/траки/.test(txt)) region = 'у Тракији';

  // Structure facts
  if (razred === 'долмени и гробнице') {
    const ch = /двукамерен|две камери/.test(txt) ? 'Двокоморни долмен' : (/еднокамерен|една камера/.test(txt) ? 'Једнокоморни долмен' : 'Долмен');
    const extras = [];
    if (/дромос/.test(txt)) extras.push('са приступним ходником (дромосом)');
    if (/отвор/.test(txt)) extras.push('са отвором на предњој плочи');
    if (/могил/.test(txt)) extras.push('под земљаном хумком');
    parts.push(`${ch}${region ? ' ' + region : ''}${extras.length ? ', ' + extras.join(', ') : ''}.`);
  } else if (razred === 'менхири и кругови') {
    const isCircle = /кромлех|кръг|пръстен/.test(txt);
    parts.push(`${isCircle ? 'Мегалитски камени круг (кромлех)' : (podvrsta === 'групни' ? 'Група менхира' : 'Усправни камени блок (менхир)')}${region ? ' ' + region : ''}.`);
  } else if (razred === 'клесане стене и светилишта') {
    parts.push(`Клесани стенски мегалитски објекат${region ? ' ' + region : ''}.`);
  } else if (razred === 'мегалитски бедеми') {
    parts.push(`Мегалитски зид / бедем${region ? ' ' + region : ''}.`);
  }

  // Azimuth
  const azM = (bm?.textSnippet || '').match(/(?:азимут[^0-9]{0,20}|ориентация[^0-9]{0,20})(\d{1,3}(?:[.,]\d+)?)\s*[°º˚]/i);
  if (azM) parts.push(`Измерени азимут осе: ${azM[1].replace(',', '.')}°.`);

  // Condition
  if (/капакът е отхлупен|отхлупен|разрушен|повреден|порушен/.test(txt)) parts.push('Делимично оштећено или са помереном поклопном плочом.');

  if (bm?.code) parts.push(`Каталошка ознака пројекта: ${bm.code}.`);
  return parts.join(' ');
}

function cleanBulgarianTitle(t) {
  return t
    .replace(/\bот\b/gi, 'од')
    .replace(/\bдо\s+село\b/gi, 'код села')
    .replace(/\bдо\s+с\./gi, 'код с.')
    .replace(/\bв\s+село\b/gi, 'у селу')
    .replace(/\bв\s+с\./gi, 'у с.')
    .replace(/\bв\s+местност/gi, 'на локалитету')
    .replace(/Странджа/g, 'Странџа')
    .replace(/светилиштето/g, 'светилишта')
    .replace(/\s+/g, ' ')
    .trim();
}

// Explicit clean Serbian names & factual descriptions for Megalithic Portal entries
const MP_CLEAN = {
  'MP-60461': { naziv: 'Враништ – долмен', opis: 'Долмен (мегалитска гробна комора) у Албанији.' },
  'MP-45991': { naziv: 'Долмен Белеврен 3', opis: 'Долмен у области Странџе, Бугарска.' },
  'MP-14506': { naziv: 'Долмен код Железина', opis: 'Трачки долмен у Источним Родопима, Бугарска.' },
  'MP-36060': { naziv: 'Каста – македонска гробница (Амфипољ)', opis: 'Монументална античка коморна гробница под хумком у северној Грчкој.' },
  'MP-27534': { naziv: 'Кинчова македонска гробница', opis: 'Античка коморна гробница у северној Грчкој.' },
  'MP-18178': { naziv: 'Крисис – македонска гробница', opis: 'Античка коморна гробница у северној Грчкој.' },
  'MP-27533': { naziv: 'Гробница Лисона и Каликла', opis: 'Античка коморна гробница у северној Грчкој.' },
  'MP-29330': { naziv: 'Хумка код Херонеје', opis: 'Античка гробна хумка са комором у средњој Грчкој.' },
  'MP-53135': { naziv: 'Могила на Раке', opis: 'Мегалитска гробна комора (долмен) у Црној Гори.' },
  'MP-24393': { naziv: 'Несебар – гробница', opis: 'Античка гробна комора на подручју Несебра, Бугарска.' },
  'MP-23414': { naziv: 'Орјахово – двојни долмен', opis: 'Комплекс од два долмена под заједничком хумком у Бугарској.' },
  'MP-15452': { naziv: 'Трамунтана – долмен 1 (Црес)', opis: 'Мегалитска конструкција налик долмену у шуми Трамунтана на острву Цресу, Хрватска.' },
  'MP-15483': { naziv: 'Трамунтана – долмен 2 (Црес)', opis: 'Друга мегалитска конструкција у шуми Трамунтана на острву Цресу, Хрватска.' },
  'MP-27535': { naziv: 'Флеуронс – македонска гробница', opis: 'Античка коморна гробница у северној Грчкој.' },
  'MP-28403': { naziv: 'Беглик Таш', opis: 'Трачко мегалитско стенско светилиште на обали Црног мора код Приморског, Бугарска.' },
  'MP-15432': { naziv: 'Бели – петроглиф на зидинама', opis: 'Уклесани концентрични кругови (пречника око 15 цм) у основи стене код бедема Белог на Цресу, Хрватска.' },
  'MP-37978': { naziv: 'Гура Хаити – петроглифи', opis: 'Стенски уклеси (петроглифи) у Румунији.' },
  'MP-16871': { naziv: 'Перперикон – стенско светилиште', opis: 'Праисторијски и трачки клесани стенски комплекс и светилиште у Источним Родопима, Бугарска.' },
  'MP-37976': { naziv: 'Планина Теаск – петроглифи', opis: 'Стенски уклеси на подручју Георгенија, Румунија.' },
  'MP-34387': { naziv: 'Читлук – Греда (илирско стенско светилиште)', opis: 'Праисторијски локалитет са клесаним каменим елементима на брду Греда код Читлука, Босна и Херцеговина.' },
  'MP-37813': { naziv: 'Пећина Киндијеј 2 – стенска уметност', opis: 'Праисторијски стенски прикази у пећини Киндијеј 2, Румунија.' },
  'MP-45353': { naziv: 'Менхир код Фундул Пештерија', opis: 'Усправни камени блок (менхир) у Румунији.' },
  'MP-23856': { naziv: 'Побит камак – менхир', opis: 'Усправни камени блок (менхир) у Бугарској.' },
  'MP-45354': { naziv: 'Менхир Туртудуј', opis: 'Могући усправни камени блок (менхир) у Румунији.' },
  'MP-37856': { naziv: 'Менхир плодности', opis: 'Усправни камени споменик (менхир / стела) у Румунији.' },
};

const DROP_MP_SIDS = new Set(['MP-15353', 'MP-15354', 'MP-15355', 'MP-15356', 'MP-15357']);

function cleanLicense(lic, replacementLabel) {
  const parts = lic.split('|').map(x => x.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (/преформулисати/i.test(p)) {
      if (replacementLabel && !out.includes(replacementLabel)) out.push(replacementLabel);
    } else if (!out.includes(p)) {
      out.push(p);
    }
  }
  return out.join(' | ');
}

// ---------- Process stecci.csv ----------
{
  const lines = fs.readFileSync(STECCI_CSV, 'utf8').split(/\r?\n/).filter(Boolean);
  const out = [lines[0]];
  let rephrased = 0;

  for (let i = 1; i < lines.length; i++) {
    const f = parseCsvLine(lines[i]);
    let [razred, vrsta, podvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca] = f;

    if (/stecakmap\.info.*преформулисати/i.test(licenca)) {
      if (/Постојећа збирка/i.test(licenca)) {
        // Description is already the clean baseline UNESCO factual text!
        licenca = cleanLicense(licenca, 'Чињенични подаци (веза: stecakmap.info)');
      } else {
        let sm = smMap.get(kat) || null;
        if (!sm) {
          for (const u of izvor.split('|').map(x => x.trim())) {
            if (smMap.has(u)) { sm = smMap.get(u); break; }
          }
        }
        if (sm) {
          opis = buildStecakSummary(razred, vrsta, podvrsta, sm);
          licenca = cleanLicense(licenca, 'Чињенични сажетак (извор: stecakmap.info)');
          rephrased++;
        }
      }
    }
    out.push([razred, vrsta, podvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca].map(csvEscape).join(';'));
  }
  fs.writeFileSync(STECCI_CSV, out.join('\r\n') + '\r\n', 'utf8');
  console.log(`stecci.csv: rephrased=${rephrased}, totalRows=${out.length - 1}`);
}

// ---------- Process megaliti.csv ----------
{
  const lines = fs.readFileSync(MEGALITI_CSV, 'utf8').split(/\r?\n/).filter(Boolean);
  const out = [lines[0]];
  let rephrasedBm = 0, rephrasedMp = 0, dropped = 0;

  for (let i = 1; i < lines.length; i++) {
    const f = parseCsvLine(lines[i]);
    let [razred, vrsta, podvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca] = f;

    // Drop pseudoscientific Visoko pyramids
    if (DROP_MP_SIDS.has(kat) || /Пирамид оф|Високо Пирамид/i.test(naziv)) {
      dropped++;
      continue;
    }

    if (/преформулисати/i.test(licenca)) {
      if (/Постојећа збирка/i.test(licenca)) {
        // Baseline description is already clean factual Serbian Cyrillic!
        licenca = cleanLicense(licenca, 'Чињенична допуна извора');
      } else if (/balkanmegaliths/i.test(licenca)) {
        let bm = bmMap.get(kat) || null;
        if (!bm) {
          for (const u of izvor.split('|').map(x => x.trim())) {
            if (bmMap.has(u)) { bm = bmMap.get(u); break; }
          }
        }
        naziv = cleanBulgarianTitle(naziv);
        opis = buildBalkanMegalithSummary(razred, podvrsta, bm);
        licenca = cleanLicense(licenca, 'Чињенични сажетак (извор: balkanmegaliths.bgjourney.com)');
        rephrasedBm++;
      } else if (/Megalithic Portal/i.test(licenca)) {
        if (MP_CLEAN[kat]) {
          naziv = MP_CLEAN[kat].naziv;
          opis = MP_CLEAN[kat].opis;
        } else {
          // Generic clean factual fallback for any remaining MP entry
          opis = `${razred[0].toUpperCase() + razred.slice(1)} – локалитет забележен у бази Megalithic Portal.`;
        }
        licenca = cleanLicense(licenca, 'Чињенични сажетак (извор: Megalithic Portal)');
        rephrasedMp++;
      }
    }
    out.push([razred, vrsta, podvrsta, naziv, opis, lat, lon, vOd, vDo, izvor, kat, licenca].map(csvEscape).join(';'));
  }
  fs.writeFileSync(MEGALITI_CSV, out.join('\r\n') + '\r\n', 'utf8');
  console.log(`megaliti.csv: rephrasedBm=${rephrasedBm}, rephrasedMp=${rephrasedMp}, dropped=${dropped}, totalRows=${out.length - 1}`);
}
