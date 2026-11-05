# Portada y plantillas · Fase 4

Fecha: 2026-11-03 (America/Bogota). Se inspeccionaron estado Git, AGENTS y documentación antes de implementar. Solo esta fase: conexión pública del contenido editorial y sus plantillas. No se hizo commit, push, despliegue, publicación en producción ni migración destructiva.

## Resultado

La portada consulta PostgreSQL del CMS desde funciones de servidor de TanStack Start. No usa un catálogo ficticio ni datos de demostración como fallback. Si no hay publicaciones, muestra estados vacíos; si falla la conexión, informa indisponibilidad. Si falta configuración, conserva la presentación de la revista y las secciones vacías sin simular una integración conectada.

Se conservaron el logotipo original mediante su URL, la paleta, modo claro/oscuro, menú móvil, búsqueda entre áreas y las ocho áreas. Se añadió navegación de secciones desde las tarjetas. En páginas interiores, menú y footer llevan a rutas reales de sección, no a anclas ausentes. La búsqueda existente sigue siendo de áreas; no anuncia una búsqueda de artículos que no esté implementada.

## Portada administrable

En `/admin`, editor, administrador y superadministrador disponen de la pestaña **Portada**. Pueden cambiar título, descripción, visibilidad, orden y selección de artículos. Los cambios se guardan en transacción, con versión de concurrencia y auditoría; redactor y colaborador no tienen permisos, aunque llamen directamente a la API.

| Módulo                  | Comportamiento inicial                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| Hero                    | Selección manual de una publicación. Sin selección: presentación de marca. Siempre abre la portada.           |
| Últimas noticias        | Últimas seis publicaciones por fecha real, de los formatos publicados.                                        |
| Selección editorial     | Manual, hasta ocho artículos en orden elegido. No se anuncian tendencias ni métricas de tráfico inexistentes. |
| Lanzamientos            | Publicaciones de la categoría nuevos-modelos.                                                                 |
| Tecnología              | Categoría tecnologia.                                                                                         |
| Historias sorprendentes | Categorías cultura y estilo-de-vida.                                                                          |
| Comparativas            | Plantilla comparativa o categoría pruebas-y-comparativas.                                                     |
| Guías                   | Plantilla guia o categoría guias.                                                                             |
| Videos                  | Publicaciones con un bloque de video registrado.                                                              |
| Zona IA                 | Llamada informativa hacia `/zona-ia`, con aviso de preparación; no hay chat o modelo activo.                  |

Salvo selección editorial, los módulos de artículos permiten modo automático o manual. Hero admite una selección; los demás hasta ocho. Los automáticos muestran hasta seis. No pueden seleccionarse borradores sin versión publicada. Si una selección se archiva o pierde verificación de fuentes, deja de aparecer aunque su configuración se conserve. El módulo puede desactivarse o reordenarse; el hero conserva posición cero. Empates de posición se resuelven por ID de forma estable.

Los datos públicos del módulo solo incluyen ID de módulo, título, descripción, posición y visibilidad. No se envían al lector IDs de selecciones retiradas, versiones de configuración, sesiones o datos privados del CMS.

## Rutas y plantillas

- `/`: portada con todos los módulos habilitados.
- `/articulos`: listado paginado, 24 publicaciones por página.
- `/articulos/$slug`: versión publicada de un artículo.
- `/secciones/$slug`: listado paginado de una categoría real del CMS; conserva las ocho categorías iniciales.
- `/zona-ia`: información del espacio en preparación. No envía preguntas a modelos ni cobra créditos.

| Plantilla   | Estructura y validación                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Noticia     | Titular, resumen, autor, fecha publicada, cuerpo y fuentes. Es el formato compatible por defecto para documentos anteriores.         |
| Reportaje   | Apertura amplia, imagen opcional, desarrollo con subtítulos, texto y citas.                                                          |
| Análisis    | Puntos clave destacados, desarrollo y fuentes. Aprobar requiere al menos un punto clave.                                             |
| Ranking     | Lista ordenada con título y justificación de cada puesto, definida por el editor; requiere bloque ranking.                           |
| Guía        | Pasos numerados con título e instrucciones; requiere bloque step.                                                                    |
| Entrevista  | Preguntas y respuestas diferenciadas; requiere bloque qa.                                                                            |
| Comparativa | Tabla con caption, encabezados de columna/fila y desplazamiento interno en móvil; requiere bloque comparison con filas consistentes. |
| Patrocinado | Identificación obligatoria del patrocinador y aviso visible en tarjeta, hero y artículo. Enlace opcional HTTPS con rel sponsored.    |

