# Fase 11 · control de calidad y aprobación

Validación local: 3 de noviembre de 2026, America/Bogota. Se inspeccionaron estado Git, AGENTS.md, /docs, CMS, publicación programada y fichas factuales antes de cambiar código. Se conservan las funciones terminadas. No hubo commits, push, despliegue, acceso a producción o migraciones destructivas.

El usuario pasó de Prompt 9 a Prompt 11: no se presume ejecutado un Prompt 10 ni configurado un generador. La siguiente migración secuencial es **0010_quality_phase11.sql**, no una implementación de Fase 10. La regeneración se ofrece como solicitud trazable bloqueada sin proveedor; no se simula contenido generado.

## Resultado y criterios de aceptación

| Criterio                                | Evidencia local                                                                                                                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Un artículo fallido queda bloqueado     | Fecha imposible genera error confirmado; ni revisión de calidad ni transición editorial pueden aprobarla. Fuentes revocadas impiden programación/publicación y el worker devuelve el artículo a verificación |
| Editor aprueba/corrige con trazabilidad | Rechazo motivado, sustitución de sección creando revisión nueva, aprobación por otra persona, informe ligado a revisión/evidencia y auditoría con ID de control                                              |
| Alertas distintas de errores            | Errores comprobables de datos/metadatos no son dispensables. Similitud, posible copia y cobertura incompleta son alertas que requieren revisión, no veredictos de plagio                                     |

Revisión humana independiente obligatoria para **todo** artículo antes de aprobar, programar o publicar. La puntuación nunca activa publicación automática. Contenido detectado de alto riesgo exige además aprobación específica registrada. Backend y worker reevalúan, no confían en botones escondidos ni un booleano del navegador.

## Archivos modificados

- `database/migrations/0010_quality_phase11.sql`: políticas, contexto factual por artículo, informes/revisiones de calidad y solicitudes de regeneración inmutables; índices y FK de artículo/revisión. Migraciones anteriores intactas.
- `src/features/quality/engine.ts`: controles locales, métricas, cobertura, puntuación, errores, alertas y riesgos.
- `service.server.ts`: ejecución y revisión persistentes, firmas de vigencia, permisos, consulta/historial, vínculo factual, corrección y solicitudes bloqueadas.
- `src/features/cms/service.server.ts`: guard de calidad en aprobación/programación/publicación y worker; errores programados devuelven a requires_verification con auditoría. Expone helpers internos para reutilizar guardado de revisiones sin duplicar autorización/referencias.
- `src/features/facts/service.server.ts`: snapshot factual interno reutilizable por calidad, conservando las comprobaciones/abstención existentes. No se abrió un endpoint público de hechos ni se relajaron roles.
- `src/features/cms/http.server.ts`: GET `/api/cms/articles/:id/quality`, POST `/run`, `/review`, `/context`, `/section`, `/regenerate` bajo esa ruta.
- `src/components/cms/quality-panel.tsx`, `article-editor.tsx`, `src/features/cms/model.ts`: panel en editor, informe, checklist, motivos, riesgos, ficha, corrección, solicitud e historial; etiquetas y motivos en auditoría.
- `src/test/quality-engine.test.ts`, `tests/quality.integration.test.mts`, `scripts/check-quality.mjs`: pruebas nuevas. `src/test/cms-template-editor.test.tsx`: aísla el panel de calidad en la prueba unitaria de edición multilínea; calidad tiene pruebas reales separadas.
- `tests/helpers/quality-fixture.mjs`, `tests/cms.integration.test.mts`, `tests/magazine.integration.test.mts`, `scripts/check-cms.mjs`, `scripts/check-magazine.mjs`: las fixtures pasan la aprobación humana adicional real; sin flags para saltar controles. Helper servidor restringido a BD _test.
- `.github/workflows/ci.yml`: integración y navegador de calidad añadidos; no se ejecutó Actions remoto.
- Este informe y actualizaciones de arquitectura, esquema, flujo, decisiones, plan, riesgos, validación y auditoría.

Los nombres cortos de motor pertenecen a `src/features/quality/`; componentes a `src/components/cms/`. No se añadieron dependencias, secretos, servicios o cambios de hosting. El checkout conserva trabajo local de fases anteriores; no se atribuyen todos sus cambios a esta fase.

## Errores confirmados frente a alertas

