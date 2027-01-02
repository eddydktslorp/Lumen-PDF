# Builds de Lumen PDF

Esta carpeta está reservada para los binarios compilados. Su contenido se ignora en Git salvo este README; los builds no deben versionarse.

## Builds disponibles · versión 1.0.0 (enero de 2027)

```text
artifacts/
├── pc/
│   └── Lumen-PDF-1.0.0-portable.exe   84,03 MB  (88.114.202 bytes)
├── mobile/
│   └── Lumen-PDF-1.0.0-debug.apk       6,40 MB   (6.706.234 bytes)
├── latest.json                         metadatos del actualizador
├── SHA256SUMS.txt
└── README.md
```

### Escritorio · Windows x64 portable

- Archivo: `pc/Lumen-PDF-1.0.0-portable.exe`
- Versión de producto: `1.0.0`
- Tamaño: `88.114.202` bytes
- SHA-256: `e0b38f64ae90a719ed68bf120dc7bb3591fd23e064821c8126ff5654dd4bc805`
- `appId`: `com.lumenpdf.app`
- Incluye el verificador Rust `lumen-core` en `resources/native/lumen-core.exe`.
- No está firmado con un certificado de código: Windows puede mostrar el aviso habitual de SmartScreen.
- No incluye `LumenThumb.dll`; las miniaturas nativas del Explorador siguen pendientes de compilación y prueba.

### Android · APK debug

- Archivo: `mobile/Lumen-PDF-1.0.0-debug.apk`
- Paquete: `com.lumenpdf.app`; `versionName 1.0.0`; `versionCode 10001`.
- Tamaño: `6.706.234` bytes
- `minSdk 22`; `targetSdk 34`; `allowBackup=false`.
- SHA-256: `819a8720bb4932375215920b31ff1afb176bdd4b99fe3b3c8627cdb46770c96b`
- Es un APK **debug** instalable para pruebas; no es una build firmada para Google Play.

### Metadatos del actualizador y comprobaciones

`latest.json` se publica como asset de la release y también se versiona en `../updates/latest.json`. Contiene la versión, las notas, y el tamaño y SHA-256 de los dos artefactos. En Windows, `lumen-core` comprueba el archivo descargado antes de instalarlo. En Android, la app solo abre la página de descarga del APK; la instalación la confirma el usuario.

`SHA256SUMS.txt` cubre el portable, la APK y `latest.json`. Para comprobar desde la raíz del repositorio:

```powershell
Get-Content artifacts/SHA256SUMS.txt | ForEach-Object {
  $hash, $rel = $_ -split '  ', 2
  $actual = (Get-FileHash -LiteralPath (Join-Path artifacts $rel) -Algorithm SHA256).Hash.ToLower()
  "{0}  {1}" -f ($(if ($actual -eq $hash) { 'OK  ' } else { 'FAIL' })), $rel
}
```

### Cambios de esta versión

- **Lumen Studio aplicado a la interfaz real:** `StudioProvider`, `studio.css`, tokens `--studio-*` y `data-studio="lumen"` se usan en escritorio y móvil. Ajustes muestra la sección visible Lumen Studio con sus muestras de color.
- **Ajustes y soporte en ambas apps:** tema, privacidad, actualizaciones, inicio automático de Windows en escritorio, apoyo voluntario con Ko-fi o Yape/QR, y enlace de autoría «Por eddydktslorp».
- **Actualizador integrado:** `updates/latest.json` es el manifiesto público. La app consulta una vez al iniciar y al pulsar «Buscar actualizaciones». En Windows x64 la descarga y la instalación son acciones explícitas; en Android se abre la descarga del APK y Android pide confirmación.
- **Verificador local en Rust:** `lumen-core` calcula SHA-256, comprueba tamaño y escribe errores JSON con códigos de salida estables; tiene pruebas unitarias y se incluye en el portable.
- **Accesibilidad y táctil:** objetivos de 44 px en la app móvil, hojas y diálogos con portal, foco atrapado y cierre con Escape, y protección contra clics sintetizados después de un pellizco.
- **Estabilidad del visor móvil:** el zoom conserva el punto focal, las páginas no se desmontan durante el gesto, el renderizado por canvas se serializa y la hidratación de tamaños espera y se hace por lotes.
- **Documentación y confianza:** README con inicio rápido, arquitectura, compilación, límites y apoyo; capturas reales en `../docs/capturas/`; `NOTICE` y licencia PolyForm Noncommercial 1.0.0 actualizada a 2027.
- El pellizco ya no se interpreta como un toque ni navega a otra página. En una prueba con un PDF de 24 páginas, la primera página estuvo dibujada en ~0,30 s y la segunda en ~0,31 s.
- El canvas se limita a 2400 px de lado y ~3 MP para que el zoom alto no dispare la memoria ni el coste de rasterizado.
- En una prueba con 112 páginas y CPU simulada 4× más lenta, el pellizco de entrada y salida mantuvo la página 8 y las tareas largas del pellizco de entrada bajaron de 11 a 1.

### Estado de las pruebas

- `npm test` cubre el validador de actualizaciones, el verificador Rust y la comprobación de tipos móvil.
- El ejecutable de escritorio se arrancó empaquetado y se comprobó que carga un PDF y que el actualizador valida su respuesta.
- La interfaz móvil se revisó con el servidor de desarrollo en Brave con emulación táctil; **no se probó en un dispositivo Android físico**. El APK se compiló con JDK 17 y Android SDK 34.
- El inicio automático se probó en el portable empaquetado: la interfaz muestra y guarda la preferencia, pero este entorno bloqueó al proceso de Electron tanto el registro `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` como la carpeta Inicio (`EPERM`). La app avisa del bloqueo y deja el ajuste desactivado; no se pudo confirmar el arranque en una sesión nueva de Windows.

## Regenerar los builds

Desde la raíz de `lumen-pdf-repo`:

```bash
npm run setup

# Escritorio: requiere Windows y Rust para el portable
npm run desktop:portable

# Android: requiere JDK 17 y Android SDK con la plataforma 34
npm run mobile:apk
```

Los dos comandos copian su salida a `artifacts/pc/Lumen-PDF-1.0.0-portable.exe` y `artifacts/mobile/Lumen-PDF-1.0.0-debug.apk` y regeneran `updates/latest.json`, `artifacts/latest.json` y `artifacts/SHA256SUMS.txt`. El manifiesto se calcula con los dos binarios que haya en `artifacts/`, así que ejecuta ambos comandos antes de publicar. Si los sustituyes a mano, ejecuta `npm run release:manifest` para recalcular los hashes y las sumas.

## Notas

- El ejecutable de escritorio es la versión **portable** de 64 bits para Windows.
- El APK es **debug**, instalable en un dispositivo Android sin firma de distribución. Para Google Play hay que generar un release firmado y actualizar `targetSdk`.
- La carpeta `artifacts/` y su contenido están excluidos de Git, excepto este README.
