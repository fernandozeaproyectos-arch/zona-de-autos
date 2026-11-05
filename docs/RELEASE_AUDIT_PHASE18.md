# Auditoría de fase 18 · pruebas y preparación de lanzamiento

Fecha: 2026-11-05, America/Bogota. Alcance autorizado: validar y preparar lanzamiento, sin desplegar, activar servicios/pagos/IA/publicidad/recogida productiva de PII ni modificar datos productivos. Última entrega local: fase 17; no se presume aprobación previa de producción. Se inspeccionaron README, AGENTS, docs, historial y estado Git antes de editar.

## Informe inicial y correcciones acotadas

| ID     | Hallazgo comprobado y causa raíz                                                                                                                                                                                       | Severidad / acción permitida                                                                                                                                                |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F18-01 | `describeError()` incluye mensaje/causas arbitrarios en logs; `reportLovableError()` reenvía Error original, contexto y pathname al preview. Canary sintético de URL de BD apareció en ambos caminos (sin imprimirlo). | Alta, bloquea datos privados: reducir diagnósticos a clase/estado/frames seguros y metadata permitida; preservar hooks/TTL y añadir regresión.                              |
| F18-02 | Todas las fases siguen como archivos locales modificados/no versionados sobre `edadc26`; no hay release anterior completa identificada en Git.                                                                         | Bloqueo de release: inventario/digest de candidato local y plan de artefactos; sin commit/push/rebase automático ni afirmar rollback de una release productiva inexistente. |
| F18-03 | Sin credenciales/hosting/staging, backup gestionado/PITR, destino de medios, fuentes externas autorizadas o proveedor de generación IA.                                                                                | Dependencias de lanzamiento: ensayar restauración local real y documentar cobertura; no simular generación, cron o integración externa operativa.                           |
| F18-04 | Auditoría remota de dependencias rechazada por revisión automática de permisos: envío de metadatos a registro no autorizado expresamente.                                                                              | Resuelto tras autorización expresa del usuario: se consultó registry.npmjs.org. No se eludió el rechazo; los avisos residuales se mantienen como bloqueo.                   |

Los hallazgos externos no autorizan migrar stack, abrir cuentas o contratar servicios. Solo se corrigen F18-01 y los parches compatibles de F18-05 en código/dependencias del producto dentro de esta fase; el resto es validación, herramientas de ensayo y documentación de los bloqueos.

## F18-05 · dependencias (consulta autorizada)

La autorización expresa del usuario permitió consultar registry.npmjs.org tras el rechazo inicial. Resultado inicial: shell-quote 1.10.0 con aviso crítico (GHSA-pqg4-j6r4-53mv), más avisos altos/moderados en transitivas, Vite/Vitest y Zod 3. Se prepara actualización compatible en copia temporal, fijando todos los paquetes directos probados salvo los parches Vite 8.1.6 y Vitest 4.1.12. No se migra Zod 3 a 4 ni se fuerza minimatch a otra versión mayor. Las alertas residuales deben documentarse y bloquear aceptación si no hay corrección o mitigación validada; no se declara ausencia de vulnerabilidades.

### Resultado F18-05 tras resolución compatible

La resolución temporal regenerada eliminó los avisos de shell-quote, launch-editor, seroval, nanoid, brace-expansion, js-yaml, source-map-js y @vitest/mocker/Vite. Persisten minimatch (moderada) y Zod 3 (alta); no se fuerza un salto mayor para ocultarlos. Se aplican manifest/lock compatibles y se repite toda la validación. No hay autorización de despliegue y la alerta alta residual continúa como bloqueo de lanzamiento.

### GitHub/Lovable confirmado

Rama local `work`, HEAD `edadc2623e7379a2267b36f81486981b5bf15d6f`; remoto `main` leído en `9a88577dc9c696352b147ab5eec75bfde13ac556`. GitHub contiene únicamente cambios de logo/favicon sobre la base anterior; no las fases locales. Se preservan el favicon PNG y metadata de asset remotos. La base PostgreSQL configurada es local y no se transfiere por GitHub. Preparar candidato revisable no autoriza push a main, sincronización de Lovable ni despliegue productivo.

## Evidencia y criterios de aceptación

