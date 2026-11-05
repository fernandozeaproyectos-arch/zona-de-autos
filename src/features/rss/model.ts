import { z } from "zod";
export const feedStates = ["pending", "active", "paused", "disabled"] as const;
export type FeedState = (typeof feedStates)[number];
export const feedStateLabels: Record<FeedState, string> = {
  pending: "Pendiente",
  active: "Activo",
  paused: "Pausado",
  disabled: "Baja",
};
export class RssError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}
export function normalizeFeedUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new RssError("INVALID_URL");
  }
  if (
    url.protocol !== "https:" ||
    (url.port && url.port !== "443") ||
    url.username ||
    url.password ||
    url.hash
  )
    throw new RssError("INVALID_URL");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    !host.includes(".") ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^\[/.test(host) ||
    /^[\d.]+$/.test(host)
  )
    throw new RssError("PRIVATE_TARGET");
  for (const key of url.searchParams.keys())
    if (/^(token|access_token|api_key|apikey|key|secret|password|auth|signature)$/i.test(key))
      throw new RssError("SECRET_URL");
  for (const key of [...url.searchParams.keys()])
    if (/^utm_|^(fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
  url.hostname = host;
  url.searchParams.sort();
  return url.href;
}
const safeUrl = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .transform((url, ctx) => {
    try {
      return normalizeFeedUrl(url);
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Se requiere URL HTTPS pública, sin credenciales, IP literal ni puerto alternativo.",
      });
      return z.NEVER;
    }
  });
export const feedInput = z
  .object({
    url: safeUrl,
    medium: z.string().trim().min(1).max(160),
    kind: z.enum(["official", "specialist", "other"]),
    language: z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/),
    country: z.string().regex(/^[A-Z]{2}$/),
    categoryId: z.string().uuid(),
    license: z.string().trim().min(1).max(1000),
    authorizationNote: z.string().trim().max(2000),
    authorized: z.boolean(),
    allowSummaries: z.boolean(),
    summaryLimit: z.number().int().min(0).max(1000),
    trust: z.number().int().min(0).max(100),
    state: z.enum(feedStates),
    frequencyMinutes: z.number().int().min(5).max(1440),
    priority: z.number().int().min(0).max(100),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.state === "active" &&
      (!value.authorized || !value.authorizationNote.trim() || !value.license.trim())
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Activar requiere autorización y evidencia documentada.",
      });
    if (value.allowSummaries && (!value.authorized || value.summaryLimit < 1))
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Los resúmenes requieren permiso explícito y límite de longitud.",
      });
  });
export type FeedInput = z.infer<typeof feedInput>;
export interface Feed {
  id: string;
  url: string;
  host: string;
  medium: string;
  kind: FeedInput["kind"];
  language: string;
  country: string;
  category_id: string;
  license: string;
  authorization_note: string;
  authorized: boolean;
  allow_summaries: boolean;
  summary_limit: number;
  trust: number;
  state: FeedState;
  frequency_minutes: number;
  priority: number;
  lock_version: number;
  etag: string | null;
  last_modified: string | null;
  effective_url: string | null;
  normalizer_version: string | null;
  redirect_count: number;
  last_checked_at: string | null;
  last_read_at: string | null;
  last_success_at: string | null;
  next_poll_at: string;
  consecutive_errors: number;
  last_error_code: string | null;
  item_count: number;
  pending_jobs: number;
}
export interface FeedItem {
  normalization: import("./normalization").NormalizedEntry | null;
  normalized_at: string | null;
  item_id: string;
  title: string;
  canonical_url: string;
  reported_url: string;
  feed_url: string;
  published_at: string | null;
  summary: string;
  first_seen_at: string;
  last_seen_at: string;
}
export interface FeedRun {
  id: string;
  outcome: string;
  request_url: string;
  http_status: number | null;
  error_code: string | null;
  entries_seen: number;
  added: number;
  updated: number;
  warnings: number;
  duration_ms: number;
  occurred_at: string;
}
export interface FeedDetail {
  feed: Feed;
  items: FeedItem[];
  runs: FeedRun[];
}
export const errorLabels: Record<string, string> = {
  NOT_ALLOWED: "Host no habilitado para el worker.",
  PRIVATE_TARGET: "Destino privado o no permitido.",
  INVALID_URL: "URL no válida.",
  SECRET_URL: "La URL contiene credenciales o tokens.",
  DNS_ERROR: "No se pudo resolver el host.",
  TIMEOUT: "Tiempo de espera agotado.",
  NETWORK: "No se pudo completar la conexión.",
  BODY_TOO_LARGE: "La respuesta supera el límite permitido.",
  INVALID_XML: "XML inválido o estructura no admitida.",
  UNSAFE_XML: "XML con DTD, entidades o profundidad no permitida.",
  TOO_MANY_ITEMS: "El feed supera el límite de entradas por respuesta.",
  INVALID_304: "El origen respondió 304 sin una consulta condicional previa.",
  REDIRECT_REVIEW: "La redirección requiere revisar y autorizar otro host.",
  REDIRECT_LOOP: "Demasiadas redirecciones.",
  HTTP_403: "HTTP 403: acceso rechazado por el origen o la red.",
  HTTP_401: "HTTP 401: fuente protegida, no configurada.",
  HTTP_429: "HTTP 429: límite del origen; se aplicará espera.",
  LEASE_EXPIRED: "El worker perdió su reserva; se reintentará.",
  STALE_CONFIG: "La configuración cambió o la fuente se dio de baja.",
  UNKNOWN: "No se completó la lectura. Revisa configuración y logs.",
};
export const sourceCandidates = [
  {
    name: "NHTSA",
    kind: "official",
    language: "en",
    country: "US",
    homepage: "https://www.nhtsa.gov/press-releases",
    note: "Sala de prensa oficial. Confirmar URL RSS/Atom y condiciones antes de registrar.",
  },
  {
    name: "ACEA",
    kind: "official",
    language: "en",
    country: "BE",
    homepage: "https://www.acea.auto/",
    note: "Asociación europea. Revisar canales de noticias y derechos de reutilización.",
  },
  {
    name: "Motorpasión",
    kind: "specialist",
    language: "es",
    country: "ES",
    homepage: "https://www.motorpasion.com/",
    note: "Medio especializado. Confirmar feed, licencia y permiso para resúmenes.",
  },
  {
    name: "Motor1",
    kind: "specialist",
    language: "en",
    country: "US",
    homepage: "https://www.motor1.com/",
    note: "Medio especializado. Confirmar edición regional, URL de sindicación y permisos.",
  },
] as const;
