/* ============================================================
 *  COMBOIO — os caminhões dos amigos na mesma estrada: desenho, nome, luzes, contato e fantasma.
 *  Cada aparelho dirige o próprio caminhão; aqui só chegam posições na estrada (s, lado, rumo).
 *  Fantasma (atravessa): perto da base e da chegada, parado há muito tempo, em pausa ou com a rede ruim.
 *  Só volta a ser sólido quando ninguém está por cima. O contato nunca arremessa: mexe pouco e tem teto.
 * ============================================================ */
import * as THREE from 'three';
import { Lamps } from '../../3d/road/lamps';
import type { Road } from '../../3d/road/road';
import type { Body } from '../../3d/road/traffic';
import { cartSus, type TruckLook } from '../../3d/vehicle/custom/look';
import { buildPal, type Pal } from '../../3d/vehicle/custom/pal';
import { buildEscort, type Escort } from '../../3d/vehicle/cargo/escort';
import type { Rig } from '../../3d/vehicle/rig';
import { Track } from '../../net/smooth';
import { setLod } from '../garimpo/kit';
import type { Cargo } from './freight';
import { buildCart, dye, skinOf, type Cart } from './loads';
import type { Skins } from '../../3d/vehicle/skin/apply';
import { buildBody, rides, tintHeap, tripLook } from './body';
import { dressCart } from './skin/cart';

const FW = 0.35;
/** até onde vale o fantasma da saída, e a distância da chegada */
export const BASE = 420;
export const F = { lamp: 1, brake: 2, left: 4, right: 8, back: 16, cart: 32, ghost: 64, moving: 128 } as const;
/** folga lateral entre dois conjuntos */
const WIDE = 2.5;
const O = [0, 0, 0, 0, 0];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** quem está assim é fantasma para todo mundo (cada um decide de si e avisa) */
export class Shy {
  private still = 0;
  step(dt: number, s: number, v: number, L: number, paused: boolean): boolean {
    this.still = Math.abs(v) < 0.6 ? this.still + dt : 0;
    return paused || s < BASE || s > L - 300 || this.still > 8;
  }
}

