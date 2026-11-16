import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, ArrowDownRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Article, paragraphs, isArticleHeading } from "./model";
export function NewsCards({ articles }: { articles: Article[] }) {
  return (
    <div className="cards">
      {articles.map((a) => (
        <Link className="ncard" key={a.id} to="/news/$slug" params={{ slug: a.slug }}>
          <img className="thumb" src={a.image_path || ""} alt={a.title_es} loading="lazy" />
          <div className="txt">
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
  const slides = articles.slice(0, 10);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % slides.length), 6500);
    return () => clearInterval(timer);
  }, [slides.length]);
  const a = slides[index % slides.length];
  if (!a) return null;
  return (
    <section className="heroslider" aria-label="Destacadas" aria-roledescription="carrusel">
      <Link to="/news/$slug" params={{ slug: a.slug }} className="hslide-link">
        <img src={a.image_path || ""} alt={a.title_es} />
        <div className="hslide-content">
          <div className="hslide-kicker">
            <span>DESTACADA</span>
          </div>
          <h1 className="hslide-title">{a.title_es}</h1>
          <p className="hslide-summary">{a.summary_es}</p>
        </div>
      </Link>
      <span className="hslider-count">
        PORTADA · {String(index + 1).padStart(2, "0")}/{slides.length}
      </span>
      <div className="hslider-controls">
        <Button
          className="hslider-btn"
          variant="outline"
          size="icon"
          aria-label="Anterior"
          onClick={() => setIndex((index - 1 + slides.length) % slides.length)}
        >
          <ChevronLeft />
        </Button>
        <div className="hslider-dots">
          {slides.map((s, i) => (
            <Button
              variant="ghost"
              className={`hsd ${i === index ? "active" : ""}`}
              key={s.id}
              aria-label={`Diapositiva ${i + 1}`}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
        <Button
          variant="outline"
          size="icon"
          className="hslider-btn"
          aria-label="Siguiente"
          onClick={() => setIndex((index + 1) % slides.length)}
        >
          <ChevronRight />
        </Button>
      </div>
    </section>
  );
}
export function Newsletter({ showroom = false }: { showroom?: boolean }) {
  return (
    <section className="newsletter">
      <div>
        <span className="kicker-sm">{showroom ? "Notificaciones" : "Boletín semanal"}</span>
        <h2>
          {showroom ? (
            "Te avisamos cuando el primer recorrido 3D esté listo."
          ) : (
            <>
              Lo esencial,
              <br />
              cada lunes.
            </>
          )}
        </h2>
        {!showroom && <p>Un correo con lo que mueve al mundo — sin relleno.</p>}
      </div>
      <form className="subscribe" onSubmit={(e) => e.preventDefault()}>
        <input type="email" placeholder="tu correo" aria-label="Tu correo" disabled />
        <Button disabled>{showroom ? "Avisarme" : "Suscribirme"}</Button>
        <p className="newsletter-note">Suscripciones próximamente.</p>
      </form>
    </section>
  );
}
export function ArticleView({ article: a }: { article: Article }) {
  return (
    <article className="art">
      <div className="fullbleed">
        <img src={a.image_path || ""} alt={a.title_es} />
        <h1>{a.title_es}</h1>
      </div>
      <div className="inner">
        <p className="cover-caption">Imagen de la información de origen: {a.source_name}.</p>
        <div className="article-byline">
          {a.source_name} ·{" "}
          {new Date((a.published_at || a.fetched_at) * 1000).toLocaleDateString("es-CO", {
            timeZone: "UTC",
          })}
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
