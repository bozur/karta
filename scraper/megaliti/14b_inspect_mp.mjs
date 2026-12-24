import fs from 'node:fs';

function parse(line) {
  const f = []; let c = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
    else { if (ch === '"') q = true; else if (ch === ';') { f.push(c); c = ''; } else c += ch; }
  }
  f.push(c); return f;
}

const lines = fs.readFileSync('c:/karta/scraper/megaliti.csv', 'utf8').split(/\r?\n/).filter(Boolean).slice(1);
const mpRows = [];
for (const l of lines) {
  const f = parse(l);
  if (/Megalithic Portal/i.test(f[11]) && !/Постојећа збирка/i.test(f[11])) {
    mpRows.push({ razred: f[0], naziv: f[3], opis: f[4].slice(0, 140), kat: f[10] });
  }
}
console.log('MP-only rows in megaliti.csv:', mpRows.length);
console.log(JSON.stringify(mpRows, null, 2));
