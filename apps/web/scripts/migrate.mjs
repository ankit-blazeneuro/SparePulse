import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { createPgSocket, getDirectDatabaseUrl, webRoot } from "./env.mjs";

const { Client } = pg;

async function main() {
  const connectionString = getDirectDatabaseUrl();
  const client = new Client({ connectionString, stream: createPgSocket });
  await client.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const migrationsDir = path.join(webRoot, "db", "migrations");
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const check = await client.query(
        `SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE version = $1) AS applied`,
        [file],
      );
      if (check.rows[0]?.applied) {
        console.log(`Skipping already applied migration: ${file}`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          `INSERT INTO schema_migrations (version) VALUES ($1)`,
          [file],
        );
        await client.query("COMMIT");
        console.log(`Applied migration: ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${file} failed: ${err.message}`);
      }
    }

    console.log("Migrations completed successfully.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
