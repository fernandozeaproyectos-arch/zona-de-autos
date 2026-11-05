# Fase 5 · Registro y monitoreo RSS/Atom

Validado localmente el 3 de noviembre de 2026 (America/Bogota). Alcance: catálogo privado e ingesta de metadatos; no publicación, IA ni creación automática de artículos. Se inspeccionaron el checkout, AGENTS.md, documentación y los módulos CMS/portada antes de integrar. Se conservan las fases anteriores. Sin commits, push, despliegue, cambios de DNS ni acceso a producción.

## Resultado y aceptación

| Criterio                                        | Evidencia local                                                                                                                           |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Alta, edición y baja desde panel                | Sesión real, persistencia PostgreSQL, edición con versión y baja lógica; navegador verificado                                             |
| Incremental sin duplicados                      | HTTPS local con TLS verificado; envío real de ETag/Last-Modified, 304, segundo documento con nueva entrada, aliases canónicos y GUID      |
| Salud y errores visibles                        | Última consulta/lectura, próxima consulta, trabajos, errores consecutivos y últimas 100 consultas/entradas; error XML probado desde panel |
| Sin contenido ficticio en desarrollo/producción | Desarrollo: 5 migraciones, 0 feeds, 0 activos, 0 entradas, 0 artículos y 0 usuarios; fixtures solo en esquemas temporales _test           |

No se verificó ni activó ningún feed externo. El catálogo orientativo incluye NHTSA y ACEA (oficiales), Motorpasión y Motor1 (especializados), con páginas de descubrimiento y condiciones pendientes. No se inventaron URLs RSS, licencias ni permisos. El entorno no resolvió DNS externo en la prueba de salida; no se modificó la política del proxy. El scheduler gestionado/cron externo sigue sin configurar.

## Componentes y archivos modificados

- `database/migrations/0005_rss.sql`: migración aditiva para feeds, entradas, relaciones y aliases, trabajos, exclusión por host y consultas inmutables. Aplicada y repetida solo en desarrollo y esquemas desechables.
- `src/features/rss/model.ts`: entidades, validación, estados y referencias de descubrimiento.
- `parser.ts`: RSS 2/Atom, CSV y OPML; extracción de metadatos sin descargar artículos.
- `registry.server.ts`: catálogo, importación atómica con previsualización, permisos frescos, auditoría, versión optimista y revocación de resúmenes.
- `transport.server.ts`: HTTPS, allowlist, DNS público, TLS, límites, timeout y descompresión controlada.
- `worker.server.ts`: cola PostgreSQL persistente, reservas, incremental, identidades y reintentos.
- `src/features/cms/http.server.ts`: endpoints autenticados `/api/cms/rss`, `/rss/import`, `/rss/:id`, `/rss/:id/poll`; mutaciones con CSRF. `cms-panel.tsx`, `rss-manager.tsx` y `cms.css`: pestaña, formularios, importador y salud.
- `scripts/rss-poll.mjs`: ejecución única o bucle programado. `.env.example`: allowlist vacía por defecto.
- `scripts/cms-local-db.mjs`: recuperación de metadatos de un proceso PostgreSQL local confirmado zombi, validando PID/directorio/puerto. Archiva metadatos obsoletos; conserva archivos de datos. Fue necesario tras reconexión del entorno; no es un mecanismo de recuperación de producción.
- `package.json`, `bun.lock`: `fast-xml-parser` fijado a 5.11.2. La versión 5.12.0 fue rechazada por minimumReleaseAge; se escogió una versión anterior elegible sin desactivar la protección.
- `src/test/rss-parser.test.ts`, `tests/rss.integration.test.mts`, `tests/helpers/rss-tls.mjs`, `scripts/check-rss.mjs`: pruebas nuevas. `.github/workflows/ci.yml`: integración y navegador RSS añadidos; CI remoto no ejecutado.
- Documentación: este informe, ejemplos y actualizaciones de arquitectura, esquema, flujo, decisiones, riesgos, plan, validación y auditoría.

Las rutas relativas `parser.ts`, `registry.server.ts`, `transport.server.ts` y `worker.server.ts` pertenecen a `src/features/rss/`; los componentes CMS a `src/components/cms/`. El checkout ya incluía cambios locales de fases anteriores; no se atribuyen todos los archivos sin seguimiento a esta fase.

