# Arquitectura y estado real

Actualización 2026-11-03: el CMS privado está implementado en /admin con PostgreSQL, sesiones y roles del servidor. Consultar [CMS_PHASE3.md](CMS_PHASE3.md). La auditoría de Fase 0 que sigue es el estado inicial del proyecto, no una afirmación sobre la ausencia actual de CMS.

Fecha: 2026-11-02. Fase 0: auditoría documental, sin cambios de aplicación ni producción.
Base inspeccionada: `edadc2623e7379a2267b36f81486981b5bf15d6f`.

## Evidencia del repositorio

| Área                | Estado observado                                                                                | Evidencia / límite                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Aplicación          | React 19, TypeScript estricto, TanStack Start y Router, Vite 8                                  | `package.json`, `tsconfig.json`                                                           |
| Dependencias        | `bun.lock` y política de antigüedad mínima de 24 h                                              | `bunfig.toml`; Bun no instalado                                                           |
| UI                  | Tailwind 4, Radix, componentes reutilizables                                                    | `src/components/ui`, `src/styles.css`; presencia no garantiza uso ni validación           |
| Rutas               | Solo `/` como página de negocio                                                                 | `src/routes/index.tsx`, `src/routeTree.gen.ts`                                            |
| Inicio              | Página intencionalmente en blanco con título Zona de Autos                                      | `index.tsx`; no catálogo ni artículos                                                     |
| Shell               | QueryClient por router, Outlet, metadatos, errores y 404                                        | `__root.tsx`, `router.tsx`                                                                |
| Servidor            | SSR con normalización de errores y middleware CSRF para server functions                        | `server.ts`, `start.ts`; no endpoints de negocio observados                               |
| Base de datos       | No hay cliente, esquema, ORM ni migraciones                                                     | Inspección de archivos y dependencias; no demuestra ausencia de servicios externos        |
| Autenticación / CMS | No implementados en el checkout                                                                 | No sesiones, permisos ni panel editorial observados                                       |
| Integraciones       | Hooks opcionales de telemetría Lovable                                                          | `src/lib/lovable-error-reporting.ts`; no integración comercial ni IA operativa            |
| Hosting             | Proyecto vinculado a Lovable; comentario de configuración indica destino Cloudflare por defecto | README, AGENTS, `vite.config.ts`; cuenta, despliegue, DNS y runtime reales no verificados |
| CI/CD               | Sin `.github` ni pipeline propio observado                                                      | Los commits a rama conectada pueden sincronizar con Lovable según AGENTS                  |
| Tests               | Un test de matching de `/` con Vitest/jsdom                                                     | No renderiza, no ejecuta loaders ni prueba SSR, auth o APIs                               |
| SEO                 | Metadatos de inicio y robots permisivo                                                          | Shell conserva algunos metadatos genéricos e idioma `en`; revisar en otra fase            |

No existía `/docs` antes de esta auditoría. No se consultó producción ni se accedió a paneles, DNS o datos de clientes. No hay evidencia para afirmar que ZonaDeAutos.com está desplegado desde este commit.

## Flujo actual

Petición → servidor TanStack Start → middleware → router → shell React/QueryClient → índice vacío. Los errores tienen respuestas HTML y reporting opcional en el editor Lovable. Conservar estos mecanismos y `<Outlet />`. No duplicar los plugins incluidos por `@lovable.dev/vite-tanstack-config` ni editar a mano `routeTree.gen.ts`.

## Arquitectura objetivo propuesta, pendiente de validación de producto

Se asume un portal editorial de automóviles por la solicitud de CMS y flujo editorial. Un marketplace con vendedores, inventario, pagos o leads requiere alcance y modelo adicionales; no se presume aprobado.

Separar módulos: presentación pública, contenido editorial, identidad/permisos, medios, adaptadores de fuentes, asistencia IA y observabilidad. Mantener el stack actual mientras una prueba de compatibilidad confirme el destino SSR. Backend con PostgreSQL administrado y CMS por seleccionar; evitar implementar a la vez un CMS propio y uno externo. Credenciales solo en servidor. La IA produce borradores y nunca publica automáticamente.

Rutas futuras orientativas: `/articulos`, `/articulos/$slug`, `/categorias/$slug`, panel editorial protegido. Son propuestas, no rutas existentes. El panel puede pertenecer al CMS externo.

