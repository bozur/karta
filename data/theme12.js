const { poolPromise, sql } = require('../db');

async function addTheme12() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 12 "записи, црквишта и света места"...');

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'записи, црквишта и света места')
            .input('opis', sql.NVarChar, 'Народно памћење и светиње на карти: дрва-записи, стара црквишта и манастиришта, оброчни крстови, свети извори и водице, света брда, древна светилишта и предања. Помозите да сачувамо записе и стара црквишта од заборава – унесите места из свог краја!')
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano)
                VALUES (12, @naziv, @opis, false)
                ON CONFLICT (id) DO UPDATE SET naziv = EXCLUDED.naziv, opis = EXCLUDED.opis
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(`SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 12))`);
        await new sql.Request(transaction).input('themeId', sql.Int, themeId).query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/12/0.png .. 5.png) - 100% међусобно искључиво
            { tip: 'razred', vrednost: 'дрво-запис' },
            { tip: 'razred', vrednost: 'црквиште / манастириште' },
            { tip: 'razred', vrednost: 'оброчни крст / свети камен' },
            { tip: 'razred', vrednost: 'свети извор / водица' },
            { tip: 'razred', vrednost: 'свето брдо / светилиште' },
            { tip: 'razred', vrednost: 'предање / литија' },
            // vrsta (100% ортогонално за сваки разред)
            { tip: 'vrsta', vrednost: 'постоји на терену' },
            { tip: 'vrsta', vrednost: 'нестало / само у сећању' },
            // podvrsta: празно (као код тема 3, 10 и 11)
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
        console.log('Theme 12 ("записи, црквишта и света места") and options updated successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 12:', err);
        process.exit(1);
    }
}

addTheme12();
