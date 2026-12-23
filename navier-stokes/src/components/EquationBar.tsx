import type { ReactNode } from 'react';
import { Tex } from './Tex';

export type Token<T extends string> = { id: T; label: string; tex: string; color: string } | { op: string };

export function EquationBar<T extends string>({
  label,
  tokens,
  side,
  value,
  onSelect,
}: {
  label: string;
  tokens: Token<T>[];
  side: Token<T> | ReactNode;
  value: T;
  onSelect: (f: T) => void;
}) {
  const term = (t: Exclude<Token<T>, { op: string }>) => (
    <button
      key={t.id}
      type="button"
      className="term"
      aria-pressed={value === t.id}
      style={{ '--term': t.color } as React.CSSProperties}
      onClick={() => onSelect(t.id)}
    >
      <span className="term-tex">
        <Tex tex={`\\displaystyle ${t.tex}`} />
      </span>
      <span className="term-name">{t.label}</span>
    </button>
  );
  const isTerm = (x: unknown): x is Exclude<Token<T>, { op: string }> =>
    typeof x === 'object' && x !== null && 'tex' in x && 'id' in x;
  return (
    <div className="equation" role="group" aria-label={label}>
      <div className="equation-row">
        <span className="line-break" />
        {tokens.map((t, k) =>
          'op' in t ? (
            <span key={k} className={t.op === '=' ? 'op op-eq' : 'op'} aria-hidden>
              <Tex tex={t.op} />
            </span>
          ) : (
            term(t)
          ),
        )}
      </div>
      <div className="equation-row equation-div">{isTerm(side) ? term(side) : (side as ReactNode)}</div>
    </div>
  );
}
