# Diseño 1 · Editorial Premium

Fecha: 2026-11-05, America/Bogota. El propietario eligió la primera propuesta: fondo claro, titulares elegantes, fotografía protagonista y rojo discreto. Se revisaron README, AGENTS, `/docs`, portada, shell, tarjetas, plantillas, estilos, CMS y pruebas antes de cambiar archivos. Skill aplicada: cloud-environment-runtime, con estado y política de red inspeccionados. La configuración observada no contiene credenciales remotas; no se presumió una BD o integración conectada.

## Vista previa

![Portada Editorial Premium en escritorio, sin publicaciones inventadas](previews/portada-escritorio.png)

[Ver vista móvil](previews/portada-movil.png). Las capturas muestran la portada sin contenido publicado; el logo utiliza su respaldo textual porque el origen remoto no cargó en este entorno.

## Resultado y alcance

- Cabecera negra con la URL original del logo oficial, firma de revista, navegación de ocho áreas, buscador, tema y menú móvil.
- Fondo blanco cálido, titulares Georgia/Times, textos Arial/Helvetica y reglas finas. Tipografías locales de sistema, sin servicios de fuentes ni solicitudes adicionales.
- Portada con artículo: foto panorámica con dimensiones reservadas y prioridad de carga, titular serif, resumen, autor, fecha real y minutos de lectura. Sin selección: presentación editorial, sin artículo/fotografía inventados.
- Accesos a revista, catálogo, comparador y calculadoras mediante las rutas implementadas. Conservada la búsqueda de áreas y el buscador general.
- Tarjetas abiertas sin marcos pesados, selección editorial diferenciada, módulos vacíos compactos, llamadas a Zona IA y ocho áreas conservadas. El orden/visibilidad/títulos y selección siguen viniendo del CMS.
- Titulares de artículo y lectura afinados en las ocho plantillas. Persisten fuentes, patrocinio, licencias, favoritos, comparaciones y controles editoriales.
- Modo oscuro y preferencia de usuario preservados. Movimiento suave de fotografías solo si no se solicita reducir movimiento.

Durante inspección visual se detectó un defecto del logo: mientras fallaba o esperaba su URL externa podía aparecer un icono roto y texto alternativo recortado. Causa: el `<img>` era visible antes de confirmar su carga. Se mantiene un respaldo textual hasta `onLoad`, y de nuevo ante error; no se modifica ni redibuja el logo oficial. Se añadió una regresión de carga pendiente → éxito → error y se ejecutó junto al resto de tests.

## Archivos

`src/components/site/editorial-premium.css` (nuevo), `site-shell.tsx`, `magazine-modules.tsx`, `editorial-home.tsx`, `src/styles.css`, `src/test/site-navigation.test.tsx`. Integración de arranque: `src/start.ts` y regresión en `scripts/check-built.mjs`. Documentación: `docs/DESIGN_SYSTEM.md`, este informe y `docs/AUDIT_LOG.md`. No se modificaron migraciones ni servicios de permisos/publicación/RSS. La entrega de BD de la solicitud anterior se conserva separada en `database/lovable-import/`.

## Validación

```sh
npm test
node_modules/.bin/tsc --noEmit
npm run lint
npm run build
PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/playwright-core AXE_PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/@axe-core/playwright CHROMIUM_PATH=/usr/bin/chromium SCREENSHOT_DIR=/workspace/artifacts/zona-de-autos/editorial-premium TEST_BASE_URL=http://127.0.0.1:5173 node scripts/check-navigation.mjs
PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/playwright-core AXE_PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/@axe-core/playwright CHROMIUM_PATH=/usr/bin/chromium node scripts/check-contrast.mjs
PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/playwright-core AXE_PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/@axe-core/playwright CHROMIUM_PATH=/usr/bin/chromium node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-built.mjs
PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/playwright-core AXE_PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/@axe-core/playwright CHROMIUM_PATH=/usr/bin/chromium SCREENSHOT_DIR=/workspace/artifacts/zona-de-autos/editorial-premium/templates node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-magazine.mjs
```

El archivo de entorno es privado y no forma parte de Git ni del ZIP. Se arrancó `npm run dev -- --host 127.0.0.1 --port 5173` solo en loopback, sin conexión CMS de producción. PostgreSQL local requirió recuperar metadata de proceso zombie confirmado y arrancar su volumen existente; no se borraron datos. El ensayo de revista crea únicamente un esquema temporal dentro de `_test` y lo elimina al terminar; las fixtures no entran en contenido real ni en el ZIP.

