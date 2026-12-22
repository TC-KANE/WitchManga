# WitchManga 1.0 — motor local

El núcleo no necesita servidores de Covenant, cuentas ni un índice central
remoto. La aplicación trae sus adaptadores, reglas y catálogo. Android
consulta desde su WebView y Windows desde el transporte local de WebView2
en loopback; dicho transporte solo vive en el dispositivo. No confundirlo
con un servicio hospedado. Las consultas a un proveedor requieren internet
y el proveedor puede cambiar su sitio, limitar consultas o retirar obras.

## Contrato

`core/engine.mjs` coordina la resolución de títulos, selección de adaptador,
capítulos, páginas y búsqueda. Cada proveedor declara `id`, `match`,
`resolve`, `chapters` y, cuando corresponde, `pages` y `search`.
No existe descarga de código de fuentes ni ejecución de scripts de sitios.
`core/providers/` contiene MangaDex, WEBTOON, Olympus, Pepper & Carrot,
catálogos web públicos y visores editoriales. El adaptador web conserva las
reglas específicas de Lector XD, MoarManga y demás páginas ya soportadas.
Los visores comerciales permanecen externos; se respetan permisos y bloqueos.

`requests.js`: cuatro consultas concurrentes, deduplicación, caché RAM
acotada, tiempo máximo y espera tras 403/429.
`core/cache.mjs`: IndexedDB por perfil (RAM de respaldo), 128 consultas,
8 MiB, vigencia de tres minutos y retención de hasta siete días.
La clave separa fuente/obra, idioma, clasificación, página y orden.
Una ficha guardada nunca se promociona como disponibilidad comprobada
cuando la fuente falla. Las páginas, las notas, las descargas y el
progreso permanecen en el almacenamiento original, fuera de esta caché.

Modo sin conexión explícito o automático: búsqueda local, fichas guardadas
y lectura de descargas. No se consulta ningún catálogo ni se anticipan
descargas. La vida útil de la caché de metadatos no restringe las descargas
del usuario. Se puede limpiar sin perder biblioteca ni progreso.

## Compatibilidad y pruebas

Se mantiene el identificador de paquete Android y el esquema de biblioteca
previos. No se instala código de Kotatsu ni se copia su colección de
parsers. El diseño de adaptadores es implementación propia sobre el código
existente de WitchManga; la interfaz WitchUI se conserva.

`node --test catalog.test.mjs core.test.mjs`: política, clasificación,
cobertura, transporte, caché y contratos de adaptador. `smoke.py`: flujos
reales de interfaz con respuestas de prueba reproducibles, incluidas
descargas, recarga sin conexión y lectura local. Los sitios de terceros
no tienen disponibilidad garantizada.
