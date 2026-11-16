# Conexión desde Codex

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

La acción autenticada `generate` ejecuta el nuevo motor de noticias web. El endpoint `/api/public/ingest` conserva su autenticación para reutilizar el trabajo programado de treinta minutos; ahora ejecuta generación web y no RSS. La programación se realiza en el servidor de Lovable, no manteniendo abierto este chat. La configuración previa figura como programada en el registro de migración; su ejecución real en producción debe verificarse en Jobs. No se ha creado un segundo programador ni se ha confirmado una ejecución periódica solo por subir este código.

El motor necesita el secreto interno `LOVABLE_API_KEY`, lee las webs de las fuentes activas, exige fecha de publicación de los últimos siete días, resume con IA en español, inglés y portugués, conserva la fuente y guarda la imagen antes de publicar. No inventa noticias cuando no encuentra novedades elegibles. Los errores quedan en la tabla `errors` con alcance `news_web`.

Ejemplo de ejecución desde Codex, guardado en un archivo JSON fuera del repositorio: `{"action":"generate"}`. El cliente permite hasta 150 segundos por ejecución. Modificar esquemas y desplegar funciones sigue requiriendo el mecanismo de despliegue de Lovable.

## Pruebas locales

```sh
node --experimental-strip-types --test scripts/cloud-operations.test.mjs
```
