import { useMemo, useState } from "react";
import { ArrowUpRight, Calculator, Compass, Scale } from "lucide-react";
import { finance, moneyText } from "@/features/tools/calculations";
import { toolPath } from "@/features/tools/model";
const intentions = [
  { id: "explore", label: "Descubrir", icon: Compass },
  { id: "compare", label: "Comparar", icon: Scale },
  { id: "calculate", label: "Calcular", icon: Calculator },
] as const;
export function JourneyPlanner() {
  const [intent, setIntent] = useState<(typeof intentions)[number]["id"]>("explore");
  const [amount, setAmount] = useState(300000);
  const [rate, setRate] = useState(12);
  const [months, setMonths] = useState(48);
  const [edited, setEdited] = useState(false);
  const result = useMemo(
    () =>
      edited
        ? finance({
            currency: "MXN",
            priceMinor: amount * 100,
            downMinor: 0,
            annualRatePct: rate,
            months,
            financedFeeMinor: 0,
            upfrontFeeMinor: 0,
          })
        : null,
    [amount, rate, months, edited],
  );
  const scenario = toolPath("/calculadoras", {
    tool: "financing",
    currency: "MXN",
    price: amount,
    down: 0,
    annualRate: rate,
    months,
    financedFee: 0,
    upfrontFee: 0,
  });
  return (
    <section
      id="tu-camino"
      className="journey-section site-container"
      aria-labelledby="journey-title"
    >
      <div className="journey-intro">
        <span className="eyebrow">
          <span className="red-rule" /> TU SIGUIENTE MOVIMIENTO
        </span>
        <h2 id="journey-title">
          La emoción te mueve.
          <br />
          <em>El criterio te guía.</em>
        </h2>
        <p>Hay muchas formas de vivir el automóvil. Empieza por lo que importa para ti.</p>
        <a className="module-more" href="/articulos">
          Entrar a la revista <ArrowUpRight size={18} aria-hidden="true" />
        </a>
      </div>
      <div className="journey-workbench">
        <fieldset className="journey-intentions">
          <legend className="visually-hidden">Elige una herramienta</legend>
          {intentions.map(({ id, label, icon: Icon }) => (
            <label key={id} data-active={intent === id}>
              <input
                className="visually-hidden"
                type="radio"
                name="journey-intent"
                value={id}
                checked={intent === id}
                onChange={() => setIntent(id)}
              />
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        {intent === "explore" && (
          <div className="journey-panel">
            <span className="journey-panel-index">01 / DESCUBRE</span>
            <h3>
              El auto que te interesa.
              <br />
              La información que necesitas.
            </h3>
            <p>Busca una marca o modelo entre las fichas y publicaciones disponibles.</p>
            <form action="/buscar" method="get">
              <label className="visually-hidden" htmlFor="journey-query">
                Marca o modelo que quieres explorar
              </label>
              <input
                id="journey-query"
                type="text"
                name="q"
                minLength={2}
                maxLength={80}
                required
                placeholder="Escribe una marca o un modelo"
              />
              <button type="submit" aria-label="Explorar resultados">
                <ArrowUpRight size={22} aria-hidden="true" />
              </button>
            </form>
            <a className="journey-text-link" href="/vehiculos">
              O explora todas las marcas y modelos <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <span className="journey-footnote">
              Datos disponibles con fuente, vigencia y contexto. Sin precios inventados.
            </span>
          </div>
        )}
        {intent === "compare" && (
          <div className="journey-panel">
            <span className="journey-panel-index">02 / COMPARA</span>
            <h3>
              Dos caminos.
              <br />
              Una mirada más clara.
            </h3>
            <p>
              Compara de dos a tres versiones. Revisa sus diferencias, unidades y fuentes para
              decidir con contexto.
            </p>
            <div className="comparison-outline" aria-hidden="true">
              <span>A</span>
              <span>vs.</span>
              <span>B</span>
              <span>+ C</span>
            </div>
            <a className="primary-link" href="/comparador">
              Abrir el comparador <ArrowUpRight size={18} aria-hidden="true" />
            </a>
            <span className="journey-footnote">
              El comparador usa el catálogo publicado y distingue los datos no disponibles.
            </span>
          </div>
        )}
        {intent === "calculate" && (
          <div className="journey-panel">
            <span className="journey-panel-index">03 / HAZ NÚMEROS</span>
            <h3>
              Una decisión también
              <br />
              se puede calcular.
            </h3>
            <p className="scenario-label">
              Escenario editable en MXN. Los valores son supuestos, no precios de un vehículo ni una
              oferta de crédito.
            </p>
            <label className="journey-range-label" htmlFor="preview-amount">
              Monto a financiar <strong>{moneyText(amount * 100, "MXN")}</strong>
            </label>
            <input
              id="preview-amount"
              type="range"
              min={50000}
              max={1000000}
              step={5000}
              value={amount}
              aria-valuetext={moneyText(amount * 100, "MXN")}
              onChange={(e) => {
                setAmount(Number(e.target.value));
                setEdited(true);
              }}
            />
            <div className="journey-finance-fields">
              <div>
                <label htmlFor="preview-rate">Tasa nominal anual (supuesto): {rate}%</label>
                <input
                  id="preview-rate"
                  type="range"
                  min={0}
                  max={30}
                  step={0.5}
                  value={rate}
                  onChange={(e) => {
                    setRate(Number(e.target.value));
                    setEdited(true);
                  }}
                />
              </div>
              <div>
                <label htmlFor="preview-months">Plazo</label>
                <select
                  id="preview-months"
                  value={months}
                  onChange={(e) => {
                    setMonths(Number(e.target.value));
                    setEdited(true);
                  }}
                >
                  {[12, 24, 36, 48, 60].map((n) => (
                    <option key={n} value={n}>
                      {n} meses
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <output className="journey-payment" aria-live="polite">
              <span>Cuota mensual estimada</span>
              <strong>
                {result
                  ? moneyText(result.regularPaymentMinor, "MXN")
                  : "Ajusta un valor para calcular"}
                {result && <small> / mes</small>}
              </strong>
            </output>
            <a className="journey-text-link" href={result ? scenario : "/calculadoras"}>
              Ver el cálculo completo y sus supuestos <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <span className="journey-footnote">
              Enganche y comisiones: cero en este escenario. No incluye seguros. La última cuota
              puede variar por redondeo.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
