import { useEffect, useRef, useState } from 'react';
import { useAnn } from '@/store/annotationStore';
import { useUi } from '@/store/uiStore';
import { Button } from '@/ui/Button';
import { Modal } from '@/ui/Modal';

const W = 480;
const H = 180;
const INK_COLORS = [
  { value: '#111111', label: 'Negro' },
  { value: '#1d4ed8', label: 'Azul' },
  { value: '#dc2626', label: 'Rojo' },
];

export function SignatureDialog() {
  const close = () => useUi.getState().setDialog(null);
  const hasSaved = useAnn((s) => !!s.pendingSignature);
  const ref = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState('#111111');
  const [empty, setEmpty] = useState(true);
  const drawing = useRef(false);

  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as const;
  };

  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const ctx = ref.current!.getContext('2d')!;
    ctx.strokeStyle = color;
    const [x, y] = pos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y);
    ctx.stroke();
    setEmpty(false);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const ctx = ref.current!.getContext('2d')!;
    const [x, y] = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  const clear = () => {
    ref.current!.getContext('2d')!.clearRect(0, 0, W, H);
    setEmpty(true);
  };

  const accept = () => {
    const c = ref.current!;
    const data = c.getContext('2d')!.getImageData(0, 0, W, H).data;
    let x1 = W, y1 = H, x2 = 0, y2 = 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (data[(y * W + x) * 4 + 3] > 8) {
          x1 = Math.min(x1, x); x2 = Math.max(x2, x);
          y1 = Math.min(y1, y); y2 = Math.max(y2, y);
        }
    const pad = 4;
    x1 = Math.max(0, x1 - pad); y1 = Math.max(0, y1 - pad);
    x2 = Math.min(W, x2 + pad); y2 = Math.min(H, y2 + pad);
    const w = x2 - x1, h = y2 - y1;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    out.getContext('2d')!.drawImage(c, x1, y1, w, h, 0, 0, w, h);
    useAnn.getState().setPendingSignature({ dataUrl: out.toDataURL('image/png'), w, h });
    close();
    useAnn.getState().setTool('signature');
    useUi.getState().toast('Haz clic en la página donde quieres colocar la firma');
  };

  return (
    <Modal
      title="Crear firma"
      onClose={close}
      footer={
        <>
          {hasSaved && (
            <Button
              variant="ghost"
              className="mr-auto"
              onClick={() => {
                useAnn.getState().setPendingSignature(null);
                useUi.getState().toast('Firma guardada eliminada', 'success');
              }}
            >
              Olvidar firma guardada
            </Button>
          )}
          <Button variant="ghost" onClick={clear} disabled={empty}>Borrar</Button>
          <Button variant="primary" onClick={accept} disabled={empty}>Usar firma</Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-fg-muted">Dibuja tu firma con el ratón o el dedo. Se guarda solo en este dispositivo.</p>
      <canvas
        ref={ref}
        width={W}
        height={H}
        aria-label="Área para dibujar la firma"
        className="w-full cursor-crosshair rounded-md border border-line-strong bg-white"
        style={{ touchAction: 'none' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
      <div className="mt-3 flex items-center gap-2">
        <span className="text-xs text-fg-muted">Tinta</span>
        {INK_COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-label={c.label}
            title={c.label}
            onClick={() => setColor(c.value)}
            className={`h-6 w-6 rounded-full border ${color === c.value ? 'border-fg ring-2 ring-accent' : 'border-line-strong'}`}
            style={{ background: c.value }}
          />
        ))}
      </div>
    </Modal>
  );
}
