/* ============================================================
 *  TRÂNSITO COMUM — carro, van, ônibus e caminhão nas duas mãos: guardam distância (modelo do motorista inteligente),
 *  respeitam o limite, freiam na curva e param no pedágio. Ultrapassam só onde a faixa deixa e com espaço, dão seta
 *  antes, desistem se alguém ocupa a faixa e nunca se metem no meio de um comboio; de vez em quando um se arrisca e
 *  volta raspando. Abrem passagem para o farol alto, buzinam para quem tranca e baixam o farol para quem vem.
 *  Número fixo: quem saiu de cena volta fora da vista (longe ou atrás do morro). Passo fixo, sorteio com semente,
 *  desenho interpolado; nada de alocação por quadro.
 * ============================================================ */
import * as THREE from 'three';
import { corCaminhao } from './caminhoes';
import { Suja } from './suja';
import { Dents } from '../vehicle/dent';
import { carroFila, fleetColor, frota, type Car } from './cars';
import { enxerga } from './faixa';
import { Lamps } from './lamps';
import { Baus, CABINE, PARCEIROS, temAtlas } from './parceiros';
import { pousa } from './pousa';
import { HALF, type Road } from './road';

export const LANE_W = 1.9;
/** largura de uma faixa a mais, em pista larga */
const FX = 3.6;
/** até onde se desenha atrás de quem dirige (some encolhendo no fim) */
const TRAS = 560;
export interface Body {
  s: number;
  lat: number;
  v: number;
  /** quanto ocupa à frente e atrás de s */
  fore: number;
  aft: number;
  /** quanto ocupa de lado além de um caminhão reto (atravessado na pista) */
  meia?: number;
  /** meia-largura do corpo (padrão: carro) */
  l0?: number;
}
/** caixa girada no chão: meio, rumo, meia-largura e meio-comprimento */
export interface Quad { x: number; z: number; yaw: number; w: number; l: number }
/** quanto a caixa `b` entrou na `a` (0 = não encosta); `n` = por onde ela sai */
export function fundo(a: Quad, b: Quad, n: { x: number; z: number }): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (dx * dx + dz * dz > (a.l + b.l + 3) ** 2) return 0;
  let min = 1e9;
  for (let i = 0; i < 4; i++) {
    const y = (i < 2 ? a.yaw : b.yaw) + (i & 1 ? Math.PI / 2 : 0);
    const ex = Math.sin(y);
    const ez = Math.cos(y);
    let r = 0;
    for (const q of [a, b]) {
      const s = Math.sin(q.yaw);
      const c = Math.cos(q.yaw);
      r += Math.abs(s * ex + c * ez) * q.l + Math.abs(c * ex - s * ez) * q.w;
    }
    const p = dx * ex + dz * ez;
    const d = r - Math.abs(p);
    if (d <= 0) return 0;
    if (d < min) (min = d), (n.x = p < 0 ? -ex : ex), (n.z = p < 0 ? -ez : ez);
  }
  return min;
}
export const meia = (c: One): number => (c.car.pesado ? (c.len > 8 ? 1.27 : 1.08) : c.car.luz.x + 0.27);
/** o carro em (lat, s), como se a pista fosse reta */
export const caixa = (c: One, s: number, off: number, skew: number): Quad => ({ x: -c.way * LANE_W + off, z: s, yaw: skew, w: meia(c), l: c.len / 2 });
const NN = { x: 0, z: 0 };
/** distância de lado entre um corpo e uma linha da pista, descontado o que ele ocupa atravessado */
const dl = (b: Body, x: number): number => Math.max(0, Math.abs(b.lat - x) - (b.meia ?? 0));
/** encosta no acostamento: indo → parado (a pessoa desce: encosta.ts) → esperando vaga para voltar */
export interface Para {
  fase: 'indo' | 'parado' | 'saindo';
  t: number;
  /** quanto fica se ninguém cuidar da cena; `grave` não volta a andar */
  dur: number;
  grave: boolean;
  /** há uma cena em volta dele: só sai quando ela acabar */
  cena?: boolean;
}
/** ultrapassagem: seta ligada → na outra faixa → (ou desiste e volta para trás) */
export interface Passa {
  fase: 'seta' | 'indo' | 'desiste';
  t: number;
  /** ponta da frente de quem está sendo passado */
  ate: number;
  /** traseira do último da fila (para onde volta quem desiste) */
  de: number;
  vl: number;
  /** foi sem poder: volta raspando */
  mau: boolean;
  /** segundos se espremendo para o meio porque vem alguém */
  aperta: number;
}
export interface One {
  car: Car;
  /** empresa pintada no baú (parceiros.ts), −1 = nenhuma */
  marca: number;
  way: 1 | -1;
  s: number;
  s0: number;
  v: number;
  a: number;
  /** pressa: fração do limite */
  k: number;
  /** 0..1: está sendo ultrapassado e tirou o pé */
  alivia: number;
  len: number;
  spin: number;
  roll: number;
  /** batido: para onde foi jogado (m), quanto rodou (rad) e as velocidades disso */
  off: number;
  skew: number;
  vo: number;
  vk: number;
  hurt: boolean;
  /** amassado (volta novo quando some de cena) e onde: ponto e direção no carro, força */
  bateu: boolean;
  marca3: [THREE.Vector3, THREE.Vector3, number] | null;
  para: Para | null;
  /** contornando a pista tapada: por que lado (lat) e até onde */
  volta: { lat: number; fim: number; t: number } | null;
  /** parado porque a pista tapou, há quanto tempo; reflexo antes de arrancar; dando ré para abrir espaço */
  trava: boolean;
  espera: number;
  reage: number;
  dents: Dents;
  suja: Suja;
  sujaT?: number;
  passa: Passa | null;
  /** seta (+1 esquerda de quem dirige, −1 direita), pisca-alerta e farol alto */
  seta: -1 | 0 | 1;
  alerta: boolean;
  alto: boolean;
  /** segundos: preso atrás de alguém, sem tentar de novo, no acostamento dando passagem, piscando o farol, sem buzinar */
  preso: number;
  calma: number;
  cede: number;
  lampejo: number;
  mudo: number;
  /** há quanto tempo leva farol alto por trás, ou está sem ninguém à vista de noite */
  luz: number;
  limpo: number;
  /** esquece o farol alto ligado na cara de quem vem, até levar um sinal de luz */
  louco: boolean;
  /** nesta volta é o Uno da internet, com a escada no teto */
  uno?: boolean;
  volteia?: boolean;
  /** carro de fila: some de vez quando sai de cena */
  extra?: boolean;
  foi?: boolean;
}
const O = [0, 0, 0, 0, 0];
const J = { ate: 0, de: 0, vl: 0, T: 0 };
export class Traffic {
  readonly cars: One[] = [];
  /** carga larga: neste trecho quem vem na outra mão vai para o acostamento e diminui */
  open: [number, number] | null = null;
  /** linhas de parada de um acontecimento (pare e siga, boiada): quem vai em `way` espera ali */
  readonly segura: { s: number; way: 1 | -1 }[] = [];
  /** trecho em que uma mão desvia `off` metros de lado */
  readonly desvio: { a: number; b: number; way: 1 | -1; off: number }[] = [];
  /** quem dirige: escuridão (0 a 1) e se está com o farol alto */
  noite = 0;
  farolAlto = false;
  /** alguém buzinou (`brava` = longa) */
  onBuzina: ((c: One, brava: boolean) => void) | null = null;
  /** ultrapassagens começadas, desistidas e as mal feitas (conferência) */
  readonly conta = { passou: 0, desistiu: 0, mau: 0 };
  /** outros veículos em cena que não são daqui (o guincho): todos freiam atrás deles */
  readonly corpos: Body[] = [];
  /** quanto um carro posto ali entraria no caminhão de quem dirige (choque.ts), e o aviso de que ele veio em cima */
  barra: ((c: One, s: number, off: number, skew: number) => number) | null = null;
  onToca: ((c: One) => void) | null = null;
  /** há parede, casa ou outro veículo parado neste ponto da beira? */
  ocupado: ((s: number, lat: number, r: number) => boolean) | null = null;
  /** o Uno com escada acabou de passar quem dirige */
  onUno: (() => void) | null = null;
  private proxUno = 75 * 60;
  private passouUno = true;
  private juntos: Body[] = [];
  private vagos: One[] = [];
  private seed = 7;
  private tique = 0;
  /** próximo passo em que alguém da fila buzina */
  private fom = 0;
  private lamps: Lamps;
  /** quantas empresas conhecidas podem pintar um baú (0 = nenhuma) */
  marcas = temAtlas() ? PARCEIROS.length : 0;
  private baus: Baus | null = null;
  /** quando pode nascer o próximo baú pintado (passos) e as empresas que ainda não passaram nesta rodada */
  private proxMarca = 0;
  private saco: number[] = [];
  private ultMarca = -1;
  constructor(
    private road: Road,
    private cena: THREE.Object3D,
    n: number,
    /** limite (m/s) em s */
    private limit: (s: number) => number,
    s: number,
    private span = 720,
    /** faixas por sentido em s: 2 ou 3 = lenta na direita, rápida na esquerda, sem usar a contramão */
    private largas: (s: number) => number = () => 1,
  ) {
    this.lamps = new Lamps(cena, n * 8 + 60);
    if (this.marcas) this.baus = new Baus(cena);
    for (let i = 0; i < n; i++) {
      const car = frota(i, Math.abs(road.seed) % 9973);
      cena.add(car.root);
      const way = i % 5 < 3 ? -1 : 1;
      this.cars.push(this.um(car, way, s + 120 + (i / n) * span, 4 + i));
    }
    for (const c of this.cars) c.s0 = c.s;
  }
  /** chuva agora (0..1) e quanto da pista em s é de terra: sujam e lavam os carros */
  chuva = 0;
  terra: (s: number) => number = () => 0;
  private um(car: Car, way: 1 | -1, s: number, calma: number): One {
    const suja = new Suja(car.root, car.wheels, !!car.pesado);
    suja.sorteia(this.rnd(), this.rnd(), this.terra(s), this.chuva);
    return { car, suja, marca: -1, way, s, s0: s, v: 15, a: 0, k: this.pressa(car), alivia: 0, len: car.len, spin: 0, roll: 0, off: 0, skew: 0, vo: 0, vk: 0, hurt: false, dents: new Dents(car.root.children[0], undefined, true), passa: null, seta: 0, alerta: false, alto: false, preso: 0, calma, cede: 0, lampejo: 0, mudo: 0, luz: 0, limpo: 0, louco: this.rnd() < 0.16, bateu: false, marca3: null, para: null, volta: null, trava: false, espera: 0, reage: 0 };
  }
  /** fila parada de `n` carros simples a partir de s, para trás de quem vai em `way`. Chame fora da vista */
  fila(n: number, s: number, way: 1 | -1): void {
    for (let i = 0; i < n; i++) {
      const q = s - way * i * 7.6;
      if (this.cars.some((o) => o.way === way && Math.abs(o.s - q) < 5 + o.len / 2)) continue;
      const c = this.vagos.pop() ?? this.um(carroFila(this.cars.length * 5 + i), way, q, 20);
      Object.assign(c, { way, s: q, s0: q, v: 0, a: 0, off: 0, vo: 0, vk: 0, skew: 0, hurt: false, extra: true, foi: false, passa: null, calma: 20, cede: 0, alerta: true, seta: 0, para: null, volta: null, trava: false, espera: 0, reage: 0 });
      if (!c.car.root.parent) this.cena.add(c.car.root);
      this.cars.push(c);
    }
  }
  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  /** pesado anda abaixo do limite; carro vai de quem passeia a quem tem pressa */
  private pressa(car: Car): number {
    const r = this.rnd(), q = this.rnd();
    // um em cada quatro anda bem devagar (caminhão carregado, gente passeando): é quem se ultrapassa
    if (r < 0.26) return 0.56 + q * 0.14;
    return car.pesado ? 0.74 + q * 0.12 : 0.82 + q * 0.18;
  }
  /** posição lateral na estrada (+ esquerda) */
  private lat(c: One): number {
    return -c.way * LANE_W + c.off;
  }
  /** o que há para passar e quanto tempo leva; false = agora não dá */
  private janela(c: One, bodies: Body[], vp: number, mau: boolean, n: number): boolean {
    const { way } = c;
    const minha = -way * LANE_W + (n > 1 ? -way * (n - 1) * FX : 0);
    const outra = minha + way * (n > 1 ? FX : LANE_W * 2);
    let ate = -1e9;
    let de = 1e9;
    let vl = 0;
    // a fila: quem está logo à frente e todo mundo que não deixa vaga entre um e outro; comboio conta inteiro
    for (let volta = 0; volta < 8; volta++) {
      let mudou = false;
      const soma = (r: number, f: number, v: number, vaga: number) => {
        if (f <= Math.max(0, ate) + 0.01 || r > Math.max(c.len / 2 + 85, ate + vaga)) return;
        ate = Math.max(ate, f);
        de = Math.min(de, r);
        vl = Math.max(vl, v);
        mudou = true;
      };
      for (const o of this.cars) if (o !== c && o.way === way && Math.abs(this.lat(o) - minha) < 2.2) soma((o.s - c.s) * way - o.len / 2, (o.s - c.s) * way + o.len / 2, o.v, c.len + 24);
      for (const b of bodies) if (dl(b, minha) < 2.5) soma((b.s - c.s) * way - (way > 0 ? b.aft : b.fore), (b.s - c.s) * way + (way > 0 ? b.fore : b.aft), b.v * way, 95);
      if (!mudou) break;
    }
    if (ate < 0 || vp - vl < 2.5) return false;
    const T = (ate + c.len / 2 + (mau ? 5 : 11)) / (vp - vl) + 1.5 + (vp - vl) * 0.2;
    const anda = vp * T;
    // não dá para prometer nada além de onde o trânsito existe
    if (T > (mau ? 9 : 26) || (n < 2 && (vp + 26) * T + 40 > this.span)) return false;
    const { road } = this;
    if (n > 1) {
      for (let d = 0; d < anda; d += 40) if (this.largas(c.s + way * d) < n) return false;
    } else if (!mau && !road.faixas.toda(c.s, c.s + way * anda, way)) return false;
    else if (mau && (!road.faixas.toda(c.s, c.s + way * 60, way) || road.stops.some((q) => (q.s - c.s) * way > -80 && (q.s - c.s) * way < anda + 60))) return false;
    for (const q of this.segura) if ((q.s - c.s) * way > -120 && (q.s - c.s) * way < anda + 150) return false;
    for (const q of this.desvio) if ((q.a - c.s) * way < anda + 150 && (q.b - c.s) * way > -120) return false;
    // quem vem, e quem já está na outra faixa
    const folga = mau ? 0.8 : 1;
    const livre = (d: number, v: number, l: number) => (n > 1 ? d < -l - 12 - Math.max(0, v - c.v) * 4 || d > anda * 0.5 + l : v > c.v + 1 ? d < -l - (v - vl) * 6 : d < -l - 8 || d > (anda + Math.max(0, -v) * T) * folga + l + (mau ? 6 : 40));
    for (const o of this.cars) {
      if (o === c || (o.way === way && !o.passa && Math.abs(this.lat(o) - outra) > 1.6)) continue;
      if (n > 1 && o.way !== way) continue;
      if (!livre((o.s - c.s) * way, o.v * o.way * way, (o.len + c.len) / 2)) return false;
    }
    for (const b of bodies) if (dl(b, outra) < 2.7 && !livre((b.s - c.s) * way, b.v * way, b.fore + b.aft)) return false;
    J.ate = c.s + way * ate;
    J.de = c.s + way * de;
    J.vl = vl;
    J.T = T;
    return true;
  }
  buzina(c: One, brava: boolean): void {
    if (c.mudo > 0) return;
    c.mudo = brava ? 6 : 8 + this.rnd() * 6;
    c.lampejo = 1.1;
    this.onBuzina?.(c, brava);
  }
  /** cabe um carro no acostamento daqui até ali na frente? */
  private acosta(c: One): boolean {
    if (this.ocupado) for (let d = 0; d <= 60; d += 4) if (this.ocupado(c.s + c.way * d, -c.way * 5.4, 1.2)) return false;
    for (let d = 0; d <= 120; d += 20) if (this.road.wall(c.s + c.way * d, -c.way * 5) > 0 || this.road.stops.some((q) => Math.abs(q.s - c.s - c.way * d) < (q.half ?? 45) + 10)) return false;
    return true;
  }
  /** quanto este carro entraria em alguém se estivesse ali */
  private aperto(c: One, s: number, off: number, skew: number, eu = true): number {
    const a = caixa(c, s, off, skew);
    let d = 0;
    for (const o of this.cars) if (o !== c && !o.foi && Math.abs(o.s - s) < (o.len + c.len) / 2 + 2) d = Math.max(d, fundo(a, caixa(o, o.s, o.off, o.skew), NN));
    for (const b of this.corpos) if (Math.abs(b.s - s) < b.fore + b.aft + c.len) d = Math.max(d, fundo(a, { x: b.lat, z: b.s + (b.fore - b.aft) / 2, yaw: 0, w: 1.27, l: (b.fore + b.aft) / 2 }, NN));
    if (eu && this.barra) d = Math.max(d, this.barra(c, s, off, skew));
    if (c.hurt) d = Math.max(d, this.parede(c, s, off, skew));
    return d;
  }
  /** quanto as quatro pontas do carro passariam da mureta ou da defesa; `quina` = qual ponta (z, + na frente da pista) */
  parede(c: One, s: number, off: number, skew: number): number {
    const lat = -c.way * LANE_W + off;
    const m = meia(c);
    const l = c.len / 2;
    const [sn, cs] = [Math.sin(skew), Math.cos(skew)];
    let d = 0;
    for (let i = 0; i < 4; i++) {
      const a = i & 1 ? l : -l;
      const b = i & 2 ? m : -m;
      const x = lat + a * sn + b * cs;
      const p = this.road.wall(s + a * cs - b * sn, x);
      if (p > 0 && Math.abs(x) - p > d) (d = Math.abs(x) - p), (this.quina = [b, a]);
    }
    return d;
  }
  private quina: [number, number] = [0, 0];
  /** encostou na mureta: ponta que pegou [x, z] no corpo alinhado com a pista, e a velocidade da raspada */
  onParede: ((c: One, x: number, z: number, v: number) => void) | null = null;
  /** anda até onde cabe: inteiro, só para a frente, só para o lado, ou fica */
  private mexe(c: One, s: number, off: number, skew: number): void {
    const n = this.aperto(c, s, off, skew);
    if (n > 0) {
      const ja = this.aperto(c, c.s, c.off, c.skew);
      if (n >= ja) {
        if (this.barra && this.barra(c, s, off, skew) > 0) this.onToca?.(c);
        const reto = this.aperto(c, s, c.off, c.skew);
        if (!reto || reto < ja) {
          c.s = s;
          c.vo = c.vk = 0;
        } else {
          if (!this.aperto(c, c.s, off, c.skew)) c.off = off;
          else c.vo = 0;
          c.v = c.vk = 0;
          c.a = Math.min(0, c.a);
        }
        return;
      }
    }
    c.s = s;
    c.off = off;
    c.skew = skew;
  }
  /** o caminhão empurra: vai se couber (sem entrar em outro nem na mureta) */
  empurra(c: One, ds: number, dlat: number): boolean {
    const off = c.off + dlat;
    const lat = -c.way * LANE_W + off;
    const w = this.road.wall(c.s, lat);
    if (w > 0 && Math.abs(lat) + meia(c) > w && Math.abs(lat) > Math.abs(this.lat(c))) return false;
    const pd = this.parede(c, c.s + ds, off, c.skew);
    if (pd > 0 && pd >= this.parede(c, c.s, c.off, c.skew)) return false;
    const n = this.aperto(c, c.s + ds, off, c.skew, false);
    if (n > 0 && n >= this.aperto(c, c.s, c.off, c.skew, false)) return false;
    c.s += ds;
    c.off = off;
    return true;
  }
  /** a pista tapada à frente: junta o que está parado perto e procura por onde passar; null = não há */
  private brecha(c: One, bodies: Body[], s0: number): { lat: number; fim: number } | null {
    const w = c.way;
    let a = s0;
    let b = s0;
    let lo = 1e9;
    let hi = -1e9;
    for (let k = 0; k < 4; k++) {
      const soma = (r: number, f: number, l0: number, l1: number) => {
        if (r > b + 14 || f < a - 6) return;
        a = Math.min(a, r);
        b = Math.max(b, f);
        lo = Math.min(lo, l0);
        hi = Math.max(hi, l1);
      };
      for (const q of bodies) if (Math.abs(q.v) < 1.2) soma((q.s - c.s) * w - (w > 0 ? q.aft : q.fore), (q.s - c.s) * w + (w > 0 ? q.fore : q.aft), q.lat - 1.27 - (q.meia ?? 0), q.lat + 1.27 + (q.meia ?? 0));
      for (const o of this.cars) if (o !== c && (o.hurt || (o.para && o.para.fase !== 'saindo')) && o.v < 1.2) soma((o.s - c.s) * w - o.len / 2, (o.s - c.s) * w + o.len / 2, this.lat(o) - meia(o) - Math.abs(o.skew), this.lat(o) + meia(o) + Math.abs(o.skew));
    }
    if (lo > hi) return null;
    const m = meia(c);
    const cabe = (lat: number): boolean => {
      for (let d = 0; d < b + 12; d += 4) {
        const s = c.s + w * d;
        const p = this.road.wall(s, lat);
        if ((p > 0 && p < Math.abs(lat) + m + 0.25) || this.ocupado?.(s, lat, m + 0.1) || this.road.stops.some((q) => q.kind !== 'trevo' && Math.abs(q.s - s) < (q.half ?? 45))) return false;
      }
      return true;
    };
    const BEIRA = 6.75;
    const dir = w > 0 ? Math.min(-LANE_W, lo - 0.45 - m) : Math.max(LANE_W, hi + 0.45 + m);
    if (Math.abs(dir) + m <= BEIRA && cabe(dir)) return { lat: dir, fim: c.s + w * b };
    // pela outra mão: só sem ninguém vindo, e ninguém parado logo depois
    const esq = w > 0 ? Math.max(-LANE_W, hi + 0.45 + m) : Math.min(LANE_W, lo - 0.45 - m);
    if (Math.abs(esq) + m > BEIRA) return null;
    for (const o of this.cars) if (o.way !== w) {
      const d = (o.s - c.s) * w;
      if (d > -10 && d < b + (o.v < 0.4 ? 26 : 90 + o.v * 11)) return null;
    }
    return cabe(esq) ? { lat: esq, fim: c.s + w * b } : null;
  }
  /** bateu de leve, ou fecharam ele: encosta no acostamento e a pessoa desce */
  encosta(c: One, grave = false): void {
    c.para ??= { fase: 'indo', t: 0, dur: 45 + this.rnd() * 40, grave };
    c.para.grave ||= grave;
    c.passa = c.volta = null;
    c.cede = 0;
    c.alerta = true;
  }
  /** `bodies` = jogador e carretas (0 = quem manda na cena) */
  step(dt: number, quem: Body[]): void {
    let bodies = quem;
    if (this.corpos.length) {
      bodies = this.juntos;
      bodies.length = 0;
      bodies.push(...quem, ...this.corpos);
    }
    const me = bodies[0];
    const { road } = this;
    this.tique++;
    let idx = 0;
    for (const c of this.cars) {
      idx++;
      c.s0 = c.s;
      const w = c.way;
      if (c.hurt) {
        // carro batido: escorrega, roda e fica no acostamento com o alerta ligado
        const f = Math.exp(-dt * 2.4);
        c.v *= Math.exp(-dt * 1.5);
        c.a = 0;
        c.vo *= f;
        c.vk *= f;
        const lat = this.lat(c) + c.vo * dt;
        const p = road.wall(c.s, lat);
        const m = Math.min(p > 0 ? p : 9.5, 9.5) - meia(c);
        if (Math.abs(lat) > m && lat * c.vo > 0) c.vo *= -0.2;
        // a ponta que varre bate na mureta: conta a batida, volta um pouco e gira para ficar ao comprido
        const off1 = c.off + c.vo * dt;
        const pd = this.parede(c, c.s + c.v * w * dt, off1, c.skew + c.vk * dt);
        if (pd > 0) {
          const [qx, qz] = this.quina;
          const ld = Math.sign(-w * LANE_W + off1 + qz * Math.sin(c.skew));
          const vem = (c.vo + c.vk * qz * Math.cos(c.skew)) * ld;
          this.onParede?.(c, qx, qz, Math.hypot(Math.max(0, vem), c.v * 0.35));
          if (c.vo * ld > 0) c.vo *= -0.15;
          if (vem > 0) c.vk *= -0.2;
          c.off -= ld * Math.min(pd, 0.06);
        }
        this.mexe(c, c.s + c.v * w * dt, c.off + c.vo * dt, c.skew + c.vk * dt);
        c.spin += (c.v / c.car.r) * dt;
        c.roll *= f;
        c.alerta = true;
        c.passa = c.volta = null;
        c.para ??= { fase: 'indo', t: 0, dur: 45 + this.rnd() * 40, grave: false };
        // parou de escorregar: o que ainda anda vai sozinho para o acostamento; o que não anda fica
        if (Math.abs(c.v) < 0.25 && Math.abs(c.vo) < 0.25) {
          c.v = Math.max(0, c.v);
          c.para.t += dt;
          if (c.para.grave) c.para.fase = 'parado';
          else if (c.para.t > 1.6) (c.hurt = false), (c.para.t = 0), (c.vo = c.vk = 0);
        }
        this.some(c, me, idx);
        continue;
      }
      c.calma = Math.max(0, c.calma - dt);
      c.mudo = Math.max(0, c.mudo - dt);
      c.lampejo = Math.max(0, c.lampejo - dt);
      const n = this.largas(c.s);
      const base = n > 1 ? -w * (n - 1) * FX : 0;
      const lim = this.limit(c.s);
      road.sample(c.s, O);
      // curva fechada pede menos: aceleração lateral de 2,2 m/s²
      road.sample(c.s + w * 25, O);
      const turn = Math.sqrt(2.2 / Math.max(1e-4, Math.abs(O[4])));
      const give = w < 0 && this.open && c.s > this.open[0] && c.s < this.open[1] ? 1.75 : 0;
      const dv0 = this.desvio.find((q) => q.way === w && c.s > q.a && c.s < q.b);
      const pa = c.passa;
      const fora = pa?.fase === 'indo';
      const pr = c.para;
      if (pr) {
        pr.t += dt;
        if (pr.fase === 'parado' && !pr.grave && !pr.cena && pr.t > pr.dur) (pr.fase = 'saindo'), (pr.t = 0);
        if (pr.fase === 'saindo' && pr.t > 1.5 && this.vaga(c, bodies)) (c.para = null), (c.calma = 25), (c.alerta = false);
      }
      const encostado = !!c.para && Math.abs(c.off + w * (c.car.pesado ? 3.85 : 3.6)) < 0.3;
      if (c.para?.fase === 'indo' && encostado && c.v < 0.1) (c.para.fase = 'parado'), (c.para.t = 0);
      const vt = c.volta;
      const livre = Math.max(4, Math.min(lim * c.k, turn));
      const cabeAli = !c.para || c.para.fase !== 'indo' || encostado || c.off * w < -1 || this.acosta(c);
      /* ---- abrir passagem ---- */
      if (!c.para && !vt) this.passagem(c, bodies, dt, !!dv0 || !!pa);
      // o caminhão de frente comeu um pedaço da faixa: chega para a direita em vez de parar
      let foge = 0;
      if (!c.para && !vt && !pa && !dv0) for (const b of bodies) {
        const d = (b.s - c.s) * w;
        if (b.v * w < -1 && d > -b.fore - c.len && d < 40 + (c.v - b.v * w) * 2.5) foge = Math.max(foge, Math.min(1.7, 1.27 + meia(c) + 0.75 - dl(b, -w * LANE_W + base)));
      }
      const alvo = c.para ? (c.para.fase === 'indo' ? (cabeAli ? -w * (c.car.pesado ? 3.85 : 3.6) : c.off) : c.off) : vt ? vt.lat + w * LANE_W : dv0 ? dv0.off : fora || (pa?.fase === 'desiste' && (pa.de - c.s) * w < c.len / 2 + 2) ? base + w * (n > 1 ? FX : LANE_W * 2 - (pa!.aperta > 0 ? 1.25 : 0)) : c.cede > 0 ? base - w * 2.7 : give || base - w * foge;
      const lado = dv0 || Math.abs(c.off - alvo) > 1.6 ? 2.2 : 1.1;
      const vira = c.para || vt ? 0.45 * c.v : lado * Math.min(1, c.v / 6);
      const vo = Math.max(-vira, Math.min(vira, (alvo - c.off) * (c.para || vt ? 1.6 : 1.2 * Math.min(1, c.v / 6))));
      c.vo += (vo - c.vo) * Math.min(1, dt * 3);
      const gira = (c.vo * w) / Math.max(c.para || vt ? 2.4 : 6, c.v);
      const skew = c.skew + Math.max(-1.2 * dt, Math.min(1.2 * dt, gira - c.skew)) * (Math.abs(gira - c.skew) > 0.15 ? Math.min(1, c.v / 2) : 1);
      const beira = Math.max(0, -w * (c.off - base));
      // caminhão do lado querendo passar: quem é ultrapassado alivia o pé em vez de apostar corrida
      const ladoAlado = w > 0 && !pa && !c.para && !vt && me.v > 6 && dl(me, LANE_W) < 1.9 && me.s + me.fore > c.s - c.len / 2 - 14 && bodies[bodies.length > 1 ? 1 : 0].s < c.s + c.len;
      c.alivia += ((ladoAlado ? 1 : 0) - c.alivia) * Math.min(1, dt * 1.2);
      const v00 = c.para ? (c.para.fase === 'indo' && !encostado ? 4.5 : 0.01) : vt ? 3.4 : fora ? Math.min(Math.max(lim * 1.16, livre), pa!.vl + 7, turn * 1.15) : livre * (1 - 0.2 * Math.min(2.4, beira));
      const v0 = c.alivia > 0.02 ? Math.min(v00, Math.max(6, v00 * (1 - 0.3 * c.alivia))) : v00;
      let gap = 1e3;
      let vl = v0;
      let atras = null as One | Body | null;
      let corpo = false;
      const see = (o: One | Body | null, s: number, back: number, v: number) => {
        const g = (s - c.s) * w - back - c.len / 2;
        if ((s - c.s) * w > 0 && g < gap) {
          gap = Math.max(0.3, g);
          vl = v;
          atras = o;
          corpo = bodies.includes(o as Body) || !!(o as One | null)?.para || !!(o as One | null)?.hurt;
        }
      };
      const aqui = this.lat(c);
      const la = -w * LANE_W + alvo;
      /** está no meu caminho (onde estou ou para onde vou)? */
      const banda = (l: number, larg: number) => Math.abs(l - la) < larg || Math.abs(l - aqui) < larg - 0.3;
      for (const o of this.cars) {
        if (o === c) continue;
        const lo = this.lat(o);
        if (o.way === w) {
          if (vt ? Math.abs(lo - aqui) > meia(o) + meia(c) + 0.2 : !banda(lo, 2.3)) continue;
          // saindo para passar: quem está sendo passado só conta se for encostar
          if (fora && Math.abs(lo - aqui) >= 1.7) continue;
          if (fora && (o.s - c.s) * w - (o.len + c.len) / 2 > 4) continue;
          see(o, o.s, o.len / 2, o.v);
        } else if (o.hurt || o.para) {
          if (Math.abs(lo - aqui) < meia(o) + meia(c) + 0.35 + Math.abs(o.skew)) see(o, o.s, o.len / 2, 0);
        } else if ((o.passa || pa || o.volta || vt) && Math.abs(lo - aqui) < 1.9 && Math.abs(o.s - c.s) < (o.v + c.v) * 2.2) see(o, o.s, o.len / 2 + 6, -o.v);
      }
      // o caminhão conta se estiver na faixa dele (ou atravessado nela)
      for (const b of bodies) {
        if (fora && b.v * w < 0 && Math.abs(b.s - c.s) > (Math.abs(b.v) + c.v) * 2.2) continue;
        if (b.v * w < -1 && !pa && !vt ? Math.min(dl(b, la), dl(b, aqui)) > 1.35 + meia(c) : vt ? dl(b, aqui) > 1.45 + meia(c) : Math.min(dl(b, la), dl(b, aqui) + 0.3) >= 2.5) continue;
        if ((fora && (dl(b, aqui) >= 1.9 || ((b.s - c.s) * w > 0 && b.v * w > 0 && (b.s - c.s) * w - (w > 0 ? b.aft : b.fore) - c.len / 2 > 4)))) continue;
        see(b, b.s, w > 0 ? b.aft : b.fore, dv0 ? 0 : b.v * w);
      }
      for (const q of this.segura) if (q.way === w) see(null, q.s, 1, 0);
      const dv = c.v - vl;
      // uns dois segundos do da frente; parado, 4 m, e 8 m de quem está atravessado ou quebrado
      const amax = c.car.pesado ? (fora ? 1 : 0.8) : fora ? 2 : 1.35 + ((c.k * 57) % 1) * 0.5;
      const want = (vt ? 0.9 : corpo && Math.abs(vl) < 1 ? 8 : 4.2) + Math.max(0, c.v * (vt ? 0.4 : pa?.fase === 'seta' ? 1 : 1.75) + (c.v * dv) / (2 * Math.sqrt(1.4 * 2.6)));
      let a = amax * (1 - (c.v / v0) ** 4 - (gap < 999 ? (want / gap) ** 2 : 0));
      if (pa?.fase === 'desiste' && (pa.de - c.s) * w < c.len / 2 + 5) a = Math.min(a, c.v > pa.vl - 7 ? -5.5 : 0);
      // cada um percebe que abriu um pouco depois do outro
      if (c.v < 0.2 && !vt) {
        if (a > 0) {
          c.reage -= dt;
          if (c.reage > 0) a = 0;
        } else c.reage = 0.7 + ((c.k * 97) % 1) * 1.1;
      }
      c.a += (Math.max(-7.5, Math.min(amax, a)) - c.a) * Math.min(1, dt * 8);
      c.v = Math.max(0, c.v + c.a * dt);
      if (c.v < 0.02 && a <= 0) c.v = Math.max(0, c.v - dt);
      this.mexe(c, c.s + (c.v - this.fecho(c, dt, gap, corpo, bodies, atras, vl)) * w * dt, c.off + c.vo * dt, skew);
      c.spin += (c.v / c.car.r) * dt;
      c.roll += (-c.a * 0.006 - c.roll) * Math.min(1, dt * 5);
      this.ultrapassa(c, bodies, dt, n, gap, vl, livre, !!dv0 || !!c.para || !!c.volta);
      this.sinais(c, me, dt, gap, atras, lim, bodies);
      this.some(c, me, idx);
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (!c.foi) continue;
      c.car.root.visible = false;
      this.cars.splice(i, 1);
      this.vagos.push(c);
    }
  }
  /** pista tapada à frente: alerta, buzina, contorna um de cada vez. Devolve a ré (m/s) para abrir espaço */
  private fecho(c: One, dt: number, gap: number, corpo: boolean, bodies: Body[], atras: One | Body | null, vl: number): number {
    const w = c.way;
    const vt = c.volta;
    if (vt) {
      vt.t += dt;
      if ((c.s - vt.fim) * w > c.len / 2 + 1.5 || vt.t > 60 || (Math.abs(bodies[0].v) > 2.2 && Math.abs(bodies[0].s - c.s) < 60 && dl(bodies[0], this.lat(c)) > 2.4)) (c.volta = null), (c.calma = 12), (c.espera = 0);
      return 0;
    }
    const o = atras as One | null;
    const praca = this.road.stops.some((q) => q.kind !== 'trevo' && Math.abs(q.s - c.s) < (q.half ?? 45) + 60);
    c.trava = !c.para && !praca && !!atras && vl < 1 && (corpo || !!o?.trava) && gap < 30 + c.v * 5;
    if (!c.trava || c.v > 0.5) {
      // liberou depois de esperar: segue na fila, sem sair passando os outros
      if (c.espera > 2 && !c.trava) c.calma = Math.max(c.calma, 14 + this.rnd() * 20);
      if (!c.trava) c.espera = 0;
      return 0;
    }
    c.espera += dt;
    if (c.espera > 7 + ((c.k * 131) % 1) * 9 && this.tique > this.fom && Math.abs(c.s - bodies[0].s) < 90) (this.fom = this.tique + (5 + this.rnd() * 7) * 120), this.buzina(c, c.espera > 40 && this.rnd() < 0.4);
    if (!corpo || this.segura.length) return 0;
    if (c.espera > 10 + ((c.k * 71) % 1) * 8 && c.len < 8 && !this.cars.some((q) => q.volta)) {
      const b = this.brecha(c, bodies, gap + c.len / 2);
      if (b && gap > 5) return (c.volta = { ...b, t: 0 }), 0;
    }
    // encostaram nele: recua se houver lugar atrás
    if (c.espera > 2.5 && gap < 6) {
      for (const q of this.cars) if (q !== c && q.way === w && (c.s - q.s) * w > 0 && (c.s - q.s) * w - (q.len + c.len) / 2 < 4) return 0;
      return 0.9;
    }
    return 0;
  }
  /** dá para sair do acostamento? */
  private vaga(c: One, bodies: Body[]): boolean {
    const w = c.way;
    const minha = -w * LANE_W;
    const ok = (d: number, v: number, l: number) => d > l + 14 || d < -l - 18 - Math.max(0, v) * 5;
    for (const o of this.cars) if (o !== c && o.way === w && !o.para && Math.abs(this.lat(o) - minha) < 2.4 && !ok((o.s - c.s) * w, o.v, (o.len + c.len) / 2)) return false;
    for (const b of bodies) if (dl(b, minha) < 2.6 && !ok((b.s - c.s) * w, b.v * w, (b.fore + b.aft + c.len) / 2)) return false;
    return true;
  }
  /** seta → vai → volta; ou desiste */
  private ultrapassa(c: One, bodies: Body[], dt: number, n: number, gap: number, vl: number, livre: number, preso: boolean): void {
    const w = c.way;
    let p = c.passa;
    if (!p) {
      const quer = !preso && c.cede <= 0 && (!c.car.pesado || n > 1) && gap < 75 && vl > 3 && vl < livre - 1.8 && c.v > 6;
      c.preso = quer ? c.preso + dt : Math.max(0, c.preso - dt * 2);
      if (c.preso < 1.6 || c.calma > 0) return;
      c.calma = 1;
      // um de cada vez
      if (this.cars.some((o) => o !== c && o.way === w && (o.passa || o.volta) && Math.abs(o.s - c.s) < 160)) return;
      const mau = n < 2 && this.rnd() < 0.05;
      if (this.janela(c, bodies, Math.min(Math.max(this.limit(c.s) * 1.16, livre), vl + 7), mau, n)) c.passa = { fase: 'seta', t: 0, ate: J.ate, de: J.de, vl: J.vl, mau, aperta: 0 };
      return;
    }
    p.t += dt;
    const vp = Math.min(Math.max(this.limit(c.s) * 1.16, livre), p.vl + 7);
    if (p.fase === 'seta') {
      if (p.t < (p.mau ? 1.2 : 2.6)) return;
      // olha de novo antes de sair: se alguém ocupou a faixa, desiste
      if (this.janela(c, bodies, vp, p.mau, n) && (J.de - c.s) * w - c.len / 2 > 4) {
        Object.assign(p, { fase: 'indo', t: 0, ate: J.ate, de: J.de, vl: J.vl });
        this.conta.passou++;
        if (p.mau) this.conta.mau++;
      } else {
        c.passa = null;
        c.calma = 5 + this.rnd() * 6;
        this.conta.desistiu++;
      }
      return;
    }
    p.ate += p.vl * w * dt;
    p.de += p.vl * w * dt;
    const outra = -w * LANE_W + (n > 1 ? -w * (n - 1) * FX + w * FX : w * LANE_W * 2);
    // quem vem de frente abre para o acostamento e reclama; quem passa se espreme para o meio
    p.aperta = Math.max(0, p.aperta - dt);
    let ttc = 99;
    if (n < 2 && Math.abs(c.off) > 0.7) for (const o of this.cars) {
      const d = (o.s - c.s) * w - (o.len + c.len) / 2;
      if (o.way === w || d < -o.len - c.len) continue;
      const q = Math.max(0, d) / (o.v + c.v + 0.1);
      ttc = Math.min(ttc, q);
      if (q > 5.5) continue;
      o.cede = Math.max(o.cede, 2.5);
      p.aperta = 1.5;
      if (p.fase === 'desiste' || q < ((p.ate - c.s) * w + c.len / 2 + 9) / Math.max(1.5, c.v - p.vl) + 1) this.buzina(o, true);
    }
    if (p.fase === 'desiste') {
      // voltou para trás de todos
      if ((p.de - c.s) * w > c.len / 2 + 1 && Math.abs(c.off) < 0.5 + (n > 1 ? 99 : 0)) (c.passa = null), (c.calma = 9);
      return;
    }
    // a fila de verdade anda no ritmo dela: refaz a ponta com quem ainda está do lado
    for (const o of this.cars) if (o !== c && o.way === w && Math.abs(this.lat(o) - outra) > 1.9 && Math.abs(o.s - p.ate + (w * o.len) / 2) < 14) (p.ate = o.s + (w * o.len) / 2), (p.vl = o.v);
    for (const b of bodies) if (dl(b, outra) > 1.9 && b.v * w >= 0) {
      const f = b.s + w * (w > 0 ? b.fore : b.aft);
      if (Math.abs(f - p.ate) < 14) (p.ate = f), (p.vl = b.v * w);
    }
    const falta = (p.ate - c.s) * w + c.len / 2 + (p.mau ? 3 : 9);
    if (falta < 0) {
      // passou: volta para a faixa dele com a seta da direita
      c.passa = null;
      c.calma = 14;
      c.preso = 0;
      return;
    }
    const resta = falta / Math.max(1.5, c.v - p.vl);
    let fecha = false;
    for (const b of bodies) {
      const d = (b.s - c.s) * w;
      if (d > -4 && d < 90 && dl(b, outra) < 2.4) fecha = true;
    }
    const cabeca = (p.ate - c.s) * w;
    if ((ttc < resta + 1.8 && cabeca > 9) || (p.t > 24 && cabeca > 4) || (fecha && cabeca > -2)) {
      p.fase = 'desiste';
      this.conta.desistiu++;
    } else if (ttc < resta + 0.6 || (p.mau && ttc < 4)) c.lampejo = 0.5;
  }
  /** farol alto colado atrás: vai para o acostamento, deixa passar e volta */
  private passagem(c: One, bodies: Body[], dt: number, ocupado: boolean): void {
    const me = bodies[0];
    if (c.cede > 0) {
      c.cede -= dt;
      // só volta quando ninguém está do lado nem chegando
      if (c.cede <= 0) for (const b of bodies) {
        const d = (b.s - c.s) * c.way;
        if (dl(b, -c.way * LANE_W) < 2.6 && d > -(b.fore + 16 + (c.way > 0 ? Math.max(0, b.v - c.v) * 3 : 0)) && d < b.aft + c.len / 2 + 5) c.cede = 0.4;
      }
      return;
    }
    if (c.way < 0 || ocupado) return void (c.luz = 0);
    const d = c.s - c.len / 2 - me.s - me.fore;
    const cola = this.farolAlto && d > 0 && d < 80 && Math.abs(me.lat + LANE_W) < 2.4 && me.v > 4 && me.v > c.v - 3;
    c.luz = cola ? c.luz + dt : Math.max(0, c.luz - dt);
    if (c.luz > 2 && this.acosta(c)) (c.cede = 6), (c.luz = 0);
  }
  /** seta, alerta, farol e buzina */
  private sinais(c: One, me: Body, dt: number, gap: number, quem: One | Body | null, lim: number, bodies: Body[]): void {
    const w = c.way;
    const p = c.passa;
    c.seta = c.para ? (c.para.fase === 'saindo' ? 1 : -1) : c.volta ? ((c.volta.lat - this.lat(c)) * w > 0.3 ? 1 : (c.volta.lat - this.lat(c)) * w < -0.3 ? -1 : 0) : p ? (p.fase === 'desiste' ? -1 : 1) : c.cede > 1 ? -1 : c.cede > 0 ? 1 : Math.abs(c.vo) > 0.5 && c.calma > 9 ? -1 : 0;
    // parado na fila de um acontecimento: pisca-alerta
    const fila = this.segura.some((q) => q.way === w && (q.s - c.s) * w > -4 && (q.s - c.s) * w < 420);
    c.alerta = c.para ? c.para.fase !== 'saindo' : c.volta ? false : c.v < 8 && c.trava ? true : c.v < 4 ? c.alerta || fila : c.alerta && c.v < 6;
    if (c.a < -4.6 && gap < 10 && c.v > 3 && quem && bodies.includes(quem as Body)) this.buzina(c, true);
    // de noite: alto sem ninguém à vista, baixo para quem vem e para quem vai na frente
    if (this.noite > 0.35) {
      let perto = false;
      for (const o of this.cars) {
        const d = (o.s - c.s) * w;
        if (d > 0 && d < (o.way === w ? 130 : 230)) perto = true;
      }
      for (const b of bodies) {
        const d = (b.s - c.s) * w;
        if (d > 0 && d < (w > 0 ? 130 : 230)) perto = true;
      }
      c.limpo = perto ? 0 : c.limpo + dt;
      c.alto = c.limpo > 1.2 || (c.louco && w < 0);
      const vem = c.s - me.s;
      if (w < 0 && c.louco && this.farolAlto && vem > 0 && vem < 420) (c.louco = false), (c.alto = false), (c.limpo = -9);
      const d = me.s - c.s;
      if (w < 0 && !c.louco && c.limpo > -5 && this.farolAlto && d < -25 && d > -210 && c.lampejo <= 0 && c.mudo <= 0) (c.lampejo = 1.1), (c.mudo = 3.2);
    } else c.alto = false;
    // jogador na contramão, de cara com ele: buzina longa, luz e acostamento
    if (w < 0 && !c.para && !c.volta && dl(me, LANE_W) < 2.2 && (me.meia ?? 0) < 0.9 && c.s - me.s > 0 && c.s - me.s < 60 + (c.v + me.v) * 2.4 && me.v > 2 && !c.passa && !this.desvio.some((q) => q.way > 0 && me.s > q.a - 40 && me.s < q.b + 40)) {
      this.buzina(c, true);
      c.cede = Math.max(c.cede, 2);
    }
    // trancado atrás do jogador
    const tranca = w > 0 && quem && bodies.includes(quem as Body) && gap < 26 && me.v < lim * 0.4 && !this.segura.some((q) => q.way > 0 && q.s > me.s - 10 && q.s < me.s + 300) && !this.road.stops.some((q) => q.kind !== 'trevo' && Math.abs(q.s - me.s) < (q.half ?? 45) + 30);
    if (tranca) {
      c.preso += dt * 0.6;
      if (c.preso > 5) this.buzina(c, false);
    }
  }
  /** saiu de cena: volta longe à frente ou atrás do morro, nunca na vista (nem de quem olha para trás) */
  private some(c: One, me: Body, i: number): void {
    if (c.uno && !this.passouUno && !c.hurt && c.s > me.s + 4) (this.passouUno = true), this.onUno?.();
    const d = c.s - me.s;
    if (d > this.span * 1.35 || d < -(c.way > 0 && c.v > me.v ? 860 : TRAS + 20)) return this.put(c, me);
    if (d < -170 && (this.tique + i * 5) % 30 === 0 && (c.way < 0 || c.v < me.v) && !enxerga(this.road, me.s, c.s, 7, 4, 70)) this.put(c, me);
  }
  private put(c: One, me: Body): void {
    if (c.extra) return void (c.foi = true);
    // ainda não passou por ninguém: continua com a mesma pintura
    const nova = c.marca < 0 || c.s < me.s;
    if (nova) c.suja.sorteia(this.rnd(), this.rnd(), this.terra(c.s), this.chuva);
    c.k = this.pressa(c.car);
    c.alivia = 0;
    c.louco = this.rnd() < 0.16;
    // parte de quem tem pressa vem de trás e alcança o caminhão
    const tras = c.way > 0 && !c.car.pesado && me.s > TRAS + 260 && me.v < 25 && this.rnd() < 0.5;
    if (tras) c.k = 1.04 + this.rnd() * 0.08;
    // o Uno com escada: de vez em quando vem de trás voando e poda todo mundo
    const uno = !!c.car.escada && me.s > TRAS + 260 && me.v > 8 && this.tique > this.proxUno;
    if (uno) {
      this.proxUno = this.tique + (240 + this.rnd() * 240) * 60;
      this.passouUno = false;
      c.k = 1.62;
    }
    // ele vai sempre no sentido de quem dirige; depois volta para a mão que era dele
    if (uno && c.way < 0) (c.way = 1), (c.volteia = true);
    else if (!uno && c.volteia) (c.way = -1), (c.volteia = false);
    c.uno = uno;
    if (c.car.escada) c.car.escada.visible = c.car.firma!.visible = uno;
    let s = tras || uno ? me.s - TRAS - 40 - this.rnd() * 140 : me.s + this.span + this.rnd() * 180;
    // mais perto só se um morro esconde
    if (!tras && !uno && !this.cars.some((o) => o.passa)) {
      const q = me.s + 280 + this.rnd() * 220;
      if (q < me.s + this.span && [-8, 8].every((e) => !enxerga(this.road, me.s, q + e, 7, 4.5, 70)) && !enxerga(this.road, me.s + 60, q, 7, 4.5, 70)) s = q;
    }
    // só para num lugar livre de todos
    for (let i = 0, andou = true; andou && i < 60; i++) {
      andou = false;
      for (const o of this.cars) if (o !== c && !o.foi && (o.way === c.way || o.passa || o.volta || o.hurt || o.para) && Math.abs(o.s - s) < (o.way === c.way ? 20 : 260) + (o.len + c.len) / 2) (s += tras || uno ? -38 : 42), (andou = true);
    }
    c.s = c.s0 = s;
    c.v = Math.max(4, Math.min(uno ? 38 : 30, this.limit(s) * c.k));
    c.a = 0;
    c.passa = null;
    c.seta = 0;
    c.alerta = c.alto = false;
    c.preso = c.cede = c.lampejo = c.luz = c.limpo = 0;
    c.calma = uno ? 0 : 5;
    // some e volta com outra cor: ninguém percebe que são sempre os mesmos carros
    if (nova) c.marca = this.pinta(c);
    c.car.paint?.(c.uno ? 0xe9e8e2 : c.marca < 0 ? (c.car.br ? corCaminhao(this.rnd()) : fleetColor(this.rnd(), c.car.box)) : CABINE[c.marca]);
    c.off = c.skew = c.vo = c.vk = c.espera = c.reage = 0;
    c.para = c.volta = null;
    c.trava = false;
    if (c.hurt || c.bateu) {
      c.hurt = c.bateu = false;
      c.marca3 = null;
      c.dents.reset();
    }
  }
  /** um baú de empresa conhecida a cada poucos minutos, nunca a mesma duas vezes seguidas */
  private pinta(c: One): number {
    if (!this.marcas || !c.car.bau || this.tique < this.proxMarca || this.cars.some((o) => o !== c && o.marca >= 0 && !o.extra)) return -1;
    if (!this.saco.length) this.saco = Array.from({ length: this.marcas }, (_, i) => i);
    const L = this.saco.length > 1 ? this.saco.filter((i) => i !== this.ultMarca) : this.saco;
    const m = L[Math.floor(this.rnd() * L.length)];
    this.saco.splice(this.saco.indexOf(m), 1);
    this.ultMarca = m;
    this.proxMarca = this.tique + (100 + this.rnd() * 100) * 60;
    return m;
  }
  /** pancada: joga o carro para o lado dele e o tira de circulação. `side` = para que lado sai (+ esquerda da pista) */
  smash(c: One, v: number, side: number): void {
    c.bateu = true;
    // de leve: segue sozinho para o acostamento. Forte: escorrega, roda, e só o muito forte não anda mais
    if (v > 4) {
      c.hurt = true;
      c.vo += side * (v > 14 ? 7 : 2.4 + v * 0.16);
      c.vk += side * c.way * -(0.3 + Math.min(1.9, v * 0.09));
    }
    c.passa = c.volta = null;
    this.encosta(c, v > 14);
  }
  /** tira da frente quem estiver neste trecho (guincho, engarrafamento sem saída) */
  clear(a: number, b: number): void {
    for (const c of this.cars) if (c.s > a && c.s < b) this.put(c, { s: b, lat: 0, v: 0, fore: 0, aft: 0 });
  }
  draw(k: number, from: number, to: number, cam: THREE.Vector3 | null = null, t = 0): void {
    const { lamps } = this;
    lamps.begin();
    this.baus?.begin();
    const pisca = t % 0.76 < 0.4;
    for (const c of this.cars) {
      const s = c.s0 + (c.s - c.s0) * k;
      const { root, wheels } = c.car;
      // na ponta do que se desenha ele cresce do nada: a essa distância são poucos pontos na tela
      const q = Math.min(1, (s - from) / 60, (to - s) / 70);
      root.visible = q > 0.02;
      if (!root.visible) continue;
      root.scale.setScalar(q);
      this.road.sample(s, O);
      const lat = -c.way * LANE_W + c.off;
      root.position.set(O[0] + Math.cos(O[3]) * lat, O[1] - 0.02 + (Math.abs(lat) > HALF ? this.road.ground(s, lat, O[1]) - O[1] : 0), O[2] - Math.sin(O[3]) * lat);
      root.rotation.set(-Math.atan(this.road.grade(s)) * c.way + c.roll, O[3] + (c.way < 0 ? Math.PI : 0) + c.skew, 0, 'YXZ');
      if (Math.abs(lat) + 0.9 > HALF + 0.4) {
        pousa(this.road, root, s, lat, (c.way < 0 ? Math.PI : 0) + c.skew);
        root.rotation.x += c.roll;
      }
      if (c.marca >= 0) this.baus?.put(root, c.marca);
      // a carreta vira no pino e segue a pista: o eixo dela está uns 10 m atrás
      const en = c.car.engate;
      if (en) {
        const h = O[3];
        this.road.sample(s - c.way * (en.len - en.pino), O);
        const d = Math.atan2(Math.sin(O[3] - h), Math.cos(O[3] - h));
        en.g.rotation.y += (Math.max(-0.5, Math.min(0.5, d - c.skew * 0.35)) - en.g.rotation.y) * 0.2;
      }
      const agora = this.tique;
      if (agora - (c.sujaT ?? agora) > 30) c.suja.anda((agora - c.sujaT!) / 60, c.v, this.chuva, this.terra(c.s)), (c.sujaT = agora);
      c.sujaT ??= agora;
      for (const w of wheels) w.rotation.x = c.spin * (w.position.x < 0 ? -1 : 1);
      if (!cam) continue;
      const z = c.car.luz;
      const farol = this.noite > 0.12 && !c.hurt ? Math.min(1, this.noite * 1.6) : 0;
      const alto = c.lampejo > 0 ? c.lampejo % 0.44 > 0.2 : c.alto;
      const f = c.lampejo > 0 && alto ? 1.5 : farol * (alto ? 1.35 : 0.62);
      const freio = c.a < -0.7 || (c.v < 0.4 && !c.hurt);
      for (const e of [1, -1]) {
        lamps.put(root, e * z.x, z.yf, z.zf + 0.05, alto ? 1.7 : 0.6, 0xffeccb, f * q, false, cam);
        lamps.put(root, e * z.x, z.yr, z.zr, freio ? 0.5 : 0.3, 0xff2a14, (freio ? 1 : farol * 0.5) * q, true, cam);
        if (!pisca || !(c.alerta || c.seta === e)) continue;
        lamps.put(root, e * (z.x + 0.08), z.yr, z.zr - 0.02, 0.5, 0xff9a1c, q, true, cam);
        lamps.put(root, e * (z.x + 0.08), z.yf - 0.05, z.zf + 0.02, 0.45, 0xff9a1c, q, false, cam);
      }
    }
    lamps.end();
    this.baus?.end();
  }
}
