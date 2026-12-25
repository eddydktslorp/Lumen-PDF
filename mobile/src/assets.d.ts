declare module '*.ttf?binary' {
  /** Bytes del archivo de fuente, cargados por el plugin `lumen-font-binary` de Vite. */
  const bytes: Uint8Array;
  export default bytes;
}
