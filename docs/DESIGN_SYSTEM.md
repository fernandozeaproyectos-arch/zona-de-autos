# Diseño y navegación · Fase 2

Identidad actual, solicitada el **2026-11-07**: portada de descubrimiento con referencia visual Carwow, cabecera clara, turquesa, tarjetas redondeadas y titulares sans serif de gran peso. Se conserva el logotipo oficial y el rojo de marca. Tipografía de sistema Arial/Helvetica, sin descargas externas. Esta dirección sustituye visualmente la opción Editorial Premium elegida el 2026-11-05. Tokens oklch compatibles con el tema existente, tamaños fluidos y ancho máximo 1240 px. Tema oscuro disponible con preferencia del sistema, selección persistida si localStorage está disponible y alternativa en memoria si falla. Puede existir un breve cambio al hidratar: no se agregó script inline que altere la política CSP del hosting.

## Navegación implementada

Header, navegación principal, botón móvil con aria-expanded/aria-controls, cierre con Escape y retorno de foco, enlace para saltar al contenido y footer. Las ocho áreas tienen destinos internos reales y únicos en la página de inicio: Noticias, Nuevos modelos, Pruebas y comparativas, Tecnología, Cultura, Guías, Estilo de vida y Zona interactiva. No se añadieron rutas vacías que devuelvan 404. Las áreas muestran estado editorial pendiente, sin noticias ni herramientas simuladas.

Búsqueda local por nombre, descripción y etiqueta de las áreas: tolera acentos, mayúsculas, espacios y términos múltiples; anuncia resultados mediante status. No busca artículos ni consulta un CMS inexistente.

## Logotipo oficial

El logotipo oficial está integrado en el componente Brand compartido por encabezado y pie, usando directamente la URL original proporcionada por el usuario:

`https://zona-de-autos.lovable.app/__l5e/assets-v1/fbc0a6f2-d540-4ae8-bfb6-b8eb0742f60e/logo-zona-de-autos.jpg`

Se conservan colores, fondo negro y proporción 1600:533 con object-fit contain, dimensiones declaradas y texto alternativo. Encabezado actual: 205 px en escritorio, 175 px en móvil y 150 px hasta 380 px; el pie conserva su ancho adaptable de 280/180 px. El contenedor mantiene la proporción del original. Durante la carga o si la imagen falla, se muestra un respaldo textual accesible, sin imitar el logo. La imagen solo se vuelve visible tras cargar correctamente, evitando el icono roto y el texto alternativo recortado. No se recorta ni redibuja la imagen.

La descarga local fue bloqueada por el proxy del entorno (403 al establecer CONNECT); no se pudo comprobar el archivo ni su respuesta de origen. La carga depende del dominio externo. Cuando haya acceso, se recomienda conservar el original en public/brand y reemplazar la URL por una ruta local, tras verificar el archivo. No se publica ningún cambio.

## Accesibilidad

HTML en español, landmarks, encabezados jerárquicos, etiquetas de formulario, foco visible, objetivos de controles de al menos 44 px, menú de divulgación sin rol de diálogo y respeto a prefers-reduced-motion. No requiere focus trap porque el menú no es modal. Contraste de tokens medido por Chromium: consultar registro de validación. Esto no sustituye auditoría de lector de pantalla ni de todos los estados visuales.

Breakpoints: tarjetas 4 columnas en escritorio amplio, 2 hasta 1100 px y 1 hasta 420 px; menú móvil hasta 760 px. Verificar 360/390/768/1440 px, zoom 200 %, teclado, texto largo, ambos temas y ausencia de desbordamiento en la app real antes de cerrar aceptación.

## Evidencia obtenida

Navegación probada en Chromium a 360/390/768/1440 px, en ambos temas; búsqueda y persistencia, cierre móvil con Escape y destinos de anclas comprobados. Capturas inspeccionadas visualmente a 1440 claro y 390 oscuro; se corrigieron glifos ausentes reemplazándolos por SVG. Las pruebas de teclado y axe automatizadas no equivalen a una certificación completa ni sustituyen pruebas con usuarios y lector de pantalla.

Axe 4.11 completó ocho análisis de WCAG A/AA (cuatro anchos y ambos temas) sin infracciones detectadas. El contraste mínimo de los pares de texto medidos es 6,42:1.

## Opción 1 · Editorial Premium · 2026-11-05

Implementación seleccionada por el propietario, conservando la estructura del CMS y las ocho áreas. Cabecera negra con logotipo oficial, firma editorial, búsqueda, tema y menú móvil; portada clara con titulares serif, líneas finas, aire y acentos rojos. Accesos a revista, catálogo, comparador y calculadoras usan rutas existentes. Portada con artículo seleccionado: titular, resumen, autor/fecha/lectura y fotografía panorámica prioritaria; sin selección: presentación de marca y estado editorial honesto. No se añaden fotos sin licencia ni noticias ficticias.

Tarjetas sin marcos pesados, selección editorial diferenciada, módulos vacíos compactos y lectura amplia en las ocho plantillas. Se preservan orden/visibilidad/títulos/selecciones del CMS y avisos de patrocinio/fuentes. Modo oscuro y preferencia persistida permanecen disponibles. Zoom de fotografía limitado a hover y solo sin `prefers-reduced-motion`; sin dependencias ni fuentes web nuevas. [Entrega, pruebas, capturas y límites](EDITORIAL_PREMIUM.md).

## Referencia Carwow · 2026-11-07

Portada turquesa con titular contundente, dos acciones de catálogo/comparación y una ilustración conceptual original. Cuatro tarjetas llevan a las herramientas reales: revista, catálogo, comparador y calculadoras. Cabecera clara con navegación de herramientas y las ocho áreas; menú móvil, búsqueda y temas persistidos conservados. Las publicaciones con portada usan exclusivamente su imagen autorizada y sus datos reales; la ilustración desaparece al seleccionar un artículo. Los módulos vacíos se presentan en tarjetas compactas sin crear noticias, precios, ofertas, reseñas o estadísticas ficticias. El bloque publicitario reservado pasa debajo de la búsqueda, conservando sus dimensiones y controles.

`discovery.css` sustituye a `editorial-premium.css`; el diseño anterior puede recuperarse desde Git. No hay fuentes ni assets copiados de Carwow. La web de referencia **no pudo inspeccionarse en vivo**: CONNECT 403 del proxy y ausencia de herramienta de escritorio compartido. Se trabajó con la referencia visual aportada por el propietario, sin afirmar equivalencia con su portada actual. [Alcance, aceptación, comandos y evidencias](DESIGN_DISCOVERY.md).
