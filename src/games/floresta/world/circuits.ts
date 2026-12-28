/* ============================================================
 *  MUNDO — circuitos de "Faísca" (lógica em blocos) + pistões + elevador.
 *
 *  Peças (todas são blocos comuns; o estado ligado/desligado é o próprio
 *  bloco, então o save do mundo já guarda tudo e nada mais é gravado):
 *   - Bateria: fonte sempre ligada.
 *   - Alavanca: fonte que o jogador liga/desliga tocando.
 *   - Botão: fonte que fica ligada 1 s depois do toque.
 *   - Fio: leva a faísca; perde 1 de força por bloco (15 de alcance);
 *     liga com os 4 vizinhos e sobe/desce 1 degrau.
 *   - Repetidor: lê a face MARCADA (a que olha para quem colocou) e
 *     solta força cheia do lado oposto, 0,3 s depois (alonga o fio,
 *     atrasa, e em anel vira pisca-pisca).
 *   - Lâmpada: acende com faísca ao lado.
 *   - Pistão / Pistão Grudento: empurra até 8 blocos pela face marcada;
 *     o grudento puxa o primeiro de volta.
 *   - Elevador: com faísca sobe uma plataforma (até 12 blocos) levando
 *     quem estiver em cima; sem faísca, desce.
 *
 *  Simulação: passo de 0,1 s, só quando algo mudou ou há relógio correndo.
 *  O conjunto de peças é mantido pelos avisos de `note()` (toda troca de
 *  bloco) e por `scan()` nos pedaços que vêm do save.
 * ============================================================ */
import { blockDef, blockNum } from './content/blocks';
import type { BlockWorld } from './content/blocks';
import type { BlockChunk } from './content/blocks/store';

