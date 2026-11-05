import { XMLParser, XMLValidator } from "fast-xml-parser";
import { RssError, normalizeFeedUrl } from "./model.ts";
import { normalizeSourceDate } from "./dates.ts";
const parser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: false,
  htmlEntities: false,
  trimValues: true,
  maxNestedTags: 32,
});
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const list = (value: unknown): unknown[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];
const raw = (value: unknown): string =>
  typeof value === "string"
    ? value
    : typeof value === "number"
      ? String(value)
      : typeof obj(value)["#text"] === "string"
        ? (obj(value)["#text"] as string)
        : "";
const xmlText = (value: string) =>
  value.replace(
    /&(amp|lt|gt|quot|apos);/g,
    (_, name: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[name] ?? "",
  );
function authorName(value: unknown, atom: boolean): string {
  const name = plainText(atom ? obj(value)["name"] : value, 160);
  if (!name.includes("@")) return name;
  // RSS commonly reports an email followed by a human name in parentheses.
  const attributed = name.match(/\(([^()@]+)\)\s*$/)?.[1]?.trim() ?? "";
  return attributed;
}
export function plainText(value: unknown, limit: number): string {
  return raw(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(
      /&(amp|lt|gt|quot|apos|nbsp);/g,
      (_, entity: string) =>
        ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " })[entity] ?? " ",
    )
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code: string) => {
      const n = code[0]?.toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
    })
    .replace(/\p{Cc}/gu, " ")
    .replace(/\p{Cf}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFC")
    .slice(0, limit);
}
function xml(text: string): Record<string, unknown> {
  if (new TextEncoder().encode(text).length > 2 * 1024 * 1024) throw new RssError("BODY_TOO_LARGE");
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new RssError("UNSAFE_XML");
  try {
    if (XMLValidator.validate(text) !== true) throw new Error();
    return obj(parser.parse(text));
  } catch {
    throw new RssError("INVALID_XML");
  }
}
export function canonicalUrl(value: string, base: string): string {
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    throw new RssError("INVALID_URL");
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.port && !["80", "443"].includes(url.port)) ||
    !url.hostname.includes(".") ||
    url.hostname.endsWith(".localhost") ||
    url.hostname.endsWith(".local") ||
    url.hostname.endsWith(".internal") ||
    /^[\d.]+$/.test(url.hostname) ||
    url.hostname.startsWith("[")
  )
    throw new RssError("INVALID_URL");
  url.hash = "";
  for (const key of [...url.searchParams.keys()])
    if (/^utm_|^(fbclid|gclid|mc_cid|mc_eid)$/i.test(key)) url.searchParams.delete(key);
  for (const key of url.searchParams.keys())
    if (/^(token|access_token|api_key|apikey|secret|password|auth|signature)$/i.test(key))
      throw new RssError("SECRET_URL");
  url.searchParams.sort();
  return url.href;
}
export interface ParsedItem {
  externalId: string;
  title: string;
  url: string;
  publishedAt: string | null;
  summary: string;
  metadata?: {
    date: string;
    updatedDate?: string;
    language: string;
    authors: string[];
    tags: string[];
  };
}
export function parseSyndication(
  text: string,
  baseUrl: string,
  summaryLimit = 0,
): { items: ParsedItem[]; skipped: number } {
  const tree = xml(text);
  const rss = obj(obj(tree["rss"])["channel"]);
  const atom = obj(tree["feed"]);
  const isAtom = !!tree["feed"];
  if (!tree["rss"] && !tree["feed"]) throw new RssError("INVALID_XML");
  const entries = list(isAtom ? atom["entry"] : rss["item"]);
  if (entries.length > 1000) throw new RssError("TOO_MANY_ITEMS");
  const items: ParsedItem[] = [];
  let skipped = 0;
  for (const entry of entries) {
    const e = obj(entry);
    const title = plainText(e["title"], 300);
    let link = isAtom
      ? raw(
          obj(
            list(e["link"]).find((value) => {
              const rel = obj(value)["@_rel"];
              return rel === undefined || rel === "alternate";
            }),
          )["@_href"],
        )
      : raw(e["link"]);
    if (!link && !isAtom && obj(e["guid"])["@_isPermaLink"] !== "false") link = raw(e["guid"]);
    try {
      if (!title || !link) throw new Error();
      const url = canonicalUrl(xmlText(link), baseUrl);
      const date = raw(isAtom ? e["published"] : (e["pubDate"] ?? e["date"] ?? e["dc:date"]));
      const normalizedDate = normalizeSourceDate(date);
      const externalId = raw(isAtom ? e["id"] : e["guid"]).slice(0, 1000) || url;
      items.push({
        externalId,
        title,
        url,
        publishedAt: normalizedDate.utc,
        metadata: {
          date: date.slice(0, 128),
          updatedDate: isAtom ? raw(e["updated"]).slice(0, 128) : "",
          language: plainText(e["@_lang"] ?? (isAtom ? atom["@_lang"] : rss["language"]), 35),
          authors: [...list(e["author"]), ...list(e["creator"])]
            .map((value) => authorName(value, isAtom))
            .filter(Boolean)
            .slice(0, 10),
          tags: list(e["category"])
            .map((value) => plainText(isAtom ? obj(value)["@_term"] : value, 80))
            .filter(Boolean)
            .slice(0, 30),
        },
        summary: summaryLimit
          ? plainText(isAtom ? e["summary"] : e["description"], Math.min(1000, summaryLimit))
          : "",
      });
    } catch {
      skipped++;
    }
  }
  return { items, skipped };
}
const columns = [
  "url",
  "medium",
  "kind",
  "language",
  "country",
  "category",
  "license",
  "frequency_minutes",
  "priority",
  "trust",
] as const;
export interface ImportRow {
  url: string;
  medium: string;
  kind: string;
  language: string;
  country: string;
  category: string;
  license: string;
  frequency_minutes: string;
  priority: string;
  trust: string;
}
export function parseCsv(text: string): ImportRow[] {
  if (text.length > 500000) throw new RssError("BODY_TOO_LARGE");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let closed = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < input.length; index++) {
    const char = input[index]!;
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else cell += char;
    } else if (char === '"' && !cell && !closed) quoted = true;
    else if (char === "," || char === "\n" || char === "\r") {
      row.push(cell);
      cell = "";
      closed = false;
      if (char !== ",") {
        if (char === "\r" && input[index + 1] === "\n") index++;
        if (row.some((value) => value.trim())) rows.push(row);
        row = [];
      }
    } else {
      if (closed || char === '"') throw new RssError("INVALID_CSV");
      cell += char;
    }
  }
  if (quoted) throw new RssError("INVALID_CSV");
  if (cell || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim())) rows.push(row);
  }
  const header = rows.shift()?.map((value) => value.trim());
  if (
    !header?.length ||
    new Set(header).size !== header.length ||
    header.some((key) => !columns.includes(key as (typeof columns)[number]))
  )
    throw new RssError("INVALID_CSV");
  if (!header.includes("url") || !header.includes("medium")) throw new RssError("INVALID_CSV");
  if (rows.length > 200) throw new RssError("TOO_MANY_ROWS");
  return rows.map((values) => {
    if (values.length !== header.length) throw new RssError("INVALID_CSV");
    const result = Object.fromEntries(
      columns.map((column) => [column, ""]),
    ) as unknown as ImportRow;
    for (const [index, column] of header.entries())
      result[column as keyof ImportRow] = values[index]!.trim();
    return result;
  });
}
export function parseOpml(text: string): ImportRow[] {
  const tree = xml(text);
  if (!tree["opml"]) throw new RssError("INVALID_OPML");
  const result: ImportRow[] = [];
  const visit = (value: unknown, depth: number) => {
    if (depth > 20) throw new RssError("UNSAFE_XML");
    for (const node of list(value)) {
      const outline = obj(node);
      const url = xmlText(raw(outline["@_xmlUrl"]));
      if (url) {
        result.push({
          url: normalizeFeedUrl(url),
          medium: plainText(outline["@_title"] ?? outline["@_text"], 160) || new URL(url).hostname,
          kind: "other",
          language: "",
          country: "",
          category: "",
          license: "",
          frequency_minutes: "",
          priority: "",
          trust: "",
        });
        if (result.length > 200) throw new RssError("TOO_MANY_ROWS");
      }
      if (outline["outline"]) visit(outline["outline"], depth + 1);
    }
  };
  visit(obj(obj(tree["opml"])["body"])["outline"], 0);
  return result;
}