## Verificación pendiente

Restaurar acceso al proxy, instalar con lockfile congelado, ejecutar tests/build/typecheck y smoke SSR. Identificar propietario del dominio, destino real de despliegue, regiones, presupuesto y fuentes autorizadas antes de diseñar conectores o elegir proveedor. Ver [registro de auditoría](AUDIT_LOG.md) y [plan](IMPLEMENTATION_PLAN.md).

## Actualización Fase 4

La portada y las rutas /articulos, /articulos/$slug, /secciones/$slug y /zona-ia están implementadas. Las funciones de servidor consultan exclusivamente la revisión publicada, con control de fuentes, campos públicos permitidos y estados vacíos. La portada se configura desde CMS y las ocho plantillas comparten bloques seguros. Ver [MAGAZINE_PHASE4.md](MAGAZINE_PHASE4.md) para esquema, pruebas, archivos y límites. No se desplegó en producción.

## Fase 5 · subsistema RSS

El CMS privado integra `src/features/rss/`: registro autenticado/CSRF, parser y transporte servidor separados del worker Node. PostgreSQL es cola durable y registro de salud; la web solo encola. Un scheduler externo o `scripts/rss-poll.mjs --watch` ejecuta lecturas. RSS no alimenta publicaciones automáticamente. Sin feeds externos activos ni scheduler gestionado configurado. Operación y evidencia en [RSS_PHASE5.md](RSS_PHASE5.md).

## Fase 6 · normalización trazable

La ingesta RSS normaliza metadatos dentro de la transacción de Fase 5 y guarda un snapshot versionado por fuente/elemento. Cada atributo conserva fuente, URL, fechas, licencia y método. Fechas sin zona no se infieren; entidades son menciones por diccionario limitado. Panel privado con procedencia; publicación CMS intacta. El adaptador ampliado está explícitamente bloqueado, sin descarga de artículos. [Implementación y límites](NORMALIZATION_PHASE6.md).

## Fase 7 · acontecimientos y prioridades

`src/features/events/` agrupa identidades RSS autorizadas y puntúa acontecimientos a demanda desde CMS. Motor local de conceptos bilingües, entidades, fechas y datos normalizados; no embeddings externos. Políticas y puntuaciones inmutables, correcciones protegidas y decisiones auditadas. Sin generación/publicación de artículos. [Diseño, fórmula y límites](EVENTS_PHASE7.md).

## Fase 8 · fichas factuales

`src/features/facts/` mantiene una ficha por acontecimiento, evidencias, afirmaciones, contraste, discrepancias y lagunas. Revisión humana con permisos servidor; firmas invalidan comprobaciones cuando cambia evidencia. El guard `requireDraftingFacts` se abstiene ante insuficiencia, contradicciones o temas sensibles sin revisión vigente. Salida factual estructurada, sin generador IA ni cambios al CMS manual/publicación. [Implementación y límites](FACTUAL_PHASE8.md).

## Fase 9 · glosario contextual

`src/features/glossary/` añade catálogo, revisiones/importaciones inmutables, revisión editorial y una guía activa versionada. La consulta usa solo versiones aprobadas y devuelve el texto intacto, con orientación/bloqueos contextuales; no aplica sustituciones ni genera prosa. Reglas no configurables protegen datos, tecnicismos, literalidad y derechos. [Implementación y límites](GLOSSARY_PHASE9.md).

## Fase 11 · calidad y aprobación

`src/features/quality/` añade controles locales y revisión humana independiente ligada a revisión/política/evidencia. El CMS exige QA vigente al aprobar/programar/publicar y el worker revalida, devolviendo fallos a verificación. Errores confirmados no dispensables, alertas separadas y alto riesgo explícito. Correcciones crean versiones; regeneración solo solicitud bloqueada sin proveedor. Prompt 10 no ejecutado; migración secuencial 0010 para Prompt 11. [Diseño y límites](QUALITY_PHASE11.md).

## Fase 12 · programación y observabilidad

