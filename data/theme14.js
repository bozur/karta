const { poolPromise, sql } = require('../db');

async function addTheme14() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 14 "србске битке"...');

        const opis =
            'Карта србских битака кроз векове — од раног средњег века и Немањића, преко устанака и ратова за ' +
            'ослобођење, Балканских ратова, Првог и Другог светског рата до сукоба крајем XX века. ' +
            'Поље „број“ означава процењени број србских бораца у бици (детаљи о снагама противника, губицима и току ' +
            'битке наводе се у опису, а литература и документи у пољима „извор“ и „запис“). ' +
            'Битке се претражују по исходу (разред: победа, пораз, неодлучено), противнику (врста), типу борбе ' +
            '(подврста) и временском опсегу. Укључите „прикажи као снимак“ са кораком „1 дан“ да бисте пратили више ' +
            'битака истовремено дуж фронта.';

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'србске битке')
            .input('opis', sql.NVarChar, opis)
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano, koristi_broj)
                VALUES (14, @naziv, @opis, false, true)
                ON CONFLICT (id) DO UPDATE SET
                    naziv = EXCLUDED.naziv,
                    opis = EXCLUDED.opis,
                    koristi_broj = EXCLUDED.koristi_broj
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(
            `SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 14))`
        );
        await new sql.Request(transaction)
            .input('themeId', sql.Int, themeId)
            .query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/14/0.png .. 2.png) - 100% међусобно искључиво (исход)
            { tip: 'razred', vrednost: 'победа' },
            { tip: 'razred', vrednost: 'пораз' },
            { tip: 'razred', vrednost: 'неодлучено' },
            // vrsta (противник по народима/снагама)
            { tip: 'vrsta', vrednost: 'Турци' },
            { tip: 'vrsta', vrednost: 'Бугари' },
            { tip: 'vrsta', vrednost: 'Маџари' },
            { tip: 'vrsta', vrednost: 'Хрвати' },
            { tip: 'vrsta', vrednost: 'Немци' },
            { tip: 'vrsta', vrednost: 'Аустроугари' },
            { tip: 'vrsta', vrednost: 'Млеци' },
            { tip: 'vrsta', vrednost: 'Римљани' },
            { tip: 'vrsta', vrednost: 'Ромеји / Грци' },
            { tip: 'vrsta', vrednost: 'Арбанаси' },
            { tip: 'vrsta', vrednost: 'Италијани' },
            { tip: 'vrsta', vrednost: 'остало' },
            // podvrsta (тип / карактер битке — ортогонално на исход, противника и време)
            { tip: 'podvrsta', vrednost: 'копнена битка на отвореном' },
            { tip: 'podvrsta', vrednost: 'опсада / одбрана града' },
            { tip: 'podvrsta', vrednost: 'устаничка / герилска борба' },
            { tip: 'podvrsta', vrednost: 'поморска / речна битка' },
            { tip: 'podvrsta', vrednost: 'ваздушна борба' },
            { tip: 'podvrsta', vrednost: 'није одређено' }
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
        console.log('Theme 14 ("србске битке") and options updated successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 14:', err);
        process.exit(1);
    }
}

addTheme14();
