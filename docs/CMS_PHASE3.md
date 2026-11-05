# CMS y flujo editorial · Fase 3

Entrega: 2026-11-03 (America/Bogota). Alcance: CMS editorial privado, sin despliegue ni cambios de producción. Se inspeccionaron AGENTS, estado Git y docs antes de implementar. Se preservaron portada, ocho áreas, tema, logotipo y prueba de rutas existentes.

## Qué funciona

- `/admin`: inicio de sesión real, listado de artículos según permisos y editor estructurado de párrafos, subtítulos, listas, citas y referencias de imágenes.
- PostgreSQL: artículos, autores, categorías, etiquetas, fuentes, medios externos, revisiones, sesiones, usuarios, estados y auditoría.
- Borradores persistidos en servidor; nuevas revisiones inmutables al guardar; control de concurrencia por lock_version. Una edición obsoleta recibe 409 y no sobrescribe contenido.
- Previsualización privada con renderizado React de texto, sin ejecutar HTML almacenado. El historial permite consultar las versiones anteriores y los eventos con actor y fecha.
- Estados: borrador, requiere verificación, aprobado, programado, publicado y archivado. La aprobación corresponde a una revisión exacta y debe hacerla otra persona distinta de quien guardó esa revisión.
- Publicar fija published_revision_id; editar después conserva esa versión publicada y elimina la aprobación del nuevo borrador. Archivar retira el puntero público y conserva historial.
- Fuentes pendientes/verificadas, licencias, atribución y texto alternativo. El revisor comprueba los derechos manualmente; el sistema no certifica licencias ni consulta fuentes automáticamente.
- Gestión de usuarios/roles y activación. Cada cuenta tiene una ficha de autor editable según permisos.

Publicar en esta fase modifica exclusivamente el estado editorial en la BD configurada. La portada pública conserva sus estados vacíos: las páginas públicas de artículos y su conexión al CMS pertenecen a una fase posterior. No se publicó contenido en la web de producción.

## Roles y autorización

| Capacidad                                          | Superadministrador | Administrador | Editor | Redactor                   | Colaborador |
| -------------------------------------------------- | ------------------ | ------------- | ------ | -------------------------- | ----------- |
| Crear y editar borrador propio                     | Sí                 | Sí            | Sí     | Sí                         | Sí          |
| Ver/editar artículos ajenos                        | Sí                 | Sí            | Sí     | No                         | No          |
| Enviar borrador propio a verificación              | Sí                 | Sí            | Sí     | Sí                         | Sí          |
| Retirar de verificación a borrador propio          | Sí                 | Sí            | Sí     | Sí                         | Sí          |
| Aprobar revisión de otra persona                   | Sí                 | Sí            | Sí     | No                         | No          |
| Publicar, programar y archivar                     | Sí                 | Sí            | Sí     | No                         | No          |
| Registrar fuentes/medios                           | Sí                 | Sí            | Sí     | Sí (fuentes sin verificar) | No          |
| Verificar fuentes y gestionar categorías/etiquetas | Sí                 | Sí            | Sí     | No                         | No          |
| Editar autor propio                                | Sí                 | Sí            | Sí     | Sí                         | Sí          |
| Editar otros autores                               | Sí                 | Sí            | Sí     | No                         | No          |
| Crear/modificar cualquier rol                      | Sí                 | No            | No     | No                         | No          |
| Gestionar editor/redactor/colaborador              | Sí                 | Sí            | No     | No                         | No          |

No se puede desactivar o degradar al último superadministrador activo. Un administrador no puede modificar administradores o superadministradores. Cambiar rol o activación revoca las sesiones. El navegador no decide los permisos: cada petición obtiene la identidad desde una sesión opaca y el servicio vuelve a consultar rol/activación en la BD, dentro de la transacción. Enviar un rol o autor ajeno en el payload no concede privilegios.

## Sesiones y seguridad implementada

Contraseñas scrypt-v1 con sal aleatoria, N=32768, r=8, p=3; mínimo 12 caracteres. Sesiones de 8 horas con token aleatorio de 256 bits, solo digest SHA-256 en BD, cookie HttpOnly y SameSite=Strict. Secure fuera de desarrollo o con HTTPS. No hay registro público ni credenciales de demostración en código.

