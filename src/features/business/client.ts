import { consentVersion, type InsightEvent, type pages } from "./model";
export const preferenceKey = "zona-insights-choice-v1",
  preferenceEvent = "zona-insights-choice";
export function privacySignal() {
  return (
    navigator.doNotTrack === "1" ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  );
}
let locallyDenied = false;
export function preference(): "granted" | "denied" | "unset" {
  if (locallyDenied) return "denied";
  try {
    const v = JSON.parse(localStorage.getItem(preferenceKey) ?? "null");
    if (v?.version === consentVersion && v.expiresAt > Date.now())
      return v.status === "granted" ? "granted" : "denied";
  } catch {
    /* Measurement is optional and fails closed. */
  }
  return "unset";
}
function save(status: "granted" | "denied") {
  localStorage.setItem(
    preferenceKey,
    JSON.stringify({ version: consentVersion, status, expiresAt: Date.now() + 2592000000 }),
  );
  window.dispatchEvent(new Event(preferenceEvent));
}
export async function businessRequest<T>(
  path: string,
  data: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(8000),
  });
  const result = await r.json();
  if (!r.ok) throw new Error(result.message ?? "No se pudo confirmar la operación.");
  return result as T;
}
let nonce: string | undefined,
  session: Promise<string> | undefined,
  consentQueue: Promise<unknown> = Promise.resolve(),
  choice = 0;
export async function choosePrivacy(grant: boolean) {
  const version = ++choice;
  if (!grant) {
    locallyDenied = true;
    try {
      save("denied");
    } catch {
      /* Still revoke the server-side permission. */
    }
    nonce = undefined;
    session = undefined;
  }
  const action = consentQueue
    .catch(() => {})
    .then(async () => {
      if (grant) {
        if (privacySignal())
          throw new Error("Tu navegador solicita no ser medido. Respetamos esa señal.");
        const r = await businessRequest<{ csrf: string }>("/api/insights/consent", {
          consent: true,
          version: consentVersion,
        });
        if (choice === version) {
          try {
            locallyDenied = false;
            nonce = r.csrf;
            save("granted");
          } catch {
            await businessRequest("/api/insights/revoke", {});
            throw new Error(
              "El navegador no permite recordar tu elección. La medición seguirá desactivada.",
            );
          }
        }
      } else await businessRequest("/api/insights/revoke", {});
    });
  consentQueue = action;
  return action;
}
export async function sendInsight(event: InsightEvent, page: (typeof pages)[number], id?: string) {
  if (preference() !== "granted" || privacySignal()) return;
  try {
    if (!nonce) {
      session ??= businessRequest<{ csrf: string }>("/api/insights/session", {}).then(
        (r) => r.csrf,
      );
      nonce = await session;
    }
    if (preference() !== "granted" || privacySignal()) return;
    await businessRequest(
      "/api/insights/event",
      { id: id ?? crypto.randomUUID(), event, page },
      { "X-Insights-CSRF": nonce },
    );
  } catch {
    nonce = undefined;
    session = undefined; /* Never block reading or commerce for optional telemetry. */
  }
}
