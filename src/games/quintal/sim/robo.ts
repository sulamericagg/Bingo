/* ============================================================
 *  ROBÔ QUE JOGA (puro): anda, corta, recolhe, vende e compra como uma criança apressada mas não perfeita.
 *  Só para medir o equilíbrio (scripts/dev/quintal-robo.mjs).
 * ============================================================ */
import { dirByte, KIND } from './field';
import { grassDrag, handRate, machV, machW, scoopR, toolDef, TOOLS, UPS, walkMul, WALK, type HandDef, type MachDef, type ToolId } from './data';
import { pushOut } from './lots';
import type { Sim } from './sim';

export interface RoboLog {
  t: number;
  what: string;
}
/** `skill` 0.55 = criança de 5 anos; 0.8 = adulto distraído */
export function runRobo(sim: Sim, o: { max: number; skill?: number; log: (l: RoboLog) => void }): void {
  const dt = 0.1;
  const skill = o.skill ?? 0.7;
  const s = sim.s;
  let x = sim.lot.spawn.x;
  let z = sim.lot.spawn.z;
  let t = 0;
  let hit = 0;
  let sel = false;
  let hold = 0;
  const p = { x: 0, z: 0, hit: false };
  let stuck = 0;
  let bad = new Set<number>();
  const fixes: number[] = [];
  const cutter = (act?: string) => act !== 'rastelo' && act !== 'sopro';
  /** canto apertado: larga a máquina e corta à mão um pouco, como gente */
  let manual = 0;
  const best = (): ToolId => {
    let b: ToolId = 'tesourinha';
    for (const d of TOOLS) if (sim.has(d.id) && cutter(d.act) && !(d.mach && manual > 0) && (d.id !== 'rocadeira' || !toolDef(b).mach)) b = d.id;
    return b;
  };
  sim.onEvent = (e) => {
    if (e.e === 'zona') o.log({ t, what: `ÁREA ${sim.lot.zones[e.z].name} +${e.coins}` });
    if (e.e === 'achou') {
      o.log({ t, what: 'achou ' + sim.lot.secrets[e.id].k });
      hold = 2.5;
      fixes.push(e.id);
    }
    if (e.e === 'comprou') o.log({ t, what: `comprou ${e.id} ${e.lvl}` });
  };
  let think = 0;
  let hx = 0;
  let hz = -1;
  let turn = 0;
  while (t < o.max) {
    t += dt;
    sim.tick(dt);
    if (hold > 0) {
      hold -= dt;
      if (hold <= 0) for (const id of fixes.splice(0)) sim.fix(id);
      continue;
    }
    // compra: a melhor ferramenta que der; guarda dinheiro se a próxima está perto
    think -= dt;
    if (think <= 0) {
      think = 3;
      const nt = [...TOOLS].reverse().find((d) => sim.canBuy(d.id) === 'ok' && cutter(d.act));
      const soon = TOOLS.find((d) => sim.canBuy(d.id) === 'caro' && cutter(d.act) && d.price < s.money * 1.35);
      if (nt) (sim.buy(nt.id), (hold = 2));
      else if (!soon) {
        const nu = UPS.filter((u) => sim.canBuy(u.id) === 'ok').sort((a, b) => sim.priceOf(a.id) - sim.priceOf(b.id))[0];
        if (nu) (sim.buy(nu.id), (hold = 1.5));
      }
    }
    if (sim.allDone()) {
      o.log({ t, what: `LOTE PRONTO ${s.lot} (${sim.grade().map((g) => g.k + (g.ok ? '✓' : '✗') + g.v.toFixed(2)).join(' ')})` });
      return;
    }
    manual -= dt;
    let def = toolDef(best());
    const cap = sim.cap(def.mach ? def : null);
    if (s.bag >= cap * 0.98) sel = true;
    let a: { x: number; z: number };
    if (sel) {
      a = sim.lot.bin;
      if (Math.hypot(a.x - x, a.z - z) < 1.9) {
        if (s.bag > 0) (sim.sell(s.bag), (s.bag = 0), (hold = 0.8));
        sel = false;
      }
    } else {
      const f = sim.f;
      const key = (i: number) => ((i / f.nx / 8) | 0) * 4096 + (((i % f.nx) / 8) | 0);
      const pow = def.mach ? 2 : def.pow;
      const easy = (i: number) => (pow > 0 || f.kind[i] !== KIND.cana) && !bad.has(key(i));
      // uma área de cada vez, na ordem
      let n: { x: number; z: number } | null = null;
      for (let q = 1; q < sim.lot.zones.length && !n; q++) if (!sim.st.z.includes(q)) n = f.nearest(x, z, 60, q, easy);
      if (!n) {
        if (sim.has('rocadeira')) def = toolDef('rocadeira');
        bad = new Set();
        n = f.nearest(x, z, 60);
        if (!n) {
          if (s.bag > 0.5) sel = true;
          else hold = 0.5;
          continue;
        }
      }
      a = n;
      // máquina: segue reto enquanto houver mato na frente; senão mira além do fio, para não ciscar
      if (def.mach) {
        const m: MachDef = def;
        const R = m.hw * machW(s.up);
        let ahead = 0;
        for (let d = 0.5; d < 2.2; d += 0.3) for (const w of [-0.7, 0, 0.7]) if (f.heightAt(x + hx * d - hz * w * R, z + hz * d + hx * w * R) > 0.16) ahead++;
        if (ahead > 1 && stuck < 0.3) a = { x: x + hx * 2, z: z + hz * 2 };
        else {
          const L = Math.hypot(a.x - x, a.z - z) || 1;
          const ux = (a.x - x) / L;
          const uz = (a.z - z) / L;
          turn = Math.max(0, 0.5 - 0.5 * (ux * hx + uz * hz)) * (1.3 - skill * 0.6);
          hx = ux;
          hz = uz;
          a = { x: a.x + ux * 1.2, z: a.z + uz * 1.2 };
          if (turn > 0.1) hold = turn;
        }
      }
    }
    let dx = a.x - x;
    let dz = a.z - z;
    const d = Math.hypot(dx, dz) || 1e-4;
    dx /= d;
    dz /= d;
    const gh = sim.f.heightAt(x + dx * 0.4, z + dz * 0.4);
    if (def.mach) {
      const m: MachDef = def;
      const v = m.v * machV(s.up) * grassDrag(gh, true) * (0.55 + 0.4 * skill);
      const st = Math.min(v * dt, sel ? Math.max(0, d - 1.2) : d);
      pushOut(sim.lot, x + dx * st, z + dz * st, m.r, sim.open, p);
      const moved = Math.hypot(p.x - x, p.z - z);
      if (moved > 0.01) s.bag = Math.min(cap, s.bag + sim.apply(['m', x, z, p.x, p.z, m.hw * machW(s.up), dirByte(Math.atan2(dx, dz)), 1]).kg);
      stuck = moved < st * 0.3 ? stuck + dt : 0;
      x = p.x;
      z = p.z;
    } else {
      const h: HandDef = def;
      const reach = Math.max(0.3, h.act === 'setor' ? h.r * 0.75 : h.reach * 0.6);
      if (sel || d > reach) {
        const v = WALK * walkMul(s.up) * grassDrag(gh, false) * (sel ? 1 : 0.8);
        const st = Math.min(v * dt, d - (sel ? 1 : reach) + 0.05);
        pushOut(sim.lot, x + dx * st, z + dz * st, 0.34, sim.open, p);
        stuck = Math.hypot(p.x - x, p.z - z) < st * 0.3 ? stuck + dt : 0;
        x = p.x;
        z = p.z;
      } else stuck = 0;
      if (!sel && d <= reach + 0.2) {
        hit += dt * h.rate * handRate(s.up) * skill;
        while (hit >= 1) {
          hit--;
          // pontaria de criança: erra um pouco
          const j = (1 - skill) * 0.35;
          const ax = a.x + (Math.random() - 0.5) * j + dx * h.r * 0.4;
          const az = a.z + (Math.random() - 0.5) * j + dz * h.r * 0.4;
          if (h.act === 'setor') sim.apply(['s', x, z, Math.atan2(dx, dz), 0.25, h.r, h.half!, h.pow]);
          else sim.apply(['d', ax, az, h.r, h.pow]);
        }
      }
    }
    // recolhe andando
    if (s.bag < cap) s.bag += sim.apply(['p', x, z, scoopR(s.up), Math.min(cap - s.bag, 60 * dt)]).kg;
    if (stuck > 1.2) {
      stuck = 0;
      // contorna: dá um passo de lado e esquece esse canto por enquanto
      const sgn = Math.random() < 0.5 ? 1 : -1;
      for (let k = 0; k < 12; k++) {
        pushOut(sim.lot, x + dz * sgn * 0.3 - dx * 0.05, z - dx * sgn * 0.3 - dz * 0.05, 0.4, sim.open, p);
        x = p.x;
        z = p.z;
        t += 0.1;
      }
      if (def.mach) manual = 9;
      else if (!sel) bad.add(((sim.f.iz(a.z) / 8) | 0) * 4096 + ((sim.f.ix(a.x) / 8) | 0));
    }
  }
}
