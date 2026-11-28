const { poolPromise, sql } = require('../db');

async function addTheme8() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 8 "стећци"...');

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'стећци')
            .input('opis', sql.NVarChar, 'Средњовековна гробља и појединачни стећци на Балкану')
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano)
                VALUES (8, @naziv, @opis, false)
                ON CONFLICT (id) DO UPDATE SET naziv = EXCLUDED.naziv, opis = EXCLUDED.opis
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(`SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 8))`);
        await new sql.Request(transaction).input('themeId', sql.Int, themeId).query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/8/0.png, 1.png)
            { tip: 'razred', vrednost: 'гробље' },
            { tip: 'razred', vrednost: 'појединачни' },
            // vrsta (особеност)
            { tip: 'vrsta', vrednost: 'са натписом' },
            { tip: 'vrsta', vrednost: 'украшени' },
            { tip: 'vrsta', vrednost: 'неукрашени' },
            { tip: 'vrsta', vrednost: 'није одређено' },
            // podvrsta (очуваност)
            { tip: 'podvrsta', vrednost: 'очувано' },
            { tip: 'podvrsta', vrednost: 'оштећено' },
            { tip: 'podvrsta', vrednost: 'у траговима' },
            { tip: 'podvrsta', vrednost: 'није одређено' },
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
        console.log('Theme 8 ("стећци") and options added successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 8:', err);
        process.exit(1);
    }
}

addTheme8();
