import { PDFDocument, degrees } from 'pdf-lib';

/** Operaciones de página: reciben bytes y devuelven bytes nuevos (nunca mutan el original). */

export async function rotatePages(bytes: Uint8Array, indices: number[], delta: 90 | -90 | 180): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  for (const i of indices) {
    const page = doc.getPage(i);
    page.setRotation(degrees((((page.getRotation().angle + delta) % 360) + 360) % 360));
  }
  return doc.save();
}

export async function deletePages(bytes: Uint8Array, indices: number[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  if (indices.length >= doc.getPageCount()) throw new Error('No puedes eliminar todas las páginas.');
  for (const i of [...new Set(indices)].sort((a, b) => b - a)) doc.removePage(i);
  return doc.save();
}

/** Mueve la página `from` a la posición final `to` */
export async function movePage(bytes: Uint8Array, from: number, to: number): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  if (from === to) return bytes;
  const page = doc.getPage(from);
  doc.removePage(from);
  doc.insertPage(to, page);
  return doc.save();
}

export async function insertBlankPage(bytes: Uint8Array, afterIndex: number): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const ref = doc.getPage(Math.min(Math.max(afterIndex, 0), doc.getPageCount() - 1));
  const { width, height } = ref.getSize();
  doc.insertPage(afterIndex + 1, [width, height]);
  return doc.save();
}

export async function extractPages(bytes: Uint8Array, indices: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, indices);
  pages.forEach((p) => out.addPage(p));
  return out.save();
}

/** Añade todas las páginas de `other` al final (o tras `afterIndex`) */
export async function appendPdf(bytes: Uint8Array, other: Uint8Array, afterIndex?: number): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const src = await PDFDocument.load(other);
  const pages = await doc.copyPages(src, src.getPageIndices());
  const at = afterIndex === undefined ? doc.getPageCount() : afterIndex + 1;
  pages.forEach((p, i) => doc.insertPage(at + i, p));
  return doc.save();
}

/** "1-3, 5, 8-" → [[0,1,2],[4],[7,8,…]] (índices base 0). Cada rango genera un archivo. */
export function parseRanges(input: string, total: number): number[][] {
  const out: number[][] = [];
  for (const raw of input.split(',')) {
    const part = raw.trim();
    if (!part) continue;
    const m = part.match(/^(\d*)\s*-\s*(\d*)$/);
    let a: number;
    let b: number;
    if (m) {
      a = m[1] ? parseInt(m[1], 10) : 1;
      b = m[2] ? parseInt(m[2], 10) : total;
    } else if (/^\d+$/.test(part)) {
      a = b = parseInt(part, 10);
    } else throw new Error(`Rango no válido: "${part}"`);
    if (a < 1 || b > total || a > b) throw new Error(`Rango fuera de límites: "${part}" (el documento tiene ${total} páginas)`);
    out.push(Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
  }
  if (!out.length) throw new Error('Escribe al menos un rango, por ejemplo 1-3, 5');
  return out;
}

export interface Metadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
}

export async function getMetadata(bytes: Uint8Array): Promise<Metadata> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return { title: doc.getTitle() ?? '', author: doc.getAuthor() ?? '', subject: doc.getSubject() ?? '', keywords: doc.getKeywords() ?? '' };
}

export async function setMetadata(bytes: Uint8Array, m: Metadata): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  doc.setTitle(m.title);
  doc.setAuthor(m.author);
  doc.setSubject(m.subject);
  doc.setKeywords(m.keywords.split(',').map((k) => k.trim()).filter(Boolean));
  return doc.save();
}
