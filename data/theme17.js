const { poolPromise, sql } = require('../db');

async function addTheme17() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 17 "Римско царство"...');

        const opis =
            'Карта Римског царства кроз више од два миленијума — од доба Републике и раног Царства, преко Касне антике ' +
            'и Тетрархије, све до Ромејског царства 1354. године, без вештачког прекида на „Византију“. Просторни досег ' +
            'Царства оцртавају линије лимеса, путева и распоред античких градова, палата, храмова, арена, утврђења, рудника, ' +
            'терми и места рођења царева (са посебним освртом на преко 18 царева рођених на Балкану). У претрази описа ' +
            'укуцајте „цар“ да издвојите све цареве, или назив пута/места (нпр. „Via“, „Сирмијум“, „Наисус“), а укључите и ' +
            'слој Догађаји за преглед кључних историјских прекретница на истој карти. Приликом уноса нових ставки (подржане ' +
            'су и године п. н. е.): за престонице уписати „од“ = оснивање/почетак статуса, „до“ = крај престоничког статуса ' +
            '(са тачним годинама у опису); за градове, грађевине, путеве, лимес и руднике „од“ = година настанка/изградње, ' +
            '„до“ = крај античког/ромејског периода или иста година; за цареве „од“ = година рођења, „до“ = година смрти, ' +
            'уз обавезну реч „цар“ и године владавине у опису.';

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'Римско царство')
            .input('opis', sql.NVarChar, opis)
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano, koristi_broj)
                VALUES (17, @naziv, @opis, false, false)
                ON CONFLICT (id) DO UPDATE SET
                    naziv = EXCLUDED.naziv,
                    opis = EXCLUDED.opis,
                    koristi_broj = EXCLUDED.koristi_broj
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(
            `SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 17))`
        );
        await new sql.Request(transaction)
            .input('themeId', sql.Int, themeId)
            .query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/17/0.png .. 6.png) - 100% међусобно искључиво
            { tip: 'razred', vrednost: 'престоница' },
            { tip: 'razred', vrednost: 'град / насеље' },
            { tip: 'razred', vrednost: 'палата / храм / арена' },
            { tip: 'razred', vrednost: 'пут / мост / аквадукт' },
            { tip: 'razred', vrednost: 'лимес / каструм / утврђење' },
            { tip: 'razred', vrednost: 'цар (место рођења)' },
            { tip: 'razred', vrednost: 'рудник / терме / остало' },
            // vrsta (100% искључиво — време настанка / рођења)
            { tip: 'vrsta', vrednost: 'Република и рано Царство (до 284)' },
            { tip: 'vrsta', vrednost: 'Касна антика / Тетрархија (284–610)' },
            { tip: 'vrsta', vrednost: 'Ромејско царство (610–1354)' },
            // podvrsta (100% ортогонално — данашње стање на терену)
            { tip: 'podvrsta', vrednost: 'сачувано / видљиви остаци' },
            { tip: 'podvrsta', vrednost: 'оштећено / делимично под земљом' },
            { tip: 'podvrsta', vrednost: 'нестало / само у изворима' }
        ];

        for (let i = 0; i < options.length; i++) {
            const opt = options[i];
            const redosled = options.filter((o, idx) => o.tip === opt.tip && idx < i).length;
            await new sql.Request(transaction)
                .input('tema_id', sql.Int, themeId)
                .input('tip', sql.NVarChar, opt.tip)
                .input('redosled', sql.Int, redosled)
                .input('vrednost', sql.NVarChar, opt.vrednost)
                .query(
                    'INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost) VALUES (@tema_id, @tip, @redosled, @vrednost)'
                );
        }

        await transaction.commit();
        console.log('Theme 17 ("Римско царство") and options updated successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 17:', err);
        process.exit(1);
    }
}

addTheme17();
