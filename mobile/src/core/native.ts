import { Capacitor, registerPlugin } from '@capacitor/core';

/* Puente con Android. En el navegador (npm run dev) todo cae a alternativas web,
   así la app se puede probar entera sin dispositivo. */

export const isNative = () => Capacitor.isNativePlatform();

/** Plugin propio en Java: android/app/src/main/java/com/lumenpdf/app/LumenNativePlugin.java */
export interface LumenNativePlugin {
  /** Abre el diálogo de impresión de Android (impresoras, copias, papel, color, páginas…) */
  printPdf(opts: { base64: string; name: string }): Promise<void>;
  /** Nombre visible de un content:// */
  describeUri(opts: { uri: string }): Promise<{ name?: string }>;
  /** Presentación: oculta barras del sistema (inmersivo real) y fija/libera la orientación */
  setPresentation(opts: { enabled: boolean; landscape: boolean }): Promise<void>;
  /** Cierra la actividad y vuelve a la app anterior (la que abrió el PDF) */
  closeToPrevious(): Promise<void>;
  /** Abre un enlace https en el navegador del sistema */
  openExternal(opts: { url: string }): Promise<void>;
  /** Guarda una imagen PNG en Descargas/Lumen PDF (Android 10+) */
  saveImage(opts: { base64: string; name: string }): Promise<{ path: string }>;
}
export const LumenNative = registerPlugin<LumenNativePlugin>('LumenNative');

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}
export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
