import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { Search, Moon, Sun, Settings, Menu, X, ArrowRight, Home, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import assets from "@/assets/imported/map.json";
export const SessionContext = createContext<Session | null>(null);
export const useSession = () => useContext(SessionContext);
const nav = [
  ["/", "Noticias"],
  ["/seccion/lanzamientos", "Lanzamientos"],
  ["/seccion/tecnologia", "Tecnología"],
  ["/seccion/guias", "Guías"],
  ["/showroom", "Showroom"],
];
export function PortalLayout({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false),
    [search, setSearch] = useState(false),
    [menu, setMenu] = useState(false),
    [session, setSession] = useState<Session | null>(null);
  const router = useRouter();
  const queryClient = useQueryClient();
  useEffect(() => {
    setDark(localStorage.getItem("theme") === "dark");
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
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, []);
  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await router.navigate({ to: "/auth", replace: true });
  }
  return (
    <SessionContext.Provider value={session}>
      <header className="appbar">
        <div className="in">
          <Link to="/" search={{ page: 1 }} aria-label="ZonaDeAutos.com, inicio">
            <img className="logo" src={assets["static/img/zona-logo.webp"]} alt="ZonaDeAutos.com" />
          </Link>
          <nav className="desktop">
            {nav.map(([href, label]) => (
              <a href={href} key={href}>
                {label}
              </a>
            ))}
          </nav>
          <div className="hactions">
            <Button
              variant="outline"
              size="icon"
              className="iconbtn"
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
          <aside className="sidenav open" onClick={(e) => e.stopPropagation()}>
            <div className="head">
              <img src={assets["static/img/zona-logo.webp"]} alt="ZonaDeAutos.com" />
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
                <a href={href} key={href}>
                  {label}
                </a>
              ))}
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
      <main>{children}</main>
      <nav className="dock">
        <Link to="/" search={{ page: 1 }}>
          <Home />
          Inicio
        </Link>
        <Link to="/search" search={{ q: "" }}>
          <Search />
          Buscar
        </Link>
        <Button variant="ghost" onClick={() => setMenu(true)} aria-label="Abrir menú">
          <Menu />
          Menú
        </Button>
        <Link to="/panel">
          <Settings />
          Panel
        </Link>
      </nav>
      <footer className="site">
        <div className="fin">
          <div>
            <img src={assets["static/img/zona-logo.webp"]} alt="ZonaDeAutos.com" />
            <p>
              ZonaDeAutos.com · Revista automotriz de Latinoamérica · Titulares enlazan a las
              fuentes originales.
            </p>
          </div>
          <div className="flinks">
            {nav.slice(1).map(([href, label]) => (
              <a href={href} key={href}>
                {label}
              </a>
            ))}
          </div>
        </div>
      </footer>
    </SessionContext.Provider>
  );
}
