import fs from 'node:fs';

const API = 'https://sr.wikipedia.org/w/api.php';
const UA = 'KartaIstorijeBot/1.0 (https://github.com/bozur/karta)';

async function apiGet(params) {
  const url = new URL(API);
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchCategoryRecursive(rootCat, maxDepth = 2) {
  const visitedCats = new Set();
  const pageIds = new Set();
  const queue = [{ cat: rootCat, depth: 0 }];

  while (queue.length > 0) {
    const { cat, depth } = queue.shift();
    if (visitedCats.has(cat)) continue;
    visitedCats.add(cat);

    let cmcontinue = undefined;
    do {
      const params = {
        action: 'query',
        list: 'categorymembers',
        cmtitle: cat,
        cmlimit: '500',
        cmtype: depth < maxDepth ? 'page|subcat' : 'page',
      };
      if (cmcontinue) params.cmcontinue = cmcontinue;
      const data = await apiGet(params);
      const members = data.query?.categorymembers || [];
      for (const m of members) {
        if (m.ns === 14 && depth < maxDepth) {
          queue.push({ cat: m.title, depth: depth + 1 });
        } else if (m.ns === 0) {
          pageIds.add(m.pageid);
        }
      }
      cmcontinue = data.continue?.cmcontinue;
    } while (cmcontinue);
  }
  return [...pageIds];
}

async function searchTitlePageIds(srsearch, limit = 500) {
  const pageIds = new Set();
  let sroffset = 0;
  while (sroffset < limit) {
    const data = await apiGet({
      action: 'query',
      list: 'search',
      srsearch,
      srnamespace: '0',
      srlimit: '50',
      sroffset: String(sroffset),
    });
    const hits = data.query?.search || [];
    for (const h of hits) pageIds.add(h.pageid);
    if (!data.continue?.sroffset || hits.length === 0) break;
    sroffset = data.continue.sroffset;
  }
  return [...pageIds];
}

async function hydratePages(pageIds) {
  const results = [];
  for (let i = 0; i < pageIds.length; i += 50) {
    const batch = pageIds.slice(i, i + 50);
    const data = await apiGet({
      action: 'query',
      pageids: batch.join('|'),
      prop: 'coordinates|categories|info',
      inprop: 'url',
      cllimit: '20',
      colimit: '50',
    });
    const pages = Object.values(data.query?.pages || {});
    for (const p of pages) {
      if (!p.coordinates || p.coordinates.length === 0) continue;
      const c = p.coordinates[0];
      if (typeof c.lat !== 'number' || typeof c.lon !== 'number') continue;
      // Sanity check Balkan bounding box (roughly lat 39..47, lon 13..24)
      if (c.lat < 39 || c.lat > 47.5 || c.lon < 13 || c.lon > 24.5) continue;
      results.push({
        pageid: p.pageid,
        title: p.title,
        url: p.fullurl || `https://sr.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
        lat: Number(c.lat.toFixed(5)),
        lon: Number(c.lon.toFixed(5)),
        categories: (p.categories || []).map(x => x.title.replace(/^Категорија:/, '')),
      });
    }
  }
  return results;
}

async function main() {
  console.log('Fetching Записи from sr.wikipedia...');
  const zapisiCatIds = await fetchCategoryRecursive('Категорија:Записи у Србији', 2);
  const zapisiSearchIds = await searchTitlePageIds('intitle:Запис', 500);
  const allZapisiIds = [...new Set([...zapisiCatIds, ...zapisiSearchIds])];
  console.log(`Found ${allZapisiIds.length} candidate Запис pages`);

  console.log('Fetching Црквишта from sr.wikipedia...');
  const crkvistaIds = await searchTitlePageIds('intitle:Црквиште OR intitle:Манастириште', 250);
  console.log(`Found ${crkvistaIds.length} candidate Црквиште pages`);

  console.log('Fetching Оброчни крстови from sr.wikipedia...');
  const obrocniIds = await searchTitlePageIds('intitle:"Оброчни крст" OR intitle:"Заветни крст"', 200);
  console.log(`Found ${obrocniIds.length} candidate Оброчни крст pages`);

  const zapisi = await hydratePages(allZapisiIds);
  const crkvista = await hydratePages(crkvistaIds);
  const obrocni = await hydratePages(obrocniIds);

  // Filter zapisi strictly to tree-zapisi (title starts with "Запис " or category contains "Записи")
  const cleanZapisi = zapisi.filter(p =>
    /^Запис\s/i.test(p.title) || p.categories.some(c => /Записи/i.test(c))
  );
  const cleanCrkvista = crkvista.filter(p => /Црквишт|Манастиришт/i.test(p.title));
  const cleanObrocni = obrocni.filter(p => /Оброчни|Заветни/i.test(p.title));

  fs.mkdirSync('c:/karta/scraper/megaliti/raw', { recursive: true });
  const out = {
    fetchedAt: new Date().toISOString(),
    zapisi: cleanZapisi,
    crkvista: cleanCrkvista,
    obrocni: cleanObrocni,
  };
  fs.writeFileSync('c:/karta/scraper/megaliti/raw/wiki_sveta_mesta.json', JSON.stringify(out, null, 2), 'utf8');
  console.log(`Saved raw/wiki_sveta_mesta.json -> zapisi: ${cleanZapisi.length}, crkvista: ${cleanCrkvista.length}, obrocni: ${cleanObrocni.length}`);
}

main().catch(err => { console.error(err); process.exit(1); });
