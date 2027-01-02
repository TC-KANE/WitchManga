# Verificación de distribución · 2.2.10

**Powered By The Covenant · WitchUI 4**

Inspección del binario de la [release v2.2.10](https://github.com/TC-KANE/WitchManga/releases/tag/v2.2.10). Esta revisión comprueba identidad criptográfica e integridad; no reemplaza el análisis antimalware ni equivale a la aprobación de Google o Microsoft.

## Android

- Identificador de paquete: `com.covenantdevs.witchmanga`.
- Firma APK v2 y v3: válida (comprobada con `apksigner verify --verbose --print-certs`).
- Aplicación no depurable: `android:debuggable=false`.
- Certificado SHA-256: `971a77901329b8b6b9e7520c1266a1fe8fbe41060ddd287266ce8ee060669495`.
- SHA-256 de WitchManga.apk: `d2c04eec945dac624e0d58f2f355566e539d97ad374cf89ecf2f29cdecb88150`, coincide con el activo publicado en GitHub.

El manifiesto contiene INTERNET, ACCESS_NETWORK_STATE y POST_NOTIFICATIONS. No se detectaron permisos de instalación de paquetes ni de acceso a todos los archivos.

Play Protect puede solicitar analizar una APK descargada fuera de Google Play, incluso si su firma es válida. Elegí **Analizar app** y mantené la protección activa. Si Google detecta una amenaza, no instales el archivo y revisá el resultado. [Ayuda de Play Protect](https://support.google.com/googleplay/answer/2812853).

## Windows

- Archivo inspeccionado: WitchManga.exe (dentro de WitchManga-Windows.zip).
- SHA-256 del ejecutable: `459d1a0d7f062831109141b9415ad12b4a74ddf578bb7195eb0be6d2ce543340`.
- Firma Authenticode: no presente en la versión inspeccionada.

SmartScreen evalúa la reputación del archivo y su editor. Una firma de confianza y consistencia de editor pueden reducir avisos, pero no garantizan eliminar todos los avisos de una nueva versión. Si Windows detecta una amenaza real, no ejecutes el archivo. [Documentación de Microsoft sobre SmartScreen](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation).

## Distribución

Descargá únicamente desde el repositorio original. Usá `SHA256SUMS.txt` de cada release para comprobar la descarga. Los certificados de Android se mantienen entre actualizaciones; nunca se publican las claves privadas. Para Windows, una firma Authenticode de confianza requiere un proveedor y una identidad de editor verificados.
