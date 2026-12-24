const { poolPromise, sql } = require('../db');

async function addTheme18() {
    try {
        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        console.log('Adding theme 18 "археолошка открића"...');

        const opis =
            'Равномерна карта кључних археолошких открића Европе, севера Африке и Мале Азије — ' +
            'од палеолита и најстарије металургије, преко древних писама, гробница и светилишта, до загонетних артефаката. ' +
            'У претрази описа укуцајте „загонетка“ да издвојите необичне и неразјашњене налазе (нпр. диск из Фестоса, Антикитера, ' +
            'Небра, Тартарија, Гобекли Тепе, лесковачка игла), или назив културе/подручја (нпр. „Винча“, „Лепенски Вир“, „Варна“, „Микена“, „Сакара“). ' +
            'Календар подржава године до 4713. п. н. е., док су старија датовања наведена у самом опису.';

        const themeResult = await request
            .input('naziv', sql.NVarChar, 'археолошка открића')
            .input('opis', sql.NVarChar, opis)
            .query(`
                INSERT INTO teme (id, naziv, opis, zakljucano, koristi_broj)
                VALUES (18, @naziv, @opis, false, false)
                ON CONFLICT (id) DO UPDATE SET
                    naziv = EXCLUDED.naziv,
                    opis = EXCLUDED.opis,
                    koristi_broj = EXCLUDED.koristi_broj
                RETURNING id
            `);

        const themeId = themeResult.recordset[0].id;
        console.log(`Theme ID: ${themeId}`);

        await new sql.Request(transaction).query(
            `SELECT setval(pg_get_serial_sequence('teme', 'id'), GREATEST((SELECT MAX(id) FROM teme), 18))`
        );
        await new sql.Request(transaction)
            .input('themeId', sql.Int, themeId)
            .query('DELETE FROM teme_opcije WHERE tema_id = @themeId');

        const options = [
            // razred (ikone/18/0.png .. 5.png) - 100% међусобно искључиво
            { tip: 'razred', vrednost: 'насеље / подручје' },
            { tip: 'razred', vrednost: 'гробница / некропола' },
            { tip: 'razred', vrednost: 'натпис / писмо' },
            { tip: 'razred', vrednost: 'рудник / металургија' },
            { tip: 'razred', vrednost: 'предмет / алат / уметност' },
            { tip: 'razred', vrednost: 'светилиште / обредно место' },
            // vrsta (археолошко доба — 100% искључиво)
            { tip: 'vrsta', vrednost: 'палеолит и мезолит' },
            { tip: 'vrsta', vrednost: 'неолит и енеолит' },
            { tip: 'vrsta', vrednost: 'бронзано доба' },
            { tip: 'vrsta', vrednost: 'гвоздено доба и антика' },
            { tip: 'vrsta', vrednost: 'средњи век' },
            // podvrsta (главни материјал — 100% искључиво)
            { tip: 'podvrsta', vrednost: 'камен / опсидијан' },
            { tip: 'podvrsta', vrednost: 'керамика / глина' },
            { tip: 'podvrsta', vrednost: 'кост / дрво / органско' },
            { tip: 'podvrsta', vrednost: 'бакар / бронза' },
            { tip: 'podvrsta', vrednost: 'злато / сребро' },
            { tip: 'podvrsta', vrednost: 'гвожђе' },
            { tip: 'podvrsta', vrednost: 'архитектура / више материјала' }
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
        console.log('Theme 18 ("археолошка открића") and options updated successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error adding theme 18:', err);
        process.exit(1);
    }
}

addTheme18();
