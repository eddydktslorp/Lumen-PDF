# Lumen PDF

Visor y editor de PDF local-first para **Windows, Linux y macOS** (aplicación Electron) y **Android** (aplicación Capacitor). Sirve para leer, anotar y organizar PDF sin cuentas, sin nube obligatoria y sin subir los documentos a un servidor. Ambas aplicaciones comparten el enfoque de producto y el motor PDF (pdf.js + pdf-lib), pero son paquetes npm independientes.

## Inicio rápido

Desde la raíz del repositorio:

```bash
npm run setup        # npm ci en desktop/ y mobile/
npm run build        # tipos + compilación web de ambas apps
npm test             # pruebas del actualizador y del verificador Rust
```

Desarrollo:

```bash
npm run dev:desktop          # interfaz de escritorio en http://localhost:5173
npm run dev:desktop:electron # Vite + ventana Electron
npm run dev:mobile           # interfaz móvil en el navegador
```

Las dos apps usan el puerto **5173** con `strictPort`; ejecuta un servidor de desarrollo cada vez o cambia el puerto de uno.

Para comprobar tipos por separado: `npm run typecheck`. La versión actual es **1.0.0**.

## Requisitos

- **Node.js 18+** y npm.
- **Escritorio:** Rust estable (`rustup`) para compilar el verificador `lumen-core`, que se empaqueta automáticamente. Para generar el portable se necesita Windows; `npm run desktop:portable` compila el núcleo Rust, comprueba tipos y empaqueta.
- **Android:** JDK 17 y Android SDK con la plataforma 34; `npm run mobile:apk` genera la APK debug.
- La DLL de miniaturas del Explorador es opcional y se compila aparte; consulta [`desktop/native/README.md`](desktop/native/README.md).

## Compilar y empaquetar

Guías detalladas: **[escritorio](desktop/README.md)**, **[Android](mobile/README.md)** y **[actualizaciones](docs/ACTUALIZACIONES.md)**.

```bash
npm run desktop:portable   # copia el portable a artifacts/pc/ y actualiza los metadatos
npm run mobile:apk         # copia la APK a artifacts/mobile/ y actualiza los metadatos
npm run mobile:sync        # compila la web y sincroniza el proyecto Android
npm run release:manifest   # recalcula los metadatos desde los binarios de artifacts/
```

Los dos comandos de empaquetado copian su resultado a `artifacts/pc/` y `artifacts/mobile/` y regeneran `updates/latest.json`, `artifacts/latest.json` y `artifacts/SHA256SUMS.txt` con los binarios presentes en `artifacts/`. Esa carpeta está ignorada por Git; su estructura y hashes están en [`artifacts/README.md`](artifacts/README.md). El núcleo Rust se prueba con `cargo test --manifest-path desktop/native/lumen-core/Cargo.toml` y se empaqueta como `resources/native/lumen-core.exe`.

La app consulta si hay una versión nueva al iniciar (una vez) y cuando se pulsa «Buscar actualizaciones». En Windows x64 se descarga la actualización, se verifica tamaño y SHA-256 con `lumen-core` y se instala al confirmar. En Android se muestra la versión nueva y se abre la descarga del APK; la instalación la confirma el usuario en Android. El formato, los límites y cómo se regenera el manifiesto están en [`docs/ACTUALIZACIONES.md`](docs/ACTUALIZACIONES.md).

## Capturas

Capturas reales de la versión 1.0.0 con el PDF de bienvenida:

| Escritorio | Android |
| --- | --- |
| ![Visor de Lumen PDF en escritorio](docs/capturas/escritorio-principal.png) | ![Visor de Lumen PDF en Android](docs/capturas/movil-principal.png) |

| Ajustes en escritorio | Ajustes en Android |
| --- | --- |
| ![Ajustes, actualizaciones y Lumen Studio en escritorio](docs/capturas/escritorio-ajustes.png) | ![Ajustes, actualizaciones y soporte en Android](docs/capturas/movil-ajustes.png) |

Las vistas de Lumen Studio están en [escritorio](docs/capturas/escritorio-studio.png) y [Android](docs/capturas/movil-studio.png).

## Límites

- El portable de escritorio y la APK son builds **sin firma de código de pago**. Windows puede mostrar SmartScreen y Android pedirá permitir la instalación de fuentes desconocidas. La APK publicada es **debug**, no una build de Play Store.
- La actualización integrada de escritorio está pensada para **Windows x64**. macOS y Linux se pueden compilar, pero no tienen actualizador dentro de la app. Android muestra y abre la descarga del APK, pero no instala en silencio.
- No hay sincronización entre dispositivos ni cuentas. En la app de escritorio para Windows, Ajustes permite activar el inicio automático (desactivado por defecto) y arrancar en la bandeja del sistema; en Android no hay servicio en segundo plano ni autoarranque. Las preferencias y los documentos recientes se guardan en el almacenamiento local de la app; desinstalarla elimina sus datos.
- El inicio automático de escritorio usa el registro de Windows con un lanzador en la carpeta Inicio como respaldo. Algunas políticas de seguridad o antivirus pueden impedir el cambio; si eso ocurre, la app avisa y no activa el ajuste.
- La app no incluye `LumenThumb.dll`; las miniaturas nativas del Explorador deben compilarse aparte. Las anotaciones de texto incrustan Noto Sans (SIL OFL).
- Las pruebas de escritorio se hicieron sobre el ejecutable empaquetado; la interfaz móvil se revisó en Chrome/Brave con emulación táctil, **no en un dispositivo Android físico**.
- La red se usa solo para comprobar actualizaciones (una consulta al iniciar y cuando la pides) o al abrir un enlace de apoyo; el contenido de los PDF no se envía.

## Autoría

Desarrollado por **eddydktslorp**. Su perfil público es <https://github.com/eddydktslorp>. La app muestra «Por eddydktslorp» en Ajustes, con enlace a ese perfil.

## Licencia

© 2027 **eddydktslorp**. El código original de Lumen PDF se distribuye bajo la [PolyForm Noncommercial License 1.0.0](LICENSE): se permite usar, copiar, modificar y redistribuir sin coste para fines no comerciales conservando el aviso de autoría y la licencia. El aviso de copyright también está en [NOTICE](NOTICE). El uso comercial no está permitido. Es una licencia de código disponible, no una licencia de código abierto aprobada por la OSI. Las dependencias y recursos de terceros conservan sus propias licencias.

## Apoyo

Este proyecto es libre y no comercial. Si te sirve, puedes apoyar su desarrollo en [Ko-fi](https://ko-fi.com/eddydktslorp) o con [Yape (QR)](https://raw.githubusercontent.com/eddydktslorp/Lumen-PDF/main/docs/capturas/apoyo-qr.png).

<a href="https://raw.githubusercontent.com/eddydktslorp/Lumen-PDF/main/docs/capturas/apoyo-qr.png">
  <img src="https://raw.githubusercontent.com/eddydktslorp/Lumen-PDF/main/docs/capturas/apoyo-qr.png" alt="QR de apoyo de eddydktslorp (Yape)" width="180">
</a>
