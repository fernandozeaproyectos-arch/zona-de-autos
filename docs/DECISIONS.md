# Registro de decisiones

## 2026-11-08 UTC · dirección visual Ignition

El propietario descartó la referencia Carwow y pidió mayor calidad visual e interacción, además de logo transparente, header/footer negros y cabecera de una sola fila. Se adopta portada cinematográfica original, negro/blanco/rojo, tipografía de sistema con acento Georgia, perspectivas manuales, buscador en diálogo nativo y planificador con cálculos de fase 15. Marca local editada con transparencia real; se elimina dependencia del host remoto. Contenido CMS sujeto a fuentes/derechos; arte conceptual rotulado solo en portada de marca. Sin librerías, esquema, proveedores o producción nuevos. [Alcance, inventario, pruebas y límites](DESIGN_IGNITION.md).


| ID  | Decisión                                                  | Estado                        | Motivo / consecuencia                                                                                        |
| --- | --------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------ |
| D01 | Fase 0 modifica solo documentación                        | Adoptada para esta entrega    | Conservar funciones existentes y evitar efectos productivos                                                  |
| D02 | Mantener React/TanStack y plugins actuales                | Propuesta para implementación | No hay evidencia que justifique reescritura; confirmar build/runtime primero                                 |
| D03 | Usar checkout existente; no crear worktrees               | Adoptada                      | Cada tarea cloud ya está aislada                                                                             |
| D04 | Respetar `bun.lock` y guardia de 24 h                     | Adoptada para setup           | No regenerar lockfile ni agregar excepciones a bunfig sin autorización                                       |
| D05 | Ningún push, publicación ni migración                     | Adoptada para esta fase       | Lovable sincroniza la rama conectada; un push puede tener efectos externos                                   |
| D06 | Portal editorial como hipótesis de planificación          | Pendiente de producto         | La aplicación actual solo está en blanco; marketplace no confirmado                                          |
| D07 | PostgreSQL administrado y CMS por seleccionar             | Propuesta                     | Resolver CMS externo frente a propio con permisos, costo, exportación y compatibilidad SSR; no contratar aún |
| D08 | IA opcional, aprobación humana obligatoria                | Propuesta                     | Minimizar errores factuales, costos y publicación no revisada                                                |
| D09 | No representar integraciones inexistentes como operativas | Adoptada                      | Contratos y ejemplos documentales con NotConfigured hasta validar credenciales y autorización                |
| D10 | Precios como supuestos, no tarifas verificadas            | Adoptada                      | Sin acceso fiable a fuentes oficiales; recalcular antes de elegir proveedor/modelo                           |

## Información necesaria antes de implementación

Responsable: propietario del producto. Confirmar enfoque editorial o marketplace, mercados/idiomas, volumen, roles, presupuesto y fuentes con licencia.

Responsable: propietario de infraestructura. Identificar cuenta de hosting, enlace repositorio-despliegue, DNS del dominio, regiones y entornos. Dar acceso por mecanismos seguros y mínimos permisos, nunca claves por chat.

Responsable: plataforma cloud. Restaurar conectividad del proxy heredado: GitHub y npm fallan antes de alcanzar el destino. El estado del control plane indica conectado, pero las peticiones reales no conectan a `proxy:8080`; no es evidencia de token inválido ni de dominio denegado.

Responsable: equipo técnico en fase 1. Una vez restaurada la red, validar instalación congelada, versiones de herramientas, build, SSR, pruebas y tipos; guardar solo instrucciones de arranque que hayan sido probadas. No se declara el entorno listo ni el hosting verificado.

## Actualización al implementar fases 1 y 2

D02 adoptada: instalación congelada, build y typecheck verificados sobre el stack actual. No se migró de framework. El fallo de conectividad inicial se resolvió usando ejecución autorizada fuera del sandbox local: no era un fallo demostrado del servicio proxy ni de credenciales. D05 se mantiene: ningún push o despliegue. La restricción de D01 corresponde solo a la auditoría original; los prompts posteriores autorizaron código de infraestructura y diseño.

D11: áreas como secciones internas reales de la portada en esta fase, evitando publicar rutas vacías; páginas editoriales completas quedan para contenido/CMS. D12: la búsqueda recorre áreas disponibles, no simula búsqueda de artículos. D13: SVG de lucide-react existente en lugar de símbolos dependientes de fuentes. D14: la imagen oficial se conserva como referencia; falta su archivo descargable para integrarla fielmente. D15: CI valida sin desplegar; PostgreSQL, almacenamiento, workers, backups y staging gestionado quedan pendientes de proveedor y credenciales, con contratos y procedimientos preparados.

## Decisiones de Fase 3 · 2026-11-03

