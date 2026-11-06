import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import { seoFixture } from "../tests/helpers/seo-fixture.mjs";
import { publicArticleBySlug } from "../src/features/magazine/public.server.ts";
const connection = process.env.CMS_TEST_DATABASE_URL;
if (
  process.env.APP_ENV !== "development" ||
  !process.argv.includes("--confirm=development") ||
  !connection
)
  throw new Error(
    "Package verification requires explicit development confirmation and local _test URL",
  );
const input = new URL(connection);
if (
  !input.pathname.endsWith("_test") ||
  !["127.0.0.1", "localhost", "[::1]"].includes(input.hostname)
)
  throw new Error("Only local isolated _test databases are supported");
const folder = "database/lovable-import/";
const manifest = JSON.parse(readFileSync(`${folder}manifest.json`, "utf8"));
const sql = readFileSync(`${folder}01_IMPORTAR_ZONA_DE_AUTOS.sql`, "utf8");
assert.equal(createHash("sha256").update(sql).digest("hex"), manifest.importSha256);
for (const migration of manifest.migrations) {
  const original = readFileSync(`database/migrations/${migration.name}`);
  assert.equal(createHash("sha256").update(original).digest("hex"), migration.sha256);
  assert.deepEqual(readFileSync(`${folder}migrations/${migration.name}`), original);
}
const suffix = randomBytes(6).toString("hex");
const role = `zda_package_${suffix}`;
const control = new pg.Pool({ connectionString: connection, max: 1 });
const databases = [],
  pools = [];
