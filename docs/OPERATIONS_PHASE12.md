# Fase 12 · Programación y observabilidad

Fecha: 2026-11-03, America/Bogota. Alcance: calendario, ejecución y observabilidad del motor existente. No incluye generación de Prompt 10, despliegue, alta de fuentes reales ni contratación de proveedores.

## Estado inspeccionado y decisiones

Se revisaron estado Git, documentos `/docs`, CMS, permisos, guard de calidad, worker RSS, migraciones, scripts, tests y CI antes de editar. Existían cambios locales de fases anteriores; se conservaron. Stack actual React/TypeScript/TanStack Start, PostgreSQL y Node 24. Se aprovecha PostgreSQL como cola durable; no se añade Redis, proveedor IA ni dependencia. Se conserva el logo y la navegación pública.

Ya existían programación CMS y worker RSS separados. Faltaban control global compartido, presupuesto, calendario central y métricas consolidadas. Ahora la publicación manual, el worker CMS, el botón de procesar vencidos y los scripts pasan por el mismo control de operación y QA. Los scripts anteriores siguen funcionando; usar un solo supervisor principal para simplificar operación.

## Operación

- Panel privado `/admin` → **Operación y calendario**. Editor puede consultar; administrador/superadministrador cambian controles, reprograman, reconocen alertas y reintentan fallos transitorios. El rol se vuelve a consultar en servidor, no se acepta el del navegador. Todas las mutaciones HTTP mantienen sesión y CSRF del CMS.
- Configuración versionada e inmutable, motivo obligatorio y concurrencia optimista. Zona inicial America/Bogota; permite America/Mexico_City. Horas locales, días ISO 1–7 y ventanas que cruzan medianoche referidas al día de inicio. Inicio=fin permite todo el día habilitado.
- Techo inicial **40 ediciones/día**, lote 20; configurable 0–200/día. El objetivo 20–40 es capacidad piloto, nunca mínimo ni cuota. El ciclo no crea borradores ni inventa hechos. Solo publica revisiones aprobadas, con QA humano vigente, fuentes/derechos y permisos revalidados. Una nueva edición publicada también consume capacidad.
- RSS: 5 trabajos/ciclo, 5.000 intentos/día iniciales; configurables. Se mantienen ETag/Last-Modified, idempotencia, timeouts, leases, tres intentos/backoff y límites por host existentes. El límite cuenta despachos reales, incluidos fallidos; encolar no consume cupo. La allowlist de salida sigue vacía salvo configuración externa autorizada.
- Presupuesto inicial **USD 0/día** impide nuevas reservas IA. No bloquea publicación de contenido ya aprobado que no realiza llamadas pagadas. El presupuesto es un límite, no una estimación de factura ni configuración de un proveedor.

## Pausa y garantías

La pausa global bloquea nuevos despachos RSS, reservas IA y publicaciones manuales/programadas. No borra jobs, programaciones ni borradores; aprobar y programar sigue permitido. Los trabajos RSS que reservaron despacho antes de confirmarse la pausa pueden terminar y persistir resultados, revalidando sus derechos: pausa con drenaje, no aborto de red.

La fila de control se bloquea durante cada publicación hasta su commit. Guardar la pausa espera una publicación que ya esté confirmándose; después de confirmar la pausa no se admite otra. Reanudar permite procesar pendientes manteniendo horario, techo, derechos y QA. Un pendiente detenido por horario/cupo/pausa no consume intento ni pierde aprobación. No se promete publicación inmediata ni disponibilidad externa.

Cola de publicaciones: intención única por artículo/revisión/fecha y solo una intención activa por artículo. Editar, retirar programación o cambiar estado cancela la intención obsoleta conservando historial. Reprogramar genera la nueva intención. El worker reconcilia programaciones preexistentes antes de procesar. Registro inmutable de publicaciones con revisión única evita efectos duplicados ante concurrencia/reintentos. La migración incorpora los snapshots públicos existentes con `origin=observed_legacy`, fecha existente y actor desconocido (`NULL`), sin inventar quién publicó. Revisiones antiguas retiradas antes de esta migración no se reconstruyen.