Todas comparten autor público, fecha real, estimación de lectura a 200 palabras/minuto, fuentes, etiquetas y publicaciones relacionadas. No hay contadores de visitas, puntuaciones o tendencias inventadas. No se afirma que el formato ranking sea una clasificación automática de popularidad.

El editor permite elegir plantilla, imagen de portada y metadatos, además de introducir y ordenar bloques. El formulario comparativo permite editar cada celda y añadir/quitar filas/columnas. La previsualización privada usa el mismo renderer de bloques que la publicación. Los documentos anteriores sin format siguen funcionando como noticia; no se reescriben sus revisiones.

## Protección del contenido

El lector público se construye mediante una lista explícita de campos. Lee `published_revision_id`, nunca `current_revision_id`. Crear un borrador nuevo, editar un artículo publicado o programar una revisión futura no expone el documento de trabajo. La revisión anterior publicada permanece visible hasta publicar otra o archivar.

Se exige que las fuentes de la revisión pública sigan verificadas y con licencia declarada. Retirar una verificación oculta de inmediato las publicaciones afectadas en listas, módulos y detalle. La bibliografía pública muestra título/URL, no notas privadas de licencia, IDs de usuarios, correos, auditoría, hashes o tokens.

Las páginas y funciones públicas usan Cache-Control no-store mientras no exista una estrategia de invalidación verificada. Las fuentes retiradas y el archivo se aplican en la siguiente petición. Esto favorece consistencia; antes de alto tráfico habrá que medir y diseñar caché con invalidación explícita.

Cada slug publicado queda reservado a su artículo. Cambiar el slug en un borrador no altera la URL pública. Al publicar el cambio, la URL anterior responde 301 hacia la actual. No se permite que otro artículo se apropie de una URL histórica. Archivar devuelve 404 incluso para alias previos; los módulos dejan de enlazar esa publicación. Las páginas inexistentes devuelven 404; fallos de conexión se distinguen de ausencia de contenido.

Texto, citas, tablas, preguntas, patrocinadores y rankings se renderizan con React sin HTML ejecutable. No se agregó dangerouslySetInnerHTML, ingesta externa ni generación de noticias.

## Videos y medios reales

Se amplió el registro de medios con MP4/WebM externos y URL HTTPS de subtítulos VTT. Se mantienen licencia pública del medio, atribución y texto alternativo. El bloque de video exige un medio de tipo video; una imagen no puede hacerse pasar por video. La base requiere captions para videos; la API rechaza URLs con credenciales embebidas. El reproductor nativo usa controles y preload none, con pista de captions. No se simulan videos, transcodificación, bucket, subidas, YouTube ni APIs de proveedores.

Sin videos autorizados, el módulo queda vacío. Disponibilidad del archivo, codecs, subtítulos y CORS dependen del host elegido y deben comprobarse con medios autorizados reales; las pruebas de esta fase validan registro/renderer, no reproducción de un proveedor externo inexistente.

El logo conserva la URL oficial proporcionada. Durante las pruebas el proxy no permitió obtener ese recurso; se corrigió el respaldo textual si la imagen falla antes de hidratar React. No se redibujó ni sustituyó el logo por una imagen generada.

## Esquema y migración

`0004_magazine.sql` agrega:

- `published_slug`, índice público por fecha y `cms_article_paths` con historial de URLs inmutable.
- Trigger de sincronización de rutas al publicar/archivar, compatible con las operaciones del CMS anterior y del scheduler.
- `cms_home_modules` y `cms_home_slots`, con configuración inicial pero sin artículos de muestra.
- MP4/WebM y captions_url para medios. Se sustituye el CHECK MIME por uno que conserva imágenes y amplía los tipos; no se borran tablas, columnas, artículos o revisiones.

