import { z } from "zod";
import type { NormalizedEntry } from "../rss/normalization.ts";
export const ALGORITHM = "local-concepts-v1";
export const policySchema = z
  .object({
    weights: z
      .object({
        mexico: z.number().int().min(0).max(100),
        novelty: z.number().int().min(0).max(100),
        impact: z.number().int().min(0).max(100),
        reliability: z.number().int().min(0).max(100),
        diversity: z.number().int().min(0).max(100),
      })
      .strict(),
    similarityThreshold: z.number().min(0.6).max(0.98),
    windowHours: z.number().int().min(1).max(168),
    republicationDays: z.number().int().min(1).max(90),
    prioritizeAt: z.number().int().min(1).max(100),
    discardBelow: z.number().int().min(0).max(99),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (
      Object.values(p.weights).reduce((a, b) => a + b, 0) !== 100 ||
      p.discardBelow >= p.prioritizeAt
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pesos deben sumar 100 y umbrales estar ordenados.",
      });
  });
export type Policy = z.infer<typeof policySchema>;
export interface ItemSource {
  feedId: string;
  medium: string;
  host: string;
  country: string;
  trust: number;
  topic: string;
  url: string;
  feedUrl: string;
  normalized: Pick<NormalizedEntry, "entities" | "tags" | "updatedDate" | "version">;
  title: string;
  publishedAt: string | null;
  firstSeenAt: string;
}
export interface EventItem {
  id: string;
  url: string;
  sources: ItemSource[];
}
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const stop = new Set(
  "a al an and as at con de del el en es for from la las le los new nuevo nueva of on para por que se the to un una y with este esta su sus".split(
    " ",
  ),
);
const concepts: Record<string, string> = Object.fromEntries(
  Object.entries({
    launch:
      "lanza lanzamiento estrena estreno presenta presentado debut unveils launches launch unveiled",
    recall: "recall recalls revision retirada retira seguridad safety",
    price: "precio precios price prices cost costo",
    production: "produccion fabrica planta factory production manufacturing",
    electric: "electrico electric electrico electrica ev electrification",
    mexico: "mexico mexicano mexicana mexican",
    sale: "ventas venta sales sold",
    test: "prueba pruebas comparativa review reviews comparison",
    technology: "tecnologia technology software bateria battery autonomous autonomo",
  }).flatMap(([concept, words]) => words.split(" ").map((w) => [w, concept])),
);
function tokens(title: string): string[] {
  return (
    fold(title)
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((t) => t.length > 1 && !stop.has(t)) ?? []
  );
}
function vector(title: string) {
  const result = new Map<string, number>();
  for (const word of tokens(title)) {
    const key = concepts[word] ?? word;
    result.set(key, (result.get(key) ?? 0) + 1);
  }
  return result;
}
// Actual local semantic projection over a finite bilingual concept vocabulary, not embeddings.
export function semanticSimilarity(a: string, b: string): number {
  const x = vector(a),
    y = vector(b);
  let dot = 0,
    xx = 0,
    yy = 0;
  for (const [k, v] of x) {
    dot += v * (y.get(k) ?? 0);
    xx += v * v;
  }
  for (const v of y.values()) yy += v * v;
  return xx && yy ? dot / Math.sqrt(xx * yy) : 0;
}
function features(item: EventItem) {
  const source = item.sources[0]!;
  const normalized = source.normalized;
  return {
    title: source.title,
    brands: normalized.entities.filter((e) => e.kind === "brand").map((e) => fold(e.name)),
    models: normalized.entities.filter((e) => e.kind === "model").map((e) => fold(e.name)),
    tags: normalized.tags.map(fold),
    numbers: tokens(source.title).filter((t) => /^\d+$/.test(t)),
    concepts: [...vector(source.title).keys()].filter((k) =>
      ["launch", "recall", "price", "production", "sale", "test"].includes(k),
    ),
    date: source.publishedAt ? Date.parse(source.publishedAt) : null,
  };
}
const overlap = (a: string[], b: string[]) => a.filter((x) => b.includes(x)).length;
export interface Match {
  accepted: boolean;
  relation: "related" | "republication";
  similarity: number;
  hours: number | null;
  brandMatches: number;
  modelMatches: number;
  factMatches: number;
  reason: string;
}
export function matchItems(a: EventItem, b: EventItem, p: Policy): Match {
  const x = features(a),
    y = features(b),
    similarity = semanticSimilarity(x.title, y.title);
  const hours = x.date !== null && y.date !== null ? Math.abs(x.date - y.date) / 3600000 : null;
  const result: Match = {
    accepted: false,
    relation: "related",
    similarity: Math.round(similarity * 10000) / 10000,
    hours,
    brandMatches: overlap(x.brands, y.brands),
    modelMatches: overlap(x.models, y.models),
    factMatches: overlap(x.tags, y.tags) + overlap(x.numbers, y.numbers),
    reason: "insufficient_evidence",
  };
  if (a.id === b.id || a.url === b.url)
    return { ...result, accepted: true, reason: "canonical_url" };
  if (x.models.length && y.models.length && !result.modelMatches)
    return { ...result, reason: "different_models" };
  const years = (v: string[]) => v.filter((n) => /^20\d\d$/.test(n));
  if (
    years(x.numbers).length &&
    years(y.numbers).length &&
    !overlap(years(x.numbers), years(y.numbers))
  )
    return { ...result, reason: "different_years" };
  if (x.concepts.length && y.concepts.length && !overlap(x.concepts, y.concepts))
    return { ...result, reason: "different_event_types" };
  if (hours === null) return { ...result, reason: "publication_date_missing" };
  const specific = result.modelMatches > 0 || (result.brandMatches > 0 && result.factMatches > 0);
  if (
    specific &&
    fold(x.title) === fold(y.title) &&
    hours > p.windowHours &&
    hours <= p.republicationDays * 24
  )
    return {
      ...result,
      accepted: true,
      relation: "republication",
      reason: "same_title_later_date",
    };
  if (hours > p.windowHours) return { ...result, reason: "outside_time_window" };
  return {
    ...result,
    accepted: similarity >= p.similarityThreshold && specific,
    reason:
      similarity >= p.similarityThreshold && specific
        ? "semantic_entities_date_facts"
        : "insufficient_evidence",
  };
}
export type Decision = "prioritized" | "review" | "discarded";
export interface Score {
  total: number;
  decision: Decision;
  components: Record<keyof Policy["weights"], number>;
  basis: {
    sourceIds: string[];
    independentHosts: number;
    topic: string;
    topicCount: number;
    eventCount: number;
    ageHours: number | null;
    mexicoCountry: boolean;
    mexicoMention: boolean;
    impactSignals: string[];
    meanTrust: number;
    republications: number;
  };
  explanations: string[];
}
export function scoreEvent(
  items: EventItem[],
  p: Policy,
  now: Date,
  topicCounts: Map<string, number>,
  eventCount: number,
  republications: number,
): Score {
  const sources = items.flatMap((i) => i.sources),
    hosts = new Map<string, ItemSource>();
  for (const s of sources)
    if (!hosts.has(s.host) || hosts.get(s.host)!.trust < s.trust) hosts.set(s.host, s);
  const independent = [...hosts.values()],
    topic = sources[0]?.topic ?? "sin_categoria",
    topicCount = topicCounts.get(topic) ?? 1;
  const dates = sources
    .map((s) => (s.publishedAt ? Date.parse(s.publishedAt) : NaN))
    .filter((d) => Number.isFinite(d) && d <= now.getTime());
  const ageHours = dates.length
    ? Math.max(0, (now.getTime() - Math.max(...dates)) / 3600000)
    : null;
  const mexicoCountry = sources.some((s) => s.country === "MX"),
    mexicoMention = sources.some((s) => vector(s.title).has("mexico"));
  const impactSignals = [
    ...new Set(
      sources.flatMap((s) =>
        [...vector(s.title).keys()].filter((t) =>
          ["recall", "price", "production", "sale", "technology", "electric"].includes(t),
        ),
      ),
    ),
  ];
  const meanTrust = independent.length
    ? independent.reduce((sum, s) => sum + s.trust, 0) / independent.length
    : 0;
  const components = {
    mexico: mexicoMention ? 100 : mexicoCountry ? 70 : 10,
    novelty: Math.max(
      0,
      (ageHours === null
        ? 20
        : ageHours <= 24
          ? 100
          : ageHours <= 72
            ? 70
            : ageHours <= 168
              ? 40
              : 10) - (republications ? 30 : 0),
    ),
    impact: Math.min(100, 20 + impactSignals.length * 25),
    reliability: Math.round(meanTrust),
    diversity: Math.round(100 * (1 - topicCount / Math.max(1, eventCount))),
  };
  const total = Math.round(
    (Object.keys(p.weights) as (keyof typeof components)[]).reduce(
      (s, k) => s + (components[k] * p.weights[k]) / 100,
      0,
    ),
  );
  const decision: Decision =
    total >= p.prioritizeAt ? "prioritized" : total < p.discardBelow ? "discarded" : "review";
  return {
    total,
    decision,
    components,
    basis: {
      sourceIds: [...new Set(sources.map((s) => s.feedId))].sort(),
      independentHosts: hosts.size,
      topic,
      topicCount,
      eventCount,
      ageHours,
      mexicoCountry,
      mexicoMention,
      impactSignals,
      meanTrust,
      republications,
    },
    explanations: [
      mexicoMention
        ? "Mención explícita de México"
        : mexicoCountry
          ? "Fuente catalogada en México; no demuestra alcance nacional"
          : "Sin señal explícita de México",
      ageHours === null
        ? "Fecha de publicación desconocida o futura; sin bonificación por actualidad"
        : `Antigüedad: ${Math.round(ageHours)} horas`,
      "Impacto por conceptos del título; no es una medición de audiencia",
      `Confianza editorial media por host: ${Math.round(meanTrust)}/100`,
      `Diversidad relativa al conjunto analizado: ${topicCount}/${eventCount} en el tema`,
      republications ? "Penalización por republicación" : "Sin republicación detectada",
      `Umbrales: priorizar ≥${p.prioritizeAt}; descartar <${p.discardBelow}`,
    ],
  };
}
