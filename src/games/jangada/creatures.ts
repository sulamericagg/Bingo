/* ============================================================
 *  JANGADA BLOOP — bichos (originais, fofos):
 *   - MORDELÃO: tubarão cinza-azulado (corpo do módulo de bichos). Não entra no raso. Dá um tempo de paz no
 *     começo; a 1ª visita é só uma ronda. Depois vem de vez em quando,
 *     abre a boca (aviso), dá poucas mordidas e vai embora sozinho.
 *     Qualquer pancada assusta; algumas e ele foge; com a vida zerada é
 *     derrotado (carne + dente) e só aparece outro bem depois.
 *     Estacas espetam; piso reforçado quebra o dente. Persegue quem nada.
 *   - CAPITÃO BU: fantasminha pirata que chega à noite num barquinho
 *     fantasma e tenta pegar coisas do baú (ou apagar a fogueira).
 *     Uma lançada ou a luz da lanterna e ele foge gritando "uiii!".
 *  A lógica roda no anfitrião/solo; os convidados só recebem a pose.
 * ============================================================ */
import * as THREE from 'three';
import { DECK } from './models';
import { ghostModel, ghostShipModel } from './models';
import type { Tier } from '../../core/quality';
import { sharkModel, type SharkModel } from './shark';

/** água mais rasa que isto: o tubarão não entra (m) */
const SHOAL = 1.15;

export type SharkSt = 'away' | 'circle' | 'approach' | 'bite' | 'flee' | 'hunt' | 'dead';
export const SHARK_ST: SharkSt[] = ['away', 'circle', 'approach', 'bite', 'flee', 'hunt', 'dead'];
/** resultado de uma pancada */
export type SharkHit = '' | 'hurt' | 'flee' | 'dead';

const TAU = Math.PI * 2;
const angTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export interface SharkCtx {
  /** centro da jangada */
  cx: number;
  cz: number;
  /** pisos da beirada: [id, x, z, nx, nz] (nx/nz = para fora) */
  edges(): [number, number, number, number, number][];
  /** quem está nadando: [id, x, y, z] */
  swimmers(): [string, number, number, number][];
  /** mordeu o piso; devolve true se o piso era reforçado (quebra o dente: ele recua) */
  bite(tileId: number, x: number, z: number): boolean | void;
  biteMe(who: string): void;
  waterH(x: number, z: number): number;
  /** fundura do mar ali (m); sem isto, mar aberto */
  depth?(x: number, z: number): number;
  /** chegou (peek = 1ª visita: só ronda, não morde) */
  warn(peek: boolean): void;
  fin(x: number, z: number): void;
  /** foi embora sozinho: cansou / só olhou / espetou nas estacas */
  left?(why: 'tired' | 'look' | 'spike'): void;
  /** estacas perto de (x, z)? true = espetou (e gasta a estaca) */
  spike?(x: number, z: number): boolean;
  wait: [number, number];
  enabled: boolean;
  /** espera entre mordidas em quem nada (s) */
  cd?: number;
  /** vida cheia */
  hp: number;
  /** mordidas por visita */
  bites: number;
  /** pancadas numa visita para fugir */
  fleeHits: number;
  /** depois de derrotado: espera até aparecer outro */
  back: [number, number];
}

/** rede do lança-rede (uma geometria/material para todos) */