Se aplicó únicamente sobre desarrollo local y esquemas temporales de la base `_test`. Se repitió el runner para verificar idempotencia/checksums. No se editaron migraciones ya aplicadas ni se tocó una BD externa. Si existen slugs públicos duplicados en datos ajenos, la restricción debe fallar y revertir la transacción; no se resuelven colisiones borrando contenido.

## Archivos de esta fase

Nuevos:

- `database/migrations/0004_magazine.sql`.
- `src/features/magazine/{model.ts,functions.ts,public.server.ts,homepage-admin.server.ts}`: contratos, SSR, consultas públicas y controles CMS.
- `src/components/site/{article-card.tsx,article-page.tsx,article-listing.tsx,magazine-modules.tsx,magazine.css}`.
- `src/components/content/{content-blocks.tsx,content.css}`: renderer compartido y estilos legibles.
- `src/components/cms/homepage-manager.tsx`.
- `src/routes/{articulos.$slug.tsx,articulos.index.tsx,secciones.$slug.tsx,zona-ia.tsx}`.
- `src/test/magazine-templates.test.tsx`, `src/test/cms-template-editor.test.tsx`, `tests/magazine.integration.test.mts`, `scripts/check-magazine.mjs` y este documento.

Actualizados:

- `src/features/cms/{model.ts,service.server.ts,http.server.ts}`: formatos, bloques, medios/video, validaciones y endpoints de portada, conservando autorización.
- `src/components/cms/{cms-panel.tsx,article-editor.tsx,structured-editor.tsx,reference-manager.tsx}`.
- `src/components/site/{editorial-home.tsx,site-shell.tsx}` y `src/test/site-navigation.test.tsx`: portada conectada, navegación interior y respaldo del logo, con prueba de fallo anterior a hidratación.
- `src/routes/index.tsx`, `src/routeTree.gen.ts` (generado por TanStack), `src/styles.css` (imports de estilos) y `src/server.ts` (cache de lecturas públicas).
- `.github/workflows/ci.yml`: integración y navegador de revista junto con checks anteriores.
- Documentos de arquitectura, esquema, decisiones y validación.

No se añadieron dependencias durante esta fase; los cambios previos de pg/package.json/bun.lock pertenecen a Fase 3. Se conservaron otros cambios locales anteriores.

## Comandos, pruebas y resultados

1. Inspección: git status, AGENTS, CMS_PHASE3, esquema/flujo, modelos, rutas, editor y configuración existente.
2. `tsc --noEmit`: correcto. `npm run build`: cliente, SSR y preset Cloudflare compilados localmente; no despliegue.
3. `npm run test`: 5 archivos, 20 casos correctos. Incluye ocho plantillas, render seguro, estados vacíos, tablas y sponsor; pruebas anteriores conservadas.
4. `tests/magazine.integration.test.mts` con PostgreSQL real: 10 escenarios y suite padre, 11 resultados correctos. Ocho formatos publicables, aislamiento de borradores, selección persistente con permisos y conflictos, módulos automáticos por categoría, requisitos de patrocinio/plantilla, video con captions, paginación, fuentes retiradas, alias y archivo.
5. `tests/cms.integration.test.mts`: 14 resultados correctos; no se relajaron permisos ni revisión independiente. Un ensayo inicial de revista intentó editar una publicación como redactor: el servidor lo rechazó correctamente. Se corrigió el escenario para usar revisor y aprobar con otra cuenta.
6. `scripts/check-magazine.mjs`: navegador real con sesiones, PostgreSQL y Vite en esquema temporal. Administración del hero desde CMS, homepage sin publicaciones, SSR, ocho plantillas, no exposición de borradores/revisiones privadas, 301 real, retiro por archivo, rutas de sección/listado/Zona IA. Cada plantilla se comprobó a 390 y 1440 px en claro/oscuro: 32 análisis axe A/AA, más portada; cero infracciones detectadas. Cuerpo >=17 px, interlineado >=1,7 y sin overflow del documento; las tablas tienen scroll interno.
7. `scripts/check-cms.mjs` y `scripts/check-navigation.mjs`: regresiones del flujo anterior y navegación/temas existentes. Se mantienen como checks de CI.
8. `node tests/infrastructure.test.mts` y `node tests/navigation.test.mts`: 3 + 2 casos correctos.
9. `npm run lint`: sin errores; permanecen 6 advertencias previas de Fast Refresh en UI no modificada. Los errores iniciales de hooks en componentes anónimos se corrigieron con componentes con nombre, sin desactivar reglas.
10. Prettier y git diff --check: correctos. La tabla de rutas README solo se alcanzó durante formateo y se restauró a su contenido original para evitar cambios ajenos al alcance.

