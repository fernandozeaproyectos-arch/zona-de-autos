# Visibilidad de Zona de Autos

## Implementado

- URLs canónicas absolutas por artículo, sección, portada y página de archivo. Las variantes de título existentes redirigen a la URL canónica con HTTP 301.
- Títulos, descripciones, Open Graph, Twitter Cards, idioma y vista previa de imágenes grandes.
- JSON-LD `NewsMediaOrganization`, `WebSite`, `NewsArticle` y `BreadcrumbList`, disponible en HTML renderizado desde servidor. No se inventan periodistas, direcciones, premios o reseñas.
- Fecha de publicación local basada en `fetched_at`, fecha original conservada en la atribución y fecha de modificación nunca anterior a publicación. Esto no modifica filas antiguas.
- Sitemap de artículos publicados con paginación de la base de datos y `lastmod`; sitemap de noticias limitado a publicaciones locales de las últimas 48 horas y 1.000 URLs. Se sirven en el dominio canónico, sin depender del host de una petición.
- Robots permite rastrear contenido público. El panel, acceso, búsqueda y errores llevan directivas de no indexación; robots excluye panel, acceso y API. No se bloquean los rastreadores de búsqueda de asistentes de IA por nombre. El propietario debe comprobar también las reglas de firewall/CDN, que no se controlan aquí.
- `/llms.txt` con enlaces reales y contexto sobre fuentes y fechas. Es un recurso informativo opcional; ningún asistente está obligado a utilizarlo y no es una API de posicionamiento.
- `/acerca-de` explica la cobertura y la automatización. Sus respuestas son visibles para lectores y rastreadores; no hay contenido oculto para bots ni marcado FAQ de preguntas inexistentes.
- Favicon aportado por el propietario convertido, sin rediseñarlo, a ICO con tamaños 16/32/48, PNG 16/32/192/512, Apple Touch Icon 180 y manifiesto. El nombre de archivo y versión del enlace cambian para evitar la caché del icono anterior.
- Solo artículos con estado `published` en consultas públicas y sitemaps. No hay credenciales privadas en metadatos, assets ni JSON-LD.

## Aplicar y acelerar el descubrimiento

1. Publicar los cambios sincronizados en Lovable. No declarar indexación a partir de un build local.
2. Abrir `https://zonadeautos.com/robots.txt`, `/sitemap.xml`, `/news-sitemap.xml`, `/llms.txt` y una noticia. Deben responder correctamente; probar datos estructurados con Google Rich Results Test y Schema Markup Validator.
3. En [Google Search Console](https://search.google.com/search-console), añadir la propiedad de dominio `zonadeautos.com` y completar la verificación DNS que Google indique. Solo el propietario con acceso al dominio puede completar esa verificación; no se han inventado tokens ni enviado una solicitud en su nombre.
4. En Sitemaps, enviar `https://zonadeautos.com/sitemap.xml` y `https://zonadeautos.com/news-sitemap.xml`. En Inspección de URLs, probar portada y algunas noticias importantes, y solicitar indexación si Google permite hacerlo. No enviar repetidamente la misma URL ni usar la Indexing API para artículos: esa API no es un mecanismo general de indexación de noticias.
5. En [Bing Webmaster Tools](https://www.bing.com/webmasters/), verificar el dominio o importar la propiedad verificada de Google y enviar los sitemaps. No se ha configurado IndexNow sin una clave y un flujo de notificación verificable.
6. Durante la semana, revisar indexación, errores de rastreo, impresiones, clics y consultas en ambos paneles. Corregir problemas observados. Las ejecuciones RSS no prueban que Google haya indexado las notas.

No hay una cuenta de Search Console/Bing ni acceso al DNS conectado a esta sesión. Su verificación, envío de sitemaps y resultados de producción quedan pendientes del propietario. El código preparado no equivale a una solicitud enviada.

## SEO, GEO y AEO: límites y contenido

El HTML accesible, la atribución clara, las entidades consistentes y las URLs estables facilitan comprensión y citación. No hay un ajuste que garantice primeras posiciones o menciones en Google, ChatGPT, Claude o Perplexity, ni un plazo de una semana. Un sitemap de noticias tampoco garantiza inclusión en Google News.

La cobertura original y útil —pruebas propias, comparativas documentadas del mercado mexicano, datos contrastados y autores reales identificados— aporta señales que una reescritura automática de contenidos ajenos no sustituye. Variar palabras o aumentar el número de notas no garantiza valor original, indexación o posición. No se agregaron reseñas falsas, estrellas, palabras clave ocultas ni promesas de revisión humana que el flujo actual no realiza.

## Verificación realizada

Pruebas automatizadas de canónicas, escape JSON-LD/XML, fechas locales y de fuente, corte de 48 horas del sitemap de noticias y exclusión del showroom provisional del sitemap. Compilación y tipos TypeScript. Prueba HTTP/HTML local contra una base de datos simulada de solo lectura: no publica ni modifica artículos. No confundir esa prueba con verificación del despliegue o de indexación pública.