export class Shark {
  readonly root: THREE.Group;
  private model: SharkModel;
  private jaw: THREE.Object3D;
  st: SharkSt = 'away';
  x = 40;
  z = 40;
  y = -3;
  yaw = 0;
  hp = 0;
  hpMax = 3;
  timer = 50;
  target: [number, number, number, number, number] | null = null;
  huntId = '';
  /** visitas até hoje (a 1ª é só um passeio de reconhecimento) */
  visits = 0;
  /** nesta visita: só olhando? mordidas que faltam, pancadas levadas */
  peek = false;
  bitesLeft = 0;
  hitsVisit = 0;
  private fleeN = 3;
  private orbitA = 0;
  private biteT = 0;
  private sw = 0;
  private roll = 0;
  /** pancada recente (anima) */
  hurtT = 0;
  chomp = 0;
  /** 0 = Mordelão (fica na jangada) · 1 = tubarão-tigre do mar aberto (maior, mais forte) */
  readonly variant: number;
  /** espera para morder de novo */
  cdT = 0;
  /** preso na rede do lança-rede (s): não anda nem morde */
  netT = 0;
  constructor(tier: Tier, variant = 0) {
    this.variant = variant;
    const m = sharkModel(tier, variant > 0);
    this.root = m.root;
    this.model = m;
    this.jaw = m.jaw;
    this.root.scale.setScalar(variant ? 1.35 : 0.95);
  }
  get maxHp(): number {
    return this.hpMax;
  }
  /** lado do anfitrião */
  sim(dt: number, c: SharkCtx): void {
    // quem simula manda (convidado que virou anfitrião para de seguir a pose antiga)
    this.np = null;
    if (this.netT > 0) {
      // enroscado: fica se debatendo no lugar (o relógio da visita não anda)
      this.netT -= dt;
      if (this.hurtT > 0) this.hurtT -= dt;
      if (this.st === 'away' || this.st === 'dead' || this.st === 'flee') this.netT = 0;
      else {
        this.y = c.waterH(this.x, this.z) - 0.2;
        return;
      }
    }
    this.timer -= dt;
    this.hpMax = c.hp;
    this.fleeN = c.fleeHits;
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.cdT > 0) this.cdT -= dt;
    const fast = this.variant ? 1.25 : 1;
    /** anda para onde está virado sem encalhar: no raso desvia para o lado mais fundo */
    const go = (v: number) => {
      const deep = (a: number, d: number) => c.depth?.(this.x + Math.sin(a) * d, this.z + Math.cos(a) * d) ?? 99;
      if (deep(this.yaw, 2.6) < SHOAL) {
        const l = deep(this.yaw + 0.9, 2.6);
        const r = deep(this.yaw - 0.9, 2.6);
        this.yaw += (l > r ? 1 : -1) * dt * 4.5;
      }
      const nx = this.x + Math.sin(this.yaw) * v * dt;
      const nz = this.z + Math.cos(this.yaw) * v * dt;
      const now = deep(0, 0);
      const nxt = c.depth?.(nx, nz) ?? 99;
      if (nxt >= SHOAL || nxt > now) {
        this.x = nx;
        this.z = nz;
      }
    };
    const sp = (tx: number, tz: number, v: number) => {
      const a = Math.atan2(tx - this.x, tz - this.z);
      this.yaw += angTo(this.yaw, a) * Math.min(1, dt * 3);
      go(v);
      return Math.hypot(tx - this.x, tz - this.z);
    };
    const leave = (why: 'tired' | 'look' | 'spike') => {
      this.st = 'flee';
      this.timer = 6;
      c.left?.(why);
    };
    const swim = c.swimmers();
    switch (this.st) {
      case 'away':
        this.y = -4;
        if (this.timer <= 0 && c.enabled) {
          this.st = 'circle';
          const a = Math.random() * TAU;
          this.x = c.cx + Math.cos(a) * 32;
          this.z = c.cz + Math.sin(a) * 32;
          this.orbitA = a;
          this.visits++;
          // 1ª visita do Mordelão: só ronda (dá tempo de fazer a lança)
          this.peek = !this.variant && this.visits === 1;
          this.timer = this.peek ? 24 : 9 + Math.random() * 6;
          // machucado de outra visita continua (sara um pouquinho); derrotado volta outro, inteiro
          this.hp = this.hp <= 0 ? c.hp : Math.min(c.hp, this.hp + 0.5);
          this.bitesLeft = c.bites;
          this.hitsVisit = 0;
          c.warn(this.peek);
        }
        break;
      case 'circle': {
        this.orbitA += dt * 0.32;
        const R = (this.peek ? 12 : 9) + Math.sin(this.orbitA * 2) * 1.5;
        sp(c.cx + Math.cos(this.orbitA) * R, c.cz + Math.sin(this.orbitA) * R, 3.4);
        this.y = c.waterH(this.x, this.z) - 0.42;
        const near = this.peek ? [] : swim.filter((s) => Math.hypot(s[1] - this.x, s[3] - this.z) < (this.variant ? 30 : 18));
        if (near.length && this.cdT <= 0) {
          this.st = 'hunt';
          this.huntId = near[0][0];
          this.timer = 14;
        } else if (this.timer <= 0) {
          if (this.peek) {
            leave('look');
            break;
          }
          if (this.bitesLeft <= 0 && !this.variant) {
            leave('tired');
            break;
          }
          const e = c.edges();
          if (e.length) {
            this.target = e[Math.floor(Math.random() * e.length)];
            this.st = 'approach';
            this.timer = 14;
          } else this.timer = 5;
        }
        break;
      }
      case 'approach': {
        const t = this.target!;
        const d = sp(t[1] + t[3] * 2.7, t[2] + t[4] * 2.7, 4);
        this.y = c.waterH(this.x, this.z) - 0.42;
        if (d < 3.2 && c.spike?.(t[1] + t[3] * 1.2, t[2] + t[4] * 1.2)) {
          // espetou nas estacas: ai! desiste desta visita
          this.hp = Math.max(1, this.hp - 1);
          this.hurtT = 0.5;
          leave('spike');
          break;
        }
        if (d < 0.6 || this.timer <= 0) {
          this.st = 'bite';
          this.timer = 12;
          // abre a boca antes: dá tempo de bater
          this.biteT = 1.8;
        }
        break;
      }
      case 'bite': {
        const t = this.target!;
        const a = Math.atan2(-t[3], -t[4]);
        this.yaw += angTo(this.yaw, a) * Math.min(1, dt * 5);
        this.x += (t[1] + t[3] * 2.1 - this.x) * Math.min(1, dt * 3);
        this.z += (t[2] + t[4] * 2.1 - this.z) * Math.min(1, dt * 3);
        this.y = c.waterH(this.x, this.z) - 0.02 + Math.sin(this.sw * 9) * 0.05;
        this.biteT -= dt;
        if (this.biteT <= 0) {
          this.biteT = 2.6;
          this.chomp = 1;
          this.bitesLeft--;
          const hard = c.bite(t[0], t[1], t[2]) === true;
          if (hard) {
            // piso reforçado: quebra o dente e recua
            this.hp = Math.max(1, this.hp - 0.5);
            this.hurtT = 0.5;
          }
          if (this.bitesLeft <= 0) {
            leave('tired');
            break;
          }
          // o piso ainda existe? senão escolhe outro; às vezes dá uma volta antes de morder de novo
          if (hard || !c.edges().some((e) => e[0] === t[0]) || Math.random() < 0.5) {
            this.st = 'circle';
            this.timer = 6 + Math.random() * 5;
          }
        }
        if (this.timer <= 0 && this.st === 'bite') {
          this.st = 'circle';
          this.timer = 8;
        }
        break;
      }
      case 'hunt': {
        const s = swim.find((q) => q[0] === this.huntId);
        if (!s || this.timer <= 0) {
          this.st = 'circle';
          this.timer = 6;
          break;
        }
        this.y = Math.min(c.waterH(this.x, this.z) - 0.42, s[2] + 0.4);
        if (this.cdT > 0) {
          // acabou de morder: passa direto, faz a curva e volta
          const a = Math.atan2(s[1] - this.x, s[3] - this.z);
          this.yaw += angTo(this.yaw, a) * Math.min(1, dt * 0.9);
          go(4.2 * fast);
          break;
        }
        const d = sp(s[1], s[3], 4.8 * fast);
        if (d < 1.3) {
          this.chomp = 1;
          c.biteMe(s[0]);
          this.cdT = c.cd ?? 1.6;
          this.timer = Math.max(this.timer, 6);
        }
        break;
      }
      case 'flee': {
        const a = Math.atan2(this.x - c.cx, this.z - c.cz);
        this.yaw += angTo(this.yaw, a) * Math.min(1, dt * 4);
        go(7);
        this.y = c.waterH(this.x, this.z) - 0.6 - Math.max(0, 3 - this.timer) * 0.8;
        if (this.timer <= 0) {
          this.st = 'away';
          this.timer = c.wait[0] + Math.random() * (c.wait[1] - c.wait[0]);
        }
        break;
      }
      case 'dead': {
        // boia de barriga para cima e afunda devagar
        this.y = c.waterH(this.x, this.z) - 0.15 - Math.max(0, 2.5 - this.timer) * 0.9;
        if (this.timer <= 0) {
          this.st = 'away';
          this.hp = 0;
          this.timer = c.back[0] + Math.random() * (c.back[1] - c.back[0]);
        }
        break;
      }
    }
    if (this.st !== 'away' && this.st !== 'bite' && this.st !== 'dead' && Math.random() < dt * 0.6) c.fin(this.x, this.z);
  }
  /** levou uma pancada: machucou / fugiu / foi derrotado */
  hit(dmg: number): SharkHit {
    if (this.st === 'away' || this.st === 'flee' || this.st === 'dead') return '';
    this.hp -= dmg;
    this.hurtT = 0.5;
    this.hitsVisit++;
    if (this.hp <= 0) {
      this.hp = 0;
      this.st = 'dead';
      this.timer = 7;
      return 'dead';
    }
    if (this.hitsVisit >= this.fleeN) {
      this.st = 'flee';
      this.timer = 6;
      return 'flee';
    }
    if (this.st === 'bite' || this.st === 'approach') {
      // levou um susto: larga o piso e dá uma volta
      this.st = 'circle';
      this.timer = 5 + Math.random() * 3;
    } else if (this.st === 'hunt') this.cdT = Math.max(this.cdT, 3);
    return 'hurt';
  }
  get active(): boolean {
    return this.st !== 'away';
  }
  get danger(): boolean {
    return this.st === 'approach' || this.st === 'bite' || this.st === 'hunt';
  }
  /** rondando ou atacando (música de perigo, barbatana) */
  get around(): boolean {
    return this.st !== 'away' && this.st !== 'dead' && this.st !== 'flee';
  }
  /** visual (todos) */
  view(dt: number): void {
    this.sw += dt * (this.st === 'bite' ? 2 : 1);
    if (this.chomp > 0) this.chomp = Math.max(0, this.chomp - dt * 2.5);
    this.root.visible = this.st !== 'away';
    const np = this.np;
    if (np) {
      const k = 1 - Math.exp(-dt * 9);
      this.x += (np[0] - this.x) * k;
      this.y += (np[1] - this.y) * k;
      this.z += (np[2] - this.z) * k;
      this.yaw += angTo(this.yaw, np[3]) * k;
    }
    this.root.position.set(this.x, this.y, this.z);
    const dead = this.st === 'dead';
    const netted = this.netT > 0 && !dead;
    this.model.net.visible = netted;
    if (netted) this.sw += dt * 2.5;
    this.roll += ((dead ? Math.PI : 0) - this.roll) * Math.min(1, dt * 3);
    const hurt = this.hurtT > 0 ? Math.sin(this.hurtT * 40) * 0.25 : 0;
    // de boca aberta antes de morder (aviso)
    const windup = this.st === 'bite' ? 0.35 : 0;
    this.root.rotation.set(this.st === 'bite' ? -0.32 - Math.sin(Math.min(1, this.chomp) * Math.PI) * 0.15 : 0, this.yaw + hurt, this.roll + (dead ? 0 : Math.sin(this.sw * 2.2) * 0.06));
    // nado: onda que corre da barriga para a cauda (mais rápida fugindo; preso na rede só se debate de leve)
    this.model.swim(dead ? 0.9 : this.sw * (this.st === 'flee' ? 12 : 6.5), dead ? 0.35 : netted ? 0.45 : this.st === 'flee' ? 1.25 : 1);
    this.model.hurt(this.hurtT > 0 ? Math.min(1, this.hurtT * 2) : 0);
    this.jaw.rotation.x = Math.sin(Math.min(1, this.chomp) * Math.PI) * 0.6 + (this.st === 'hunt' ? 0.12 : windup);
  }
  pose(): number[] {
    return [Math.round(this.x * 10) / 10, Math.round(this.y * 10) / 10, Math.round(this.z * 10) / 10, Math.round(this.yaw * 100) / 100, SHARK_ST.indexOf(this.st), Math.round(this.chomp * 10) / 10, this.hurtT > 0 ? 1 : 0, Math.round(this.hp * 10) / 10, this.hpMax, this.netT > 0 ? 1 : 0];
  }
  /** convidado: última pose do anfitrião; o bicho anda até ela a cada quadro (sem trancos de 5 Hz nem ficar para trás) */
  private np: number[] | null = null;
  setPose(a: number[]): void {
    const st = SHARK_ST[a[4]] ?? 'away';
    // apareceu agora ou está longe demais: pula direto
    if (!this.np || this.st === 'away' || Math.hypot(a[0] - this.x, a[2] - this.z) > 14) {
      this.x = a[0];
      this.y = a[1];
      this.z = a[2];
      this.yaw = a[3];
    }
    this.np = a;
    this.st = st;
    if (a[5] > this.chomp) this.chomp = a[5];
    if (a[6]) this.hurtT = 0.3;
    if (a[7] !== undefined) this.hp = a[7];
    if (a[8]) this.hpMax = a[8];
    this.netT = a[9] ? 1 : 0;
  }
}

