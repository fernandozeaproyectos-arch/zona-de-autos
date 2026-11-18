# RSS: México primero

## Estado real

Revisión adicional de 18/11/2026 01:31–01:34 UTC: se conservó el job `1` sin cambios. Condiciones oficiales de Nissan México, Stellantis, BMW México y Ford México archivadas con URLs y SHA-256 en `operations/evidence/2026-11-18/`; conclusión detallada en `VALIDACION.md`. Nissan y Stellantis conceden permiso editorial condicionado a periodistas acreditados; acreditación del medio y derechos de las imágenes concretas no comprobados. Ford publica permiso multimedia, no se comprobó permiso inequívoco de texto íntegro; BMW advierte sobre imágenes de terceros. No se activó ninguna fuente. Muestra Nissan del 17/11 rechazada por el filtro existente (`outside_editorial_scope`); no se alteraron filtros ni noticias. Activación sigue pendiente: sin nota nueva válida y sin ejecución programada habilitada verificada. Motorpasión y fotos restringidas excluidos.

Verificación del 18 de noviembre de 2026: existe un cron administrado activo, ID `1`, nombre `zona-rss-every-30-minutes`, calendario `*/30 * * * *`, destino `/api/public/ingest`, cuerpo `{}`. Se observaron llamadas programadas HTTP 200 a las 00:30:08 y 01:00:08 UTC. Esto demuestra despacho, NO publicación operativa: la llamada autenticada manual de las 01:28 UTC devolvió `published:0`, `sources:0`, `skipped:"disabled"`. Las tres fuentes españolas siguen desactivadas; no se modificaron artículos ni fuentes. `NEWS_RSS_ENABLED` debe valer exactamente `true` para habilitar el motor.

