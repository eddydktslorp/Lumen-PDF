import { useEffect, useRef, useState, type TextareaHTMLAttributes } from 'react';
import { nanoid } from 'nanoid';
import { useShallow } from 'zustand/react/shallow';
import { Icon } from '@/design/icons';
import { bbox, hit, isMovable, isRectBased, normRect, NOTE_SIZE, resizeTo, simplify, translate } from '@/core/geometry';
import { useAnn } from '@/store/annotationStore';
import { useViewer } from '@/store/viewerStore';
import { useUi } from '@/store/uiStore';
import type { Annotation, PageSize, Pt, ToolId } from '@/types';

/* Todas las coordenadas aquí están en ESPACIO BASE; cada capa se escala con CSS transform. */

const arrowHead = (from: Pt, to: Pt, width: number) => {
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const s = 6 + width * 2.2;
  const a: Pt = [to[0] - s * Math.cos(ang - 0.45), to[1] - s * Math.sin(ang - 0.45)];
  const b: Pt = [to[0] - s * Math.cos(ang + 0.45), to[1] - s * Math.sin(ang + 0.45)];
  return `${to[0]},${to[1]} ${a[0]},${a[1]} ${b[0]},${b[1]}`;
};

const inkPath = (strokes: Pt[][]) => strokes.map((s) => s.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')).join(' ');

function Shape({ a }: { a: Annotation }) {
  switch (a.type) {
    case 'highlight':
      return (
        <g opacity={a.opacity} style={{ mixBlendMode: 'multiply' }}>
          {a.rects.map((r, i) => (
            <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={a.color} />
          ))}
        </g>
      );
    case 'underline':
    case 'strike':
      return (
        <g opacity={a.opacity} stroke={a.color} strokeWidth={1.4}>
          {a.rects.map((r, i) => {
            const y = a.type === 'underline' ? r.y + r.h : r.y + r.h / 2;
            return <line key={i} x1={r.x} x2={r.x + r.w} y1={y} y2={y} />;
          })}
        </g>
      );
    case 'ink':
      return a.strokes.length === 1 && a.strokes[0].length === 1 ? (
        <circle cx={a.strokes[0][0][0]} cy={a.strokes[0][0][1]} r={a.width / 2} fill={a.color} opacity={a.opacity} />
      ) : (
        <path d={inkPath(a.strokes)} fill="none" stroke={a.color} strokeWidth={a.width} strokeLinecap="round" strokeLinejoin="round" opacity={a.opacity} />
      );
    case 'rect':
      return <rect x={a.rect.x} y={a.rect.y} width={a.rect.w} height={a.rect.h} fill={a.fill ? a.color : 'none'} fillOpacity={0.35} stroke={a.color} strokeWidth={a.width} opacity={a.opacity} />;
    case 'ellipse':
      return (
        <ellipse cx={a.rect.x + a.rect.w / 2} cy={a.rect.y + a.rect.h / 2} rx={a.rect.w / 2} ry={a.rect.h / 2} fill={a.fill ? a.color : 'none'} fillOpacity={0.35} stroke={a.color} strokeWidth={a.width} opacity={a.opacity} />
      );
    case 'arrow':
      return (
        <g stroke={a.color} strokeWidth={a.width} strokeLinecap="round">
          <line x1={a.from[0]} y1={a.from[1]} x2={a.to[0]} y2={a.to[1]} />
          <polygon points={arrowHead(a.from, a.to, a.width)} fill={a.color} strokeLinejoin="round" />
        </g>
      );
    case 'signature':
      return <image href={a.dataUrl} x={a.rect.x} y={a.rect.y} width={a.rect.w} height={a.rect.h} preserveAspectRatio="none" />;
    default:
      return null; // texto y notas se dibujan como HTML
  }
}

const scaledLayer = (size: PageSize, scale: number) => ({ width: size.w, height: size.h, transform: `scale(${scale})` });

/**
 * Cuadro de texto de edición. Toma el foco con un pequeño retraso y no se cierra por el
 * "blur" que provoca el propio clic que lo creó (era la causa de que Texto y Nota
 * desaparecieran al instante de crearse).
 */
function EditBox({ onDone, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const born = useRef(Date.now());
  useEffect(() => {
    const t = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
      // con el teclado abierto, el cuadro debe quedar a la vista
      setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
    }, 40);
    return () => clearTimeout(t);
  }, []);
  return (
    <textarea
      ref={ref}
      {...rest}
      onBlur={() => {
        if (Date.now() - born.current < 300) {
          ref.current?.focus();
          return;
        }
        onDone();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.currentTarget.blur();
        e.stopPropagation();
      }}
    />
  );
}

