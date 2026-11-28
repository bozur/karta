import fs from 'node:fs';

function parseCsvLine(line) {
  const f = []; let c = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
    else { if (ch === '"') q = true; else if (ch === ';') { f.push(c); c = ''; } else c += ch; }
  }
  f.push(c); return f;
}

const engRe = /(?:^|\s)(?:ин|оф|тхе|виллаге|цеметери|томб|неар|анд|он|ат|хилл|некрополис|медиевал|граве|цомплекс|арцхаеологицал|сите|буриал)(?:\s|$|\.)/i;

for (const file of ['c:/karta/scraper/stecci.csv', 'c:/karta/scraper/megaliti.csv']) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).slice(1);
  const hits = [];
  for (const l of lines) {
    const f = parseCsvLine(l);
    if (engRe.test(f[3] + ' ' + f[4])) hits.push({ naziv: f[3], opis: f[4].slice(0, 90), kat: f[10] });
  }
  console.log(`=== ${file}: ${hits.length} hits ===`);
  console.log(hits.slice(0, 10));
}
