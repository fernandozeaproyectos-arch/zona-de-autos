import { readFile } from "node:fs/promises";
import * as http from "node:http";

// Node 24+: honor the managed environment's proxy and credential injection.
if (typeof http.setGlobalProxyFromEnv === "function") http.setGlobalProxyFromEnv();

try {
  const origin = process.env.ZONA_OPERATIONS_ORIGIN;
  const token = process.env.ZONA_OPERATIONS_TOKEN;
  if (!origin || !token)
    throw new Error(
      "Configura ZONA_OPERATIONS_ORIGIN y el secreto ZONA_OPERATIONS_TOKEN en Codex.",
    );
  const url = new URL(origin);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("Usa un origen HTTPS sin rutas ni credenciales.");
  url.pathname = "/api/cloud-operations";
  const body = process.argv[2] ? await readFile(process.argv[2], "utf8") : '{"action":"health"}';
  JSON.parse(body);
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body,
    redirect: "manual",
    signal: AbortSignal.timeout(150000),
  });
  if (response.status >= 300 && response.status < 400)
    throw new Error(
      "El dominio redirige. Configura el dominio final y autorízalo para el secreto; no se reenvió el token.",
    );
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error(
      `El conector no respondió con JSON (HTTP ${response.status}); comprueba el despliegue.`,
    );
  console.log(JSON.stringify(await response.json(), null, 2));
  if (!response.ok) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : "No se pudo conectar");
  process.exitCode = 1;
}