Bloqueos comprobados: Motorpasión México responde con su feed (redirección a `feedburner.xml`), pero [sus condiciones](https://weblogs.webedia.es/condiciones-uso.html) permiten reproducción solo no comercial y excluyen algunas fotos y videos. No se aprobó como fuente para publicación automática íntegra con portada/medios sin confirmar esos derechos. El health de `/api/cloud-operations` rechazó el token disponible con HTTP 401; no se verificaron sus indicadores de configuración. Las 14 pruebas del motor, contenido y límites de red pasaron.

## Comportamiento

- Cron `*/30 * * * *`: cada 30 minutos, las 24 horas, todos los días (48 oportunidades diarias), sin franja horaria. Se conserva `America/Bogota` para las referencias de fecha.
- Solo fuentes activas y hosts aprobados en `NEWS_RSS_ALLOWED_HOSTS`; primero México, después Latinoamérica. Lanzamientos, eventos, tecnología, industria e información relevante del mercado. Excluye rumores y artículos sin relación regional explícita.
- Lee el RSS para descubrir URLs y descarga el artículo HTML completo. Solo acepta español, encabezado, portada descargable, cuatro párrafos sustanciales, al menos 1.200 caracteres, fecha real de las últimas 72 horas y cierre completo. Rechaza extractos, paywalls y marcadores de truncamiento.
- Extrae datos explícitos del artículo mediante reglas conservadoras y compone titulares, entradas y párrafos con el glosario contextual y las plantillas de `src/portal/rss-editorial.ts`. No utiliza IA, traducciones ni APIs de redacción. Requiere cuatro tipos de datos respaldados por frases de evidencia sobre un mismo sujeto y mercado. Rechaza negaciones, rumores, comparaciones ambiguas y variantes no identificadas. No copia el cuerpo completo ni cambia cifras, unidades o nombres. Los permisos de fotos y videos siguen siendo independientes.
- Hasta cinco notas válidas por ejecución. No rellena el cupo con notas deficientes. Bloqueo de ejecuciones simultáneas y deduplicación por URL canónica, título original y huella del sujeto/mercado/datos; nunca modifica artículos existentes.
- Recupera imágenes adicionales y videos incluidos en el propio `<article>`/`articleBody`. Imágenes comprobadas por MIME/tamaño; videos directos HTML5 y embeds YouTube/Vimeo permitidos. No elude restricciones ni extrae videos de reproductores privados. El reproductor externo se carga solo al pulsar. Los carruseles mantienen el encuadre completo de las imágenes.
- HTML de origen nunca se ejecuta: solo texto, URLs de medios validadas y reproductores permitidos. Descargas HTTPS con resolución IPv4 pública fijada, validación de redirecciones, límites de bytes y tiempo.
- Artículos guardan `{version:1, paragraphs:[...], media:[...], editorial:{version:1,facts:[...],source_guid:...}}` en `body_es`; los artículos antiguos con arrays siguen siendo compatibles. No requiere migrar columnas ni ampliar permisos públicos.

Estos filtros reducen fallos, pero no demuestran la veracidad de cada afirmación de la fuente ni garantizan extracción correcta en todos los portales. Un fallo de fuente no se sustituye por texto generado. HTTP devuelve contadores de publicaciones, duplicados, rechazos, errores y medios omitidos; un resultado 200 sin publicaciones puede ser normal. HTTP 207 indica errores parciales; 503 requiere atención. Los límites de 90 segundos se comprueban entre tareas; una descarga iniciada puede añadir hasta su timeout. Confirmar que el hosting admite el tiempo de ejecución antes de activar el cron.

## Activación tras autorización

1. Verificar en vivo feeds mexicanos/latinoamericanos autorizados, su licencia y extracción de artículos de muestra. No se han dado por verificados feeds externos desde esta sesión: la red devolvió 403 al intentar consultar Motorpasión México. Las fuentes españolas antiguas no bastan para este enfoque.
2. Configurar las URLs comprobadas como fuentes activas en Lovable Cloud y sus hosts exactos (incluidos los de los artículos si difieren) en `NEWS_RSS_ALLOWED_HOSTS`, separados por comas. No se insertan fuentes propuestas sin validarlas.
3. Publicar el código revisado. Mantener `NEWS_RSS_ENABLED=false` inicialmente. Mantener los secretos de servidor existentes `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `LOVABLE_CRON_SECRET`; no llevarlos al navegador ni a Git.
4. Inspeccionar los cron con el programador administrado. Conservar el único job existente si ya apunta a `/api/public/ingest` con autenticación administrada; actualizarlo mediante las herramientas estructuradas solo si cambia calendario, destino o cuerpo. No configurar cron HTTP mediante SQL ni modificar Vault: la autenticación corresponde al helper generado y al programador administrado.
5. Con autorización para escribir noticias de producción: activar `NEWS_RSS_ENABLED=true`, ejecutar una llamada autenticada a `POST /api/public/ingest` en cualquier horario y comprobar artículos, duplicados, atribución, portadas y carruseles en la web. Esta prueba SÍ puede publicar hasta cinco noticias.
6. Mantener UN SOLO cron administrado `*/30 * * * *` hacia `/api/public/ingest` con cuerpo `{}`. No ejecutar `operations/activate-rss.sql`: es material legado, no el mecanismo admitido para cron HTTP administrado. Desactivar cualquier tarea externa de Codex anterior que siga publicando noticias; el programador local no puede verificar ni controlar esas tareas externas.
7. Verificar el job y la respuesta HTTP de una ejecución real programada. No declarar operativo hasta comprobar ambos, y programar monitoreo de HTTP 207/503 y ausencia prolongada de notas relevantes.

## Pruebas

`npm test`, `npx tsc --noEmit`, `npm run build`. Pruebas de ejecución nocturna y sin franja horaria, México/Latinoamérica, extracción íntegra, truncamientos, RSS/Atom, bloqueo, duplicados, fallos, cuerpo antiguo/nuevo y medios/embeds.

## Cambio a 24/7

El endpoint no filtra por hora. Conservar el job administrado 1, que ya usa `*/30 * * * *`. No ejecutar el SQL legado ni crear otro cron. La existencia del job no confirma que el motor esté habilitado ni que haya publicado notas.

## Redacción por reglas y glosario

La composición cuenta con 112 expresiones contextuales y variantes de titulares/entradas. Usa datos estructurados de vehículos (precio, potencia, par, autonomía, batería y plazas), eventos (fecha, sede, organización y expositores) e industria (inversión, empleos y capacidad). No cambia palabras indiscriminadamente ni inventa contexto para extender una nota. Conserva calificadores extraídos como «hasta» y los ciclos de autonomía reconocidos.

El módulo es determinista: la misma entrada produce el mismo borrador. Variar palabras no convierte en nueva una noticia repetida: la huella estable de sujeto, mercado y hechos va en `guid` y se consulta antes de insertar. El cuerpo incluye los valores y sus frases de evidencia para auditoría. No se cambia el esquema ni se reescriben notas antiguas. Una fuente que no tenga cuatro datos reconocibles se descarta aunque su artículo sea largo. Los patrones soportados son deliberadamente acotados; no es comprensión universal del texto ni garantía de que una afirmación del medio sea cierta.

Prueba de producción pendiente: con la versión publicada, comprobar `rejected` si no salen notas; no relajar controles ni inventar cifras para llenar el cupo. Mantener cron y acreditaciones/permisos ya documentados, habilitar solo las fuentes aplicables y comprobar una publicación real antes de afirmar que funciona de forma autónoma.