POST exige Origin exacto y rechaza sec-fetch-site cross-site; entradas Zod estrictas, SQL parametrizado, límite de cuerpo de 1,5 MB y errores públicos sin credenciales. Bloqueo por cuenta tras 5 fallos durante 15 minutos; usuario desconocido también realiza derivación de contraseña para reducir diferencias de tiempo. No hay SSO, MFA, recuperación por correo ni invitaciones simuladas. Antes de exponer el CMS públicamente, configurar limitación de tráfico en el borde y el ciclo de recuperación de cuentas según el proveedor elegido.

API con Cache-Control no-store; `/admin` añade noindex, nofollow, no-store y protección contra framing. Las rutas no son secretas: el control de acceso real está en la API. Los logs de indisponibilidad usan eventos permitidos, no URLs, contraseñas, cuerpos ni errores crudos de PostgreSQL.

## Arranque de desarrollo

La máquina tiene Node 24 y PostgreSQL 18.6 local, instalado fuera del checkout mediante embedded-postgres 18.6.0-beta.19. El wrapper se usa solo para desarrollo/pruebas; no es un proveedor de staging. Los archivos de datos y credenciales están en `/workspace/.onboarding-tools/cms-runtime/`, fuera del repositorio, con directorio 0700 y archivos de configuración 0600. El servidor escucha en loopback, puerto 55432; las bases `zona_cms_dev` y `zona_cms_test` están separadas.

En sesiones persistentes separadas:

```sh
cd /workspace/zona-de-autos
node scripts/cms-local-db.mjs
```

Aplicar solo las migraciones aditivas de la base local elegida, tras comprobar el entorno:

```sh
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/migrate.mjs --cms --confirm=development
```

El runner usa ahora `pg`, no necesita psql; conserva transacción, bloqueo advisory, ledger y checksums. `--cms` exige CMS_DATABASE_URL; sin ese flag conserva DATABASE_URL para el flujo anterior. Rechaza APP_ENV production y exige confirmación development/staging. Staging exige sslmode=verify-full. No se ejecutan migraciones al iniciar la web. Las migraciones aplicadas no se editan: 0003 agrega restricciones sobre 0002.

Arrancar Vite con el entorno privado del CMS:

```sh
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env node_modules/vite/bin/vite.js dev --host 127.0.0.1 --port 5174 --strictPort
```

Abrir la ruta `/admin` en el acceso de desarrollo que corresponda. No se generó enlace público de preview ni se desplegó hosting.

## Cuenta inicial sin secretos en el código

No se dejan cuentas de prueba en la base de desarrollo. Las usadas por las pruebas viven en esquemas temporales de la base terminada en `_test` y se eliminan al finalizar. El propietario debe crear su cuenta inicial con valores propios mediante el CLI, usando variables temporales de su terminal o un archivo privado fuera del checkout. No enviar contraseñas por chat ni guardarlas en argumentos o archivos versionados.

```sh
# Bash: entrada silenciosa para la contraseña; no introducir valores en el historial.
read -r -p 'Correo del administrador: ' CMS_BOOTSTRAP_EMAIL
read -r -p 'Nombre público: ' CMS_BOOTSTRAP_NAME
read -r -s -p 'Contraseña (mínimo 12 caracteres): ' CMS_BOOTSTRAP_PASSWORD
export CMS_BOOTSTRAP_EMAIL CMS_BOOTSTRAP_NAME CMS_BOOTSTRAP_PASSWORD
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/cms-bootstrap.mjs
unset CMS_BOOTSTRAP_EMAIL CMS_BOOTSTRAP_NAME CMS_BOOTSTRAP_PASSWORD
```

Bootstrap solo funciona con BD vacía de usuarios y APP_ENV development/staging. No abre una ruta de autorregistro ni modifica cuentas existentes. La contraseña se almacena únicamente como hash. Las cuentas posteriores se crean desde Usuarios y roles por personal autorizado. El CLI no imprime credenciales.

## Programación

