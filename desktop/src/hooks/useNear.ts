import { useEffect, useState, type RefObject } from 'react';

/** true cuando el elemento está cerca del área visible del contenedor `root` (para dibujar páginas bajo demanda) */
export function useNear(ref: RefObject<HTMLElement>, root: HTMLElement | null, margin = '700px 0px') {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !root) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root, rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, root, margin]);
  return near;
}