/** Capa inferior: dibuja todas las anotaciones de la página (no recibe eventos) */
export function AnnotationShapes({ index, size, scale: scaleProp }: { index: number; size: PageSize; scale?: number }) {
  const storeScale = useViewer((s) => s.scale);
  const scale = scaleProp ?? storeScale;
  const items = useAnn(useShallow((s) => s.items.filter((a) => a.page === index)));
  const editingId = useAnn((s) => s.editingId);
  if (!items.length) return null;
  return (
    <div className="pointer-events-none absolute left-0 top-0 origin-top-left" style={scaledLayer(size, scale)}>
      <svg width={size.w} height={size.h} className="absolute inset-0 overflow-visible">
        {items.map((a) => (
          <Shape key={a.id} a={a} />
        ))}
      </svg>
      {items.map((a) =>
        a.type === 'text' && a.id !== editingId ? (
          <div
            key={a.id}
            className="absolute"
            style={{ left: a.rect.x, top: a.rect.y, width: a.rect.w, padding: 2, fontSize: a.size, lineHeight: 1.2, color: a.color, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'Helvetica, Arial, sans-serif' }}
          >
            {a.text}
          </div>
        ) : a.type === 'note' ? (
          <div
            key={a.id}
            title={a.text}
            className="absolute grid place-items-center"
            style={{ left: a.pos[0], top: a.pos[1], width: NOTE_SIZE, height: NOTE_SIZE, background: a.color, borderRadius: 4, boxShadow: '0 1px 3px rgba(0,0,0,.35)', color: '#111' }}
          >
            <Icon name="note" size={14} />
          </div>
        ) : null,
      )}
    </div>
  );
}

type Draft = { kind: 'ink'; points: Pt[] } | { kind: 'shape'; type: 'rect' | 'ellipse' | 'arrow'; a: Pt; b: Pt };
const DRAW_TOOLS: ToolId[] = ['ink', 'rect', 'ellipse', 'arrow', 'text', 'note', 'eraser', 'signature'];

