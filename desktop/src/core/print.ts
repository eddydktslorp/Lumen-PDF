import { PDFDocument } from 'pdf-lib';
import { parseRanges } from './pageOps';
import type { PDFDocumentProxy } from '@/types';

/* ==========================================================================
   MOTOR DE IMPRESIÓN
   1) planSheets   → qué páginas se imprimen y cómo se agrupan por hoja
   2) computeLayout→ tamaño de hoja, orientación y celdas (en puntos PDF)
   3) renderSheet  → dibuja una hoja en un canvas (vista previa o impresión real)
   4) renderJob    → todas las hojas como imágenes listas para enviar a la impresora o guardar
   ========================================================================== */

export type PageRange = 'all' | 'current' | 'selection' | 'custom';
export type Parity = 'all' | 'odd' | 'even';
export type PaperId = 'auto' | 'a4' | 'a3' | 'a5' | 'letter' | 'legal';
export type Orientation = 'auto' | 'portrait' | 'landscape';
export type ScaleMode = 'fit' | 'shrink' | 'actual' | 'custom';
export type MarginMode = 'none' | 'normal' | 'wide' | 'custom';
export type ColorMode = 'color' | 'gray' | 'bw';
export type Duplex = 'simplex' | 'long' | 'short';

export interface PrintSettings {
  range: PageRange;
  custom: string;
  parity: Parity;
  reverse: boolean;
  copies: number;
  collate: boolean;
  paper: PaperId;
  orientation: Orientation;
  scale: ScaleMode;
  scalePct: number;
  perSheet: 1 | 2 | 4 | 6 | 9;
  border: boolean;
  margins: MarginMode;
  marginMm: number;
  color: ColorMode;
  quality: 100 | 150 | 200 | 300;
  duplex: Duplex;
  printer: string; // '' = impresora predeterminada
  annotations: boolean;
}

export const DEFAULT_PRINT: PrintSettings = {
  range: 'all',
  custom: '',
  parity: 'all',
  reverse: false,
  copies: 1,
  collate: true,
  paper: 'auto',
  orientation: 'auto',
  scale: 'fit',
  scalePct: 100,
  perSheet: 1,
  border: true,
  margins: 'none',
  marginMm: 10,
  color: 'color',
  quality: 150,
  duplex: 'simplex',
  printer: '',
  annotations: true,
};

export const PAPERS: Record<Exclude<PaperId, 'auto'>, { label: string; w: number; h: number }> = {
  a4: { label: 'A4 (210 × 297 mm)', w: 210, h: 297 },
  a3: { label: 'A3 (297 × 420 mm)', w: 297, h: 420 },
  a5: { label: 'A5 (148 × 210 mm)', w: 148, h: 210 },
  letter: { label: 'Carta (216 × 279 mm)', w: 215.9, h: 279.4 },
  legal: { label: 'Legal (216 × 356 mm)', w: 215.9, h: 355.6 },
};

const MM = 72 / 25.4; // puntos por milímetro
const KEY = 'lumen-print';

export function loadPrintSettings(): PrintSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_PRINT, ...JSON.parse(raw), range: 'all', custom: '' };
  } catch {
    /* sin almacenamiento */
  }
  return { ...DEFAULT_PRINT };
}
export function savePrintSettings(s: PrintSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* sin almacenamiento */
  }
}

/* ------------------------------ 1. Plan ------------------------------ */

export interface PrintPlan {
  pages: number[]; // índices base 0 en orden de impresión
  sheets: number[][]; // páginas agrupadas por hoja
  error?: string;
}

export function planSheets(st: PrintSettings, env: { numPages: number; current: number; selected: number[] }): PrintPlan {
  let pages: number[] = [];
  try {
    if (st.range === 'all') pages = Array.from({ length: env.numPages }, (_, i) => i);
    else if (st.range === 'current') pages = [env.current - 1];
    else if (st.range === 'selection') pages = [...env.selected].sort((a, b) => a - b);
    else {
      const seen = new Set<number>();
      for (const r of parseRanges(st.custom, env.numPages)) for (const p of r) if (!seen.has(p)) (seen.add(p), pages.push(p));
    }
  } catch (e) {
    return { pages: [], sheets: [], error: (e as Error).message };
  }
  if (st.range === 'selection' && !pages.length) return { pages: [], sheets: [], error: 'No hay páginas seleccionadas en las miniaturas.' };
  if (st.parity === 'odd') pages = pages.filter((p) => (p + 1) % 2 === 1);
  if (st.parity === 'even') pages = pages.filter((p) => (p + 1) % 2 === 0);
  if (st.reverse) pages = [...pages].reverse();
  if (!pages.length) return { pages: [], sheets: [], error: 'Ninguna página cumple los criterios elegidos.' };
  const sheets: number[][] = [];
  for (let i = 0; i < pages.length; i += st.perSheet) sheets.push(pages.slice(i, i + st.perSheet));
  return { pages, sheets };
}

