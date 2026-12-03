const fs = require('fs');
const path = require('path');
const { poolPromise, sql } = require('../db');

function parseCsvLine(line) {
    const f = []; let c = '', q = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (q) { if (ch === '"' && line[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
        else { if (ch === '"') q = true; else if (ch === ';') { f.push(c); c = ''; } else c += ch; }
    }
    f.push(c); return f;
}

function smartTrim(text, maxLen) {
    const s = (text || '').replace(/\s+/g, ' ').trim();
    if (s.length <= maxLen) return s;
    const cut = s.slice(0, maxLen - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '') + '…';
}

function pickBestUrl(izvorField) {
    const urls = (izvorField || '').split('|').map(u => u.trim()).filter(Boolean);
    if (!urls.length) return '';
    // Prioritize direct monument pages over generic maps
    const score = u => {
        if (/stecakmap\.info\/nekropola\//i.test(u)) return 1;
        if (/registar\.kulturnadobra\.hr/i.test(u)) return 2;
        if (/whc\.unesco\.org/i.test(u)) return 3;
        if (/wikipedia\.org/i.test(u)) return 4;
        if (/wikidata\.org/i.test(u)) return 5;
        if (/openstreetmap\.org/i.test(u)) return 6;
        if (/nekropola\.ba/i.test(u)) return 7;
        return 8;
    };
    urls.sort((a, b) => score(a) - score(b));
    // Return best single URL (or two if both fit within 255 chars)
    let best = urls[0];
    if (urls.length > 1 && (best.length + 3 + urls[1].length) <= 255) {
        best = `${best} | ${urls[1]}`;
    }
    return best.slice(0, 255);
}

const RAZRED_MAP = { 'гробље': '0', 'појединачни': '1' };
const VRSTA_MAP = { 'са натписом': '0', 'украшени': '1', 'неукрашени': '2', 'није одређено': '3' };
const PODVRSTA_MAP = { 'очувано': '0', 'оштећено': '1', 'у траговима': '2', 'није одређено': '3' };

async function importStecci() {
    try {
        await poolPromise;

        // Look up user 'hajduk' (or 'хајдук')
        const uRes = await new sql.Request().query(
            "SELECT id, korisnik FROM korisnik WHERE LOWER(korisnik) IN ('hajduk', 'хајдук') ORDER BY id LIMIT 1"
        );
        let hajdukId = 1;
        if (uRes.recordset.length > 0) {
            hajdukId = uRes.recordset[0].id;
            console.log(`Using user "${uRes.recordset[0].korisnik}" (id=${hajdukId})`);
        } else {
            const allU = await new sql.Request().query("SELECT id, korisnik FROM korisnik ORDER BY id LIMIT 10");
            console.log('User "hajduk" not found; available users:', allU.recordset);
            console.log(`Falling back to dodao=${hajdukId}`);
        }

        const csvPath = path.join(__dirname, '..', 'scraper', 'stecci.csv');
        const lines = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).filter(Boolean);
        console.log(`Importing ${lines.length - 1} records into "table_8"...`);

        const nowIso = new Date().toISOString();
        let inserted = 0;

        for (let i = 1; i < lines.length; i++) {
            const [razredStr, vrstaStr, podvrstaStr, naziv, opis, latStr, lonStr, , , izvorStr] = parseCsvLine(lines[i]);
            const lat = parseFloat(latStr);
            const lon = parseFloat(lonStr);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

            const razred = RAZRED_MAP[razredStr] ?? '0';
            const vrsta = VRSTA_MAP[vrstaStr] ?? '3';
            const podvrsta = PODVRSTA_MAP[podvrstaStr] ?? '3';

            const fullOpis = opis && opis.toLowerCase().startsWith(naziv.toLowerCase())
                ? opis
                : (opis ? `${naziv}. ${opis}` : naziv);
            const opisTrimmed = smartTrim(fullOpis, 255);
            const izvorBest = pickBestUrl(izvorStr);

            const coords = [lon, lat];
            const wkt = `POINT (${lon} ${lat})`;
            const prostornoJson = {
                srid: 4326,
                version: 1,
                points: [{ x: lon, y: lat, z: null, m: null }],
                figures: [{ attribute: 1, pointOffset: 0 }],
                shapes: [{ parentOffset: -1, figureOffset: 0, type: 1 }],
                segments: []
            };

            const request = new sql.Request();
            request.input('vrsta', sql.NVarChar, vrsta);
            request.input('podvrsta', sql.NVarChar, podvrsta);
            request.input('razred', sql.NVarChar, razred);
            request.input('prostorno', sql.Text, JSON.stringify(prostornoJson));
            request.input('prostorno2', sql.Text, wkt);
            request.input('tp', sql.NVarChar, '1');
            request.input('vrijeme0', sql.DateTime2, null);
            request.input('vrijeme1', sql.DateTime2, null);
            request.input('tv', sql.NVarChar, '0');
            request.input('opis', sql.NVarChar, opisTrimmed);
            request.input('izvor', sql.NVarChar, izvorBest || null);
            request.input('dodao', sql.Int, hajdukId);
            request.input('dodao_vrijeme', sql.DateTime2, nowIso);
            request.input('odobrio', sql.Int, hajdukId);
            request.input('odobrio_vrijeme', sql.DateTime2, nowIso);
            request.input('stanje', sql.NVarChar, '1');
            request.input('tacke', sql.NVarChar, JSON.stringify(coords));
            request.input('tacke0', sql.NVarChar, 'Point');

            await request.query(`
                INSERT INTO "table_8"
                (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme, stanje, tacke, tacke0)
                VALUES
                (@vrsta, @podvrsta, @razred, @prostorno, @prostorno2, @tp, @vrijeme0, @vrijeme1, @tv, @opis, @izvor, @dodao, @dodao_vrijeme, @odobrio, @odobrio_vrijeme, @stanje, @tacke, @tacke0)
            `);
            inserted++;
        }

        console.log(`table_8 import completed: ${inserted} rows inserted (dodao=${hajdukId}).`);
        process.exit(0);
    } catch (err) {
        console.error('Error importing table_8:', err);
        process.exit(1);
    }
}

importStecci();