| Área               | Verificado                                                                                                                                                                                                                  | No verificado / límite                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Unitarias y tipos  | 144 pruebas, 18 archivos, tipos correctos con Vitest 4.1.12                                                                                                                                                                 | No sustituyen pruebas de proveedor                                                            |
| Integración        | 159 resultados correctos sin skips: CMS, RSS, normalización, clustering, fichas factuales, glosario, QA, operación, catálogo, SEO, herramientas, comunidad, negocio e infraestructura                                       | PostgreSQL local aislado, no BD productiva                                                    |
| E2E / permisos     | Diez harness de navegador existentes completos y smoke nuevo del artefacto: login, revisión/publicación real de fixtures, denegaciones, historial, curation, 301/archivo, búsquedas/calculadoras, consentimientos y borrado | No cuentas o datos reales de lectores, no pentest exhaustivo                                  |
| RSS y trazabilidad | TLS de fixture, parsing/304/idempotencia, fuentes múltiples, split protegido, hechos/citas/conflicto/abstención y glosario auditado                                                                                         | Sin publishers externos o licencias operativas configuradas                                   |
| IA                 | Bloqueo honesto de regeneración sin proveedor, controles factuales/sensibles, presupuesto por contrato y asesor extractivo con citas                                                                                        | Generación externa/evaluación de modelo no ejecutable: no proveedor ni Prompt 10 implementado |
| Accesibilidad      | Axe WCAG A/AA en 390/1440 y navegación 360/390/768/1440, temas/teclado/overflow; sin infracciones detectadas                                                                                                                | No auditoría manual completa con lectores de pantalla                                         |
| SEO / rendimiento  | SSR/head/JSON-LD/canonical/sitemap/robots, imágenes responsivas, CLS de reemplazo publicitario 0; métricas locales en performance.json                                                                                      | INP de campo, CDN/WAF/caché/TLS y carga de hosting no probados                                |
| Seguridad          | F18-01 corregido con seis regresiones; scan fuente/canary build sin secretos inesperados; consulta CVE aprobada, aviso crítico eliminado; permisos/CSRF/SSRF/XML y retiro de PII probados                                   | Persisten Zod alto y minimatch moderado. No declarar release libre de vulnerabilidades        |
| Recuperación       | pg_dump/pg_restore real, 73 tablas y secuencias idénticas, historial/evidencia, pausa/cola/publicación única; conexión y artefacto recuperados                                                                              | No PITR/hosting/IAM/bucket real, no anterior release editorial productiva                     |
| GitHub/Lovable     | Causa de no sincronización identificada, remoto leído y favicon/asset preservados; entrega preparada localmente                                                                                                             | Sin push/merge remoto o BD alojada configurada                                                |

### Evaluación de las tres validaciones de lanzamiento

1. **Sin críticos abiertos:** el aviso crítico de dependencia detectado fue corregido y no queda crítico conocido en la última consulta. F18-01 cerrado. Aun así, la alerta alta residual y dependencias externas abiertas impiden aprobar seguridad/lanzamiento.
2. **Backups y rollback ensayados:** cumplido solo en alcance local detallado; producción y una release anterior real no están ensayadas. No se equiparan RTO/RPO locales a SLA.
3. **Autorización expresa:** no otorgada para producción, provisión de BD, push a rama conectada o activaciones. La aprobación recibida solo cubre consulta de dependencias.

**Resultado: NO-GO productivo; candidato de revisión local.** No se inicia otra etapa ni se publica. Para resolver la captura de Lovable primero hace falta autorización para entregar el código a la rama conectada; la BD alojada y los bloqueos de lanzamiento son acciones separadas.

## Comandos ejecutados y evidencias

Informes en `/workspace/artifacts/zona-de-autos/phase18`, fuera del checkout: `unit-final.log`, `integration-final.log`, logs de los harness, `dependency-audit-final.json`, `recovery.json`, `release-manifest.json` y capturas. Los datos de prueba, dumps binarios y bases temporales se eliminan o se mantienen fuera del código; el source bundle no contiene credenciales.

```sh
git status --short
git log -5 --oneline
git ls-remote origin refs/heads/main
git fetch origin main
npm test
npx --no-install tsc --noEmit
npm run lint
node --env-file=/ruta/segura/development.env --test --test-concurrency=2 tests/*.test.mts
bun audit --json
node scripts/check-release.mjs --build
node --env-file=/ruta/segura/development.env scripts/check-recovery.mjs --confirm=development
node --env-file=/ruta/segura/development.env scripts/check-built.mjs
```

