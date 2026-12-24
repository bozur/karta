/**
 * Imports initial historical records for Theme 5 ("страдања Срба") from
 * data/stradanja_deo*.js into table_5.
 *
 * Usage:
 *   node data/import5_stradanja.js [--dry-run]
 */
require('dotenv').config();
const { poolPromise, pool, computeBboxFromCoords } = require('../db');

const PARTS = [
    require('./stradanja_deo1_turski_i_ww1'),
    require('./stradanja_deo2_ndh_ww2'),
    require('./stradanja_deo3_okupatori_komunisti_ww2'),
    require('./stradanja_deo4_ratovi_1991_1999'),
    require('./stradanja_deo5_osmanski_ww1_2'),
    require('./stradanja_deo6_ww2_2'),
    require('./stradanja_deo7_ratovi_1991_2004_2'),
    require('./stradanja_deo8_vardarska_makedonija'),
    require('./stradanja_deo9_sire_prostorije_3'),
    require('./stradanja_deo10_ndh_4'),
    require('./stradanja_deo11_srbija_vojvodina_ww1_ww2_4'),
    require('./stradanja_deo12_ratovi_1991_2004_4'),
    require('./stradanja_deo13_jame_i_stratista_ndh_5'),
    require('./stradanja_deo14_stratista_srbija_cg_5'),
    require('./stradanja_deo15_stratista_1991_2004_5'),
    require('./stradanja_deo16_banat_i_egejska_makedonija'),
    require('./stradanja_deo17_ndh_detaljno_6'),
    require('./stradanja_deo18_srbija_vojvodina_cg_6'),
    require('./stradanja_deo19_osmanski_ww1_komunisti_7'),
    require('./stradanja_deo20_ratovi_1991_2004_7'),
    require('./stradanja_deo21_ndh_dubinski_8'),
    require('./stradanja_deo22_srbija_istocna_zapadna_8'),
    require('./stradanja_deo23_osmanski_balkan_ww1_9'),
    require('./stradanja_deo24_ratovi_1991_2004_9'),
    require('./stradanja_deo25_ndh_sela_i_crkve_10'),
    require('./stradanja_deo26_srbija_balkan_ww1_ww2_10'),
    require('./stradanja_deo27_ratovi_1991_2004_11'),
    require('./stradanja_deo28_ndh_crkve_i_sela_12'),
    require('./stradanja_deo29_srbija_balkan_istorijski_12'),
    require('./stradanja_deo30_ratovi_1991_2004_13'),
    require('./stradanja_deo31_makarsko_zaledje_dalmacija'),
    require('./stradanja_deo32_albanija'),
    require('./stradanja_deo33_vojna_stradanja'),
    require('./stradanja_deo34_vojna_stradanja_2'),
    require('./stradanja_deo35_civilna_stratista_balkan'),
    require('./stradanja_deo36_raska_cg_primorje'),
    require('./stradanja_deo37_ratovi_1991_1995_vojna'),
    require('./stradanja_deo38_pojedinacne_zrtve'),
    require('./stradanja_deo39_regionalna_dopuna')
];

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
    const items = PARTS.flat();

    await poolPromise;
    const client = await pool.connect();

    try {
        const optRes = await client.query(
            `SELECT tip, redosled, vrednost FROM teme_opcije WHERE tema_id = 5 ORDER BY tip, redosled`
        );
        const maps = { razred: new Map(), vrsta: new Map(), podvrsta: new Map() };
        optRes.rows.forEach(r => {
            if (maps[r.tip]) maps[r.tip].set(String(r.vrednost).trim().toLowerCase(), r.redosled);
        });

        const uRes = await client.query(
            "SELECT id FROM korisnik WHERE LOWER(korisnik) IN ('hajduk', 'хајдук') ORDER BY id LIMIT 1"
        );
        const userId = uRes.rows.length > 0 ? uRes.rows[0].id : 1;

        const existingRes = await client.query('SELECT id, opis, tacke FROM table_5');
        const existingByOpis = new Map(existingRes.rows.map(r => [String(r.opis || '').trim().toLowerCase(), r]));

        if (!dryRun) await client.query('BEGIN');

        let insertedCount = 0;
        let updatedCoordsCount = 0;
        let skippedCount = 0;
        let totalBroj = 0;

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const opisNorm = String(item.opis || '').trim();
            if (!opisNorm) throw new Error(`Празан опис на индексу ${i}`);
            if (opisNorm.length > 255) {
                throw new Error(`Опис прелази 255 карактера (${opisNorm.length}): "${opisNorm.slice(0, 60)}..."`);
            }
            if (!Number.isFinite(item.lng) || !Number.isFinite(item.lat)) {
                throw new Error(`Неисправне координате за "${opisNorm.slice(0, 50)}"`);
            }

            const coords = [item.lng, item.lat];
            const coordsStr = JSON.stringify(coords);
            const bbox = computeBboxFromCoords(coords);
            const existingRow = existingByOpis.get(opisNorm.toLowerCase());

            if (existingRow) {
                if (existingRow.tacke !== coordsStr) {
                    if (!dryRun) {
                        await client.query(
                            `UPDATE table_5
                             SET tacke = $1,
                                 min_lat = $2, max_lat = $3, min_lng = $4, max_lng = $5,
                                 izmjenio = $6, izmjenio_vrijeme = NOW()
                             WHERE id = $7`,
                            [coordsStr, bbox.min_lat, bbox.max_lat, bbox.min_lng, bbox.max_lng, userId, existingRow.id]
                        );
                    }
                    existingRow.tacke = coordsStr;
                    updatedCoordsCount++;
                } else {
                    skippedCount++;
                }
                continue;
            }

            const razred = resolveOptionIndex(maps.razred, item.razred, 'razred');
            const vrsta = resolveOptionIndex(maps.vrsta, item.vrsta, 'vrsta');
            const podvrsta = resolveOptionIndex(maps.podvrsta, item.podvrsta, 'podvrsta');
            const v0 = normalizeTimestamp(item.od, false);
            const v1 = normalizeTimestamp(item.do || item.od, true);
            const broj = Number.isFinite(item.broj) && item.broj > 0 ? Math.round(item.broj) : 1;
            const izvor = item.izvor ? String(item.izvor).slice(0, 255) : null;

            if (!dryRun) {
                await client.query(
                    `INSERT INTO table_5 (
                        vrsta, podvrsta, razred, tp, tv, vrijeme0, vrijeme1,
                        opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme,
                        stanje, tacke, tacke0, min_lat, max_lat, min_lng, max_lng, broj
                    ) VALUES (
                        $1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz,
                        $8, $9, $10, NOW(), $10, NOW(),
                        '1', $11, 'Point', $12, $13, $14, $15, $16
                    )`,
                    [
                        vrsta, podvrsta, razred, item.tp || '1', item.tv || '1', v0, v1,
                        opisNorm, izvor, userId,
                        coordsStr,
                        bbox.min_lat, bbox.max_lat, bbox.min_lng, bbox.max_lng,
                        broj
                    ]
                );
            }

            existingByOpis.set(opisNorm.toLowerCase(), { id: null, opis: opisNorm, tacke: coordsStr });
            insertedCount++;
            totalBroj += broj;
        }

        if (!dryRun) {
            await client.query('COMMIT');
            console.log(`✓ table_5 import completed!`);
        } else {
            console.log(`✓ [DRY-RUN] Validation passed!`);
        }
        console.log(`  Total prepared: ${items.length}`);
        console.log(`  Inserted:       ${insertedCount}`);
        console.log(`  Updated coords: ${updatedCoordsCount}`);
        console.log(`  Skipped (dups): ${skippedCount}`);
        console.log(`  SUM(broj):      ${totalBroj.toLocaleString('sr-RS')}`);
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
