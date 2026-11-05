import type { ArticleDocument } from "@/features/cms/model";
export function AffiliateEditor({
  doc,
  onChange,
}: {
  doc: ArticleDocument;
  onChange: (patch: Partial<ArticleDocument>) => void;
}) {
  const a = doc.affiliate;
  return (
    <fieldset>
      <legend>Afiliación declarada</legend>
      {!a ? (
        <button
          type="button"
          onClick={() => onChange({ affiliate: { authorized: false, disclosure: "", links: [] } })}
        >
          Añadir declaración de afiliación
        </button>
      ) : (
        <>
          <label>
            Declaración visible de la relación comercial
            <textarea
              value={a.disclosure}
              onChange={(e) => onChange({ affiliate: { ...a, disclosure: e.target.value } })}
              maxLength={600}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={a.authorized}
              onChange={(e) => onChange({ affiliate: { ...a, authorized: e.target.checked } })}
            />
            Confirmo acuerdo de afiliación autorizado y destinos correctos
          </label>
          {a.links.map((l, i) => (
            <fieldset key={i}>
              <legend>Enlace de afiliación {i + 1}</legend>
              {(["label", "merchant", "url"] as const).map((k) => (
                <label key={k}>
                  {
                    {
                      label: "Etiqueta del enlace",
                      merchant: "Comercio",
                      url: "URL HTTPS autorizada",
                    }[k]
                  }
                  <input
                    type={k === "url" ? "url" : "text"}
                    value={l[k]}
                    maxLength={k === "url" ? 2048 : 100}
                    onChange={(e) =>
                      onChange({
                        affiliate: {
                          ...a,
                          links: a.links.map((x, j) =>
                            j === i ? { ...x, [k]: e.target.value } : x,
                          ),
                        },
                      })
                    }
                  />
                </label>
              ))}
              <button
                type="button"
                onClick={() =>
                  onChange({ affiliate: { ...a, links: a.links.filter((_, j) => j !== i) } })
                }
              >
                Quitar enlace de afiliación {i + 1}
              </button>
            </fieldset>
          ))}
          <button
            type="button"
            disabled={a.links.length >= 6}
            onClick={() =>
              onChange({
                affiliate: { ...a, links: [...a.links, { label: "", merchant: "", url: "" }] },
              })
            }
          >
            Añadir enlace de afiliación
          </button>
          <button type="button" onClick={() => onChange({ affiliate: undefined })}>
            Retirar bloque de afiliación
          </button>
          <p>
            La aprobación/publicación exige autorización, declaración completa y al menos un enlace
            válido. No se alteran puntuaciones o revisión editorial por afiliación.
          </p>
        </>
      )}
    </fieldset>
  );
}
