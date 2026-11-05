# Fase 9 · glosario editorial contextual

Validación local: 3 de noviembre de 2026, America/Bogota. Se inspeccionaron checkout, AGENTS.md y los documentos de arquitectura, esquema, decisiones, flujo y fase factual antes de implementar. Se conserva lo terminado. Sin commits, push, despliegue, producción o migraciones destructivas.

## Resultado y aceptación

| Criterio                                 | Evidencia                                                                                                                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Búsqueda, edición y versionado           | Catálogo paginado con búsqueda en lema/definición/sinónimos y filtros; revisiones y decisiones inmutables, borradores, revisión, aprobación y retirada       |
| Sustituciones semánticamente incorrectas | Pruebas de contraste→causalidad, par→potencia, conector→cargador, motor térmico→eléctrico, unidades/cifras, certeza de atribución, región, citas y nombres   |
| Guía consistente/auditable               | Una revisión aprobada vigente; cambios pendientes no alteran la guía activa. Historial con actor, fecha y motivo; invariantes de protección no configurables |

Panel `/admin` → «Glosario editorial». La herramienta ofrece orientación contextual, **no reescribe el texto** ni modifica artículos/fichas/citas. Devuelve exactamente el texto original y changed=false. No hay endpoint de aplicar reemplazos, parafraseador, generador IA o detector de plagio simulado. No se descargaron diccionarios externos.

## Archivos modificados

- `database/migrations/0009_glossary.sql`: registros, revisiones, revisiones editoriales e importaciones; índices, claves e inmutabilidad. Guía inicial original del producto, claramente registrada como sistema y no como revisión humana de un tercero.
- `src/features/glossary/model.ts`: campos/contratos, categorías, contextos, funciones semánticas, límites e importación JSON.
- `advice.ts`: sugerencias y bloqueos contextuales, protección de citas/nombres/cifras/unidades/tecnicismos, origen y región. Sin mutación del texto.
- `service.server.ts`: búsqueda, guardado, revisión, historial, importación atómica, guía vigente y auditoría de consultas con hash.
- `src/features/cms/http.server.ts`: GET/POST `/api/cms/glossary`, GET `/guide`, POST `/import`, `/advice`, GET `/:id` y POST `/:id/review` bajo el mismo prefijo.
- `src/components/cms/glossary-manager.tsx`, `cms-panel.tsx`: pestaña, formularios, revisión, búsqueda, historial, importador, guía y consulta contextual.
- `src/test/glossary-advice.test.ts`, `tests/glossary.integration.test.mts`, `tests/helpers/glossary-browser.mjs`, `scripts/check-rss.mjs`: pruebas nuevas y navegador integrado con regresiones previas.
- `.github/workflows/ci.yml`: integración PostgreSQL del glosario; navegador RSS incluye el glosario. Workflow no ejecutado en Actions remoto.
- `docs/examples/glossary-original.json`: propuesta original con diez términos de las diez categorías, validada estructuralmente y sin importación automática. No es una fuente externa ni certificación técnica.
- Este informe y actualizaciones de arquitectura, esquema, flujo, decisiones, plan, riesgos, validación y auditoría.

Los nombres cortos del motor pertenecen a `src/features/glossary/`; los componentes a `src/components/cms/`. No se añadieron dependencias, secretos o cambios de hosting. El checkout conserva cambios locales anteriores; no se atribuyen todos sus archivos a Fase 9.

## Datos y flujo editorial

Categorías: automoción, mecánica, diseño, electrificación, tecnología, conectores, verbos de atribución, estructuras narrativas, regionalismos mexicanos y expresiones prohibidas. Campos: lema, definición, categoría, sinónimos contextuales con función/explicación/contextos admitidos y excluidos, ejemplos válidos, contextos prohibidos, nivel técnico, región y protección explícita. La fecha de revisión se obtiene de decisiones reales approve/reject; no se importa una fecha como si el equipo ya hubiera revisado el término.

Identidad por lema NFC sin distinguir capitalización, categoría y región; conserva acentos para no confundir palabras de significado distinto. La búsqueda sí tolera acentos y busca también definiciones/alternativas. Catálogo de 50 entradas por página, máximo 5000 términos retenidos. Regiones MX, neutral, ES, AR y CO; orientación solo MX/neutral en esta fase.

Cada guardado crea una revisión inmutable y vuelve a borrador. Enviar a revisión y aprobar/rechazar requieren motivo y versión actual; un conflicto concurrente devuelve 409. Una revisión ya aprobada sigue orientando mientras la siguiente sea borrador, pendiente o rechazada. No se usa el borrador como si estuviera aprobado. La aprobación activa exactamente la revisión examinada. La retirada elimina su referencia activa y mantiene todo el historial; importar el mismo lema no la reactiva ni sobrescribe su contenido. Editarla después de retirada exige una nueva aprobación para uso.

