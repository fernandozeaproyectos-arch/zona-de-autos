# Fase 15 · Buscador, comparador y calculadoras

Fecha: 2026-11-05, America/Bogota. Se inspeccionaron el estado Git, AGENTS.md, arquitectura, esquema, flujo editorial, riesgos, validaciones y fases SEO/catálogo antes de editar. El checkout ya contenía trabajo de fases anteriores; se conservó. Sin commit, push, despliegue, cambio DNS, proveedor externo ni migración productiva/destructiva.

## Resultado y alcance

- `/buscar`: artículos publicados por título, resumen y cuerpo estructurado, además de marcas, modelos, generaciones y versiones por nombre y ascendientes. Filtros, paginación y enlaces reales al contenido. Búsqueda española con raíces y coincidencia literal sin acentos; no sustituye texto editorial. Artículos relacionados con entidades coincidentes también se recuperan mediante los vínculos de su revisión publicada.
- `/comparador`: selección compartible de dos o tres versiones mediante IDs estables; país, año modelo y moneda explícitos. Diferencias documentadas, incompletas y condiciones incompatibles se distinguen mediante texto además de color. Cada celda conocida conserva fuente, localizador y fecha de observación. Nunca asigna ganador ni convierte monedas.
- `/calculadoras`: financiamiento y costo de propiedad con campos inicialmente vacíos. El lector declara todos los supuestos aplicables, incluido cero para gastos excluidos. No se precargan tasas, precios o consumos de mercado. Formularios GET, resultados reproducibles al recargar y enlace copiable, sin guardar escenarios en BD ni solicitar datos personales.

La búsqueda, comparación y URLs de escenarios son `noindex, follow`, quedan fuera del sitemap y usan `no-store`. Se conserva el cierre SEO por entorno y las ocho áreas existentes. El buscador de áreas de la portada sigue disponible; el header y footer permiten acceder al nuevo buscador global. Las fichas de versión enlazan al comparador.

## Datos y consistencia

Lecturas PostgreSQL en snapshot repeatable-read de solo lectura. Se reutilizan las proyecciones públicas de revista y catálogo, revisión publicada exacta, jerarquía publicada y validación actual de evidencia, derechos y vigencia. Un cambio en borrador no reemplaza lo publicado. Revocaciones eliminan resultados en la siguiente petición; IDs retirados del comparador se muestran como selección no disponible, sin sustituirlos. Sin configuración o BD caída hay error explícito (503), no resultados vacíos fingidos. Parámetros malformados devuelven 400 sin consultas inseguras.

Páginas de hasta 12 artículos y 12 entidades. Exploración de hasta 2.048 candidatos de vehículo, en lotes de 128, y máximo 25 páginas; si se alcanza un límite se informa que hay resultados parciales y se pide acotar términos. No se presentan estimaciones como conteos totales. No es un índice semántico ni un proveedor de catálogo externo. El índice GIN acelera búsqueda textual de artículos; coincidencias literales y búsqueda de ascendientes necesitan evaluación de carga con volumen real.

Migración aditiva `0014_tools.sql`: función SQL inmutable `editorial_article_search_text(jsonb)` e índice GIN `cms_revision_search_spanish_idx` sobre revisiones CMS y diccionario español integrado de PostgreSQL. Extrae contenido visible de bloques/puntos clave/patrocinador/nota de actualización, sin indexar nombres internos de tipos de bloque como prosa. No añade tablas ni semillas, cambia revisiones o instala extensiones. El índice incluye internamente todas las revisiones; las consultas públicas filtran siempre por puntero publicado y permisos de fuente. El índice no es una API pública.

Comparación exige coincidencia exacta de país y año modelo. Un alcance nulo significa no especificado, no universal. Cero y falso documentados son datos válidos, distintos de null/desconocido. Unidades vienen del catálogo validado; ciclos/contextos diferentes impiden destacar ventajas directas. Equipamiento ambiguo queda incompleto. Precios requieren exactamente una referencia vigente del país, año y moneda elegidos, con evidencia actual y condiciones comparables; históricos, futuros o sin vigencia confirmada no se convierten en precio actual. Ningún precio acredita disponibilidad o cotización.

