import { getCmsPool, transaction } from "../src/features/cms/database.server.ts";
import { operationsContext } from "../src/features/operations/guard.server.ts";
import { operationsTick } from "../src/features/operations/runner.server.ts";
import { SafeHttpsTransport } from "../src/features/rss/transport.server.ts";
const db = getCmsPool(),
  transport = new SafeHttpsTransport(
    (process.env.RSS_ALLOWED_HOSTS ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
  );
const watch = process.argv.includes("--watch");
let stopping = false,
  wake;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    stopping = true;
    wake?.();
  });
try {
  do {
    console.log(JSON.stringify(await operationsTick(db, transport)));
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
  console.error("Operational cycle failed; inspect private dashboard and database connectivity.");
  process.exitCode = 1;
} finally {
  await db.end();
}
