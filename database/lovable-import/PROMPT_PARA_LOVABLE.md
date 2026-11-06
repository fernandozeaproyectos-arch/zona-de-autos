# Texto para copiar en Lovable

Necesito conectar ZonaDeAutos a su base de datos real, conservando la aplicación existente.

Repositorio: `fernandozeaproyectos-arch/zona-de-autos`. La aplicación completa está en la rama de revisión `release/phase18-review-20261105`; verifica primero qué rama y commit estás leyendo. La rama `main` anterior solo tenía el inicio/logo. No asumas que las dos ramas contienen la misma aplicación. No hagas merge ni despliegue de producción como parte de esta importación.

Te adjunto un paquete de PostgreSQL. Lee `LEEME_IMPORTACION.md` y revisa `manifest.json`. Contiene el esquema implementado de los prompts 1–18: 73 tablas, 16 migraciones, relaciones, índices, triggers, auditoría y configuración inicial. El prompt 10 de generación IA no está implementado; no lo simules. No contiene datos de prueba ni credenciales.

Trabaja en una base NUEVA de staging, separada de producción, dentro de los servicios ya autorizados. Si no existe ese recurso, informa lo que falta antes de contratar/abrir/migrar servicios. Ejecuta `01_IMPORTAR_ZONA_DE_AUTOS.sql` completo una sola vez y después `02_VERIFICAR_IMPORTACION.sql`. No ejecutes además las copias de migraciones. No borres tablas, no reinicies datos y no eludas errores de checksum. Informa versión de PostgreSQL, resultado, cantidad de tablas y migraciones. El paquete fue probado localmente en PostgreSQL 18.6; valida compatibilidad de tu instancia.

Conserva la integración Cloud que ya añadiste, pero no la confundas con el esquema CMS importado. `drizzle/schema.ts` está vacío: no ejecutes `drizzle-kit push` ni sincronizaciones destructivas desde ese archivo sobre esta base.

Mantén el backend TanStack Start/Node y su autenticación CMS existente con scrypt y roles de servidor. No reemplaces `cms_users` por Supabase Auth ni conectes las tablas privadas directamente desde el navegador. Las tablas tienen RLS sin políticas públicas: no deshabilites RLS ni agregues permisos/políticas de acceso anónimo para resolver un error. Configura `CMS_DATABASE_URL` como secreto SOLO DEL SERVIDOR con TLS `sslmode=verify-full` y rol propietario de los objetos del proyecto o rol de servidor con permisos/BYPASSRLS. No uses la clave anon ni variables VITE para ese secreto. Mantén `APP_ENV=staging`, `SEO_INDEXING_ENABLED=false` y fuentes externas desactivadas.

Comprueba que tu runtime soporte el backend actual y `pg` con TCP/TLS. Si no, informa el bloqueo concreto y prepara una propuesta separada; no simules persistencia ni expongas la BD. Crear el primer superadministrador requiere datos del propietario por un canal seguro y `node scripts/cms-bootstrap.mjs`; no establezcas contraseña de demostración ni insertes hashes manualmente. Retira los secretos de bootstrap al terminar.

Mantén operaciones/publicación, comunidad y analítica pausadas, y recepción comercial deshabilitada, como deja el importador. No actives IA pagada, newsletter, anuncios, terceros, fuentes sin licencia ni publicación sin revisión humana.

Valida y reporta: conexión de servidor real, login autorizado, creación/edición persistente de un borrador, historial disponible y denegación de permisos a usuarios no autorizados. Prueba la portada y rutas en vista previa con estados vacíos claros y logo oficial, sin inventar noticias ni precios. Indica cualquier fallo pendiente y no presentes un import SQL como prueba de que ya se desplegó la web. No publiques en producción; prepara los resultados para revisión.
