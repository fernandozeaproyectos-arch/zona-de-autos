# Matriz de riesgos

Escala cualitativa: probabilidad baja/media/alta; impacto bajo/medio/alto. Prioridad considera ambos. Son riesgos y límites de evidencia, no vulnerabilidades confirmadas.

| ID  | Riesgo / evidencia                                                                                     | Prob.            | Impacto | Prioridad | Mitigación y condición de cierre                                                                                       | Responsable / fase  |
| --- | ------------------------------------------------------------------------------------------------------ | ---------------- | ------- | --------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------- |
| R01 | Proxy no acepta conexiones; instalación bloqueada                                                      | Alta (observado) | Alto    | P0        | Restaurar servicio; npm/Git read-only e instalación congelada exitosos                                                 | Plataforma / 1      |
| R02 | Build, SSR y test no validados por falta de dependencias                                               | Alta             | Alto    | P0        | Ejecutar checks y smoke; diagnosticar fallos reales                                                                    | Ingeniería / 1      |
| R03 | Dominio y hosting reales desconocidos                                                                  | Media            | Alto    | P1        | Inventario autorizado de cuentas, DNS, despliegue y rollback                                                           | Infraestructura / 2 |
| R04 | Push a rama conectada se sincroniza con Lovable                                                        | Media            | Alto    | P0        | No push en auditoría; validar proceso de staging y protección antes de cambios                                         | Ingeniería / 1–6    |
| R05 | Alcance editorial frente a marketplace no definido                                                     | Alta             | Alto    | P1        | Confirmar producto antes de esquema definitivo y compromisos                                                           | Producto / 2        |
| R06 | Auth/CMS inexistentes; futura filtración de borradores                                                 | Media            | Alto    | P1        | Roles en servidor, sesiones seguras, pruebas negativas, medios privados                                                | Ingeniería / 3      |
| R07 | Fuentes sin licencia o datos de IA incorrectos                                                         | Media            | Alto    | P1        | Registro de derechos/procedencia, revisión humana, bloquear publicación automática                                     | Editorial / 5       |
| R08 | Prompt injection, SSRF o abuso de conectores futuros                                                   | Media            | Alto    | P1        | Tratar fuentes como datos, herramientas con permisos mínimos, validar destinos y redirecciones, no fetching arbitrario | Ingeniería / 5      |
| R09 | Costos por generación/reintentos o egreso                                                              | Media            | Medio   | P2        | Cupos, idempotencia, alertas y corte de trabajos; revisar facturas reales                                              | Operación / 5–6     |
| R10 | Pérdida de datos en futuras migraciones                                                                | Media            | Alto    | P1        | Cambios aditivos, backup/restauración probados, aprobación destructiva                                                 | Datos / 2–6         |
| R11 | Dependencias no verificadas y sin CI propio                                                            | Media            | Alto    | P1        | Instalación congelada, verificar advisories al tener red, CI y checks antes de merge                                   | Ingeniería / 1      |
| R12 | Metadatos genéricos y robots permiten rastreo                                                          | Media            | Medio   | P2        | Revisar idioma, SEO y aislamiento/noindex de staging; robots no es control de acceso                                   | Frontend / 4        |
| R13 | Logs pueden incluir contenido sensible; error global compartido podría atribuirse mal entre peticiones | Media            | Medio   | P2        | Revisar aislamiento por request y redacción; pruebas concurrentes antes de datos reales                                | Ingeniería / 3–6    |

No se ejecutaron escáneres de vulnerabilidades ni pruebas de penetración. No se afirma que los paquetes estén libres de vulnerabilidades.

## Estado tras validación local

R01 resuelto para el workflow local mediante ejecución autorizada fuera del sandbox; sin cambio de política de red. R02 resuelto para build, tipos, tests y navegación local; no acredita despliegue. R11 mitigado con instalación congelada y CI propuesto, pero sin escáner de vulnerabilidades ni ejecución remota de Actions. R03, R06 y R10 siguen abiertos hasta configurar proveedores, permisos, staging y restauración. Riesgo adicional: el logotipo oficial aún no tiene binario importable; marca textual provisional explícita.

## Riesgos y mitigaciones de Fase 3

