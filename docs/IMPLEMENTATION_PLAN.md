# Plan modular y criterios de aceptación

Estado inicial del plan: solo Fase 0 ejecutada. Actualización posterior: se implementaron la base de código técnica y la navegación por autorización de PROMPT 1/2; ver VALIDATION.md para su alcance real y pendientes. Las fases siguientes son propuestas y no autorizan despliegues ni migraciones. Estimaciones de esfuerzo: días de ingeniería, no fechas comprometidas; dependen de proveedor, alcance editorial y acceso.

| Fase                         | Entregable                                              | Depende de                           | Criterios de aceptación                                                                                                                                                    | Esfuerzo orientativo |
| ---------------------------- | ------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 0 Auditoría                  | Estado, decisiones, esquema conceptual, riesgos, costos | Checkout                             | Documentos coherentes con evidencia; límites de validación explícitos; solo docs modificados                                                                               | Esta entrega         |
| 1 Base reproducible          | Dependencias, checks y entorno aislado                  | Proxy operativo                      | Instalar sin alterar lockfile; test existente ejecutado; build y typecheck pasan o defectos diagnosticados; GET `/` devuelve 200 y título esperado; 404 verificado         | 1–3 días             |
| 2 Diseño editorial y datos   | Proveedor CMS/BD, roles, contratos y staging            | 1 y decisiones de producto           | Esquema versionado; revisión de permisos; fuentes/licencias aprobadas; respaldo y restauración ensayados en staging; migraciones revisadas                                 | 3–6 días             |
| 3 CMS y autenticación        | Borradores, revisiones, medios, roles                   | 2                                    | Editor no puede publicar; revisor aprueba; control de concurrencia; sesión expirada y acceso anónimo rechazados; auditoría sin secretos; pruebas de integración            | 5–10 días            |
| 4 Portal público             | Listados, detalle, categorías, SEO                      | 3                                    | Solo versiones publicadas visibles; borradores no filtrados; slugs únicos, 404 y redirecciones; accesibilidad de teclado; smoke SSR; caché invalidada al retirar contenido | 4–8 días             |
| 5 Fuentes e IA               | Ingesta autorizada y borradores asistidos               | 3, contratos y presupuesto           | Procedencia verificable; deduplicación; contenido externo tratado como datos; presupuesto/timeout/reintentos acotados; fallo no publica; aprobación humana                 | 4–8 días             |
| 6 Preparación de lanzamiento | Operación y revisión de release                         | 4; 5 solo si IA entra en lanzamiento | E2E de lectura y edición; rollback ensayado; monitoreo y restauración; revisión legal y de permisos; aprobación explícita antes de publicar                                | 2–5 días             |

Dependencias: `0 → 1 → 2 → 3 → 4 → 6`; `3 → 5 → 6` si se incluye IA. IA es opcional para el lanzamiento. No desarrollar catálogo comercial, pagos ni migraciones de datos productivos dentro de estas fases sin ampliar alcance.

## Estrategia de pruebas

Preservar el test existente. Añadir en fases de implementación pruebas de permisos del servidor, transiciones editoriales, concurrencia, contratos de adaptadores y fallos de proveedor. Integración con BD aislada y datos sintéticos claramente marcados; E2E del borrador a publicación en staging. Nunca usar un test sin casos como prueba de preparación. Medir rendimiento con contenido y concurrencia representativos antes de fijar SLO.

## Costos mensuales orientativos en USD

Supuestos: portal editorial pequeño, 10–50 mil páginas vistas/mes, sin video, 1–5 editores, una región, tráfico moderado y hasta 10 GB iniciales de medios. Presupuestos de planificación al 2026-11-02, no tarifas verificadas ni cotizaciones. No se seleccionó proveedor.

| Partida                 | Rango mensual | Observaciones                                                            |
| ----------------------- | ------------- | ------------------------------------------------------------------------ |
| Hosting SSR/CDN         | 5–30          | CPU, requests y transferencia pueden ampliar el rango                    |
| PostgreSQL administrado | 0–30          | Límites de plan gratuito, backups y staging por confirmar                |
| CMS                     | 0–50          | Alternativa externa; no sumar licencias que ya incluyan BD/hosting       |
| Medios/almacenamiento   | 1–10          | Egreso y transformación de imágenes aparte según proveedor               |
| Logs y alertas          | 0–20          | Retención y volumen limitados                                            |
| Correo transaccional    | 0–15          | Solo si se necesita para acceso/notificaciones                           |
| Dominio                 | 1–3           | Equivalente mensual de pago anual; disponibilidad no consultada          |
| Total infraestructura   | 7–158         | Staging y backups adicionales si no están incluidos; impuestos excluidos |

