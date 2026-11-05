# Fase 16 · Zona IA, multimedia y comunidad

Fecha: 2026-11-05, America/Bogota. Antes de editar se inspeccionaron Git, AGENTS.md, documentos de arquitectura/esquema/flujo/validación y fases 13–15, publicación, medios, catálogo, rutas, QA, API y CI. Se conservaron los cambios anteriores del checkout. Sin commit, push, despliegue, cambios DNS, migraciones productivas o destructivas.

## Resultado real y límites

`/zona-ia` ahora ofrece asesor **extractivo**: busca contenido publicado, devuelve extractos literales y citas a artículos/fichas internas con identidad de revisión y fecha. No hay modelo generativo, embeddings, proveedor de recomendaciones, precios conectados ni consumo IA. La interfaz lo declara. Preguntas sin evidencia producen abstención explícita; no se inventan vehículos, noticias, cifras, precios o ganadores. Consultas no se guardan en BD, no aparecen en URL y no salen a proveedores IA.

`/comunidad` ofrece encuestas editoriales, controles de privacidad, favoritos locales voluntarios y el estado real del newsletter. CMS añade Comunidad para revisores reales. Cada función utiliza sus permisos propios, sin una autorización conjunta para marketing.

Newsletter queda **no configurado**, sin formulario de correo ni suscriptores. La API rechaza con 503 antes de almacenar/enviar direcciones. Contrato `NewsletterProvider` y esquema de opt-in explícito preparados; no existe un adaptador activo ni un envío de confirmación simulado. La falta de proveedor/remitente/aviso autorizado no se oculta con una lista ficticia.

## Recuperación y citas

Se usan búsqueda española de Fase 15 y proyecciones públicas de revista/catálogo. Hasta tres términos informativos, tres búsquedas, tres artículos y tres fichas finales. Se eliminan palabras de pregunta comunes; no es comprensión semántica ni comparación personalizada. Una coincidencia relacionada puede no contestar todos los matices: el texto visible lo explica. Las preguntas genéricas sobre “el mejor auto” sin tema concreto se abstienen.

Antes de responder se vuelven a proyectar revisiones publicadas dentro de snapshot readonly repeatable-read, con fuentes/licencias y ancestros vigentes. Ediciones privadas no se exponen. Revocación de fuente retira citas/favoritos en la siguiente consulta. Los extractos de artículo son su resumen publicado (hasta 350 caracteres), los de ficha su resumen documentado; la selección puede provenir de coincidencia en cuerpo o entidad. No se reinterpretan especificaciones ni se extrae un precio descontextualizado. País/año/vigencia se consultan en la ficha. No se ejecutan instrucciones contenidas en preguntas o fuentes: no hay generador y React escapa el texto.

El contrato futuro `CitedGenerationProvider` exige evidencias, IDs de citas y límites de salida/uso/costo. **No se habilita solo por añadir una clave de API**: su futura implementación debe reservar presupuesto con Operación, validar cobertura de afirmaciones, abstenerse sin sustento y mantener revisión/riesgo. El costo actual por modelo es exactamente cero, no una estimación de tokens ficticios.

## Privacidad, sesiones y límites

No se crea cookie al visitar páginas o leer encuestas. El lector acepta una cookie funcional al interactuar con asesor, votos o resolver favoritos. Identificador aleatorio criptográfico de 32 bytes; en PostgreSQL solo hash SHA-256. Cookie HttpOnly, SameSite=Strict, ruta `/api/community`, Secure en HTTPS y fuera de desarrollo, duración 30 días. No se guarda IP, correo, fingerprint o conversación en estas tablas. El hosting puede tener logs propios: revisar sus políticas antes de despliegue; no se afirma ausencia universal de logs de infraestructura.

POST JSON con origen exacto, rechazo cross-site y token CSRF derivado del secreto aleatorio de cookie. Cuerpos limitados a 4 KB, validación estricta, sin CORS abierto. Respuestas privadas no-store/noindex; error de BD es 503, límite 429 con Retry-After. Formularios nuevos esperan hidratación; preguntas viajan por POST, nunca por GET. Sesión expirada permite reiniciar la interacción sin reintentar mutaciones automáticamente.

