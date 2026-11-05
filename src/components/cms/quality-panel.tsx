import { useCallback, useEffect, useState } from "react";
import { cmsApi } from "./cms-api";
import { isReviewer, type Actor, type ArticleDetail } from "../../features/cms/model";
import type { qualityOverview } from "../../features/quality/service.server";
type Overview = Awaited<ReturnType<typeof qualityOverview>>;
const checklist = {
  names: "Nombres, marcas y atribuciones",
  dates: "Fechas y zona horaria",
  figures: "Cifras y unidades",
  coherence: "Coherencia y contexto",
  sources: "Fuentes y sustento",
  mediaRights: "Derechos de imágenes y otros medios",
  originality: "Originalidad, citas y similitud",
  seo: "SEO y accesibilidad",
};
export function QualityPanel({
  article,
  actor,
  disabled,
  onChanged,
}: {
  article: ArticleDetail;
  actor: Actor;
  disabled: boolean;
  onChanged: () => Promise<void>;
}) {
  const [data, setData] = useState<Overview | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [reason, setReason] = useState(""),
    [ack, setAck] = useState<string[]>([]),
    [highRisk, setHighRisk] = useState(false),
    [checks, setChecks] = useState(
      Object.fromEntries(Object.keys(checklist).map((k) => [k, false])),
    ),
    [eventId, setEventId] = useState(""),
    [index, setIndex] = useState(0),
    [sectionText, setSectionText] = useState(""),
    [sectionReason, setSectionReason] = useState("");
  const load = useCallback(async () => {
    const value = await cmsApi<Overview>(`/articles/${article.id}/quality`);
    setData(value);
    setEventId(value.eventId ?? "");
  }, [article.id]);
  useEffect(() => {
    void load().catch((e) =>
      setError(e instanceof Error ? e.message : "No se pudo cargar calidad."),
    );
  }, [load]);
  const act = async (fn: () => Promise<unknown>, message: string, reload = false) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      if (reload) await onChanged();
      await load();
      setNotice(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operación fallida.");
    } finally {
      setBusy(false);
    }
  };
  const findings = data?.computed.findings ?? [],
    errors = findings.filter((f) => f.severity === "error"),
    alerts = findings.filter((f) => f.severity === "alert");
  const review = (decision: "approve" | "reject") =>
    act(
      () =>
        cmsApi(`/articles/${article.id}/quality/review`, {
          version: article.lock_version,
          runId: data!.run!.id,
          decision,
          reason,
          acknowledgedAlerts: ack,
          highRiskApproved: highRisk,
          checklist: checks,
        }),
      decision === "approve"
        ? "Aprobación humana de calidad registrada; aún requiere aprobación editorial y publicación explícita."
        : "Artículo rechazado para corrección; historial conservado.",
      decision === "reject",
    );
  const block = article.revision.document.blocks[index];
  const textBlock =
    block && ["paragraph", "heading", "step", "quote"].includes(block.type) && "text" in block;
  return (
    <section className="cms-panel rss-normalization">
      <h3>Control de calidad y aprobación humana</h3>
      <p>
        Los errores confirmados del control bloquean. Las alertas son indicios para revisión, no
        acusaciones de plagio. Todos los artículos requieren aprobación humana.
      </p>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <button
        disabled={disabled || busy}
        onClick={() =>
          void act(
            () => cmsApi(`/articles/${article.id}/quality/run`, { version: article.lock_version }),
            "Control guardado para la revisión actual.",
            true,
          )
        }
      >
        Ejecutar control de calidad
      </button>
      {disabled && <p>Guarda los cambios antes de evaluar o corregir.</p>}
      {data && (
        <>
          <p>
            Puntuación de controles locales: <strong>{data.computed.score}/100</strong> · Política{" "}
            {data.policyId}.{" "}
            {data.current && data.reviews[0]?.decision === "approve"
              ? "Revisión humana registrada para este informe."
              : data.computed.requiresVerification
                ? "Requiere verificación por umbral o errores."
                : "Pendiente de revisión humana."}
          </p>
          <p>
            {data.run && data.current
              ? "Informe vigente."
              : "Informe ausente o desactualizado: ejecutar control."}{" "}
            No se consultó un servicio externo de plagio.
          </p>
          {data.reviews[0] && (
            <p>
              Última decisión de calidad:{" "}
              {data.reviews[0].decision === "approve" ? "Aprobada" : "Rechazada"} ·{" "}
              {data.reviews[0].actor_name} · {data.reviews[0].reason}
            </p>
          )}
          <ul>
            {Object.entries(data.computed.components).map(([area, value]) => (
              <li key={area}>
                {
                  (
                    {
                      facts: "Datos factuales",
                      coherence: "Coherencia",
                      originality: "Originalidad local",
                      rights: "Derechos y fuentes",
                      seo: "SEO",
                    } as Record<string, string>
                  )[area]
                }
                : {value}/100
              </li>
            ))}
          </ul>
          <h4>Errores confirmados ({errors.length})</h4>
          <ul>
            {errors.map((f) => (
              <li key={f.id}>
                <strong>{f.message}</strong>
                <p>{f.basis}</p>
              </li>
            ))}
          </ul>
          <h4>Alertas para revisión ({alerts.length})</h4>
          <ul className="quality-alerts">
            {alerts.map((f) => (
              <li key={f.id}>
                <p>{f.message}</p>
                <p>{f.basis}</p>
                {isReviewer(actor.role) && (
                  <label className="cms-check">
                    <input
                      type="checkbox"
                      disabled={disabled || busy}
                      checked={ack.includes(f.id)}
                      onChange={(e) =>
                        setAck(e.target.checked ? [...ack, f.id] : ack.filter((x) => x !== f.id))
                      }
                    />
                    He revisado esta alerta: {f.code}
                  </label>
                )}
              </li>
            ))}
          </ul>
          {!!data.computed.risks.length && (
            <p>
              Alto riesgo: {data.computed.risks.join(", ")}. Nunca se aprueba sin consentimiento
              humano explícito.
            </p>
          )}
          <p>
            Cobertura: {data.computed.coverage.articlesScanned}/
            {data.computed.coverage.articlesEligible} revisiones locales y{" "}
            {data.computed.coverage.rssSnippetsScanned}/{data.computed.coverage.rssSnippetsEligible}{" "}
            fragmentos RSS permitidos. La puntuación no certifica verdad, derechos u originalidad.
          </p>
          {isReviewer(actor.role) && (
            <fieldset disabled={disabled || busy}>
              <legend>Revisión independiente de calidad</legend>
              {Object.entries(checklist).map(([key, label]) => (
                <label className="cms-check" key={key}>
                  <input
                    type="checkbox"
                    checked={checks[key] ?? false}
                    onChange={(e) => setChecks({ ...checks, [key]: e.target.checked })}
                  />
                  He comprobado: {label}
                </label>
              ))}
              {!!data.computed.risks.length && (
                <label className="cms-check">
                  <input
                    type="checkbox"
                    checked={highRisk}
                    onChange={(e) => setHighRisk(e.target.checked)}
                  />
                  Apruebo explícitamente el contenido de alto riesgo después de revisar su sustento
                </label>
              )}
              <label>
                Motivo de calidad y tratamiento de alertas
                <textarea
                  aria-label="Motivo de calidad y tratamiento de alertas"
                  minLength={10}
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <button
                disabled={
                  !data.run || !data.current || errors.length > 0 || reason.trim().length < 10
                }
                onClick={() => void review("approve")}
              >
                Aprobar control de calidad
              </button>
              <button
                disabled={!data.run || !data.current || reason.trim().length < 10}
                onClick={() => void review("reject")}
              >
                Rechazar para corrección
              </button>
              <details>
                <summary>Vincular ficha factual</summary>
                <p>La ficha vinculada que se abstiene bloquea este artículo.</p>
                <label>
                  ID de acontecimiento
                  <input value={eventId} onChange={(e) => setEventId(e.target.value)} />
                </label>
                <button
                  disabled={reason.trim().length < 10}
                  onClick={() =>
                    void act(
                      () =>
                        cmsApi(`/articles/${article.id}/quality/context`, {
                          version: article.lock_version,
                          eventId: eventId || null,
                          reason,
                        }),
                      "Contexto factual actualizado; revisar calidad.",
                      true,
                    )
                  }
                >
                  Guardar vínculo factual
                </button>
              </details>
              <details>
                <summary>Corregir o solicitar regeneración de sección</summary>
                <label>
                  Sección
                  <select
                    aria-label="Sección de calidad"
                    value={index}
                    onChange={(e) => {
                      setIndex(Number(e.target.value));
                      const b = article.revision.document.blocks[Number(e.target.value)];
                      setSectionText(b && "text" in b ? b.text : "");
                    }}
                  >
                    {article.revision.document.blocks.map((b, i) => (
                      <option key={i} value={i}>
                        {i + 1} · {b.type}
                      </option>
                    ))}
                  </select>
                </label>
                {textBlock ? (
                  <label>
                    Texto de sección corregida
                    <textarea
                      aria-label="Texto de sección corregida"
                      maxLength={10000}
                      value={sectionText}
                      onChange={(e) => setSectionText(e.target.value)}
                    />
                  </label>
                ) : (
                  <p>
                    Para este tipo de bloque usa el editor estructurado; también conserva versiones.
                  </p>
                )}
                <label>
                  Motivo o instrucciones de sección
                  <textarea
                    aria-label="Motivo o instrucciones de sección"
                    maxLength={1000}
                    minLength={5}
                    value={sectionReason}
                    onChange={(e) => setSectionReason(e.target.value)}
                  />
                </label>
                <button
                  disabled={!textBlock || !sectionText.trim() || sectionReason.trim().length < 5}
                  onClick={() =>
                    void act(
                      () =>
                        cmsApi(`/articles/${article.id}/quality/section`, {
                          version: article.lock_version,
                          index,
                          block: { ...block, text: sectionText },
                          reason: sectionReason,
                        }),
                      "Sección corregida mediante nueva revisión; requiere nueva aprobación.",
                      true,
                    )
                  }
                >
                  Guardar corrección de sección
                </button>
                <button
                  disabled={!block || sectionReason.trim().length < 5}
                  onClick={() =>
                    void act(
                      () =>
                        cmsApi(`/articles/${article.id}/quality/regenerate`, {
                          version: article.lock_version,
                          index,
                          instructions: sectionReason,
                        }),
                      "Regeneración bloqueada: proveedor IA no configurado; la sección permanece intacta.",
                    )
                  }
                >
                  Solicitar regeneración de sección
                </button>
              </details>
            </fieldset>
          )}
          <details>
            <summary>Historial de calidad, revisiones y solicitudes</summary>
            <ul>
              {data.reviews.map((r) => (
                <li key={r.id}>
                  {r.actor_name}: {r.decision} · {r.reason} ·{" "}
                  {r.high_risk_approved ? "Alto riesgo explícito" : "Sin aprobación de alto riesgo"}
                </li>
              ))}
            </ul>
            <ul>
              {data.history.map((r) => (
                <li key={r.id}>
                  Informe {r.id} · revisión {r.revision_id} · {r.result.score}/100 · política{" "}
                  {r.policy_id}
                </li>
              ))}
            </ul>
            <ul>
              {data.requests.map((r) => (
                <li key={r.id}>
                  Sección {r.section_index + 1}: {r.state} · {r.reason} · revisión {r.revision_id}
                </li>
              ))}
            </ul>
            <p>Últimos 50 registros visibles; historial conservado.</p>
          </details>
        </>
      )}
    </section>
  );
}
