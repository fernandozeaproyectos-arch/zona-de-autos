# Checklist y decisión de lanzamiento

Fecha: 2026-11-05, America/Bogota. **Decisión actual: NO-GO.** Hay evidencia local suficiente para revisar el candidato; no para declarar un lanzamiento aprobado.

## Verificado localmente

- [x] README/docs/AGENTS/commits/estado inspeccionados; cambios anteriores conservados y logo/favicon remoto incorporado al candidato.
- [x] Unitarias e integración completas, flujos de navegador, permisos, RSS/parsing, deduplicación, trazabilidad, revisión/publicación, SEO y accesibilidad ejecutados.
- [x] Generación/regeneración se abstiene/bloquea sin proveedor; no se simula IA operativa. Asesor extractivo con citas probado.
- [x] F18-01: datos sintéticos privados ya no se registran/reenvían en diagnósticos; regresiones añadidas.
- [x] Consulta de dependencias autorizada expresamente: eliminado aviso crítico compatible y otras transitivas, sin cambiar framework.
- [x] Dump/restore real a bases aisladas, 73 tablas/secuencias, historial/permisos/evidencia, pausa/cola y publicación única recuperados.
- [x] Artefacto compilado probado localmente, separación de secretos sintéticos, roundtrip/rollback del mismo candidato y configuración ensayados.
- [x] Capturas, logs, hashes y alcance/no-cobertura documentados; sin fixtures en desarrollo ni producción.

## Bloqueos pendientes (no marcar por inferencia)

- [ ] Resolver o evaluar con mitigación validada el aviso **alto de Zod 3** y moderado de minimatch. Sin cero crítico conocido no se presume cero vulnerabilidades. No se forzaron saltos mayores de validación/globbing.
- [x] Candidato local versionado en `release/phase18-review-20261105`, con merge que conserva logo/favicon de main.
- [ ] Autorización específica para subir/fusionar en rama conectada a Lovable. El trabajo local no se ha enviado automáticamente.
- [ ] Destino real de staging/hosting, runtime y conexión PostgreSQL/TLS/secrets comprobados; no se eligió/migró proveedor.
- [ ] Datos/fuentes/licencias autorizados y contenido editorial real. No lanzar un medio con noticias de ejemplo o vacíos como si ya estuviera operativo.
- [ ] Backups gestionados/PITR/cifrado/IAM/medios y restauración con datos/volumen reales; artefacto anterior aprobado y rollback de proveedor. El ensayo local no los sustituye.
- [ ] Reconciliación de bajas/revocaciones posteriores al snapshot, retención/backups/logs y cron de limpieza; no reactivar PII/licencias antiguas tras restore.
- [ ] Scheduler/monitor/guardia/canales y responsables reales, presupuesto y alertas operativas.
- [ ] Si se requiere generación de notas: proveedor/modelo, autorización, precios/budget, pruebas de hechos/citas/riesgo y revisión humana. No existe generador externo activo.
- [ ] Si se activa publicidad/PII/newsletter/pagos: autorización separada, responsable/aviso/contratos/licencias y consentimiento/retención probados. Permanecen apagados según su estado inicial.
- [ ] DNS/TLS/dominio canónico/indexación y pruebas de caché/WAF/carga/lectores de pantalla en staging.
- [ ] **Aprobación expresa del propietario para release/destino/despliegue y cualquier migración productiva**, después de revisar estos puntos.

## Formato de aprobación (plantilla no otorgada)

Registrar por separado: SHA/artefacto revisado, rama/destino, entorno, acciones permitidas, ventana Bogotá/UTC, estado de backup/restore, responsable y rollback. La aprobación de enviar nombres/versiones a registry.npmjs.org no cubre push a main, provisión de BD, pagos, cambios destructivos o producción.

Una autorización de sincronización de código con Lovable no convierte una base local en BD de nube ni autoriza activar recopilación de datos. Si siguen bloqueos, puede revisarse código/preview restringido; no anunciar lanzamiento productivo o cumplimiento completo.

Actualización 2026-11-05: subida de la rama de revisión autorizada y verificada en GitHub. La autorización no incluye merge en main, despliegue, conexión de BD alojada o activaciones productivas; esos puntos siguen pendientes.