Programar exige una revisión aprobada y fecha futura; se persiste en UTC. El procesador toma trabajos vencidos con FOR UPDATE SKIP LOCKED y revalida aprobación, fuentes y la cuenta/rol de quien programó. No publica dos veces una misma revisión. Una cuenta desactivada o una fuente sin verificación impide la publicación.

```sh
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/cms-scheduler.mjs
```

También existe la acción autenticada «Procesar programados vencidos». El procesador está implementado y probado; no se instaló un cron externo ni se afirma que exista un servicio automático activo. Para staging, registrar el comando en su scheduler con credenciales seguras y alertar si siguen artículos vencidos sin publicar. Archivar o guardar una edición cancela la programación.

## Medios y fuentes: límites reales

Hay registro persistente de medios externos HTTPS, tipo MIME declarado, texto alternativo, licencia y atribución; se insertan por ID en los bloques. No hay bucket configurado ni subida de binarios. El StoragePort existente sigue siendo el contrato para el proveedor que se elija. No se simulan uploads ni se descargan URLs de fuentes desde el servidor. Las imágenes externas pueden tener disponibilidad o seguimiento ajenos al CMS: elegir hosts autorizados antes de publicar contenido real.

## Archivos de esta fase

Nuevos:

- `database/migrations/0002_cms.sql`, `0003_cms_integrity.sql`: entidades, relaciones, índices, historial inmutable y restricciones de estados.
- `src/features/cms/{model.ts,database.server.ts,auth.server.ts,service.server.ts,http.server.ts}`: validación, PostgreSQL, sesiones, permisos, transacciones y API.
- `src/components/cms/{cms-panel.tsx,cms-api.ts,article-editor.tsx,structured-editor.tsx,reference-manager.tsx,user-manager.tsx,cms.css}`: interfaz privada.
- `src/routes/admin.tsx`: ruta editorial.
- `scripts/{cms-local-db.mjs,cms-bootstrap.mjs,cms-scheduler.mjs,check-cms.mjs}`: desarrollo, aprovisionamiento seguro y verificación.
- `tests/cms.integration.test.mts`, `src/test/cms-editor.test.tsx`: pruebas con PostgreSQL y de previsualización/validación.
- Este documento.

Actualizados:

- `package.json` y `bun.lock`: pg 8.16.3 y @types/pg 8.15.6; sin reemplazar framework o preset.
- `src/server.ts`: intercepta exclusivamente `/api/cms` y protege headers de `/admin`; conserva SSR y errores existentes.
- `src/routeTree.gen.ts`: regenerado por TanStack, no editado manualmente.
- `src/components/site/site-shell.tsx`: enlace Acceso editorial en el footer; ocho áreas y logo conservados.
- `scripts/migrate.mjs`: runner PostgreSQL nativo Node, mismo contrato de confirmación/checksum.
- `.github/workflows/ci.yml`: PostgreSQL desechable, pruebas del CMS, idempotencia y navegador. El auth trust del servicio solo corresponde al runner CI aislado y ligado a loopback; no es configuración para desarrollo compartido/staging/producción.
- `.env.example` y `config/*.env.example`: nombres requeridos, sin valores sensibles.
- `scripts/check-navigation.mjs`: espera DOM disponible para que un recurso externo del logo no bloquee el test de navegación.
- Docs de esquema, flujo editorial, decisiones y registro de validación.

Los demás cambios locales preexistentes de fases 0–2 se conservaron; no se atribuyen a esta fase.

## Validación y comandos

