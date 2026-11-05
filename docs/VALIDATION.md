# Entrega y validación · fases 0, 1 y 2

Fecha: 2026-11-02. Base Git: `edadc2623e7379a2267b36f81486981b5bf15d6f`.
No se hicieron commits, push, publicación, cambios DNS ni migraciones. Build de producción significa compilación local, no despliegue.

## Archivos modificados

- `.gitignore`: excluye archivos locales de entorno y conserva el ejemplo seguro.
- `src/routes/index.tsx`: portada editorial; conserva registro de ruta y metadatos.
- `src/routes/__root.tsx`: idioma español y metadatos de marca; conserva Outlet, providers y manejo de errores.
- `src/styles.css`: tokens blanco/negro/rojo, ambos temas, diseño responsive y foco.

## Archivos nuevos

- Documentación de auditoría: ARCHITECTURE, IMPLEMENTATION_PLAN, EDITORIAL_WORKFLOW, DATABASE_SCHEMA, DECISIONS, RISK_MATRIX y AUDIT_LOG.
- `docs/INFRASTRUCTURE.md`, `docs/DESIGN_SYSTEM.md`, este registro: convenciones, operaciones, rollback y evidencia.
- `.env.example`, `config/development.env.example`, `config/staging.env.example`: ejemplos sin valores sensibles.
- `.github/workflows/ci.yml`: instalación congelada, tests, tipos, build, lint y navegador; no deploy.
- `src/infrastructure/environment.server.ts`, `contracts.ts`, `logger.ts`: validación, puertos y logs con campos permitidos.
- `database/migrations/0001_infrastructure.sql`, `scripts/migrate.mjs`: migración aditiva de cola y runner transaccional con checksum y bloqueo; sin ejecución contra BD.
- `src/features/navigation/areas.ts`: catálogo de ocho áreas y búsqueda local.
- `src/components/site/site-shell.tsx`, `editorial-home.tsx`: header, menú móvil, tema, búsqueda, áreas y footer.
- `src/test/site-navigation.test.tsx`, `tests/infrastructure.test.mts`, `tests/navigation.test.mts`: pruebas de componentes y contratos.
- `scripts/check-navigation.mjs`, `scripts/check-contrast.mjs`: pruebas reales de navegador y contraste.

No se alteraron package.json, bun.lock, bunfig.toml ni el test de rutas original. Los directorios generados node_modules, .output, .wrangler y .tanstack son locales e ignorados.

## Comandos y resultados