Una transacción por publicación; selección `FOR UPDATE SKIP LOCKED`. El orden de bloqueos de calidad y operación es compartido con publicación manual. Fallos de calidad devuelven el artículo a requiere verificación y finalizan el job fallido. SQLSTATE 40001/40P01/57014 dentro del intento permite backoff 30, 60… segundos, máximo 3 intentos iniciales (configurable 1–5). Tras agotar, administrador puede reintentar si la programación sigue vigente; el contador histórico nunca se reinicia. Otros errores requieren diagnóstico; no hay botón para dispensar calidad. Si falla la conexión o el commit, se conserva la transacción durable o se revierte: siguiente ciclo consulta la cola/registro, sin asumir éxito.

## Cron y ejecución segura

```sh
# Con entorno privado ya inyectado por el supervisor/gestor de secretos:
node scripts/operations-tick.mjs
# Alternativa de desarrollo/proceso supervisado; intervalo configurable:
node scripts/operations-tick.mjs --watch
```

`config/operations.crontab.example` es un ejemplo seguro de cron cada minuto; no instala cron ni contiene credenciales. En cron la cadencia la fija el scheduler externo; `pollIntervalSeconds` gobierna `--watch`, el worker RSS continuo y el umbral de ausencia de señal. Mantener ambas cadencias alineadas. Producción/staging requieren servicio Node con acceso PostgreSQL TLS y salida autorizada, no asumir que un worker web admite procesos cron persistentes. No se configuró ningún scheduler gestionado ni se ejecutó despliegue.

El ciclo toma un advisory lock de sesión; ciclos superpuestos responden `busy` sin ejecutar tareas. PostgreSQL libera el lock al perder conexión. Heartbeat real con inicio, fin, estado, duración y contadores de recuperados/encolados/procesados/publicados. SIGINT/SIGTERM termina el ciclo en curso y cierra el pool; no abandona voluntariamente una transacción a mitad. Un cierre forzado deja leases recuperables de RSS y transacciones de publicación atómicas. Si la base está caída no puede registrar su propio fallo: stderr neutro y alerta por señal obsoleta cuando se vuelva a consultar/evaluar con base accesible.

## Métricas verificables y alertas

GET del panel es solo lectura y toma snapshot consistente. Botón actualizar vuelve a consultar; no fabrica métricas ni ejecuta ingestas. Calendario de 31 días desde fecha seleccionada, zona visible, hasta 1.000 programados y 1.000 publicaciones; cola muestra últimos 100 trabajos y últimos 20 ciclos. Reprogramación valida versión, fecha futura, aprobación y QA. La retirada de programación sigue disponible mediante estados del editor CMS.

| Dato                                          | Fuente / alcance                                                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Feeds activos                                 | `rss_feeds`, activos y autorizados                                                                                  |
| Detectadas                                    | `rss_items`, identidad única acumulada                                                                              |
| Agrupadas                                     | Eventos distintos con miembros persistentes                                                                         |
| Descartadas                                   | Decisión manual vigente o último score; no sumar con entradas RSS                                                   |
| Borradores/verificación/aprobados/programados | Estado actual CMS                                                                                                   |
| Publicadas                                    | Artículos con puntero a edición publicada; visibilidad pública depende también de derechos                          |
| Publicadas hoy                                | Ediciones únicas del registro de publicación, fecha en zona configurada; incluye legacy observado                   |
| Fallos                                        | Jobs RSS fallidos, jobs publicación fallidos y ciclos fallidos por separado; históricos, no una suma sin duplicados |
| Latencia RSS media/p95                        | `rss_runs.duration_ms`, todos los intentos registrados; sin muestras = no disponible                                |
| Demora programada                             | Diferencia entre publicación efectiva y fecha programada de cada edición registrada                                 |
| Tokens/costo/latencia IA                      | Solo recibos internos confirmados; sin recibos, latencia no disponible y suma registrada cero                       |
| Costo IA por edición de hoy                   | Costo IA registrado hoy / ediciones publicadas hoy; sin denominador = no disponible. No atribución individual       |
| Infraestructura / costo total por nota        | No instrumentado: no disponible, nunca costo cero supuesto                                                          |

