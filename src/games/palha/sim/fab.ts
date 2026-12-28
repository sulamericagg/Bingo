/* ============================================================
 *  PALHEIRO MALUCO — a fábrica: esteiras e máquinas numa grade de 1 m.
 *  Passo fixo, sem sorteio. O dono e os convidados rodam a mesma conta; só o dono paga e sorteia achados.
 *  Um "lote" (Lot) é um montinho que anda: k = tipo (data.LOT_VAL), n = fios, s = caminho andado na peça (0..len).
 * ============================================================ */
import { LOT_VAL, MACH, MOUTH_CELL, type MachId, type Stats } from '../data';

export const FW = 24;
export const FD = 18;
export const DX = [1, 0, -1, 0];
export const DZ = [0, 1, 0, -1];
export interface Lot {
  k: number;
  n: number;
  s: number;
  /** direção em que entrou na peça (0..3) */
  f: number;
}
export interface Part {
  id: number;
  k: MachId;
  gx: number;
  gz: number;
  /** 0 = +x · 1 = +z · 2 = −x · 3 = −z */
  r: number;
  /** fios guardados */
  b: number;
  /** relógio da máquina (0..1 da batelada, ou s até a próxima ação) */
  t: number;
  lots: Lot[];
  /** turbo até (s do mundo): galinha do gerador */
  tb: number;
}
export type PartSave = [number, string, number, number, number, number, number, number, number[]];

const GAP = 0.32;
const cellOf = (gx: number, gz: number): number => (gx < 0 || gz < 0 || gx >= FW || gz >= FD ? -1 : gz * FW + gx);
export const cellsOf = (k: MachId, gx: number, gz: number, r: number): [number, number][] => (MACH[k].len === 2 ? [[gx, gz], [gx + DX[r], gz + DZ[r]]] : [[gx, gz]]);
export const MOUTH_C = cellOf(MOUTH_CELL.gx, MOUTH_CELL.gz);

export class Factory {
  parts: Part[] = [];
  readonly occ = new Map<number, Part>();
  /** lotes na esteira da vovó (s 0..1) */
  sell: Lot[] = [];
  use = 0;
  gen = 0;
  /** 0..1 — energia que chega */
  power = 1;
  /** vista: a máquina acabou uma batelada / engoliu */
  onMake: ((p: Part) => void) | null = null;

  reindex(): void {
    this.occ.clear();
    for (const p of this.parts) for (const [x, z] of cellsOf(p.k, p.gx, p.gz, p.r)) this.occ.set(cellOf(x, z), p);
  }
  at(gx: number, gz: number): Part | undefined {
    return this.occ.get(cellOf(gx, gz));
  }
  count(k: MachId): number {
    let n = 0;
    for (const p of this.parts) if (p.k === k) n++;
    return n;
  }
  add(p: Part): void {
    this.parts.push(p);
    this.reindex();
  }
  remove(id: number): Part | null {
    const i = this.parts.findIndex((p) => p.id === id);
    if (i < 0) return null;
    const [p] = this.parts.splice(i, 1);
    this.reindex();
    return p;
  }

  private energy(now: number): void {
    let use = 0;
    let gen = 0;
    for (const p of this.parts) {
      const e = MACH[p.k].en;
      if (e > 0) use += e;
      else if (e < 0) gen += -e * (p.tb > now ? 2 : 1);
    }
    this.use = use;
    this.gen = gen;
    this.power = use <= 0 ? 1 : Math.min(1, gen / use);
  }
  /** há lugar na peça para um lote entrar em s? */
  private room(p: Part, s: number): boolean {
    for (const l of p.lots) if (Math.abs(l.s - s) < GAP) return false;
    return true;
  }