«Confirmado» significa comprobable contra documento/BD/reglas disponibles, no verdad periodística certificada por un modelo.

| Control                                                      | Tipo y límite                                                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Contenido/resumen/fuentes vacíos, plantilla incompleta       | Error confirmado de estructura; no publicable                                                                       |
| Fuente ausente/no verificada/licencia vacía o placeholder    | Error del estado registrado; verificado no certifica jurídicamente el permiso                                       |
| Imagen/medio sin licencia/atribución/alt, video sin captions | Error de metadatos; el humano comprueba autenticidad y alcance de derechos                                          |
| Fecha ISO de calendario imposible                            | Error; fechas en lenguaje natural/zona/contexto requieren revisión humana                                           |
| Cita sin atribución                                          | Error; con ficha, texto y atribución deben coincidir exactamente con cita verificada vigente                        |
| Ficha vinculada se abstiene o falta                          | Error; la ficha bloqueante no se puede dispensar desde calidad                                                      |
| Cifra/unidad sin correspondencia en ficha verificada         | Error de sustento disponible, no afirmación de que el número sea falso en el mundo                                  |
| Coincidencia textual exacta extensa con otro artículo local  | Error de duplicación local; corregir o usar actualización del mismo artículo. No es un veredicto jurídico de plagio |
| Nombres/marcas/modelos y cifras                              | Alerta léxica; checklist humano obligatorio, sin NER o corrector factual externo fingidos                           |
| Fechas válidas detectadas, coherencia/contenido breve        | Alerta de alcance/contexto; no se deduce una fecha por zona del servidor                                            |
| Similitud o solapamiento con metadatos RSS permitidos        | Alerta de posible copia/repetición; puede ser cita legítima, actualización, plantilla o coincidencia                |
| SEO, cobertura parcial y falta de comparación externa        | Alertas que se deben examinar y reconocer expresamente                                                              |

La corrección puede hacerse en el editor estructurado existente o desde Calidad para bloques textuales; crea una revisión completa nueva y conserva la anterior. El editor debe comprobar fuentes y corregir el dato; el sistema no «arregla» números, nombres o citas mediante sinónimos.

La comparación de citas/figuras con evidencia usa una ficha factual vinculada explícitamente por editor con motivo. Si no hay ficha, el artículo manual recibe alerta y exige responsabilidad/revisión humana de sustento; se conserva el periodismo manual anterior. Esta fase no convierte un artículo manual en generado ni implementa el pipeline IA ausente. Un futuro generador debe exigir la ficha y su guard de Fase 8. Desvincular requiere permiso de editor y motivo auditado; no exime de la checklist manual.

## Similitud, aparente copia y cobertura

Compara hasta 200 revisiones locales de otros artículos (actuales/publicadas, excluyendo archivados y el propio artículo) y 200 fragmentos RSS autorizados. Solo usa resumen permitido o título; no descarga obras completas ni consulta motores de búsqueda/servicios antiplagio. No guarda textos externos en los informes: IDs, métricas y razones.

Solapamiento = intersección de secuencias de cinco palabras dividida por el menor conjunto de secuencias. Alerta local desde 0,80 con al menos 30 palabras por texto; RSS desde 0,65 con al menos 25. Duplicado exacto exige igualdad textual normalizada y al menos 60 palabras; versiones cortas/boilerplate no se califican como duplicado confirmado. El texto considerado incluye título/resumen y bloques no citados, por lo que cambios de encabezado pueden pasar a alerta de similitud en vez de duplicado exacto. Citas en bloques quote se excluyen de esa comparación de prosa.

Se muestra seleccionado/elegible y se alerta si el conjunto excede límites. No ver una coincidencia no demuestra originalidad. La alerta EXTERNAL_CHECK_UNAVAILABLE siempre indica ausencia de comprobación externa y exige revisión humana. No hay credenciales/fuentes autorizadas para una integración externa; no se simula resultado de proveedor, índice web o plagio detectado fuera del corpus disponible.

## Puntuación y umbrales

Política inicial inmutable 1, algoritmo `quality-local-v1`. Cinco áreas de igual peso: datos factuales, coherencia, originalidad local, derechos/fuentes y SEO. Cada área empieza en 100; un error resta 30 y una alerta 5, con suelo 0. Total = media redondeada de las cinco áreas. El detalle muestra cada hallazgo y su base; score no certifica verdad, autoría ni derechos.

