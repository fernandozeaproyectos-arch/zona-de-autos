# Cambio solicitado: cada cinco minutos

La versión 14 usa una cadencia objetivo `*/5 * * * *`, 24/7, y ventanas fijas de cinco minutos para el cupo de hasta cinco artículos. Una publicación de la ventana anterior no consume el cupo siguiente. Se conserva el cron ID 1, el trabajo en segundo plano, el bloqueo, los blogs y la deduplicación.

`src/portal/rss-cadence.ts` es la configuración compartida del motor y del diagnóstico. `health.schedule` describe la cadencia objetivo del código, no una lectura del programador administrado; `schedulerStatus` sigue sin afirmar observación del cron.

## Pendiente en Lovable

Publicar estos cambios y actualizar el calendario del job existente ID 1 a `*/5 * * * *`, sin crear uno adicional. El entorno Codex no dispone de una herramienta para modificar ese programador ni del secreto administrado; no se ha aplicado el calendario remoto desde aquí. Usar la instrucción preparada en `operations/CAMBIAR-CRON-5-MINUTOS.txt`.

Después comprobar el calendario real, una aceptación 202 y el resumen final de una ejecución programada. Cambiar los metadatos del motor no cambia por sí solo la frecuencia de llamadas. No se ejecutó una ingesta manual para presentarla como prueba de la nueva frecuencia.

Los documentos anteriores y evidencias con referencias a 30 minutos reflejan la configuración histórica. No ejecutar `operations/activate-rss.sql`: sigue siendo material legado.
