# Miniaturas de PDF en el Explorador de Windows

El Explorador no permite que una app (Electron incluido) ponga miniaturas a sus archivos:
hace falta un **proveedor de miniaturas** nativo (`IThumbnailProvider`). Aquí está el de Lumen.

> **Estado:** el código está escrito sobre la API de PDF del propio Windows (`Windows.Data.Pdf`),
> pero **no se ha compilado ni probado en Windows** (se desarrolló en un entorno Linux).
> La primera compilación puede requerir algún ajuste menor.

## Compilar (una sola vez, en Windows)

1. Instala *Visual Studio Build Tools* con la carga de trabajo **Desarrollo para el escritorio con C++**
   (incluye el Windows SDK con C++/WinRT).
2. Abre **x64 Native Tools Command Prompt for VS**.
3. `cd native\thumbnail-provider` y ejecuta `build.bat` → genera `native\bin\LumenThumb.dll`.
4. Desde la raíz: `npm run electron:build`. La DLL se empaqueta dentro del `.exe` portable
   (`extraResources`) y no hay que distribuirla aparte.

## Cómo se activa

Al aceptar «¿Usar Lumen PDF como visor predeterminado?» (o desde *Ayuda → Establecer como visor de PDF
predeterminado…*), la app copia la DLL a `%APPDATA%\Lumen PDF\thumbhandler\` y la registra en
`HKCU` (sin permisos de administrador):

- `HKCU\Software\Classes\CLSID\{7B1C6E3A-2D41-4B8E-9C55-5A3F0E8D1A42}`
- `HKCU\Software\Classes\SystemFileAssociations\.pdf\ShellEx\{e357fccd-a995-4576-b01f-234630154e96}`

Después de registrar, Windows puede tardar en mostrar las miniaturas nuevas por su caché. Si no aparecen:
Configuración → Sistema → Almacenamiento → Archivos temporales → *Miniaturas*, o cierra y abre el Explorador.

## Quitar la integración

```bat
reg delete "HKCU\Software\Classes\CLSID\{7B1C6E3A-2D41-4B8E-9C55-5A3F0E8D1A42}" /f
reg delete "HKCU\Software\Classes\SystemFileAssociations\.pdf\ShellEx\{e357fccd-a995-4576-b01f-234630154e96}" /f
reg delete "HKCU\Software\Classes\LumenPDF.Document" /f
reg delete "HKCU\Software\LumenPDF" /f
reg delete "HKCU\Software\RegisteredApplications" /v "Lumen PDF" /f
```
