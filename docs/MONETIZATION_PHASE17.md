# Fase 17 · Monetización y analítica

Fecha: 2026-11-05, America/Bogota. Se inspeccionaron Git, AGENTS.md, `/docs`, arquitectura/flujo/esquema/decisiones/riesgos/validación, CMS/QA, patrocinios existentes, rutas, cookies/consentimientos de Comunidad, hosting configurado, CI y tests antes de editar. Se conservaron las modificaciones de fases anteriores presentes en el checkout. Sin commit, push, despliegue, cambio DNS ni migración productiva/destructiva.

## Resultado real

- Espacios reservados para publicidad en portada después del hero y después del artículo, con tamaño fijo desde SSR/CSS y contenido claramente separado. Sin anuncios emergentes, interstitials, adhesivos que cubran lectura, autoplay, scripts o imágenes de redes publicitarias.
- Campañas de texto originales en CMS: borrador → activación/cierre con motivo, permiso real de administración y auditoría. La definición es inmutable también en BD; para corregir, cerrar y crear otra. Inicio/fin determinan visibilidad en cada carga/petición; sin campañas vigentes, el mismo espacio muestra reserva, no un anuncio ficticio.
- Patrocinio existente conservado en tarjetas, cabecera y pie. Afiliación declarada añadida como metadatos de revisión CMS, con aprobación editorial independiente y destinos marcados como sponsored/nofollow/noreferrer.
- `/comercial`: formulario de consulta con permiso específico, aviso versionado, recepción real en registro propio, idempotencia y borrado por código privado. **Deshabilitado inicialmente**, sin formulario de contacto activo hasta que administración configure responsable, contacto de privacidad y aviso autorizado.
- `/privacidad`: medición opcional propia, aceptar/rechazar con igual presentación y retirada con borrado. GPC/Do Not Track respetados en cliente y API. Sin alta automática por usar Comunidad, favoritos, videos o formularios comerciales.
- CMS «Monetización y analítica»: vistas/acciones/sesiones consentidas desde eventos PostgreSQL reales, campañas y gestión comercial separada por roles. Sin ingresos, conversiones, CTR, datos de tráfico o proveedores simulados.

No hay proveedor de anuncios, analítica externa, CRM, correo comercial, procesador de pagos o modelos IA activado. No se contrataron servicios ni se compartieron datos con terceros. Los contratos de adaptadores preparados no tienen implementación ni flag de activación automática. Se conservan el logo y multimedia ya existentes; los videos mantienen su consentimiento por reproductor de Fase 16.

## Independencia y declaración comercial

Una campaña no modifica artículos, fuentes, puntuaciones, agrupamiento, prioridades, QA, revisiones o fechas editoriales. Solo administración puede crear/activar/cerrar publicidad; editores ven el panel agregado pero no contactos ni configuración comercial. Redactores/colaboradores no acceden al panel. Todas las decisiones se verifican en servidor contra cuenta activa/rol actual, no contra permisos enviados por cliente.

`affiliate` opcional en documento CMS: `authorized`, declaración visible (hasta 600 caracteres) y hasta seis enlaces con etiqueta/comercio/URL HTTPS. Se registra únicamente un acuerdo efectivamente autorizado por el editor responsable; el código no acredita contratos externos. No se precargan afiliados ficticios. Drafts pueden conservar autorización pendiente; QA y aprobación/publicación bloquean afiliación sin autorización, declaración de al menos 20 caracteres o enlaces válidos. Cambiar afiliación crea una revisión y no sustituye la declaración pública hasta aprobación/publicación habituales. La vista previa usa la misma declaración. Publicaciones antiguas sin este campo permanecen compatibles.

Todos los enlaces de afiliación aparecen dentro de «Enlaces de afiliación», con declaración y comercio visibles. Campañas muestran «Publicidad» y anunciante. Destinos usan `rel="sponsored nofollow noopener noreferrer"`, referrer no-referrer y apertura explícita del lector; no hay solicitud automática al comercio. Validación rechaza credenciales/secretos comunes y datos personales en query; el editor debe revisar también parámetros no reconocidos y acuerdo real. Abrir el comercio sí contacta a ese sitio como navegación deliberada; no se promete impedir que el comercio observe su propia visita.

