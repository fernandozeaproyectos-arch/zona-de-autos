# Esquema de datos

## Estado implementado en Fase 3

PostgreSQL local contiene las migraciones aditivas 0001 (infraestructura), 0002 (CMS) y 0003 (restricciones). El registro de migraciones conserva checksums y fecha; scripts/migrate.mjs aplica todo en transacción sin arranque automático.

Entidades reales: cms_users, cms_sessions, cms_authors, cms_terms (categorías/etiquetas), cms_sources, cms_media, cms_articles, cms_revisions, cms_revision_terms, cms_revision_sources, cms_revision_media y cms_audit. Los roles y estados son exactamente los solicitados en PROMPT 3. Las contraseñas son hashes scrypt; solo se guarda el digest de tokens de sesión. Revisiones, relaciones de revisión y auditoría tienen triggers que impiden UPDATE/DELETE. Los punteros de revisión usan claves foráneas compuestas para pertenecer al mismo artículo. 0003 impide aprobar/publicar una revisión distinta de la actual, archivar conservando visibilidad y mezclar categoría/etiqueta.

La verificación se realizó con PostgreSQL real, datos temporales y desarrollo local. No hay esquema de staging/producción aplicado. Ver CMS_PHASE3.md para archivos, permisos, pruebas y límites.

## Modelo conceptual original y extensiones futuras

La siguiente tabla conserva el diseño inicial de Fase 0; sus nombres genéricos corresponden al modelo conceptual, no a tablas adicionales implementadas. AI jobs y sus integraciones siguen pendientes; no se afirma que existan.

| Entidad                         | Campos principales                                                                                                                                                                 | Restricciones propuestas                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| profiles                        | id UUID, identity_subject, display_name, created_at                                                                                                                                | subject único; identidad y credenciales gestionadas por proveedor, no contraseñas locales                  |
| roles / profile_roles           | role_id, profile_id                                                                                                                                                                | par único; roles administrados solo por personal autorizado                                                |
| articles                        | id, slug, author_id, working_revision_id, published_revision_id, state, lock_version, created_at, updated_at                                                                       | slug único; FK de revisiones debe pertenecer al mismo artículo; publicación solo por transición autorizada |
| article_revisions               | id, article_id, revision_number, title, excerpt, body, created_by, created_at                                                                                                      | UNIQUE(article_id, revision_number); revisiones inmutables; validar y sanear cuerpo antes de renderizar    |
| editorial_reviews               | id, revision_id, reviewer_id, decision, reason, created_at                                                                                                                         | decisión permitida; aprobaciones vinculadas a revisión exacta                                              |
| categories / article_categories | id, slug, name / article_id, category_id                                                                                                                                           | slug único, tabla puente con par único                                                                     |
| media_assets                    | id, storage_key, mime_type, size_bytes, checksum, alt_text, license, attribution, uploaded_by                                                                                      | clave única; MIME/tamaño validados; no binarios en BD                                                      |
| revision_media                  | revision_id, media_id                                                                                                                                                              | referencias por revisión; impedir borrar medios publicados                                                 |
| sources                         | id, canonical_url, publisher, license, authorization_status                                                                                                                        | URL normalizada; acceso solo con autorización válida                                                       |
| revision_sources                | revision_id, source_id, retrieved_at, checksum, evidence_ref                                                                                                                       | evidencia y procedencia; referencia privada si fuente no redistribuible                                    |
| ai_jobs                         | id, article_id, input_revision_id, result_revision_id, idempotency_key, status, provider, model, prompt_version, input_tokens, output_tokens, estimated_cost, currency, created_by | idempotency_key único; sin secretos; resultados no se publican solos                                       |
| audit_events                    | id, actor_id, entity_type, entity_id, action, revision_id, occurred_at, correlation_id                                                                                             | append-only con acceso restringido; evitar cuerpos completos y datos sensibles                             |

Relaciones: perfil 1:N artículos; artículo 1:N revisiones; revisión 1:N evaluaciones; artículo N:M categorías; revisión N:M fuentes y medios. UUID para identidades, timestamps UTC, numeric para costos, valores cerrados para estados. Índices sobre slug, estado/fecha de publicación, article_id/revision_number y claves foráneas consultadas.

## Integridad y seguridad

