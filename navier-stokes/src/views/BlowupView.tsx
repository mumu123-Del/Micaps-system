import { useEffect, useMemo, useRef, useState } from 'react';
import { BLOW_FIELDS } from '../blowupContent';
import { BlowupInspector } from '../components/BlowupInspector';
import { NoWebGL, Segmented, Slider, TopBar, reducedMotion, type ViewId } from '../components/controls';
import { EquationBar, type Token } from '../components/EquationBar';
import { Num } from '../components/format';
import { Tex } from '../components/Tex';
import { BlowupScene, type BlowLive, type Frame } from '../scene/BlowupScene';
import { BLOW_COLOR, RAMP_CSS } from '../scene/palette';
import { S_MIN, peak, type BlowField, type BlowTerm } from '../sim/blowup';

const term = (id: BlowTerm): Token<BlowField> => ({
  id,
  label: BLOW_FIELDS[id].name,
  tex: BLOW_FIELDS[id].tex,
  color: BLOW_COLOR[id],
});
const VORTICITY: Token<BlowField>[] = [
  term('dt'),
  { op: '+' },
  term('adv'),
  { op: '=' },
  term('stretch'),
  { op: '+' },
  term('dif'),
];
const OBSERVABLES: { id: BlowField; label: string }[] = [
  { id: 'omega', label: '涡量' },
  { id: 'swirl', label: '周向速度' },
];
const FRAMES: { id: Frame; label: string }[] = [
  { id: 'fixed', label: '固定坐标' },
  { id: 'similar', label: '自相似坐标' },
];
const C_MIN = 1.3;
const C_MAX = 4;
const RE_MIN = 50;
const RE_MAX = 1000;

export function BlowupView({
  active,
  covered,
  onView,
  onSheet,
}: {
  active: boolean;
  covered: boolean;
  onView: (v: ViewId) => void;
  onSheet: (section: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BlowupScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [live, setLive] = useState<BlowLive>({ s: 1, rho: 0 });
  const [field, setField] = useState<BlowField>('omega');
  const [frame, setFrame] = useState<Frame>('fixed');
  const [c, setC] = useState(2);
  const [re, setRe] = useState(400);
  const [paused, setPaused] = useState(reducedMotion);
  const params = useMemo(() => ({ c, re }), [c, re]);

  useEffect(() => {
    let s: BlowupScene;
    try {
      s = new BlowupScene(canvas.current!);
    } catch (e) {
      console.error(e);
      setFailed(true);
      return;
    }
    scene.current = s;
    s.onLive = setLive;
    return () => {
      s.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => scene.current?.setActive(active), [active]);
  useEffect(() => scene.current?.setField(field), [field]);
  useEffect(() => scene.current?.setFrame(frame), [frame]);
  useEffect(() => scene.current?.setParams(params), [params]);
  useEffect(() => scene.current?.setPaused(paused || covered), [paused, covered]);

  const { s, rho } = live;
  const info = BLOW_FIELDS[field];
  const isTerm = field !== 'omega' && field !== 'swirl';
  const zoom = 1 / Math.sqrt(s);

  const onKey = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    scene.current?.nudgeProbe(d * (e.shiftKey ? 0.5 : 0.1));
  };

  return (
    <div className="view-root" hidden={!active}>
      <main className="stage">
        <TopBar view="blowup" onView={onView}>
          <button type="button" className="btn" onClick={() => setPaused((p) => !p)}>
            {paused ? '播放' : '暂停'}
          </button>
          <button type="button" className="btn" onClick={() => scene.current?.resetView()}>
            视角复位
          </button>
          <button type="button" className="btn btn-solid" onClick={() => onSheet('blowup')}>
            完整推导
          </button>
        </TopBar>

        <div className="view">
          <canvas
            ref={canvas}
            tabIndex={0}
            onKeyDown={onKey}
            className="cursor-grab active:cursor-grabbing"
            aria-label="三维场景：左侧为被拉伸的涡管与流线，右侧瓷盘显示 z = 0 截面上所选物理量的分布。左右方向键移动测点。"
          />
          {failed && <NoWebGL />}
        </div>

        <div className="legend">
          <div>
            <p>
              瓷盘高度与颜色：{info.name}
              {frame === 'fixed' ? '，高度沿用 t = 0 时的比例' : `，画面已放大 ${zoom < 10 ? zoom.toFixed(1) : Math.round(zoom)} 倍`}
            </p>
            <div className="ramp">
              <span>
                <Num v={-peak(field, params, s)} />
              </span>
              <i style={{ background: RAMP_CSS }} />
              <span>
                <Num v={peak(field, params, s)} /> <Tex tex={info.unit} />
                {isTerm && '（四项同尺）'}
              </span>
            </div>
          </div>
          <Segmented label="坐标" value={frame} onChange={setFrame} options={FRAMES} />
        </div>

        <EquationBar
          label="涡量方程，选择一项查看"
          tokens={VORTICITY}
          side={
            <div className="term term-static">
              <span className="term-tex">
                <Tex tex="\displaystyle a(t)=\frac{c}{T-t}" />
              </span>
              <span className="term-name">外加拉伸率</span>
            </div>
          }
          value={field}
          onSelect={setField}
        />

        <div className="controls">
          <div className="control">
            <span className="control-label">由解得到的量</span>
            <Segmented label="由解得到的量" value={field} onChange={setField} options={OBSERVABLES} />
          </div>
          <Slider
            id="remaining"
            wide
            label={
              <>
                剩余时间 <Tex tex="T-t" />
              </>
            }
            value={Math.log(s) / Math.log(S_MIN)}
            output={
              <span className="inline-block w-[4.2rem]">
                {s >= 0.1 ? s.toFixed(2) : s >= 0.01 ? s.toFixed(3) : s.toFixed(4)} T
              </span>
            }
            valueText={`剩余 ${s.toFixed(4)} T`}
            onChange={(v) => {
              setPaused(true);
              setLive((l) => ({ ...l, s: S_MIN ** v }));
              scene.current?.setRemaining(S_MIN ** v);
            }}
          />
          <Slider
            id="stretch"
            label={
              <>
                拉伸强度 <Tex tex="c" />
              </>
            }
            value={(c - C_MIN) / (C_MAX - C_MIN)}
            output={c.toFixed(1)}
            valueText={`c ${c.toFixed(1)}`}
            onChange={(v) => setC(Math.round((C_MIN + v * (C_MAX - C_MIN)) * 10) / 10)}
          />
          <Slider
            id="circulation"
            label={
              <>
                环量 <Tex tex="\Gamma/\nu" />
              </>
            }
            value={Math.log(re / RE_MIN) / Math.log(RE_MAX / RE_MIN)}
            output={re}
            valueText={`Γ/ν ${re}`}
            onChange={(v) => setRe(Math.round((RE_MIN * (RE_MAX / RE_MIN) ** v) / 10) * 10)}
          />
        </div>
      </main>

      <BlowupInspector field={field} params={params} s={s} rho={rho} onKnown={() => onSheet('status')} />
    </div>
  );
}
