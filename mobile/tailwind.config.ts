import type { Config } from 'tailwindcss';

// Todos los colores salen de variables CSS (src/styles/tokens.css) para que
// el tema claro/oscuro cambie sin recompilar y con soporte de opacidad (bg-accent/20).
const c = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: c('bg'),
        canvas: c('canvas'),
        surface: { DEFAULT: c('surface'), 2: c('surface-2'), 3: c('surface-3') },
        line: { DEFAULT: c('border'), strong: c('border-strong') },
        fg: { DEFAULT: c('text'), muted: c('text-muted'), faint: c('text-faint') },
        accent: { DEFAULT: c('accent'), hover: c('accent-hover'), fg: c('accent-fg'), soft: c('accent-soft') },
        danger: c('danger'),
        success: c('success'),
        warning: c('warning'),
      },
      borderRadius: {
        sm: 'var(--r-sm)',
        md: 'var(--r-md)',
        lg: 'var(--r-lg)',
        xl: 'var(--r-xl)',
      },
      boxShadow: {
        1: 'var(--shadow-1)',
        2: 'var(--shadow-2)',
        3: 'var(--shadow-3)',
        page: 'var(--shadow-page)',
        focus: 'var(--shadow-focus)',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
      fontSize: {
        xs: ['12px', '16px'],
        sm: ['13.5px', '19px'],
        base: ['15px', '22px'],
        md: ['16.5px', '24px'],
        lg: ['19px', '26px'],
        xl: ['24px', '30px'],
      },
      spacing: {
        titlebar: 'var(--titlebar-h)',
        toolbar: 'var(--toolbar-h)',
        rail: 'var(--rail-w)',
        panel: 'var(--panel-w)',
        props: 'var(--props-w)',
        status: 'var(--status-h)',
        appbar: 'var(--appbar-h)',
        bottomnav: 'var(--bottomnav-h)',
        toolstrip: 'var(--toolstrip-h)',
        touch: 'var(--touch)',
      },
      transitionDuration: { fast: 'var(--dur-fast)', DEFAULT: 'var(--dur)', slow: 'var(--dur-slow)' },
      transitionTimingFunction: { DEFAULT: 'var(--ease)', out: 'var(--ease-out)' },
      zIndex: {
        layer: '10',
        sticky: '20',
        panel: '30',
        menu: '60',
        modal: '80',
        toast: '100',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'pop-in': { from: { opacity: '0', transform: 'translateY(4px) scale(.98)' }, to: { opacity: '1', transform: 'none' } },
        'slide-in-left': { from: { transform: 'translateX(-12px)', opacity: '0' }, to: { transform: 'none', opacity: '1' } },
        'slide-in-right': { from: { transform: 'translateX(12px)', opacity: '0' }, to: { transform: 'none', opacity: '1' } },
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } },
        'toast-in': { from: { opacity: '0', transform: 'translateY(12px)' }, to: { opacity: '1', transform: 'none' } },
        spin: { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        'fade-in': 'fade-in var(--dur) var(--ease)',
        'pop-in': 'pop-in var(--dur) var(--ease-out)',
        'slide-in-left': 'slide-in-left var(--dur) var(--ease-out)',
        'slide-in-right': 'slide-in-right var(--dur) var(--ease-out)',
        'sheet-up': 'sheet-up var(--dur-slow) var(--ease-out)',
        'toast-in': 'toast-in var(--dur) var(--ease-out)',
        spin: 'spin 800ms linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
