import type { ReactNode } from 'react';

export type ViewId = 'flow' | 'blowup';

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string;
  value: T | null;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={`seg ${className}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const VIEWS: { id: ViewId; label: string }[] = [
  { id: 'flow', label: '绕流' },
  { id: 'blowup', label: '爆破解' },
];

export function TopBar({
  view,
  onView,
  children,
}: {
  view: ViewId;
  onView: (v: ViewId) => void;
  children: ReactNode;
}) {
  return (
    <header className="topbar">
      <div className="brand">
        <h1 className="font-display">纳维–斯托克斯方程</h1>
        <Segmented className="switch" label="场景" value={view} options={VIEWS} onChange={onView} />
      </div>
      <div className="tools">{children}</div>
    </header>
  );
}

export function Slider({
  id,
  label,
  value,
  output,
  valueText,
  onChange,
  wide = false,
}: {
  id: string;
  label: ReactNode;
  /** 0–1 */
  value: number;
  output: ReactNode;
  valueText: string;
  onChange: (v: number) => void;
  wide?: boolean;
}) {
  return (
    <div className={wide ? 'control control-range control-wide' : 'control control-range'}>
      <label htmlFor={id} className="control-label">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <input
          id={id}
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={value}
          aria-valuetext={valueText}
          style={{ '--fill': `${value * 100}%` } as React.CSSProperties}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <output htmlFor={id} className="min-w-9 whitespace-nowrap text-right text-lg tabular-nums">
          {output}
        </output>
      </div>
    </div>
  );
}

export function NoWebGL() {
  return (
    <p className="absolute inset-0 grid place-items-center p-8 text-center">
      无法启动 WebGL，三维场景不能显示。请在浏览器设置中开启硬件加速，或换用较新的浏览器。
    </p>
  );
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
