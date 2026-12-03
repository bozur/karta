/**
 * merge_fortresses_balkan.js
 * Spaja svih 11 balkanskih i srednjoevropskih zemalja (bez Italije) u jedan
 * cist, medjugranicno dedupliciran fajl spreman za uvoz u table_7:
 *   - data/tvrdjave_balkan.geojson
 *   - data/tvrdjave_balkan.xlsx
 *
 * Takodje popravlja genericke nazive (npr. "Grad / Vár" -> "Lendavski grad")
 * iz Wikipedia URL-a kada je dostupan, i preskace sve tacke unutar 300m od
 * postojecih 444 srpskih tvrdjava u data/tvrdjave.geojson.
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const DATA_DIR = path.join(__dirname, '..', 'data');
const EXISTING_SRB = path.join(DATA_DIR, 'tvrdjave.geojson');

// 11 zemalja (bez Italije)
const INCLUDED_COUNTRIES = ['ME', 'MK', 'BA', 'HR', 'SI', 'AL', 'BG', 'HU', 'RO', 'GR', 'TR_WEST'];

const RAZRED_NAZIV = {
    '0': 'предримска',
    '1': 'римска',
    '2': 'средњи вијек',
    '3': 'нови вијек'
};

// Genericki nazivi koji treba da budu zamenjeni naslovom sa Wikipedije ako postoji
const GENERIC_OPIS_RE = /^(grad(\s*\/\s*v[aá]r)?|v[aá]r|utvrda|tvrđava|тврђава|кале|kale|kala|kalaja|cetate|cetatea|castel|castelul|κ[αά]στρο|φρο[υύ]ριο|kale\s*ruins?|old\s*castle|stari\s*grad|стари\s*град|gradina|градина|gradište|градиште|citadela|цитадела|bedem|бедем|kula|кула)$/i;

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

function extractWikiTitle(url) {
    if (!url || !/wikipedia\.org\/wiki\//i.test(url)) return null;
    try {
        const raw = url.split('/wiki/')[1].split('#')[0].split('?')[0];
        return decodeURIComponent(raw).replace(/_/g, ' ').trim();
    } catch {
        return null;
    }
}

function featureQuality(f) {
    let score = 0;
    const p = f.properties || {};
    if (/sr\.wikipedia\.org/.test(p.izvor || '')) score += 40;
    else if (/wikipedia\.org/.test(p.izvor || '')) score += 25;
    else if (/wikidata\.org/.test(p.izvor || '')) score += 10;
    if (p.razred && p.razred !== '2') score += 5; // ima specifican period
    if (p.opis && !GENERIC_OPIS_RE.test(p.opis.trim())) score += 20;
    return score;
}

function main() {
    // 1. Ucitaj postojecih 444 srpskih tvrdjava za zastitu od duplikata
    const existingSrb = [];
    if (fs.existsSync(EXISTING_SRB)) {
        const srbData = JSON.parse(fs.readFileSync(EXISTING_SRB, 'utf8'));
        for (const f of (srbData.features || [])) {
            if (f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
                existingSrb.push({
                    lon: f.geometry.coordinates[0],
                    lat: f.geometry.coordinates[1]
                });
            }
        }
    }
    console.log(`Postojecih srpskih tvrdjava (ne diramo): ${existingSrb.length}`);

    // 2. Ucitaj sve fajlove za 11 zemalja
    const allCandidates = [];
    let fixedGenericCount = 0;

    for (const cc of INCLUDED_COUNTRIES) {
        const filePath = path.join(DATA_DIR, `tvrdjave_${cc}.geojson`);
        if (!fs.existsSync(filePath)) {
            console.warn(`UPOZORENJE: Nedostaje fajl ${filePath}`);
            continue;
        }
        const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const feats = data.features || [];
        console.log(`  [${cc}] ucitano ${feats.length} tvrdjava`);

        for (const f of feats) {
            if (f.geometry?.type !== 'Point' || !Array.isArray(f.geometry.coordinates)) continue;
            const [lon, lat] = f.geometry.coordinates;
            const props = { ...f.properties };

            // Popravka generickih naziva (npr. "Grad / Vár" -> "Lendavski grad") pomocu Wikipedia naslova
            if (GENERIC_OPIS_RE.test((props.opis || '').trim())) {
                const wikiTitle = extractWikiTitle(props.izvor);
                if (wikiTitle && !GENERIC_OPIS_RE.test(wikiTitle)) {
                    console.log(`    [FIX ${cc}] "${props.opis}" -> "${wikiTitle}"`);
                    props.opis = wikiTitle.substring(0, 255);
                    fixedGenericCount++;
                }
            }

            allCandidates.push({
                cc,
                lon,
                lat,
                feature: {
                    type: 'Feature',
                    geometry: { type: 'Point', coordinates: [lon, lat] },
                    properties: props
                }
            });
        }
    }

    console.log(`Ukupno kandidata pre medjugranicne deduplikacije: ${allCandidates.length}`);
    console.log(`Popravljeno generickih naziva pomocu Wikipedije: ${fixedGenericCount}`);

    // 3. Medjugranicna deduplikacija (250m) - zadrzi kvalitetniji unos
    allCandidates.sort((a, b) => featureQuality(b.feature) - featureQuality(a.feature));
    const merged = [];
    let skippedCrossBorder = 0;
    let skippedNearSrb = 0;

    for (const c of allCandidates) {
        // Preskoci ako je preblizu postojecim srpskim tvrdjavama (<300m)
        if (existingSrb.some(s => distanceMeters(s.lat, s.lon, c.lat, c.lon) < 300)) {
            skippedNearSrb++;
            continue;
        }
        // Preskoci medjugranicni duplikat (<250m)
        if (merged.some(m => distanceMeters(m.lat, m.lon, c.lat, c.lon) < 250)) {
            skippedCrossBorder++;
            continue;
        }
        merged.push(c);
    }

    console.log(`Odbaceno medjugranicnih duplikata (<250m): ${skippedCrossBorder}`);
    console.log(`Odbaceno preklapanja sa Srbijom (<300m): ${skippedNearSrb}`);
    console.log(`UKUPNO ZA UVOZ (11 zemalja, bez Italije): ${merged.length}`);

    // 4. Snimi objedinjeni GeoJSON
    const outGeojson = path.join(DATA_DIR, 'tvrdjave_balkan.geojson');
    fs.writeFileSync(outGeojson, JSON.stringify({
        type: 'FeatureCollection',
        features: merged.map(m => m.feature)
    }, null, 2));

    // 5. Snimi objedinjeni Excel za pregled
    const excelRows = merged.map(m => {
        const p = m.feature.properties;
        return {
            drzava: m.cc,
            opis: p.opis,
            razred: p.razred,
            razred_naziv: RAZRED_NAZIV[p.razred] || '',
            vrijeme0: p.vrijeme0,
            vrsta: p.vrsta,
            podvrsta: p.podvrsta,
            izvor: p.izvor,
            lat: Number(m.lat.toFixed(6)),
            lon: Number(m.lon.toFixed(6))
        };
    }).sort((a, b) => a.drzava.localeCompare(b.drzava) || a.opis.localeCompare(b.opis, 'sr'));

    const outXlsx = path.join(DATA_DIR, 'tvrdjave_balkan.xlsx');
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelRows);
    ws['!cols'] = [
        { wch: 9 },  // drzava
        { wch: 36 }, // opis
        { wch: 8 },  // razred
        { wch: 15 }, // razred_naziv
        { wch: 12 }, // vrijeme0
        { wch: 7 },  // vrsta
        { wch: 9 },  // podvrsta
        { wch: 50 }, // izvor
        { wch: 11 }, // lat
        { wch: 11 }  // lon
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Tvrdjave_Balkan');
    XLSX.writeFile(wb, outXlsx);

    console.log(`Sacuvano GeoJSON: ${outGeojson}`);
    console.log(`Sacuvano Excel:   ${outXlsx}`);
}

main();
