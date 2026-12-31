/* ============================================================
 *  PASSAGEIROS — o ônibus roda com gente dentro, sorteada em cada um. Bateu forte: a porta abre e eles descem pelo corredor
 *  e pelos degraus, um de cada vez, e ficam no acostamento, olhando a batida. Os que descem são do elenco do jogo.
 * ============================================================ */
import * as THREE from 'three';
import { alguem, pessoa } from '../../ouro-app/brasil/gente';
import { type Faz, Homem } from '../../ouro-app/brasil/resgate-gente';
import { Mb } from '../model/mb';
import { DRIVERS } from '../people/cast';
import { makePerson } from '../people/person';
import type { Road } from './road';
import type { One } from './traffic';

const sorteia = (n: number) => (n = (n * 16807 + 11) % 2147483647, () => (n = (n * 16807) % 2147483647) / 2147483647);
/** quem vai sentado: `lugares` = assentos [x, piso, z]. Uma malha só; some de longe, quando a janela já não mostra nada */
export function lotacao(lugares: [number, number, number][], id: number): THREE.LOD {
  const R = sorteia(id + 5);
  for (let i = 0; i < 5; i++) R();
  const cheio = 0.35 + R() * 0.45;
  const quem = lugares.filter(() => R() < cheio).map((l) => ({ l, g: { ...alguem(R), sentado: true, leve: true, alt: 0.94 + R() * 0.1, chapeu: R() < 0.12 ? ('bone' as const) : undefined, maoE: [0.12, 0.98, 0.3], maoD: [-0.12, 0.98, 0.3] } as const, r: (R() - 0.5) * 0.35 }));
  const t = new THREE.LOD();
  for (const longe of [0, 1] as const) {
    const b = new Mb(longe ? 2 : 1, 0.1);
    for (const { l, g, r } of quem) b.at(l[0], l[1] - 0.35, l[2] - 0.05, () => pessoa(b, { ...g, maoE: [...g.maoE], maoD: [...g.maoD] }), 0, r, 0);
    const o = new THREE.Group();
    const m = b.build();
    if (m.length) o.add(...m);
    t.addLevel(o, longe ? 14 : 0);
  }
  t.addLevel(new THREE.Group(), 55);
  return t;
}
const N = 5;
const FAZ: Faz[] = ['cintura', 'parado', 'alto', 'parado', 'cintura'];
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
interface Um { h: Homem; d: number; fim: number; sai: number; pts: THREE.Vector3[]; rumo: number }
/** quem desce depois da batida */
export class Descida {
  private l: Um[] = [];
  private bus: One | null = null;
  private t = 0;
  private vez = 0;
  private morto = false;
  /** o caminhão está colado na porta? */
  constructor(private cena: THREE.Object3D, private road: Road, private tapa: (x: number, z: number) => boolean) {}
  /** `c` acabou de levar uma pancada */
  bateu(c: One, dv: number): void {
    if (!c.car.onibus || dv < 3 || this.bus) return;
    this.bus = c;
    this.t = 0;
    const eu = ++this.vez;
    // o elenco entra um por vez, sem segurar o quadro
    void (async () => {
      const R = sorteia(Math.floor(Math.random() * 1e6) + 7);
      const usados = new Set<number>();
      for (let i = 0; i < N; i++) {
        let k = Math.floor(R() * DRIVERS.length);
        while (usados.has(k)) k = (k + 7) % DRIVERS.length;
        usados.add(k);
        const h = new Homem(await makePerson(DRIVERS[k].look, { size: 512 }), i + 20);
        if (this.morto || eu !== this.vez) return h.p.dispose();
        h.raiz.visible = false;
        this.cena.add(h.raiz);
        const { degraus, corredor } = c.car.onibus!;
        const p0 = degraus[0];
        const pts = [corredor[Math.min(1, corredor.length - 1)], corredor[0], ...degraus.slice().reverse(), _a.set(p0.x - 0.9, 0, p0.z)].map((v) => v.clone());
        pts.push(new THREE.Vector3(p0.x - 1.3 - (i % 2) * 0.9 - R() * 0.3, 0, p0.z + 1.4 - i * 1.25));
        let fim = 0;
        for (let j = 1; j < pts.length; j++) fim += pts[j].distanceTo(pts[j - 1]);
        this.l.push({ h, d: 0, fim, sai: 2.6 + i * 1.9, pts, rumo: 1.57 + (R() - 0.5) * 0.9 });
        await new Promise((r) => setTimeout(r, 250));
      }
    })().catch(() => {});
  }
  private limpa(): void {
    this.vez++;
    for (const u of this.l) u.h.raiz.removeFromParent(), u.h.p.dispose();
    this.l = [];
    this.bus?.car.onibus?.porta(0);
    this.bus = null;
  }
  passo(dt: number, eu: number, cam: THREE.Vector3): void {
    const c = this.bus;
    if (!c) return;
    if (c.foi || Math.abs(c.s - eu) > 190) return this.limpa();
    if (Math.abs(c.v) > 0.3 && !this.l.some((u) => u.d > 0)) return;
    // com gente descendo ele não sai mais do lugar
    if (c.para) c.para.grave = true;
    const r = c.car.root;
    r.updateWorldMatrix(true, false);
    const o = c.car.onibus!;
    r.localToWorld(_a.copy(o.degraus[0]));
    if (this.t < 2.4 && this.tapa(_a.x, _a.z)) return;
    this.t += dt;
    o.porta(Math.min(1, Math.max(0, this.t - 0.8) / 1.1));
    const yaw = Math.atan2(r.matrixWorld.elements[8], r.matrixWorld.elements[10]);
    for (const u of this.l) {
      const { h, pts } = u;
      if (this.t < u.sai) continue;
      const anda = u.d < u.fim;
      let q = u.d;
      let j = 1;
      while (j < pts.length - 1 && q > pts[j].distanceTo(pts[j - 1])) q -= pts[j].distanceTo(pts[j - 1]), j++;
      // desce o degrau devagar
      const v = anda ? (j > 1 && j < 7 ? 0.62 : 1.15) : 0;
      u.d = Math.min(u.fim, u.d + v * dt);
      const L = pts[j].distanceTo(pts[j - 1]) || 1;
      _b.lerpVectors(pts[j - 1], pts[j], Math.min(1, q / L));
      // defesa metálica do lado: ficam entre ela e o ônibus
      const muro = this.road.wall(c.s, this.lat(c, _b.x));
      if (muro > 0 && j >= 7) _b.x = Math.max(_b.x, pts[6].x - Math.max(0.1, muro - Math.abs(this.lat(c, pts[6].x)) - 0.35));
      const dentro = j < 7;
      const alvo = anda && Math.hypot(pts[j].x - pts[j - 1].x, pts[j].z - pts[j - 1].z) > 0.05 ? Math.atan2(pts[j].x - pts[j - 1].x, pts[j].z - pts[j - 1].z) : u.rumo;
      const w = yaw + alvo;
      let g = w - h.raiz.rotation.y;
      g = Math.atan2(Math.sin(g), Math.cos(g));
      h.raiz.rotation.y += h.raiz.visible ? g * Math.min(1, dt * 7) : g;
      r.localToWorld(h.raiz.position.copy(_b));
      if (!dentro) h.raiz.position.y = this.road.ground(c.s, this.lat(c, _b.x), r.position.y);
      h.raiz.visible = true;
      h.faz({ faz: anda ? 'parado' : FAZ[h.seed % FAZ.length], d: u.d, v, t: this.t }, cam);
    }
  }
  private lat(c: One, x: number): number {
    return -c.way * 1.9 + c.off + x * c.way;
  }
  dispose(): void {
    this.morto = true;
    this.limpa();
  }
}
