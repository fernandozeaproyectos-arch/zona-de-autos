import type { ArticleDocument } from "@/features/cms/model";
export function AffiliateDisclosure({ affiliate }: { affiliate: ArticleDocument["affiliate"] }) {
  if (!affiliate?.authorized || !affiliate.disclosure.trim() || !affiliate.links.length)
    return null;
  return (
    <aside className="affiliate-disclosure" aria-label="Afiliación declarada">
      <h2>Enlaces de afiliación</h2>
      <p>{affiliate.disclosure}</p>
      <p>
        La relación comercial no garantiza una recomendación, calificación favorable o
        disponibilidad. Al abrir un enlace visitas el sitio del comercio; no le enviamos tu
        historial de lectura.
      </p>
      <ul>
        {affiliate.links.map((l, i) => (
          <li key={i}>
            <a
              href={l.url}
              rel="sponsored nofollow noopener noreferrer"
              referrerPolicy="no-referrer"
              target="_blank"
              data-insight="affiliate_click"
            >
              {l.label} · {l.merchant}
              <span className="visually-hidden"> (sitio externo)</span>
            </a>
          </li>
        ))}
      </ul>
    </aside>
  );
}