Capturas en `/workspace/artifacts/zona-de-autos/`: portada vacía, portada con fixtures y cada plantilla móvil en ambos temas. Se inspeccionaron portada y comparativa móvil. Los textos de las capturas con fixtures indican expresamente que son pruebas sintéticas, almacenadas únicamente en esquemas temporales; no forman parte del contenido de desarrollo o producción.

El primer test unitario de encabezados usó un nombre exacto que no contemplaba la separación del punto decorativo. Se ajustó el selector de accesibilidad, conservando la comprobación de los módulos. No se sustituyeron pruebas de persistencia por mocks ni se ocultaron fallos de aplicación. GitHub Actions no se ejecutó remotamente en esta sesión.

## Repetir validación

Con PostgreSQL local ya iniciado y variables privadas existentes:

```sh
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/migrate.mjs --cms --confirm=development
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env tests/magazine.integration.test.mts
```

Para navegador usar las mismas rutas auxiliares de Playwright/axe/Chromium documentadas en CMS_PHASE3 y ejecutar:

```sh
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-magazine.mjs
```

El script exige base terminada en `_test`, crea su propio esquema aleatorio, inicia Vite local, prueba y elimina únicamente ese esquema/servidor. No usa ni crea cuentas en desarrollo real. En el entorno cloud se requirió ejecución aprobada fuera del sandbox para sockets locales de navegador y BD. No se desactivó TLS ni se cambiaron permisos de red para llegar a proveedores.

## Riesgos, límites y rollback

No hay noticias o medios autorizados suministrados, por lo que la base de desarrollo debe seguir sin artículos y la portada vacía. El propietario crea su primera cuenta mediante bootstrap seguro y carga contenido real por el flujo de revisión. No se configuraron staging, almacenamiento de binarios, cron externo o modelos IA; los pendientes de Fase 3 siguen vigentes.

Las fuentes y medios son recursos externos: su vigencia, CORS y licencias requieren verificación humana. El control público oculta contenido cuya fuente pierda verificación; el editor debe revisar el caso antes de reactivarlo. La estimación de lectura es orientativa, no una métrica de audiencia.

El SSR sin cache implica más consultas PostgreSQL. Pool máximo 5, listados paginados y módulos acotados; medir carga/latencia antes de decidir CDN, caché e invalidación. La configuración de módulos y alias debe incluirse en respaldos. Compilar para Cloudflare no verifica conexiones/TLS del proveedor ni el runtime desplegado.

Rollback: deshabilitar módulos desde CMS o retirar rutas públicas en una revisión posterior, conservando tablas, rutas históricas, revisión publicada y auditoría. Mantener un editor compatible con los nuevos bloques si ya se crearon documentos que los usen; no convertirlos o eliminarlos automáticamente para volver a una versión anterior. No ejecutar down destructivo. Ensayar el rollback de despliegue y restauración en staging cuando exista; no se hizo ninguno sobre producción.

## Comprobación final de contenido

Consulta de la BD de desarrollo: 4 migraciones, 10 módulos, 0 usuarios, 0 artículos y 0 publicaciones. No quedaron fixtures de contenido o cuentas de prueba en desarrollo. Los datos sintéticos de integración y navegador se limitaron a esquemas temporales en la base _test y se eliminaron al finalizar. No se configuró una BD de producción ni se publicó la web.

Para el rol SQL de staging, añadir lectura/escritura necesaria de módulos y slots, y SELECT/INSERT en cms_article_paths para el trigger, sin UPDATE/DELETE de rutas históricas ni privilegios para desactivar triggers. Probar esos grants con el proveedor; la verificación local no reemplaza esa comprobación.
