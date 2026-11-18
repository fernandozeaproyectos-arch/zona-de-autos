import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, ArrowDownRight } from "lucide-react";
import { articleMedia, type ArticleMedia } from "./article-media";
import { Button } from "@/components/ui/button";
import { type Article, paragraphs, isArticleHeading } from "./model";
export function NewsCards({ articles }: { articles: Article[] }) {
  return (
    <div className="cards">
      {articles.map((a) => (
        <Link className="ncard" key={a.id} to="/news/$slug" params={{ slug: a.slug }}>
          <img className="thumb" src={a.image_path || ""} alt={a.title_es} loading="lazy" />
          <div className="txt">
            <span className="kicker-sm">Actualidad</span>
            <h3>{a.title_es}</h3>
            <span className="meta">{a.summary_es}</span>
            <span className="read">
              <ArrowDownRight size={14} />
              Leer
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
export function Carousel({ articles }: { articles: Article[] }) {
  const slides = articles.slice(0, 5);
  const [index, setIndex] = useState(0);
  const current = slides.length ? index % slides.length : 0;
  const a = slides[current];
  const otherArticles = articles.filter((item) => item.id !== a?.id);
  const newsPages = Array.from({ length: Math.ceil(otherArticles.length / 3) }, (_, page) =>
    otherArticles.slice(page * 3, page * 3 + 3),
  );
  const listRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(0);
  const mouseStart = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const changeSlide = (direction: number) =>
    setIndex((value) => (slides.length ? (value + direction + slides.length) % slides.length : 0));
  const [edges, setEdges] = useState({ top: true, bottom: true });
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const update = () =>
      setEdges({
        top: list.scrollTop <= 1,
        bottom: list.scrollTop + list.clientHeight >= list.scrollHeight - 2,
      });
    list.scrollTop = 0;
    update();
    list.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(list);
    for (const child of list.children) observer.observe(child);
    return () => {
      list.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [a?.id, articles]);
  const scrollNews = (direction: number) => {
    const list = listRef.current;
    if (list)
      list.scrollTo({
        top: (Math.round(list.scrollTop / list.clientHeight) + direction) * list.clientHeight,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  };
  if (!a) return null;
  return (
    <section className="home-spotlight" aria-label="Noticias de portada">
      <div
        className={`heroslider${dragging ? " is-dragging" : ""}`}
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (
            event.pointerType !== "mouse" ||
            event.button !== 0 ||
            (event.target as HTMLElement).closest("button")
          )
            return;
          swiped.current = 0;
          mouseStart.current = { x: event.clientX, y: event.clientY, moved: false };
        }}
        onPointerMove={(event) => {
          const start = mouseStart.current;
          if (!start || event.pointerType !== "mouse") return;
          const dx = event.clientX - start.x,
            dy = event.clientY - start.y;
          if (!start.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
            start.moved = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }
          if (start.moved) {
            event.preventDefault();
            setDragOffset(Math.max(-36, Math.min(36, dx * 0.2)));
          }
        }}
        onPointerUp={(event) => {
          const start = mouseStart.current;
          mouseStart.current = null;
          setDragging(false);
          setDragOffset(0);
          if (!start) return;
          if (start.moved) {
            swiped.current = Date.now() + 500;
            const dx = event.clientX - start.x,
              dy = event.clientY - start.y;
            if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3)
              changeSlide(dx < 0 ? 1 : -1);
          }
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={() => {
          mouseStart.current = null;
          setDragging(false);
          setDragOffset(0);
        }}
        onLostPointerCapture={() => {
          mouseStart.current = null;
          setDragging(false);
          setDragOffset(0);
        }}
        onPointerLeave={() => {
          if (!mouseStart.current?.moved) mouseStart.current = null;
        }}
        role="region"
        tabIndex={0}
        aria-label="Destacadas"
        aria-roledescription="carrusel"
        aria-keyshortcuts="ArrowLeft ArrowRight"
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            changeSlide(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          swiped.current = 0;
          touchStart.current =
            event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          const touch = event.changedTouches[0];
          if (!start || !touch) return;
          const dx = touch.clientX - start.x,
            dy = touch.clientY - start.y;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            swiped.current = Date.now() + 500;
            changeSlide(dx < 0 ? 1 : -1);
          }
        }}
        onTouchCancel={() => {
          touchStart.current = null;
        }}
        onClickCapture={(event) => {
          if (Date.now() < swiped.current) {
            event.preventDefault();
            event.stopPropagation();
            swiped.current = 0;
          }
        }}
      >
        <Link
          to="/news/$slug"
          params={{ slug: a.slug }}
          className="hslide-link"
          draggable={false}
          style={{ transform: `translate3d(${dragOffset}px,0,0)` }}
        >
          <div className="hslide-content" key={`headline-${a.id}`}>
            <div className="hslide-kicker">
              <span>DESTACADO</span>
            </div>
            <h1 className="hslide-title" data-long={a.title_es.length > 240}>
              {a.title_es}
            </h1>
            <p className="hslide-summary">{a.summary_es}</p>
          </div>
          <img
            key={`cover-${a.id}`}
            src={a.image_path || a.image_url || ""}
            alt={a.title_es}
            fetchPriority="high"
          />
        </Link>
        <span className="hslider-count" aria-live="polite" aria-atomic="true">
          PORTADA · {String(current + 1).padStart(2, "0")}/{slides.length}
        </span>
        <div className="hslider-controls">
          <Button
            className="hslider-btn"
            variant="outline"
            size="icon"
            aria-label="Anterior"
            onClick={() => changeSlide(-1)}
          >
            <ChevronLeft />
          </Button>
          <div className="hslider-dots">
            {slides.map((s, i) => (
              <Button
                variant="ghost"
                className={`hsd ${i === current ? "active" : ""}`}
                key={s.id}
                aria-label={`Diapositiva ${i + 1}`}
                aria-pressed={i === current}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <Button
            variant="outline"
            size="icon"
            className="hslider-btn"
            aria-label="Siguiente"
            onClick={() => changeSlide(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <aside className="spotlight-rail" aria-label="Otras noticias">
        <div className="spotlight-rail-inner">
          <div className="spotlight-rail-heading">
            <div>
              <span className="rail-eyebrow">SIGUE EXPLORANDO</span>
              <h2>Otras noticias</h2>
            </div>
            <div className="rail-controls">
              <button
                type="button"
                aria-label="Desplazar noticias hacia arriba"
                aria-controls="spotlight-news-list"
                disabled={edges.top}
                onClick={() => scrollNews(-1)}
              >
                <ChevronUp size={19} />
              </button>
              <button
                type="button"
                aria-label="Desplazar noticias hacia abajo"
                aria-controls="spotlight-news-list"
                disabled={edges.bottom}
                onClick={() => scrollNews(1)}
              >
                <ChevronDown size={19} />
              </button>
            </div>
          </div>
          <div
            className="spotlight-news-list"
            id="spotlight-news-list"
            ref={listRef}
            tabIndex={0}
            role="region"
            aria-label="Lista desplazable de otras noticias"
          >
            {newsPages.map((items, page) => (
              <div
                className="spotlight-news-page"
                key={page}
                role="group"
                aria-label={`Grupo ${page + 1} de ${newsPages.length}`}
              >
                {items.map((item) => (
                  <Link
                    className="spotlight-news-item"
                    key={item.id}
                    to="/news/$slug"
                    params={{ slug: item.slug }}
                  >
                    <img src={item.image_path || item.image_url || ""} alt="" loading="lazy" />
                    <div>
                      <h3>{item.title_es}</h3>
                    </div>
                  </Link>
                ))}
              </div>
            ))}
            {articles.length < 2 && (
              <p className="rail-empty">Las próximas noticias aparecerán aquí.</p>
            )}
          </div>
        </div>
      </aside>
    </section>
  );
}
export function Newsletter({ showroom = false }: { showroom?: boolean }) {
  return (
    <section className="editorial-discover">
      <span className="kicker-sm">El mundo del automóvil, en perspectiva</span>
      <h2>
        {showroom
          ? "Sigue explorando el mundo del automóvil."
          : "Historias que merecen una mirada más cercana."}
      </h2>
      <p>Lanzamientos, nuevas tecnologías y las claves para entender lo que viene.</p>
      <Link to="/seccion/$slug" params={{ slug: "tecnologia" }} className="editorial-link">
        Explorar tecnología →
      </Link>
    </section>
  );
}
export function ArticleView({ article: a }: { article: Article }) {
  return (
    <article className="art">
      <div className="article-heading">
        <Link to="/" search={{ page: 1 }} className="kicker-sm">
          Actualidad /
        </Link>
        <h1>{a.title_es}</h1>
        <p>{a.summary_es}</p>
      </div>
      <div className="fullbleed">
        <img src={a.image_path || a.image_url || ""} alt={a.title_es} />
      </div>
      <div className="inner">
        <p className="cover-caption">Imagen de la información de origen: {a.source_name}.</p>
        <div className="article-byline">
          Publicado en Zona de Autos ·{" "}
          <time dateTime={new Date(a.fetched_at * 1000).toISOString()}>
            {new Date(a.fetched_at * 1000).toLocaleDateString("es-MX", {
              timeZone: "America/Bogota",
            })}
          </time>
          {a.published_at ? (
            <span>
              {" "}
              · Fuente: {a.source_name},{" "}
              <time dateTime={new Date(a.published_at * 1000).toISOString()}>
                {new Date(a.published_at * 1000).toLocaleDateString("es-MX", {
                  timeZone: "America/Bogota",
                })}
              </time>
            </span>
          ) : (
            <span> · Fuente: {a.source_name}</span>
          )}
        </div>
        {paragraphs(a).map((p, i) =>
          i > 0 && isArticleHeading(p) ? (
            <h2 className="article-subheading" key={i}>
              {p}
            </h2>
          ) : p.startsWith("“") || p.startsWith('"') || p.startsWith("«") ? (
            <blockquote key={i}>{p}</blockquote>
          ) : (
            <p key={i} className={i === 0 ? "lead-para" : "body"}>
              {p}
            </p>
          ),
        )}
        <StoryGallery
          items={articleMedia(a.body_es).filter((item) => item.type === "image")}
          label="Imágenes de la noticia"
        />
        <StoryGallery
          items={articleMedia(a.body_es).filter((item) => item.type !== "image")}
          label="Videos de la noticia"
        />
        <div className="srcbox">
          <p>Lee la nota original completa en la fuente:</p>
          <Button asChild>
            <a href={a.url} target="_blank" rel="noopener noreferrer">
              Abrir nota original en {a.source_name}
            </a>
          </Button>
        </div>
        <Link className="backlink" to="/" search={{ page: 1 }}>
          ← Portada
        </Link>
      </div>
    </article>
  );
}

export function ArticleNewsletter() {
  const [notice, setNotice] = useState(false);
  return (
    <section className="article-newsletter" aria-labelledby="article-newsletter-heading">
      <span className="kicker-sm">EN TU CORREO</span>
      <h2 id="article-newsletter-heading">El mundo del motor, más cerca.</h2>
      <p>Recibe las novedades de Zona de Autos.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setNotice(true);
        }}
      >
        <label htmlFor="newsletter-email">Correo electrónico</label>
        <div className="article-newsletter-fields">
          <input
            id="newsletter-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="tu@correo.com"
            maxLength={254}
            required
            aria-describedby="newsletter-status"
          />
          <Button type="submit">Enviar</Button>
        </div>
        <p id="newsletter-status" role="status">
          {notice
            ? "El newsletter aún no está habilitado. Tu correo no se ha enviado ni guardado."
            : "Suscripciones próximamente."}
        </p>
      </form>
    </section>
  );
}

export function ArticleSidebar({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const sidebar = ref.current;
    if (!sidebar) return;
    const update = () => {
      const headerHeight = document.querySelector(".appbar")?.getBoundingClientRect().height || 68;
      const top = Math.min(
        headerHeight + 20,
        window.innerHeight - sidebar.getBoundingClientRect().height - 20,
      );
      sidebar.style.setProperty("--sidebar-top", `${top}px`);
    };
    const observer = new ResizeObserver(update);
    observer.observe(sidebar);
    const header = document.querySelector(".appbar");
    if (header) observer.observe(header);
    window.addEventListener("resize", update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <aside ref={ref} className="article-sidebar" aria-label="Más noticias y newsletter">
      {children}
    </aside>
  );
}

function StoryGallery({ items, label }: { items: ArticleMedia[]; label: string }) {
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  if (!items.length) return null;
  const index = position % items.length;
  const item = items[index]!;
  const step = (direction: number) => {
    setPlaying(null);
    setPosition((value) => (value + direction + items.length) % items.length);
  };
  return (
    <section className="story-gallery" aria-label={label} aria-roledescription="carrusel">
      <div className="story-gallery-heading">
        <h2>{label}</h2>
        <div className="story-gallery-controls">
          <button
            type="button"
            disabled={items.length < 2}
            aria-label={`Anterior: ${label}`}
            onClick={() => step(-1)}
          >
            <ChevronLeft size={20} />
          </button>
          <span aria-live="polite">
            {index + 1} / {items.length}
          </span>
          <button
            type="button"
            disabled={items.length < 2}
            aria-label={`Siguiente: ${label}`}
            onClick={() => step(1)}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
      <figure
        onTouchStart={(event) => {
          const touch = event.touches[0];
          start.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchEnd={(event) => {
          const initial = start.current;
          start.current = null;
          const touch = event.changedTouches[0];
          if (
            initial &&
            touch &&
            Math.abs(touch.clientX - initial.x) > 55 &&
            Math.abs(touch.clientX - initial.x) > Math.abs(touch.clientY - initial.y) * 1.3
          )
            step(touch.clientX < initial.x ? 1 : -1);
        }}
        onTouchCancel={() => {
          start.current = null;
        }}
      >
        {item.type === "image" ? (
          <img key={item.url} src={item.url} alt={item.caption || label} loading="lazy" />
        ) : item.type === "video" ? (
          <video key={item.url} src={item.url} controls preload="none" playsInline />
        ) : playing === item.url ? (
          <iframe
            key={item.url}
            src={item.url}
            title={item.caption || label}
            loading="lazy"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
          />
        ) : (
          <button className="story-video-load" type="button" onClick={() => setPlaying(item.url)}>
            Cargar video de{" "}
            {new URL(item.url).hostname === "player.vimeo.com" ? "Vimeo" : "YouTube"}
          </button>
        )}
        {item.caption && <figcaption>{item.caption}</figcaption>}
      </figure>
    </section>
  );
}
