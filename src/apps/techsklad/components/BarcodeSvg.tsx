import { buildBarcodeBars } from '../utils/formatters';

interface BarcodeSvgProps {
  code: string;
  height?: number;
  className?: string;
}

export function BarcodeSvg({ code, height = 40, className = '' }: BarcodeSvgProps) {
  const bars = buildBarcodeBars(code);
  const lastBar = bars[bars.length - 1];
  const totalWidth = lastBar ? lastBar.x + lastBar.width + 4 : 120;

  return (
    <div className={`inline-flex flex-col items-center bg-white px-2.5 py-1.5 rounded border border-slate-200 ${className}`}>
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full max-w-[168px] h-9"
        role="img"
        aria-label={`Штрихкод ${code}`}
      >
        {bars.map((b, idx) => (
          <rect key={idx} x={b.x} y={2} width={b.width} height={height - 4} fill="#0F172A" />
        ))}
      </svg>
      <span className="font-mono text-[10px] tracking-[0.18em] text-slate-800 mt-0.5 tabular-nums">
        {code}
      </span>
    </div>
  );
}
