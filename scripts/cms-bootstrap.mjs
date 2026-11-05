import { z } from "zod";
import { getCmsPool } from "../src/features/cms/database.server.ts";
import { bootstrap } from "../src/features/cms/auth.server.ts";
if (!["development", "staging"].includes(process.env.APP_ENV))
  throw new Error("Bootstrap is restricted to development/staging in this phase");
const email = z.string().email().max(254).parse(process.env.CMS_BOOTSTRAP_EMAIL);
const name = z.string().trim().min(1).max(200).parse(process.env.CMS_BOOTSTRAP_NAME);
const password = z.string().min(12).max(128).parse(process.env.CMS_BOOTSTRAP_PASSWORD);
const db = getCmsPool();
try {
  await bootstrap(db, email, name, password);
  console.log("Initial CMS administrator created; no credentials printed");
} catch {
  console.error("Bootstrap failed; verify secure configuration and existing accounts");
  process.exitCode = 1;
} finally {
  await db.end();
}