## Fórmulas y redondeo

Importes en unidades menores de cada moneda (MXN dos decimales, CLP cero según Intl); conversión desde texto decimal mediante BigInt, sin separadores de miles, exponentes o redondeo silencioso de decimales sobrantes. Tasas/consumos admiten hasta seis decimales. Límites de plazo/importes/consumo y comprobación de enteros seguros evitan desbordamiento.

Financiamiento de tasa nominal fija: `P = precio − enganche + comisión financiada`, `r = tasa anual / 1200`, `n = meses`. Cuota `P*r/(1−(1+r)^−n)`; si tasa cero, `P/n`. Cuota e interés mensual se evalúan como fracciones exactas con BigInt y redondeo de mitad alejándose de cero a unidad menor. Cada mes calcula interés sobre saldo; el último pago ajusta el saldo restante. Total de pagos suma tabla, interés suma intereses; costo crediticio = intereses + ambas comisiones. Desembolso total = enganche + comisión inicial + pagos. Tasa efectiva anual mostrada es solo la capitalización del interés, no CAT: no incorpora seguros, impuestos, mora ni otros cargos no declarados. Sin saldo financiado no hay préstamo ficticio.

Costo de propiedad: energía anual = kilómetros anuales × consumo/100 × tarifa declarada, redondeada a unidad menor; modo combustible/eléctrico/mixto determina componentes. Gastos anuales = energía + seguro + mantenimiento + impuestos + estacionamiento. Costo neto = compra − reventa + años × gastos anuales + gastos únicos + costo financiero del horizonte. Este último incluye intereses/comisiones, **no capital del préstamo**, para evitar contar compra dos veces. Desembolso previo a reventa se muestra por separado. Promedio mensual = neto/(años×12), redondeado; por kilómetro = neto/kilómetros totales, desconocido si recorrido cero. Precios, tarifas y gastos constantes, sin inflación/descuento y sin reparaciones no declaradas. Reventa es hipótesis del lector: resultado negativo no promete ganancia.

URLs contienen los importes y supuestos introducidos; el usuario debe considerar esto al compartir. No hay API bancaria, cálculo fiscal oficial ni cotizaciones conectadas.

## Archivos de esta fase

Nuevos: `database/migrations/0014_tools.sql`; `src/features/tools/{model.ts,calculations.ts,compare.ts,search.server.ts,functions.ts}`; `src/components/site/{tool-pages.tsx,tools.css}`; rutas `src/routes/{buscar,comparador,calculadoras}.tsx`; `src/test/tools-calculations.test.ts`; `tests/tools.integration.test.mts`; `tests/helpers/tools-fixture.mjs`; `scripts/check-tools.mjs`; este informe.

Existentes ajustados: `src/features/magazine/public.server.ts` exporta consulta/proyección reutilizable sin relajar derechos; `site-shell.tsx`, `editorial-home.tsx`, `vehicle-page.tsx`, `magazine.css` añaden accesos; `src/server.ts` conserva no-store de rutas; `src/routeTree.gen.ts` generado; `.github/workflows/ci.yml` añade integración y navegador. Se actualizan ARCHITECTURE, IMPLEMENTATION_PLAN, EDITORIAL_WORKFLOW, DATABASE_SCHEMA, DECISIONS, RISK_MATRIX, AUDIT_LOG y VALIDATION en docs. No se añaden dependencias ni se cambia configuración privada.

## Comandos y evidencia

Entorno de desarrollo local ya preparado; fichero privado fuera del checkout. Comandos, sin reproducir credenciales:

```sh
node scripts/cms-local-db.mjs
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/migrate.mjs --cms --confirm=development
# Repetido: sin duplicar cambios.
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env --test tests/tools.integration.test.mts tests/seo.integration.test.mts tests/vehicles.integration.test.mts
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env --test tests/cms.integration.test.mts tests/magazine.integration.test.mts tests/operations.integration.test.mts tests/infrastructure.test.mts tests/navigation.test.mts
npm test
./node_modules/.bin/tsc --noEmit
npm run lint
npm run build
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-tools.mjs
```

