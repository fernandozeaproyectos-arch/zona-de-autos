# Avance de candidatos RSS: versión 15

Se elimina la revisión constante del mismo comienzo de la cola. Se mantiene el límite de 15 descargas de artículos por ejecución, el cupo de cinco publicaciones por ventana y el cron de cinco minutos: quitar todos los límites volvería a alargar el trabajo de segundo plano.

Después de ordenar por relevancia y fecha, el planificador:

1. Quita candidatos de URL canónica repetida antes de asignar descargas.
2. Separa los candidatos con referencia explícita a México, a Latinoamérica y los extractos sin ubicación (estos últimos siguen necesitando región válida en el artículo completo).
3. Reserva el candidato más reciente de cada grupo y rota el resto usando el número de ventana de cinco minutos, sin depender de memoria del Worker ni una migración.
4. Intercala hasta tres candidatos mexicanos, uno latinoamericano y uno sin región por ronda. Los grupos vacíos ceden su espacio. Así el grupo de prioridad más alta no consume todas las oportunidades con rechazos repetidos.

Los duplicados ya publicados se siguen omitiendo antes de consumir una descarga. La validación de contenido completo, fechas, portada y región permanece. No se alteraron artículos existentes ni se creó una publicación manual para aparentar una ejecución automática.

`summary` ahora incluye `candidatesAvailable`, `articleAttempts` y `skipped: "candidate_batch_limit"` cuando se detiene por ese tope. Las trazas incluyen esos contadores. El conector informa `rssCandidateRotation: true` en versión 15 tras publicar.

## Verificación

Pruebas de cobertura de una cola de 60 elementos bajo un presupuesto de 15, distribución regional, deduplicación de candidatos y una prueba del motor completo: un primer turno rechaza quince artículos y el turno siguiente alcanza y publica una nota válida que antes quedaba fuera del lote. Las pruebas usan servicios simulados; no demuestran una publicación del cron en producción.

Publicar esta versión en Lovable. Conservar el cron ID 1 y waitUntil. Revisar el resumen del turno siguiente. La rotación permite avanzar por una cola estable; cambios en los feeds y el presupuesto de tiempo pueden alterar el recorrido. No se implementa un checkpoint durable ni se garantiza un número fijo de publicaciones si no hay material válido.
