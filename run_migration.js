const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

const connectionString = process.env.SUPABASE_DB_URL;
if (!connectionString) {
  throw new Error("Set SUPABASE_DB_URL before running a migration.");
}

const migrationName = process.argv[2] || "00000000000003_library_book_sales.sql";
const migrationPath = path.join(__dirname, "supabase", "migrations", migrationName);
const sql = fs.readFileSync(migrationPath, "utf8");
const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });

async function runMigration() {
  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
    console.log(`Applied ${migrationName}`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error(`Failed to apply ${migrationName}:`, error);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

runMigration();
