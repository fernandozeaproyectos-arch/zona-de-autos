# Fase 13 · SEO, rendimiento y enlaces internos

Fecha: 2026-11-04, America/Bogota. Fase retomada por petición explícita después de completar Fase 14. Se inspeccionaron AGENTS.md, estado Git, `/docs`, rutas, publicación, catálogo, QA, medios, tests y CI antes de cambiar código. Se conservaron las modificaciones anteriores. No hubo commit, push, despliegue, cambio DNS, consulta productiva ni migración destructiva.

## Resultado

SEO de servidor para revisiones públicas verificables: canonical absoluto, Open Graph/Twitter, JSON-LD, breadcrumbs, robots y sitemap dinámicos, normalización de URLs, metadatos versionados, fechas reales y vínculos por entidades. Se conservan revisión independiente, permisos, límites operativos, archivo y retirada por derechos. No se crean páginas de etiquetas/marcas vacías para aumentar URLs ni noticias de ejemplo.

Configuración cerrada por defecto. Sin origen autorizado y habilitación explícita de producción, no se declara un sitio indexable. Las pruebas usan dominios `.example.test`, contenido sintético y esquemas `_test` temporales; nunca se habilitó indexación productiva ni un proveedor externo.

## Configuración e indexación

```sh
# Ejemplo: confirmar dominio, DNS, TLS, contenido y headers en staging antes de producción.
SEO_SITE_URL=https://zonadeautos.com
SEO_INDEXING_ENABLED=false
```

El ejemplo no configura DNS ni acredita propiedad/disponibilidad del dominio. `SEO_SITE_URL` debe ser origen HTTPS público, sin usuario/contraseña, ruta, query, fragmento ni puerto alternativo. No se construyen canonicals desde Host/X-Forwarded-Host no confiables. Falta/configuración inválida → noindex y sin canonical absoluto inventado.

Indexación requiere simultáneamente `APP_ENV=production`, origen válido y `SEO_INDEXING_ENABLED=true`. Desarrollo/staging no pueden habilitarla solo con el flag. Las variables no son VITE_*; el cliente recibe únicamente origen público y estado de indexación, sin credenciales. APP_ENV de producción mantiene además las exigencias TLS existentes del CMS. No se modificó el archivo privado de entorno para habilitar producción.

| Página                                     | Condición de indexabilidad, además del entorno habilitado                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Portada                                    | Consulta correcta y al menos una publicación visible en módulos                                                                                                  |
| Artículo                                   | Revisión publicada con fuentes vigentes, resumen y contenido renderizable, sin exclusión editorial                                                               |
| Listado/sección/página paginada            | Consulta correcta y publicaciones visibles; canonical propio por página                                                                                          |
| Catálogo                                   | Al menos una ficha con valor documentado indexable                                                                                                               |
| Ficha de vehículo                          | Fuentes/padres verificables, sin exclusión y resumen de al menos 80 caracteres, tres especificaciones/equipos afirmados, precio documentado o hijos verificables |
| Zona IA en preparación                     | Siempre noindex                                                                                                                                                  |
| Admin/API, errores, no configurado, vacíos | Noindex; privados conservan autenticación y no-store                                                                                                             |

No se usa un mínimo universal de palabras para sustituir calidad: los artículos conservan QA humana y derechos, y el editor puede excluir una revisión. Una ficha que solo tiene nombre y evidencia sin contenido útil permanece accesible a lectores pero no indexable. Listados vacíos iniciales conservan estados vacíos con noindex; paginación sin resultados a partir de la segunda página devuelve 404. Ausencia de contenido no se disfraza de fallo de proveedor; fallo real devuelve 503.

El head y X-Robots-Tag se calculan desde los datos publicados y el entorno. El root tiene noindex conservador para errores/rutas desconocidas; rutas con contenido válido lo sustituyen explícitamente. `robots.txt` de desarrollo/staging/sin configuración contiene `Disallow: /`; en producción habilitada permite páginas públicas y restringe `/admin`, `/api/`, `/_serverFn/`, con referencia al sitemap. Se retiró el archivo estático anterior que permitía todos los bots para que no anule la política dinámica. Robots no sustituye permisos ni garantiza que un buscador elimine inmediatamente una URL conocida.

