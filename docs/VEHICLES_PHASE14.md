# Fase 14 · Base de datos de marcas y modelos

Fecha: 2026-11-04, America/Bogota. Solo esta fase. Se inspeccionaron estado Git, AGENTS.md, `/docs`, CMS/QA, publicación, relaciones, rutas, base de datos, pruebas y CI antes de editar. El Prompt 13 quedó inspeccionado; el usuario cambió la fase activa a Prompt 14 antes de implementar SEO. No se da por terminada la fase 13.

## Resultado y alcance real

Catálogo vacío por defecto, administrable desde `/admin` → Vehículos. Jerarquía persistente **marca → modelo → generación → versión**; revisiones y decisiones inmutables, fuentes/licencias versionadas, años, datos técnicos, equipamiento, galería, precios por país y noticias vinculadas. No se importaron catálogos comerciales, logos de fabricantes, especificaciones, precios ni disponibilidad reales sin fuentes autorizadas. No hay proveedor, scraping, feed comercial ni stock conectado. Los ejemplos sintéticos existen exclusivamente en tests con base `_test` y se eliminan con su esquema.

Se conserva el stack React/TypeScript/TanStack Start y PostgreSQL. No se añaden dependencias, servicios o secretos. Se conservan portada, ocho áreas, logotipo oficial, CMS, QA humano, RSS y límites operativos anteriores. La revisión de fichas es una acción editorial explícita; no forma parte de la publicación automática de artículos ni genera artículos.

## Modelo y validación

| Entidad               | Datos y garantías                                                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identidad de vehículo | ID, nivel, padre, slug y propietario. Nivel/padre/slug inmutables; unicidad de slug entre hermanos y marcas raíz. Trigger rechaza jerarquía inválida. No fusionar generaciones/versiones por nombre parecido  |
| Revisión              | Nombre y evidencia; resumen opcional y evidencia; años inicial/final; años modelo explícitos para versiones; especificaciones, equipo, precios y galería. Autor, número y motivo de cambio. Sin sobrescritura |
| Fuente                | URL HTTPS sin credenciales o parámetros típicos de secretos, título, licencia, evidencia de permiso, comprobación, expiración y autorización. Revisiones inmutables, puntero vigente y versión optimista      |
| Evidencia             | ID de revisión de fuente, ubicación del dato (página/tabla/sección) y timestamp de observación. Obligatoria para cada dato afirmado, incluso cero o false                                                     |
| Revisión editorial    | Publicar/rechazar/retirar con cuenta vigente y motivo. Publicar exige persona distinta de quien creó la revisión, evidencia vigente y padres públicos verificables                                            |
| Relación con noticias | `vehicleIds` opcional en documento CMS y enlaces inmutables por revisión de artículo; solo la edición publicada alimenta fichas públicas                                                                      |

Rangos: años enteros 1886–2100, intervalos coherentes, fechas reales y sin observaciones futuras (tolerancia de reloj de 60 segundos). Especificaciones tipadas y acotadas, claves/unidades de un catálogo explícito. Potencia kW, torque Nm, 0–100 km/h en segundos, velocidad km/h, consumo L/100 km o kWh/100 km, autonomía km, batería kWh, dimensiones mm, plazas/airbags enteros, ABS/ESC/AEB booleanos y textos para motorización/transmisión/tracción. No se convierten unidades automáticamente. Consumo y autonomía afirmados requieren ciclo/condiciones; no se equiparan WLTP/EPA/ciclo no especificado.

Especificaciones, equipamiento, precios y años modelo pertenecen a una **versión concreta**. No se heredan a todos los modelos o generaciones. Cada dato puede acotarse por país y año modelo; un alcance no especificado se muestra así, no significa “válido para todos”. Si hay años modelo declarados, el dato no puede apuntar a otro año. La validación no sustituye la lectura técnica de la fuente; el revisor sigue siendo responsable de significado, condiciones, licencia y país correctos.

`null` o colección vacía significa no disponible; número 0 y booleano false son datos distintos y requieren fuente. Equipo distingue de serie, opcional, no ofrecido según fuente y desconocido. Año final desconocido no confirma producción actual. No hay campo de inventario ni inferencia de disponibilidad comercial a partir de un precio o año.

## Precios y vigencia

Importe en **unidades menores enteras**, moneda explícita y país; no flotantes ni conversión de divisas. MXN/USD/COP usan centavos y CLP no tiene decimales según Intl. Monedas habilitadas: MXN, COP, USD, CAD, EUR, ARS, CLP, PEN, BRL, UYU y CRC. Países habilitados: MX, CO, US, CA, ES, AR, CL, PE, BR, UY, EC, CR y PA. Es una lista inicial soportada, no afirmación de presencia comercial.