## Reserva y rendimiento

Dos posiciones: `home-banner` y `article-footer`. Reserva de 284 px en móvil (≤760 px), 244 px en escritorio; altura mínima/máxima igual, ancho de contenedor responsive, etiqueta fija y creatividad contenida. El espacio existe antes de leer la campaña y se conserva vacío/cerrado/con error de servicio. No se agregan iframes, imágenes, scripts o estilos arbitrarios. El fetch inicial solo consulta `/api/business/slots` propio, sin registrar medición o enviar identificadores de analítica.

La creatividad reemplaza el placeholder como unidad independiente para no desplazar sus nodos reutilizados dentro del espacio. La prueba retrasa la respuesta deliberadamente y mide altura, posición del contenido siguiente y entradas LayoutShift después de activar: **CLS observado del reemplazo 0 a 390 px (284 px) y 0 a 1440 px (244 px)**, geometría idéntica. No equivale a CWV de campo, rendimiento de una red publicitaria inexistente ni garantía de CLS cero de toda página/contenido futuro. Medir hosting/contenido real en staging antes de desplegar.

## Medición consentida y minimización

Sin elección afirmativa no se llama a `/api/insights/*`, no se crea cookie/identificador de analítica ni se guardan eventos. No hay popup de consentimiento que bloquee lectura; enlace permanente «Privacidad y medición» en footer. La preferencia local solo se escribe al elegir y contiene versión, aceptación/rechazo y expiración, no identificadores/historial.

Aceptar autoriza 30 días de medición propia y crea cookie `zona_insights`, aleatoria de 32 bytes, HttpOnly, SameSite=Strict, ruta `/api/insights`, Secure en HTTPS/fuera de desarrollo. BD guarda hash SHA-256 (no el token en claro), versión/fecha de consentimiento y expiración. Solo el botón afirmativo crea o renueva explícitamente la sesión por 30 días; reanudar lectura consulta una sesión existente sin crear otra si expiró. El permiso de analítica es independiente de la cookie funcional de Comunidad.

Eventos permitidos:

| Evento                     | Significado real                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------ |
| page_view                  | Vista de categoría de página con permiso                                             |
| tool_submit                | Envío válido del formulario de buscador/calculadora, no garantía de cálculo correcto |
| advisor_query              | Intento de consulta al asesor, no respuesta garantizada                              |
| poll_vote                  | Intento de voto, no necesariamente voto aceptado                                     |
| favorite_change            | Activación/cambio de favoritos solicitado, no garantiza escritura en almacenamiento  |
| commercial_submit          | Intento de envío comercial, no contrato/venta/contacto recibido garantizado          |
| affiliate_click / ad_click | Clic observado en enlace declarado, sin transferencia de historial                   |
| video_consent              | Acción de permitir cargar video, no reproducción completa                            |

Payload estricto: `{id UUID, event enum, page enum}`. Hora del servidor, no timestamps o métricas inventadas por cliente. Dimensiones solo home/articles/article/vehicles/vehicle/section/search/comparison/calculators/advisor/community/commercial/privacy; nunca admin/API o ruta desconocida. No se envían slugs/IDs de artículos, URL completa, query/fragmento, búsquedas, preguntas, importes, datos de formularios, destinatarios de enlaces, referrer, IP, fingerprint o user agent. Query y fragmento se descartan antes de clasificar. Los listeners leen únicamente marcador fijo `data-insight`; no serializan el formulario o destino del enlace.

POST de origen exacto, rechazo cross-site, JSON acotado a 8 KB y token CSRF para registrar eventos con cookie vigente. UUID único deduplica reintentos/concurrencia. Contadores PostgreSQL compartidos, por defecto techo de recepción de 5.000 solicitudes/día (configurable 10–50.000), 60 eventos/sesión/minuto, 30 consentimientos globales/minuto y 10 envíos comerciales globales/minuto. Intentos denegados se contabilizan; no se usan IP/fingerprinting para repartir límites. Pausa propia para analítica y pausa global de Operación. Retirada/borrado no dependen de límites o pausa.

