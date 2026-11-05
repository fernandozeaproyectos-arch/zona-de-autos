# Fase 6 · extracción autorizada y normalización

Validación local: 3 de noviembre de 2026, America/Bogota. Se inspeccionaron estado Git, AGENTS.md, arquitectura, esquema, flujo editorial, decisiones y la implementación RSS antes de modificar código. El checkout conserva cambios locales de fases anteriores. No hubo commits, push, despliegues, cambios de producción ni migraciones destructivas.

## Estado entregado y criterios de aceptación

| Criterio                         | Resultado                                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Procedencia y fecha por elemento | Cada atributo normalizado conserva feedId, medio, URL consultada del feed, URL del elemento, publicación UTC válida o null, observación UTC, licencia al leer y versión de configuración         |
| Permisos y límites               | Se reutiliza autorización servidor RSS, validación posterior a la red y permiso separado de resúmenes. Revocación borra también los resúmenes en JSON normalizado. Extracción ampliada bloqueada |
| Datos incompletos/malformados    | Fecha ambigua/imposible queda desconocida con aviso; idioma de catálogo etiquetado como fallback; autor desconocido sin atribución inventada; entrada sin título/enlace se omite y contabiliza   |

La normalización funciona sobre metadatos RSS/Atom autorizados. No existe descargador de páginas de artículos ni extractor operativo de contenido ampliado. No se probaron fuentes reales: permanecen sin URL RSS/permiso verificado, sin hosts de publishers habilitados y sin scheduler gestionado. No se presentan interfaces ni fixtures como integraciones activas.

## Implementación y archivos

- `src/features/rss/dates.ts`: fechas ISO/RFC con zona explícita, validación de calendario, UTC y desfase original. No depende de TZ del proceso.
- `normalization.ts`: contrato versionado `rss-metadata-v1`, atributos, avisos, origen y menciones por diccionario.
- `parser.ts`: metadatos RSS/Atom (idioma, autores, categorías/etiquetas y fecha declarada), Unicode NFC, controles, límites y enlaces seguros. Se siguen ignorando cuerpos completos `content:encoded`/`content` y no se consulta HTML.
- `worker.server.ts`: persiste normalización dentro de la transacción existente y fuerza una lectura sin validadores una vez por versión del normalizador, solo de feeds activos/autorizados. Después conserva ETag/Last-Modified y deduplicación anteriores.
- `registry.server.ts`: devuelve normalización al equipo autorizado; revoca o recorta también la copia de resumen entre los atributos normalizados.
- `model.ts`: tipos de normalización, fecha y versión de normalizador por feed.
- `expanded-access.server.ts`: interfaz de adaptador y evaluación de requisitos, siempre bloqueada en esta fase; sin código de descarga ni endpoint para introducir permisos desde cliente.
- `src/components/cms/rss-normalization.tsx`, `rss-manager.tsx`, `cms.css`: detalle de atributos y procedencia, avisos y texto adaptable en el panel privado.
- `database/migrations/0006_rss_normalization.sql`: aditiva, columnas nullable `normalization` JSONB y `normalized_at` en `rss_feed_items`, `normalizer_version` en `rss_feeds`, restricción de objeto/versionado. No modifica 0005 aplicada ni copia obras.
- `src/test/rss-normalization.test.ts`: fechas, metadatos, límites, permisos y falta de configuración ampliada. `tests/rss.integration.test.mts`, `tests/helpers/rss-tls.mjs`: persistencia, relectura, datos incompletos y revocación con HTTPS/TLS local real. `scripts/check-rss.mjs`: panel con detalle normalizado abierto, móvil/escritorio y axe.
- Documentación: este informe y actualizaciones de arquitectura, esquema, flujo, decisiones, plan, validación, riesgos y auditoría.

Los archivos de nombre corto del primer grupo pertenecen a `src/features/rss/`; componentes a `src/components/cms/`. No se añadieron dependencias o secretos ni se modificó el hosting.

## Reglas de normalización

Títulos: texto permitido, espacios normalizados, caracteres de control/formato retirados y Unicode NFC; se conservan mayúsculas y acentos, máximo 300 caracteres. Enlaces: URL absoluta, sin fragmentos/trackers conocidos, credenciales, esquemas ejecutables, hosts locales/IP literal o puertos alternativos. Se conserva identidad canónica/aliases existente; no se consulta `rel=canonical` de HTML. Las URLs son atribuidas al feed, no acreditan disponibilidad del artículo.

