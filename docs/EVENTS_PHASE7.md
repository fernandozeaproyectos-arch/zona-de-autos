# Fase 7 · agrupación, deduplicación y priorización

Validación local: 3 de noviembre de 2026, America/Bogota. Antes de cambiar código se inspeccionaron checkout, AGENTS.md, arquitectura, esquema, flujo, decisiones y fase de normalización. Se conservan las fases anteriores. Sin commits, push, despliegue, producción o migraciones destructivas.

## Entrega y aceptación

| Criterio                                | Evidencia                                                                                                                                                                   |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Un acontecimiento agrupa varias fuentes | PostgreSQL + HTTPS local con TLS verificado: tres identidades canónicas, dos feeds, dos acontecimientos; uno contiene dos URLs distintas y cada identidad tiene dos fuentes |
| Corrección manual                       | Separar un elemento a un acontecimiento nuevo y moverlo a otro existente; motivos, versiones y auditoría; la corrección permanece tras reanalizar                           |
| Puntuaciones auditables/configurables   | Cinco pesos, umbrales y ventanas editables en panel; políticas y snapshots de puntuación inmutables, historial visible y decisiones editoriales con motivo                  |

La interfaz está en `/admin` → «Acontecimientos». Solo superadministrador, administrador y editor: autorización revalidada en servidor, sesiones y CSRF del CMS. El análisis es **a demanda**, mediante «Analizar y puntuar»; no se instaló scheduler de clustering. No genera artículos ni publica. El CMS aún permite creación editorial manual independiente: esta fase no impone una unicidad de artículos por acontecimiento; enlazar una futura producción con el ID del acontecimiento pertenece a la siguiente etapa.

No hay feeds externos activados o verificados, embeddings externos, llamadas IA ni métricas de audiencia simuladas. Los ejemplos de las pruebas son fixtures aisladas en esquemas _test y se eliminan al terminar. Desarrollo conserva siete migraciones, cero feeds, entradas, acontecimientos, puntuaciones, artículos y usuarios, con una sola política inicial de configuración.

## Componentes y archivos modificados

- `database/migrations/0007_events.sql`: adición de `editorial_event_policies`, `editorial_events`, `editorial_event_members`, `editorial_event_runs`, `editorial_event_scores`, índices y triggers de inmutabilidad. No modifica migraciones anteriores.
- `src/features/events/engine.ts`: algoritmo local determinista, conceptos, similitud, barreras, fórmulas, contrato de política y resultados.
- `src/features/events/service.server.ts`: lectura de fuentes permitidas, análisis persistente, locks, correcciones, decisiones, políticas e historial.
- `src/features/cms/http.server.ts`: GET `/api/cms/events`, POST `/events/analyze`, `/events/policy`, `/events/correct`, `/events/decision`, GET `/events/:id/history` bajo el mismo prefijo.
- `src/components/cms/event-manager.tsx`, `cms-panel.tsx`, `cms.css`: pestaña, razones, políticas, movimiento, decisión manual, historial y estilos de texto/JSON adaptable.
- `src/test/event-engine.test.ts`: ocho casos del motor. `tests/events.integration.test.mts`: permisos, persistencia multifuente, corrección, versiones, auditoría, actualización canónica, revocación e historial.
- `tests/helpers/rss-tls.mjs`: rutas de fixtures locales para acontecimientos. `tests/helpers/events-browser.mjs`, `scripts/check-rss.mjs`: pruebas de panel junto a la regresión RSS existente.
- `.github/workflows/ci.yml`: añade la integración de acontecimientos; el chequeo RSS incluye su panel. Actions remoto no se ejecutó.
- Documentación: este informe y actualizaciones de arquitectura, esquema, flujo, decisiones, plan, riesgos, validación y auditoría.

Los componentes de nombre corto corresponden a `src/components/cms/`. No se añadieron dependencias, secretos o cambios de hosting. El estado Git incluye trabajo local anterior; no se atribuyen todos sus archivos a Fase 7.

## Motor y límites de agrupación

Versión `local-concepts-v1`. Se reutiliza la identidad canónica y aliases de RSS: varias fuentes con la misma identidad son un solo elemento, no varias notas. Se leen solo fuentes autorizadas activas/pausadas con normalización disponible. La baja o revocación las excluye de la vista actual. Se mantienen URLs de origen/feed y fecha por fuente, sin copiar resúmenes o cuerpos al esquema de acontecimientos. Del JSON normalizado solo se cargan entidades, etiquetas, actualización y versión; títulos y fechas se leen del registro original.

Similitud semántica local: vector de términos sin acentos/stopwords, proyectados a un vocabulario bilingüe finito (lanzamiento, recall, precio, producción, eléctrico, México, ventas, pruebas y tecnología), con coseno. No es un modelo de embeddings ni comprensión general; idiomas/paráfrasis fuera del vocabulario pueden quedar separados. Por defecto requiere coseno ≥0,78 y fechas de publicación conocidas a ≤72 horas, más modelo compartido o marca y algún dato coincidente (etiqueta/número del título). No inventa fecha usando primera lectura. Se bloquean coincidencias con modelos explícitos distintos, años de modelo distintos o tipos de acontecimiento incompatibles. Los datos usados son atributos normalizados y señales numéricas del título, no afirmaciones verificadas extraídas de un artículo completo.

