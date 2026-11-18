import { createFileRoute } from "@tanstack/react-router";
import { headMeta } from "@/portal/model";
export const Route = createFileRoute("/acerca-de")({
  head: () =>
    headMeta(
      "Sobre Zona de Autos y nuestra metodología",
      "Noticias del sector automotriz de México y Latinoamérica: cobertura, fuentes, fechas y proceso de publicación de Zona de Autos.",
      undefined,
      "website",
      "/acerca-de",
    ),
  component: () => (
    <div className="page">
      <div className="pagehead">
        <h1>Sobre Zona de Autos</h1>
        <p>Actualidad automotriz de México y Latinoamérica.</p>
      </div>
      <section>
        <h2>¿Qué publicamos?</h2>
        <p>
          Cubrimos lanzamientos, tecnología, industria y eventos automotrices, con prioridad para
          México y después Latinoamérica.
        </p>
        <h2>¿Cómo se publican las noticias?</h2>
        <p>
          Un proceso automatizado consulta fuentes mediante RSS y aplica reglas de selección y
          redacción. Comprueba duplicados, idioma, ámbito regional y disponibilidad de contenido y
          portada. El proceso puede omitir noticias que no superen sus controles; no equivale a una
          verificación humana de todos los datos.
        </p>
        <h2>Fuentes y atribución</h2>
        <p>
          Cada artículo enlaza su fuente original. Los nombres, cifras y declaraciones proceden de
          esa fuente. Las imágenes conservan su atribución; los derechos pertenecen a sus titulares.
          No presentamos a la fuente como integrante de nuestra redacción.
        </p>
        <h2>Fechas de publicación</h2>
        <p>
          La fecha de publicación en Zona de Autos indica cuándo apareció aquí la nota. La fecha de
          la fuente corresponde a su publicación original y puede ser anterior.
        </p>
        <h2>Alcance y correcciones</h2>
        <p>
          La información puede cambiar después de su publicación. Consulta la fuente enlazada y al
          fabricante para confirmar precios, disponibilidad y especificaciones vigentes. La
          automatización puede cometer errores; la publicación no constituye asesoramiento de compra
          ni una certificación de los productos mencionados.
        </p>
      </section>
    </div>
  ),
});
