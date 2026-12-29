/* ============================================================
 *  NOITES · RESGATE — bebê longe da base, numa jaula guardada por lobos.
 *
 *  Etapas de cada bebê (Baby.q):
 *    0  seguir as pegadas até a PLACA (1ª pista; lá tem uma cesta com carne)
 *    1  achar o BAÚ DA CHAVE (minijogo) → ganha a chave
 *    2  ir até a TOCA e abrir a JAULA (minijogo) — só com o lobo longe/ocupado
 *    3  jaula aberta: pegar o bebê e levar para a fogueira
 *
 *  Lobo (estratégia, sem violência): carne distrai (come e tira uma soneca),
 *  fogo/luz espanta (tocha no chão, fogueira extra, sinalizador), martelo de
 *  travesseiro faz fugir depois de 3 marteladas. Só roda no anfitrião.
 * ============================================================ */
import type { LightSrc, Player, Sim } from './sim';

export const enum WS {
  Guard = 0,
  Chase = 1,
  Eat = 2,
  Nap = 3,
  Flee = 4,
  Stun = 5,
  Gone = 6,
}
export interface Wolf {
  id: number;
  /** índice da toca/bebê */
  b: number;
  x: number;
  z: number;
  yaw: number;
  st: WS;
  /** cronômetro do estado */
  t: number;
  hp: number;
  /** espera entre mordidas */
  cd: number;
  tx: number;
  tz: number;
  /** bote armado: segundos até a mordida valer */
  wind?: number;
}
export const WOLF = { see: 10, leash: 26, run: 4.1, walk: 1.5, bite: 1.25, hp: 3, eat: 14, nap: 8, guardR: 5, gone: 80, smell: 13 };

export class Rescue {
  wolves: Wolf[] = [];
  private nid = 1;
  constructor(private sim: Sim) {
    this.reset();
  }
  /** um bando por toca de bebê ainda não resgatado */
  reset(): void {
    const s = this.sim;
    this.wolves = [];
    s.w.dens.forEach((d, b) => {
      if (s.babies[b]?.st === 2) return;
      for (let i = 0; i < d.wolves; i++) {
        const a = (i / d.wolves) * Math.PI * 2 + b;
        this.wolves.push({ id: this.nid++, b, x: d.x + Math.cos(a) * 3.2, z: d.z + Math.sin(a) * 3.2, yaw: a, st: WS.Guard, t: 1 + i, hp: WOLF.hp, cd: 0, tx: d.x, tz: d.z });
      }
    });
  }
  /** tem lobo acordado de guarda perto da jaula? (trava o cadeado) */
  guarded(b: number): boolean {
    const d = this.sim.w.dens[b];
    // jaula dentro de uma luz parada (tocha no chão, lampião, sinalizador): lobo nenhum chega perto.
    // Tocha na mão só afasta o lobo de quem segura; para abrir a jaula é preciso deixar a luz no chão.
    if (this.sim.fixedLights().some((l) => Math.hypot(l.x - d.x, l.z - d.z) < Math.max(l.r, 3.2))) return false;
    return this.wolves.some((w) => w.b === b && (w.st === WS.Guard || w.st === WS.Chase || w.st === WS.Flee || w.st === WS.Stun) && Math.hypot(w.x - d.x, w.z - d.z) < WOLF.guardR);
  }