/** Capa superior: dibujar, seleccionar/mover/redimensionar y editar texto */
export function AnnotationControls({ index, size }: { index: number; size: PageSize }) {
  const scale = useViewer((s) => s.scale);
  const tool = useAnn((s) => s.tool);
  const style = useAnn((s) => s.style);
  const items = useAnn(useShallow((s) => s.items.filter((a) => a.page === index)));
  const selectedId = useAnn((s) => s.selectedId);
  const editingId = useAnn((s) => s.editingId);
  const root = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const erasing = useRef(false);
  const activePointer = useRef<number | null>(null);
  const moving = useRef<{ x: number; y: number; snap: boolean } | null>(null);
  const resizing = useRef<{ snap: boolean } | null>(null);
  const A = useAnn.getState;

  /* Un segundo dedo (pellizco) cancela el trazo en curso */
  useEffect(() => {
    const cancel = () => {
      activePointer.current = null;
      erasing.current = false;
      moving.current = null;
      resizing.current = null;
      setDraft(null);
    };
    window.addEventListener('lumen:cancel-draw', cancel);
    return () => window.removeEventListener('lumen:cancel-draw', cancel);
  }, []);

  const toBase = (e: { clientX: number; clientY: number }): Pt => {
    const r = root.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale];
  };

  const erase = (p: Pt) => {
    const t = [...A().items.filter((a) => a.page === index)].reverse().find((a) => hit(a, p, 4 / scale + 2));
    if (t) A().remove(t.id);
  };

  /* ---------- Dibujo ---------- */
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return; // el segundo dedo es de zoom/desplazamiento, no de dibujo
    activePointer.current = e.pointerId;
    const p = toBase(e);
    const st = A().style;
    const capture = () => e.currentTarget.setPointerCapture(e.pointerId);
    switch (tool) {
      case 'ink':
        capture();
        setDraft({ kind: 'ink', points: [p] });
        break;
      case 'rect':
      case 'ellipse':
      case 'arrow':
        capture();
        setDraft({ kind: 'shape', type: tool, a: p, b: p });
        break;
      case 'text': {
        const id = nanoid();
        A().add({ id, page: index, type: 'text', color: st.color, rect: { x: p[0], y: p[1] - st.fontSize / 2, w: 200, h: st.fontSize * 1.4 }, text: '', size: st.fontSize }, true);
        A().startEditing(id, true);
        A().setTool('select');
        break;
      }
      case 'note': {
        const id = nanoid();
        A().add({ id, page: index, type: 'note', color: st.color, pos: p, text: '' }, true);
        A().startEditing(id, true);
        A().setTool('select');
        break;
      }
      case 'eraser':
        capture();
        erasing.current = true;
        erase(p);
        break;
      case 'signature': {
        const pend = A().pendingSignature;
        if (!pend) {
          useUi.getState().setDialog('signature');
          break;
        }
        const w = Math.min(180, size.w * 0.4);
        const h = (w * pend.h) / pend.w;
        const id = nanoid();
        A().add({ id, page: index, type: 'signature', color: '#111111', rect: { x: p[0] - w / 2, y: p[1] - h / 2, w, h }, dataUrl: pend.dataUrl });
        A().setTool('select'); // la firma queda guardada: al elegir Firma otra vez se reutiliza
        A().select(id);
        break;
      }
    }
  };

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointer.current || e.pointerId !== activePointer.current) return;
    const p = toBase(e);
    if (erasing.current) return erase(p);
    setDraft((d) => {
      if (!d) return d;
      if (d.kind === 'ink') {
        const l = d.points[d.points.length - 1];
        return Math.hypot(p[0] - l[0], p[1] - l[1]) < 0.6 ? d : { ...d, points: [...d.points, p] };
      }
      return { ...d, b: p };
    });
  };

  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== activePointer.current) return;
    activePointer.current = null;
    erasing.current = false;
    if (!draft) return;
    const st = A().style;
    const base = { id: nanoid(), page: index, color: st.color };
    if (draft.kind === 'ink') {
      A().add({ ...base, type: 'ink', width: st.width, opacity: st.opacity, strokes: [simplify(draft.points, 0.5)] });
    } else if (draft.type === 'arrow') {
      if (Math.hypot(draft.b[0] - draft.a[0], draft.b[1] - draft.a[1]) > 4) A().add({ ...base, type: 'arrow', from: draft.a, to: draft.b, width: st.width });
    } else {
      const rect = normRect(draft.a, draft.b);
      if (rect.w > 3 || rect.h > 3) A().add({ ...base, type: draft.type, rect, width: st.width, fill: st.fill, opacity: st.opacity });
    }
    setDraft(null);
  };

  /* ---------- Selección ---------- */
  const sel = items.find((a) => a.id === selectedId);
  const editing = items.find((a) => a.id === editingId);
  const showBox = sel && tool === 'select' && editingId !== sel.id;

  const boxDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || !sel || !isMovable(sel)) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    moving.current = { x: e.clientX, y: e.clientY, snap: false };
  };
  const boxMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return;
    const m = moving.current;
    if (!m || !sel) return;
    const dx = (e.clientX - m.x) / scale;
    const dy = (e.clientY - m.y) / scale;
    if (!m.snap) {
      if (Math.hypot(dx, dy) * scale < 3) return;
      A().snapshot();
      m.snap = true;
    }
    A().update(sel.id, (a) => translate(a, dx, dy), true);
    m.x = e.clientX;
    m.y = e.clientY;
  };
  const resizeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizing.current = { snap: false };
  };
  const resizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return;
    const r = resizing.current;
    if (!r || !sel) return;
    const p = toBase(e);
    if (!r.snap) {
      A().snapshot();
      r.snap = true;
    }
    A().update(sel.id, (a) => (isRectBased(a) ? resizeTo(a, p[0] - a.rect.x, p[1] - a.rect.y) : a), true);
  };

  const box = sel ? bbox(sel) : null;
  const finish = (id: string) => A().finishEditing(id);

  return (
    <div ref={root} className="pointer-events-none absolute inset-0">
      {DRAW_TOOLS.includes(tool) && (
        <div
          className="pointer-events-auto absolute inset-0"
          style={{ cursor: tool === 'eraser' ? 'cell' : 'crosshair', touchAction: 'none' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      )}

      <div className="pointer-events-none absolute left-0 top-0 origin-top-left" style={scaledLayer(size, scale)}>
        {draft && (
          <svg width={size.w} height={size.h} className="absolute inset-0 overflow-visible">
            {draft.kind === 'ink' ? (
              <path d={inkPath([draft.points])} fill="none" stroke={style.color} strokeWidth={style.width} strokeLinecap="round" strokeLinejoin="round" opacity={style.opacity} />
            ) : draft.type === 'arrow' ? (
              <g stroke={style.color} strokeWidth={style.width} strokeLinecap="round">
                <line x1={draft.a[0]} y1={draft.a[1]} x2={draft.b[0]} y2={draft.b[1]} />
                <polygon points={arrowHead(draft.a, draft.b, style.width)} fill={style.color} />
              </g>
            ) : (
              (() => {
                const r = normRect(draft.a, draft.b);
                const common = { fill: style.fill ? style.color : 'none', fillOpacity: 0.35, stroke: style.color, strokeWidth: style.width, opacity: style.opacity };
                return draft.type === 'rect' ? (
                  <rect x={r.x} y={r.y} width={r.w} height={r.h} {...common} />
                ) : (
                  <ellipse cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2} ry={r.h / 2} {...common} />
                );
              })()
            )}
          </svg>
        )}

        {showBox && box && (
          <div
            className="pointer-events-auto absolute"
            style={{ left: box.x - 2, top: box.y - 2, width: box.w + 4, height: box.h + 4, border: '1px dashed rgb(var(--c-accent))', background: 'rgb(var(--c-accent) / 0.06)', cursor: isMovable(sel!) ? 'move' : 'default', pointerEvents: isMovable(sel!) ? 'auto' : 'none', touchAction: 'none' }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={boxDown}
            onPointerMove={boxMove}
            onPointerUp={() => (moving.current = null)}
            onPointerCancel={() => (moving.current = null)}
          >
            {isRectBased(sel!) && (
              <div
                className="absolute grid place-items-center"
                style={{ right: -18, bottom: -18, width: 36, height: 36, touchAction: 'none' }}
                onPointerDown={resizeDown}
                onPointerMove={resizeMove}
                onPointerUp={() => (resizing.current = null)}
                onPointerCancel={() => (resizing.current = null)}
              >
                <span className="h-4 w-4 rounded-full border-2 border-white bg-accent shadow-1" />
              </div>
            )}
          </div>
        )}

        {editing?.type === 'text' && (
          <EditBox
            key={editing.id}
            value={editing.text}
            placeholder="Escribe aquí…"
            className="pointer-events-auto absolute resize-none overflow-hidden rounded-sm bg-white/80 outline outline-1 outline-accent"
            style={{ left: editing.rect.x, top: editing.rect.y, width: editing.rect.w, height: editing.rect.h, padding: 2, fontSize: editing.size, lineHeight: 1.2, color: editing.color, fontFamily: 'Helvetica, Arial, sans-serif' }}
            onChange={(e) => A().update(editing.id, { text: e.target.value, rect: { ...editing.rect, h: Math.max(editing.size * 1.4, e.target.scrollHeight) } }, true)}
            onDone={() => finish(editing.id)}
          />
        )}

        {editing?.type === 'note' && (
          <EditBox
            key={editing.id}
            value={editing.text}
            placeholder="Escribe una nota…"
            className="pointer-events-auto absolute resize-none rounded-md border border-line bg-surface-2 p-2 text-sm text-fg shadow-2 outline-none focus:border-accent"
            style={{ left: editing.pos[0] + NOTE_SIZE + 6, top: editing.pos[1], width: 200, height: 84 }}
            onChange={(e) => A().update(editing.id, { text: e.target.value }, true)}
            onDone={() => finish(editing.id)}
          />
        )}
      </div>
    </div>
  );
}
