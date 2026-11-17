import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { Search, Moon, Sun, Settings, Menu, X, ArrowRight, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const SessionContext = createContext<Session | null>(null);
export const useSession = () => useContext(SessionContext);
const nav = [
  ["/", "Actualidad"],
  ["/seccion/lanzamientos", "Lanzamientos"],
  ["/seccion/tecnologia", "Tecnología"],
  ["/seccion/guias", "Guías"],
  ["/showroom", "Showroom"],
];
export function PortalLayout({ children }: { children: ReactNode }) {
  const [themeReady, setThemeReady] = useState(false);
  const [dark, setDark] = useState(false),
    [search, setSearch] = useState(false),
    [menu, setMenu] = useState(false),
    [session, setSession] = useState<Session | null>(null);
  const menuRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const queryClient = useQueryClient();
  useEffect(() => {
    setDark(localStorage.getItem("theme") === "dark");
    setThemeReady(true);
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) {
        router.invalidate();
        if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);
  useEffect(() => {
    if (!themeReady) return;
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark, themeReady]);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        setSearch(false);
      }
    };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input") ||
          [],
      );
    focusable()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusable();
      const first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [menu]);
  useEffect(() => {
    if (!menu) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const items = () =>
      Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>("a[href],button:not([disabled])") || [],
      );
    items()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const elements = items(),
        first = elements[0],
        last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [menu]);
  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await router.navigate({ to: "/auth", replace: true });
  }
  return (
    <SessionContext.Provider value={session}>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="appbar">
        <div className="in">
          <Link to="/" search={{ page: 1 }} aria-label="ZonaDeAutos.com, inicio">
            <img
              className="brand-logo"
              src="/zona-de-autos-logo-light.png"
              alt="ZonaDeAutos.com"
              width={2172}
              height={724}
            />
          </Link>
          <nav className="desktop">
            {nav.map(([href, label]) => (
              <a href={href} key={href} onClick={() => setMenu(false)}>
                {label}
              </a>
            ))}
          </nav>
          <div className="hactions">
            <Button
              variant="outline"
              size="icon"
              className="iconbtn"
              aria-expanded={search}
              aria-label="Buscar noticias"
              title="Buscar noticias"
              onClick={() => setSearch(!search)}
            >
              <Search />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="iconbtn"
              aria-label="Cambiar tema"
              title="Cambiar tema"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <Button asChild variant="outline" size="icon" className="iconbtn">
              <Link to="/panel" aria-label="Panel editorial" title="Panel editorial">
                <Settings />
              </Link>
            </Button>
            {session && (
              <Button
                variant="outline"
                size="icon"
                className="iconbtn"
                onClick={signOut}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut />
              </Button>
            )}
            <Button
              variant="outline"
              size="icon"
              className="iconbtn menubtn"
              aria-label="Menú"
              aria-expanded={menu}
              onClick={() => setMenu(true)}
            >
              <Menu />
            </Button>
          </div>
        </div>
        {search && (
          <form className="searchwrap open" action="/search" role="search">
            <input
              aria-label="Buscar noticias"
              name="q"
              placeholder="Buscar noticias…"
              autoFocus
              maxLength={200}
            />
            <Button type="submit" aria-label="Buscar">
              <ArrowRight />
            </Button>
          </form>
        )}
      </header>
      {menu && (
        <div className="nav-overlay" onClick={() => setMenu(false)}>
          <aside
            ref={menuRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navegación"
            className="sidenav open"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="head">
              <span className="wordmark">
                <b>/</b> ZONA DE AUTOS
              </span>
              <Button
                variant="outline"
                size="icon"
                aria-label="Cerrar menú"
                onClick={() => setMenu(false)}
              >
                <X />
              </Button>
            </div>
            <nav>
              {nav.map(([href, label]) => (
                <a href={href} key={href} onClick={() => setMenu(false)}>
                  {label}
                </a>
              ))}
              <Link to="/panel" onClick={() => setMenu(false)}>
                Administración editorial
              </Link>
            </nav>
            <div className="themebtns">
              <Button variant="outline" onClick={() => setDark(false)}>
                <Sun />
                Claro
              </Button>
              <Button variant="outline" onClick={() => setDark(true)}>
                <Moon />
                Oscuro
              </Button>
            </div>
          </aside>
        </div>
      )}
      <main id="contenido">{children}</main>
      <footer className="site">
        <div className="fin">
          <div>
            <Link to="/" search={{ page: 1 }} aria-label="ZonaDeAutos.com, inicio">
              <img
                className="brand-logo brand-logo-footer"
                src="/zona-de-autos-logo-light.png"
                alt="ZonaDeAutos.com"
                width={2172}
                height={724}
                loading="lazy"
              />
            </Link>
            <p>
              ZonaDeAutos.com · Revista automotriz de Latinoamérica · Titulares enlazan a las
              fuentes originales.
            </p>
          </div>
          <div className="flinks">
            {nav.slice(1).map(([href, label]) => (
              <a href={href} key={href} onClick={() => setMenu(false)}>
                {label}
              </a>
            ))}
          </div>
        </div>
      </footer>
    </SessionContext.Provider>
  );
}
