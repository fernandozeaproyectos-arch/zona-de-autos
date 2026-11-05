import { FavoriteButton } from "./favorites";
import "./community.css";
import { comparisonPath } from "@/features/tools/model";
import { ResponsiveImage } from "@/components/content/responsive-image";
import type { publicVehicleById, publicVehicleCatalog } from "@/features/vehicles/public.server";
import {
  vehicleUrl,
  kindLabels,
  specDefinitions,
  priceState,
  priceLabel,
  type Evidence,
} from "@/features/vehicles/model";
import { SiteShell } from "./site-shell";
import { ArticleCard } from "./article-card";
type Found = Extract<Awaited<ReturnType<typeof publicVehicleById>>, { status: "found" }>;
const priceStates = {
  unavailable: "No disponible",
  historical: "Precio histórico",
  future: "Precio anunciado a futuro",
  unconfirmed: "Vigencia no confirmada",
  current: "Vigente según fuente",
};
const equipmentLabels = {
  standard: "De serie",
  optional: "Opcional",
  not_available: "No ofrecido según fuente",
  unknown: "No disponible",
};
export function VehicleCatalog({
  data,
}: {
  data: Awaited<ReturnType<typeof publicVehicleCatalog>>;
}) {
  return (
    <SiteShell>
      <main id="contenido" className="site-container magazine-listing" tabIndex={-1}>
        <a href="/">← Inicio</a>
        <h1>Marcas y modelos</h1>
        <p>
          Fichas verificadas, con fuentes y versiones. Los datos no disponibles no se convierten en
          cero.
        </p>
        {!data.vehicles.length ? (
          <div className="module-empty">
            <p>
              {data.status === "unavailable"
                ? "No podemos consultar el catálogo ahora."
                : "Todavía no hay fichas verificadas publicadas."}
            </p>
            <p>No se muestran precios ni disponibilidad sin evidencia autorizada.</p>
          </div>
        ) : (
          <ul className="vehicle-links">
            {data.vehicles.map((v) => (
              <li key={v.id}>
                <a href={vehicleUrl(v)}>{v.name}</a>
                <span>{kindLabels[v.kind]}</span>
              </li>
            ))}
          </ul>
        )}
        <p>Se muestran hasta 100 fichas publicadas recientes, sujetas a verificación vigente.</p>
      </main>
    </SiteShell>
  );
}
export function VehiclePage({ data }: { data: Found }) {
  const { vehicle, children, news, media } = data,
    d = vehicle.document;
  const evidence = (e: Evidence | null) => {
    if (!e) return <span className="vehicle-unknown">Sin evidencia disponible</span>;
    const source = vehicle.sources.find((s) => s.revisionId === e.sourceRevisionId);
    return source ? (
      <small className="vehicle-evidence">
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {source.title}
          <span className="visually-hidden"> (se abre en otra pestaña)</span>
        </a>{" "}
        · {e.locator} · Observado:{" "}
        <time dateTime={e.observedAt}>
          {new Date(e.observedAt).toLocaleDateString("es-MX", { timeZone: "America/Bogota" })}
        </time>
      </small>
    ) : (
      <span>Fuente no disponible</span>
    );
  };
  return (
    <SiteShell>
      <main id="contenido" className="site-container vehicle-page" tabIndex={-1}>
        <nav className="article-breadcrumbs" aria-label="Ruta del vehículo">
          <a href="/vehiculos">Marcas y modelos</a>
          {vehicle.parents.map((p) => (
            <span key={p.id}>
              {" "}
              / <a href={vehicleUrl(p)}>{p.name}</a>
            </span>
          ))}
          <span aria-current="page"> / {d.name}</span>
        </nav>
        <header>
          <span className="eyebrow">{kindLabels[vehicle.kind]}</span>
          <h1>{d.name}</h1>
          <FavoriteButton kind="vehicle" id={vehicle.id} />
          {vehicle.kind === "variant" && (
            <p>
              <a href={comparisonPath([vehicle.id])}>Comparar esta versión</a>
            </p>
          )}
          {evidence(d.nameEvidence)}
          {d.summary && (
            <>
              <p className="article-deck">{d.summary}</p>
              {evidence(d.summaryEvidence)}
            </>
          )}
          <p>
            Fecha de la revisión publicada:{" "}
            <time dateTime={vehicle.updatedAt}>
              {new Date(vehicle.updatedAt).toLocaleString("es-MX", { timeZone: "America/Bogota" })}{" "}
              America/Bogota
            </time>
          </p>
          <p>
            Periodo documentado: {d.yearStart ?? "Inicio no disponible"} –{" "}
            {d.yearEnd ?? "Fin no disponible"}. Un fin desconocido no confirma que siga en
            producción.
          </p>
          {d.yearEvidence && evidence(d.yearEvidence)}
        </header>
        <section aria-labelledby="vehicle-gallery">
          <h2 id="vehicle-gallery">Galería</h2>
          {!d.gallery.length ? (
            <p>No hay imágenes autorizadas disponibles.</p>
          ) : (
            <div className="vehicle-gallery">
              {d.gallery.map((g) => {
                const m = media.find((m) => m.id === g.mediaId);
                return m ? (
                  <figure key={g.mediaId}>
                    <ResponsiveImage asset={m} sizes="(max-width: 760px) 100vw, 50vw" />
                    <figcaption>
                      {g.caption} · {m.attribution} · {m.license}
                      {evidence(g.evidence)}
                    </figcaption>
                  </figure>
                ) : null;
              })}
            </div>
          )}
        </section>
        <section aria-labelledby="vehicle-children">
          <h2 id="vehicle-children">
            {vehicle.kind === "brand"
              ? "Modelos"
              : vehicle.kind === "model"
                ? "Generaciones"
                : vehicle.kind === "generation"
                  ? "Versiones"
                  : "Años modelo"}
          </h2>
          {vehicle.kind === "variant" ? (
            <>
              <p>{d.modelYears.length ? d.modelYears.join(", ") : "Años modelo no disponibles."}</p>
              {d.modelYearsEvidence && evidence(d.modelYearsEvidence)}
            </>
          ) : children.length ? (
            <ul className="vehicle-links">
              {children.map((c) => (
                <li key={c.id}>
                  <a href={vehicleUrl(c)}>{c.name}</a>
                </li>
              ))}
            </ul>
          ) : (
            <p>No hay fichas verificadas disponibles para este nivel.</p>
          )}
        </section>
        {vehicle.kind === "variant" && (
          <>
            {["Especificaciones", "Desempeño", "Consumo", "Seguridad"].map((group) => {
              const specs = d.specifications.filter((s) => specDefinitions[s.key].group === group);
              return (
                <section key={group} aria-label={group}>
                  <h2>{group}</h2>
                  {!specs.length ? (
                    <p>Datos no disponibles.</p>
                  ) : (
                    <dl className="vehicle-specs">
                      {specs.map((s, i) => (
                        <div key={i}>
                          <dt>{specDefinitions[s.key].label}</dt>
                          <dd>
                            <strong>
                              {s.value === null
                                ? "No disponible"
                                : typeof s.value === "boolean"
                                  ? s.value
                                    ? "Sí"
                                    : "No"
                                  : `${s.value} ${specDefinitions[s.key].unit}`}
                            </strong>
                            <p>
                              {s.country ?? "País no especificado"} ·{" "}
                              {s.modelYear ?? "Año no especificado"}
                              {s.context && ` · ${s.context}`}
                            </p>
                            {evidence(s.evidence)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </section>
              );
            })}
            <section>
              <h2>Equipamiento</h2>
              {!d.equipment.length ? (
                <p>Equipamiento no disponible.</p>
              ) : (
                <dl className="vehicle-specs">
                  {d.equipment.map((e, i) => (
                    <div key={i}>
                      <dt>{e.name}</dt>
                      <dd>
                        {equipmentLabels[e.status]} · {e.country ?? "País no especificado"} ·{" "}
                        {e.modelYear ?? "Año no especificado"}
                        <p>{e.notes}</p>
                        {evidence(e.evidence)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
            <section>
              <h2>Precios por país y vigencia</h2>
              <p>
                Referencias documentadas; no confirman inventario, disponibilidad comercial ni
                precio final de un concesionario. Vigencia por fecha UTC; más de 30 días sin
                observación exige actualización.
              </p>
              {!d.prices.length ? (
                <p>No hay precios documentados disponibles.</p>
              ) : (
                <ul className="vehicle-prices">
                  {d.prices.map((p, i) => (
                    <li key={i}>
                      <strong>
                        {priceLabel(p)} · {p.country}
                      </strong>
                      <p>
                        {priceStates[priceState(p)]} · Año modelo: {p.modelYear ?? "No disponible"}
                      </p>
                      <p>
                        Desde {p.validFrom} hasta {p.validUntil ?? "fecha no documentada"}.{" "}
                        {p.conditions}
                      </p>
                      {evidence(p.evidence)}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
        <section>
          <h2>Noticias relacionadas</h2>
          {news.length ? (
            <div className="magazine-grid">
              {news.map((a) => (
                <ArticleCard key={a.id} article={a} />
              ))}
            </div>
          ) : (
            <p>No hay noticias publicadas vinculadas a esta ficha.</p>
          )}
        </section>
        <section>
          <h2>Fuentes y licencias</h2>
          <ul>
            {vehicle.sources.map((s) => (
              <li key={s.revisionId}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>{" "}
                · {s.license}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </SiteShell>
  );
}
export function VehicleMissing() {
  return (
    <SiteShell>
      <main id="contenido" className="site-container public-empty-page" tabIndex={-1}>
        <h1>Ficha no disponible</h1>
        <p>No existe una revisión pública verificable de esta ficha.</p>
        <a href="/vehiculos">Volver al catálogo</a>
      </main>
    </SiteShell>
  );
}
export function VehicleUnavailable() {
  return (
    <SiteShell>
      <main id="contenido" className="site-container public-empty-page" tabIndex={-1}>
        <h1>Catálogo temporalmente no disponible</h1>
        <p>Inténtalo de nuevo más tarde.</p>
        <a href="/vehiculos">Volver al catálogo</a>
      </main>
    </SiteShell>
  );
}