Auth y CMS ya están implementados y validados localmente. Persisten estos límites concretos antes de un despliegue: no hay proveedor de staging/backup/cron configurado, ni usuario runtime SQL restringido ensayado en el hosting. No se probaron MFA, recuperación por correo ni límites de tráfico del borde; están fuera del flujo actual y deben decidirse antes de exposición pública. Node crypto/pg compilan con nodejs_compat, pero el runtime desplegado y la conectividad TLS del proveedor no se han verificado. Los medios dependen de URLs externas hasta configurar almacenamiento. Los listados tienen límites (200 artículos y 500 referencias por tipo); se requiere paginación antes de alto volumen. Las revisiones, locks, permisos, CSRF y programación revalidada tienen pruebas reales de PostgreSQL y navegador. La base de desarrollo no contiene credenciales de usuario CMS preestablecidas: bootstrap requiere valores propios por mecanismo seguro.

## Fase 4

Mitigados con pruebas reales: filtración de borradores al público (se lee solo published_revision_id), enlaces antiguos tras cambio de slug (alias inmutable y 301), patrocinio sin identificación (validación y rótulos), falso módulo de tendencias (curación manual), tablas ilegibles en móvil (scroll interno) y video sin captions (requisito). Pendientes: disponibilidad de medios externos/CORS, contenido y derechos autorizados, carga PostgreSQL sin cache, backup de rutas/configuración y verificación del hosting/staging. No hay métricas de audiencia ni modelos IA activos simulados.

## Fase 5 · riesgos específicos

| Riesgo                                                     | Probabilidad / impacto | Mitigación / pendiente                                                                                                 |
| ---------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Derechos de feeds y resúmenes sin verificar                | Alta / alto            | Pendientes por defecto, evidencia obligatoria, permiso separado, revocación y auditoría; referencias no activas        |
| SSRF, DNS rebinding y proxy                                | Media / alto           | Allowlist exacta, DNS público, pinning directo, TLS; el proxy debe aplicar su propio bloqueo privado antes de uso real |
| Tormenta de polling, duplicados o worker interrumpido      | Media / alto           | Leases, índice único, ritmo por host, backoff/Retry-After y recuperación probados; falta prueba de carga               |
| DNS/salida o scheduler ausentes                            | Observado / alto       | No declarar monitoreo externo; configurar staging y publisher hosts antes de activar                                   |
| Crecimiento de historial/cola y backups con texto revocado | Media / medio          | Tope de catálogo, vistas limitadas; definir retención, purga/exportación y caducidad de backups antes de volumen       |
| Worker Node en hosting edge sin compatibilidad             | Media / alto           | Ejecutar proceso Node separado; hosting y permisos SQL todavía pendientes de validar                                   |

Pruebas y límites en [RSS_PHASE5.md](RSS_PHASE5.md). No se enviaron alertas externas ni se consumieron modelos IA.

## Fase 6 · riesgos específicos

| Riesgo                                            | Probabilidad / impacto | Mitigación y límite                                                                           |
| ------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------- |
| Fecha inventada por TZ/calendario reparado        | Media / alto           | Zona explícita y validación; desconocido con aviso si ambiguo                                 |
| Mención confundida con hecho o modelo verificado  | Media / alto           | Método y rótulos visibles, diccionario finito, revisión humana; no NER general                |
| Resúmenes revocados retenidos en JSON             | Media / alto           | Borrado/recorte transaccional de ambas copias probado; backups requieren caducidad externa    |
| Permisos/robots/paywall sin verificar             | Alta / alto            | Adaptador ampliado siempre bloqueado, sin descargador ni permisos aceptados del navegador     |
| Snapshot antiguo o sin normalización              | Media / medio          | Estado pendiente visible, renovación por versión, sin backfill ficticio; solo último snapshot |
| Crecimiento de JSON y múltiples URLs por atributo | Media / medio          | Límites heredados; medir almacenamiento/retención antes de escalar                            |

[Detalle de pruebas, rollback y pendientes](NORMALIZATION_PHASE6.md).

## Fase 7 · riesgos específicos

