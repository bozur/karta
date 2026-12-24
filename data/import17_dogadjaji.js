/**
 * Import key historical events of the Roman & Eastern Roman (Byzantine) Empire (753 BC – 1354 AD)
 * into the "dogadjaji" table under user "хајдук".
 *
 * Usage:
 *   node data/import17_dogadjaji.js [--dry-run]
 */
const { poolPromise, sql } = require('../db');

const EVENTS = [
    {
        pocetak: '-0753-04-21', kraj: '-0753-04-21',
        koordinate: 'POINT (12.4853 41.8892)',
        opis: 'Оснивање Рима — према античкој традицији, Ромул оснива град Рим на брежуљку Палатин, чиме почиње римско рачунање времена (Ab Urbe Condita).',
        izvor: 'https://sr.wikipedia.org/wiki/Оснивање_Рима'
    },
    {
        pocetak: '-0509-01-01', kraj: '-0509-12-31',
        koordinate: 'POINT (12.4853 41.8925)',
        opis: 'Оснивање Римске републике — свргавањем последњег краља Тарквинија Охолог успостављена је Република са Сенатом и двојицом годишње бираних конзула.',
        izvor: 'https://sr.wikipedia.org/wiki/Римска_република'
    },
    {
        pocetak: '-0202-10-19', kraj: '-0202-10-19',
        koordinate: 'POINT (9.4500 36.2833)',
        opis: 'Битка код Заме — Сципион Африканац поразио Ханибала у Северној Африци, чиме је окончан Други пунски рат и Рим постао водећа сила западног Средоземља.',
        izvor: 'https://sr.wikipedia.org/wiki/Битка_код_Заме'
    },
    {
        pocetak: '-0146-01-01', kraj: '-0146-12-31',
        koordinate: 'POINT (10.3233 36.8528)',
        opis: 'Пад Картагине и Коринта — завршетком Трећег пунског и Ахајског рата Рим оснива провинције Африку и Македонију и успоставља превласт над читавим Средоземљем.',
        izvor: 'https://sr.wikipedia.org/wiki/Трећи_пунски_рат'
    },
    {
        pocetak: '-0044-03-15', kraj: '-0044-03-15',
        koordinate: 'POINT (12.4768 41.8954)',
        opis: 'Убиство Гаја Јулија Цезара на Мартовске иде у Риму — завера сенатора покренула је завршне грађанске ратове који су довели до краја Римске републике.',
        izvor: 'https://sr.wikipedia.org/wiki/Атентат_на_Јулија_Цезара'
    },
    {
        pocetak: '-0031-09-02', kraj: '-0031-09-02',
        koordinate: 'POINT (20.7667 38.9500)',
        opis: 'Поморска битка код Акција — Октавијан и Агрипа поразили Марка Антонија и Клеопатру; припајањем Египта Октавијан постаје једини господар римског света.',
        izvor: 'https://sr.wikipedia.org/wiki/Битка_код_Акција'
    },
    {
        pocetak: '-0027-01-16', kraj: '-0027-01-16',
        koordinate: 'POINT (12.4853 41.8925)',
        opis: 'Успостављање Принципата — Сенат додељује Октавијану титулу Август, чиме формално почиње Римско царство и двовековни период мира и процвата (Pax Romana).',
        izvor: 'https://sr.wikipedia.org/wiki/Октавијан_Август'
    },
    {
        pocetak: '0006-01-01', kraj: '0009-12-31',
        koordinate: 'POINT (19.6122 44.9764)',
        opis: 'Батонов (Велики илирски) устанак у Панонији и Далмацији — најтежи рат Римског царства после Пунских ратова; угушио га Тиберије, након чега је учвршћен Подунавски лимес.',
        izvor: 'https://sr.wikipedia.org/wiki/Батонов_устанак'
    },
    {
        pocetak: '0009-09-01', kraj: '0009-09-11',
        koordinate: 'POINT (8.1286 52.4067)',
        opis: 'Битка у Теутобуршкој шуми — Арминије уништио три римске легије под Варом, чиме је Рајна за векове учвршћена као северозападна граница Римског царства.',
        izvor: 'https://sr.wikipedia.org/wiki/Битка_у_Теутобуршкој_шуми'
    },
    {
        pocetak: '0079-08-24', kraj: '0079-08-25',
        koordinate: 'POINT (14.4260 40.8210)',
        opis: 'Ерупција Везува — вулкански пепео и пирокластични токови затрпали су Помпеју, Херкуланум и Стабије, сачувавши их као временску капсулу римске цивилизације.',
        izvor: 'https://sr.wikipedia.org/wiki/Ерупција_Везува_79.'
    },
    {
        pocetak: '0101-01-01', kraj: '0106-12-31',
        koordinate: 'POINT (22.6675 44.6239)',
        opis: 'Трајанови дачки ратови — цар Трајан гради пут кроз Ђердап и Трајанов мост преко Дунава, побеђује Децебала и оснива богату провинцију Дакију.',
        izvor: 'https://sr.wikipedia.org/wiki/Дачки_ратови'
    },
    {
        pocetak: '0117-01-01', kraj: '0117-08-08',
        koordinate: null,
        opis: 'Највећи територијални досег Римског царства — на крају владавине цара Трајана Царство се простире од Британије и Атлантика до Месопотамије и Персијског залива.',
        izvor: 'https://sr.wikipedia.org/wiki/Римско_царство'
    },
    {
        pocetak: '0122-01-01', kraj: '0128-12-31',
        koordinate: 'POINT (-2.3310 55.0130)',
        opis: 'Изградња Хадријановог зида у Британији — цар Хадријан напушта политику бесконачног ширења и подиже трајне утврђене границе (лимесе) широм Царства.',
        izvor: 'https://sr.wikipedia.org/wiki/Хадријанов_зид'
    },
    {
        pocetak: '0212-01-01', kraj: '0212-12-31',
        koordinate: 'POINT (12.4853 41.8925)',
        opis: 'Constitutio Antoniniana (Каракалин едикт) — цар Каракала додељује римско грађанско право свим слободним становницима читавог Римског царства.',
        izvor: 'https://sr.wikipedia.org/wiki/Каракалин_едикт'
    },
    {
        pocetak: '0268-01-01', kraj: '0268-12-31',
        koordinate: 'POINT (21.8954 43.3260)',
        opis: 'Битка код Наисуса — римска војска под царем Клаудијем II Готским (и Аурелијаном) наноси тежак пораз великој готској коалицији и спасава балканске провинције.',
        izvor: 'https://sr.wikipedia.org/wiki/Битка_код_Наисуса'
    },
    {
        pocetak: '0284-11-20', kraj: '0293-03-01',
        koordinate: 'POINT (29.9408 40.7654)',
        opis: 'Диоклецијанове реформе и Тетрархија — цар Диоклецијан окончава кризу III века и дели управу Царства на четворицу владара са престоницама у Никомедији, Сирмијуму, Милану и Триру.',
        izvor: 'https://sr.wikipedia.org/wiki/Тетрархија'
    },
    {
        pocetak: '0312-10-28', kraj: '0312-10-28',
        koordinate: 'POINT (12.4670 41.9355)',
        opis: 'Битка код Милвијског моста — цар Константин Велики, рођен у Наисусу, побеђује Максенција под знамењем хришћанског монограма и постаје господар Запада.',
        izvor: 'https://sr.wikipedia.org/wiki/Битка_код_Милвијског_моста'
    },
    {
        pocetak: '0313-02-01', kraj: '0313-06-13',
        koordinate: 'POINT (9.1900 45.4642)',
        opis: 'Милански едикт — цареви Константин Велики и Лициније проглашавају верску равноправност и окончавају прогоне хришћана у Римском царству.',
        izvor: 'https://sr.wikipedia.org/wiki/Милански_едикт'
    },
    {
        pocetak: '0325-05-20', kraj: '0325-07-25',
        koordinate: 'POINT (29.7211 40.4286)',
        opis: 'Први васељенски сабор у Никеји — сазвао га цар Константин Велики ради јединства хришћанске цркве; усвојен Никејски символ вере и правило прославе Васкрса.',
        izvor: 'https://sr.wikipedia.org/wiki/Први_васељенски_сабор'
    },
    {
        pocetak: '0330-05-11', kraj: '0330-05-11',
        koordinate: 'POINT (28.9784 41.0082)',
        opis: 'Оснивање и свечано посвећење Цариграда (Новог Рима) — цар Константин Велики преноси тежиште Римског царства на Босфор, где ће престоница трајати преко хиљаду година.',
        izvor: 'https://sr.wikipedia.org/wiki/Цариград'
    },
    {
        pocetak: '0378-08-09', kraj: '0378-08-09',
        koordinate: 'POINT (26.5557 41.6772)',
        opis: 'Битка код Хадријанопоља — Готи поразили источноримску војску, а цар Валенс погинуо; преломни тренутак Велике сеобе народа на Балкану.',
        izvor: 'https://sr.wikipedia.org/wiki/Битка_код_Хадријанопоља_(378)'
    },
    {
        pocetak: '0395-01-17', kraj: '0395-01-17',
        koordinate: 'POINT (9.1900 45.4642)',
        opis: 'Подела Римског царства на Западно и Источно — након смрти цара Теодосија I у Милану, Царство се трајно административно дели између његових синова Хонорија и Аркадија.',
        izvor: 'https://sr.wikipedia.org/wiki/Теодосије_I'
    },
    {
        pocetak: '0476-09-04', kraj: '0476-09-04',
        koordinate: 'POINT (12.2035 44.4184)',
        opis: 'Пад Западног римског царства — Одоакар свргава Ромула Августула у Равени и шаље царске инсигније у Цариград; Римско царство наставља континуитет на Истоку.',
        izvor: 'https://sr.wikipedia.org/wiki/Пад_Западног_римског_царства'
    },
    {
        pocetak: '0529-04-07', kraj: '0534-11-16',
        koordinate: 'POINT (28.9784 41.0082)',
        opis: 'Јустинијанов законик (Corpus Juris Civilis) — цар Јустинијан I кодификује целокупно римско право, које постаје темељ европске и светске правне традиције.',
        izvor: 'https://sr.wikipedia.org/wiki/Corpus_juris_civilis'
    },
    {
        pocetak: '0537-12-27', kraj: '0537-12-27',
        koordinate: 'POINT (28.9802 41.0086)',
        opis: 'Освећење Аја Софије у Цариграду — цар Јустинијан I отвара саборни храм Премудрости Божије, архитектонски врхунац раноромејског градитељства.',
        izvor: 'https://sr.wikipedia.org/wiki/Аја_Софија'
    },
    {
        pocetak: '0610-10-05', kraj: '0628-02-28',
        koordinate: 'POINT (28.9784 41.0082)',
        opis: 'Владавина и реформе цара Ираклија — преображај касноантичке државе у средњовековно Ромејско царство, победа над Сасанидском Персијом и увођење грчког као службеног језика.',
        izvor: 'https://sr.wikipedia.org/wiki/Ираклије'
    },
    {
        pocetak: '0717-08-15', kraj: '0718-08-15',
        koordinate: 'POINT (28.9231 41.0192)',
        opis: 'Велика арапска опсада Цариграда — цар Лав III Исавријанац уз помоћ Теодосијевих зидова и грчке ватре одбија омејадску флоту и војску, зауставивши арапски продор у Европу.',
        izvor: 'https://sr.wikipedia.org/wiki/Опсада_Цариграда_(717—718)'
    },
    {
        pocetak: '1054-07-16', kraj: '1054-07-16',
        koordinate: 'POINT (28.9802 41.0086)',
        opis: 'Велики раскол хришћанске цркве — узајамно изопштење Рима и Цариграда у Аја Софији трајно раздваја Православну и Римокатоличку цркву.',
        izvor: 'https://sr.wikipedia.org/wiki/Велики_раскол'
    },
    {
        pocetak: '1071-08-26', kraj: '1071-08-26',
        koordinate: 'POINT (42.5390 39.1460)',
        opis: 'Битка код Манцикерта — Турци Селџуци поразили ромејског цара Романа IV Диогена, што је отворило унутрашњост Мале Азије селџучком насељавању.',
        izvor: 'https://sr.wikipedia.org/wiki/Битка_код_Манцикерта'
    },
    {
        pocetak: '1204-04-13', kraj: '1261-07-25',
        koordinate: 'POINT (28.9784 41.0082)',
        opis: 'Четврти крсташки рат и обнова Цариграда — крсташи заузимају и пљачкају Цариград 1204; Ромејско царство опстаје у Никеји док Михаило VIII Палеолог не ослободи престоницу 1261.',
        izvor: 'https://sr.wikipedia.org/wiki/Пад_Цариграда_(1204)'
    },
    {
        pocetak: '1354-03-02', kraj: '1354-03-02',
        koordinate: 'POINT (26.6708 40.4139)',
        opis: 'Османско заузимање Галипоља — после разорног земљотреса Османлије се трајно учвршћују на европском тлу, чиме се завршава епоха Ромејског царства као регионалне силе.',
        izvor: 'https://sr.wikipedia.org/wiki/Пад_Галипоља'
    }
];

