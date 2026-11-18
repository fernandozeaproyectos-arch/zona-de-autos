# Selección de blogs automotrices

Cambio solicitado por el propietario: centrar la búsqueda en blogs especializados, con prioridad para México, en lugar de fuentes institucionales o medios generalistas. No se cambian filtros temáticos, reglas de integridad, autenticación, cron ID 1 ni el mecanismo de segundo plano incorporado por Lovable.

## Selección activa

| País | Fuente | ID | Entrada almacenada |
|---|---|---:|---|
| México | Autodinámico | 111 | https://autodinamico.mx/ |
| México | Autos Actual | 112 | https://autosactual.mx/ |
| México | Autodesign | 126 | https://autodesign.mx/ |
| Argentina | Auto Test | 149 | https://autotest.com.ar/feed/ |
| Argentina | Parabrisas | 150 | https://parabrisas.perfil.com/feed |

Se reutilizan fuentes que ya se habían leído en las pruebas previas: las tres mexicanas en la ejecución de 50 candidatos y las argentinas en la revisión de Lovable. Esta modificación no constituye una nueva prueba en vivo de todos los feeds. No se presentan como cinco altas nuevas.

Se desactivaron en Cloud Expansión (122), AMDA (123), AMIA (124) y Renault México (107). Los cinco blogs quedan activos. Sus dominios son la lista de acceso de la política del servidor. El catálogo histórico de 50 candidatos se conserva; no se afirma que todos sean blogs funcionales.

La selección programada conserva la rotación con sitios mexicanos primero y el máximo de cinco publicaciones cada 30 minutos. `operations/run-rss-once.json` ahora apunta también a estos cinco blogs, sin ejecutar una publicación manual durante este cambio. Las notas existentes no se alteraron.

Publicar versión 13 en Lovable. El conector debe devolver `rssSourceFocus: "automotive-blogs-mexico-first"`; después comprobar el resultado de una ejecución programada. La activación en la base de datos ya se aplicó y está documentada en `operations/evidence/2026-11-18/RSS-BLOG-FOCUS.json`.

La elección de un blog no certifica una licencia ni una autorización sobre sus textos o fotografías. Esta política cambia la selección de fuentes, no concede derechos sobre contenido ajeno ni elimina controles de duplicados o calidad. Un feed sin material nuevo válido puede producir cero publicaciones.