| Riesgo                                             | Probabilidad / impacto | Mitigación y límite                                                                                                        |
| -------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Agrupación errónea por semántica limitada o fechas | Media / alto           | Barreras de modelos/años/acontecimiento, fechas conocidas, razones visibles y corrección protegida; falta calibración real |
| Puntuación confundida con verdad/impacto medido    | Media / alto           | Fórmula/configuración/historial visibles; confianza editorial y conceptos, sin métricas externas                           |
| Duplicados generados manualmente desde CMS         | Media / medio          | Una bandeja por acontecimiento; no hay aún vínculo/constraint entre artículos y eventos                                    |
| Overwrite de corrección o política concurrente     | Media / alto           | Versiones, lock transaccional, motivos y auditoría; 409 exige recargar                                                     |
| Ranking obsoleto tras cambio de fuentes            | Media / alto           | Relectura de permisos y hash/política/edad; automático pasa a revisión hasta recalcular                                    |
| Cobertura parcial y coste de historial creciente   | Media / medio          | Límite visible de 500 identidades, sin borrar datos; medir carga/paginación/retención antes de escalar                     |

[Detalle y rollback](EVENTS_PHASE7.md). No se verificaron independencia empresarial de medios ni modelos semánticos externos.

## Fase 8 · riesgos específicos

| Riesgo                                                | Probabilidad / impacto | Mitigación y límite                                                                                                               |
| ----------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Prosa o título tratado como hecho verificado          | Media / alto           | Candidatos separados, revisión humana y guard que excluye afirmaciones insuficientes                                              |
| Contradicción o cifra sin sustento                    | Media / alto           | Comparación estructurada, valor/unidad literal y bloqueo; no equivalencia semántica/unidades automática                           |
| Sindicación contada como independencia                | Media / alto           | Organización/comprobación explícitas y deduplicación de URL/obra/texto; propiedad empresarial depende del revisor                 |
| Fuente caducada o cita reutilizada fuera de permiso   | Media / alto           | Relectura de derechos, firmas y rangos; revocación borra fragmento actual, caducidad oculta/bloquea, retención/backups pendientes |
| Sensibilidad no detectada o responsabilidad inventada | Media / alto           | Léxico conservador y revisión ligada a evidencia; no cubre eufemismos, requiere criterio humano/laguna bloqueante                 |
| Generador futuro omite guard                          | Media / alto           | Contrato requireDraftingFacts y pruebas servidor; integración IA todavía no implementada                                          |

[Detalle de límites, costes y rollback](FACTUAL_PHASE8.md). La verificación humana no es certificación externa de verdad.

## Fase 9 · riesgos específicos

| Riesgo                                                          | Probabilidad / impacto | Mitigación y límite                                                                                                           |
| --------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Sinónimos cambian causalidad, certeza o magnitudes              | Media / alto           | Función/contexto/región explícitos, categorías técnicas de consulta y reglas de protección; texto nunca reescrito             |
| Citas o nombres no reconocidos por heurística                   | Media / alto           | Rangos explícitos, comillas/capitalización conservadoras, revisión humana; garantía de texto intacto, no NER exhaustivo       |
| Revisión pendiente o diccionario externo se trata como aprobado | Media / alto           | Separar pointers actual/aprobado, importación siempre pendiente, derechos y procedencia, historial inmutable                  |
| Guía editable contradice precisión                              | Media / alto           | Una guía activa, aprobación/versionado, invariantes del motor prevalecen; coherencia semántica libre requiere revisión humana |
| Glosario usado para ocultar copia                               | Media / alto           | Sin parafraseador/reemplazo, origen ajeno/desconocido sin opciones, guía explícita y atribución intacta                       |
| Crecimiento y cobertura parcial                                 | Media / medio          | Catálogo paginado, límites explícitos, histórico retenido; pendiente medir carga/retención                                    |

[Pruebas y riesgos restantes](GLOSSARY_PHASE9.md). Sin verificación externa de derechos/equivalencia simulada.

## Fase 11 · riesgos específicos

