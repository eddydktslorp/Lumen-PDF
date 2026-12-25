# Lumen PDF · Android

Versión móvil de Lumen PDF (React + Vite + Tailwind + Zustand + pdf.js + pdf-lib) empaquetada con **Capacitor 6**.
Reutiliza el enfoque y buena parte del motor PDF de la versión de escritorio (`src/core`, `src/store`, `src/design`), con una interfaz táctil propia. En este repositorio cada app mantiene su copia independiente y su propio `package.json`.

## Qué incluye
- Visor continuo con **pellizco para zoom**, **doble toque**, desplazamiento a dos dedos y toque en la página para ocultar las barras.
- Navegación: barra inferior **Leer · Anotar · Páginas · Buscar**, menú **Más**, hojas inferiores (arrastrar para cerrar) y botón **Atrás** del sistema que cierra primero lo más superficial.
- Anotar: resaltar, subrayar, tachar, lápiz, formas, flecha, texto, nota, firma, borrador; deshacer/rehacer; estilo (color, grosor, opacidad).
- Páginas: rotar, insertar, eliminar, extraer, combinar, dividir. Marcadores, búsqueda, formularios, propiedades.
- Presentación a pantalla completa, modo nocturno del documento, tema claro/oscuro.
- Imprimir con el servicio de impresión de Android; guardar con la hoja Compartir (Drive, Archivos, correo…).
- Abrir PDF desde otras apps ("Abrir con…" y "Compartir → Lumen PDF").

## Requisitos (una sola vez)
1. Node 18+ y **JDK 17** (el wrapper de Gradle 8.2.1 de este proyecto está preparado para JDK 17).
2. **Android SDK**: instala Android Studio (o solo las *command-line tools*) y define `ANDROID_HOME`
   (Windows: `%LOCALAPPDATA%\Android\Sdk`). Acepta licencias: `sdkmanager --licenses`.
3. `npm ci`

## Generar el APK desde VS Code
- `Ctrl+Shift+B` → **APK: compilar (debug)**  (o en terminal: `npm run apk`)
- Resultado: `android/app/build/outputs/apk/debug/app-debug.apk` → cópialo al móvil e instálalo.
- Si no existe `android/`, el script ejecuta `cap add android` solo; todo lo nativo se re‑aplica con `scripts/patch-android.mjs`.
- Móvil conectado por USB con depuración activada: **Android: instalar y ejecutar en el móvil** (`npm run android:run`).
- Probar la interfaz sin móvil: `npm run dev` y F12 → modo dispositivo (o la configuración de depuración "Web en Chrome").

## APK de release firmado
1. `keytool -genkey -v -keystore lumen.jks -keyalg RSA -keysize 2048 -validity 10000 -alias lumen`
2. Crea `android/keystore.properties`:
   ```
   storeFile=../../lumen.jks
   storePassword=...
   keyAlias=lumen
   keyPassword=...
   ```
3. `npm run apk:release` (APK) o `npm run aab` (Play Store).

## Estructura
```
src/core      motor PDF (export, pageOps, forms, search) + native.ts / fileio.ts / launch.ts (Android)
src/store     documentStore, annotationStore, viewerStore, uiStore (hoja activa, modo, inmersivo)
src/design    tokens, iconos, logo, navigation.ts (mapa único de navegación)
src/ui        Button, Controls, Sheet, Toast
src/layout    Chrome (AppBar, ToolStrip, BottomNav…), Sheets, PagesSheet, Welcome, Presentation
src/viewer    ViewerPane (gestos), PageView, AnnotationLayer, useMarkup
native-android/  LumenNativePlugin.java (impresión), MainActivity.java, AndroidManifest.xml
scripts       apk.mjs, patch-android.mjs, make-icons.mjs
src/assets    Noto Sans y su licencia OFL para anotaciones de texto
```

## Notas
- «Guardar copia» entrega una **copia** mediante la hoja Compartir; Android no permite sobrescribir el archivo original abierto desde otra app.
- Los PDF protegidos con contraseña se ven pero no se editan.

## Autoría

Desarrollado por **eddydktslorp**.
