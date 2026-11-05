import { useState, type FormEvent } from "react";
import { type Actor, type References, isReviewer } from "@/features/cms/model";
import { cmsApi } from "./cms-api";

export function ReferenceManager({
  actor,
  refs,
  onRefresh,
}: {
  actor: Actor;
  refs: References;
  onRefresh: () => Promise<void>;
}) {
  const [kind, setKind] = useState<"source" | "media" | "tag" | "category">("source");
  const [mediaMime, setMediaMime] = useState("image/jpeg");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (key: string) => String(fields.get(key) ?? "");
    setBusy(true);
    setError("");
    const data =
      kind === "source"
        ? {
            kind,
            title: value("title"),
            url: value("url"),
            license: value("license"),
            verified: fields.get("verified") === "on",
          }
        : kind === "media"
          ? {
              kind,
              url: value("url"),
              alt: value("alt"),
              license: value("license"),
              attribution: value("attribution"),
              mimeType: value("mimeType"),
              ...(value("captionsUrl") ? { captionsUrl: value("captionsUrl") } : {}),
              ...(value("width") ? { width: Number(value("width")) } : {}),
              ...(value("height") ? { height: Number(value("height")) } : {}),
              responsiveVariants: [1, 2, 3]
                .filter((i) => value(`variantUrl${i}`))
                .map((i) => ({
                  url: value(`variantUrl${i}`),
                  width: Number(value(`variantWidth${i}`)),
                  height: Number(value(`variantHeight${i}`)),
                  mimeType: value(`variantType${i}`),
                })),
            }
          : { kind, name: value("name"), slug: value("slug") };
    try {
      await cmsApi("/references", data);
      form.reset();
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar.");
    } finally {
      setBusy(false);
    }
  };
  const verify = async (id: string, verified: boolean) => {
    setBusy(true);
    setError("");
    try {
      await cmsApi("/sources/verify", { id, verified });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al verificar.");
    } finally {
      setBusy(false);
    }
  };
  const saveAuthor = async (event: FormEvent<HTMLFormElement>, id: string) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await cmsApi(`/authors/${id}`, {
        name: String(data.get("name")),
        bio: String(data.get("bio")),
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el autor.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section>
      <h2>Fuentes, medios y taxonomía</h2>
      <p>
        Registra únicamente fuentes y medios que estés autorizado a utilizar. El sistema conserva
        referencias; no descarga ni verifica licencias automáticamente.
      </p>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      {actor.role !== "colaborador" && (
        <form onSubmit={submit} className="cms-panel">
          <fieldset disabled={busy}>
            <legend>Nuevo registro</legend>
            <label>
              Tipo
              <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                <option value="source">Fuente</option>
                <option value="media">Medio externo</option>
                {isReviewer(actor.role) && (
                  <>
                    <option value="tag">Etiqueta</option>
                    <option value="category">Categoría</option>
                  </>
                )}
              </select>
            </label>
            {kind === "tag" || kind === "category" ? (
              <>
                <label>
                  Nombre
                  <input name="name" required maxLength={200} />
                </label>
                <label>
                  Slug
                  <input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
                </label>
              </>
            ) : (
              <>
                <label>
                  URL HTTPS
                  <input name="url" type="url" required placeholder="https://" />
                </label>
                <label>
                  {kind === "media"
                    ? "Licencia pública del medio"
                    : "Licencia o autorización documentada"}
                  <input name="license" required maxLength={200} />
                </label>
                {kind === "source" ? (
                  <>
                    <label>
                      Título de la fuente
                      <input name="title" required maxLength={200} />
                    </label>
                    {isReviewer(actor.role) && (
                      <label className="cms-check">
                        <input type="checkbox" name="verified" />
                        He comprobado la fuente y sus derechos de uso
                      </label>
                    )}
                  </>
                ) : (
                  <>
                    <label>
                      Texto alternativo
                      <input name="alt" required maxLength={200} />
                    </label>
                    <label>
                      Atribución
                      <input name="attribution" required maxLength={200} />
                    </label>
                    <label>
                      Tipo MIME
                      <select
                        name="mimeType"
                        value={mediaMime}
                        onChange={(event) => setMediaMime(event.target.value)}
                      >
                        <option value="image/jpeg">JPEG</option>
                        <option value="image/png">PNG</option>
                        <option value="image/webp">WebP</option>
                        <option value="video/mp4">Video MP4</option>
                        <option value="video/webm">Video WebM</option>
                        <option value="video/youtube">YouTube con consentimiento</option>
                        <option value="video/vimeo">Vimeo con consentimiento</option>
                      </select>
                    </label>
                    {mediaMime.startsWith("video/") && (
                      <label>
                        URL HTTPS de subtítulos VTT
                        <input name="captionsUrl" type="url" required />
                        <span className="cms-help">
                          Registra subtítulos VTT autorizados y comprueba los subtítulos del
                          proveedor. Para embeds usa https://www.youtube-nocookie.com/embed/ID o
                          https://player.vimeo.com/video/ID sin parámetros; licencia y atribución
                          deben autorizar su uso.
                        </span>
                      </label>
                    )}
                    {mediaMime.startsWith("image/") && (
                      <details>
                        <summary>Dimensiones y versiones responsivas autorizadas</summary>
                        <p>
                          Registra archivos ya existentes con la misma licencia. No se generan
                          conversiones ni se simula un CDN.
                        </p>
                        <label>
                          Ancho original en píxeles
                          <input name="width" type="number" min={1} max={16000} />
                        </label>
                        <label>
                          Alto original en píxeles
                          <input name="height" type="number" min={1} max={16000} />
                        </label>
                        {[1, 2, 3].map((i) => (
                          <fieldset key={i}>
                            <legend>Versión de imagen {i} (opcional)</legend>
                            <label>
                              URL de versión {i}
                              <input name={`variantUrl${i}`} type="url" />
                            </label>
                            <label>
                              Ancho de versión {i}
                              <input name={`variantWidth${i}`} type="number" min={1} max={16000} />
                            </label>
                            <label>
                              Alto de versión {i}
                              <input name={`variantHeight${i}`} type="number" min={1} max={16000} />
                            </label>
                            <label>
                              Formato de versión {i}
                              <select name={`variantType${i}`}>
                                <option value="image/webp">WebP</option>
                                <option value="image/avif">AVIF</option>
                                <option value="image/jpeg">JPEG</option>
                                <option value="image/png">PNG</option>
                              </select>
                            </label>
                          </fieldset>
                        ))}
                      </details>
                    )}
                    <p className="cms-help">
                      El almacenamiento y la subida de archivos no están configurados. Se registra
                      la URL del medio externo autorizado; no se simula una subida.
                    </p>
                  </>
                )}
              </>
            )}
            <button type="submit">{busy ? "Guardando…" : "Guardar registro"}</button>
          </fieldset>
        </form>
      )}
      <h3>Fuentes registradas</h3>
      {!refs.sources.length && <p>No hay fuentes registradas.</p>}
      <ul className="cms-records">
        {refs.sources.map((source) => (
          <li key={source.id}>
            <strong>{source.title}</strong>
            <p>
              <a href={source.url} target="_blank" rel="noopener noreferrer">
                Consultar fuente
              </a>{" "}
              · {source.license}
            </p>
            <span className="cms-badge">{source.verified ? "Verificada" : "Pendiente"}</span>
            {isReviewer(actor.role) && (
              <button disabled={busy} onClick={() => verify(source.id, !source.verified)}>
                {source.verified ? "Retirar verificación" : "Marcar verificada"}
              </button>
            )}
          </li>
        ))}
      </ul>
      <h3>Medios registrados</h3>
      {!refs.media.length && <p>No hay medios registrados.</p>}
      <ul>
        {refs.media.map((media) => (
          <li key={media.id}>
            {media.alt} · {media.attribution} · {media.license}
          </li>
        ))}
      </ul>
      <h3>Categorías y etiquetas</h3>
      <ul>
        {refs.terms.map((term) => (
          <li key={term.id}>
            {term.kind === "category" ? "Categoría" : "Etiqueta"}: {term.name}
          </li>
        ))}
      </ul>
      <h3>Autores</h3>
      <ul className="cms-records">
        {refs.authors.map((author) => (
          <li key={author.id}>
            {isReviewer(actor.role) || author.user_id === actor.id ? (
              <form onSubmit={(event) => saveAuthor(event, author.id)}>
                <fieldset disabled={busy}>
                  <legend>Ficha de {author.name}</legend>
                  <label>
                    Nombre público
                    <input name="name" required maxLength={200} defaultValue={author.name} />
                  </label>
                  <label>
                    Biografía
                    <textarea name="bio" maxLength={2000} defaultValue={author.bio} />
                  </label>
                  <button type="submit">Guardar autor</button>
                </fieldset>
              </form>
            ) : (
              <p>
                {author.name}
                {author.bio ? ` — ${author.bio}` : ""}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="cms-help">
        Cada usuario editorial tiene una ficha de autor vinculada a su identidad.
      </p>
    </section>
  );
}