Alertas persistentes en panel: pausa, errores consecutivos de fuentes, fuentes sin lectura exitosa reciente, publicaciones fallidas, último ciclo fallido o sin señal, presupuesto consumido+reservado al 80/100 %, techo diario alcanzado. Sin ejecución previa se muestra que el ciclo nunca corrió. Repetir evaluación del mismo evento no duplica alerta ni incrementa ocurrencias; nuevo evento reabre, reconocimiento conserva causa hasta resolverse. Historial de apertura/reapertura/reconocimiento/resolución inmutable. Reconocer requiere motivo. Evalúa el ciclo o el botón explícito; no hay notificaciones externas, entrega garantizada ni monitor fuera de la app configurados.

## Contrato de presupuesto IA y costos

`budget.server.ts` ofrece reserva idempotente por clave, liberación y recibo inmutable/idempotente de adaptador. Serializa presupuesto, suma gasto del día más reservas activas y expira reservas a los 15 minutos. Un recibo tardío o superior a estimación se registra aunque exceda techo; esconderlo falsearía la factura. Una clave/recibo conflictivo se rechaza. USD en enteros de millonésimas; evita acumulación monetaria con flotantes. UI convierte USD a enteros.

Este contrato **no invoca modelos** ni autoriza por sí solo una llamada. No existe endpoint para fabricar consumo desde el panel. Un futuro adaptador debe comprobar estado/expiración/pausa al despachar, usar claves idempotentes del proveedor cuando existan, registrar exclusivamente recibos confiables y limitar tokens/reintentos. No repetir ejecución por recibir de nuevo una reserva ya liquidada/liberada. Reservas no equivalen a comprobantes. No se promete evitar excedente si el proveedor factura más que lo reservado o llegan recibos tardíos.

Sin nuevas dependencias o servicios: costo contratado adicional en esta fase USD 0; factura real de infraestructura no accesible. Para dimensionar 20–40/día durante 30 días: 600–1.200 notas potenciales, solo con calidad suficiente. Escenario ilustrativo de 4.000 tokens entrada +1.000 salida/nota y 30 % reintentos: 3,12–6,24 M entrada y 0,78–1,56 M salida/mes. A tarifas hipotéticas USD 0,25/2 por millón: USD 2,34–4,68/mes; a USD 3/15: USD 21,06–42,12. No son precios vigentes ni modelos contratados; excluyen embeddings, búsquedas, imágenes, licencias y revisión humana. Infraestructura orientativa previa USD 7–158/mes, no cotización verificada. Ajustar presupuesto con precios oficiales y recibos de staging antes de habilitar un proveedor.

## Archivos de esta fase

Nuevos: `database/migrations/0011_operations.sql`; `src/features/operations/{policy.ts,guard.server.ts,service.server.ts,budget.server.ts,runner.server.ts}`; `src/components/cms/operations-panel.tsx`; `scripts/operations-tick.mjs`; `config/operations.crontab.example`; `src/test/operations-policy.test.ts`; `tests/operations.integration.test.mts`; `tests/helpers/operations-browser.mjs`; este informe.

Modificados: `src/features/cms/service.server.ts` (cola/guard/registro/worker), `src/features/cms/http.server.ts` (API autenticada), `src/features/rss/worker.server.ts` (guard/despachos/lote), `scripts/rss-poll.mjs` (intervalo), `src/components/cms/{cms-panel.tsx,cms.css}` (acceso/estilos), `scripts/check-rss.mjs` (navegador), `.github/workflows/ci.yml` (integración), documentos ARCHITECTURE, IMPLEMENTATION_PLAN, EDITORIAL_WORKFLOW, DATABASE_SCHEMA, DECISIONS, RISK_MATRIX, AUDIT_LOG y VALIDATION (actualización de esta fase). No se modifican migraciones 0001–0010 ni package/lockfile durante esta fase.

## Validación y comandos

Inspección: `git status --short`, `rg --files`, lecturas de `/docs`, migraciones, CMS/RSS/QA, panel, scripts y CI. Formato con Prettier solo sobre archivos de esta fase. Credenciales locales inyectadas mediante `--env-file=/workspace/.onboarding-tools/cms-runtime/development.env`; fuera del repositorio, sin imprimir valores.