- `bun add pg@8.16.3` y `bun add --dev @types/pg@8.15.6`: dependencias añadidas; instalación con checksums y TLS normales.
- Instalación auxiliar de embedded-postgres 18.6.0-beta.19 fuera del checkout; inicialización y reinicio de PostgreSQL en loopback. Los datos del entorno de desarrollo se conservaron.
- Migraciones locales ejecutadas y repetidas sin cambios duplicados. Ninguna migración contra servicios externos o producción.
- `node --env-file=... tests/cms.integration.test.mts`: 13 escenarios y su suite padre, 14 resultados correctos. Creación/edición y relectura desde conexiones independientes, edición concurrente, roles falsificados, fuentes sin verificar, revisión independiente, publicación exacta, conservación de versión pública, programación/idempotencia, revocación de permisos, historial inmutable, protección del último superadministrador, bloqueo de login, expiración y CSRF.
- `npm run test`: 3 archivos y 7 casos correctos; conserva test original de rutas y navegación. Incluye previsualización de HTML como texto y rechazo de bloques no permitidos.
- `node tests/infrastructure.test.mts` y `node tests/navigation.test.mts`: 3 + 2 casos correctos.
- `tsc --noEmit`: correcto. `npm run build`: cliente, SSR y target cloudflare-module compilados; nodejs_compat generado. La compilación no verifica una conexión desplegada ni el runtime de hosting.
- `npm run lint`: sin errores; las seis advertencias preexistentes de Fast Refresh en UI no modificada permanecen.
- `scripts/check-cms.mjs`: recorrido completo con sesiones reales y PostgreSQL temporal, persistencia tras reload, revisión con otra cuenta, publicación de redactor denegada, publicación por editor e historial. Axe A/AA y ausencia de overflow a 390 y 1440 px. Capturas inspeccionadas en `/workspace/artifacts/zona-de-autos/cms-*.png`; son fixtures de prueba, no noticias reales.
- Prettier y `git diff --check`: correctos. No se ejecutó GitHub Actions remoto.

El primer ensayo de navegador requirió especificar la ruta auxiliar de axe; otra ejecución detectó que PostgreSQL había dejado de ejecutarse tras reconexión del entorno. Se reinició con los datos conservados y se repitió. No se sustituyeron tests reales por mocks de persistencia o autenticación.

Para repetir integración se exige CMS_TEST_DATABASE_URL hacia una base aislada cuyo nombre termine en `_test`; los scripts crean y eliminan exclusivamente su esquema aleatorio. No se ejecutan sobre el esquema editorial de desarrollo ni sobre producción. Para navegador también se requieren Playwright/axe/Chromium y sockets locales habilitados, como en los scripts anteriores.

## Rollback y pendientes

No hay migraciones down destructivas. Para revertir el código, retirar la ruta/enlace y la interceptación CMS en una revisión posterior, conservando tablas, auditoría y backups. No borrar datos para volver a una versión anterior. Ante incidente, detener el scheduler, restaurar el artefacto previo y ensayar recuperación en una BD aislada antes de cambiar conexiones. El historial de artículos permite consultar versiones previas; no se implementó sobrescritura destructiva del pasado.

Pendientes externos: seleccionar PostgreSQL de staging, usuario runtime de mínimo privilegio, credenciales TLS, backups/restore, alojamiento compatible y scheduler. La validación local usó el propietario del cluster local aislado; no prueba la política de roles SQL del proveedor. El runtime no necesita ser superusuario: otorgar SELECT/INSERT en revisiones/relaciones/auditoría y operaciones de sesiones/artículos/usuarios/referencias según servicio, sin DDL ni permisos para desactivar triggers; mantener el rol de migración separado. No dar acceso de BD al navegador.

Antes de volumen alto, paginar listados y referencias (límites actuales: 200 artículos y 500 referencias por tipo); el historial completo puede crecer. Completar observabilidad de programas vencidos y recuperación de cuentas antes de exposición pública. No se desplegó el CMS ni se configuraron servicios externos o fuentes comerciales.

## Configuración reutilizable

Se guardaron install_script y start_skill actualizados en el borrador del entorno cloud, preservando la instalación congelada y añadiendo la dependencia auxiliar de PostgreSQL y sus comandos de arranque. Guardar el borrador no ejecuta scripts ni publica el entorno. Revisar/guardar en ajustes y publicar el entorno cloud cuando se quiera activar el snapshot; no equivale a desplegar la web. El reinicio comprobó 3 migraciones, 8 categorías y 0 usuarios de desarrollo. El propietario conserva el control de la cuenta inicial.

## Continuación Fase 4

La conexión pública antes pendiente se implementó en la fase siguiente, con la revisión publicada y sin exponer borradores. El CMS añade pestaña Portada, ocho plantillas, medios de video y nuevos bloques. Consultar MAGAZINE_PHASE4.md; los estados/permisos y la revisión independiente de esta fase se conservaron y se volvieron a probar.
