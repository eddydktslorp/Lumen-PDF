# Lumen PDF · Escritorio

Visor y editor de PDF para Windows/Linux/macOS construido con **Electron 32**, **React 18**, **Vite 5**, **TypeScript**, **Tailwind CSS**, **Zustand**, **pdf.js** y **pdf-lib**.

## Requisitos

- Node.js 18 o superior y npm.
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

## Estructura

```text
src/core/      motor PDF: exportación, operaciones de página, formularios, búsqueda, impresión y sesión
src/store/     estado Zustand: documento, anotaciones, visor e interfaz
src/design/    tokens, iconos, navegación y registro visual
src/ui/        controles y componentes reutilizables
src/layout/    ventana, barras, paneles y diálogos de escritorio
src/panels/    miniaturas, marcadores, búsqueda, anotaciones y formularios
src/viewer/    visor continuo, capa de anotaciones y renderizado
src/hooks/     atajos de teclado y utilidades de React
electron/      proceso principal y preload aislado de Electron
native/        proveedor de miniaturas de Windows en C++ (fuente)
build/, public/ recursos e iconos
scripts/       generación de iconos con sharp
```

## Notas de empaquetado

- La app incluye `extraResources` para `native/bin/*.dll`. Genera la DLL siguiendo [`native/README.md`](native/README.md) antes de distribuir si quieres la integración de miniaturas.
- `npm run icons` regenera `build/icon.ico`, `build/icon.png` y `electron/icon.png` con `sharp`; no requiere herramientas externas.
- Las anotaciones de texto incrustan **Noto Sans** (SIL OFL); la fuente y su licencia están en `src/assets/fonts/`.
- No se versionan `dist/`, `release/`, `node_modules/`, `native/bin/` ni binarios generados. Todo ello se reconstruye con los comandos anteriores.

## Autoría

Desarrollado por **eddydktslorp**.