El harness de navegador requiere Playwright/axe y Chromium (configurables mediante PLAYWRIGHT_MODULE, AXE_PLAYWRIGHT_MODULE, CHROMIUM_PATH). Levanta Vite local y esquema aleatorio dentro de BD `_test`; crea publicaciones reales de fixture con aprobación independiente y elimina el esquema al terminar. Bloquea logo/medios externos solo durante pruebas. Las noticias y vehículos sintéticos nunca se insertan en desarrollo/producción. Capturas locales en `/workspace/artifacts/zona-de-autos/phase15`.

Pruebas: financiamiento calculado a mano de dos meses (100 MXN, 12% nominal, pagos 50,75, interés total 1,50); tasa cero/último centavo, comisiones, pago completo, extremos, medias unidades, precisión y desbordamientos. TCO manual de cinco años: costo neto 291.000 MXN y desembolso previo a reventa 391.000 MXN. Combustible/eléctrico/mixto, cero kilómetros, null y URLs de ida/vuelta. Integración comprueba cuerpo/acento/ascendientes, exclusión de borradores, revisiones independientes, revocación, 2–3 vehículos, unidades/contextos, alcance, entradas inválidas y fallo de BD.

Incidencias corregidas durante validación: PostgreSQL local estaba detenido (ECONNREFUSED); se reinició preservando datos. Se corrigió una expectativa aritmética del test de desembolso, no se alteró la fórmula correcta para acomodarla. Se separó etiqueta y estado de encabezado de tabla para identificación precisa y se corrigió el aislamiento del contenedor de tabla móvil. No se relajaron comprobaciones de permisos, calidad o overflow.

## Operación, riesgos y rollback

No requiere nuevos contratos, modelos IA ni gasto por consulta a proveedores. Coste incremental de licencias/API: cero; CPU/disco PostgreSQL dependen del corpus y concurrencia. No hay estimación de carga real sin usuarios/contenido. Antes de aplicar el índice sobre un historial grande en staging, medir tamaño/tiempo y bloqueo de escritura; la migración transaccional existente no usa CREATE INDEX CONCURRENTLY. No se aplicó a staging ni producción.

Rollback de aplicación: retirar accesos/rutas del conjunto de esta fase, manteniendo proyecciones previas compatibles y función/índice aditivos en BD. No hacer DROP, borrar registros o reescribir historial para volver atrás. Mantener noindex y no-store. Antes de cualquier despliegue revisar la rama completa: contiene cambios previos de otras fases.

Aceptación local: resultados desde revisiones públicas verificables; fórmulas y saldos comprobados; errores diferenciados de vacíos; enlaces compartibles; teclado/etiquetas/tabla y contraste comprobados automáticamente en móvil/escritorio. La auditoría automatizada no sustituye evaluación manual exhaustiva con tecnologías de asistencia ni prueba de carga/validación financiera externa.

## Resultado final de validación

- 124 pruebas unitarias/componentes correctas (15 archivos).
- 38 resultados de integración herramientas/SEO/catálogo y 43 de CMS/revista/operación/infraestructura/navegación: todos correctos, sin skips.
- Tipos y build completos correctos; lint sin errores, seis advertencias Fast Refresh anteriores. Build conserva avisos existentes de tsconfig-paths y inputValidator de revista.
- Navegador de herramientas correcto a 390/1440 px con axe sin infracciones detectadas; incluye desplazamiento de tabla por teclado y recarga de URL. Capturas finales revisadas visualmente.
- `scripts/check-navigation.mjs`: 360/390/768/1440 px correctos, ocho áreas, búsqueda de áreas, temas, persistencia, enlaces y 404. `scripts/check-contrast.mjs`: tokens claro/oscuro correctos, mínimo observado 6,42:1; esto se complementa con axe renderizado de herramientas.
- Migración aplicada y repetida: 14 registradas. Consulta de conteos local confirma cero usuarios, artículos, medios, entidades de vehículo y feeds. `git diff --check` correcto. Ningún cambio de producción.
