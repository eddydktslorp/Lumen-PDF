# Lumen PDF · Escritorio

Visor y editor de PDF para Windows/Linux/macOS construido con **Electron 32**, **React 18**, **Vite 5**, **TypeScript**, **Tailwind CSS**, **Zustand**, **pdf.js** y **pdf-lib**, con un verificador SHA-256 escrito en **Rust** para las actualizaciones.

## Requisitos

- Node.js 18 o superior y npm.
- Rust estable (recomendado `rustup`): `npm run electron:build` compila `native/lumen-core` y copia `lumen-core.exe` a `resources/native` en el portable. Si ya tienes un binario y no quieres recompilarlo, `npm run build` no exige Rust.
- Para generar el instalador portable en Windows, electron-builder necesita Windows.
- La integración opcional de miniaturas del Explorador requiere compilar antes la DLL nativa; consulta [`native/README.md`](native/README.md).

## Puesta en marcha

Desde esta carpeta (`desktop/`):

```bash
npm ci
npm run dev                 # interfaz web de desarrollo en http://localhost:5173
npm run electron:dev        # Vite + ventana Electron con recarga
```

Para una compilación de producción:

```bash
npm run typecheck
npm run build               # comprueba tipos y genera dist/
npm test                    # pruebas del actualizador + pruebas Rust del verificador
npm run icons               # opcional: regenera iconos con sharp
npm run electron:start      # compila y abre Electron con dist/
npm run electron:build      # ejecutable portable en release/ (Windows)
```

> El puerto de desarrollo es fijo (`5173`) también en la app móvil. No ejecutes `dev:desktop` y `dev:mobile` a la vez sin cambiar el puerto de uno de los dos proyectos.

## Funcionalidad

- Apertura de PDF por selector, arrastrar y soltar o asociación de archivos; contraseñas; documentos recientes.
- Visor continuo con zoom, ajuste de página/ancho, modo nocturno, presentación y miniaturas.
- Paneles de marcadores, búsqueda, anotaciones y formularios.
- Anotaciones: resaltar, subrayar, tachar, lápiz, formas, flecha, texto, nota, firma y borrador; deshacer/rehacer.
- Páginas: rotar, insertar, eliminar, mover, extraer, combinar y dividir; metadatos.
- Impresión avanzada (rangos, N por hoja, escala, márgenes, color, dúplex, impresoras) y guardado.
- Integración con Windows: visor predeterminado, «Abrir con» y proveedor nativo de miniaturas.
- **Ajustes y soporte:** tema, privacidad, inicio automático opcional con bandeja del sistema en la compilación empaquetada de Windows (desactivado por defecto), actualizaciones desde GitHub, apoyo con Yape/Ko-fi y QR descargable, autoría y la pantalla de **Lumen Studio**.
- **Actualizaciones de escritorio:** manifiesto público validado, descarga solo al confirmar, verificación de tamaño y SHA-256 con el núcleo Rust y sustitución del portable al instalar. El flujo y sus límites están en [`../docs/ACTUALIZACIONES.md`](../docs/ACTUALIZACIONES.md).

## Estructura

```text
src/core/      motor PDF: exportación, operaciones de página, formularios, búsqueda, impresión y sesión
src/store/     estado Zustand: documento, anotaciones, visor e interfaz
src/design/    tokens, iconos, navegación, logo y Lumen Studio (StudioProvider)
src/styles/    tokens, estilos globales y tokens/componentes de studio.css
src/ui/        controles y componentes reutilizables
src/layout/    ventana, barras, paneles, diálogos y Ajustes
src/panels/    miniaturas, marcadores, búsqueda, anotaciones y formularios
src/viewer/    visor continuo, capa de anotaciones y renderizado
src/hooks/     atajos de teclado y utilidades de React
electron/      proceso principal, actualizador, preload aislado y pruebas de updater-core
native/lumen-core/  verificador SHA-256 en Rust (Cargo.toml, src/main.rs)
native/        proveedor de miniaturas de Windows en C++ (fuente)
build/, public/ recursos e iconos
scripts/       compilación del núcleo Rust y generación de iconos con sharp
```

## Notas de empaquetado

- La app incluye `extraResources` para `native/bin/*.dll` (opcional) y `native/bin/lumen-core.exe` (obligatorio para verificar actualizaciones). `npm run electron:build` compila el ejecutable Rust y lo empaqueta en `resources/native`.
- Las pruebas del verificador Rust se ejecutan con `cargo test --manifest-path native/lumen-core/Cargo.toml` o `npm run test:native`. Las del actualizador usan `npm test`.
- `npm run icons` regenera `build/icon.ico`, `build/icon.png` y `electron/icon.png` con `sharp`; no requiere herramientas externas.
- Las anotaciones de texto incrustan **Noto Sans** (SIL OFL); la fuente y su licencia están en `src/assets/fonts/`.
- El código QR de apoyo está en `src/assets/apoyo-qr.png`; se incrusta en la compilación (límite de assets en Vite ampliado) y se puede descargar desde Ajustes.
- No se versionan `dist/`, `release/`, `node_modules/`, `native/bin/` ni binarios generados. Todo ello se reconstruye con los comandos anteriores.

## Autoría

Desarrollado por **eddydktslorp**.
