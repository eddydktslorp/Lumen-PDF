import { useEffect, useState, type RefObject } from 'react';

/**
 * true cuando el elemento está cerca del área visible del contenedor `root`.
 * Al salir del margen se mantiene true durante `lingerMs`: durante un pellizco la
 * transformación temporal puede sacar la página del viewport y no queremos desmontar
 * su canvas (se vería el número de página en blanco mientras se vuelve a renderizar).
 */
export function useNear(ref: RefObject<HTMLElement>, root: HTMLElement | null, margin = '700px 0px', lingerMs = 1400) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !root) return;
    let timer = 0;
    const marginPx = Number.parseFloat(margin) || 0;
    const inRange = () => {
      const box = el.getBoundingClientRect();
      const view = root.getBoundingClientRect();
      return box.bottom >= view.top - marginPx && box.top <= view.bottom + marginPx;
    };
    const revealIfClose = () => {
      if (inRange()) {
        window.clearTimeout(timer);
        setNear(true);
      }
    };
    const hideIfAway = () => {
      window.clearTimeout(timer);
      timer = 0;
      // Un pellizco puede durar más que la histéresis: aplazar la descarga hasta soltar.
      if (root.dataset.gesture === '1') {
        timer = window.setTimeout(hideIfAway, 200);
        return;
      }
      if (!inRange()) setNear(false);
    };
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        window.clearTimeout(timer);
        setNear(true);
      } else {
        window.clearTimeout(timer);
        timer = window.setTimeout(hideIfAway, lingerMs);
      }
    }, { root, rootMargin: margin });
    io.observe(el);
    // No esperar al primer callback del observer ni a que se recupere tras el zoom.
    revealIfClose();
    const onSettled = () => {
      if (root.dataset.gesture === '1') {
        revealIfClose();
        return;
      }
      if (inRange()) revealIfClose();
      else {
        window.clearTimeout(timer);
        setNear(false);
      }
    };
    window.addEventListener('lumen:viewer-settled', onSettled);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('lumen:viewer-settled', onSettled);
      io.disconnect();
    };
  }, [ref, root, margin, lingerMs]);
  return near;
}
