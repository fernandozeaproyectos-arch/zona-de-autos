import { getCmsPool } from "../src/features/cms/database.server.ts";
import { runDuePublications } from "../src/features/cms/service.server.ts";
const db = getCmsPool();
try {
  console.log(`Scheduled publications processed: ${await runDuePublications(db)}`);
} catch {
  console.error("Scheduled publication failed; inspect restricted service diagnostics");
  process.exitCode = 1;
} finally {
  await db.end();
}
