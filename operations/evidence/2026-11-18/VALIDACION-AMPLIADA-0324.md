# Búsqueda ampliada autorizada hasta 12 créditos — 18/11/2026

## No se completó la activación

Se conservó y volvió a comprobar el único cron ID 1 activo, */30 * * * *, /api/public/ingest, cuerpo {}. Las tres fuentes anteriores siguen active=0. No se insertaron fuentes, no se configuraron NEWS_RSS_ALLOWED_HOSTS ni NEWS_RSS_ENABLED y no se ejecutó ingesta de producción.

## Renault México: descartada

- Sitio de prensa: https://prensa.ren-mex.com/
- RSS específico https://prensa.ren-mex.com/prensa/feed/: descarga real con sourceFetch satisfactoria, feedEntries acepta las entradas; la nota del 17/11/2026 19:44:07 UTC tiene relevance=100.
- Nota: https://prensa.ren-mex.com/prensa/cerrando-2026-con-broche-de-oro-renault-fortalece-su-propuesta-de-valor-con-beneficios-en-venta-y-posventa/
- Extractor actual sobre HTML obtenido por lectura web: es, paragraphs=0, published vacío, validateStory=incomplete_body. No se altera HTML ni extractor para forzar aceptación.
- Condiciones: https://prensa.ren-mex.com/politica-privacidad/ — contenido protegido, reproducción/distribución/transformación sujeta a autorización previa. No se comprobó permiso expreso aplicable para republicar comunicado e imagen.
- El RSS general /feed/ descarga pero contiene entradas antiguas ajenas al tema (apuestas); no debe elegirse como fuente.

## Otras alternativas

Renault Argentina https://prensa.renault.com.ar/: muestra regional del 17/11 visible, sin RSS ni autorización de republicación expresos encontrados. Una afirmación en un medio tercero sobre uso libre no sustituye permiso oficial.
Ford México: condiciones de derechos reservados; permiso multimedia no demuestra permiso de republicación íntegra del texto. Sin fuente aprobada.
Toyota Argentina y Volkswagen: no se identificó una combinación comprobada de RSS español regional, nota de 72 horas y permisos aplicables.
Stellantis Argentina: mantiene bloqueos descritos en VALIDACION-UNA-FUENTE-0324.md.

## Siguiente requisito

Hace falta una fuente cuyo RSS y noticia reciente sean compatibles con el motor existente y cuya autorización cubra el uso editorial del texto y fotografías concretas. La autorización del propietario para activar no equivale a autorización del titular de los contenidos. No se confirma una fuente elegida ni ajustes que no se realizaron. La activación sigue pendiente; no hay nueva noticia ni ejecución habilitada verificada.

## SHA-256 de evidencia

[
  {
    "file": "RENAULT-MEXICO-CONDICIONES-0324.md",
    "sha256": "4af04428217c4a538836ee3e890e149124b0695536e973781d281f1567d3160f"
  },
  {
    "file": "RENAULT-MEXICO-MUESTRA-0324.md",
    "sha256": "d816c0b7ee5092f10c2b3558228194be46c466e3179780242c92e6cb9b62516d"
  }
]
