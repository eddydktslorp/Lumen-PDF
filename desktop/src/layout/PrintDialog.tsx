import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadPdf } from '@/core/pdfjs';
import { bytesWithAnnotations } from '@/core/session';
import { writeFile, type PrinterInfo } from '@/core/fileio';
import {
  PAPERS,
  buildPrintPdf,
  computeLayout,
  loadPrintSettings,
  planSheets,
  printWithBrowser,
  renderJob,
  renderSheet,
  savePrintSettings,
  sheetMm,
  type PrintSettings,
} from '@/core/print';
import { useDoc } from '@/store/documentStore';
import { useViewer } from '@/store/viewerStore';
import { useAnn } from '@/store/annotationStore';
import { useUi } from '@/store/uiStore';
import { Button, IconButton } from '@/ui/Button';
import { EmptyHint, Segmented, Slider, Spinner, Switch } from '@/ui/Controls';
import type { PDFDocumentProxy } from '@/types';

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-2.5">
    <h3 className="panel-title">{title}</h3>
    {children}
  </section>
);

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="flex items-center justify-between gap-3 text-sm text-fg-muted">
    <span className="shrink-0">{label}</span>
    <span className="min-w-0 flex-1">{children}</span>
  </label>
);

/**
 * Visor de impresión: vista previa en vivo + todas las opciones.
 * Las hojas se componen aquí (páginas elegidas, varias por hoja, escala, márgenes, color…)
 * y se envían a la impresora (Electron) o al diálogo del navegador.
 */
