/* ============================================================
 *  PAISAGEM VIVA — quem decide o que se mexe em volta da estrada e quando: o incêndio com o helicóptero, o rio com
 *  barco e pescador, o céu, o campo. É o único ponto que mapa.ts conhece. Pergunta tudo à tabela de coerência
 *  (coerencia.ts) antes de pôr e enquanto está no mundo.
 *  Som: cada coisa que faz barulho avisa `bus.emit('ouro:vida', nome, k, x, y, z)` umas cinco vezes por segundo
 *  (nome: rotor, agua, fogo, trator, ave, trem; k 0..1; lugar no mundo do desenho) e manda k = 0 ao sair.
 * ============================================================ */
import type * as THREE from 'three';
import { bus } from '../../core/events';
import type { Tier } from '../../core/quality';
import type { RoadWorld } from '../../3d/road/world';
import type { Jogo } from '../../games/ouro/trajeto';
import { hash2 } from '../../3d/nature';
import type { Look } from './bioma';
import { type Clima, pode } from './coerencia';
import type { Estrada } from './estrada';
import { acha, Incendio, type Som } from './incendio';
import { Rio } from './rio';

const CHAVE = 'ouro-paisagem';
interface Conta {
  /** viagens abertas neste aparelho, em qual delas foi o último incêndio e o último fogo de capim */
  n: number;
  fogo: number;
  capim: number;
  /** a viagem de agora (retomar não conta de novo) e o que ela tem */
  job: number;
  tem: 'grande' | 'capim' | '';
}
const guardada = (): Conta => {
  try {
    return { n: 0, fogo: 0, capim: 0, job: -1, tem: '', ...(JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Conta>) };
  } catch {
    return { n: 0, fogo: 0, capim: 0, job: -1, tem: '' };
  }
};
/** o que a viagem tem de fogo. Raro, mas quem começa a jogar vê o grande antes da sexta viagem */
export function sorteia(c: Conta, seed: number, cabe: { grande: boolean; capim: boolean }): Conta {
  if (c.job === seed) return c;
  const n = c.n + 1;
  const r = hash2(seed % 99991, n);
  let tem: Conta['tem'] = '';
  if (cabe.grande && (c.fogo ? n - c.fogo > 5 && r < 0.2 : n >= 3 || r < 0.3 + n * 0.1)) tem = 'grande';
  // sem rio que sirva na rota, a quinta viagem não passa em branco
  else if (cabe.capim && ((!c.fogo && !c.capim && n >= 5) || (n - c.capim > 3 && hash2(seed % 99991, n + 77) < 0.14))) tem = 'capim';
  return { n, fogo: tem === 'grande' ? n : c.fogo, capim: tem === 'capim' ? n : c.capim, job: seed, tem };
}
const som: Som = (nome, k, x, y, z) => bus.emit('ouro:vida', nome, k, x, y, z);

