import { createFileRoute, Link } from "@tanstack/react-router";
import { headMeta } from "@/portal/model";
import { Newsletter } from "@/portal/news";
import assets from "@/assets/imported/map.json";
const image = assets["data/images/2f33dc307ebc32dd346d.jpg"];
export const Route = createFileRoute("/showroom")({
  head: () =>
    headMeta(
      "Showroom 3D",
      "Próximamente: recorridos exteriores e interiores de vehículos.",
      image,
      "website",
      "/showroom",
      true,
    ),
  component: () => (
    <>
      <section className="showroom-hero">
        <img src={image} alt="Lamborghini Temerario" />
        <div className="showroom-overlay" />
        <div className="showroom-copy">
          <p className="showroom-kicker">Zona interactiva</p>
          <h1>Showroom 3D</h1>
          <p className="showroom-tagline">
            Recorridos inmersivos, exteriores 360° e interiores explorables — con datos verificados
            del fabricante.
          </p>
          <p className="coming-soon">Próximamente · 2026</p>
          <Link className="backlink" to="/seccion/$slug" params={{ slug: "lanzamientos" }}>
            Ver lanzamientos de 2026 →
          </Link>
        </div>
      </section>
      <div className="page">
        <div className="section-h">
          <h2>Qué esperar</h2>
          <span className="meta">Inmersión completa</span>
        </div>
        <div className="progrid">
          {[
            [
              "01 · Exterior",
              "Galería 360°",
              "Recorridos alrededor del vehículo en 360° interactivos; zoom a detalles como faros, llantas y línea de cintura.",
            ],
            [
              "02 · Interior",
              "Exploración del puesto de conducción",
              "Vistas del cockpit: tablero, infoentretenimiento, asientos premium y materiales.",
            ],
            [
              "03 · Datos",
              "Ficha técnica completa",
              "Potencia, par, aceleración, consumo y precio — con verificación frente a catálogo oficial del fabricante.",
            ],
          ].map(([n, t, p]) => (
            <div className="pcard" key={n}>
              <p className="read">{n}</p>
              <h3>{t}</h3>
              <p>{p}</p>
            </div>
          ))}
        </div>
        <Newsletter showroom />
      </div>
    </>
  ),
});
