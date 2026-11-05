import { useEffect, useState } from "react";
import { favoritesSchema, type Favorite } from "@/features/community/model";
const key = "zona-favorites-v1",
  event = "zona-favorites-change";
interface Local {
  enabled: boolean;
  items: Favorite[];
  error: string;
}
function read(): Local {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { enabled: false, items: [], error: "" };
    const data = JSON.parse(raw);
    if (data.consent !== true) throw new Error();
    return { enabled: true, items: favoritesSchema.parse(data.items), error: "" };
  } catch {
    return {
      enabled: false,
      items: [],
      error: "No se pudieron leer favoritos locales. Puedes borrar los datos e intentar de nuevo.",
    };
  }
}
function useFavorites() {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<Local>({ enabled: false, items: [], error: "" });
  useEffect(() => {
    const sync = () => setState(read());
    sync();
    setReady(true);
    window.addEventListener(event, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(event, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const save = (items: Favorite[], enabled = true) => {
    try {
      if (enabled)
        localStorage.setItem(
          key,
          JSON.stringify({ consent: true, items: favoritesSchema.parse(items) }),
        );
      else localStorage.removeItem(key);
      window.dispatchEvent(new Event(event));
    } catch {
      setState((s) => ({
        ...s,
        error:
          "El navegador no permite guardar favoritos o se alcanzó el máximo de 30. No se confirmó el guardado.",
      }));
    }
  };
  return { ...state, save, ready };
}
export function FavoriteButton({ kind, id }: { kind: Favorite["kind"]; id: string }) {
  const f = useFavorites(),
    exists = f.items.some((i) => i.kind === kind && i.id === id);
  return (
    <div className="favorite-control">
      <p>
        Favoritos voluntarios en este navegador: solo se guardan identificadores, sin
        sincronización.
      </p>
      <button
        type="button"
        aria-pressed={exists}
        data-insight="favorite_change"
        disabled={!f.ready}
        onClick={() =>
          f.save(
            exists
              ? f.items.filter((i) => i.kind !== kind || i.id !== id)
              : [...f.items, { kind, id }],
          )
        }
      >
        {exists
          ? "Quitar de favoritos"
          : f.enabled
            ? "Guardar en favoritos"
            : "Activar favoritos locales y guardar"}
      </button>
      {f.error && <p role="alert">{f.error}</p>}
    </div>
  );
}
export function LocalFavorites({
  onResolve,
  onClear,
}: {
  onResolve: (items: Favorite[]) => void;
  onClear: () => void;
}) {
  const f = useFavorites();
  return (
    <section>
      <h2>Favoritos en este dispositivo</h2>
      <p>
        Activarlos permite guardar hasta 30 identificadores en el almacenamiento de este navegador.
        No se guardan títulos ni historial de lectura. Puedes retirarlos y borrar este
        almacenamiento en cualquier momento. No se sincronizan entre dispositivos.
      </p>
      {f.error && <p role="alert">{f.error}</p>}
      {!f.enabled ? (
        <button type="button" disabled={!f.ready} onClick={() => f.save([])}>
          Activar favoritos locales
        </button>
      ) : (
        <>
          <p>
            {f.items.length
              ? `${f.items.length} favoritos guardados.`
              : "Aún no hay favoritos. Puedes guardar artículos y fichas desde sus páginas."}
          </p>
          <button
            type="button"
            onClick={() => {
              f.save([], false);
              onClear();
            }}
          >
            Borrar favoritos y retirar permiso local
          </button>
          {f.items.length > 0 && (
            <button type="button" onClick={() => onResolve(f.items)}>
              Consultar favoritos guardados
            </button>
          )}
        </>
      )}
    </section>
  );
}
