import { parse, type DefaultTreeAdapterMap } from "parse5";
export type StoryMedia = { type: "image" | "video" | "embed"; url: string; caption?: string };
type Node = DefaultTreeAdapterMap["node"];
const attr = (node: Node, key: string) =>
  "attrs" in node ? node.attrs.find((a) => a.name === key)?.value || "" : "";
const children = (node: Node): Node[] => ("childNodes" in node ? node.childNodes : []);
const excluded = /^(script|style|nav|aside|footer|form|button|noscript)$/;
const text = (node: Node): string =>
  node.nodeName === "#text"
    ? "value" in node
      ? node.value
      : ""
    : excluded.test(node.nodeName)
      ? ""
      : children(node).map(text).join(" ");
const clean = (value: string) => value.replace(/\s+/g, " ").trim();
function walk(node: Node, predicate: (node: Node) => boolean): Node[] {
  if (
    excluded.test(node.nodeName) ||
    /related|recommend|newsletter|publicidad/.test(attr(node, "class"))
  )
    return [];
  return [
    ...(predicate(node) ? [node] : []),
    ...children(node).flatMap((child) => walk(child, predicate)),
  ];
}
export function publicMediaUrl(value: string, base: string): string | null {
  if (!value.trim()) return null;
  try {
    const url = new URL(value, base);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443") ||
      !url.hostname.includes(".") ||
      /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)|\.(local|internal)$/i.test(
        url.hostname,
      )
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
export function embedUrl(value: string, base: string): string | null {
  const candidate = publicMediaUrl(value, base);
  if (!candidate) return null;
  const url = new URL(candidate);
  if (
    ["www.youtube.com", "youtube.com", "www.youtube-nocookie.com"].includes(url.hostname) &&
    /^\/embed\/[\w-]{11}$/.test(url.pathname)
  )
    return `https://www.youtube-nocookie.com${url.pathname}`;
  if (url.hostname === "player.vimeo.com" && /^\/video\/\d+$/.test(url.pathname))
    return `${url.origin}${url.pathname}`;
  return null;
}
export function extractStory(html: string, url: string) {
  const doc = parse(html);
  const language = attr(walk(doc, (n) => n.nodeName === "html")[0] || doc, "lang");
  const region =
    walk(doc, (n) => attr(n, "itemprop") === "articleBody")[0] ||
    walk(doc, (n) =>
      /(?:^|\s)(?:article-body|article_body|article-content|story-body|articulo-contenido|contenido-articulo|cuerpo-texto|entry-content|post-content|elementor-widget-theme-post-content)(?:\s|$)/.test(
        attr(n, "class"),
      ),
    )[0] ||
    walk(doc, (n) => n.nodeName === "article")[0] ||
    walk(doc, (n) => n.nodeName === "main" || attr(n, "role") === "main")[0];
  const title = clean(text(walk(doc, (n) => n.nodeName === "h1")[0] || doc));
  const blocks = region
    ? walk(
        region,
        (n) =>
          ["p", "h2", "h3"].includes(n.nodeName) &&
          !/related|recommend|promo|share|newsletter|publicidad/i.test(attr(n, "class")),
      )
        .filter((node) => clean(text(node)).length > 4)
        .map((node) => clean(text(node)))
    : [];
  const meta = (key: string) =>
    attr(
      walk(
        doc,
        (n) => n.nodeName === "meta" && (attr(n, "property") === key || attr(n, "name") === key),
      )[0] || doc,
      "content",
    );
  const image = publicMediaUrl(meta("og:image"), url);
  const media: StoryMedia[] = [];
  if (region)
    for (const node of walk(region, (n) => ["img", "video", "iframe"].includes(n.nodeName))) {
      if (node.nodeName === "img") {
        const src = attr(node, "data-src") || attr(node, "src");
        const target = src && publicMediaUrl(src, url);
        if (target && !/logo|avatar|icon|pixel|banner|tracking/i.test(target))
          media.push({ type: "image", url: target, caption: attr(node, "alt") });
      }
      if (node.nodeName === "video") {
        const src =
          attr(node, "src") || attr(walk(node, (n) => n.nodeName === "source")[0] || node, "src");
        const target = src && publicMediaUrl(src, url);
        if (target) media.push({ type: "video", url: target });
      }
      if (node.nodeName === "iframe") {
        const target = embedUrl(attr(node, "src"), url);
        if (target) media.push({ type: "embed", url: target });
      }
    }
  const unique = media.filter(
    (item, index) =>
      item.url !== image && media.findIndex((other) => other.url === item.url) === index,
  );
  return {
    title,
    paragraphs: blocks,
    image,
    media: unique,
    language,
    published: meta("article:published_time"),
  };
}
const normalized = (title: string, body: string) =>
  `${title} ${body}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const excludedTopics =
  /\b(rumor|rumores|espia|podria|se rumora|sin confirmar|accidente|asesinat|futbol)\b/;
const vehicleTerms =
  /\b(auto|autos|automotriz|automotor|automotores|automovil|automoviles|coche|coches|carro|carros|vehiculo|vehiculos|suv|crossover|sedan|hatchback|roadster|deportivo|pickup|pick-up|camioneta|van|electrico|hibrido|hibrida|enchufable)\b/;
// Car makers sold in Mexico/Latin America; a brand alone marks automotive news.
const carBrands =
  /\b(mazda|volkswagen|vw|toyota|nissan|honda|ford|chevrolet|gmc|cadillac|buick|kia|hyundai|bmw|mini|audi|mercedes-benz|mercedes|renault|peugeot|citroen|fiat|jeep|dodge|ram|chrysler|stellantis|seat|cupra|suzuki|mitsubishi|subaru|volvo|lexus|acura|infiniti|porsche|tesla|byd|denza|mg|jac|chirey|omoda|jaecoo|geely|gwm|haval|changan|leapmotor|lynk|jetour|baic|great wall)\b/;
const topicTerms =
  /lanzamiento|presentacion|presenta|estreno|salon|auto show|exposicion|exhibicion|evento|produccion|inversion|industria|seguridad|tecnologia|venta|mercado|planta|llega|debut|nuevo|nueva|precio|version|generacion|edicion|agencia|distribuidor|credito|financiamiento/;
const mexicoTerms = /\bmexico\b|\bmexicano|\bmexicana|\bcdmx\b|\bmonterrey\b|\bguadalajara\b/;
const latamTerms =
  /latinoamerica|latinoamericano|america latina|sudamerica|centroamerica|\bargentina\b|\bcolombia\b|\bchile\b|\bperu\b|\bbrasil\b|\buruguay\b|\becuador\b|\bpanama\b|\bcosta rica\b/;
// Exclusions apply to the headline: body text routinely uses words such as "podría".
function automotiveTopic(text: string, title: string) {
  return (
    !excludedTopics.test(normalized(title, "")) &&
    (vehicleTerms.test(text) || carBrands.test(text)) &&
    topicTerms.test(text)
  );
}
export function relevance(title: string, body: string): number {
  const text = normalized(title, body);
  if (!automotiveTopic(text, title)) return 0;
  if (mexicoTerms.test(text)) return 100;
  if (latamTerms.test(text)) return 50;
  return 0;
}
/** Feed excerpts are short: automotive items without a region in the excerpt are
 * queued with low priority; validateStory still requires Mexico/LatAm in the full body. */
export function feedPriority(title: string, summary: string): number {
  const score = relevance(title, summary);
  if (score) return score;
  return automotiveTopic(normalized(title, summary), title) ? 10 : 0;
}
export function validateStory(story: ReturnType<typeof extractStory>): string | null {
  if (!/^es(?:-|$)/i.test(story.language)) return "language_not_spanish";
  if (story.title.length < 15 || story.title.length > 320 || !story.image)
    return "missing_title_or_cover";
  const paragraphs = story.paragraphs.filter((p) => p.length > 80);
  if (paragraphs.length < 4 || paragraphs.join(" ").length < 1200) return "incomplete_body";
  if (
    story.paragraphs.some((p) =>
      /(?:\.{3}|…)\s*$|seguir leyendo|continua leyendo|suscribete para|contenido exclusivo/i.test(
        p,
      ),
    )
  )
    return "truncated_or_restricted";
  if (!/[.!?”»]$/.test(paragraphs[paragraphs.length - 1] || "")) return "incomplete_ending";
  if (!relevance(story.title, story.paragraphs.join(" "))) return "outside_editorial_scope";
  return null;
}

/** Only explicit publisher-advertised RSS/Atom links, never guessed paths. */
export function discoverFeedLinks(html: string, base: string): string[] {
  const host = new URL(base).hostname.replace(/^www\./, "");
  return [
    ...new Set(
      walk(parse(html), (node) => node.nodeName === "link")
        .filter(
          (node) =>
            attr(node, "rel").toLowerCase().split(/\s+/).includes("alternate") &&
            /^(application\/(rss\+xml|atom\+xml))$/i.test(attr(node, "type")),
        )
        .map((node) => publicMediaUrl(attr(node, "href"), base))
        .filter(
          (url): url is string =>
            Boolean(url) && new URL(url!).hostname.replace(/^www\./, "") === host,
        ),
    ),
  ].slice(0, 3);
}