Cada referencia tiene condiciones, año modelo opcional, fecha inicial, final opcional y evidencia. No se aceptan precios con la misma condición/país/moneda/año y periodos superpuestos. Distintas condiciones documentadas pueden coexistir; no mezclar contado, financiación, bonos o impuestos sin explicarlos. Cambiar moneda desde el editor vacía el importe y exige volver a documentarlo; no reinterpreta silenciosamente el número.

| Presentación              | Regla                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------- |
| No disponible             | Importe null; ausencia de precios muestra estado vacío                                                  |
| Precio anunciado a futuro | Fecha inicial posterior al día de referencia                                                            |
| Precio histórico          | Fecha final anterior al día de referencia; se conserva en la ficha/revisiones                           |
| Vigencia no confirmada    | Sin fecha final documentada o sin observación en los últimos 30 días                                    |
| Vigente según fuente      | Dentro del periodo explícito, observación de los últimos 30 días y fuente verificable/actual/autorizada |

Contrato de estas fechas de vigencia: días UTC inclusivos, indicado en editor y ficha. Antes de ingresar una tarifa real, confirmar/normalizar el periodo y sus condiciones a este contrato; no inferir vigencia por país o fecha de consulta. Los timestamps originales de evidencia se conservan y se presentan en America/Bogota; precios no demuestran stock ni oferta final de concesionario. Recibos de IA y contabilidad operativa no se mezclan con precios de vehículos.

## Flujo editorial y permisos

1. Revisor registra fuente, licencia, permiso y fecha de comprobación. Sin evidencia autorizada no se publica una ficha. No se descarga el documento desde esta app.
2. Redactor/colaborador crea/edita sus borradores; revisores pueden editar el catálogo. Una ficha ya publicada requiere revisor para editar. La identidad y jerarquía no se mueven al editar.
3. Añadir nombre, años/datos y evidencia por dato. Galería usa imágenes ya registradas en CMS, con licencia, alt y atribución; no admite videos, IDs inexistentes ni carga de archivos simulada.
4. Guardar crea revisión, conserva la anterior publicada y registra motivo. El formulario permite seleccionar una evidencia común y aplicarla **explícitamente** a los datos solo si la fuente los respalda todos. La API conserva evidencia individual por atributo. Cambios sin guardar deshabilitan la revisión para evitar aprobar un documento distinto del visible.
5. Otra persona revisora publica; el servidor comprueba rol real, versión, autor independiente, evidencias actuales, imágenes y padres públicos. Publicar padre antes de hijo. Rechazar conserva historial y una edición pública anterior; retirar elimina el puntero público de la ficha y oculta descendientes dependientes.
6. Historial del panel muestra documentos anteriores y decisiones con motivos/revisores. Revisar/revocar/renovar fuente crea nueva versión; una renovación no reactiva automáticamente datos antiguos. Actualizar evidencias y volver a revisar las fichas dependientes.

El chequeo de fuentes y ancestros se realiza también al leer. Si una fuente expira, se revoca o cambia su revisión, la ficha y sus descendientes dejan de mostrarse hasta nueva verificación. Los borradores nuevos no modifican la edición pública anterior. Las lecturas públicas usan snapshot de BD y no-store para aplicar retiradas en la siguiente petición; no hay CDN que pueda seguir sirviendo una ficha revocada desde esta aplicación. La lectura conjunta de entidades/ancestros/fuentes evita consultas por tarjeta.

## Rutas y vínculos

- `/vehiculos`: catálogo de hasta 100 fichas publicadas recientes, filtrado por verificabilidad; sin datos muestra estado vacío, nunca ejemplos.
- `/vehiculos/$id`: ficha por ID estable con breadcrumbs, galería, hijos verificados, años modelo, especificaciones/desempeño/consumo/seguridad, equipamiento, precios, fuentes y noticias.
- Padres muestran sus hijos publicados y hasta seis noticias recientes vinculadas a sí mismos o descendientes verificables. No se enlazan entidades ocultas.
- El editor de artículos permite seleccionar vehículos. Los enlaces públicos proceden exclusivamente de `published_revision_id`: editar vínculos en un borrador no altera la noticia ni la ficha pública hasta revisión y publicación real del artículo. La QA vigente del CMS sigue siendo obligatoria.
- Vincular una noticia no certifica sus afirmaciones ni sincroniza fuentes de catálogo con fuentes CMS. Si cambia un dato factual usado en una noticia, el equipo debe corregir/revisar también esa noticia; no se reescribe automáticamente.
- Footer enlaza el catálogo; no se añadió un noveno elemento al menú de ocho áreas ni se saturó la cabecera móvil. Artículos con vínculos publicados enlazan de vuelta a fichas públicas.
- Borradores, fichas retiradas/sin derechos y padres ocultos: 404; fallo de BD: 503; sin configuración: estado vacío honesto. Nuevas rutas llevan noindex/follow provisional. No se implementaron canonical/sitemap/estrategia SEO de Prompt 13 en esta fase.

