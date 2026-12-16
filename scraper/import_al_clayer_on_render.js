/**
 * import_al_clayer_on_render.js
 *
 * Samostalna skripta za pokretanje DIREKTNO na Render Shell-u (produkcija)!
 * Ne zahteva lokalnu bazu — koristi iskljucivo produkcioni DATABASE_URL iz okruzenja.
 *
 * Pre pokretanja:
 *   1. Otpremiti Clayer_2009_Albanisation_Toponymes_Albanie_1920_1938.pdf kroz formu Записи na produkciji (kao хајдук).
 *   2. Gurnuti ovu skriptu na Git i sacekati deploy.
 *   3. U Render Shell-u pokrenuti:
 *        node scraper/import_al_clayer_on_render.js --dry-run
 *        node scraper/import_al_clayer_on_render.js
 */

const { Pool } = require('pg');

const PROD_URL = process.env.DATABASE_URL;
const DRY_RUN = process.argv.includes('--dry-run');

if (!PROD_URL) {
    console.error('Nedostaje DATABASE_URL u okruzenju (pokrenite ovu skriptu u Render Shell-u)!');
    process.exit(1);
}

const ROWS = [{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (20.65335 40.9025)","prostorno2":"POINT (20.65335 40.9025)","tp":"1","vrijeme0":"1938-08-26T00:00:00.000Z","vrijeme1":"1938-08-26T00:00:00.000Z","tv":"1","opis":"Поградец >> Përparim","izvor":"Fletorja zyrtare nr. 64 (26.08.1938) — закон 05.05.1937 | N. Clayer (2009), L’albanisation des toponymes, EFA, §24","tacke":"[20.65335,40.9025]","tacke0":"Point"},{"vrsta":"6","podvrsta":"2","razred":"0","prostorno":"POINT (20.6525 40.90187)","prostorno2":"POINT (20.6525 40.90187)","tp":"1","vrijeme0":"1939-04-07T00:00:00.000Z","vrijeme1":"1939-04-07T00:00:00.000Z","tv":"1","opis":"Përparim >> Pogradec","izvor":"Враћање назива након италијанске окупације 1939 (без промене сопства) | N. Clayer (2009), EFA, §25, n. 41","tacke":"[20.6525,40.90187]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (20.3 40.183)","prostorno2":"POINT (20.3 40.183)","tp":"1","vrijeme0":"1938-08-26T00:00:00.000Z","vrijeme1":"1938-08-26T00:00:00.000Z","tv":"1","opis":"Загорје >> Tej Malas","izvor":"Fletorja zyrtare nr. 64 (26.08.1938) — дослован превод словен. „за гором“ (касније враћено) | N. Clayer (2009), EFA, §23","tacke":"[20.3,40.183]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (20.18917 40.01694)","prostorno2":"POINT (20.18917 40.01694)","tp":"1","vrijeme0":"1938-08-26T00:00:00.000Z","vrijeme1":"1938-08-26T00:00:00.000Z","tv":"1","opis":"Горанци >> Gur i zi","izvor":"Fletorja zyrtare nr. 64 (26.08.1938) — комисија Ђирокастре/Тиране (касније враћено) | N. Clayer (2009), EFA, §20, n. 41","tacke":"[20.18917,40.01694]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (20.193 39.927)","prostorno2":"POINT (20.193 39.927)","tp":"1","vrijeme0":"1938-08-26T00:00:00.000Z","vrijeme1":"1938-08-26T00:00:00.000Z","tv":"1","opis":"Дровјан >> Kastriot","izvor":"Fletorja zyrtare nr. 64 (26.08.1938) — Делвина (касније враћено у Dhrovjan) | N. Clayer (2009), EFA, §24, n. 40","tacke":"[20.193,39.927]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (20.23333 39.96667)","prostorno2":"POINT (20.23333 39.96667)","tp":"1","vrijeme0":"1938-08-26T00:00:00.000Z","vrijeme1":"1938-08-26T00:00:00.000Z","tv":"1","opis":"Фраштан >> Arbëri","izvor":"Fletorja zyrtare nr. 64 (26.08.1938) — Ђирокастра (касније враћено) | N. Clayer (2009), EFA, §24","tacke":"[20.23333,39.96667]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (20.18139 39.65889)","prostorno2":"POINT (20.18139 39.65889)","tp":"1","vrijeme0":"1938-08-26T00:00:00.000Z","vrijeme1":"1938-08-26T00:00:00.000Z","tv":"1","opis":"Кониспољ >> Çamëri","izvor":"Fletorja zyrtare nr. 64 (26.08.1938) — касније враћено у Konispol | N. Clayer (2009), EFA, §24","tacke":"[20.18139,39.65889]","tacke0":"Point"},{"vrsta":"2","podvrsta":"2","razred":"1","prostorno":"POINT (20.10139 40.15861)","prostorno2":"POINT (20.10139 40.15861)","tp":"1","vrijeme0":"1938-08-26T00:00:00.000Z","vrijeme1":"1938-08-26T00:00:00.000Z","tv":"1","opis":"Палокастра >> Kështjelli","izvor":"Fletorja zyrtare nr. 64 (26.08.1938) — преименовање из грч. Palokastra | N. Clayer (2009), EFA, §23","tacke":"[20.10139,40.15861]","tacke0":"Point"},{"vrsta":"2","podvrsta":"2","razred":"1","prostorno":"POINT (20.00477 39.87534)","prostorno2":"POINT (20.00477 39.87534)","tp":"1","vrijeme0":"1938-08-26T00:00:00.000Z","vrijeme1":"1938-08-26T00:00:00.000Z","tv":"1","opis":"Саранда >> Zogaj","izvor":"Fletorja zyrtare nr. 64 (26.08.1938) — по краљу Зогуу (1939. преименовано у Porto Edda) | N. Clayer (2009), EFA, §24, n. 41","tacke":"[20.00477,39.87534]","tacke0":"Point"},{"vrsta":"8","podvrsta":"2","razred":"1","prostorno":"POINT (20.00565 39.87534)","prostorno2":"POINT (20.00565 39.87534)","tp":"1","vrijeme0":"1939-04-07T00:00:00.000Z","vrijeme1":"1939-04-07T00:00:00.000Z","tv":"1","opis":"Саранда (Zogaj) >> Porto Edda","izvor":"Италијанска окупациона управа 1939 (по ћерки Б. Мусолинија) | N. Clayer (2009), EFA, n. 41","tacke":"[20.00565,39.87534]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (19.59475 41.8136)","prostorno2":"POINT (19.59475 41.8136)","tp":"1","vrijeme0":"1924-06-16T00:00:00.000Z","vrijeme1":"1924-06-16T00:00:00.000Z","tv":"1","opis":"Свети Јован Медовски >> Wilson","izvor":"Одлука Савета министара владе Фан Нолија 1924 (AQSh F. 252, v. 1924, d. 167) | N. Clayer (2009), EFA, §6","tacke":"[19.59475,41.8136]","tacke0":"Point"},{"vrsta":"6","podvrsta":"2","razred":"0","prostorno":"POINT (19.5939 41.81297)","prostorno2":"POINT (19.5939 41.81297)","tp":"1","vrijeme0":"1925-01-01T00:00:00.000Z","vrijeme1":"1925-01-01T00:00:00.000Z","tv":"1","opis":"Wilson >> Shëngjin","izvor":"Повратак назива након пада владе Фан Нолија (без промене сопства) | N. Clayer (2009), EFA, §6","tacke":"[19.5939,41.81297]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (19.91475 40.80477)","prostorno2":"POINT (19.91475 40.80477)","tp":"1","vrijeme0":"1950-01-01T00:00:00.000Z","vrijeme1":"1950-01-01T00:00:00.000Z","tv":"1","opis":"Кучова >> Qyteti Stalin","izvor":"Комунистичко преименовање 1950 | N. Clayer (2009), EFA, §27","tacke":"[19.91475,40.80477]","tacke0":"Point"},{"vrsta":"6","podvrsta":"2","razred":"0","prostorno":"POINT (19.91392 40.80414)","prostorno2":"POINT (19.91392 40.80414)","tp":"1","vrijeme0":"1991-01-01T00:00:00.000Z","vrijeme1":"1991-01-01T00:00:00.000Z","tv":"1","opis":"Qyteti Stalin >> Kuçovë","izvor":"Враћање назива Kuçovë 1991 (без промене сопства) | N. Clayer (2009), EFA, §27","tacke":"[19.91392,40.80414]","tacke0":"Point"},{"vrsta":"2","podvrsta":"2","razred":"1","prostorno":"POINT (20.068 39.899)","prostorno2":"POINT (20.068 39.899)","tp":"1","vrijeme0":"1975-09-01T00:00:00.000Z","vrijeme1":"1975-09-01T00:00:00.000Z","tv":"1","opis":"Агиос Николаос >> Dritë","izvor":"Одлука Народне скупштине Албаније (септембар 1975, област Саранде — из грч. Haghios Nikolaos / Shën Koll) | N. Clayer (2009), EFA, §27, n. 45","tacke":"[20.068,39.899]","tacke0":"Point"}];

function normOpis(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

async function main() {
    console.log(`=== RENDER SHELL UVOZ: Nathalie Clayer 2009 (${ROWS.length} stavki) ${DRY_RUN ? '[DRY-RUN]' : ''} ===`);
    const pool = new Pool({
        connectionString: PROD_URL,
        ssl: PROD_URL.includes('localhost') ? false : { rejectUnauthorized: false }
    });
    const client = await pool.connect();

    try {
        const prodZapisi = (await client.query(`SELECT id, naziv, file_path FROM zapisi ORDER BY id`)).rows;
        const found = prodZapisi.find(r =>
            (r.file_path && /clayer_2009|albanisation_toponymes/i.test(r.file_path)) ||
            (r.naziv && /clayer|albanisation des toponymes/i.test(r.naziv))
        );
        if (!found) {
            throw new Error('Nije pronadjen zapis za Nathalie Clayer (2009)! Prvo otpremite Clayer_2009_Albanisation_Toponymes_Albanie_1920_1938.pdf kroz formu Записи.');
        }
        const prodZapisId = Number(found.id);
        console.log(`1. Pronadjen zapis na produkciji: id=${prodZapisId} ("${found.naziv}")`);

        const prodExisting = (await client.query(`SELECT opis, tacke0 FROM table_2`)).rows;
        const prodSet = new Set(prodExisting.map(r => `${normOpis(r.opis)}::${r.tacke0}`));

        const toInsert = [];
        let skipped = 0;
        for (const r of ROWS) {
            const key = `${normOpis(r.opis)}::${r.tacke0}`;
            if (prodSet.has(key)) { skipped++; continue; }
            prodSet.add(key);
            toInsert.push(r);
        }

        console.log(`2. Spremno za INSERT: ${toInsert.length} novih redova (preskoceno vec prisutnih: ${skipped})`);

        if (DRY_RUN) {
            console.log('\n[DRY-RUN] Nista nije upisano. Pokrenite bez --dry-run za stvarni uvoz.');
            return;
        }

        await client.query('BEGIN');
        await client.query(`SELECT setval(pg_get_serial_sequence('table_2', 'id'), COALESCE((SELECT MAX(id) FROM table_2), 0) + 1, false)`);

        for (const r of toInsert) {
            await client.query(
                `INSERT INTO table_2
                 (vrsta, podvrsta, razred, prostorno, prostorno2, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme, tacke, tacke0, zapis, stanje)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1, CURRENT_TIMESTAMP, 1, CURRENT_TIMESTAMP, $12, $13, $14, '1')`,
                [
                    r.vrsta, r.podvrsta, r.razred, r.prostorno, r.prostorno2 || r.prostorno,
                    r.tp || '1', r.vrijeme0, r.vrijeme1 || r.vrijeme0, r.tv || '1',
                    r.opis, r.izvor, r.tacke, r.tacke0, prodZapisId
                ]
            );
        }

        if (toInsert.length > 0) {
            await client.query(`UPDATE korisnik SET brojac_stavki = COALESCE(brojac_stavki, 0) + $1 WHERE id = 1`, [toInsert.length]);
        }

        await client.query('COMMIT');
        const totalProd = await client.query(`SELECT COUNT(*) AS cnt FROM table_2`);
        console.log(`\n=== NATHALIE CLAYER (2009) USPESNO UBACEN NA PRODUKCIJI ===`);
        console.log(`Uneto novih redova: ${toInsert.length}`);
        console.log(`Ukupno redova u table_2: ${totalProd.rows[0].cnt}`);
    } catch (e) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        console.error('GRESKA:', e.message);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

main();
