const { poolPromise, sql } = require('../db');

async function createTable14() {
    try {
        await poolPromise;
        const request = new sql.Request();

        console.log('--- CLEANING AND CREATING table_14 ---');
        await request.query(`DROP TABLE IF EXISTS "Table_14" CASCADE;`);
        await request.query(`DROP TABLE IF EXISTS "table_14" CASCADE;`);

        await request.query(`
            CREATE TABLE "table_14" (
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
              "izmjenio_vrijeme" TIMESTAMP WITH TIME ZONE,
              "min_lat" DOUBLE PRECISION,
              "max_lat" DOUBLE PRECISION,
              "min_lng" DOUBLE PRECISION,
              "max_lng" DOUBLE PRECISION,
              "broj" INTEGER NOT NULL DEFAULT 1
            );
        `);

        await request.query(`
            CREATE INDEX IF NOT EXISTS "idx_table_14_bbox_approved"
            ON "table_14" (min_lat, max_lat, min_lng, max_lng)
            WHERE stanje = '1';
        `);

        console.log('Table "table_14" and spatial index created successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Error creating table_14:', err);
        process.exit(1);
    }
}

createTable14();