const enum K {
  None = 0,
  Src,
  Lever,
  LeverOn,
  Button,
  ButtonOn,
  Wire,
  WireOn,
  Rep,
  RepOn,
  Lamp,
  LampOn,
  Pist,
  PistOn,
  Arm,
  Elev,
  Rod,
  Plat,
}
interface Comp {
  x: number;
  y: number;
  z: number;
  k: K;
  rot: number;
  /** relógio (botão, repetidor, elevador) */
  t?: number;
  want?: boolean;
  sticky?: boolean;
}
/** frente (face marcada) por rotação — igual ao desenho dos blocos (rotXZ do +Z) */
const FRONT: [number, number][] = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
];
const N6: [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const STEP = 0.1;
const REP_DELAY = 0.3;
const BTN_TIME = 1;
const ELEV_STEP = 0.25;
const ELEV_MAX = 12;
const PUSH_MAX = 8;
const WIRE_MAX = 15;
const CS = 16;

/** itens das peças (para a aba Máquinas do inventário) */
export const CIRCUIT_ITEMS = ['bateria', 'fio', 'alavanca', 'botao', 'lampada_faisca', 'repetidor', 'pistao', 'pistao_cola', 'elevador'];

export interface CircuitHost {
  /** pés do jogador */
  player(): { x: number; y: number; z: number };
  movePlayer(dx: number, dy: number, dz: number): void;
  /** terreno que não é bloco (mundos antigos) ocupa esta célula? */
  blocked?(x: number, y: number, z: number): boolean;
  sound?(kind: 'click' | 'on' | 'off' | 'push' | 'lift'): void;
}

const key = (x: number, y: number, z: number): string => x + ',' + y + ',' + z;

export class Circuits {
  private comps = new Map<string, Comp>();
  private kind: Uint8Array;
  private n: Record<string, number> = {};
  private dirty = false;
  private applying = false;
  private again = false;
  private acc = 0;
  private timers = 0;
  private pw = new Map<string, number>();
  /** braços órfãos a recolher (pistão quebrado estendido) */
  private orphans: [number, number, number][] = [];

  constructor(
    private b: BlockWorld,
    private host: CircuitHost,
  ) {
    const ids: [string, K][] = [
      ['bateria', K.Src],
      ['alavanca', K.Lever],
      ['alavanca_on', K.LeverOn],
      ['botao', K.Button],
      ['botao_on', K.ButtonOn],
      ['fio', K.Wire],
      ['fio_on', K.WireOn],
      ['repetidor', K.Rep],
      ['repetidor_on', K.RepOn],
      ['lampada_faisca', K.Lamp],
      ['lampada_faisca_on', K.LampOn],
      ['pistao', K.Pist],
      ['pistao_on', K.PistOn],
      ['pistao_cola', K.Pist],
      ['pistao_cola_on', K.PistOn],
      ['pistao_braco', K.Arm],
      ['elevador', K.Elev],
      ['elev_haste', K.Rod],
      ['elev_plat', K.Plat],
    ];
    let max = 0;
    for (const [id] of ids) {
      this.n[id] = blockNum(id);
      max = Math.max(max, this.n[id]);
    }
    this.kind = new Uint8Array(max + 1);
    for (const [id, k] of ids) this.kind[this.n[id]] = k;
  }

  get count(): number {
    return this.comps.size;
  }
  private kindOf(num: number): K {
    return num < this.kind.length ? (this.kind[num] as K) : K.None;
  }
  /** é uma peça que o toque liga? (para o texto do botão de usar) */
  usable(num: number): boolean {
    const k = this.kindOf(num);
    return k === K.Lever || k === K.LeverOn || k === K.Button;
  }

  /** pedaço vindo do save: acha as peças dele */
  scan(ch: BlockChunk): void {
    if (!ch.count) return;
    const ids = ch.ids;
    const lim = this.kind.length;
    for (let i = 0; i < ids.length; i++) {
      const num = ids[i];
      if (!num || num >= lim || !this.kind[num]) continue;
      const x = ch.cx * CS + (i % CS);
      const y = ch.cy * CS + ((i / CS) | 0) % CS;
      const z = ch.cz * CS + ((i / (CS * CS)) | 0);
      this.comps.set(key(x, y, z), { x, y, z, k: this.kind[num] as K, rot: ch.meta[i] & 3, sticky: num === this.n.pistao_cola || num === this.n.pistao_cola_on });
      this.dirty = true;
    }
  }

  /** toda troca de bloco passa aqui */
  note(x: number, y: number, z: number, num: number, meta: number): void {
    const kk = key(x, y, z);
    const k = this.kindOf(num);
    const old = this.comps.get(kk);
    if (!k && !old) {
      // bloco comum mexido perto de máquinas: pistão travado/elevador podem destravar
      if (this.comps.size && !this.applying) this.dirty = true;
      return;
    }
    if (old && old.k === K.PistOn && k !== K.PistOn && k !== K.Pist) {
      const f = FRONT[old.rot];
      this.orphans.push([x + f[0], y, z + f[1]]);
    }
    if (k) this.comps.set(kk, { x, y, z, k, rot: meta & 3, t: old && sameFamily(old.k, k) ? old.t : undefined, want: old?.want, sticky: num === this.n.pistao_cola || num === this.n.pistao_cola_on });
    else this.comps.delete(kk);
    if (!this.applying) this.dirty = true;
  }

  /** toque do jogador num bloco: alavanca vira, botão aperta */
  use(x: number, y: number, z: number): boolean {
    const num = this.b.getBlock(x, y, z);
    const k = this.kindOf(num);
    const rot = this.b.store.getMeta(x, y, z);
    if (k === K.Lever) {
      this.b.setBlock(x, y, z, this.n.alavanca_on, rot);
      this.host.sound?.('on');
    } else if (k === K.LeverOn) {
      this.b.setBlock(x, y, z, this.n.alavanca, rot);
      this.host.sound?.('off');
    } else if (k === K.Button) {
      this.b.setBlock(x, y, z, this.n.botao_on, rot);
      const c = this.comps.get(key(x, y, z));
      if (c) c.t = BTN_TIME;
      this.host.sound?.('click');
    } else return k === K.ButtonOn;
    this.dirty = true;
    return true;
  }

  tick(dt: number): void {
    if (!this.comps.size && !this.orphans.length) return;
    this.acc += dt;
    if (this.acc < STEP) return;
    const step = Math.min(this.acc, 0.5);
    this.acc = 0;
    if (!this.dirty && !this.timers && !this.orphans.length) return;
    this.dirty = false;
    this.solve(step);
    if (this.again) {
      this.again = false;
      this.dirty = true;
    }
  }

  /* ------------------------------ solução ------------------------------ */
  private at(x: number, y: number, z: number): Comp | undefined {
    return this.comps.get(key(x, y, z));
  }
  /** esta célula solta faísca para os lados? (fonte ou fio com força) */
  private emits(x: number, y: number, z: number): boolean {
    const c = this.at(x, y, z);
    if (!c) return false;
    if (c.k === K.Src || c.k === K.LeverOn || c.k === K.ButtonOn) return true;
    if (c.k === K.Wire || c.k === K.WireOn) return (this.pw.get(key(x, y, z)) ?? 0) > 0;
    return false;
  }
  /** a célula (x,y,z) recebe faísca de algum vizinho? */
  private fed(x: number, y: number, z: number): boolean {
    for (const [dx, dy, dz] of N6) {
      const ax = x + dx;
      const ay = y + dy;
      const az = z + dz;
      if (this.emits(ax, ay, az)) return true;
      // repetidor ligado apontando para cá
      if (dy === 0) {
        const r = this.at(ax, ay, az);
        if (r && r.k === K.RepOn) {
          const f = FRONT[r.rot];
          if (ax - f[0] === x && az - f[1] === z) return true;
        }
      }
    }
    return false;
  }

  private solve(step: number): void {
    const b = this.b;
    const N = this.n;
    this.applying = true;
    // braços soltos de pistões quebrados
    for (const [x, y, z] of this.orphans) if (b.getBlock(x, y, z) === N.pistao_braco) b.setBlock(x, y, z, 0);
    this.orphans.length = 0;
    // 1) confere as peças (pedaço descarregado/bloco trocado por fora)
    for (const [kk, c] of this.comps) {
      const k = this.kindOf(b.getBlock(c.x, c.y, c.z));
      if (!k) this.comps.delete(kk);
      else c.k = k;
    }
    // 2) força nos fios (largura primeiro a partir das fontes e dos repetidores ligados)
    const pw = this.pw;
    pw.clear();
    const q: Comp[] = [];
    const seed = (x: number, y: number, z: number, p: number): void => {
      const c = this.at(x, y, z);
      if (!c || (c.k !== K.Wire && c.k !== K.WireOn)) return;
      const kk = key(x, y, z);
      if ((pw.get(kk) ?? 0) >= p) return;
      pw.set(kk, p);
      q.push(c);
    };
    for (const c of this.comps.values()) {
      if (c.k === K.Src || c.k === K.LeverOn || c.k === K.ButtonOn) for (const [dx, dy, dz] of N6) seed(c.x + dx, c.y + dy, c.z + dz, WIRE_MAX);
      else if (c.k === K.RepOn) {
        const f = FRONT[c.rot];
        seed(c.x - f[0], c.y, c.z - f[1], WIRE_MAX);
      }
    }
    for (let i = 0; i < q.length; i++) {
      const c = q[i];
      const p = (pw.get(key(c.x, c.y, c.z)) ?? 0) - 1;
      if (p <= 0) continue;
      for (const [dx, dz] of FRONT) for (let dy = -1; dy <= 1; dy++) seed(c.x + dx, c.y + dy, c.z + dz, p);
    }
    // 3) aplica
    let timers = 0;
    const list = [...this.comps.values()];
    for (const c of list) {
      switch (c.k) {
        case K.Wire:
        case K.WireOn: {
          const on = (pw.get(key(c.x, c.y, c.z)) ?? 0) > 0;
          if (on !== (c.k === K.WireOn)) b.setBlock(c.x, c.y, c.z, on ? N.fio_on : N.fio, c.rot);
          break;
        }
        case K.Lamp:
        case K.LampOn: {
          const on = this.fed(c.x, c.y, c.z);
          if (on !== (c.k === K.LampOn)) b.setBlock(c.x, c.y, c.z, on ? N.lampada_faisca_on : N.lampada_faisca, c.rot);
          break;
        }
        case K.ButtonOn: {
          c.t = (c.t ?? BTN_TIME) - step;
          if (c.t <= 0) {
            c.t = undefined;
            b.setBlock(c.x, c.y, c.z, N.botao, c.rot);
            this.again = true;
          } else timers++;
          break;
        }
        case K.Rep:
        case K.RepOn: {
          const f = FRONT[c.rot];
          const ix = c.x + f[0];
          const iz = c.z + f[1];
          let inp = this.emits(ix, c.y, iz);
          if (!inp) {
            const r = this.at(ix, c.y, iz);
            // outro repetidor ligado, em linha, apontando para este
            if (r && r.k === K.RepOn && r.rot === c.rot) inp = true;
          }
          const isOn = c.k === K.RepOn;
          if (inp === isOn) c.t = undefined;
          else {
            if (c.t === undefined || c.want !== inp) {
              c.t = REP_DELAY;
              c.want = inp;
            } else c.t -= step;
            if (c.t <= 0) {
              c.t = undefined;
              b.setBlock(c.x, c.y, c.z, inp ? N.repetidor_on : N.repetidor, c.rot);
              this.again = true;
            } else timers++;
          }
          break;
        }
        case K.Pist:
        case K.PistOn: {
          const on = this.fed(c.x, c.y, c.z);
          if (on && c.k === K.Pist) this.extend(c);
          else if (!on && c.k === K.PistOn) this.retract(c);
          break;
        }
        case K.Elev: {
          const on = this.fed(c.x, c.y, c.z);
          const h = this.elevHeight(c);
          const moving = on ? h < ELEV_MAX && this.free(c.x, c.y + h + 1, c.z) : h > 0;
          if (!moving) {
            c.t = undefined;
            break;
          }
          c.t = (c.t ?? ELEV_STEP) - step;
          if (c.t <= 0) {
            c.t = ELEV_STEP;
            this.elevMove(c, h, on);
          }
          timers++;
          break;
        }
      }
    }
    this.timers = timers;
    this.applying = false;
  }

  /* ------------------------------ pistão ------------------------------ */
  private free(x: number, y: number, z: number): boolean {
    return !this.b.getBlock(x, y, z) && !this.host.blocked?.(x, y, z);
  }
  private pushable(num: number): boolean {
    if (!num) return false;
    const k = this.kindOf(num);
    if (k === K.Arm || k === K.PistOn || k === K.Elev || k === K.Rod || k === K.Plat) return false;
    return blockDef(num).tier < 99;
  }
  private extend(c: Comp): void {
    const b = this.b;
    const f = FRONT[c.rot];
    const chain: [number, number][] = [];
    let x = c.x + f[0];
    let z = c.z + f[1];
    while (b.getBlock(x, c.y, z)) {
      if (!this.pushable(b.getBlock(x, c.y, z)) || chain.length >= PUSH_MAX) return;
      chain.push([x, z]);
      x += f[0];
      z += f[1];
    }
    if (this.host.blocked?.(x, c.y, z)) return;
    for (let i = chain.length - 1; i >= 0; i--) {
      const [cx, cz] = chain[i];
      const num = b.getBlock(cx, c.y, cz);
      const meta = b.store.getMeta(cx, c.y, cz);
      b.setBlock(cx, c.y, cz, 0);
      b.setBlock(cx + f[0], c.y, cz + f[1], num, meta);
    }
    // quem está no caminho vai junto
    const p = this.host.player();
    const n = chain.length + 1;
    const along = (p.x - (c.x + 0.5)) * f[0] + (p.z - (c.z + 0.5)) * f[1];
    const side = Math.abs((p.x - (c.x + 0.5)) * f[1]) + Math.abs((p.z - (c.z + 0.5)) * f[0]);
    if (side < 0.8 && along > 0.5 && along < n + 0.8 && p.y > c.y - 1.7 && p.y < c.y + 0.9) this.host.movePlayer(f[0] * (n + 0.85 - along), 0, f[1] * (n + 0.85 - along));
    b.setBlock(c.x + f[0], c.y, c.z + f[1], this.n.pistao_braco, c.rot);
    b.setBlock(c.x, c.y, c.z, c.sticky ? this.n.pistao_cola_on : this.n.pistao_on, c.rot);
    this.host.sound?.('push');
    this.again = true;
  }
  private retract(c: Comp): void {
    const b = this.b;
    const f = FRONT[c.rot];
    const ax = c.x + f[0];
    const az = c.z + f[1];
    if (b.getBlock(ax, c.y, az) === this.n.pistao_braco) b.setBlock(ax, c.y, az, 0);
    if (c.sticky && !b.getBlock(ax, c.y, az)) {
      const num = b.getBlock(ax + f[0], c.y, az + f[1]);
      if (this.pushable(num)) {
        const meta = b.store.getMeta(ax + f[0], c.y, az + f[1]);
        b.setBlock(ax + f[0], c.y, az + f[1], 0);
        b.setBlock(ax, c.y, az, num, meta);
      }
    }
    b.setBlock(c.x, c.y, c.z, c.sticky ? this.n.pistao_cola : this.n.pistao, c.rot);
    this.host.sound?.('push');
    this.again = true;
  }

  /* ------------------------------ elevador ------------------------------ */
  /** altura atual da plataforma acima da base (0 = recolhida) */
  private elevHeight(c: Comp): number {
    const b = this.b;
    let h = 0;
    while (h < ELEV_MAX && b.getBlock(c.x, c.y + h + 1, c.z) === this.n.elev_haste) h++;
    return b.getBlock(c.x, c.y + h + 1, c.z) === this.n.elev_plat ? h + 1 : h;
  }
  private elevMove(c: Comp, h: number, up: boolean): void {
    const b = this.b;
    const N = this.n;
    const p = this.host.player();
    const onTop = Math.abs(p.x - (c.x + 0.5)) < 0.75 && Math.abs(p.z - (c.z + 0.5)) < 0.75 && Math.abs(p.y - (c.y + h + 1)) < 0.4;
    if (up) {
      if (h > 0) b.setBlock(c.x, c.y + h, c.z, N.elev_haste);
      b.setBlock(c.x, c.y + h + 1, c.z, N.elev_plat);
      if (onTop) this.host.movePlayer(0, c.y + h + 2 - p.y, 0);
    } else {
      b.setBlock(c.x, c.y + h, c.z, 0);
      if (h > 1) b.setBlock(c.x, c.y + h - 1, c.z, N.elev_plat);
      if (onTop) this.host.movePlayer(0, c.y + h - p.y, 0);
    }
    this.host.sound?.('lift');
    this.again = true;
  }
}

function sameFamily(a: K, b: K): boolean {
  const fam = (k: K): number => (k === K.Button || k === K.ButtonOn ? 1 : k === K.Rep || k === K.RepOn ? 2 : k === K.Elev ? 3 : 0);
  return fam(a) !== 0 && fam(a) === fam(b);
}
