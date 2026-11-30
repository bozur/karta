const { poolPromise, sql } = require('../db');

async function addTheme9() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 9 "мегалити"...');

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'мегалити')
            .input('opis', sql.NVarChar, 'Праисторијски и антички мегалитски споменици у Европи, Малој Азији и северној Африци')
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano)
                VALUES (9, @naziv, @opis, false)
                ON CONFLICT (id) DO UPDATE SET naziv = EXCLUDED.naziv, opis = EXCLUDED.opis
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(`SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 9))`);
        await new sql.Request(transaction).input('themeId', sql.Int, themeId).query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/9/0.png .. 4.png)
            { tip: 'razred', vrednost: 'долмени и гробнице' },
            { tip: 'razred', vrednost: 'клесане стене и светилишта' },
            { tip: 'razred', vrednost: 'мегалитски бедеми и куле' },
            { tip: 'razred', vrednost: 'менхири и кругови' },
            { tip: 'razred', vrednost: 'пирамиде' },
            // vrsta (очуваност)
            { tip: 'vrsta', vrednost: 'очувано' },
            { tip: 'vrsta', vrednost: 'оштећено' },
            { tip: 'vrsta', vrednost: 'у траговима' },
            { tip: 'vrsta', vrednost: 'није одређено' },
            // podvrsta (бројност)
            { tip: 'podvrsta', vrednost: 'појединачни' },
            { tip: 'podvrsta', vrednost: 'групни' },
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
        console.log('Theme 9 ("мегалити") and options added successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 9:', err);
        process.exit(1);
    }
}

addTheme9();
