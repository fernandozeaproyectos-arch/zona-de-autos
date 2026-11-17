import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Plus, Play, Pause, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "./layout";
import { getPanel, changeSource } from "./functions";
export function Editorial() {
  const session = useSession();
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const change = useServerFn(changeSource);
  const panel = useQuery({
    queryKey: ["panel", session?.user.id],
    queryFn: () => getPanel(),
    enabled: !!session,
    retry: false,
  });
  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const result = await fn();
      if (result && typeof result === "object" && "total_new" in result)
        setMessage(`${result.total_new} noticias nuevas.`);
      else setMessage("Cambios guardados.");
      await queryClient.invalidateQueries({ queryKey: ["panel"] });
      await queryClient.invalidateQueries({ queryKey: ["news"] });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page">
      <div className="pagehead">
        <p className="kicker-sm">Zona de control</p>
        <h1>Panel editorial</h1>
      </div>
      {!session ? (
        <SignIn />
      ) : panel.isPending ? (
        <p>Cargando…</p>
      ) : panel.error ? (
        <p role="alert">{panel.error.message}</p>
      ) : (
        panel.data && (
          <>
            <section className="panel-sec">
              <h2>Fuentes de noticias</h2>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Fuente</th>
                      <th>URL</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {panel.data.sources.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <strong>{s.name}</strong>
                        </td>
                        <td>
                          <a href={s.url} target="_blank" rel="noopener noreferrer">
                            {s.url}
                          </a>
                        </td>
                        <td>{s.active ? "Activa" : "Pausada"}</td>
                        <td>
                          <div className="table-actions">
                            <Button
                              variant="outline"
                              size="icon"
                              disabled={busy}
                              aria-label={`${s.active ? "Pausar" : "Activar"} ${s.name}`}
                              title={s.active ? "Pausar" : "Activar"}
                              onClick={() =>
                                act(() =>
                                  change({
                                    data: { action: "toggle", id: s.id, active: s.active ? 0 : 1 },
                                  }),
                                )
                              }
                            >
                              {s.active ? <Pause /> : <Play />}
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              disabled={busy}
                              aria-label={`Eliminar ${s.name}`}
                              title="Eliminar"
                              onClick={() => {
                                if (confirm(`¿Eliminar ${s.name}?`))
                                  act(() => change({ data: { action: "delete", id: s.id } }));
                              }}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <form
                className="source-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const data = new FormData(form);
                  act(() =>
                    change({
                      data: {
                        action: "add",
                        name: String(data.get("name")),
                        url: String(data.get("url")),
                      },
                    }),
                  ).then(() => form.reset());
                }}
              >
                <input
                  aria-label="Nombre de la fuente"
                  name="name"
                  placeholder="Nombre de la fuente"
                  required
                  maxLength={120}
                />
                <input
                  aria-label="URL de la fuente"
                  name="url"
                  type="url"
                  placeholder="https://sitio-de-noticias.com"
                  required
                />
                <Button disabled={busy}>
                  <Plus />
                  Añadir
                </Button>
              </form>
            </section>
            <section className="panel-sec">
              <h2>Publicación editorial</h2>
              <p>
                El motor RSS está preparado para publicar de 08:00 a 20:00 (hora de Colombia), cada
                30 minutos, priorizando México y Latinoamérica. Su activación depende de la
                configuración del servidor y del cron; este panel no confirma que esté activo.
              </p>
            </section>
            <section className="panel-sec">
              <h2>Últimas inserciones</h2>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Título</th>
                      <th>Estado</th>
                      <th>Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {panel.data.last.map((a) => (
                      <tr key={a.id}>
                        <td>{a.title_es}</td>
                        <td>{a.status}</td>
                        <td>{new Date(a.fetched_at * 1000).toLocaleDateString("es-CO")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="panel-sec">
              <h2>Errores registrados</h2>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Ámbito</th>
                      <th>Fuente</th>
                      <th>Detalle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {panel.data.errors.map((e) => (
                      <tr key={e.id}>
                        <td>{e.scope}</td>
                        <td>
                          {panel.data?.sources.find((s) => s.id === e.source_id)?.name || "—"}
                        </td>
                        <td>{e.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )
      )}
      {message && (
        <p role="status" className="panel-message">
          {message}
        </p>
      )}
    </div>
  );
}
export function SignIn() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="signin"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const form = new FormData(e.currentTarget);
        const { error } = await supabase.auth.signInWithOtp({
          email: String(form.get("email")),
          options: { emailRedirectTo: `${window.location.origin}/auth` },
        });
        setMessage(
          error
            ? "No se pudo enviar el enlace. Intenta de nuevo."
            : "Revisa tu correo y abre el enlace para entrar.",
        );
        setBusy(false);
      }}
    >
      <h2>Acceso editorial</h2>
      <label htmlFor="editor-email">Correo</label>
      <input id="editor-email" type="email" name="email" placeholder="tu correo" required />
      <Button disabled={busy}>{busy ? "Enviando…" : "Recibir enlace de acceso"}</Button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
