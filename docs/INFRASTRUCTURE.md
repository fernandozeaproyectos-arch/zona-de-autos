# Base técnica · Fase 1

Actualización Fase 3: el CMS PostgreSQL y sus sesiones ya están implementados localmente. `scripts/migrate.mjs` utiliza pg en lugar de psql; la base CMS se selecciona con --cms y CMS_DATABASE_URL. El texto de fase 1 siguiente conserva el contexto inicial; consultar [CMS_PHASE3.md](CMS_PHASE3.md) para el arranque vigente y la evidencia actual.

Se mantiene React/TanStack/Vite y TypeScript estricto. No se migra de framework ni se reemplazan plugins del preset Lovable. La configuración añadida no conecta servicios ni despliega.

## Convenciones

- Rutas en `src/routes`, UI en `src/components/site`, lógica por dominio en `src/features`, puertos técnicos en `src/infrastructure`.
- Validar entradas en las fronteras; no usar `any` como contrato de negocio. Preferir tipos explícitos, errores tipados, transacciones e idempotencia. Reutilizar Zod existente al implementar formularios/API; el parser de entorno no necesita dependencias.
- Módulos sensibles terminan en `.server.ts`; el cliente nunca importa secretos o adaptadores de BD. No colocar credenciales en `VITE_*`. No registrar URLs de conexión, cuerpos, tokens ni errores crudos.
- Formato según `.prettierrc`, TypeScript según `tsconfig.json`. No editar rutas generadas.

## Desarrollo y staging

`.env.example` y `config/*.env.example` contienen solo nombres y ejemplos comentados. Copiar el ejemplo apropiado a `.env.local`, ignorado por Git, e introducir valores mediante mecanismo seguro. Vite carga archivos locales; scripts Node usan `node --env-file=.env.local ...` explícitamente. `parseServerEnvironment` exige APP_ENV válido, valida formato y recibe bindings del runtime, sin acceder a secretos globales durante importación.

Desarrollo y staging requieren BD, bucket, credenciales, colas y cuentas aislados; APP_ENV por sí solo no asegura aislamiento. Nunca usar una copia sin anonimizar de datos productivos. Staging necesita control de acceso y `X-Robots-Tag: noindex`; no se ha aprovisionado hosting ni aplicado ese encabezado. El destino de despliegue y proveedor siguen pendientes; no se inventaron claves ni conexiones.

## Datos, almacenamiento y trabajos

`DatabasePort`, `StoragePort` y `QueuePort` son interfaces, no servicios activos. Implementar adaptadores tras seleccionar proveedor. Al faltar configuración, lanzar `NotConfiguredError`; no devolver éxito simulado. Almacenamiento privado con URLs firmadas, validación MIME/tamaño, claves por entorno y acceso mínimo. Nunca usar nombre de archivo enviado por usuario como ruta confiable.

Migración aditiva `0001_infrastructure.sql`: tabla de trabajos y un índice; no implementa CMS. `scripts/migrate.mjs` usa psql, transacción, bloqueo advisory, ledger y checksum. Rechaza APP_ENV production y requiere `--confirm=development` o `--confirm=staging`. No incluir DATABASE_URL en argumentos del proceso. PostgreSQL/psql son requisitos para ejecutar migraciones; `--check` solo valida el manifiesto, no la sintaxis SQL ni idempotencia en un servidor.

Ejemplo, exclusivamente contra BD de desarrollo aislada con credenciales seguras ya suministradas:

```sh
node --env-file=.env.local scripts/migrate.mjs --confirm=development
```

APP_ENV no prueba que la URL apunte al entorno correcto: el operador debe verificar cuenta/base y privilegios antes de aplicar. En staging exigir TLS validado (libpq `sslmode=verify-full` y CA del proveedor). No ejecutar como superusuario. El rol runtime necesita permisos mínimos separados del rol de migraciones.

Cola propuesta sobre PostgreSQL: claim transaccional con `FOR UPDATE SKIP LOCKED`, lease token, reintentos acotados con backoff y estado dead al agotar intentos. Entrega al menos una vez: handlers idempotentes y ningún payload con secretos. Tabla preparada; workers y adaptadores no implementados.

## Registros, backups y recuperación

Logger JSON con eventos cerrados, timestamp y metadatos permitidos; excluye campos extras y datos de errores. Los logs heredados de SSR todavía requieren revisión de redacción antes de manejar datos privados. Retención inicial propuesta: 14 días, sin datos personales.

Backups futuros: snapshots automáticos diarios cifrados, PITR si disponible, retención 14 días, credenciales separadas y versionado de medios. Objetivos propuestos: RPO 24 h y RTO 4 h; no garantías actuales. Medir mediante restauración mensual a una BD aislada y comprobar conteos, integridad y referencias de medios. Alertar fallos y registrar responsable/fecha. No hay backups configurados hasta elegir y validar proveedor.

## Rollback

1. Pausar nuevos despliegues y consumidores del entorno afectado; identificar release y correlaciones.
2. Restaurar el artefacto anterior conocido, sin reescribir historia de la rama conectada a Lovable.
3. Mantener cambios de BD aditivos: código anterior debe tolerar la tabla nueva. No incluir down destructivo automático.
4. Si hay corrupción, restaurar backup a una base nueva, verificar integridad en staging y planificar cambio de conexión. No sobrescribir producción sin aprobación explícita.
5. Reanudar trabajos idempotentes tras reconciliar leases y duplicados; verificar `/`, 404, lectura autorizada y monitoreo.

Ensayo de rollback y restauración pendientes por falta de servicios. Ninguna migración se ejecutó.

## CI

`.github/workflows/ci.yml` instala herramientas fuera del checkout, usa lockfile congelado y ejecuta tests Node, manifiesto de migraciones, Vitest, tipos, build, lint y control de cambios generados. Token con lectura, timeout y cancelación de runs obsoletos. No despliega, no usa secretos productivos, no ejecuta migraciones. No usar pull_request_target para código de contribuciones. Configurar protección de rama en GitHub es una acción externa pendiente.

## Estado vigente de fase 18

Las afirmaciones históricas anteriores de ausencia de migraciones/CMS son contexto de fase 1: hoy hay 16 migraciones, servidor pg y cola PostgreSQL reales probados localmente. [Backups y recuperación](BACKUP_RECOVERY.md) registra pg_dump/pg_restore de 73 tablas, no servicio gestionado. [Runbook](RUNBOOK.md), [variables](ENVIRONMENT_VARIABLES.md) y [monitoreo](MONITORING.md) sustituyen instrucciones operativas antiguas. Hosting/staging/PITR/IAM/cron externo siguen pendientes. No producción.
