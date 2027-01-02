# Actualizaciones de Lumen PDF

Lumen PDF comprueba si existe una versión nueva en GitHub Releases al iniciar (una vez) y cuando tú lo pides. Nunca descarga ni instala nada en segundo plano y no envía el contenido de tus documentos.

## Cómo funciona

El archivo [`updates/latest.json`](../updates/latest.json) es el manifiesto público de la versión estable. Se publica como asset `latest.json` en la release `v1.0.0` y también se versiona en `main`.

1. **Escritorio (Windows x64):** «Ajustes → Buscar actualizaciones» consulta `https://github.com/eddydktslorp/Lumen-PDF/releases/latest/download/latest.json`. Si hay una versión mayor, muestra las notas y el tamaño. Solo al pulsar **Descargar** baja el ejecutable portable a la carpeta de datos de Lumen y comprueba su tamaño y su SHA-256 con el verificador local `lumen-core`. La instalación sustituye el ejecutable portable cuando pulses **Instalar y reiniciar**; no se ejecuta un instalador externo ni se cierra la app sin avisar.
2. **Android:** «Ajustes y soporte → Buscar actualizaciones» consulta `https://raw.githubusercontent.com/eddydktslorp/Lumen-PDF/main/updates/latest.json`. Si hay una versión mayor, muestra las notas y ofrece un botón para abrir en el navegador la URL del APK publicada en GitHub. Android pide confirmación para instalar; Lumen no instala APK automáticamente.

La búsqueda de actualizaciones también se puede lanzar manualmente. Si falla la red o GitHub no responde, el visor sigue funcionando y el error se muestra solo en Ajustes.

## Formato del manifiesto

`schema` es `1`, `product` es `Lumen PDF` y `version` es una versión estable `x.y.z`. El manifiesto incluye `releasedAt`, `releaseUrl` y `notes` (texto plano, hasta 4000 caracteres), además de estas plataformas:

| Plataforma | `mode` | Asset de ejemplo | Instalación |
| --- | --- | --- | --- |
| `windows-x64` | `assisted` | `Lumen-PDF-1.0.0-portable.exe` | La app descarga, verifica e instala al confirmar. |
| `android` | `manual` | `Lumen-PDF-1.0.0-debug.apk` | La app abre la descarga; el usuario instala. |

Cada entrada tiene `asset` (solo el nombre del archivo), `url`, `size` (bytes) y `sha256` (64 caracteres hexadecimales en minúsculas). Las URL deben apuntar a `github.com/eddydktslorp/Lumen-PDF/releases/download/v<versión>/<asset>`; el validador de escritorio (`desktop/electron/updater-core.cjs`) rechaza otros dominios, rutas con separadores y tamaños o hashes inválidos.

## Generar el manifiesto

Desde la raíz, `npm run desktop:portable` y `npm run mobile:apk` copian su salida a `artifacts/` y regeneran automáticamente `updates/latest.json`, su copia en `artifacts/latest.json` y `artifacts/SHA256SUMS.txt`. El manifiesto necesita los dos artefactos en `artifacts/`; ejecuta ambos comandos antes de publicar.

Para recalcularlos a partir de los artefactos ya existentes:

```bash
npm run release:manifest -- --released-at 2027-01-02T00:30:00Z
```

Por defecto usa:

- `artifacts/pc/Lumen-PDF-<versión>-portable.exe`
- `artifacts/mobile/Lumen-PDF-<versión>-debug.apk`
- `updates/notas-<versión>.txt`
- la versión de `package.json` (se verifica que coincida con `desktop/package.json` y `mobile/package.json`)

El script calcula tamaños y SHA-256 reales, valida el manifest con el mismo núcleo que usa la app y escribe `updates/latest.json`, una copia en `artifacts/latest.json` y las sumas de verificación de ambos binarios y del manifiesto. Puedes indicar rutas alternativas con `--windows`, `--android`, `--notes`, `--released-at`; `--copy windows` o `--copy android` copian la salida empaquetada antes de generar los metadatos.

## Publicar una actualización

1. Ejecuta las pruebas y compila ambos artefactos para la versión estable con `npm run desktop:portable` y `npm run mobile:apk`; esos comandos copian los binarios y regeneran el manifiesto.
2. Si reemplazaste archivos a mano, ejecuta `npm run release:manifest` para recalcular el manifiesto y las sumas.
3. Haz commit y push de los cambios, incluido el manifiesto y las notas.
4. Actualiza la release existente de la misma versión (`v1.0.0`): conserva el tag y sustituye los assets por los builds nuevos y `latest.json`. Sube también el APK debug y el portable con el mismo nombre que enlaza el manifiesto.
5. Comprueba que `https://github.com/eddydktslorp/Lumen-PDF/releases/latest/download/latest.json` y la URL equivalente del APK respondan 200, y que los SHA-256 del manifiesto coincidan con los archivos publicados.

Para una versión futura, crea una release nueva con tag `v<versión>` y assets del mismo nombre que el manifest. No se reutiliza el tag de una versión ya publicada con binarios distintos sin actualizar el manifiesto y las notas.

## Límites y confianza

- El ejecutable y el APK **no están firmados con un certificado de código de pago**. Windows puede mostrar SmartScreen y Android pedirá permitir la instalación de fuentes desconocidas. Esto no cambia con el actualizador.
- En escritorio, `lumen-core.exe` es un binario local incluido en la app (`resources/native`), con código fuente abierto en `desktop/native/lumen-core`. Verifica el tamaño y el SHA-256 del archivo descargado, no la identidad del editor.
- La actualización de escritorio está pensada para Windows x64. macOS y Linux pueden compilarse, pero este flujo no les ofrece actualización automática.
- Android no puede instalar una APK sin intervención del usuario desde la app: se usa el navegador del sistema y la confirmación del instalador. La APK 1.0.0 es una build debug; no es una firma de Play Store.
- Las comprobaciones se hacen contra la red al iniciar y cuando tú las pides. No hay cuentas, analítica ni telemetría, y el contenido de los PDF no se sube.
