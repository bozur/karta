import fs from 'node:fs';

const UA = 'KartaSrbTrojaCollector/1.0 (https://karta.sr)';

const queries = [
  ['sr', 'Троја'], ['sr', 'Тројан'], ['sr', 'Тројани'], ['sr', 'Тројаци'], ['sr', 'Троада'], ['sr', 'Илион'],
  ['bg', 'Троян'], ['mk', 'Тројаци'], ['mk', 'Троја'],
  ['en', 'Troja'], ['en', 'Troia'], ['en', 'Tróia'], ['en', 'Troyes'], ['en', 'Trojan'], ['en', 'Trojani'], ['en', 'Troas'], ['en', 'Ilion'],
  ['hr', 'Trojani'], ['sl', 'Trojane'], ['it', 'Troia'], ['cs', 'Troja'], ['ro', 'Troian'], ['pl', 'Trojan'],
];

const qidSet = new Set();
for (const [lang, term] of queries) {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(term)}&language=${lang}&format=json&limit=25`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    const j = await res.json();
    for (const hit of (j.search || [])) {
      const lbl = hit.label || '';
      const desc = hit.description || '';
      if (/^(Троја|Тројан|Тројани|Тројаци|Троада|Троа|Троян|Илион|Troja|Troia|Tróia|Troyes|Trojan|Trojani|Trojane|Trojaci|Troian|Troas|Ilion|Ilium)/i.test(lbl)) {
        if (!/тројиц|trojic|trinity|film|movie|song|album|asteroid|horse|коњ|вирус|malware|software|person|surname|family name|given name|genus|species|ship|football|club|character|comic|tv series|episode|opera|paint|book|novel|band|music/i.test(lbl + ' ' + desc)) {
          qidSet.add(hit.id);
        }
      }
    }
  } catch {}
}

const allQids = [...qidSet];
console.log(`Candidate QIDs from search: ${allQids.length}`);

// Fetch coordinates + labels in batches of 50 via wbgetentities
const results = [];
for (let i = 0; i < allQids.length; i += 50) {
  const batch = allQids.slice(i, i + 50);
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch.join('|')}&props=labels|descriptions|claims&languages=sr|bs|hr|sh|bg|mk|sl|en&format=json`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  const j = await res.json();
  for (const [qid, ent] of Object.entries(j.entities || {})) {
    const p625 = ent.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
    if (!p625) continue;
    const lat = p625.latitude, lon = p625.longitude;
    // Europe + Mediterranean + Anatolia bbox
    if (lat < 34 || lat > 56 || lon < -10 || lon > 35) continue;
    const lbl = ent.labels?.sr?.value || ent.labels?.bs?.value || ent.labels?.hr?.value || ent.labels?.sh?.value || ent.labels?.bg?.value || ent.labels?.mk?.value || ent.labels?.sl?.value || ent.labels?.en?.value || '';
    const desc = ent.descriptions?.sr?.value || ent.descriptions?.bs?.value || ent.descriptions?.hr?.value || ent.descriptions?.en?.value || '';
    // Keep only geographic places/settlements/ruins/hills/regions (exclude streets, stations, hotels, bridges, zoos, castles-of-Prague if duplicate)
    if (/hotel|street|station|metro|tram|bus|airport|school|stadium|bridge|company|restaurant|zoo|castle|palace|chateau|church|monastery|црква|манастир|улица|станица|мост|школа|болница|парк|хотел|ресторан|фирма|театар|библиотека/i.test(lbl + ' ' + desc)) continue;
    if (!/village|town|city|settlement|municipality|commune|hamlet|place|hill|mountain|peak|pass|island|peninsula|region|river|ruin|archaeological|fort|district|quarter|locality|насеље|село|град|општина|брдо|планина|превој|острво|полуострво|област|река|тврђава|налазиште|локалитет|место|мјесто|четврт/i.test(desc)) continue;
    results.push({
      qid,
      label: lbl,
      desc,
      lat: +lat.toFixed(5),
      lon: +lon.toFixed(5),
      url: `https://www.wikidata.org/wiki/${qid}`,
    });
  }
}

fs.writeFileSync('c:/karta/scraper/megaliti/troja_toponyms_raw.json', JSON.stringify(results, null, 2), 'utf8');
console.log(`Filtered geographic Troy-related toponyms in Europe/Med: ${results.length}`);
for (const r of results) {
  console.log(`${r.qid} | ${r.label} | ${r.lat}, ${r.lon} | ${r.desc}`);
}
