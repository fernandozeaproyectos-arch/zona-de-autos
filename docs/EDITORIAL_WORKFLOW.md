# Flujo editorial implementado · Fase 3

El CMS privado está en `/admin`. Persistencia y sesiones PostgreSQL reales se validaron en un entorno local aislado. No existe una integración desplegada de CMS, bucket, IA o fuentes comerciales. Consultar [CMS_PHASE3.md](CMS_PHASE3.md) para arranque, usuarios, permisos, comandos y límites.

## Roles

Superadministrador administra todo y protege la continuidad del último superadministrador activo. Administrador gestiona contenido y cuentas editor/redactor/colaborador. Editor revisa y controla todos los artículos, sin administrar cuentas. Redactor crea y edita borradores propios y registra fuentes pendientes/medios. Colaborador trabaja borradores propios, sin administrar registros de fuentes/medios. Ambos pueden enviarlos a revisión y retirar su envío a borrador. Ninguno puede aprobar, programar o publicar.

Los permisos se comprueban en servidor y se vuelven a leer de la BD en cada operación. Una identidad desactivada o una sesión vencida no tiene acceso. Los cambios de rol revocan sesiones. No hay usuarios públicos ni rol seleccionado por el navegador.

## Estados y versiones

`draft → requires_verification → approved → published → archived`.

Desde approved también se puede pasar a scheduled con una fecha futura. El procesador publica cuando vence, tras revalidar permisos, fuentes y revisión. Puede devolverse a draft para corregir; un artículo archivado puede restaurarse como borrador por un revisor. No se elimina historial.

Cada guardado inserta una revisión inmutable, con versión, autor, categoría, etiquetas, fuentes, bloques, actor y fecha. Los cambios de estado incrementan lock_version y registran auditoría. Una edición obsoleta devuelve conflicto 409. La numeración de revisiones es independiente de los cambios de estado.

Una edición nueva invalida la aprobación y cancela la programación. Si ya había una versión publicada, esa versión se conserva hasta publicar la revisión nueva o archivar. El selector de historial permite consultar ambas. «Publicado» es el estado persistido del CMS; la conexión con páginas públicas de artículos no forma parte de esta fase.

## Revisión

1. Crear un borrador con título, slug, autor y categoría; añadir texto estructurado y referencias.
2. Registrar fuentes autorizadas, atribuciones y licencias; la licencia declarada no reemplaza la comprobación humana. Los medios son URLs externas registradas, sin subida simulada.
3. Guardar y previsualizar; comprobar unidades, moneda, mercado, cifras, redacción y derechos.
4. Enviar a requiere verificación. Un editor/admin puede devolverlo a borrador o aprobar. La persona que guardó la revisión no puede aprobar esa misma revisión.
5. Aprobar requiere contenido, resumen y al menos una fuente con verificación y licencia. Publicar/programar vuelve a comprobar esos requisitos y la coincidencia exacta con la revisión aprobada.
6. Publicar o programar con permisos reales. La programación necesita un runner externo o la acción autenticada para vencidos; no hay un cron activo anunciado como operativo.
7. Consultar auditoría y versiones. Corregir mediante nueva revisión; archivar retira el puntero publicado y conserva evidencia.

## IA y conectores

No se implementó generación IA ni ingesta automática. Los contratos de futuros SourceAdapter/AiDraftProvider siguen pendientes y no conceden permisos de publicación. Cuando se seleccionen proveedores, conservar procedencia, presupuesto, timeouts e idempotencia y tratar fuentes externas como datos no confiables.

## Portada y publicación pública · Fase 4

Tras publicar una revisión, puede aparecer en la revista y en módulos automáticos. Los revisores pueden seleccionarla manualmente desde Portada, elegir posición o desactivar módulos. No se pueden promover borradores sin una revisión publicada. La plantilla exige sus bloques: pasos para guía, preguntas/respuestas para entrevista, tabla para comparativa y lista para ranking; análisis requiere puntos clave y patrocinado nombre del patrocinador. Retirar la verificación de una fuente oculta las publicaciones vinculadas hasta revisarlas. Ver MAGAZINE_PHASE4.md.

## Fase 5 · bandeja de orígenes

