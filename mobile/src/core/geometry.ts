import type { Annotation, Pt, Rect } from '@/types';

export const NOTE_SIZE = 22;

export const normRect = (a: Pt, b: Pt): Rect => ({
  x: Math.min(a[0], b[0]),
  y: Math.min(a[1], b[1]),
  w: Math.abs(a[0] - b[0]),
  h: Math.abs(a[1] - b[1]),
});

const inRect = (r: Rect, p: Pt, t = 0) => p[0] >= r.x - t && p[0] <= r.x + r.w + t && p[1] >= r.y - t && p[1] <= r.y + r.h + t;

function distSeg(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = dx * dx + dy * dy;
  let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function union(rs: Rect[]): Rect {
  if (!rs.length) return { x: 0, y: 0, w: 0, h: 0 };
  const x1 = Math.min(...rs.map((r) => r.x));
  const y1 = Math.min(...rs.map((r) => r.y));
  const x2 = Math.max(...rs.map((r) => r.x + r.w));
  const y2 = Math.max(...rs.map((r) => r.y + r.h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export function bbox(a: Annotation): Rect {
  switch (a.type) {
    case 'highlight':
    case 'underline':
    case 'strike':
      return union(a.rects);
    case 'ink': {
      const pts = a.strokes.flat();
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const pad = a.width / 2;
      const x = Math.min(...xs) - pad;
      const y = Math.min(...ys) - pad;
      return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
    }
    case 'arrow': {
      const r = normRect(a.from, a.to);
      const pad = a.width + 4;
      return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
    }
    case 'note':
      return { x: a.pos[0], y: a.pos[1], w: NOTE_SIZE, h: NOTE_SIZE };
    default:
      return a.rect;
  }
}

/** ¿El punto p (espacio base) toca la anotación? */
export function hit(a: Annotation, p: Pt, tol = 6): boolean {
  switch (a.type) {
    case 'highlight':
    case 'underline':
    case 'strike':
      return a.rects.some((r) => inRect(r, p, 1));
    case 'ink':
      return a.strokes.some((s) => (s.length === 1 ? Math.hypot(p[0] - s[0][0], p[1] - s[0][1]) <= a.width / 2 + tol : s.some((pt, i) => i > 0 && distSeg(p, s[i - 1], pt) <= a.width / 2 + tol)));
    case 'arrow':
      return distSeg(p, a.from, a.to) <= a.width / 2 + tol;
    case 'note':
      return inRect(bbox(a), p, 2);
    case 'text':
    case 'signature':
      return inRect(a.rect, p, 2);
    case 'rect': {
      if (a.fill) return inRect(a.rect, p, tol);
      const outer = inRect(a.rect, p, tol + a.width / 2);
      const inner = a.rect.w > 2 * (tol + a.width) && a.rect.h > 2 * (tol + a.width) && inRect({ x: a.rect.x + tol + a.width / 2, y: a.rect.y + tol + a.width / 2, w: a.rect.w - 2 * (tol + a.width / 2), h: a.rect.h - 2 * (tol + a.width / 2) }, p);
      return outer && !inner;
    }
    case 'ellipse': {
      const rx = a.rect.w / 2 || 1;
      const ry = a.rect.h / 2 || 1;
      const dx = (p[0] - (a.rect.x + rx)) / rx;
      const dy = (p[1] - (a.rect.y + ry)) / ry;
      const d = Math.hypot(dx, dy);
      if (a.fill) return d <= 1 + tol / Math.min(rx, ry);
      const t = (tol + a.width / 2) / Math.min(rx, ry);
      return d >= 1 - t && d <= 1 + t;
    }
  }
}

export const isRectBased = (a: Annotation): a is Extract<Annotation, { rect: Rect }> =>
  a.type === 'text' || a.type === 'rect' || a.type === 'ellipse' || a.type === 'signature';

/** Marcas sobre texto (resaltado/subrayado/tachado) no se mueven: acompañan al texto */
export const isMovable = (a: Annotation) => !(a.type === 'highlight' || a.type === 'underline' || a.type === 'strike');

export function translate(a: Annotation, dx: number, dy: number): Annotation {
  switch (a.type) {
    case 'highlight':
    case 'underline':
    case 'strike':
      return { ...a, rects: a.rects.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy })) };
    case 'ink':
      return { ...a, strokes: a.strokes.map((s) => s.map((p): Pt => [p[0] + dx, p[1] + dy])) };
    case 'arrow':
      return { ...a, from: [a.from[0] + dx, a.from[1] + dy], to: [a.to[0] + dx, a.to[1] + dy] };
    case 'note':
      return { ...a, pos: [a.pos[0] + dx, a.pos[1] + dy] };
    default:
      return { ...a, rect: { ...a.rect, x: a.rect.x + dx, y: a.rect.y + dy } };
  }
}

export function resizeTo(a: Annotation, w: number, h: number): Annotation {
  if (!isRectBased(a)) return a;
  return { ...a, rect: { ...a.rect, w: Math.max(12, w), h: Math.max(12, h) } };
}

/** Ramer–Douglas–Peucker: reduce puntos de un trazo conservando su forma */
export function simplify(points: Pt[], eps = 0.6): Pt[] {
  if (points.length < 3) return points;
  const keep = new Array(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = distSeg(points[i], points[s], points[e]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx !== -1 && maxD > eps) {
      keep[idx] = true;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Une rectángulos contiguos de una misma línea (la selección de texto genera uno por fragmento) */
export function mergeLineRects(rects: Rect[]): Rect[] {
  const sorted = [...rects].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: Rect[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    const sameLine = last && Math.abs(last.y - r.y) < Math.max(3, r.h * 0.4) && Math.abs(last.h - r.h) < Math.max(4, r.h * 0.5);
    if (last && sameLine && r.x <= last.x + last.w + 2) {
      const x2 = Math.max(last.x + last.w, r.x + r.w);
      const y1 = Math.min(last.y, r.y);
      const y2 = Math.max(last.y + last.h, r.y + r.h);
      last.x = Math.min(last.x, r.x);
      last.w = x2 - last.x;
      last.y = y1;
      last.h = y2 - y1;
    } else out.push({ ...r });
  }
  return out;
}
