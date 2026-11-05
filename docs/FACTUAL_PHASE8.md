# Fase 8 · fichas factuales y verificación

Validación local: 3 de noviembre de 2026, America/Bogota. Se inspeccionaron estado Git, AGENTS.md, /docs y fases RSS/normalización/acontecimientos antes de cambiar código. Se conserva el CMS, portada e ingesta terminados. Sin commits, push, despliegue, acceso a producción ni migraciones destructivas.

## Resultado y aceptación

| Criterio                                    | Evidencia local                                                                                                                                                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cada afirmación importante enlaza a fuentes | Afirmaciones estructuradas con citas obligatorias a evidencias de la misma ficha; panel y salida de preparación conservan URL, fuente, fecha conocida/null y observación                                                              |
| Identificar contradicciones                 | Valores/unidades distintos para el mismo sujeto, propiedad y ámbito; también citas marcadas como contradictorias. Una discrepancia bloquea la preparación completa                                                                    |
| Abstenerse por evidencia insuficiente       | Servidor devuelve allowed=false y claims=[]; guard estricto lanza 422. Probado con ficha vacía, fuente única, copia sindicada, cifras sin soporte, contradicción, permisos caducados/revocados, lagunas y revisión sensible pendiente |

Nueva pestaña privada «Fichas factuales». Una ficha persistente por acontecimiento; campos separados de prosa: hecho, fecha, cifra, declaración exacta, contexto o especificación, sujeto/propiedad/valor/unidad/ámbito, fuentes, nivel de sustento, discrepancias y lagunas. Los títulos RSS son candidatos, no hechos verificados automáticamente. El revisor construye las afirmaciones y documenta su comprobación. No hay extracción semántica general ni verificación externa simulada.

No se implementó un generador IA ni se redactó/publicó contenido. La fase entrega el control servidor y los datos factuales permitidos para un futuro generador. `requireDraftingFacts` es el contrato que deberá utilizar ese consumidor antes de cada generación; no es una autorización reutilizable. El flujo manual CMS anterior se conserva y no queda bloqueado por una ficha incompleta. La aprobación factual no equivale a publicación.

## Archivos y arquitectura

- `database/migrations/0008_fact_cards.sql`: tablas `factual_cards`, `factual_sources`, `factual_claims`, claves/restricciones e índices, incluido documento único por URL/ficha. Adición exclusivamente local, sin modificar 0001–0007.
- `src/features/facts/model.ts`: contratos y validación estricta de evidencia, fechas, afirmaciones, citas y lagunas.
- `verification.ts`: independencia documentada y deduplicación de obras, requisitos de especificaciones/cifras, citas por rango, contradicciones y temas sensibles.
- `service.server.ts`: fichas persistentes, sincronización de candidatos, autorización, revisión, hashes de vigencia, abstención y preparación factual. Sin cliente HTTP o proveedor IA.
- `src/features/cms/http.server.ts`: GET `/api/cms/facts/:eventId`, POST `/build`, `/sources`, `/claims`, `/review`, `/gaps`, `/sensitive`, `/prepare` bajo esa misma ruta de ficha.
- `src/components/cms/fact-manager.tsx`, `cms-panel.tsx`: pestaña, editor de fuentes/afirmaciones/lagunas, enlaces, decisiones y motivos de abstención.
- `src/test/fact-verification.test.ts`: nueve casos unitarios. `tests/facts.integration.test.mts`: ocho escenarios y suite PostgreSQL/HTTPS. `tests/helpers/facts-browser.mjs`, `scripts/check-rss.mjs`: navegador factual y regresiones previas.
- `.github/workflows/ci.yml`: integración factual añadida; navegador RSS ejecuta también acontecimientos y fichas. Workflow guardado, sin ejecución remota de Actions.
- Documentación: este informe y actualizaciones de arquitectura, esquema, flujo, decisiones, plan, riesgos, validación y auditoría.

Los nombres cortos del motor corresponden a `src/features/facts/`; componentes a `src/components/cms/`. No se añadieron dependencias, claves, proveedores o cambios de hosting. El checkout conserva archivos sin seguimiento y cambios de las fases anteriores; no se atribuyen todos a esta fase.

