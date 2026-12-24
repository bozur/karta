/**
 * Fetches verified OSM Polygon/MultiPolygon footprints via Nominatim API (polygon_geojson=1)
 * for major camps, fortresses, prisons, barracks, and memorials, merges into data/logori_poligoni.json,
 * and upgrades matching Point records in table_4 to Polygon!
 *
 * Usage: node data/fetch_logori_polygons_nominatim.js
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { poolPromise, pool, computeBboxFromCoords } = require('../db');

// Each entry: key (in logori_poligoni.json), opisPrefix (to match table_4 row), query (Nominatim), near [lat, lng]
const TARGETS = [
    // Iconic sites & KZ camps
    { key: 'crveni_krst_nis', opisLike: 'Црвени крст — Ниш%', q: 'Logor Crveni Krst, Niš, Serbia', near: [43.3292, 21.8891] },
    { key: 'banjica', opisLike: 'Бањица — Београд%', q: 'Muzej Banjičkog logora, Beograd, Serbia', near: [44.7695, 20.4730] },
    { key: 'mamula', opisLike: 'Мамула — острво%', q: 'Mamula, Herceg Novi, Montenegro', near: [42.3955, 18.5582] },
    { key: 'prevlaka', opisLike: 'Превлака — тврђава%', q: 'Tvrđava Oštro, Prevlaka, Croatia', near: [42.3935, 18.5295] },
    { key: 'arad_tvrdjava', opisLike: 'Арад — тврђава%', q: 'Cetatea Aradului, Arad, Romania', near: [46.1708, 21.3315] },
    { key: 'sachsenhausen', opisLike: 'Заксенхаузен%', q: 'Gedenkstätte und Museum Sachsenhausen, Oranienburg, Germany', near: [52.7658, 13.2640] },
    { key: 'neuengamme', opisLike: 'Нојенгаме%', q: 'KZ-Gedenkstätte Neuengamme, Hamburg, Germany', near: [53.4306, 10.2339] },
    { key: 'bergen_belsen', opisLike: 'Берген-Белзен%', q: 'Gedenkstätte Bergen-Belsen, Lohheide, Germany', near: [52.7586, 9.9069] },
    { key: 'gross_rosen', opisLike: 'Грос-Розен%', q: 'Muzeum Gross-Rosen, Rogoźnica, Poland', near: [50.9983, 16.2764] },
    { key: 'mittelbau_dora', opisLike: 'Дора-Мителбау%', q: 'KZ-Gedenkstätte Mittelbau-Dora, Nordhausen, Germany', near: [51.5358, 10.7478] },
    { key: 'stutthof', opisLike: 'Штутхоф%', q: 'Muzeum Stutthof, Sztutowo, Poland', near: [54.3289, 19.1536] },
    { key: 'natzweiler_struthof', opisLike: 'Нацвајлер-Штрутхоф%', q: 'Camp de concentration de Natzweiler-Struthof, France', near: [48.4547, 7.2539] },
    { key: 'falstad_norveska', opisLike: 'Фалстад%', q: 'Falstadsenteret, Ekne, Norway', near: [63.6945, 11.0235] },
    { key: 'kampor_rab', opisLike: 'Кампор — острво Раб%', q: 'Spomen groblje Kampor, Rab, Croatia', near: [44.7822, 14.7192] },
    { key: 'solun_pavlos_melas', opisLike: 'Солун — логор Павлос Мелас%', q: 'Στρατόπεδο Παύλου Μελά, Thessaloniki, Greece', near: [40.6645, 22.9305] },

    // Fortresses & Ottoman/WW1/NDH historical complexes
    { key: 'kula_nebojsa', opisLike: 'Кула Небојша%', q: 'Kula Nebojša, Beograd, Serbia', near: [44.8266, 20.4472] },
    { key: 'niska_tvrdjava_turski', opisLike: 'Нишка тврђава%', q: 'Niška tvrđava, Niš, Serbia', near: [43.3260, 21.8955] },
    { key: 'smederevo_tvrdjava_turski', opisLike: 'Смедеревска тврђава%', q: 'Smederevska tvrđava, Smederevo, Serbia', near: [44.6686, 20.9289] },
    { key: 'sabac_tvrdjava_turski', opisLike: 'Шабац — османска тврђава%', q: 'Šabačka tvrđava, Šabac, Serbia', near: [44.7654, 19.7042] },
    { key: 'vidin_baba_vida', opisLike: 'Видин — тврђава Баба Вида%', q: 'Baba Vida, Vidin, Bulgaria', near: [43.9933, 22.8866] },
    { key: 'jedikule_carigrad', opisLike: 'Једикуле — Цариград%', q: 'Yedikule Hisarı, Istanbul, Turkey', near: [40.9932, 28.9233] },
    { key: 'bejaz_kula_solun', opisLike: 'Бејаз-кула%', q: 'White Tower of Thessaloniki, Greece', near: [40.6264, 22.9484] },
    { key: 'kursumli_an_skoplje', opisLike: 'Куршумли ан%', q: 'Kuršumli An, Skopje, North Macedonia', near: [42.0029, 21.4369] },
    { key: 'prizren_kaljaja_turski', opisLike: 'Призрен — Каљаја%', q: 'Kalaja e Prizrenit, Prizren', near: [42.2089, 20.7460] },
    { key: 'travnik_tvrdjava_turski', opisLike: 'Травник — везирска тамница%', q: 'Stari grad Travnik, Travnik, Bosnia and Herzegovina', near: [44.2292, 17.6697] },
    { key: 'sarajevo_bela_tabija_turski', opisLike: 'Сарајево — Бела табија%', q: 'Bijela tabija, Sarajevo, Bosnia and Herzegovina', near: [43.8576, 18.4384] },
    { key: 'ljubljana_grad_ww1', opisLike: 'Љубљански град%', q: 'Ljubljanski grad, Ljubljana, Slovenia', near: [46.0489, 14.5085] },
    { key: 'komoran_ww1', opisLike: 'Коморан%', q: 'Monostori Erőd, Komárom, Hungary', near: [47.7485, 18.1220] },
    { key: 'osijek_tvrdja_ndh', opisLike: 'Осијек — Тврђа%', q: 'Tvrđa, Osijek, Croatia', near: [45.5605, 18.6960] },

    // Prisons, barracks, stadiums, museums
    { key: 'kpz_sremska_mitrovica', opisLike: 'Сремска Митровица — КП дом%', q: 'Kazneno-popravni zavod Sremska Mitrovica, Serbia', near: [44.9746, 19.6313] },
    { key: 'kpz_zabela', opisLike: 'Забела код Пожаревца%', q: 'Kazneno-popravni zavod Zabela, Požarevac, Serbia', near: [44.6510, 21.1490] },
    { key: 'kpz_nis', opisLike: 'Ниш — КП дом%', q: 'Kazneno-popravni zavod Niš, Serbia', near: [43.3145, 21.8495] },
    { key: 'kpz_zenica', opisLike: 'КП дом Зеница%', q: 'Kazneno-popravni zavod Zenica, Bosnia and Herzegovina', near: [44.2055, 17.9052] },
    { key: 'kpz_foca_kom', opisLike: 'КП дом Фоча%', q: 'Kazneno-popravni zavod Foča, Bosnia and Herzegovina', near: [43.5045, 18.7745] },
    { key: 'idrizovo_skoplje_kom', opisLike: 'Идризово код Скопља%', q: 'Затвор Идризово, Skopje, North Macedonia', near: [41.9615, 21.5775] },
    { key: 'remetinec_zagreb_1991', opisLike: 'Реметинец — Окружни затвор%', q: 'Zatvor u Zagrebu, Remetinec, Croatia', near: [45.7720, 15.9465] },
    { key: 'viktor_bubanj', opisLike: 'Виктор Бубањ — Сарајево%', q: 'Sud Bosne i Hercegovine, Sarajevo, Bosnia and Herzegovina', near: [43.8453, 18.3526] },
    { key: 'jusovaca_podgorica_kom', opisLike: 'Јусовача — Подгорица%', q: 'Jusovača, Podgorica, Montenegro', near: [42.4372, 19.2615] },
    { key: 'jablanica_muzej_1992', opisLike: 'Јабланица — Музеј%', q: 'Muzej Bitka za ranjenike na Neretvi, Jablanica, Bosnia and Herzegovina', near: [43.6550, 17.7605] },
    { key: 'bugojno_stadion_iskra', opisLike: 'Бугојно — Стадион%', q: 'Stadion Jaklić, Bugojno, Bosnia and Herzegovina', near: [44.0545, 17.4545] },
    { key: 'velesajam_zagreb_1991', opisLike: 'Загребачки велесајам%', q: 'Zagrebački velesajam, Zagreb, Croatia', near: [45.7785, 15.9705] },
    { key: 'goli_otok', opisLike: 'Голи оток%', q: 'Goli otok, Croatia', near: [44.8415, 14.8195] },
    { key: 'sveti_grgur', opisLike: 'Свети Гргур%', q: 'Sveti Grgur, Croatia', near: [44.8685, 14.7605] }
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
    const res = await fetch(url, {
        headers: { 'User-Agent': 'karta-istorijska-mapa/1.0 (https://localhost)' }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
}

async function main() {
    const outPath = path.join(__dirname, 'logori_poligoni.json');
    const polyStore = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : {};
    const newlyFound = [];

    for (let i = 0; i < TARGETS.length; i++) {
        const t = TARGETS[i];
        try {
            const results = await queryNominatim(t.q);
            let matched = null;
            for (const r of results) {
                const ring = extractBestRing(r.geojson);
                if (!ring) continue;
                const lat = parseFloat(r.lat), lng = parseFloat(r.lon);
                const dist = Math.hypot(lat - t.near[0], lng - t.near[1]);
                const area = ringArea(ring);
                // Must be within ~15km of expected coords and reasonable polygon size (not a whole municipality/country)
                if (dist > 0.15 || area < 1e-8 || area > 0.008) continue;
                matched = { r, ring: roundRing(simplify(ring, 38)), area };
                break;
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
        } catch (err) {
            console.log(`  ! [${i + 1}/${TARGETS.length}] ${t.key}: ${err.message}`);
        }
        await new Promise(r => setTimeout(r, 1150)); // Nominatim policy: max 1 req/sec
    }

    fs.writeFileSync(outPath, JSON.stringify(polyStore, null, 2), 'utf8');
    console.log(`\nSaved ${Object.keys(polyStore).length} total polygons to ${outPath}.`);

    // Upgrade matching rows in table_4 directly!
    if (newlyFound.length > 0) {
        await poolPromise;
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            let upgradedRows = 0;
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
                     WHERE opis ILIKE $6 AND tacke0 = 'Point'
                     RETURNING id, opis`,
                    [JSON.stringify(item.coords), bbox.min_lat, bbox.max_lat, bbox.min_lng, bbox.max_lng, item.opisLike]
                );
                upgradedRows += res.rowCount;
            }
            await client.query('COMMIT');
            console.log(`✓ Upgraded ${upgradedRows} rows in table_4 from Point -> Polygon!`);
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