Superadministrador, administrador y editor administran catálogo/importaciones/guía y revisiones; autorización fresca en servidor y CSRF existente. Redactores/colaboradores pueden consultar el servicio de orientación autenticado, que usa únicamente revisiones aprobadas; la pestaña administrativa es para revisores. No hay aprobación automática de importaciones o términos.

## Guía de estilo

Una única guía principal, con secciones/reglas editables y revisiones inmutables. La guía original establece precisión, literalidad, atribución, variedad contextual, regionalismos y originalidad/derechos. Su primera aprobación es de sistema al crear la política del producto, no un control externo ni una aprobación humana inventada. El panel y los datos históricos lo indican.

La guía vigente no cambia al guardar un borrador; aprobar una revisión sustituye la referencia activa de forma transaccional. No se permite archivar la única guía base: se propone y aprueba una sustitución. El panel muestra la revisión activa y el histórico con fechas en hora de Bogotá. Hasta 100 versiones/decisiones visibles por entrada, anteriores conservadas en BD.

Los invariantes del motor prevalecen sobre toda recomendación editable. Una regla escrita por un editor no habilita cambios de cifras, unidades, citas, nombres o tecnicismos, ni un parafraseador. La revisión humana debe comprobar además coherencia de reglas libres: no se simula una verificación semántica automática de todo texto de la guía.

## Orientación contextual y protección

Servicio `/glossary/advice`: texto hasta 20 000 caracteres, contexto explícito, región, origen y hasta 200 rangos protegidos UTF-16. Solo origen declarado «borrador propio» permite opciones; texto ajeno o de procedencia desconocida no recibe alternativas de variedad. Esa declaración no certifica derechos; evita ofrecer un flujo dedicado a ocultar copia. No se transforma ni almacena el borrador como artículo.

Las opciones exigen misma función semántica conocida, región compatible y contexto expresamente permitido. Se rechaza introducir causalidad en un contraste o aumentar certeza/intención/responsabilidad de una atribución. Para atribución neutral el vocabulario orientativo se limita a dijo/señaló/indicó/comentó/expresó; aun así exige revisión humana del acto de habla concreto. No hay equivalencia universal, flexión morfológica o comprensión de cualquier contexto.

Categorías técnicas y narrativas siempre son informativas: conservar y explicar, no sustituir, aunque una entrada esté mal marcada como no protegida. El nivel avanzado y la marca explícita también bloquean. Cifras y unidades se protegen incluso si un diccionario las clasifica incorrectamente como conectores. Contextos de especificaciones, prestaciones, carga, citas, seguridad, accidentes, litigios y retiros no reciben variantes. Las expresiones prohibidas generan avisos; dentro de cita literal se conserva la literalidad y se eleva revisión, sin limpiar silenciosamente la declaración.

Se detectan comillas rectas, angulares y tipográficas, código entre backticks, cifras, nombres habituales y tokens capitalizados, además de rangos técnicos del catálogo y rangos aportados por el editor. Delimitadores desequilibrados implican abstención conservadora en todo el texto. Los apóstrofos internos de palabras se distinguen de comillas simples. La capitalización puede proteger un conector al inicio de oración y omitir una sugerencia válida: se prefiere abstenerse. No es un reconocedor exhaustivo de nombres o citas indirectas; señalar manualmente hechos/nombres adicionales. La garantía absoluta de esta entrega es que ningún carácter se sustituye, no que una heurística reconozca todas las entidades del mundo.

Cada opción conserva lema, posición, alternativa, explicación e IDs de término/revisión; la consulta conserva guía de referencia. Hasta 1000 términos activos y 200 coincidencias por consulta; cobertura parcial se indica. Si hay más de 1000 términos activos, no se devuelven sugerencias con cobertura incompleta. No interpretar ausencia de avisos como corrección total del texto.

Auditoría de consulta: hash del texto, contexto/origen, versiones y cantidades, sin copiar el borrador/citas completos en logs. Esto no prueba licencia, originalidad o exactitud factual. Un generador futuro debe aplicar también el guard factual de Fase 8 y permisos de fuentes; este glosario no los sustituye.

## Importación con revisión

JSON `schemaVersion:1`, procedencia (label/license/authorizationNote) y terms. Máximo 100 términos y 500 KB. La vista previa valida sin escribir; commit requiere confirmación explícita de derechos. Todo el archivo se valida antes de persistir. Campos desconocidos (por ejemplo approved) y lemas duplicados dentro del archivo se rechazan; registros ya existentes se señalan y omiten, sin reemplazar revisiones ni aprobación. La procedencia, checksum, actor y cantidades quedan inmutables; no se guarda el archivo bruto aparte de los términos autorizados.