function normalizeTimestamp(raw, isEnd) {
    if (!raw) return null;
    const str = String(raw).trim();
    const m = str.match(/^(-)?(\d{1,4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) throw new Error(`Неисправан формат датума: "${raw}"`);
    const isBC = Boolean(m[1]);
    const y = String(parseInt(m[2], 10)).padStart(4, '0');
    const mo = String(parseInt(m[3], 10)).padStart(2, '0');
    const d = String(parseInt(m[4], 10)).padStart(2, '0');
    const time = isEnd ? '23:59:59' : '00:00:00';
    return isBC ? `${y}-${mo}-${d} ${time} BC` : `${y}-${mo}-${d} ${time}+00`;
}

async function importRomanEvents() {
    const dryRun = process.argv.includes('--dry-run');

    if (dryRun) {
        console.log(`[DRY-RUN] Validating ${EVENTS.length} Roman Empire events...`);
        let bcCount = 0;
        for (let i = 0; i < EVENTS.length; i++) {
            const ev = EVENTS[i];
            const p0 = normalizeTimestamp(ev.pocetak, false);
            const p1 = normalizeTimestamp(ev.kraj || ev.pocetak, true);
            if (p0.endsWith('BC')) bcCount++;
            if (!ev.opis || ev.opis.length < 10 || ev.opis.length > 500) {
                throw new Error(`Неисправан опис за догађај #${i + 1}`);
            }
            if (!ev.izvor || !/^https?:\/\//i.test(ev.izvor)) {
                throw new Error(`Неисправан извор за догађај #${i + 1}`);
            }
            if (i < 5 || i === EVENTS.length - 1) {
                console.log(`  #${i + 1}: ${p0} .. ${p1} | ${ev.koordinate || 'NULL'} | ${ev.opis.slice(0, 60)}...`);
            }
        }
        console.log(`[DRY-RUN] Done. Total=${EVENTS.length}, BC=${bcCount}, Invalid=0`);
        process.exit(0);
    }

    try {
        const pool = await poolPromise;
        const uRes = await new sql.Request().query(
            "SELECT id, korisnik FROM korisnik WHERE LOWER(korisnik) IN ('hajduk', 'хајдук') ORDER BY id LIMIT 1"
        );
        const hajdukId = uRes.recordset.length > 0 ? uRes.recordset[0].id : 1;

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        // Sync sequence so new events always get IDs strictly after existing production events
        await new sql.Request(transaction).query(
            `SELECT setval(pg_get_serial_sequence('dogadjaji', 'id'), COALESCE((SELECT MAX(id) FROM dogadjaji), 1), (SELECT COUNT(*) > 0 FROM dogadjaji))`
        );

        let inserted = 0;
        let skipped = 0;
        const insertedIds = [];

        for (const ev of EVENTS) {
            const p0 = normalizeTimestamp(ev.pocetak, false);
            const p1 = normalizeTimestamp(ev.kraj || ev.pocetak, true);

            const existsRes = await new sql.Request(transaction)
                .input('opis', sql.NVarChar, ev.opis)
                .query('SELECT id FROM dogadjaji WHERE opis = @opis LIMIT 1');

            if (existsRes.recordset.length > 0) {
                skipped++;
                continue;
            }

            const req = new sql.Request(transaction);
            req.input('opis', sql.NVarChar, ev.opis);
            req.input('pocetak', sql.NVarChar, p0);
            req.input('kraj', sql.NVarChar, p1);
            req.input('izvor', sql.NVarChar, ev.izvor);
            req.input('korisnik_id', sql.Int, hajdukId);
            req.input('koordinate', sql.NVarChar, ev.koordinate || null);
            req.input('stanje', sql.NVarChar, '1');
            req.input('odobrio', sql.Int, hajdukId);

            const insRes = await req.query(`
                INSERT INTO dogadjaji (opis, pocetak, kraj, izvor, korisnik_id, zapis, koordinate, stanje, odobrio, odobrio_vrijeme, unos)
                VALUES (@opis, @pocetak::timestamptz, @kraj::timestamptz, @izvor, @korisnik_id, NULL, @koordinate, @stanje, @odobrio, NOW(), NOW())
                RETURNING id
            `);
            if (insRes.recordset && insRes.recordset[0]) {
                insertedIds.push(insRes.recordset[0].id);
            }
            inserted++;
        }

        if (inserted > 0) {
            await new sql.Request(transaction)
                .input('userId', sql.Int, hajdukId)
                .input('inc', sql.Int, inserted)
                .query('UPDATE korisnik SET brojac_dogadjaja = COALESCE(brojac_dogadjaja, 0) + @inc WHERE id = @userId');
        }

        await transaction.commit();
        const idRange = insertedIds.length > 0 ? `, ids=${insertedIds[0]}..${insertedIds[insertedIds.length - 1]}` : '';
        console.log(`dogadjaji import completed: inserted=${inserted}, skipped=${skipped}${idRange} (korisnik_id=${hajdukId}).`);
        process.exit(0);
    } catch (err) {
        console.error('Error importing Roman events:', err);
        process.exit(1);
    }
}

importRomanEvents();
