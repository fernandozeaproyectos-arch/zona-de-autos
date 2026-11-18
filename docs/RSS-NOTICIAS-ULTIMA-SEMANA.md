# Noticias de los últimos siete días: versión 16

El propietario aclaró que desea incluir noticias de hace unos días. El motor acepta ahora publicaciones originales de hasta siete días, en lugar de tres. La fecha de publicación en Zona de Autos sigue siendo el momento real de inserción (`fetched_at`); la fecha original de la fuente se conserva en `published_at` y se muestra por separado. No se cambian fechas ni textos de artículos anteriores.

## Correcciones

- Una regla compartida en `src/portal/rss-dates.ts` se utiliza tanto antes de descargar como al validar el artículo completo. El límite es inclusivo a siete días.
- Una fecha ausente o mal formada en el feed permite buscar la fecha de publicación explícita del artículo. Nunca se sustituye por la hora de consulta.
- Atom `updated` no se trata como fecha de publicación original. Se aceptan `pubDate`, `published` y `dc:date`; si faltan, se busca la fecha explícita en el artículo.
- Los contadores distinguen `older_than_window`, `future_date` y `missing_or_invalid_date`. El contador genérico `invalid_date` de ejecuciones anteriores no demostraba qué caso había ocurrido.
- Se mantienen rotación, control de duplicados, validación del texto y portada, trabajo en segundo plano y cron de cinco minutos.

## Verificación y despliegue

Pruebas de límites de cuatro a siete días, rechazo posterior al séptimo día, futuro y ausencia de fecha, recuperación desde la fecha explícita del artículo y una prueba completa del motor que publica una nota de hace cinco días conservando fecha original y asignando la fecha local actual de publicación. No se creó una noticia manual ni se reetiquetaron notas antiguas.

Publicar los cambios en Lovable. El conector debe responder versión 16 y `rssLookbackDays: 7`; después revisar el resumen de una ejecución programada. No se afirma que esta versión ya esté desplegada ni que vaya a publicar una cantidad fija de notas.

## Ampliación de blogs

Se intentó validar directamente los feeds candidatos de Autología, Autoexplora y El Carro Colombiano. La red de este entorno rechazó las tres conexiones HTTPS con CONNECT 403 antes de recibir una respuesta de esos sitios. Eso no prueba que los feeds estén caídos ni carezcan de RSS. No se marcaron como fuentes verificadas ni se activaron. Se conservan los cinco blogs existentes; validar y añadir blogs adicionales queda pendiente de acceso autorizado a sus sitios o de una comprobación desde Lovable.