Superadministrador, administrador o editor registran/importan RSS desde «RSS y monitoreo». Importación siempre pendiente. Verificar URL de sindicación, licencia y evidencia antes de activar; los resúmenes tienen permiso separado. Confianza es evaluación editorial, no verificación automática. Referencias oficiales/especializadas del panel son candidatas sin URL RSS validada. Encolar no implica consulta; worker independiente registra salud y errores. Revisar entradas y fuentes antes de crear manualmente un artículo en el CMS existente; RSS no autoriza publicación ni evita revisión humana. Baja es lógica y conserva historial; revocar resúmenes elimina texto retenido. [Operación y límites](RSS_PHASE5.md).

## Fase 6 · revisar datos de origen

En «Entradas y logs», desplegar «Datos normalizados y procedencia». Revisar avisos de fecha/idioma/autor y método de cada atributo antes de usarlo. Fecha desconocida no es fecha de ingesta; idioma de catálogo no es detección. Marca/modelo mencionado no constituye un hecho verificado. Se mantienen permisos RSS y revisión humana CMS. La extracción ampliada sigue deshabilitada; no hay acceso a artículos completos ni evasión de restricciones. [Reglas y permisos](NORMALIZATION_PHASE6.md).

## Fase 7 · revisión de acontecimientos

En «Acontecimientos», ejecutar «Analizar y puntuar» sobre fuentes permitidas. Revisar razones, fechas, fuentes y puntuación antes de producir una nota; las señales no verifican hechos. Duplicados canónicos aparecen como varias fuentes de un elemento. Ante agrupación errónea, indicar destino/motivo y mover el elemento: separar o unir sin perder procedencia. Ambos grupos quedan protegidos. Configurar pesos/umbrales con motivo y recalcular; historial conserva resultados anteriores. Priorizar/revisar/descartar manualmente exige motivo. Descartar no borra RSS. No hay creación automática ni restricción de unicidad entre artículos CMS en esta fase. [Operación](EVENTS_PHASE7.md).

## Fase 8 · evidencia antes de redactar

Elegir acontecimiento en «Fichas factuales», sincronizar candidatos y documentar permisos/independencia de evidencias. Registrar hechos, fechas, cifras, contexto o declaraciones por rango exacto; cada afirmación exige fuentes de la ficha. Un revisor comprueba y registra motivo; títulos/puntajes de fases anteriores nunca verifican hechos por sí solos. Especificaciones requieren documento oficial, cifras valor/unidad presentes. Resolver contradicciones y lagunas; seguridad, accidentes, litigios y retiros exigen revisión sensible vigente. Comprobar permiso de redacción entrega solo datos sustentados, nunca prosa; con bloqueo se devuelve cero afirmaciones. CMS manual previo se conserva. [Flujo, limitaciones y retención](FACTUAL_PHASE8.md).

## Fase 9 · precisión y variedad de lenguaje

Consultar «Glosario editorial» para términos/ejemplos/contextos y guía vigente. Crear/editar borrador, enviar a revisión y aprobar con motivo; editar no reemplaza la versión activa anterior. Importaciones JSON requieren derechos/procedencia y aprobación individual. La orientación contextual mantiene el texto exacto y propone solo opciones para revisión humana en borrador propio; no cambia citas, cifras, unidades, nombres o tecnicismos ni sustituye verificación factual. La guía y los términos no sirven para ocultar copia. [Flujo y pruebas](GLOSSARY_PHASE9.md).

## Fase 11 · control obligatorio antes de publicar

En el editor, guardar y ejecutar Control de calidad. Corregir errores confirmados; revisar alertas de nombres, fechas, cifras, coherencia, fuentes, imágenes, similitud y SEO. Otra persona revisora marca checklist/alertas, documenta motivo y aprueba explícitamente alto riesgo cuando se detecta. Después siguen aprobación editorial y publicación/programación explícitas. Cambios invalidan QA; el worker no publica un fallo y lo devuelve a verificación, sin reactivar automáticamente al restaurar una fuente. Rechazar/corregir mantiene historial; regeneración se registra bloqueada porque no hay proveedor configurado. Las versiones públicas anteriores se conservan hasta sustitución o archivo explícito. [Flujo completo](QUALITY_PHASE11.md).

## Fase 12 · operación del calendario

Desde Operación y calendario, editor consulta y administrador/superadministrador configura límites, horario, zona, pausa y reprogramación con motivo/versión. Programar no publica ni consume cuota. El ciclo publica solo aprobados con QA/derechos/permisos vigentes; no produce artículos para llenar 20–40 diarios. Fuera de horario, pausado o con techo alcanzado conserva pendientes sin consumir intento. Pausa permite terminar lecturas ya reservadas; reanudar mantiene todos los guards. Calidad fallida vuelve a verificación; solo fallos transitorios admiten reintento auditado. Ver alertas/evaluarlas/reconocer causa; reconocimiento no corrige un fallo. IA sin proveedor, presupuesto inicial cero, sin notificaciones externas. [Flujo completo](OPERATIONS_PHASE12.md).