Publicar en transacción: comprobar rol, versión aprobada y lock_version; fijar published_revision_id y evento de auditoría. La lectura pública consulta únicamente la revisión publicada. Mantener estado editorial de trabajo separado de la visibilidad pública cuando un artículo publicado se vuelve a editar. Borradores y medios privados no deben estar en buckets públicos. Validar permisos en backend; usar RLS si el proveedor expone la BD al cliente, con tests de denegación.

## Retención y migración futura

Acordar retención de auditoría, fuentes e IA y procedimiento de anonimización antes de recopilar PII. No borrar en cascada evidencia editorial. Planificar backups cifrados, restauración en staging y RPO/RTO con el propietario. Introducir cambios aditivos, backfill acotado y rollback compatible; cualquier eliminación o transformación destructiva de producción requiere aprobación explícita. Ninguna de estas operaciones se ejecutó en Fase 0.

No se incluyen tablas de vehículos, anuncios, leads ni pagos: requieren confirmar si el producto incluye marketplace.

## Ampliación Fase 4

0004 agrega published_slug, cms_article_paths (alias públicos reservados e inmutables), cms_home_modules y cms_home_slots. El trigger sincroniza la URL con published_revision_id y permite 301 al cambiar de slug, sin exponer el slug de un borrador. Los documentos añaden format, coverMediaId, keyPoints y sponsor opcionales; las revisiones antiguas no se reescriben. Bloques nuevos: qa, step, ranking, comparison y video. cms_media admite MP4/WebM con captions_url; se amplía el CHECK MIME sin borrar datos. Ver MAGAZINE_PHASE4.md.

## Migración 0005 · RSS

Adición local validada: `rss_feeds` (catálogo/derechos, versión optimista, validadores, frecuencia y salud), `rss_items` (identidad canónica global), `rss_feed_items` (procedencia, URL de feed consultado y resumen permitido por fuente), `rss_item_urls` (aliases de canónica), `rss_external_keys` (aliases GUID por feed), `rss_jobs` (cola y leases), `rss_host_limits` (ritmo y exclusión global por host), `rss_runs` (consultas inmutables, URL efectiva consultada, HTTP/error/cantidades). FK hacia categorías/usuarios CMS; índices únicos evitan trabajos activos y entradas duplicadas. Las mutaciones de catálogo se registran en auditoría CMS. No crea artículos ni altera sus revisiones. Cinco migraciones aplicadas y repetidas solo en desarrollo local. [Detalle y rollback](RSS_PHASE5.md).

## Migración 0006 · normalización RSS

Adición nullable de `rss_feed_items.normalization` (JSONB versionado, atributos con procedencia, fecha declarada/desfase, idioma, autores, etiquetas, menciones y avisos), `normalized_at` y `rss_feeds.normalizer_version`. Sin backfill inventado: filas antiguas pendientes hasta respuesta 200 autorizada; el worker renueva validadores una vez por versión. Revocación/recorte de resúmenes afecta tanto columna como JSON. Es el último snapshot, no historial textual completo. Seis migraciones aplicadas/repetidas solo localmente. [Detalle](NORMALIZATION_PHASE6.md).

## Migración 0007 · acontecimientos

Adición de `editorial_event_policies` (configuración append-only), `editorial_events` (identidad, referencia inicial, decisión manual y versión), `editorial_event_members` (una pertenencia por identidad canónica, relación, fingerprint, razones y bloqueo), `editorial_event_runs` (algoritmo, política, hash, alcance e instante) y `editorial_event_scores` (snapshots inmutables por evento/ejecución). No duplica textos fuente/resúmenes ni modifica artículos. Referencias a RSS/usuarios y auditoría CMS existente. Siete migraciones locales; una política inicial y cero acontecimientos. [Esquema y rollback](EVENTS_PHASE7.md).

## Migración 0008 · evidencia factual

Adición de `factual_cards` (event_id único, versión, lagunas y revisión sensible ligada a hash), `factual_sources` (RSS por referencia o documento manual con derechos/fecha/fragmento acotado/independencia), `factual_claims` (datos estructurados con citas, estado de revisión y firma comprobada). Documentos únicos por URL/ficha, rangos de cita sin copiar la declaración, revisión/auditoría CMS existente. Sin backfill o contenido ficticio. Ocho migraciones solo locales, tablas factuales vacías en desarrollo. [Esquema, retención y rollback](FACTUAL_PHASE8.md).

## Migración 0009 · glosario y guía

