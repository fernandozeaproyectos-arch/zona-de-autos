import { useRef, useState } from "react";
import { ArrowDown, ArrowUpRight } from "lucide-react";
const scenes = [
  {
    id: "passion",
    label: "Pasión",
    first: "El camino",
    last: "se siente.",
    text: "Automóviles que inspiran. Ideas que transforman. Historias para quienes viven el motor desde otra perspectiva.",
    href: "#areas",
    action: "Encuentra tu zona",
    secondary: "/articulos",
    secondaryText: "Explora la revista",
  },
  {
    id: "innovation",
    label: "Innovación",
    first: "El futuro",
    last: "se cuestiona.",
    text: "Explora la tecnología que transforma la movilidad. Con contexto, fuentes a la vista y espacio para las buenas preguntas.",
    href: "/secciones/tecnologia",
    action: "Explorar tecnología",
    secondary: "/zona-ia",
    secondaryText: "Conoce Zona IA",
  },
  {
    id: "decision",
    label: "Tu decisión",
    first: "Más criterio.",
    last: "Más camino.",
    text: "Fichas con fuentes, comparaciones claras y números con supuestos explícitos. La decisión sigue siendo tuya.",
    href: "/vehiculos",
    action: "Explorar vehículos",
    secondary: "/comparador",
    secondaryText: "Comparar opciones",
  },
] as const;
export function CinematicHero() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const scene = scenes[active]!;
  return (
    <section className="cinematic-hero" data-scene={scene.id} aria-labelledby="hero-title">
      <img
        className="cinematic-artwork"
        src="/images/ignition/coastal-concept.webp"
        srcSet="/images/ignition/coastal-concept-960.webp 960w, /images/ignition/coastal-concept.webp 1672w"
        sizes="100vw"
        width={1672}
        height={941}
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        loading="eager"
      />
      <div className="cinematic-shade" aria-hidden="true" />
      <div className="site-container cinematic-content">
        <div className="cinematic-rubric">
          <span className="red-rule" /> AUTOMÓVILES. IDEAS. HISTORIAS.
        </div>
        <div id="cinematic-panel" role="tabpanel" aria-labelledby={`scene-${scene.id}`}>
          <h1 id="hero-title">
            {scene.first}
            <br />
            <em>{scene.last}</em>
          </h1>
          <p className="cinematic-deck">{scene.text}</p>
          <div className="cinematic-actions">
            <a href={scene.href} className="primary-link">
              {scene.action}
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>
            <a href={scene.secondary} className="cinematic-secondary">
              {scene.secondaryText}
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="cinematic-bottom">
          <div className="cinematic-tabs" role="tablist" aria-label="Perspectivas de la portada">
            {scenes.map((item, i) => (
              <button
                key={item.id}
                ref={(node) => {
                  tabs.current[i] = node;
                }}
                id={`scene-${item.id}`}
                type="button"
                role="tab"
                aria-selected={active === i}
                aria-controls="cinematic-panel"
                tabIndex={active === i ? 0 : -1}
                onClick={() => setActive(i)}
                onKeyDown={(event) => {
                  let next: number | undefined;
                  if (event.key === "ArrowRight") next = (i + 1) % scenes.length;
                  if (event.key === "ArrowLeft") next = (i + scenes.length - 1) % scenes.length;
                  if (event.key === "Home") next = 0;
                  if (event.key === "End") next = scenes.length - 1;
                  if (next !== undefined) {
                    event.preventDefault();
                    setActive(next);
                    tabs.current[next]?.focus();
                  }
                }}
              >
                <span aria-hidden="true">0{i + 1}</span>
                {item.label}
              </button>
            ))}
          </div>
          <span className="concept-credit">Arte conceptual · creación digital</span>
          <a href="#tu-camino" className="cinematic-scroll" aria-label="Descubrir las herramientas">
            <ArrowDown aria-hidden="true" size={18} />
          </a>
        </div>
      </div>
    </section>
  );
}
