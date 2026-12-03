import fs from 'node:fs';

// 1. nekropola_map.html
const n = fs.readFileSync('c:/karta/scraper/megaliti/probe2/nekropola_map.html', 'utf8');
const idx1 = n.indexOf('function initMap');
console.log('=== nekropola_map around initMap ===');
console.log(n.slice(idx1 >= 0 ? idx1 : n.indexOf('initMap'), (idx1 >= 0 ? idx1 : n.indexOf('initMap')) + 1800));

// 2. stecakmap_karta.html
const s = fs.readFileSync('c:/karta/scraper/megaliti/probe2/stecakmap_karta.html', 'utf8');
const idx2 = s.indexOf('data-bricks-map');
console.log('\n=== stecakmap_karta around data-bricks-map ===');
console.log(idx2 >= 0 ? s.slice(idx2, idx2 + 1200) : 'not found');
if (idx2 < 0) {
  const i = s.indexOf('43.');
  console.log('first 43. at', i, s.slice(Math.max(0, i - 200), i + 800));
}

// 3. stecci_stone_sites.html
const st = fs.readFileSync('c:/karta/scraper/megaliti/probe2/stecci_stone_sites.html', 'utf8');
console.log('\n=== stecci_stone_sites links ===');
const links = [...st.matchAll(/href="(https:\/\/www\.stecci-stone\.eu\/[^"]+)"/g)].map(m => m[1]);
console.log([...new Set(links)].filter(u => !u.includes('/wp-content/') && !u.includes('/wp-json/')));
