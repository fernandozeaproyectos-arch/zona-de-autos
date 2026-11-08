# Ignition · revisión de diseño

Fecha: 2026-11-08 UTC. Alcance autorizado: reemplazar el diseño anterior por una experiencia editorial automotriz premium e interactiva, con **logo transparente, header y footer negros y cabecera de una sola fila**. Se inspeccionaron estado, instrucciones, documentos y componentes antes de editar. Árbol inicial limpio en e61ad9a, rama release/phase18-review-20261105; main remoto 9a88577. Se preservan backend, CMS, RSS, permisos, SEO y herramientas existentes. Sin producción, cambios de esquema, importaciones de BD, proveedores de pago o nuevas dependencias.

## Resultado y aceptación

| Criterio                                            | Resultado y evidencia                                                                                                                                                                               |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Logo transparente oficial en header y footer negros | PNG editado del adjunto y WebP local con alfa cero comprobado; imágenes cargadas y fondo RGB 0/0/0 en ambos temas mediante navegador.                                                               |
| Cabecera de un bloque                               | Logo, menú y acciones comparten fila y orden geométrico en escritorio; a 768 px abrir el menú no cambia la altura de la barra. Desplegable móvil, Escape y retorno de foco probados.                |
| Interacción útil                                    | Tres perspectivas con teclado; diálogo de búsqueda con foco y GET real; búsqueda/comparador y cálculo financiero con parámetros compartibles.                                                       |
| Móvil y escritorio                                  | 320/360/390/768/1440 px, ambos temas; navegación, persistencia, anclas y ausencia de overflow/errores de página.                                                                                    |
| Accesibilidad                                       | Axe A/AA sin infracciones detectadas en muestras; contraste mínimo medido 6,21:1, chrome 19,26:1 y acción cinematográfica 6,78:1. No certificación AAA ni auditoría integral de lector de pantalla. |
| Conservar CMS y lectura                             | Ocho plantillas, selección de módulos, borradores aislados, snapshot público, 301, archivo y fichas/noticias/fuentes comprobados con fixtures aislados.                                             |
| Sin contenido ficticio operativo                    | Hero conceptual rotulado, sin marca/precios/estadísticas; publicaciones y catálogo muestran datos del CMS o estados vacíos. Escenario financiero con supuestos explícitos.                          |
| Producción intacta                                  | Solo rama de revisión; main, hosting, BD remota y servicios no modificados.                                                                                                                         |

## Decisiones

1. Sustituir turquesa e ilustración anterior por negro/blanco cálido/rojo, arte conceptual propio y titulares sans con acentos Georgia. Fuentes de sistema; sin copiar assets de Carwow.
2. Negro puro en header/footer incluso en modo claro. Marca local con transparencia real, visible desde SSR, respaldo textual solo ante fallo. Eliminar dependencia de carga del servidor externo.
3. Interacción manual y progresiva: pestañas con foco, diálogo nativo y acordeones HTML. Sin autoplay, scroll forzado, WebGL o librerías de animación. Respetar movimiento reducido.
4. Reutilizar finance de fase 15; no añadir fórmula aproximada paralela. No mostrar cuota hasta edición; enganche/comisiones cero, seguro excluido y posible ajuste final por redondeo declarados. Transferir todos los supuestos por URL a /calculadoras.
5. Preservar artículo principal publicado con sus datos y portada autorizada; no usar arte conceptual como fotografía de noticias. Módulos y derechos siguen en el CMS.
6. Retirar CSS y SVG de la dirección descartada; recuperables en Git y documentados históricamente. No cambiar SQL ni regenerar paquete de BD como parte del diseño.

## Inventario de archivos

- src/components/site/cinematic-hero.tsx, command-search.tsx, journey-planner.tsx, ignition.css: portada, diálogo, herramientas y composición responsive nuevos.
- src/components/site/site-shell.tsx: header de una fila, negro permanente, marca local, buscador y apertura/foco del destino editorial; pie negro con marca compartida.
- src/components/site/editorial-home.tsx, magazine-modules.tsx: herramientas, acordeones y portada; conservar selección editorial/plantillas y reserva de anuncios.
- src/styles.css: tokens de papel, negro, rojo y tipografía; margen de scroll para cabecera.
- Eliminados src/components/site/discovery.css y vehicle-illustration.tsx: diseño descartado, sin quitar funciones de negocio.
- public/brand/ASSETS.md, zona-de-autos-transparent.png, zona-de-autos-transparent-800.webp; public/images/ignition/coastal-concept.webp y coastal-concept-960.webp: procedencia, huellas y assets locales.
- src/test/ignition-experience.test.tsx, site-navigation.test.tsx: tres regresiones de interacción/cálculo/transferencia y ajuste de respaldo de imagen sin ocultarla durante hidratación.
- scripts/check-ignition.mjs, check-navigation.mjs, check-contrast.mjs, check-built.mjs: navegador, breakpoint según estado visible, pares cromáticos y MIME WebP en adaptador local del artefacto.
- .github/workflows/ci.yml: agregar revisión Ignition al grupo de navegador existente; lint global pendiente sigue visible y puede impedir alcanzar ese paso en CI.
- Este informe, DESIGN_SYSTEM.md, DECISIONS.md, AUDIT_LOG.md y cinco capturas docs/previews/ignition-*.png.

## Comandos y resultados

Inspección: git status --short, git log, git ls-remote --heads origin main release/phase18-review-20261105, lectura de AGENTS/README/docs/componentes, búsquedas rg, huellas sha256sum y metadatos de imágenes. Skill de runtime y política de red consultados; sin credenciales de servicios nuevos. Descarga del JPEG histórico: 403 del proxy; se utilizó el adjunto sin eludir restricciones.

