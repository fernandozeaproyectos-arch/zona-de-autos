import { useEffect, useState, type FormEvent } from "react";
import type { HomepageModule } from "@/features/magazine/model";
import { cmsApi } from "./cms-api";
interface Choice {
  id: string;
  title: string;
  has_video: boolean;
}
interface Settings {
  modules: HomepageModule[];
  articles: Choice[];
}
function ModuleForm({
  module,
  choices,
  onSaved,
}: {
  module: HomepageModule;
  choices: Choice[];
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(module.title);
  const [description, setDescription] = useState(module.description);
  const [enabled, setEnabled] = useState(module.enabled);
  const [position, setPosition] = useState(module.position);
  const [mode, setMode] = useState(module.mode);
  const [ids, setIds] = useState(module.articleIds);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const limit = module.id === "hero" ? 1 : 8;
  const eligible = choices.filter((choice) => module.id !== "videos" || choice.has_video);
  const move = (index: number, offset: number) => {
    const next = [...ids];
    [next[index], next[index + offset]] = [next[index + offset]!, next[index]!];
    setIds(next);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await cmsApi(`/homepage/${module.id}`, {
        title,
        description,
        enabled,
        position,
        mode,
        articleIds: ids,
        version: module.lock_version,
      });
      await onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo guardar el módulo.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="cms-panel" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>{module.title}</legend>
        {message && (
          <p role="alert" className="cms-error">
            {message}
          </p>
        )}
        <label className="cms-check">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          Mostrar módulo
        </label>
        <label>
          Título del módulo
          <input
            value={title}
            maxLength={90}
            required
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Descripción
          <textarea
            value={description}
            maxLength={240}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <div className="cms-grid">
          <label>
            Orden (menor primero)
            <input
              type="number"
              min={module.id === "hero" ? 0 : 1}
              max={100}
              disabled={module.id === "hero"}
              value={position}
              onChange={(event) => setPosition(Number(event.target.value))}
            />
          </label>
          {!["selection", "ia"].includes(module.id) && (
            <label>
              Selección de artículos
              <select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}>
                <option value="automatic">Automática por fecha y sección</option>
                <option value="manual">Manual</option>
              </select>
            </label>
          )}
        </div>
        {module.id === "hero" && (
          <p className="cms-help">
            El hero siempre abre la portada. Sin artículo, se muestra la presentación de la revista.
          </p>
        )}
        {module.id === "ia" ? (
          <p>
            Esta llamada lleva a una página informativa. No activa un modelo ni una integración IA.
          </p>
        ) : mode === "manual" ? (
          <fieldset>
            <legend>
              Artículos seleccionados ({ids.length}/{limit})
            </legend>
            <p className="cms-help">
              Solo se muestran revisiones publicadas que mantengan sus fuentes verificadas.
            </p>
            <ol>
              {ids.map((id, index) => (
                <li key={id}>
                  {choices.find((choice) => choice.id === id)?.title ??
                    "Artículo retirado o no disponible"}{" "}
                  <button
                    type="button"
                    disabled={index === 0}
                    aria-label={`Subir selección ${index + 1}`}
                    onClick={() => move(index, -1)}
                  >
                    ↑
                  </button>{" "}
                  <button
                    type="button"
                    disabled={index === ids.length - 1}
                    aria-label={`Bajar selección ${index + 1}`}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </button>{" "}
                  <button type="button" onClick={() => setIds(ids.filter((value) => value !== id))}>
                    Quitar selección {index + 1}
                  </button>
                </li>
              ))}
            </ol>
            {!eligible.length && <p>No hay artículos publicados disponibles para este módulo.</p>}
            {eligible.map((choice) => (
              <label className="cms-check" key={choice.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(choice.id)}
                  disabled={!ids.includes(choice.id) && ids.length >= limit}
                  onChange={(event) =>
                    setIds(
                      event.target.checked
                        ? [...ids, choice.id]
                        : ids.filter((value) => value !== choice.id),
                    )
                  }
                />
                {choice.title}
              </label>
            ))}
          </fieldset>
        ) : (
          <p className="cms-help">
            Se muestran las últimas seis publicaciones de la sección correspondiente. No se calculan
            tendencias ni contadores de popularidad.
          </p>
        )}
        <button type="submit">{busy ? "Guardando…" : "Guardar módulo"}</button>
      </fieldset>
    </form>
  );
}
export function HomepageManager() {
  const [data, setData] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = async () => setData(await cmsApi<Settings>("/homepage"));
  useEffect(() => {
    void load().catch((error) =>
      setError(error instanceof Error ? error.message : "No se pudo cargar la portada."),
    );
  }, []);
  const saved = async () => {
    await load();
    setNotice("Configuración de portada guardada.");
  };
  return (
    <section>
      <h2>Administrar portada</h2>
      <p>
        Controla módulos, títulos, orden, visibilidad y selección editorial. Guardar no publica
        borradores ni despliega la web.
      </p>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="cms-notice">
          {notice}
        </p>
      )}
      {!data && !error && <p role="status">Cargando configuración…</p>}
      {data?.modules.map((module) => (
        <ModuleForm
          key={`${module.id}-${module.lock_version}`}
          module={module}
          choices={data.articles}
          onSaved={saved}
        />
      ))}
    </section>
  );
}
