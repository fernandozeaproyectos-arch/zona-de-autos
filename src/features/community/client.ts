let csrf: string | undefined;
async function request<T>(path: string, data: unknown, withToken = true): Promise<T> {
  const r = await fetch(`/api/community${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(withToken && csrf ? { "X-Community-CSRF": csrf } : {}),
    },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (r.status === 401 || r.status === 403) csrf = undefined;
  if (!r.ok) throw new Error(result.message ?? "No se pudo confirmar la operación.");
  return result as T;
}
export async function interact<T>(path: string, data: unknown, consent: boolean) {
  if (!consent)
    throw new Error(
      "Acepta la cookie funcional para esta interacción; los favoritos locales tienen un permiso separado.",
    );
  if (!csrf) csrf = (await request<{ csrf: string }>("/session", { consent: true }, false)).csrf;
  return request<T>(path, data);
}
export async function forgetInteraction() {
  const result = await request("/forget", {}, false);
  csrf = undefined;
  return result;
}
