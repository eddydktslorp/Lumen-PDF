# Builds de Lumen PDF

Esta carpeta está reservada para los binarios compilados. Su contenido se ignora en Git salvo este README; los builds no deben versionarse.

## Builds disponibles (25-12-2026)

```text
artifacts/
├── pc/
│   └── Lumen-PDF-0.1.0-portable.exe   83,65 MB  (87.715.149 bytes)
├── mobile/
│   └── Lumen-PDF-0.1.0-debug.apk      5,31 MB   (5.564.486 bytes)
├── SHA256SUMS.txt
└── README.md
```

### Escritorio · Windows x64 portable

- Archivo: `pc/Lumen-PDF-0.1.0-portable.exe`
- Versión de producto: `0.1.0`
- SHA-256: `88b83cb306e7de2f22cbb2d84e29293dd525aa66e9f5941c35d646e7fae372bf`
- `appId`: `com.lumenpdf.app`
- No está firmado con un certificado de código: Windows puede mostrar el aviso habitual de SmartScreen.
- No incluye `LumenThumb.dll`; las miniaturas nativas del Explorador siguen pendientes de compilación y prueba.
- Prueba de arranque realizada sobre el paquete: la página carga con el puente `window.lumen`, `defaultApp.status()` responde y una lectura de ruta no autorizada es rechazada.

### Android · APK debug

- Archivo: `mobile/Lumen-PDF-0.1.0-debug.apk`
- Paquete: `com.lumenpdf.app`; `versionName 0.1.0`; `versionCode 101`.
- `minSdk 22`; `targetSdk 34`; `allowBackup=false`.
- SHA-256: `434ed5966d2c33bc5cb97bec0bcf489de596b363fa5997e04bdb4a5dd632fd9e`
- Es un APK **debug** instalable para pruebas; no es una build firmada para Google Play.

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

- `desktop/release/Lumen-PDF-0.1.0-portable.exe` → `artifacts/pc/`
- `mobile/android/app/build/outputs/apk/debug/app-debug.apk` → `artifacts/mobile/Lumen-PDF-0.1.0-debug.apk`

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