| Riesgo                                           | Probabilidad / impacto | Mitigación y límite                                                                                         |
| ------------------------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Score alto confundido con permiso de publicar    | Media / alto           | QA humano independiente obligatorio, guard de servidor/worker y error no dispensable                        |
| Similitud confundida con plagio probado          | Media / alto           | Alerta explicada, cobertura local/permitida y ausencia de servicio externo explícitas                       |
| Nombres, derechos o riesgo no detectados         | Media / alto           | Checklist y juicio humano, fuentes/medios vinculados, léxico conservador; no certificación factual/jurídica |
| Evidencia cambió tras aprobación o programación  | Media / alto           | Firma de revisión/política/evidencia, recalcular al publicar; fallo programado vuelve a verificación        |
| Generación inexistente presentada como operativa | Media / alto           | Solicitud bloqueada e inmutable, changed=false; no proveedor ni contenido ficticio                          |
| Rollback a servidor sin QA                       | Media / alto           | No usar rollback para eludir controles; detener aprobación/publicación/worker antes de revertir             |

[Pruebas y riesgos restantes](QUALITY_PHASE11.md). El nuevo guard no revisa retrospectivamente producción ni garantiza comprensión de toda realidad externa.

## Fase 12 · riesgos operativos

| Riesgo                                        | Probabilidad / impacto | Mitigación / límite                                                                                         |
| --------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Duplicados o carreras de cupo                 | Media / alto           | Revisión única, transacciones cortas, fila de control compartida y prueba concurrente de 40                 |
| Pausa confundida con aborto inmediato         | Media / medio          | Bloquea nuevas reservas/publicaciones; lecturas ya reservadas terminan sin perder resultados                |
| Cuota editorial degrada calidad               | Media / alto           | Cero mínimo; no generación automática; QA humano/derechos/permisos revalidados                              |
| Caída de BD deja sin monitor interno          | Media / alto           | stderr neutro, heartbeat obsoleto; falta monitor externo antes de operación                                 |
| Cron/proveedor no contratado parece operativo | Media / alto           | Estado explícito y ejemplos seguros; ciclo local vacío no equivale a integración externa                    |
| Consumo incompleto o excedente tardío         | Media / alto           | Solo recibos reales, reservas serializadas, alertas 80/100 %, registrar sobrecosto; costo total desconocido |
| Historial creciente o capacidad insuficiente  | Media / medio          | Límites/lotes, índices; pendiente retención y prueba de carga/SLA de hosting real                           |
| Rollback elimina guards                       | Media / alto           | Pausa + detener publicadores/scheduler fuera de app; conservar ledger/colas, corrección hacia delante       |

[Operación, pruebas y rollback](OPERATIONS_PHASE12.md). No se contrataron servicios ni modificó producción.

## Fase 14 · riesgos del catálogo

| Riesgo                                             | Probabilidad / impacto | Mitigación / límite                                                                                                           |
| -------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Precio histórico confundido con oferta vigente     | Media / alto           | Periodo explícito, fuente reciente, etiquetas históricas/futuras/no confirmadas, condiciones y moneda; no afirma stock        |
| Dato desconocido convertido en cero o No           | Media / alto           | Null separado de número/booleano; validación tipada y evidencia para 0/false                                                  |
| Mezcla de generaciones/versiones/mercados          | Media / alto           | Jerarquía estable; datos por versión/país/año, revisión independiente, no herencia automática                                 |
| Fuente/medio sin licencia o permiso vencido        | Media / alto           | Versionar permiso, evidencia por dato, bloquear publicación y ocultar lecturas dependientes; revisión legal externa pendiente |
| Borrador o fuente renovada se publica sin revisión | Media / alto           | Punteros separados, joins inmutables de edición pública, fuente antigua no se reactiva automáticamente                        |
| Periodo local no coincide con contrato UTC         | Media / medio          | Normalización editorial explícita antes de cargar tarifa real; fechas/observaciones conservadas                               |
| Catálogo grande o historial creciente              | Media / medio          | Lecturas por lotes, índices y límites de listas; faltan paginación avanzada/retención/ensayo de carga real                    |
| Rollback estricto rechaza vehicleIds en documentos | Media / alto           | Conservar compatibilidad o deshabilitar edición afectada, no reescribir revisiones; rollback sin DROP                         |

[Informe, aceptación y rollback](VEHICLES_PHASE14.md). No hay fabricante, stock o precios reales conectados.

## Fase 13 · riesgos de descubrimiento y rendimiento

