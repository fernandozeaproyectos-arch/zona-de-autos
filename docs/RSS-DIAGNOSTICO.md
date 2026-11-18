# Diagnóstico del cron: versión 12

## Qué cambia

La ruta autenticada `/api/public/ingest` emite líneas JSON con `component: "zona_rss"`. Todas las líneas de una solicitud comparten un `runId` nuevo; si Cloudflare entrega un encabezado `cf-ray` válido también incluyen `cfRay`, para correlacionar con el registro HTTP de Lovable. No se registran Authorization, secretos, cuerpos de noticias, URLs, mensajes de excepción ni trazas de pila.

Eventos:

- `request_start`, antes de autenticar.
- `stage_start`, `stage_end`, `stage_error`: etapa, `spanId`, duración y `sourceId` cuando corresponde. Las consultas de feeds en paralelo tienen spans independientes.
- `heartbeat`, cada 10 segundos: tareas todavía activas y cuánto tiempo llevan.
- `request_aborted`, si el runtime propaga la señal de cancelación de la solicitud. Registra la observación, sin atribuirla a una causa no demostrada.
- `summary`: publicaciones, duplicados, rechazos, errores, fuentes leídas, medios omitidos y motivos de rechazo.
- `request_error`: categoría fija y segura del error.
- `request_finish`: código HTTP que la aplicación preparó. Esto no demuestra que el cliente haya recibido la respuesta: puede interrumpirse después.

Etapas: autenticación, carga de módulos, ingesta, adquisición de bloqueo, recuento del turno, catálogo, consulta y procesamiento de feeds, comprobación de duplicados, descarga y extracción de artículos, composición por reglas, portada, medios, inserción y liberación del bloqueo. El cuerpo JSON y el encabezado `X-RSS-Run-ID` incluyen el identificador cuando la ruta produce una respuesta JSON. Los timers y listeners se limpian al terminar, incluso con errores o autenticación fallida.

## Uso después de publicar

1. Publicar la versión 12 en Lovable. El conector `health` mostrará `rssCronTracing: true`.
2. Dejar que llegue un turno `:00` o `:30`; no hace falta crear otro cron ni cambiar secretos.
3. En Logs → Server logs, ampliar el rango de tiempo al turno. Buscar `zona_rss` en vez de `ingest` (el texto de las trazas no contiene la ruta). Si el panel permite filtrar `cf_ray`, usar el valor del registro cancelado; también aparece como `cfRay` en nuestras líneas JSON.
4. Copiar las líneas del mismo `runId`, desde `request_start` hasta el último heartbeat/error/final. La última etapa abierta muestra dónde se quedó esa ejecución.

Ejemplos de interpretación:

- `stage_start: cover_fetch` y heartbeats sin cierre: se estaba esperando una portada. No basta por sí solo para afirmar que el proveedor agotó un timeout.
- `request_aborted`: la aplicación observó una cancelación; no distingue automáticamente si la originó el cliente, el intermediario o el programador.
- `stage_error` con `source_timeout`: el timeout del descargador sí se observó en esa operación.
- `summary` con duplicados/rechazos y `request_finish: 200`: ejecución completada, aunque no hubiera noticias nuevas.
- `request_start` y corte sin `request_finish`: ejecución interrumpida o pérdida de registros; revisar el diagnóstico del proveedor. Un corte duro por CPU/memoria o terminación del isolate puede impedir cualquier mensaje final y saltarse `finally`.

Las trazas no recuperan información histórica de las cancelaciones anteriores, no mantienen vivo el proceso frente a límites del proveedor y no solucionan por sí mismas esos límites. En este cambio no se ha implementado una cola, checkpoint ni procesamiento reanudable. Se conservan bloqueo, deduplicación, fuentes y máximo de cinco notas por turno. La prueba de cancelación se hizo localmente con mocks: una ejecución real posterior al despliegue sigue pendiente.