Preparación local: node scripts/cms-local-db.mjs, recuperación de metadatos obsoletos de un proceso detenido conservando volumen, y servidor Vite en loopback. Browser/CMS exclusivamente local y esquemas _test desechables. Archivo privado de entorno fuera del repositorio; no se imprimen sus valores.

```sh
npm run test
npx --no-install tsc --noEmit
npm run build
npm run lint
npx --no-install eslint src/components/site/cinematic-hero.tsx src/components/site/command-search.tsx src/components/site/journey-planner.tsx src/components/site/site-shell.tsx src/components/site/editorial-home.tsx src/components/site/magazine-modules.tsx src/test/ignition-experience.test.tsx src/test/site-navigation.test.tsx
node scripts/check-contrast.mjs
node scripts/check-navigation.mjs
node scripts/check-ignition.mjs
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-magazine.mjs
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-built.mjs
```

Los scripts de navegador usan PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/playwright-core, AXE_PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/@axe-core/playwright, CHROMIUM_PATH=/usr/bin/chromium; capturas en /workspace/artifacts/zona-de-autos/ignition. El archivo privado de entorno no se entrega. CI utiliza sus variables existentes.

| Verificación ejecutada                  | Resultado                                                                                                                                                                                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unitarias                               | **149 pruebas, 19 archivos, aprobadas**. Regresión cuota cero interés: 240000 MXN / 48 = 5000; URL interpretada por parser real conserva cuota/interés.                                                                                                   |
| TypeScript y build                      | Aprobados; artefacto final generado. No ejecutado ningún comando de deploy.                                                                                                                                                                               |
| ESLint de componentes/tests modificados | Aprobado.                                                                                                                                                                                                                                                 |
| ESLint global                           | **Pendiente: 170 errores Prettier y 6 advertencias Fast Refresh preexistentes en archivos autogenerados de integración Supabase**. No se modifica código ajeno al alcance para ocultarlos.                                                                |
| Navegación                              | Cinco anchos, dos temas, teclado/Escape/persistencia/búsqueda/anclas, HTTP 200 y 404 real; sin errores de página ni overflow. Repetida tras ajuste final del desplegable.                                                                                 |
| Ignition                                | Alfa real, negro en ambos temas, orden de header, altura móvil estable, pestañas por teclado, diálogo/foco/Escape/Ctrl+K, búsqueda GET, cálculo 300000/48 al 0 % = 6250 MXN, URL y acordeón; aprobado tras ajuste final.                                  |
| Plantillas/CMS                          | Ocho formatos (noticia, reportaje, análisis, ranking, guía, entrevista, comparativa, patrocinado), claro/oscuro, 390/1440 px, curation/publish/draft/alias/archive y relaciones de catálogo/fuentes; aprobado.                                            |
| Artefacto compilado                     | Assets JS/CSS reales, hidratación, artículo PostgreSQL SSR, autenticación/autorización CMS, robots cerrado/404, axe y sin overflow a 390/1440 px; aprobado sobre build final en adaptador Node local del preset Cloudflare. No prueba hosting desplegado. |

Incidencias corregidas: import incorrecto del parser de calculadora, opción de Testing Library no tipada, contexto requerido por axe y test que intentaba clicar directamente un radio visualmente oculto. Se corrigieron los tests para ejercer teclado/etiqueta visibles y parser real, sin force. También se retiró el bloqueo de visibilidad del logo hasta hidratación y se corrigió el tamaño heredado del texto Buscar. Menú móvil absoluto para preservar barra de una fila, con aserción de altura.

No se repitieron auditoría externa npm, suite integral de backend, restore de BD o ensayos de lanzamiento de fase 18: cambio visual sin esquema/dependencias nuevos. Sus riesgos pendientes siguen vigentes en [auditoría de lanzamiento](RELEASE_AUDIT_PHASE18.md).

## Evidencia visual

![Portada en escritorio](previews/ignition-escritorio.png)

[Móvil](previews/ignition-movil.png) · [Footer con logo](previews/ignition-footer.png) · [Buscador](previews/ignition-buscador.png) · [Escenario financiero de prueba](previews/ignition-planificador.png).

Capturas de desarrollo local sin contenido publicado configurado. El planificador muestra un supuesto de prueba, no una oferta. Portada conceptual. No se presentan estas capturas como una web en producción.

## Costos, dependencias y riesgos

Sin paquetes, hosting, proveedores de pago o modelos IA añadidos a la aplicación. Dos operaciones creativas de imagen en esta sesión; precio no expuesto por el entorno, sin estimación inventada. Hero WebP de 97704 bytes (variante pequeña 37824); logo servido de 94126 bytes. PNG de entrega de 784653 bytes no se descarga para pintar header/footer. Sin scripts de terceros nuevos.

Pendientes: despliegue/BD real, configuración autorizada de Lovable y solución de lint heredado; medición de Core Web Vitals de campo y pruebas con lectores de pantalla/usuarios. La edición de marca no sustituye un original vectorial; conviene reemplazarla por versión transparente oficial si el propietario dispone de ella. Mantener revelación de arte conceptual y permisos de fotos del CMS. Los bloqueos de seguridad/lanzamiento existentes siguen vigentes; pasar pruebas de diseño no declara lanzamiento listo.

Rollback: revertir el commit de esta revisión mediante un nuevo commit en la rama de revisión, conservando historial de Lovable, o preparar candidato desde e61ad9a. No restaurar ni borrar tablas: no hay cambios de BD. No force-push ni modificar main. Producción requiere autorización explícita separada.
