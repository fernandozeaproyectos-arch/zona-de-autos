# Monitoreo y guardias

Fecha: 2026-11-05, America/Bogota. El panel y registros PostgreSQL son reales localmente. No hay monitor externo, entrega de alertas o guardia gestionada configurados. En ausencia de ciclo, el panel debe mostrar que nunca corrió, no una salud ficticia.

| Señal                                     | Verificación / respuesta                                                                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Disponibilidad /, 404 y lectura publicada | Probe fuera de la app cada minuto propuesto, sin PII/cookies opcionales; ≥3 fallos consecutivos alertar. No instalado.                                                  |
| 5xx / latencia / conexión PG              | Medir por proveedor; no sustituir error por empty-success. SLO y volumen productivos desconocidos.                                                                      |
| RSS                                       | Fuentes autorizadas activas, lectura exitosa, ETag/304, errores/consecutivos, latencia y límites por host en panel. Encolar no acredita consulta.                       |
| Heartbeat de Operación                    | Último ciclo y estado/duración; ausencia o >2 intervalos sin señal se investiga. Scheduler gestionado pendiente.                                                        |
| Publicación                               | Cola/scheduled/fallos y ledger por revisión; ante duplicados/QA inválida pausar. Revisión humana y techo piloto no son cuota de noticias.                               |
| Costos IA                                 | Reservas/recibos reales y alertas de presupuesto; actualmente sin proveedor/consumo real. No registrar cifras simuladas como factura.                                   |
| Privacidad/recogida comercial             | Consentimiento opt-in, GPC/DNT, cero eventos sin permiso, expiración/limpieza diaria, bajas y backlog de borrado; administración limitada.                              |
| Backups                                   | Éxito/checksum/antigüedad, duración, restore mensual y alerta de fallo; ningún backup remoto activo verificado.                                                         |
| SEO                                       | Robots/noindex de preview, canonical/sitemap solo publicaciones autorizadas; revisar cambios de derechos y purga externa.                                               |
| Rendimiento                               | LCP/CLS de laboratorio como regresión, INP de campo desconocido. No usar datos de fixtures para prometer un SLO remoto.                                                 |
| Dependencias                              | Registro autorizado de nombres/versiones; resultados fechados y diff del lockfile. Persisten Zod alto y minimatch moderado; no ignorarlos para anunciar release segura. |

Logs: evento/correlación/duración y categorías/estados de excepción, sin mensajes/causas arbitrarios, payloads, correos, tokens o URLs de conexión. F18-01 conserva hooks y posiciones numéricas, no stack bruto. Acceso restringido y política de retención propuesta de 14 días, pendiente de plataforma. La telemetría opcional de lectores no es monitor técnico ni requisito para leer.

Responsables, canales de aviso, horario/guardia, escalamiento y presupuesto deben asignarse por el propietario antes de producción. No se enviaron mensajes de alertas a personas ni se abrieron cuentas externas durante la fase.
