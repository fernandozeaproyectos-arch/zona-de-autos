import { AnalyticsTracker } from "./business-widgets";
import { ArrowUp, ArrowUpRight, Menu, Moon, Search, Sun, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { editorialAreas } from "@/features/navigation/areas";
import "./editorial-premium.css";

export function Arrow() {
  return <ArrowUpRight aria-hidden="true" size={18} />;
}

export function Brand() {
  const [imageFailed, setImageFailed] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete) {
      if (image.naturalWidth === 0) setImageFailed(true);
      else setImageReady(true);
    }
  }, []);
  return (
    <a className="site-brand" href="/" aria-label="Zona de Autos, inicio">
      <span className="brand-fallback" hidden={imageReady && !imageFailed}>
        ZonaDeAutos.com
      </span>
      {!imageFailed && (
        <img
          ref={imageRef}
          src="https://zona-de-autos.lovable.app/__l5e/assets-v1/fbc0a6f2-d540-4ae8-bfb6-b8eb0742f60e/logo-zona-de-autos.jpg"
          alt="ZonaDeAutos.com"
          width={1600}
          height={533}
          decoding="async"
          style={{ opacity: imageReady ? 1 : 0 }}
          onLoad={() => setImageReady(true)}
          onError={() => setImageFailed(true)}
        />
      )}
    </a>
  );
}

export function SiteShell({ children, home = false }: { children: ReactNode; home?: boolean }) {
  const [ready, setReady] = useState(false);
  const [dark, setDark] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let preference: string | null = null;
    try {
      preference = localStorage.getItem("zona-theme");
    } catch {
      /* Storage is optional. */
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const isDark = preference === "dark" || (preference !== "light" && media.matches);
      setDark(isDark);
      document.documentElement.classList.toggle("dark", isDark);
    };
    apply();
    setReady(true);
    media.addEventListener("change", apply);
    // A user choice persists until reload; do not override it on system changes.
    const onChoice = () => {
      preference = document.documentElement.classList.contains("dark") ? "dark" : "light";
    };
    window.addEventListener("zona-theme-change", onChoice);
    return () => {
      media.removeEventListener("change", apply);
      window.removeEventListener("zona-theme-change", onChoice);
    };
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("zona-theme", next ? "dark" : "light");
    } catch {
      /* Keep in-memory choice. */
    }
    window.dispatchEvent(new Event("zona-theme-change"));
  };

  return (
    <div className="editorial-site">
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <div className="site-topline">
        <div className="site-container">
          EL AUTOMÓVIL. DESDE OTRA PERSPECTIVA.<span>UNA PASIÓN QUE NOS MUEVE</span>
        </div>
      </div>
      <header className="site-header">
        <div className="site-container header-main">
          <Brand />
          <p className="masthead-signature">
            <span>REVISTA AUTOMOTRIZ</span>
            El placer de entender el automóvil.
          </p>
          <div className="header-actions">
            <a className="search-shortcut" href="/buscar">
              Buscar <Search aria-hidden="true" size={18} />
            </a>
            <button
              type="button"
              className="theme-toggle"
              disabled={!ready}
              onClick={toggleTheme}
              aria-label="Modo oscuro"
              aria-pressed={dark}
            >
              {dark ? <Sun aria-hidden="true" size={18} /> : <Moon aria-hidden="true" size={18} />}
            </button>
            <button
              ref={menuButton}
              disabled={!ready}
              type="button"
              className="menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="site-navigation"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? "Cerrar" : "Menú"}{" "}
              {menuOpen ? (
                <X aria-hidden="true" size={16} />
              ) : (
                <Menu aria-hidden="true" size={16} />
              )}
            </button>
          </div>
        </div>
        <nav
          id="site-navigation"
          aria-label="Navegación principal"
          className={`site-container site-nav ${menuOpen ? "is-open" : ""}`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setMenuOpen(false);
              menuButton.current?.focus();
            }
          }}
        >
          {editorialAreas.map((area) => (
            <a
              key={area.id}
              href={home ? `#${area.id}` : `/secciones/${area.id}`}
              onClick={() => {
                setMenuOpen(false);
                document.getElementById(area.id)?.focus({ preventScroll: true });
              }}
            >
              {area.name}
            </a>
          ))}
        </nav>
      </header>
      {children}
      <AnalyticsTracker />
      <footer className="site-footer">
        <div className="site-container">
          <div className="footer-intro">
            <a href="/vehiculos">Marcas y modelos</a>
            <Brand />
            <p>
              La pasión por los autos.
              <br />
              El criterio para ir más lejos.
            </p>
            <a href="#contenido">
              Volver arriba <ArrowUp aria-hidden="true" size={14} />
            </a>
          </div>
          <nav aria-label="Herramientas de vehículos" className="tool-links">
            <a href="/buscar">Buscar artículos y vehículos</a>
            <a href="/comparador">Comparador</a>
            <a href="/calculadoras">Calculadoras</a>
            <a href="/zona-ia">Zona IA</a>
            <a href="/comunidad">Comunidad</a>
            <a href="/comercial">Información comercial</a>
            <a href="/privacidad">Privacidad y medición</a>
          </nav>
          <nav aria-label="Secciones en el pie de página" className="footer-nav">
            {editorialAreas.map((area) => (
              <a key={area.id} href={home ? `#${area.id}` : `/secciones/${area.id}`}>
                {area.name}
              </a>
            ))}
          </nav>
          <div className="footer-bottom">
            <span>Zona de Autos · Proyecto editorial en preparación</span>
            <span>Hecho para quienes disfrutan el camino.</span>
            <a href="/admin">Acceso editorial</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