API privada (sesión/CSRF/autorización servidor): GET/POST `/api/cms/vehicles`, GET `/api/cms/vehicles/:id`, POST `/api/cms/vehicles/:id/review`, POST `/api/cms/vehicles/sources`. Listas del panel acotadas a 200 fichas/fuentes y 500 padres visibles para esa cuenta; historial detallado al abrir. Proyección pública omite usuarios, notas privadas de permiso, contraseñas, borradores y decisiones internas.

## Migración y archivos

`0012_vehicles.sql` es aditiva y está aplicada únicamente a desarrollo local y esquemas de prueba. No edita 0001–0011 ni cambia tablas productivas. Tablas: `vehicle_entities`, `vehicle_sources`, `vehicle_source_revisions`, `vehicle_revisions`, `vehicle_records`, `vehicle_revision_sources`, `vehicle_reviews`, `vehicle_article_links`. FKs, unicidad, índices, triggers de inmutabilidad y jerarquía, privilegios PUBLIC revocados. Unicidad de NULL usa PostgreSQL >=15; pruebas sobre PostgreSQL 18.6 existente.

Nuevos: migración 0012; `src/features/vehicles/{model.ts,visibility.server.ts,service.server.ts,public.server.ts,functions.ts}`; `src/components/cms/vehicle-manager.tsx`; `src/components/site/vehicle-page.tsx`; `src/routes/vehiculos.index.tsx` y `vehiculos.$id.tsx`; `src/test/vehicles-model.test.tsx`; `tests/vehicles.integration.test.mts`; `tests/helpers/{vehicle-fixture.mjs,vehicles-browser.mjs}`; este informe.

Modificados: `src/features/cms/{model.ts,service.server.ts,http.server.ts}` para relaciones/API; `src/features/magazine/{model.ts,public.server.ts}` para links/proyección; `src/components/cms/{cms-panel.tsx,article-editor.tsx,cms.css}`; `src/components/site/{article-page.tsx,site-shell.tsx,magazine.css}`; `src/server.ts` para no-store del catálogo; `src/routeTree.gen.ts` regenerado por Vite (no editado a mano); `scripts/check-magazine.mjs`; `.github/workflows/ci.yml`; documentación ARCHITECTURE, DATABASE_SCHEMA, EDITORIAL_WORKFLOW, IMPLEMENTATION_PLAN, DECISIONS, RISK_MATRIX, AUDIT_LOG y VALIDATION. Package/lockfile no cambiaron durante esta fase; el checkout conserva modificaciones previas de otras fases.

## Comandos, pruebas y resultados