1. Inspección con `rg --files`, lectura de AGENTS, docs, configuración, rutas, servidor y estado Git: completada antes de modificar código de cada fase.
2. Diagnóstico inicial: Git/npm/curl no conectaban al proxy dentro del sandbox. Una comprobación HTTPS autorizada fuera del sandbox obtuvo 200. No se cambió red ni se desactivó TLS. No hay evidencia de credenciales inválidas.
3. `npm install --prefix /workspace/.onboarding-tools --no-package-lock --no-audit --no-fund bun@1.3.14`: correcto. Instalación adicional de `@axe-core/playwright@4.11.0` fuera del checkout: correcta.
4. `/workspace/.onboarding-tools/node_modules/.bin/bun install --frozen-lockfile`: 520 paquetes instalados; lockfile intacto.
5. `node tests/infrastructure.test.mts`: 3 casos pasaron (entorno, logs, bloqueo de migraciones productivas). `node tests/navigation.test.mts`: 2 casos pasaron (ocho IDs únicos y búsqueda).
6. `npm run test`: 2 archivos, 5 casos pasaron, incluyendo el test original de rutas y 4 casos de componentes. No casos omitidos.
7. `./node_modules/.bin/tsc --noEmit`: correcto.
8. `npm run build`: cliente, SSR y preset cloudflare-module compilaron. Advertencias de plugin tsconfigPaths redundante y opción inlineDynamicImports ignorada; no se duplicaron ni sustituyeron plugins.
9. `npm run lint`: sin errores, 6 advertencias preexistentes de Fast Refresh en componentes UI que no se modificaron.
10. Prettier aplicado únicamente a los archivos de esta entrega y documentación. El primer intento incluyó ejemplos de entorno sin parser; se conservaron como texto y el formato se repitió sobre formatos compatibles.
11. `node scripts/migrate.mjs --check` y `node --check scripts/migrate.mjs`: correctos. No validan SQL contra PostgreSQL. psql/BD no configurados; no se ejecutó la migración ni se ensayó restauración.
12. `npm run dev -- --host 0.0.0.0 --port 5173`: servidor local iniciado. Requests reales: `/` 200 y ruta inexistente 404. No enlace público creado.
13. `scripts/check-navigation.mjs` con Playwright 1.57.0 y Chromium del entorno: navegación, búsqueda con/sin resultados, ocho anclas, Escape/foco, persistencia del tema y ausencia de desbordamiento en 360/390/768/1440 px. No errores JS de página. El primer ensayo detectó clic anterior a hidratación; controles de tema/menú deshabilitados hasta estar listos. Se corrigió y se repitió.
14. Axe 4.11: ocho análisis (cuatro anchos × dos temas), cero infracciones detectadas con tags wcag2a/wcag2aa/wcag21aa. El primer intento requirió crear un contexto de navegador explícito; corregido y repetido. La revisión automatizada no certifica accesibilidad completa.
15. `scripts/check-contrast.mjs`: 10 combinaciones de tokens pasan WCAG AA para texto normal. Claro: texto 18,88:1, secundario 7,46:1, secundario sobre panel 6,84:1, rojo y botón 6,42:1. Oscuro: texto 17,32:1, secundario 10,14:1, secundario sobre panel 8,85:1, rojo y botón 6,54:1.
16. Capturas en `/workspace/artifacts/zona-de-autos/`, fuera del checkout. Inspección visual de escritorio claro y móvil oscuro; símbolos sin glifos se sustituyeron por SVG y se repitió navegador.
17. `git diff --check` y revisión final del estado: sin errores de whitespace; cambios limitados a esta entrega.

Para repetir navegador se necesita Vite iniciado y estas variables locales (no secretas):

```sh
export PLAYWRIGHT_MODULE=/opt/codex/cua_node/lib/node_modules/playwright
export AXE_PLAYWRIGHT_MODULE=/workspace/.onboarding-tools/node_modules/@axe-core/playwright
export CHROMIUM_PATH=/usr/bin/chromium
node scripts/check-navigation.mjs
node scripts/check-contrast.mjs
```

En este entorno, conexiones y Chromium requirieron ejecución aprobada fuera del sandbox. CI instala su propio navegador; el workflow está guardado pero no se ha ejecutado en GitHub.

## Configuración cloud

Se guardaron `install_script` y `start_skill` mediante la habilidad `cloud-environment-onboarding:setup` para instalación y arranque local. El resultado confirmó guardado del borrador; no aplica ni publica automáticamente el entorno. Revisar y guardar en ajustes del entorno y publicar el entorno cloud cuando se desee activar su snapshot; esto es distinto de desplegar la web en producción.

## Pendientes y límites

- Importar el archivo original del logotipo suministrado visualmente en el chat; no está montado como archivo descargable. La marca textual es provisional.
- Seleccionar y configurar PostgreSQL/CMS, bucket y workers reales, secretos seguros y un staging gestionado aislado. Interfaces, ejemplos y migración no equivalen a servicios operativos.
- Ensayar migración, idempotencia, respaldo y restauración con PostgreSQL aislado. No se declara completada la infraestructura gestionada.
- Ejecutar CI remoto y configurar protección de rama. No se realizó escaneo de dependencias ni auditoría manual completa con lector de pantalla.
- No hay artículos, catálogo, herramientas interactivas, autenticación ni integraciones IA simuladas.

## Integración posterior del logotipo oficial

El usuario suministró la URL directa del JPG original. Se sustituyó la marca textual en `src/components/site/site-shell.tsx` por la imagen remota compartida entre header y footer; `src/styles.css` conserva fondo, colores, proporción y tamaño adaptable. Existe respaldo textual si el recurso falla. `docs/DESIGN_SYSTEM.md` refleja el estado actualizado. El pendiente anterior de obtener una URL está resuelto; guardar una copia local queda pendiente porque el proxy devuelve 403 al establecer el túnel, antes de llegar al origen. No se verificó visualmente el archivo remoto en el navegador del entorno. No se sorteó la política de red.

