/**
 * Logo de Lumen: ojo vectorizado a partir de la imagen de referencia, en negro sobre un círculo blanco.
 * Es el mismo dibujo del icono de la aplicación (build/icon.ico), la barra de título, el favicon y el
 * icono de los archivos PDF. Si se cambia aquí, hay que regenerar los iconos (ver scripts/make-icons.mjs).
 *
 * Geometría en el espacio de la referencia (672×512), centrada en (CX, CY).
 */
const CX = 335.6;
const CY = 249;
const LENS = 'M100 249C227 59 444.2 59 571.2 249C444.2 439 227 439 100 249Z';
const IRIS_R = 96.2;
// [x1, y1, x2, y2] de cada rayita (trazo con extremos redondeados)
const TICKS: [number, number, number, number][] = [
  [335.6, -16.7, 335.6, 47.3],
  [335.6, 450.7, 335.6, 514.7],
  [172.5, 18.9, 206.7, 73.1],
  [498.7, 18.9, 464.5, 73.1],
  [66.7, 117.9, 119.5, 154.1],
  [604.5, 117.9, 551.7, 154.1],
  [120.2, 347.2, 67, 382.8],
  [551, 347.2, 604.2, 382.8],
  [206.9, 429.1, 172.3, 482.9],
  [464.3, 429.1, 498.9, 482.9],
];

interface LogoProps {
  size?: number;
  /** Fondo circular blanco (por defecto sí). Con false solo se dibuja el ojo en `currentColor`. */
  disc?: boolean;
  className?: string;
}

export function Logo({ size = 24, disc = true, className }: LogoProps) {
  // Tres niveles de detalle para que el dibujo no se pierda en tamaños pequeños:
  //  ≤ 32 px: solo ojo (contorno + iris) con trazo grueso · ≤ 56 px: con rayitas, trazo medio · mayor: completo
  const tiny = size <= 32;
  const medium = !tiny && size <= 56;
  const k = tiny ? 0.95 : medium ? 0.76 : 0.72;
  const wLens = tiny ? 42 : medium ? 26 : 17.2;
  const wTick = medium ? 32 : 24;
  const wIris = tiny ? 56 : 49.5;
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} aria-hidden>
      {disc && (
        <>
          <circle cx="256" cy="256" r="256" fill="#fff" />
          <circle cx="256" cy="256" r="253" fill="none" stroke="#000" strokeOpacity=".14" strokeWidth="6" />
        </>
      )}
      <g
        transform={`translate(256 256) scale(${k}) translate(${-CX} ${-CY})`}
        fill="none"
        stroke={disc ? '#000' : 'currentColor'}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={LENS} strokeWidth={wLens} />
        <circle cx={CX} cy={CY} r={IRIS_R} strokeWidth={wIris} />
        {!tiny &&
          TICKS.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={wTick} />)}
      </g>
    </svg>
  );
}
