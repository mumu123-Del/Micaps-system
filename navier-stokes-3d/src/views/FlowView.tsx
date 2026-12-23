import { useEffect, useRef, useState } from 'react';
import { NoWebGL, Segmented, Slider, TopBar, reducedMotion, type ViewId } from '../components/controls';
import { EquationBar, type Token } from '../components/EquationBar';
import { Inspector } from '../components/Inspector';
import { Tex } from '../components/Tex';
import { COMPONENTS, FIELDS } from '../content';
import { FlowScene, type LiveData, type PointerMode } from '../scene/FlowScene';
import { INK, RAMP_CSS, TERM_COLOR } from '../scene/palette';
import type { Component, FieldId, ShapeId, TermId } from '../sim/solver';

const OBSERVABLES: { id: FieldId; label: string }[] = (['omega', 'speed', 'p'] as FieldId[]).map((id) => ({
  id,
  label: FIELDS[id].name,
}));
const SHAPES: { id: ShapeId; label: string }[] = [
  { id: 'circle', label: '圆柱' },
  { id: 'square', label: '方柱' },
  { id: 'plate', label: '斜板' },
];
const RE_MIN = 20;
const RE_MAX = 300;

const term = (id: TermId): Token<FieldId> => ({
  id,
  label: FIELDS[id].name,
  tex: FIELDS[id].tex,
  color: TERM_COLOR[id],
});
const MOMENTUM: Token<FieldId>[] = [
  term('dt'),
  { op: '+' },
  term('adv'),
  { op: '=' },
  term('gp'),
  { op: '+' },
  term('dif'),
  { op: '+' },
  term('f'),
];
const DIVERGENCE: Token<FieldId> = { id: 'div', label: FIELDS.div.name, tex: FIELDS.div.tex, color: INK };

export function FlowView({
  active,
  covered,
  onView,
  onSheet,
}: {
  active: boolean;
  covered: boolean;
  onView: (v: ViewId) => void;
  onSheet: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<FlowScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [live, setLive] = useState<LiveData | null>(null);
  const [field, setField] = useState<FieldId>('omega');
  const [comp, setComp] = useState<Component>('x');
  const [re, setRe] = useState(100);
  const [shape, setShape] = useState<ShapeId>('circle');
  const [mode, setMode] = useState<PointerMode>('orbit');
  const [paused, setPaused] = useState(reducedMotion);

  useEffect(() => {
    let s: FlowScene;
    try {
      s = new FlowScene(canvas.current!);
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
  useEffect(() => scene.current?.setField(field, FIELDS[field].vector ? comp : 'x'), [field, comp]);
  useEffect(() => scene.current?.setRe(re), [re]);
  useEffect(() => scene.current?.setShape(shape), [shape]);
  useEffect(() => scene.current?.setMode(mode), [mode]);
  useEffect(() => scene.current?.setPaused(paused || covered), [paused, covered]);

  const info = FIELDS[field];
  const top = field === 'div' ? 1 : (live?.scale ?? 1);
  const digits = top < 0.1 ? 3 : 2;
  const quantity =
    field === 'speed'
      ? '速率与来流之差'
      : field === 'div'
        ? '速度的散度'
        : info.name + (info.vector ? `的${comp === 'mag' ? '大小' : ` ${comp} 分量`}` : '');

  const onKey = (e: React.KeyboardEvent) => {
    const d: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    const k = e.shiftKey ? 5 : 1;
    scene.current?.nudgeProbe(v[0] * k, v[1] * k);
  };

  return (
    <div className="view-root" hidden={!active}>
      <main className="stage">
        <TopBar view="flow" onView={onView}>
          <Segmented
            label="指针操作"
            value={mode}
            onChange={setMode}
            options={[
              { id: 'orbit', label: '环视' },
              { id: 'stir', label: '拨水' },
            ]}
          />
          <button type="button" className="btn" onClick={() => setPaused((p) => !p)}>
            {paused ? '播放' : '暂停'}
          </button>
          <button type="button" className="btn" onClick={() => scene.current?.resetView()}>
            视角复位
          </button>
          <button type="button" className="btn btn-solid" onClick={onSheet}>
            完整推导
          </button>
        </TopBar>

        <div className="view">
          <canvas
            ref={canvas}
            tabIndex={0}
            onKeyDown={onKey}
            className={mode === 'stir' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}
            aria-label="三维场景：流体绕过障碍物，瓷板的起伏表示所选物理量。方向键移动测点。"
          />
          {failed && <NoWebGL />}
        </div>

        <div className="legend">
          <div>
            <p>瓷板高度与颜色：{quantity}</p>
            <div className="ramp">
              <span>{comp === 'mag' && info.vector ? '' : `−${top.toFixed(digits)}`}</span>
              <i style={{ background: RAMP_CSS }} />
              <span>
                +{top.toFixed(digits)} {info.unit}
              </span>
            </div>
          </div>
          {info.vector && <Segmented label="显示分量" value={comp} onChange={setComp} options={COMPONENTS} />}
        </div>

        <EquationBar
          label="纳维–斯托克斯方程，选择一项查看"
          tokens={MOMENTUM}
          side={DIVERGENCE}
          value={field}
          onSelect={setField}
        />

        <div className="controls">
          <div className="control">
            <span className="control-label">由解得到的量</span>
            <Segmented label="由解得到的量" value={field} onChange={setField} options={OBSERVABLES} />
          </div>
          <div className="control">
            <span className="control-label">障碍物</span>
            <Segmented label="障碍物" value={shape} onChange={setShape} options={SHAPES} />
          </div>
          <Slider
            id="re"
            wide
            label={
              <>
                雷诺数 <Tex tex="\mathrm{Re}=UD/\nu" />
              </>
            }
            value={Math.log(re / RE_MIN) / Math.log(RE_MAX / RE_MIN)}
            output={re}
            valueText={`Re ${re}`}
            onChange={(v) => setRe(Math.round(RE_MIN * (RE_MAX / RE_MIN) ** v))}
          />
          <button type="button" className="btn self-end" onClick={() => scene.current?.restart()}>
            从均匀来流重算
          </button>
        </div>
      </main>

      <Inspector field={field} live={live} re={re} shape={shape} />
    </div>
  );
}
