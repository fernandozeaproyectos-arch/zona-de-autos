import { operationsContext } from "../src/features/operations/guard.server.ts";
import { getCmsPool, transaction } from "../src/features/cms/database.server.ts";
import { SafeHttpsTransport } from "../src/features/rss/transport.server.ts";
import { pollTick } from "../src/features/rss/worker.server.ts";
const db = getCmsPool();
const hosts = (process.env.RSS_ALLOWED_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);
const transport = new SafeHttpsTransport(hosts);
const watch = process.argv.includes("--watch");
let stopping = false;
let wake;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    stopping = true;
    wake?.();
  });
try {
  do {
    console.log(JSON.stringify(await pollTick(db, transport)));
    if (!watch || stopping) break;
    const context = await transaction(db, (c) => operationsContext(c));
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, context.settings.pollIntervalSeconds * 1000);
      wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  } while (!stopping);
} catch {
  console.error("RSS worker failed; inspect private source health and database connectivity.");
  process.exitCode = 1;
} finally {
  await db.end();
}
