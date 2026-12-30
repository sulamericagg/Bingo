/* A suspensão sem desenhar: lombada de 8 cm a 10, 20, 40 e 60 km/h, vazio e carregado, toco a tritrem; parado, 20 quadros por segundo, custo, e a prova
 * de que o caminho não muda.   npx esbuild scripts/dev/balanco.ts --bundle --platform=node --format=esm --loader:.webp=empty --loader:.woff2=empty --loader:.css=empty --define:import.meta.env='{}' --outfile=/tmp/b.mjs && node /tmp/b.mjs [csv] */
import './semtela';
import { writeFileSync } from 'node:fs';
import { Feel, STEP, type FeelRoad } from '../../src/3d/vehicle/feel';
import { CHASSIS } from '../../src/3d/vehicle/kit/chassis';
import { type CartKind, rideOf } from '../../src/3d/vehicle/ride';
import { Rig } from '../../src/3d/vehicle/rig';
import type { Susp } from '../../src/3d/vehicle/susp';

export const LOMBADA = { s: 60, len: 1.5, h: 0.08 };
const lomb = (s: number) => { const x = (s - LOMBADA.s) / (LOMBADA.len / 2); return Math.abs(x) < 1 ? LOMBADA.h * (1 - x * x) : 0; };
const reta = (relevo = true): FeelRoad => ({ half: 5.6, project: (x, z, _g, o) => ((o.s = z), (o.lat = x)), sample: (s, o) => ((o[0] = o[1] = o[3] = o[4] = 0), (o[2] = s)), grade: () => 0, ground: () => 0, relevo: relevo ? { perto: (s, d) => Math.abs(s - LOMBADA.s) < LOMBADA.len / 2 + d + 0.1, at: lomb } : null });
type Caso = { nome: string; ch: keyof typeof CHASSIS; sus?: [string, string]; carts: { kind: CartKind; len: number; z: number[]; hook?: number; r?: number }[]; load: number };
const g3 = [1.3, 0, -1.3], g2 = [0.62, -0.62];
export const CASOS: Caso[] = [
  { nome: 'toco, 2 eixos', ch: 'toco', carts: [], load: 6 },
  { nome: 'cavalo solto, 3', ch: 'avancado', carts: [], load: 0 },
  { nome: 'graneleira, 6', ch: 'avancado', carts: [{ kind: 'graneleira', len: 10.5, z: g3 }], load: 30 },
  { nome: 'tanque, 6', ch: 'tita', carts: [{ kind: 'tanque', len: 10.4, z: g3 }], load: 28 },
  { nome: 'prancha, 6', ch: 'bicudo', carts: [{ kind: 'prancha', len: 11, z: [1, 0, -1], r: 0.4 }], load: 26 },
  { nome: 'rebaixado, 6', ch: 'caixote', sus: ['-10', '-10'], carts: [{ kind: 'graneleira', len: 10.5, z: g3 }], load: 30 },
  { nome: 'arqueado, 6', ch: 'vovo', sus: ['0', '42'], carts: [{ kind: 'graneleira', len: 10.5, z: g3 }], load: 30 },
  { nome: 'bitrem, 7', ch: 'avancado', carts: [{ kind: 'graneleira', len: 7, z: g2, hook: 0.3 }, { kind: 'graneleira', len: 7, z: g2 }], load: 38 },
  { nome: 'rodotrem, 9', ch: 'quadrado', carts: [{ kind: 'graneleira', len: 8, z: g2, hook: -1.6 }, { kind: 'dolly', len: 2.6, z: g2, hook: 0 }, { kind: 'graneleira', len: 8, z: g2 }], load: 48 },
];
export function monta(c: Caso, carga: boolean, road = reta(), v = 0, s = 20) {
  const len = c.carts.map((q) => ({ len: q.len, hook: q.hook ?? 0 }));
  const rig = new Rig(road, c.carts.length, 10);
  rig.tl.forEach((u, i) => Object.assign(u, len[i]));
  rig.free = true;
  rig.coupled = c.carts.length > 0;
  rig.loadT = carga ? c.load : 0;
  if (!c.carts.length) (rig as unknown as { whole: number }).whole = c.ch === 'toco' ? 0.8 : 0;
  rig.placeAt(s, 0);
  rig.v = v;
  const def = CHASSIS[c.ch];
  const look = { chassis: c.ch, susF: c.sus?.[0] ?? '0', susR: c.sus?.[1] ?? '0', bed: 'nada' };
  const ride = rideOf(look, def, c.carts.map((q) => ({ kind: q.kind, len: q.len, wheels: q.z.flatMap((z) => [1, -1].map((x) => ({ position: { x: x * 0.95, y: q.r ?? 0.5, z } }))) })));
  const feel = new Feel(rig, road, { front: def.front, rear: def.rear, ride });
  return { rig, feel, bodies: [feel.chassis, ...feel.carts] as Susp[] };
}
const cru = { steer: 0, gas: 0, brake: 0, simple: false, cruise: 0, sel: 1 as const };
let ruim = 0;
const erro = (m: string) => (ruim++, console.log('  FALHOU', m));
if (!process.argv.includes('so')) {
  const csv: string[] = [];
  for (const c of CASOS) for (const carga of [false, true]) {
    const l: string[] = [];
    for (const kmh of [10, 20, 40, 60]) for (const dt of [1 / 60, 1 / 20]) {
      const v = kmh / 3.6;
      const { rig, feel, bodies } = monta(c, carga, reta(), v);
      let t = 0, roda = 0, corpo = 0, fora = 0, assenta = 0, ar = 0, nariz = 0, folga = 9, ultimo = 0;
      const tras = bodies.length > 1 ? 40 : 6;
      const base = bodies.map((q) => [q.at(q.o.axles[0].z), q.pitch]);
      const total = (tras + 55) / v + 4.5;
      while (t < total) {
        feel.advance(dt, () => { rig.v = v; rig.step(STEP, cru); rig.v = v; rig.ax = 0; });
        t += dt;
        bodies.forEach((q, b) => {
          if (!q.finite) fora++;
          for (let i = 0; i < q.n; i++) {
            const x = q.o.axles[i];
            const e = Math.max(q.rise(i) + Math.abs(q.t[i] - (i || b ? q.back : q.front)) * x.hw - x.up);
            folga = Math.min(folga, -e);
            roda = Math.max(roda, q.w[i] + q.give[i]);
            if (q.f[i * 2] <= 0) ar += dt;
          }
          const y = q.at(q.o.axles[0].z) - base[b][0];
          corpo = Math.max(corpo, Math.abs(y));
          nariz = Math.max(nariz, Math.abs(q.pitch - base[b][1]));
          const u = b ? rig.tl[b - 1] : rig.tr;
          if (u.z + q.o.axles[q.n - 1].z < LOMBADA.s + 1.2) ultimo = t;
          else if (Math.abs(y) > 0.012 || Math.abs(q.pitch - base[b][1]) > 0.004) assenta = Math.max(assenta, t);
        });
        if (dt < 0.02) csv.push([c.nome.replace(/,/g, ''), carga ? 'cheio' : 'vazio', kmh, t.toFixed(3), ...bodies.flatMap((q) => [...q.w].map((w, i) => ((w + q.give[i]) * 100).toFixed(2))), '|', ...bodies.map((q, b) => ((q.at(q.o.axles[0].z) - base[b][0]) * 100).toFixed(2))].join(','));
      }
      const s3 = assenta - ultimo;
      if (fora) erro('explodiu ' + c.nome + kmh);
      if (folga < -0.0015) erro(`${c.nome} ${carga} ${kmh}: roda passou ${(folga * 1000).toFixed(1)} mm do curso`);
      if (s3 > 3) erro(`${c.nome} ${carga} ${kmh} dt ${dt.toFixed(3)}: assenta em ${s3.toFixed(1)} s`);
      if (dt < 0.02) l.push(`${kmh}: eixo ${(roda * 100).toFixed(1)} corpo ${(corpo * 100).toFixed(1)} nariz ${((nariz * 180) / Math.PI).toFixed(1)}° ar ${(ar * 1000).toFixed(0)}ms ${Math.max(0, s3).toFixed(1)}s`);
    }
    console.log(c.nome.padEnd(16), carga ? 'cheio' : 'vazio', l.join(' | '));
  }
  const saida = process.argv.find((q) => q.endsWith('.csv'));
  if (saida) writeFileSync(saida, csv.join('\n'));
  // parado: nada treme
  for (const c of CASOS) {
    const { rig, feel, bodies } = monta(c, true, reta(false), 0, 33);
    for (let i = 0; i < 600; i++) feel.advance(1 / 60, () => rig.step(STEP, { ...cru, brake: 1 }));
    const a = bodies.flatMap((q) => [q.y, q.pitch * 5, ...q.w]);
    let m = 0;
    for (let i = 0; i < 300; i++) {
      feel.advance(1 / 60, () => rig.step(STEP, { ...cru, brake: 1 }));
      bodies.flatMap((q) => [q.y, q.pitch * 5, ...q.w]).forEach((v, k) => (m = Math.max(m, Math.abs(v - a[k]))));
    }
    const S = bodies[0];
    console.log('parado', c.nome.padEnd(16), (m * 1000).toFixed(4), 'mm; pneu amassa', [...S.give, ...(bodies[1]?.give ?? [])].map((q) => (q * 1000).toFixed(0)).join(' '), 'mm; corpo cede', (S.at(S.o.axles[0].z) * 100).toFixed(1), (S.at(0) * 100).toFixed(1), 'cm');
    if (m > 0.001) erro('treme parado ' + c.nome);
  }
  // arrancada e freada
  for (const c of CASOS.filter((_, i) => [0, 2, 3, 7].includes(i))) for (const carga of [false, true]) {
    const { rig, feel, bodies } = monta(c, carga, reta(false), 0, 0);
    let lo = 0, hi = 0, volta = 0;
    const S = bodies[0];
    const p0 = S.pitch;
    for (let i = 0; i < 480; i++) { feel.advance(1 / 60, () => rig.step(STEP, { ...cru, gas: 1 })); lo = Math.min(lo, S.pitch - p0); }
    rig.v = 14;
    let parou = 0;
    for (let i = 0; i < 900; i++) { feel.advance(1 / 60, () => rig.step(STEP, { ...cru, brake: 1 })); hi = Math.max(hi, S.pitch - p0); if (rig.v === 0) { parou++; volta = Math.min(volta, S.pitch - p0); } if (parou > 180) break; }
    const g = (v: number) => ((v * 180) / Math.PI).toFixed(2);
    const fim = S.pitch;
    console.log('arranca/freia', c.nome.padEnd(14), carga ? 'cheio' : 'vazio', 'empina', g(-lo), 'mergulha', g(hi), 'volta', g(-volta), 'resto', g(fim - p0));
  }
  // curva
  for (const c of CASOS.filter((_, i) => [0, 2, 3, 4].includes(i))) for (const carga of [false, true]) {
    const { rig, feel, bodies } = monta(c, carga, { ...reta(false), half: 9e4 }, 14, 0);
    for (let i = 0; i < 420; i++) feel.advance(1 / 60, () => { rig.v = 14; rig.step(STEP, { ...cru, steer: 0.6 }); rig.v = 14; });
    console.log('curva', rig.ay.toFixed(1), 'm/s²', c.nome.padEnd(14), carga ? 'cheio' : 'vazio', 'deita', bodies.map((q) => ((q.roll * 180) / Math.PI).toFixed(1) + '°').join(' '));
  }
  // custo
  for (const c of [CASOS[2], CASOS[8]]) {
    const { rig, feel } = monta(c, true, reta(), 15);
    const nada = monta(c, true, reta(), 15);
    for (let i = 0; i < 2000; i++) feel.advance(1 / 60, () => { rig.v = 15; if (rig.s > 100) rig.placeAt(20, 0), (rig.v = 15); });
    const a = performance.now();
    for (let i = 0; i < 6000; i++) feel.advance(1 / 60, () => rig.step(STEP, cru));
    const b = performance.now();
    for (let i = 0; i < 12000; i++) nada.rig.step(STEP, cru);
    console.log('custo da suspensão', c.nome, ((b - a - (performance.now() - b)) / 6000).toFixed(4), 'ms por quadro a 60');
  }
  console.log(ruim ? `FALHOU ${ruim}` : 'ok');
  process.exit(ruim ? 1 : 0);
}