`editorial_glossary_records` conserva identidad/estado/versiones actual y aprobada; `editorial_glossary_revisions` almacena snapshots inmutables y vínculo a importación; `editorial_glossary_reviews` conserva decisión/actor/motivo/fecha; `editorial_dictionary_imports` registra procedencia, checksum y cantidades inmutables. Una guía original inicial del producto, sin términos importados. FK compuestas impiden referencias de revisión cruzadas. Nueve migraciones locales; cero términos/importaciones en desarrollo. [Esquema y rollback](GLOSSARY_PHASE9.md).

## Migración 0010 · calidad (Prompt 11)

Adición de `cms_quality_policies` (política inmutable), `cms_article_quality_context` (vínculo factual auditado), `cms_quality_runs` (artículo/revisión, firma, score/hallazgos), `cms_quality_reviews` (revisor, checklist, alertas/motivo y alto riesgo) y `cms_section_regeneration_requests` (solicitud ligada a revisión, siempre bloqueada sin proveedor). Informes/decisiones/solicitudes inmutables; FK compuesta impide reutilizar revisión de otro artículo. Diez migraciones locales, una política y cero datos de QA/artículos de prueba. No se presume una Fase 10. [Detalle](QUALITY_PHASE11.md).

## Fase 12 · migración 0011_operations

Migración aditiva, aplicada solo en desarrollo local y esquemas `_test`; anteriores intactas.

| Tablas                                                      | Finalidad                                                                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| editorial_ops_settings / editorial_ops_control              | Configuraciones inmutables, puntero actual, pausa, versión optimista y motivo                                |
| editorial_publication_jobs / editorial_publication_attempts | Intenciones únicas artículo/revisión/fecha; una activa/artículo; intentos inmutables y backoff               |
| editorial_publications                                      | Registro inmutable, revisión única; configuración/zona/día/actor/job; legacy observado con actor desconocido |
| editorial_rss_dispatches                                    | Reserva serializada e inmutable de cada intento real antes de red                                            |
| editorial_ops_worker_runs                                   | Heartbeat real, estado, duración, contadores y código neutro                                                 |
| editorial_budget_reservations / editorial_budget_events     | Reservas idempotentes con expiración, liberación y eventos inmutables                                        |
| editorial_ai_usage                                          | Recibos únicos e inmutables, tokens, costo en microUSD, latencia y huella                                    |
| editorial_ops_alerts / editorial_ops_alert_events           | Estado deduplicado, versión, reconocimiento y eventos inmutables                                             |

FKs contra CMS/RSS, estados acotados, índices de pendientes/tiempo, privilegios PUBLIC revocados. Pausa/capacidad/registro se confirman en la misma transacción de publicación. Datos son de servidor; no hay endpoint público para escribir recibos. [Esquema operativo, límites y rollback](OPERATIONS_PHASE12.md).

## Fase 14 · migración 0012_vehicles

Aditiva y sin semillas. Jerarquía e identidad inmutables, relaciones verificadas por trigger y PostgreSQL >=15 para unicidad de NULL. Tipos/unidades/rangos y evidencia individual se validan en servidor sobre JSON de revisión.

| Tabla                                      | Responsabilidad                                                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| vehicle_entities                           | Marca/modelo/generación/versión con padre correcto, slug único entre hermanos, propietario                                   |
| vehicle_sources / vehicle_source_revisions | Puntero de fuente y versiones inmutables de licencia/permiso/comprobación/expiración                                         |
| vehicle_revisions                          | Documento versionado: nombre, años, especificaciones, equipo, precios por país/moneda/vigencia, galería y evidencia por dato |
| vehicle_records                            | Revisión actual/publicada de la misma entidad, versión optimista                                                             |
| vehicle_revision_sources                   | Referencias inmutables a revisiones de fuente exactas                                                                        |
| vehicle_reviews                            | Decisiones/motivos/revisores inmutables; publicación independiente                                                           |
| vehicle_article_links                      | Entidades vinculadas a revisión CMS exacta; públicas solo desde revisión publicada                                           |

FKs e índices, historial inmutable, PUBLIC revocado. Cambios de artículo guardan opcional `vehicleIds` y joins sin modificar revisiones antiguas. No hay tabla de inventario, cotizaciones conectadas o precios precargados. [Semántica de precios, fuentes y rollback](VEHICLES_PHASE14.md).

## Fase 13 · migración 0013_seo