export function PrintDialog() {
  const close = () => useUi.getState().setDialog(null);
  const toast = useUi.getState().toast;

  const storePdf = useDoc((s) => s.pdf);
  const numPages = useDoc((s) => s.numPages);
  const fileName = useDoc((s) => s.fileName);
  const encrypted = useDoc((s) => !!s.password);
  const current = useViewer((s) => s.page);
  const selected = useViewer((s) => s.selectedPages);
  const annCount = useAnn((s) => s.items.length);

  const [st, setSt] = useState<PrintSettings>(loadPrintSettings);
  const set = <K extends keyof PrintSettings>(k: K, v: PrintSettings[K]) => setSt((s) => ({ ...s, [k]: v }));

  const [src, setSrc] = useState<PDFDocumentProxy | null>(null);
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [sheet, setSheet] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const token = useRef({ cancelled: false });
  const native = !!window.lumen?.printJob;

  const useAnnots = st.annotations && annCount > 0 && !encrypted;
  const plan = useMemo(() => planSheets(st, { numPages, current, selected }), [st, numPages, current, selected]);
  const sheetIdx = Math.min(sheet, Math.max(0, plan.sheets.length - 1));

  /* Documento a imprimir: con las anotaciones estampadas (copia temporal) o el original */
  useEffect(() => {
    let dead = false;
    let owned: PDFDocumentProxy | null = null;
    (async () => {
      if (useAnnots) {
        try {
          const bytes = await bytesWithAnnotations();
          if (bytes) {
            const pdf = await loadPdf(bytes);
            if (dead) return void pdf.destroy();
            owned = pdf;
            setSrc(pdf);
            return;
          }
        } catch (e) {
          toast((e as Error).message, 'error');
        }
      }
      if (!dead) setSrc(storePdf);
    })();
    return () => {
      dead = true;
      owned?.destroy();
    };
  }, [useAnnots, storePdf]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Impresoras del sistema (solo en la app de escritorio) */
  useEffect(() => {
    window.lumen?.printers?.().then(setPrinters).catch(() => undefined);
  }, []);

  /* Vista previa en vivo */
  useEffect(() => {
    if (!src || plan.error || !plan.sheets.length) {
      setPreview(null);
      return;
    }
    let dead = false;
    const t = setTimeout(async () => {
      try {
        const first = await src.getPage(plan.pages[0] + 1);
        const v = first.getViewport({ scale: 1 });
        const layout = computeLayout(st, { w: v.width, h: v.height });
        const canvas = await renderSheet(src, plan.sheets[sheetIdx], st, layout, 80);
        if (dead) return;
        const mm = sheetMm(layout);
        setInfo(`${mm.w.toFixed(0)} × ${mm.h.toFixed(0)} mm · ${layout.landscape ? 'Horizontal' : 'Vertical'}`);
        setPreview(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        /* documento reemplazado mientras se dibujaba */
      }
    }, 120);
    return () => {
      dead = true;
      clearTimeout(t);
    };
  }, [src, st, plan, sheetIdx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => void (token.current.cancelled = true), []);

  /* ------------------------------ acciones ------------------------------ */
  const run = async (mode: 'print' | 'system' | 'pdf') => {
    if (!src || plan.error) return;
    savePrintSettings(st);
    token.current = { cancelled: false };
    const tk = token.current;
    setBusy({ done: 0, total: plan.sheets.length });
    try {
      const job = await renderJob(src, st, plan, (done, total) => setBusy({ done, total }), tk);
      if (!job) return;

      if (mode === 'pdf') {
        const bytes = await buildPrintPdf(job, st.copies, st.collate);
        const base = (fileName ?? 'documento').replace(/\.pdf$/i, '');
        if ((await writeFile(`${base}_impresion.pdf`, bytes)) !== null) toast('PDF para imprimir guardado', 'success');
        return;
      }

      const mm = sheetMm(job.layout);
      if (window.lumen?.printJob) {
        const images = await Promise.all(job.blobs.map(async (b) => new Uint8Array(await b.arrayBuffer())));
        const r = await window.lumen.printJob({
          images,
          ext: job.ext,
          widthMm: mm.w,
          heightMm: mm.h,
          copies: st.copies,
          collate: st.collate,
          color: st.color === 'color',
          duplex: st.duplex,
          printer: st.printer,
          silent: mode === 'print',
        });
        if (r.ok) {
          toast('Enviado a la impresora', 'success');
          close();
        } else if (!r.cancelled) toast(r.error ?? 'No se pudo imprimir', 'error');
      } else {
        printWithBrowser(job, st.copies, st.collate);
        close();
      }
    } catch (e) {
      toast((e as Error).message || 'No se pudo preparar la impresión', 'error');
    } finally {
      setBusy(null);
    }
  };

  const totalPrinted = plan.sheets.length * st.copies;

  return (
    <div className="fixed inset-0 z-modal grid place-items-center bg-black/55 p-4 backdrop-blur-[2px] animate-fade-in">
      <div role="dialog" aria-modal="true" aria-label="Imprimir" className="surface-card relative flex h-[90vh] w-[1080px] max-w-full animate-pop-in flex-col overflow-hidden">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-line pl-4 pr-2">
          <h2 className="text-md font-semibold">
            Imprimir <span className="ml-2 text-sm font-normal text-fg-muted">{fileName}</span>
          </h2>
          <IconButton icon="close" label="Cerrar" shortcut="Esc" onClick={close} disabled={!!busy} />
        </header>

        <div className="flex min-h-0 flex-1">
          {/* ------------------------- Vista previa ------------------------- */}
          <div className="flex min-w-0 flex-1 flex-col bg-canvas">
            <div className="relative min-h-0 flex-1">
              <div className="absolute inset-6 flex items-center justify-center">
                {plan.error ? (
                  <EmptyHint icon="info" title="Revisa las páginas a imprimir">{plan.error}</EmptyHint>
                ) : preview ? (
                  <img src={preview} alt="Vista previa de la hoja" className="max-h-full max-w-full bg-white object-contain shadow-page" />
                ) : (
                  <Spinner size={24} />
                )}
              </div>
            </div>
            <div className="flex h-12 shrink-0 items-center justify-center gap-2 border-t border-line bg-surface/60 text-sm text-fg-muted">
              <IconButton icon="chevronLeft" label="Hoja anterior" disabled={sheetIdx <= 0} onClick={() => setSheet(sheetIdx - 1)} />
              <span className="min-w-[110px] text-center">{plan.sheets.length ? `Hoja ${sheetIdx + 1} de ${plan.sheets.length}` : '—'}</span>
              <IconButton icon="chevronRight" label="Hoja siguiente" disabled={sheetIdx >= plan.sheets.length - 1} onClick={() => setSheet(sheetIdx + 1)} />
              {info && <span className="ml-4 text-xs text-fg-faint">{info}</span>}
            </div>
          </div>

          {/* ------------------------- Opciones ------------------------- */}
          <aside className="w-[360px] shrink-0 space-y-6 overflow-y-auto border-l border-line bg-surface p-4">
            <Section title="Destino">
              {native ? (
                <select className="input" value={st.printer} onChange={(e) => set('printer', e.target.value)} aria-label="Impresora">
                  <option value="">Impresora predeterminada</option>
                  {printers.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.displayName}
                      {p.isDefault ? ' (predeterminada)' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-fg-muted">La impresora se elige en el diálogo del navegador al pulsar Imprimir.</p>
              )}
              <Row label="Copias">
                <input type="number" min={1} max={99} className="input w-20" value={st.copies} onChange={(e) => set('copies', Math.min(99, Math.max(1, parseInt(e.target.value, 10) || 1)))} />
              </Row>
              {st.copies > 1 && <Switch label="Intercalar copias" checked={st.collate} onChange={(v) => set('collate', v)} />}
              {native && (
                <Row label="Caras">
                  <select className="input" value={st.duplex} onChange={(e) => set('duplex', e.target.value as PrintSettings['duplex'])}>
                    <option value="simplex">Una cara</option>
                    <option value="long">Doble cara · borde largo</option>
                    <option value="short">Doble cara · borde corto</option>
                  </select>
                </Row>
              )}
            </Section>

            <Section title="Páginas">
              <select className="input" value={st.range} onChange={(e) => set('range', e.target.value as PrintSettings['range'])} aria-label="Páginas a imprimir">
                <option value="all">Todas ({numPages})</option>
                <option value="current">Página actual ({current})</option>
                <option value="selection" disabled={!selected.length}>
                  Selección de miniaturas ({selected.length})
                </option>
                <option value="custom">Rango personalizado…</option>
              </select>
              {st.range === 'custom' && <input className="input" placeholder="Ej.: 1-3, 5, 8-" value={st.custom} onChange={(e) => set('custom', e.target.value)} autoFocus />}
              <Row label="Subconjunto">
                <select className="input" value={st.parity} onChange={(e) => set('parity', e.target.value as PrintSettings['parity'])}>
                  <option value="all">Todas</option>
                  <option value="odd">Solo impares</option>
                  <option value="even">Solo pares</option>
                </select>
              </Row>
              <Switch label="Orden inverso" checked={st.reverse} onChange={(v) => set('reverse', v)} />
            </Section>

            <Section title="Papel y orientación">
              <select className="input" value={st.paper} onChange={(e) => set('paper', e.target.value as PrintSettings['paper'])} aria-label="Tamaño de papel">
                <option value="auto">Tamaño del documento</option>
                {Object.entries(PAPERS).map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <Segmented
                value={st.orientation}
                onChange={(v) => set('orientation', v)}
                options={[
                  { id: 'auto', label: 'Automática' },
                  { id: 'portrait', label: 'Vertical' },
                  { id: 'landscape', label: 'Horizontal' },
                ]}
              />
            </Section>

            <Section title="Diseño">
              <Row label="Páginas por hoja">
                <Segmented
                  value={String(st.perSheet) as '1' | '2' | '4' | '6' | '9'}
                  onChange={(v) => set('perSheet', Number(v) as PrintSettings['perSheet'])}
                  options={['1', '2', '4', '6', '9'].map((n) => ({ id: n as '1', label: n }))}
                />
              </Row>
              {st.perSheet > 1 ? (
                <Switch label="Dibujar borde de cada página" checked={st.border} onChange={(v) => set('border', v)} />
              ) : (
                <>
                  <select className="input" value={st.scale} onChange={(e) => set('scale', e.target.value as PrintSettings['scale'])} aria-label="Escala">
                    <option value="fit">Ajustar al área de impresión</option>
                    <option value="shrink">Reducir solo páginas grandes</option>
                    <option value="actual">Tamaño real (100 %)</option>
                    <option value="custom">Escala personalizada</option>
                  </select>
                  {st.scale === 'custom' && <Slider label="Escala" min={10} max={400} step={5} value={st.scalePct} onChange={(v) => set('scalePct', v)} format={(v) => `${v} %`} />}
                </>
              )}
              <Row label="Márgenes">
                <select className="input" value={st.margins} onChange={(e) => set('margins', e.target.value as PrintSettings['margins'])}>
                  <option value="none">Ninguno</option>
                  <option value="normal">Normal (10 mm)</option>
                  <option value="wide">Ancho (20 mm)</option>
                  <option value="custom">Personalizado</option>
                </select>
              </Row>
              {st.margins === 'custom' && <Slider label="Margen" min={0} max={50} value={st.marginMm} onChange={(v) => set('marginMm', v)} format={(v) => `${v} mm`} />}
            </Section>

            <Section title="Calidad">
              <Segmented
                value={st.color}
                onChange={(v) => set('color', v)}
                options={[
                  { id: 'color', label: 'Color' },
                  { id: 'gray', label: 'Grises' },
                  { id: 'bw', label: 'Blanco y negro' },
                ]}
              />
              <Row label="Resolución">
                <select className="input" value={st.quality} onChange={(e) => set('quality', Number(e.target.value) as PrintSettings['quality'])}>
                  <option value={100}>Borrador · 100 ppp</option>
                  <option value={150}>Normal · 150 ppp</option>
                  <option value={200}>Alta · 200 ppp</option>
                  <option value={300}>Máxima · 300 ppp</option>
                </select>
              </Row>
              {annCount > 0 && (
                <Switch label={encrypted ? 'Anotaciones (no disponible: PDF protegido)' : 'Incluir mis anotaciones'} checked={useAnnots} onChange={(v) => set('annotations', v)} />
              )}
            </Section>
          </aside>
        </div>

        <footer className="flex h-14 shrink-0 items-center gap-2 border-t border-line px-4">
          <p className="min-w-0 flex-1 truncate text-sm text-fg-muted">
            {plan.error ? '—' : `${plan.pages.length} página(s) · ${plan.sheets.length} hoja(s)${st.copies > 1 ? ` × ${st.copies} copias = ${totalPrinted}` : ''}`}
          </p>
          <Button variant="ghost" icon="download" disabled={!!plan.error || !src || !!busy} onClick={() => void run('pdf')}>
            Guardar como PDF
          </Button>
          {native && (
            <Button variant="secondary" disabled={!!plan.error || !src || !!busy} onClick={() => void run('system')}>
              Diálogo del sistema…
            </Button>
          )}
          <Button variant="primary" icon="print" disabled={!!plan.error || !src || !!busy} onClick={() => void run('print')}>
            Imprimir
          </Button>
        </footer>

        {busy && (
          <div className="absolute inset-0 z-layer grid place-items-center bg-surface/85 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-3 text-sm">
              <Spinner size={28} />
              <p>
                Preparando hoja {Math.min(busy.done + 1, busy.total)} de {busy.total}…
              </p>
              <div className="h-1.5 w-56 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full bg-accent transition-all duration-fast" style={{ width: `${(busy.done / busy.total) * 100}%` }} />
              </div>
              <Button variant="ghost" size="sm" onClick={() => (token.current.cancelled = true)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