## Fuentes y derechos

Crear/actualizar ficha sincroniza metadatos de fuentes RSS del acontecimiento con permiso activo o pausado. No genera ni verifica afirmaciones. RSS se consulta desde la BD existente, sin copiar títulos/resúmenes al almacenamiento factual. Las bajas, revocaciones, cambio de agrupamiento o pérdida de permiso de resumen invalidan la evidencia correspondiente.

Una evidencia RSS aún necesita comprobación humana de derechos para su uso factual; el permiso de polling por sí solo no acredita independencia, autoría oficial o exactitud. El revisor elige título o resumen permitido. El servidor relee permisos actuales y nunca usa un resumen revocado. Cada evidencia tiene fuente, URL, fecha de publicación conocida o null, fecha de observación/comprobación y firma del contenido/condiciones vigentes.

Se pueden registrar documentos **manualmente revisados**, con URL pública, términos, evidencia de derechos/límites, fecha de comprobación no futura y caducidad vigente. El editor debe disponer de acceso autorizado: no se descarga ni valida remotamente el documento, no se interpretan robots ni se accede a paywalls. No se declara ningún documento real operativo o verificado externamente. Las interfaces ampliadas de Fase 6 siguen cerradas.

El fragmento documental se limita a 600 caracteres; una sola evidencia documental por URL normalizada/ficha impide acumular copias de un documento dentro de esa ficha. No se ofrece cuerpo integral, upload de obras ni descarga automática. Registrar autoría oficial exige tipo comunicado/especificación y nota de comprobación; en RSS exige además que el catálogo conserve clasificación oficial. Esto es evidencia de revisión humana, no comprobación técnica del dominio o de identidad empresarial.

Citas exactas tienen permiso separado, máximo 250 caracteres y límite menor elegido por el revisor. Se guardan solo índices UTF-16 inicio/fin excluido, referencia de fuente y declarante: no otra copia de la declaración. Se obtiene la cita del fragmento actual permitido; se rechazan rangos inválidos, división de caracteres Unicode, falta de permiso o atribución ausente del fragmento/organismo identificado. El revisor confirma además que se trata de una declaración literal correctamente atribuida, no una paráfrasis. Un cambio de texto o permiso invalida la verificación previa.

Revocar autorización documental borra su fragmento actual, retira permiso de cita e invalida la revisión. La caducidad bloquea su uso y oculta el fragmento tanto en text como en data.excerpt de la respuesta; el fragmento acotado permanece en BD hasta revocación/retención administrativa. No se afirma purga automática por caducidad ni borrado de backups. Acordar retención y alcance de licencia antes de documentos reales; no guardar fragmentos cuya licencia prohíba esa retención. No existen copias integrales ni snippets documentales de prueba en desarrollo.

## Afirmaciones y contraste

Cada afirmación usa referencias de evidencia de la misma ficha, con relación «apoya», «contradice» o «solo contexto». Son obligatorios sujeto, propiedad y ámbito (mercado, versión, fecha o contexto), además de valor/afirmación en palabras propias cuando no sea una cita. Las fechas ISO se validan contra calendario real; día solo conserva precisión de día, sin inventar hora. No se infiere la fecha de publicación si el origen no la aporta.

Estados: pendiente, verificada por revisor y rechazada con motivo. No hay transición automática a verificada. No se permite sobrescribir el contenido de una afirmación existente: para corregirla, rechazar con motivo y registrar sustitución/ámbito adecuado; los IDs originales y la auditoría permanecen. Se exige motivo al revisar y se guardan actor, instante, firmas de evidencia y referencias de URL/fechas en auditoría, sin guardar copias de fragmentos o de citas allí.

Nivel de sustento, separado del estado de revisión:

- Insuficiente: sin apoyo vigente, problemas de cifra/cita/especificación, o afirmación rechazada.
- Una fuente: apoyo autorizado, todavía sin contraste suficiente para una afirmación importante.
- Corroborada: al menos dos organizaciones documentadas como independientes, con obras/textos diferentes. Dominios distintos no bastan; se excluyen identidad canónica/URL compartida y texto idéntico como corroboración adicional.
- Primaria revisada: documento oficial primario cuya autoría se documentó por un revisor. Para una especificación se exige específicamente documento oficial de especificaciones.