IA: costo = solicitudes × (tokens entrada × tarifa entrada + tokens salida × tarifa salida) / 1.000.000. Escenario de 1.000 borradores/mes, 4.000 tokens entrada y 1.000 salida cada uno: 4 M entrada y 1 M salida. Modelo económico hipotético a USD 0,25/1 M entrada y USD 2/1 M salida: USD 3/mes; modelo de mayor capacidad hipotético a USD 3 y USD 15: USD 27/mes. Con 30 % para reintentos/revisiones: USD 3,90–35,10. Son tarifas ilustrativas, no precios de modelos concretos. Contrastar cotización oficial y calidad sobre muestras autorizadas antes de elegir modelo. Excluye imágenes, búsquedas, embeddings y almacenamiento vectorial.

Presupuesto combinado ilustrativo: USD 10,90–193,10/mes. Fijar alertas al 50/80/100 %, límites de tokens y gasto, y detener trabajos nuevos al agotar cupo. Mano de obra, licencias de fuentes, impuestos y posibles excedentes no incluidos. Volver a estimar con datos reales antes de contratar.

## Avance por PROMPT 4

Se implementaron portada y plantillas públicas administrables desde el CMS, con revisión publicada, fuentes verificadas, rutas de categorías/artículos y controles editoriales. La validación local y los límites están en MAGAZINE_PHASE4.md. No hay noticias de ejemplo sembradas ni despliegue de producción. IA, proveedores y staging siguen pendientes; no se amplió a esas fases.

## Estado de Fase 5

Registro, importación, cola, polling incremental y panel de salud implementados y verificados localmente. Aceptación: alta/baja persistente, 304 sin duplicados y logs/errores visibles, todos probados. Depende del CMS y PostgreSQL de Fase 3; no modifica portada ni publicación. Para operación externa: confirmar derechos y URLs reales → habilitar DNS/salida exacta → ensayar en staging con backups/rol SQL → configurar supervisor o cron → activar fuentes. Esas integraciones no se declaran operativas. Costes, pruebas y rollback en [RSS_PHASE5.md](RSS_PHASE5.md).

## Estado de Fase 6

Normalización RSS y detalle de procedencia implementados y probados localmente. Aceptación validada: origen/fecha por atributo, permisos/límites y datos incompletos/malformados. Depende del catálogo/worker de Fase 5; conserva el CMS y portada. Extracción ampliada permanece como interfaz cerrada por falta de fuentes autorizadas. Antes de habilitarla: evidencia jurídica y URLs → políticas/robots verificadas en servidor → adaptador acotado probado en staging → operación autorizada. No se inicia esa etapa ni producción. [Informe](NORMALIZATION_PHASE6.md).

## Estado de Fase 7

Agrupación multifuente, corrección manual y prioridades configurables/auditables implementadas y validadas localmente. Depende de RSS/normalización de fases 5–6; no cambia publicación CMS. Próximos requisitos de operación: fuentes reales autorizadas → corpus de calibración y medición → staging/backup/rol SQL → uso editorial. Vincular una futura producción de notas a ID de acontecimiento requiere otra fase; esta entrega no genera notas. [Aceptación y evidencias](EVENTS_PHASE7.md).

## Estado de Fase 8

Ficha persistente por acontecimiento, fuentes enlazadas, revisión, contradicciones, lagunas y abstención implementadas/probadas localmente. Depende de fases 5–7; no cambia la publicación existente. Para producción futura: fuentes/documentos reales autorizados → revisión jurídica/editorial y retención → calibrar controles → staging/backup/rol SQL → integrar generador con guard obligatorio. La extracción/documentación externa e IA no se declaran operativas. [Aceptación](FACTUAL_PHASE8.md).

## Estado de Fase 9

Catálogo, búsqueda/edición/versionado, importación revisada, guía auditable y pruebas contra variantes incorrectas implementados/validados localmente. Conserva las fases previas. Propuesta original de diez categorías en JSON sin importación automática. Antes de ampliar uso: curación/acepciones/regionalismos → derechos de diccionarios reales → revisión y calibración → staging/retención/carga. No se inicia generación ni publicación. [Aceptación](GLOSSARY_PHASE9.md).

## Estado de Fase 11

El usuario solicitó Prompt 11 después de Prompt 9; no se implementó generación de Fase 10. QA, errores/alertas/score, aprobación independiente, alto riesgo, correcciones y revalidación de publicación implementados y probados localmente. Regeneración queda como interfaz persistente bloqueada. Para operación: corpus/calibración → fuentes/derechos y staging → backup/rol SQL → proveedores autorizados si se solicita generación/antiplagio. Nunca sustituir el guard factual/glosario con score. [Aceptación y rollback](QUALITY_PHASE11.md).

## Estado de Fase 12

Calendario y controles privados, cola durable, pausa/reanudación, límites/horarios, ejecución con heartbeat, dashboard y alertas implementados y validados localmente. Capacidad piloto 20–40/día condicionada a relevancia/QA, techo inicial 40 y cero mínimo. Concurrencia comprobada con 40 registros únicos; no es ensayo de carga ni compromiso de producción. Depende de CMS/RSS/QA existentes; conserva el bloqueo de generación no configurada. Para operar: backup/restauración y rol SQL → fuentes autorizadas → staging y scheduler/monitor externos → calibración editorial/presupuesto → habilitación gradual autorizada. No se inicia esa operación. [Criterios, evidencia, costos y dependencias](OPERATIONS_PHASE12.md).

