# WitchManga　魔女

En **Biblioteca → Colecciones** están **Terminadas** y **Abandonados**. Marcá una obra desde su ficha para retirarla de la biblioteca sin perder el historial. Volver a leerla conserva la marca hasta cambiar el estado manualmente.

En **Inicio**, tocá la lupa para buscar y filtrar por sitio. **Sorprendeme** elige una obra y abre su primer capítulo compatible si está disponible. La flecha circular renueva las sugerencias. En **Configuración → Inicio** podés cambiar la vista, elegir el género y revisar la disponibilidad de cada fuente. Las obras guardadas y abandonadas quedan fuera de las sugerencias. El idioma y el filtro de contenido se mantienen. Algunos sitios requieren su propio visor.

Lector de manga, manhwa, manhua y cómics para Android y Windows. WitchManga usa exclusivamente WitchEngine, WitchUI 4 y su biblioteca local. Versión 2.2.10 · Powered By The Covenant.

**[Descargar para Android](https://github.com/TC-KANE/WitchManga/releases/latest/download/WitchManga.apk)** · **[Descargar para Windows x64](https://github.com/TC-KANE/WitchManga/releases/latest/download/WitchManga-Windows.zip)** · [Todas las versiones](https://github.com/TC-KANE/WitchManga/releases)

[Verificación de las APK y ejecutables de producción](docs/release-security.md). Las APK están firmadas; mantené Play Protect activo y permití el análisis solicitado. Los ejecutables de Windows aún no tienen firma Authenticode de confianza.

### WitchEngine 2.1 · WitchUI 4

WitchManga incorpora un núcleo de fuentes modular, caché de fichas y capítulos persistente por perfil, búsqueda en datos guardados y un modo explícito sin conexión. Las descargas y el progreso existentes se conservan. La búsqueda muestra coincidencias progresivamente; al abrir una ficha se consultan sus capítulos. La carga y decodificación de una imagen comprueban la lectura. Los enlaces no equivalen a imágenes válidas. Los servicios editoriales que requieren su propio visor se abren allí. No hay backend de WitchManga: cada proveedor se consulta desde el dispositivo cuando hay conexión. [Arquitectura y pruebas](docs/architecture.md).


En Android instalá la APK firmada por THE COVENANT. En Windows descomprimí WitchManga-Windows.zip y abrí WitchManga.exe con WebView2 instalado.

## 2.1.0 — WitchEngine primero
- ManhwaWeb interpreta tanto la lista de versiones actual como los enlaces y fechas de publicación por capítulo y la respuesta de imágenes anidada de su contrato anterior.
- Motor propio; las obras guardadas en versiones anteriores conservan su identidad y enlaces públicos.
- Una vía de consultas queda disponible para las fichas y capítulos; no se descargan listas de páginas durante la búsqueda.
- Los errores y las ediciones no comprobadas permanecen visibles, sin confundir enlaces listados con lectura válida.
- Perfil con identidad horizontal, metas y calendario; toda la actividad permanece local.
- La disponibilidad de cada proveedor depende de sus respuestas públicas reales. Las pruebas simuladas no certifican fuentes en vivo.

## Buscar una obra

En Inicio, escribí un título. Después de una pausa breve aparecen coincidencias de Internet y de tu lista. También podés pegar la dirección HTTPS de una obra. El motor consulta primero las rutas públicas de VerManhwa y ManhwaWeb, después los demás catálogos habilitados y los índices web; cada fuente se consulta de manera independiente. Compara títulos, nombres alternativos y enlaces, prioriza fichas de lectura y descarta resultados ajenos a la consulta. Podés buscar en sitios públicos que no estén en los catálogos integrados. La cobertura no depende exclusivamente de los buscadores: los adaptadores directos también recuperan fichas públicas, con paginación acotada cuando el catálogo la ofrece.

- **Idioma** limita las búsquedas a las ediciones identificadas en español o inglés por el catálogo, el enlace o los metadatos de la página. Las fichas sin idioma confirmado se conservan y se señalan; las ediciones con idioma contrario confirmado se excluyen.
- **Filtros** permite elegir idioma, categoría y uno o más dominios separados por comas. También podés tocar un dominio de los resultados. Dejá el campo vacío para volver a buscar en toda la web.
- **Buscar en un sitio** está debajo del buscador. Elegí un dominio de los resultados o de tu biblioteca, o escribí uno nuevo. Tocá **Toda la web** para quitar la restricción. Si el sitio todavía no aparece en los buscadores, podés pegar el enlace público de la obra directamente en Inicio.
- **Ficha de la obra** muestra el título, el dominio, la portada, la descripción y el idioma cuando están disponibles. Las ediciones de una misma obra priorizan VerManhwa y ManhwaWeb cuando tienen cobertura comparable, conservan otras fuentes disponibles y ordenan según capítulos listados únicos. Los conteos parciales se indican; no garantizan que las imágenes de cada capítulo estén disponibles. Las ediciones restantes se conservan como alternativas. Cada fuente tiene su propia ficha y progreso. Tocá Leer para comenzar el primer capítulo disponible, o elegí otro de la lista.
- **Capítulos** permite filtrar, desplazarte por la lista y elegir Desde el primero o Desde el último. La app recuerda el orden.

### Fuentes directas

Tocá el nombre para buscar dentro de ese dominio o ↗ para abrir su visor en el navegador. El selector se adapta al idioma. Prioriza VerManhwa (vermanhwa.com) y ManhwaWeb (www.manhwaweb.com). También incluye Olympus, LectorTMO (alternativa independiente al antiguo TMO), WEBTOON, MANGA Plus, MoarManga, Pepper & Carrot, Asura Scans, MangaToon, Tapas y GlobalComix. LeerManhwas en español y Manhwa18 en inglés requieren habilitar +18 en Ajustes. Se incorporaron Tappytoon, VIZ/Shonen Jump, Manta, Comikey, K MANGA, Pocket Comics, Toomics y Lezhin Comics como catálogos de enlace al visor del editor, junto a MANGA Plus. El acceso depende de cada plataforma, sus regiones y licencias; no se desbloquea contenido ni se presupone que los capítulos sean gratuitos. Toomics y Lezhin están ocultos sin +18.

### Rendimiento y cobertura (1.1.1)

La capa de consultas local, inspirada en la separación de fuentes de [Kotatsu](https://github.com/KotatsuApp/kotatsu-parsers) (proyecto archivado), comparte solicitudes simultáneas de metadatos, usa una caché RAM acotada y limita las consultas a cuatro concurrentes. El buscador muestra resultados progresivamente y compara hasta doce ediciones (cuatro en ahorro de datos). Los capítulos que solo existen como enlaces al visor o cuya disponibilidad no se pudo verificar se diferencian de los listados internos. Un 403 no se intenta eludir; se conserva la ficha y se ofrecen opciones de recuperación. La lectura vertical solicita imágenes al acercarse a ellas, y el modo ahorro limita aún más la precarga. No se incluyó código ni el catálogo completo de Kotatsu.

La búsqueda combina resultados web y catálogos públicos. Algunas fuentes solo muestran títulos recientes, requieren iniciar sesión o limitan las consultas externas. En esos casos usá la flecha. En Olympus, «Por confirmar» señala números intermedios deducidos del total y los extremos publicados. También podés escribir el número en la ficha para intentar abrirlo directamente.

## Tu biblioteca

Tocá **＋ Pendiente** en la ficha para guardar una obra. Al empezar a leer pasará a **En lectura**. Para cambiar su estado, usá los tres puntos de la portada. La Biblioteca incluye Pendiente, En lectura y Terminadas. Una obra marcada como **Abandonado** aparece solo en **Etiquetas → Abandonados** y deja de recibir actualizaciones mientras esté en esa lista.

## Lectura y descargas

- En la rueda de ajustes elegí lectura vertical, manga de derecha a izquierda o cómic de izquierda a derecha. En PC también podés usar dos páginas en ventanas amplias.
- Al final de un capítulo integrado seguí bajando con la rueda o volvé a deslizar hacia arriba. Si hay un capítulo siguiente disponible en el mismo idioma, el lector lo abre. La precarga puede consultar la primera imagen del capítulo siguiente.
- Tocá **↓** junto al capítulo y esperá **✓** para leer sin conexión. Las descargas, el progreso y las notas se guardan en el dispositivo. La app ya no importa archivos ni escanea el almacenamiento. Las obras guardadas con versiones anteriores se conservan.

El lector reconoce enlaces a capítulos e imágenes en el HTML público de páginas compatibles. En MoarManga podés escribir un número en el filtro y tocar **Abrir por número** para consultar capítulos anteriores. **Buscar otra fuente** recupera el título y mantiene el idioma. Si la web requiere una cuenta, un pago o un visor dinámico, podés guardar el enlace y abrirlo en el navegador. La detección de capítulos, el seguimiento y las descargas dependen del sitio. La app no traduce imágenes.

También hay catálogos integrados, novedades y seguimiento por RSS. La lectura de WEBTOON se realiza en su sitio oficial. [Pepper & Carrot](https://www.peppercarrot.com) es una obra de David Revoy y colaboradores bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Los resultados y la disponibilidad dependen de cada proveedor. No se incluyen obras, credenciales, mecanismos de desbloqueo ni acceso a capítulos privados. La app es gratuita y sin publicidad. MangaDex fue retirado de las consultas nuevas; se conservan las obras guardadas, sus notas, progreso y descargas existentes. Para solicitudes de retiro de grupos, escribí a contacto@covenantdevs.com con el identificador del grupo.

## Privacidad y actualizaciones

La biblioteca, el progreso y las anotaciones son locales. Sin cuenta ni servidor de THE COVENANT. Windows utiliza una conexión de bucle local privada para presentar la interfaz en WebView2. La app accede a internet desde tu conexión para consultar los proveedores, cargar imágenes y verificar novedades. Al filtrar por idioma, el buscador también consulta las páginas cuyo enlace no indica el idioma. Cada sitio puede recibir tu dirección IP, la consulta y las solicitudes de archivos.

Las series guardadas se revisan al iniciar y cada 30 minutos con la app visible fuera del lector, excepto las abandonadas. La flecha circular fuerza una revisión. En Ajustes podés pasar a modo manual. Una vez por día o al actualizar a mano se consulta sources.json en GitHub para actualizar los enlaces externos y los grupos excluidos. Los cambios de estructura o dominio de lectores nativos requieren revisar el adaptador y la lista de dominios permitidos en una nueva compilación.

El contenido +18 de fuentes clasificadas está oculto por defecto y requiere confirmación de mayoría de edad en Ajustes. La clasificación depende de los metadatos del proveedor. El filtro puede omitir contenido sin clasificar en resultados web. Los sitios externos aplican sus propios controles. Al borrar los datos de la aplicación se pierde la biblioteca local.

## Compilar

Con Node.js 22 o posterior, ejecutá npm ci y npm run build.

- Android 8 o superior con WebView actualizado. Con Java 21 y Android SDK 35, configurá ANDROID_HOME y ejecutá npm run apk. Por defecto se genera una firma de pruebas. Para firmar una distribución, suministrá WR_KEY y WR_PASS fuera del repositorio.
- Windows x64 con WebView2. Desde Linux con Go 1.24.4 o superior ejecutá bash desktop/build.sh después de la compilación web. El EXE es portátil y no está firmado con Authenticode.
- Para pruebas de interfaz instalá Python, Playwright, Chromium y Pillow. Ejecutá python smoke.py después de la compilación web. Las respuestas de red de esta prueba son simuladas. Las pruebas de red se ejecutan con go test . desde desktop.

El ícono utiliza los caracteres 魔女 en Noto Serif CJK JP Bold. Bibliotecas y licencias en THIRD_PARTY.txt.

## Mi actividad

El historial permite volver a un capítulo y distingue los que llegaste a leer hasta el final. **Mi perfil** muestra tiempo diario, semanal y anual desde la actualización, con pausa tras cinco minutos sin actividad. Los tres puntos de una obra permiten marcarla como favorita y organizarla en una o varias colecciones.

En Ajustes podés configurar estas opciones.

- El cambio automático intenta abrir otra edición al fallar la apertura. Comprueba el título normalizado, el idioma, el capítulo y el volumen cuando se informa. Mantiene el registro de la obra original. La numeración de las páginas puede variar. Si no encuentra una coincidencia, elegí otra fuente manualmente.
- La descarga automática del capítulo siguiente empieza con la app abierta cuando se detecta Wi-Fi y se comprueba la red antes de solicitar cada imagen. Está desactivada de inicio. El ahorro de datos pausa las descargas automáticas y la precarga.
- Las novedades se consultan al iniciar y cada media hora con la biblioteca visible o al tocar Actualizar. Mi actividad reúne los avisos. Para recibir avisos del sistema, activalos y permitilos en el dispositivo. El sistema operativo debe admitirlos. La app cerrada no revisa novedades.
- Guardá una copia JSON de tus series, progreso, colecciones, notas, historial y estadísticas. La copia es local, sin cifrar, e incluye también las obras restringidas guardadas. Las imágenes descargadas permanecen en el dispositivo. Restaurar pide confirmación y conserva las series que no figuran en la copia.

## Novedades de 0.5.0

- El botón de etiquetas junto a **Mi actividad** filtra por colección o favoritos. Elegí **Todas las colecciones** para volver. Mantené presionada una portada para organizarla.
- En **Filtros** encontrás el estado de las fuentes, novedades y sugerencias personalizadas. Los resultados compatibles se agrupan por título. Las rutas de catálogo se pueden actualizar dentro de los dominios admitidos. Algunos sitios requieren su propio visor.
- El calendario indica cuándo detectamos un capítulo. Los datos sobre publicación, autor, género y capítulo final dependen de cada catálogo. La consulta de adaptaciones abre una búsqueda externa.
- Hay desplazamiento automático, recorte de márgenes, ajustes por obra y cola de descargas por intervalo o volumen sobre capítulos cargados. Podés anticipar 1, 3 o 5 capítulos por Wi-Fi. La limpieza opcional solo afecta descargas automáticas leídas. Tras reiniciar, reanudá la cola manualmente.

## Perfiles, copias y WitchLink

En Ajustes → **Perfiles, copias y WitchLink** podés cambiar el color de acento, consultar la última versión en GitHub o crear otro perfil. La biblioteca previa permanece en Principal. El PIN es un bloqueo de pantalla del perfil. No cifra el almacenamiento. El desbloqueo del sistema depende de Android. El widget permite retomar la última lectura compatible. Usá Ctrl + K para buscar y Ctrl + coma para ajustes.

Se guardan hasta siete copias diarias locales de datos de lectura mientras usás la app. La desinstalación borra esas copias. Los archivos de libros e imágenes no se transfieren. Importá los mismos libros en el otro equipo antes de combinar.

WitchLink permite llevar los avances, las notas y los favoritos en un archivo cifrado. Conservá la clave por separado. Podés leer un QR desde una foto. En equipos compatibles podés intercambiar copias manualmente mediante una carpeta compartida. El enlace directo por Wi-Fi es experimental, necesita WebRTC y permiso de red. Verificá que los códigos coincidan en ambos dispositivos antes de enviar datos. Si la red impide la conexión, usá el archivo cifrado.

En **Mi perfil** elegí una foto y revisá el recorte cuadrado antes de guardar. **Mi año de lectura** genera una imagen con estadísticas y un QR de descarga para Android. Podés compartirla con el enlace a la APK. El resumen omite tu nombre, tu foto y los títulos que leíste.


## Historial de WitchManga 2.0 · Legado Kotatsu (retirado en 2.2.0)

Motor original de [Kotatsu parsers](https://github.com/KotatsuApp/kotatsu-parsers), compilado desde el commit exacto
`4d1e521aef7e4d9f41c65adda5e274509e93807c` (1.256 parsers en el manifiesto upstream).
No son 1.256 fuentes verificadas: algunos sitios o adaptadores archivados pueden estar caídos, bloqueados o haber cambiado.
Se habilitan fuentes de manga, manhwa, manhua y cómic compatibles con el idioma; las marcadas rotas y MangaDex se excluyen.
VerManhwa tiene prioridad; Kotatsu la clasifica como fuente adulta, por lo que su parser se consulta solo si el usuario habilita ese filtro.
ManhwaWeb conserva su conector independiente. Las búsquedas por lotes evitan saturar el dispositivo; «Buscar en más fuentes» amplía el alcance.
La integración usa únicamente recursos públicos sin autenticación; no ejecuta JavaScript de sitios ni resuelve desafíos o páginas restringidas.
Los adaptadores que requieren procesamiento especial de imágenes todavía no son compatibles con el puente.
Las instalaciones existentes de Android mantienen paquete y almacenamiento; en Windows descomprimí **todo** el ZIP y abrí WitchManga.exe.
Los archivos y el runtime deben permanecer juntos.

### Compilación reproducible

Requiere JDK 8/17/21, Gradle 8.14.3, Android SDK 35, Node y Go.
```bash
bash scripts/bootstrap-kotatsu.sh
npm ci
npm run build
gradle :engine:test
npm run apk
gradle :engine:installDist
bash desktop/build.sh
```
El workflow construye el ZIP de Windows con runtime Java integrado y el APK release no depurable, que se firma fuera de GitHub con la clave de producción. Los archivos fuente correspondientes
de WitchManga y de la dependencia Kotatsu original se incluyen en la distribución.

### Licencia y atribución

WitchManga 2.0 y el código derivado se distribuyen bajo GNU GPL v3 (ver LICENSE).
Copyright de los autores/contribuidores de Kotatsu y KotatsuApp; se conservan sus avisos originales en el código upstream.
WitchManga, adaptación e interfaz: The Covenant, 2026. Proyecto independiente; no afirma afiliación ni derechos sobre obras de terceros.
Las dependencias conservan sus propias licencias. La GPL del lector no otorga ningún permiso sobre las obras.

### 2.0.1 — lectura, ManhwaWeb y salud de fuentes

ManhwaWeb usa su API JSON pública para búsqueda, detalles, versiones publicadas de capítulos y listas ordenadas de imágenes. Los campos opcionales ausentes se toleran. No se inventan capítulos ni se saltan restricciones de acceso. Olympus y LectorXD quedan suspendidos de la búsqueda automática por los fallos reportados en el dispositivo; las descargas y fichas existentes se preservan. El motor distingue páginas detectadas de simples coincidencias, y pausa temporalmente los parsers con fallos repetidos. Se mantienen las preferencias de idioma y contenido.

`tools/SourceAudit.java` permite inventariar los 1.256 parsers fijados por la versión upstream:
```sh
gradle :engine:installDist
java -cp 'engine/build/install/engine/lib/*' tools/SourceAudit.java
```
La salud en vivo no se infiere de las marcas upstream ni de respuestas HTTP aisladas. La auditoría opcional consulta solo metadatos públicos; no descarga imágenes ni prueba fuentes principalmente adultas no solicitadas.


## 2.2.0 — Regreso a WitchEngine

Se retira la ejecución de Kotatsu de Android, Windows y búsqueda. El código histórico GPL y sus fuentes correspondientes permanecen en las releases anteriores. La compatibilidad de los registros antiguos transforma únicamente los enlaces públicos guardados: no solicita parsers nativos. Se preservan identificadores de obra, capítulos guardados, posiciones y descargas. La caché exclusivamente de metadatos usa un espacio nuevo. No se modifican permisos ni la ruta de almacenamiento.

El lector restaura la detección de imágenes dentro del artículo de un capítulo público, incluidos nombres opacos de CDN, sin aceptar portadas, publicidad o capítulos restringidos. Los diagnósticos distinguen extracción vacía, vista previa y errores HTTP. Las pruebas reproducen la migración y decodificación de los paneles. Las fuentes de terceros pueden cambiar; el éxito de las pruebas con datos sintéticos no implica disponibilidad de todos los catálogos.

Compilación actual: JDK 21, Gradle 8.14.3, Android SDK 35, Node 24 y Go para Windows. No requiere Kotlin ni un runtime Java en Windows.

### Candidato 2.2.1 · revisión de lectura

Se reproducen dos fallos reportados de 2.2.0 con datos sintéticos: extracción HTML vacía y HTTP 403 en el servidor de imágenes. Se acepta un contenedor de lectura explícito aunque la ruta de la imagen o su etiqueta hayan cambiado, conservando la detección de contenido ajeno, bloqueado y parcial. Se distingue la etapa de la consulta API, la descarga de imagen y la decodificación; la aplicación no intenta eludir respuestas 401, 403 y 429. Se conserva el avance anterior y se ofrece el enlace público al visor cuando corresponda. La verificación real de las fuentes afectadas sigue pendiente; la prueba de lectura real usa Pepper & Carrot (CC BY 4.0). No se modifican los permisos, la base de datos de la biblioteca ni las descargas.

### Candidato 2.2.2 · lectura y carga progresiva

Manwhas.net se incorpora como preferencia en español. Su adaptador web utiliza las rutas y formularios públicos; su compatibilidad en vivo aún no está confirmada. Ante un 404/410 de páginas de ManhwaWeb, se vuelve a pedir la lista de capítulos para resolver un identificador desactualizado solo si la coincidencia es inequívoca. No se eluden restricciones 401/403/429. El HTML de un contenedor de lectura explícito con numeración ambigua y sin total declarado permite visualizar las páginas detectadas sin marcar el capítulo completo ni descargarlo para lectura sin conexión. Si se declara un total incompatible o existe una restricción, se mantiene el estado de error.

Las portadas visibles y próximas se cargan progresivamente mediante una cola de dos solicitudes simultáneas, deduplicación y caché acotada; las tarjetas de descubrimiento se mantienen entre respuestas parciales. Se conservan permisos, identificadores, biblioteca y progreso. Los casos de regresión reproducen errores y formas públicas con datos sintéticos, no certifican la disponibilidad de fuentes externas.

### Candidato 2.2.3 · disponibilidad del lector e Inicio

La captura de 2.2.2 identifica el rechazo HTTP 403 durante la entrega de imágenes, no durante la consulta de API. Se añade la opción explícita de usar el visor web para una obra durante la sesión. Android abre una pestaña gestionada por el navegador (un navegador compatible presenta Custom Tabs); Windows conserva el navegador del sistema. No se cambian encabezados, no se transfieren cookies ni se extraen imágenes del visor; el sitio determina el acceso y el modo de lectura externo no altera el progreso.

Las portadas reconocen enlaces separados de la misma ficha, picture/srcset, atributos de carga diferida, metadatos relativos y marcadores de posición. Si falta la URL de portada, se consulta la ficha pública una vez mediante una cola de metadatos visible y acotada. Los rechazos se distinguen de las portadas ausentes, no se sustituyen ni se reintentan imágenes denegadas. Las consultas fallidas de Inicio conservan las fichas anteriores del mismo filtro durante la sesión. La biblioteca se muestra sin esperar la lectura secuencial de todas las portadas locales. Las regresiones usan ilustraciones sintéticas, y no certifican el acceso real a fuentes externas en el dispositivo.

### Candidato 2.2.4 · filtros compactos y disponibilidad real

Se reorganiza el panel de búsqueda: controles básicos, tres fuentes preferidas, catálogo adicional plegable y herramientas de descubrimiento separadas; se conserva la búsqueda por dominios. Inicio combina fuentes por turnos en vez de fijar los primeros resultados de una sola fuente. Las fichas con carátulas no disponibles se reubican en una lista compacta y se incorporan hasta doce sugerencias adicionales para reducir huecos. Una carátula retirada (404/410) puede refrescar su URL desde los metadatos públicos de la misma obra; no se intenta eludir un 403.

Después de que el usuario confirmó lectura normal en su navegador, ManhwaWeb se abre de manera predeterminada en el visor del sitio (Android: pestaña gestionada por el navegador; Windows: navegador del sistema). Puede elegirse el lector interno en configuración o por obra. La preferencia de obra se guarda por perfil y las descargas existentes siempre usan lectura interna. El visor no extrae imágenes ni marca automáticamente el avance. Los errores de acceso del servidor externo no se consideran reparados en el lector interno.

### Candidato 2.2.5 · lector interno único

Se elimina la navegación a visores de capítulos externos de Android y Windows y se migran las preferencias antiguas de cada perfil. Los capítulos disponibles se abren siempre en el lector integrado, incluidas copias locales existentes. Las fichas de fuentes sin soporte interno siguen identificadas como tales, sin ofrecer un navegador como lector ni atribuir acceso a una lista de capítulos. No se alteran restricciones de la fuente: 401/403 no se reintentan automáticamente, una página denegada dentro del capítulo no activa un botón de reintento ni refresca enlaces y el progreso previo sigue disponible. Los errores 404 recuperables conservan su tratamiento anterior. Ayuda incluye una prueba directa con Pepper & Carrot, de licencia abierta; la disponibilidad de fuentes externas requiere autorización y verificación independiente.

### Candidato 2.2.6 · motor web de imágenes interno

Visualización online mediante elementos de imagen del WebView/WebView2, usando la misma ruta de acceso HTTPS validada y sin construir blobs ni cambiar la identidad de las solicitudes. Solo las descargas offline necesitan una copia binaria, y siguen verificando los bytes. No se renderizan documentos ni scripts remotos. El puente Android conserva el estado HTTP de las solicitudes ya efectuadas para el diagnóstico; cuando no puede verificarse no se inventa un código ni se repite automáticamente una petición potencialmente rechazada. La vista Inicio carga las portadas mediante el decodificador web, en una cola de baja prioridad con metadatos limitados, y las fichas que no tienen portada van en un bloque plegable con filas uniformes. No cambia la política de acceso de las fuentes: las respuestas 401/403 y los límites de consultas se respetan.

### Candidato 2.2.7 · recuperación de páginas
- Las páginas visibles tienen prioridad sobre la precarga y las portadas. Las páginas fuera de vista conservan el nodo de imagen brevemente, dentro de un presupuesto acotado de memoria, para evitar cancelar y volver a pedir la misma imagen durante pequeños desplazamientos.
- La carga web original espera hasta 35 s; solo se repite automáticamente un error HTTP transitorio confirmado (una vez, misma URL). Los rechazos y los límites de la fuente no se reintentan. Una respuesta no identificada se puede volver a solicitar manualmente tras 30 s, sin alterar la URL ni cambiar de fuente. Los ajustes de lectura señalan las páginas con errores y permiten volver a ellas.
- Se amplía la lista de imágenes de un HTML parcial cuando hay una única lista de capítulo JSON pública, completa, ordenada y con URLs coincidentes. No se mezclan listas ambiguas ni contenido restringido.
- Se mantienen la firma, el identificador del paquete, el perfil, las descargas y las preferencias. Las pruebas simuladas no garantizan el estado de fuentes de terceros.

### 2.2.8 · continuidad y rendimiento
- Cerca del final de un capítulo, WitchEngine prepara en segundo plano los metadatos y la primera imagen del siguiente capítulo compatible. Reutiliza exactamente el mismo elemento WebView/WebView2 cuando el usuario avanza. Solo conserva un capítulo y una imagen de hasta 24 MiB estimados en memoria durante hasta 90 s; no agrega descargas persistentes. Respeta precarga desactivada, ahorro de datos, modo sin conexión y acceso restringido.
- Al pasar al capítulo siguiente o anterior desde el lector se conserva el contenido actual hasta que el nuevo está listo. Si tarda, se indica el capítulo que se está cargando y puede cancelarse sin perder el progreso. No se abre un navegador ni un diálogo de carga intermedio.
- La página seleccionada en modo vertical se monta inmediatamente. Se evita recalcular la geometría y el recorte cuando una imagen ya conocida vuelve al área de precarga. Se agrupan escrituras de progreso durante el desplazamiento, pero cada cambio de capítulo se guarda inmediatamente.
- Pruebas: transferencia del mismo raster precargado, una única consulta de metadatos, prioridades, cancelación, lectura sin precarga, errores de fuente y recuperación de páginas. Los tiempos reales siguen dependiendo de cada fuente y de la conexión.
