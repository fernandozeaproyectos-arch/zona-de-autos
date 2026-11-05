import { useEffect, useState } from "react";
import { cmsApi } from "./cms-api";
import type { Actor } from "@/features/cms/model";
import type { communityBoard } from "@/features/community/service.server";
type Board = Awaited<ReturnType<typeof communityBoard>>;
export function CommunityManager({ actor }: { actor: Actor }) {
  const [board, setBoard] = useState<Board | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [reason, setReason] = useState("");
  const load = async () => setBoard(await cmsApi<Board>("/community"));
  useEffect(() => {
    void cmsApi<Board>("/community")
      .then(setBoard)
      .catch((e) => setError(e.message));
  }, []);
  const run = async (work: () => Promise<unknown>) => {
    setError("");
    setNotice("");
    try {
      await work();
      await load();
      setNotice("Operación guardada con auditoría.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    }
  };
  return (
    <section>
      <h2>Zona IA y comunidad</h2>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {board && (
        <>
          <p>
            {board.usage} solicitudes contabilizadas hoy (UTC). Costo de modelos: 0; no hay
            proveedor generativo ni newsletter configurado.
          </p>
          <label>
            Motivo de cambio (mínimo 10 caracteres)
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={10}
              maxLength={500}
            />
          </label>
          {["superadministrador", "administrador"].includes(actor.role) && (
            <form
              key={board.control.lock_version}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(() =>
                  cmsApi("/community", {
                    version: board.control.lock_version,
                    paused: f.get("paused") === "on",
                    dailyLimit: Number(f.get("daily")),
                    advisorPerMinute: Number(f.get("minute")),
                    reason,
                  }),
                );
              }}
            >
              <h3>Límites de interacción</h3>
              <label>
                <input type="checkbox" name="paused" defaultChecked={board.control.paused} />
                Pausar interacción
              </label>
              <label>
                Límite global diario de solicitudes
                <input
                  type="number"
                  name="daily"
                  min={10}
                  max={10000}
                  defaultValue={board.control.daily_limit}
                  required
                />
              </label>
              <label>
                Consultas de asesor por sesión/minuto
                <input
                  type="number"
                  name="minute"
                  min={1}
                  max={20}
                  defaultValue={board.control.advisor_per_minute}
                  required
                />
              </label>
              <button>Guardar límites</button>
              <p>
                La pausa global de Operación también bloquea interacciones. No se guardan preguntas,
                IP o correos en estas métricas.
              </p>
            </form>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                f = new FormData(form);
              void run(async () => {
                await cmsApi("/community/polls", {
                  question: String(f.get("question")),
                  choices: String(f.get("choices"))
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean),
                  startsAt: new Date(String(f.get("starts"))).toISOString(),
                  endsAt: new Date(String(f.get("ends"))).toISOString(),
                });
                form.reset();
              });
            }}
          >
            <h3>Crear encuesta en borrador</h3>
            <p>
              La definición queda inmutable. Para corregir pregunta/opciones/fechas, cierra y crea
              otra. Las fechas usan la zona horaria de tu navegador. No se precargan preguntas o
              resultados.
            </p>
            <label>
              Pregunta
              <input name="question" minLength={5} maxLength={240} required />
            </label>
            <label>
              Opciones, una por línea (2–6)
              <textarea name="choices" required />
            </label>
            <label>
              Inicio
              <input name="starts" type="datetime-local" required />
            </label>
            <label>
              Cierre
              <input name="ends" type="datetime-local" required />
            </label>
            <button>Crear borrador de encuesta</button>
          </form>
          <h3>Encuestas registradas</h3>
          {!board.polls.length ? (
            <p>No hay encuestas registradas.</p>
          ) : (
            <ul>
              {board.polls.map((p) => (
                <li key={p.id}>
                  <strong>{p.question}</strong>
                  <p>
                    {p.state} · {p.total} votos actuales
                  </p>
                  {p.state === "draft" && (
                    <button
                      type="button"
                      onClick={() =>
                        void run(() =>
                          cmsApi(`/community/polls/${p.id}`, { state: "active", reason }),
                        )
                      }
                    >
                      Activar encuesta
                    </button>
                  )}
                  {p.state !== "closed" && (
                    <button
                      type="button"
                      onClick={() =>
                        void run(() =>
                          cmsApi(`/community/polls/${p.id}`, { state: "closed", reason }),
                        )
                      }
                    >
                      Cerrar encuesta
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