Cada término nuevo entra pending_review con vínculo a su importación y requiere aprobación individual. Una alternativa con función semántica incompatible no puede aprobarse en conectores, atribución o regionalismos. La plantilla original de diez categorías es una propuesta para revisar, no contenido técnico certificado o integrado automáticamente. No se incluyeron diccionarios de terceros sin licencia o credenciales. El revisor sigue siendo responsable de verificar derechos, calidad y contexto de un diccionario real.

## Comandos y resultados

Variables de BD cargadas mediante `node --env-file=…` desde archivo privado fuera del checkout, sin imprimir credenciales. Conexiones locales/Chromium requirieron ejecución escalada autorizada. No se alteró la política de red ni se hizo fetch externo.

```sh
git status --short
git diff --check
node scripts/cms-local-db.mjs
node scripts/migrate.mjs --check
npm test
npx --no-install tsc --noEmit
npm run lint
npm run build
node tests/glossary.integration.test.mts
node tests/facts.integration.test.mts
node tests/events.integration.test.mts
node tests/rss.integration.test.mts
node tests/cms.integration.test.mts
node tests/magazine.integration.test.mts
node tests/infrastructure.test.mts
node tests/navigation.test.mts
node scripts/check-rss.mjs
node scripts/migrate.mjs --cms --confirm=development  # dos veces, solo local
```

Resultados: 63 unitarios correctos, nueve resultados de integración del glosario (suite + ocho escenarios), nueve factuales, ocho acontecimientos, 14 RSS, 14 CMS, 11 revista, tres infraestructura y dos navegación. TypeScript/build correctos; lint cero errores, seis warnings Fast Refresh preexistentes. Plantilla: diez términos/diez categorías validados con importSchema sin escritura de BD.

Navegador: alta, revisión, edición a versión 2, aislamiento de versión aprobada, búsqueda sin acento, historial, origen del texto, literalidad de citas/unidades, importación con derechos y estado pendiente, guía vigente. 390/1440 px sin overflow ni infracciones axe WCAG A/AA detectadas. Capturas `/workspace/artifacts/zona-de-autos/phase9/glossary-{390,1440}.png`; móvil inspeccionado. La prueba integrada también conserva los flujos RSS, acontecimientos y fichas.

Incidencias resueltas: primera conexión PG rechazada tras restauración del entorno; el helper recuperó únicamente metadatos del proceso local zombi y conservó datos. Lint señaló catches vacíos que se documentaron como errores ya expuestos en panel. El navegador detectó nombres accesibles de textarea que variaban con su valor; se fijaron aria-labels estables sin debilitar la prueba. Patches sobre líneas formateadas se reaplicaron con contexto leído.

0009 aplicada y repetida únicamente en desarrollo/esquemas de prueba. Desarrollo: nueve migraciones, cero términos/importaciones/feeds/fichas/artículos/usuarios y una guía original activa. Fixtures/cuentas y términos de navegador se eliminaron con sus esquemas aleatorios _test; no se sembró la plantilla en desarrollo. Actions remoto, lector de pantalla, carga, pentest y escaneo de advisories no ejecutados.

## Rollback, riesgos y costes

Restaurar artefacto anterior manteniendo tablas/0009 registrada; no DROP ni editar migraciones aplicadas. Las funciones previas ignoran estas tablas. Para retirar un término del uso, archivar desde panel con motivo. Para revertir su contenido o guía, guardar una revisión basada en el histórico y someterla a revisión; no reescribir historia. Backups/staging deben incluir revisiones, decisiones y procedencia/licencias. No se configuró proveedor de backup ni se ensayó restauración gestionada.

Pendientes: curación humana, derechos de diccionarios reales, calibración de contextos/acepciones/regiones, política de retención y paginación histórica. Una etiqueta semántica puede estar equivocada; los bloqueos reducen riesgo pero no certifican equivalencia. La guía puede contener recomendaciones humanas contradictorias: revisión y prioridad de invariantes siguen siendo necesarias. Cobertura de nombres/citas no exhaustiva, falsos positivos por capitalización y abreviaturas, sin NLP externo. No se habilitó ninguna sustitución automática que aproveche esas lagunas.

Sin dependencias ni llamadas IA nuevas: coste de modelos 0 USD. PostgreSQL/runtime existentes alojan catálogo e historial; medir crecimiento/frecuencia antes de escalar. No se contrataron servicios ni se cambiaron rangos orientativos de Fase 5.
