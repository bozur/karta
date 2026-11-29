const { poolPromise, sql } = require('../db');

async function createTable10() {
    try {
        await poolPromise;
        const request = new sql.Request();

        console.log('--- CLEANING AND CREATING table_10 ---');
        await request.query(`DROP TABLE IF EXISTS "Table_10" CASCADE;`);
        await request.query(`DROP TABLE IF EXISTS "table_10" CASCADE;`);

        await request.query(`
            CREATE TABLE "table_10" (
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

        console.log('Table "table_10" created successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error creating table_10:', err);
        process.exit(1);
    }
}

createTable10();
