/* ============================================================
 *  OURO TRUCK — GARAGEM: o caminhão do jogador na vaga do pátio (company/yard.ts). Serve de fundo
 *  para todas as telas da empresa e de vitrine da oficina (gira com o dedo, a câmera vai até a peça).
 *    const g = new Garage(renderer, truck, tier);  g.enter();  g.focus('buzina');  g.render(W, H, dt);  g.leave(cena);
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import type { View } from '../../../3d/vehicle/custom/view';
import type { Slot as KitSlot } from '../../../3d/vehicle/kit/spec';
import { cartSus } from '../../../3d/vehicle/custom/look';
import { type Cart, buildCart } from '../loads';
import { dressCart } from '../skin/cart';
import type { Skins } from '../../../3d/vehicle/skin/apply';
import { setLod } from '../../../3d/model/level';
import { beamU } from '../../garimpo/rp/sky';
import { buildYard, CZ, type Yard } from './yard';

/** até onde a câmera pode ir a partir do meio da vaga, sem entrar em árvore nem parede */
const HX = 15;
const HZ = 16;
/** 'capa' = de frente, encostado na direita, atrás do mural */
/** 'peca' = câmera em volta de uma peça de dentro da cabine */
export type Spot = KitSlot | 'dentro' | 'banco' | 'peca' | 'capa' | 'lado' | null;
const isIn = (s: Spot) => s === 'dentro' || s === 'banco' || s === 'peca';
/** por onde olhar cada peça: [rumo, altura do olhar, distância] */
const LOOK: Partial<Record<KitSlot, [number, number, number]>> = {
  roda: [1.15, 0.1, 3.6], pneu: [1.0, 0.12, 3.4], parachoque: [0.42, 0.1, 6], grade: [0.36, 0.1, 5.6], milha: [0.36, 0.04, 5], luzteto: [0.4, 0.3, 5.6], buzina: [0.55, 0.42, 5], antena: [0.6, 0.2, 6.4],
  defletor: [0.7, 0.3, 7], pala: [0.4, 0.12, 5], retrovisor: [0.62, 0.06, 4.2], escape: [1.9, 0.18, 6.6], tanque: [1.4, 0.12, 4.6], saia: [1.4, 0.12, 6], paralama: [1.75, 0.2, 5.4], clima: [0.7, 0.45, 5.6],
};