- Menos de 85 o cualquier error: requiresVerification=true. Al ejecutar sobre borrador/aprobado/programado, se devuelve a requires_verification y se limpia aprobación/programación si procede.
- A partir de 85: también exige revisión humana, sin autoaprobación.
- Errores: nunca dispensables desde revisión.
- Alertas: un revisor puede aceptar tras examinarlas, marcar todas y registrar motivo suficiente; bajo umbral sigue siendo una decisión humana trazable, no una nota que el score publique solo.
- SEO orientativo: título 30–70 caracteres, resumen 80–160; fuera de rango es alerta, no garantía de rendimiento en buscadores.

La política está versionada en BD y los informes conservan policy_id; no se añadió panel para cambiar umbrales. Cambiar configuración en una fase futura requiere una política nueva/revisada, no editar historia. Incluso cambiar política/algoritmo invalida la firma que sustentaba una aprobación anterior.

## Aprobación y alto riesgo

El revisor debe ser activo y tener rol superadministrador/administrador/editor; no puede ser quien guardó la revisión. Debe reconocer cada alerta e indicar motivo de al menos diez caracteres y checklist: nombres, fechas, cifras, coherencia, fuentes, derechos de medios, originalidad y SEO. La aprobación de calidad no sustituye la transición editorial aprobada: ambas y la publicación final son explícitas.

Seguridad, accidentes, litigios y retiros se detectan con el vocabulario conservador de Fase 8 y riesgos de la ficha vinculada. Contenido detectado de alto riesgo exige highRiskApproved=true, registrado con actor/motivo. Sin ello el servidor devuelve HIGH_RISK_REVIEW_REQUIRED, aunque el score sea alto y las demás casillas estén marcadas. La detección no cubre todos los eufemismos/contextos; la revisión humana de todo artículo sigue siendo obligatoria. No se garantiza clasificación semántica universal ni se inventan culpas o responsabilidades.

La firma vincula algoritmo/política, revisión/documento, fuentes, medios, ficha y hallazgos de similitud relevantes. Cambios de evidencia invalidan el informe o la decisión. Reejecutar produce un informe nuevo que requiere nueva revisión. Antes de aprobar/programar/publicar el backend recalcula y comprueba última aprobación, vigencia, actividad/rol del aprobador e independencia; no confía en estado del cliente. La auditoría editorial conserva qué informe se utilizó.

Worker: revalida al vencer programación. Si una validación falla, no publica, devuelve a requires_verification, elimina programación/aprobación y registra scheduled_quality_blocked. Renovar una fuente no reactiva esa publicación automáticamente: requiere nuevo control, aprobación y programación. Si la cuenta programadora está inactiva, sigue sin publicar, como antes. Las fixtures de regresión ahora ejercitan este nuevo requisito humano en vez de eliminar la aserción de seguridad.

No se retiran automáticamente revisiones públicas anteriores: una edición fallida nueva no reemplaza la versión ya publicada. El archivo explícito existente retira el artículo; la visibilidad por fuentes revocadas conserva su comprobación anterior. Esta fase no realizó revisión o retirada de artículos productivos.

## Corrección, rechazo y regeneración

Rechazar calidad conserva informe/motivo y devuelve la edición no publicada a verificación. Corregir sección valida referencias y bloque, crea revisión CMS y anula aprobaciones/programación anteriores; la próxima revisión debe ser independiente. Imágenes, listas/tablas y otros formatos pueden corregirse desde el editor estructurado, conservando versiones igual que antes.

Regenerar: existe endpoint y solicitud persistente ligada a artículo/revisión/índice/instrucciones. Devuelve state=blocked, reason=PROVIDER_NOT_CONFIGURED, changed=false; no se modifica el contenido ni se crea una revisión generada. La tabla solo admite ese estado en esta fase. No hay modelo configurado, gasto, llamada externa, generación falsa o publicación. Para hacerlo operativo se necesita otra fase con proveedor/credenciales autorizados, presupuesto y guard factual/glosario/permiso de fuentes antes de cada generación. Se conserva historial de solicitudes y de correcciones manuales sin simular esa integración.

## Comandos y validación

Credenciales locales inyectadas mediante archivo privado fuera del checkout, `node --env-file=…`, sin imprimir valores. PostgreSQL y Chromium requirieron ejecución escalada autorizada. Sin cambios de política de red ni conexiones a servicios externos nuevos.

