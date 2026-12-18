/**
 * import_ro_carpathians_on_render.js
 *
 * Samostalna skripta za pokretanje DIREKTNO na Render Shell-u (produkcija)!
 * Ne zahteva lokalnu bazu — koristi iskljucivo produkcioni DATABASE_URL iz okruzenja.
 *
 * Pre pokretanja:
 *   1. Otpremiti Rumunija_Maramures_Karpati_Stef_Mihali_2025.pdf kroz formu Записи na produkciji (kao хајдук).
 *   2. Gurnuti ovu skriptu na Git i sacekati deploy.
 *   3. U Render Shell-u pokrenuti:
 *        node scraper/import_ro_carpathians_on_render.js --dry-run
 *        node scraper/import_ro_carpathians_on_render.js
 */

const { Pool } = require('pg');

const PROD_URL = process.env.DATABASE_URL;
const DRY_RUN = process.argv.includes('--dry-run');

if (!PROD_URL) {
    console.error('Nedostaje DATABASE_URL u okruzenju (pokrenite ovu skriptu u Render Shell-u)!');
    process.exit(1);
}

const ROWS = [{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.74561 47.34027)","prostorno2":"POINT (23.74561 47.34027)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Баба >> Baba","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din antrop. Baba < s. babă „femeie în vârstă” < v. sl. (bg., scr., ucr.) baba. ■ Cea mai probabilă etimologie este n. fam. Baba, propusă de Pătruț (1984). Acest num","tacke":"[23.74561,47.34027]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (24.2 47.86667)","prostorno2":"POINT (24.2 47.86667)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Бистра >> Bistra","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din hidronimul Bistra (< ucr. bystryj „iute, repede\"). ■ Fiind doar un cătun (al Petrovei), așezarea nu a figurat în documentele oficiale până în anul 1913, deși se","tacke":"[24.2,47.86667]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (24.66328 47.65527)","prostorno2":"POINT (24.66328 47.65527)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Борша >> Borşa","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din n.fam. Borșa (< n. pers. sl. Borša; sau din n. fam. Borș + suf. top. -a). ■ O ipoteză care s-a dovedit a fi fantezistă, dar a făcut carieră în secolul al XX-lea","tacke":"[24.66328,47.65527]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.39971 47.68344)","prostorno2":"POINT (23.39971 47.68344)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Бргау >> Bârgău","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din n. fam. Bârgău (< sl.). ■ În perioada medievală a fost considerat parte a satului Cicârlău, după cum dovedesc actele oficiale. Abia în secolul al XIX-lea se des","tacke":"[23.39971,47.68344]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.90494 47.74854)","prostorno2":"POINT (23.90494 47.74854)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Бреб >> Breb","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din n. top. Valea Brebilor > Breb (< s. breb „castor \" < sl. bebrŭ). ■ Numele vechi al localității a fost Valea Brebilor, ceea ce înseamnă că pentru a stabili etimo","tacke":"[23.90494,47.74854]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.42775 47.65871)","prostorno2":"POINT (23.42775 47.65871)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Бушаг >> Bușag","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din n.fam. Bușag(a) < n. pers. Bușa < bg. Buša sau ucr. buša + suf. -(e)ag(ă). ■ „După mărturiile istoriografilor unguri, în vechime, numele acestui sat a fost Buia","tacke":"[23.42775,47.65871]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.24101 47.45095)","prostorno2":"POINT (23.24101 47.45095)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Вичеа >> Vicea","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din antrop. Vicea. ■ „Petrovici (SCL, IV, 1953, p. 80) a încadrat pe Vicea printre toponimele provenite din adjective slave cu suf. -j-: sl. vĭlča „a lupului\"; deci","tacke":"[23.24101,47.45095]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.3088 47.55135)","prostorno2":"POINT (23.3088 47.55135)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Грдани >> Gârdani","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din n. grup gârdani < n.fam. Gârdan (cf. srb. Grdan, bg. Gărdan < adj. sl. gŭrdŭ „mândru\") + suf. -i (în loc de suf. -ești). ■ În primele atestări documentare sunt ","tacke":"[23.3088,47.55135]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.95 47.9)","prostorno2":"POINT (23.95 47.9)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Иза >> Iza (није уцртан ток него само тачка)","izvor":"Adelina Emilia Mihali (2025), Slavic toponymic connections in the Romanian Carpathian Mountains, Onoma 60, pp. 247–269 (DOI: 10.34158/ONOMA.60/2025/13)","tacke":"[23.95,47.9]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (24.9 47.36667)","prostorno2":"POINT (24.9 47.36667)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Илва Маре >> Ilva Mare","izvor":"Adelina Emilia Mihali (2025), Slavic toponymic connections in the Romanian Carpathian Mountains, Onoma 60, pp. 247–269 (DOI: 10.34158/ONOMA.60/2025/13)","tacke":"[24.9,47.36667]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (24.66667 47.31667)","prostorno2":"POINT (24.66667 47.31667)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Илва Мика >> Ilva Mică","izvor":"Adelina Emilia Mihali (2025), Slavic toponymic connections in the Romanian Carpathian Mountains, Onoma 60, pp. 247–269 (DOI: 10.34158/ONOMA.60/2025/13)","tacke":"[24.66667,47.31667]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.96961 47.78423)","prostorno2":"POINT (23.96961 47.78423)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Калинешти >> Călineşti","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din n. grup călinești < antrop. Călin (< bg. și sl. Kalin, Iordan, 1983; din Calinic, gr. Kallinikos „glorios, învingător\", DOR: 26-27) + suf. -ești. ■ În prezent, ","tacke":"[23.96961,47.78423]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.65317 47.51135)","prostorno2":"POINT (23.65317 47.51135)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Копалник-Деал >> Copalnic-Deal","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din Copalnic (vezi supra) + Deal (< subst. deal „ridicătură de teren; colină” < sl. dĕlŭ). Copalnic-Mănăștur","tacke":"[23.65317,47.51135]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.55536 47.56609)","prostorno2":"POINT (23.55536 47.56609)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Кулчеа >> Culcea","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din n.fam. Culce(r) (< subst. culcer, var. veche a lui clucer „boier însărcinat cu aprovizionarea curții domnești\" < sl. kliučarŭ „intendent”) + suf. top. -a. ■ Dup","tacke":"[23.55536,47.56609]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.93333 47.55)","prostorno2":"POINT (23.93333 47.55)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Купшени >> Cupşeni","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din numele de grup cupșeni < n.fam. Cupșa (< bg. Kupča) + suf. -eni. ■ În prima atestare documentară (1584), localitatea s-a numit Satul lui Cupșa (Kupsafalwa), iar","tacke":"[23.93333,47.55]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (24.25 47.78333)","prostorno2":"POINT (24.25 47.78333)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Леордина >> Leordina","izvor":"Adelina Emilia Mihali (2025), Slavic toponymic connections in the Romanian Carpathian Mountains, Onoma 60, pp. 247–269 (DOI: 10.34158/ONOMA.60/2025/13)","tacke":"[24.25,47.78333]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.96833 47.50541)","prostorno2":"POINT (23.96833 47.50541)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Либотин >> Libotin","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Probabil dintr-un antroponim de forma *Libot, având la bază un antroponim de origine slavă derivat cu suf. posesiv -in, cu sensul de „Satul lui Libot”. Un antroponi","tacke":"[23.96833,47.50541]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.3355 47.53996)","prostorno2":"POINT (23.3355 47.53996)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Лукачешти >> Lucăcești","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din n. grup lucăcești < n.fam. Lucaci(u) (< magh. Lukacs, srb.-cr. Lukač, v. DOR: 97; Iordan, 1983; derivat, la rândul său, din n. fam. Luca, nume biblic, din lat. ","tacke":"[23.3355,47.53996]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (24.8 47.38333)","prostorno2":"POINT (24.8 47.38333)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Магура Илвеи >> Măgura Ilvei","izvor":"Adelina Emilia Mihali (2025), Slavic toponymic connections in the Romanian Carpathian Mountains, Onoma 60, pp. 247–269 (DOI: 10.34158/ONOMA.60/2025/13)","tacke":"[24.8,47.38333]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.09587 47.51595)","prostorno2":"POINT (23.09587 47.51595)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Одешти >> Odești","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din n. grup odești < n.fam. Vodă (< subst. vodă „voievod\" < sl. (voje)voda) + suf. -ești (în împrumuturile vechi magh., -v- se pronunța ca -ṷ- semivocalic, deci ṷod","tacke":"[23.09587,47.51595]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.7079 47.46941)","prostorno2":"POINT (23.7079 47.46941)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Прелука Веке >> Preluca Veche","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din Preluca (< subst. prelucă „rariște, poiană mică înconjurată de dealuri, pe valea unei ape\" < ucr. preluka) + determinantul Veche (< adj. vechi, veche „care exis","tacke":"[23.7079,47.46941]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (24.81667 47.41667)","prostorno2":"POINT (24.81667 47.41667)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Родна >> Rodna","izvor":"Adelina Emilia Mihali (2025), Slavic toponymic connections in the Romanian Carpathian Mountains, Onoma 60, pp. 247–269 (DOI: 10.34158/ONOMA.60/2025/13)","tacke":"[24.81667,47.41667]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (24.21667 47.73333)","prostorno2":"POINT (24.21667 47.73333)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Розавлеа >> Rozavlea","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din supranumele rom. Grovazu (< adj. grozav „puternic, violent, mare”) > (sub influența ucr.) Hrozavu > adj. pos. Hrozavja > Hrozavlea > (prin afereză) Rozavlea. ■ ","tacke":"[24.21667,47.73333]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (24.17945 47.73741)","prostorno2":"POINT (24.17945 47.73741)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Салта >> Salta","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din hidronimul Sâlța sau n. top. (La) Sâlța, derivat din apelativul reg. înv. sâlță, cu sensul de „laț, cursă, capcană\" (< ucr. sylice, dim. din silo „laț\", Scriban","tacke":"[24.17945,47.73741]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.8808 47.51121)","prostorno2":"POINT (23.8808 47.51121)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Стоичени >> Stoiceni","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din numele de grup stoiceni < din antroponimul Stoica (< antrop. Stoi < sl. stoiti, cf. srb. Stoj + suf. -ca, DOR: 376) + suf. -eni. În județul Maramureș, 845 de pe","tacke":"[23.8808,47.51121]","tacke0":"Point"},{"vrsta":"0","podvrsta":"2","razred":"1","prostorno":"POINT (23.75 47.51667)","prostorno2":"POINT (23.75 47.51667)","tp":"1","vrijeme0":"1000-01-01T00:00:00.000Z","vrijeme1":"1000-01-01T00:00:00.000Z","tv":"0","opis":"Чернешти >> Cerneşti","izvor":"Dorin Ștef (2016/2023), Dicționar etimologic al localităților din județul Maramureș — Din adj. cerna „negru” (< sl. črŭnŭ „negru\"), din vechea denumire Capela Neagră (Cherna Kapalnak) > Satul Cerna (Charnafalva) > Cernești (< pseudo n.fam. Cerna + su","tacke":"[23.75,47.51667]","tacke0":"Point"}];