## URLs, redirecciones y duplicados

- Artículos mantienen `/articulos/slug-semantico` y el historial inmutable de slugs existente: solo la URL publicada actual va al sitemap; alias antiguos responden 301, y archivo/revocación conserva 404.
- Vehículos usan `/vehiculos/<slugs-de-jerarquia>-<uuid>`. Prefijo legible limitado a 140 caracteres y ID estable evitan colisiones y no inventan una identidad al cambiar el nombre editorial. El UUID de Fase 14 sigue resolviendo y responde 301 a la ruta semántica; un prefijo incorrecto con ID válido también redirige. Ficha oculta no revela su ruta mediante redirección.
- Canonical absoluto único por página, incluido `?page=2` y siguientes; no canonizar todas las páginas al primer listado.
- GET/HEAD de rutas públicas conocidas normalizan barras finales, slugs codificados equivalentes, page=1/ceros iniciales/parámetros inválidos/repetidos y eliminan tracking/parámetros ajenos. Producción habilitada también redirige al origen configurado. No se normalizan RPC, API o rutas privadas; no hay redirección abierta.
- Enlaces públicos y sitemap usan rutas semánticas actuales. Los enlaces internos antiguos del CMS por ID permanecen compatibles mediante 301. No se añade hreflang, buscador de artículos o SearchAction sin implementación real.

## Metadatos, estructura y actualizaciones

Artículos y fichas tienen campos editables **Título para buscadores**, **Descripción para buscadores**, **Imagen social** y **Excluir esta revisión de buscadores**. Se guardan en el documento de revisión, con los mismos permisos/versión/historial y aprobación independiente. Cambiar un borrador no altera el head ni el sitemap de la edición anterior. Excluir no convierte una página pública en privada. La imagen social del artículo debe estar registrada y queda en las referencias/QA de medios; en vehículos debe pertenecer a la galería verificada.

Fallbacks: título editorial, resumen y portada/primera imagen verificada; no hay imagen social ficticia. Open Graph/Twitter incluyen título/descripción coherentes, URL absoluta, tipo, nombre del sitio y alt. Si no hay imagen autorizada, no se anuncia una imagen inexistente.

JSON-LD emitido desde el head SSR, serializado escapando `<`, `>`, `&` y separadores JS para impedir cierre de script con texto editorial. Tipos: Organization/WebSite de marca, NewsArticle para noticia/reportaje, Article para otros formatos, WebPage/Brand/Vehicle pertinentes para fichas, y BreadcrumbList con rutas reales. Autor, patrocinador, fechas e imagen salen de la edición pública. No se fabrican ratings, ofertas/stock de vehículos, FAQ/HowTo rich results, perfiles sociales o SearchAction. Los breadcrumbs visibles incluyen el elemento actual. Structured data válido no garantiza snippets ni posiciones.

`first_published_at` conserva la primera fecha registrada; la migración usa el registro histórico de publicaciones si existe y, en su defecto, la fecha pública conocida. Historial anterior incompleto no se reconstruye inventando fechas. El trigger evita cambiar esa primera fecha al republicar; `published_at` sigue registrando la publicación real de la revisión actual. El detalle/head muestran fecha inicial y actualización, y sitemap usa esta última como lastmod. Borradores no cambian fechas públicas. Campo **Nota de actualización para lectores** permite explicar una corrección, con nueva revisión/QA; no se actualiza una fecha por regenerar sitemap o leer la página. Nuevos textos SEO/notas y medios sociales entran en QA; medios antiguos sin metadatos nuevos mantienen la forma previa de la firma para evitar invalidaciones artificiales.

Relacionados: priorizar entidad de vehículo explícita compartida y publicada, después etiquetas compartidas y categoría, con desempate por fecha/ID. No son tendencias de tráfico ni similitud de un modelo IA inexistente. La relación usa únicamente enlaces/etiquetas de la revisión pública, excluye el propio artículo y mantiene guard de fuentes. Enlaces noticia↔ficha y padres/hijos conservan derechos/padres verificables.

