import { useEffect, useRef } from "react";
import { ArrowUpRight, Search, X } from "lucide-react";
export function CommandSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('input,textarea,select,[contenteditable="true"]')
      )
        return;
      if (
        (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) ||
        (event.key === "/" && !event.altKey && !event.ctrlKey && !event.metaKey)
      ) {
        if (dialog.current?.showModal && !dialog.current.open) {
          event.preventDefault();
          dialog.current.showModal();
        }
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  return (
    <>
      <a
        ref={trigger}
        className="search-shortcut"
        href="/buscar"
        aria-label="Buscar"
        aria-haspopup="dialog"
        aria-controls="command-search"
        onClick={(event) => {
          if (dialog.current?.showModal) {
            event.preventDefault();
            dialog.current.showModal();
          }
        }}
      >
        <Search aria-hidden="true" size={18} />
        <span className="search-label">Buscar</span>
        <kbd aria-hidden="true">⌘ K</kbd>
      </a>
      <dialog
        ref={dialog}
        id="command-search"
        className="command-dialog"
        aria-labelledby="command-title"
        onClose={() => trigger.current?.focus()}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="command-top">
          <span className="eyebrow">ENCUENTRA TU PRÓXIMA HISTORIA</span>
          <button
            type="button"
            className="command-close"
            aria-label="Cerrar buscador"
            onClick={() => dialog.current?.close()}
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <h2 id="command-title">
          Todo un mundo.
          <br />
          <em>Una búsqueda.</em>
        </h2>
        <form role="search" action="/buscar" method="get">
          <label htmlFor="command-query" className="visually-hidden">
            Buscar artículos, marcas y modelos
          </label>
          <input
            autoFocus
            id="command-query"
            type="search"
            name="q"
            required
            minLength={2}
            maxLength={80}
            placeholder="Una marca, un modelo, una idea…"
          />
          <button type="submit" aria-label="Buscar en la revista y el catálogo">
            <ArrowUpRight aria-hidden="true" size={24} />
          </button>
        </form>
        <p>Consulta publicaciones y fichas disponibles. Las fuentes acompañan cada dato.</p>
        <nav className="command-links" aria-label="Accesos rápidos del buscador">
          <a href="/vehiculos">
            Marcas y modelos <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <a href="/comparador">
            Comparador <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <a href="/calculadoras">
            Calculadoras <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </nav>
        <span className="command-hint">Esc para cerrar · Enter para buscar</span>
      </dialog>
    </>
  );
}
