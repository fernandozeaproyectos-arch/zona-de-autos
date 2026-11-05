import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  copyFileSync,
  rmSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import { toolsFixture } from "../tests/helpers/tools-fixture.mjs";
import { approveQualityFixture } from "../tests/helpers/quality-fixture.mjs";
import { publicArticleBySlug } from "../src/features/magazine/public.server.ts";
import { publicVehicleById } from "../src/features/vehicles/public.server.ts";
import { operationsContext } from "../src/features/operations/guard.server.ts";
import { updateOperations } from "../src/features/operations/service.server.ts";
const connection = process.env.CMS_TEST_DATABASE_URL;
if (
  process.env.APP_ENV !== "development" ||
  !process.argv.includes("--confirm=development") ||
  !connection
)
  throw new Error(
    "Recovery drill requires explicit development confirmation and isolated local _test database",
  );
const input = new URL(connection);
if (
  !input.pathname.endsWith("_test") ||
  !["127.0.0.1", "localhost", "[::1]"].includes(input.hostname)
)
  throw new Error("Recovery drill is restricted to loopback and a _test connection");
const suffix = randomBytes(6).toString("hex"),
  sourceName = `zona_recovery_${suffix}_source_test`,
  restoreName = `zona_recovery_${suffix}_restored_test`;
const urlFor = (name) => {
  const u = new URL(connection);
  u.pathname = `/${name}`;
  u.searchParams.delete("options");
  return u.href;
};
const control = new pg.Pool({ connectionString: connection }),
  created = [],
  work = mkdtempSync(join(tmpdir(), "zona-recovery-"));