## Sitemap y caché

`/sitemap.xml` es un índice con `/sitemaps/pages.xml`, `/sitemaps/articles-N.xml` y `/sitemaps/vehicles-N.xml`. Hasta 250 registros candidatos por segmento, índice acotado al límite estándar de 50.000 sitemaps. Los segmentos pueden quedar vacíos si los candidatos no son indexables; no rellenarlos con alias o contenido retirado. Pages incluye solo portada/listado/secciones/catálogo con contenido visible; no se agregan Zona IA, admin, borradores ni vacíos. Las páginas paginadas se descubren por enlaces Anterior/Siguiente y tienen canonical propio; no se inflan entradas de sitemap por cada filtro o query.

Reutiliza las consultas/proyecciones públicas y validación de fuentes, padres, licencia y exclusión editorial. Lastmod refleja datos de publicación/revisión, no el reloj del crawler. XML escapa valores, mantiene un solo origen configurado y no contiene URLs previas/IDs alias. Sin indexación habilitada devuelve urlset vacío sin consultar BD. Caída de BD devuelve 503/no-store/Retry-After 60, nunca un sitemap exitoso inventado.

Sitemap usa ETag y `max-age=0, must-revalidate`; **vuelve a consultar derechos y construir XML antes de permitir 304**. `CDN-Cache-Control: no-store` impide conservar una copia compartida desde la app. HTML, API y funciones con derechos siguen no-store: se conserva la retirada en la siguiente petición. Assets con hash mantienen el caché immutable de un año generado por el preset existente; se verificó el artefacto del build y se evitó duplicar su configuración. El comportamiento de un proxy/hosting externo debe comprobarse antes de desplegar.

## Rendimiento e imágenes

Medios admiten dimensiones originales declaradas y hasta ocho variantes HTTPS registradas, manteniendo proporción, sin superar el ancho original ni repetir formato/ancho. El panel permite registrar tres variantes y la API hasta ocho. Se valida URL sin credenciales/secretos típicos. Las variantes deben ser archivos autorizados del mismo contenido/licencia; no se descargan ni transforman automáticamente. Sin bucket/CDN/proveedor no se simula conversión, firma o subida.

Renderer compartido con picture/source para AVIF/WebP cuando existen, srcset/sizes, original como fallback de resolución, dimensiones y decoding async. Portada/hero críticos usan eager y prioridad alta; tarjetas/cuerpo/galería usan lazy. Si faltan dimensiones reales, se reserva un marco de presentación estable sin afirmar tamaño original. Video conserva captions, controles y preload none. Resúmenes de portada/listados/relacionados omiten cuerpos completos, imágenes del cuerpo, bibliografía y puntos clave que solo necesita el detalle; conservan portada, metadatos y pistas/medios de video necesarios para las funciones terminadas.

## Medición y aceptación

`scripts/check-seo.mjs` levanta servidor local con esquema aislado, cuenta editorial real de prueba, aprobación humana explícita de fixtures y PNGs sintéticos de tamaños reales. Logo externo bloqueado solo en el harness, con fallback existente. No se usan fotos o precios ajenos ni modelos IA para la prueba. Se comprueban head SSR/canonical único, OG, JSON-LD parseable, robots y sitemap cerrados de preview, redirects, páginas inexistentes, aislamiento de metadatos de borradores, actualización aprobada, selección responsiva, accesibilidad y no ejecución de texto parecido a script.

Última ejecución: seis navegaciones calientes, tres a 390 px y tres a 1440 px, Chromium local sin throttling:

| Métrica                         | p75 observado | Presupuesto de laboratorio |
| ------------------------------- | ------------- | -------------------------- |
| LCP                             | 148 ms        | ≤2.500 ms                  |
| CLS                             | 0             | ≤0,1                       |
| Interacción local a doble frame | 30,6 ms       | ≤200 ms                    |
| TTFB                            | 36,3 ms       | Informativo                |