Resultados de UI antes de sincronizar los cambios externos: 145 pruebas unitarias en 18 archivos; TypeScript y compilación correctos; lint sin errores y seis advertencias Fast Refresh preexistentes en componentes UI. Tras conservar Lovable Cloud: las pruebas y el build se repiten sobre esa base; el lint global registra **170 errores de formato de Prettier en los archivos autogenerados entrantes**, además de las seis advertencias anteriores. Esos archivos se conservan sin refactorizarlos; el lint de los archivos propios de esta entrega pasa. El formato global queda como pendiente previo a aprobar CI/lanzamiento. Se verificaron 360/390/768/1440 px, búsqueda, ocho anclas, menú/Escape/foco, persistencia de temas, rutas 200/404 y ausencia de overflow/errores JS. Axe WCAG A/AA sin infracciones detectadas en la portada para ambos temas. Los ocho formatos se verificaron con Chromium en móvil/escritorio y claro/oscuro; también curación de portada desde CMS, aislamiento de borrador, snapshot publicado, redirección 301, archivo, catálogo y enlaces vehículo-noticias. No equivale a certificación de accesibilidad ni a pruebas con lectores de pantalla reales.

Contraste de tokens medido en Chromium: mínimo **6,21:1** en los pares probados. La inspección visual de escritorio/móvil confirma la composición y el uso de serif. Se capturan `portada-escritorio.png`, `portada-movil.png`, `home-{ancho}-{tema}.png` y plantillas bajo `/workspace/artifacts/zona-de-autos/editorial-premium/`. Las imágenes de las fixtures son solo comprobaciones de pruebas; no representan fotografía editorial publicada.

## Cambios remotos conservados y regresión de arranque

Antes de subir, `git ls-remote` mostró que la rama de revisión ya había avanzado de `67417b4` a `5d5baaf` (activación Lovable Cloud, merge de `f3bafdf`). Se hizo `git fetch origin release/phase18-review-20261105` y `git merge --ff-only FETCH_HEAD`, sin borrar ni reescribir cambios. Se instaló su lockfile con Bun `--frozen-lockfile`: las dependencias Supabase/Drizzle/postgres provienen de ese cambio remoto, no de una migración propuesta por este diseño. `main` remoto continuaba en `9a88577`.

Sobre esa base se reprodujo HTTP 500 en portada/plantillas cuando faltan `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`: el adjunto global de sesión llamaba a `supabase.auth.getSession()` antes de permitir que se ejecutase el contenido público, incluso durante SSR. Causa comprobada en el artefacto compilado por el error de variables ausentes, sin imprimir credenciales. Se condiciona el registro de **ese adjunto opcional** a la presencia del par URL/clave pública del proveedor, manteniendo intactos el middleware de autorización explícita de Supabase, los permisos/sesiones CMS y CSRF. No se crean credenciales ficticias ni se hace pública una función protegida. La regresión del artefacto exige portada HTTP 200 sin proveedor opcional y conserva la comprobación de API CMS HTTP 401 sin sesión.

El primer intento adicional de prueba compilada falló por no proporcionar la ruta de axe del workspace; se corrigió la invocación, no el producto. Los siguientes ensayos detectaron el HTTP 500 anterior; se corrigió su causa y se repitieron build y pruebas aisladas. **Resultado final: artefacto compilado aprobado, portada 200, API CMS sin sesión 401; ocho plantillas/CMS/catálogo aprobados nuevamente sobre la base Cloud conservada.** TypeScript exigió acceso con corchetes para las variables de entorno de firma indexada; corregido antes del build final. La presencia de código de integración generado no demuestra una base CMS remota importada ni credenciales disponibles para esta sesión.

## ZIP de base de datos

Se regeneró `ZonaDeAutos-BD.zip` con los 22 archivos de `database/lovable-import/`, validando CRC y SHA-256 del SQL contra el manifiesto. El enlace anterior era una ruta del workspace; se prepara enlace con formato de descarga y copia en `database/exports/` para entrega desde GitHub en la rama de revisión. No se afirma haber probado la descarga desde el navegador del propietario. No lleva credenciales ni contenido de pruebas. Un intento de colocar el archivo en `/mnt/data` falló por permisos del sistema de archivos; se usó `/workspace`, sin cambiar permisos del sistema.

## Límites, costos y rollback

El diseño no contrata servicios, fuentes, fotos o modelos; costo externo adicional cero. Se conservan las dependencias de Cloud añadidas por Lovable en el remoto. La foto protagonista requiere artículos con imágenes autorizadas reales en CMS. La disponibilidad de la URL del logo depende del host externo: el respaldo textual evita una rotura visual, pero no certifica ese origen. Las métricas CWV de tráfico real, capturas remotas de Lovable y pruebas con fotografías/medios reales quedan pendientes del staging conectado.

No se cambiaron hosting/framework/BD/autenticación ni se activaron publicidad, analítica, pagos, newsletter o publicaciones. Las reservas publicitarias existentes se mantienen; no se conectan anuncios. Las vulnerabilidades pendientes documentadas en fase 18 continúan fuera del alcance de este diseño; producción sigue sin aprobación. `main` y producción no se modifican. Para rollback visual, restaurar únicamente los archivos de UI de esta entrega desde el commit anterior compatible; no se requiere revertir ni borrar datos. Cualquier merge a la rama conectada o despliegue requiere el procedimiento de revisión correspondiente.