Fechas: ISO con Z/desfase y RFC con UTC/GMT/UT/Z/desfase numérico. Se valida día/mes/bisiesto, horas y desfase hasta 14 h. Se conserva texto declarado acotado, UTC y offset en minutos. Sin zona, fecha sola, -0000/-00:00, abreviaturas ambiguas como PST o calendario imposible: UTC=null con aviso. No se deduce zona por país, idioma o servidor. No se inventa fecha de publicación usando la de ingesta; `observedAt` distingue esa observación. No se infiere una zona IANA a partir de un offset. Atom updated se conserva como actualización separada; nunca reemplaza una publicación ausente. La fecha desconocida de un atributo sigue siendo null en toda su procedencia.

Idioma: BCP 47 mediante Intl, admite normalización es_CO→es-CO y capitalización canónica. Se usa idioma declarado del elemento/feed; si falta o es inválido, se usa el catálogo con método `feed_default` y aviso. No hay detector de idioma IA. Autores: RSS author/dc:creator, Atom author/name; hasta 10 nombres de 160 caracteres, únicos sin distinguir capitalización. Email RSS con nombre entre paréntesis conserva solo el nombre; email sin nombre no inventa autor. No se conservan emails Atom. Etiquetas: RSS category/Atom category term, hasta 30 de 80 caracteres, NFC y únicas.

Entidades: menciones explícitas en el título, con límites de palabra Unicode y diccionario local versionado: 16 marcas y 7 modelos. Modelo requiere marca y modelo presentes; no se deduce Honda por la palabra Civic sola. Método `dictionary_mention`, rótulo «mencionada»; no certifica fabricante, lanzamiento o relación semántica entre frases. No se implementa NER general de personas/lugares ni extracción de cifras o afirmaciones desde artículos completos. Autores/etiquetas quedan como atributos explícitos. Ampliar diccionario o extracción semántica requiere otra versión, pruebas y revisión editorial, no inferencias silenciosas.

Los atributos `facts` son datos atribuidos al origen, no hechos verificados. Cada valor registra método (`reported`, `feed_default`, `dictionary_mention`) y procedencia propia. Solo se registra resumen si el permiso de resúmenes del feed está vigente, limitado a 1000 caracteres o menos según configuración. Reducir límite recorta ambas copias; revocar permiso elimina ambas. No se genera resumen nuevo con IA ni se almacena el cuerpo integral. Los avisos se añaden al contador de avisos de consulta; errores de XML siguen el backoff de Fase 5.

## Acceso ampliado: cerrado por defecto

La interfaz `ExpandedRequest` exige URL HTTPS pública, permiso de origen y ruta+query exactos, términos, evidencia, fecha de expiración, permiso de hechos y límite de resumen. Exige decisión robots del agente `ZonaDeAutosRSS/1.0` para esa URL con antigüedad máxima de 15 minutos; rechaza robots ausente, denegado o futuro. Paywall presente o desconocido implica acceso restringido. Incluso reuniendo esos datos devuelve `adapter_not_configured`: el adaptador suministrado siempre devuelve `blocked` y no abre conexiones.

Este contrato no verifica términos externos ni descarga/interpreta robots.txt: no hay fuente autorizada para habilitarlo. Un adaptador futuro debe resolver permisos y robots en servidor desde evidencia confiable, nunca aceptar booleanos del navegador como autorización; aplicar límites, validación SSRF de Fase 5, TLS, política de salida, reglas robots por agente y URL, expiración y restricciones antes de cada solicitud/redirección. El contrato de salida prevé resumen y afirmaciones breves con URL/fechas, nunca un cuerpo completo. Sus límites se deben validar antes de persistir; no existe ruta actual que persista esa salida futura. No hay cookies de suscripción, credenciales de publishers, evasión de robots o paywalls, proxies alternativos ni descargas ampliadas simuladas.

## Persistencia, compatibilidad y operación

La normalización es el último snapshot por par feed/elemento; consultas RSS y auditoría siguen inmutables, pero no se archivan versiones de texto RSS. No se fabrica procedencia retrospectiva. Las filas antiguas empiezan sin normalización; el próximo ciclo autorizado de cada feed obtiene una respuesta 200 sin validadores una vez por versión y normaliza solo entradas recibidas. Tras 200 se marca versión y vuelve la consulta condicional. Si el origen falla, se mantienen datos anteriores y se reintenta con los límites existentes. Elementos antiguos que ya no aparecen siguen pendientes, sin acceder a sus páginas enlazadas. No se cambian claves de deduplicación ni publicaciones CMS.