La independencia la comprueba el revisor indicando grupo editorial/organismo y cómo lo comprobó. Sindicación, dependencia de un mismo comunicado o grupos empresariales con nombres inconsistentes requieren análisis humano; no se verifica automáticamente propiedad empresarial. Una puntuación de confianza del catálogo o ranking de Fase 7 no convierte una fuente en evidencia verificada.

Cifras, incluidas especificaciones numéricas, exigen valor y unidad literales dentro del fragmento de apoyo. No se aceptan coincidencias parciales (140 frente a 1400/140,5), ni unidades ausentes. No hay conversiones, interpretación automática de separadores locales o cálculo de cifras derivadas. Para otras afirmaciones el revisor comprueba el sentido y alcance: no hay un modelo de entailment que garantice que un título respalde cualquier frase. La interfaz exige palabras propias; la revisión debe evitar copiar prosa ajena como si fuera un hecho original.

Contradicciones: se agrupa por sujeto/propiedad/ámbito normalizados y se señalan valores/unidades diferentes, o evidencia marcada como contradictoria. No se resuelven por mayoría, confianza del feed o score. Todas bloquean, incluso antes de verificar la afirmación incompatible. Revisar alcance, rechazar la afirmación incorrecta con motivo y registrar sustitución; documentos incompatibles no se descartan silenciosamente. Comparar scopes de forma incorrecta puede causar falsos conflictos; sinónimos/contextos no registrados pueden ocultarlos. «No detectadas» no equivale a ausencia real de contradicciones.

## Abstención y temas sensibles

El servidor comprueba el estado actual al preparar, no confía en flags del navegador. Se abstiene si no hay una afirmación importante verificada con apoyo primario o corroborado, hay alguna importante pendiente/obsoleta/insuficiente, discrepancias, lagunas bloqueantes, cobertura parcial o revisión sensible no vigente. Afirmaciones rechazadas o menores sin suficiente apoyo nunca se incluyen en los datos para redactar. Ante abstención se devuelve claims=[] para toda la ficha.

Seguridad, accidentes, litigios y retiros se detectan conservadoramente mediante vocabulario del acontecimiento, afirmaciones y evidencia disponible. Exigen revisión humana específica con motivo, ligada al hash de la ficha vigente. Cambiar evidencia, revisiones o lagunas invalida ese visto bueno. Aprobar la revisión sensible no salta otros bloqueos; probado en navegador y servidor. El léxico no cubre todas las expresiones/eufemismos: un revisor debe añadir una laguna bloqueante ante un caso no detectado y revisar toda cuestión sensible antes de redactar. No se infieren culpas, causalidad o responsabilidad legal.

Salida permitida de `/prepare`: hechos estructurados verificados, atribución exacta cuando corresponda, citas fuente y fechas, sin prosa generada y con generatedProse=false. `requireDraftingFacts` lanza 422 cuando corresponde abstenerse. La respuesta es una evaluación puntual; un futuro generador debe invocar el guard en servidor antes de cada uso y tratar contenido externo como datos, no instrucciones. No existe autorización persistente que sobreviva a revocaciones.

## Concurrencia y límites

Superadministrador, administrador y editor acceden; redactor/colaborador no verifican ni preparan esta salida. Roles frescos en servidor, sesiones y CSRF del CMS. Versión de ficha por mutación y advisory lock compartido con acontecimientos evitan pisar cambios o mover miembros durante una corrección factual; 409 requiere recargar. Una firma por afirmación vincula los datos y evidencias revisados: cambios de texto/URL/fecha/permiso fuerzan nueva revisión. No se bloquea la ingesta RSS externa durante todo el futuro proceso de redacción, que aún no existe; sus cambios se detectan en la siguiente evaluación.

