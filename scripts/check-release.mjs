import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  readdirSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  cpSync,
} from "node:fs";
import { resolve, join, relative } from "node:path";
import { tmpdir } from "node:os";
const root = resolve("."),
  artifactDir = resolve(
    process.env.RELEASE_REPORT_DIR ?? "/workspace/artifacts/zona-de-autos/phase18",
  );
mkdirSync(artifactDir, { recursive: true });
const digest = (v) => createHash("sha256").update(v).digest("hex");
if (process.argv.includes("--build")) {
  const canary = "ZONA_RELEASE_SYNTHETIC_BUILD_CANARY";
  execFileSync("npm", ["run", "build"], {
    env: {
      ...process.env,
      APP_ENV: "development",
      CMS_DATABASE_URL: `postgresql://fixture:${canary}@127.0.0.1:55432/fixture_test`,
      CMS_BOOTSTRAP_PASSWORD: canary,
    },
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 8 * 1024 * 1024,
  });
}
const files = [
  ...new Set(
    execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"])
      .toString()
      .split("\0")
      .filter(Boolean),
  ),
]
  .filter((f) => existsSync(f) && lstatSync(f).isFile())
  .sort();
const problems = [],
  fixtureExceptions = [];
const manifest = files.map((path) => {
  const bytes = readFileSync(path);
  if (/(^|\/)\.env(?:\.|$)/.test(path) && !path.endsWith(".example"))
    problems.push({ path, kind: "non-example environment file" });
  if (bytes.length < 2 * 1024 * 1024 && !bytes.includes(0)) {
    const text = bytes.toString();
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text)) {
      if (path.startsWith("tests/helpers/"))
        fixtureExceptions.push({
          path,
          kind: "explicit isolated TLS test key; not a production credential",
        });
      else problems.push({ path, kind: "private key" });
    }
    if (/(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|sk-proj-[A-Za-z0-9_-]{30,})/.test(text))
      problems.push({ path, kind: "credential-shaped literal" });
    for (const match of text.matchAll(/postgres(?:ql)?:\/\/[^\s:@/]+:([^\s@/]+)@/g)) {
      if (
        !["password", "pass"].includes(match[1]) &&
        !match[1].includes("${") &&
        !path.startsWith("src/test/") &&
        !path.startsWith("tests/")
      )
        problems.push({ path, kind: "literal database password" });
    }
  }
  return { path, bytes: bytes.length, sha256: digest(bytes) };
});
assert.deepEqual(problems, [], JSON.stringify(problems));
function tree(dir) {
  const out = [];
  function walk(path) {
    for (const f of readdirSync(path).sort()) {
      const p = join(path, f),
        s = lstatSync(p);
      if (s.isDirectory()) walk(p);
      else if (s.isFile()) {
        const bytes = readFileSync(p);
        assert.ok(
          !bytes.includes("ZONA_RELEASE_SYNTHETIC_BUILD_CANARY"),
          "Private synthetic build variable appeared in compiled output",
        );
        out.push({ path: relative(dir, p), bytes: bytes.length, sha256: digest(bytes) });
      }
    }
  }
  walk(dir);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}
assert.ok(existsSync(".output/server/index.mjs"), "Build candidate first");
const built = tree(resolve(".output"));
const temp = mkdtempSync(join(tmpdir(), "zona-artifact-rollback-"));
let archiveHash;
try {
  const archive = join(temp, "candidate.tar.gz");
  execFileSync("tar", ["-czf", archive, "-C", root, ".output"]);
  archiveHash = digest(readFileSync(archive));
  cpSync(resolve(".output"), join(temp, "faulted"), { recursive: true });
  rmSync(join(temp, "faulted", "server", "index.mjs"));
  assert.notDeepEqual(tree(join(temp, "faulted")), built);
  mkdirSync(join(temp, "restored"));
  execFileSync("tar", ["-xzf", archive, "-C", join(temp, "restored")]);
  assert.deepEqual(tree(join(temp, "restored", ".output")), built);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
const auditPath =
  process.env.DEPENDENCY_AUDIT_PATH ?? join(artifactDir, "dependency-audit-final.json");
let advisories = null;
if (existsSync(auditPath)) {
  const data = JSON.parse(readFileSync(auditPath, "utf8"));
  advisories = Object.fromEntries(
    Object.entries(data).map(([name, items]) => [name, [...new Set(items.map((n) => n.severity))]]),
  );
}
const report = {
  createdAt: new Date().toISOString(),
  gitHead: execFileSync("git", ["rev-parse", "HEAD"]).toString().trim(),
  gitBranch: execFileSync("git", ["branch", "--show-current"]).toString().trim(),
  sourceTreeSha256: digest(JSON.stringify(manifest)),
  artifactTreeSha256: digest(JSON.stringify(built)),
  artifactArchiveSha256: archiveHash,
  sourceFiles: manifest,
  builtFiles: built,
  secretScan: { unexpectedLiterals: problems.length, fixtureExceptions },
  artifactRollback: {
    tested: true,
    scope:
      "Roundtrip of the same local candidate after a missing-entry failure; not a prior production release",
  },
  dependencies: advisories,
  productionApproved: false,
  gate: "NO-GO until hosted staging, remaining security findings and explicit production approval are resolved",
};
writeFileSync(join(artifactDir, "release-manifest.json"), JSON.stringify(report, null, 2));
console.log(
  JSON.stringify({
    state: "passed",
    sourceFiles: manifest.length,
    builtFiles: built.length,
    sourceTreeSha256: report.sourceTreeSha256,
    artifactTreeSha256: report.artifactTreeSha256,
    secretScan: report.secretScan,
    artifactRollback: report.artifactRollback,
    productionApproved: false,
  }),
);
