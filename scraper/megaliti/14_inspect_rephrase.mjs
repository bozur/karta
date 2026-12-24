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

for (const file of ['c:/karta/scraper/stecci.csv', 'c:/karta/scraper/megaliti.csv']) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).slice(1);
  const byLic = {};
  const samples = [];
  let totalNeed = 0;
  for (const l of lines) {
    const f = parse(l);
    const lic = f[11];
    if (/преформулисати/i.test(lic)) {
      totalNeed++;
      byLic[lic] = (byLic[lic] || 0) + 1;
      if (samples.length < 5) samples.push({ naziv: f[3], opis: f[4].slice(0, 260), lic });
    }
  }
  console.log(`=== ${file} (totalNeed=${totalNeed}) ===`);
  console.log('Counts:', byLic);
  console.log('Samples:', JSON.stringify(samples, null, 2));
}
