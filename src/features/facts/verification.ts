import type { ClaimInput, SourceView, Conflict } from "./model.ts";
const fold = (s: string) =>
  s
    .normalize("NFKC")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function evaluateClaim(data: ClaimInput, sources: SourceView[]) {
  const cited = data.citations.map((c) => ({
    citation: c,
    source: sources.find((s) => s.id === c.sourceId),
  }));
  const support = cited
    .filter((c) => c.citation.stance === "supports" && c.source?.available)
    .map((c) => c.source!);
  const independent = support.filter((s) => s.data.independenceConfirmed);
  const uniqueWorks = new Set<string>(),
    uniqueTexts = new Set<string>(),
    groups = new Set<string>();
  for (const s of independent) {
    const text = fold(s.text);
    if (uniqueWorks.has(s.originKey) || uniqueTexts.has(text)) continue;
    uniqueWorks.add(s.originKey);
    uniqueTexts.add(text);
    groups.add(fold(s.data.organizationGroup));
  }
  const primary = support.some(
    (s) =>
      s.data.officialConfirmed && ["press_release", "specification"].includes(s.data.documentType),
  );
  const confidence = primary
    ? "primary_reviewed"
    : groups.size >= 2
      ? "corroborated"
      : support.length
        ? "single_source"
        : "insufficient";
  const issues: string[] = [];
  if (!support.length) issues.push("No hay evidencia de apoyo disponible y autorizada.");
  if (cited.some((c) => !c.source || !c.source.available))
    issues.push("Hay citas ausentes, caducadas o no autorizadas.");
  if (cited.some((c) => c.citation.stance === "contradicts" && c.source?.available))
    issues.push("Una fuente contradice esta afirmación.");
  if (
    data.kind === "specification" &&
    !support.some((s) => s.data.officialConfirmed && s.data.documentType === "specification")
  )
    issues.push("La especificación requiere documento oficial comprobado por un revisor.");
  if (
    data.kind === "figure" ||
    (data.kind === "specification" && /^-?\d{1,12}(?:[.,]\d{1,6})?$/.test(data.value))
  ) {
    const value = new RegExp(
      `(?<![\\p{L}\\p{N}.,])${escape(fold(data.value))}(?![\\p{L}\\p{N}]|[.,]\\d)`,
      "u",
    );
    const unit = new RegExp(
      `(^|[^\\p{L}\\p{N}])${escape(fold(data.unit))}($|[^\\p{L}\\p{N}])`,
      "u",
    );
    if (!support.some((s) => value.test(fold(s.text)) && unit.test(fold(s.text))))
      issues.push("Cifra y unidad no constan literalmente en la evidencia permitida.");
  }
  let quoteText: string | null = null;
  if (data.kind === "quote" && data.quote) {
    const source = support.find((s) => s.id === data.quote!.sourceId),
      q = data.quote;
    if (
      !source ||
      !source.data.allowQuotes ||
      q.end > source.text.length ||
      q.end - q.start > source.data.quoteLimit ||
      q.end <= q.start
    )
      issues.push("Cita exacta fuera del permiso o del rango disponible.");
    else {
      quoteText = source.text.slice(q.start, q.end);
      if (!fold(`${source.text} ${source.data.medium}`).includes(fold(data.subject)))
        issues.push(
          "La atribución no aparece en el fragmento o en el organismo identificado; comprueba el declarante.",
        );
      if (new TextDecoder().decode(new TextEncoder().encode(quoteText)) !== quoteText)
        issues.push("El rango corta un carácter Unicode; ajusta los límites de la cita.");
      if (!quoteText.trim()) issues.push("La cita está vacía.");
    }
  }
  return {
    confidence: (issues.length ? "insufficient" : confidence) as
      "insufficient" | "single_source" | "corroborated" | "primary_reviewed",
    issues,
    quoteText,
  };
}
export function findConflicts(
  claims: { id: string; data: ClaimInput; review: string }[],
): Conflict[] {
  const groups = new Map<string, typeof claims>();
  for (const c of claims.filter((c) => c.review !== "rejected" && c.data.kind !== "quote")) {
    const key = [c.data.subject, c.data.predicate, c.data.scope].map(fold).join("|");
    const group = groups.get(key) ?? [];
    group.push(c);
    groups.set(key, group);
  }
  const result: Conflict[] = [];
  for (const [key, group] of groups)
    if (new Set(group.map((c) => fold(`${c.data.value}|${c.data.unit}`))).size > 1)
      result.push({
        key,
        claimIds: group.map((c) => c.id),
        description: `Valores o unidades incompatibles para ${group[0]!.data.subject} / ${group[0]!.data.predicate}, ámbito ${group[0]!.data.scope}.`,
      });
  for (const c of claims.filter(
    (c) => c.review !== "rejected" && c.data.citations.some((s) => s.stance === "contradicts"),
  ))
    result.push({
      key: `source:${c.id}`,
      claimIds: [c.id],
      description: "Existe evidencia marcada como contradictoria; requiere resolución humana.",
    });
  return result;
}
export function sensitiveTopics(text: string): string[] {
  const t = fold(text),
    r: string[] = [];
  if (/\b(seguridad|safety|frenos?|brakes?|airbags?)\b/u.test(t)) r.push("seguridad");
  if (
    /\b(accidentes?|accidents?|choques?|colision(?:es)?|collisions?|crash(?:es)?|lesion(?:es)?|herid\w*|injur\w*|muert\w*|fatal\w*)\b/u.test(
      t,
    )
  )
    r.push("accidentes");
  if (/\b(litigios?|demanda\w*|lawsuits?|court|tribunal\w*|judicial\w*)\b/u.test(t))
    r.push("litigios");
  if (/\b(recall\w*|retiros?|retiradas?)\b|llamad[oa]s? a revision/u.test(t)) r.push("retiros");
  return r;
}
