import { BLOW_FIELDS } from '../blowupContent';
import { BLOW_COLOR, TERM_COLOR } from '../scene/palette';
import { BLOW_TERMS, S_MIN, coreRadius, omegaPeak, peak, ratio, type BlowField, type BlowParams } from '../sim/blowup';
import { Num, fmt } from './format';
import { Tex } from './Tex';

const LX = Math.log10(1 / S_MIN);

/** 双对数图：横轴 T−t，纵轴为相对 t = 0 的倍数 */
function ScalingChart({ s }: { s: number }) {
  const W = 300;
  const H = 150;
  const top = 18;
  const bottom = 132;
  const hi = 3;
  const lo = -1.5;
  const X = (d: number) => (d / LX) * W;
  const Y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
  const d = -Math.log10(s);
  const lines: [number, string, string][] = [
    [1, TERM_COLOR.gp, '×1000'],
    [0.5, TERM_COLOR.adv, '×32'],
    [-0.5, TERM_COLOR.dif, '÷32'],
  ];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="scaling" role="img" aria-label="涡量峰值、转速峰值与核心半径随剩余时间变化的双对数图">
      <line x1={0} x2={W} y1={Y(0)} y2={Y(0)} className="axis" />
      {[0, 1, 2, 3].map((k) => (
        <text key={k} x={X(k)} y={H - 3} textAnchor={k === 0 ? 'start' : k === 3 ? 'end' : 'middle'}>
          {k === 0 ? 'T−t = 1' : 10 ** -k}
        </text>
      ))}
      {lines.map(([k, col, end]) => (
        <g key={k} stroke={col} fill={col}>
          <line x1={0} y1={Y(0)} x2={W} y2={Y(k * LX)} strokeWidth={1.2} opacity={0.35} />
          <line x1={0} y1={Y(0)} x2={X(d)} y2={Y(k * d)} strokeWidth={2} />
          <text x={W} y={Y(k * LX) - 5} textAnchor="end" stroke="none">
            {end}
          </text>
          <circle cx={Math.min(W - 3.5, Math.max(3.5, X(d)))} cy={Y(k * d)} r={3.5} stroke="none" />
        </g>
      ))}
    </svg>
  );
}

export function BlowupInspector({
  field,
  params,
  s,
  rho,
  onKnown,
}: {
  field: BlowField;
  params: BlowParams;
  s: number;
  rho: number;
  onKnown: () => void;
}) {
  const info = BLOW_FIELDS[field];
  const q = rho * rho;
  const { c } = params;
  const unit = (omegaPeak(params, s) * Math.exp(-q)) / s;
  const row = (id: (typeof BLOW_TERMS)[number]) => {
    const r = ratio(id, q, c);
    return (
      <tr key={id}>
        <th scope="row">
          <i style={{ background: BLOW_COLOR[id] }} />
          {BLOW_FIELDS[id].name}
        </th>
        <td>
          <Num v={r * unit} />
        </td>
        <td>{fmt(r, 2)}</td>
      </tr>
    );
  };
  return (
    <aside className="inspector" aria-label="详情">
      <section>
        <h2 className="font-display text-[1.75rem] leading-tight">{info.name}</h2>
        <div className="expand">
          <Tex tex={info.expand} display />
        </div>
        <p>{info.what}</p>
        <p className="mt-3">
          <strong className="font-medium">看瓷盘：</strong>
          {info.look}
        </p>
      </section>

      <section>
        <h3>逼近时刻 T</h3>
        <ScalingChart s={s} />
        <dl className="forces">
          <div>
            <dt>
              <i style={{ background: TERM_COLOR.gp }} />
              涡量峰值
            </dt>
            <dd>
              <Num v={omegaPeak(params, s)} />
            </dd>
          </div>
          <div>
            <dt>
              <i style={{ background: TERM_COLOR.adv }} />
              转速峰值
            </dt>
            <dd>
              <Num v={peak('swirl', params, s)} />
            </dd>
          </div>
          <div>
            <dt>
              <i style={{ background: TERM_COLOR.dif }} />
              核心半径 δ
            </dt>
            <dd>
              <Num v={coreRadius(c, s)} />
            </dd>
          </div>
        </dl>
        <p className="note mt-2">单位依次为 <Tex tex="1/T" />、<Tex tex="\sqrt{\nu/T}" />、<Tex tex="\sqrt{\nu T}" />。双对数图上都是直线，斜率分别为 1、1/2 和 −1/2。</p>
      </section>

      <section>
        <h3>拉伸与粘性的较量</h3>
        <p className="note">
          {rho === 0 ? '测点在涡心。' : `测点距涡心 ${fmt(rho, 2)} δ，随核心一起收缩。`}
          点击瓷盘可移动测点，左右方向键可微调。
        </p>
        <table className="balance">
          <thead>
            <tr>
              <th scope="col">涡量方程各项</th>
              <th scope="col">1/T²</th>
              <th scope="col">÷ ω/(T−t)</th>
            </tr>
          </thead>
          <tbody>{(['dt', 'adv'] as const).map(row)}</tbody>
          <tbody className="rhs">{(['stretch', 'dif'] as const).map(row)}</tbody>
        </table>
        <p className="mt-3">中间一列不断变大，最右一列始终不变：无论多接近 T，粘性都追不上拉伸。</p>
      </section>

      <section>
        <h3>这算解决了难题吗？</h3>
        <p>
          不算。它严格满足方程，但拉伸流延伸到无穷远，总动能无穷大，而千禧年问题要求动能有限。2026 年已有两份有限能量爆破的证明公布，都还没有经过同行评审。
        </p>
        <button type="button" className="btn mt-3" onClick={onKnown}>
          查看 2026 年的进展
        </button>
      </section>
    </aside>
  );
}
