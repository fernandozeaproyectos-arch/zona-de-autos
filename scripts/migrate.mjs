import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
const directory = new URL("../database/migrations/", import.meta.url);
const files = readdirSync(directory)
  .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name))
  .sort();
if (!files.length) throw new Error("No migrations found");
const migrations = files.map((name) => {
  const sql = readFileSync(new URL(name, directory), "utf8");
  return { name, sql, checksum: createHash("sha256").update(sql).digest("hex") };
});
if (process.argv.includes("--check")) {
  console.log(
    `Validated migration manifest: ${migrations.length} file(s); SQL execution not checked`,
  );
  process.exit(0);
}
const appEnv = process.env.APP_ENV;
if (!["development", "staging"].includes(appEnv))
  throw new Error(
    "Migrations require explicit APP_ENV=development or staging; production is blocked",
  );
if (!process.argv.includes(`--confirm=${appEnv}`))
  throw new Error("Explicit environment confirmation required");
const url = process.argv.includes("--cms")
  ? process.env.CMS_DATABASE_URL
  : process.env.DATABASE_URL;
if (!url) throw new Error("The selected database URL is required");
let parsed;
try {
  parsed = new URL(url);
} catch {
  throw new Error("Invalid database URL configuration");
}
if (!["postgres:", "postgresql:"].includes(parsed.protocol))
  throw new Error("PostgreSQL connection required");
if (appEnv === "staging" && parsed.searchParams.get("sslmode") !== "verify-full")
  throw new Error("Staging requires verified TLS");
const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
try {
  await client.connect();
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(731903826)");
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())",
  );
  for (const migration of migrations) {
    const existing = (
      await client.query("SELECT checksum FROM schema_migrations WHERE name=$1", [migration.name])
    ).rows[0];
    if (existing) {
      if (existing.checksum !== migration.checksum)
        throw new Error("Applied migration checksum mismatch");
      continue;
    }
    await client.query(migration.sql);
    await client.query("INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)", [
      migration.name,
      migration.checksum,
    ]);
  }
  await client.query("COMMIT");
  console.log("Migrations completed successfully");
} catch {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* Connection may already be closed. */
  }
  console.error(
    "Migration failed. Check database access, existing checksums and migration state in restricted diagnostics.",
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