  /** anda dt segundos; `sold` recebe o lote que chegou ao caixa, `sift` o que passou na peneira */
  step(dt: number, now: number, st: Stats, sellT: number, sold: ((l: Lot) => void) | null, sift: ((p: Part, n: number) => void) | null): void {
    this.energy(now);
    // caixa
    for (let i = this.sell.length - 1; i >= 0; i--) {
      const l = this.sell[i];
      l.s += dt / sellT;
      if (l.s >= 1) {
        this.sell.splice(i, 1);
        sold?.(l);
      }
    }
    const v = st.belt * dt;
    for (const p of this.parts) {
      const M = MACH[p.k];
      const pw = M.en > 0 ? this.power : 1;
      const len = M.len;
      const lots = p.lots;
      // da frente para trás: cada um respeita o da frente
      if (lots.length > 1) lots.sort((a, b) => b.s - a.s);
      let front = Infinity;
      for (let i = 0; i < lots.length; i++) {
        const l = lots[i];
        let lim = front - GAP;
        const gate = len * 0.45;
        const eats = !!M.in && M.in.includes(l.k) && l.f >= 0;
        if (eats && l.s <= gate) {
          if (l.s + v >= gate) {
            if (p.b < M.batch! * 2.5) {
              p.b += l.n;
              lots.splice(i--, 1);
              continue;
            }
            lim = Math.min(lim, gate);
          }
        } else if (p.k === 'pen' && l.s < gate && l.s + v * pw >= gate) sift?.(p, l.n);
        if (l.s + v >= len && front === Infinity) {
          if (this.pass(p, l)) {
            lots.splice(i--, 1);
            continue;
          }
          lim = Math.min(lim, len);
        }
        l.s = Math.max(l.s, Math.min(l.s + v, lim));
        front = l.s;
      }
      // transforma
      if (M.batch) {
        const batch = Math.min(M.batch * st.mach, Math.max(M.batch, p.b));
        if (p.b >= M.batch) {
          p.t += (dt / M.t!) * pw;
          if (p.t >= 1 && this.room(p, len * 0.55)) {
            const n = Math.floor(batch);
            p.t = 0;
            p.b -= n;
            lots.push({ k: M.out!, n, s: len * 0.55, f: -1 });
            this.onMake?.(p);
          } else if (p.t > 1) p.t = 1;
        } else p.t = Math.max(0, p.t - dt);
      } else if (p.k === 'plat' || p.k === 'garra' || p.k === 'asp') {
        const s0 = p.k === 'plat' ? 1 : 0.3;
        if (p.b >= 1 && this.room(p, s0)) {
          const n = Math.min(p.b, Math.max(12, Math.ceil(p.b / 14), p.k === 'plat' ? 0 : 60));
          p.b -= n;
          lots.push({ k: 0, n: Math.floor(n), s: s0, f: -1 });
        }
      }
    }
  }

  /** passa o lote para a peça da frente (ou para a boca da esteira da vovó) */
  private pass(p: Part, l: Lot): boolean {
    const c = cellsOf(p.k, p.gx, p.gz, p.r);
    const [cx, cz] = c[c.length - 1];
    const nx = cx + DX[p.r];
    const nz = cz + DZ[p.r];
    if (cellOf(nx, nz) === MOUTH_C) {
      this.sell.push({ k: l.k, n: l.n, s: 0, f: 0 });
      return true;
    }
    const q = this.at(nx, nz);
    if (!q || q === p) return false;
    if (q.k === 'est') {
      if (q.r === (p.r + 2) % 4) return false;
    } else {
      if (q.k === 'garra' || q.k === 'asp' || q.k === 'ger' || q.k === 'scan' || q.k === 'sep') return false;
      // máquina só recebe por trás
      if (q.r !== p.r || q.gx !== nx || q.gz !== nz) return false;
    }
    for (const o of q.lots) if (o.s < GAP) return false;
    q.lots.push({ k: l.k, n: l.n, s: 0, f: p.r });
    return true;
  }

  save(): PartSave[] {
    return this.parts.map((p) => [p.id, p.k, p.gx, p.gz, p.r, Math.round(p.b), Math.round(p.t * 100) / 100, Math.round(p.tb), p.lots.flatMap((l) => [l.k, l.n, Math.round(l.s * 100) / 100, l.f])]);
  }
  load(a: PartSave[] | undefined): void {
    this.parts = [];
    for (const s of a ?? []) {
      if (!Array.isArray(s) || !(s[1] in MACH)) continue;
      const lots: Lot[] = [];
      const f = s[8] ?? [];
      for (let i = 0; i + 3 < f.length; i += 4) lots.push({ k: Math.min(LOT_VAL.length - 1, f[i]), n: f[i + 1], s: f[i + 2], f: f[i + 3] });
      this.parts.push({ id: s[0], k: s[1] as MachId, gx: s[2], gz: s[3], r: s[4] & 3, b: s[5] || 0, t: s[6] || 0, tb: s[7] || 0, lots });
    }
    this.reindex();
  }
}
