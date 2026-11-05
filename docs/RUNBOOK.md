# Runbook de Zona de Autos

Fecha: 2026-11-05, America/Bogota. Estado: **NO-GO productivo**. Este documento prepara acciones; no acredita un hosting, cron, backup gestionado o proveedor conectado. Ver [auditoría](RELEASE_AUDIT_PHASE18.md) y [checklist](LAUNCH_CHECKLIST.md).

## Diagnóstico GitHub/Lovable

El checkout partió de `edadc26` en rama local `work`. Las fases quedaron locales. El `main` remoto leído era `9a88577`, con logo/favicon, sin el CMS o las migraciones. «In sync» en Lovable compara su copia con GitHub, no con este workspace. Un commit local no sincroniza Lovable y GitHub no instala una BD.

1. Revisar candidato y diferencias contra `origin/main`, preservando el logo/favicon remoto. No force-push/rebase de historia publicada.
2. Obtener autorización específica para subir o fusionar en la rama conectada. La autorización para consultar dependencias no autoriza push ni despliegue.
3. Tras el push autorizado comprobar SHA en GitHub y Lovable → Git → Re-check; comprobar que README y `database/migrations` estén presentes. Subir solo a una rama de revisión no cambia el `main` conectado hasta su merge/switch autorizado.
4. Validar qué automatizaciones ejecuta la rama. El workflow de este repo comprueba, no despliega; las automatizaciones de hosting siguen pendientes de verificar.
5. Configurar la BD alojada aparte, con secretos de servidor. No copiar la contraseña/base local del workspace a GitHub o Lovable. Que la portada aparezca no prueba persistencia de CMS.

## Preparación en staging (no ejecutada)

Confirmar proveedor/región/runtime, dominio de staging con acceso restringido, compatibilidad del preset Cloudflare actual con `pg`/TLS/secrets del proveedor, base aislada, rol de migración y runtime separados, almacenamiento/medios y costos autorizados. No migrar framework/hosting/base por iniciativa del operador. El ensayo Node del worker compilado no prueba el runtime remoto de Cloudflare/Lovable.

- Inyectar variables de [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md), sin VITE_ para secretos.
- APP_ENV=staging; SEO_INDEXING_ENABLED=false; fuentes externas/publicidad/recepción comercial/pagos/modelos apagados hasta autorización independiente.
- Tomar backup gestionado verificable antes de cambios. Verificar cuenta/base/región y privilegios, no solo APP_ENV.
- Con URL de staging y TLS verify-full ya suministrada por mecanismo seguro:

```sh
node --env-file=/ruta/segura/staging.env scripts/migrate.mjs --cms --confirm=staging
node --env-file=/ruta/segura/staging.env scripts/migrate.mjs --cms --confirm=staging
```

No cambiar APP_ENV a development para eludir el bloqueo de migraciones productivas. Producción requiere procedimiento revisado específico del proveedor y autorización expresa; este CLI la rechaza.

Dar de alta la cuenta responsable solo con datos/contraseña autorizados mediante `cms-bootstrap.mjs` en un entorno aprobado. Sus variables CLI se eliminan antes de arrancar la web; no crear un usuario público de demostración. Verificar sesión, cinco roles, QA independiente, edición/persistencia, fuentes y medio autorizado. No usar fixtures de tests como noticias de staging abierto o producción.

## Operación normal

El CMS exige revisión humana. RSS detecta/normaliza/agrupa; no hay generador operativo de notas. El asesor de Zona IA es extractivo con citas. Cualquier proveedor generativo necesita selección/contrato, presupuesto, evaluación factual y autorización; no activar publicación sin revisión.

Configurar scheduler gestionado solo tras revisar las rutas, usuario, secretos y límites. El ejemplo `config/operations.crontab.example` no instala cron. El ciclo debe emitir heartbeat en el panel; encolar no significa haber leído una fuente.