## Estado de Fase 14

Catálogo estructurado y versionado, revisión independiente, fichas y vínculos CMS/noticias implementados localmente. Depende del CMS/QA/publicación existentes; no depende de generador IA. Aceptación: datos tipados e historial, fichas↔noticias publicadas, precio desconocido/histórico/vigente diferenciado y ausencia de datos comerciales inventados. Antes de carga externa: fuentes/licencias autorizadas → curación de identidad/generaciones/años → normalizar unidades/monedas/vigencias → doble revisión → staging/backups/rol SQL → carga gradual. Falta búsqueda/paginación de gran catálogo y ensayo de carga. Prompt 13 no implementado en esta entrega. [Detalle y rollback](VEHICLES_PHASE14.md).

## Estado actualizado de Fase 13

Retomada por petición explícita después de Fase 14: canonical, sitemap/robots dinámicos, OG/JSON-LD, URLs y alias, metadatos versionados, fechas/actualizaciones, relaciones por entidades, imágenes responsivas y pruebas de rendimiento/accesibilidad implementados localmente. Depende de CMS/QA, permisos/derechos y catálogo existentes. Aceptación: metadatos/sitemap de la edición pública, ausencia de alias/vacíos indexables y budgets de laboratorio medidos. Para habilitar fuera del entorno: confirmar origen/TLS y contenido autorizado → backup/migración/staging → verificar headers/crawl y rendimiento real → aprobación de despliegue → opt-in explícito de indexación en producción. La app no garantiza indexación/ranking/CWV de campo. [Informe y rollback](SEO_PHASE13.md).

## Fase 15 · implementada y validada localmente

Dependencias satisfechas: publicación revisada (3/11), portada (4), catálogo versionado (14), SEO cerrado (13). Módulos: búsqueda pública → selección compartible → comparación por alcance; cálculos puros independientes de proveedores; integración PostgreSQL y navegador/axe en CI. Aceptación: artículos/entidades desde revisión publicada, 2–3 versiones sin confundir desconocido/cero, cuotas y TCO comprobados, URLs reproducibles, errores/vacíos distintos, móvil/escritorio. Producción no modificada. Pendientes operativos: corpus autorizado, revisión staging/carga/índice grande, despliegue independiente con autorización. Coste de APIs/IA nuevo cero. [Evidencia/rollback](TOOLS_PHASE15.md).

## Fase 16 · entrega por etapas

Dependencias: CMS/QA real, contenido público verificable, catálogo, búsqueda y SEO de fases anteriores. Implementado localmente: recuperación extractiva con citas/abstención → límites/pausa/sesión funcional → consentimiento multimedia → encuestas CMS → favoritos voluntarios. Rankings exigen metodología para nuevas aprobaciones/publicaciones. Newsletter tiene contrato de opt-in pero permanece bloqueado sin proveedor/remitente/privacidad autorizados; no recoge correos. Modelo generativo tampoco configurado. Aceptación: citas solo públicas, permisos/origen/CSRF, votos idempotentes, cero cargas de video antes de permiso, controles de borrado y estados vacíos reales. Pendientes operativos: scheduler de limpieza, revisión de políticas/logs de hosting, autorización de cada embed y evaluación real del proveedor antes de activar newsletter/IA externa. Sin producción ni nuevos contratos. [Pruebas/costos/rollback](COMMUNITY_PHASE16.md).

## Fase 17 · implementada localmente

Dependencias conservadas: CMS/QA/publicación, patrocinios, controles de privacidad/pausa y SEO cerrado. Módulos: reservas sin salto → campañas originales administradas → afiliación revisada → consentimiento de medición propia → eventos mínimos/panel → recepción comercial con aviso/borrado. Aceptación: patrocinio/afiliación claros, cero telemetría antes de aceptar, GPC/DNT/retirada, métricas desde eventos reales, sin anuncios intrusivos ni terceros activados, reserva estable móvil/escritorio. Formulario comercial inicialmente deshabilitado hasta responsable/aviso autorizados. Pendientes operativos: cron de limpieza, backups/logs/privacidad y carga en staging; cualquier proveedor futuro requiere autorización independiente. [Comandos, costos y rollback](MONETIZATION_PHASE17.md).

## Fase 18 · auditoría local, no lanzamiento

144 unitarias y 159 integración, flujos de navegador y artefacto compilado; backup/restore local y rollback ensayados en alcance documentado. Correcciones acotadas F18-01/F18-05. Dependencias abiertas: seguridad residual, staging/runtime/BD alojada, backups/cron/retención/operación reales, fuentes/modelos y autorización. El trabajo sigue candidato de revisión; no se inicia otra fase ni se despliega. [Criterios y pendientes](LAUNCH_CHECKLIST.md).
