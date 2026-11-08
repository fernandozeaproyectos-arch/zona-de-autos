# Diseño y navegación

Dirección vigente: **Ignition**, revisión del 2026-11-08 UTC solicitada por el propietario después de descartar la propuesta con referencia Carwow. Portada cinematográfica, composición editorial, negro/blanco/rojo, espacio amplio y herramientas interactivas. [Entrega, aceptación, comandos, riesgos y capturas](DESIGN_IGNITION.md).

## Cabecera y pie

Ambos tienen fondo negro puro en modo claro y oscuro. La cabecera tiene una sola fila: logotipo a la izquierda, las ocho áreas al centro, tema y buscador a la derecha. Hasta 1180 px el menú se recoge en un desplegable absoluto; abrirlo no aumenta la altura de la barra. Escape cierra y devuelve el foco al botón. Desde inicio se abre el acordeón editorial correspondiente antes de navegar al ancla.

El logotipo oficial adjuntado por el propietario se editó para retirar el fondo mediante la herramienta de imágenes. El PNG tiene transparencia real; ambos componentes usan una variante WebP local con alfa. Se conserva su composición, colores y proporción, con dimensiones declaradas y object-fit contain. Se muestra desde SSR, sin esperar a JavaScript para hacerlo visible. Ante un error de carga aparece el nombre accesible como respaldo. [Procedencia y huellas](../public/brand/ASSETS.md).

## Tipografía, color y movimiento

Arial/Helvetica de sistema para navegación, controles y titulares de impacto; Georgia para acentos editoriales. Sin descargas tipográficas externas. Fondo claro cálido, paneles blancos, tema oscuro, reglas finas y rojo de marca. Tokens OKLCH en src/styles.css, composición en src/components/site/ignition.css. Ancho máximo 1240 px; tipografía y espaciado adaptables. El tema respeta la preferencia del sistema y permite selección persistida; si el almacenamiento falla, conserva la elección en memoria. Puede existir un cambio inicial de tema al hidratar: no se debilitó CSP para añadir un script inline.

Animación breve de entrada y transiciones únicamente con prefers-reduced-motion: no-preference; sin autoplay, captura del scroll ni WebGL. No se añadieron paquetes.

## Portada y herramientas

- Sin artículo principal seleccionado: tres perspectivas manuales, Pasión/Innovación/Tu decisión, con destinos reales. Navegación por flechas, Home y End; semántica de pestañas y foco visible. Arte original generado identificado como conceptual, sin marca, precio ni afirmación de ser un vehículo disponible.
- Con artículo principal publicado seleccionado: datos y fotografía autorizada de ese artículo, con autor/fecha y patrocinio existentes. No se sustituye la fotografía editorial por el arte conceptual.
- Planificador Descubrir/Comparar/Calcular: búsqueda GET real, acceso al comparador existente y cálculo financiero reutilizando la función determinista de fase 15. Valores iniciales son supuestos explícitos; no se presenta una cuota hasta que el lector edita un valor. Se transfieren los parámetros a la calculadora completa mediante URL.
- Buscador en diálogo nativo: Ctrl/Cmd+K o /, foco inicial, Escape y retorno de foco; formulario a /buscar, sin resultados simulados. El enlace mantiene navegación normal si no hay soporte del diálogo/JavaScript.
- Ocho áreas en acordeones nativos y módulos administrables del CMS. Se conservan vacíos honestos, fuentes, derechos, revisiones y selección editorial. Reserva publicitaria de tamaño fijo, sin activar redes publicitarias.

## Accesibilidad y evidencia

HTML en español, landmarks, enlace para saltar contenido, etiquetas, teclado, focos visibles y objetivos táctiles. El buscador modal utiliza el foco contenido del diálogo nativo; el menú móvil no es modal. Validación Chromium/axe A/AA en 320/360/390/768/1440 px y ambos temas sin infracciones detectadas en las muestras; ocho plantillas del CMS también verificadas. Sin desbordamiento horizontal ni errores de página en estas pruebas.

Contraste de tokens: mínimo 6,21:1 entre los pares medidos; cabecera/pie 19,26:1 y texto de acción cinematográfica 6,78:1 en ambos temas. No certifica WCAG AAA ni sustituye revisión manual con lector de pantalla, mediciones de campo o pruebas con usuarios.

## Historial

[Editorial Premium, 2026-11-05](EDITORIAL_PREMIUM.md) y [referencia Carwow, 2026-11-07](DESIGN_DISCOVERY.md) permanecen como registros históricos. Sus capturas y limitaciones describen esas entregas; no son la dirección actual. La URL externa del logo queda documentada como procedencia histórica, no como dependencia de carga.
