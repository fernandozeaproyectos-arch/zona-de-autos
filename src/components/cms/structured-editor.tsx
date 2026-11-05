import { AffiliateDisclosure } from "@/components/content/affiliate-disclosure";
import {
  blockLabels,
  formatLabels,
  type ArticleDocument,
  type Block,
  type References,
} from "@/features/cms/model";
import { ContentBlocks } from "@/components/content/content-blocks";
export function ArticlePreview({
  document,
  refs,
}: {
  document: ArticleDocument;
  refs: References;
}) {
  return (
    <article className={`cms-preview format-${document.format ?? "noticia"}`}>
      <span className="cms-kicker">PREVISUALIZACIÓN PRIVADA</span>
      <p>{formatLabels[document.format ?? "noticia"]}</p>
      {document.format === "patrocinado" && (
        <p className="sponsor-disclosure">
          Contenido patrocinado ·{" "}
          {document.sponsor?.name || "Patrocinador pendiente de identificar"}
        </p>
      )}
      <h2>{document.title || "Sin título"}</h2>
      <p className="cms-excerpt">{document.excerpt}</p>
      <p>{refs.authors.find((author) => author.id === document.authorId)?.name}</p>
      {!!document.keyPoints?.length && (
        <aside>
          <h3>Puntos clave</h3>
          <ul>
            {document.keyPoints.map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ul>
        </aside>
      )}
      {document.rankingMethodology && (
        <aside>
          <h3>Metodología del ranking</h3>
          <p>Criterios: {document.rankingMethodology.criteria}</p>
          <p>Alcance: {document.rankingMethodology.scope}</p>
          <p>Fecha de evaluación: {document.rankingMethodology.asOf}</p>
          <p>Limitaciones: {document.rankingMethodology.limitations}</p>
        </aside>
      )}
      <AffiliateDisclosure affiliate={document.affiliate} />
      <ContentBlocks
        blocks={document.blocks}
        media={refs.media.map((media) => ({
          id: media.id,
          url: media.url,
          alt: media.alt,
          license: media.license,
          attribution: media.attribution,
          mimeType: media.mime_type,
          ...(media.width ? { width: media.width } : {}),
          ...(media.height ? { height: media.height } : {}),
          ...(media.responsive_variants ? { responsiveVariants: media.responsive_variants } : {}),
          captionsUrl: media.captions_url ?? null,
        }))}
        preview
      />
    </article>
  );
}
export function StructuredEditor({
  blocks,
  media,
  onChange,
  disabled,
}: {
  blocks: Block[];
  media: References["media"];
  onChange: (blocks: Block[]) => void;
  disabled: boolean;
}) {
  const update = (index: number, block: Block) =>
    onChange(blocks.map((old, i) => (i === index ? block : old)));
  const add = (type: Block["type"]) => {
    let block: Block;
    switch (type) {
      case "heading":
        block = { type, level: 2, text: "" };
        break;
      case "list":
        block = { type, items: [""] };
        break;
      case "quote":
        block = { type, text: "", attribution: "" };
        break;
      case "image":
      case "video":
        block = {
          type,
          mediaId:
            media.find((m) => m.mime_type.startsWith(type === "image" ? "image/" : "video/"))?.id ??
            "",
        };
        break;
      case "qa":
        block = { type, question: "", answer: "" };
        break;
      case "step":
        block = { type, title: "", text: "" };
        break;
      case "ranking":
        block = { type, items: [{ title: "", text: "" }] };
        break;
      case "comparison":
        block = { type, caption: "", columns: ["Criterio", "Modelo"], rows: [["", ""]] };
        break;
      default:
        block = { type: "paragraph", text: "" };
    }
    onChange([...blocks, block]);
  };
  return (
    <fieldset disabled={disabled} className="cms-blocks">
      <legend>Contenido estructurado</legend>
      <p className="cms-help">
        Texto seguro sin HTML. Completa o elimina los bloques vacíos antes de guardar.
      </p>
      {blocks.map((block, index) => (
        <section className="cms-block" key={index} aria-label={`Bloque ${index + 1}`}>
          <div className="cms-block-bar">
            <strong>
              {index + 1}. {blockLabels[block.type]}
            </strong>
            <div>
              <button
                type="button"
                disabled={index === 0}
                aria-label={`Subir bloque ${index + 1}`}
                onClick={() => {
                  const next = [...blocks];
                  [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
                  onChange(next);
                }}
              >
                ↑
              </button>
              <button
                type="button"
                disabled={index === blocks.length - 1}
                aria-label={`Bajar bloque ${index + 1}`}
                onClick={() => {
                  const next = [...blocks];
                  [next[index + 1], next[index]] = [next[index]!, next[index + 1]!];
                  onChange(next);
                }}
              >
                ↓
              </button>
              <button type="button" onClick={() => onChange(blocks.filter((_, i) => i !== index))}>
                Eliminar
              </button>
            </div>
          </div>
          {block.type === "image" || block.type === "video" ? (
            <label>
              Medio registrado
              <select
                value={block.mediaId}
                onChange={(event) => update(index, { ...block, mediaId: event.target.value })}
              >
                <option value="">Seleccionar medio</option>
                {media
                  .filter((m) =>
                    m.mime_type.startsWith(block.type === "image" ? "image/" : "video/"),
                  )
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.alt}
                    </option>
                  ))}
              </select>
            </label>
          ) : block.type === "list" ? (
            <label>
              Elementos (uno por línea)
              <textarea
                value={block.items.join("\n")}
                onChange={(event) =>
                  update(index, { ...block, items: event.target.value.split("\n") })
                }
              />
            </label>
          ) : block.type === "qa" ? (
            <>
              <label>
                Pregunta
                <input
                  value={block.question}
                  onChange={(event) => update(index, { ...block, question: event.target.value })}
                />
              </label>
              <label>
                Respuesta
                <textarea
                  value={block.answer}
                  onChange={(event) => update(index, { ...block, answer: event.target.value })}
                />
              </label>
            </>
          ) : block.type === "ranking" ? (
            <>
              <p className="cms-help">
                El orden corresponde a tu selección editorial, no a métricas automáticas.
              </p>
              {block.items.map((item, i) => (
                <fieldset key={i}>
                  <legend>Posición {i + 1}</legend>
                  <label>
                    Título del puesto
                    <input
                      value={item.title}
                      onChange={(event) =>
                        update(index, {
                          ...block,
                          items: block.items.map((old, j) =>
                            j === i ? { ...old, title: event.target.value } : old,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    Justificación
                    <textarea
                      value={item.text}
                      onChange={(event) =>
                        update(index, {
                          ...block,
                          items: block.items.map((old, j) =>
                            j === i ? { ...old, text: event.target.value } : old,
                          ),
                        })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      update(index, { ...block, items: block.items.filter((_, j) => j !== i) })
                    }
                  >
                    Quitar posición {i + 1}
                  </button>
                </fieldset>
              ))}
              <button
                type="button"
                disabled={block.items.length >= 30}
                onClick={() =>
                  update(index, { ...block, items: [...block.items, { title: "", text: "" }] })
                }
              >
                Añadir posición
              </button>
            </>
          ) : block.type === "comparison" ? (
            <>
              <label>
                Título de la tabla
                <input
                  value={block.caption}
                  onChange={(event) => update(index, { ...block, caption: event.target.value })}
                />
              </label>
              <div className="cms-grid">
                {block.columns.map((column, colIndex) => (
                  <label key={colIndex}>
                    Columna {colIndex + 1}
                    <input
                      value={column}
                      onChange={(event) =>
                        update(index, {
                          ...block,
                          columns: block.columns.map((value, j) =>
                            j === colIndex ? event.target.value : value,
                          ),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <div className="cms-toolbar">
                <button
                  type="button"
                  disabled={block.columns.length >= 6}
                  onClick={() =>
                    update(index, {
                      ...block,
                      columns: [...block.columns, ""],
                      rows: block.rows.map((row) => [...row, ""]),
                    })
                  }
                >
                  Añadir columna
                </button>
                <button
                  type="button"
                  disabled={block.columns.length <= 2}
                  onClick={() =>
                    update(index, {
                      ...block,
                      columns: block.columns.slice(0, -1),
                      rows: block.rows.map((row) => row.slice(0, -1)),
                    })
                  }
                >
                  Quitar última columna
                </button>
              </div>
              {block.rows.map((row, rowIndex) => (
                <fieldset key={rowIndex}>
                  <legend>Fila {rowIndex + 1}</legend>
                  <div className="cms-grid">
                    {row.map((cell, colIndex) => (
                      <label key={colIndex}>
                        {block.columns[colIndex] || `Columna ${colIndex + 1}`}
                        <input
                          value={cell}
                          onChange={(event) =>
                            update(index, {
                              ...block,
                              rows: block.rows.map((old, i) =>
                                i === rowIndex
                                  ? old.map((value, j) =>
                                      j === colIndex ? event.target.value : value,
                                    )
                                  : old,
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={block.rows.length <= 1}
                    onClick={() =>
                      update(index, { ...block, rows: block.rows.filter((_, i) => i !== rowIndex) })
                    }
                  >
                    Quitar fila {rowIndex + 1}
                  </button>
                </fieldset>
              ))}
              <button
                type="button"
                disabled={block.rows.length >= 30}
                onClick={() =>
                  update(index, { ...block, rows: [...block.rows, block.columns.map(() => "")] })
                }
              >
                Añadir fila
              </button>
            </>
          ) : (
            <>
              {block.type === "step" && (
                <label>
                  Título del paso
                  <input
                    value={block.title}
                    onChange={(event) => update(index, { ...block, title: event.target.value })}
                  />
                </label>
              )}
              <label>
                {block.type === "heading" ? "Subtítulo" : "Texto"}
                <textarea
                  value={block.text}
                  onChange={(event) => update(index, { ...block, text: event.target.value })}
                />
              </label>
            </>
          )}
          {block.type === "heading" && (
            <label>
              Nivel
              <select
                value={block.level}
                onChange={(event) =>
                  update(index, { ...block, level: Number(event.target.value) as 2 | 3 })
                }
              >
                <option value="2">Subtítulo principal</option>
                <option value="3">Subtítulo secundario</option>
              </select>
            </label>
          )}
          {block.type === "quote" && (
            <label>
              Atribución
              <input
                value={block.attribution}
                onChange={(event) => update(index, { ...block, attribution: event.target.value })}
              />
            </label>
          )}
        </section>
      ))}
      <div className="cms-toolbar">
        {(Object.keys(blockLabels) as Block["type"][]).map((type) => (
          <button
            key={type}
            type="button"
            disabled={
              blocks.length >= 100 ||
              ((type === "image" || type === "video") &&
                !media.some((m) => m.mime_type.startsWith(type === "image" ? "image/" : "video/")))
            }
            onClick={() => add(type)}
          >
            + {blockLabels[type]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