Fixture original PNG 1.600×1.000: 4.802.533 bytes; móvil 640×400: 768.698 bytes, **83,99 % menos**. El navegador eligió la variante pequeña en móvil y original en escritorio. No son cifras extrapolables a fotos reales, red móvil, backend gestionado o producción. La interacción medida no se denomina INP de campo: **INP real, tráfico real y p75 de 28 días no disponibles** sin observación de usuarios autorizada. No se instala analytics/RUM ni Search Console sin configuración. Capturas y métricas fuera del checkout: `/workspace/artifacts/zona-de-autos/phase13/{seo-article-390.png,seo-article-1440.png,performance.json}`. Inspección automática axe WCAG configurado sin infracciones; no certifica accesibilidad completa.

| Criterio solicitado               | Evidencia                                                                                                                               |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Metadatos y sitemap correctos     | Unitarias, 15 casos PostgreSQL, SSR en Chromium y XML/ETag reales                                                                       |
| Sin páginas duplicadas indexables | URL pública actual única, normalización/301, canonical de paginación, alias ID/slug fuera de sitemap, guard noindex para vacíos/preview |
| Rendimiento/accesibilidad         | Mediciones locales anteriores, budgets automatizados, img currentSrc real, axe a 390/1440 px y regresión de ocho plantillas/fichas      |

## Archivos de esta fase

Nuevos: `database/migrations/0013_seo.sql`; `src/features/seo/{model.ts,config.server.ts,head.ts,http.server.ts,media.ts}`; `src/components/content/responsive-image.tsx`; `src/components/cms/seo-fields.tsx`; `src/test/seo.test.tsx`; `tests/seo.integration.test.mts`; `tests/helpers/{seo-fixture.mjs,seo-png.mjs}`; `scripts/check-seo.mjs`; este informe.

Modificados: `src/server.ts`; `src/routes/{__root.tsx,index.tsx,articulos.index.tsx,articulos.$slug.tsx,secciones.$slug.tsx,vehiculos.index.tsx,vehiculos.$id.tsx,zona-ia.tsx}`; `src/features/cms/{model.ts,service.server.ts,http.server.ts}`; `src/features/magazine/{model.ts,public.server.ts,functions.ts}`; `src/features/vehicles/{model.ts,visibility.server.ts,public.server.ts,functions.ts,service.server.ts}`; `src/features/quality/{engine.ts,service.server.ts}`; `src/components/cms/{article-editor.tsx,vehicle-manager.tsx,reference-manager.tsx,structured-editor.tsx}`; `src/components/site/{article-page.tsx,article-card.tsx,magazine-modules.tsx,vehicle-page.tsx,magazine.css}`; `src/components/content/content-blocks.tsx`; `src/test/vehicles-model.test.tsx` (nuevo campo del DTO de catálogo); `.env.example`, `config/{development,staging}.env.example`; `.github/workflows/ci.yml`; docs ARCHITECTURE, IMPLEMENTATION_PLAN, EDITORIAL_WORKFLOW, DATABASE_SCHEMA, DECISIONS, RISK_MATRIX, AUDIT_LOG y VALIDATION.

Eliminado `public/robots.txt` permisivo, sustituido por respuesta dinámica. No se añaden dependencias ni se cambia package/lockfile en esta fase. Cambios anteriores de esas rutas/archivos se conservaron; el checkout ya contenía trabajo sin commit de otras fases.

## Comandos, resultados e incidencias

Inspección `git status --short`, `rg --files`, lecturas de documentos/configuración/código; habilidad runtime y estado cloud consultados. Credenciales de prueba mediante `--env-file=/workspace/.onboarding-tools/cms-runtime/development.env`, fuera del checkout, sin imprimir valores.

