import { z } from "zod";
import type { ArticleDocument, Media, Source } from "../cms/model.ts";
import { normalizeSourceDate } from "../rss/dates.ts";
import { sensitiveTopics } from "../facts/verification.ts";
export const QUALITY_ALGORITHM = "quality-local-v1";
export const policySchema = z
  .object({
    verificationBelow: z.number().int().min(1).max(100),
    duplicateMinWords: z.number().int().min(30).max(500),
    similarityAlert: z.number().min(0.6).max(1),
    overlapAlert: z.number().min(0.4).max(1),
  })
  .strict();
export type QualityPolicy = z.infer<typeof policySchema>;
export type Area = "facts" | "coherence" | "originality" | "rights" | "seo";
export interface Finding {
  id: string;
  severity: "error" | "alert";
  area: Area;
  code: string;
  message: string;
  basis: string;
}
export interface QualityResult {
  algorithm: string;
  score: number;
  components: Record<Area, number>;
  requiresVerification: boolean;
  findings: Finding[];
  risks: string[];
  coverage: {
    articlesScanned: number;
    articlesEligible: number;
    rssSnippetsScanned: number;
    rssSnippetsEligible: number;
    externalPlagiarism: false;
  };
}
export function articleText(doc: ArticleDocument, includeQuotes = true): string {
  const blocks = doc.blocks.filter((b) => includeQuotes || b.type !== "quote");
  return [
    doc.title,
    doc.excerpt,
    ...(doc.seo?.title ? [doc.seo.title] : []),
    ...(doc.seo?.description ? [doc.seo.description] : []),
    ...(doc.updateNote ? [doc.updateNote] : []),
    ...(doc.keyPoints ?? []),
    ...blocks.flatMap((b) =>
      b.type === "paragraph" || b.type === "heading" || b.type === "step"
        ? [...(b.type === "step" ? [b.title] : []), b.text]
        : b.type === "quote"
          ? [b.text, b.attribution]
          : b.type === "list"
            ? b.items
            : b.type === "qa"
              ? [b.question, b.answer]
              : b.type === "ranking"
                ? b.items.flatMap((i) => [i.title, i.text])
                : b.type === "comparison"
                  ? [b.caption, ...b.columns, ...b.rows.flat()]
                  : [],
    ),
  ].join("\n");
}
const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase("es").replace(/\s+/g, " ").trim();
export function words(s: string): string[] {
  return fold(s).match(/[\p{L}\p{N}]+/gu) ?? [];
}
function shingles(s: string) {
  const w = words(s),
    result = new Set<string>();
  for (let i = 0; i <= w.length - 5; i++) result.add(w.slice(i, i + 5).join(" "));
  return result;
}
export function overlap(a: string, b: string): number {
  const x = shingles(a),
    y = shingles(b);
  if (!x.size || !y.size) return 0;
  return [...x].filter((s) => y.has(s)).length / Math.min(x.size, y.size);
}
export interface Candidate {
  id: string;
  revisionId: string;
  text: string;
}
export interface FactReference {
  risks?: string[];
  allowed: boolean;
  inputHash: string;
  subjects: string[];
  numbers: { value: string; unit: string }[];
  quotes: { text: string; attribution: string }[];
  reasons: string[];
}
export interface QualityInput {
  document: ArticleDocument;
  sources: Source[];
  media: Media[];
  candidates: Candidate[];
  candidateCount: number;
  snippets: { id: string; text: string }[];
  snippetCount: number;
  facts: FactReference | null;
}
const placeholder = (v: string) =>
  !v.trim() || /^(unknown|pending|pendiente|sin verificar|n\/a|desconocida)$/i.test(v.trim());
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function evaluateQuality(input: QualityInput, policy: QualityPolicy): QualityResult {
  const doc = input.document,
    text = articleText(doc),
    narrative = articleText(doc, false),
    findings: Finding[] = [];
  const add = (
    severity: Finding["severity"],
    area: Area,
    code: string,
    message: string,
    basis: string,
    key = "document",
  ) => findings.push({ id: `${code}:${key}`, severity, area, code, message, basis });
  if (!doc.title.trim() || !doc.excerpt.trim() || !doc.blocks.length)
    add(
      "error",
      "coherence",
      "INCOMPLETE_ARTICLE",
      "Faltan título, resumen o bloques de contenido.",
      "Campos del documento guardado.",
    );
  if (!doc.sourceIds.length)
    add(
      "error",
      "rights",
      "NO_SOURCES",
      "No hay fuentes registradas para el artículo.",
      "sourceIds vacío.",
    );
  for (const id of new Set(doc.sourceIds)) {
    const s = input.sources.find((s) => s.id === id);
    if (!s || !s.verified || placeholder(s.license))
      add(
        "error",
        "rights",
        "SOURCE_NOT_VERIFIED",
        "Una fuente falta, no está verificada o carece de derechos documentados.",
        id,
        id,
      );
  }
  const ids = [
    ...new Set([
      ...(doc.coverMediaId ? [doc.coverMediaId] : []),
      ...(doc.seo?.socialMediaId ? [doc.seo.socialMediaId] : []),
      ...doc.blocks.filter((b) => b.type === "image" || b.type === "video").map((b) => b.mediaId),
    ]),
  ];
  for (const id of ids) {
    const m = input.media.find((m) => m.id === id);
    if (!m || placeholder(m.license) || !m.attribution.trim())
      add(
        "error",
        "rights",
        "MEDIA_RIGHTS_MISSING",
        "Medio sin licencia/atribución documentadas.",
        id,
        id,
      );
    if (m && !m.alt.trim())
      add("error", "seo", "MEDIA_ALT_MISSING", "El medio no tiene descripción accesible.", id, id);
    if (m?.mime_type.startsWith("video/") && !m.captions_url)
      add(
        "error",
        "rights",
        "VIDEO_CAPTIONS_MISSING",
        "El vídeo no tiene subtítulos registrados.",
        id,
        id,
      );
  }
  doc.blocks.forEach((b, i) => {
    if (b.type === "quote" && !b.attribution.trim())
      add(
        "error",
        "facts",
        "QUOTE_UNATTRIBUTED",
        "La cita literal carece de atribución.",
        `Bloque ${i + 1}.`,
        String(i),
      );
  });
  for (const value of new Set(text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [])) {
    if (normalizeSourceDate(`${value}T00:00:00Z`).status !== "valid")
      add("error", "facts", "INVALID_DATE", "Fecha ISO imposible en el texto.", value, value);
  }
  const dates = text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  if (dates.length)
    add(
      "alert",
      "facts",
      "DATES_REVIEW",
      "Comprobar fecha, zona horaria y contexto de las fechas citadas.",
      `${new Set(dates).size} fechas detectadas.`,
    );
  if (/\p{N}/u.test(text))
    add(
      "alert",
      "facts",
      "FIGURES_REVIEW",
      "Comprobar cifras, unidades, versiones y alcance; no se hacen conversiones.",
      "Detección léxica de cifras, no verificación factual.",
    );
  if (/\p{Lu}[\p{L}\p{M}-]+/u.test(text))
    add(
      "alert",
      "facts",
      "NAMES_REVIEW",
      "Comprobar nombres propios, marcas/modelos y atribuciones.",
      "Capitalización: heurística, no NER completo.",
    );
  if (!input.facts)
    add(
      "alert",
      "facts",
      "FACT_CARD_NOT_LINKED",
      "No hay ficha factual vinculada; la verificación manual de nombres/cifras/fuentes sigue siendo obligatoria.",
      "Artículo manual, sin inferir comprobación automática.",
    );
  else {
    if (!input.facts.allowed)
      add(
        "error",
        "facts",
        "FACT_CARD_BLOCKED",
        "La ficha factual se abstiene o está incompleta.",
        input.facts.reasons.join(" ").slice(0, 1500),
      );
    for (const unit of new Set(input.facts.numbers.map((n) => n.unit).filter(Boolean))) {
      const pattern = new RegExp(
        `(?<![\\p{L}\\p{N}.,])(-?\\d+(?:[.,]\\d+)?)\\s*${escape(unit)}(?![\\p{L}\\p{N}])`,
        "giu",
      );
      for (const m of text.matchAll(pattern))
        if (!input.facts.numbers.some((n) => fold(n.unit) === fold(unit) && n.value === m[1]))
          add(
            "error",
            "facts",
            "UNSUPPORTED_FIGURE",
            "Cifra y unidad sin correspondencia en la ficha verificada.",
            `${m[1]} ${unit}`,
            `${m[1]}-${unit}`,
          );
    }
    doc.blocks.forEach((b, i) => {
      if (
        b.type === "quote" &&
        !input.facts!.quotes.some(
          (q) => q.text === b.text && fold(q.attribution) === fold(b.attribution),
        )
      )
        add(
          "error",
          "facts",
          "QUOTE_DIFFERS_FROM_EVIDENCE",
          "La cita o su atribución no coincide literalmente con la ficha vigente.",
          `Bloque ${i + 1}.`,
          String(i),
        );
    });
  }
  const textWords = words(narrative).length;
  for (const c of input.candidates) {
    const score = overlap(narrative, c.text);
    if (
      textWords >= policy.duplicateMinWords &&
      words(c.text).length >= policy.duplicateMinWords &&
      fold(narrative) === fold(c.text)
    )
      add(
        "error",
        "originality",
        "EXACT_LOCAL_DUPLICATE",
        "Coincidencia textual exacta con otra revisión local extensa; corregir o tratar como actualización del mismo artículo.",
        `Artículo ${c.id}, revisión ${c.revisionId}.`,
        c.revisionId,
      );
    else if (textWords >= 30 && words(c.text).length >= 30 && score >= policy.similarityAlert)
      add(
        "alert",
        "originality",
        "LOCAL_SIMILARITY",
        "Similitud textual alta con otra revisión; puede ser actualización, plantilla o repetición.",
        `Artículo ${c.id}, revisión ${c.revisionId}, solapamiento ${(score * 100).toFixed(1)} %.`,
        c.revisionId,
      );
  }
  for (const s of input.snippets)
    if (
      textWords >= 25 &&
      words(s.text).length >= 25 &&
      overlap(narrative, s.text) >= policy.overlapAlert
    )
      add(
        "alert",
        "originality",
        "APPARENT_COPY",
        "Solapamiento con metadatos RSS permitidos: indicio de copia, no plagio confirmado.",
        `Registro RSS ${s.id}; revisar citas, atribución y originalidad.`,
        s.id,
      );
  add(
    "alert",
    "originality",
    "EXTERNAL_CHECK_UNAVAILABLE",
    "No se consultó un servicio externo de plagio ni obras completas.",
    "Revisión humana de originalidad obligatoria; cobertura local explícita.",
  );
  if (input.candidateCount > input.candidates.length || input.snippetCount > input.snippets.length)
    add(
      "alert",
      "originality",
      "PARTIAL_COVERAGE",
      "La comparación local tiene cobertura parcial.",
      `${input.candidates.length}/${input.candidateCount} revisiones; ${input.snippets.length}/${input.snippetCount} snippets.`,
    );
  if (textWords < 80)
    add(
      "alert",
      "coherence",
      "SHORT_CONTENT",
      "Contenido breve: revisar contexto, coherencia y suficiencia.",
      `${textWords} palabras; no es un mínimo universal de calidad.`,
    );
  const seoTitle = doc.seo?.title || doc.title,
    seoDescription = doc.seo?.description || doc.excerpt;
  if (seoTitle.length < 30 || seoTitle.length > 70)
    add(
      "alert",
      "seo",
      "SEO_TITLE_LENGTH",
      "Revisar longitud del título para buscadores.",
      `${seoTitle.length} caracteres, rango orientativo 30–70.`,
    );
  if (seoDescription.length < 80 || seoDescription.length > 160)
    add(
      "alert",
      "seo",
      "SEO_EXCERPT_LENGTH",
      "Revisar descripción SEO y resumen.",
      `${seoDescription.length} caracteres, rango orientativo 80–160.`,
    );
  if (
    doc.affiliate &&
    (!doc.affiliate.authorized ||
      doc.affiliate.disclosure.trim().length < 20 ||
      !doc.affiliate.links.length)
  )
    add(
      "error",
      "rights",
      "AFFILIATION_UNDECLARED",
      "La afiliación requiere autorización, declaración y enlaces completos.",
      "No se puede dispensar la identificación comercial.",
    );
  const required: Record<string, string> = {
    guia: "step",
    ranking: "ranking",
    entrevista: "qa",
    comparativa: "comparison",
  };
  if (
    required[doc.format ?? "noticia"] &&
    !doc.blocks.some((b) => b.type === required[doc.format ?? "noticia"])
  )
    add(
      "error",
      "coherence",
      "FORMAT_INCOMPLETE",
      "Faltan bloques requeridos por la plantilla.",
      doc.format ?? "noticia",
    );
  if (
    (doc.format === "ranking" || doc.blocks.some((b) => b.type === "ranking")) &&
    !doc.rankingMethodology
  )
    add(
      "error",
      "coherence",
      "RANKING_METHOD_MISSING",
      "El ranking requiere metodología documentada.",
      "Completa criterios, alcance, fecha y limitaciones; fuentes verificadas obligatorias.",
    );
  if (doc.format === "analisis" && !doc.keyPoints?.length)
    add(
      "error",
      "coherence",
      "ANALYSIS_KEYS_MISSING",
      "El análisis requiere puntos clave.",
      "keyPoints vacío.",
    );
  if (doc.format === "patrocinado" && !doc.sponsor?.name)
    add(
      "error",
      "rights",
      "SPONSOR_MISSING",
      "Falta identificar al patrocinador.",
      "Formato patrocinado.",
    );
  const components: Record<Area, number> = {
    facts: 100,
    coherence: 100,
    originality: 100,
    rights: 100,
    seo: 100,
  };
  for (const f of findings)
    components[f.area] = Math.max(0, components[f.area] - (f.severity === "error" ? 30 : 5));
  const score = Math.round(Object.values(components).reduce((s, n) => s + n, 0) / 5);
  return {
    algorithm: QUALITY_ALGORITHM,
    score,
    components,
    requiresVerification:
      score < policy.verificationBelow || findings.some((f) => f.severity === "error"),
    findings,
    risks: [...new Set([...sensitiveTopics(text), ...(input.facts?.risks ?? [])])],
    coverage: {
      articlesScanned: input.candidates.length,
      articlesEligible: input.candidateCount,
      rssSnippetsScanned: input.snippets.length,
      rssSnippetsEligible: input.snippetCount,
      externalPlagiarism: false,
    },
  };
}