## Fase 14 · fichas de vehículo

Registrar fuente/licencia y comprobación → crear marca/modelo/generación/versión con evidencia → datos técnicos/precios/equipo por versión/país/año → guardar revisión con motivo → otra persona revisora publica, padres primero. Publicar datos sin evidencia o de fuente expirada/revisada queda bloqueado. Editar conserva la ficha pública anterior; retirar fuente/padre oculta dependientes. Renovar permisos no reactiva revisiones antiguas. Artículos eligen vehículos explícitamente; solo asociaciones de su revisión publicada aparecen en fichas/noticias. Null/ausente se muestra No disponible, nunca cero; precio no confirma stock. [Flujo, permisos y vigencias](VEHICLES_PHASE14.md).

## Fase 13 · SEO y actualización responsable

Editar título/descripción SEO, imagen social y exclusión de buscadores dentro de una nueva revisión; no modifica el head público hasta aprobación y publicación habituales. Imagen social registrada entra en QA/derechos; en fichas debe estar en galería verificada. Añadir nota visible para explicar correcciones. Primera fecha publicada se conserva y actualización usa la publicación real de la nueva revisión, no fecha de lectura/sitemap. Cambiar slug mantiene alias 301; URLs antiguas nunca rellenan sitemap. Excluir no privatiza. Entidades y etiquetas vinculadas desde edición pública orientan relacionados; no se anuncian tendencias inventadas. Fuentes retiradas también desaparecen del sitemap en la siguiente petición. [Política de indexación, medios y criterios](SEO_PHASE13.md).

## Herramientas de lectores · fase 15

Solo revisiones publicadas y fuentes vigentes aparecen en búsqueda/comparador; editar un borrador no cambia el resultado público. Para resultados por marca/modelo, asociar entidades reales a la revisión del artículo y completar publicación/revisión normal. El comparador exige versión, país, año, unidad/contexto y precio vigente documentados; campos desconocidos no se rellenan con cero. Revocar derechos retira datos en la siguiente consulta. Calculadoras usan exclusivamente hipótesis introducidas por el lector, no crean publicaciones, tasas o fichas. [Alcance](TOOLS_PHASE15.md).

## Fase 16 · multimedia, metodología y comunidad

Registrar medios autorizados con licencia/atribución/subtítulos; embeds solo URL canónica admitida, verificar además permiso de inserción y accesibilidad del proveedor. El lector autoriza cada reproductor; no se precargan proveedor/pistas. Galerías conservan evidencia/licencia. Rankings documentan criterios/orden, alcance, fecha y limitaciones dentro de revisión CMS; QA y publicación bloquean ausencias. Publicaciones antiguas siguen visibles con aviso si falta metodología.

En CMS Comunidad, revisores crean encuestas originales en borrador y activan/cierran con motivo. Definición inmutable; corregir exige otra encuesta. Nunca presentar conteos voluntarios como representativos o notas reales de calidad. Administradores ajustan techo/pausa, y Operación puede pausar globalmente. Asesor recupera publicaciones ya verificables, no crea artículos/recomendaciones/precios. Newsletter no recoge correos hasta completar proveedor/remitente/consentimiento doble/baja/privacidad. [Flujo y retención](COMMUNITY_PHASE16.md).

## Fase 17 · independencia comercial y medición

Patrocinios conservan identificación en tarjeta/cabecera/pie. Para afiliación, crear bloque versionado con acuerdo autorizado, declaración visible y enlaces/comercios; QA/aprobación/publicación bloquean datos incompletos y cambios privados no alteran revisión pública. No alterar calificación, prioridad o fuentes por acuerdo comercial. Administración crea/activa/cierra campañas de texto con motivo; corregir definición exige nueva campaña.

Panel de revisores muestra solo eventos consentidos agregados; no identifica personas únicas, todo el tráfico, compras o ingresos. Solo administración configura recepción comercial y accede/borra contactos. Habilitar exige responsable/contacto/aviso/conservación reales. Checkbox comercial no activa newsletter, medición o cesión. No incluir PII en motivos de auditoría. [Flujo, permisos y retención](MONETIZATION_PHASE17.md).