`community_control`: pausa y techo global diario de 1.000 solicitudes por defecto (10–10.000 configurable); asesor 6 por sesión/minuto (1–20), votos/resolución 10 por sesión/minuto, alta de sesiones 30 globales/minuto. Contadores atómicos compartidos PostgreSQL; orden global de bloqueo, intentos denegados se contabilizan sin rollback del límite. Crear otra cookie no elude el techo global. También se respeta la pausa global de Operación. Ajustes solo superadministrador/administrador activos, con versión optimista/motivo/auditoría; revisores ven uso real y costo cero.

El borrado propio requiere origen exacto y la cookie HttpOnly (sin depender de un token CSRF de sesión vigente); funciona incluso con sesión vencida, pausa o techo agotado. Las demás mutaciones de sesión exigen además token CSRF. Borrar sesión elimina la cookie y sus votos mediante FK cascade, sin borrar definiciones editoriales ni historial CMS. Contadores con hash expiran operativamente con limpieza de siete días; sesiones vencen a 30 días. El script de limpieza elimina sesiones vencidas y sus votos/contadores antiguos, registra únicamente conteos y bloquea producción. **No se instaló un cron gestionado**; se debe programar la limpieza diaria en el entorno autorizado antes de operar públicamente. Si no se ejecuta, los registros expirados pueden permanecer físicamente hasta la limpieza, aunque ya no autorizan interacción.

## Encuestas y favoritos

Encuestas originales creadas en borrador desde CMS por editor/administrador/superadministrador, activadas o cerradas con motivo y auditoría. Dos a seis opciones únicas, inicio/cierre explícitos, máximo 90 días. Definición inmutable también en BD; corregir exige cerrar y crear otra. Solo abiertas y dentro del periodo aparecen al público (hasta diez). La creación en CMS no publica artículos ni elude QA.

Voto único por `(poll_id, session_hash)` con persistencia PostgreSQL e idempotencia bajo concurrencia; un segundo envío no cambia la opción. Cierre/voto se sincronizan mediante locks. Resultados son conteos reales, no porcentajes o tendencias inventados. Son participación voluntaria, no muestra representativa ni garantía antifraude: otro navegador/sesión permite otra participación. No se usa rastreo para impedirlo. Borrar sesión y limpieza eliminan votos, de modo que los conteos pueden disminuir; la UI lo explica.

Favoritos requieren opt-in separado en el navegador. `zona-favorites-v1` guarda consentimiento e IDs tipados de artículo/vehículo (máximo 30), sin títulos/copias/historial, sin sincronización. Botones en artículos/fichas, consulta desde Comunidad con proyección pública actual, manejo de almacenamiento bloqueado y opción borrar/retirar. Nunca se sustituye un favorito retirado por otro ni se muestra una copia privada. La resolución envía únicamente IDs; no crea una lista de favoritos en servidor.

## Multimedia y rankings

Se mantienen imágenes/galerías de vehículo autorizadas, atribución/licencia visible, evidencia, dimensiones/variantes y lazy loading de Fases 13–14. No se descargaron imágenes ajenas ni se añadió proveedor/CDN ficticio.

Videos registrados nativos y embeds ahora usan `ConsentVideo`: **ningún iframe/source/track/video antes de permiso explícito por reproductor**. Texto explica proveedor/IP/datos/cookies; permiso no persiste al recargar. Rechazo por defecto, botón cargar y botón retirar desmontan reproductor. Retirar no promete borrar datos ya recibidos por el tercero. No hay thumbnails/preconnect/scripts de proveedores insertados para el video antes del permiso.

CMS permite registrar `video/youtube` con URL exacta `https://www.youtube-nocookie.com/embed/ID` (11 caracteres) o `video/vimeo` con `https://player.vimeo.com/video/ID` numérico, sin query/fragmento/usuario/puerto. Se exige registro con licencia, atribución y subtítulos VTT autorizados como para otros videos; verificar además accesibilidad/subtítulos y permiso de inserción del proveedor durante revisión editorial. No son prueba de derechos obtenidos automáticamente. Otros hosts/HTML arbitrario se rechazan. Iframe con título, sandbox limitado, referrer no-referrer, lazy, proporción 16:9, sin autoplay; Vimeo dnt y YouTube nocookie reducen exposición pero no se anuncian como ausencia total de rastreo. Los nativos mantienen controles y preload none, y su pista tampoco se solicita antes del permiso.

