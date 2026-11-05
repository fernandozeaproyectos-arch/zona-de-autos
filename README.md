# Zona de Autos

Revista automotriz con React, TypeScript y TanStack Start: CMS editorial con permisos de servidor, motor RSS trazable, catálogo, herramientas y funciones de comunidad. Conserva la conexión del proyecto con [Lovable](https://lovable.dev/projects/aeed9fd5-0c83-40c6-82e4-b673a5337026).

**Estado:** candidato local en validación de fase 18; no es un lanzamiento aprobado. No hay proveedores de generación IA, correo, publicidad externa o pagos activos. La configuración PostgreSQL ensayada es local; GitHub no aprovisiona ni transfiere una base de datos a Lovable.

## Desarrollo

Requisitos: Node 24.19, Bun 1.3.14, PostgreSQL compatible y variables seguras de desarrollo. No usar credenciales productivas en pruebas ni `VITE_*` para secretos.

```sh
bun install --frozen-lockfile
npm run dev
npm test
npx --no-install tsc --noEmit
npm run build
npm run lint
```

Copiar nombres de `.env.example` o `config/development.env.example` a un fichero local ignorado e introducir valores mediante un mecanismo seguro. `CMS_DATABASE_URL` solo en servidor. `CMS_TEST_DATABASE_URL` debe identificar una base aislada terminada en `_test`. No usar el helper local de `/workspace/.onboarding-tools` como servicio de nube o backup productivo.

## Operación y lanzamiento

- [Arquitectura](docs/ARCHITECTURE.md), [esquema](docs/DATABASE_SCHEMA.md) y [flujo editorial](docs/EDITORIAL_WORKFLOW.md).
- [Auditoría de fase 18](docs/RELEASE_AUDIT_PHASE18.md), [runbook](docs/RUNBOOK.md) y [checklist de lanzamiento](docs/LAUNCH_CHECKLIST.md).
- [Backups y recuperación](docs/BACKUP_RECOVERY.md), [variables](docs/ENVIRONMENT_VARIABLES.md) y [monitoreo](docs/MONITORING.md).

Las migraciones son aditivas, con ledger/checksum, confirmación de entorno y bloqueo de producción. Revisión humana de publicaciones obligatoria. No activar fuentes, licencias, publicidad, tratamiento comercial de datos, modelos IA, cuentas o despliegues sin las autorizaciones correspondientes.

## GitHub y Lovable

Hacer cambios aquí no los envía a GitHub. Un commit local tampoco actualiza Lovable. La rama conectada del proyecto es `main`; la entrega debe preservar los cambios remotos de logo/favicon y pasar revisión antes de un push o merge autorizado. No hacer force-push ni reescribir historia publicada. Un push a la rama conectada sincroniza el editor de Lovable y puede disparar automatizaciones: revisar su destino antes de aprobarlo. La conexión de base de datos alojada y sus migraciones requieren preparación aparte.