let roleCreated = false;
const report = {
  scope: "Disposable local PostgreSQL only; no cloud/production connection",
  checks: [],
  tableCount: manifest.tableCount,
  migrationCount: manifest.migrations.length,
  importSha256: manifest.importSha256,
};
const pass = (name) => {
  report.checks.push(name);
  console.log(`PASS ${name}`);
};
const urlFor = (name) => {
  const u = new URL(connection);
  u.pathname = `/${name}`;
  u.searchParams.delete("options");
  return u.href;
};
async function database(kind) {
  const name = `zona_package_${suffix}_${kind}_test`;
  await control.query(`CREATE DATABASE "${name}"`);
  databases.push(name);
  const pool = new pg.Pool({ connectionString: urlFor(name), max: 1 });
  pools.push(pool);
  return pool;
}
function migrate(db) {
  execFileSync(process.execPath, ["scripts/migrate.mjs", "--cms", "--confirm=development"], {
    env: { ...process.env, APP_ENV: "development", CMS_DATABASE_URL: db.options.connectionString },
    stdio: ["ignore", "pipe", "pipe"],
  });
}
async function fingerprint(db) {
  const statements = [
    "SELECT table_name,column_name,ordinal_position,column_default,is_nullable,data_type,udt_name,character_maximum_length,is_identity,identity_generation FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY($1) ORDER BY table_name,ordinal_position",
    "SELECT t.relname,c.conname,c.contype,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' AND t.relname=ANY($1) ORDER BY t.relname,c.conname",
    "SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY tablename,indexname",
    "SELECT c.relname,t.tgname,pg_get_triggerdef(t.oid) AS definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal AND c.relname=ANY($1) ORDER BY c.relname,t.tgname",
  ];
  const result = [];
  for (const statement of statements)
    result.push((await db.query(statement, [manifest.tables])).rows);
  result.push(
    (
      await db.query(
        "SELECT p.proname,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY($1) ORDER BY p.proname",
        [manifest.functionNames],
      )
    ).rows,
  );
  return result;
}
try {
  const reference = await database("reference"),
    imported = await database("import"),
    collision = await database("collision");
  report.postgresql = (await imported.query("SHOW server_version")).rows[0].server_version;
  migrate(reference);
  await imported.query(
    "CREATE TABLE provider_unrelated_test(id integer PRIMARY KEY); INSERT INTO provider_unrelated_test VALUES(1)",
  );
  await imported.query(sql);
  await imported.query(readFileSync(`${folder}02_VERIFICAR_IMPORTACION.sql`, "utf8"));
  assert.deepEqual(await fingerprint(imported), await fingerprint(reference));
  assert.deepEqual(
    (await imported.query("SELECT name,checksum FROM schema_migrations ORDER BY name")).rows,
    manifest.migrations.map((m) => ({ name: m.name, checksum: m.sha256 })),
  );
  pass(
    "Fresh import matches original columns, constraints, indexes, triggers, functions and 16 checksums",
  );
  for (const table of manifest.tables) {
    assert.equal(
      (
        await imported.query("SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass($1)", [
          `public.${table}`,
        ])
      ).rows[0].relrowsecurity,
      true,
    );
    assert.equal(
      (await imported.query(`SELECT count(*)::int AS n FROM public."${table}"`)).rows[0].n,
      (await reference.query(`SELECT count(*)::int AS n FROM public."${table}"`)).rows[0].n,
    );
  }
  assert.equal((await imported.query("SELECT count(*)::int AS n FROM cms_users")).rows[0].n, 0);
  assert.equal((await imported.query("SELECT count(*)::int AS n FROM cms_articles")).rows[0].n, 0);
  assert.equal((await imported.query("SELECT count(*)::int AS n FROM rss_feeds")).rows[0].n, 0);
  assert.equal(
    (await imported.query("SELECT paused FROM editorial_ops_control")).rows[0].paused,
    true,
  );
  assert.equal((await imported.query("SELECT paused FROM community_control")).rows[0].paused, true);
  assert.deepEqual(
    (await imported.query("SELECT analytics_paused,commercial_enabled FROM business_control"))
      .rows[0],
    { analytics_paused: true, commercial_enabled: false },
  );
  pass(
    "73 tables have RLS; original seed counts preserved; no users/articles/feeds; operations, community and analytics paused",
  );
  // Only the disposable test database is resumed to exercise the real CMS service.
  await imported.query(
    "UPDATE editorial_ops_control SET paused=false; UPDATE community_control SET paused=false",
  );
  const password = randomBytes(24).toString("hex");
  await bootstrap(imported, "admin@package.example.test", "Package test administrator", password);
  const admin = (await login(imported, "admin@package.example.test", password)).actor;
  await cms.createUser(imported, admin, {
    email: "writer@package.example.test",
    name: "Package test writer",
    password,
    role: "redactor",
  });
  const writer = (await login(imported, "writer@package.example.test", password)).actor;
  const fixture = await seoFixture(imported, admin, writer);
  const id = await fixture.create("package-isolated-test");
  let article = await cms.articleDetail(imported, writer, id);
  await cms.saveArticle(
    imported,
    writer,
    id,
    article.lock_version,
    fixture.document("package-isolated-test", { title: "Edición original de prueba aislada" }),
  );
  article = await cms.articleDetail(imported, writer, id);
  await assert.rejects(cms.transition(imported, writer, id, article.lock_version, "published"));
  await fixture.publish(id);
  const visible = await publicArticleBySlug("package-isolated-test", imported);
  assert.equal(visible.status, "found");
  assert.equal(visible.article.title, "Edición original de prueba aislada");
  assert.equal(
    (await imported.query("SELECT count(*)::int AS n FROM cms_revisions WHERE article_id=$1", [id]))
      .rows[0].n,
    2,
  );
  await assert.rejects(
    imported.query("UPDATE cms_revisions SET document=document WHERE article_id=$1", [id]),
    /immutable/,
  );
  pass(
    "Real CMS bootstrap/login, draft persistence/edit, role denial, human review/publication and immutable history work with RLS",
  );
  const beforeCounts = [];
  for (const table of manifest.tables)
    beforeCounts.push(
      (await imported.query(`SELECT count(*)::int AS n FROM public."${table}"`)).rows[0].n,
    );
  await imported.query(sql);
  migrate(imported);
  for (const [i, table] of manifest.tables.entries())
    assert.equal(
      (await imported.query(`SELECT count(*)::int AS n FROM public."${table}"`)).rows[0].n,
      beforeCounts[i],
    );
  assert.equal(
    (await imported.query("SELECT paused FROM editorial_ops_control")).rows[0].paused,
    false,
  );
  assert.equal(
    (await imported.query("SELECT paused FROM community_control")).rows[0].paused,
    false,
  );
  assert.equal(
    (await imported.query("SELECT count(*)::int AS n FROM provider_unrelated_test")).rows[0].n,
    1,
  );
  pass(
    "Reimport and original migration runner preserve all records, operator configuration and unrelated provider table",
  );
  await control.query(`CREATE ROLE "${role}" NOLOGIN`);
  roleCreated = true;
  await imported.query(
    `GRANT USAGE ON SCHEMA public TO "${role}"; GRANT SELECT ON cms_users,cms_revisions TO "${role}"; SET ROLE "${role}"`,
  );
  try {
    assert.equal((await imported.query("SELECT count(*)::int AS n FROM cms_users")).rows[0].n, 0);
    assert.equal(
      (await imported.query("SELECT count(*)::int AS n FROM cms_revisions")).rows[0].n,
      0,
    );
    await assert.rejects(
      imported.query(
        "INSERT INTO cms_users(email,display_name,role,password_hash) VALUES('blocked@example.test','Blocked','superadministrador','invalid')",
      ),
    );
  } finally {
    await imported.query("RESET ROLE");
  }
  await imported.query(`DROP OWNED BY "${role}"`);
  await control.query(`DROP ROLE "${role}"`);
  roleCreated = false;
  const grants = (
    await imported.query(
      "SELECT grantee,table_name FROM information_schema.table_privileges WHERE table_schema='public' AND table_name=ANY($1) AND grantee IN ('PUBLIC','anon','authenticated')",
      [manifest.tables],
    )
  ).rows;
  assert.deepEqual(grants, []);
  pass(
    "Unprivileged role cannot read private rows or insert CMS users; PUBLIC/anon/authenticated have no table grants",
  );
  await imported.query("UPDATE schema_migrations SET checksum='tampered' WHERE name=$1", [
    manifest.migrations[0].name,
  ]);
  await assert.rejects(imported.query(sql), /checksum mismatch/);
  await imported.query("ROLLBACK");
  assert.equal((await imported.query("SELECT count(*)::int AS n FROM cms_articles")).rows[0].n, 1);
  await imported.query("UPDATE schema_migrations SET checksum=$2 WHERE name=$1", [
    manifest.migrations[0].name,
    manifest.migrations[0].sha256,
  ]);
  await imported.query(
    "INSERT INTO schema_migrations(name,checksum) VALUES('9999_future.sql','future')",
  );
  await assert.rejects(imported.query(sql), /Unrecognised migration ledger/);
  await imported.query("ROLLBACK");
  await imported.query("DELETE FROM schema_migrations WHERE name='9999_future.sql'");
  pass(
    "Changed checksums and unknown future migrations are refused without modifying existing articles",
  );
  await collision.query(
    "CREATE TABLE cms_articles(id integer PRIMARY KEY); INSERT INTO cms_articles VALUES(42)",
  );
  await assert.rejects(collision.query(sql), /refusing overwrite/);
  await collision.query("ROLLBACK");
  assert.equal((await collision.query("SELECT id FROM cms_articles")).rows[0].id, 42);
  assert.equal(
    (await collision.query("SELECT to_regclass('public.schema_migrations') AS ledger")).rows[0]
      .ledger,
    null,
  );
  pass(
    "Pre-existing application tables without a ledger are refused transactionally; existing data survives",
  );
  await collision.query(
    "DROP TABLE cms_articles; CREATE TABLE cms_users(id integer PRIMARY KEY); INSERT INTO cms_users VALUES(42); CREATE TABLE schema_migrations(name text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())",
  );
  await assert.rejects(collision.query(sql), /already exists/);
  await collision.query("ROLLBACK");
  assert.equal((await collision.query("SELECT id FROM cms_users")).rows[0].id, 42);
  assert.equal(
    (await collision.query("SELECT to_regclass('public.infrastructure_jobs') AS table_name"))
      .rows[0].table_name,
    null,
  );
  assert.equal(
    (await collision.query("SELECT count(*)::int AS n FROM schema_migrations")).rows[0].n,
    0,
  );
  await collision.query("DROP TABLE cms_users");
  await collision.query(sql);
  assert.equal(
    (await collision.query("SELECT paused FROM editorial_ops_control")).rows[0].paused,
    true,
  );
  assert.equal(
    (await collision.query("SELECT paused FROM community_control")).rows[0].paused,
    true,
  );
  pass(
    "Mid-import SQL failure rolls back earlier migrations; an empty existing ledger still receives safe initial pauses",
  );
  report.result = "passed";
  writeFileSync(`${folder}VALIDACION_LOCAL.json`, JSON.stringify(report, null, 2) + "\n");
} finally {
  for (const pool of pools) {
    try {
      await pool.query("ROLLBACK; RESET ROLE");
      if (roleCreated) await pool.query(`DROP OWNED BY "${role}"`);
    } finally {
      await pool.end();
    }
  }
  if (roleCreated) await control.query(`DROP ROLE "${role}"`);
  for (const name of databases.reverse()) await control.query(`DROP DATABASE "${name}"`);
  await control.end();
}