Validación del cambio: Vitest, 5 casos correctos; TypeScript sin errores; build local correcto; git diff --check sin errores. Sin publicación, push ni migraciones.

## Fase 3 · CMS y permisos

El estado anterior de ausencia de CMS ya no corresponde al checkout actual. La implementación y evidencia actuales están en [CMS_PHASE3.md](CMS_PHASE3.md). PostgreSQL local, sesiones y permisos reales, revisiones inmutables, editor/previsualización, cinco roles y seis estados implementados. Se probaron crear/editar/releer tras recarga, aprobación independiente, publicación denegada al redactor y publicación correcta por editor, además de historial. No se configuró staging ni almacenamiento de binarios; no hubo publicación de producción.

Se aplicaron únicamente migraciones aditivas en la BD local de desarrollo, con repetición idempotente. Los esquemas temporales de pruebas se crean/eliminan exclusivamente dentro de la base aislada terminada en _test. Los cambios de package.json y bun.lock corresponden a pg y sus tipos, autorizados por esta fase; ya no aplica la afirmación histórica de que esos archivos permanecen intactos.

## Fase 4 · portada y plantillas

La conexión pública prevista en Fase 3 ya está implementada localmente. Ver [MAGAZINE_PHASE4.md](MAGAZINE_PHASE4.md): portada administrable desde CMS, ocho plantillas, videos registrados, categorías paginadas, revisiones públicas aisladas de borradores, 301 y archivo. Validación con PostgreSQL y navegador reales, sin publicar o sembrar noticias ficticias en desarrollo/producción. Las capturas con fixtures pertenecen exclusivamente a pruebas temporales.

## Fase 5 · estado actual

[RSS_PHASE5.md](RSS_PHASE5.md) contiene inventario, comandos y evidencia: 27 Vitest, 13 RSS, 14 CMS, 11 revista, 3 infraestructura y 2 navegación correctos; tipos/build correctos y lint sin errores (seis warnings anteriores). Panel RSS validado a 390/1440 px con axe sin infracciones detectadas. Migración 0005 aplicada dos veces solo en desarrollo; 0 feeds, entradas, artículos y usuarios. Worker vacío sin consultas. Fixtures HTTPS y esquemas _test aislados y eliminados. No hubo cambios productivos ni activación de fuentes externas; falta autorización de publishers, DNS/salida y scheduler gestionado.

## Fase 6 · validación actual

[Informe completo](NORMALIZATION_PHASE6.md): 35 unitarios, 14 RSS, 14 CMS, 11 revista, 3 infraestructura y 2 navegación correctos. Tipos/build correctos; lint sin errores, seis warnings anteriores. Navegador con procedencia abierta a 390/1440 px sin overflow ni infracciones axe detectadas. Migración aditiva 0006 aplicada/repetida solo en desarrollo; seis migraciones y cero fuentes/entradas/artículos/usuarios. No hay fuentes externas o extracción ampliada operativas; no se desplegó.

## Fase 7 · validación actual

[EVENTS_PHASE7.md](EVENTS_PHASE7.md): 43 unitarios, 8 resultados de integración de acontecimientos, 14 RSS, 14 CMS, 11 revista, 3 infraestructura y 2 navegación correctos. Tipos/build correctos, lint sin errores (seis warnings previos). Panel multifuente, separación protegida, descarte, política e historial probados en navegador a 390/1440 px con axe sin infracciones detectadas. 0007 aplicada y repetida solo localmente; siete migraciones, una política y cero fuentes, artículos, acontecimientos o puntuaciones de fixture en desarrollo. Sin producción ni integraciones IA externas.

## Fase 8 · validación actual

[FACTUAL_PHASE8.md](FACTUAL_PHASE8.md): 52 unitarios, nueve resultados de integración factual, ocho acontecimientos, 14 RSS, 14 CMS, 11 revista, tres infraestructura y dos navegación correctos. Tipos/build correctos y lint sin errores (seis warnings anteriores). Panel factual con permiso manual, afirmación verificada, conflicto/abstención, rechazo motivado y sensibilidad probados a 390/1440 px con axe sin infracciones detectadas. 0008 aplicada/repetida solo en desarrollo: ocho migraciones y cero fuentes/fichas/afirmaciones/artículos/usuarios. Sin producción, verificación externa o generación IA simulada.