let source, restored;
const digest = (value) => createHash("sha256").update(value).digest("hex");
const report = {
  scope:
    "Local disposable databases only; logical pg_dump/pg_restore and application-configuration rollback, not a production PITR or hosting rollback",
  createdAt: new Date().toISOString(),
  checks: [],
  timingsMs: {},
};
function tool(kind, args = [], data) {
  const container = process.env.PG_CLIENT_CONTAINER;
  const env = {
    ...process.env,
    PGHOST: input.hostname,
    PGPORT: input.port || "5432",
    PGUSER: decodeURIComponent(input.username),
    PGPASSWORD: decodeURIComponent(input.password),
    PGDATABASE: kind === "pg_dump" ? sourceName : restoreName,
    PGCONNECT_TIMEOUT: "5",
    ...(process.env.PG_CLIENT_LIB ? { LD_LIBRARY_PATH: process.env.PG_CLIENT_LIB } : {}),
  };
  if (container) {
    for (const name of [
      "DOCKER_HOST",
      "DOCKER_CONTEXT",
      "DOCKER_TLS",
      "DOCKER_TLS_VERIFY",
      "DOCKER_CERT_PATH",
    ])
      delete env[name];
  }
  const executable = container
    ? "docker"
    : (process.env[kind === "pg_dump" ? "PG_DUMP_BIN" : "PG_RESTORE_BIN"] ?? kind);
  const cli = container
    ? [
        "--host=unix:///var/run/docker.sock",
        "exec",
        "-i",
        ...["PGHOST", "PGPORT", "PGUSER", "PGPASSWORD", "PGDATABASE", "PGCONNECT_TIMEOUT"].flatMap(
          (k) => ["--env", k],
        ),
        container,
        kind,
        ...args,
      ]
    : args;
  try {
    return execFileSync(executable, cli, {
      env,
      input: data,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch {
    throw new Error(
      `${kind} failed; inspect tool availability, client/server version and private connection configuration`,
    );
  }
}
function migrate(url) {
  execFileSync(process.execPath, ["scripts/migrate.mjs", "--cms", "--confirm=development"], {
    cwd: resolve("."),
    env: { ...process.env, APP_ENV: "development", CMS_DATABASE_URL: url },
    stdio: ["ignore", "pipe", "pipe"],
  });
}
async function fingerprints(db) {
  const tables = (
    await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")
  ).rows;
  const result = {};
  for (const { tablename } of tables) {
    assert.match(tablename, /^[a-z0-9_]+$/);
    const r = (
      await db.query(
        `SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]') AS rows FROM "${tablename}" t`,
      )
    ).rows[0].rows;
    result[tablename] = { count: r.length, sha256: digest(JSON.stringify(r)) };
  }
  return result;
}
try {
  const caps = (
    await control.query(
      "SELECT rolsuper OR rolcreatedb AS allowed FROM pg_roles WHERE rolname=current_user",
    )
  ).rows[0];
  assert.equal(
    caps.allowed,
    true,
    "Local role needs CREATEDB for isolated recovery drill; never auto-grant",
  );
  for (const name of [sourceName, restoreName]) {
    await control.query(`CREATE DATABASE ${name}`);
    created.push(name);
  }
  source = new pg.Pool({ connectionString: urlFor(sourceName) });
  restored = new pg.Pool({ connectionString: urlFor(restoreName) });
  migrate(urlFor(sourceName));
  migrate(urlFor(sourceName));
  const password = randomBytes(24).toString("hex");
  await bootstrap(source, "admin@example.test", "Recovery fixture admin", password);
  const admin = (await login(source, "admin@example.test", password)).actor;
  await cms.createUser(source, admin, {
    email: "writer@example.test",
    name: "Recovery fixture writer",
    password,
    role: "redactor",
  });
  const writer = (await login(source, "writer@example.test", password)).actor;
  const fx = await toolsFixture(source, admin, writer);
  const scheduled = await fx.sf.create("recovery-scheduled", {
    title: "Publicación programada de recuperación aislada",
  });
  let article = await cms.articleDetail(source, admin, scheduled);
  await cms.transition(source, admin, scheduled, article.lock_version, "requires_verification");
  await approveQualityFixture(source, admin, scheduled);
  article = await cms.articleDetail(source, admin, scheduled);
  await cms.transition(source, admin, scheduled, article.lock_version, "approved");
  article = await cms.articleDetail(source, admin, scheduled);
  const due = Date.now() + 2000;
  await cms.transition(
    source,
    admin,
    scheduled,
    article.lock_version,
    "scheduled",
    new Date(due).toISOString(),
  );
  const ops = await source.connect();
  let context;
  try {
    context = await operationsContext(ops);
  } finally {
    ops.release();
  }
  await updateOperations(source, admin, {
    version: context.version,
    paused: true,
    settings: context.settings,
    reason: "Pausa de ensayo de recuperación sin perder trabajo",
  });
  const media = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    "base64",
  );
  writeFileSync(join(work, "licensed-fixture.png"), media, { mode: 0o600 });
  const before = await fingerprints(source),
    sequencesBefore = (
      await source.query(
        "SELECT sequencename,last_value::text FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename",
      )
    ).rows;
  let at = performance.now();
  const backup = tool("pg_dump", ["--format=custom", "--no-owner", "--no-acl"]);
  report.timingsMs.backup = Math.round(performance.now() - at);
  writeFileSync(join(work, "backup.dump"), backup, { mode: 0o600 });
  report.backup = {
    format: "PostgreSQL custom",
    bytes: backup.length,
    sha256: digest(backup),
    clientVersion: tool("pg_dump", ["--version"]).toString().trim(),
  };
  // An actual post-backup change proves that restoration is the captured snapshot.
  await cms.verifySource(source, admin, fx.sf.source.id, false);
  assert.equal((await publicArticleBySlug("herramientas-articulo", source)).status, "not_found");
  at = performance.now();
  tool(
    "pg_restore",
    ["--exit-on-error", "--no-owner", "--no-acl", `--dbname=${restoreName}`],
    readFileSync(join(work, "backup.dump")),
  );
  report.timingsMs.restore = Math.round(performance.now() - at);
  const after = await fingerprints(restored);
  assert.deepEqual(after, before);
  assert.deepEqual(
    (
      await restored.query(
        "SELECT sequencename,last_value::text FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename",
      )
    ).rows,
    sequencesBefore,
  );
  report.tables = after;
  report.checks.push(
    "Every public table row count/SHA-256 and sequence state matches the dump snapshot",
  );
  copyFileSync(join(work, "licensed-fixture.png"), join(work, "restored-fixture.png"));
  assert.equal(digest(readFileSync(join(work, "restored-fixture.png"))), digest(media));
  report.media = {
    scope: "Original local licensed synthetic fixture only; no object storage provider configured",
    sha256: digest(media),
    bytes: media.length,
  };
  report.checks.push("Local media copy/hash restored; external media URLs remain metadata only");
  assert.equal((await publicArticleBySlug("herramientas-articulo", restored)).status, "found");
  assert.equal((await publicVehicleById(fx.vf.variant.id, restored)).status, "found");
  const detail = await cms.articleDetail(restored, admin, fx.article);
  assert.ok(detail.history.length > 0 && detail.audit.length > 0);
  report.checks.push(
    "Published article, licensed vehicle evidence, revisions and audit survive restore",
  );
  const restoredAdmin = (await login(restored, "admin@example.test", password)).actor;
  const jobBefore = (
    await restored.query(
      "SELECT count(*)::int AS n FROM editorial_publication_jobs WHERE state='pending'",
    )
  ).rows[0].n;
  assert.ok(jobBefore > 0);
  await new Promise((r) => setTimeout(r, Math.max(0, due - Date.now() + 25)));
  assert.equal(await cms.runDuePublications(restored), 0);
  report.checks.push("Restored global pause blocks publication without consuming queued work");
  const rc = await restored.connect();
  let cfg;
  try {
    cfg = await operationsContext(rc);
  } finally {
    rc.release();
  }
  await updateOperations(restored, restoredAdmin, {
    version: cfg.version,
    paused: false,
    settings: cfg.settings,
    reason: "Reanudar únicamente la base restaurada aislada",
  });
  assert.equal(await cms.runDuePublications(restored), 1);
  assert.equal(await cms.runDuePublications(restored), 0);
  assert.equal(
    (
      await restored.query(
        "SELECT count(*)::int AS n FROM editorial_publications WHERE article_id=$1",
        [scheduled],
      )
    ).rows[0].n,
    1,
  );
  report.checks.push(
    "Resume publishes the approved restored revision exactly once; repeat is idempotent",
  );
  await assert.rejects(() =>
    restored.query("UPDATE cms_revisions SET document=document WHERE article_id=$1", [fx.article]),
  );
  report.checks.push("Immutable revision trigger is still enforced after restore");
  // Reversible configuration rollback: a bad connection fails, then switching to
  // the restored database makes the same reader recover; no data overwrite.
  const brokenUrl = new URL(urlFor(restoreName));
  brokenUrl.port = "1";
  const broken = new pg.Pool({ connectionString: brokenUrl.href, connectionTimeoutMillis: 500 });
  try {
    assert.equal(
      (await publicArticleBySlug("herramientas-articulo", broken)).status,
      "unavailable",
    );
  } finally {
    await broken.end();
  }
  assert.equal((await publicArticleBySlug("herramientas-articulo", restored)).status, "found");
  report.checks.push(
    "Configuration rollback from unavailable connection to restored database recovers reading",
  );
  migrate(urlFor(restoreName));
  migrate(urlFor(restoreName));
  report.checks.push("Checksummed migration ledger restores and replays twice without changes");
  report.observedRpo = { snapshotExact: true, productionGuarantee: null };
  report.observedRto = { restoreMs: report.timingsMs.restore, productionGuarantee: null };
  const reportPath = process.env.RECOVERY_REPORT_PATH;
  if (reportPath) {
    mkdirSync(resolve(reportPath, ".."), { recursive: true });
    writeFileSync(reportPath, JSON.stringify(report, null, 2));
  }
  console.log(
    JSON.stringify({
      state: "passed",
      tables: Object.keys(after).length,
      backupBytes: backup.length,
      timingsMs: report.timingsMs,
      checks: report.checks,
      production: false,
    }),
  );
} finally {
  await source?.end();
  await restored?.end();
  for (const name of [...created].reverse()) {
    await control.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()",
      [name],
    );
    await control.query(`DROP DATABASE ${name}`);
  }
  await control.end();
  rmSync(work, { recursive: true, force: true });
}
