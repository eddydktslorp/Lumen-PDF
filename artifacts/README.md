# Builds de Lumen PDF

Esta carpeta está reservada para los binarios compilados. Su contenido se ignora en Git salvo este README; los builds no deben versionarse.

## Builds disponibles · versión 1.0.0 (25-12-2026)

```text
artifacts/
├── pc/
│   └── Lumen-PDF-1.0.0-portable.exe   83,65 MB  (87.712.864 bytes)
├── mobile/
│   └── Lumen-PDF-1.0.0-debug.apk      5,31 MB   (5.565.849 bytes)
├── SHA256SUMS.txt
└── README.md
```

### Escritorio · Windows x64 portable

- Archivo: `pc/Lumen-PDF-1.0.0-portable.exe`
- Versión de producto: `1.0.0`
- SHA-256: `8d0f92fd9867332d1b36d7bda0cc2aee1c776a353095d89492bcff51aa752b4e`
- `appId`: `com.lumenpdf.app`
- No está firmado con un certificado de código: Windows puede mostrar el aviso habitual de SmartScreen.
- No incluye `LumenThumb.dll`; las miniaturas nativas del Explorador siguen pendientes de compilación y prueba.

### Android · APK debug

- Archivo: `mobile/Lumen-PDF-1.0.0-debug.apk`
- Paquete: `com.lumenpdf.app`; `versionName 1.0.0`; `versionCode 10001`.
- `minSdk 22`; `targetSdk 34`; `allowBackup=false`.
- SHA-256: `2170316bda10f32feefe99a8ba35c5026090a48f06264a4522f9c24c93959230`
- Es un APK **debug** instalable para pruebas; no es una build firmada para Google Play.

### Cambios de esta versión

- **Bloqueo de descarga durante el pellizco:** mientras hay dos dedos activos ninguna página se desmonta, aunque el gesto dure varios segundos o la transformación la saque temporalmente del viewport. Al soltar se recalcula la visibilidad y se liberan solo las páginas realmente alejadas.
- **Las páginas visibles ya no se quedan en blanco al pellizcar:** si el `IntersectionObserver` las marca fuera de vista durante la transformación del gesto, su canvas se conserva (histéresis de 1,4 s) y se vuelve a comprobar la visibilidad al asentar el visor.
- **Zoom sin saltos de página:** el ancla espera a que la altura real del contenedor confirme la nueva escala, bloquea el cambio de página por el scroll provisional y recalcula la página en el frame siguiente; el scroll normal se reanuda al soltar.
- **Renderizado serializado y priorizado:** `pdf.js` dibuja un canvas a la vez, empieza por la página visible y renderiza el texto después; al asentar el zoom se descartan las páginas que quedaron fuera del margen.
- **Carga de páginas prioritaria:** la hidratación de tamaños ya no lanza 32 peticiones al abrir; espera 700 ms y procesa lotes de 8 con pausas, dejando libre a `pdf.js` para dibujar las primeras páginas.
- En una prueba con un PDF de 24 páginas, la primera página estuvo dibujada en ~0,30 s y la segunda en ~0,31 s.
- El canvas se limita a 2400 px de lado y ~3 MP para que el zoom alto no dispare la memoria ni el coste de rasterizado.
- En una prueba con 112 páginas y CPU simulada 4× más lenta, el pellizco de entrada y salida mantuvo la página 8, el scroll normal siguió actualizando la página y las tareas largas del pellizco de entrada bajaron de 11 a 1.
- El pellizco ya no se interpreta como un toque ni navega a otra página; la página permanece estable al aumentar o reducir el zoom.
- Navegación y `scroll` del visor ya no se desvían por el ajuste automático de tamaño.
- Se cancelan correctamente el dibujo, la selección y el arrastre de hojas cuando aparece un segundo dedo.
- El doble toque de presentación se reinicia después de movimientos o pellizcos.

### Comprobación de integridad

Desde la raíz del repositorio:

```powershell
Get-Content artifacts/SHA256SUMS.txt | ForEach-Object {
  $hash, $rel = $_ -split '  ', 2
  $actual = (Get-FileHash -LiteralPath (Join-Path artifacts $rel) -Algorithm SHA256).Hash.ToLower()
  "{0}  {1}" -f ($(if ($actual -eq $hash) { 'OK  ' } else { 'FAIL' })), $rel
}
```

## Regenerar los builds

Desde la raíz de `lumen-pdf-repo`:

```bash
npm run setup

# Escritorio: requiere Windows para el portable
npm run desktop:portable

# Android: requiere JDK 17 y Android SDK con la plataforma 34
npm run mobile:apk
```

Después copia los resultados:

- `desktop/release/Lumen-PDF-1.0.0-portable.exe` → `artifacts/pc/`
- `mobile/android/app/build/outputs/apk/debug/app-debug.apk` → `artifacts/mobile/Lumen-PDF-1.0.0-debug.apk`

Genera el archivo de comprobación desde la raíz:

```powershell
Get-FileHash artifacts/pc/*.exe, artifacts/mobile/*.apk -Algorithm SHA256 |
  ForEach-Object { "{0}  {1}" -f $_.Hash.ToLower(), ($_.Path -replace '^.*\\artifacts\\', '') } |
  Set-Content artifacts/SHA256SUMS.txt -Encoding ascii
```

## Notas

- El ejecutable de escritorio es la versión **portable** de 64 bits para Windows.
- El APK es **debug**, instalable en un dispositivo Android sin firma de distribución. Para Google Play hay que generar un release firmado y actualizar `targetSdk`.
- La carpeta `artifacts/` y su contenido están excluidos de Git, excepto este README.
