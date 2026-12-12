/**
 * Second-pass Nominatim polygon fetcher with local/native OSM name variants
 * for remaining fortresses, prisons, islands, memorials, and barracks in table_4.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { poolPromise, pool, computeBboxFromCoords } = require('../db');

const TARGETS = [
    // Retries with exact local OSM names
    { key: 'mamula', opisLike: 'Мамула — острво%', queries: ['Lastavica, Herceg Novi', 'Fort Mamula'], near: [42.3955, 18.5582], maxArea: 0.002 },
    { key: 'prevlaka', opisLike: 'Превлака — тврђава%', queries: ['Tvrđava Punta Oštro', 'Rt Oštro, Konavle'], near: [42.3935, 18.5295], maxArea: 0.002 },
    { key: 'niska_tvrdjava_turski', opisLike: 'Нишка тврђава%', queries: ['Нишка тврђава', 'Tvrđava, Niš'], near: [43.3260, 21.8955], maxArea: 0.003 },
    { key: 'travnik_tvrdjava_turski', opisLike: 'Травник — везирска тамница%', queries: ['Tvrđava Stari grad, Travnik', 'Stari grad, Travnik'], near: [44.2292, 17.6697], maxArea: 0.001 },
    { key: 'kpz_nis', opisLike: 'Ниш — КП дом%', queries: ['Казнено-поправни завод Ниш', 'KPZ Niš'], near: [43.3145, 21.8495], maxArea: 0.003 },
    { key: 'kpz_zenica', opisLike: 'КП дом Зеница%', queries: ['KPZ Zenica', 'Kazneno-popravni zavod zatvorenog tipa Zenica'], near: [44.2055, 17.9052], maxArea: 0.002 },
    { key: 'remetinec_zagreb_1991', opisLike: 'Реметинец — Окружни затвор%', queries: ['Zatvor u Zagrebu', 'Okružni zatvor Remetinec'], near: [45.7720, 15.9465], maxArea: 0.002 },
    { key: 'jusovaca_podgorica_kom', opisLike: 'Јусовача — Подгорица%', queries: ['Zatvor Jusovača, Podgorica', 'Jusovača'], near: [42.4372, 19.2615], maxArea: 0.001 },
    { key: 'jablanica_muzej_1992', opisLike: 'Јабланица — Музеј%', queries: ['Muzej Bitka za ranjenike', 'Bitka za ranjenike, Jablanica'], near: [43.6550, 17.7605], maxArea: 0.001 },
    { key: 'kampor_rab', opisLike: 'Кампор — острво Раб%', queries: ['Spomen groblje Kampor', 'Groblje Kampor, Rab'], near: [44.7822, 14.7192], maxArea: 0.002 },
    { key: 'natzweiler_struthof', opisLike: 'Нацвајлер-Штрутхоф%', queries: ['Centre européen du résistant déporté', 'Camp de Natzweiler-Struthof'], near: [48.4547, 7.2539], maxArea: 0.003 },
    { key: 'solun_pavlos_melas', opisLike: 'Солун — логор Павлос Мелас%', queries: ['Μητροπολιτικό Πάρκο Παύλου Μελά', 'Πρώην Στρατόπεδο Παύλου Μελά'], near: [40.6645, 22.9305], maxArea: 0.003 },

    // Additional camps/complexes not yet queried
    { key: 'topovske_supe', opisLike: 'Топовске шупе — Београд%', queries: ['Топовске шупе, Београд', 'Topovske šupe, Beograd'], near: [44.7897, 20.4664], maxArea: 0.001 },
    { key: 'svilara_pancevo', opisLike: 'Свилара — Панчево%', queries: ['Стара свилара, Панчево', 'Svilara, Pančevo'], near: [44.8722, 20.6318], maxArea: 0.001 },
    { key: 'gospic_kaznionica', opisLike: 'Госпић — казнионица%', queries: ['Zatvor u Gospiću', 'Kaznionica Gospić'], near: [44.5468, 15.3748], maxArea: 0.001 },
    { key: 'gornja_rijeka', opisLike: 'Горња Ријека — дечји логор%', queries: ['Dvorac Gornja Rijeka', 'Dvorac Erdödy, Gornja Rijeka'], near: [46.1069, 16.3928], maxArea: 0.001 },
    { key: 'heliodrom', opisLike: 'Хелиодром — Родоч%', queries: ['Heliodrom, Mostar', 'Vojarna Stanislav Baja Kraljević, Mostar'], near: [43.2975, 17.8135], maxArea: 0.004 },
    { key: 'celebici', opisLike: 'Челебићи код Коњица%', queries: ['Kasarna Čelebići', 'Logor Čelebići'], near: [43.6710, 17.8780], maxArea: 0.003 },
    { key: 'gabela', opisLike: 'Габела код Чапљине%', queries: ['Vojarna Gabela', 'Kasarna Gabela'], near: [43.0680, 17.6945], maxArea: 0.003 },
    { key: 'bileca_kasarna', opisLike: 'Билећа — политички логор%', queries: ['Касарна Билећки борци', 'Kasarna Bileća'], near: [42.8745, 18.4270], maxArea: 0.003 },
    { key: 'sarajevo_centralni_zatvor', opisLike: 'Сарајево — Централни затвор%', queries: ['Kazneno-popravni zavod Sarajevo', 'Centralni zatvor Sarajevo'], near: [43.8572, 18.4215], maxArea: 0.001 },
    { key: 'musala_konjic', opisLike: 'Мусала — Коњиц%', queries: ['Sportska dvorana Konjic', 'SD Konjic'], near: [43.6515, 17.9610], maxArea: 0.001 },
    { key: 'sarajevo_hrasnica_skola', opisLike: 'Храсница код Сарајева%', queries: ['OŠ Aleksa Šantić, Hrasnica', 'Osnovna škola Aleksa Šantić, Ilidža'], near: [43.7995, 18.3130], maxArea: 0.001 },
    { key: 'gonars', opisLike: 'Гонарс — Италија%', queries: ['Sacrario di Gonars', 'Campo di concentramento di Gonars'], near: [45.8975, 13.2355], maxArea: 0.002 },
    { key: 'ferramonti_italija', opisLike: 'Ферамонти ди Тарсија%', queries: ['Campo di concentramento di Ferramonti', 'Museo della Memoria Ferramonti'], near: [39.6225, 16.2565], maxArea: 0.002 },
    { key: 'stalag_8b_lamsdorf', opisLike: 'Ламсдорф%', queries: ['Centralne Muzeum Jeńców Wojennych, Łambinowice', 'Stalag VIII B'], near: [50.5310, 17.5620], maxArea: 0.005 },
    { key: 'stalag_4b_muhlberg', opisLike: 'Милберг — Stalag IV B%', queries: ['Gedenkstätte Lager Mühlberg', 'Stalag IV B'], near: [51.4480, 13.2680], maxArea: 0.005 },
    { key: 'stalag_8a_gorlitz', opisLike: 'Герлиц — Stalag VIII A%', queries: ['Stalag VIII A, Zgorzelec', 'Miejsce Pamięci Stalag VIII A'], near: [51.1320, 15.0070], maxArea: 0.005 },
    { key: 'kistarcsa_budimpesta', opisLike: 'Киштарча код Будимпеште%', queries: ['Kistarcsai Központi Internálótábor', 'Kistarcsa internment camp'], near: [47.5475, 19.2625], maxArea: 0.002 },
    { key: 'segedin_csillag_madjarski', opisLike: 'Сегедин — затвор Чилаг%', queries: ['Szegedi Fegyház és Börtön', 'Csillagbörtön, Szeged'], near: [46.2565, 20.1635], maxArea: 0.002 },
    { key: 'talerhof', opisLike: 'Талерхоф код Граца%', queries: ['Interniertenlager Thalerhof', 'Gedenkstätte Thalerhof'], near: [46.9910, 15.4395], maxArea: 0.003 },
    { key: 'jindrihovice', opisLike: 'Јиндриховице%', queries: ['Mauzoleum Jindřichovice', 'Kostnice Jindřichovice'], near: [50.2815, 12.6020], maxArea: 0.002 },
    { key: 'vukovar_dudik', opisLike: 'Вуковар — затвор и стратиште Дудик%', queries: ['Spomen-park Dudik, Vukovar', 'Dudik, Vukovar'], near: [45.3440, 18.9830], maxArea: 0.002 },
    { key: 'sremska_mitrovica_ndh', opisLike: 'Сремска Митровица — усташки логор%', queries: ['Спомен-гробље, Сремска Митровица', 'Spomen-groblje, Sremska Mitrovica'], near: [44.9785, 19.6150], maxArea: 0.003 }
];

function ringArea(ring) {
    let a = 0;
    for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    return Math.abs(a) / 2;
}
function closeRing(ring) {
    if (!Array.isArray(ring) || ring.length < 3) return ring;
    const f = ring[0], l = ring[ring.length - 1];
    if (f[0] !== l[0] || f[1] !== l[1]) return ring.concat([[f[0], f[1]]]);
    return ring;
}
function simplify(ring, max = 38) {
    if (ring.length <= max) return ring;
    const step = (ring.length - 1) / (max - 1);
    const out = [];
    for (let i = 0; i < max - 1; i++) out.push(ring[Math.round(i * step)]);
    out.push(ring[0]);
    return out;
}
function roundRing(ring) {
    return closeRing(ring).map(([lng, lat]) => [Number(lng.toFixed(6)), Number(lat.toFixed(6))]);
}
function extractBestRing(geojson) {
    if (!geojson) return null;
    if (geojson.type === 'Polygon' && Array.isArray(geojson.coordinates) && geojson.coordinates[0] && geojson.coordinates[0].length >= 4) {
        return geojson.coordinates[0];
    }
    if (geojson.type === 'MultiPolygon' && Array.isArray(geojson.coordinates)) {
        let best = null, bestA = 0;
        for (const poly of geojson.coordinates) {
            if (poly && poly[0] && poly[0].length >= 4) {
                const a = ringArea(poly[0]);
                if (a > bestA) { bestA = a; best = poly[0]; }
            }
        }
        return best;
    }
    return null;
}

async function queryNominatim(q) {
    const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&polygon_geojson=1&limit=3&q=' + encodeURIComponent(q);
    const res = await fetch(url, { headers: { 'User-Agent': 'karta-istorijska-mapa/1.0 (https://localhost)' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
}

async function main() {
    const outPath = path.join(__dirname, 'logori_poligoni.json');
    const polyStore = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : {};
    const newlyFound = [];

    for (let i = 0; i < TARGETS.length; i++) {
        const t = TARGETS[i];
        let matched = null;
        for (const q of t.queries) {
            try {
                const results = await queryNominatim(q);
                for (const r of results) {
                    const ring = extractBestRing(r.geojson);
                    if (!ring) continue;
                    const lat = parseFloat(r.lat), lng = parseFloat(r.lon);
                    const dist = Math.hypot(lat - t.near[0], lng - t.near[1]);
                    const area = ringArea(ring);
                    if (dist > 0.12 || area < 1e-8 || area > (t.maxArea || 0.005)) continue;
                    matched = { r, ring: roundRing(simplify(ring, 38)), area };
                    break;
                }
            } catch (err) {
                console.log(`  ! ${t.key} ("${q}"): ${err.message}`);
            }
            await new Promise(r => setTimeout(r, 1120));
            if (matched) break;
        }
        if (matched) {
            polyStore[t.key] = {
                osmType: matched.r.osm_type,
                osmId: matched.r.osm_id,
                name: matched.r.display_name.split(',')[0],
                coordinates: [matched.ring]
            };
            newlyFound.push({ ...t, coords: [matched.ring], osmName: polyStore[t.key].name });
            console.log(`  ✓ [${i + 1}/${TARGETS.length}] ${t.key}: ${matched.r.osm_type}/${matched.r.osm_id} ("${polyStore[t.key].name}", ${matched.ring.length} pts)`);
        } else {
            console.log(`  - [${i + 1}/${TARGETS.length}] ${t.key}: no polygon`);
        }
    }

    fs.writeFileSync(outPath, JSON.stringify(polyStore, null, 2), 'utf8');
    console.log(`\nTotal verified polygons in JSON: ${Object.keys(polyStore).length}`);

    if (newlyFound.length > 0) {
        await poolPromise;
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            let upgraded = 0;
            for (const item of newlyFound) {
                const bbox = computeBboxFromCoords(item.coords);
                const res = await client.query(
                    `UPDATE table_4
                     SET tacke = $1,
                         tacke0 = 'Polygon',
                         tp = '1',
                         min_lat = $2,
                         max_lat = $3,
                         min_lng = $4,
                         max_lng = $5
                     WHERE opis ILIKE $6 AND tacke0 = 'Point'`,
                    [JSON.stringify(item.coords), bbox.min_lat, bbox.max_lat, bbox.min_lng, bbox.max_lng, item.opisLike]
                );
                upgraded += res.rowCount;
            }
            await client.query('COMMIT');
            const tot = await client.query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE tacke0 = 'Polygon')::int AS polygons, COUNT(*) FILTER (WHERE tacke0 = 'Point')::int AS points FROM table_4");
            console.log(`✓ Upgraded ${upgraded} more rows! FINAL TABLE_4:`, tot.rows[0]);
        } catch (e) {
            try { await client.query('ROLLBACK'); } catch (_) {}
            throw e;
        } finally {
            client.release();
            await pool.end();
        }
    }
}

main().catch(e => { console.error(e); process.exit(1); });
