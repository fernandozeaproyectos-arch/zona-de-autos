/**
 * Adaptation of Glamour y Estilo's RSS -> full article -> clean -> deterministic
 * glossary workflow. Automotive phrases only; no AI, sentence cuts or bullet recipes.
 */
import { composeEditorial } from "./rss-editorial";
export const automotivePhrases: Record<string, readonly string[]> = {
  "en relación con": ["respecto a", "en lo relativo a", "por lo que respecta a"],
  "en lo que respecta a": ["en cuanto a", "respecto a", "por lo que respecta a"],
  "por lo que respecta a": ["en cuanto a", "en lo relativo a", "respecto a"],
  "en cuanto a": ["respecto a", "en lo relativo a", "por lo que respecta a"],
  "con respecto a": ["en cuanto a", "en relación con", "en lo relativo a"],
  "en lo relativo a": ["en cuanto a", "respecto a", "por lo que respecta a"],
  "con el objetivo de": ["con el fin de", "con la finalidad de", "con el propósito de"],
  "con la finalidad de": ["con el objetivo de", "con el propósito de", "con el fin de"],
  "con el propósito de": ["con el objetivo de", "con el fin de", "con la finalidad de"],
  "con el fin de": ["con la finalidad de", "con el objetivo de", "con el propósito de"],
  "ha dado a conocer": ["ha comunicado", "ha informado"],
  "dio a conocer": ["comunicó", "informó"],
  "de acuerdo con": ["según", "conforme a lo indicado por"],
  "según lo publicado por": ["de acuerdo con lo publicado por", "conforme a la información de"],
  "según lo informado por": ["de acuerdo con lo informado por", "conforme a la información de"],
  "tal como informó": ["como informó", "según informó"],
  "tal como anunció": ["como anunció", "según anunció"],
  "según explicó": ["como explicó", "de acuerdo con lo que explicó"],
  "según indicó": ["como indicó", "de acuerdo con lo que indicó"],
  "según señaló": ["como señaló", "de acuerdo con lo que señaló"],
  "en el marco de": ["en el contexto de"],
  "a través de": ["por medio de", "mediante"],
  "por medio de": ["a través de", "mediante"],
  "a causa de": ["debido a", "por causa de"],
  "debido a que": ["ya que", "puesto que", "porque"],
  "puesto que": ["ya que", "debido a que", "porque"],
  "sin embargo": ["no obstante", "con todo"],
  "no obstante": ["sin embargo", "con todo"],
  "por otro lado": ["por otra parte", "en otro aspecto"],
  "por otra parte": ["por otro lado", "en otro aspecto"],
  "al mismo tiempo": ["a la vez", "de manera simultánea"],
  "de manera simultánea": ["al mismo tiempo", "a la vez"],
  "tiene previsto": ["prevé", "tiene contemplado"],
  "tienen previsto": ["prevén", "tienen contemplado"],
  "está previsto que": ["se prevé que", "está contemplado que"],
  "se encuentra disponible": ["está disponible"],
  "se encuentran disponibles": ["están disponibles"],
};
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hash = (value: string) => {
  let result = 2166136261;
  for (const character of value)
    result = Math.imul(result ^ character.charCodeAt(0), 16777619) >>> 0;
  return result;
};
const noise =
  /^(?:publicidad|advertisement|leer más|seguir leyendo|continuar leyendo|noticias relacionadas|artículos relacionados|comparte esta noticia|comparte esta nota|suscríbete(?: a (?:nuestro|el) (?:newsletter|boletín))?|iniciar sesión|todos los derechos reservados)[.!: ]*$/i;
const interfaceText =
  /has creado tu cuenta|verifica tu correo|te recomiendo estos artículos|carpeta de correo no deseado|mensaje de verificación a tu correo|elige tus boletines/i;
const protectedSpans =
  /«[^»]*»|“[^”]*”|‘[^’]*’|'[^'\n]*'|"[^"\n]*"|https?:\/\/\S+|\b\d[\d.,:%°]*(?:\s*(?:km\/h|kWh|kW|Nm|CV|hp|HP|MXN|USD|WLTP|NEDC|CLTC|EPA))?|\p{Lu}[\p{L}\p{N}'’/-]*(?:\s+(?:(?:de|del|y)\s+)?\p{Lu}[\p{L}\p{N}'’/-]*)*/gu;
const phrasePattern = new RegExp(
  `(?<![\\p{L}])(?:${Object.keys(automotivePhrases)
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join("|")})(?![\\p{L}])`,
  "giu",
);
export function paraphraseAutomotive(text: string, url: string, index: number): string {
  const rewrite = (segment: string, base: number) =>
    segment
      .replace(phrasePattern, (match: string, offset: number) => {
        const options = automotivePhrases[match.toLocaleLowerCase("es")];
        return (
          options?.[
            hash(`${url}:${index}:${base + offset}:${match.toLowerCase()}`) % options.length
          ] || match
        );
      })
      .replace(/\ba el\b/g, "al")
      .replace(/\bde el\b/g, "del");
  // Preserve the entire paragraph if its quotation marks cross paragraph boundaries.
  if (
    (text.match(/"/g) || []).length % 2 ||
    (text.match(/'/g) || []).length % 2 ||
    (text.match(/‘/g) || []).length !== (text.match(/’/g) || []).length ||
    (text.match(/«/g) || []).length !== (text.match(/»/g) || []).length ||
    (text.match(/“/g) || []).length !== (text.match(/”/g) || []).length
  )
    return text;
  let result = "",
    position = 0;
  for (const match of text.matchAll(new RegExp(protectedSpans.source, protectedSpans.flags))) {
    const start = match.index!;
    result += rewrite(text.slice(position, start), position) + match[0];
    position = start + match[0].length;
  }
  result += rewrite(text.slice(position), position);
  return result;
}
function prepareParagraphs(paragraphs: string[], title = "") {
  const seen = new Set<string>();
  const source = paragraphs
    .map((text, index) => ({ text: text.replace(/\s+/g, " ").trim(), index }))
    .filter(({ text }) => {
      if (!text || noise.test(text) || interfaceText.test(text) || text === title) return false;
      const key = text;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return source;
}
export function cleanNarrativeParagraphs(paragraphs: string[]) {
  return prepareParagraphs(paragraphs).map((item) => item.text);
}
export function composeNarrative(input: {
  title: string;
  paragraphs: string[];
  sourceName: string;
  url: string;
}) {
  if (
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFD]/.test(
      [input.title, ...input.paragraphs].join(" "),
    )
  )
    return null;
  const source = prepareParagraphs(input.paragraphs, input.title);
  const substantial = source.filter((item) => item.text.length > 80);
  if (substantial.length < 4 || substantial.map((item) => item.text).join(" ").length < 1200)
    return null;
  const paragraphs = source.map(({ text, index }) => paraphraseAutomotive(text, input.url, index));
  const first = source.findIndex((item) => item.text.length > 80);
  const structured = composeEditorial(input);
  const fingerprint =
    structured?.fingerprint || `narrative-v2|${source.map((item) => item.text).join("\n")}`;
  return {
    title: input.title.trim(),
    summary: paragraphs[first]!,
    paragraphs,
    facts: structured?.facts || [],
    fingerprint,
    templateVersion: 2,
    method: "narrative-glossary",
    evidence: source.map((item, index) => ({
      sourceParagraph: item.index,
      sourceFingerprint: hash(item.text).toString(16),
      outputFingerprint: hash(paragraphs[index]!).toString(16),
    })),
  };
}