Aplicar 0006 con worker detenido, reiniciar worker y aplicación juntos; no ejecutar código nuevo contra un esquema sin 0006. Se aplicó y repitió solo en desarrollo local. Estado comprobado: seis migraciones, cero feeds/activos, cero entradas, cero artículos y cero usuarios. Worker vacío: recovered=0, enqueued=0, processed=0. Las fixtures se crean exclusivamente en esquemas aleatorios dentro de la BD terminada en _test y se eliminan al cerrar. Las capturas de fixtures no son contenido productivo.

## Comandos, pruebas y resultados

Credenciales mediante archivo privado fuera del checkout usando `node --env-file=…`; valores nunca impresos. Navegador usa PLAYWRIGHT_MODULE, AXE_PLAYWRIGHT_MODULE y CHROMIUM_PATH locales. PostgreSQL y Chromium requieren ejecución escalada autorizada en este entorno.

```sh
git status --short
git diff --check
node scripts/migrate.mjs --check
node tests/infrastructure.test.mts
node tests/navigation.test.mts
npm test
npx --no-install tsc --noEmit
npm run lint
npm run build
node tests/rss.integration.test.mts
node tests/cms.integration.test.mts
node tests/magazine.integration.test.mts
node scripts/check-rss.mjs
node scripts/migrate.mjs --cms --confirm=development  # dos ejecuciones locales
node scripts/rss-poll.mjs
```

Resultados: 35 tests unitarios correctos; 14 RSS (incluye suite), 14 CMS, 11 revista, 3 infraestructura y 2 navegación correctos. Build y TypeScript correctos. Lint: cero errores, seis warnings Fast Refresh preexistentes. Prueba TLS demuestra persistencia, fecha -05:00→UTC, autor/idioma/categoría, elementos incompletos, recorte/revocación de todas las copias y renovación de normalizador sin enviar validadores antiguos. Regresión de 304 y deduplicación sigue correcta. UI con detalle normalizado abierto: móvil 390 px/escritorio 1440 px sin overflow ni infracciones axe WCAG A/AA detectadas. Capturas en `/workspace/artifacts/zona-de-autos/phase6/`.

Incidencias de verificación: intentar iniciar el helper PG encontró un servidor local ya activo y falló; las conexiones de pruebas confirmaron disponibilidad, sin limpiar ni reiniciar datos. El primer escenario nuevo se colocó antes de pruebas que suponían catálogo vacío y provocó dos fallos de conteo; se movió después de las pruebas anteriores, conservando sus aserciones, y la suite completa pasó. No se atribuye ese fallo a producción. Se corrigió el ajuste de texto del detalle para móvil. CI existente ejecuta los archivos ampliados, pero no se ejecutó Actions remoto.

## Rollback, riesgos y costes

Detener worker y restaurar artefacto anterior conservando tablas/columnas aditivas y migración 0006 registrada. El lector anterior ignora JSON normalizado; no hacer DROP ni editar migraciones aplicadas. Si el lector anterior continúa ingestando o se cambian permisos con código anterior, el JSON nuevo puede quedar desactualizado: al volver a Fase 6 invalidar `normalizer_version` en staging bajo procedimiento revisado y releer fuentes autorizadas. No exponer snapshots antiguos como vigentes sin revalidación. Para deshabilitar toda ingesta, pausar/dar de baja feeds y detener scheduler. Backups y su restauración deben incluir columnas JSON; no se configuró backup gestionado ni se ensayó restauración externa.

Riesgos pendientes: derechos reales, disponibilidad de fuentes, robots verificado, DNS/salida, permisos SQL y hosting del worker. Diccionario limitado puede omitir entidades o atribuir menciones ambiguas; requiere revisión humana. Fechas fuera de formatos admitidos quedan desconocidas deliberadamente. Procedencia conserva solo el último snapshot, sin copia original para auditoría textual completa. Revocación no borra backups históricos; hace falta caducidad de backups. Retención/paginación/alertas externas y prueba de carga siguen pendientes como en Fase 5. No se hizo pentest ni escaneo de advisories.

Sin dependencias nuevas ni llamadas a modelos IA: coste IA de esta fase 0 USD. CPU/JSON y relectura inicial por versión aumentan ligeramente uso de la infraestructura RSS existente; no se contrataron servicios ni se modificaron estimaciones de Fase 5. Medir tamaño de snapshots y retención antes de escalar.
