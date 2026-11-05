import type { ParsedItem } from "./parser.ts";
import { normalizeSourceDate, type SourceDate } from "./dates.ts";
export const NORMALIZER_VERSION = "rss-metadata-v1";
export interface Provenance {
  feedId: string;
  medium: string;
  feedUrl: string;
  itemUrl: string;
  publishedAt: string | null;
  updatedAt?: string | null;
  observedAt: string;
  license: string;
  feedVersion: number;
}
export interface NormalizedFact {
  field:
    | "title"
    | "url"
    | "published_at"
    | "updated_at"
    | "language"
    | "author"
    | "tag"
    | "brand"
    | "model"
    | "summary";
  value: string;
  method: "reported" | "feed_default" | "dictionary_mention";
  source: Provenance;
}
export interface NormalizedEntry {
  version: string;
  sourceDate: SourceDate;
  updatedDate: SourceDate;
  language: string | null;
  authors: string[];
  tags: string[];
  entities: { kind: "brand" | "model"; name: string; brand?: string }[];
  facts: NormalizedFact[];
  warnings: string[];
}
export function canonicalLanguage(value: string): string | null {
  if (!value || value.length > 35) return null;
  try {
    return Intl.getCanonicalLocales(value.replace(/_/g, "-"))[0] ?? null;
  } catch {
    return null;
  }
}
const clean = (value: string) =>
  value
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
const unique = (values: string[]) => [
  ...new Map(values.map((v) => [v.toLocaleLowerCase("es"), v])).values(),
];
const brands = [
  "Toyota",
  "Honda",
  "Ford",
  "Chevrolet",
  "Volkswagen",
  "Nissan",
  "Renault",
  "Mazda",
  "Kia",
  "Hyundai",
  "BMW",
  "Audi",
  "Mercedes-Benz",
  "Tesla",
  "Peugeot",
  "BYD",
];
const models = [
  { brand: "Toyota", name: "Corolla" },
  { brand: "Toyota", name: "RAV4" },
  { brand: "Honda", name: "Civic" },
  { brand: "Ford", name: "Mustang" },
  { brand: "Mazda", name: "CX-5" },
  { brand: "Tesla", name: "Model 3" },
  { brand: "Nissan", name: "Qashqai" },
];
const mention = (text: string, name: string) =>
  new RegExp(
    `(^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`,
    "iu",
  ).test(text);
export function normalizeEntry(
  entry: ParsedItem,
  context: { source: Provenance; language: string; allowSummaries: boolean; summaryLimit: number },
): NormalizedEntry {
  const sourceDate = normalizeSourceDate(entry.metadata?.date ?? "");
  const updatedDate = normalizeSourceDate(entry.metadata?.updatedDate ?? "");
  const source = { ...context.source, publishedAt: sourceDate.utc, updatedAt: updatedDate.utc };
  const warnings: string[] = [];
  if (sourceDate.status !== "valid") warnings.push(`date_${sourceDate.status}`);
  if (!["valid", "missing"].includes(updatedDate.status)) warnings.push("updated_date_invalid");
  const reportedLanguage = canonicalLanguage(entry.metadata?.language ?? "");
  const language = reportedLanguage ?? canonicalLanguage(context.language);
  if (!reportedLanguage)
    warnings.push(
      entry.metadata?.language ? "language_invalid_feed_default" : "language_feed_default",
    );
  const authors = unique(
    (entry.metadata?.authors ?? []).map(clean).filter((v) => v && !v.includes("@")),
  ).slice(0, 10);
  if (!authors.length) warnings.push("authors_missing");
  const tags = unique((entry.metadata?.tags ?? []).map(clean).filter(Boolean)).slice(0, 30);
  const title = clean(entry.title);
  const entities: NormalizedEntry["entities"] = brands
    .filter((b) => mention(title, b))
    .map((name) => ({ kind: "brand", name }));
  for (const model of models)
    if (mention(title, model.brand) && mention(title, model.name))
      entities.push({ kind: "model", ...model });
  const facts: NormalizedFact[] = [];
  const add = (
    field: NormalizedFact["field"],
    value: string | null,
    method: NormalizedFact["method"] = "reported",
  ) => {
    if (value) facts.push({ field, value, method, source });
  };
  add("title", title);
  add("url", entry.url);
  add("published_at", sourceDate.utc);
  add("updated_at", updatedDate.utc);
  add("language", language, reportedLanguage ? "reported" : "feed_default");
  for (const author of authors) add("author", author);
  for (const tag of tags) add("tag", tag);
  for (const entity of entities) add(entity.kind, entity.name, "dictionary_mention");
  if (context.allowSummaries)
    add(
      "summary",
      clean(entry.summary).slice(0, Math.max(0, Math.min(1000, context.summaryLimit))),
    );
  return {
    version: NORMALIZER_VERSION,
    sourceDate,
    updatedDate,
    language,
    authors,
    tags,
    entities,
    facts,
    warnings,
  };
}