## Fase 9 · validación actual

[GLOSSARY_PHASE9.md](GLOSSARY_PHASE9.md): 63 unitarios, nueve resultados del glosario, nueve factuales, ocho acontecimientos, 14 RSS, 14 CMS, 11 revista, tres infraestructura y dos navegación correctos. Tipos/build correctos; lint sin errores, seis warnings anteriores. Navegador: búsqueda, dos versiones/aprobación, texto intacto/citas/unidades, importación pendiente, historial y guía, a 390/1440 px con axe sin infracciones detectadas. 0009 aplicada/repetida solo localmente: una guía original, cero términos/importaciones/artículos/usuarios. Plantilla de diez categorías validada sin importarse. Sin cambios de producción.

## Fase 11 · validación actual

[QUALITY_PHASE11.md](QUALITY_PHASE11.md): 71 unitarios, nueve resultados de calidad, 14 CMS, 11 revista, nueve factuales, nueve glosario, ocho acontecimientos, 14 RSS, tres infraestructura y dos navegación correctos. Tipos/build correctos; lint sin errores (seis warnings anteriores). Navegador QA/CMS y ocho plantillas probados con revisión humana real de fixtures, 390/1440 px y axe sin infracciones detectadas. Migración 0010 aplicada/repetida solo localmente; diez migraciones y cero artículos/informes/aprobaciones/solicitudes de prueba en desarrollo. Sin producción, generación o antiplagio externos simulados.

## Fase 12 · aceptación local

[Informe detallado y archivos](OPERATIONS_PHASE12.md). Pausar/reanudar sin pérdida verificado con CMS y RSS real sobre TLS de fixture; registro único de revisión y techo de 40 comprobados bajo publicación manual/programada concurrente. Métricas DB y recibos IA solo de pruebas aisladas, sin consumo/proveedor real. QA conserva revisión humana y bloqueo de fallos. Unitarias 75, integración operaciones 13 y regresiones previas correctas; navegador operación/RSS/eventos/fichas/glosario correcto móvil/escritorio con axe. Tipos/build/lint correctos (6 advertencias lint preexistentes). Migración local aditiva repetida y ciclo vacío completed, sin publicaciones. Sin producción ni cron externo instalado.

## Fase 14 · validación del catálogo

[Informe y archivos](VEHICLES_PHASE14.md). 81 unitarias/componentes y 11 casos PostgreSQL de vehículos correctos, con regresiones CMS/portada/RSS/eventos/fichas/glosario/QA/operación. Validan tipado, evidencia, jerarquía, revisión independiente, snapshots/historial, null/0/false, precios/periodos, renovación/revocación y vínculos noticia↔ficha desde revisión publicada. Navegador local de fichas/CMS a 390/1440 px con axe y galería sintética de test; no equivale a proveedor real ni certificación completa. Tipos, lint (6 advertencias previas) y build locales; migración 0012 solo desarrollo/pruebas y repetida sin semillas. No producción. Prompt 13 pendiente.

## Fase 13 · aceptación local

La fase 13 antes pendiente se retomó tras Fase 14. [Informe completo](SEO_PHASE13.md). Unitarias/componentes 105 e integración SEO 15 correctas; regresiones previas de CMS/portada/RSS/eventos/fichas/glosario/QA/operación/vehículos correctas. Robots/head/sitemap de preview cerrados; política positiva probada internamente con origen de test y BD aislada. Browser SEO valida canonical/JSON-LD/OG, edición/revisión, imágenes, URLs y accesibilidad, con métricas locales LCP/CLS/interacción y ningún INP de campo fabricado. Tipos/lint/build locales; seis advertencias lint previas. Migración 0013 solo local/pruebas y repetida; sin producción. [Activación segura y límites](SEO_PHASE13.md).

## Fase 15 · aceptación local

