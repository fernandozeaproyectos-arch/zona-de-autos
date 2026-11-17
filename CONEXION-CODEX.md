# Conexión desde Codex

> Actualización: el usuario volvió a solicitar RSS. La nueva implementación y su activación pendiente están en [RSS-OPERACION.md](RSS-OPERACION.md). Las referencias siguientes a la retirada de RSS describen la versión anterior.

Este cambio está preparado sobre `release/phase18-review-20261105`, la rama que contiene el portal y el backend. `main` contiene una página vacía. Subir código a Git no confirma que Lovable lo haya publicado: hay que verificar el endpoint en el dominio público.

El servidor ya dispone de una integración que utiliza `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`, suministradas internamente por Lovable Cloud. No hay que extraer esas claves ni añadir variables `ZONA_SUPABASE_*`. El conector añade acceso autenticado a ese backend en `/api/cloud-operations`; no necesita una Edge Function.

## Configuración pendiente

1. Mantener el mismo secreto `ZONA_OPERATIONS_TOKEN` en Lovable y Codex (mínimo 32 caracteres). Ya fue configurado por el usuario; la igualdad de ambos valores se verifica solo al conectar.
2. En Codex, permitir `zonadeautos.com` en dominios adicionales y en los dominios autorizados del secreto. Mantener los dominios existentes. El dominio `zona-de-autos.lovable.app` redirige a este dominio; el cliente no reenvía tokens en redirecciones.
3. Añadir en Codex la variable `ZONA_OPERATIONS_ORIGIN` con `https://zonadeautos.com`.
4. Desplegar estos cambios en el proyecto/rama que ejecuta el portal. El repositorio no contiene un flujo automático de despliegue; si Lovable no publica al sincronizar la rama, hay que usar su control de publicación.

## Verificar desde Codex después del despliegue

```sh
node scripts/cloud-operations.mjs
```

Debe devolver `ok: true` y `backendConfigured: true`. Esto confirma la configuración; una consulta posterior comprueba acceso real a la base de datos.

Crea fuera de Git un archivo JSON:

```json
{"action":"select","table":"articles","limit":5}
```

```sh
node scripts/cloud-operations.mjs /ruta/al/archivo.json
```

Permite `select`, `insert`, `update`, `delete` en `articles`, `sources`, `companies`, `company_aliases`, `people` y `rankings`. Actualizar y borrar exige `id` y `confirm: true`; insertar y actualizar exige un objeto `data`. No permite modificar roles ni ejecutar SQL libre. Las columnas y restricciones siguen siendo las del esquema real. No imprime claves ni errores internos del backend.

La redacción ahora se realiza con la IA de Codex en este chat, seguida de publicación mediante `insert` o `update`. La antigua acción `generate` y el endpoint de ingesta responden HTTP 410 tras desplegar esta versión: no llaman a la IA de Lovable ni ejecutan RSS. No elimines `LOVABLE_API_KEY`, ya que podría usarse para otras funciones del proyecto.

Los artículos deben conservar fuentes, fechas reales, una entradilla, párrafos legibles, subtítulos útiles e imágenes correspondientes al tema. No presentar una reescritura de una noticia existente como una noticia nueva. Las imágenes de portada deben revisarse visualmente antes de publicar.

No hay un programador de tareas de Codex disponible en esta sesión. No se ha configurado ni verificado que Codex redacte automáticamente cada treinta minutos. El antiguo trabajo de Lovable puede seguir intentando invocar la ruta retirada, pero no generará artículos con esta versión.

## Pruebas locales

```sh
node --experimental-strip-types --test scripts/cloud-operations.test.mjs
```
