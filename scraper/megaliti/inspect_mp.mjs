import fs from 'node:fs';
const html = fs.readFileSync('c:/karta/scraper/megaliti/probe2/megalithic_countries.html', 'utf8');
const opts = [...html.matchAll(/<option[^>]*value="([^"]+)"[^>]*>([^<]+)<\/option>/gi)]
  .filter(m => /Romania|Hungary|Bulgaria|Greece|Serbia|Croatia|Bosnia|Montenegro|Albania|Macedonia|Slovenia|Turkey/i.test(m[2]));
console.log('Options:', opts.map(m => `${m[1]} => ${m[2].trim()}`));
const forms = [...html.matchAll(/<form[^>]*action="([^"]+)"[^>]*>/gi)].map(m => m[1]);
console.log('Forms:', forms);
