# WitchManga　魔女

Lector de manga, manhwa, manhua y cómics para Android y Windows, basado en WitchReader. Versión inicial 0.1.0 de THE COVENANT.

## Empezar

- **Explorar series** permite buscar por título, elegir fuente y filtrar por categoría. En **Ajustes** o en el buscador elegí Español, Inglés o Ambos. Español incluye las ediciones latinoamericanas. El idioma depende de las traducciones publicadas. La interfaz está en español.
- **Por leer** guarda una obra para más adelante. Abrí la portada para retomar la lectura. Mantenela presionada, hacé clic derecho o tocá los tres puntos para cambiar de lista o corregir el tipo de obra.
- **Biblioteca** reúne todas tus obras, incluidas las que dejaste. También podés ver En lectura, Por leer, Terminadas y Dejadas por separado. La clasificación de MangaDex usa el idioma original. Las otras fuentes y los archivos locales usan una categoría estimada que se puede editar.
- **Añadir archivos** admite CBZ, ZIP de imágenes en orden natural, PDF y EPUB sin DRM. Máximo 128 MB por archivo. La búsqueda automática es opcional. Android 11 y posteriores requieren acceso a todos los archivos para buscar en el almacenamiento compartido. El selector manual funciona sin ese permiso.
- **Lectura** ofrece páginas de derecha a izquierda o izquierda a derecha y una tira vertical para capítulos ilustrados y CBZ. En PC podés activar libro abierto en ventanas amplias. El toque muestra u oculta los controles sin desplazar las páginas. Las notas y los marcadores se guardan por capítulo. La selección de citas requiere texto en el documento.
- **Sin conexión**. En los capítulos integrados, tocá ↓ y esperá el símbolo ✓ antes de desconectarte. Las copias se guardan solo en tu dispositivo. Abrir una página en línea no descarga el capítulo completo de manera permanente.

## Fuentes

| Fuente | Idiomas | Alcance de esta versión |
|---|---|---|
| [MangaDex](https://mangadex.org) | Español e inglés | Búsqueda, portadas, capítulos, créditos del grupo y lectura cuando hay páginas disponibles. Las ediciones externas abren el sitio editorial. |
| [Pepper & Carrot](https://www.peppercarrot.com) | Español e inglés | Episodios ilustrados de David Revoy y colaboradores, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| Olympus Scanlation | Español | Selección de novedades y enlaces de serie o capítulo. Se agregan los capítulos enlazados al navegar. No se indexa todo el catálogo. |
| [WEBTOON](https://www.webtoons.com) | Español e inglés | Buscá en el sitio y pegá la URL de la serie en Explorar. El RSS público muestra episodios recientes. La lectura se realiza en WEBTOON. |
| ManhwaWeb | Español | Enlace externo y búsqueda web desde Más fuentes. Sin lectura integrada ni seguimiento. |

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

El ícono utiliza los caracteres 魔女 en Noto Serif CJK JP Bold. Bibliotecas y licencias en THIRD_PARTY.txt. La separación del lector y los adaptadores toma como referencia conceptual [Kotatsu](https://github.com/KotatsuApp/Kotatsu) y [kotatsu-parsers](https://github.com/KotatsuApp/kotatsu-parsers). La implementación de WitchManga es independiente.