export class Mate {
  readonly track = new Track(4);
  look: TruckLook | null = null;
  flags: number = F.ghost;
  /** frete em que está (só aparece quem está na mesma estrada) */
  job = 0;
  /** atravessa agora? */
  ghost = true;
  /** 0 fantasma … 1 inteiro (desenho) */
  k = 0;
  pal: Pal | null = null;
  cart: Cart | null = null;
  len = 10.5;
  cargo: Cargo = 'graos';
  private skins: Skins | null = null;
  tag: THREE.Sprite | null = null;
  spin = 0;
  /** carro de alerta atrás da carga larga do amigo (só desenho: ninguém bate nele) */
  van: Escort | null = null;
  private sus: [number, number] = [0, 0];
  private yaw = 0;
  private vs = -1;
  private vl = 0;
  private vt = 0;
  readonly parts: Body[] = [0, 1].map(() => ({ s: 0, lat: 0, v: 0, fore: 0, aft: 0 }));
  private mats: [THREE.Mesh, THREE.Material, THREE.Material][] = [];
  private seen = true;
  constructor(
    readonly id: string,
    public name: string,
  ) {}
  /** monta o caminhão do amigo com a mesma carga do frete */
  build(scene: THREE.Object3D, look: TruckLook, cargo: Cargo): void {
    this.drop();
    this.cargo = cargo;
    this.sus = cartSus(look);
    setLod(1);
    const body = rides(look, cargo);
    const pal = (this.pal = buildPal(tripLook(look, cargo)));
    if (body === 'cacamba') tintHeap(pal.root, cargo);
    this.cart = body ? buildBody(look, cargo, body, pal.root) : buildCart(cargo, 1);
    const { cart, haul } = this.cart;
    this.len = haul.len;
    cart.legs.position.y = 0.42;
    cart.setLoad(1);
    if (haul.grain) {
      dye(cart, cargo);
    }
    this.skins = body ? null : dressCart(this.cart.rake.stance, look.skin, null, 1, skinOf(haul));
    this.tag = label(this.name);
    scene.add(pal.root, cart.root, this.tag);
    this.vs = -1;
    if (haul.wide) scene.add((this.van = buildEscort('furgao')).root);
    // duas roupas para cada peça: inteira e transparente
    const twin = new Map<THREE.Material, THREE.Material>();
    for (const r of [pal.root, cart.root, ...(this.van ? [this.van.root] : [])])
      r.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        let g = twin.get(m.material);
        if (!g) {
          g = m.material.clone();
          g.onBeforeCompile = m.material.onBeforeCompile;
          g.customProgramCacheKey = m.material.customProgramCacheKey;
          g.transparent = true;
          g.opacity = 0.42;
          twin.set(m.material, g);
        }
        this.mats.push([m, m.material, g]);
      });
    this.seen = true;
    this.dress();
  }
  private dress(): void {
    const solid = !this.ghost;
    if (solid === this.seen) return;
    this.seen = solid;
    for (const [m, a, b] of this.mats) m.material = solid ? a : b;
  }
  get on(): boolean {
    return this.track.ready && !!this.pal;
  }
  show(on: boolean): void {
    if (!this.pal) return;
    this.pal.root.visible = this.cart!.cart.root.visible = this.tag!.visible = on;
    if (this.van) this.van.root.visible = on;
  }
  /** posição de desenho a partir da estrada */
  pose(road: Road, dt: number, far: number, lamps: Lamps, cam: THREE.Camera, beat: boolean): void {
    this.dress();
    this.pal!.skins.sway(dt, this.track.v);
    this.skins?.sway(dt, this.track.v);
    const { track: t, pal, tag, len: LEN } = this;
    const { cart, rear, lamp } = this.cart!;
    const [lat, rel, art, steer] = t.x;
    road.sample(t.s, O);
    const h = O[3];
    const x = O[0] + Math.cos(h) * lat;
    const z = O[2] - Math.sin(h) * lat;
    const y = road.ground(t.s, lat, O[1]);
    const yaw = h + rel;
    this.spin += (t.v / 0.52) * dt;
    const r = pal!.root;
    r.position.set(x, y, z);
    r.rotation.set(-Math.atan(road.grade(t.s)) * Math.cos(rel), yaw, 0, 'YXZ');
    for (const w of pal!.wheels) w.o.rotation.set(this.spin, w.steer ? -steer * (0.62 / (1 + Math.max(0, t.v) * 0.09)) : 0, 0, 'YXZ');
    const ty = yaw + art;
    const px = x + Math.sin(yaw) * FW;
    const pz = z + Math.cos(yaw) * FW;
    const c = cart.root;
    const hook = !!(this.flags & F.cart);
    const { rake } = this.cart!;
    rake.set(hook ? this.sus[0] : 0, hook ? this.sus[1] : 0);
    if (hook) {
      road.sample(Math.max(0, t.s - LEN), O);
      const cy = road.ground(t.s - LEN, lat, O[1]);
      c.position.set(px - Math.sin(ty) * LEN, cy, pz - Math.cos(ty) * LEN);
      c.rotation.set(-Math.asin(Math.max(-0.4, Math.min(0.4, (y - cy) / LEN))), ty, 0, 'YXZ');
      for (const w of cart.wheels) w.rotation.x = this.spin;
    }
    // mangueiras: ligam uma vez; o balanço é só de perto
    if (hook && cart.glad && (pal!.hoses?.parked || r.position.distanceToSquared(cam.position) < 3600)) {
      const ay = dt > 0 ? wrap(yaw - this.yaw) * (t.v / Math.max(dt, 1e-3)) : 0;
      pal!.hoses?.pull(rake.stance, cart.glad, dt, 0, Math.max(-4, Math.min(4, ay)), t.v);
    } else if (!hook) pal!.hoses?.park();
    this.yaw = yaw;
    if (this.van) this.trail(road, dt, lat);
    const f = this.flags;
    const cp = cam.position;
    const back = hook ? c : r;
    const bz = hook ? rear : -1.75;
    const by = hook ? lamp + rake.at(rear) : 0.9;
    for (const s of [1, -1]) {
      const on = beat && f & (s > 0 ? F.left : F.right) ? 1 : 0;
      lamps.put(back, s * 1.0, by, bz, f & F.brake ? 0.62 : 0.34, 0xff2a14, f & F.brake ? 1 : f & F.lamp ? 0.5 : 0, true, cp);
      lamps.put(back, s * 0.82, by, bz, 0.55, 0xff9a1c, on, true, cp);
      if (f & F.back) lamps.put(back, s * 0.66, by, bz, 0.4, 0xffffff, 0.9, true, cp);
      lamps.put(r, s * 1.2, 0.9, 5.62, 0.55, 0xff9a1c, on, false, cp);
      if (f & F.lamp) lamps.put(r, s * 0.95, 1, 5.95, 0.7, 0xfff2cf, 1, false, cp);
    }
    tag!.position.set(x + Math.sin(yaw) * 3.4, y + 5.2, z + Math.cos(yaw) * 3.4);
    const d = tag!.position.distanceTo(cp);
    // o nome fica do mesmo tamanho na tela, e some bem de perto e muito longe
    const g = Math.max(1, Math.min(far, d) * 0.075);
    tag!.scale.set(g * 2.4, g * 0.6, 1);
    (tag!.material as THREE.SpriteMaterial).opacity = Math.min(1, Math.max(0, (d - 6) / 8)) * (this.ghost ? 0.75 : 1);
  }
  /** o furgão vem atrás pelo mesmo caminho, com folga que cresce com a velocidade */
  private trail(road: Road, dt: number, lat: number): void {
    const { van, track: t } = this;
    const v = Math.max(0, t.v);
    const want = t.s - this.len - 11 - v * 0.9;
    // chegou agora ou voltou de uma queda: aparece no lugar; no resto só anda para a frente
    if (this.vs < 0 || Math.abs(want - this.vs) > 60) (this.vs = want), (this.vl = lat);
    const go = Math.max(0, Math.min(1, dt * 1.6) * (want - this.vs));
    this.vs += go;
    const l0 = this.vl;
    this.vl += (lat - l0) * Math.min(1, go / 12);
    road.sample(this.vs, O);
    const y = road.ground(this.vs, this.vl, O[1]);
    const r = van!.root;
    r.position.set(O[0] + Math.cos(O[3]) * this.vl, y, O[2] - Math.sin(O[3]) * this.vl);
    r.rotation.set(-Math.atan(road.grade(this.vs)), O[3] + (go > 0.001 ? Math.atan((this.vl - l0) / go) : 0), 0, 'YXZ');
    this.vt += dt;
    for (const w of van!.wheels) w.rotation.x += go / van!.r;
    van!.seta('dois');
    van!.tick(this.vt, this.flags & F.lamp ? 1 : 0);
  }
  drop(): void {
    if (!this.pal) return;
    for (const o of [this.pal.root, this.cart!.cart.root, this.tag!, ...(this.van ? [this.van.root] : [])]) o.parent?.remove(o);
    this.van = null;
    const done = new Set<THREE.Material>();
    for (const [, , b] of this.mats) if (!done.has(b)) (done.add(b), b.dispose());
    this.pal.mat.dispose();
    this.pal.skins.dispose();
    this.skins?.dispose();
    this.tag!.material.map?.dispose();
    this.tag!.material.dispose();
    this.mats.length = 0;
    this.pal = this.cart = this.tag = null;
  }
}