- Inspección con `git status --short`, `rg --files`, lecturas de AGENTS, `/docs`, modelo CMS, publicación/QA, rutas, migraciones, componentes y tests. Habilidad cloud runtime y estado de entorno consultados; sin credenciales/proveedores autorizados nuevos. No se solicitaron ni imprimieron secretos.
- PostgreSQL local inicialmente no escuchaba. `node scripts/cms-local-db.mjs` recuperó metadatos obsoletos del proceso y reinició preservando archivos de datos. Credenciales privadas fuera del checkout.
- Prettier aplicado a archivos de esta fase. `npm run test`: **81 pruebas** unitarias/componentes correctas, incluidas seis nuevas de tipos/evidencia, años/fechas, vigencias, solapamientos, monedas/null/cero y catálogo vacío.
- `node --env-file=<archivo privado> tests/vehicles.integration.test.mts`: **11 casos** correctos contra PostgreSQL real. Jerarquía servidor/SQL, roles reales, revisión independiente, snapshots, conflictos, historial, vínculos a noticia con QA real, expiración, medios inexistentes, revocación/renovación sin reactivación, privacidad, retirada, sesión y CSRF. Esquema temporal eliminado.
- Regresiones PostgreSQL: CMS 14, portada 11, RSS 14, eventos 8, fichas factuales 9, glosario 9, QA 9 y operación 13, correctas.
- Navegador local Playwright/Chromium/axe en `scripts/check-magazine.mjs`, incluido nuevo helper de vehículos; modo `--vehicles-only` disponible para repetir el flujo nuevo. Galería con PNG sintético servido por interceptor **solo de test**; alta/edición real por CMS, rechazo de autoaprobación, aprobación de otra cuenta, dato 0 frente a null y false, precio vigente/histórico, noticia↔ficha y revocación con 404. Ficha/CMS a 390/1440 px sin desbordamiento; axe en alcance WCAG configurado sin infracciones. Capturas e inspección visual móvil en `/workspace/artifacts/zona-de-autos/phase14/`, fuera del checkout. La prueba no verifica fotos comerciales ni proveedor externo.
- `tsc --noEmit`, `npm run lint` y `npm run build`: validación local de tipos/estilo/cliente/SSR. Se conservan seis advertencias previas Fast Refresh y advertencias preexistentes de plugin/deprecación en build. Build no es despliegue.
- `node tests/infrastructure.test.mts` (3), `node tests/navigation.test.mts` (2), `scripts/migrate.mjs --check` (12 archivos) y `git diff --check`: controles complementarios.
- `node --env-file=<archivo privado> scripts/migrate.mjs --cms --confirm=development`, repetido: correcto dos veces, sin semillas de vehículos ni precios. Nunca se ejecuta contra producción.

Comprobación final de desarrollo: 12 migraciones y **0 usuarios, artículos, vehículos, fuentes de vehículos, revisiones de vehículos y vínculos de vehículos**. No quedaron semillas comerciales ni fixtures de las pruebas. El recorrido completo de revista y vehículos terminó correctamente después de la validación focalizada.

Hallazgos corregidos durante validación: sintaxis de la expresión CASE del nuevo trigger (antes de aplicar a desarrollo); mock anterior del editor sin catálogo causaba error asíncrono (lectura defensiva, sin ignorar errores de test); nombres de componentes de ruta para reglas de hooks; enlace nuevo que desbordaba cabecera móvil (trasladado al footer); select de evidencia con nombre accesible explícito y selector de precio histórico precisado. Se repitieron las pruebas afectadas. No se dispensaron permisos, derechos ni QA para hacerlas pasar.

## Aceptación y riesgos restantes

| Criterio                           | Evidencia local                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Datos validados/versionados        | Schema tipado, constraints/FKs, revisiones/decisiones inmutables, pruebas de conflictos y revisión independiente                           |
| Fichas enlazan noticias            | Prueba PostgreSQL y navegador ida/vuelta; vínculos de edición pública, sin filtración de borradores                                        |
| No inventar precios/disponibilidad | Catálogo de desarrollo sin filas reales, sin importación/proveedor; null explícito, vigencias visibles y fixtures solo en esquema temporal |

Riesgos: revisión humana no certifica la exactitud o licencia de un documento externo; este código no lo descarga ni verifica con fabricante. Periodos UTC deben normalizarse antes de ingresar tarifas locales; 30 días es regla editorial conservadora, no garantía comercial. Falta corpus real, precios/fuentes autorizados, calibración por país, política de retención, paginación/búsqueda avanzada para catálogos grandes y prueba de carga de hosting real. Las consultas públicas no-store favorecen retirada inmediata frente a caché; medir antes de escalar. No se atribuye disponibilidad, seguridad certificada o stock a la ausencia de datos.

Costo adicional contratado: ninguno; se usa PostgreSQL existente, sin IA ni búsquedas pagadas. Crecimiento depende de revisiones/medios externos registrados; no hay factura o cotización nueva verificada. Configurar backups/retención y permisos SQL restringidos en staging antes de operación externa.

## Rollback

Detener edición/revisión del catálogo y respaldar BD. Preferir corrección aditiva hacia delante. Para revertir UI/servidor, deshabilitar rutas/pestaña/links de vehículos conservando tablas, revisiones y asociaciones. No ejecutar DROP/DOWN ni limpiar datos para revertir. Código previo con schema estricto podría rechazar documentos CMS que contengan `vehicleIds`: conservar compatibilidad o mantener esas ediciones deshabilitadas mientras se corrige; no reescribir revisiones históricas. Antes de reanudar, comprobar fuentes/padres/medios y vínculos públicos. Publicación de artículos conserva QA y controles operativos. Ningún despliegue, push, migración destructiva o cambio de producción en esta entrega.