  /* ------------------------------ ações do jogador ------------------------------ */
  /** olhar a placa (1ª pista): mostra o caminho do baú e solta a cesta de carne */
  clue(p: Player, b: number): void {
    const s = this.sim;
    const baby = s.babies[b];
    const d = s.w.dens[b];
    if (!baby || !d || baby.st !== 0 || baby.q !== 0 || Math.hypot(d.c1.x - p.x, d.c1.z - p.z) > 4.5) return;
    baby.q = 1;
    s.pop({ meat: 1 + d.wolves }, d.c1.x, d.c1.z, 0.1, 0.7);
    s.ev('clue', { p: p.id, n: b, x: d.c1.x, z: d.c1.z });
  }
  /** minijogo resolvido (st 1 = baú da chave, 2 = jaula) */
  solved(p: Player, b: number, st: number): void {
    const s = this.sim;
    const baby = s.babies[b];
    const d = s.w.dens[b];
    if (!baby || !d || baby.st !== 0) return;
    if (st === 1 && baby.q === 1 && Math.hypot(d.c2.x - p.x, d.c2.z - p.z) < 5) {
      baby.q = 2;
      s.ev('key', { p: p.id, n: b, x: d.c2.x, z: d.c2.z });
    } else if (st === 2 && baby.q === 2 && Math.hypot(d.x - p.x, d.z - p.z) < 5) {
      if (this.guarded(b)) return void s.ev('need', { p: p.id, i: 'wolf' });
      baby.q = 3;
      s.ev('cage', { p: p.id, n: b, x: d.x, z: d.z });
    }
  }
  /** martelada de travesseiro: empurra, atordoa e, na 3ª, o lobo foge ganindo */
  bonk(p: Player, fx: number, fz: number): boolean {
    let hit = false;
    for (const w of this.wolves) {
      if (w.st === WS.Gone) continue;
      const dx = w.x - p.x;
      const dz = w.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.7 || (dx * fx + dz * fz) / (d || 1) < 0.15) continue;
      hit = true;
      w.hp--;
      w.wind = 0; // a travesseirada desmancha o bote
      [w.x, w.z] = this.sim.collide(w.x + (dx / (d || 1)) * 2.2, w.z + (dz / (d || 1)) * 2.2, 0.5);
      if (w.hp <= 0) {
        w.st = WS.Gone;
        w.t = WOLF.gone;
        this.sim.ev('wolfrun', { x: w.x, z: w.z, p: p.id, n: w.id });
      } else {
        w.st = WS.Stun;
        w.t = 1.3;
        w.cd = Math.max(w.cd, 2); // levou travesseirada: não morde logo em seguida
        this.sim.ev('wolfhit', { x: w.x, z: w.z, p: p.id, n: w.id });
      }
    }
    return hit;
  }
  /** recompensa com peso: materiais no baú, corações cheios para todos e fogueira reforçada */
  reward(n: number): string {
    const s = this.sim;
    const gift: Record<string, number> = { spark: 2 + n, scrap: 2 + n, wood: 4 };
    if (n >= 2) gift.coal = 2;
    if (n >= 4) gift.battery = 1;
    for (const k in gift) s.addStash(k, gift[k]);
    for (const p of s.players) p.hearts = Math.max(p.hearts, 5);
    s.fire.fuel = Math.min(s.fire.max, s.fire.fuel + 40);
    return Object.keys(gift)
      .map((k) => `${k}:${gift[k]}`)
      .join(',');
  }

  /* ------------------------------ passo ------------------------------ */
  step(dt: number, L: LightSrc[]): void {
    const s = this.sim;
    for (const w of this.wolves) {
      const den = s.w.dens[w.b];
      const baby = s.babies[w.b];
      w.cd = Math.max(0, w.cd - dt);
      w.t -= dt;
      if (baby.st === 2 && w.st !== WS.Gone) {
        w.st = WS.Gone; // bebê resgatado: a matilha vai embora de vez
        w.t = 1e9;
      }
      if (w.st === WS.Gone) {
        if (w.t <= 0) {
          // volta descansado para a toca
          [w.x, w.z, w.hp, w.st, w.t] = [den.x + 3, den.z + 3, WOLF.hp, WS.Guard, 1];
          s.ev('wolfback', { x: w.x, z: w.z, n: w.id });
        }
        continue;
      }
      if (w.st === WS.Stun || w.st === WS.Eat || w.st === WS.Nap) {
        if (w.t > 0) continue;
        if (w.st === WS.Eat) {
          w.st = WS.Nap;
          w.t = WOLF.nap;
          s.ev('wolfnap', { x: w.x, z: w.z, n: w.id });
          continue;
        }
        w.st = WS.Guard;
        w.t = 0.5;
      }
      // 1) luz/fogo espanta: sai de perto da fonte de luz
      let fl: LightSrc | null = null;
      let fd = 1e9;
      for (const l of L) {
        const d = Math.hypot(l.x - w.x, l.z - w.z);
        const keep = Math.max(l.r, 3.2) + 1.5;
        if (d < keep && d - keep < fd) (fd = d - keep), (fl = l);
      }
      if (fl) {
        if (w.st !== WS.Flee) s.ev('wolfflee', { x: w.x, z: w.z, n: w.id });
        w.st = WS.Flee;
        w.t = 1.2;
        const d = Math.hypot(w.x - fl.x, w.z - fl.z) || 1;
        this.move(w, w.x + ((w.x - fl.x) / d) * 3, w.z + ((w.z - fl.z) / d) * 3, 5.2, dt);
        continue;
      }
      if (w.st === WS.Flee) {
        if (w.t > 0) continue;
        w.st = WS.Guard;
      }
      // 2) carne no chão: vai comer (distração)
      let meat = null as (typeof s.loot)[number] | null;
      let md = WOLF.smell;
      for (const l of s.loot) {
        if (l.k !== 'meat' || !l.rest || l.d > 0) continue;
        const d = Math.hypot(l.x - w.x, l.z - w.z);
        if (d < md) (md = d), (meat = l);
      }
      if (meat) {
        if (md < 1) {
          if (--meat.n <= 0) s.loot = s.loot.filter((q) => q !== meat);
          w.st = WS.Eat;
          w.t = WOLF.eat;
          s.ev('wolfeat', { x: w.x, z: w.z, n: w.id });
        } else this.move(w, meat.x, meat.z, WOLF.run, dt);
        continue;
      }
      // 3) alguém perto da toca (ou levando o bebê embora): persegue e morde
      let tg: Player | null = null;
      let td = 1e9;
      for (const p of s.players) {
        if (p.faint > 0 || p.safeT > 0 || p.seat >= 0) continue;
        const carrying = p.carry === w.b;
        const d = Math.hypot(p.x - w.x, p.z - w.z);
        const dDen = Math.hypot(p.x - den.x, p.z - den.z);
        if (d > (carrying ? 22 : WOLF.see) || dDen > (carrying ? 60 : WOLF.leash) || Math.hypot(p.x, p.z) < s.fireR() + 2) continue;
        if (d < td) (td = d), (tg = p);
      }
      if (tg) {
        if (w.st !== WS.Chase) {
          s.ev('wolfsee', { x: w.x, z: w.z, n: w.id, p: tg.id });
          w.cd = Math.max(w.cd, 0.8); // rosna antes: dá tempo de reagir
        }
        w.st = WS.Chase;
        if (w.wind) {
          // bote no ar: a boca chega em 0,3 s; quem saiu da frente escapa
          w.wind = Math.max(0, w.wind - dt);
          if (td > 0.9) this.move(w, tg.x, tg.z, WOLF.run * 1.25, dt);
          if (w.wind) continue;
          w.cd = [4.2, 2.8, 2.2][s.diff] ?? 2.8; // no Fácil o lobo demora mais para morder de novo
          w.st = WS.Stun; // recua um instante depois do bote (dá tempo de reagir)
          w.t = 0.9;
          if (td > WOLF.bite + 0.35) continue;
          s.hurt(tg, 'wolf');
          s.ev('wolfbite', { x: tg.x, z: tg.z, n: w.id, p: tg.id });
        } else if (td < WOLF.bite + 0.25 && w.cd <= 0) {
          w.wind = 0.3;
          s.ev('lunge', { x: w.x, z: w.z, n: w.id, i: 'w' });
        } else if (td > 0.9) this.move(w, tg.x, tg.z, WOLF.run, dt);
        continue;
      }
      // 4) de guarda: ronda em volta da jaula
      w.st = WS.Guard;
      if (w.t <= 0 || Math.hypot(w.tx - w.x, w.tz - w.z) < 0.5) {
        const a = s.r() * Math.PI * 2;
        const r = 2.4 + s.r() * 2;
        [w.tx, w.tz, w.t] = [den.x + Math.cos(a) * r, den.z + Math.sin(a) * r, 2 + s.r() * 3];
      }
      this.move(w, w.tx, w.tz, Math.hypot(w.x - den.x, w.z - den.z) > 8 ? WOLF.run : WOLF.walk, dt);
    }
  }
  private move(w: Wolf, tx: number, tz: number, sp: number, dt: number): void {
    const dx = tx - w.x;
    const dz = tz - w.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    const k = Math.min(1, (sp * dt) / d);
    [w.x, w.z] = this.sim.collide(w.x + dx * k, w.z + dz * k, 0.45);
    const want = Math.atan2(dx, dz);
    w.yaw += Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw)) * Math.min(1, dt * 10);
  }
}