Señales GPC y DNT=1 bloquean aceptación y recepción de eventos en servidor; el cliente tampoco los envía. Retirada detiene medición local inmediatamente, invalida cookie y elimina sesión/eventos con cascade; comparte locks con ingesta para que una carrera no reponga datos borrados. Las elecciones de permiso en una pestaña se serializan para que una aceptación tardía no anule una retirada posterior. En otras pestañas se respeta el cambio de preferencia; no se garantiza identidad humana o antifraude absoluto. Un cliente puede falsificar eventos como en cualquier telemetría cliente: no presentarlos como medición certificada de personas/compras.

Borrado de analítica exige origen exacto y cookie propia, incluso expirada; no requiere un CSRF de sesión vigente ni crea sesión para borrar. Preferencias bloqueadas/storage inaccesible hacen que la medición falle cerrada. Fallos de medición nunca impiden lectura, asesor, herramientas o contacto. Error de backend no genera números de ejemplo.

## Formularios comerciales y acceso

Estado inicial `commercial_enabled=false`, responsable/contacto/aviso vacíos. Para habilitar, administrador configura datos reales y motivo; servidor y CHECK SQL requieren responsable/contacto/aviso. El código no inventa responsable, política legal o remitente. La pantalla muestra aviso y conservación antes del consentimiento; si no está configurado no se ofrece un campo de correo. Ejemplo original solo en fixtures `_test`.

Campos: nombre, correo, empresa opcional y mensaje acotado, checkbox requerido para **responder solo esta consulta**, versión exacta del aviso, request UUID y secreto de borrado generado en navegador. No adjuntos, pagos, documentos, newsletter ni autorización de cesión. Formulario POST bloqueado hasta hidratación; sin datos personales en query. HTML y API validan permiso; aviso cambiado devuelve 409 y exige recargar/revisar. Si falla la confirmación, no prometer que el envío se completó.

El registro conserva consentimiento/hora, snapshot del aviso/responsable/contacto/retención y datos de consulta. Hashes de código y payload permiten reintento idempotente con mismo UUID, evitando duplicados mientras el aviso y configuración siguen vigentes. El recibo confirma **registro local del medio**, no envío a email/CRM externo. No se envía ningún correo automático. Código e identificador se muestran al recibir; no se persisten en localStorage ni analítica. El lector debe guardarlos o usar el contacto de privacidad del aviso. Cambiar aviso o deshabilitar recepción puede bloquear una confirmación pendiente; el contacto de privacidad permite tramitarla sin afirmar un envío duplicado.

Borrado con UUID+secreto de alta entropía, hash comparado en servidor, respuesta genérica sin revelar existencia; funciona sin aceptar analítica ni cookies de Comunidad. Solo administración ve contactos vigentes (hasta 50 en panel) y puede eliminarlos con motivo/auditoría; editor recibe lista de contactos vacía. No se vincula un lead a cookies/eventos ni se incluyen datos de contacto en auditoría automática. No copiar PII a los motivos libres de auditoría.

## Panel, retención y límites de interpretación

Panel desde registros aceptados, últimos 30 días, agrupación UTC, vistas/interacciones y sesiones con eventos. «Sesión» no significa persona única y los envíos son intentos; no se extrapola al tráfico sin consentimiento. Al retirar/borrar o limpiar expirados las métricas pueden disminuir; no se conserva un agregado irreversible que contradiga la retirada. Sin datos hay estado vacío; fallo de consulta muestra error. Ingresos/CTR/atribución/CWV no disponibles se muestran como tales, nunca cero ventas fabricadas o tasas calculadas sin denominador.

Política: eventos y sesiones 30 días; límites dos días; contactos de uno a 90 días según aviso (30 por defecto). `scripts/business-cleanup.mjs` elimina expirados y solo imprime conteos. Requiere confirmación de desarrollo/staging, bloquea producción. **No se instaló cron gestionado**: programar limpieza diaria y comprobar backups/logs de hosting antes de operar públicamente. Sin ejecutar el script pueden permanecer físicamente registros expirados hasta limpieza, aunque sesión expirada ya no autoriza eventos y contactos vencidos no se muestran. Retirada explícita elimina datos de la base activa inmediatamente; backups/logs tienen política de infraestructura pendiente y no se promete borrado retroactivo automático de copias.

