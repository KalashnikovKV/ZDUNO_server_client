import QR from 'qrcode';
import { useMemo } from 'react';

interface QrCodeProps {
  value: string;
  label: string;
  className?: string;
}

/**
 * The QR code drawn as SVG squares from the library's module matrix — no HTML injection.
 * Always dark modules on a light ground, in dark mode too: phone cameras do not read inverted
 * codes. The fills are fixed (the light sheet and deep graphite), not the theme variables.
 */
export function QrCode({ value, label, className = '' }: QrCodeProps) {
  const { size, cells } = useMemo(() => {
    const matrix = QR.create(value, { errorCorrectionLevel: 'M' }).modules;
    const filled: [number, number][] = [];
    for (let y = 0; y < matrix.size; y += 1) {
      for (let x = 0; x < matrix.size; x += 1) if (matrix.get(x, y)) filled.push([x, y]);
    }
    return { size: matrix.size, cells: filled };
  }, [value]);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`-2 -2 ${size + 4} ${size + 4}`}
      className={className}
      shapeRendering="crispEdges"
    >
      <rect x="-2" y="-2" width={size + 4} height={size + 4} fill="#fbfcf9" />
      <path d={cells.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')} fill="#1d1f23" />
    </svg>
  );
}