## Catálogo, permisos y derechos

Cada feed registra URL HTTPS, host, medio, tipo, idioma, país, categoría, licencia, evidencia de autorización, confianza editorial, estado, frecuencia (5–1440 minutos), prioridad (0–100), validadores HTTP y salud. Estados: pendiente, activo, pausado y baja. Administran superadministrador, administrador y editor; redactor/colaborador no acceden. El servidor relee usuario y rol en cada operación. No hay autorización basada solo en esconder botones.

Activar exige autorización explícita, licencia y evidencia. La confianza no certifica hechos. CSV/OPML nunca activan ni autorizan: todos quedan pendientes, sin resúmenes. Máximo 200 filas/500 KB y 500 feeds; vista previa sin escritura, validación completa antes del commit, duplicados existentes omitidos. CSV permite `url,medium,kind,language,country,category,license,frequency_minutes,priority,trust`; categoría por slug. OPML admite outlines anidados; idioma/país/categoría por defecto se eligen en panel. Los ejemplos reservados en `examples/` son no operativos.

Se conservan título, fecha válida (null si falta), URL canónica, enlace reportado, URL de feed consultado y procedencia. No se descarga la página enlazada ni se almacena XML/cuerpo completo. Resúmenes solo con autorización específica, texto plano y límite elegido de hasta 1000 caracteres. Revocar permiso elimina resúmenes retenidos; reducir límite los recorta. Cambios de permisos reinician validadores para nueva lectura. Cambiar URL exige guardar pendiente y volver a autorizar; auditoría conserva URLs anterior/nueva. Dar de baja cancela trabajos y conserva historial; para retirar también resúmenes hay que revocar su permiso.

## Operación y programación

Requiere Node 24, PostgreSQL ya migrado y secretos servidor `APP_ENV`/`CMS_DATABASE_URL` por mecanismo privado. Staging usa base propia y TLS verify-full. No introducir secretos en VITE_* ni en URLs de feeds. Añadir únicamente hosts exactos autorizados a `RSS_ALLOWED_HOSTS` (separados por comas); vacío bloquea toda consulta externa. El despliegue debe habilitar esos hosts en su política de salida y disponer de DNS público.

```sh
# Con variables inyectadas por el gestor de secretos, sin pegarlas en comandos:
node scripts/rss-poll.mjs          # un ciclo; apto para cron cada minuto
node scripts/rss-poll.mjs --watch  # alternativa: un proceso, espera 60s entre ciclos
```

Elegir cron o supervisor del bucle; esta fase no instala servicios externos. El ciclo recupera leases vencidas, encola hasta 100 feeds vencidos por prioridad y procesa hasta 5 trabajos. El panel «Encolar lectura» solo crea trabajo: no afirma haber consultado. La salud seguirá indicando ausencia de lecturas si no corre worker. Los locks e índices impiden duplicación con workers concurrentes. Una consulta por host a la vez, separación mínima de 10 s y lease de 5 min. La frecuencia define vencimiento, no garantiza puntualidad bajo cola/carga. Para mayor volumen medir cola y ajustar capacidad después.

Timeout absoluto 10 s, respuesta descomprimida máxima 2 MiB, hasta 1000 entradas; DTD/entidades y profundidad excesiva rechazadas. Consultas condicionales con ETag/Last-Modified; 304 sin validadores es error. Hasta 3 intentos por trabajo, backoff exponencial con jitter y tope de un día; Retry-After para 429/503 dentro de ese tope, con espera compartida por host. Hasta 3 redirecciones del mismo host mediante trabajos separados; otro host requiere revisión. Una nueva pasada programada puede volver a intentar un feed que sigue activo.

Se comprueba configuración/lease después de la respuesta: baja o cambio de permisos durante la red descarta resultados. Un solo trabajo activo por feed; aliases SHA-256 de canónica y GUID, transacción con exclusión corta para identidad global. Conflictos de identidad se omiten y cuentan como avisos, no se fusionan arbitrariamente. Las consultas guardan URL, código HTTP/error, duración y cantidades; sin XML, credenciales o stack. Entradas y consultas muestran últimas 100; el catálogo admite filtro local.

