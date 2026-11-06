# Entrega de base de datos a Lovable · 2026-11-05

Solicitud: entregar una base importable que reúna lo realmente implementado a través de los prompts 1–18. Alcance: empaquetado y validación local; sin cambiar la aplicación, importar remotamente, migrar proveedores ni desplegar. Se inspeccionaron README/AGENTS/docs, migraciones, autenticación, conexión y runners antes de preparar la entrega.

## Entregables y decisiones

- `database/lovable-import/01_IMPORTAR_ZONA_DE_AUTOS.sql`: importación acumulada, transaccional y repetible; mismas 16 migraciones/checksums. Rechaza tablas sin historial, checksum alterado e historial futuro desconocido.
- `02_VERIFICAR_IMPORTACION.sql`, `manifest.json` y copias exactas de las migraciones: inventario y validación posterior.
- `LEEME_IMPORTACION.md` y `PROMPT_PARA_LOVABLE.md`: pasos, configuración privada, bootstrap, mapa por fase, rollback, costos, límites y texto listo para entregar.
- `VALIDACION_LOCAL.json`: evidencia del importador en PostgreSQL real, no evidencia de despliegue remoto.
- `scripts/package-database.mjs`: generación reproducible desde las migraciones originales; no modifica esas migraciones.
- `scripts/check-database-package.mjs`: ensayo con tres bases `_test` locales temporales y un rol temporal, limpieza al terminar; nunca admite un destino remoto/producción.

Se eligió SQL PostgreSQL, conservando el stack y los 73 objetos de tabla reales (incluido ledger), sin inventar un esquema alternativo para cada prompt. Fase 10 no implementada; fases de diseño/pruebas no generan por sí mismas tablas. El ZIP no lleva contenido ni credenciales; sí semillas válidas de categorías/módulos/políticas de las migraciones originales.

Para su uso posible con Supabase/Lovable se añade RLS a todas las tablas del paquete y revocación de acceso público a tablas/secuencias/funciones propias. Sin políticas de navegador. Se preserva autorización de servidor y autenticación CMS actual; conexión propietaria/BYPASSRLS privada necesaria. No se alteran objetos de otros proveedores ni privilegios predeterminados globales. Las operaciones/comunidad/analítica quedan pausadas solo al primer import; datos/configuración existentes no se reinician al repetir. El endurecimiento es parte del importador y no cambia los checksums originales; futuras tablas necesitan revisión equivalente.

## Comandos y resultados

```sh
node scripts/package-database.mjs
node --env-file=/workspace/.onboarding-tools/cms-runtime/development.env scripts/check-database-package.mjs --confirm=development
node_modules/.bin/prettier --check scripts/package-database.mjs scripts/check-database-package.mjs database/lovable-import/*.md database/lovable-import/*.json docs/DATABASE_HANDOFF_LOVABLE.md
```

El archivo privado de variables no está en el repositorio ni en el paquete. PostgreSQL local estaba detenido: `node scripts/cms-local-db.mjs` recuperó metadata de un proceso zombie confirmado y arrancó el volumen existente sin borrar datos. Se corrigió en la verificación SQL `rss_feeds.status` por su columna real `state` antes de entregar. En la primera prueba se detectó un uso incorrecto del helper de lectura pública; se corrigió el orden de argumentos y se exige ahora `status=found` y título esperado, sin aceptar un resultado de error como éxito.

Ocho grupos de aceptación, PostgreSQL **18.6**, resultado final en `VALIDACION_LOCAL.json`:

1. Importación nueva equivalente a las migraciones originales en columnas, restricciones, índices, triggers y funciones; 16 checksums idénticos.
2. 73 tablas con RLS; mismas semillas, cero cuentas/artículos/feeds iniciales y pausas seguras.
3. Bootstrap/login real, creación y edición persistente de borrador, denegación por rol, revisión explícita en fixture aislada, publicación/lectura pública y revisiones inmutables.
4. Reimportación y runner original conservan cantidades de todas las tablas, pausas cambiadas por operador y una tabla ajena al proyecto.
5. Rol sin privilegios no puede leer filas privadas aunque reciba SELECT ni insertar usuarios; sin grants de tablas a PUBLIC/anon/authenticated.
6. Checksum alterado e historial de versión futura rechazados sin perder artículos.
7. Tablas previas sin ledger rechazadas, datos previos conservados y ledger no creado tras rollback.
8. Fallo deliberado a mitad de import revierte DDL/migraciones anteriores de la transacción, conservando las tablas que ya existían.

Las bases temporales y el rol se eliminan al terminar. La base de desarrollo y la web no reciben cambios de esquema/datos. Las pruebas funcionales descritas corresponden al importador; las pruebas de fase 18 anteriores se consultan en su informe, no se presentan como repetidas aquí.

## Comprobaciones de entrega

También se actualizaron `docs/DATABASE_SCHEMA.md` y `docs/AUDIT_LOG.md` para enlazar esta entrega. No se modificaron dependencias, código de producto ni las migraciones originales. Se ejecutaron `node --check` sobre ambos scripts y Prettier sobre los archivos nuevos/documentación: correctos. Se regeneró el paquete en una carpeta temporal y se compararon los SQL, manifiesto y copias de migraciones byte por byte: coincidentes. El ZIP se creó con `python3`/`zipfile`, se verificó su integridad CRC y se comparó el SHA-256 del SQL empaquetado con el manifiesto. No se repitió compilación de producto, que no cambió; este trabajo verifica exclusivamente la importación y su compatibilidad con los servicios existentes.

## Riesgos, costos y pendientes

No se han verificado el editor SQL de Lovable, PostgreSQL remoto, secretos/TLS, permisos propietarios, backups/PITR, runtime TCP o despliegue remoto. Un import correcto no asegura que Lovable esté ejecutando la rama completa ni conecta el servidor automáticamente. Cambiar framework/autenticación/hosting requiere otra autorización; no se incluye esa migración.

No hubo nuevas dependencias, consumo IA, servicios contratados ni tráfico a fuentes; costos nuevos cero, excepto el entorno local ya disponible. Estimar hosting/BD/backups según proveedor/plan autorizado. No se activan datos personales, analítica, contactos comerciales o proveedores. Las vulnerabilidades pendientes de fase 18 mantienen el NO-GO de producción. El rollback de import fallido es transaccional; no se entrega un script de borrado ni se garantiza recuperación remota no ensayada.
