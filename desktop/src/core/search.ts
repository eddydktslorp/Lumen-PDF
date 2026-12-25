import { pdfjs } from './pdfjs';
import type { PDFDocumentProxy, Rect, SearchHit } from '@/types';

interface RawItem {
  str: string;
  transform: number[];
  width: number;
  hasEOL?: boolean;
}

export interface SearchOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_HITS = 2000;

/**
 * Busca en todo el documento. Concatena los fragmentos de texto de cada página para
 * encontrar coincidencias que cruzan fragmentos, y calcula los rectángulos en espacio base.
 * `token.cancelled = true` aborta la búsqueda.
 */
export async function searchDocument(
  pdf: PDFDocumentProxy,
  query: string,
  opts: SearchOptions,
  token: { cancelled: boolean },
  onProgress?: (hits: SearchHit[]) => void,
): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  const body = escapeRe(q).replace(/\s+/g, '\\s+');
  const re = new RegExp(opts.wholeWord ? `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])` : body, `gu${opts.caseSensitive ? '' : 'i'}`);
  const hits: SearchHit[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    if (token.cancelled) return hits;
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const vp = page.getViewport({ scale: 1 });

    let text = '';
    const map: { start: number; end: number; item: RawItem }[] = [];
    for (const raw of content.items) {
      if (!('str' in raw)) continue;
      const item = raw as unknown as RawItem;
      map.push({ start: text.length, end: text.length + item.str.length, item });
      text += item.str;
      if (item.hasEOL) text += ' ';
    }

    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) && hits.length < MAX_HITS) {
      if (!m[0]) {
        re.lastIndex++;
        continue;
      }
      const s = m.index;
      const e = s + m[0].length;
      const rects: Rect[] = [];
      for (const seg of map) {
        if (seg.end <= s || seg.start >= e || !seg.item.str.length) continue;
        const len = seg.item.str.length;
        const a = Math.max(s, seg.start) - seg.start;
        const b = Math.min(e, seg.end) - seg.start;
        const tx = pdfjs.Util.transform(vp.transform, seg.item.transform);
        const fh = Math.hypot(tx[2], tx[3]);
        rects.push({ x: tx[4] + (seg.item.width * a) / len, y: tx[5] - fh, w: (seg.item.width * (b - a)) / len, h: fh * 1.2 });
      }
      if (rects.length) {
        hits.push({ page: p - 1, rects, snippet: text.slice(Math.max(0, s - 28), e + 40).replace(/\s+/g, ' ').trim() });
      }
    }
    if (p % 5 === 0) onProgress?.([...hits]);
  }
  return hits;
}
