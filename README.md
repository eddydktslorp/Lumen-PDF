# Lumen PDF

Visor y editor de PDF con dos aplicaciones independientes en un único repositorio:

| Aplicación | Tecnología | Carpeta |
| --- | --- | --- |
| **Escritorio** (Windows/Linux/macOS) | Electron 32 + React 18 + Vite 5 + TypeScript | [`desktop/`](desktop/) |
| **Móvil** (Android) | Capacitor 6 + React 18 + Vite 5 + TypeScript + Java nativo | [`mobile/`](mobile/) |

Ambas comparten el mismo enfoque de producto y buena parte del motor PDF (pdf.js + pdf-lib), pero **son paquetes npm separados**, con su propio `package.json`, `package-lock.json`, código fuente y proceso de compilación. No hay *workspaces* ni dependencias cruzadas: puedes instalar, desarrollar, compilar y publicar una sin tocar la otra.

## Estructura

```text
lumen-pdf-repo/
├── desktop/                 # App de escritorio: React + Electron + proveedor nativo Windows
│   ├── src/                 # Interfaz y lógica PDF
│   ├── electron/            # Proceso principal y preload aislado
│   ├── native/              # Proveedor de miniaturas (C++ / Windows)
│   ├── build/, public/      # Iconos y recursos estáticos
│   ├── scripts/             # Generación de iconos
│   └── README.md
├── mobile/                  # App Android: React + Capacitor + proyecto Android
│   ├── src/                 # Interfaz táctil y lógica PDF
│   ├── native-android/      # Plugin de impresión y MainActivity (fuentes)
│   ├── android/             # Proyecto Android listo para Gradle (sin secretos ni cachés)
│   ├── scripts/             # APK/AAB, parche nativo e iconos
│   ├── capacitor.config.ts  # Identificador, nombre y configuración de Capacitor
│   └── README.md
├── artifacts/               # Builds locales (ignorados por Git; solo se versiona su README)
├── package.json             # Scripts envoltorio; no contiene dependencias
├── .gitignore               # Excluye dependencias, compilados, cachés y secretos
└── .gitattributes           # Normaliza finales de línea y binarios
```

## Requisitos

- **Node.js 18+** y npm para ambas aplicaciones.
- **Escritorio:** Windows para generar el portable con electron-builder. La DLL de miniaturas es opcional y se compila aparte (ver [`desktop/native/README.md`](desktop/native/README.md)).
- **Android:** JDK 17 (recomendado para este Gradle 8.2.1) y Android SDK con la plataforma 34. Consulta [`mobile/README.md`](mobile/README.md).

## Puesta en marcha

Desde la raíz del repositorio:

```bash
# Instala las dependencias de cada app respetando su package-lock.json
npm run setup

# Comprobación de tipos y compilación web de ambas
npm run build
```

Desarrollo:

```bash
npm run dev:desktop          # interfaz web de escritorio en http://localhost:5173
npm run dev:desktop:electron # Vite + ventana Electron
npm run dev:mobile           # interfaz móvil en el navegador / dispositivo
```

> Las dos apps usan el puerto **5173** con `strictPort`. Ejecuta un servidor de desarrollo cada vez o cambia el puerto en la configuración de Vite de una de ellas.

Empaquetado (requiere las herramientas nativas indicadas arriba):

```bash
npm run desktop:portable     # Electron portable para Windows → desktop/release/
npm run mobile:apk           # APK debug → mobile/android/app/build/outputs/apk/debug/
npm run mobile:sync          # compila la web y sincroniza el proyecto Android
```

Para tareas más específicas (APK/AAB de release, `android:run`, iconos, etc.), consulta [`desktop/README.md`](desktop/README.md) y [`mobile/README.md`](mobile/README.md).

Los binarios generados se guardan en la carpeta fija [`artifacts/`](artifacts/README.md): ejecutable portable en `artifacts/pc/` y APK debug en `artifacts/mobile/`. Su contenido está ignorado por Git; consulta las instrucciones de [`artifacts/README.md`](artifacts/README.md).

## Scripts de la raíz

| Script | Qué hace |
| --- | --- |
| `setup` | Ejecuta `npm ci` en `desktop/` y luego en `mobile/`. |
| `typecheck` | Comprueba TypeScript en ambas aplicaciones. |
| `dev:desktop`, `dev:desktop:electron` | Inicia el desarrollo web o Electron de escritorio. |
| `dev:mobile` | Inicia Vite para la app móvil. |
| `build` | Compila primero escritorio y después móvil. |
| `build:desktop`, `build:mobile` | Compila solo una de las aplicaciones. |
| `desktop:icons` | Regenera los iconos de escritorio desde `desktop/build/icon.svg`. |
| `desktop:portable` | Genera el ejecutable portable de escritorio. |
| `mobile:apk`, `mobile:sync` | Genera el APK debug o sincroniza Android. |

Los scripts son únicamente envoltorios: cada app se puede usar directamente desde su carpeta con `npm run ...`. La raíz no tiene dependencias y no necesita `npm install`.

## Documentación

- **[Escritorio](desktop/README.md)** y **[móvil](mobile/README.md):** comandos y notas particulares de cada app.
- **[Miniaturas nativas](desktop/native/README.md):** compilación y registro del proveedor de Windows.
- **[Builds locales](artifacts/README.md):** estructura de `artifacts/`, hashes y cómo regenerar los binarios.

## Estado del repositorio

- No se versionan `node_modules/`, `dist/`, `release/`, `native/bin/`, cachés de Gradle, el APK ni la carpeta de recursos web generada dentro de `android/`.
- No hay keystores, contraseñas, `local.properties` ni rutas locales de esta máquina.
- El proyecto no declara una licencia propia ni dispone todavía de pruebas automatizadas.
- Las anotaciones de texto usan **Noto Sans** (SIL Open Font License); la licencia de la fuente está incluida en `src/assets/fonts/OFL.txt` de cada app.

## Autoría

Desarrollado por **eddydktslorp**. Los identificadores técnicos usan `com.lumenpdf.app` y no contienen datos personales.