| Riesgo                                              | Probabilidad / impacto | Mitigación / límite                                                                                            |
| --------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| Indexación accidental de preview/vacíos             | Media / alto           | Guard entorno+origen+opt-in, robots dinámico cerrado, noindex SSR/header y contenido verificable               |
| Canonical/alias incorrecto o bucle de query         | Media / alto           | Origen validado, 301, canonical por página; router omite page=1 igual que servidor, prueba real de listado     |
| Sitemap sigue mostrando contenido retirado          | Media / alto           | Consultas públicas/derechos en cada petición antes de ETag/304, CDN no-store, 503 en caída                     |
| XSS o markup de rich results engañoso               | Media / alto           | Serialización escapada y schema pertinente desde datos públicos; sin ratings/ofertas/certificación ficticios   |
| Fecha antigua incompleta o actualización artificial | Media / medio          | Primera fecha registrada y publicación de revisión separadas; no inventar historial ni renovar lastmod al leer |
| Imagen optimizada sin licencia o tamaños falsos     | Media / alto           | Archivos existentes autorizados, validación y revisión, dimensiones declaradas; sin transformador simulado     |
| Laboratorio confundido con CWV real/garantía SEO    | Media / alto           | Alcance/muestras y budgets explícitos, INP de campo desconocido, sin garantía de ranking o snippet             |
| Hosting/CDN externo altera headers/redirecciones    | Media / alto           | Verificación en staging antes de opt-in; conservar retiradas y plan de purga, no desplegado en esta entrega    |
| Rollback rechaza documentos SEO o rompe URLs        | Media / alto           | Mantener compatibilidad/redirecciones/datos; cerrar indexación sin DROP ni reescritura de revisiones           |

[Pruebas y rollback](SEO_PHASE13.md).

## Fase 15 · herramientas

| Riesgo                                           | Probabilidad / impacto | Control y límite                                                                                                             |
| ------------------------------------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Borradores o derechos revocados en resultados    | Media / alto           | Revisión pública exacta, guard de fuente/padres, snapshot readonly y no-store; integración de revocación                     |
| Comparar alcance/ciclos/precios distintos        | Alta / alto            | País/año/unidades/contexto exactos, vigencia y moneda sin conversión; incompatibilidad textual; no inferir stock             |
| Error monetario o doble conteo de préstamo       | Media / alto           | Fracciones BigInt, enteros seguros, tabla/saldo final, préstamo solo intereses/comisiones en TCO; tests manuales/invariantes |
| Tasa/reventa hipotética interpretada como oferta | Media / alto           | Campos vacíos, supuestos visibles, no CAT/cotización, sin proveedor; resultados negativos no prometen rentabilidad           |
| Consulta amplia o índice costoso                 | Media / medio          | 12 resultados/tipo, 2048 candidatos, 25 páginas con aviso; medir carga real y bloqueo del índice antes de staging            |
| URL compartida revela importes elegidos          | Media / medio          | Aviso junto a escenarios, sin PII solicitada ni persistencia; compartir es explícito                                         |
| Tabla extensa inaccesible en móvil               | Media / medio          | Scroll contenido/teclado, encabezados/caption/estados textuales, 390/1440 y axe; revisión manual ampliada pendiente          |

[Pruebas, costos y rollback](TOOLS_PHASE15.md).

## Fase 16 · interacción y multimedia

| Riesgo                                                     | Probabilidad / impacto | Control / límite pendiente                                                                                                        |
| ---------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Asesor confunde coincidencia con recomendación             | Media / alto           | Extractos/citas, límites léxicos declarados, sin inferir precios/ganadores y abstención; sin generador                            |
| Evidencia retirada o borrador expuesto                     | Media / alto           | Reproyección pública actual, fuentes/padres, snapshot readonly y no-store; revocación probada                                     |
| Abuso de consultas o votos por nuevas sesiones             | Alta / medio           | Contadores atómicos globales/sesión, pausa Operación, cookies funcionales; encuesta no representativa ni antifraude absoluto      |
| Seguimiento de video antes de permiso                      | Media / alto           | Cero iframe/source/track antes de aceptar, permiso por reproductor, desmontaje y whitelist; proveedor tras permiso puede rastrear |
| Ranking sin criterio o metodología retrospectiva inventada | Media / alto           | Campos versionados, error QA/guard y aviso histórico; fuentes/fecha explícitas                                                    |
| Almacenamiento sin permiso o retirada incompleta           | Media / alto           | Favoritos opt-in/IDs locales/borrar; cookie y votos borrables, sin IP/correo/preguntas en tablas                                  |
| Sesiones expiradas conservadas físicamente                 | Media / medio          | Script de limpieza y pruebas cascade; cron gestionado pendiente, expiración no equivale a borrado físico                          |
| Newsletter engañoso o alta sin autorización                | Media / alto           | API 503 antes de almacenar/enviar, sin formulario activo; contrato doble opt-in y baja, proveedor/remitente/privacidad pendientes |
| Rendimiento real de iframe externo desconocido             | Media / medio          | Sin precarga, lazy/ratio, fixture mide política de carga; probar proveedor autorizado y hosting en staging                        |
| Logs/avisos de hosting no revisados                        | Media / alto           | App no guarda PII de consultas; política de infraestructura y responsable deben verificarse antes de producción                   |

