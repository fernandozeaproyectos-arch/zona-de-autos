import { getCmsPool } from "../src/features/cms/database.server.ts";
import { cleanupCommunity } from "../src/features/community/service.server.ts";
const appEnv = process.env.APP_ENV;
if (!["development", "staging"].includes(appEnv) || !process.argv.includes(`--confirm=${appEnv}`))
  throw new Error(
    "Cleanup requires explicit development/staging confirmation; production is blocked",
  );
const db = getCmsPool();
try {
  console.log(JSON.stringify(await cleanupCommunity(db)));
} finally {
  await db.end();
}