Transporte rechaza IP literal, credenciales, puertos alternativos, destinos privados y consultas con tokens conocidos. En conexión directa fija DNS público al socket. Con HTTPS_PROXY hereda el proxy del entorno manteniendo TLS verificado; el proxy debe bloquear destinos privados en su propia resolución (no se puede fijar el DNS remoto desde este cliente). Revisar esa garantía antes de habilitar un proxy de hosting. No existe bandera productiva para saltar controles privados; solo el transporte de fixtures resuelve dominios reservados a su servidor TLS local.

## Comandos y resultados

Ejecutados con credenciales locales desde archivo privado fuera del checkout, nunca impresas:

```sh
node scripts/cms-local-db.mjs
node scripts/migrate.mjs --check
node tests/infrastructure.test.mts
node tests/navigation.test.mts
node tests/rss.integration.test.mts
node tests/cms.integration.test.mts
node tests/magazine.integration.test.mts
node scripts/check-rss.mjs
npm run test
npx --no-install tsc --noEmit
npm run build
npm run lint
node scripts/migrate.mjs --cms --confirm=development  # ejecutado dos veces
node scripts/rss-poll.mjs
```

Las pruebas que usan BD cargaron el archivo privado mediante `node --env-file=…`; navegador usa PLAYWRIGHT_MODULE, AXE_PLAYWRIGHT_MODULE y CHROMIUM_PATH locales. Conexiones locales/Chromium requirieron ejecución escalada autorizada. Resultados: 27 tests Vitest, 13 RSS, 14 CMS, 11 revista, 3 infraestructura y 2 navegación correctos. TypeScript y build correctos; lint sin errores, seis warnings Fast Refresh preexistentes. Manifest de cinco migraciones válido; aplicación/repetición correctas. Worker sin fuentes devolvió recovered=0/enqueued=0/processed=0. Consulta de cantidades confirmó estado vacío descrito arriba.

El navegador probó sesión real, pendiente→activo, cola frente a consulta efectiva, 304 sin duplicados, baja, importación CSV y error XML visible. Móvil 390 px y escritorio 1440 px sin overflow ni infracciones axe WCAG A/AA detectadas. Se inspeccionó captura móvil; capturas en `/workspace/artifacts/zona-de-autos/rss-health-{390,1440}.png`. Certificado de fixture temporal generado con openssl; TLS verificado, sin desactivar validación. Esquemas aleatorios en BD _test se eliminaron al finalizar, incluida toda noticia de fixture. Esto no acredita carga, accesibilidad manual completa, ejecución Actions o compatibilidad del worker Node en un runtime edge.

## Rollback, backups y riesgos pendientes

Detener scheduler/worker, pausar o dar de baja fuentes desde panel y volver al artefacto anterior; conservar tablas aditivas y migración 0005 registrada. No hacer DROP ni editar migraciones aplicadas. Antes de activar fuentes reales, backup PostgreSQL incluyendo las tablas RSS y auditoría, restauración ensayada en staging aislado y rol runtime SQL restringido. El backup gestionado no se configuró ni ensayó en esta fase.

Sin fuentes autorizadas, DNS/salida de publishers ni cron gestionado, no hay monitoreo externo operativo. Retención de consultas/trabajos/aliases es indefinida en esta fase: acordar purga y exportación compatible con auditoría antes de volumen alto. Tope de catálogo y vistas de 100 registros requiere paginación futura. La revocación local no borra backups históricos: aplicar política de caducidad del proveedor. El contador de errores y última lectura son observabilidad, no alertas externas; no se enviaron correos/webhooks. Los resúmenes truncados aún requieren autorización jurídica real. No se realizó pentest ni escaneo de advisories.

Coste incremental orientativo, no cotización: worker pequeño 0–15 USD/mes según proveedor y escala; PostgreSQL existente, reservar 5–15 USD/mes de margen para almacenamiento/backups antes de medir; transferencia depende de fuentes y frecuencia. 50 feeds cada 30 min equivalen a 72 000 consultas/mes; 304 reduce cuerpos, no solicitudes. Esta fase usa cero llamadas IA y tiene coste de modelos IA de 0 USD. No se contrataron servicios.