const _f = new THREE.Vector3();
const _u = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Vector4();
const _c = new THREE.Vector4();
const _pl = new THREE.Plane();
const GLASS = { zenith: new THREE.Color(0x59616b), horizon: new THREE.Color(0x8a929a), sunColor: new THREE.Color(0xffffff) };
export class Garage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.08, 170);
  private yard: Yard;
  /** pátio de noite, pela hora do aparelho */
  private night: boolean;
  /** espelho do piso: a mesma cena vista de baixo, em imagem menor (nulo no aparelho fraco) */
  private rt: THREE.WebGLRenderTarget | null = null;
  private under = new THREE.PerspectiveCamera();
  private yaw = 0.62;
  private pitch = 0.1;
  private dist = 13;
  private aim = new THREE.Vector3(0, 1.75, CZ);
  /** onde a câmera quer chegar */
  private to = { yaw: 0.62, pitch: 0.1, dist: 13, aim: new THREE.Vector3(0, 1.75, CZ) };
  private spot: Spot = null;
  private zoom = 1;
  private idle = 9;
  private time = 0;
  private n = 0;
  private fresh = true;
  on = false;
  /** chão molhado 0..1 */
  wet = 0;
  /** ferramenta na mão: recebe o dedo em −1..1 (nulo = soltou) e diz se usou o toque */
  tool: ((x: number | null, y?: number) => boolean) | null = null;
  /** área livre da tela para o caminhão: [esquerda, topo, direita, baixo] em pontos */
  readonly free = [0, 0, 0, 0];

  constructor(
    readonly r: THREE.WebGLRenderer,
    private truck: Hauler,
    readonly tier: Tier,
  ) {
    const h = new Date().getHours();
    this.night = h < 6 || h >= 18;
    this.yard = buildYard(tier, this.night);
    const { scene } = this;
    scene.background = new THREE.Color(this.night ? 0x101c30 : 0xc9dde6);
    scene.add(this.yard.root);
    const px = [0, 384, 640, 1024][tier];
    if (px) this.rt = new THREE.WebGLRenderTarget(px, px >> 1, { type: THREE.HalfFloatType, samples: tier >= 2 ? 4 : 0 });
    this.yard.floor.material.uniforms.tDiffuse.value = this.rt?.texture ?? null;
  }
  /** traz o caminhão para dentro */
  enter(): void {
    const t = this.truck;
    this.on = true;
    this.scene.add(t.root);
    for (const o of [t.root, t.body, t.cab]) {
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
    }
    for (const w of t.wheels) w.o.rotation.set(0, 0, 0);
    this.rest();
    t.cockpit.show(false);
    t.kit().night(this.night ? 0.7 : 0.14);
    this.shine(this.night ? 0.4 : 1);
    this.r.shadowMap.autoUpdate = false;
    this.dirty();
  }
  private cart: Cart | null = null;
  private cartSkins: Skins | null = null;
  /** carreta engatada atrás do cavalo (só na suspensão): mostra ao vivo quem arqueia */
  tow(on: boolean): void {
    if (!on && !this.cart?.cart.root.parent) return;
    if (on && !this.cart) {
      setLod(this.tier <= 1 ? 1 : 0);
      this.cart = buildCart('graos', this.tier);
      this.cart.cart.legs.position.y = 0.42;
    }
    const { cart, haul } = this.cart!;
    const { def } = this.truck.kit();
    cart.root.position.set(0, 0, (def.king?.[2] ?? 0.35) - haul.len);
    if (on) this.scene.add(cart.root);
    else cart.root.removeFromParent();
    this.dirty();
  }
  private towed(): void {
    const c = this.cart;
    const { hoses } = this.truck.kit();
    if (!c?.cart.root.parent) return hoses?.park();
    c.rake.set(...cartSus(this.truck.look));
    this.cartSkins = dressCart(c.rake.stance, this.truck.look.skin, this.cartSkins, 0, false);
    hoses?.pull(c.rake.stance, c.cart.glad!, 0, 0, 0, 0);
    c.cart.root.traverse((o) => ((o as THREE.Mesh).isMesh && (o.castShadow = o.receiveShadow = true)));
  }
  /** quanto do céu a lataria reflete */
  private shine(k: number): void {
    const m = this.truck.paint.mat as THREE.MeshStandardMaterial;
    if (m.envMap) m.envMapIntensity = k;
  }
  /** rodas na altura certa e um pouco viradas */
  private rest(): void {
    const { def, wheels } = this.truck.kit();
    wheels.forEach((w, i) => {
      w.o.position.set((w.o.userData.s as number) * (w.steer ? def.xf : def.xr), def.r, [def.front, ...def.rear][i >> 1]);
      w.o.rotation.set(0, w.steer ? 0.3 : 0, 0);
    });
  }
  /** mudou peça: refaz a sombra */
  dirty(): void {
    this.fresh = true;
    this.truck.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // facho do farol, brilho e vidro não fazem sombra
      m.castShadow = !(m.material as THREE.Material).transparent;
      m.receiveShadow = true;
    });
    this.rest();
    this.towed();
    if (!isIn(this.spot)) this.truck.cockpit.show(false);
  }
  leave(to: THREE.Object3D): void {
    if (!this.on) return;
    this.on = false;
    const t = this.truck;
    t.cockpit.show(false);
    t.kit().night(0);
    this.shine(1);
    this.r.shadowMap.autoUpdate = true;
    to.add(t.root);
  }
  /** câmera vai até a peça; null = o caminhão inteiro */
  focus(s: Spot, far = 1): void {
    const was = this.spot;
    this.spot = s;
    // o mural olha pelo outro lado: a luz troca de lado junto, para a lataria nunca ficar na sombra
    const { sun } = this.yard;
    const x = Math.abs(sun.position.x) * (s === 'capa' ? -1 : 1);
    if (sun.position.x !== x) {
      sun.position.x = x;
      this.fresh = true;
    }
    this.zoom = 1;
    this.idle = 0;
    const t = this.to;
    if (isIn(s)) {
      if (s !== was) {
        this.truck.cockpit.show(true, 0xffa53a);
        // olhando para os bancos, as mãos do motorista atrapalham
        this.hands(s === 'dentro');
        this.yaw = this.pitch = 0;
      }
      t.yaw = 0;
      t.pitch = 0;
      return;
    }
    if (isIn(was)) {
      this.hands(true);
      this.truck.cockpit.show(false);
      this.yaw = 0.62;
      this.dist = 13;
      this.aim.set(0, 1.75, CZ);
    }
    if (s === 'capa') {
      t.yaw = this.yaw = -0.62;
      t.pitch = 0.05;
      t.dist = this.dist = 9.5;
      t.aim.set(0, 2.1, 4.4);
      return this.aim.copy(t.aim) && undefined;
    }
    if (s === 'lado') {
      t.yaw = 1.36;
      t.pitch = 0.07;
      t.dist = 10.6;
      t.aim.set(0, 1.85, CZ + 0.95);
      return;
    }
    if (!s) {
      t.yaw = 0.62;
      t.pitch = 0.1;
      t.dist = 13 * far;
      t.aim.set(0, 1.75, CZ);
      return;
    }
    const [y, p, d] = LOOK[s] ?? [0.6, 0.15, 6];
    t.yaw = y;
    t.pitch = p;
    t.dist = d;
    t.aim.copy(this.truck.kit().where(s));
    if (s === 'roda' || s === 'pneu') t.aim.x += 0.1;
    if (s === 'defletor' || s === 'clima' || s === 'antena') t.aim.y += 0.3;
  }
  /** câmera numa peça (hauler.where). De dentro: a cabine aparece sem o motorista e o dedo gira em volta da peça */
  at(v: View, inside: boolean): void {
    const was = this.spot;
    if (!inside) return this.look(v.yaw, v.pitch, v.dist, ...v.p);
    this.spot = 'peca';
    this.zoom = 1;
    this.idle = 0;
    this.base = [v.yaw, v.pitch];
    Object.assign(this.to, { yaw: v.yaw, pitch: v.pitch, dist: v.dist });
    this.to.aim.set(...v.p);
    this.truck.cockpit.show(true, 0xffa53a);
    this.hands(false);
    if (was === 'peca') return;
    // entra já dentro da cabine, um pouco afastada, e chega
    this.yaw = v.yaw - 0.25;
    this.pitch = v.pitch;
    this.dist = v.dist * 1.25;
    this.aim.copy(this.to.aim);
  }
  private base = [0, 0];
  /** câmera num ponto qualquer do caminhão (editor de adesivos) */
  look(yaw: number, pitch: number, dist: number, x: number, y: number, z: number): void {
    this.focus(null);
    Object.assign(this.to, { yaw, pitch, dist });
    this.to.aim.set(x, y, z);
  }
  private hands(on: boolean): void {
    const a = (this.truck.cockpit as unknown as { arms?: { group: THREE.Object3D } }).arms;
    if (a) a.group.visible = on;
  }
  /** chega perto de um ponto, olhando um pouco de cima */
  near(p: THREE.Vector3, dist: number): void {
    this.idle = 0;
    this.zoom = 1;
    const t = this.to;
    t.yaw = 1.16;
    t.pitch = 0.4;
    t.dist = dist * 2.3;
    t.aim.copy(p).add(_f.set(0, 0.02, 0));
  }
  /** dá a volta no caminhão */
  turn(a: number): void {
    this.idle = 0;
    this.to.yaw += a;
  }
  drag(dx: number, dy: number): void {
    this.idle = 0;
    this.to.yaw -= dx * (isIn(this.spot) ? -0.005 : 0.008);
    if (this.spot === 'peca') {
      const [y, p] = this.base;
      this.to.yaw = Math.max(y - 0.8, Math.min(y + 0.8, this.to.yaw));
      this.to.pitch = Math.max(p - 0.35, Math.min(p + 0.35, this.to.pitch + dy * 0.004));
      return;
    }
    const [a, b] = isIn(this.spot) ? [-0.7, 0.5] : [0.01, 0.62];
    this.to.pitch = Math.max(a, Math.min(b, this.to.pitch + dy * 0.004));
  }
  pinch(k: number): void {
    this.zoom = Math.max(0.6, Math.min(1.25, this.zoom * k));
    this.idle = 0;
  }
  render(W: number, H: number, dt: number): void {
    const { camera: cam, to, truck } = this;
    this.time += dt;
    this.idle += dt;
    this.n++;
    // parado: passeia devagar em volta
    if (this.idle > 5 && !this.tool && !isIn(this.spot) && this.spot !== 'capa' && this.spot !== 'lado') to.yaw += dt * 0.05 * Math.sin(this.time * 0.14);
    const k = 1 - Math.exp(-dt * 5);
    this.yaw += (to.yaw - this.yaw) * k;
    this.pitch += (to.pitch - this.pitch) * k;
    this.dist += (to.dist * this.zoom - this.dist) * k;
    this.aim.lerp(to.aim, k);
    beamU.uK.value = 0;
    truck.skins.sway(dt);
    truck.glass.update(dt, 0, 0, { ...GLASS, dir: this.yard.sun.position });
    const [l, t, r, b] = this.free;
    const w = Math.max(80, W - l - r);
    const h = Math.max(80, H - t - b);
    cam.aspect = W / H;
    if (this.spot === 'dentro' || this.spot === 'banco') {
      cam.fov = W > H ? 66 : 82;
      cam.near = 0.06;
      truck.root.updateWorldMatrix(true, true);
      if (this.spot === 'dentro') truck.cockpit.camera(cam, this.yaw, this.pitch);
      else {
        const seat = truck.cockpit.root.parent!;
        cam.position.copy(seat.localToWorld(_f.set(0.34, 2.62, 5.08)));
        cam.up.set(0, 1, 0);
        cam.lookAt(seat.localToWorld(_f.set(-0.5 + Math.sin(this.yaw) * 1.6, 1.95 - this.pitch * 1.4, 4.42)));
      }
      cam.setViewOffset(W, H, 0, b * 0.36, W, H);
    } else {
      // abertura para o caminhão caber na área livre, na largura e na altura
      const base = 2 * Math.tan((16 * Math.PI) / 180);
      const v = base * Math.max(H / h, (H / w) * 1.75) * (this.cart?.cart.root.parent ? 1.12 : 0.88);
      cam.fov = (2 * Math.atan(Math.min(1.6, v * 0.5)) * 180) / Math.PI;
      cam.near = this.spot === 'peca' ? 0.04 : 0.2;
      const cp = Math.cos(this.pitch);
      cam.position.set(this.aim.x + Math.sin(this.yaw) * cp * this.dist, Math.max(0.35, this.aim.y + Math.sin(this.pitch) * this.dist), this.aim.z + Math.cos(this.yaw) * cp * this.dist);
      cam.position.x = Math.max(-HX + 1, Math.min(HX - 1, cam.position.x));
      cam.position.z = Math.max(CZ - HZ + 0.8, Math.min(CZ + HZ - 0.8, cam.position.z));
      cam.lookAt(this.aim);
      cam.setViewOffset(W, H, (r - l) / 2, (b - t) / 2, W, H);
    }
    cam.updateProjectionMatrix();
    if (this.fresh) {
      this.fresh = false;
      this.r.shadowMap.needsUpdate = true;
    }
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1;
    this.yard.follow(cam);
    const fl = this.yard.floor.material.uniforms;
    fl.uWet.value += (this.wet - fl.uWet.value) * Math.min(1, dt * 1.5);
    this.r.setRenderTarget(null);
    // seco não espelha: o reflexo só é desenhado com o chão molhado da lavagem
    fl.uRef.value = this.rt && fl.uWet.value > 0.02 ? 1 : 0;
    if (fl.uRef.value) this.mirror();
    this.r.render(this.scene, cam);
  }
  /** o que aparece no piso; o interior não gasta aqui, e aparelho médio atualiza quadro sim, quadro não */
  private mirror(): void {
    const { rt, camera: c, under: u, truck, yard: { floor } } = this;
    if (!rt || (this.tier < 2 && this.n % 2 && this.n > 2)) return;
    c.updateMatrixWorld();
    // câmera espelhada no plano y = 0, com o plano de perto encostado no chão
    u.matrixAutoUpdate = u.matrixWorldAutoUpdate = false;
    u.position.setFromMatrixPosition(c.matrixWorld);
    u.position.y *= -1;
    u.matrixWorld.setPosition(u.position);
    _f.set(0, 0, -1).transformDirection(c.matrixWorld);
    _u.set(0, 1, 0).transformDirection(c.matrixWorld);
    _f.y *= -1;
    _u.y *= -1;
    u.up.copy(_u);
    u.lookAt(_f.add(u.position));
    u.updateMatrix();
    u.matrixWorld.copy(u.matrix);
    u.matrixWorldInverse.copy(u.matrixWorld).invert();
    u.projectionMatrix.copy(c.projectionMatrix);
    _m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(u.projectionMatrix).multiply(u.matrixWorldInverse).multiply(floor.matrixWorld);
    floor.material.uniforms.textureMatrix.value.copy(_m);
    _pl.setComponents(0, 1, 0, -0.004).applyMatrix4(u.matrixWorldInverse);
    const e = u.projectionMatrix.elements;
    _q.set((Math.sign(_pl.normal.x) + e[8]) / e[0], (Math.sign(_pl.normal.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _c.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant).multiplyScalar(2 / (_pl.normal.x * _q.x + _pl.normal.y * _q.y + _pl.normal.z * _q.z + _pl.constant * _q.w));
    e[2] = _c.x;
    e[6] = _c.y;
    e[10] = _c.z + 1;
    e[14] = _c.w;
    u.projectionMatrixInverse.copy(u.projectionMatrix).invert();
    const off = [floor, ...truck.inside, truck.glass.mesh];
    const was = off.map((o) => o.visible);
    for (const o of off) o.visible = false;
    this.r.setRenderTarget(rt);
    this.r.clear();
    this.r.render(this.scene, u);
    this.r.setRenderTarget(null);
    off.forEach((o, i) => (o.visible = was[i]));
  }
  dispose(): void {
    this.scene.remove(this.truck.root);
    this.cartSkins?.dispose();
    this.yard.dispose();
    this.rt?.dispose();
  }
}