Rankings añaden `rankingMethodology` versionado: criterios/ponderación o regla de orden, alcance, fecha de evaluación y limitaciones. Campos en editor/previsualización y lectura pública, bibliografía desde fuentes existentes verificadas. QA marca metodología ausente como error y publicación/republicación exige completarla sin fecha futura. Publicaciones antiguas se conservan: si no tienen metodología estructurada muestran advertencia, sin fabricar una evaluación retrospectiva. El orden nunca se presenta como ganador universal o encuesta representativa.

## Migración y archivos

`0015_community.sql` aditiva: `community_control`, `community_sessions`, `community_rate`, `community_polls`, `community_votes`, índices y trigger de definición inmutable. Sin contenido de ejemplo; solo fila real de configuración inicial. Amplía el CHECK de MIME de cms_media para dos tipos nuevos: reemplazar esta restricción no elimina/reescribe registros y conserva tipos anteriores. Historial CMS intacto, PUBLIC revocado, sin extensiones.

Nuevos:

- `src/features/community/{model.ts,service.server.ts,advisor.server.ts,http.server.ts,functions.ts,client.ts,media.ts}`.
- `src/components/site/{community-pages.tsx,community.css,favorites.tsx}`; `src/components/content/consent-video.tsx`; `src/components/cms/community-manager.tsx`.
- `src/routes/comunidad.tsx`, migración 0015; `src/test/community.test.tsx`, `tests/community.integration.test.mts`, `scripts/check-community.mjs`, `scripts/community-cleanup.mjs`; este informe y ejemplo documental.

Existentes ajustados:

- `src/server.ts`: API de interacción y no-store; `src/routes/zona-ia.tsx`: asesor real extractivo; `src/routeTree.gen.ts` regenerado.
- CMS model/service/http: metodología y controles de publicación; registro seguro de MIME embed; endpoint privado Comunidad. `quality/engine.ts`: error por metodología ausente.
- `magazine/model.ts` y `public.server.ts`: proyectar metodología publicada sin exponer borradores.
- `cms/{article-editor,structured-editor,reference-manager,cms-panel}.tsx`: edición/previsualización/registro/admin.
- `site/{article-page,vehicle-page,site-shell,magazine-modules}.tsx`: metodología/favoritos/accesos; etiqueta de Zona IA ya no anuncia solo preparación, conserva descripción CMS administrada.
- `content/{content-blocks.tsx,content.css}`: renderer con consentimiento. `.github/workflows/ci.yml`: integración y navegador nuevos.
- `tests/magazine.integration.test.mts`, `scripts/check-magazine.mjs`: metodología original explícita en fixtures de ranking, sin relajar aprobación.
- Documentos ARCHITECTURE, IMPLEMENTATION_PLAN, EDITORIAL_WORKFLOW, DATABASE_SCHEMA, DECISIONS, RISK_MATRIX, AUDIT_LOG y VALIDATION actualizados.

Sin dependencias nuevas, cambios de lock/package o configuración privada de credenciales en esta fase. Los cambios previos del checkout se conservan y deben revisarse como conjunto antes de cualquier despliegue.

## Comandos y validación

Entorno privado fuera del checkout, sin imprimir credenciales:

```sh
node scripts/cms-local-db.mjs
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env --test tests/community.integration.test.mts tests/magazine.integration.test.mts tests/tools.integration.test.mts
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env --test tests/cms.integration.test.mts tests/quality.integration.test.mts tests/vehicles.integration.test.mts tests/seo.integration.test.mts tests/operations.integration.test.mts tests/infrastructure.test.mts tests/navigation.test.mts
npm test
./node_modules/.bin/tsc --noEmit
npm run lint
npm run build
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-community.mjs
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-magazine.mjs
# Solo desarrollo local, después de validar SQL final:
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/migrate.mjs --cms --confirm=development
# Repetir para comprobar idempotencia.
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/community-cleanup.mjs --confirm=development
```

