# Rediseño de descubrimiento · referencia Carwow

Fecha: 2026-11-07, America/Bogota. El propietario solicitó cambiar la dirección visual tomando `https://www.carwow.co.uk/` como referencia. Se inspeccionaron README, AGENTS, docs, UI, historial y estado Git antes de editar; árbol inicial limpio en `1fa2dd9`, rama `release/phase18-review-20261105`. Referencias remotas iniciales: revisión `1fa2dd9`, main `9a88577`. No se iniciaron fases de backend, importaciones, cuentas ni despliegues.

## Referencia y límites de acceso

Se leyeron las habilidades cloud-environment-runtime y cloud-desktop y se consultó el estado del entorno. Entorno `ccarenv_b64_Y2NhcmVudl8yNzFkMDNkMjFiMDg4MTkxYTI3ZGQzZGJlYzA5OTQzNA`, conectado, observaciones actuales, capacidades `[]`; no se ofrecieron herramientas `cua_repl.js`/control de Chrome compartido. El estado no acredita escritorio habilitado; no se afirma haber abierto la referencia en él.

Se inspeccionó `/etc/codex/network-policy.json`: red restringida, sin Carwow en la lista inicial, VPN no configurada. El intento HTTP ordinario no alcanzó el proxy dentro del sandbox. El mismo destino con ejecución aprobada fuera del sandbox devolvió 403; la comprobación de cabeceras confirmó `CONNECT tunnel failed, response 403`. No se omitió el proxy ni se deshabilitó TLS. No se usaron mirrors para eludir el bloqueo. No se copió HTML, fotografías, marca o tipografía propietaria de Carwow. La adaptación interpreta la referencia visual compartida por el propietario; **no se ha contrastado con la portada actual de Carwow**.

Para completar esa comparación se requiere habilitar `www.carwow.co.uk` y `carwow.co.uk` en la red del entorno y después comprobar redirecciones/CDN que realmente solicite la página. La herramienta de solicitud de cambios de entorno no está disponible en esta sesión; no se sustituyó una configuración existente ni se consideró aprobada una modificación de red. Esta limitación se comunicó mientras se continuó el trabajo independiente.

## Diseño implementado

- Cabecera blanca, logo oficial sin redibujar, navegación de herramientas en escritorio y las ocho áreas en su navegación principal. Se mantienen menú móvil/Escape/foco, búsqueda y tema persistido.
- Hero turquesa, títulos sans serif fuertes y acciones reales a `/vehiculos` y `/comparador`. Ilustración SVG original y marcada como conceptual, sin marca/modelo, precio, disponibilidad o especificaciones de un vehículo real.
- Al seleccionar una publicación desde CMS, se muestran su titular, autor, fecha, lectura, aviso de patrocinio si corresponde y portada licenciada. La ilustración conceptual no se usa como fotografía del artículo. Imagen prioritaria y `sizes` adaptado a dos columnas/escritorio y una/móvil.
- Cuatro tarjetas redondeadas a revista, catálogo, comparador y calculadoras; descripciones que corresponden a funciones implementadas. No se promete compraventa, concesionarios, ofertas ni tasación.
- Búsqueda de áreas intacta; bloque publicitario reservado bajo la búsqueda, con las mismas dimensiones/consentimientos y proveedor desactivado según controles existentes.
- Tarjetas editoriales y fichas de áreas redondeadas, CTA de Zona IA y pie oscuro. Los módulos sin publicaciones usan una cuadrícula compacta y sus mensajes reales; el orden/visibilidad/títulos y selección siguen controlados por el CMS.
- Titulares y lectura de las ocho plantillas armonizados. Se mantienen fuentes, licencias, patrocinios, favoritos, tablas comparativas, revisión, SEO y servicios existentes. Descripción de Zona interactiva actualizada para reflejar herramientas ya implementadas.
- Color rojo del logo/identidad conservado, turquesa como acento de esta nueva dirección. Fuentes de sistema; ninguna dependencia o recurso externo nuevo. Dos temas y reducción de movimiento respetados.

## Archivos modificados

- `src/components/site/discovery.css` y `vehicle-illustration.tsx`: nuevos estilos y arte original.
- `src/components/site/editorial-premium.css`: retirado de la versión actual, conservado en el historial; evita superponer dos diseños contradictorios.
- `site-shell.tsx`, `editorial-home.tsx`, `magazine-modules.tsx`: navegación, portada, accesos, módulos vacíos y lead publicado, sin cambiar la autorización ni las consultas.
- `src/styles.css`, `src/features/navigation/areas.ts`: tokens y copia de UI.
- `src/test/magazine-templates.test.tsx`, `scripts/check-contrast.mjs`, `scripts/check-navigation.mjs`: regresión de imagen real/ilustración y contraste de portada.
- `docs/DESIGN_SYSTEM.md`, `docs/DECISIONS.md`, `docs/AUDIT_LOG.md`, este informe y `docs/previews/carwow-referencia-*.png`.

## Validación y aceptación

Comandos ejecutados (rutas de herramientas del workspace, no secretos):