Se ejecutaron además todos `scripts/check-{navigation,contrast,cms,quality,magazine,seo,tools,community,business,rss}.mjs`, con rutas de Playwright/axe/Chromium de herramientas y secretos privados del entorno de prueba. Tras parchear dependencias se repitieron integración completa, unitarias, tipos/lint/build y los harness. La consulta remota solo se repitió tras autorización expresa, sin eludir el rechazo inicial.

El cliente PG 18.6/libpq se descargó del repositorio público Debian y se extrajo fuera del repo, sin instalar servicio ni enviar datos del proyecto. El ensayo usa clientes nativos; el camino Docker de CI queda preparado para el servicio efímero del job pero no se ejecutó en GitHub.

## Archivos y decisiones de esta fase

Nuevos: `src/lib/safe-diagnostics.ts`, `src/test/error-privacy.test.ts`, `scripts/check-{recovery,built,release}.mjs`, este informe, RUNBOOK, BACKUP_RECOVERY, ENVIRONMENT_VARIABLES, MONITORING, LAUNCH_CHECKLIST. Existentes: `src/lib/{error-capture,lovable-error-reporting}.ts` por F18-01; `package.json` y `bun.lock` por F18-05; README y CI; root favicon PNG y asset metadata preservados desde main; documentos de arquitectura/decisiones/riesgos/validación y registro actualizados.

No hay migraciones nuevas ni cambios de publicación, fórmulas, roles, CMS o scoring. El paquete de entrega incluye también las fases previas que nunca se habían enviado, por lo que su diff frente a GitHub es mayor que el de esta fase. No se ha contratado servicio, activado proveedor ni enviado mensajes a terceros. Consulta de metadatos npm autorizada y descarga de herramientas públicas no son activación de analítica/pagos/IA del producto.

## Riesgos, costos y dependencias

- Zod 3 alto y minimatch moderado requieren corrección mayor o evaluación/mitigación con pruebas específicas; límites de cuerpos existentes reducen superficie pero no cierran automáticamente los avisos.
- Destino/runtime/DB/TLS/staging y contratos/permisos de fuentes, modelos o datos comerciales no existen por haber terminado tests.
- No hay cron gestionado, backups remotos, PITR/medio externo restaurado, registro independiente de bajas ni guardia externa. Una restauración antigua puede resucitar permisos/PII: mantener cerrada y reconciliar antes de abrir.
- No hay facturación externa de IA/pagos/email/ads nueva; costo de modelos invocados por la aplicación en estos ensayos cero. Infraestructura/workspace y futuros minutos CI según contrato/cuota no accesibles; no se afirma factura cero de infraestructura.
- Debe aprobarse presupuesto/proveedor antes de activar nuevas cuentas o servicios. No se consume crédito de Lovable para generar cambios.

Para límites, operación y recuperación: [runbook](RUNBOOK.md), [checklist](LAUNCH_CHECKLIST.md), [variables](ENVIRONMENT_VARIABLES.md), [backups](BACKUP_RECOVERY.md), [monitoreo](MONITORING.md).

## Entrega local preparada y sincronización pendiente

Se creó la rama local `release/phase18-review-20261105` y se versionaron las fases acumuladas. Se integró por merge, sin reescribir historia, el main remoto `9a88577` de logo/favicon. El SHA vigente se registra en `release-manifest.json` y `git log`; no se incrusta un SHA autorreferente en este documento. El árbol de trabajo se entrega limpio tras revisión.

No se ha hecho push: GitHub y el main que consulta Lovable no cambian por un commit local. La entrega puede subirse primero como rama de revisión, manteniendo main/producción intactos; para que Lovable la muestre hay que seleccionar esa rama si la configuración lo permite, o aprobar su posterior merge en la rama conectada. La conexión de PostgreSQL alojado continúa pendiente, sin copiar credenciales locales.

## Sincronización autorizada · 2026-11-05

El usuario autorizó expresamente subir la rama de revisión, manteniendo main/producción intactos. Se ejecutó `git push --set-upstream origin HEAD:refs/heads/release/phase18-review-20261105` y se verificó mediante ls-remote: candidato inicial `c572afe`, main sin cambios `9a88577`. La rama ya existe en GitHub; el texto anterior de entrega exclusivamente local describe el estado previo a esta autorización.

Para previsualizar en Lovable debe seleccionarse `release/phase18-review-20261105` en Git → Branch, si su configuración permite cambiar de rama. No se ha fusionado en main, desplegado producción, configurado BD alojada ni activado proveedores. Las advertencias de lanzamiento y el NO-GO productivo permanecen vigentes.
