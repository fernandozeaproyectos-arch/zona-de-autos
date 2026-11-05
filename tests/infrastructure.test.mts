import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { parseServerEnvironment } from "../src/infrastructure/environment.server.ts";
import { createLogger } from "../src/infrastructure/logger.ts";

test("requires explicit environment and rejects invalid database configuration without leaking values", () => {
  assert.throws(() => parseServerEnvironment({}), /APP_ENV/);
  assert.throws(() => parseServerEnvironment({ APP_ENV: "preview" }), /APP_ENV/);
  assert.throws(
    () => parseServerEnvironment({ APP_ENV: "staging", DATABASE_URL: "https://secret.example" }),
    { message: "DATABASE_URL must be a PostgreSQL connection URL" },
  );
  assert.throws(() =>
    parseServerEnvironment({ APP_ENV: "development", STORAGE_BUCKET: "Invalid Bucket" }),
  );
  assert.deepEqual(parseServerEnvironment({ APP_ENV: "development" }), {
    appEnvironment: "development",
  });
  assert.equal(
    parseServerEnvironment({
      APP_ENV: "staging",
      DATABASE_URL: "postgresql://localhost/staging",
      STORAGE_BUCKET: "zona-staging",
    }).appEnvironment,
    "staging",
  );
});

test("logger discards extra fields and invalid metadata", () => {
  const lines: string[] = [];
  const log = createLogger((line) => lines.push(line));
  const input = { correlationId: "request_123", durationMs: 10, password: "do-not-log" };
  log("job_completed", input);
  const output = JSON.parse(lines[0]!);
  assert.equal(output.correlationId, "request_123");
  assert.equal(output.durationMs, 10);
  assert.equal(lines[0]!.includes("do-not-log"), false);
  log("job_failed", { correlationId: "line\nbreak", durationMs: Infinity });
  assert.equal("correlationId" in JSON.parse(lines[1]!), false);
  assert.equal("durationMs" in JSON.parse(lines[1]!), false);
});

test("migration command rejects production before connecting", () => {
  const result = spawnSync(process.execPath, ["scripts/migrate.mjs", "--confirm=production"], {
    env: { ...process.env, APP_ENV: "production", DATABASE_URL: "postgresql://localhost/not-used" },
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /production is blocked/);
});
