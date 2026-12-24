const { poolPromise, sql } = require('../db');

async function addTheme16() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 16 "србске цркве и манастири"...');

        const opis =
            'Карта србских цркава и манастира кроз векове — где и када су подизане светиње од раног средњег века и ' +
            'Немањића до савременог доба и расејања. Временски опсег („од“ – „до“) означава период подизања светиње ' +
            '(или годину куповине и освећења за храмове преузете у расејању). Када тачна година није поуздано позната, ' +
            'унета је оквирна година уз ознаку „временски: неодређено“ (tv=0). Светиње се претражују по типу (разред: ' +
            'манастир, црква), физичком стању (врста: постоји, у рушевинама, порушена / нестала) и пореклу / статусу ' +
            '(подврста: новоизграђена, купљена / преузета, отета, није познато). Укључите „прикажи као снимак“ да ' +
            'пратите градитељске таласе кроз векове.';

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'србске цркве и манастири')
            .input('opis', sql.NVarChar, opis)
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano, koristi_broj)
                VALUES (16, @naziv, @opis, false, false)
                ON CONFLICT (id) DO UPDATE SET
                    naziv = EXCLUDED.naziv,
                    opis = EXCLUDED.opis,
                    koristi_broj = EXCLUDED.koristi_broj
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(
            `SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 16))`
        );
        await new sql.Request(transaction)
            .input('themeId', sql.Int, themeId)
            .query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/16/0.png .. 1.png) - 100% међусобно искључиво (тип светиње)
            { tip: 'razred', vrednost: 'манастир' },
            { tip: 'razred', vrednost: 'црква' },
            // vrsta (физичко стање грађевине — строго ортогонално на разред и подврсту)
            { tip: 'vrsta', vrednost: 'постоји' },
            { tip: 'vrsta', vrednost: 'у рушевинама' },
            { tip: 'vrsta', vrednost: 'порушена / нестала' },
            // podvrsta (порекло / статус — ортогонално на разред и физичко стање)
            { tip: 'podvrsta', vrednost: 'новоизграђена' },
            { tip: 'podvrsta', vrednost: 'купљена / преузета' },
            { tip: 'podvrsta', vrednost: 'отета' },
            { tip: 'podvrsta', vrednost: 'није познато' }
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
        console.log('Theme 16 ("србске цркве и манастири") and options updated successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 16:', err);
        process.exit(1);
    }
}

addTheme16();
