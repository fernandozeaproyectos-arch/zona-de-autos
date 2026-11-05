import { useState } from "react";
import { SiteShell } from "./site-shell";
import { ArticleCard } from "./article-card";
import { kindLabels, countries, currencies } from "@/features/vehicles/model";
import {
  comparisonPath,
  searchPath,
  toolPath,
  financeFields,
  fieldLabels,
  ownershipFields,
  type RawValues,
} from "@/features/tools/model";
import { moneyText, type calculatorResult } from "@/features/tools/calculations";
import type { searchPublic, publicComparison } from "@/features/tools/search.server";
import "./tools.css";
type Search = Awaited<ReturnType<typeof searchPublic>>;
type Comparison = Awaited<ReturnType<typeof publicComparison>>;
type Calculator = ReturnType<typeof calculatorResult>;
function Share({ path }: { path: string }) {
  const [notice, setNotice] = useState("");
  return (
    <div className="tool-share">
      <a href={path}>Enlace para compartir</a>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
            setNotice("Enlace copiado con los supuestos de esta URL.");
          } catch {
            setNotice("Puedes copiar el destino del enlace o la dirección del navegador.");
          }
        }}
      >
        Copiar enlace
      </button>
      {notice && <span role="status">{notice}</span>}
    </div>
  );
}
function Errors({ errors }: { errors: string[] }) {
  return errors.length ? (
    <div role="alert" className="tool-errors">
      <h2>Revisa la solicitud</h2>
      <ul>
        {errors.map((e, i) => (
          <li key={i}>{e}</li>
        ))}
      </ul>
    </div>
  ) : null;
}
export function SearchPage({ data }: { data: Search }) {
  const path = searchPath(data.q, data.type, data.page);
  return (
    <SiteShell>
      <main id="contenido" className="site-container tool-page" tabIndex={-1}>
        <h1>Buscar artículos, marcas y modelos</h1>
        <p>
          Contenido publicado y fichas verificables. No se consultan borradores ni catálogos
          externos.
        </p>
        <form
          action="/buscar"
          data-insight="tool_submit"
          method="get"
          role="search"
          className="tool-form"
        >
          <label>
            Qué buscas
            <input
              type="search"
              name="q"
              defaultValue={data.q}
              maxLength={80}
              minLength={2}
              required
            />
          </label>
          <label>
            Tipo de resultado
            <select name="type" defaultValue={data.type} aria-label="Tipo de resultado">
              <option value="all">Todos</option>
              <option value="articles">Artículos</option>
              <option value="brands">Marcas</option>
              <option value="models">Modelos</option>
              <option value="variants">Versiones</option>
            </select>
          </label>
          <button>Buscar en el medio</button>
        </form>
        <Errors errors={data.errors} />
        {data.status === "needs_query" ? (
          <p className="module-empty">
            Escribe al menos dos caracteres para consultar artículos y vehículos.
          </p>
        ) : data.status === "ready" ? (
          <>
            <p role="status">
              {data.articles.length + data.vehicles.length
                ? `${data.articles.length} artículos y ${data.vehicles.length} fichas en esta página.`
                : "No encontramos contenido público verificable con esos términos. Prueba otra marca, modelo o palabra."}
            </p>
            {data.partial && (
              <p role="status">
                La consulta es amplia o alcanzó el límite de exploración. Añade términos para
                obtener resultados completos.
              </p>
            )}
            {data.articles.length > 0 && (
              <section>
                <h2>Artículos</h2>
                <div className="magazine-grid">
                  {data.articles.map((a) => (
                    <ArticleCard key={a.id} article={a} />
                  ))}
                </div>
              </section>
            )}
            {data.vehicles.length > 0 && (
              <section>
                <h2>Marcas, modelos y versiones</h2>
                <ul className="tool-results">
                  {data.vehicles.map((v) => (
                    <li key={v.id}>
                      <h3>
                        <a href={v.path}>{v.name}</a>
                      </h3>
                      <p>
                        {kindLabels[v.kind]} · {v.parents.join(" / ")}
                      </p>
                      {v.kind === "variant" && (
                        <a href={comparisonPath([v.id])}>Comparar esta versión</a>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {(data.page > 1 || data.hasMore) && (
              <nav aria-label="Páginas de búsqueda" className="tool-links">
                {data.page > 1 && (
                  <a href={searchPath(data.q, data.type, data.page - 1)}>← Anterior</a>
                )}
                <span>Página {data.page}</span>
                {data.hasMore && data.page < 25 && (
                  <a href={searchPath(data.q, data.type, data.page + 1)}>Siguiente →</a>
                )}
              </nav>
            )}
            <Share path={path} />
          </>
        ) : null}
      </main>
    </SiteShell>
  );
}
const rowLabels = {
  equal: "Sin diferencias en los datos comparables",
  different: "Diferencia documentada",
  different_partial: "Diferencia entre datos disponibles; faltan datos",
  incomplete: "Datos incompletos",
  not_comparable: "Condiciones distintas: no comparar directamente",
};
export function ComparisonPage({ data, search }: { data: Comparison; search: Search | null }) {
  const input = data.input,
    ids = input?.ids ?? [],
    scope = {
      country: input?.country ?? "MX",
      year: input?.year ?? null,
      currency: input?.currency ?? "MXN",
      q: input?.q ?? "",
    };
  return (
    <SiteShell>
      <main id="contenido" className="site-container tool-page" tabIndex={-1}>
        <h1>Comparador de vehículos</h1>
        <p>
          Elige dos o tres versiones concretas. Solo se contrastan datos del mismo país, año modelo,
          unidad y condiciones. La ausencia de datos no equivale a cero ni a “No”.
        </p>
        <Errors errors={data.errors} />
        <form action="/comparador" method="get" className="tool-form">
          <input type="hidden" name="ids" value={ids.join(",")} />
          <label>
            Marca, modelo o versión
            <input name="q" type="search" defaultValue={scope.q} maxLength={80} />
          </label>
          <label>
            País
            <select name="country" defaultValue={scope.country} aria-label="País de comparación">
              {countries.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Año modelo
            <input
              name="year"
              type="number"
              min={1886}
              max={2100}
              defaultValue={scope.year ?? ""}
            />
          </label>
          <label>
            Moneda de referencia
            <select
              name="currency"
              defaultValue={scope.currency}
              aria-label="Moneda de comparación"
            >
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <button>Buscar y aplicar alcance</button>
        </form>
        <section>
          <h2>Selección ({ids.length}/3)</h2>
          {!ids.length ? (
            <p>No hay versiones seleccionadas. Busca por marca o modelo para empezar.</p>
          ) : (
            <ul className="tool-results">
              {ids.map((id, i) => {
                const v = data.vehicles.find((v) => v.id === id);
                return (
                  <li key={id}>
                    <h3>
                      {v ? <a href={v.path}>{v.document.name}</a> : "Selección no disponible"}
                    </h3>
                    {v && <p>{v.parents.map((p) => p.name).join(" / ")}</p>}
                    <a
                      href={comparisonPath(
                        ids.filter((x) => x !== id),
                        scope,
                      )}
                      aria-label={`Quitar selección ${i + 1}`}
                    >
                      Quitar selección
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        {search && (
          <section>
            <h2>Versiones encontradas</h2>
            <Errors errors={search.errors} />
            {search.status === "ready" && !search.vehicles.length && (
              <p>No hay versiones públicas verificables con esa búsqueda.</p>
            )}
            <ul className="tool-results">
              {search.vehicles.map((v) => (
                <li key={v.id}>
                  <h3>
                    <a href={v.path}>{v.name}</a>
                  </h3>
                  <p>{v.parents.join(" / ")}</p>
                  {ids.includes(v.id) ? (
                    <span>Ya seleccionada</span>
                  ) : ids.length >= 3 ? (
                    <span>Máximo tres versiones; quita una antes de añadir.</span>
                  ) : (
                    <a href={comparisonPath([...ids, v.id], scope)}>Añadir {v.name}</a>
                  )}
                </li>
              ))}
            </ul>
            {search.partial && <p>Acota la búsqueda para ver todas las versiones coincidentes.</p>}
            {search.hasMore && (
              <a href={searchPath(search.q, "variants", 2)}>Ver más versiones en el buscador</a>
            )}
          </section>
        )}
        {data.status === "needs_selection" && (
          <p className="module-empty">Selecciona al menos dos versiones para comparar.</p>
        )}
        {data.status === "needs_scope" && (
          <p className="module-empty">
            Indica el año modelo y aplica el alcance antes de comparar.
          </p>
        )}
        {data.status === "ready" && (
          <section>
            <h2>Diferencias y datos documentados</h2>
            <p>
              Los precios son referencias vigentes según fuente para {scope.country} / {scope.year}{" "}
              / {scope.currency}; no confirman stock ni una cotización. Los ciclos o condiciones
              distintos no se puntúan como ventajas.
            </p>
            <p>
              En pantallas pequeñas, desliza la tabla horizontalmente o enfócala y usa las flechas
              para ver todas las versiones.
            </p>
            <div
              className="tool-table-wrap"
              role="region"
              aria-label="Tabla de comparación"
              tabIndex={0}
            >
              <table className="tool-table">
                <caption>Comparación de versiones y procedencia de cada dato</caption>
                <thead>
                  <tr>
                    <th scope="col">Característica</th>
                    {data.vehicles.map((v) => (
                      <th key={v.id} scope="col">
                        {v.document.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.key} className={`comparison-${row.status}`}>
                      <th scope="row">
                        <span>{row.label}</span>
                        <small>{rowLabels[row.status]}</small>
                      </th>
                      {row.cells.map((cell, i) => {
                        const source = data.vehicles[i]!.sources.find(
                          (s) => s.revisionId === cell.evidence?.sourceRevisionId,
                        );
                        return (
                          <td key={i}>
                            <strong>{cell.text}</strong>
                            {cell.context && <p>{cell.context}</p>}
                            {cell.reason && <p>{cell.reason}</p>}
                            {cell.evidence && source && (
                              <small>
                                <a href={source.url} target="_blank" rel="noopener noreferrer">
                                  {source.title}
                                  <span className="visually-hidden"> (otra pestaña)</span>
                                </a>{" "}
                                · {cell.evidence.locator}
                                <br />
                                Observado:{" "}
                                <time dateTime={cell.evidence.observedAt}>
                                  {new Date(cell.evidence.observedAt).toLocaleDateString("es-MX", {
                                    timeZone: "America/Bogota",
                                  })}
                                </time>
                              </small>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {input && <Share path={comparisonPath(ids, scope)} />}
        <a href="/calculadoras">Estimar financiamiento o costo de propiedad →</a>
      </main>
    </SiteShell>
  );
}
export function CalculatorPage({ data }: { data: Calculator }) {
  const v = data.values,
    tool = data.tool === "ownership" ? "ownership" : "financing",
    [mode, setMode] = useState(v["mode"] ?? "fuel"),
    result = data.result,
    code = data.input?.currency ?? v["currency"] ?? "MXN",
    fields = tool === "financing" ? financeFields : ownershipFields;
  const active = fields.filter(
    (k) =>
      k !== "currency" &&
      k !== "mode" &&
      !(mode === "fuel" && k.startsWith("electric")) &&
      !(mode === "electric" && k.startsWith("fuel")),
  );
  const path = toolPath("/calculadoras", {
    tool,
    ...Object.fromEntries(fields.map((k) => [k, v[k]])),
  });
  return (
    <SiteShell>
      <main id="contenido" className="site-container tool-page" tabIndex={-1}>
        <h1>Calculadoras para decidir con contexto</h1>
        <nav className="tool-links" aria-label="Elegir calculadora">
          <a
            href="/calculadoras?tool=financing"
            aria-current={tool === "financing" ? "page" : undefined}
          >
            Financiamiento
          </a>
          <a
            href="/calculadoras?tool=ownership"
            aria-current={tool === "ownership" ? "page" : undefined}
          >
            Costo de propiedad
          </a>
        </nav>
        <h2>{tool === "financing" ? "Financiamiento a tasa fija" : "Costo total de propiedad"}</h2>
        <p>
          Introduce tus supuestos. No hay tasas de bancos, tarifas de energía ni precios de mercado
          conectados. No es una oferta de crédito ni una previsión de reventa.
        </p>
        <p>
          Sin separadores de miles: usa punto o coma decimal. Completa cada rubro; escribe cero si
          decides excluirlo de la estimación. El enlace incluye los importes y supuestos que
          introduzcas.
        </p>
        <Errors errors={data.errors} />
        <form action="/calculadoras" data-insight="tool_submit" method="get" className="tool-form">
          <input type="hidden" name="tool" value={tool} />
          <label>
            Moneda
            <select
              name="currency"
              defaultValue={v["currency"] ?? "MXN"}
              aria-label="Moneda de cálculo"
            >
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {tool === "ownership" && (
            <label>
              Tipo de consumo
              <select
                name="mode"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                aria-label="Tipo de consumo"
              >
                <option value="fuel">Combustible</option>
                <option value="electric">Eléctrico</option>
                <option value="mixed">Combustible y electricidad</option>
              </select>
            </label>
          )}
          {active.map((key) => (
            <label key={key}>
              {fieldLabels[key]}
              <input
                name={key}
                aria-label={fieldLabels[key]}
                type="text"
                inputMode={["months", "years", "annualKm"].includes(key) ? "numeric" : "decimal"}
                required
                maxLength={40}
                defaultValue={v[key] ?? ""}
              />
            </label>
          ))}
          <button>Calcular escenario</button>
        </form>
        {tool === "financing" ? (
          <section className="tool-assumptions">
            <h2>Supuestos del financiamiento</h2>
            <ul>
              <li>
                Tasa nominal anual fija, dividida entre 12; pagos mensuales vencidos. Plazo de 1–120
                meses.
              </li>
              <li>
                Capital = precio − enganche + comisiones financiadas. Las comisiones iniciales se
                pagan aparte.
              </li>
              <li>
                Intereses redondeados a la unidad menor de la moneda cada mes; última cuota ajustada
                para liquidar el saldo.
              </li>
              <li>
                Sin mora, pagos anticipados, seguros, impuestos ni cargos no declarados. La tasa
                efectiva mostrada solo capitaliza intereses; no es CAT.
              </li>
            </ul>
          </section>
        ) : (
          <section className="tool-assumptions">
            <h2>Supuestos del costo de propiedad</h2>
            <ul>
              <li>
                Horizonte de 1–20 años, kilómetros y costos anuales constantes; sin inflación,
                actualización de tarifas ni descuento financiero.
              </li>
              <li>
                Consumo/100 × kilómetros × tarifa. En uso mixto se suman ambos consumos medios
                introducidos, no ciclos incompatibles.
              </li>
              <li>
                Costo neto = compra − reventa + operación + gastos únicos + intereses/comisiones del
                horizonte.
              </li>
              <li>
                El precio de compra ya contiene el capital: no agregues cuotas completas de préstamo
                como costo financiero.
              </li>
              <li>
                La reventa es una hipótesis del usuario. No implica disponibilidad ni precio
                garantizado.
              </li>
            </ul>
          </section>
        )}
        {!result && !data.errors.length && (
          <p className="module-empty">
            Completa los supuestos para obtener una estimación. No se calculan importes a partir de
            datos desconocidos.
          </p>
        )}
        {result && (
          <section aria-labelledby="calculator-results">
            <h2 id="calculator-results">Resultado del escenario</h2>
            {result.kind === "financing" ? (
              <>
                <dl className="tool-metrics">
                  {[
                    { name: "Capital financiado", value: result.principalMinor },
                    { name: "Cuota mensual regular", value: result.regularPaymentMinor },
                    { name: "Última cuota ajustada", value: result.lastPaymentMinor },
                    { name: "Intereses totales", value: result.totalInterestMinor },
                    { name: "Intereses y comisiones", value: result.creditCostMinor },
                    { name: "Desembolso total de compra", value: result.totalPurchaseOutflowMinor },
                  ].map((m) => (
                    <div key={m.name}>
                      <dt>{m.name}</dt>
                      <dd>{moneyText(m.value, code)}</dd>
                    </div>
                  ))}
                </dl>
                <p>
                  Tasa efectiva anual solo de interés:{" "}
                  {result.effectiveInterestAnnualPct.toFixed(4)} %. No es CAT ni costo completo del
                  crédito.
                </p>
                <details>
                  <summary>Ver tabla de amortización</summary>
                  <div
                    className="tool-table-wrap"
                    role="region"
                    aria-label="Amortización mensual"
                    tabIndex={0}
                  >
                    <table className="tool-table">
                      <caption>Pagos mensuales redondeados y saldo</caption>
                      <thead>
                        <tr>
                          {["Mes", "Pago", "Interés", "Capital", "Saldo"].map((x) => (
                            <th key={x} scope="col">
                              {x}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {result.schedule.map((r) => (
                          <tr key={r.month}>
                            <th scope="row">{r.month}</th>
                            {[
                              r.paymentMinor,
                              r.interestMinor,
                              r.principalMinor,
                              r.balanceMinor,
                            ].map((n, i) => (
                              <td key={i}>{moneyText(n, code)}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            ) : (
              <>
                <dl className="tool-metrics">
                  {[
                    { name: "Cambio de valor: compra − reventa", value: result.valueChangeMinor },
                    { name: "Combustible anual", value: result.annualFuelMinor },
                    { name: "Electricidad anual", value: result.annualElectricMinor },
                    { name: "Operación anual total", value: result.annualRunningMinor },
                    { name: "Desembolso antes de reventa", value: result.cashOutflowMinor },
                    { name: "Costo neto del horizonte", value: result.netCostMinor },
                    { name: "Costo neto mensual equivalente", value: result.monthlyNetMinor },
                  ].map((m) => (
                    <div key={m.name}>
                      <dt>{m.name}</dt>
                      <dd>{moneyText(m.value, code)}</dd>
                    </div>
                  ))}
                </dl>
                <p>Distancia total: {result.totalKm.toLocaleString("es-MX")} km.</p>
                <p>
                  Costo neto por kilómetro:{" "}
                  <strong>
                    {result.costPerKmMinor === null
                      ? "No calculable sin kilómetros"
                      : `${moneyText(result.costPerKmMinor, code)}/km`}
                  </strong>
                  .
                </p>
                {result.netCostMinor < 0 && (
                  <p>
                    El resultado negativo proviene de la reventa que has supuesto; no es una
                    previsión de ganancia.
                  </p>
                )}
                <details>
                  <summary>Ver costos anuales de operación</summary>
                  <div
                    className="tool-table-wrap"
                    role="region"
                    aria-label="Operación anual"
                    tabIndex={0}
                  >
                    <table className="tool-table">
                      <caption>Costos constantes; compra y reventa se contabilizan aparte</caption>
                      <thead>
                        <tr>
                          <th scope="col">Año</th>
                          <th scope="col">Operación anual</th>
                          <th scope="col">Acumulado de operación</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.annuals.map((r) => (
                          <tr key={r.year}>
                            <th scope="row">{r.year}</th>
                            <td>{moneyText(r.runningMinor, code)}</td>
                            <td>{moneyText(r.cumulativeRunningMinor, code)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
            <Share path={path} />
          </section>
        )}
      </main>
    </SiteShell>
  );
}
