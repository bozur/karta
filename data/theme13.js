const { poolPromise, sql } = require('../db');

async function addTheme13() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 13 "природне знаменитости"...');

        const opis =
            'Карта природних знаменитости Балкана и шире: пећине и јаме, водопади и слапови, кањони и клисуре, ' +
            'крашка врела и извори, природна језера и мочваре, прерасти и необичне стене, планински врхови и видиковци, ' +
            'прашуме, резервати и ретки природни феномени. Поред типа природног облика (разред), места се могу претраживати ' +
            'према степену заштите (врста) и приступачности (подврста). Места првенствено духовног и народног значаја ' +
            '(свети извори, водице, дрва-записи) уносе се у тему „записи, црквишта и света места“. Помозите да сакупимо ' +
            'природне бисере — додајте знаменитости из свог краја!';

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'природне знаменитости')
            .input('opis', sql.NVarChar, opis)
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano)
                VALUES (13, @naziv, @opis, false)
                ON CONFLICT (id) DO UPDATE SET naziv = EXCLUDED.naziv, opis = EXCLUDED.opis
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(
            `SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 13))`
        );
        await new sql.Request(transaction)
            .input('themeId', sql.Int, themeId)
            .query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/13/0.png .. 8.png) - 100% међусобно искључиво
            { tip: 'razred', vrednost: 'пећина / јама' },
            { tip: 'razred', vrednost: 'водопад / слап' },
            { tip: 'razred', vrednost: 'кањон / клисура' },
            { tip: 'razred', vrednost: 'извор / врело' },
            { tip: 'razred', vrednost: 'језеро / мочвара' },
            { tip: 'razred', vrednost: 'прераст / стеновити облик' },
            { tip: 'razred', vrednost: 'врх / видиковац' },
            { tip: 'razred', vrednost: 'прашума / резерват' },
            { tip: 'razred', vrednost: 'природни феномен' },
            // vrsta (степен заштите — ортогонално за сваки разред)
            { tip: 'vrsta', vrednost: 'УНЕСКО / светска баштина' },
            { tip: 'vrsta', vrednost: 'национални парк / парк природе' },
            { tip: 'vrsta', vrednost: 'споменик природе / резерват' },
            { tip: 'vrsta', vrednost: 'без посебне заштите' },
            { tip: 'vrsta', vrednost: 'није одређено' },
            // podvrsta (приступачност — ортогонално за сваки разред)
            { tip: 'podvrsta', vrednost: 'уређено за посете' },
            { tip: 'podvrsta', vrednost: 'природно / слободан приступ' },
            { tip: 'podvrsta', vrednost: 'тешко доступно / дивље' },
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
        console.log('Theme 13 ("природне знаменитости") and options updated successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 13:', err);
        process.exit(1);
    }
}

addTheme13();
