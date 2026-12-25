import { BlendMode, LineCapStyle, PDFDocument, PDFHexString, degrees, rgb, type PDFFont } from 'pdf-lib';
import type { Annotation, PDFDocumentProxy, Pt } from '@/types';

/** "#rrggbb" → componentes 0..1 */
export function rgb01(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const color = (hex: string) => {
  const [r, g, b] = rgb01(hex);
  return rgb(r, g, b);
};

/**
 * Noto Sans (SIL OFL) cubre latín, griego y cirílico. Los caracteres sin glifo
 * (por ejemplo emoji o CJK) se sustituyen por "?" para no corromper el PDF.
 */
function sanitize(text: string, font: PDFFont) {
  const set = new Set(font.getCharacterSet());
  return Array.from(text)
    .map((ch) => (ch === '\n' || set.has(ch.codePointAt(0)!) ? ch : '?'))
    .join('');
}

/**
 * Estampa las anotaciones (espacio base del visor) dentro del PDF con pdf-lib.
 * Cada punto pasa por viewport.convertToPdfPoint de pdf.js, así que respeta /Rotate,
 * CropBox y MediaBox. Las notas se guardan como anotaciones PDF nativas (/Text).
 */
export async function applyAnnotations(bytes: Uint8Array, anns: Annotation[], pdf: PDFDocumentProxy): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  let font: PDFFont | undefined;
  if (anns.some((a) => a.type === 'text' && a.text.trim())) {
    const [fontkitModule, fontModule] = await Promise.all([
      import('@pdf-lib/fontkit'),
      import('@/assets/fonts/NotoSans-Regular.ttf?binary'),
    ]);
    const fontkit = ((fontkitModule as unknown as { default?: unknown }).default ?? fontkitModule) as Parameters<typeof doc.registerFontkit>[0];
    doc.registerFontkit(fontkit);
    font = await doc.embedFont(fontModule.default, { subset: true });
  }

  const byPage = new Map<number, Annotation[]>();
  for (const a of anns) byPage.set(a.page, [...(byPage.get(a.page) ?? []), a]);

  for (const [pi, list] of byPage) {
    if (pi < 0 || pi >= doc.getPageCount()) continue;
    const page = doc.getPage(pi);
    const vp = (await pdf.getPage(pi + 1)).getViewport({ scale: 1 });
    const rot = ((vp.rotation % 360) + 360) % 360;
    const P = (x: number, y: number) => {
      const [px, py] = vp.convertToPdfPoint(x, y);
      return { x: px, y: py };
    };
    const box = (x: number, y: number, w: number, h: number) => {
      const p1 = P(x, y);
      const p2 = P(x + w, y + h);
      return { x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y), width: Math.abs(p1.x - p2.x), height: Math.abs(p1.y - p2.y) };
    };

    for (const a of list) {
      const col = color(a.color);
      switch (a.type) {
        case 'highlight':
          for (const r of a.rects) page.drawRectangle({ ...box(r.x, r.y, r.w, r.h), color: col, opacity: a.opacity, blendMode: BlendMode.Multiply });
          break;
        case 'underline':
        case 'strike':
          for (const r of a.rects) {
            const yy = a.type === 'underline' ? r.y + r.h : r.y + r.h / 2;
            page.drawLine({ start: P(r.x, yy), end: P(r.x + r.w, yy), thickness: 1.2, color: col, opacity: a.opacity });
          }
          break;
        case 'ink':
          for (const s of a.strokes) {
            if (s.length === 1) {
              const c = P(s[0][0], s[0][1]);
              page.drawCircle({ x: c.x, y: c.y, size: a.width / 2, color: col, opacity: a.opacity });
              continue;
            }
            for (let i = 1; i < s.length; i++) {
              page.drawLine({
                start: P(s[i - 1][0], s[i - 1][1]),
                end: P(s[i][0], s[i][1]),
                thickness: a.width,
                color: col,
                opacity: a.opacity,
                lineCap: LineCapStyle.Round,
              });
            }
          }
          break;
        case 'rect':
          page.drawRectangle({
            ...box(a.rect.x, a.rect.y, a.rect.w, a.rect.h),
            borderColor: col,
            borderWidth: a.width,
            borderOpacity: a.opacity,
            ...(a.fill ? { color: col, opacity: a.opacity * 0.35 } : {}),
          });
          break;
        case 'ellipse': {
          const c = P(a.rect.x + a.rect.w / 2, a.rect.y + a.rect.h / 2);
          const swap = rot % 180 !== 0;
          page.drawEllipse({
            x: c.x,
            y: c.y,
            xScale: (swap ? a.rect.h : a.rect.w) / 2,
            yScale: (swap ? a.rect.w : a.rect.h) / 2,
            borderColor: col,
            borderWidth: a.width,
            borderOpacity: a.opacity,
            ...(a.fill ? { color: col, opacity: a.opacity * 0.35 } : {}),
          });
          break;
        }
        case 'arrow': {
          const [fx, fy] = a.from;
          const [tx, ty] = a.to;
          const ang = Math.atan2(ty - fy, tx - fx);
          const head = 6 + a.width * 2.2;
          const wing = (d: number): Pt => [tx - head * Math.cos(ang + d), ty - head * Math.sin(ang + d)];
          const opts = { thickness: a.width, color: col, lineCap: LineCapStyle.Round } as const;
          page.drawLine({ start: P(fx, fy), end: P(tx, ty), ...opts });
          for (const d of [0.45, -0.45]) {
            const w = wing(d);
            page.drawLine({ start: P(tx, ty), end: P(w[0], w[1]), ...opts });
          }
          break;
        }
        case 'text': {
          if (!a.text.trim() || !font) break;
          const pad = 2;
          const base = P(a.rect.x + pad, a.rect.y + pad + a.size * 0.92);
          page.drawText(sanitize(a.text, font), {
            x: base.x,
            y: base.y,
            size: a.size,
            font,
            color: col,
            lineHeight: a.size * 1.2,
            maxWidth: Math.max(10, a.rect.w - pad * 2),
            rotate: degrees(rot),
          });
          break;
        }
        case 'note': {
          const p1 = P(a.pos[0], a.pos[1]);
          const p2 = P(a.pos[0] + 22, a.pos[1] + 22);
          const [r, g, b] = rgb01(a.color);
          const dict = doc.context.obj({
            Type: 'Annot',
            Subtype: 'Text',
            Rect: [Math.min(p1.x, p2.x), Math.min(p1.y, p2.y), Math.max(p1.x, p2.x), Math.max(p1.y, p2.y)],
            Contents: PDFHexString.fromText(a.text),
            Name: 'Note',
            C: [r, g, b],
            F: 4,
          });
          page.node.addAnnot(doc.context.register(dict));
          break;
        }
        case 'signature': {
          const bin = Uint8Array.from(atob(a.dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
          const img = a.dataUrl.startsWith('data:image/jpeg') ? await doc.embedJpg(bin) : await doc.embedPng(bin);
          const anchor = P(a.rect.x, a.rect.y + a.rect.h); // esquina inferior-izquierda en pantalla
          page.drawImage(img, { x: anchor.x, y: anchor.y, width: a.rect.w, height: a.rect.h, rotate: degrees(rot) });
          break;
        }
      }
    }
  }
  return doc.save();
}