/* ------------------------------ 2. Distribución ------------------------------ */

export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface SheetLayout {
  wPt: number;
  hPt: number;
  landscape: boolean;
  cells: Cell[];
}

const grid = (n: number, landscape: boolean): [number, number] => {
  switch (n) {
    case 1:
      return [1, 1];
    case 2:
      return landscape ? [2, 1] : [1, 2];
    case 4:
      return [2, 2];
    case 6:
      return landscape ? [3, 2] : [2, 3];
    default:
      return [3, 3];
  }
};

/** `first` = tamaño (pt) de la primera página a imprimir */
export function computeLayout(st: PrintSettings, first: { w: number; h: number }): SheetLayout {
  const n = st.perSheet;
  const m = (st.margins === 'none' ? 0 : st.margins === 'normal' ? 10 : st.margins === 'wide' ? 20 : st.marginMm) * MM;
  const gutter = n > 1 ? 4 * MM : 0;

  const build = (W: number, H: number) => {
    const landscape = W > H;
    const [cols, rows] = grid(n, landscape);
    const cw = (W - 2 * m - gutter * (cols - 1)) / cols;
    const ch = (H - 2 * m - gutter * (rows - 1)) / rows;
    const cells: Cell[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ x: m + c * (cw + gutter), y: m + r * (ch + gutter), w: cw, h: ch });
    return { wPt: W, hPt: H, landscape, cells, fit: Math.min(cw / first.w, ch / first.h) };
  };

  let W: number;
  let H: number;
  if (st.paper === 'auto' && n === 1) {
    // Tamaño del propio documento
    const lo = Math.min(first.w, first.h);
    const hi = Math.max(first.w, first.h);
    if (st.orientation === 'portrait') [W, H] = [lo, hi];
    else if (st.orientation === 'landscape') [W, H] = [hi, lo];
    else [W, H] = [first.w, first.h];
  } else {
    const p = st.paper === 'auto' ? PAPERS.a4 : PAPERS[st.paper];
    const portrait = { W: p.w * MM, H: p.h * MM };
    if (st.orientation === 'portrait') [W, H] = [portrait.W, portrait.H];
    else if (st.orientation === 'landscape') [W, H] = [portrait.H, portrait.W];
    else {
      // Automática: la orientación que permita imprimir las páginas más grandes
      const a = build(portrait.W, portrait.H);
      const b = build(portrait.H, portrait.W);
      const preferLandscape = b.fit > a.fit * 1.001;
      [W, H] = preferLandscape ? [portrait.H, portrait.W] : [portrait.W, portrait.H];
    }
  }
  const { wPt, hPt, landscape, cells } = build(W, H);
  return { wPt, hPt, landscape, cells };
}

/** Factor de escala de una página dentro de su celda */
export function pageScale(st: PrintSettings, page: { w: number; h: number }, cell: Cell): number {
  const fit = Math.min(cell.w / page.w, cell.h / page.h);
  if (st.perSheet > 1) return fit;
  switch (st.scale) {
    case 'fit':
      return fit;
    case 'shrink':
      return Math.min(1, fit);
    case 'actual':
      return 1;
    default:
      return Math.max(0.05, st.scalePct / 100);
  }
}

export const sheetMm = (l: SheetLayout) => ({ w: (l.wPt * 25.4) / 72, h: (l.hPt * 25.4) / 72 });

/* ------------------------------ 3. Dibujo de una hoja ------------------------------ */

function applyColor(canvas: HTMLCanvasElement, mode: ColorMode) {
  if (mode === 'color') return;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = mode === 'bw' ? (lum < 170 ? 0 : 255) : lum;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
}

export async function renderSheet(pdf: PDFDocumentProxy, pages: number[], st: PrintSettings, layout: SheetLayout, dpi: number): Promise<HTMLCanvasElement> {
  const px = (pt: number) => (pt * dpi) / 72;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(px(layout.wPt)));
  canvas.height = Math.max(1, Math.round(px(layout.hPt)));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < pages.length; i++) {
    const cell = layout.cells[i];
    const page = await pdf.getPage(pages[i] + 1);
    const v1 = page.getViewport({ scale: 1 });
    const s = pageScale(st, { w: v1.width, h: v1.height }, cell);
    const vp = page.getViewport({ scale: (s * dpi) / 72 });
    const tmp = document.createElement('canvas');
    tmp.width = Math.max(1, Math.round(vp.width));
    tmp.height = Math.max(1, Math.round(vp.height));
    await page.render({ canvasContext: tmp.getContext('2d')!, viewport: vp }).promise;

    const cx = px(cell.x);
    const cy = px(cell.y);
    const cw = px(cell.w);
    const ch = px(cell.h);
    const dx = cx + (cw - tmp.width) / 2;
    const dy = cy + (ch - tmp.height) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy, cw, ch);
    ctx.clip();
    ctx.drawImage(tmp, dx, dy);
    ctx.restore();
    if (st.border && st.perSheet > 1) {
      ctx.strokeStyle = '#8a8a8a';
      ctx.lineWidth = Math.max(1, dpi / 150);
      ctx.strokeRect(dx, dy, tmp.width, tmp.height);
    }
  }
  applyColor(canvas, st.color);
  return canvas;
}

