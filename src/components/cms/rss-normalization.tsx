import type { FeedItem } from "../../features/rss/model";
const labels = {
  title: "Título",
  url: "Enlace",
  published_at: "Fecha UTC",
  updated_at: "Actualización UTC",
  language: "Idioma",
  author: "Autor",
  tag: "Etiqueta",
  brand: "Marca mencionada",
  model: "Modelo mencionado",
  summary: "Resumen permitido",
};
const warnings: Record<string, string> = {
  date_missing: "El origen no informó fecha.",
  date_invalid: "Fecha malformada o imposible.",
  updated_date_invalid: "Fecha de actualización inválida o sin zona horaria.",
  date_timezone_missing: "Zona horaria desconocida; no se asumió UTC.",
  language_feed_default: "Idioma tomado del catálogo, sin detección automática.",
  language_invalid_feed_default: "Idioma declarado inválido; se usa el del catálogo.",
  authors_missing: "Autor desconocido; no se inventa atribución.",
};
export function RssNormalization({ item }: { item: FeedItem }) {
  const data = item.normalization;
  if (!data) return <p>Normalización pendiente de una nueva lectura autorizada de contenido.</p>;
  return (
    <details className="rss-normalization">
      <summary>Datos normalizados y procedencia</summary>
      <p>
        Versión: {data.version}. Última normalización: {item.normalized_at ?? "desconocida"}.
      </p>
      <p>
        Fecha declarada: {data.sourceDate.reported ?? "desconocida"}. Desfase declarado:{" "}
        {data.sourceDate.offsetMinutes === null
          ? "desconocido"
          : `${data.sourceDate.offsetMinutes} minutos respecto a UTC`}
        .
      </p>
      <p>
        Son datos atribuidos al origen; las menciones de marcas/modelos no verifican hechos. La
        extracción ampliada está deshabilitada: requiere términos, permisos, robots y adaptador
        autorizado.
      </p>
      {!!data.warnings.length && (
        <ul>
          {data.warnings.map((w) => (
            <li key={w}>{warnings[w] ?? w}</li>
          ))}
        </ul>
      )}
      <ul className="cms-records">
        {data.facts.map((fact, index) => (
          <li key={index}>
            <strong>{labels[fact.field]}:</strong> <span className="rss-url">{fact.value}</span>
            <p>
              {fact.method === "feed_default"
                ? "Valor del catálogo"
                : fact.method === "dictionary_mention"
                  ? "Mención por diccionario limitado"
                  : "Declarado en RSS/Atom"}{" "}
              · {fact.source.medium}
            </p>
            <p className="rss-url">Artículo: {fact.source.itemUrl}</p>
            <p className="rss-url">Feed consultado: {fact.source.feedUrl}</p>
            <p>
              Fecha de publicación UTC: {fact.source.publishedAt ?? "desconocida"}. Observado:{" "}
              {fact.source.observedAt}. Licencia al leer: {fact.source.license}.
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
