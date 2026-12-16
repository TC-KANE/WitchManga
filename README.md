# WitchManga　魔女

Lector de manga, manhwa, manhua y cómics para Android y Windows, basado en WitchReader. Versión 0.2.0 de THE COVENANT · En pruebas.

**[Descargar para Android](https://github.com/TC-KANE/WitchManga/releases/latest/download/WitchManga.apk)** · **[Descargar para Windows x64](https://github.com/TC-KANE/WitchManga/releases/latest/download/WitchManga.exe)** · [Todas las versiones](https://github.com/TC-KANE/WitchManga/releases)

En Android instalá la APK firmada por THE COVENANT. En Windows abrí el ejecutable portátil con WebView2 instalado.

## Empezar

- **Explorar series** permite buscar por título, elegir fuente y filtrar por categoría. En **Ajustes** o en el buscador elegí Español, Inglés o Ambos. Español incluye las ediciones latinoamericanas. El idioma depende de las traducciones publicadas. La interfaz está en español.
- **Por leer** guarda una obra para más adelante. Abrí la portada para retomar la lectura. Mantenela presionada, hacé clic derecho o tocá los tres puntos para cambiar de lista o corregir el tipo de obra.
- **Biblioteca** reúne todas tus obras, incluidas las que dejaste. También podés ver En lectura, Por leer, Terminadas y Dejadas por separado. La clasificación de MangaDex usa el idioma original. Las otras fuentes y los archivos locales usan una categoría estimada que se puede editar.
- **Añadir archivos** admite CBZ, ZIP de imágenes en orden natural, PDF y EPUB sin DRM. Máximo 128 MB por archivo. La búsqueda automática es opcional. Android 11 y posteriores requieren acceso a todos los archivos para buscar en el almacenamiento compartido. El selector manual funciona sin ese permiso.
- **Lectura** ofrece páginas de derecha a izquierda o izquierda a derecha y una tira vertical para capítulos ilustrados y CBZ. En PC podés activar libro abierto en ventanas amplias. El toque muestra u oculta los controles sin desplazar las páginas. Las notas y los marcadores se guardan por capítulo. La selección de citas requiere texto en el documento.
- **Sin conexión**. En los capítulos integrados, tocá ↓ y esperá el símbolo ✓ antes de desconectarte. Las copias se guardan solo en tu dispositivo. Abrir una página en línea no descarga el capítulo completo de manera permanente.

## Leer desde la web

1. En **Explorar series**, escribí el título y tocá **Buscar en toda la web**. Se abre Google en tu navegador con el idioma elegido. Podés buscar manga, manhwa, manhua y cómics sin depender de una lista de sitios.
2. Copiá el enlace HTTPS público de una serie o capítulo. Pegalo en el buscador de WitchManga y tocá **Buscar**. Elegí una categoría si querés indicarla al importar.
3. Usá **Añadir sitio** para guardar una web en tu dispositivo y asignarle un idioma. Podés guardar el dominio para buscar dentro de ese sitio con Google o pegar una plantilla como `https://ejemplo.org/buscar?q={q}` para usar su propio buscador. Tocá el nombre guardado para buscar. Desde **Añadir sitio** también podés editar o quitar fuentes.

El lector reconoce enlaces a capítulos e imágenes en el HTML público de páginas compatibles. Cuando falta información de idioma, usa el idioma elegido o español si elegiste Ambos. Si la web requiere una cuenta, un pago, redirecciones o un visor dinámico, podés guardar el enlace y abrirlo en el navegador. La detección de capítulos, el seguimiento y las descargas dependen del sitio. La app no traduce imágenes.

También hay catálogos integrados, novedades y seguimiento por RSS. La lectura de WEBTOON se realiza en su sitio oficial. [Pepper & Carrot](https://www.peppercarrot.com) es una obra de David Revoy y colaboradores bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Los resultados y la disponibilidad dependen de cada proveedor. No se incluyen obras, credenciales, mecanismos de desbloqueo ni acceso a capítulos privados. La app es gratuita y sin publicidad. Los créditos de traducción de MangaDex se muestran en el selector y en el lector. Para solicitudes de retiro de grupos, escribí a contacto@covenantdevs.com con el identificador del grupo.

## Privacidad y actualizaciones

La biblioteca, el progreso y las anotaciones son locales. Sin cuenta ni servidor de THE COVENANT. Windows utiliza una conexión de bucle local privada para presentar la interfaz en WebView2. La app accede a internet desde tu conexión para consultar los proveedores, cargar imágenes y verificar novedades. Cada sitio puede recibir tu dirección IP, la consulta y las solicitudes de archivos.

Las series guardadas se revisan al iniciar y cada 30 minutos con la app visible fuera del lector, excepto las abandonadas. La flecha circular fuerza una revisión. En Ajustes podés pasar a modo manual. Una vez por día o al actualizar a mano se consulta sources.json en GitHub para actualizar los enlaces externos y los grupos excluidos. Los cambios de estructura o dominio de lectores nativos requieren revisar el adaptador y la lista de dominios permitidos en una nueva compilación.

El contenido +18 de fuentes clasificadas está oculto por defecto y requiere confirmación de mayoría de edad en Ajustes. La clasificación depende de los metadatos del proveedor. La app no filtra los archivos que importes, ni controla el contenido de páginas externas. Al borrar los datos de la aplicación se pierde la biblioteca local.

## Compilar

Con Node.js 22 o posterior, ejecutá npm ci y npm run build.

- Android 8 o superior con WebView actualizado. Con Java 21 y Android SDK 35, configurá ANDROID_HOME y ejecutá npm run apk. Por defecto se genera una firma de pruebas. Para firmar una distribución, suministrá WR_KEY y WR_PASS fuera del repositorio.
- Windows x64 con WebView2. Desde Linux con Go 1.24.4 o superior ejecutá bash desktop/build.sh después de la compilación web. El EXE es portátil y no está firmado con Authenticode.
- Para pruebas de interfaz instalá Python, Playwright, Chromium y Pillow. Ejecutá python smoke.py después de la compilación web. Las respuestas de red de esta prueba son simuladas. Las pruebas de catálogo se ejecutan con go test . desde desktop.

El ícono utiliza los caracteres 魔女 en Noto Serif CJK JP Bold. Bibliotecas y licencias en THIRD_PARTY.txt.
