# Backups, recuperación y rollback

Fecha: 2026-11-05, America/Bogota. Backups gestionados, PITR, cifrado/retención remotos y restauración de hosting **no configurados ni verificados**. El ensayo de fase 18 utiliza únicamente PostgreSQL local y datos originales de prueba aislados.

## Ensayo realizado

`scripts/check-recovery.mjs --confirm=development` exige APP_ENV development, conexión loopback y base `_test`. Crea dos bases nuevas con nombres aleatorios `_test`; no modifica desarrollo. Solo las bases creadas por el ensayo se eliminan al terminar. No otorga permisos: exige capacidad CREATEDB ya disponible. Los binarios de dump/restore se suministran por PATH o PG_DUMP_BIN/PG_RESTORE_BIN; PG_CLIENT_LIB permite herramientas extraídas localmente. Contraseñas van en env del proceso, no en argumentos o logs.

En CI, PG_CLIENT_CONTAINER selecciona el servicio PostgreSQL efímero del job y usa sus clientes por socket Docker local explícito; no crea contenedores ni usa otro daemon/credencial. No se ensayó localmente el daemon de GitHub; sí los binarios nativos equivalentes 18.6.

Pasos reales:

1. Aplicación/repetición del ledger de 16 migraciones y creación de publicaciones/vehículos/fuentes/QA originales `_test`, historial, auditoría y una revisión programada con aprobación independiente.
2. Pausa global persistida, snapshot de las 73 tablas y estado de secuencias.
3. `pg_dump` 18.6, formato custom, sin owner/ACL. Archivo temporal 0600, directorio privado; checksum SHA-256. Una modificación posterior al backup demuestra que el snapshot no es una consulta en vivo.
4. `pg_restore --exit-on-error` en otra base vacía, comparación exacta por tabla de conteos/SHA-256 y secuencias; lectura de artículo/vehículo, evidencias e historial, autenticación y trigger inmutable.
5. Pausa restaurada conserva la cola sin publicar; reanudar publica una revisión aprobada una sola vez y repetir produce cero publicaciones.
6. Conexión fallida devuelve unavailable; seleccionar la BD restaurada recupera lectura. Repetir migraciones contra restaurada no cambia ledger.
7. Copia y verificación hash de un PNG sintético original local; no es backup de un bucket o fotografía externa real.

Último ensayo inicial: dump 218.555 bytes, backup 103 ms, restore 484 ms. Medición de un fixture pequeño local, no SLA de producción. RPO observado: snapshot exacto; cambios posteriores no incluidos. Objetivos propuestos RPO ≤24 h y RTO ≤4 h **pendientes de validar** con proveedor, tamaño real, medios y reconciliación. El reporte final puede actualizar tiempos en el artefacto `recovery.json`.

## Artefactos de aplicación

`check-release.mjs` construye con credenciales sintéticas para detectar inlining, registra SHA-256 por archivo, empaqueta el candidato, elimina entrypoint en copia desechable y restaura a directorio nuevo. Digests idénticos prueban el roundtrip del **mismo** candidato. No demuestra downgrade compatible a una release anterior completa: el Git anterior contiene una web en blanco. `check-built.mjs` ejecuta el fetch handler Cloudflare compilado en adaptador Node local, con assets/hash, SSR PostgreSQL, login y accesibilidad; no acredita compatibilidad del hosting remoto.

## Política que debe implementarse antes de producción

- Proveedor/rol de backup separado, cifrado en reposo y transporte, llaves/rotación, logs de acceso, almacenamiento/versionado de medios y prueba de descarga.
- Snapshots diarios y PITR si disponible, retención propuesta 14 días y alertas de fallo. Costos y límites de proveedor por aprobar; no se presupone plan gratuito.
- Ensayo mensual con tamaño/carga reales a entorno aislado; registrar inicio/fin, SHA, versión PG, tablas, secuencias, permisos/roles, medios y prueba de aplicación.
- Registro independiente para bajas/revocaciones/erasure posteriores al snapshot. Hasta resolverlo, no reabrir una restauración con PII/consentimientos antiguos. No afirmar que borrar base activa borra backups históricos automáticamente.
- Backup antes de migraciones, mecanismo transaccional de ledger, checksum y rol migrador separado. Nunca cambiar APP_ENV para ejecutar contra producción un CLI diseñado para desarrollo/staging.
- Validación por otra persona y aprobación antes de cambio de conexión/tráfico, purga de datos reales o restauración sobre un destino existente.

## Cobertura no verificada

PITR/WAL gestionado, pérdida total de región, encryption/KMS, IAM real, restore de bucket/CDN, failover de proveedor, RTO/RPO productivos, recuperación de facturación/modelos/proveedores inexistentes y limpieza de backups con PII. Son bloqueos o pendientes explícitos, no resultados aprobados.
