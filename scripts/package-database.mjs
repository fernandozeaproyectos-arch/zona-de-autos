import { createHash } from "node:crypto";
import {
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  existsSync,
  unlinkSync,
} from "node:fs";
import { resolve, join } from "node:path";
const output = resolve(process.env.DATABASE_PACKAGE_DIR ?? "database/lovable-import");
mkdirSync(output, { recursive: true });
const directory = resolve("database/migrations"),
  names = readdirSync(directory)
    .filter((n) => /^\d{4}_[a-z0-9_]+\.sql$/.test(n))
    .sort();
const migrations = names.map((name) => {
  const sql = readFileSync(join(directory, name), "utf8");
  return { name, sql, sha256: createHash("sha256").update(sql).digest("hex") };
});
const tables = [
  ...new Set([
    "schema_migrations",
    ...migrations.flatMap((m) =>
      [...m.sql.matchAll(/CREATE TABLE\s+([a-z0-9_]+)/g)].map((x) => x[1]),
    ),
  ]),
].sort();
const functions = [
  ...new Set(
    migrations.flatMap((m) =>
      [...m.sql.matchAll(/CREATE (?:OR REPLACE )?FUNCTION\s+([a-z0-9_]+)/g)].map((x) => x[1]),
    ),
  ),
].sort();
const literal = (s) => `'${s.replaceAll("'", "''")}'`;
let sql = `-- ZonaDeAutos: implemented database through prompts 1-18. No accounts, secrets or news fixtures.\n-- PostgreSQL >=15 syntax; validated on 18.6. Import into a NEW staging database first.\n-- Transactional, checksummed, rerunnable. Do not replace this with a browser-side Supabase client.\nBEGIN;\nSET LOCAL search_path = public, pg_catalog;\nSET LOCAL lock_timeout = '10s';\nSELECT pg_advisory_xact_lock(731903826);\nDO $zda_import$\nDECLARE\n old_checksum text; fresh boolean := to_regclass('public.schema_migrations') IS NULL;\n object_name text; browser_role text; fn record;\nBEGIN\n IF current_setting('server_version_num')::int < 150000 THEN RAISE EXCEPTION 'PostgreSQL >=15 required; validate target version in staging'; END IF;\n IF fresh AND EXISTS(SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=ANY(ARRAY[${tables
  .filter((t) => t !== "schema_migrations")
  .map(literal)
  .join(
    ",",
  )}])) THEN RAISE EXCEPTION 'Application tables exist without migration ledger: refusing overwrite'; END IF;\n CREATE TABLE IF NOT EXISTS public.schema_migrations(name text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now());\n fresh := NOT EXISTS(SELECT 1 FROM public.schema_migrations);\n IF EXISTS(SELECT 1 FROM public.schema_migrations WHERE name<>ALL(ARRAY[${names.map(literal).join(",")}])) THEN RAISE EXCEPTION 'Unrecognised migration ledger: use the matching application version'; END IF;\n`;
