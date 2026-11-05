import type { ActiveTerm, Alternative, AnalysisInput, GlossaryAnalysis, Term } from "./model.ts";
const fold = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const technical = new Set([
  "automotive",
  "mechanics",
  "design",
  "electrification",
  "technology",
  "narrative",
]);
const risky = new Set([
  "safety",
  "accident",
  "litigation",
  "recall",
  "quote",
  "specification",
  "performance",
  "charging",
]);
const neutralSpeech = new Set(["dijo", "señaló", "indicó", "comentó", "expresó"]);
const unitPattern =
  /(^|[^\p{L}\p{N}])(kW|kWh|W|Wh|MW|Nm|N·m|km\/h|km|kg|g|hp|CV|rpm|mm|cm|m|V|A|Hz|bar|psi|°C|%)(?=$|[^\p{L}\p{N}])/iu;
export function assessAlternative(
  term: Term,
  alternative: Alternative,
  input: Pick<AnalysisInput, "context" | "region" | "origin">,
  protectedSpan = false,
): string | null {
  if (input.origin !== "own_draft")
    return "No orientar paráfrasis de texto ajeno o de origen desconocido para ocultar copia.";
  if (protectedSpan) return "Fragmento protegido: cita, nombre, cifra, unidad, tecnicismo o hecho.";
  if (term.protected || technical.has(term.category) || term.technicalLevel === "advanced")
    return "Término técnico o categoría informativa: explicar, no sustituir.";
  if (term.category === "prohibited")
    return "Expresión prohibida: revisar, sin alterar automáticamente el original.";
  if (risky.has(input.context))
    return "Contexto sensible, literal o técnico: no se proponen sustituciones.";
  if (term.region !== "neutral" && term.region !== input.region)
    return "Regionalismo no aprobado para la región elegida.";
  if (term.meaning !== alternative.meaning || term.meaning === "other")
    return "La alternativa cambia o no define la función semántica.";
  if (
    !alternative.contexts.includes(input.context) ||
    alternative.forbiddenContexts.includes(input.context)
  )
    return "El contexto no autoriza esta alternativa.";
  if (
    /[\p{N}]/u.test(term.lemma + alternative.term) ||
    unitPattern.test(term.lemma) ||
    unitPattern.test(alternative.term)
  )
    return "No sustituir cifras ni unidades, aunque el diccionario lo proponga.";
  if (
    term.category === "attribution" &&
    (!neutralSpeech.has(term.lemma.toLowerCase()) ||
      !neutralSpeech.has(alternative.term.toLowerCase()) ||
      term.meaning !== "attribution_neutral")
  )
    return "La atribución podría cambiar certeza, intención o responsabilidad.";
  return null;
}
export function analyzeGlossary(
  input: AnalysisInput,
  entries: ActiveTerm[],
  guideRevisionId: string | null,
): GlossaryAnalysis {
  const suggestions: GlossaryAnalysis["suggestions"] = [],
    issues: GlossaryAnalysis["issues"] = [];
  const ranges = [...input.protectedRanges];
  const protect = (pattern: RegExp, kind: (typeof ranges)[number]["kind"]) => {
    for (const m of input.text.matchAll(pattern))
      ranges.push({ start: m.index, end: m.index + m[0].length, kind });
  };
  protect(/«[^»]*»|“[^”]*”|"[^"\r\n]*"|'[^'\r\n]*'/gu, "quote");
  protect(/`[^`]*`/gu, "technical");
  const singleQuotes = [...input.text.matchAll(/'/g)].filter(
    (m) =>
      !(
        /[\p{L}\p{N}]/u.test(input.text[m.index - 1] ?? "") &&
        /[\p{L}\p{N}]/u.test(input.text[m.index + 1] ?? "")
      ),
  ).length;
  // Unbalanced citation delimiters are ambiguous: abstain across the whole input.
  const unbalanced =
    (input.text.match(/"/g)?.length ?? 0) % 2 !== 0 ||
    (input.text.match(/«/g)?.length ?? 0) !== (input.text.match(/»/g)?.length ?? 0) ||
    (input.text.match(/“/g)?.length ?? 0) !== (input.text.match(/”/g)?.length ?? 0);
  if (unbalanced || singleQuotes % 2 !== 0 || (input.text.match(/`/g)?.length ?? 0) % 2 !== 0)
    ranges.push({ start: 0, end: input.text.length, kind: "quote" });
  protect(/\p{N}+(?:[.,]\p{N}+)*(?:\s?%)?/gu, "figure");
  protect(/\p{Lu}[\p{L}\p{M}\p{N}-]*/gu, "proper_name");
  protect(
    /(?<![\p{L}\p{N}])(?:toyota|tesla|ford|honda|nissan|mazda|bmw|audi|kia|hyundai|volkswagen|mercedes-benz|chevrolet|renault|byd|peugeot|corolla|mustang|civic)(?![\p{L}\p{N}])/giu,
    "proper_name",
  );
  for (const entry of entries)
    if (entry.data.protected || technical.has(entry.data.category))
      protect(
        new RegExp(`(?<![\\p{L}\\p{N}])${escape(entry.data.lemma)}(?![\\p{L}\\p{N}])`, "giu"),
        "technical",
      );
  let matches = 0,
    truncated = false;
  const used = new Set<string>();
  for (const entry of entries) {
    const term = entry.data,
      pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escape(term.lemma)}(?![\\p{L}\\p{N}])`, "giu");
    for (const match of input.text.matchAll(pattern)) {
      if (++matches > 200) {
        truncated = true;
        break;
      }
      used.add(entry.revisionId);
      const start = match.index,
        end = start + match[0].length,
        protectedSpan = ranges.some((r) => start < r.end && end > r.start);
      const forbidden = term.forbiddenContexts.some((c) => fold(input.text).includes(fold(c)));
      if (term.category === "prohibited") {
        issues.push({
          start,
          end,
          lemma: term.lemma,
          reason: protectedSpan
            ? "Expresión prohibida dentro de un fragmento protegido: conservar literalidad y elevar revisión."
            : "Expresión desaconsejada por el glosario aprobado; revisar tono y sustento.",
          protected: protectedSpan,
        });
        continue;
      }
      if (!term.synonyms.length) {
        if (term.protected || technical.has(term.category))
          issues.push({
            start,
            end,
            lemma: term.lemma,
            reason: "Término de consulta: conservar y explicar sin sustituir.",
            protected: true,
          });
        continue;
      }
      for (const alternative of term.synonyms) {
        const reason = forbidden
          ? "Se detectó un contexto expresamente prohibido para este lema."
          : assessAlternative(term, alternative, input, protectedSpan);
        if (reason) {
          issues.push({ start, end, lemma: term.lemma, reason, protected: protectedSpan });
          continue;
        }
        suggestions.push({
          start,
          end,
          lemma: term.lemma,
          alternative: alternative.term,
          explanation: alternative.explanation,
          recordId: entry.id,
          revisionId: entry.revisionId,
          reviewRequired: true,
        });
      }
    }
    if (truncated) break;
  }
  return {
    text: input.text,
    changed: false,
    guideRevisionId,
    termsRevisionIds: [...used],
    suggestions,
    issues,
    truncated,
    notice:
      "Sugerencias para revisión humana; el texto original permanece intacto. No acreditan equivalencia general, derechos de reutilización ni verificación factual.",
  };
}