D16: implementar el CMS dentro de TanStack Start sobre PostgreSQL, sin migrar framework ni contratar un CMS externo. pg y sus tipos son las únicas dependencias nuevas del proyecto. PostgreSQL local permite demostrar persistencia sin pedir credenciales productivas.

D17: sesiones opacas y cuentas aprovisionadas por administración; permisos reales leídos de BD en servidor. No se implementan autenticación de demostración, registro público ni un selector de rol que conceda privilegios.

D18: aprobación independiente sobre la revisión exacta; publicación/programación revalida fuentes. El editor puede publicar; el redactor/colaborador no. Una nueva edición conserva la revisión publicada anterior, cancela programación y elimina aprobación.

D19: medios externos como registro persistente hasta configurar StoragePort; sin uploads ni ingesta fingidos. La programación se ejecuta con runner real y comando/acción disponibles, sin anunciar un cron externo inexistente.

D20: sustituir dependencia CLI psql del runner por el cliente pg para validar y aplicar migraciones en el entorno local, manteniendo ledger, checksums y confirmación. No editar migraciones ya aplicadas: restricciones adicionales en 0003.

D21: el título Publicado significa estado del CMS en la base elegida; no despliegue ni publicación de páginas de producción. La conexión pública pertenece a la siguiente fase.

## Decisiones Fase 4

D22: selección editorial manual en lugar de anunciar tendencias sin métricas. Módulos persistentes, con roles de revisión y control de concurrencia.

D23: publicar significa servir exclusivamente el snapshot publicado. Un borrador nuevo no modifica el contenido público; archivar o retirar verificación de fuentes lo retira en la siguiente petición. Sin cache hasta disponer de invalidación probada.

D24: formatos compatibles por defecto (noticia) y bloques estructurados específicos, sin HTML ejecutable ni reescritura de revisiones antiguas. Patrocinio identificado de forma obligatoria en artículo y promociones.

D25: URLs históricas reservadas a su artículo y 301 hacia el slug publicado actual; no se puede reutilizar una URL ajena.

D26: videos externos licenciados y captionados, sin simular subida/proveedor; Zona IA es una llamada informativa con preparación explícita, no un servicio activo.

## Fase 5 · decisiones

Se conserva el stack y se reutilizan PostgreSQL, sesiones, CSRF y roles CMS. Cola PostgreSQL con leases en lugar de añadir Redis; worker Node independiente del despliegue web. CSV/OPML pendientes por defecto; permisos de metadatos y resúmenes separados. Se rechaza cuerpo completo y no se transforma RSS en publicación. Canonical/GUID con aliases y transacciones evitan duplicación; confianza no representa hechos verificados. Se añade fast-xml-parser 5.11.2 respetando minimumReleaseAge. Sin feeds inventados: referencias de descubrimiento oficiales/especializadas hasta verificar derechos y conectividad. [Alternativas, garantías y limitaciones](RSS_PHASE5.md).

## Fase 6 · decisiones

Se normalizan únicamente metadatos permitidos, sin nuevas dependencias ni IA. UTC requiere zona explícita; no se adivina por país o servidor. BCP 47 con fallback etiquetado, atribución explícita de autores/etiquetas y diccionario automotriz finito para menciones. Procedencia repetida por atributo para conservar URL/fechas/licencia propias. JSONB nullable preserva filas anteriores sin inventar datos; relectura autorizada por versión reemplaza el snapshot. Permiso de resúmenes se aplica a todas sus copias. Interfaz de extracción ampliada siempre bloqueada hasta implementar verificación real de términos, robots y acceso. [Evidencia y riesgos](NORMALIZATION_PHASE6.md).

## Fase 7 · decisiones

Se mantiene PostgreSQL y el stack existente; agrupación/score a demanda separados de ingesta/publicación. Se usa proyección local de conceptos bilingües con coseno y barreras de entidad/fecha/año; no se simulan embeddings o IA externos. Políticas versionadas y snapshots numéricos inmutables evitan copiar obras y permiten auditar fórmulas. Un miembro por identidad canónica y correcciones protegidas por motivo/versiones. Máximo 500 identidades visibles con todas sus fuentes permitidas y cobertura parcial explícita. Score caduco pasa a revisión, override humano conserva motivo. [Fórmulas y limitaciones](EVENTS_PHASE7.md).

## Fase 8 · decisiones

Separar afirmaciones de prosa y evidencia candidata de verificación humana. No se simula un fact-checker ni descargador externo. Independencia documentada por organización, sin contar URLs/hosts/obras repetidas como corroboración; autoría oficial explícitamente comprobada por revisor. Citas por rango evitan segunda copia y respetan revocaciones. Conflictos estructurados nunca se resuelven por mayoría. Guard servidor con abstención integral, controles de vigencia y revisión sensible; un futuro generador deberá usarlo de nuevo en cada solicitud. [Contrato y evidencias](FACTUAL_PHASE8.md).

