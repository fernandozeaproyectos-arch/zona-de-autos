# Diseño y navegación · Fase 2

Identidad editorial sobria en negro, blanco y rojo. Tipografía de sistema Arial/Helvetica, sin descarga externa. Tokens oklch compatibles con el tema existente, tamaños fluidos y ancho máximo 1280 px. Tema oscuro disponible con preferencia del sistema, selección persistida si localStorage está disponible y alternativa en memoria si falla. Puede existir un breve cambio al hidratar: no se agregó script inline que altere la política CSP del hosting.

## Navegación implementada

Header, navegación principal, botón móvil con aria-expanded/aria-controls, cierre con Escape y retorno de foco, enlace para saltar al contenido y footer. Las ocho áreas tienen destinos internos reales y únicos en la página de inicio: Noticias, Nuevos modelos, Pruebas y comparativas, Tecnología, Cultura, Guías, Estilo de vida y Zona interactiva. No se añadieron rutas vacías que devuelvan 404. Las áreas muestran estado editorial pendiente, sin noticias ni herramientas simuladas.

Búsqueda local por nombre, descripción y etiqueta de las áreas: tolera acentos, mayúsculas, espacios y términos múltiples; anuncia resultados mediante status. No busca artículos ni consulta un CMS inexistente.

## Logotipo oficial

El logotipo oficial está integrado en el componente Brand compartido por encabezado y pie, usando directamente la URL original proporcionada por el usuario:

`https://zona-de-autos.lovable.app/__l5e/assets-v1/fbc0a6f2-d540-4ae8-bfb6-b8eb0742f60e/logo-zona-de-autos.jpg`

Se conservan colores, fondo negro y proporción 1600:533 con object-fit contain, dimensiones declaradas y texto alternativo. Ancho adaptable: 280 px en escritorio, 180 px en móvil y 160 px en encabezados de hasta 360 px. Si la imagen falla, se muestra un respaldo textual accesible, sin imitar el logo. No se recorta ni redibuja la imagen.

La descarga local fue bloqueada por el proxy del entorno (403 al establecer CONNECT); no se pudo comprobar el archivo ni su respuesta de origen. La carga depende del dominio externo. Cuando haya acceso, se recomienda conservar el original en public/brand y reemplazar la URL por una ruta local, tras verificar el archivo. No se publica ningún cambio.

## Accesibilidad

HTML en español, landmarks, encabezados jerárquicos, etiquetas de formulario, foco visible, objetivos de controles de al menos 44 px, menú de divulgación sin rol de diálogo y respeto a prefers-reduced-motion. No requiere focus trap porque el menú no es modal. Contraste de tokens medido por Chromium: consultar registro de validación. Esto no sustituye auditoría de lector de pantalla ni de todos los estados visuales.

Breakpoints: tarjetas 4 columnas en escritorio amplio, 2 hasta 1100 px y 1 hasta 420 px; menú móvil hasta 760 px. Verificar 360/390/768/1440 px, zoom 200 %, teclado, texto largo, ambos temas y ausencia de desbordamiento en la app real antes de cerrar aceptación.

## Evidencia obtenida

Navegación probada en Chromium a 360/390/768/1440 px, en ambos temas; búsqueda y persistencia, cierre móvil con Escape y destinos de anclas comprobados. Capturas inspeccionadas visualmente a 1440 claro y 390 oscuro; se corrigieron glifos ausentes reemplazándolos por SVG. Las pruebas de teclado y axe automatizadas no equivalen a una certificación completa ni sustituyen pruebas con usuarios y lector de pantalla.

Axe 4.11 completó ocho análisis de WCAG A/AA (cuatro anchos y ambos temas) sin infracciones detectadas. El contraste mínimo de los pares de texto medidos es 6,42:1.
