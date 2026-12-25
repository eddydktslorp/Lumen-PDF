import { isNative, LumenNative } from './native';

/* "Volver a la app anterior".
   Si el PDF llegó desde otra app (Archivos, WhatsApp, Drive, correo…), al salir de Lumen se
   regresa directamente a esa app, sin pasar por la pantalla de inicio de Lumen.
   Si el usuario entra a Lumen por su cuenta (icono, recientes) o abre un archivo desde dentro,
   Lumen se comporta como una app normal y muestra su pantalla principal. */

let external = false;
let externalAt = 0;
let internalTrip = false;
let tripTimer = 0;

export const isExternal = () => external;

export function setExternal(v: boolean) {
  external = v;
  externalAt = v ? Date.now() : 0;
}

/** Llamar antes de abrir algo del sistema (selector, compartir, imprimir): al volver NO cuenta como "entrar a Lumen" */
export function markInternalTrip() {
  internalTrip = true;
  window.clearTimeout(tripTimer);
  tripTimer = window.setTimeout(() => (internalTrip = false), 120_000);
}

/** Lumen vuelve al primer plano: si no fue por un viaje interno, el usuario "entró" a Lumen */
export function onAppResumed() {
  if (!internalTrip && Date.now() - externalAt > 1500) external = false;
  internalTrip = false;
}

/** Cierra Lumen y deja al usuario en la app que lo abrió */
export function leaveToPreviousApp() {
  external = false;
  if (isNative()) void LumenNative.closeToPrevious().catch(() => undefined);
}
