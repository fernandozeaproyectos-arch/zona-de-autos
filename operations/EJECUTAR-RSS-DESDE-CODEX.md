# Ejecución RSS real desde el conector

La ruta del cron usa `LOVABLE_CRON_SECRET`, mientras este entorno dispone de `ZONA_OPERATIONS_TOKEN`. Una llamada real con el token del conector a `/api/public/ingest` devolvió HTTP 401. No se desactiva esa autenticación ni se extraen secretos.

La versión 7 del conector añadió `rss_run`, protegido por el token del conector y su verificación constante. Ejecuta **ingestRss**, no inserta una nota escrita por el asistente. El proceso descarga el RSS y las páginas, compone con las reglas del motor, comprueba imágenes y duplicados y solo inserta noticias que pasen esos controles.

Después de publicar esta versión en Lovable:

```sh
node scripts/cloud-operations.mjs
node scripts/cloud-operations.mjs operations/run-rss-once.json
```

Health debe mostrar `version:8`, `rssFetchTransport:"cloudflare-fetch"` en Lovable, `rssRunViaConnector:true` y la acción `rss_run`. El archivo selecciona la fuente 107 (Renault México) y las fuentes 102–104 ya registradas, mantiene el filtro de México/Latinoamérica sobre cada noticia y permite solo una publicación y autoriza expresamente habilitar el motor **en esta ejecución**. La fuente debe existir; la selección acotada permite probarla sin activar todas sus futuras publicaciones. El límite global de cinco por media hora, bloqueo, fechas, selección temática, imágenes y duplicados siguen aplicándose. No acepta cuerpos de artículos manuales, SQL ni URLs arbitrarias en la solicitud.

La ejecución puntual no cambia variables, no modifica las fuentes, no activa el cron y no garantiza una noticia si la fuente está vacía o sus artículos ya están publicados. La nota 167 anterior será duplicada por URL y no se volverá a publicar. `published:0` no cuenta como publicación de prueba. `trigger:operations-rss-run` identifica el método y `configurationPersisted:false` informa que no habilitó publicaciones futuras.

La versión 8 usa transporte Web en Workers; las versiones 7 y anteriores del descargador utilizaban Node DNS/sockets que no son el transporte soportado por este despliegue. `failures` identifica fase y categoría del fallo y `rejectReasons` distingue descartes. No declarar una causa HTTP exacta solo a partir de un contador agregado.

Un HTTP 400 `Unknown action` con health versión 6 indica que sigue ejecutándose la versión anterior; un 401 requiere corregir la vinculación del token del conector, no usar la credencial de cron. Tras una publicación, verificar la URL pública y el guid de motor `rss-editorial-v1:`. Ninguna publicación manual se usa como sustitución si falla.

El transporte Workers valida IPs públicas mediante DNS-over-HTTPS (Cloudflare/Google), mantiene HTTPS y revalida cada redirección, limita tiempo y bytes descomprimidos y usa el fetch de salida de Cloudflare. No usa sockets Node ni desactiva TLS. En Node se conserva la conexión a la IP pública validada; Workers no ofrece esa misma fijación de socket y utiliza las restricciones de salida pública de la plataforma además de la comprobación DNS. No se envían credenciales de publicación a fuentes o resolutores.
