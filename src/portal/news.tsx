import { useState } from "react";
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
            <span className="kicker-sm">Actualidad · {a.source_name}</span>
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
  if (!a) return null;
  return (
    <section className="heroslider" aria-label="Destacadas" aria-roledescription="carrusel">
      <Link to="/news/$slug" params={{ slug: a.slug }} className="hslide-link">
        <div className="hslide-content">
          <div className="hslide-kicker">
            <span>DESTACADO</span>
          </div>
          <h1 className="hslide-title">{a.title_es}</h1>
          <p className="hslide-summary">{a.summary_es}</p>
        </div>
        <img src={a.image_path || a.image_url || ""} alt={a.title_es} fetchPriority="high" />
      </Link>
      <span className="hslider-count">
        PORTADA · {String(current + 1).padStart(2, "0")}/{slides.length}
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
          {a.source_name} ·{" "}
          {new Date((a.published_at || a.fetched_at) * 1000).toLocaleDateString("es-CO", {
            timeZone: "America/Bogota",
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
