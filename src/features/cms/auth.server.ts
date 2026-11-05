import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { CmsError, transaction } from "./database.server.ts";
import type { Actor, Role } from "./model.ts";

const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export async function hashPassword(password: string): Promise<string> {
  if (password.length < 12 || password.length > 128)
    throw new CmsError(400, "VALIDATION", "La contraseña debe tener entre 12 y 128 caracteres.");
  const salt = randomBytes(16).toString("hex");
  const key = (await derive(password, salt)) as Buffer;
  return `scrypt-v1:${salt}:${key.toString("hex")}`;
}
async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const [, salt, expected] = hash.split(":");
  const key = (await derive(password, salt ?? "unconfigured-account")) as Buffer;
  const target = Buffer.from(expected ?? "00".repeat(64), "hex");
  return target.length === key.length && timingSafeEqual(target, key);
}
export async function actorForSession(
  db: Pool | PoolClient,
  token: string | undefined,
): Promise<Actor> {
  if (!token || !/^[a-f0-9]{64}$/.test(token))
    throw new CmsError(401, "UNAUTHENTICATED", "Inicia sesión para acceder al CMS.");
  const result = await db.query<{ id: string; display_name: string; role: Role }>(
    "SELECT u.id,u.display_name,u.role FROM cms_sessions s JOIN cms_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active",
    [digest(token)],
  );
  const user = result.rows[0];
  if (!user) throw new CmsError(401, "UNAUTHENTICATED", "La sesión no es válida o ha caducado.");
  return { id: user.id, displayName: user.display_name, role: user.role };
}
export async function login(
  db: Pool,
  email: string,
  password: string,
): Promise<{ token: string; actor: Actor }> {
  const result = await transaction(db, async (client) => {
    const found = await client.query<{
      id: string;
      display_name: string;
      role: Role;
      password_hash: string;
      active: boolean;
      failed_attempts: number;
      locked_until: Date | null;
    }>("SELECT * FROM cms_users WHERE email=$1 FOR UPDATE", [email.toLowerCase()]);
    const user = found.rows[0];
    const valid = await verifyPassword(password, user?.password_hash ?? "");
    if (
      !user ||
      !valid ||
      !user.active ||
      (user.locked_until && user.locked_until.getTime() > Date.now())
    ) {
      if (user)
        await client.query(
          "UPDATE cms_users SET failed_attempts=CASE WHEN locked_until<now() THEN 1 ELSE failed_attempts+1 END, locked_until=CASE WHEN locked_until<now() THEN NULL WHEN failed_attempts>=4 THEN now()+interval '15 minutes' ELSE locked_until END WHERE id=$1",
          [user.id],
        );
      return null;
    }
    await client.query("UPDATE cms_users SET failed_attempts=0, locked_until=NULL WHERE id=$1", [
      user.id,
    ]);
    const token = randomBytes(32).toString("hex");
    await client.query("DELETE FROM cms_sessions WHERE expires_at<now()");
    await client.query(
      "INSERT INTO cms_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '8 hours')",
      [digest(token), user.id],
    );
    await client.query("INSERT INTO cms_audit(actor_id,action) VALUES($1,'session_created')", [
      user.id,
    ]);
    return { token, actor: { id: user.id, displayName: user.display_name, role: user.role } };
  });
  if (!result)
    throw new CmsError(
      401,
      "INVALID_CREDENTIALS",
      "Credenciales inválidas o acceso temporalmente bloqueado.",
    );
  return result;
}
export async function logout(db: Pool, token: string): Promise<void> {
  await db.query("DELETE FROM cms_sessions WHERE token_hash=$1", [digest(token)]);
}
export async function bootstrap(
  db: Pool,
  email: string,
  name: string,
  password: string,
): Promise<void> {
  const hash = await hashPassword(password);
  await transaction(db, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(731903827)");
    if ((await client.query("SELECT id FROM cms_users LIMIT 1")).rowCount)
      throw new CmsError(
        409,
        "ALREADY_CONFIGURED",
        "El CMS ya tiene usuarios; utiliza la gestión autorizada.",
      );
    const created = await client.query<{ id: string }>(
      "INSERT INTO cms_users(email,display_name,role,password_hash) VALUES($1,$2,'superadministrador',$3) RETURNING id",
      [email.toLowerCase(), name, hash],
    );
    const id = created.rows[0]!.id;
    await client.query("INSERT INTO cms_authors(user_id,name) VALUES($1,$2)", [id, name]);
    await client.query("INSERT INTO cms_audit(actor_id,action) VALUES($1,'bootstrap')", [id]);
  });
}