`src/features/operations/` concentra reloj/política, pausa compartida, cola de publicación, registro inmutable por revisión, métricas, alertas y contrato presupuestal. El publicador manual/programado y el worker RSS consultan los mismos límites en servidor. `scripts/operations-tick.mjs` coordina con bloqueo anti-solapamiento y heartbeat real; no genera notas. PostgreSQL sigue siendo la cola, sin nuevo servicio. Proveedor IA, cron y alertas externos no configurados. [Diseño, aceptación y rollback](OPERATIONS_PHASE12.md).

## Fase 14 · universo de vehículos

`src/features/vehicles/` implementa jerarquía marca/modelo/generación/versión, revisiones inmutables, fuentes/licencias versionadas y revisión independiente. Especificaciones/equipo/precios pertenecen a la versión y conservan evidencia por dato; null no es cero. Rutas `/vehiculos` y `/vehiculos/$id`, galería licenciada y relaciones bidireccionales con noticias desde la edición publicada. Lecturas por lotes con ancestros/fuentes vigentes y no-store; sin proveedor o datos comerciales simulados. Prompt 13 quedó inspeccionado y pendiente al cambiar la fase activa. [Implementación, pruebas y límites](VEHICLES_PHASE14.md).

## Fase 13 · SEO retomado tras Fase 14

`src/features/seo/` centraliza origen canónico/configuración cerrada, head SSR, JSON-LD, robots, sitemap segmentado y normalización. Metadatos de artículos/fichas pertenecen a revisiones publicadas con QA/permiso existentes; primera publicación y actualización se separan. Vehículos conservan ID estable con URL semántica y alias 301. Renderer responsivo usa variantes autorizadas registradas, sin proveedor de transformación ficticio. Resúmenes públicos reducen payload conservando video/captions. HTML con derechos sigue no-store; assets del preset immutable y sitemap revalida derechos antes de 304. La fase 13 antes pendiente ahora está implementada y validada localmente. [Evidencias, activación y límites](SEO_PHASE13.md).

## Fase 15 · herramientas públicas

`features/tools` comparte las proyecciones públicas verificadas de revista/catálogo. `/buscar` consulta texto español y ascendientes de entidades; `/comparador` mantiene IDs/alcance en URL y compara 2–3 versiones con evidencia; `/calculadoras` evalúa supuestos explícitos sin persistir escenarios. Funciones GET con validación servidor, no-store y páginas noindex. Migración 0014 añade función/GIN, sin proveedor o dependencia nueva. [Detalle y límites](TOOLS_PHASE15.md).

## Fase 16 · interacción con fuentes internas

`features/community` añade API de interacción separada del CMS: asesor extractivo con citas a revisiones públicas, sesiones funcionales/CSRF, límites PostgreSQL y pausa compartida, encuestas editoriales y resolución de favoritos locales. UI `/zona-ia` y `/comunidad` noindex/no-store; no modelo generativo ni newsletter configurados. `ConsentVideo` monta videos/iframes solo tras permiso por reproductor; galerías licenciadas y cargas responsivas conservadas. Rankings incorporan metodología versionada y guard de publicación. Migración 0015 sin contenido de ejemplo. [Arquitectura, privacidad y límites](COMMUNITY_PHASE16.md).

## Fase 17 · monetización y medición propia

`features/business` mantiene campañas de texto, contactos comerciales y telemetría consentida en registros separados de PostgreSQL. Nuevas rutas `/comercial` y `/privacidad`; reservas SSR de altura fija en portada/artículo, sin proveedor publicitario. Afiliación pertenece a revisión CMS con guard/QA y declaración pública. Medición apagada hasta opt-in propio, dimensiones enum sin query/PII, cookie separada de Comunidad y borrado cascade. Panel real con métricas agregadas para revisores y contactos solo para administración. Migración 0016 aditiva. Sin SDK de pagos/anuncios/analítica externa. [Diseño y límites](MONETIZATION_PHASE17.md).

## Fase 18 · validación y candidato

Ver [auditoría](RELEASE_AUDIT_PHASE18.md). Se mantienen módulos/stack; diagnósticos reducidos a metadata segura por F18-01, Vite/Vitest y transitivas parcheados sin migrar framework. Pruebas completas, restore lógico local de 73 tablas, rollback del mismo artefacto/configuración y ejecución del worker compilado en Node local. No equivale a hosting/PITR productivos. Zod alto/minimatch moderado y provisión/autorización mantienen NO-GO. [Runbook](RUNBOOK.md).
