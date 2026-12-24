const { poolPromise, sql } = require('../db');

async function addTheme10() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 10 "у потрази за Тројом"...');

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'у потрази за Тројом')
            .input('opis', sql.NVarChar, 'Истраживачка карта предложених локација Троје, античких назива, природних одлика, археолошких трагова, путања и предања. У пољу за претрагу описа можете укуцати назив теорије (нпр. Скадар, Габела, Епир, Хисарлик, Панонија, Енглеска) да бисте издвојили повезане ставке. Унесите нове трагове и дајте своја мишљења!')
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano)
                VALUES (10, @naziv, @opis, false)
                ON CONFLICT (id) DO UPDATE SET naziv = EXCLUDED.naziv, opis = EXCLUDED.opis
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(`SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 10))`);
        await new sql.Request(transaction).input('themeId', sql.Int, themeId).query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/10/0.png .. 5.png) - 100% међусобно искључиво
            { tip: 'razred', vrednost: 'Троја' },
            { tip: 'razred', vrednost: 'назив' },
            { tip: 'razred', vrednost: 'природна одлика' },
            { tip: 'razred', vrednost: 'археолошки траг' },
            { tip: 'razred', vrednost: 'путања' },
            { tip: 'razred', vrednost: 'предање' },
            // vrsta (100% ортогонално за сваки разред)
            { tip: 'vrsta', vrednost: 'стварно на терену' },
            { tip: 'vrsta', vrednost: 'претпоставка' },
            // podvrsta: празно (као код теме 3)
        ];

        for (let i = 0; i < options.length; i++) {
            const opt = options[i];
            const redosled = options.filter((o, idx) => o.tip === opt.tip && idx < i).length;
            await new sql.Request(transaction)
                .input('tema_id', sql.Int, themeId)
                .input('tip', sql.NVarChar, opt.tip)
                .input('redosled', sql.Int, redosled)
                .input('vrednost', sql.NVarChar, opt.vrednost)
                .query('INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost) VALUES (@tema_id, @tip, @redosled, @vrednost)');
        }

        await transaction.commit();
        console.log('Theme 10 ("у потрази за Тројом") and options updated successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 10:', err);
        process.exit(1);
    }
}

addTheme10();