- Prettier solo sobre archivos de esta fase. Un formato incidental de README de rutas se restauró al estado inicial verificado.
- `npm run test`: 105 pruebas unitarias/componentes correctas, incluidas 24 nuevas de política/origen, canonical, JSON-LD, fechas, escape, URLs semánticas, dimensiones y prioridad de medios.
- `node --env-file=<archivo privado> tests/seo.integration.test.mts`: 15 casos correctos, sin omisiones; incluye esquema legado separado y conservación de fecha histórica, metadatos publicados, QA de imagen social, alias/exclusión, ETag con revocación, relacionados por vehículo, resúmenes y fallos 503.
- Regresiones PostgreSQL: CMS 14, portada 11, RSS 14, eventos 8, fichas 9, glosario 9, QA 9, operación 13, vehículos 11, correctas.
- `scripts/check-seo.mjs` con Playwright/axe/Chromium: correcto; métricas y alcance arriba. CI lo incorpora tras build, junto a integración SEO.
- `scripts/check-magazine.mjs`: regresión de plantillas y fichas tras cambios de imágenes, breadcrumbs, metadata y URLs. Correcta al cierre: ocho plantillas, listados y fichas, incluyendo regresión del parámetro page=1.
- `tsc --noEmit`, `npm run lint`, `npm run build`: controles locales. Se mantienen seis advertencias previas Fast Refresh y avisos previos del build de plugin/deprecación. Compilar no despliega.
- `node --env-file=<archivo privado> scripts/migrate.mjs --cms --confirm=development`, repetido: ambas ejecuciones correctas, solo desarrollo local. `scripts/migrate.mjs --check` valida 13 archivos, tests infrastructure/navigation (3/2) y `git diff --check` correctos. Migración 0013 es aditiva; anteriores 0001–0012 no se modificaron.

Comprobación final: desarrollo tiene 13 migraciones y **0 usuarios, artículos, medios, vehículos y feeds**. Indexación desactivada y origen canónico aún sin configurar en el entorno privado; los ejemplos y pruebas no activaron producción. Captura móvil inspeccionada visualmente. Se detuvo el servidor de diagnóstico de canonicalización; los harness de navegador cerraron sus servidores y eliminaron solo sus esquemas temporales.

Hallazgos corregidos: los resúmenes iniciales omitían pistas de video; se conservaron y volvió a pasar su prueba. La regresión de listados detectó el conflicto entre page=1 añadido por el router y su normalización SEO: se alineó con stripSearchParams y se verificó la ruta real. Nombres accesibles explícitos de los campos SEO evitan que ayuda/contenido de textarea cambien su identificación. Firma QA preserva medios antiguos sin campos nuevos y sí verifica nuevos medios/textos SEO. Se detectó que el preset ya genera caché immutable y se descartó la duplicación. No se debilitaron permisos, QA o derechos para aprobar pruebas.

## Despliegue futuro, costos y rollback

No se contrató infraestructura, modelo IA, CDN, transformador de imágenes, analytics o servicio de indexación. Costo nuevo contratado USD 0; costos reales de hosting/medios no instrumentados. Usar tarifas oficiales y corpus autorizado antes de contratar. No se puede garantizar ranking, indexación, snippets, disponibilidad de imágenes externas o Core Web Vitals de usuarios con estas pruebas.

Antes de habilitar: confirmar dominio canónico/TLS y derechos/contenido → backup/restauración y migración aditiva en staging → revisar URLs/redirecciones/head/robots/sitemap y headers reales con flag cerrado → comprobar responsive assets y rendimiento en red/dispositivos reales → aprobación de despliegue → habilitación explícita en producción. No cambiar origen ni activar flag para conseguir un test “indexable” contra una producción no autorizada; la política positiva se prueba con contexto interno y DB aislada, el navegador de desarrollo confirma el cierre.

Rollback: cerrar indexación con flag false, detener despliegue/publicadores si hace falta y respaldar BD. Preferir corrección hacia delante. Conservar nuevas columnas, fecha histórica, revisiones, medios y asociaciones; no ejecutar DROP/DOWN. Una versión anterior de schema estricto podría rechazar documentos con `seo`/`updateNote`: mantener compatibilidad o deshabilitar esa edición mientras se corrige, sin reescribir revisiones. Preservar redirecciones de URLs semánticas y alias al revertir UI para evitar enlaces rotos; no reactivar robots estático permisivo en previews. Cualquier CDN ajeno requiere validación/purga explícita antes de servir contenido retirado. No hubo cambios de producción en esta entrega.