Aditiva; no modifica 0001–0012 ni siembra contenido/configuración productiva. `cms_articles.first_published_at` conserva la primera fecha registrada (ledger si existe, fecha conocida como fallback) con trigger que la mantiene al republicar. `cms_media.width`, `height` y `responsive_variants` admiten metadatos de archivos autorizados existentes: dimensiones emparejadas/acotadas, JSON array máximo ocho, validación de proporción/tipos/URL en servidor. Sin generar archivos ni contratar CDN. Documentos CMS/fichas añaden opcional `seo` versionado; artículo añade `updateNote`. Imagen social del artículo se guarda en referencias de medios inmutables y firma QA. Metadatos antiguos ausentes conservan compatibilidad. No se añaden tablas de métricas de tráfico o indexación ficticias. [Esquema, pruebas y rollback](SEO_PHASE13.md).

## Fase 15 · migración 0014_tools

Aditiva: función SQL inmutable `editorial_article_search_text(jsonb)` y GIN `cms_revision_search_spanish_idx` sobre `to_tsvector('spanish', editorial_article_search_text(document))` de cms_revisions. Sin extensiones/tablas/semillas nuevas; consultas unen exclusivamente published_revision_id y verifican derechos. Catálogo y vínculos de revisiones existentes proporcionan entidades. Escenarios financieros solo en URL/memoria, sin almacenamiento. 0014 aplicada/repetida en desarrollo local: 14 migraciones, cero usuarios/artículos/medios/vehículos/feeds. [Detalle/rollback no destructivo](TOOLS_PHASE15.md).

## Fase 16 · 0015_community

| Tabla              | Finalidad                                                                       |
| ------------------ | ------------------------------------------------------------------------------- |
| community_control  | Fila única real de pausa/techo global/límite asesor/versión optimista           |
| community_sessions | Hash de token aleatorio y expiración; sin IP/email/conversación                 |
| community_rate     | Contador atómico por alcance/periodo, incluida cota global                      |
| community_polls    | Pregunta/opciones/fechas inmutables, estado borrador/activo/cerrado y autor CMS |
| community_votes    | Opción única por encuesta/sesión; FK cascade al borrar sesión                   |

PUBLIC revocado, índices de expiración/encuestas y trigger de definición inmutable. CHECK de MIME ampliado conservando registros/tipos previos para video/youtube y video/vimeo; captions obligatorios conservados. `rankingMethodology` opcional en documentos inmutables antiguos, obligatoria mediante QA/guard para nuevas publicaciones con ranking. No hay tablas de favoritos, suscriptores, preguntas o consumo IA ficticio. Limpieza explícita de sesiones expiradas (30 días) y contadores de más de siete días; cron no instalado. [Detalle y rollback](COMMUNITY_PHASE16.md).

## Fase 17 · migración 0016_business

| Tabla              | Función                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| business_control   | Pausa/límite, recepción inicialmente cerrada, responsable/aviso/conservación y versión          |
| insights_visitors  | Hash aleatorio, consentimiento explícito v1 y expiración a 30 días                              |
| insights_events    | UUID deduplicado, evento/categoría enum/hora del servidor; cascade al borrar permiso            |
| business_limits    | Contadores compartidos por periodo, sin IP o huella                                             |
| business_campaigns | Publicidad de texto original, slot/fechas/estado/autor, definición inmutable                    |
| business_leads     | Consulta privada, snapshot de consentimiento/aviso, hashes de idempotencia/borrado y expiración |

FK/checks/índices y PUBLIC revocado; CHECK impide habilitar recepción sin responsable/contacto/aviso. Cero semillas salvo configuración inicial. `affiliate` opcional en JSONB de revisiones CMS, no reescribe versiones antiguas. No columnas de query/URL completa/IP/referrer/PII en eventos ni join de contactos con analítica. Limpieza explícita de sesiones/eventos 30 días, contadores dos días y contactos según aviso. [Detalle/rollback](MONETIZATION_PHASE17.md).

## Entrega acumulada para Lovable · 2026-11-05

[Paquete y validación de entrega](DATABASE_HANDOFF_LOVABLE.md): SQL importable con las 16 migraciones reales y sus checksums, 73 tablas incluyendo ledger, sin cuentas/contenido de prueba. Añade RLS/revocaciones para impedir acceso directo del navegador y pausas seguras en primera instalación; la conexión privada del servidor debe ser propietaria o tener BYPASSRLS y permisos. No sustituye autenticación, hosting ni proveedores. No se aplicó a ninguna base remota.
