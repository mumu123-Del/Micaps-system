import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  NSSolver,
  PLATE,
  TERM_IDS,
  type Component,
  type FieldId,
  type ShapeId,
  type TermId,
} from '../sim/solver';
import { DEVELOPED } from '../sim/initial';
import { INK, TERM_COLOR, divergingLUT } from './palette';
import { addLights, applyEnvironment, createRenderer, disposeScene, porcelain } from './studio';

export interface LiveData {
  time: number;
  cd: number;
  cl: number;
  st: number;
  maxDiv: number;
  scale: number;
  probe: {
    x: number;
    y: number;
    u: [number, number];
    p: number;
    terms: Record<TermId, [number, number]>;
    residual: number;
    solid: boolean;
  };
  /** [t, Cd, Cl] 的近期历史 */
  history: Float32Array;
  historyLen: number;
}

export type PointerMode = 'orbit' | 'stir';

const RELIEF = 0.6;
const BASE = -0.95;
const TRACERS = 430;
const TRAIL = 22;
const TRAIL_DT = 0.055;
const NEAR = 9; // f 视图中障碍物附近的箭头阵列边长
const ARROWS = 28 * 9;
const HIST = 360;
const VECTOR_FIELDS = new Set<FieldId>(TERM_IDS);

export class FlowScene {
  readonly sim = new NSSolver();
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.5, 120);
  private controls: OrbitControls;
  private raf = 0;
  private last = 0;
  private ro: ResizeObserver;
  private touched = false;
  private disposed = false;
  private env: THREE.Texture;

  // 显示状态
  private field: FieldId = 'omega';
  private comp: Component = 'x';
  private raw: Float32Array;
  private norm: Float32Array;
  private from: Float32Array;
  private height: Float32Array;
  private blend = 1;
  private scale = 1;
  private scratch: Float32Array;
  private paused = false;
  private active = true;
  private debt = 0;
  private lut = divergingLUT();

  // 物件
  private surfGeo!: THREE.BufferGeometry;
  private skirtGeo!: THREE.BufferGeometry;
  private skirtLoop!: Int32Array;
  private body = new THREE.Group();
  private lift = 0;
  private trailGeo!: THREE.BufferGeometry;
  private trails = new Float32Array(TRACERS * TRAIL * 2);
  private dying = new Uint8Array(TRACERS);
  private frozen = new Uint8Array(TRACERS);
  private trailClock = 0;
  private arrows!: THREE.InstancedMesh;
  private arrowMat!: THREE.MeshStandardMaterial;
  private arrowShow = 0;
  private pin = new THREE.Group();
  private poly: Record<TermId, { g: THREE.Group; shaft: THREE.Mesh; head: THREE.Mesh }> = {} as never;
  private polyScale = 1;
  private probe = { i: 0, j: 0 };
  private ring!: THREE.Mesh;

  // 指针
  private mode: PointerMode = 'orbit';
  private downAt: [number, number] | null = null;
  private stirState: { x: number; y: number; vx: number; vy: number; on: boolean } | null = null;
  private ray = new THREE.Raycaster();

  // 相机复位
  private homeAnim = 1;
  private homeFrom = new THREE.Vector3();
  private homeTo = new THREE.Vector3();
  private targetFrom = new THREE.Vector3();
  private targetTo = new THREE.Vector3();

  private history = new Float32Array(HIST * 3);
  private historyLen = 0;
  private histClock = 0;
  private liveClock = 0;
  onLive: ((d: LiveData) => void) | null = null;

  private el: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.el = canvas;
    const { sim } = this;
    const n = sim.nx * sim.ny;
    this.raw = new Float32Array(n);
    this.norm = new Float32Array(n);
    this.from = new Float32Array(n);
    this.height = new Float32Array(n);
    this.scratch = new Float32Array(n);

    this.renderer = createRenderer(canvas);
    this.env = applyEnvironment(this.renderer, this.scene);
    addLights(this.scene, 11, 8);

    this.buildFloor();
    this.buildSlab();
    this.buildTrails();
    this.buildArrows();
    this.buildProbe();
    this.scene.add(this.body);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = 1.45;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 60;
    this.controls.zoomSpeed = 0.7;
    this.controls.addEventListener('start', () => {
      this.homeAnim = 1;
    });

    sim.load(DEVELOPED);
    for (let k = 0; k < 12; k++) sim.step();
    this.setShape('circle');
    this.setProbe(sim.cx + 2.6, sim.cy + 0.55);
    this.seedTrails();
    this.refreshField();
    this.scale = this.targetScale();

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    canvas.addEventListener('pointerleave', this.onCancel);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement!);
    this.resize();
    this.raf = requestAnimationFrame(this.tick);
  }

  // ── 对外接口 ─────────────────────────────────────────

  setField(f: FieldId, comp: Component) {
    if (f === this.field && comp === this.comp) return;
    this.from.set(this.norm);
    this.blend = 0;
    const refocus = (f === 'f') !== (this.field === 'f');
    this.field = f;
    this.comp = comp;
    this.refreshField();
    this.scale = this.targetScale();
    // 外力集中在障碍物处：用户没有自行调整过视角时，镜头靠近它
    if (refocus && !this.touched) this.flyHome();
    if (VECTOR_FIELDS.has(f)) this.arrowMat.color.set(TERM_COLOR[f as TermId]);
  }

  setRe(re: number) {
    if (re !== this.sim.re) this.sim.setRe(re);
  }

  setPaused(p: boolean) {
    this.paused = p;
  }

  /** 切到另一场景时停止计算与绘制 */
  setActive(a: boolean) {
    if (a === this.active) return;
    this.active = a;
    cancelAnimationFrame(this.raf);
    if (a) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  setMode(m: PointerMode) {
    this.mode = m;
    const c = this.controls;
    c.mouseButtons.LEFT = m === 'orbit' ? THREE.MOUSE.ROTATE : null;
    c.touches.ONE = m === 'orbit' ? THREE.TOUCH.ROTATE : null;
    this.ring.visible = false;
    this.stirState = null;
  }

  setShape(s: ShapeId) {
    if (s !== this.sim.shape) this.sim.setShape(s);
    this.buildBody(s);
  }

  restart() {
    this.sim.reset();
    this.historyLen = 0;
    this.seedTrails();
  }

  resetView() {
    this.touched = false;
    this.flyHome();
  }

  private flyHome() {
    this.homeFrom.copy(this.camera.position);
    this.targetFrom.copy(this.controls.target);
    this.computeHome(this.homeTo, this.targetTo);
    this.homeAnim = 0;
  }

  nudgeProbe(di: number, dj: number) {
    const { h } = this.sim;
    this.setProbe((this.probe.i + 0.5 + di) * h, (this.probe.j + 0.5 + dj) * h);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.removeEventListener('pointermove', this.onMove);
    this.el.removeEventListener('pointerup', this.onUp);
    this.el.removeEventListener('pointercancel', this.onCancel);
    this.el.removeEventListener('pointerleave', this.onCancel);
    this.el.removeEventListener('wheel', this.onWheel);
    disposeScene(this.scene);
    this.env.dispose();
    this.renderer.dispose();
  }

  // ── 坐标：模拟 (x, y) ↔ 世界 (X, Y, Z)，y 轴指向画面深处 ─────

  private wx(x: number) {
    return x - this.sim.lx / 2;
  }
  private wz(y: number) {
    return -(y - this.sim.ly / 2);
  }

  private heightAt(x: number, y: number) {
    const { nx, ny, h } = this.sim;
    const a = Math.min(nx - 1.001, Math.max(0, x / h - 0.5));
    const b = Math.min(ny - 1.001, Math.max(0, y / h - 0.5));
    const i = a | 0;
    const j = b | 0;
    const s = a - i;
    const t = b - j;
    const k = j * nx + i;
    const H = this.height;
    return (1 - t) * ((1 - s) * H[k] + s * H[k + 1]) + t * ((1 - s) * H[k + nx] + s * H[k + nx + 1]);
  }

  // ── 搭建 ─────────────────────────────────────────────

  private buildFloor() {
    const { lx, ly } = this.sim;
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 40),
      new THREE.ShadowMaterial({ color: 0x24483f, opacity: 0.34 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = BASE;
    shadow.receiveShadow = true;
    this.scene.add(shadow);

    // 台面刻度：x/D 标尺、来流方向
    const mx = 2.6;
    const mz = 1.5;
    const W = lx + mx * 2;
    const H = ly + mz * 2;
    const px = 116;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * px);
    cv.height = Math.round(H * px);
    const draw = () => {
      const g = cv.getContext('2d')!;
      g.setTransform(px, 0, 0, px, 0, 0);
      g.clearRect(0, 0, W, H);
      g.strokeStyle = g.fillStyle = INK;
      const x0 = mx + this.sim.cx;
      const yb = mz + ly + 0.28;
      // 文字换回像素坐标绘制：小于 1px 的字号会使字距失真
      const text = (str: string, x: number, y: number, font: string, size: number) => {
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.font = font.replace('$', `${Math.round(size * px)}px`);
        g.fillText(str, x * px, y * px);
        g.restore();
      };
      const sans = '500 $ "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      const math = 'italic 400 $ KaTeX_Math, serif';
      g.lineWidth = 0.022;
      g.textAlign = 'center';
      g.textBaseline = 'top';
      const from = -3;
      for (let d = from; d <= 13; d++) {
        const x = x0 + d;
        g.beginPath();
        g.moveTo(x, yb);
        g.lineTo(x, yb + (d % 2 === 0 ? 0.24 : 0.13));
        g.stroke();
        if (d % 2 === 0) {
          text(String(d).replace('-', '−'), x, yb + 0.33, sans, 0.32);
        }
      }
      g.beginPath();
      g.moveTo(x0 + from, yb);
      g.lineTo(x0 + 13, yb);
      g.stroke();
      g.textAlign = 'left';
      text('x / D', x0 + 13.25, yb - 0.14, math, 0.4);

      // 来流
      g.lineWidth = 0.035;
      const yc = mz + ly / 2;
      for (const o of [-1.7, 0, 1.7]) {
        const y = yc + o;
        g.beginPath();
        g.moveTo(1.1, y);
        g.lineTo(2.15, y);
        g.stroke();
        g.beginPath();
        g.moveTo(2.32, y);
        g.lineTo(2.06, y - 0.1);
        g.lineTo(2.06, y + 0.1);
        g.fill();
      }
      g.textBaseline = 'alphabetic';
      text('来流', 1.0, yc - 0.24, sans, 0.36);
      text('U', 1.86, yc - 0.24, math, 0.46);
    };
    draw();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = BASE + 0.006;
    m.renderOrder = 1;
    this.scene.add(m);
    Promise.allSettled([
      document.fonts?.load('italic 40px KaTeX_Math', 'xDU'),
      document.fonts?.load('500 40px "Noto Sans SC"', '来流0123456789'),
    ]).then(() => {
      if (this.disposed) return;
      draw();
      tex.needsUpdate = true;
    });
  }

  private buildSlab() {
    const { nx, ny, h } = this.sim;
    const n = nx * ny;
    const pos = new Float32Array(n * 3);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = (j * nx + i) * 3;
        pos[k] = this.wx((i + 0.5) * h);
        pos[k + 2] = this.wz((j + 0.5) * h);
      }
    const idx = new Uint32Array((nx - 1) * (ny - 1) * 6);
    let q = 0;
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i;
        idx.set([a, a + 1, a + nx, a + 1, a + nx + 1, a + nx], q);
        q += 6;
      }
    const g = new THREE.BufferGeometry();
    const dyn = (a: Float32Array, s: number) =>
      new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(pos, 3));
    g.setAttribute('normal', dyn(new Float32Array(n * 3), 3));
    g.setAttribute('color', dyn(new Float32Array(n * 3).fill(1), 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
    this.surfGeo = g;
    const surf = new THREE.Mesh(g, porcelain(true));
    surf.castShadow = surf.receiveShadow = true;
    this.scene.add(surf);

    // 侧壁：四条边各自一组顶点，保持棱线清晰
    const sides: [number[], THREE.Vector3][] = [];
    const range = (len: number, f: (k: number) => number) => Array.from({ length: len }, (_, k) => f(k));
    sides.push([range(nx, (i) => i), new THREE.Vector3(0, 0, 1)]);
    sides.push([range(ny, (j) => j * nx + nx - 1), new THREE.Vector3(1, 0, 0)]);
    sides.push([range(nx, (i) => (ny - 1) * nx + nx - 1 - i), new THREE.Vector3(0, 0, -1)]);
    sides.push([range(ny, (j) => (ny - 1 - j) * nx), new THREE.Vector3(-1, 0, 0)]);
    const loop: number[] = [];
    const sp: number[] = [];
    const sn: number[] = [];
    const si: number[] = [];
    for (const [list, nrm] of sides) {
      list.forEach((k, m) => {
        const b = loop.length * 2;
        loop.push(k);
        sp.push(pos[k * 3], 0, pos[k * 3 + 2], pos[k * 3], BASE, pos[k * 3 + 2]);
        sn.push(nrm.x, nrm.y, nrm.z, nrm.x, nrm.y, nrm.z);
        if (m < list.length - 1) si.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
      });
    }
    this.skirtLoop = Int32Array.from(loop);
    const s = new THREE.BufferGeometry();
    s.setAttribute('position', dyn(new Float32Array(sp), 3));
    s.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(sn), 3));
    s.setIndex(si);
    s.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
    this.skirtGeo = s;
    const skirt = new THREE.Mesh(s, porcelain(false));
    skirt.castShadow = skirt.receiveShadow = true;
    this.scene.add(skirt);
  }

  private buildBody(shape: ShapeId) {
    this.body.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.body.clear();
    const top = 1.15;
    const bot = -0.68;
    const H = top - bot;
    const make = (grow: number, height: number) => {
      if (shape === 'circle') return new THREE.CylinderGeometry(0.5 + grow, 0.5 + grow, height, 72);
      if (shape === 'square') return new THREE.BoxGeometry(1 + grow * 2, height, 1 + grow * 2);
      return new THREE.BoxGeometry(PLATE.halfL * 2 + grow * 2, height, PLATE.halfT * 2 + grow * 2);
    };
    const main = new THREE.Mesh(make(0, H), porcelain(false));
    main.position.y = (top + bot) / 2;
    const glaze = new THREE.MeshPhysicalMaterial({
      color: 0x213f94,
      roughness: 0.4,
      clearcoat: 0.7,
      clearcoatRoughness: 0.2,
    });
    this.body.add(main);
    for (const [y, t] of [
      [top - 0.17, 0.1],
      [top - 0.29, 0.028],
    ]) {
      const b = new THREE.Mesh(make(0.004, t), glaze);
      b.position.y = y;
      this.body.add(b);
    }
    this.body.children.forEach((c) => {
      c.castShadow = true;
      c.receiveShadow = true;
    });
    this.body.position.set(this.wx(this.sim.cx), 0, this.wz(this.sim.cy));
    this.body.rotation.y = shape === 'plate' ? PLATE.angle : 0;
  }

  private buildTrails() {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(TRACERS * TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage),
    );
    const idx = new Uint32Array(TRACERS * (TRAIL - 1) * 6);
    let q = 0;
    for (let t = 0; t < TRACERS; t++)
      for (let k = 0; k < TRAIL - 1; k++) {
        const a = (t * TRAIL + k) * 2;
        idx.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], q);
        q += 6;
      }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.trailGeo = g;
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        color: 0x14245c,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 3;
    this.scene.add(m);
  }

  private spawn(t: number, x: number, y: number) {
    for (let k = 0; k < TRAIL; k++) {
      this.trails[(t * TRAIL + k) * 2] = x;
      this.trails[(t * TRAIL + k) * 2 + 1] = y;
    }
    this.dying[t] = 0;
    this.frozen[t] = 0;
  }

  private seedTrails() {
    const { lx, ly, h, nx, chiC } = this.sim;
    for (let t = 0; t < TRACERS; t++) {
      let x = 0;
      let y = 0;
      do {
        x = Math.random() * (lx - 0.4) + 0.2;
        y = Math.random() * (ly - 0.2) + 0.1;
      } while (chiC[Math.floor(y / h) * nx + Math.floor(x / h)] > 0);
      this.spawn(t, x, y);
    }
  }

  private arrowGeometry() {
    const shaft = new THREE.CylinderGeometry(0.045, 0.045, 0.66, 10);
    shaft.translate(0, 0.33, 0);
    const head = new THREE.ConeGeometry(0.135, 0.34, 16);
    head.translate(0, 0.83, 0);
    const g = mergeGeometries([shaft, head])!;
    g.rotateZ(-Math.PI / 2); // 指向 +X
    return g;
  }

  private buildArrows() {
    this.arrowMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.5 });
    this.arrows = new THREE.InstancedMesh(this.arrowGeometry(), this.arrowMat, ARROWS);
    this.arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.arrows.castShadow = true;
    this.arrows.frustumCulled = false;
    this.arrows.visible = false;
    this.scene.add(this.arrows);
  }

  private buildProbe() {
    const steel = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.35, metalness: 0.1 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 10), steel);
    rod.name = 'rod';
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), steel);
    ball.name = 'ball';
    const foot = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 10, 40), steel);
    foot.name = 'foot';
    foot.rotation.x = Math.PI / 2;
    this.pin.add(rod, ball, foot);
    for (const id of TERM_IDS) {
      const mat = new THREE.MeshStandardMaterial({ color: TERM_COLOR[id], roughness: 0.45 });
      const s = new THREE.CylinderGeometry(0.032, 0.032, 1, 12);
      s.translate(0, 0.5, 0);
      s.rotateZ(-Math.PI / 2);
      const hd = new THREE.ConeGeometry(0.095, 0.24, 20);
      hd.translate(0, -0.12, 0);
      hd.rotateZ(-Math.PI / 2);
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(s, mat);
      const head = new THREE.Mesh(hd, mat);
      g.add(shaft, head);
      this.pin.add(g);
      this.poly[id] = { g, shaft, head };
    }
    this.pin.traverse((o) => (o.castShadow = true));
    this.scene.add(this.pin);

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.47, 64),
      new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.8, depthTest: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 6;
    this.ring.visible = false;
    this.scene.add(this.ring);
  }

  // ── 相机 ─────────────────────────────────────────────

  private computeHome(pos: THREE.Vector3, target: THREE.Vector3) {
    const asp = this.camera.aspect;
    if (this.field === 'f') {
      target.set(this.wx(this.sim.cx + 0.35), 1.0, 0);
      pos.copy(target).addScaledVector(new THREE.Vector3(-0.3, 0.72, 1).normalize(), Math.max(9, 8 / asp));
      return;
    }
    const narrow = asp < 1.15;
    target.set(narrow ? this.wx(this.sim.cx + 2.2) : 0.15, -0.15, narrow ? 0 : 0.25);
    const dir = new THREE.Vector3(narrow ? 0.12 : -0.16, 1.02, 1).normalize();
    const width = narrow ? 9.6 : this.sim.lx + 2.4;
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    const byW = width / 2 / (t * asp) + (narrow ? 2 : 2.2);
    const byH = (this.sim.ly * 0.9 + 1.8) / 2 / t;
    pos.copy(target).addScaledVector(dir, Math.max(byW, byH));
  }

  private resize() {
    const p = this.el.parentElement!;
    const w = p.clientWidth;
    const h = p.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.touched) {
      this.computeHome(this.camera.position, this.controls.target);
      this.homeAnim = 1;
      this.controls.update();
    }
  }

  // ── 指针 ─────────────────────────────────────────────

  private pick(e: PointerEvent): [number, number] | null {
    const r = this.el.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
    this.ray.setFromCamera(ndc, this.camera);
    const { origin: o, direction: d } = this.ray.ray;
    if (d.y > -1e-3) return null;
    let y = 0;
    let sx = 0;
    let sy = 0;
    // 与高度场迭代求交
    for (let k = 0; k < 6; k++) {
      const t = (y - o.y) / d.y;
      sx = o.x + d.x * t + this.sim.lx / 2;
      sy = -(o.z + d.z * t) + this.sim.ly / 2;
      y = 0.5 * (y + this.heightAt(sx, sy));
    }
    if (sx < 0 || sy < 0 || sx > this.sim.lx || sy > this.sim.ly) return null;
    return [sx, sy];
  }

  private onDown = (e: PointerEvent) => {
    if (!e.isPrimary) {
      this.downAt = null;
      return;
    }
    this.downAt = [e.clientX, e.clientY];
    if (this.mode === 'stir' && e.button === 0) {
      const p = this.pick(e);
      if (p) this.stirState = { x: p[0], y: p[1], vx: 0, vy: 0, on: true };
    }
  };

  private onMove = (e: PointerEvent) => {
    if (this.mode !== 'stir' || !e.isPrimary) return;
    const p = this.pick(e);
    this.ring.visible = !!p;
    if (!p) return;
    this.ring.position.set(this.wx(p[0]), this.heightAt(p[0], p[1]) + 0.06, this.wz(p[1]));
    const s = this.stirState;
    if (s?.on) {
      s.vx += (p[0] - s.x) * 9;
      s.vy += (p[1] - s.y) * 9;
      s.x = p[0];
      s.y = p[1];
    }
  };

  private onUp = (e: PointerEvent) => {
    if (this.stirState) this.stirState.on = false;
    if (this.mode === 'orbit' && this.downAt && e.button === 0) {
      const d = Math.hypot(e.clientX - this.downAt[0], e.clientY - this.downAt[1]);
      if (d >= 5) this.touched = true;
      else {
        const p = this.pick(e);
        if (p) this.setProbe(p[0], p[1]);
      }
    }
    this.downAt = null;
  };

  private onWheel = () => {
    this.touched = true;
  };

  private onCancel = () => {
    if (this.stirState) this.stirState.on = false;
    this.ring.visible = false;
    this.downAt = null;
  };

  private setProbe(x: number, y: number) {
    const { nx, ny, h } = this.sim;
    this.probe.i = Math.max(1, Math.min(nx - 2, Math.floor(x / h)));
    this.probe.j = Math.max(1, Math.min(ny - 2, Math.floor(y / h)));
    this.liveClock = 1;
  }

  // ── 每帧 ─────────────────────────────────────────────

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;

    if (!this.paused) this.advance(dt);
    this.refreshField();
    this.scale += (this.targetScale() - this.scale) * Math.min(1, dt * 1.5);
    this.blend = Math.min(1, this.blend + dt * 1.7);
    this.updateSurface();
    this.updateTrails();
    this.updateArrows(dt);
    this.updateProbe(dt);

    const wantLift = this.field === 'f' ? 1.9 : 0;
    this.lift += (wantLift - this.lift) * Math.min(1, dt * 3.2);
    this.body.position.y = this.lift;

    if (this.homeAnim < 1) {
      this.homeAnim = Math.min(1, this.homeAnim + dt * 1.3);
      const s = 1 - Math.pow(1 - this.homeAnim, 3);
      this.camera.position.lerpVectors(this.homeFrom, this.homeTo, s);
      this.controls.target.lerpVectors(this.targetFrom, this.targetTo, s);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    this.liveClock += dt;
    if (this.liveClock > 0.14) {
      this.liveClock = 0;
      this.emit();
    }
  };

  private advance(dt: number) {
    const { sim } = this;
    this.debt = Math.min(this.debt + dt * 1.35, sim.dt * 3);
    const s = this.stirState;
    while (this.debt >= sim.dt) {
      this.debt -= sim.dt;
      sim.clearStir();
      if (s && (s.on || Math.hypot(s.vx, s.vy) > 0.05)) {
        const v: [number, number] = [0, 0];
        sim.velocity(s.x, s.y, v);
        const lim = (f: number, u: number) => {
          const c = Math.max(-9, Math.min(9, f));
          return c * u > 0 && Math.abs(u) > 2 ? 0 : c; // 防止越过 CFL 限制
        };
        sim.stir(s.x, s.y, lim(s.vx, v[0]), lim(s.vy, v[1]));
        s.vx *= 0.9;
        s.vy *= 0.9;
      }
      sim.step();
      if (!Number.isFinite(sim.cd)) {
        sim.load(DEVELOPED);
        this.stirState = null;
        return;
      }
      this.moveTracers(sim.dt);
      this.histClock += sim.dt;
      if (this.histClock > 0.07) {
        this.histClock = 0;
        if (this.historyLen === HIST) {
          this.history.copyWithin(0, 3);
          this.historyLen--;
        }
        this.history.set([sim.time, sim.cd, sim.cl], this.historyLen * 3);
        this.historyLen++;
      }
    }
  }

  private moveTracers(dt: number) {
    const { sim, trails } = this;
    const v: [number, number] = [0, 0];
    this.trailClock += dt;
    const shift = this.trailClock > TRAIL_DT;
    if (shift) this.trailClock -= TRAIL_DT;
    for (let t = 0; t < TRACERS; t++) {
      const o = t * TRAIL * 2;
      if (shift) {
        trails.copyWithin(o + 2, o, o + (TRAIL - 1) * 2);
        if (this.dying[t]) {
          // 尾迹收拢后在入口处重生
          if (++this.frozen[t] >= TRAIL) this.spawn(t, 0.08 + Math.random() * 0.5, 0.06 + Math.random() * (sim.ly - 0.12));
          continue;
        }
      }
      if (this.dying[t]) continue;
      const x = trails[o];
      const y = trails[o + 1];
      sim.velocity(x, y, v);
      sim.velocity(x + v[0] * dt * 0.5, y + v[1] * dt * 0.5, v);
      const X = x + v[0] * dt;
      const Y = Math.max(0.02, Math.min(sim.ly - 0.02, y + v[1] * dt));
      trails[o] = X;
      trails[o + 1] = Y;
      const speed = Math.abs(v[0]) + Math.abs(v[1]);
      if (X > sim.lx - 0.08 || X < 0.04 || (speed < 0.03 && Math.random() < 0.02)) {
        trails[o] = Math.max(0.04, Math.min(sim.lx - 0.08, X));
        this.dying[t] = 1;
      }
    }
  }

  private refreshField() {
    this.sim.field(this.field, this.comp, this.raw);
    if (this.field === 'speed') for (let k = 0; k < this.raw.length; k++) this.raw[k] -= 1;
  }

  /** 色标满幅：取流体区 |值| 的 98.5 分位 */
  private targetScale() {
    if (this.field === 'div') return 1;
    const { raw, scratch } = this;
    const { chiC } = this.sim;
    if (this.field === 'f') {
      let m = 0;
      for (let k = 0; k < raw.length; k++) m = Math.max(m, Math.abs(raw[k]));
      return Math.max(0.05, m * 0.7);
    }
    let n = 0;
    for (let k = 0; k < raw.length; k += 3) if (chiC[k] < 0.01) scratch[n++] = Math.abs(raw[k]);
    const s = scratch.subarray(0, n).sort();
    return Math.max(0.02, s[Math.floor(n * 0.985)]);
  }

  private updateSurface() {
    const { nx, ny, h, chiC } = this.sim;
    const { raw, norm, from, height, lut } = this;
    const inv = 1 / this.scale;
    const keep = this.field === 'f';
    const e = this.blend * this.blend * (3 - 2 * this.blend);
    const pos = this.surfGeo.attributes.position.array as Float32Array;
    const nrm = this.surfGeo.attributes.normal.array as Float32Array;
    const col = this.surfGeo.attributes.color.array as Float32Array;
    for (let k = 0; k < raw.length; k++) {
      let v = raw[k] * inv;
      v = v / Math.sqrt(1 + v * v * 0.55); // 柔和压缩峰值
      if (!keep) v *= 1 - chiC[k];
      v = from[k] + (v - from[k]) * e;
      norm[k] = v;
      height[k] = v * RELIEF * 0.8;
      pos[k * 3 + 1] = height[k];
      const c = Math.max(0, Math.min(255, Math.round((v * 0.8 + 1) * 127.5))) * 3;
      col[k * 3] = lut[c];
      col[k * 3 + 1] = lut[c + 1];
      col[k * 3 + 2] = lut[c + 2];
    }
    const g = 1 / (2 * h);
    for (let j = 0; j < ny; j++) {
      const jm = j > 0 ? -nx : 0;
      const jp = j < ny - 1 ? nx : 0;
      const gy = jm && jp ? g : 2 * g;
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const im = i > 0 ? -1 : 0;
        const ip = i < nx - 1 ? 1 : 0;
        const gx = im && ip ? g : 2 * g;
        const a = -(height[k + ip] - height[k + im]) * gx;
        const b = (height[k + jp] - height[k + jm]) * gy;
        const l = 1 / Math.sqrt(1 + a * a + b * b);
        nrm[k * 3] = a * l;
        nrm[k * 3 + 1] = l;
        nrm[k * 3 + 2] = b * l;
      }
    }
    this.surfGeo.attributes.position.needsUpdate = true;
    this.surfGeo.attributes.normal.needsUpdate = true;
    this.surfGeo.attributes.color.needsUpdate = true;

    const sp = this.skirtGeo.attributes.position.array as Float32Array;
    for (let m = 0; m < this.skirtLoop.length; m++) sp[m * 6 + 1] = height[this.skirtLoop[m]];
    this.skirtGeo.attributes.position.needsUpdate = true;
  }

  private updateTrails() {
    const { trails } = this;
    const out = this.trailGeo.attributes.position.array as Float32Array;
    const slim = VECTOR_FIELDS.has(this.field) ? 0.55 : 1;
    for (let t = 0; t < TRACERS; t++) {
      const o = t * TRAIL * 2;
      for (let k = 0; k < TRAIL; k++) {
        const x = trails[o + k * 2];
        const y = trails[o + k * 2 + 1];
        const a = o + Math.max(0, k - 1) * 2;
        const b = o + Math.min(TRAIL - 1, k + 1) * 2;
        let dx = trails[a] - trails[b];
        let dy = trails[a + 1] - trails[b + 1];
        const len = Math.hypot(dx, dy);
        const s = k / (TRAIL - 1);
        // 起笔饱满、收笔出锋
        let w = 0.024 * slim * Math.min(1, s * 9 + 0.15) * Math.pow(1 - s, 0.8);
        if (len < 1e-4) w = 0;
        else {
          dx /= len;
          dy /= len;
        }
        const Y = this.heightAt(x, y) + 0.035;
        const X = this.wx(x);
        const Z = this.wz(y);
        const q = (t * TRAIL + k) * 6;
        out[q] = X - dy * w;
        out[q + 1] = Y;
        out[q + 2] = Z - dx * w;
        out[q + 3] = X + dy * w;
        out[q + 4] = Y;
        out[q + 5] = Z + dx * w;
      }
    }
    this.trailGeo.attributes.position.needsUpdate = true;
  }

  private m4 = new THREE.Matrix4();
  private qt = new THREE.Quaternion();
  private v3 = new THREE.Vector3();
  private s3 = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  private updateArrows(dt: number) {
    const on = VECTOR_FIELDS.has(this.field);
    this.arrowShow += ((on ? 1 : 0) - this.arrowShow) * Math.min(1, dt * 5);
    this.arrows.visible = this.arrowShow > 0.02;
    if (!on || !this.arrows.visible) {
      if (this.arrows.visible) this.arrows.visible = on;
      return;
    }
    const { sim } = this;
    const { nx, ny, h, lx, ly, cx, cy, chiC } = sim;
    const id = this.field as TermId;
    const v: [number, number] = [0, 0];
    const ref = 1 / this.scale;
    for (let a = 0; a < ARROWS; a++) {
      let x: number, y: number, size: number;
      if (id === 'f' && a < NEAR * NEAR) {
        x = cx + ((a % NEAR) / (NEAR - 1) - 0.5) * 1.3;
        y = cy + (Math.floor(a / NEAR) / (NEAR - 1) - 0.5) * 1.3;
        size = 0.3;
      } else if (id === 'f') {
        const b = a - NEAR * NEAR;
        x = ((b % 16) + 0.5) * (lx / 16);
        y = (Math.floor(b / 16) + 0.5) * (ly / 6);
        size = 0.5;
      } else {
        x = ((a % 28) + 0.5) * (lx / 28);
        y = (Math.floor(a / 28) + 0.5) * (ly / 9);
        size = 0.56;
      }
      const i = Math.min(nx - 1, Math.floor(x / h));
      const j = Math.min(ny - 1, Math.floor(y / h));
      sim.termAt(id, i, j, v);
      const mag = Math.hypot(v[0], v[1]) * ref;
      let s = size * (mag / Math.sqrt(0.35 + mag * mag)) * this.arrowShow;
      if (mag < 0.03 || (id !== 'f' && chiC[j * nx + i] > 0.01)) s = 0;
      this.qt.setFromAxisAngle(this.up, Math.atan2(v[1], v[0]));
      this.v3.set(this.wx(x), this.heightAt(x, y) + 0.13, this.wz(y));
      this.s3.setScalar(Math.max(s, 1e-5));
      this.arrows.setMatrixAt(a, this.m4.compose(this.v3, this.qt, this.s3));
    }
    this.arrows.instanceMatrix.needsUpdate = true;
  }

  private updateProbe(dt: number) {
    const { sim, probe, pin } = this;
    const { h } = sim;
    const x = (probe.i + 0.5) * h;
    const y = (probe.j + 0.5) * h;
    const ground = this.heightAt(x, y);
    const TOP = 1.5;
    pin.position.set(this.wx(x), 0, this.wz(y));
    const rod = pin.getObjectByName('rod')!;
    rod.scale.y = TOP - ground;
    rod.position.y = (TOP + ground) / 2;
    pin.getObjectByName('ball')!.position.y = TOP;
    pin.getObjectByName('foot')!.position.y = ground + 0.03;

    // 首尾相接的力多边形：−(u·∇)u → −∇p → ν∇²u → f，终点恰为 ∂u/∂t
    const v: [number, number] = [0, 0];
    const order: [TermId, number][] = [
      ['adv', -1],
      ['gp', 1],
      ['dif', 1],
      ['f', 1],
    ];
    let px = 0;
    let py = 0;
    let reach = 1e-3;
    const seg: { id: TermId; ox: number; oy: number; x: number; y: number }[] = [];
    for (const [id, s] of order) {
      sim.termAt(id, probe.i, probe.j, v);
      seg.push({ id, ox: px, oy: py, x: v[0] * s, y: v[1] * s });
      px += v[0] * s;
      py += v[1] * s;
      reach = Math.max(reach, Math.hypot(px, py));
    }
    sim.termAt('dt', probe.i, probe.j, v);
    seg.push({ id: 'dt', ox: 0, oy: 0, x: v[0], y: v[1] });
    const want = 1.35 / Math.max(reach, 0.02);
    const rate = want < this.polyScale ? 8 : 0.8;
    this.polyScale += (want - this.polyScale) * Math.min(1, dt * rate);
    const S = this.polyScale;
    for (const s of seg) {
      const { g, shaft, head } = this.poly[s.id];
      const L = Math.hypot(s.x, s.y) * S;
      g.visible = L > 0.025;
      if (!g.visible) continue;
      g.position.set(s.ox * S, TOP, -s.oy * S);
      g.rotation.y = Math.atan2(s.y, s.x);
      const hs = Math.min(1, L / 0.36);
      head.scale.setScalar(hs);
      head.position.x = L;
      shaft.scale.set(Math.max(1e-3, L - 0.2 * hs), 0.5 + 0.5 * hs, 0.5 + 0.5 * hs);
    }
  }

  private emit() {
    if (!this.onLive) return;
    const { sim, probe } = this;
    const { h, nx } = sim;
    const terms = {} as Record<TermId, [number, number]>;
    let rx = 0;
    let ry = 0;
    for (const id of TERM_IDS) {
      const v: [number, number] = [0, 0];
      sim.termAt(id, probe.i, probe.j, v);
      terms[id] = v;
      const s = id === 'dt' || id === 'adv' ? 1 : -1;
      rx += s * v[0];
      ry += s * v[1];
    }
    const x = (probe.i + 0.5) * h;
    const y = (probe.j + 0.5) * h;
    const u: [number, number] = [0, 0];
    sim.velocity(x, y, u);
    const k = probe.j * nx + probe.i;
    this.onLive({
      time: sim.time,
      cd: sim.cd,
      cl: sim.cl,
      st: sim.st,
      maxDiv: sim.maxDiv(),
      scale: this.scale,
      probe: {
        x: x - sim.cx,
        y: y - sim.cy,
        u,
        p: sim.p[k],
        terms,
        residual: Math.hypot(rx, ry),
        solid: sim.chiC[k] > 0.5,
      },
      history: this.history,
      historyLen: this.historyLen,
    });
  }
}