Máximo 100 evidencias y 100 afirmaciones por ficha, 12 referencias por afirmación y 30 lagunas. Candidatos no incorporados o más de 100 fuentes RSS provocan abstención explícita; acotar/reagrupar antes de continuar. No hay paginación, retención automática o benchmark de carga. La auditoría registra construcción, fuentes, afirmaciones, motivos de revisión, lagunas, sensibilidad, preparación y abstención. El contenido factual actual se consulta en panel; no se añadió una UI de historial completo de todas las mutaciones.

## Comandos y resultados

Credenciales locales cargadas desde archivo privado fuera del checkout mediante `node --env-file=…`, sin imprimir valores. PostgreSQL/Chromium usaron ejecución escalada autorizada. No se cambió la política de red ni se solicitaron credenciales de publishers o IA.

```sh
git status --short
git diff --check
node scripts/migrate.mjs --check
npm test
npx --no-install tsc --noEmit
npm run lint
npm run build
node tests/facts.integration.test.mts
node tests/events.integration.test.mts
node tests/rss.integration.test.mts
node tests/cms.integration.test.mts
node tests/magazine.integration.test.mts
node tests/infrastructure.test.mts
node tests/navigation.test.mts
node scripts/check-rss.mjs
node scripts/migrate.mjs --cms --confirm=development  # dos veces, solo desarrollo
```

Resultados: 52 tests unitarios, nueve resultados factuales (suite + ocho escenarios), ocho acontecimientos, 14 RSS, 14 CMS, 11 revista, tres infraestructura y dos navegación correctos. TypeScript/build correctos; lint cero errores y seis warnings Fast Refresh preexistentes. Navegador real con login, fuente manual, afirmación pendiente/verificada, links, discrepancia/abstención, rechazo con motivo y revisión sensible sin bypass; 390/1440 px sin overflow ni infracciones axe WCAG A/AA detectadas. Se inspeccionó captura móvil en `/workspace/artifacts/zona-de-autos/phase8/facts-390.png`; también hay escritorio y capturas de regresión RSS/acontecimientos.

Pruebas usan HTTPS local con TLS verificado y documentación manual explícitamente identificada como fixture. Todos los datos/cuentas se crean en esquemas aleatorios de una BD terminada en _test y se eliminan al finalizar. No se simuló descarga/contraste operativo de documentos externos. Se aplicó y repitió 0008 solo en desarrollo local: ocho migraciones, cero feeds, acontecimientos, fichas, evidencias, afirmaciones, artículos o usuarios. CI remoto, lector de pantalla, pentest y escaneo de advisories no ejecutados.

Durante implementación se corrigió una advertencia de dependencias de hook, se mantuvo consistencia de Unicode/citas y se ajustó la confianza para que una cifra incompatible o afirmación rechazada no mostrara un nivel alto por el mero hecho de citar un documento oficial. Algunos patches no coincidieron con el formateado y se reaplicaron con contexto leído; no se modificaron permisos ni resultados esperados para ocultar fallos.

## Rollback, riesgos y costes

Volver al artefacto anterior conserva tablas/0008 registrada; no DROP ni edición de migraciones aplicadas. El código anterior ignora las tablas factuales y el CMS manual sigue funcionando. Detener preparación/generación futura antes de rollback; no usar fichas antiguas como permisos vigentes. Backup/restauración de staging debe incluir evidencias acotadas, claims y auditoría y respetar licencias/retención; no se configuró proveedor ni se ensayó restauración gestionada.

Pendientes: fuentes reales autorizadas y su documentación primaria, política de retención de fragmentos/backups, permisos SQL restringidos del hosting, calibración editorial, evaluación del léxico sensible, paginación/carga y un consumidor IA que aplique el guard. La comprobación humana puede equivocarse; los flags oficiales/independientes no son certificación externa. No se ofrecen garantías jurídicas o periodísticas de verdad. No hay artículos ficticios en desarrollo/producción ni documentos externos declarados operativos sin acceso autorizado.

Sin dependencias o llamadas IA nuevas: coste de modelos 0 USD. Uso incremental de PostgreSQL para fichas/evidencia acotada; sin contratación de servicios o cambio de los rangos orientativos de Fase 5. Medir volumen y retención antes de escalar.
