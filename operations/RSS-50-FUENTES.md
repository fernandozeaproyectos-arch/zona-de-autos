# Ejecución RSS con 50 fuentes

`rss-50-sources.json` relaciona las 50 entradas del catálogo con sus IDs reales en Lovable Cloud. Se registraron como candidatas inactivas: registrar un sitio no demuestra que publique un RSS utilizable. Los registros existentes se reutilizaron por host; no se alteraron artículos ni se activaron fuentes automáticamente.

## Despliegue y ejecución

1. Publicar en Lovable los cambios sincronizados desde `release/phase18-review-20261105`.
2. Ejecutar `node scripts/cloud-operations.mjs`. Debe devolver `version: 9` y `rssDnsMode: "platform"` en Cloudflare. Si devuelve 8, todavía está desplegada la versión anterior.
3. Ejecutar `node scripts/cloud-operations.mjs operations/run-rss-once.json`.

La solicitud contiene los 50 IDs y limita a una publicación nueva. Solo habilita esa ejecución autenticada; no modifica la configuración persistente del cron. No acepta un artículo manual como sustituto del RSS.

El descargador de Workers usa el DNS de la plataforma, sin la consulta externa que devolvía `dns_unavailable`. El motor busca enlaces RSS/Atom explícitamente anunciados en la página de entrada y acepta únicamente feeds del mismo host (con o sin www). No adivina rutas ni trata una página HTML como un feed. Hasta seis fuentes se consultan simultáneamente, con presupuesto global de 90 segundos. Fuentes lentas pueden agotar el presupuesto: `sourcesRequested`, `sourcesAttempted`, `sources` y `failures` distinguen catálogo solicitado, consultas intentadas y feeds legibles. Un sitio inaccesible o sin RSS no cuenta como una fuente operativa.

Se conservan los controles de duplicados, ámbito México/Latinoamérica, fecha, texto completo y portada. `published: 0` significa que no se publicó; una respuesta HTTP exitosa por sí sola no prueba publicación.

El cron existente se conserva. Su activación editorial persistente y una ejecución programada con artículos siguen pendientes; esta ampliación no demuestra funcionamiento 24/7. No hay un despliegue automático verificable desde este entorno.

## Activación permanente autorizada (versión 10)

El propietario autorizó activar la publicación automática. Las siete fuentes cuyos feeds se leyeron en la ejecución real se marcaron activas en Cloud: IDs 111, 112, 122, 123, 124, 126 y 107. Las otras 43 permanecen en el catálogo, pendientes de corregir o verificar; no se presentan como operativas.

La configuración de `src/portal/rss-schedule.server.ts` habilita permanentemente el motor para la ruta autenticada del cron existente. Es una política de servidor desplegada: reemplaza los antiguos indicadores `NEWS_RSS_ENABLED` y `NEWS_RSS_ALLOWED_HOSTS` para esa ruta. No requiere nuevos secretos. Conserva las credenciales y autenticación administrada, el bloqueo, el cupo de cinco notas por ventana y la deduplicación. No crea otro cron ni cambia el job existente. No se modificaron artículos.

Para detenerlo de emergencia, establecer `NEWS_RSS_EMERGENCY_STOP=true` en el servidor y aplicar la configuración de Lovable. Las ejecuciones puntuales autenticadas del conector siguen siendo independientes y requieren consentimiento explícito por solicitud.

**Falta publicar esta versión en Lovable.** Después, `health` debe devolver versión 10, `rssConfigurationSource: "server-deployment-policy"`, `rssEnabled: true` y `automaticGeneration: true` si el backend está configurado. Estos indicadores prueban configuración, no ejecución del programador. Una llamada programada autenticada a `/api/public/ingest` debe devolver contadores con `skipped` distinto de `disabled`; si devuelve cero noticias por duplicados o filtros, no es necesariamente un fallo.

No se dispone de acceso al panel del cron ni al secreto administrado desde este entorno; una ejecución programada tras el despliegue sigue pendiente de verificación. La publicación puntual comprobada anteriormente es el artículo 168 y no cuenta como ejecución del cron.

## Portada y lote de cinco notas: versión 11

El cron conserva `*/30 * * * *` y solicita explícitamente hasta cinco publicaciones, descontando las notas RSS ya publicadas en la misma ventana. El motor ya tenía ese techo global antes: un turno con una sola nota no demostraba un límite de una. Los filtros, duplicados, material disponible y presupuesto de ejecución pueden producir menos de cinco; no se insertan rellenos para alcanzar el cupo. La solicitud puntual de `operations/run-rss-once.json` también usa límite cinco.

Las noticias se consultan por `fetched_at DESC, id DESC`: la llegada al portal determina el orden, independientemente de la fecha original de la fuente. Esto actualiza portada, titulares y cinco diapositivas del hero con las más recientes. En una portada abierta se consulta cada 60 segundos y al recuperar el foco; si cambia la noticia más reciente, el carrusel vuelve a la primera diapositiva. La actualización no requiere recargar manualmente la página. No se alteran fechas ni artículos almacenados.

Entre noticias de igual relevancia regional, el RSS considera primero la fecha de origen más reciente. Se verificaron en pruebas tanto el lote de cinco como el cupo restante de dos si ya había tres notas publicadas en esa ventana. Publicar versión 11 en Lovable para aplicar los cambios; la prueba automatizada no sustituye la comprobación de una ejecución programada en producción.
