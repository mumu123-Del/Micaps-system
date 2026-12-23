import { useEffect, useRef } from 'react';
import { FIELDS, regime } from '../content';
import { TERM_COLOR } from '../scene/palette';
import type { LiveData } from '../scene/FlowScene';
import type { FieldId, ShapeId, TermId } from '../sim/solver';
import { Sci, fmt } from './format';
import { Tex } from './Tex';

const LEFT: TermId[] = ['dt', 'adv'];
const RIGHT: TermId[] = ['gp', 'dif', 'f'];

function Row({ id, v }: { id: TermId; v: [number, number] | undefined }) {
  return (
    <tr>
      <th scope="row">
        <i style={{ background: TERM_COLOR[id] }} />
        {FIELDS[id].name}
      </th>
      <td>{v ? fmt(v[0]) : '–'}</td>
      <td>{v ? fmt(v[1]) : '–'}</td>
    </tr>
  );
}

function ForceChart({ live }: { live: LiveData | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !live) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== Math.round(w * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const { history: H, historyLen: n } = live;
    if (n < 2) return;
    let lo = -0.5;
    let hi = 0.5;
    for (let k = 0; k < n; k++) {
      lo = Math.min(lo, H[k * 3 + 1], H[k * 3 + 2]);
      hi = Math.max(hi, H[k * 3 + 1], H[k * 3 + 2]);
    }
    lo = Math.max(lo, -6);
    hi = Math.min(hi, 8);
    const t1 = H[(n - 1) * 3];
    const X = (t: number) => w - ((t1 - t) / 25) * w;
    const Y = (v: number) => h - 5 - ((v - lo) / (hi - lo)) * (h - 10);
    g.strokeStyle = 'rgba(22,36,90,.28)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, Math.round(Y(0)) + 0.5);
    g.lineTo(w, Math.round(Y(0)) + 0.5);
    g.stroke();
    ([[1, TERM_COLOR.gp], [2, TERM_COLOR.adv]] as [number, string][]).forEach(([q, col]) => {
      g.strokeStyle = col;
      g.lineWidth = 1.8;
      g.lineJoin = 'round';
      g.beginPath();
      for (let k = 0; k < n; k++) {
        const x = X(H[k * 3]);
        const y = Y(H[k * 3 + q]);
        if (k) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    });
  }, [live]);
  return <canvas ref={ref} className="block h-20 w-full" role="img" aria-label="阻力系数与升力系数随时间变化的曲线" />;
}

export function Inspector({
  field,
  live,
  re,
  shape,
}: {
  field: FieldId;
  live: LiveData | null;
  re: number;
  shape: ShapeId;
}) {
  const info = FIELDS[field];
  const p = live?.probe;
  return (
    <aside className="inspector" aria-label="详情">
      <section>
        <h2 className="font-display text-[1.75rem] leading-tight">{info.name}</h2>
        <div className="expand">
          <Tex tex={info.expand} display />
        </div>
        <p>{info.what}</p>
        <p className="mt-3">
          <strong className="font-medium">看瓷板：</strong>
          {info.look}
        </p>
        {field === 'div' && live && (
          <p className="mt-3 tabular-nums">
            当前全场最大散度 <strong className="font-medium"><Sci v={live.maxDiv} /></strong> U/D
          </p>
        )}
      </section>

      <section>
        <h3>测点上的平衡</h3>
        <p className="note">
          点击瓷板可移动测点，方向键可微调。探针顶端的箭头首尾相接：对流项反号后与右边各力相加，终点正好落在局部加速度上。
        </p>
        <table className="balance">
          <thead>
            <tr>
              <th scope="col">单位 U²/D</th>
              <th scope="col">x</th>
              <th scope="col">y</th>
            </tr>
          </thead>
          <tbody>
            {LEFT.map((id) => (
              <Row key={id} id={id} v={p?.terms[id]} />
            ))}
          </tbody>
          <tbody className="rhs">
            {RIGHT.map((id) => (
              <Row key={id} id={id} v={p?.terms[id]} />
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">左右两边之差</th>
              <td colSpan={2}>{p ? <Sci v={p.residual} /> : '–'}</td>
            </tr>
          </tfoot>
        </table>
        <p className="note mt-2 tabular-nums">
          {p
            ? p.solid
              ? '测点位于障碍物内部，流体速度为零。'
              : `位置 (${fmt(p.x, 2)}, ${fmt(p.y, 2)}) D，速度 (${fmt(p.u[0], 2)}, ${fmt(p.u[1], 2)}) U，压强 ${fmt(p.p, 2)} ρU²`
            : ' '}
        </p>
      </section>

      <section>
        <h3>障碍物受力</h3>
        <ForceChart live={live} />
        <dl className="forces">
          <div>
            <dt>
              <i style={{ background: TERM_COLOR.gp }} />
              阻力 C<sub>D</sub>
            </dt>
            <dd>{live ? fmt(live.cd, 2) : '–'}</dd>
          </div>
          <div>
            <dt>
              <i style={{ background: TERM_COLOR.adv }} />
              升力 C<sub>L</sub>
            </dt>
            <dd>{live ? fmt(live.cl, 2) : '–'}</dd>
          </div>
          <div>
            <dt>脱落频率 St</dt>
            <dd>{live && live.st > 0 ? fmt(live.st, 3) : '–'}</dd>
          </div>
        </dl>
        <p className="mt-3">{regime(re, shape === 'circle', live?.st ?? 0)}</p>
      </section>
    </aside>
  );
}
