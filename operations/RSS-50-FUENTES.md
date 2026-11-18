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
