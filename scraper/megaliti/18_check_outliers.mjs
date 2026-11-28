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

// Check stecci.csv for any suspicious coordinates (west of 16.0 or south of 42.3 or north of 45.6 or east of 21.0)
const sLines = fs.readFileSync('c:/karta/scraper/stecci.csv', 'utf8').split(/\r?\n/).slice(1).filter(Boolean);
console.log('=== Suspicious Stecci ===');
for (const l of sLines) {
  const f = parseCsvLine(l);
  const lat = parseFloat(f[5]), lon = parseFloat(f[6]);
  // Adriatic sea rough box: lon < 16.2 && lat < 44.1, or lon < 15.2
  if (lon < 16.2 && lat < 44.2 || lon < 15.0 || lat < 42.2 || lat > 45.8 || lon > 21.0) {
    console.log(f[3], lat, lon, f[10], f[9]);
  }
}

// Check megaliti.csv for Adriatic sea or Black sea outliers
const mLines = fs.readFileSync('c:/karta/scraper/megaliti.csv', 'utf8').split(/\r?\n/).slice(1).filter(Boolean);
console.log('=== Suspicious Megaliti (sea / extreme) ===');
for (const l of mLines) {
  const f = parseCsvLine(l);
  const lat = parseFloat(f[5]), lon = parseFloat(f[6]);
  const inAdriatic = (lon < 15.5 && lat < 44.3) || (lon < 17.5 && lat < 42.4) || (lon < 19.0 && lat < 41.5);
  const inBlackSea = (lon > 28.0 && lat > 42.3 && lat < 43.3) || (lon > 28.7 && lat > 41.4 && lat < 44.0);
  if (inAdriatic || inBlackSea) {
    console.log(f[3], lat, lon, f[10], f[9]);
  }
}
