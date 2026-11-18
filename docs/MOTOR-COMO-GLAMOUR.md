# Motor narrativo inspirado en Glamour y Estilo

Referencia revisada, sin modificar ese proyecto: `fernandozeaproyectos-arch/glamour-style-hub-d98f2bcf`, commit `014b84f28e44d4587478462193b47583534681d2`.

Archivos comparados:
- `src/lib/v2/ingest/engine.ts`: feeds activos, priorización, artículo original, portada comprobada y publicación.
- `src/lib/v2/ingest/rewriter.ts`: composición determinista sin API de IA.
- `src/lib/v2/ingest/glosario.ts`: variantes con protección de citas, nombres y cifras.
- `src/lib/v2/ingest/source-content.ts`: limpieza de interfaces y contenedores de artículo.
- `scripts/v2-news-half-hour-fix.sql`: cupo en bloques fijos :00/:30.

## Adaptación a Zona de Autos

`rss-narrative.ts` recibe el texto completo ya extraído y validado. Limpia párrafos de interfaz y repeticiones exactas, mantiene el orden editorial, aplica un diccionario contextual de frases y conserva titulares completos, párrafos, subtítulos originales y citas. La primera entrada sustancial completa sirve como resumen. No inserta listas de instrucciones ni corta oraciones o el final del artículo. Los artículos narrativos de eventos o industria ya no necesitan cuatro tipos de cifras técnicas para entrar.

Las sustituciones se realizan una sola vez sobre cada segmento, sin cascadas de sinónimos. Se protegen comillas, nombres, direcciones y cifras; las unidades y términos técnicos no pertenecen al diccionario de sustitución. Las citas que cruzan párrafos se conservan sin transformar. Las diferencias de mayúsculas en unidades como mW/MW se conservan también en la deduplicación. No usa modelos, traducción ni servicios de redacción externos. Es paráfrasis por reglas, no investigación autónoma ni una garantía universal de equivalencia semántica; mantener fuentes revisadas y los controles de publicación.

Se mantienen los requisitos de español, noticia completa, fecha verificable, enfoque automotriz de México/Latinoamérica y portada verificable. La lectura HTML reconoce articleBody, contenedores de artículo y main. La portada puede recuperarse de OG, enclosure/Media RSS o imágenes incluidas en el artículo, con comprobación HTTP/MIME/tamaño y protección de red; nunca se sustituye por stock ajeno. Los medios adicionales y sus carruseles siguen funcionando.

El motor rota la exploración dentro de los grupos de feeds mexicanos y restantes; el país del host solo ordena la búsqueda, no demuestra la pertinencia de una noticia. Cada artículo sigue pasando el filtro regional sobre su propio contenido.

La huella se calcula antes de parafrasear: usa los hechos estructurados cuando están disponibles y el cuerpo completo sensible a unidades/capitalización en las demás notas. Se conserva además deduplicación por URL y titular original. El cuerpo guarda método `narrative-glossary`, versión 2 y referencias estables a los párrafos de origen. Los hashes cortos de párrafo son referencias de trazabilidad, no firmas criptográficas. La identidad persistida en guid lleva SHA-256.

## Cadencia y operación

Se conserva el cron administrado existente ID 1 cada 30 minutos, 24/7. No se instala otro cron ni se ejecuta el SQL legado. El motor cuenta sus publicaciones RSS de la ventana fija actual bajo el bloqueo de ingesta y usa solo el cupo restante hasta cinco. Se detiene si la ejecución cruza de ventana. No hay cupo diario. El límite del motor no es un trigger global para publicaciones manuales ajenas a RSS.

Health del conector: `version:6`, `rssComposer:"narrative-glossary-v2"`. La ingesta devuelve `pipeline:"narrative-glossary-v2"`. Eso identifica código; `rssEnabled` y `rssSourcesConfigured` informan configuración, y `schedulerStatus:"not_observed"` no certifica una ejecución real.

Publicar esta rama en Lovable, conservar el cron y configurar las fuentes activas revisadas y `NEWS_RSS_ENABLED`/`NEWS_RSS_ALLOWED_HOSTS`. El código por sí solo no activa fuentes vacías o deshabilitadas, ni concede permisos sobre textos o fotografías. Mantener las exclusiones y evidencia ya documentadas. Confirmar una nota y una ejecución real antes de dar la publicación autónoma por terminada.

## Comprobaciones

Pruebas de narrativa sin ficha técnica, integridad de citas y cifras, ausencia de truncamiento, limpieza de interfaces, mismo contenido en distintas URLs, rotación, portadas alternativas, bloqueo de la sexta publicación, compatibilidad del cuerpo y límites de red. `npm test`, `node --experimental-strip-types --test scripts/cloud-operations.test.mjs`, `npx tsc --noEmit`, `npm run build`.
