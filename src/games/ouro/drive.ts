/* ============================================================
 *  OURO TRUCK — a cena de dirigir: caminhão nas molas, carreta, estrada em pedaços só para a frente,
 *  trânsito, céu, chuva no vidro e câmera. Não sabe de menu nem de dinheiro: recebe comandos e conta o que houve.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { BlobShadows } from '../../3d/nature';

import { Places } from '../../3d/road/places';
import { retroU } from '../../3d/road/retro';
import { HALF, type Road } from '../../3d/road/road';
import { TAIL, TailStop } from '../../3d/road/tailstop';
import { LANE_W, Traffic, type Body } from '../../3d/road/traffic';
import { RoadWorld } from '../../3d/road/world';
import { buildHauler, type Hauler } from '../../3d/vehicle/custom/hauler';
import type { TruckLook } from '../../3d/vehicle/custom/look';
import { Driveline } from '../../3d/vehicle/driveline';
import { Feel } from '../../3d/vehicle/feel';
import { LANE, Rig, type RigInput } from '../../3d/vehicle/rig';
import { Atmos } from '../garimpo/atmos';
import { drawMap } from '../garimpo/models/cockpit';
import { buildGrain, type TrailerParts } from '../garimpo/models/trailers';
import { beam, beamU, glowTex } from '../garimpo/rp/sky';
import { setLod } from '../garimpo/kit';
import { motor } from '../garimpo/sound';
import { CARGO, TOWNS, type Job } from './freight';
import { limitAt, route, START } from './route';

const FOG_OF = [0.0155, 0.0115, 0.0085, 0.0058];
const LEN = 10.5;
const O = [0, 0, 0, 0, 0];
const PR = { s: 0, lat: 0 };
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type View = 'cabine' | 'fora' | 'longe' | 'patio' | 'carga';
export class Drive {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 1500);
  readonly truck: Hauler;
  readonly ctl: RigInput = { steer: 0, gas: 0, brake: 0, simple: true, cruise: 0 };
  view: View = 'patio';
  /** vista parada em que a câmera já está (pátio, carga) */
  private still: View | '' = '';
  hour = 8;
  rain = 0;
  sky: Job['sky'] = 'clear';
  /** farol: apagado, aceso (sozinho à noite se `auto`) */
  lamp = false;
  auto = true;
  /** arrasto do jogador: para onde olha */
  look = { yaw: 0, pitch: 0, t: 9 };
  road!: Road;
  rig!: Rig;
  engine!: Driveline;
  feel!: Feel;
  traffic!: Traffic;
  land!: RoadWorld;
  tail!: TailStop;
  private front!: TailStop;
  private places!: Places;
  private cart: TrailerParts;
  private cartBody: THREE.Group;
  private group = new THREE.Group();
  private sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
  private hemi = new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 2);
  private atmos: Atmos;
  private shade: BlobShadows;
  private beams = new THREE.Group();
  private spot: THREE.SpotLight | null = null;
  private bodies: Body[] = [0, 1].map(() => ({ s: 0, lat: 0, v: 0, fore: 0, aft: 0 }));
  private camPos = new THREE.Vector3();
  private camYaw = 0;
  private time = 0;
  private fp = false;
  private hitT = 0;
  private jam = 0;
  private gear = 1;
  private shift = 0;
  private goal = '';
  /** 0..1 na caçamba */
  load = 0;
  loadTo = 0;
  onHit: ((k: number) => void) | null = null;

  constructor(
    readonly renderer: THREE.WebGLRenderer,
    look: TruckLook,
    readonly tier: Tier,
  ) {
    setLod(tier <= 1 ? 1 : 0);
    const { scene } = this;
    scene.add(this.hemi, this.sun, this.sun.target);
    this.atmos = new Atmos(renderer, scene, this.camera, this.sun, this.hemi, tier, '#6a7048', 0.0021 / FOG_OF[tier]);
    this.truck = buildHauler(look);
    this.cart = buildGrain(LEN, true, 3);
    // tudo menos as rodas vai em cima das molas
    this.cartBody = new THREE.Group();
    const wheels = new Set(this.cart.wheels);
    for (const c of [...this.cart.root.children]) if (!wheels.has(c)) this.cartBody.add(c);
    this.cart.root.add(this.cartBody);
    this.cart.legs.position.y = 0.42;
    scene.add(this.truck.root, this.cart.root);
    this.shade = new BlobShadows(scene, 26, 0.8);
    for (const s of [1, -1]) {
      const b = beam(11, 2.4);
      b.position.set(s * 0.95, 1, 5.95);
      this.beams.add(b);
    }
    this.truck.root.add(this.beams);
    if (tier >= 1) {
      this.spot = new THREE.SpotLight(0xfff0d0, 0, 70, 0.55, 0.5, 1);
      scene.add(this.spot, this.spot.target);
    }
  }

  /** troca de rota (com a tela fechada): estrada nova, conjunto no pátio de saída */
  async open(job: Job, at: number | null, tick: (k: number) => Promise<void>): Promise<void> {
    this.close();
    this.tons = CARGO[job.cargo].t;
    const road = (this.road = route(job.seed, job.km));
    this.goal = TOWNS[job.to];
    this.group = new THREE.Group();
    this.scene.add(this.group);
    const places = (this.places = new Places(road, { from: TOWNS[job.from], to: this.goal, glow: glowTex() }));
    await places.stock((k) => tick(k * 0.55));
    this.land = new RoadWorld(road, this.scene, this.renderer, this.atmos.env, this.tier, (a, b, g) => places.steps(a, b, g));
    this.land.tail = TAIL + 480;
    const rig = (this.rig = new Rig(road, 1, LEN));
    rig.engine = this.engine = new Driveline();
    rig.coupled = true;
    rig.placeAt(at ?? START, LANE);
    rig.onHit = (k) => this.onHit?.(k);
    this.feel = new Feel(rig, road, { front: 4.3, rear: [0.65, -0.65], bogie: [1.3, 0, -1.3] });
    this.traffic = new Traffic(road, this.group, [6, 8, 10, 12][this.tier], (s) => limitAt(road, s) / 3.6, rig.s, [430, 500, 640, 720][this.tier]);
    this.tail = new TailStop(road, this.group, Math.max(-100, rig.s - TAIL));
    this.front = new TailStop(road, this.group, road.L + 92);
    this.hour = job.hour;
    this.sky = job.sky;
    this.rain = 0;
    const c = new THREE.Color(CARGO[job.cargo].color);
    this.cart.load.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
      if (!m) return;
      if (!o.userData.own) {
        o.userData.own = true;
        (o as THREE.Mesh).material = m.clone();
      }
      ((o as THREE.Mesh).material as THREE.MeshLambertMaterial).color.copy(c).multiplyScalar(1.6);
    });
    this.setLoad(at === null ? 0 : 1);
    this.loadTo = this.load;
    await tick(0.6);
    this.land.stream(rig.s, rig.tr.x, rig.tr.z, true, 1);
    await tick(0.85);
    this.step(1 / 60);
    this.pose(1, true);
    // sombreadores prontos antes de abrir a cortina
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      /* compila no primeiro quadro */
    }
    await tick(1);
  }
  private setLoad(f: number): void {
    this.load = f;
    this.cart.setLoad(f);
  }
  close(): void {
    if (!this.land) return;
    this.land.dispose();
    this.scene.remove(this.group);
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    void this.places;
  }
  get kmh(): number {
    return Math.abs(this.rig.v) * 3.6;
  }
  get limit(): number {
    return limitAt(this.road, this.rig.s);
  }
  get dark(): number {
    return Math.max(this.atmos.env.sky.light.night, this.rain * 0.35);
  }

  /** um quadro de simulação */
  step(dt: number): void {
    const { rig, ctl } = this;
    this.time += dt;
    this.hour = (this.hour + dt / 260) % 24;
    const k = rig.s / this.road.L;
    const want = this.sky === 'rain' ? (k > 0.1 && k < 0.8 ? 0.8 : 0.25) : 0;
    this.rain += (want - this.rain) * Math.min(1, dt * 0.08);
    this.atmos.drive({ hour: this.hour, rain: this.rain, storm: 0, cloud: this.sky === 'clear' ? 0.08 : this.sky === 'cloudy' ? 0.6 : 0.85, fog: 0, heat: 0, wind: 0.25, flash: 0 });
    if (this.load !== this.loadTo) this.setLoad(this.load < this.loadTo ? Math.min(this.loadTo, this.load + dt * 0.42) : Math.max(this.loadTo, this.load - dt * 0.42));
    rig.loadT = this.tons * this.load;
    rig.gripK = 1 - this.rain * 0.28;
    this.feel.advance(dt, (h) => {
      rig.step(h, ctl);
      this.tail.hold(rig, h);
      // depois do pátio de chegada a rua acaba: para macio
      const room = this.road.L + 80 - rig.s;
      if (rig.v > 0 && room < 40) rig.v = Math.min(rig.v, Math.max(0, room * 0.35));
      this.cars(h);
    });
    this.tail.update(rig.s, dt);
    if (rig.s > this.road.L - 520) this.front.update(rig.s, dt);
    this.land.stream(rig.s, rig.tr.x, rig.tr.z, false, 1);
    const sp = Math.abs(rig.v);
    motor.set(dt, 'truck', Math.max(0, (this.engine.rpm - 550) / 1700), ctl.gas, ctl.gas * (0.45 + Math.min(0.5, rig.massT / 90)), sp);
  }
  tons = 22;

  /** trânsito e batida: macia, sempre com limite de tranco */
  private cars(h: number): void {
    const { rig } = this;
    const b = this.bodies;
    b[0].s = rig.s;
    b[0].lat = rig.lat;
    b[0].v = rig.v;
    b[0].fore = 6.1;
    b[0].aft = 1.2;
    const u = rig.tl[0];
    this.road.project(u.x, u.z, rig.s - LEN, PR);
    b[1].s = PR.s;
    b[1].lat = PR.lat;
    b[1].v = rig.v;
    b[1].fore = LEN;
    b[1].aft = 2.2;
    this.traffic.step(h, b);
    this.hitT -= h;
    let stuck = false;
    for (const c of this.traffic.cars) {
      const lat = -c.way * LANE_W;
      for (const q of b) {
        const d = c.s - q.s;
        const inF = q.fore + c.len / 2 - d;
        const inB = d + q.aft + c.len / 2;
        if (inF <= 0 || inB <= 0 || Math.abs(lat - q.lat) > 2.25) continue;
        const cv = c.v * c.way;
        const dv = Math.abs(rig.v - cv);
        if (q === b[0] && inF < inB) {
          // de frente ou na traseira de alguém: o caminhão perde velocidade, o carro é empurrado um pouco
          if (rig.v > cv) rig.v = Math.max(cv, rig.v - Math.min(dv, 0.9 + dv * 0.7));
          c.v = Math.max(0, c.way > 0 ? c.v + Math.min(3, dv * 0.3) : 0);
          c.s += Math.min(0.03, inF);
          stuck = stuck || c.way < 0;
        } else c.v = Math.max(0, c.v - 12 * h);
        if (this.hitT <= 0 && dv > 1.5) {
          this.hitT = 1.2;
          rig.dmg = Math.min(100, rig.dmg + Math.min(18, dv * 0.9));
          this.onHit?.(Math.min(1, dv / 12));
        }
      }
    }
    // carro parado de cara com o caminhão: depois de um tempo ele dá a volta (sai de cena)
    this.jam = stuck ? this.jam + h : 0;
    if (this.jam > 3) {
      this.jam = 0;
      this.traffic.clear(rig.s - 2, rig.s + 14);
    }
  }

  /** desenho: caminhão, câmera, luzes, painel */
  pose(dt: number, snap = false): void {
    const { rig, feel, truck } = this;
    feel.apply(truck, [{ root: this.cart.root, body: this.cartBody, wheels: this.cart.wheels }]);
    this.traffic.draw(feel.k, rig.s - 260, rig.s + this.land.ahead + 60);
    this.cam(dt, snap);
    this.shades();
    const L = this.atmos.env.sky.light;
    const dark = this.dark;
    const on = this.lamp || (this.auto && dark > 0.12);
    const f = on ? Math.max(0.15, dark) : 0;
    const inCab = this.view === 'cabine';
    beamU.uK.value = f * (this.tier >= 2 ? 0.5 : 1);
    this.beams.visible = f > 0.05 && !inCab;
    const yaw = feel.at(-1, 3);
    const sx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    const x = feel.at(-1, 0);
    const y = feel.at(-1, 1);
    const z = feel.at(-1, 2);
    const u = this.land.mat.u;
    u.uHeadD.value.set(sx, 0, cz);
    u.uHead.value.set(x + sx * 5.9, y + 1, z + cz * 5.9, (this.spot ? 0.35 : 0.95) * f);
    retroU.uRDir.value.set(sx, 0, cz);
    retroU.uRHead.value.set(x + sx * 5.9, y + 1, z + cz * 5.9, f);
    this.places.halo.opacity = Math.max(0, Math.min(1, (dark - 0.15) * 1.6)) * 0.85;
    if (this.spot) {
      this.spot.intensity = 90 * f;
      this.spot.position.set(x + sx * 6.3, y + 1.6, z + cz * 6.3);
      this.spot.target.position.set(x + sx * 30, y - 1, z + cz * 30);
    }
    this.sun.target.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.cabin(dt, inCab, on);
    truck.glass.update(dt, inCab ? this.rain : 0, rig.v, { zenith: L.zenith, horizon: L.fogColor, sunColor: L.sunColor, dir: L.dir });
  }
  private cabin(dt: number, inCab: boolean, on: boolean): void {
    const { rig, truck, engine } = this;
    if (inCab !== this.fp) {
      this.fp = inCab;
      truck.cockpit.show(inCab, 0xffa53a);
    }
    const g = rig.gear < 0 ? -1 : engine.gear;
    if (g !== this.gear) {
      this.gear = g;
      this.shift = 0.7;
    }
    this.shift = Math.max(0, this.shift - dt);
    const name = g < 0 ? 'R' : String(Math.max(1, g));
    const kmh = this.kmh;
    truck.cockpit.tick(dt, { steer: this.feel.steer.v, gauges: { kmh, max: 120, rpm: rig.rpm, gear: name, fuel: 1, temp: 0.5, load: this.load, bad: rig.dmg > 40 }, lever: this.shift > 0.12 ? 1 : 0, lz: g % 2 ? 0.7 : -0.7, lx: ((g >> 1) % 3) - 1 });
    if (!inCab) return;
    truck.cluster.update(dt, { kmh, rpm: Math.min(1, engine.rpm / 2600), gear: name, fuel: 1, temp: 0.5, tell: [false, false, on, false, rig.dmg > 40, truck.glass.fog > 0.3, truck.glass.wipe > 0, this.ctl.cruise > 0], km: rig.s / 1000, goal: this.goal }, this.dark);
    truck.nav.draw(dt, this.map);
  }
  private pts: [number, number, number][] = Array.from({ length: 16 }, () => [0, 0, 0]);
  private map = (x: CanvasRenderingContext2D, w: number, h: number): void => {
    const t = this.rig.tr;
    const c = Math.cos(t.yaw);
    const s = Math.sin(t.yaw);
    this.pts.forEach((p, i) => {
      this.road.sample(Math.min(this.road.L + 60, this.rig.s - 60 + i * 26), O);
      const dx = O[0] - t.x;
      const dz = O[2] - t.z;
      p[0] = dx * c - dz * s;
      p[2] = dx * s + dz * c;
    });
    drawMap(x, w, h, this.pts, this.goal, `${Math.max(0, (this.road.L - this.rig.s) / 1000).toFixed(1)} km`);
  };
  private shades(): void {
    const im = this.shade.mesh;
    let n = 0;
    const put = (x: number, y: number, z: number, yaw: number, pitch: number, w: number, l: number, fwd: number) => {
      if (n >= im.instanceMatrix.count) return;
      _q.setFromEuler(_e.set(pitch, yaw, 0, 'YXZ'));
      _v.set(0, 0.1, fwd).applyQuaternion(_q);
      im.setMatrixAt(n++, _m.compose(_v.set(x + _v.x, y + _v.y, z + _v.z), _q, _v2.set(w, 1, l)));
    };
    const f = this.feel;
    for (const [w, l] of [[4.4, 9.6], [3.4, 8]]) put(f.at(-1, 0), f.at(-1, 1), f.at(-1, 2), f.at(-1, 3), f.at(-1, 4), w, l, 1.9);
    for (const [w, l] of [[4.2, LEN + 6], [3.2, LEN + 4]]) put(f.at(0, 0), f.at(0, 1), f.at(0, 2), f.at(0, 3), f.at(0, 4), w, l, LEN * 0.42);
    for (const c of this.traffic.cars) {
      const p = c.car.root;
      if (p.visible) put(p.position.x, p.position.y, p.position.z, p.rotation.y, p.rotation.x, 3, c.len + 1.8, 0);
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  }

  private cam(dt: number, snap: boolean): void {
    const { rig, camera: cam, feel, look } = this;
    look.t += dt;
    if (look.t > 1.6 && this.view !== 'patio') {
      const q = Math.exp(-dt * 3);
      look.yaw *= q;
      look.pitch *= q;
    }
    const x = feel.at(-1, 0);
    const y = feel.at(-1, 1);
    const z = feel.at(-1, 2);
    const yaw = feel.at(-1, 3);
    if (this.view === 'cabine') {
      // cabeça com mola própria: sente o arranque, a freada e o buraco
      this.truck.root.updateWorldMatrix(true, true);
      this.truck.cockpit.camera(cam, look.yaw, look.pitch);
      _v.set(-feel.extra(5) * 0.6, feel.extra(3) * 0.5, feel.extra(4) * 0.5).applyQuaternion(cam.quaternion);
      cam.position.add(_v);
      cam.quaternion.multiply(_q.setFromEuler(_e.set(-feel.extra(4) * 0.5, 0, feel.extra(5) * 0.4)));
      this.camPos.copy(cam.position);
      this.camYaw = yaw;
      return;
    }
    if (this.view !== 'patio' && this.view !== 'carga') this.still = '';
    if (this.view === 'patio' || this.view === 'carga') {
      const load = this.view === 'carga';
      const a = yaw + (load ? 2.35 : -0.62 + Math.sin(this.time * 0.12) * 0.22) + look.yaw;
      const d = load ? 15 : 11.5;
      const cx = load ? feel.at(0, 0) + Math.sin(yaw) * 5 : x + Math.sin(yaw) * 2.2;
      const cz = load ? feel.at(0, 2) + Math.cos(yaw) * 5 : z + Math.cos(yaw) * 2.2;
      _v.set(cx + Math.sin(a) * d, y + (load ? 7.5 : 3.1) + look.pitch * 6, cz + Math.cos(a) * d);
      // ao entrar na vista, corta direto: deslizar passava por dentro da carreta
      this.camPos.lerp(_v, snap || this.still !== this.view ? 1 : Math.min(1, dt * 2.4));
      this.still = this.view;
      cam.position.copy(this.camPos);
      cam.lookAt(cx, y + 1.9, cz);
      this.camYaw = yaw;
      return;
    }
    const far = this.view === 'longe';
    let want = yaw + wrap(feel.at(0, 3) - yaw) * 0.5;
    if (rig.v < -0.3) want = feel.at(0, 3);
    this.camYaw += wrap(want - this.camYaw) * (snap ? 1 : Math.min(1, dt * 2.6));
    const a = this.camYaw + look.yaw;
    const d = far ? 29 : 16.5;
    const tx = x + Math.sin(yaw) * 3.4;
    const tz = z + Math.cos(yaw) * 3.4;
    const ty = y + 2.5;
    const cx = tx - Math.sin(a) * d;
    const cz = tz - Math.cos(a) * d;
    this.road.project(cx, cz, rig.s - d, PR);
    this.road.sample(PR.s, O);
    const cy = Math.max(ty + (far ? 13 : 4.6) + look.pitch * 8, this.road.ground(PR.s, PR.lat, O[1]) + 1.8);
    // presa na distância certa: só a altura e o rumo têm mola (sem tremer nem ficar para trás em velocidade)
    this.camPos.set(cx, snap ? cy : this.camPos.y + (cy - this.camPos.y) * Math.min(1, dt * 5), cz);
    cam.position.copy(this.camPos);
    cam.lookAt(tx, ty, tz);
  }
  /** caminhão para o lado, quando um painel ocupa a direita (ou embaixo, em pé) */
  setShift(on: boolean): void {
    this.shifted = on;
    if (!on) this.camera.clearViewOffset();
  }
  private shifted = false;
  render(W: number, H: number, dt: number): void {
    const cam = this.camera;
    const inCab = this.view === 'cabine';
    cam.aspect = W / H;
    cam.fov = W / H < 1.2 ? 70 : inCab ? 64 : 52;
    cam.near = inCab ? 0.1 : 0.5;
    if (this.shifted) cam.setViewOffset(W, H, W > H ? W * 0.23 : 0, W > H ? 0 : H * 0.24, W, H);
    cam.updateProjectionMatrix();
    this.land.update(cam, dt, this.rig.s, this.rain);
    if (inCab) this.truck.cockpit.mirrorPass(this.renderer, this.scene, this.tier);
    this.atmos.eye(inCab ? 'cabine' : 'fora');
    this.atmos.render(dt);
  }
  /** encosta e endireita na faixa (socorro) */
  rescue(): void {
    this.rig.placeAt(Math.max(START, Math.min(this.road.L - 30, this.rig.s)), LANE);
    this.traffic.clear(this.rig.s - 24, this.rig.s + 24);
    this.feel.snap();
    this.pose(1, true);
  }
  get lost(): boolean {
    return this.rig.jack || Math.abs(this.rig.lat) > HALF + 14;
  }
  dispose(): void {
    motor.stop();
    this.close();
    this.shade.dispose();
    this.atmos.dispose();
    this.truck.dispose();
    this.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}