## Fase 9 · decisiones

Separar edición/revisión de glosario de su uso aprobado. Una guía activa y snapshots inmutables aseguran trazabilidad; fecha de revisión sale de decisiones reales, no del archivo importado. Identidad conserva diacríticos; búsqueda los tolera. Importar nunca sobrescribe aprobaciones. Se usa orientación local por categorías/función/contexto/region, sin NLP externo o reescritura; invariantes de precisión prevalecen sobre etiquetas editables. Texto ajeno/desconocido no recibe opciones de variedad. [Límites y costes](GLOSSARY_PHASE9.md).

## Fase 11 · decisiones

Conectar QA con las transiciones reales y el worker, sin confiar en UI o score alto. Toda revisión necesita aprobación humana independiente; errores no son dispensables, alertas requieren tratamiento explícito y alto riesgo consentimiento registrado. Similitud/aparente copia se evalúan solo con corpus local permitido y no se llaman plagio confirmado. Snapshot factual vigente se reutiliza si se vincula. Correcciones usan el mecanismo CMS de versiones; no se simula regeneración ni antiplagio externos. [Política, umbrales y límites](QUALITY_PHASE11.md).

## Fase 12 · decisiones de operación

- Reutilizar PostgreSQL: una cola y ledger durable sin Redis/proveedor adicional; no migrar stack.
- Pausa con drenaje de RSS reservado y bloqueo transaccional de nuevas publicaciones, compartido con las rutas manuales. Evita pérdida y doble efecto.
- Registro único por revisión, intención por programación e historial de intentos separado; legacy observado conserva fecha y actor desconocido.
- Orden calidad → control operativo en ambos publicadores; corregido a partir de prueba concurrente, sin debilitar QA.
- 40/día inicial y capacidad 20–40 sin mínimo. Límites no sustituyen relevancia, fuentes ni revisión humana.
- Métricas derivadas de DB, null para ausencia de muestras/costo desconocido; recibos y reservas IA separados de integración real. Presupuesto inicial cero.
- Cron/supervisor y notificaciones externos solo ejemplos/contratos; sin proveedor no se declara operación. Alertas internas versionadas, no emails/webhooks ficticios.
- Rollback sin borrar migraciones/historial; binario previo requiere mantener publicación/cron detenidos porque carece de estos guards.

[Detalles y evidencia](OPERATIONS_PHASE12.md).

## Fase 14 · decisiones del catálogo

- Usar PostgreSQL/CMS existentes sin proveedor/dependencias nuevas; cero semillas comerciales.
- Jerarquía e identidad estables; contenido y fuentes en revisiones inmutables. No inferir generación o versión por coincidencia de nombres RSS.
- Especificaciones tipadas con unidad fija y evidencia por dato; no heredar a todos los modelos ni sustituir desconocido por cero/false.
- Precios enteros en unidades menores, país/moneda/condiciones/periodo explícitos; no inferir vigencia si falta fecha final o evidencia reciente. Periodos UTC documentados; no inventario.
- Publicación de fichas por revisor independiente con fuente vigente y padres verificables; retirada y revisión de fuente ocultan dependientes sin borrar historial.
- Vínculos con noticias por revisión publicada; evitar filtración de enlaces de borradores. Lectura de vehículos/ancestros/fuentes agrupada, no una consulta por tarjeta.
- Rutas por ID estable y noindex provisional; estrategia SEO de Prompt 13 pendiente, no ampliar alcance al cambiar a Prompt 14.

[Validación, límites y riesgos](VEHICLES_PHASE14.md).

## Fase 13 · decisiones SEO y rendimiento

- Origen canónico explícito, indexación solo en producción con opt-in; previews fallan cerradas. No confiar en Host para canonicals ni afirmar DNS/propiedad no verificados.
- Reutilizar proyección de revisión pública y derechos para sitemap/head; vacíos/preparación/errores noindex, caída real 503.
- Canonical propio de paginación, stripSearchParams de page=1 alineado con normalización del servidor; evitar bucles y duplicados.
- Alias de artículo conservados y URL semántica de vehículo con ID estable, 301 para identidad histórica; sin migrar/reescribir identidades.
- Fechas basadas en historial/publicación real, nota de actualización y SEO versionados/revisados; no refrescar fechas para aparentar novedad.
- JSON-LD pertinente sin ofertas/ratings/FAQ/SearchAction inventados, escape seguro.
- Variantes/dimensiones autorizadas registradas, eager crítico/lazy secundario; sin transformación/CDN operativo inexistente.
- HTML no-store por derechos; conservar caché de assets ya generado por preset y revalidar sitemap antes de 304. Resúmenes omiten cuerpos preservando video/captions.
- Medir LCP/CLS e interacción de laboratorio; no llamar INP real a la muestra local ni prometer ranking.