for (const [i, m] of migrations.entries()) {
  const tag = `$zda_m${String(i + 1).padStart(4, "0")}$`;
  if (m.sql.includes(tag) || m.sql.includes("$zda_import$"))
    throw new Error("SQL delimiter collision");
  sql += `\n -- ${m.name}\n SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name=${literal(m.name)};\n IF FOUND THEN\n  IF old_checksum<>${literal(m.sha256)} THEN RAISE EXCEPTION 'Migration checksum mismatch: ${m.name}'; END IF;\n ELSE\n  EXECUTE ${tag}\n${m.sql}\n${tag};\n  INSERT INTO public.schema_migrations(name,checksum) VALUES(${literal(m.name)},${literal(m.sha256)});\n END IF;\n`;
}
sql += `\n -- Harden ONLY application objects; preserve unrelated provider schemas and tables.\n FOREACH object_name IN ARRAY ARRAY[${tables.map(literal).join(",")}] LOOP\n  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',object_name);\n  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC',object_name);\n  FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP\n   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=browser_role) THEN EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I',object_name,browser_role); END IF;\n  END LOOP;\n END LOOP;\n FOR fn IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='S' AND EXISTS(SELECT 1 FROM pg_depend d JOIN pg_class t ON t.oid=d.refobjid WHERE d.objid=c.oid AND t.relname=ANY(ARRAY[${tables.map(literal).join(",")}]) AND d.deptype IN ('a','i')) LOOP\n  EXECUTE format('REVOKE ALL ON SEQUENCE public.%I FROM PUBLIC',fn.relname);\n  FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP\n   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=browser_role) THEN EXECUTE format('REVOKE ALL ON SEQUENCE public.%I FROM %I',fn.relname,browser_role); END IF;\n  END LOOP;\n END LOOP;\n FOR fn IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY(ARRAY[${functions.map(literal).join(",")}]) LOOP\n  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);\n  FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP\n   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=browser_role) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I',fn.signature,browser_role); END IF;\n  END LOOP;\n END LOOP;\n -- Safe first import only. Re-import never resets live configuration.\n IF fresh THEN\n  UPDATE public.editorial_ops_control SET paused=true,reason='Initial import: waiting for operator approval';\n  UPDATE public.community_control SET paused=true;\n  UPDATE public.business_control SET analytics_paused=true,commercial_enabled=false;\n END IF;\nEND\n$zda_import$;\nCOMMIT;\n`;
writeFileSync(join(output, "01_IMPORTAR_ZONA_DE_AUTOS.sql"), sql);
const validation = `-- Read-only checks after import. Expect ${tables.length} application tables, ${migrations.length} matching migrations, all RLS enabled.\nWITH expected(name) AS (SELECT unnest(ARRAY[${tables.map(literal).join(",")}])) SELECT e.name AS table_name,c.oid IS NOT NULL AS present,COALESCE(c.relrowsecurity,false) AS rls_enabled FROM expected e LEFT JOIN pg_namespace n ON n.nspname='public' LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.name AND c.relkind='r' ORDER BY e.name;\nSELECT count(*) AS migration_count FROM public.schema_migrations;\nWITH expected(name,checksum) AS (VALUES ${migrations.map((m) => `(${literal(m.name)},${literal(m.sha256)})`).join(",")}) SELECT e.name,COALESCE(m.checksum=e.checksum,false) AS checksum_matches FROM expected e LEFT JOIN public.schema_migrations m USING(name) ORDER BY e.name;\nSELECT count(*) AS users FROM public.cms_users;\nSELECT count(*) AS articles FROM public.cms_articles;\nSELECT count(*) AS active_feeds FROM public.rss_feeds WHERE state='active';\nSELECT paused FROM public.editorial_ops_control WHERE singleton;\nSELECT paused FROM public.community_control WHERE singleton;\nSELECT analytics_paused,commercial_enabled FROM public.business_control WHERE singleton;\nSELECT state,count(*) FROM public.cms_articles GROUP BY state;\n`;
writeFileSync(join(output, "02_VERIFICAR_IMPORTACION.sql"), validation);
const manifest = {
  formatVersion: 1,
  target: "PostgreSQL staging; tested on 18.6",
  tableCount: tables.length,
  tables,
  functionNames: functions,
  migrations: migrations.map(({ name, sha256 }) => ({ name, sha256 })),
  importSha256: createHash("sha256").update(sql).digest("hex"),
  initialSafety: {
    operationsPaused: true,
    communityPaused: true,
    analyticsPaused: true,
    commercialEnabled: false,
  },
  coverage:
    "Only implemented functionality. Prompt 10 external generation not implemented; prompts 2/18 do not create additional tables.",
  includesSecrets: false,
  includesTestData: false,
};
const evidence = join(output, "VALIDACION_LOCAL.json");
if (existsSync(evidence)) {
  let matches = false;
  try {
    matches = JSON.parse(readFileSync(evidence, "utf8")).importSha256 === manifest.importSha256;
  } catch {
    /* Invalid evidence must not accompany a newly generated package. */
  }
  if (!matches) unlinkSync(evidence);
}
writeFileSync(join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
mkdirSync(join(output, "migrations"), { recursive: true });
for (const m of migrations)
  copyFileSync(join(directory, m.name), join(output, "migrations", m.name));
console.log(
  JSON.stringify({
    output,
    tableCount: tables.length,
    migrations: migrations.length,
    importSha256: manifest.importSha256,
  }),
);