Republicación posible: título idéntico normalizado, señales específicas compatibles, fecha fuera de las 72 horas pero dentro de 30 días. Se etiqueta, no se crea otra nota. Una fecha modificada por un editor del origen no prueba una republicación: revisión humana requerida. Actualización canónica: cambio del fingerprint de título/fecha/actualización/entidades/etiquetas del elemento conserva identidad y se marca como actualización; en grupos manuales se conserva el bloqueo y aparece `contentChanged`. Una fuente adicional con metadatos distintos puede disparar este aviso: no equivale a afirmar que se añadió un hecho nuevo.

El proceso ordena fuentes/elementos de forma estable, compara contra el primer miembro seleccionado de cada grupo y evita encadenar parejas sin un representante común. Guarda métricas, razones y hasta tres candidatos rechazados cercanos para revisión. Correcciones manuales se siembran primero y no se deshacen. Cambiar política reevalúa los miembros automáticos, pudiendo separar/unir grupos; los identificadores se reutilizan cuando es posible y no se borran acontecimientos históricos vacíos. El campo `anchor_item_id` conserva la referencia inicial de creación; la comparación usa el representante seleccionado actual, no presupone que el ancla inicial siga en el grupo después de un movimiento.

Cobertura acotada: hasta 500 identidades elegibles más recientemente vistas, con todas sus fuentes autorizadas. Panel muestra seleccionadas/elegibles y avisa si hay cobertura parcial. Acontecimientos fuera de esa ventana no se borran; pueden no aparecer en la vista actual. Feeds sin normalizar o sin permiso no entran. No se publica ni se descarta físicamente ninguna entrada. El servicio no constituye un veto técnico a que un redactor cree por su cuenta artículos repetidos.

## Puntuaciones y decisiones

Cada ejecución guarda algoritmo, política exacta, instante UTC, alcance y hash de entradas/membresías. Cada puntuación conserva componentes, base numérica, fuentes y explicaciones. Pesos iniciales México 30, novedad 20, impacto 20, confiabilidad 20, diversidad 10; deben sumar 100. Total = redondeo de Σ(componente × peso / 100). Todos los componentes están entre 0 y 100.

| Componente    | Fórmula y significado                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| México        | 100 si el título menciona México/mexicano; 70 si alguna fuente está catalogada MX; 10 sin señal. País del medio no demuestra impacto nacional                            |
| Novedad       | Antigüedad de la publicación no futura más reciente: 100 ≤24 h, 70 ≤72 h, 40 ≤168 h, 10 más antigua; 20 desconocida/futura. Resta 30 si hay republicaciones, con suelo 0 |
| Impacto       | 20 + 25 por concepto distinto entre recall, precio, producción, ventas, tecnología y eléctrico, máximo 100. Es proxy editorial de título, no alcance medido              |
| Confiabilidad | Media redondeada de confianza editorial por host; si varios feeds comparten host se toma el mayor valor del host, sin multiplicar evidencia por número de feeds          |
| Diversidad    | redondeo(100 × (1 − acontecimientos del tema / total del conjunto)). Tema = categoría del feed del representante, no análisis semántico de agenda mexicana               |

Por defecto se prioriza ≥65, se descarta <25 y el resto queda en revisión. Descartar significa una clasificación reversible, sin eliminación. El panel ordena primero priorizadas, luego revisión y descartadas, con puntuación como desempate. No hay datos de audiencia, número de afectados, credibilidad factual o independencia empresarial verificados; hosts distintos no garantizan medios independientes. La detección geográfica puede confundir expresiones como New Mexico; no hay desambiguación geográfica general.

Políticas son append-only con actor/motivo auditado. Puntuaciones y ejecuciones también son inmutables. Cambios relevantes de fuentes/entradas, membresías o política, o más de una hora desde el cálculo, invalidan la recomendación automática actual: se muestra desactualizada y pasa a revisión hasta recalcular. Las decisiones manuales se conservan con su motivo. La fórmula no es un detector de verdad y requiere calibración con un corpus editorial autorizado.

Historial por acontecimiento: últimas 50 puntuaciones con componentes, base, pesos, política, algoritmo e instante; vista general últimas 20 ejecuciones, datos anteriores retenidos en BD. Los snapshots no contienen textos fuente ni resúmenes, sino IDs/métricas. Permiten comprobar la aritmética y configuración histórica; no permiten reconstruir todo texto original tras cambios/revocación. La auditoría CMS conserva asignaciones, cambios de política, correcciones y decisiones con actor/motivo.

## Correcciones y concurrencia

