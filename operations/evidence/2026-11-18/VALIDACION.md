# Fuentes oficiales de fabricantes en México: validación parcial

Consulta en vivo: 18 de noviembre de 2026, aproximadamente 01:31–01:34 UTC. Autorización de trabajo: hasta 12 créditos. No se cambió el cron, no se activaron fuentes ni se publicaron artículos.

## Evidencia conservada

`manifest.json` relaciona URL original, archivo de condiciones y SHA-256 de cada copia. Las copias conservan el texto de las páginas obtenido en vivo; no constituyen una autorización individual ni prueba de acreditación. No se archivaron ni utilizaron fotografías.

### Nissan México: permiso expreso condicionado

- Portal: https://mexico.nissannews.com/es-MX
- Condiciones: https://mexico.nissannews.com/es-MX/es-tos
- Texto: «Los periodistas acreditados de medios de comunicación impresos, de radiodifusión y electrónicos pueden utilizar los materiales del sitio de Nissan, www.NissanNews.com, incluyendo los materiales de impresión, fotografía y video, para uso editorial solamente.»
- Prohíbe uso personal/comercial/otros; advierte sobre imágenes de proveedores. La acreditación de Zona de Autos no está comprobada. Tampoco se ha validado licencia individual de una portada ni feed RSS utilizable.
- Muestra: https://mexico.nissannews.com/es-MX/releases/el-equipo-nissan-de-formula-e-lanzara-la-era-gen4-en-las-pruebas-de-pretemporada-de-madrid
- Fecha visible: 2026/11/17. El extractor existente detectó español `es-MX`, 25 bloques, 9.972 caracteres y portada; devolvió `outside_editorial_scope`. No se debilitó el filtro, no se publicó y no se validó integridad del cuerpo (la página muestra secciones duplicadas).

### Stellantis North America / México: permiso expreso condicionado

- Portal: https://media.stellantisnorthamerica.com/
- Condiciones: https://media.stellantisnorthamerica.com/page.do?file=legal
- Texto: «Accredited print, broadcast and Web journalists may use the materials from the Stellantis Media Web Site […] including print, photography and video materials, for editorial use only.»
- Fotografías únicamente para periodistas acreditados; pueden recortarse, no modificarse de otra manera. Uso publicitario, comercial y personal prohibido. Hay imágenes de proveedores. No se comprobó acreditación ni una nota mexicana reciente con todos sus medios autorizados; no se activó.

### BMW Group México: uso periodístico, derechos de terceros por comprobar

- Portal actual (redirige desde PressClub): https://newsroom.bmwgroup.com/americas/es-mx/
- Condiciones: https://newsroom.bmwgroup.com/americas/es-mx/aviso-legal-mx/
- Texto: «El material aquí disponible debe utilizarse exclusivamente con fines periodísticos. Los contenidos de este sitio web no pueden copiarse, distribuirse, modificarse ni ponerse a disposición de terceros con fines comerciales.»
- Advierte explícitamente que algunas imágenes tienen derechos de terceros. No equivale a permiso incondicional sobre todas las fotos. No se comprobó una nota dentro de las últimas 72 horas con licencia específica de portada; no se activó.

### Ford México: permiso multimedia; reproducción íntegra del texto no comprobada

- Portal antiguo redirige a https://www.fromtheroad.ford.com/mx/es/home
- Condiciones: https://www.fromtheroad.ford.com/mx/es/terms-and-conditions.html
- Aviso de pie conservado: «Images, video and audio from this Web site are provided without login for the purpose of editorial use only.» Solicita aprobación para publicidad, marketing u otros usos comerciales.
- Los términos mexicanos prohíben uso/reproducción con fines lucrativos sin autorización expresa y dicen que el uso del sitio no concede licencia de propiedad intelectual. No se encontró permiso expreso inequívoco para reproducir íntegramente los comunicados en Zona de Autos; no se activó.

## Estado y siguiente requisito

Job existente `1`, `zona-rss-every-30-minutes`: activo, `*/30 * * * *`, `/api/public/ingest`, `{}`; conservado sin modificaciones. Las tres fuentes antiguas siguen en `active=0` según lectura actual. Las 14 pruebas RSS pasaron. No se habilitó el motor y no se verificó una ejecución programada con ingesta habilitada en esta tarea.

Para continuar con Nissan o Stellantis, hace falta acreditar el medio ante el fabricante o aportar autorización escrita que cubra a Zona de Autos, reproducción íntegra editorial en la web y las imágenes identificadas (incluidos derechos de terceros). La autorización del propietario de la web no sustituye la del titular del contenido. Después quedan validación del feed y muestras, configuración, primera nota válida y ejecución programada real. Activación pendiente, no resuelta. Motorpasión y fotos restringidas excluidos.