function normOpis(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

async function main() {
    console.log(`=== RENDER SHELL UVOZ: Maramures & Karpati (${ROWS.length} stavki) ${DRY_RUN ? '[DRY-RUN]' : ''} ===`);
    const pool = new Pool({
        connectionString: PROD_URL,
        ssl: PROD_URL.includes('localhost') ? false : { rejectUnauthorized: false }
    });
    const client = await pool.connect();

    try {
        const prodZapisi = (await client.query(`SELECT id, naziv, file_path FROM zapisi ORDER BY id`)).rows;
        const found = prodZapisi.find(r =>
            (r.file_path && /maramures_karpati_stef_mihali/i.test(r.file_path)) ||
            (r.naziv && /марамуреш.*карпати|stef.*mihali|dorin.*mihali/i.test(r.naziv))
        );
        if (!found) {
            throw new Error('Nije pronadjen zapis za Maramures/Karpati! Prvo otpremite Rumunija_Maramures_Karpati_Stef_Mihali_2025.pdf kroz formu Записи.');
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
                    r.tp || '1', r.vrijeme0, r.vrijeme1 || r.vrijeme0, r.tv || '0',
                    r.opis, r.izvor, r.tacke, r.tacke0, prodZapisId
                ]
            );
        }

        if (toInsert.length > 0) {
            await client.query(`UPDATE korisnik SET brojac_stavki = COALESCE(brojac_stavki, 0) + $1 WHERE id = 1`, [toInsert.length]);
        }

        await client.query('COMMIT');
        const totalProd = await client.query(`SELECT COUNT(*) AS cnt FROM table_2`);
        console.log(`\n=== MARAMURES & KARPATI USPESNO UBACENI NA PRODUKCIJI ===`);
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