Elegir destino y motivo de al menos cinco caracteres, luego «Mover este elemento». Destino vacío crea acontecimiento nuevo; un ID existente une el elemento con ese grupo. Se mueve la identidad canónica completa y todas sus fuentes, no una copia por feed. Ambos grupos quedan protegidos (`manual_lock`) para evitar que el siguiente análisis revierta la corrección. Se pueden corregir de nuevo manualmente. Decidir manualmente priorizar/revisar/descartar también protege el grupo actual; volver a decisión automática quita el override de prioridad, pero conserva los bloqueos de agrupación. No hay un botón de desbloqueo masivo en esta fase.

Todas las mutaciones y análisis se serializan mediante advisory lock PostgreSQL. Versiones optimistas de origen/destino y política evitan sobrescribir correcciones concurrentes; 409 obliga a recargar. Cambiar una política no altera registros históricos ni dispara publicación. La ingesta RSS sigue separada; cambios posteriores a la lectura del análisis se detectan al volver a cargar por el hash de entradas. No se declara transacción distribuida con un scheduler externo.

## Comandos y evidencia

Variables locales cargadas desde archivo privado fuera del checkout con `node --env-file=…`; valores nunca impresos. Chromium/BD usan ejecución escalada autorizada. No se modificó política de red ni se solicitaron credenciales externas.

```sh
git status --short
git diff --check
node scripts/migrate.mjs --check
npm test
npx --no-install tsc --noEmit
npm run lint
npm run build
node tests/events.integration.test.mts
node tests/rss.integration.test.mts
node tests/cms.integration.test.mts
node tests/magazine.integration.test.mts
node tests/infrastructure.test.mts
node tests/navigation.test.mts
node scripts/check-rss.mjs
node scripts/migrate.mjs --cms --confirm=development  # dos veces solo local
```

Resultados: 43 tests unitarios correctos; integración acontecimientos 8 resultados correctos (suite + siete escenarios), RSS 14, CMS 14, revista 11, infraestructura 3 y navegación 2. Tipos/build correctos; lint sin errores, seis warnings Fast Refresh anteriores. Migración 0007 aditiva aplicada/repetida correctamente en desarrollo; manifest de siete migraciones válido. Consulta de cantidades confirmó la base vacía descrita arriba, con política inicial real.

El navegador inicia sesión real, registra dos fuentes de fixture por API, ingiere HTTPS real local y agrupa tres elementos en dos acontecimientos. Comprueba explicaciones, separa un miembro y verifica que siguen tres grupos después de reanalizar, descarta manualmente, guarda política 2 y consulta historial. RSS previo sigue pasando. A 390/1440 px no hay overflow ni infracciones axe WCAG A/AA detectadas. Capturas en `/workspace/artifacts/zona-de-autos/phase7/events-{390,1440}.png`; se inspeccionó móvil. Esto no acredita accesibilidad manual completa, exactitud sobre un corpus periodístico real, prueba de carga o ejecución de Actions remoto.

Durante implementación TypeScript detectó una colisión entre nombre de función de carga y parámetro `input`, y acceso por punto a claves de un mapa de evidencia: se corrigieron antes del cierre. Una repetición del navegador detectó que el selector suponía un título representante concreto entre dos fuentes equivalentes; se corrigió para aceptar cualquiera de las dos variantes legítimas y conservar las aserciones de agrupación. No se cambiaron permisos o aserciones de resultados para ocultar fallos. Un ajuste de patch no coincidió con líneas formateadas y se reaplicó con el contexto correcto.

## Rollback, riesgos y costes

Detener análisis, restaurar artefacto anterior y conservar tablas/0007 registrada; no DROP ni editar migraciones aplicadas. RSS, normalización, CMS y portada anteriores ignoran estas tablas aditivas. Antes de un despliegue real, backup/restauración en staging incluyendo políticas, miembros, puntuaciones y auditoría; no se configuraron backups externos ni se ensayó restauración gestionada. Ninguna migración se ejecutó en producción.

Pendientes: fuentes/credenciales/derechos reales, hosting/staging, calibrar similitud y puntuación con corpus autorizado y revisiones editoriales. Falsos positivos/negativos por diccionario reducido, títulos genéricos, idioma, fechas o falta de modelos; la corrección manual es necesaria. Las razones son señales, no verificación. Diversidad se refiere al conjunto acotado, no a cobertura de todo el medio. Algoritmo aproximadamente cuadrático hasta 500 elementos; requiere medir carga, paginar fuentes/historial y mejorar búsqueda de candidatos antes de escalar. Tablas históricas y grupos vacíos se retienen sin purga automática; definir retención y backups. El mayor valor de confianza por host requiere política editorial consistente. No se hizo pentest, escaneo de advisories o evaluación de un proveedor semántico externo.

Sin dependencias ni llamadas IA nuevas: coste de modelos 0 USD. CPU y almacenamiento de snapshots usan PostgreSQL/runtime existentes; retención y frecuencia de análisis determinan coste incremental. No se contrataron servicios; se mantienen los rangos orientativos de Fase 5 hasta medir uso real.
