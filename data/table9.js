const { poolPromise, sql } = require('../db');

async function createTable9() {
    try {
        await poolPromise;
        const request = new sql.Request();

        console.log('--- CLEANING AND CREATING table_9 ---');
        await request.query(`DROP TABLE IF EXISTS "Table_9" CASCADE;`);
        await request.query(`DROP TABLE IF EXISTS "table_9" CASCADE;`);

        await request.query(`
            CREATE TABLE "table_9" (
              "id" SERIAL PRIMARY KEY,
              "vrsta" VARCHAR(2),
              "podvrsta" VARCHAR(2),
              "razred" VARCHAR(2),
              "prostorno" TEXT,
              "prostorno2" TEXT,
              "tp" VARCHAR(2),
              "vrijeme0" TIMESTAMP WITH TIME ZONE,
              "vrijeme1" TIMESTAMP WITH TIME ZONE,
              "tv" VARCHAR(2),
              "opis" VARCHAR(255),
              "izvor" VARCHAR(255),
              "dodao" INTEGER,
              "dodao_vrijeme" TIMESTAMP WITH TIME ZONE,
              "odobrio" INTEGER,
              "odobrio_vrijeme" TIMESTAMP WITH TIME ZONE,
              "tacke" TEXT,
              "tacke0" VARCHAR(4000),
              "zapis" INTEGER,
              "stanje" VARCHAR(2),
              "izmjenio" INTEGER,
              "izmjenio_vrijeme" TIMESTAMP WITH TIME ZONE
            );
        `);

        console.log('Table "table_9" created successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error creating table_9:', err);
        process.exit(1);
    }
}

createTable9();