/* ------------------------------ 4. Trabajo completo ------------------------------ */

export interface RenderedJob {
  blobs: Blob[]; // una imagen por hoja (sin repetir por copias)
  ext: 'jpg' | 'png';
  layout: SheetLayout;
}

const toBlob = (c: HTMLCanvasElement, ext: 'jpg' | 'png') =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo generar la imagen de la hoja'))), ext === 'jpg' ? 'image/jpeg' : 'image/png', 0.92));

export async function renderJob(
  pdf: PDFDocumentProxy,
  st: PrintSettings,
  plan: PrintPlan,
  onProgress: (done: number, total: number) => void,
  token: { cancelled: boolean },
): Promise<RenderedJob | null> {
  const first = await pdf.getPage(plan.pages[0] + 1);
  const v = first.getViewport({ scale: 1 });
  const layout = computeLayout(st, { w: v.width, h: v.height });
  const ext: 'jpg' | 'png' = st.color === 'bw' ? 'png' : 'jpg';
  const blobs: Blob[] = [];
  for (let i = 0; i < plan.sheets.length; i++) {
    if (token.cancelled) return null;
    onProgress(i, plan.sheets.length);
    const canvas = await renderSheet(pdf, plan.sheets[i], st, layout, st.quality);
    blobs.push(await toBlob(canvas, ext));
    canvas.width = canvas.height = 0; // libera memoria
  }
  onProgress(plan.sheets.length, plan.sheets.length);
  return { blobs, ext, layout };
}

/** Orden final de hojas con copias (para PDF/impresión del navegador, que no tienen "copias" nativas) */
export function withCopies<T>(sheets: T[], copies: number, collate: boolean): T[] {
  const out: T[] = [];
  if (collate) for (let c = 0; c < copies; c++) out.push(...sheets);
  else for (const s of sheets) for (let c = 0; c < copies; c++) out.push(s);
  return out;
}

/** PDF listo para imprimir: una página por hoja, con la imagen ya distribuida */
export async function buildPrintPdf(job: RenderedJob, copies: number, collate: boolean): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const cache = new Map<Blob, Awaited<ReturnType<typeof doc.embedJpg>>>();
  for (const blob of withCopies(job.blobs, copies, collate)) {
    let img = cache.get(blob);
    if (!img) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      img = job.ext === 'jpg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
      cache.set(blob, img);
    }
    const page = doc.addPage([job.layout.wPt, job.layout.hPt]);
    page.drawImage(img, { x: 0, y: 0, width: job.layout.wPt, height: job.layout.hPt });
  }
  return doc.save();
}

/** Impresión desde el navegador: iframe oculto con @page del tamaño exacto de la hoja */
export function printWithBrowser(job: RenderedJob, copies: number, collate: boolean) {
  const { w, h } = sheetMm(job.layout);
  const urls = new Map<Blob, string>();
  const list = withCopies(job.blobs, copies, collate).map((b) => {
    if (!urls.has(b)) urls.set(b, URL.createObjectURL(b));
    return urls.get(b)!;
  });
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const d = frame.contentDocument!;
  d.open();
  d.write(
    `<!doctype html><html><head><meta charset="utf-8"><style>
      @page{size:${w.toFixed(2)}mm ${h.toFixed(2)}mm;margin:0}
      html,body{margin:0;padding:0}
      img{display:block;width:${w.toFixed(2)}mm;height:${h.toFixed(2)}mm;break-after:page;page-break-after:always}
      img:last-child{break-after:auto;page-break-after:auto}
    </style></head><body>${list.map((u) => `<img src="${u}">`).join('')}</body></html>`,
  );
  d.close();
  const imgs = Array.from(d.images);
  Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => ((i.onload = i.onerror = () => r(null)))))))
    .then(() => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    })
    .finally(() =>
      setTimeout(() => {
        frame.remove();
        urls.forEach((u) => URL.revokeObjectURL(u));
      }, 120_000),
    );
}