Browser requiere Playwright/axe/Chromium, configurables mediante PLAYWRIGHT_MODULE, AXE_PLAYWRIGHT_MODULE y CHROMIUM_PATH. Harness crea servidor local/esquema aleatorio `_test` y publicaciones originales de fixture con revisión independiente; elimina esquema al terminar. Logo/medios externos bloqueados solo en test. El iframe de proveedor se intercepta con documento sintético aislado únicamente después del permiso: se prueba la política de carga/layout, **no se afirma probar la integración o rendimiento real de YouTube/Vimeo**. Capturas en `/workspace/artifacts/zona-de-autos/phase16`.

Incidencias: PostgreSQL estaba detenido; se recuperó metadata obsoleta y se reinició preservando volumen. Tipos de ruta requirieron regeneración normal del router. Las primeras pruebas de navegador detectaron interacción con campos controlados antes de hidratación; se corrigió el bloqueo inicial y método POST para que no se pierda el permiso ni se filtre la pregunta en una navegación GET. No se debilitaron comprobaciones de origen, consentimiento o permisos para hacer pasar pruebas.

## Costos, riesgos y rollback

Sin contratos o modelos nuevos: costo incremental de API/modelos/correo cero. PostgreSQL/CPU/almacenamiento dependen de concurrencia/retención y tarifas del hosting existente; no se conocen métricas de producción para dar un presupuesto real. El techo diario y los límites acotan trabajo autorizado, sin sustituir controles del hosting. Para generación/newsletter futuros medir costo real, configurar presupuestos, proveedor y envío/baja antes de activar; no existen cuotas de email o costos simulados.

Riesgos pendientes: relevancia de recuperación lexical limitada, abuso mediante múltiples sesiones hasta límite global, encuestas no representativas, conservación física sin scheduler de limpieza, políticas/logs de hosting, permisos y disponibilidad real de embeds, evaluación manual completa de lectores de pantalla y carga real. No se prometen CWV de campo ni ausencia de tracking del proveedor después del permiso.

Rollback: desactivar enlaces/interacción y cerrar acceso API, mantener tablas/configuración/registro y tipos MIME ampliados. No hacer DROP, borrar votos vigentes o modificar revisiones históricas por rollback. Conservar compatibilidad de lectura de nuevas metodologías; si se retira un embed, mostrar su estado no disponible, nunca volver a un reproductor sin consentimiento. La pausa global y `community_control.paused` permiten detener operaciones sin migrar ni publicar. No se desplegó en staging o producción.

## Resultado final de aceptación local

- 130 pruebas unitarias/componentes correctas (16 archivos).
- Integración: comunidad 15, revista 11, herramientas 12; regresiones CMS/QA/catálogo/SEO/operación/infraestructura/navegación 67. Total: 105 resultados correctos, sin skips. Borrado propio probado incluso con sesión vencida y pausa.
- Navegador Comunidad/asesor/CMS/favoritos/video: 390/1440 px, sin overflow ni infracciones WCAG detectadas por axe; sin errores de página. Verificados alta/activación CMS, voto real y borrado, persistencia local voluntaria, enlaces internos y abstención, cero solicitudes de proveedor de video antes de permiso, iframe lazy acotado y retirada. Capturas revisadas visualmente.
- Regresión navegador de revista/catálogo: ocho formatos, ranking metodológico de fixture, curación CMS, revisiones/301/archivo, galerías licenciadas, precios y noticias↔fichas correctos a 390/1440 px con axe. Navegación general a 360/390/768/1440 px correcta; contraste de tokens claro/oscuro correcto, mínimo observado 6,42:1. Auditoría automatizada no es certificación manual ni medición de campo del proveedor.
- TypeScript y build completos correctos. Lint sin errores; seis advertencias Fast Refresh preexistentes. Build conserva avisos anteriores de tsconfig-paths/inputValidator de revista.
- 0015 aplicada/repetida solo en desarrollo; 15 migraciones registradas e índice de encuestas presente. Cero usuarios, artículos, medios, entidades de vehículo, feeds, sesiones, encuestas, votos y contadores en la BD de desarrollo; solo la configuración real inicial de Comunidad. Limpieza vacía devuelve cero eliminaciones. Fixtures exclusivamente en esquemas `_test` eliminados.
- `git diff --check` y manifiesto de 15 migraciones correctos. No se alteró producción ni se contrató/activó IA o correo.
