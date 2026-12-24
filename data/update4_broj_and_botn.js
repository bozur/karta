/**
 * 1. Fixes Botn (ID 75) coordinates to land (Botn Yugoslav War Cemetery, Saltdal, Norway: 67.0929, 15.4702).
 * 2. Populates `broj` (upper estimate of inmates / горња процена заточених) for all rows in table_4.
 *
 * Usage: node data/update4_broj_and_botn.js
 */
require('dotenv').config();
const { poolPromise, pool } = require('../db');

// Explicit upper estimates for camps whose descriptions use ranges/qualitative phrases
const EXPLICIT_UPPER_ESTIMATES = [
    // Existing 15 rows
    [/^Јасеновац — Циглана/i, 500000],
    [/^Јасеновац — Крапје/i, 4000],
    [/^Јасеновац — Брочице/i, 4000],
    [/^Јасеновац — Кожара/i, 200],
    [/^Стара Градишка \(логор 5/i, 75000],
    [/^Бејсфјорд/i, 900],
    [/^Даница — Копривница/i, 5600],
    [/^Загребачки збор/i, 5000],
    [/^Завртница — Загреб/i, 1000],
    [/^Лобор/i, 2000],
    [/^Јастребарско/i, 3336],
    [/^Крушчица/i, 3000],
    [/^Керестинец — 1941/i, 111],
    [/^Керестинец — 1991/i, 150],
    [/^Дретељ/i, 211],

    // Qualitative / special new rows
    [/^Доња Градина/i, 300000],
    [/^Госпић — казнионица/i, 30000],
    [/^Млака — женски/i, 10000],
    [/^Јабланац — радни/i, 5000],
    [/^Уштица — логор/i, 20000],
    [/^Церовљани/i, 5000],
    [/^Винковци — сабирни/i, 10000],
    [/^Сремска Митровица — усташки/i, 8000],
    [/^Бањалука — Црна кућа/i, 3000],
    [/^Бјеловар — исељенички/i, 4000],
    [/^Туроњ/i, 5000],
    [/^Цеглед/i, 10000],
    [/^Нађкањижа/i, 5000],
    [/^Марибор — тврђава/i, 4000],
    [/^Петроварадин — тврђава/i, 5000],
    [/^Кечкемет/i, 8000],
    [/^Стара Загора/i, 5000],
    [/^Шумен/i, 4000],
    [/^Карлово/i, 3000],
    [/^Горна Џумаја/i, 5000],
    [/^Пирот — бугарски/i, 5000],
    [/^Бегеч/i, 3000],
    [/^Нови Сад — Соколски/i, 5000],
    [/^Нирнберг — Oflag/i, 5000],
    [/^Свети Гргур/i, 4000],
    [/^Сремска Митровица — КП дом/i, 8000],
    [/^Забела/i, 6000],
    [/^Ниш — КП дом/i, 5000],
    [/^Стара Градишка — послератни/i, 5000],
    [/^Хелиодром/i, 1000],
    [/^Габела/i, 1000],
    [/^Сребреница — бивши затвор/i, 80],
    [/^Јабланица код Ђаковице/i, 60],
    [/^Ликовац код Србице/i, 80],
    [/^Глођане код Дечана/i, 60],
    [/^Клечка код Липљана/i, 30],
    [/^Бурељ — Рипе/i, 50]
];

function extractUpperInmates(opis) {
    const text = String(opis || '');
    for (const [re, val] of EXPLICIT_UPPER_ESTIMATES) {
        if (re.test(text)) return val;
    }

    // Extract first parenthetical segment; search full parenthetical so "(логор ХВО; око 400...)" works
    const paren = text.match(/\(([^)]+)\)/);
    const seg = paren ? paren[1] : text;

    // Look for range "X–Y" or "X-Y" first (take upper bound Y!), skipping year ranges like 1941–1945
    const rangeMatches = [...seg.matchAll(/(\d{1,3}(?:\.\d{3})*)\s*[–-]\s*(\d{1,3}(?:\.\d{3})*)/g)];
    for (const m of rangeMatches) {
        const a = parseInt(m[1].replace(/\./g, ''), 10);
        const b = parseInt(m[2].replace(/\./g, ''), 10);
        if (a >= 1900 && a <= 2005 && b >= 1900 && b <= 2005 && !m[1].includes('.') && !m[2].includes('.')) continue;
        return b;
    }

    // Look for single number (ignoring years like 1941..2000 and percentages like 90%)
    const numMatches = [...seg.matchAll(/(\d{1,3}(?:\.\d{3})+|\b\d{2,5}\b)(?!\s*%)/g)];
    for (const m of numMatches) {
        const val = parseInt(m[1].replace(/\./g, ''), 10);
        if (val >= 1900 && val <= 2005 && !m[1].includes('.')) continue; // skip years
        if (val > 1) return val;
    }

    return 100;
}

async function main() {
    await poolPromise;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Fix Botn coordinates (land at Botn Yugoslav War Cemetery, Saltdal, Norway)
        const botnLng = 15.4702;
        const botnLat = 67.0929;
        const botnRes = await client.query(
            `UPDATE table_4
             SET tacke = $1,
                 min_lat = $2,
                 max_lat = $2,
                 min_lng = $3,
                 max_lng = $3
             WHERE opis ILIKE 'Ботн — Норвешка%'
             RETURNING id, opis`,
            [JSON.stringify([botnLng, botnLat]), botnLat, botnLng]
        );
        console.log('✓ Fixed Botn coordinates:', botnRes.rows);

        // 2. Populate `broj` for all rows in table_4 that don't already have an explicit broj > 1
        const rowsRes = await client.query('SELECT id, opis, tacke0, broj FROM table_4 WHERE broj IS NULL OR broj <= 1 ORDER BY id');
        const updates = [];
        for (const r of rowsRes.rows) {
            const upper = extractUpperInmates(r.opis);
            await client.query('UPDATE table_4 SET broj = $1 WHERE id = $2', [upper, r.id]);
            updates.push({ id: r.id, broj: upper, geom: r.tacke0, opis: r.opis.slice(0, 60) });
        }

        await client.query('COMMIT');

        updates.sort((a, b) => b.broj - a.broj);
        console.log(`✓ Updated broj for all ${updates.length} rows in table_4.`);
        console.log('\nTop 10 largest camps (by broj):');
        updates.slice(0, 10).forEach(u => console.log(`  id=${u.id} [${u.geom}] broj=${u.broj.toLocaleString('en-US')} | ${u.opis}`));
        console.log('\nSmallest 10 camps (by broj):');
        updates.slice(-10).forEach(u => console.log(`  id=${u.id} [${u.geom}] broj=${u.broj.toLocaleString('en-US')} | ${u.opis}`));
    } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        console.error('Error:', err);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
}

main();