[Pruebas, costos y rollback](COMMUNITY_PHASE16.md).

## Fase 17 · monetización y analítica

| Riesgo                                             | Probabilidad / impacto | Control / límite                                                                                                         |
| -------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Influencia comercial oculta                        | Media / alto           | Etiquetas, afiliación versionada/QA, permisos comerciales separados; no modificar scoring/revisión                       |
| CLS o publicidad intrusiva                         | Media / alto           | Dos reservas fijas, texto sin scripts/iframes/autoplay/overlays; geometría y CLS de reemplazo 0 en 390/1440              |
| Seguimiento sin permiso o fuga de búsquedas/PII    | Media / alto           | Opt-in propio, GPC/DNT, enums estrictos, sin URLs/referrer/IP/form values, sin terceros activados                        |
| Carrera al retirar consentimiento                  | Media / alto           | Cola cliente, revalidación/bloqueo servidor y cascade; endpoint de borrado fuera de pausa/cuota                          |
| Contactos sin aviso o reutilización para marketing | Media / alto           | Recepción cerrada por defecto, aviso versionado/checkbox específico, administración privada, sin vincular a analítica    |
| Datos expirados conservados en backups/base        | Media / alto           | Limpieza preparada y retirada inmediata base activa; cron/política de backups/logs deben verificarse antes de producción |
| Métricas confundidas con tráfico total o ventas    | Alta / medio           | Solo cohortes consentidas, intentos definidos, sesiones no personas, ingresos/CTR/CWV desconocidos                       |
| Spam o telemetría falsificada                      | Alta / medio           | UUID/idempotencia, cuotas globales/sesión y pausa; sin garantía de humanos o antifraude basado en IP                     |
| Pérdida del secreto de borrado comercial           | Media / medio          | Mostrar código, sin persistencia en navegador/analítica, contacto de privacidad como vía alternativa                     |
| Carga y contención PostgreSQL no medidas           | Media / medio          | Índices/techo inicial y retención; medir panel/contadores/limpieza/vacuum en staging, sin afirmar capacidad productiva   |

[Pruebas, costos y rollback](MONETIZATION_PHASE17.md).

## Fase 18 · riesgos de lanzamiento

| Riesgo                                     | Estado y control                                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Excepción expone secreto/PII (F18-01)      | Corregido con metadata cerrada y seis regresiones; no stack/mensajes arbitrarios                  |
| Dependencia crítica shell-quote            | Parche compatible aplicado; última auditoría autorizada sin críticos conocidos                    |
| Zod alto / minimatch moderado              | Abiertos, bloquean aprobación de lanzamiento; no se fuerza cambio mayor sin evaluar               |
| Lovable muestra base anterior              | Fases no enviadas a main; preservar asset remoto y autorizar entrega, BD alojada aparte           |
| RTO/PITR o rollback productivo no ensayado | Ensayo local real acotado; proveedor/región/cifrado/medios/release anterior pendientes            |
| Restore resucita bajas/licencias/PII       | Mantener restauración cerrada; reconciliar journal de bajas externo no configurado antes de abrir |
| CI/worker remoto no compatible             | Artefacto en Node local probado; CI remoto y runtime elegido requieren staging real               |

[Auditoría y checklist](RELEASE_AUDIT_PHASE18.md).
