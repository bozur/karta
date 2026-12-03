const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KartaSrbResearch/1.0';

// 1. Check nekropola.ba details with X-Requested-With
const r1 = await fetch('https://www.nekropola.ba/bs/map/necropolis/24/details', {
  headers: { 'User-Agent': UA, 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'text/html, */*; q=0.01' },
});
console.log('nekropola XHR status:', r1.status);
if (r1.ok) console.log('nekropola body:', (await r1.text()).slice(0, 800));

// 2. Check one balkanmegaliths page full text around GPS/координат/°
const r2 = await fetch('https://www.balkanmegaliths.bgjourney.com/Bulgaria/Menhiri/Petokladenci/Petokladenci.html', { headers: { 'User-Agent': UA } });
const buf = Buffer.from(await r2.arrayBuffer());
const html = /windows-1251/i.test(buf.toString('latin1')) ? new TextDecoder('windows-1251').decode(buf) : buf.toString('utf8');
const text = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
console.log('\n--- BM Petokladenci full text (after menu) ---');
console.log(text.slice(350, 2200));

const r3 = await fetch('https://www.balkanmegaliths.bgjourney.com/Bulgaria/Dolmeni/Dstr-002BG/Dstr-002BG.html', { headers: { 'User-Agent': UA } });
const buf3 = Buffer.from(await r3.arrayBuffer());
const html3 = /windows-1251/i.test(buf3.toString('latin1')) ? new TextDecoder('windows-1251').decode(buf3) : buf3.toString('utf8');
const text3 = html3.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
console.log('\n--- BM Dstr-002BG full text (after menu) ---');
console.log(text3.slice(350, 2200));