## Esquema y archivos

Migración aditiva `0016_business.sql`, sin modificar 0001–0015: `business_control`, `insights_visitors`, `insights_events`, `business_limits`, `business_campaigns`, `business_leads`; PK/FK/checks/índices, trigger de campaña inmutable y PUBLIC revocado. Solo fila inicial de configuración real; cero semillas de tráfico/contactos/campañas. Campo JSONB opcional de afiliación en revisiones existentes, sin reescribir historial.

Nuevos:

- `src/features/business/{model.ts,service.server.ts,http.server.ts,client.ts,functions.ts}`.
- `src/components/site/{business-widgets.tsx,business-pages.tsx,business.css}`; `src/components/cms/{business-panel.tsx,affiliate-editor.tsx}`; `src/components/content/affiliate-disclosure.tsx`.
- `src/routes/{comercial,privacidad}.tsx`, migración 0016, `src/test/business.test.tsx`, `tests/business.integration.test.mts`, `scripts/{check-business.mjs,business-cleanup.mjs}`, este informe y ejemplo documental.

Existentes ajustados:

- `src/server.ts`: API propia/no-store; `src/routeTree.gen.ts` regenerado por build.
- CMS model/service/http y quality/engine: afiliación, guard/error QA y endpoints privados con permisos; magazine model/public.server proyectan solo revisión publicada.
- CMS article-editor/structured-editor/cms-panel: edición/previsualización y panel.
- Site shell/editorial-home/article-page: enlaces de privacidad/comercial, tracker consentido y dos reservas; tarjetas/patrocinio existentes preservados.
- Tool-pages, community-pages, favorites y content/consent-video: marcadores de evento fijo, sin modificar sus permisos/fórmulas/función principal.
- `.github/workflows/ci.yml`: integración y navegador nuevos. Docs ARCHITECTURE, IMPLEMENTATION_PLAN, EDITORIAL_WORKFLOW, DATABASE_SCHEMA, DECISIONS, RISK_MATRIX, AUDIT_LOG y VALIDATION.

No dependencias, package/lock, credenciales privadas, datos productivos o proveedores nuevos en esta fase. El checkout también contiene trabajo anterior sin commit: no confundir su inventario completo con cambios exclusivos de fase 17.

## Comandos y evidencia

Archivo privado de entorno fuera del checkout; no se imprimieron credenciales:

```sh
node scripts/cms-local-db.mjs
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env --test tests/business.integration.test.mts tests/cms.integration.test.mts tests/magazine.integration.test.mts tests/quality.integration.test.mts tests/seo.integration.test.mts
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env --test tests/community.integration.test.mts tests/tools.integration.test.mts tests/vehicles.integration.test.mts tests/operations.integration.test.mts tests/infrastructure.test.mts tests/navigation.test.mts
./node_modules/.bin/tsc --noEmit
npm test
npm run lint
npm run build
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-business.mjs
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-community.mjs
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/migrate.mjs --cms --confirm=development
# Repetido para verificar idempotencia.
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/business-cleanup.mjs --confirm=development
```

Harness de navegador necesita Playwright/axe/Chromium (PLAYWRIGHT_MODULE, AXE_PLAYWRIGHT_MODULE, CHROMIUM_PATH). Solo localhost y esquema aleatorio `_test`, datos originales explícitos, aprobación editorial independiente, borrado del esquema al terminar. Logo/medios de fixture bloqueados solo en harness. No visita comercios externos: el clic de afiliación se observa y se impide únicamente la navegación de salida durante la prueba. El collector propio, cookies, consentimiento, métricas y leads sí funcionan realmente contra PostgreSQL de prueba; no se sustituyeron por estadísticas de ejemplo.

Incidencias corregidas: PostgreSQL local detenido se reinició preservando volumen. Error de tipado de UUID corregido; payloads de eventos mantienen UUID real para cada acción. Test inicial de edición publicada usaba redactor sin permiso: se mantuvo el rechazo y se corrigió el actor del test a administrador, sin debilitar CMS. Se separaron expectativas de pausa 503 y cuota 429. Se corrigió CLS interno del placeholder al reemplazar creatividad dentro de la reserva. Selector de patrocinio se acotó a su declaración porque la etiqueta existente aparece legítimamente más de una vez. No se retiraron comprobaciones de permisos o privacidad.

