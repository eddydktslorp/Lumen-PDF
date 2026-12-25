import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjs };

/**
 * pdf.js transfiere (desacopla) el buffer al worker, por eso se pasa una copia.
 * isEvalSupported:false → la CSP de la app no permite eval; así pdf.js no intenta usarlo
 * (cada intento fallido y su alternativa lenta ralentizaban la carga y el dibujo de fuentes).
 */
export function loadPdf(bytes: Uint8Array, password?: string) {
  return pdfjs.getDocument({ data: bytes.slice(), password, isEvalSupported: false }).promise;
}