- `npm run test`: 75 pruebas unitarias/componentes correctas, incluidas 4 de reloj/horarios/backoff y validación de límites.
- `node --env-file=<archivo privado> tests/operations.integration.test.mts`: PostgreSQL real, esquema aislado de base `_test`; 13 casos, sin omisiones. Migración sobre snapshot público previo sin inventar actor; ciclo vacío sin fabricar artículos; roles/CSRF; pausa manual+worker+RSS; cola/reprogramación; 40 ediciones exactas en concurrencia; bloqueo QA; error transitorio/backoff/reintento; reservas concurrentes/recibos idempotentes/alertas; cron superpuesto; GET sin mutaciones. Datos y recibos sintéticos exclusivamente en esquema eliminado al terminar.
- Regresiones PostgreSQL: CMS 14, portada 11, RSS 14, agrupación 8, fichas 9, glosario 9 y calidad 9, correctas.
- `tsc --noEmit`, `npm run build`, `npm run lint`: correctos. Lint conserva 6 advertencias previas Fast Refresh; build conserva advertencias de configuración/deprecación previas, sin cambiar plugins. Compilar no despliega.
- `scripts/check-rss.mjs` con Playwright/Chromium/axe: RSS, acontecimientos, fichas, glosario y nueva operación correctos; 390/1440 px sin desbordamiento y sin infracciones axe en alcance WCAG usado. Pausa/resume, límites y presupuesto persistidos, reconocimiento de alerta, heartbeat real y calendario vacío. Inspección visual de captura móvil. Capturas fuera del checkout: `/workspace/artifacts/zona-de-autos/phase12/`. Axe no equivale a certificación completa.

- `node --env-file=<archivo privado> scripts/migrate.mjs --cms --confirm=development`, repetido: ambas ejecuciones correctas, 11 migraciones en desarrollo. No se ejecuta contra producción.
- `node --env-file=<archivo privado> scripts/operations-tick.mjs`: estado completed, recovered=0, enqueued=0, processed=0, published=0. No genera contenido ni abre conexiones a feeds sin trabajo autorizado.
- `node tests/infrastructure.test.mts` (3), `node tests/navigation.test.mts` (2), manifiesto `scripts/migrate.mjs --check` y `git diff --check`: controles complementarios.

Incidencias: el intento de arrancar PostgreSQL con helper terminó antes de ejecutar tareas; la instancia local ya permitió todas las pruebas, no se restauraron ni borraron datos. Primera prueba concurrente detectó inversión de bloqueo calidad/operación; se corrigió el orden y repitió con éxito. Ningún bloqueo se dispensó para hacer pasar pruebas.

## Rollback y riesgos operativos

Antes de operar staging: backup y restauración ensayada, rol SQL restringido, migraciones aditivas, fuentes autorizadas, supervisor, precios/presupuesto y vigilancia externa. No se publica ni migra producción en esta entrega.

Para rollback: activar pausa, detener scheduler/RSS/publicador y esperar drenaje; exportar/controlar cola, ledger, configuración y auditoría; respaldar BD; desplegar corrección hacia delante preferentemente. No ejecutar DROP/DOWN ni borrar historial. Volver a binario anterior elimina estos guards: mantener publicación y workers deshabilitados también fuera de la app mientras dure ese rollback. Al volver a versión compatible, reconciliar cola, comprobar QA/derechos, revisar pendientes fallidos y reanudar con límites bajos. Nunca reinsertar publicaciones completadas como pendientes.

Riesgos pendientes: capacidad 40/día verificada funcionalmente, no prueba de carga de infraestructura real; latencias del laboratorio no SLA; no generador IA/proveedor/cron externo/monitor externo; caída total de BD impide dashboard y alertas internas; revisión humana y relevancia no se reducen a score; reintentos no garantizan entrega ante caída prolongada; recibos tardíos pueden exceder presupuesto; falta política de retención/particionado para historial creciente. Matriz ampliada en RISK_MATRIX.md.