```sh
curl -L --max-time 20 --fail https://www.carwow.co.uk/
git ls-remote --heads origin main release/phase18-review-20261105
npm test
node_modules/.bin/tsc --noEmit
npm run build
npm run lint
node_modules/.bin/eslint src/components/site/editorial-home.tsx src/components/site/magazine-modules.tsx src/components/site/site-shell.tsx src/components/site/vehicle-illustration.tsx src/features/navigation/areas.ts src/test/magazine-templates.test.tsx
PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/playwright-core AXE_PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/@axe-core/playwright CHROMIUM_PATH=/usr/bin/chromium SCREENSHOT_DIR=/workspace/artifacts/zona-de-autos/carwow-reference TEST_BASE_URL=http://127.0.0.1:5173 node scripts/check-navigation.mjs
PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/playwright-core CHROMIUM_PATH=/usr/bin/chromium node scripts/check-contrast.mjs
PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/playwright-core AXE_PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/@axe-core/playwright CHROMIUM_PATH=/usr/bin/chromium SCREENSHOT_DIR=/workspace/artifacts/zona-de-autos/carwow-reference/templates node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-magazine.mjs
PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/playwright-core AXE_PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/@axe-core/playwright CHROMIUM_PATH=/usr/bin/chromium SCREENSHOT_DIR=/workspace/artifacts/zona-de-autos/carwow-reference/built node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-built.mjs
```

Se arrancó la vista local con `APP_ENV=development npm run dev -- --host 127.0.0.1 --port 5173`. PostgreSQL local se reanudó con `node scripts/cms-local-db.mjs`, recuperando únicamente metadata de un proceso zombie confirmado y preservando el volumen. El archivo privado de variables no se imprime ni incorpora al repositorio. Las pruebas de CMS/artefacto utilizan esquemas aleatorios dentro de `_test` y los eliminan al terminar; no añaden contenido a la base de desarrollo ni a una base remota.

| Criterio                         | Evidencia                                                                                                                                                                                                                  |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Funciones existentes conservadas | 146 pruebas unitarias, 18 archivos; añade regresión de lead publicado con imagen/licencia, autor y enlace reales sin ilustración conceptual.                                                                               |
| Tipos y artefacto                | TypeScript y build correctos. Se corrigió el acceso potencialmente indefinido al módulo hero en la nueva fixture antes de cerrar TypeScript.                                                                               |
| Móvil/escritorio y navegación    | Chromium 320/360/390/768/1440 px, ambos temas, ocho destinos, menú/Escape/foco, búsqueda, persistencia, rutas 200/404, sin overflow ni errores JS.                                                                         |
| Accesibilidad                    | Axe WCAG A/AA sin infracciones detectadas en portada y ocho plantillas probadas; contraste de portada 10,98:1, mínimo 6,42:1 entre los pares de tokens evaluados. No es certificación ni ensayo con lector de pantalla.    |
| CMS y plantillas                 | Curación de portada desde CMS, ocho formatos, borrador no público, revisión publicada, cambios de slug 301 y retirada al archivar comprobados en navegador local. Catálogo y enlaces vehículo-noticia también verificados. |
| Entrega compilada                | CSS/JS con hashes e hidratación reales; SSR de artículo PostgreSQL, autenticación/autorización CMS, robots cerrado, 404 y axe móvil/escritorio en adaptador Node local del worker. No es despliegue.                       |
| Formato                          | Archivos propios y Prettier correctos. Lint global conserva 170 errores de formato y seis advertencias de archivos generados/previos de Lovable, ya documentados antes del rediseño; no se presentan como resueltos.       |
| Fuentes y contenido              | Sin noticias, precios, ofertas, fotos de terceros o métricas comerciales ficticias. Ilustración propia identificada; fotos reales dependen del CMS autorizado.                                                             |

La comprobación adicional a 320 px detectó un documento de 321 px por el ancho fijo del logo junto a los controles. Se hizo fluido ese ancho, se ajustó el respaldo textual y se incorporó 320 px al test permanente de navegación. También se apilan los encabezados de módulos vacíos en móvil para mantener legibilidad.

Se inspeccionaron capturas de escritorio/móvil reales, verificando HTTP 200 y controles hidratados antes de guardarlas. Se ajustó la mezcla de color a Oklab para obtener acentos turquesa/melocotón sin el giro de tono que introducía mezclar en Oklch con blanco.

## Capturas

![Portada en escritorio](previews/carwow-referencia-escritorio.png)

[Ver portada móvil](previews/carwow-referencia-movil.png). El logo usa su respaldo textual en este entorno al no cargar su origen externo; el código mantiene la URL y proporción del original.

## Riesgos, costos, límites y rollback

Costos adicionales de infraestructura/modelos/licencias: cero en esta entrega; no se contrataron servicios ni se consumió generación IA. SVG y estilos propios, sin fuentes web nuevas. No hay cambios de BD, framework, hosting, credenciales, proveedor IA, publicación automática ni recogida adicional de datos personales. La BD ZIP de la entrega anterior permanece intacta.

Pendientes: acceso a la referencia completa, revisión en el staging real de Lovable, fotografía autorizada real, disponibilidad del logo externo, pruebas manuales con lectores de pantalla y métricas CWV de tráfico real. Los avisos de seguridad y errores de formato previos siguen fuera de este alcance; no se presume aprobación de producción. No se afirma fidelidad píxel a píxel a una página que el entorno bloquea.

Entrega únicamente a la rama de revisión ya autorizada; no se modifica `main` ni se ejecuta despliegue. Rollback visual: restaurar los archivos UI de esta entrega desde `1fa2dd9` (incluye `editorial-premium.css`) conservando los servicios, las migraciones y los datos. No requiere borrar tablas ni revertir el esquema.
