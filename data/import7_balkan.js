/**
 * import7_balkan.js
 * Bezbedan aditivni uvoz tvrdjava iz data/tvrdjave_balkan.geojson u "table_7".
 *
 * - NE brise i NE menja postojecih 444 unosa za Srbiju!
 * - Proverava postojece koordinate u table_7 (radijus 250m) tako da je skripta
 *   100% idempotentna (ponovno pokretanje nece napraviti duplikate).
 * - Podrzava --dry-run za proveru pre stvarnog upisa.
 *
 * Upotreba:
 *   node data/import7_balkan.js --dry-run
 *   node data/import7_balkan.js
 */

const fs = require('fs');
const path = require('path');
const { poolPromise, sql } = require('../db');

function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parsePointFromRow(row) {
    // Pokusaj iz prostorno2: "POINT (lon lat)"
    if (row.prostorno2) {
        const m = String(row.prostorno2).match(/POINT\s*\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s*\)/i);
        if (m) return { lon: parseFloat(m[1]), lat: parseFloat(m[2]) };
    }
    // Pokusaj iz tacke: "[lon,lat]"
    if (row.tacke) {
        try {
            const arr = JSON.parse(row.tacke);
            if (Array.isArray(arr) && arr.length >= 2 && typeof arr[0] === 'number') {
                return { lon: arr[0], lat: arr[1] };
            }
        } catch {}
    }
    return null;
}

async function importData() {
    const dryRun = process.argv.includes('--dry-run');
    const customFile = process.argv.find(a => a.endsWith('.geojson'));
    const geojsonPath = customFile ? path.resolve(customFile) : path.join(__dirname, 'tvrdjave_balkan.geojson');

    if (!fs.existsSync(geojsonPath)) {
        console.error(`Fajl nije pronadjen: ${geojsonPath}`);
        process.exit(1);
    }

    const data = JSON.parse(fs.readFileSync(geojsonPath, 'utf8'));
    const features = data.features || [];
    console.log(`Ucitano ${features.length} tvrdjava iz ${geojsonPath}`);
    if (dryRun) console.log('--- DRY RUN REZIM (nista nece biti upisano u bazu) ---');

    const pool = await poolPromise;

    // 1. Ucitaj postojece tacke iz table_7 radi provere duplikata
    const existingRes = await new sql.Request().query('SELECT id, prostorno2, tacke FROM "table_7"');
    const existingPoints = [];
    for (const row of (existingRes.recordset || [])) {
        const pt = parsePointFromRow(row);
        if (pt) existingPoints.push(pt);
    }
    console.log(`Trenutno u table_7 postoji: ${existingRes.recordset.length} redova (${existingPoints.length} sa koordinatama).`);

    // 2. Filtriraj samo nove tacke (>250m od postojecih u bazi)
    const toInsert = [];
    let skippedExisting = 0;

    for (const feature of features) {
        if (feature.geometry?.type !== 'Point' || !Array.isArray(feature.geometry.coordinates)) continue;
        const [lon, lat] = feature.geometry.coordinates;
        if (existingPoints.some(p => distanceMeters(p.lat, p.lon, lat, lon) < 250)) {
            skippedExisting++;
            continue;
        }
        toInsert.push(feature);
    }

    console.log(`Preskoceno jer vec postoje u table_7 (<250m): ${skippedExisting}`);
    console.log(`Spremno za dodavanje u table_7: ${toInsert.length}`);

    if (dryRun || toInsert.length === 0) {
        console.log(dryRun ? 'Dry-run zavrsen.' : 'Nema novih redova za unos.');
        process.exit(0);
    }

    // 3. Upis u transakciji
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    const nowIso = new Date().toISOString();

    try {
        let inserted = 0;
        for (const feature of toInsert) {
            const props = feature.properties || {};
            const geom = feature.geometry;
            const coords = geom.coordinates;
            const wkt = `POINT (${coords[0]} ${coords[1]})`;

            const prostornoJson = {
                srid: 4326,
                version: 1,
                points: [{ x: coords[0], y: coords[1], z: null, m: null }],
                figures: [{ attribute: 1, pointOffset: 0 }],
                shapes: [{ parentOffset: -1, figureOffset: 0, type: 1 }],
                segments: []
            };

            const request = new sql.Request(transaction);
            request.input('vrsta', sql.NVarChar, (props.vrsta || '0').toString().substring(0, 2));
            request.input('podvrsta', sql.NVarChar, (props.podvrsta || '0').toString().substring(0, 2));
            request.input('razred', sql.NVarChar, (props.razred || '2').toString().substring(0, 2));
            request.input('tp', sql.NVarChar, (props.tp || '1').toString().substring(0, 2));
            request.input('vrijeme0', sql.DateTime2, props.vrijeme0 || null);
            request.input('vrijeme1', sql.DateTime2, props.vrijeme1 || props.vrijeme0 || null);
            request.input('tv', sql.NVarChar, (props.tv || '0').toString().substring(0, 2));
            request.input('opis', sql.NVarChar, (props.opis || '').toString().substring(0, 255));
            request.input('izvor', sql.NVarChar, (props.izvor || null)?.toString().substring(0, 255));
            request.input('dodao', sql.Int, props.dodao || 1);
            request.input('stanje', sql.NVarChar, '1');
            request.input('tacke', sql.NVarChar, JSON.stringify(coords));
            request.input('tacke0', sql.NVarChar, geom.type);
            request.input('dodao_vrijeme', sql.DateTime2, nowIso);
            request.input('prostorno', sql.Text, JSON.stringify(prostornoJson));
            request.input('prostorno2', sql.Text, wkt);

            await request.query(`
                INSERT INTO "table_7"
                (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, stanje, tacke, tacke0)
                VALUES
                (@vrsta, @podvrsta, @razred, @prostorno, @prostorno2, @tp, @vrijeme0, @vrijeme1, @tv, @opis, @izvor, @dodao, @dodao_vrijeme, @stanje, @tacke, @tacke0)
            `);

            inserted++;
            if (inserted % 500 === 0) {
                console.log(`  Uvezeno ${inserted} / ${toInsert.length}...`);
            }
        }

        await transaction.commit();
        console.log(`USPESNO UVEZENO ${inserted} novih tvrdjava u table_7! (Ukupno u tabeli: ${existingRes.recordset.length + inserted})`);
        process.exit(0);
    } catch (err) {
        await transaction.rollback();
        console.error('Greska pri uvozu (rollback izvrsen):', err);
        process.exit(1);
    }
}

importData().catch(err => {
    console.error('Fatalna greska:', err);
    process.exit(1);
});
