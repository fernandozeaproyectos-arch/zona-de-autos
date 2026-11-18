# RSS: México primero

## Activación permanente autorizada: versión 10

El propietario autorizó activar el motor. Se activaron en Cloud las siete fuentes legibles de la prueba real de 50 candidatos. La política de servidor `src/portal/rss-schedule.server.ts` reemplaza la activación basada únicamente en variables antiguas para `/api/public/ingest`. Véase [configuración y estado verificable](operations/RSS-50-FUENTES.md). El cron existente se conserva: no crear otro. **Pendiente publicar versión 10 y comprobar una llamada programada real.** Las observaciones anteriores se conservan debajo como historial.

## Estado real

Ejecución real de la versión 7 por el conector: una llamada con fuente 107 devolvió `published:0, errors:1, sources:0`; otra con 102,103,104,107 devolvió `published:0, errors:4, sources:0`. Ambas llegaron a `ingestRss`, sin HTTP 401 y sin publicación manual sustitutiva. Los contadores no incluían la excepción subyacente. Se identificó incompatibilidad del descargador Node con el destino Cloudflare del proyecto y se preparó la versión 8: detección Workers, fetch Web con validación DNS-over-HTTPS y Buffer explícito; Node conserva HTTPS con dirección pública fijada. Se añaden `failures` y `rejectReasons` para observar causas concretas. La corrección no se considera verificada en producción hasta ejecutar la versión 8 publicada. Evidencia: `operations/evidence/2026-11-18/RSS-REAL-V7-RESULTADOS.json`.

Corrección de acceso preparada: conector versión 7 con acción autenticada `rss_run`, ejecución real del motor con fuentes explícitas y límite de una nota para la prueba. Véase `operations/EJECUTAR-RSS-DESDE-CODEX.md`. La llamada previa a la ruta del cron con la credencial del conector fue HTTP 401; no se considera ejecutada la ingesta. Esta corrección debe estar publicada antes de usar la nueva acción.

Primera publicación editorial de prueba realizada mediante el conector existente: artículo **167**, «Renault México anuncia cinco años de mantenimiento para Mégane E-Tech». URL pública: https://zonadeautos.com/news/cerrando-2026-con-broche-de-oro-renault-fortalece-su-propuesta-de-valo-167 . Verificado HTTP 200, texto y portada cargados a 1440 y 390 px, seis párrafos de contenido y sin desbordamiento horizontal. Nota redactada a partir de los datos del comunicado del 17/11 archivado en el repositorio, con infografía SVG original; no se reutilizó la fotografía del fabricante. Se creó la fuente Renault México con active=0 para identificar la procedencia de esta publicación puntual. No se modificaron artículos anteriores. Evidencia en `operations/evidence/2026-11-18/PRIMERA-NOTA-PUBLICADA.json`.

Esta publicación comprueba el camino de inserción y lectura de noticias. **No comprueba que el motor RSS automático esté habilitado**. La configuración RSS no fue alterada. Directorio de 50 fuentes candidatas: `sources/CATALOGO-50.md`; no son 50 feeds operativos ni se activaron en bloque. Se guardó un borrador de acceso de red para poder validarlas, pendiente de aplicación por el propietario en la configuración de Codex.

18/11/2026, búsqueda ampliada tras autorización hasta 12 créditos: RSS específico de Renault México descarga con el motor e incluye nota del 17/11 con relevance=100, pero el extractor actual devuelve `incomplete_body` (cero párrafos) y las condiciones requieren autorización previa. Renault Argentina, Ford, Toyota y Volkswagen no proporcionaron una combinación verificada de RSS, nota elegible y permisos aplicables. Cron ID 1 vuelto a comprobar intacto; ninguna fuente ni variable RSS cambiada; no hubo ingesta de producción. Evidencia en `operations/evidence/2026-11-18/VALIDACION-AMPLIADA-0324.md`. Activación no completada.

18/11/2026 03:24–03:27 UTC: solicitud acotada a una fuente. Cron ID 1 comprobado activo y conservado; sources 102–104 siguen active=0, variables RSS no configuradas. Muestra reciente de Stellantis Argentina pasa validateStory y composeNarrative, pero sourceFetch del RSS falla, su título/resumen no entra en la cola regional y las condiciones de republicación siguen ambiguas. No se probó ingesta ni se activó fuente. Búsqueda adicional excedería la estimación inicial de 7,5; pausada hasta autorización del total revisado 10–12. Evidencia en `operations/evidence/2026-11-18/VALIDACION-UNA-FUENTE-0324.md`.

18/11/2026 03:09 UTC: se solicitó publicar la última rama disponible; no se certificó finalización del despliegue. Primera ingesta manual HTTP 200 con `pipeline:"narrative-glossary-v2"`, cero publicaciones y `skipped:"disabled"`. Cron 1 intacto y activo; respuestas conservadas de 02:00, 02:30 y 03:00 UTC también indican desactivado. Health respondió HTTP 403; portada no verificable en el intento posterior. 23 pruebas RSS/narrativa/contenido pasaron. Evidencia en `operations/evidence/2026-11-18/PUBLICACION-0309.md`. Activación no resuelta: siguen faltando permisos aplicables, una nota nueva válida y una ejecución programada habilitada verificada.

