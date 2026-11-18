# Validación de una única fuente RSS — 18/11/2026 03:24–03:27 UTC

## Resultado: no activada

Cron administrado ID 1, zona-rss-every-30-minutes, activo, `*/30 * * * *`, destino `/api/public/ingest`, cuerpo `{}`; no modificado. Sources 102, 103 y 104 siguen active=0. NEWS_RSS_ENABLED y NEWS_RSS_ALLOWED_HOSTS ausentes según lectura de nombres de secretos; no se configuraron ni se probó ingesta de producción.

## Candidata: Stellantis Argentina (no aprobada)

- RSS: https://www.media.stellantis.com/ar-es/corporate/rss
- Muestra: https://www.media.stellantis.com/ar-es/corporate/press/stellantis-driving-sessions-7-marcas-y-mas-de-20-modelos-para-vivir-una-experiencia-de-manejo-unica
- Fecha del artículo: 2026-11-16T20:07:00+01:00; dentro de 72 horas.
- HTML consultado mediante servicio de lectura web, sin modificarlo antes de extracción. Extractor actual con cleanNarrativeParagraphs: validateStory=null, composeNarrative genera borrador. Sin embargo incluye encabezados del boletín en los párrafos; no se certifica calidad final.
- El RSS se ve por el servicio de lectura web, pero sourceFetch del motor actual devuelve source_http_error. No se esquiva ese fallo mediante otro descargador para producción.
- El título del único artículo reciente no contiene autos ni referencia regional; RSS sin descripción en esa entrada. relevance(título, resumen vacío)=0: el motor no lo pondría en cola aun si descargase el RSS.
- Portada identificada, no aprobada ni descargada para publicación: https://www.media.stellantis.com/cache/a/8/1/7/5/a81755f9fa3118aa5c4c0cd64a554eae7e2ae56a.jpeg
- Condiciones globales: https://www.media.stellantis.com/em-en/page/legal-notes. Permiten uso como fuente de actividades editoriales para periodistas, influencers y empleados de medios, pero el apartado Copyrights prohíbe modificación y traslado a otros sitios; no se interpreta como autorización inequívoca para republicación narrativa completa con imagen.
- Condiciones locales https://www.media.stellantis.com/ar-es/page/legal-notes: página 404.

## Alternativas inspeccionadas

BMW México: https://newsroom.bmwgroup.com/americas/es-mx/ — notas visibles más recientes del 10/11 y sin RSS descubierto; no se certifica elegibilidad de 72 horas.
GM México: https://pressroom.gm.com.mx/ — noticias visibles de octubre; sin muestra reciente elegible comprobada.
Stellantis México https://www.media.stellantis.com/mx-es: página 404.

## Pendiente

Ampliar búsqueda y obtener una fuente que satisfaga simultáneamente descarga RSS por el motor, selección de una nota reciente, extracción íntegra y permisos aplicables de texto e imágenes. No se insertaron fuentes, no se alteraron noticias ni filtros y no se habilitó el motor. Estimación revisada: 10–12 créditos totales; detener antes de superar 7,5 y pedir autorización.

## Integridad de evidencia

[
  {
    "file": "STELLANTIS-ARGENTINA-CONDICIONES-0324.md",
    "sha256": "1dfb592281b88b221858729d9a7340d88d92049a9a69e800e8834390b26a272d"
  },
  {
    "file": "STELLANTIS-ARGENTINA-MUESTRA-0324.md",
    "sha256": "4f19278d5c4ac9c3966ceeb0ffdef9d16ee5ac288a61f28479bad5ac1bb2bbea"
  }
]