```sh
git status --short
git diff --check
node scripts/cms-local-db.mjs
node scripts/migrate.mjs --check
npm test
npx --no-install tsc --noEmit
npm run lint
npm run build
node tests/quality.integration.test.mts
node tests/cms.integration.test.mts
node tests/magazine.integration.test.mts
node tests/facts.integration.test.mts
node tests/glossary.integration.test.mts
node tests/events.integration.test.mts
node tests/rss.integration.test.mts
node tests/infrastructure.test.mts
node tests/navigation.test.mts
node scripts/check-quality.mjs
node scripts/check-cms.mjs
node scripts/check-magazine.mjs
node scripts/migrate.mjs --cms --confirm=development  # dos veces solo local
```

Resultados: 71 unitarios, nueve resultados de calidad (suite + ocho escenarios), 14 CMS, 11 revista, nueve factuales, nueve glosario, ocho acontecimientos, 14 RSS, tres infraestructura y dos navegación correctos. TypeScript/build correctos; lint sin errores, seis warnings Fast Refresh preexistentes. La aprobación de fixtures usa las funciones reales y checklist/alertas; helper restringido a BD _test, sin bypass productivo.

Navegador nuevo: fecha imposible bloqueada, rechazo, solicitud de regeneración bloqueada sin cambio, corrección a versión 2, revisión independiente y de alto riesgo, publicación solo local de fixture. CMS anterior pasa con la nueva aprobación humana. Ocho plantillas públicas/portada siguen pasando SSR, móvil/escritorio, claro/oscuro y axe. Calidad a 390/1440 px sin overflow ni infracciones axe WCAG A/AA detectadas; captura móvil inspeccionada. Capturas en `/workspace/artifacts/zona-de-autos/phase11/quality-{390,1440}.png`. Esto no acredita accesibilidad manual completa, carga, exactitud periodística universal o un proveedor antiplagio externo.

Incidencias resueltas: PG rechazó conexión tras restauración; helper recuperó metadatos del proceso zombi y conservó datos. La prueba unitaria del editor necesitó aislar el nuevo hijo QA del mock HTTP genérico, sin omitir pruebas reales de calidad. El navegador detectó que un informe no se refrescaba si su ejecución no cambiaba lock_version: se corrigió recargando explícitamente el panel, sin debilitar la aserción. Algunos patches se reaplicaron con contexto correcto tras formato/sintaxis de herramienta. No se eliminaron controles para hacer pasar fixtures.

0010 aplicada/repetida solo en desarrollo y esquemas temporales de pruebas. Estado local: diez migraciones, una política de calidad, cero informes/revisiones de calidad/solicitudes/artículos/usuarios/feeds. Fixtures/cuentas se eliminaron junto a sus esquemas aleatorios _test. No hubo migraciones o publicación de producción. Actions remoto, lector de pantalla, pentest, escaneo de advisories y carga no ejecutados.

## Rollback, riesgos y costes

Volver al artefacto previo y conservar tablas/migración aplicada; no DROP ni editar migraciones. **Riesgo material:** el código anterior no exige QA. Si se revierte el servidor, mantener bloqueados aprobación/publicación/worker en staging y no usar rollback como vía para saltar revisión humana. Respaldar revisiones CMS, informes, decisiones y vínculos. No se configuró backup gestionado ni se ensayó restauración externa.

Pendientes: calibrar con corpus autorizado, proveedor antiplagio/regeneración si se solicita, revisión real de nombres/derechos/fuentes, clasificación de riesgos y permisos SQL/hosting. Nombres y similitud son heurísticos; no hay NER, embeddings o consulta de documentos externos de derechos. Comparación acotada y cálculo de shingles requieren medición/paginación/indexación para alto volumen; historial sin purga automática. Licencia declarada/checkbox no prueba propiedad intelectual, y datos de ficha verificados por humanos pueden contener errores. La garantía de bloqueo se refiere a reglas y evidencia disponibles, no a conocer toda la realidad externa.

Coste IA/proveedores nuevos: 0 USD, sin llamadas configuradas. CPU/BD locales para análisis e historial; medir tamaño/frecuencia antes de escalar. Se conservan estimaciones orientativas de infraestructura de Fase 5 y no se contrataron servicios.
