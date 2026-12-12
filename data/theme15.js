const { poolPromise, sql } = require('../db');

async function addTheme15() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 15 "знаменити Срби"...');

        const opis =
            'Карта знаменитих Срба кроз историју — владара и државника, војсковођа и јунака, духовника и светитеља, ' +
            'научника и проналазача, књижевника, уметника, просветитеља и задужбинара. ' +
            'Тачка на карти означава место рођења (или главно место деловања уз ознаку „просторно: неодређено“ када место ' +
            'рођења није поуздано познато), док временски опсег („од“ – „до“) представља датум рођења и смрти. ' +
            'Личности се претражују по области деловања (разред), вероисповести / традицији (врста) и значају (подврста: ' +
            'светски или народни). Укључите „прикажи као снимак“ да видите који су знаменити Срби живели у исто време.';

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'знаменити Срби')
            .input('opis', sql.NVarChar, opis)
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano, koristi_broj)
                VALUES (15, @naziv, @opis, false, false)
                ON CONFLICT (id) DO UPDATE SET
                    naziv = EXCLUDED.naziv,
                    opis = EXCLUDED.opis,
                    koristi_broj = EXCLUDED.koristi_broj
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(
            `SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 15))`
        );
        await new sql.Request(transaction)
            .input('themeId', sql.Int, themeId)
            .query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/15/0.png .. 6.png) - 100% међусобно искључиво (област деловања)
            { tip: 'razred', vrednost: 'владар / државник' },
            { tip: 'razred', vrednost: 'војсковођа / јунак' },
            { tip: 'razred', vrednost: 'духовник / светитељ' },
            { tip: 'razred', vrednost: 'научник / проналазач' },
            { tip: 'razred', vrednost: 'књижевник' },
            { tip: 'razred', vrednost: 'уметник' },
            { tip: 'razred', vrednost: 'просветитељ / задужбинар' },
            // vrsta (вероисповест / традиција — ортогонално на разред и време)
            { tip: 'vrsta', vrednost: 'православни' },
            { tip: 'vrsta', vrednost: 'римокатолички' },
            { tip: 'vrsta', vrednost: 'исламски' },
            { tip: 'vrsta', vrednost: 'остало / није одређено' },
            // podvrsta (значај — ортогонално на разред, врсту и време)
            { tip: 'podvrsta', vrednost: 'светски' },
            { tip: 'podvrsta', vrednost: 'народни' }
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
        console.log('Theme 15 ("знаменити Срби") and options updated successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 15:', err);
        process.exit(1);
    }
}

addTheme15();