export class Paisagem {
  incendio: Incendio | null = null;
  rio: Rio | null = null;
  private rios = new Set<number>();
  constructor(private cena: THREE.Object3D, private land: RoadWorld, private road: Estrada, private look: Look, private tier: Tier, private jogo: Jogo, private seed: number) {
    const c = this.clima(jogo.eu().s);
    const seco = pode('incendio', c) && jogo.chuva() < 0.02;
    const conta = guardada();
    const s0 = jogo.eu().s;
    const novo = sorteia(conta, seed, { grande: seco && this.pontes(s0).length > 0, capim: seco && this.capim(s0) > 0 });
    try {
      localStorage.setItem(CHAVE, JSON.stringify(novo));
    } catch {
      /* sem memória: sorteia de novo na próxima */
    }
    if (novo.tem && seco) this.acende(novo.tem);
  }
  clima(s: number): Clima {
    const d = this.land.env.sky.light.fogDensity;
    return { hora: this.jogo.hora(), chuva: this.jogo.chuva(), nevoa: Math.max(0, Math.min(1, (d - 0.004) / 0.02)), bio: this.look.rota.bio(s), mes: new Date().getMonth() + 1 };
  }
  /** pontes com rio de verdade, longe o bastante de quem está saindo */
  private pontes(s0: number) {
    const R = this.road;
    return R.todasPontes.filter((b) => !b.feitio && b.s1 - b.s0 > 24 && b.s0 > s0 + 1300 && b.s1 < R.L - 500 && !R.todasParadas.some((p) => p.s > b.s0 - 330 && p.s < b.s1 + 60));
  }
  /** reta de campo onde o capim pode queimar */
  private capim(s0: number): number {
    const { road, look } = this;
    for (let k = 0; k < 60; k++) {
      const s = s0 + 1400 + (road.L - 2400 - s0) * hash2(this.seed % 9973, k + 5);
      if (s < s0 + 1200 || s > road.L - 700 || road.todasParadas.some((q) => Math.abs(q.s - s) < (q.half ?? 45) + 260) || road.todasPontes.some((b) => s > b.s0 - 260 && s < b.s1 + 260)) continue;
      const lado = hash2(this.seed % 9973, k + 90) < 0.5 ? 1 : -1;
      for (const sg of [lado, -lado]) if (['campo', 'pasto'].includes(look.belt(s - 70, sg)) && ['campo', 'pasto'].includes(look.belt(s, sg))) return s * sg;
    }
    return 0;
  }
  /** põe fogo já (o sorteio, ou a página de fotos) */
  acende(tipo: 'grande' | 'capim', em?: number): Incendio | null {
    const s0 = this.jogo.eu().s;
    this.incendio?.dispose();
    this.incendio = null;
    if (tipo === 'capim') {
      const s = em ?? this.capim(s0);
      if (s) this.incendio = new Incendio(this.cena, this.land, this.road, this.tier, this.jogo, 'capim', { s: Math.abs(s), sg: s > 0 ? 1 : -1 }, som);
      return this.incendio;
    }
    const l = this.pontes(s0).filter((b) => em === undefined || Math.abs(b.s0 - em) < 5);
    let melhor: ReturnType<typeof acha> = null;
    l.forEach((b, i) => {
      const q = acha(this.road, this.land, b);
      if (q) q.nota += Math.min(1, (b.s1 - b.s0) / 90) + hash2(this.seed % 9973, i) * 0.8;
      if (q && (!melhor || q.nota > melhor.nota)) melhor = q;
    });
    if (melhor) this.incendio = new Incendio(this.cena, this.land, this.road, this.tier, this.jogo, 'grande', melhor, som);
    return this.incendio;
  }
  update(cam: THREE.PerspectiveCamera, dt: number, t: number): void {
    const eu = this.jogo.eu();
    const c = this.clima(eu.s);
    const f = this.incendio;
    if (f) {
      // apagou de chuva, apagou: outro fogo só numa próxima viagem
      if (!pode('incendio', c, true) && c.chuva > 0.15) f.chove();
      f.update(dt, t, eu, cam.position);
      if (f.fim || eu.s > f.s + 1560) {
        f.dispose();
        this.incendio = null;
      }
    }
    this.ponte(dt, t, eu, c);
  }
  /** a ponte seguinte ganha vida antes de aparecer */
  private ponte(dt: number, t: number, eu: { s: number; lat: number; v: number }, c: Clima): void {
    const r = this.rio;
    if (r) {
      if (!pode('barco', c, true)) r.recolhe = true;
      r.update(dt, t, eu);
      if (eu.s > r.br.s1 + 560) {
        r.dispose();
        this.rio = null;
      }
      return;
    }
    const b = this.road.bridges.find((q) => !this.rios.has(q.s0) && q.feitio !== 'balsa' && q.s0 > eu.s + 60 && q.s0 < eu.s + this.land.ahead + 160);
    if (!b) return;
    this.rios.add(b.s0);
    const largo = b.s1 - b.s0;
    if (largo < 24) return;
    const h = (k: number) => hash2(Math.floor(b.s0), this.seed % 9973 + k);
    const fogo = this.incendio?.s === (b.s0 + b.s1) / 2 ? (this.incendio.onde.sg as 1 | -1) : 0;
    const sg = (fogo ? -fogo : h(1) < 0.5 ? 1 : -1) as 1 | -1;
    const o = { sg, canoa: pode('canoa', c) && h(2) < 0.62, barco: pode('barco', c) && !fogo && largo > 34 && h(3) < 0.6, margem: pode('pescador', c) && h(4) < 0.66 };
    if (o.canoa || o.barco || o.margem) this.rio = new Rio(this.cena, this.land, this.road, b, this.tier, Math.floor(h(5) * 1e9), o);
  }
  /** vida completa num rio (página de fotos) */
  novoRio(b: Rio['br'], sg: 1 | -1): Rio {
    this.rios.add(b.s0);
    this.rio?.dispose();
    return (this.rio = new Rio(this.cena, this.land, this.road, b, this.tier, 7, { sg, canoa: true, barco: true, margem: true }));
  }
  avisos(s: number): { s: number; kind: 'fogo' }[] {
    const f = this.incendio;
    if (!f || f.forca < 0.3) return [];
    const q = f.s - (f.tipo === 'grande' ? 60 : 30);
    return q > s - 60 && q < s + 2400 ? [{ s: q, kind: 'fogo' }] : [];
  }
  shift(): void {
    this.incendio?.shift();
    this.rio?.shift();
  }
  dispose(): void {
    this.incendio?.dispose();
    this.rio?.dispose();
    this.incendio = this.rio = null;
  }
}
