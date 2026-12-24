/**
 * Imports new camps from data/logori_za_srbe.geojson into table_4 ("логори за Србе")
 * and enriches/fixes the existing 15 records (descriptions with inmate/death counts,
 * Jastrebarsko date typo fix, and Polygon upgrades where verified OSM polygons exist).
 *
 * Usage:
 *   node data/import4_logori.js [--dry-run]
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { poolPromise, pool, computeBboxFromCoords } = require('../db');

const EXISTING_UPDATES = [
    {
        id: 2,
        opis: 'Јасеновац — Циглана (логор 3; централни логор за истребљење — укупно преко 700.000 жртава само по материјалним остацима у заједничким гробницама, не рачунајући пећи и оне које је однела Сава)',
        broj: 700000,
        izvor: 'Налаз Државне комисије антрополога СФРЈ (1964), проф. др Србољуб Живановић — истраживања масовних гробница у Јасеновцу и Доњој Градини; https://sr.wikipedia.org/wiki/Србољуб_Живановић'
    },
    {
        id: 4,
        opis: 'Јасеновац — Крапје (логор 1; око 4.000 заточених Срба и Јевреја, већина убијена до новембра 1941)',
        vrijeme1: '1941-11-15 23:59:59+00'
    },
    {
        id: 5,
        opis: 'Јасеновац — Брочице (логор 2; око 4.000 заточених Срба и Јевреја, већина убијена до новембра 1941)',
        vrijeme1: '1941-11-15 23:59:59+00'
    },
    {
        id: 6,
        opis: 'Јасеновац — Кожара (логор 4; радни логор за око 150–200 занатлија Срба и Јевреја, пробој 22. априла 1945)'
    },
    {
        id: 7,
        opis: 'Стара Градишка (логор 5; преко 50.000–75.000 заточених, већином србских жена и деце са Козаре; преко 12.790 поименично страдалих)',
        polygonKey: 'stara_gradiska'
    },
    {
        id: 8,
        opis: 'Бејсфјорд / Beisfjord — Норвешка (око 900 заточених Југословена, већином Срба; 748 убијених и умрлих)'
    },
    {
        id: 10,
        opis: 'Даница — Копривница (око 5.600 заточеника, већином Срба; преко 3.300 убијено у Јадовну и Јасеновцу)'
    },
    {
        id: 11,
        opis: 'Загребачки збор (сабирни логор; неколико хиљада заточених Срба и Јевреја пре депортације у Даницу и Госпић)'
    },
    {
        id: 13,
        opis: 'Завртница — Загреб (сабирни логор; више стотина заточених Срба и Јевреја у септембру 1941)'
    },
    {
        id: 15,
        opis: 'Лобор / Лоборград (око 2.000 заточених жена и деце, већином Српкиња и Јеврејки; око 200 умрлих у логору)'
    },
    {
        id: 17,
        opis: 'Јастребарско — дечји логор (око 3.336 заточене србске деце са Козаре, преко 449–768 умрлих)',
        vrijeme1: '1942-08-26 23:59:59+00',
        polygonKey: 'jastrebarsko'
    },
    {
        id: 18,
        opis: 'Крушчица код Витеза (око 3.000 заточених Срба и Јевреја, углавном жена и деце; десетине убијених, остали пребачени у Лобор и Јасеновац)'
    },
    {
        id: 19,
        opis: 'Керестинец — 1941 (око 111 политичких затвореника, Срба и комуниста; око 90 стрељаних након покушаја бекства)',
        polygonKey: 'kerestinec'
    },
    {
        id: 20,
        opis: 'Керестинец — 1991 (хрватски војни логор; преко 100 заточених србских цивила и заробљеника, масовна мучења)',
        polygonKey: 'kerestinec'
    },
    {
        id: 22,
        opis: 'Дретељ код Чапљине (логор ХОС/ХВО; око 211 заточених србских цивила 1992, више убијених и мучених)'
    }
];

function closeRing(ring) {
    if (!Array.isArray(ring) || ring.length < 3) return ring;
    const f = ring[0], l = ring[ring.length - 1];
    if (f[0] !== l[0] || f[1] !== l[1]) return ring.concat([[f[0], f[1]]]);
    return ring;
}

function normalizeTimestamp(raw, isEnd) {
    if (!raw) return null;
    const str = String(raw).trim();
    const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) throw new Error(`Неисправан датум: "${raw}"`);
    return isEnd ? `${m[1]}-${m[2]}-${m[3]} 23:59:59+00` : `${m[1]}-${m[2]}-${m[3]} 00:00:00+00`;
}

function resolveOptionIndex(mapByName, rawVal, fieldName) {
    const s = String(rawVal || '').trim().toLowerCase();
    const idx = mapByName.get(s);
    if (idx === undefined) {
        throw new Error(`Непозната опција за "${fieldName}": "${rawVal}"`);
    }
    return String(idx);
}

async function main() {
    const dryRun = process.argv.includes('--dry-run');
    const geojsonPath = path.join(__dirname, 'logori_za_srbe.geojson');
    const polygonsPath = path.join(__dirname, 'logori_poligoni.json');

    const geojson = JSON.parse(fs.readFileSync(geojsonPath, 'utf8'));
    const features = Array.isArray(geojson.features) ? geojson.features : [];
    const polygons = fs.existsSync(polygonsPath) ? JSON.parse(fs.readFileSync(polygonsPath, 'utf8')) : {};

    await poolPromise;
    const client = await pool.connect();

    try {
        const optRes = await client.query(
            `SELECT tip, redosled, vrednost FROM teme_opcije WHERE tema_id = 4 ORDER BY tip, redosled`
        );
        const maps = { razred: new Map(), vrsta: new Map(), podvrsta: new Map() };
        optRes.rows.forEach(r => {
            if (maps[r.tip]) maps[r.tip].set(String(r.vrednost).trim().toLowerCase(), r.redosled);
        });

        const uRes = await client.query(
            "SELECT id FROM korisnik WHERE LOWER(korisnik) IN ('hajduk', 'хајдук') ORDER BY id LIMIT 1"
        );
        const userId = uRes.rows.length > 0 ? uRes.rows[0].id : 1;

        const existingRes = await client.query('SELECT id, opis, tacke0 FROM table_4');
        const existingById = new Map(existingRes.rows.map(r => [r.id, r]));
        const existingOpisSet = new Set(existingRes.rows.map(r => String(r.opis || '').trim().toLowerCase()));

        if (!dryRun) await client.query('BEGIN');

        let updatedCount = 0;
        let upgradedPolygons = 0;

        for (const upd of EXISTING_UPDATES) {
            if (!existingById.has(upd.id)) continue;
            if (upd.opis.length > 255) {
                throw new Error(`Update opis for id=${upd.id} exceeds 255 chars (${upd.opis.length})`);
            }

            const polyEntry = upd.polygonKey ? polygons[upd.polygonKey] : null;
            const hasPoly = Boolean(polyEntry && Array.isArray(polyEntry.coordinates) && polyEntry.coordinates[0] && polyEntry.coordinates[0].length >= 4);

            if (dryRun) {
                console.log(`  [DRY UPDATE] id=${upd.id}: ${upd.opis.slice(0, 75)}...${upd.vrijeme1 ? ' [fix date]' : ''}${hasPoly ? ' [-> Polygon]' : ''}`);
                updatedCount++;
                if (hasPoly) upgradedPolygons++;
                continue;
            }

            if (hasPoly) {
                const coords = polyEntry.coordinates.map(closeRing);
                const bbox = computeBboxFromCoords(coords);
                await client.query(
                    `UPDATE table_4
                     SET opis = $1,
                         vrijeme1 = COALESCE($2::timestamptz, vrijeme1),
                         tacke = $3,
                         tacke0 = 'Polygon',
                         tp = '1',
                         min_lat = $4,
                         max_lat = $5,
                         min_lng = $6,
                         max_lng = $7,
                         izmjenio = $8,
                         izmjenio_vrijeme = NOW()
                     WHERE id = $9`,
                    [
                        upd.opis,
                        upd.vrijeme1 || null,
                        JSON.stringify(coords),
                        bbox.min_lat,
                        bbox.max_lat,
                        bbox.min_lng,
                        bbox.max_lng,
                        userId,
                        upd.id
                    ]
                );
                upgradedPolygons++;
            } else {
                await client.query(
                    `UPDATE table_4
                     SET opis = $1,
                         vrijeme1 = COALESCE($2::timestamptz, vrijeme1),
                         izvor = COALESCE($3, izvor),
                         broj = COALESCE($4, broj),
                         izmjenio = $5,
                         izmjenio_vrijeme = NOW()
                     WHERE id = $6`,
                    [upd.opis, upd.vrijeme1 || null, upd.izvor || null, upd.broj || null, userId, upd.id]
                );
            }
            updatedCount++;
        }

        let insertedCount = 0;
        let skippedCount = 0;
        let insertedPolygons = 0;
        let insertedPoints = 0;

        for (let i = 0; i < features.length; i++) {
            const f = features[i];
            const p = f.properties || {};
            const geom = f.geometry;
            const opisNorm = String(p.opis || '').trim();

            if (existingOpisSet.has(opisNorm.toLowerCase())) {
                skippedCount++;
                continue;
            }

            const razred = resolveOptionIndex(maps.razred, p.razred, 'razred');
            const vrsta = resolveOptionIndex(maps.vrsta, p.vrsta, 'vrsta');
            const podvrsta = resolveOptionIndex(maps.podvrsta, p.podvrsta, 'podvrsta');
            const v0 = normalizeTimestamp(p.vrijeme0, false);
            const v1 = normalizeTimestamp(p.vrijeme1, true);
            const coords = geom.type === 'Polygon' ? geom.coordinates.map(closeRing) : geom.coordinates;
            const bbox = computeBboxFromCoords(coords);

            if (!dryRun) {
                await client.query(
                    `INSERT INTO table_4 (
                        vrsta, podvrsta, razred, tp, tv, vrijeme0, vrijeme1,
                        opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme,
                        stanje, tacke, tacke0, min_lat, max_lat, min_lng, max_lng, broj
                    ) VALUES (
                        $1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz,
                        $8, $9, $10, NOW(), $10, NOW(),
                        '1', $11, $12, $13, $14, $15, $16, $17
                    )`,
                    [
                        vrsta, podvrsta, razred, p.tp, p.tv, v0, v1,
                        opisNorm.slice(0, 255),
                        p.izvor ? String(p.izvor).slice(0, 255) : null,
                        userId,
                        JSON.stringify(coords),
                        geom.type,
                        bbox.min_lat,
                        bbox.max_lat,
                        bbox.min_lng,
                        bbox.max_lng,
                        Number.isFinite(p.broj) && p.broj > 0 ? Math.round(p.broj) : 1
                    ]
                );
            }

            existingOpisSet.add(opisNorm.toLowerCase());
            insertedCount++;
            if (geom.type === 'Polygon') insertedPolygons++;
            else insertedPoints++;
        }

        if (!dryRun) {
            await client.query('COMMIT');
            console.log(`✓ table_4 import completed!`);
        } else {
            console.log(`✓ [DRY-RUN] Validation passed!`);
        }
        console.log(`  Existing updated: ${updatedCount} (upgraded to Polygon: ${upgradedPolygons})`);
        console.log(`  New inserted:     ${insertedCount} (Polygon: ${insertedPolygons}, Point: ${insertedPoints})`);
        console.log(`  Skipped (dups):   ${skippedCount}`);
    } catch (err) {
        if (!dryRun) {
            try { await client.query('ROLLBACK'); } catch (_) {}
        }
        console.error('Import error:', err.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
}

main();