export class Mates {
  readonly all = new Map<string, Mate>();
  private lamps: Lamps;
  private near: Mate[] = [];
  private shy = new Shy();
  private time = 0;
  /** eu sou fantasma agora (mandado para todos) */
  ghost = true;
  paused = false;
  /** quantos toques sólidos já houve, e o maior tranco (testes) */
  hits = 0;
  kick = 0;
  constructor(scene: THREE.Object3D) {
    this.lamps = new Lamps(scene, 70);
  }
  get(id: string, name: string): Mate {
    let m = this.all.get(id);
    if (!m) this.all.set(id, (m = new Mate(id, name)));
    return m;
  }
  remove(id: string): void {
    this.all.get(id)?.drop();
    this.all.delete(id);
  }
  /** corpos sólidos dos amigos, para o trânsito respeitar */
  readonly solid: Body[] = [];
  /** começo do quadro: anda os amigos e decide quem é fantasma */
  step(dt: number, rig: Rig, me: Body[], L: number, job: number): void {
    this.time += dt;
    this.ghost = this.shy.step(dt, rig.s, rig.v, L, this.paused);
    this.near.length = this.solid.length = 0;
    const now = performance.now() / 1000;
    for (const m of this.all.values()) {
      const t = m.track;
      t.step(now, dt);
      const here = m.on && m.job === job;
      m.show(here && Math.abs(t.s - rig.s) < 900);
      if (!here) {
        m.ghost = true;
        continue;
      }
      const [lat, rel, art] = t.x;
      const [a, b] = m.parts;
      a.s = t.s;
      b.s = t.s + FW - m.len * Math.cos(rel + art);
      a.lat = lat;
      b.lat = lat - m.len * Math.sin(rel + art);
      a.v = b.v = t.v;
      a.fore = 6.1;
      a.aft = 1.2;
      b.fore = m.len;
      b.aft = 2.2;
      const free = !this.ghost && !(m.flags & F.ghost) && t.age < 1.2 && t.lag < 0.6 && !t.volta;
      if (!free) m.ghost = true;
      else if (m.ghost && !me.some((p) => m.parts.some((q) => over(p, q, 1.2)))) m.ghost = false;
      m.k += ((m.ghost ? 0 : 1) - m.k) * Math.min(1, dt * 5);
      if (!m.ghost) {
        this.near.push(m);
        this.solid.push(a, b);
      }
    }
  }
  /** contato em cada passo da física */
  touch(h: number, rig: Rig, me: Body[]): void {
    for (const m of this.near) {
      if (m.ghost) continue;
      for (const q of m.parts) q.s += q.v * h;
      if (Math.abs(m.parts[0].s - rig.s) > 40) continue;
      for (const p of me)
        for (const q of m.parts) {
          const side = WIDE - Math.abs(p.lat - q.lat);
          if (side <= 0) continue;
          const inF = p.fore + q.aft - (q.s - p.s);
          const inB = q.fore + p.aft - (p.s - q.s);
          const deep = Math.min(inF, inB);
          if (deep <= 0) continue;
          const v0 = rig.v;
          if (side < 0.7 && side < deep) {
            // lado com lado: afasta devagar e raspa um pouco
            this.slide(rig, Math.sign(p.lat - q.lat || 1) * Math.min(side, 0.9 * h));
            rig.v += Math.max(-1.5 * h, Math.min(1.5 * h, q.v - rig.v));
          } else if (deep > 3.5) {
            // entrou demais (rede ou quadro perdido): atravessa em vez de empurrar
            m.ghost = true;
          } else if (inF < inB) {
            // encostei atrás: perco velocidade até a dele, sem quicar
            const want = Math.max(0, q.v) - Math.min(0.6, inF);
            if (rig.v > want) rig.v = Math.max(want, rig.v - 28 * h);
          } else if (q.v > rig.v) rig.v = Math.min(q.v, rig.v + 3 * h);
          this.kick = Math.max(this.kick, Math.abs(rig.v - v0) / h);
          this.hits++;
          if (m.ghost) break;
        }
    }
  }
  private slide(rig: Rig, d: number): void {
    const c = Math.cos(rig.tr.yaw) * d;
    const s = Math.sin(rig.tr.yaw) * d;
    for (const u of [rig.tr, ...rig.tl]) {
      u.x += c;
      u.z -= s;
    }
  }
  pose(road: Road, dt: number, cam: THREE.PerspectiveCamera): void {
    this.lamps.begin();
    const beat = this.time % 0.76 < 0.4;
    for (const m of this.all.values()) if (m.on && m.pal!.root.visible) m.pose(road, dt, 260, this.lamps, cam, beat);
    this.lamps.end();
  }
  dispose(): void {
    for (const m of this.all.values()) m.drop();
    this.all.clear();
    this.lamps.mesh.parent?.remove(this.lamps.mesh);
    this.lamps.dispose();
  }
}
const over = (p: Body, q: Body, pad: number): boolean => Math.abs(p.lat - q.lat) < WIDE + 0.15 && q.s - p.s < p.fore + q.aft + pad && p.s - q.s < q.fore + p.aft + pad;
/** campos mandados por quem dirige: [s, v, lado, rumo na estrada, articulação, volante] */
export function sayRig(rig: Rig, road: Road): number[] {
  road.sample(rig.s, O);
  const u = rig.tl[0];
  const n = (v: number, k: number) => Math.round(v * k) / k;
  return [n(rig.s, 100), n(rig.v, 100), n(rig.lat, 100), n(wrap(rig.tr.yaw - O[3]), 1000), n(rig.coupled ? wrap(u.yaw - rig.tr.yaw) : 0, 1000), n(rig.steer, 100)];
}
function label(name: string): THREE.Sprite {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const x = cv.getContext('2d')!;
  x.font = "600 58px 'Fredoka', sans-serif";
  const w = Math.min(490, x.measureText(name).width + 52);
  x.fillStyle = 'rgba(16,17,21,.72)';
  x.beginPath();
  x.roundRect(256 - w / 2, 20, w, 88, 30);
  x.fill();
  x.fillStyle = '#ffd25a';
  x.textAlign = 'center';
  x.fillText(name, 256, 84, 460);
  const m = new THREE.CanvasTexture(cv);
  m.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: m, depthTest: false, fog: false, transparent: true, toneMapped: false }));
  s.renderOrder = 9;
  return s;
}
