# Base de datos de ZonaDeAutos para Lovable

Paquete del 5 de noviembre de 2026. Contiene el **esquema real implementado**: 73 tablas (incluido `schema_migrations`), 16 migraciones, índices, restricciones, funciones, triggers y configuración inicial. No contiene contraseñas, sesiones, artículos de muestra, fotografías, precios, contactos ni feeds autorizados ficticios. No es un backup con contenido editorial.

**Importar el SQL prepara la base; conectar la aplicación y crear el administrador son pasos adicionales.** No se ha aplicado este paquete a Lovable, Supabase, staging remoto ni producción. No se ha desplegado la web. La pantalla en blanco exige además verificar la rama que Lovable está ejecutando y su runtime de servidor; importar tablas no sustituye ese diagnóstico.

## Entrega a Lovable

1. Adjunta el ZIP y pega el texto de `PROMPT_PARA_LOVABLE.md`.
2. Prepara una base **nueva de staging**, separada de producción. PostgreSQL con sintaxis >=15; probado realmente en **18.6**. Verificar la versión y permisos del proveedor antes de importar. Supabase utiliza PostgreSQL, pero su instancia y su runtime no se han probado aquí. No crear cuentas/servicios de pago ni hacer migraciones de proveedor sin autorización.
3. Con el propietario de las tablas en el editor SQL, ejecuta **todo** `01_IMPORTAR_ZONA_DE_AUTOS.sql` como un único script. El editor debe admitir SQL PostgreSQL, `DO`, funciones PL/pgSQL y transacciones; un importador CSV no sirve. No ejecutar por separado las copias de `migrations/`: son referencias originales, no un segundo paso.
4. Ejecuta `02_VERIFICAR_IMPORTACION.sql` con ese mismo rol. Debe mostrar 73 tablas presentes con RLS, 16 migraciones con checksums coincidentes, cero usuarios/artículos/feeds activos y controles pausados en una instalación nueva. Categorías, módulos y políticas iniciales sí tienen datos válidos.
5. Configura la conexión **solo en los secretos del servidor** y prueba TLS y compatibilidad del runtime. Crea el primer administrador con el CLI seguro descrito abajo. Comprueba login, borrador persistente y lectura pública. No publiques noticias para demostrar la importación.

Alternativa para un operador con `psql` y conexión administrativa ya configurada de forma privada en `PGSERVICE`/`.pgpass`:

```sh
psql -X --set ON_ERROR_STOP=1 --file 01_IMPORTAR_ZONA_DE_AUTOS.sql
psql -X --set ON_ERROR_STOP=1 --file 02_VERIFICAR_IMPORTACION.sql
```

No adjuntes credenciales al SQL, al chat ni a Git. No ejecutes este procedimiento en producción sin autorización expresa y backup probado.

## Conexión de la aplicación

El repositorio usa React/TanStack Start y `pg` desde el servidor. Necesita ejecución de servidor compatible y conexión PostgreSQL con TLS. **No usa Supabase Auth**: `cms_users`, hashes scrypt y sesiones del CMS son el sistema de identidad existente. No crear cuentas manualmente insertando contraseñas en SQL, ni reemplazar la autenticación como parte de esta importación.

Configurar de manera privada:

| Variable               | Valor / requisito                                                                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_ENV`              | `staging` para esta instalación de validación.                                                                                                                                            |
| `CMS_DATABASE_URL`     | Conexión PostgreSQL del servidor a ESTA base, con `sslmode=verify-full`; hostname, usuario y contraseña reales del proveedor. Usar el certificado de confianza que requiera el proveedor. |
| `SEO_SITE_URL`         | Origen HTTPS real del staging, si está disponible.                                                                                                                                        |
| `SEO_INDEXING_ENABLED` | `false`.                                                                                                                                                                                  |
| `RSS_ALLOWED_HOSTS`    | Vacío hasta aprobar fuentes, licencias y transporte.                                                                                                                                      |

No usar variables `VITE_*` para secretos, ni una clave `anon` como conexión. No configurar `CMS_TEST_DATABASE_URL` en la web. La importación no instala workers, cron, backups, buckets ni proveedores IA; esos recursos se configuran y verifican por separado. Las imágenes referencian URLs/licencias; sus archivos binarios no están en este paquete.

### Rol de base y API pública

Las 73 tablas tienen RLS habilitado, **sin políticas de acceso desde el navegador**. Se revocan permisos de tablas, secuencias vinculadas y funciones de la aplicación a `PUBLIC`, `anon` y `authenticated`, si esos roles existen. No se altera `auth`, `storage` ni tablas ajenas al proyecto. No se cambian los privilegios predeterminados globales del proveedor.

El acceso autorizado ocurre en los servicios de servidor existentes. Para este esquema importado, su conexión debe usar un rol que sea propietario de los objetos de la aplicación o tenga `BYPASSRLS` y los permisos necesarios; preferir un propietario dedicado al proyecto. El editor SQL del proveedor puede crear los objetos con otro propietario: verificar propiedad y conexión antes de abrir el CMS. Nunca conceder `BYPASSRLS` a roles de navegador ni compartir su secreto. Un rol sin esa capacidad verá cero filas aun con `GRANT SELECT`.

No solucionar errores deshabilitando RLS, creando políticas `USING (true)` ni exponiendo todas las tablas mediante el SDK del navegador. Eso expondría borradores, hashes de cuentas, auditoría y registros privados. Si Lovable no puede ejecutar el backend/TCP/TLS actual, debe informar ese bloqueo y proponer una adaptación separada para aprobación. Las migraciones futuras necesitan revisar también su RLS y permisos; este paquete protege las tablas incluidas, no tablas futuras.

### Primer superadministrador

El SQL deja **cero usuarios**. En una terminal de confianza del repositorio, con dependencias instaladas y conexión de staging validada, proporciona de forma privada `CMS_BOOTSTRAP_EMAIL`, `CMS_BOOTSTRAP_NAME` y `CMS_BOOTSTRAP_PASSWORD` (12–128 caracteres). Luego ejecuta:

```sh
node scripts/cms-bootstrap.mjs
```

El CLI genera scrypt y el autor asociado mediante el servicio real; rechaza ejecutarse si ya existen usuarios. Está limitado a development/staging. Retira las variables de bootstrap al terminar. No hay cuenta ni contraseña predeterminadas. No generar usuarios en nombre del propietario sin sus datos proporcionados por un canal seguro.

## Cobertura de prompts

Los números de fase **no coinciden** uno a uno con los de migración. Se conserva el orden real de implementación, incluida fase 13 después de 14.

| Prompt              | Base implementada en el paquete                                                                                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · Infraestructura | `0001_infrastructure.sql`: cola base; registro de migraciones. Storage, backups y CI necesitan además configuración externa.                                                              |
| 2 · Diseño          | Sin tabla propia; las ocho categorías se inicializan en CMS. Diseño/logo/componentes están en código.                                                                                     |
| 3 · CMS             | `0002_cms.sql`, `0003_cms_integrity.sql`: usuarios/roles, autores, categorías/etiquetas, fuentes, medios, artículos, revisiones inmutables, estados, sesiones, auditoría y relaciones.    |
| 4 · Portada         | `0004_magazine.sql`: rutas públicas, módulos y selección administrable. Plantillas en documentos de artículo/código.                                                                      |
| 5 · RSS             | `0005_rss.sql`: catálogo, entradas, URLs, claves externas, trabajos, límites por host e intentos. No se cargan fuentes sin autorización.                                                  |
| 6 · Normalización   | `0006_rss_normalization.sql`: datos normalizados y trazabilidad sobre entradas; no autoriza scraping ni obras ajenas.                                                                     |
| 7 · Agrupación      | `0007_events.sql`: acontecimientos, miembros, ejecuciones, políticas y puntuaciones.                                                                                                      |
| 8 · Verificación    | `0008_fact_cards.sql`: fichas, fuentes, afirmaciones y evidencia.                                                                                                                         |
| 9 · Glosario        | `0009_glossary.sql`: registros, revisiones, importaciones y decisiones editoriales.                                                                                                       |
| 10 · Generación IA  | **No implementada ni entregada como operativa.** No se recibió ese prompt en esta secuencia. No hay proveedor/modelo, tablas de un generador inventado ni redacción automática activa.    |
| 11 · Calidad        | `0010_quality_phase11.sql`: políticas, contexto, informes, aprobación humana y solicitudes de regeneración bloqueadas sin proveedor.                                                      |
| 12 · Operaciones    | `0011_operations.sql`: calendario/colas, intentos, publicaciones únicas, control/pausa, workers, presupuestos, uso IA y alertas. Registrar consumo no conecta un proveedor IA.            |
| 13 · SEO            | `0013_seo.sql`: identidad de primera publicación y metadatos en documentos. Sitemap/robots/canonical se generan en código.                                                                |
| 14 · Vehículos      | `0012_vehicles.sql`: jerarquías, fuentes, revisiones, precios/vigencia, aprobaciones y enlaces a artículos. Sin datos comerciales inventados.                                             |
| 15 · Herramientas   | `0014_tools.sql`: búsqueda e índices. Calculadoras/comparador en código; no inventan catálogo.                                                                                            |
| 16 · Comunidad      | `0015_community.sql`: controles, sesiones, cuotas, encuestas y votos; extensión de multimedia. Favoritos con consentimiento local, asesor extractivo con citas; newsletter sin proveedor. |
| 17 · Negocio        | `0016_business.sql`: controles, visitantes/eventos consentidos, límites, campañas y contactos. Ningún tercero activado.                                                                   |
| 18 · Lanzamiento    | Sin tablas nuevas: pruebas, runbooks, backups/rollback ensayados localmente. El paquete no concede autorización de lanzamiento.                                                           |

## Estado inicial y seguridad operacional

En una **primera importación** se pausan operaciones/publicación, comunidad y analítica; recepción comercial deshabilitada. No hay trabajos, artículos, usuarios ni feeds activos. Los presupuestos no activan IA pagada. El superadministrador puede configurar y guardar borradores; reanudar cada control requiere revisión del operador desde el panel. La revisión humana editorial sigue siendo obligatoria; no confundir reanudar trabajos con autorizar publicación automática.

En una **reimportación compatible** no se reinician los controles ni se duplican semillas. Se reaplican RLS y revocaciones de acceso público deliberadamente. Se preservan los datos. Esto puede afectar accesos de navegador añadidos fuera de la arquitectura acordada; revisarlos en staging. Nunca importar una copia vieja para volver atrás si existen migraciones posteriores.

## Integración Cloud recibida después del empaquetado

Lovable añadió código de integración Supabase/Drizzle en la rama de revisión (`5d5baaf`); esto no demuestra que el esquema CMS esté importado. Su `drizzle/schema.ts` está vacío. **No ejecutar `drizzle-kit push` ni sincronizar un esquema vacío sobre esta base:** se deben preservar las tablas importadas y su historial. Usa el SQL acumulado y el migrador con checksums descritos aquí; cualquier adaptación de herramientas se revisa por separado. No se han sustituido las cuentas CMS por cuentas Supabase.

## Integridad y rollback

- `manifest.json`: listado de 73 tablas, 16 migraciones y SHA-256. Las copias de `migrations/` conservan exactamente los bytes/checksums del repositorio.
- El SQL usa una sola transacción y el mismo advisory lock del migrador. Cada migración se registra con su checksum original; el migrador habitual puede continuar después sin reaplicar las anteriores.
- Un error provoca rollback: en `psql`, `ON_ERROR_STOP` termina la sesión; en un editor que mantenga abierta una transacción fallida, ejecuta `ROLLBACK;` antes de reintentar.
- Se rechazan tablas del proyecto sin historial, checksums cambiados e historial con migraciones desconocidas. Si ya hay tablas, **no borrarlas para forzar el importador**. Diagnosticar y comparar primero; backup y revisión obligatorios.
- No hay migración inversa destructiva. Ante fallo de aplicación, detener workers, mantener la base y volver al artefacto compatible anterior. Una restauración de backup solo se ensaya en una base nueva antes de cambiar la conexión autorizada. No se han configurado ni probado backups/PITR del proveedor remoto.

## Evidencias y límites

`VALIDACION_LOCAL.json` registra ocho grupos de verificaciones con PostgreSQL real 18.6 y bases desechables: equivalencia estructural, checksums/semillas/RLS, CMS/autorización/revisión, reimportación/migrador, denegación a rol sin privilegios, rechazo de historial incompatible, colisiones y rollback intermedio. Los usuarios/artículos sintéticos existen únicamente durante esas pruebas y se eliminan junto con las bases temporales; no están en el SQL/ZIP.

No verificado: ejecución en Lovable/Supabase remoto, credenciales/TLS del proveedor, copias remotas, límites del editor SQL y hosting del backend. Costos: ninguna infraestructura nueva contratada ni API de modelos consumida; hosting, PostgreSQL, almacenamiento, tráfico y backups dependen del servicio que el propietario autorice. El resultado previo de fase 18 sigue **NO-GO para producción** por vulnerabilidades conocidas pendientes (Zod y minimatch); esta entrega no las resuelve.

Para reproducir en el repositorio (con PostgreSQL local de pruebas previamente configurado, `APP_ENV=development` y `CMS_TEST_DATABASE_URL` privado terminado en `_test`):

```sh
node scripts/package-database.mjs
node scripts/check-database-package.mjs --confirm=development
```

El segundo comando crea y elimina exclusivamente tres bases locales temporales y un rol temporal de prueba. Requiere permisos de creación de bases y roles en ese clúster de desarrollo. No admite destino remoto ni producción.
