/* ============================================================
 *  A GRANDE VIAGEM — a cena: céu e clima do módulo comum (Atmos), chão, mata, rios, veículos, partículas
 *  e as câmeras (atrás do caminhão, longe, dentro da cabine, a pé, escavadeira, guindaste).
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { gfxTime, syncWater, type Environment } from '../../../3d/gfx';
import { Atmos } from '../atmos';
import { drawMap } from '../models/cockpit';
import { setLod } from '../kit';
import { beamU, SkyRig } from '../rp/sky';
import { weather } from '../weather';
import type { World } from '../world';
import { buildClutter, buildSign } from '../../../3d/road/models';
import { buildHouse } from '../models/camp';
import { Land, waterMesh, Woods } from './land';
import type { Journey } from './sim';
import { Rigs } from './rigs';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _c = new THREE.Color();
const P = [0, 0, 0, 0];
/** névoa: a mesma visibilidade em todos os níveis (ver haul/level.ts) */
const FOG_OF = [0.0155, 0.0115, 0.0085, 0.0058];

export class JourneyView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.3, 1400);
  readonly land: Land;
  readonly woods: Woods;
  readonly rigs: Rigs;
  private sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
  private hemi = new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 2);
  readonly atmos: Atmos;
  private sky: SkyRig;
  private water: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private spot: THREE.SpotLight | null = null;
  /** 0 perto, 1 longe, 2 dentro */
  camMode = 0;
  /** giro pedido com o dedo */
  lookYaw = 0;
  lookPitch = 0;
  private yaw = 0;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private shake = 0;
  private time = 0;
  private sprayT = 0;
  private dustT = 0;
  private smokeT = 0;
  inCab = false;
  /** testes: câmera presa num ponto (posição, alvo) */
  fix: [THREE.Vector3, THREE.Vector3] | null = null;

  constructor(
    private J: Journey,
    private r: THREE.WebGLRenderer,
    readonly tier: Tier,
    private color: number,
  ) {
    setLod(tier <= 1 ? 1 : 0);
    const sc = this.scene;
    sc.add(this.hemi, this.sun, this.sun.target);
    this.atmos = new Atmos(r, sc, this.camera, this.sun, this.hemi, tier, '#7a5a3c', 0.0026 / FOG_OF[tier]);
    const fake = { atmos: this.atmos, scene: sc, sun: this.sun, hemi: this.hemi, camera: this.camera, tier } as unknown as World;
    this.sky = new SkyRig(fake, tier, []);
    this.land = new Land(J.map, J.g, tier);
    sc.add(this.land.group);
    this.woods = new Woods(J.map, J.g, sc, r, tier);
    this.water = (['creek', 'river'] as const).map((k) => {
      const m = waterMesh(J.map, this.gfx.quality, this.gfx.sky, k);
      sc.add(m);
      return m;
    });
    this.rigs = new Rigs(J, sc, tier, color);
    if (tier >= 1) {
      this.spot = new THREE.SpotLight(0xfff0d0, 0, 70, 0.55, 0.5, 1);
      sc.add(this.spot, this.spot.target);
    }
    this.camp();
    // barro que voa da roda
    for (const v of [J.semi, J.low, J.exc, ...(J.pick ? [J.pick] : [])]) v.onSpray = (x, y, z, k, dx, dz) => this.spray(x, y, z, k, dx, dz);
    J.dig.onChunk = (x, y, z, k, dump) => {
      if ((this.sprayT -= 1) > 0 && !dump) return;
      this.sprayT = 5;
      if (dump && Math.random() > 0.35) return;
      const f = J.dig.fill;
      _c.setRGB(0.5 + f.sand * 0.45, 0.3 + f.sand * 0.42 + f.grav * 0.1, 0.18 + f.sand * 0.28 + f.grav * 0.16);
      this.fx.burst('debris', { x, y, z }, { count: dump ? 5 : 3, color: _c, speed: dump ? 0.25 : 0.5, size: 0.8 + k, radius: 0.3 });
      if (dump && f.wet < 0.4) this.fx.burst('dust', { x, y, z }, { count: 1, color: _c, speed: 0.3, size: 0.6 });
    };
    this.rigs.sync(0, false);
    this.snap();
    this.land.update(this.camera.position, Infinity, 0);
  }
  private get gfx(): Environment {
    return this.atmos.env;
  }
  private get fx(): Environment['particles'] {
    return this.atmos.env.particles;
  }
  /** pátio de saída e placas dos perigos */
  private camp(): void {
    const J = this.J;
    const put = (o: THREE.Object3D, s: number, lat: number, turn: number) => {
      const p = J.map.road.at(s, P);
      const x = p[0] + Math.cos(p[3]) * lat;
      const z = p[2] - Math.sin(p[3]) * lat;
      o.position.set(x, J.g.heightAt(x, z) - 0.03, z);
      o.rotation.y = p[3] + turn;
      this.scene.add(o);
    };
    put(buildHouse(0xe8b04a), 26, 17, -Math.PI / 2);
    put(buildHouse(0x5fa8c8), 44, 18, -Math.PI / 2 + 0.1);
    put(buildHouse(0xd9774f), 22, -17, Math.PI / 2);
    put(buildClutter(), 38, -13, 0.6);
    void buildSign;
  }

  /* ------------------------------ partículas ------------------------------ */
  private spray(x: number, y: number, z: number, k: number, dx: number, dz: number): void {
    if (this.sprayT > 0 || Math.hypot(x - this.camera.position.x, z - this.camera.position.z) > 60) return;
    this.sprayT = [5, 4, 3, 2][this.tier];
    const l = Math.hypot(dx, dz) || 1;
    this.fx.burst('debris', { x, y: y + 0.12, z }, { count: 3 + Math.round(k * 4), color: 0x6b4426, dir: { x: (dx / l) * 0.75, y: 0.66, z: (dz / l) * 0.75 }, dirK: 0.75, speed: 0.6 + k * 0.8, size: 0.9, radius: 0.18 });
    if (this.J.g.waterAt(x, z) > 0.01) this.fx.burst('splash', { x, y: y + 0.1, z }, { count: 3, color: 0x9a7a58, speed: 0.6, size: 0.8 });
  }
  private dust(dt: number): void {
    this.dustT -= dt;
    this.smokeT -= dt;
    const S = this.J.semi;
    const v = Math.abs(S.speed);
    if (this.dustT <= 0 && v > 3.2 && !weather.rain) {
      this.dustT = [0.34, 0.24, 0.16, 0.11][this.tier] * (8 / Math.max(4, v));
      const b = this.J.low;
      b.toWorld({ x: Math.random() < 0.5 ? 1 : -1, y: -0.8, z: -3.4 }, _v);
      this.J.g.soilAt(_v.x, _v.z, SL);
      if (SL.wet < 0.45) this.fx.burst('dust', _v, { count: 1, color: 0xb88a5e, speed: 0.5, size: 1.1 + v * 0.06, life: 0.9, vel: { x: S.vel.x * 0.25, y: 0.3, z: S.vel.z * 0.25 } });
    }
    const gas = S.input.gas;
    if (this.smokeT <= 0 && (gas > 0.5 || this.J.stuck) && !this.inCab) {
      this.smokeT = v < 1.5 ? 0.09 : 0.2;
      S.toWorld({ x: 1.02, y: 2.35, z: 0.75 }, _v);
      this.fx.burst('smoke', _v, { count: 1, color: v < 1.5 && gas > 0.7 ? 0x3a3632 : 0x8c8884, speed: 0.7, size: 0.32, life: 0.4, vel: { x: S.vel.x * 0.6, y: 1.5, z: S.vel.z * 0.6 } });
    }
  }
  /** acontecimento da simulação → pancada visual */
  event(e: string, x: number, y: number, z: number, k: number): void {
    const p = { x, y, z };
    if (e === 'saw' || e === 'hit') {
      _w.set(x - this.J.semi.pos.x, 0, z - this.J.semi.pos.z);
      if (_w.lengthSq() > 0.1) this.woods.push.copy(_w.normalize());
      this.fx.burst('leaves', { x, y: y + 2, z }, { count: 10, speed: 0.8, radius: 1.2 });
      this.shake = Math.max(this.shake, 0.3 * k);
    } else if (e === 'crack' || e === 'break') {
      this.fx.burst('debris', p, { count: e === 'break' ? 14 : 5, color: 0x9a744c, speed: 0.8, size: 0.7 });
      if (e === 'break') this.fx.burst('splash', { x, y: 9.3, z }, { count: 12, speed: 1.1 });
      this.shake = Math.max(this.shake, e === 'break' ? 0.5 : 0.2);
    } else if (e === 'winchFail') {
      this.fx.burst('debris', p, { count: 10, color: 0x7a5232, speed: 1 });
      this.shake = 0.35;
    } else if (e === 'chain' || e === 'unchain' || e === 'mend') this.fx.burst('dust', p, { count: 4, color: 0xb88a5e, speed: 0.6 });
    else if (e === 'mudOk') this.fx.burst('dust', p, { count: 6, color: 0xc9a070, speed: 0.6 });
  }

  /* ------------------------------ câmera ------------------------------ */
  snap(): void {
    this.yaw = this.J.semi.yaw();
    this.cam(1, true);
  }
  private lastSeat = '';
  private cam(dt: number, snap = false): void {
    const J = this.J;
    const cam = this.camera;
    if (this.fix) {
      cam.position.copy(this.fix[0]);
      cam.lookAt(this.fix[1]);
      this.pos.copy(cam.position);
      this.inCab = false;
      return;
    }
    const seat = J.craneOn ? 'crane' : J.down || J.uncleT > 0 ? 'down' : J.seat;
    if (seat !== this.lastSeat) {
      this.lastSeat = seat;
      this.lookYaw = this.lookPitch = 0;
    }
    this.inCab = this.camMode === 2 && (seat === 'semi' || seat === 'exc' || seat === 'pick');
    if (this.inCab) {
      const cp = seat === 'semi' ? this.rigs.semi.cockpit : seat === 'exc' ? this.rigs.exc.cockpit : this.rigs.pick!.cockpit;
      cp.camera(cam, this.lookYaw, this.lookPitch);
      this.pos.copy(cam.position);
      this.look.copy(J.semi.pos);
      return;
    }
    // alvo, rumo, distância e altura por situação
    const far = this.camMode === 1;
    let want: number;
    let dist: number;
    let hgt: number;
    let k = 2.2;
    const T = _w;
    if (seat === 'semi') {
      const S = J.semi;
      const a = S.yaw();
      const b = J.low.yaw();
      want = a + wrap(b - a) * 0.5;
      const pull = J.winch.on;
      T.set(S.pos.x + Math.sin(a) * (pull ? 5 : 1.5), S.pos.y + 1.5, S.pos.z + Math.cos(a) * (pull ? 5 : 1.5));
      dist = far ? 27 : 15.5;
      hgt = far ? 12 : 5.6;
      // de ré ou guinchando: de lado, para ver o cabo e as rodas
      if (pull) want += 0.75;
      if (S.speed < -0.6) want = b;
    } else if (seat === 'exc') {
      const e = J.exc;
      const D = J.dig;
      const auto = !!J.job;
      want = e.yaw() + D.swing * (auto ? 0.35 : 0.75) + (auto ? 0.9 : 0);
      if (J.job === 'climb' || J.job === 'back' || J.job === 'unload') want = J.low.yaw() + Math.PI + 0.75;
      T.set(e.pos.x, e.pos.y + 1.2, e.pos.z);
      if (J.spot >= 0 && auto && J.job === 'dig') {
        const q = J.spots[J.spot];
        T.x += (q.x - T.x) * 0.45;
        T.z += (q.z - T.z) * 0.45;
      }
      dist = far ? 18 : 11.5;
      hgt = far ? 10 : 5.4;
      k = 1.3;
    } else if (seat === 'pick') {
      const v = J.pick!;
      want = v.yaw();
      T.set(v.pos.x, v.pos.y + 0.8, v.pos.z);
      dist = far ? 14 : 8.5;
      hgt = far ? 6 : 3.2;
    } else if (seat === 'foot') {
      const f = J.foot;
      want = f.to ? f.yaw : this.yaw;
      T.set(f.x, f.y + 1.4, f.z);
      dist = far ? 11 : 6.6;
      hgt = far ? 5 : 2.6;
      k = 1.6;
    } else if (seat === 'crane') {
      const C = J.crane;
      const w = J.down?.v.pos ?? C.pos;
      T.set((C.pos.x + w.x) / 2, (C.pos.y + w.y) / 2 + 3, (C.pos.z + w.z) / 2);
      want = Math.atan2(w.x - C.pos.x, w.z - C.pos.z) + 1.35;
      dist = far ? 34 : 24;
      hgt = far ? 14 : 7.5;
      k = 0.9;
    } else {
      const v = J.down?.v ?? J.semi;
      want = J.semi.yaw() + 0.9;
      T.set(v.pos.x, v.pos.y + 1, v.pos.z);
      dist = 17;
      hgt = 7.5;
      k = 1.2;
    }
    this.yaw += snap ? wrap(want - this.yaw) : wrap(want - this.yaw) * Math.min(1, dt * k);
    const portrait = cam.aspect < 1 ? 1.22 : 1;
    const a = this.yaw + this.lookYaw;
    dist *= portrait;
    const up = clamp(hgt - this.lookPitch * dist, 0.8, dist * 0.95);
    _v.set(T.x - Math.sin(a) * dist, T.y + up, T.z - Math.cos(a) * dist);
    // morro ou barranco entre a câmera e o alvo: sobe até ver
    const g = J.g;
    let lift = 0;
    for (let i = 1; i <= 5; i++) {
      const t = i / 5;
      const x = T.x + (_v.x - T.x) * t;
      const z = T.z + (_v.z - T.z) * t;
      const y = T.y + (_v.y - T.y) * t;
      const need = g.heightAt(clamp(x, 1, J.map.w - 1), clamp(z, 1, J.map.d - 1)) + 0.5 + t * 0.9 - y;
      if (need > 0) lift = Math.max(lift, need / Math.max(0.25, t));
    }
    _v.y += Math.min(lift, 14);
    // tronco colado na câmera: chega mais perto do alvo
    let pull = 1;
    J.map.each(_v.x, _v.z, 4, (p) => {
      if (p.kind === 'tree' && Math.hypot(p.x - _v.x, p.z - _v.z) < 2.2 + p.h * 0.06) pull = 0.72;
    });
    if (pull < 1) _v.lerp(T, 1 - pull);
    const q = snap ? 1 : Math.min(1, dt * 4.5);
    this.pos.lerp(_v, q);
    this.look.lerp(T, snap ? 1 : Math.min(1, dt * 9));
    cam.position.copy(this.pos);
    if (this.shake > 0.005) {
      const t = this.time * 38;
      cam.position.x += Math.sin(t) * this.shake * 0.16;
      cam.position.y += Math.sin(t * 1.3 + 1) * this.shake * 0.16;
    }
    cam.lookAt(this.look);
  }

  /* ------------------------------ quadro ------------------------------ */
  private cabOn: unknown = null;
  private shift = 0;
  private lastGear = 1;
  private pts: [number, number, number][] = Array.from({ length: 16 }, () => [0, 0, 0]);
  /** nome da próxima parada (telinha da cabine) */
  label = '';
  private drawScreen = (x: CanvasRenderingContext2D, w: number, h: number): void => {
    const J = this.J;
    const S = J.semi;
    const a = S.yaw();
    const c = Math.cos(a);
    const s = Math.sin(a);
    this.pts.forEach((p, i) => {
      const o = J.map.road.at(J.s - 30 + i * 13, P);
      const dx = o[0] - S.pos.x;
      const dz = o[2] - S.pos.z;
      p[0] = (dx * c - dz * s) * 2;
      p[2] = (dx * s + dz * c) * 2;
    });
    drawMap(x, w, h, this.pts, this.label, `${Math.max(0, (J.endS - J.s) / 1000).toFixed(1)} km`);
  };
  private cabins(dt: number): void {
    const J = this.J;
    const cur = !this.inCab ? null : J.seat === 'semi' ? this.rigs.semi.cockpit : J.seat === 'exc' ? this.rigs.exc.cockpit : (this.rigs.pick?.cockpit ?? null);
    if (cur !== this.cabOn) {
      (this.cabOn as typeof cur)?.show(false);
      cur?.show(true, this.color);
      this.cabOn = cur;
    }
    const S = J.semi;
    if (S.gear !== this.lastGear) {
      this.lastGear = S.gear;
      this.shift = 0.7;
    }
    this.shift = Math.max(0, this.shift - dt);
    const g = S.gear;
    this.rigs.semi.cockpit.tick(dt, {
      steer: S.input.steer,
      gauges: { kmh: Math.abs(S.speed) * 3.6, max: 120, rpm: S.rpm, gear: g < 0 ? 'R' : g === 0 ? 'N' : String(g), fuel: null, temp: 0.5, load: J.loaded ? 0.8 : 0.2, bad: J.stuck },
      lever: this.shift > 0.12 ? 1 : 0,
      lz: g % 2 ? 0.7 : -0.7,
      lx: ((g >> 1) % 3) - 1,
      map: cur === this.rigs.semi.cockpit ? this.drawScreen : undefined,
    });
    if (J.seat === 'exc') {
      const c = J.ctl;
      const au = !!J.job;
      const w = au ? J.dig.hyd : 1;
      this.rigs.exc.cockpit.tick(dt, {
        steer: 0,
        gauges: { kmh: Math.abs(J.exc.speed) * 3.6, max: 12, rpm: 0.4 + J.dig.hyd * 0.5, gear: 'D', fuel: null, temp: 0.5, load: Math.min(1, J.dig.vol / J.dig.cap), bad: false },
        sl: au ? [Math.sin(this.time * 1.1) * w, Math.cos(this.time * 0.8) * w] : [c.mx, c.my],
        sr: au ? [Math.cos(this.time * 1.4) * w, Math.sin(this.time * 0.9) * w] : [c.rx, c.ry],
      });
    } else if (J.seat === 'pick' && J.pick)
      this.rigs.pick!.cockpit.tick(dt, { steer: J.pick.input.steer, gauges: { kmh: Math.abs(J.pick.speed) * 3.6, max: 120, rpm: J.pick.rpm, gear: String(J.pick.gear), fuel: null, temp: 0.5, load: 0, bad: false } });
  }
  frame(dt: number, paused: boolean): void {
    this.time += dt;
    this.sprayT = Math.max(0, this.sprayT - dt * 60);
    this.shake *= Math.exp(-dt * 5);
    this.rigs.sync(paused ? 0 : dt, this.inCab);
    this.cam(dt);
    this.cabins(dt);
    if (!paused) this.dust(dt);
    this.land.update(this.camera.position, [2.5, 3, 4, 5][this.tier], this.time);
    this.sky.apply(dt, this.camera, [], null, null, weather.rain);
    this.sun.target.position.set(this.camera.position.x, this.J.semi.pos.y, this.camera.position.z);
    // farol e brilho do chão
    const dark = this.sky.dark;
    const S = this.J.semi;
    const a = S.yaw();
    beamU.uK.value = dark * (this.tier >= 2 ? 0.5 : 1);
    this.rigs.beams.visible = dark > 0.05 && !this.inCab;
    const u = this.land.mat.u;
    const L = this.gfx.sky.light;
    u.uSkyC.value.copy(L.horizon);
    u.uZen.value.copy(L.zenith);
    u.uSunD.value.copy(L.dir);
    u.uSunC.value.copy(L.sunColor).multiplyScalar(Math.min(1, L.sunIntensity * 0.4) * L.sunVis);
    u.uRain.value += (Math.min(1, weather.rain * 1.4) - u.uRain.value) * Math.min(1, dt * (weather.rain > 0.1 ? 0.5 : 0.06));
    u.uT.value = this.time;
    u.uHeadD.value.set(Math.sin(a), 0, Math.cos(a));
    u.uHead.value.set(S.pos.x + u.uHeadD.value.x * 3.6, S.pos.y, S.pos.z + u.uHeadD.value.z * 3.6, this.spot ? 0.35 * dark : 0.95 * dark);
    if (this.spot) {
      this.spot.intensity = dark > 0.05 ? 90 * dark : 0;
      this.spot.position.copy(u.uHead.value as unknown as THREE.Vector3).setY(S.pos.y + 0.6);
      this.spot.target.position.set(S.pos.x + Math.sin(a) * 28, S.pos.y - 2, S.pos.z + Math.cos(a) * 28);
    }
  }
  private drawn = 0;
  render(W: number, H: number): void {
    const cam = this.camera;
    cam.aspect = W / H;
    cam.fov = W / H < 1.2 ? 68 : this.inCab ? 66 : 56;
    cam.near = this.inCab ? 0.1 : 0.4;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const now = performance.now();
    const dt = Math.min(0.066, (now - this.drawn) / 1000);
    this.drawn = now;
    this.woods.update(cam, dt, this.J.foot.x, this.J.foot.z);
    for (const m of this.water) syncWater(m.material, this.gfx.sky, gfxTime.value);
    if (this.inCab && this.J.seat === 'semi') this.rigs.semi.cockpit.mirrorPass(this.r, this.scene, this.tier);
    this.atmos.eye(this.inCab ? 'cabine' : this.J.seat === 'foot' ? 'pe' : 'fora');
    this.atmos.render(dt);
  }
  dispose(): void {
    (this.cabOn as { show(on: boolean): void } | null)?.show(false);
    this.woods.dispose();
    this.land.dispose();
    this.rigs.dispose();
    for (const m of this.water) m.material.dispose();
    this.atmos.dispose();
    this.sky.dispose();
    this.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}
const SL = { wet: 0, firm: 0, soft: 0, sand: 0, grav: 0, veg: 0 };
