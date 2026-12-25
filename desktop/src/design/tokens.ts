// Espejo en TypeScript de src/styles/tokens.css para lógica (canvas, export, etc.)
// Los valores de color de la UI viven SOLO en CSS; aquí solo van los que el
// código necesita en JS (paleta de anotaciones, medidas, zoom).

export const THEMES = ['dark', 'light'] as const;
export type Theme = (typeof THEMES)[number];

export const ANNOTATION_COLORS = [
  { id: 'yellow', value: '#ffd84d', label: 'Amarillo' },
  { id: 'green', value: '#5ee08a', label: 'Verde' },
  { id: 'blue', value: '#5aa9ff', label: 'Azul' },
  { id: 'pink', value: '#ff7eb6', label: 'Rosa' },
  { id: 'orange', value: '#ff9f45', label: 'Naranja' },
  { id: 'red', value: '#ff4d4d', label: 'Rojo' },
  { id: 'purple', value: '#a78bfa', label: 'Violeta' },
  { id: 'black', value: '#111111', label: 'Negro' },
] as const;

export const layout = {
  titlebar: 40,
  toolbar: 48,
  rail: 52,
  panel: 288,
  props: 264,
  status: 28,
  control: 32,
  icon: 18,
} as const;

export const radii = { sm: 6, md: 10, lg: 14, xl: 20 } as const;
export const spacing = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32 } as const;
export const typeScale = { xs: 11, sm: 12.5, base: 13.5, md: 15, lg: 18, xl: 22 } as const;
export const motion = { fast: 120, base: 200, slow: 320 } as const;
export const zIndex = { layer: 10, sticky: 20, panel: 30, menu: 60, modal: 80, toast: 100 } as const;

export const ZOOM = {
  min: 0.1,
  max: 8,
  presets: [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4],
} as const;

export const PAGE = { padding: 24, gap: 16 } as const;

/** Lee un token CSS en tiempo de ejecución, p. ej. token('--c-accent') → "109 109 240" */
export const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Color del acento listo para canvas/SVG */
export const accentColor = (alpha = 1) => `rgb(${token('--c-accent')} / ${alpha})`;