```sh
# En entorno autorizado, con acceso real a publishers permitidos:
node --env-file=/ruta/segura/staging.env scripts/operations-tick.mjs
# Limpieza: confirmar la política/retención antes de instalar ejecución diaria.
node --env-file=/ruta/segura/staging.env scripts/community-cleanup.mjs --confirm=staging
node --env-file=/ruta/segura/staging.env scripts/business-cleanup.mjs --confirm=staging
```

Los scripts de limpieza bloquean producción; no eludir el guard. Antes de lanzamiento diseñar su ejecución productiva aprobada, con backup/retención/borrado y monitorización. Es una dependencia pendiente, no un servicio activo. Newsletter, publicidad externa, pagos y CRM siguen sin proveedor. Campañas propias/recepción comercial requieren autorización y aviso reales antes de habilitarse.

## Incidente y pausa

1. Anotar hora Bogotá/UTC, correlación y alcance sin copiar cuerpos, correos, tokens o URLs de conexión.
2. Pausar Operación desde cuenta administradora; si la web no responde, detener scheduler en el control del hosting autorizado. No asumir que un flag sin proceso detenido detiene solicitudes ya en vuelo.
3. Para incidente de analítica, pausar recepción; deshabilitar consultas comerciales y cerrar campañas si procede. Mantener endpoints de borrado disponibles.
4. Retirar fuente/medio afectado y comprobar proyección pública, fichas, búsqueda y sitemap en siguiente petición. Revisar caché externo.
5. Revisar monitoreo/logs con acceso restringido. F18-01 deja categoría/estado/posiciones numéricas, sin mensajes/causas arbitrarios. Usar correlación y reproducción controlada para detalle, nunca volver a habilitar logging de secretos.

## Rollback de aplicación

El `HEAD` original era una web en blanco, no una release editorial previa válida. No se ensayó downgrade a una versión productiva anterior inexistente. Antes de lanzar guardar artefacto inmutable aprobado, SHA, variables versionadas (sin valores en Git) y procedimiento de promoción del proveedor.

- Pausar nuevas escrituras/trabajos; revisar compatibilidad de revisiones/afiliación/metodología/consentimientos del esquema actual con el artefacto elegido.
- Restaurar un artefacto conocido en una instancia nueva y verificar su digest. Mantener migraciones aditivas; no hacer DROP/down o editar ledger.
- Validar `/`, artículo autorizado, assets, login, permisos, 404, robots de staging, errores 503 honestos y ausencia de seguimiento sin permiso.
- Cambiar tráfico/conexión solo tras aprobación y validación. Reanudar trabajos y reconciliar idempotencia, no reproducir pagos/modelos/publicaciones a ciegas.

El ensayo local sí restauró el mismo artefacto tras quitar su entrypoint y recuperó conexión desde una BD inaccesible hacia una restaurada. [Cobertura precisa](BACKUP_RECOVERY.md).

## Restablecimiento tras pérdida de datos

Restaurar **a destino nuevo y restringido**, nunca encima de producción. Mantener scheduler y recepción/campañas cerrados. Preservar y volver a aplicar revocaciones de fuentes, cancelaciones y solicitudes de borrado posteriores al snapshot antes de abrir tráfico. Restaurar bytes exactos puede resucitar datos retirados: el hash no acredita consentimiento/licencia actuales.

Hace falta un registro de revocaciones/borrados y política de backups independiente del snapshot; no está aprovisionado. Si no puede reconciliarse, mantener cerrado y pedir decisión explícita, sin anunciar recuperación completa. Reprovisionar grants/roles/TLS, rotar credenciales expuestas y validar storage/versiones. El dump local sin owner/ACL no prueba restauración de IAM/roles de proveedor.

## Autorización de lanzamiento

Usar [LAUNCH_CHECKLIST.md](LAUNCH_CHECKLIST.md). Hace falta aprobación de release/destino concretos y acciones específicas: push/sincronización, despliegue, migración, activaciones comerciales/PII/fuentes/IA y presupuesto no son la misma aprobación. No hay autorización productiva otorgada en esta conversación.
