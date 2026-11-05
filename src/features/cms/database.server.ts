import { createLogger } from "../../infrastructure/logger.ts";
import pg from "pg";
import type { Pool, PoolClient } from "pg";

export class CmsError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const log = createLogger((line) => console.error(line));
let pool: Pool | undefined;
export function getCmsPool(): Pool {
  if (pool) return pool;
  const url = process.env["CMS_DATABASE_URL"];
  const appEnv = process.env["APP_ENV"];
  if (!url || !["development", "staging", "production"].includes(appEnv ?? "")) {
    throw new CmsError(
      503,
      "NOT_CONFIGURED",
      "CMS no configurado: falta la conexión segura de base de datos y APP_ENV.",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new CmsError(503, "NOT_CONFIGURED", "Configuración del CMS inválida.");
  }
  if (!["postgres:", "postgresql:"].includes(parsed.protocol))
    throw new CmsError(503, "NOT_CONFIGURED", "Se requiere PostgreSQL.");
  if (appEnv !== "development" && parsed.searchParams.get("sslmode") !== "verify-full") {
    throw new CmsError(
      503,
      "NOT_CONFIGURED",
      "Staging y producción requieren TLS con verificación completa.",
    );
  }
  pool = new pg.Pool({
    connectionString: url,
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    statement_timeout: 10000,
  });
  pool.on("error", () => {
    log("service_unavailable");
  });
  return pool;
}
export async function transaction<T>(
  db: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
