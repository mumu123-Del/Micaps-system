import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  EXPONENT,
  S_MIN,
  coreK,
  shape,
  type BlowField,
  type BlowParams,
} from '../sim/blowup';
import { INK, divergingLUT } from './palette';
import { addLights, applyEnvironment, createRenderer, disposeScene, porcelain } from './studio';

export type Frame = 'fixed' | 'similar';

export interface BlowLive {
  /** 剩余时间 (T−t)/T */
  s: number;
  /** 测点到涡心的距离，以核心半径 δ 计 */
  rho: number;
}

/** 每单位 √(νT) 在画面中的长度 */
const UNIT = 0.31;
const TABLE = -0.75;
const DISH_R = 2.45;
const DISH_DEPTH = 0.52; // 凹陷的极限，略小于盘厚
const TUBE_R = 1.95;
const TUBE_H = 2.0;
const TUBE_Y = 1.72;
const NR = 150;
const NT = 120;

const RATE = 0.34; // 每秒推进多少个对数时间单位
const FIXED_END = 1e-2;

const FLOW_N = 250;
const DISH_N = 130;
const TRACERS = FLOW_N + DISH_N;
const TRAIL = 26;
const TRAIL_DT = 0.013;

const RINGS = 9;
const BANDS = 4;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export class BlowupScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 0.5, 200);
  private controls: OrbitControls;
  private env: THREE.Texture;
  private ro: ResizeObserver;
  private raf = 0;
  private last = 0;
  private active = true;
  private touched = false;
  private narrow = false;

  // 状态
  private p: BlowParams = { c: 2, re: 400 };
  private s = 1;
  private field: BlowField = 'omega';
  private prevField: BlowField = 'omega';
  private blend = 1;
  /** 0 = 固定坐标，1 = 自相似坐标 */
  private m = 0;
  private mTo = 0;
  private paused = false;
  private phase: 'run' | 'hold' | 'rewind' = 'run';
  private phaseT = 0;
  private rewindFrom = 1;
  private rho = 0;
  private phi = -0.9;

  // 物件
  private lut = divergingLUT();
  private flow = new THREE.Group();
  private dish = new THREE.Group();
  private dishGeo!: THREE.BufferGeometry;
  private dishMesh!: THREE.Mesh;
  private radii = new Float32Array(NR + 1);
  private skirtGeo!: THREE.BufferGeometry;
  private rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private core!: THREE.Mesh;
  private halo!: THREE.Mesh;
  private bands: THREE.Mesh[] = [];
  private bandPhase = 0;
  private pin = new THREE.Group();
  private flowLabel!: THREE.Mesh;

  // 示踪粒子：保存画面坐标 (r, θ, z)，轨迹由解析解反推
  private tr = new Float32Array(TRACERS * 3);
  private age = new Float32Array(TRACERS);
  private dying = new Float32Array(TRACERS);
  private flowTrail!: THREE.BufferGeometry;
  private dishTrail!: THREE.BufferGeometry;

  private downAt: [number, number] | null = null;
  private ray = new THREE.Raycaster();
  private homeAnim = 1;
  private homeFrom = new THREE.Vector3();
  private homeTo = new THREE.Vector3();
  private targetFrom = new THREE.Vector3();
  private targetTo = new THREE.Vector3();

  private liveClock = 1;
  onLive: ((d: BlowLive) => void) | null = null;

  private el: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.el = canvas;
    this.renderer = createRenderer(canvas);
    this.env = applyEnvironment(this.renderer, this.scene);
    addLights(this.scene, 10, 9);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 40),
      new THREE.ShadowMaterial({ color: 0x24483f, opacity: 0.34, depthWrite: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = TABLE;
    floor.receiveShadow = true;
    this.scene.add(floor, this.flow, this.dish);

    this.buildFlow();
    this.buildDish();
    this.flowTrail = this.buildTrail(this.flow, FLOW_N);
    this.dishTrail = this.buildTrail(this.dish, DISH_N);
    this.flowLabel = this.label(this.flow, '涡管与流线', 2.8);
    this.label(this.dish, 'z = 0 截面', 3.0);
    for (let t = 0; t < TRACERS; t++) {
      this.spawnInside(t);
      this.age[t] = 1;
    }

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = 1.5;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 80;
    this.controls.zoomSpeed = 0.7;
    this.controls.addEventListener('start', this.onStart);

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement!);
    this.resize();
    this.raf = requestAnimationFrame(this.tick);
  }

  // ── 对外接口 ─────────────────────────────────────────

  setField(f: BlowField) {
    if (f === this.field) return;
    this.prevField = this.field;
    this.field = f;
    this.blend = 0;
  }

  setParams(p: BlowParams) {
    this.p = { ...p };
    this.liveClock = 1;
  }

  setFrame(f: Frame) {
    this.mTo = f === 'similar' ? 1 : 0;
  }

  setPaused(p: boolean) {
    this.paused = p;
  }

  setActive(a: boolean) {
    if (a === this.active) return;
    this.active = a;
    cancelAnimationFrame(this.raf);
    if (a) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  setRemaining(s: number) {
    this.s = Math.min(1, Math.max(S_MIN, s));
    this.phase = 'run';
    this.liveClock = 1;
  }

  nudgeProbe(d: number) {
    this.setRho(this.rho + d);
  }

  resetView() {
    this.touched = false;
    this.homeFrom.copy(this.camera.position);
    this.targetFrom.copy(this.controls.target);
    this.computeHome(this.homeTo, this.targetTo);
    this.homeAnim = 0;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.removeEventListener('pointerup', this.onUp);
    this.el.removeEventListener('wheel', this.onWheel);
    disposeScene(this.scene);
    this.env.dispose();
    this.renderer.dispose();
  }

  // ── 尺度 ─────────────────────────────────────────────

  /** 画面长度 = ξ · scale，ξ = r/√(ν(T−t)) */
  private scale() {
    return UNIT * Math.pow(this.s, (1 - this.m) / 2);
  }

  /** 核心半径 δ 的画面长度 */
  private delta() {
    return Math.sqrt(coreK(this.p.c)) * this.scale();
  }

  /** 画面半径 r 处的归一化数值与高度 */
  private sample(r: number, d: number): [number, number] {
    const q = (r * r) / (d * d);
    const top = 0.3 + 1.15 * this.m;
    const one = (f: BlowField): [number, number] => {
      const v = shape(f, q, this.p.c);
      const h = v * top * Math.pow(this.s, -EXPONENT[f] * (1 - this.m));
      return [v, h < 0 ? -DISH_DEPTH * (1 - Math.exp(h / DISH_DEPTH)) : h];
    };
    const a = one(this.field);
    if (this.blend >= 1) return a;
    const e = this.blend * this.blend * (3 - 2 * this.blend);
    const b = one(this.prevField);
    return [b[0] + (a[0] - b[0]) * e, b[1] + (a[1] - b[1]) * e];
  }

  // ── 搭建 ─────────────────────────────────────────────

  private cast<T extends THREE.Object3D>(o: T) {
    o.castShadow = o.receiveShadow = true;
    return o;
  }

  private buildFlow() {
    const g = this.flow;
    const R = 2.1;
    const h = 0.32;
    const plinth = this.cast(new THREE.Mesh(new THREE.CylinderGeometry(R, R, h, 96), porcelain()));
    plinth.position.y = TABLE + h / 2;
    const glaze = porcelain(false, 0x213f94);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.07, 96, 1, true), glaze);
    stripe.position.y = TABLE + h - 0.09;
    g.add(plinth, stripe);

    const red = porcelain(false, 0xa92c23);
    this.core = this.cast(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, TUBE_H * 2, 64), red));
    this.core.position.y = TUBE_Y;
    this.halo = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, TUBE_H * 2, 64, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0xcd6654,
        transparent: true,
        opacity: 0.24,
        roughness: 0.3,
        clearcoat: 0.6,
        depthWrite: false,
      }),
    );
    this.halo.position.y = TUBE_Y;
    this.halo.renderOrder = 4;
    g.add(this.core, this.halo);

    // 随流体移动的白釉环，显示轴向拉伸
    const white = porcelain();
    for (let k = 0; k < BANDS * 2; k++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), white);
      this.bands.push(b);
      g.add(b);
    }

    // z = 0 截面的位置
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(TUBE_R + 0.06, 0.016, 10, 128),
      new THREE.MeshStandardMaterial({ color: INK, roughness: 0.4 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = TUBE_Y;
    ring.castShadow = true;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(TUBE_R + 0.06, 96),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = TUBE_Y;
    disc.renderOrder = 2;
    g.add(ring, disc);
  }

  private buildDish() {
    const g = this.dish;
    const n = (NR + 1) * (NT + 1);
    const idx = new Uint32Array(NR * NT * 6);
    let q = 0;
    for (let i = 0; i < NR; i++)
      for (let j = 0; j < NT; j++) {
        const a = i * (NT + 1) + j;
        const b = a + NT + 1;
        idx.set([a, b, a + 1, b, b + 1, a + 1], q);
        q += 6;
      }
    const geo = new THREE.BufferGeometry();
    const dyn = (k: number) =>
      new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', dyn(3));
    geo.setAttribute('normal', dyn(3));
    geo.setAttribute('color', dyn(3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.dishGeo = geo;
    this.dishMesh = this.cast(new THREE.Mesh(geo, porcelain(true)));
    this.dishMesh.frustumCulled = false;

    const side = new THREE.CylinderGeometry(DISH_R, DISH_R, 1, NT, 1, true);
    this.skirtGeo = side;
    const skirt = this.cast(new THREE.Mesh(side, porcelain()));
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(DISH_R + 0.004, DISH_R + 0.004, 0.09, 96, 1, true),
      porcelain(false, 0x213f94),
    );
    stripe.position.y = -0.2;
    g.add(this.dishMesh, skirt, stripe);

    for (let k = 0; k < RINGS; k++) {
      const r = new THREE.Mesh(
        new THREE.RingGeometry(0.985, 1, 160).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x213f94, transparent: true, depthWrite: false, toneMapped: false }),
      );
      r.renderOrder = 2;
      this.rings.push(r);
      g.add(r);
    }

    const ink = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.35, metalness: 0.1 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), ink);
    ball.castShadow = true;
    this.pin.add(ball);
    g.add(this.pin);
  }

  private buildTrail(parent: THREE.Group, count: number) {
    const geo = new THREE.BufferGeometry();
    const n = count * TRAIL * 2;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const idx = new Uint32Array(count * (TRAIL - 1) * 6);
    let q = 0;
    for (let t = 0; t < count; t++)
      for (let k = 0; k < TRAIL - 1; k++) {
        const a = (t * TRAIL + k) * 2;
        idx.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], q);
        q += 6;
      }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 3;
    parent.add(m);
    return geo;
  }

  private label(parent: THREE.Group, text: string, z: number) {
    const cv = document.createElement('canvas');
    cv.width = 768;
    cv.height = 128;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const draw = () => {
      const g = cv.getContext('2d')!;
      g.clearRect(0, 0, 768, 128);
      g.fillStyle = INK;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '500 76px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      g.fillText(text, 384, 66);
      tex.needsUpdate = true;
    };
    draw();
    document.fonts?.load('500 76px "Noto Sans SC"', text).then(draw, () => {});
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(3.3, 0.55),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, TABLE + 0.008, z);
    m.renderOrder = 1;
    parent.add(m);
    return m;
  }

  // ── 相机 ─────────────────────────────────────────────

  private computeHome(pos: THREE.Vector3, target: THREE.Vector3) {
    const asp = this.camera.aspect;
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    const w = this.narrow ? 8.3 : 11.8;
    const h = this.narrow ? 8.8 : 7.2;
    target.set(0, this.narrow ? 1.0 : 1.3, this.narrow ? 0.75 : 0.35);
    const dir = new THREE.Vector3(0, this.narrow ? 0.62 : 0.4, 1).normalize();
    pos.copy(target).addScaledVector(dir, Math.max(w / 2 / (t * asp) + 2, h / 2 / t));
  }

  private resize() {
    const p = this.el.parentElement!;
    const w = p.clientWidth;
    const h = p.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.narrow = this.camera.aspect < 1.25;
    if (this.narrow) {
      this.flow.position.set(-1.45, 0, -2.6);
      this.dish.position.set(1.15, 0, 2.2);
      this.flowLabel.position.x = -1.15; // 避开前方的瓷盘
    } else {
      this.flow.position.set(-3.0, 0, 0);
      this.dish.position.set(3.0, 0, 0);
      this.flowLabel.position.x = 0;
    }
    if (!this.touched) {
      this.computeHome(this.camera.position, this.controls.target);
      this.homeAnim = 1;
      this.controls.update();
    }
  }

  // ── 指针 ─────────────────────────────────────────────

  private onStart = () => {
    this.homeAnim = 1;
  };
  private onWheel = () => {
    this.touched = true;
  };
  private onDown = (e: PointerEvent) => {
    this.downAt = e.isPrimary ? [e.clientX, e.clientY] : null;
  };
  private onUp = (e: PointerEvent) => {
    const d = this.downAt;
    this.downAt = null;
    if (!d || e.button !== 0) return;
    if (Math.hypot(e.clientX - d[0], e.clientY - d[1]) >= 5) {
      this.touched = true;
      return;
    }
    const b = this.el.getBoundingClientRect();
    this.ray.setFromCamera(
      new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2),
      this.camera,
    );
    const hit = this.ray.intersectObject(this.dishMesh)[0];
    if (!hit) return;
    const l = this.dish.worldToLocal(hit.point.clone());
    this.phi = Math.atan2(-l.z, l.x);
    this.setRho(Math.hypot(l.x, l.z) / this.delta());
  };

  private setRho(r: number) {
    this.rho = r < 0.06 ? 0 : Math.min(r, 20);
    this.liveClock = 1;
  }

  // ── 每帧 ─────────────────────────────────────────────

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;

    const dm = Math.sign(this.mTo - this.m) * Math.min(Math.abs(this.mTo - this.m), dt * 0.9);
    this.m += dm;
    this.blend = Math.min(1, this.blend + dt * 1.8);
    if (!this.paused) this.advance(dt);

    this.updateDish();
    this.updateFlow();
    this.updateTrails();

    if (this.homeAnim < 1) {
      this.homeAnim = Math.min(1, this.homeAnim + dt * 1.3);
      const e = 1 - Math.pow(1 - this.homeAnim, 3);
      this.camera.position.lerpVectors(this.homeFrom, this.homeTo, e);
      this.controls.target.lerpVectors(this.targetFrom, this.targetTo, e);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    this.liveClock += dt;
    if (this.liveClock > 0.1) {
      this.liveClock = 0;
      this.onLive?.({ s: this.s, rho: this.rho });
    }
  };

  /** 以对数时间 τ = −ln(T−t) 推进：越接近 T，放映越慢 */
  private advance(dt: number) {
    const end = this.mTo ? S_MIN : FIXED_END;
    if (this.phase === 'run') {
      if (this.s <= end * 1.0001) {
        this.phase = 'hold';
        this.phaseT = 0;
        return;
      }
      const step = Math.min(dt * RATE, Math.log(this.s / end));
      this.s *= Math.exp(-step);
      this.moveTracers(step);
    } else if (this.phase === 'hold') {
      this.phaseT += dt;
      if (this.phaseT > 1.2) {
        this.phase = 'rewind';
        this.phaseT = 0;
        this.rewindFrom = this.s;
      }
    } else {
      this.phaseT = Math.min(1, this.phaseT + dt / 1.7);
      const e = this.phaseT * this.phaseT * (3 - 2 * this.phaseT);
      this.s = Math.pow(this.rewindFrom, 1 - e);
      if (this.phaseT >= 1) this.phase = 'run';
    }
  }

  // ── 示踪粒子 ─────────────────────────────────────────

  private bounds(t: number): [number, number] {
    return t < FLOW_N ? [TUBE_R, TUBE_H] : [DISH_R - 0.06, 0];
  }

  private spawnInside(t: number) {
    const [R, H] = this.bounds(t);
    this.tr[t * 3] = R * Math.sqrt(0.004 + 0.99 * Math.random());
    this.tr[t * 3 + 1] = Math.random() * Math.PI * 2;
    this.tr[t * 3 + 2] = (Math.random() * 2 - 1) * H;
    this.age[t] = 0;
    this.dying[t] = 0;
  }

  /** 按通量守恒重生：大部分从侧面流入，放大坐标系时在内部补充，保持粒子密度均匀 */
  private respawn(t: number) {
    const { c } = this.p;
    const inner = 1.5 * this.m;
    this.spawnInside(t);
    if (Math.random() > inner / (c - this.m + inner)) {
      this.tr[t * 3] = this.bounds(t)[0];
      this.age[t] = 1;
    }
  }

  private spin(xi2: number, k: number) {
    const G = this.p.re / (2 * Math.PI);
    const q = xi2 / k;
    return q < 1e-5 ? G / k : (G * (1 - Math.exp(-q))) / xi2;
  }

  private moveTracers(dtau: number) {
    const { c } = this.p;
    const k = coreK(c);
    const inv = 1 / this.scale();
    const fr = Math.exp((-(c - this.m) / 2) * dtau);
    const gz = c + this.m / 2;
    const fz = Math.exp(gz * dtau);
    const tail = TUBE_H * Math.exp(gz * TRAIL * TRAIL_DT);
    this.bandPhase += gz * dtau;
    for (let t = 0; t < TRACERS; t++) {
      const o = t * 3;
      const r = this.tr[o] * fr;
      this.tr[o] = r;
      this.tr[o + 1] += this.spin((r * inv) ** 2, k) * dtau;
      this.tr[o + 2] *= fz;
      this.age[t] = Math.min(1, this.age[t] + dtau * 5);
      if (t < FLOW_N) {
        if (Math.abs(this.tr[o + 2]) > tail) this.respawn(t);
      } else if (this.dying[t] > 0) {
        this.dying[t] += dtau * 4;
        if (this.dying[t] >= 1) this.respawn(t);
      } else if (Math.random() < gz * dtau) {
        this.dying[t] = 0.01; // 截面内汇聚的流体沿轴向离开
      }
    }
  }

  private ta = new THREE.Vector3();
  private vv = new THREE.Vector3();

  private updateTrails() {
    const { c } = this.p;
    const K = coreK(c);
    const inv = 1 / this.scale();
    const d = this.delta();
    const gr = (c - this.m) / 2;
    const gz = c + this.m / 2;
    const ink = new THREE.Color(0x14245c);
    const px = new Float32Array(TRAIL);
    const py = new Float32Array(TRAIL);
    const pz = new Float32Array(TRAIL);
    const pw = new Float32Array(TRAIL);
    const rs = Array.from({ length: TRAIL }, (_, k) => Math.exp(gr * k * TRAIL_DT));
    const zs = Array.from({ length: TRAIL }, (_, k) => Math.exp(-gz * k * TRAIL_DT));
    const xs = Array.from({ length: TRAIL }, (_, k) => Math.exp(((c - 1) / 2) * (k + 0.5) * TRAIL_DT));

    for (let t = 0; t < TRACERS; t++) {
      const flat = t >= FLOW_N;
      const geo = flat ? this.dishTrail : this.flowTrail;
      const parent = flat ? this.dish : this.flow;
      const pos = geo.attributes.position.array as Float32Array;
      const col = geo.attributes.color.array as Float32Array;
      const base = (flat ? t - FLOW_N : t) * TRAIL * 2;
      const [R, H] = this.bounds(t);
      const r0 = this.tr[t * 3];
      const z0 = this.tr[t * 3 + 2];
      let th = this.tr[t * 3 + 1];
      const life = this.age[t] * (1 - clamp01(this.dying[t]));

      for (let k = 0; k < TRAIL; k++) {
        const r = r0 * rs[k];
        const z = z0 * zs[k];
        px[k] = r * Math.cos(th);
        pz[k] = -r * Math.sin(th);
        py[k] = flat ? this.sample(r, d)[1] + 0.03 : TUBE_Y + z;
        const u = k / (TRAIL - 1);
        // 起笔饱满、收笔出锋；越出边界处收窄
        let w = (flat ? 0.017 : 0.021) * life * Math.min(1, u * 9 + 0.15) * Math.pow(1 - u, 0.8);
        w *= clamp01((R + 0.02 - r) / 0.12);
        if (!flat) w *= clamp01((H - Math.abs(z)) / 0.2);
        pw[k] = w;
        const xi = r0 * inv * xs[k];
        th -= this.spin(xi * xi, K) * TRAIL_DT;
      }

      this.vv.copy(this.camera.position).sub(parent.position);
      const vx = this.vv.x, vy = this.vv.y, vz = this.vv.z;
      for (let k = 0; k < TRAIL; k++) {
        const a = Math.max(0, k - 1);
        const b = Math.min(TRAIL - 1, k + 1);
        const tx = px[a] - px[b], ty = py[a] - py[b], tz = pz[a] - pz[b];
        // 笔触宽度方向：垂直于切线且面向相机
        const ex = vx - px[k], ey = vy - py[k], ez = vz - pz[k];
        this.ta.set(ty * ez - tz * ey, tz * ex - tx * ez, tx * ey - ty * ex);
        const l = this.ta.length();
        const w = l > 1e-9 ? pw[k] / l : 0;
        const q = (base + k * 2) * 3;
        pos[q] = px[k] + this.ta.x * w;
        pos[q + 1] = py[k] + this.ta.y * w;
        pos[q + 2] = pz[k] + this.ta.z * w;
        pos[q + 3] = px[k] - this.ta.x * w;
        pos[q + 4] = py[k] - this.ta.y * w;
        pos[q + 5] = pz[k] - this.ta.z * w;
        // 远处变淡，显出纵深
        const depth = flat ? 0.82 : 0.56 + 0.34 * clamp01((pz[k] / R) * 0.5 + 0.5);
        const cq = (base + k * 2) * 4;
        for (const o of [cq, cq + 4]) {
          col[o] = ink.r;
          col[o + 1] = ink.g;
          col[o + 2] = ink.b;
          col[o + 3] = depth;
        }
      }
    }
    for (const g of [this.flowTrail, this.dishTrail]) {
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
    }
  }

  // ── 几何更新 ─────────────────────────────────────────

  private updateDish() {
    const d = this.delta();
    const { radii, lut } = this;
    // 径向网格向核心加密，核心再细也有足够的点
    const A = Math.min(d * 0.6, DISH_R);
    const B = Math.asinh(DISH_R / A);
    const pos = this.dishGeo.attributes.position.array as Float32Array;
    const nrm = this.dishGeo.attributes.normal.array as Float32Array;
    const col = this.dishGeo.attributes.color.array as Float32Array;
    const hs = new Float32Array(NR + 1);
    const vs = new Float32Array(NR + 1);
    for (let i = 0; i <= NR; i++) {
      radii[i] = A * Math.sinh((B * i) / NR);
      const [v, h] = this.sample(radii[i], d);
      hs[i] = h;
      vs[i] = v;
    }
    for (let i = 0; i <= NR; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(NR, i + 1);
      const slope = i === 0 ? 0 : (hs[b] - hs[a]) / (radii[b] - radii[a]);
      const l = 1 / Math.sqrt(1 + slope * slope);
      const c = Math.max(0, Math.min(255, Math.round((vs[i] * 0.94 + 1) * 127.5))) * 3;
      for (let j = 0; j <= NT; j++) {
        const t = (j / NT) * Math.PI * 2;
        const ct = Math.cos(t);
        const st = -Math.sin(t);
        const k = (i * (NT + 1) + j) * 3;
        pos[k] = radii[i] * ct;
        pos[k + 1] = hs[i];
        pos[k + 2] = radii[i] * st;
        nrm[k] = -slope * l * ct;
        nrm[k + 1] = l;
        nrm[k + 2] = -slope * l * st;
        col[k] = lut[c];
        col[k + 1] = lut[c + 1];
        col[k + 2] = lut[c + 2];
      }
    }
    for (const n of ['position', 'normal', 'color']) this.dishGeo.attributes[n].needsUpdate = true;

    const sp = this.skirtGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) sp.setY(i, i < sp.count / 2 ? hs[NR] : TABLE);
    sp.needsUpdate = true;

    // 青花圈：固定的物理半径，每圈差一倍
    const zoom = Math.pow(this.s, -this.m / 2);
    const edge = DISH_R - 0.1;
    const n0 = Math.ceil(Math.log2((2.1 * zoom) / edge));
    this.rings.forEach((r, i) => {
      const x = 2.1 * zoom * Math.pow(2, -(n0 + i));
      const o = 0.75 * clamp01((edge - x) / 0.25) * clamp01((x - 0.05) / 0.08);
      r.visible = o > 0.01;
      r.material.opacity = o;
      r.scale.set(x, 1, x);
      r.position.y = this.sample(x * 0.993, d)[1] + 0.014;
    });

    const pr = Math.min(this.rho * d, DISH_R);
    this.pin.position.set(pr * Math.cos(this.phi), this.sample(pr, d)[1] + 0.07, -pr * Math.sin(this.phi));
  }

  private updateFlow() {
    const d = this.delta();
    const inner = Math.max(0.006, d * 0.5);
    this.core.scale.set(inner, 1, inner);
    this.halo.scale.set(Math.max(0.008, d), 1, Math.max(0.008, d));
    const gap = Math.log(2);
    const f = (this.bandPhase % gap) / gap;
    this.bands.forEach((b, i) => {
      const up = i < BANDS ? 1 : -1;
      const n = i % BANDS;
      const z = TUBE_H * Math.pow(2, f - n) * 0.98;
      const z1 = Math.min(TUBE_H, z * 1.09);
      const len = z1 - z;
      b.visible = len > 0.002;
      b.scale.set(inner * 1.015 + 0.001, Math.max(len, 1e-4), inner * 1.015 + 0.001);
      b.position.y = TUBE_Y + up * (z + len / 2);
    });
  }
}
