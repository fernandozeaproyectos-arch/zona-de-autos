# Variables y configuración de lanzamiento

Nombres y finalidad, nunca valores reales en Git/chat/logs. La configuración local del workspace vive fuera del checkout y no se despliega automáticamente. `.env.example`/`config/*.env.example` son plantillas, no servicios conectados.

| Nombre                                                            | Uso y límite                                                                                                                                         |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| APP_ENV                                                           | development/staging/production, explícito. No demuestra aislamiento de cuenta/base.                                                                  |
| CMS_DATABASE_URL                                                  | PostgreSQL de servidor para CMS y lecturas; staging/producción exigen sslmode=verify-full. Inyectar mediante secretos del hosting y probar TLS real. |
| CMS_TEST_DATABASE_URL                                             | Solo pruebas, base aislada terminada en `_test`; nunca entregar a la web productiva.                                                                 |
| DATABASE_URL                                                      | Puerto de infraestructura/migración genérica sin --cms; no sustituye automáticamente CMS_DATABASE_URL.                                               |
| STORAGE_BUCKET                                                    | Interfaz pendiente de adaptador, no subida/storage activo por definirlo.                                                                             |
| RSS_ALLOWED_HOSTS                                                 | Lista exacta separada por comas, solo publishers autorizados. Vacío bloquea transporte externo; no modifica política de red del hosting.             |
| SEO_SITE_URL                                                      | Origen HTTPS canónico verificado. No acredita propiedad/DNS ni habilita indexación.                                                                  |
| SEO_INDEXING_ENABLED                                              | false en desarrollo/staging. true solo con production+origen válido y autorización de indexación.                                                    |
| CMS_BOOTSTRAP_EMAIL / NAME / PASSWORD                             | Solo CLI de bootstrap autorizado; no dejarlas en proceso web. No crear usuarios de demostración productivos.                                         |
| PLAYWRIGHT_MODULE / AXE_PLAYWRIGHT_MODULE / CHROMIUM_PATH         | Rutas de herramientas de prueba, no secretos ni variables del producto.                                                                              |
| TEST_BASE_URL / *_TEST_PORT / SCREENSHOT_DIR                      | Solo harness local: puertos loopback/evidencias. No configurar como destino productivo.                                                              |
| PG_DUMP_BIN / PG_RESTORE_BIN / PG_CLIENT_LIB                      | Herramientas locales del ensayo; clientes compatibles con servidor, fuera del repositorio.                                                           |
| PG_CLIENT_CONTAINER                                               | ID del servicio PG efímero de CI para usar sus clientes; no un servicio productivo.                                                                  |
| RECOVERY_REPORT_PATH / RELEASE_REPORT_DIR / DEPENDENCY_AUDIT_PATH | Salidas/entrada de evidencia local para la fase 18. No exponer backups o credenciales como assets públicos.                                          |
| CMS_LOCAL_PG_MODULE                                               | Helper opcional de desarrollo, dependiente del workspace. No es hosting de PostgreSQL.                                                               |

No VITE_* para secretos: son públicos. No se han definido claves de IA, pagos, ads, newsletter o CRM activas. Añadir una variable no autoriza un proveedor. Pausas, límites, publicidad de texto, consentimiento y recepción comercial se gestionan en tablas CMS con permisos/auditoría, no flags de cliente.

Para Lovable, confirmar que el secreto esté disponible en el **servidor** del runtime elegido y que `pg` pueda conectar con TLS; el ensayo Node local no garantiza bindings/TCP del proveedor. No introducir credenciales en URLs de frontend, formularios de lectores, commits o capturas. Reiniciar/promover una release solo por el procedimiento de hosting aprobado.