Capturas de pruebas en `/workspace/artifacts/zona-de-autos/phase17`. Los conteos, campañas y responsables de fixture nunca se insertan en la BD de desarrollo o producción.

## Costos, riesgos y rollback

Costo nuevo de API/anuncios/pagos/modelos/correo: cero contratos y cero llamadas a proveedores. CPU/almacenamiento de PostgreSQL según volumen y retención, dentro de la infraestructura existente, sin estimación financiera de producción no medida. Techo inicial 5.000 solicitudes/día y retención acotada; medir contención de contadores, índices, consultas de panel, limpieza/vacuum y spam de formularios con carga real antes de staging. No hay recaudación o modelo IA facturado que estimar.

Pendientes: responsable/aviso comercial autorizados, operación de borrado y backups/logs de hosting, cron de limpieza, autorizaciones reales de cada campaña/acuerdo afiliado y prueba de carga. Medición consentida tiene sesgo de selección; no certifica personas/ventas. Un atacante puede renovar sesiones hasta el techo global, sin prevención basada en IP. Direcciones/datos comerciales se guardan en BD privada con TLS fuera de desarrollo; revisar permisos de BD/backups y acceso administrativo antes de activar recepción. El código no constituye una revisión legal de avisos o contratos.

Rollback: pausar analítica, deshabilitar recepción y cerrar campañas con controles existentes; retirar nuevos accesos si hace falta sin retirar endpoint de borrado de datos. Mantener tablas/configuración/compatibilidad de lectura de afiliación y declaraciones históricas, sin DROP o reescritura de revisiones. No volver a habilitar scripts o seguimiento implícito al revertir. Preservar tamaño de reservas para no introducir un salto al cambiar campaña. No se desplegó a staging o producción.

## Resultado final de aceptación local

- 138 pruebas unitarias/componentes correctas (17 archivos).
- 119 resultados de integración seleccionada correctos: monetización 14; CMS 14, revista 11, QA 9, SEO 15; Comunidad 15, herramientas 12, catálogo 11, Operación 13, infraestructura 3 y navegación 2. Sin skips. Renovación solo por opt-in explícito verificada en PostgreSQL.
- Navegador de monetización correcto: campañas/publicaciones reales de fixture con revisión independiente; geometría idéntica y CLS de reemplazo 0 a 390/1440; declaraciones claras; cero solicitudes de medición previas al permiso, GPC, eventos reales/panel, datos comerciales solo con aviso/checkbox, código/borrado, retirada cookie/cascade y cero navegación/transferencia automática a comercios. Sin errores de página ni infracciones WCAG detectadas por axe en las pantallas probadas. Capturas revisadas visualmente.
- Regresión navegador Comunidad/asesor/CMS/encuestas/favoritos/video correcta a 390/1440 con axe. `scripts/check-navigation.mjs`: navegación, ocho áreas, búsqueda de áreas, temas/persistencia, anchors, sin overflow a 360/390/768/1440, raíz 200 y desconocida 404. `scripts/check-contrast.mjs`: tokens claro/oscuro correctos, mínimo observado 6,42:1.
- TypeScript, build y manifiesto de migraciones correctos. Lint sin errores, seis advertencias Fast Refresh anteriores. Build conserva avisos previos de tsconfig-paths y inputValidator de revista. `git diff --check` correcto.
- Migración 0016 aplicada y repetida únicamente en desarrollo local: 16 migraciones; cero usuarios, artículos, medios, vehículos, sesiones/encuestas/votos de Comunidad, visitas/eventos, leads, campañas y contadores comerciales de fixture. Solo configuración inicial de negocio; `commercial_enabled=false`. Limpieza vacía retorna cero eventos/sesiones/leads/contadores eliminados.
- Ningún proveedor de pago, analítica/anuncios/correo externo, contrato o modelo IA activado; ninguna publicación o cambio de producción. Pendiente programar limpieza y validar responsable/aviso/backups/carga antes de operar públicamente.