/* ============================== Capitão Bu ============================== */
export type GhostSt = 'none' | 'ship' | 'sneak' | 'steal' | 'escape' | 'scared';
export const GHOST_ST: GhostSt[] = ['none', 'ship', 'sneak', 'steal', 'escape', 'scared'];
export interface GhostCtx {
  cx: number;
  cz: number;
  deckY: number;
  /** alvo: baú [id, x, z] ou fogueira; null = nada */
  target(): [number, number, number, 'chest' | 'fire'] | null;
  steal(id: number, kind: 'chest' | 'fire'): boolean;
  /** luz forte por perto (lampião / lanterna) 0..1 */
  light(x: number, z: number): number;
  giggle(x: number, y: number, z: number): void;
  boo(x: number, y: number, z: number): void;
}
export class Ghost {
  readonly root = new THREE.Group();
  readonly ship: THREE.Group;
  private body: THREE.Mesh;
  private bag: THREE.Mesh;
  st: GhostSt = 'none';
  x = 0;
  y = 0;
  z = 0;
  sx = 0;
  sz = 0;
  yaw = 0;
  timer = 0;
  carrying = false;
  /** quanto já foi iluminado (lanterna) */
  lit = 0;
  private t = 0;
  private tgt: [number, number, number, 'chest' | 'fire'] | null = null;
  constructor() {
    const g = ghostModel();
    this.root.add(g.root);
    this.body = g.body;
    this.bag = g.bag;
    this.ship = ghostShipModel();
    this.root.visible = false;
    this.ship.visible = false;
  }
  /** começa a visita (anfitrião) */
  arrive(cx: number, cz: number): void {
    const a = Math.random() * TAU;
    this.sx = cx + Math.cos(a) * 26;
    this.sz = cz + Math.sin(a) * 26;
    this.x = this.sx;
    this.z = this.sz;
    this.y = 1.2;
    this.st = 'ship';
    this.timer = 3;
    this.carrying = false;
    this.lit = 0;
  }
  sim(dt: number, c: GhostCtx): void {
    if (this.st === 'none') return;
    this.timer -= dt;
    const move = (tx: number, ty: number, tz: number, v: number) => {
      const dx = tx - this.x;
      const dz = tz - this.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01) {
        const k = Math.min(1, (v * dt) / d);
        this.x += dx * k;
        this.z += dz * k;
        this.yaw = Math.atan2(dx, dz);
      }
      this.y += (ty - this.y) * Math.min(1, dt * 2);
      return d;
    };
    const slow = 1 - c.light(this.x, this.z) * 0.6;
    switch (this.st) {
      case 'ship':
        this.y = 1.4;
        if (this.timer <= 0) {
          this.st = 'sneak';
          this.tgt = c.target();
          c.boo(this.x, this.y, this.z);
          if (!this.tgt) {
            this.st = 'escape';
            this.timer = 10;
          }
        }
        break;
      case 'sneak': {
        const t = this.tgt!;
        const d = move(t[1], c.deckY + 0.5, t[2], 1.7 * slow);
        if (d < 0.7) {
          this.st = 'steal';
          this.timer = 2.2;
        }
        if (Math.random() < dt * 0.25) c.giggle(this.x, this.y, this.z);
        break;
      }
      case 'steal':
        this.y = c.deckY + 0.45 + Math.sin(this.t * 6) * 0.05;
        if (this.timer <= 0) {
          const t = this.tgt!;
          this.carrying = c.steal(t[0], t[3]);
          c.giggle(this.x, this.y, this.z);
          this.st = 'escape';
          this.timer = 14;
        }
        break;
      case 'escape': {
        const d = move(this.sx, 1.6, this.sz, 2.4);
        if (d < 1 || this.timer <= 0) {
          this.st = 'none';
        }
        break;
      }
      case 'scared':
        this.y += dt * 3.5;
        this.x += Math.sin(this.yaw) * dt * 4;
        this.z += Math.cos(this.yaw) * dt * 4;
        if (this.timer <= 0) this.st = 'none';
        break;
    }
  }
  /** espantado: true se estava com coisas roubadas (cai na água) */
  scare(fromX: number, fromZ: number): boolean {
    if (this.st === 'none' || this.st === 'scared') return false;
    const had = this.carrying;
    this.st = 'scared';
    this.timer = 3;
    this.yaw = Math.atan2(this.x - fromX, this.z - fromZ);
    this.carrying = false;
    return had;
  }
  get active(): boolean {
    return this.st !== 'none';
  }
  get onRaft(): boolean {
    return this.st === 'sneak' || this.st === 'steal' || this.st === 'escape';
  }
  view(dt: number, wave: (x: number, z: number) => number): void {
    this.t += dt;
    const on = this.st !== 'none';
    this.root.visible = on;
    this.ship.visible = on && this.st !== 'scared';
    if (!on) return;
    this.root.position.set(this.x, this.y + Math.sin(this.t * 2.2) * 0.12, this.z);
    this.root.rotation.y = this.yaw + Math.sin(this.t * 1.3) * 0.15;
    const sc = this.st === 'scared' ? 1 + Math.sin(this.t * 30) * 0.08 : 1;
    this.body.scale.set(sc, sc * (1 + Math.sin(this.t * 4) * 0.04), sc);
    this.bag.visible = this.carrying;
    this.ship.position.set(this.sx, wave(this.sx, this.sz) - 0.1, this.sz);
    this.ship.rotation.y = Math.atan2(this.sx, this.sz) + Math.PI / 2;
    this.ship.rotation.z = Math.sin(this.t * 0.9) * 0.05;
    const mat = this.body.material as THREE.MeshLambertMaterial;
    mat.opacity = 0.55 + Math.sin(this.t * 3) * 0.12 + (this.st === 'scared' ? -0.2 : 0);
  }
  pose(): number[] {
    return [Math.round(this.x * 10) / 10, Math.round(this.y * 10) / 10, Math.round(this.z * 10) / 10, Math.round(this.yaw * 100) / 100, GHOST_ST.indexOf(this.st), this.carrying ? 1 : 0, Math.round(this.sx), Math.round(this.sz)];
  }
  setPose(a: number[]): void {
    const k = 0.35;
    const st = GHOST_ST[a[4]] ?? 'none';
    if (this.st === 'none' && st !== 'none') {
      this.x = a[0];
      this.y = a[1];
      this.z = a[2];
    }
    this.x += (a[0] - this.x) * k;
    this.y += (a[1] - this.y) * k;
    this.z += (a[2] - this.z) * k;
    this.yaw = a[3];
    this.st = st;
    this.carrying = !!a[5];
    this.sx = a[6];
    this.sz = a[7];
  }
}
export { DECK };
