import { buildQrMatrix } from '../utils/qrAndSync';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
  className?: string;
}

export function QrCodeSvg({ value, size = 128, label, className = '' }: QrCodeSvgProps) {
  const matrix = buildQrMatrix(value || 'ATLAS-SKLAD');
  const count = matrix.length;

  return (
    <div
      className={`inline-flex flex-col items-center bg-white p-2.5 rounded-lg border border-slate-200 ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${count} ${count}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={label || `QR-код ${value}`}
      >
        <rect width={count} height={count} fill="#FFFFFF" />
        {matrix.map((row, r) =>
          row.map((filled, c) =>
            filled ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0F172A" /> : null
          )
        )}
      </svg>
      {label && (
        <span className="mt-1.5 font-mono text-[10px] text-slate-700 text-center max-w-[140px] truncate">
          {label}
        </span>
      )}
    </div>
  );
}
