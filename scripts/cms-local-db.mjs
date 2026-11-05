const { default: EmbeddedPostgres } = await import(
  process.env.CMS_LOCAL_PG_MODULE ??
    "/workspace/.onboarding-tools/node_modules/embedded-postgres/dist/index.js"
);
import {
  existsSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  renameSync,
  lstatSync,
  unlinkSync,
  copyFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
const root = "/workspace/.onboarding-tools/cms-runtime";
mkdirSync(root, { recursive: true, mode: 0o700 });
// A restored cloud workspace can retain a zombie PID and socket metadata.
// Recover only our exact cluster with positive evidence of a terminated process.
const pidFile = `${root}/data/postmaster.pid`;
const socketPath = "/tmp/.s.PGSQL.55432";
const metadataFile = existsSync(pidFile)
  ? pidFile
  : existsSync(`${socketPath}.lock`)
    ? `${socketPath}.lock`
    : null;
if (metadataFile) {
  const fields = readFileSync(metadataFile, "utf8").split("\n");
  const pid = Number(fields[0]);
  let zombie = false;
  try {
    const status = readFileSync(`/proc/${pid}/stat`, "utf8");
    zombie =
      status
        .slice(status.lastIndexOf(")") + 1)
        .trim()
        .split(" ")[0] === "Z";
  } catch {
    /* Unknown status never authorizes cleanup. */
  }
  if (zombie && fields[1] === `${root}/data` && fields[3] === "55432") {
    const socket = "/tmp/.s.PGSQL.55432";
    const lock = `${socket}.lock`;
    const ownLock = existsSync(lock) && readFileSync(lock, "utf8").split("\n")[0] === String(pid);
    if (existsSync(lock) && !ownLock)
      throw new Error("Local PostgreSQL socket belongs to another process; refusing recovery");
    const stamp = Date.now();
    if (existsSync(pidFile)) renameSync(pidFile, `${root}/stale-postmaster-${stamp}.pid`);
    if (ownLock) {
      copyFileSync(lock, `${root}/stale-socket-${stamp}.lock`);
      unlinkSync(lock);
      if (existsSync(socket) && lstatSync(socket).isSocket()) unlinkSync(socket);
    }
    console.log("Recovered stale local PostgreSQL process metadata; database files preserved");
  }
}

const credentialsFile = `${root}/credentials.json`;
if (!existsSync(credentialsFile))
  writeFileSync(credentialsFile, JSON.stringify({ password: randomBytes(32).toString("hex") }), {
    mode: 0o600,
  });
const { password } = JSON.parse(readFileSync(credentialsFile, "utf8"));
const server = new EmbeddedPostgres({
  databaseDir: `${root}/data`,
  user: "cms_local",
  password,
  port: 55432,
  persistent: true,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  onLog: () => {},
  onError: () => {},
});
if (!existsSync(`${root}/data/PG_VERSION`)) await server.initialise();
await server.start();
const client = server.getPgClient();
await client.connect();
for (const name of ["zona_cms_dev", "zona_cms_test"]) {
  if (!(await client.query("SELECT datname FROM pg_database WHERE datname=$1", [name])).rowCount)
    await client.query(`CREATE DATABASE ${name}`);
}
await client.end();
writeFileSync(
  `${root}/development.env`,
  `APP_ENV=development\nCMS_DATABASE_URL=postgresql://cms_local:${password}@127.0.0.1:55432/zona_cms_dev\nCMS_TEST_DATABASE_URL=postgresql://cms_local:${password}@127.0.0.1:55432/zona_cms_test\n`,
  { mode: 0o600 },
);
console.log(
  "Local PostgreSQL ready on loopback; development/test databases isolated; credentials stored privately",
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, async () => {
    await server.stop();
    process.exit(0);
  });
setInterval(() => {}, 60000);