[Informe y archivos](TOOLS_PHASE15.md). 124 unitarias/componentes; integración herramientas 12, SEO 15 y vehículos 11 correctas; regresiones CMS/revista/operación/infraestructura/navegación: 43 resultados correctos. Navegador con PostgreSQL/fixtures publicados reales: búsquedas/exclusión privada, 2–3 versiones, cero/null/condiciones, URL/recarga, financiamiento/TCO, errores y revocación; 390/1440 sin overflow ni infracciones axe detectadas. Tipos/build correctos, lint sin errores y seis advertencias preexistentes. Migración 0014 aplicada y repetida solo localmente; ninguna publicación productiva o dato sintético en desarrollo.

Regresión adicional fase 15: navegación a 360/390/768/1440 px y contraste de tokens claro/oscuro correctos (mínimo 6,42:1). Desplazamiento de comparación por teclado comprobado. Repetición final: 38 + 43 resultados de integración correctos; build, tipos y git diff --check correctos.

## Fase 16 · validación local

[Informe completo](COMMUNITY_PHASE16.md). 130 unitarias/componentes correctas. 38 resultados PostgreSQL comunidad/revista/herramientas y 67 de CMS/QA/catálogo/SEO/operación/infraestructura/navegación: todos correctos. Verificados citas y abstención, revisiones públicas, revocación, permiso/CSRF, límite persistente, voto concurrente único, definición inmutable, borrado de sesión/votos y newsletter no configurado. Navegador de revista/catálogo: ocho plantillas, metodología en fixture, galerías licenciadas y vínculos reales a 390/1440 con axe. Evidencia final de Comunidad/consentimiento y comandos en el informe. Sin producción.

Cierre fase 16: navegador de Comunidad/asesor/admin/encuestas/favoritos/multimedia correcto a 390/1440, sin overflow ni infracciones axe detectadas; cero cargas de video antes de permiso, retirada/borrado y recarga comprobados. 105 resultados de integración en total, 130 unitarias/componentes; tipos/build y lint sin errores (seis advertencias anteriores). Navegación a 360/390/768/1440 y contraste claro/oscuro correctos. 15 migraciones locales, cero contenido/sesiones/encuestas/votos/contadores de prueba en desarrollo. Newsletter bloqueado sin correos almacenados, asesor extractivo sin modelo externo, limpieza gestionada pendiente. Sin producción.

## Fase 17 · validación local

[Informe completo](MONETIZATION_PHASE17.md). 138 pruebas unitarias/componentes; 119 resultados de integración seleccionada correctos: monetización 14 y regresiones CMS/revista/QA/SEO/Comunidad/herramientas/catálogo/operación/infraestructura/navegación. Navegador monetización con campañas/eventos/contactos reales de fixture `_test`: reserva sin cambio geométrico y CLS de reemplazo 0 en 390/1440, declaraciones visibles, opt-in/GPC/retirada, panel real y registro/borrado comercial, sin solicitudes de telemetría previas ni comercios externos. Axe sin infracciones detectadas. Regresión navegador Comunidad correcta. Tipos/build correctos y lint sin errores, seis advertencias previas. 0016 local repetida, 16 migraciones y cero eventos/contactos/campañas/sesiones de fixture en desarrollo. Producción intacta; formulario comercial deshabilitado por defecto, cron de limpieza pendiente.

Cierre fase 17: navegación 360/390/768/1440 y contraste claro/oscuro correctos (mínimo 6,42:1); capturas móviles de anuncios y controles de privacidad revisadas visualmente. Renovar analítica requiere una nueva aceptación explícita, no ocurre al leer páginas. Limpieza local vacía comprobada y operación de cron pendiente. No hay proveedor comercial/de pagos/analítica externo ni envío de contactos fuera del medio.

## Fase 18 · validación integral y NO-GO

[Informe vigente](RELEASE_AUDIT_PHASE18.md): 144 unitarias/componentes, 159 resultados de integración sin skips, todos los harness existentes y nuevo smoke del artefacto compilado local; accesibilidad/SEO/rendimiento de laboratorio, permisos/RSS/deduplicación/trazabilidad/publicación y abstención IA. Restore lógico real de 73 tablas/secuencias, cola/pausa/publicación única y rollback del mismo artefacto/configuración. F18-01 cerrado, crítico de dependencias parcheado; Zod alto/minimatch moderado abiertos. Sin pruebas reales de generación IA/PITR/hosting o aprobación productiva. Candidato local; producción no autorizada. [Checklist](LAUNCH_CHECKLIST.md).