Revisión adicional de 18/11/2026 01:31–01:34 UTC: se conservó el job `1` sin cambios. Condiciones oficiales de Nissan México, Stellantis, BMW México y Ford México archivadas con URLs y SHA-256 en `operations/evidence/2026-11-18/`; conclusión detallada en `VALIDACION.md`. Nissan y Stellantis conceden permiso editorial condicionado a periodistas acreditados; acreditación del medio y derechos de las imágenes concretas no comprobados. Ford publica permiso multimedia, no se comprobó permiso inequívoco de texto íntegro; BMW advierte sobre imágenes de terceros. No se activó ninguna fuente. Muestra Nissan del 17/11 rechazada por el filtro existente (`outside_editorial_scope`); no se alteraron filtros ni noticias. Activación sigue pendiente: sin nota nueva válida y sin ejecución programada habilitada verificada. Motorpasión y fotos restringidas excluidos.

Verificación del 18 de noviembre de 2026: existe un cron administrado activo, ID `1`, nombre `zona-rss-every-30-minutes`, calendario `*/30 * * * *`, destino `/api/public/ingest`, cuerpo `{}`. Se observaron llamadas programadas HTTP 200 a las 00:30:08 y 01:00:08 UTC. Esto demuestra despacho, NO publicación operativa: la llamada autenticada manual de las 01:28 UTC devolvió `published:0`, `sources:0`, `skipped:"disabled"`. Las tres fuentes españolas siguen desactivadas; no se modificaron artículos ni fuentes. `NEWS_RSS_ENABLED` debe valer exactamente `true` para habilitar el motor.

Bloqueos comprobados: Motorpasión México responde con su feed (redirección a `feedburner.xml`), pero [sus condiciones](https://weblogs.webedia.es/condiciones-uso.html) permiten reproducción solo no comercial y excluyen algunas fotos y videos. No se aprobó como fuente para publicación automática íntegra con portada/medios sin confirmar esos derechos. El health de `/api/cloud-operations` rechazó el token disponible con HTTP 401; no se verificaron sus indicadores de configuración. Las 14 pruebas del motor, contenido y límites de red pasaron.

## Adaptación del motor de Glamour y Estilo

La versión actual usa redacción narrativa por reglas en `rss-narrative.ts`, adaptada del flujo de Glamour y Estilo tras revisar su repositorio real. Véase [MOTOR-COMO-GLAMOUR.md](docs/MOTOR-COMO-GLAMOUR.md). El compositor de fichas sigue como auxiliar para huellas y evidencia, sin exigir cuatro cifras a una noticia narrativa completa.

## Comportamiento

- Cron `*/30 * * * *`: cada 30 minutos, las 24 horas, todos los días (48 oportunidades diarias), sin franja horaria. Se conserva `America/Bogota` para las referencias de fecha.
- Solo fuentes activas y hosts aprobados en `NEWS_RSS_ALLOWED_HOSTS`; primero México, después Latinoamérica. Lanzamientos, eventos, tecnología, industria e información relevante del mercado. Excluye rumores y artículos sin relación regional explícita.
- Lee el RSS para descubrir URLs y descarga el artículo HTML completo. Solo acepta español, encabezado, portada descargable, cuatro párrafos sustanciales, al menos 1.200 caracteres, fecha real de las últimas 72 horas y cierre completo. Rechaza extractos, paywalls y marcadores de truncamiento.
- Limpia el artículo completo y redacta por párrafos con el glosario contextual automotriz, protegiendo citas, nombres y cifras. No usa IA, traducciones ni APIs de redacción. No recorta oraciones ni crea resúmenes en listas. No exige cuatro datos técnicos: también admite narrativa de eventos e industria. Los permisos de fotos y videos siguen siendo independientes.
- Hasta cinco notas RSS válidas por ventana fija de 30 minutos, contando las ya publicadas bajo el bloqueo existente. No rellena el cupo con notas deficientes. Bloqueo de ejecuciones simultáneas y deduplicación por URL canónica, título original y huella de hechos o cuerpo de origen; nunca modifica artículos existentes.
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

La implementación vigente es la narración completa de `rss-narrative.ts`, con la protección de datos y pruebas descritas en `docs/MOTOR-COMO-GLAMOUR.md`. Las 112 expresiones de `rss-editorial.ts` siguen disponibles para fichas estructuradas y huellas de hechos. Ya no se utiliza la presencia de cuatro tipos de cifras como requisito para generar una nota narrativa completa.

Conservar el job administrado ID 1 y las evidencias anteriores. Health versión 6 y el identificador `narrative-glossary-v2` permiten verificar la versión publicada. Confirmar fuentes activas, variables y una ejecución real: los cambios de código no sustituyen esos pasos. No modificar notas antiguas ni relajar controles para llenar cupos.