[Activación, evidencia y límites](SEO_PHASE13.md).

## Fase 15 · 2026-11-05

- Reusar publicación y derechos existentes, con snapshot readonly para resultados consistentes; no crear índice externo con copias de borradores.
- PostgreSQL español integrado y coincidencia literal normalizada, sin embeddings/IA/proveedor ficticio. Límites y resultados parciales explícitos.
- IDs estables y alcance en URL; no comparar años/países/ciclos distintos como si fueran equivalentes, no cambio de moneda o ganador inventado.
- Cálculos deterministas con unidades monetarias menores, fracciones BigInt y seis decimales de tasa/consumo; redondeo explícito y último saldo ajustado. Escenarios inicialmente vacíos.
- Noindex/no-store para búsquedas y escenarios; no guardar importes del lector en BD. Compartir incluye supuestos.
- Conservar función/índice aditivos en rollback, sin DROP o reescritura histórica. [Razones, fórmulas y evidencia](TOOLS_PHASE15.md).

## Fase 16 · 2026-11-05

- Recuperación extractiva con citas, sin simular modelo IA o recomendaciones personalizadas; revisión pública y derechos reevaluados antes de responder.
- Consentimientos separados: cookie funcional para interacción, favoritos en dispositivo y permiso por reproductor. No suscribir a newsletter por ninguno de ellos.
- Tokens aleatorios, hashes en BD, POST/origen/CSRF, cuerpos acotados, contadores compartidos/pausa; no IP/fingerprint para prevenir votos.
- Encuestas originales de definición inmutable, un voto por sesión y resultados expresamente no representativos. Borrar sesión retira votos; evitar falsa promesa antifraude.
- Ningún iframe/source/track de video antes de permiso; whitelist exacta de embeds, lazy/ratio/sandbox y revocación sin prometer borrar datos del tercero.
- Metodología de ranking versionada, bloqueo de nueva aprobación/publicación si falta, sin alterar versiones públicas históricas.
- Newsletter desactivado sin capturar correos; contrato seguro y requisitos de doble opt-in/baja preparados, proveedor no configurado.
- Mantener esquema/MIME ampliado en rollback, preservar consentimiento y lectura compatible; no DROP. [Razones/evidencia](COMMUNITY_PHASE16.md).

## Fase 17 · 2026-11-05

- Publicidad propia de texto sin SDK/red externa, dos reservas fijas SSR; campaña sustituye creatividad como unidad sin mover contenido.
- Mantener QA/revisión independiente, patrocinios y nueva afiliación declarada en revisiones; publicidad no modifica prioridades o evaluaciones.
- Medición propia opt-in separada de Comunidad y comercial; rechazar/retirar equivalentes, GPC/DNT, sin query/PII/IP/referrer ni identificador humano.
- Registrar eventos con UUID/fecha servidor/enums; panel usa filas reales, sin extrapolar visitantes o ingresos. Retirada elimina eventos y puede reducir métricas.
- Contacto comercial inicialmente cerrado hasta responsable/aviso, permiso específico, secreto de borrado e idempotencia; acceso solo administrativo y sin CRM/email externo.
- Contadores/pausa compartidos y limpieza preparada; no simular cron/proveedor. Mantener endpoint de borrado y compatibilidad de declaraciones en rollback, sin DROP. [Diseño/evidencia](MONETIZATION_PHASE17.md).

## Fase 18 · 2026-11-05

Corregir únicamente F18-01 (salida de excepciones con datos privados) y parches compatibles F18-05; preservar captura/hooks y eliminar mensajes/contextos brutos. No migrar Zod/globbing a mayor para ocultar alertas sin evaluación. Ensayar con clientes PG reales en bases nuevas loopback _test, no sobrescribir desarrollo ni producción. Separar roundtrip del mismo artefacto de un downgrade productivo no demostrado. Preservar main remoto de logo/favicon, preparar candidato local y pedir aprobación antes de sincronizar rama conectada/desplegar. [Evidencia y NO-GO](RELEASE_AUDIT_PHASE18.md).

## Rediseño de descubrimiento · 2026-11-07

La nueva solicitud del propietario sustituye la dirección serif anterior por una portada de herramientas y revista con referencia Carwow: tipografía contundente, turquesa, navegación clara y tarjetas redondeadas, conservando marca/logo y capacidades reales. El acceso a Carwow quedó bloqueado por el proxy; se declara ese límite y no se atribuye una inspección en vivo inexistente. Se usa una ilustración conceptual original únicamente sin lead publicado; una publicación conserva su portada autorizada y su trazabilidad. Sin falsas ofertas, inventario, reseñas, estadísticas, nuevas integraciones ni despliegue. [Alcance y evidencia](DESIGN_DISCOVERY.md).
