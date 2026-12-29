// ROBÔ DA ESTRADA: dirige a física de verdade (Rig, paredes, chão) por todo trecho aberto, nos dois sentidos, sem desenho.
//   node scripts/dev/brasil-robo.mjs [cidade-cidade ...]      sem nada = todas as ligações abertas
import * as THREE from 'three';
import { Solids } from '../../src/3d/road/solids';
import { HALF } from '../../src/3d/road/road';
import { Driveline } from '../../src/3d/vehicle/driveline';
import { Rig } from '../../src/3d/vehicle/rig';
import type { Trajeto } from '../../src/games/ouro/trajeto';
import type { Job } from '../../src/games/ouro/freight';
import { Terra as TerraSeca } from '../../src/ouro-app/brasil/amazonia';
import { caminho, CIDADES_ABERTAS, mapa } from '../../src/ouro-app/brasil/mapa';
void THREE;
const O = [0, 0, 0, 0, 0];
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export interface Laudo { de: string; para: string; km: number; dirige: number; min: number; ok: boolean; erros: string[]; terra: number; balsas: number; pontes: number; madeira: number; rampa: number }
export function dirige(a: number, b: number, sky: Job['sky'] = 'clear', tons = 24): Laudo {
  const c = mapa.cidades;
  const erros: string[] = [];
  const job = { id: 1, cargo: 'graos', from: a, to: b, km: 1, pay: 1, hour: 9, sky, seed: 7 } as Job;
  const v = mapa.abre(job, 14) as Trajeto;
  const road = v.road;
  const S = new Solids(road);
  v.solidos(S);
  const rig = new Rig(road, 1, 10.5);
  rig.engine = new Driveline();
  rig.engine.running = true;
  rig.free = rig.coupled = true;
  rig.solids = S;
  rig.loadT = tons;
  const diz = (tipo: string, q: string) => erros.some((x) => x.startsWith(tipo)) || erros.push(`${tipo} ${q}`);
  let bump = '';
  rig.onBump = (q) => (bump = `bateu a ${(q.v * 3.6).toFixed(0)} km/h (corpo ${q.body})`);
  rig.placeAt(14, -1.9);
  // nada construído em cima da pista
  for (const q of S.boxes) {
    const P = { s: 0, lat: 0 };
    v.anda(q.at);
    road.project(q.x, q.z, q.at, P);
    if (Math.abs(P.lat) - Math.max(0, Math.min(q.w, q.l)) < HALF - 0.2 && P.s > 0) erros.push(`parede em cima da pista em ${P.s.toFixed(0)}`);
  }
  v.anda(14);
  const doMundo = { ...{ fx: null, hora: () => 9, chuva: () => (sky === 'rain' ? 0.8 : 0), trafego: () => null, eu: () => ({ s: rig.s, lat: rig.lat, v: rig.v }) } };
  const barro = new TerraSeca(road as never, { tier: 0, mat: { u: { uLama: { value: 0 } } } } as never, doMundo as never, sky);
  const h = 1 / 60;
  let t = 0;
  let mark = 14;
  let markT = 0;
  let y = NaN;
  let sAntes = rig.s;
  let rampa = 0;
  const lim = { grip: 1, drag: 0 };
  while (rig.s < road.L - 6 && t < 7200) {
    v.anda(rig.s);
    S.focus(rig.s);
    const V = Math.abs(rig.v);
    const alvo = Math.min(v.limite(rig.s), v.limite(rig.s + 12 + V * 2.2), v.limite(rig.s + 30 + V * 4)) / 3.6 * 0.97;
    const L = 10 + V * 1.1;
    road.sample(rig.s + L, O);
    const tx = O[0] - Math.cos(O[3]) * 1.9;
    const tz = O[2] + Math.sin(O[3]) * 1.9;
    const e = wrap(Math.atan2(tx - rig.tr.x, tz - rig.tr.z) - rig.tr.yaw);
    const w = Math.max(3, V);
    const trava = Math.min(0.68, Math.atan((4.3 * 4.3 * (1 + (w * w) / 900)) / (w * w)));
    const quer = Math.max(-1, Math.min(1, Math.atan(((2 * 4.3 * Math.sin(e)) / L) * (1 + (V * V) / 900)) / trava));
    const ctl = { steer: -Math.sign(quer) * Math.abs(quer) ** 0.8, gas: V < alvo ? Math.min(1, (alvo - V) * 0.7 + 0.25) : 0, brake: V > alvo + 0.8 ? Math.min(0.6, (V - alvo) * 0.25) : 0, cruise: 0, simple: false };
    let p = v.piso?.(rig, h, lim);
    if (!p) p = barro.sente(rig, h, lim);
    barro.quadro(h, t);
    rig.gripK = p ? lim.grip : 1;
    rig.step(h, ctl as never);
    t += h;
    const g = road.ground(rig.s, rig.lat, (road.sample(rig.s, O), O[1]));
    if (!Number.isNaN(y) && Math.abs(g - y) > 0.3) diz('degrau', `de ${(g - y).toFixed(2)} m em ${rig.s.toFixed(0)}`);
    y = g;
    rampa = Math.max(rampa, Math.abs(road.grade(rig.s)));
    if (Math.abs(rig.lat) > HALF + 1) diz('saiu da pista', `(${rig.lat.toFixed(1)}) em ${rig.s.toFixed(0)}`);
    if (Math.abs(rig.s - sAntes) > 3) erros.push(`pulou de ${sAntes.toFixed(0)} para ${rig.s.toFixed(0)}`);
    sAntes = rig.s;
    if (bump) { erros.push(`${bump} em ${rig.s.toFixed(0)}`); bump = ''; }
    if (rig.jack) diz('engavetou', `em ${rig.s.toFixed(0)}`);
    if (rig.s > mark + 4) { mark = rig.s; markT = t; }
    if (t - markT > 90) { erros.push(`travou em ${rig.s.toFixed(0)}`); break; }
    if (Math.hypot(rig.tr.x, rig.tr.z) > 1e7 || Number.isNaN(rig.s)) { erros.push('conta estourou'); break; }
    if (erros.length > 12) break;
  }
  if (t >= 7200) erros.push('passou de 2 h');
  const x = v as Trajeto & { resumo?: () => { terra: number; balsas: number; pontes: number; madeira: number } };
  const r = x.resumo?.() ?? { terra: 0, balsas: 0, pontes: road.bridges.length, madeira: 0 };
  v.fecha();
  return { de: c[a].nome, para: c[b].nome, km: mapa.km(a, b), dirige: +(road.L / 1000).toFixed(1), min: +(t / 60).toFixed(1), ok: !erros.length, erros: [...new Set(erros)].slice(0, 6), rampa: +(rampa * 100).toFixed(1), ...r };
}
/** ligações diretas entre cidades abertas */
export function ligacoes(): [number, number][] {
  const o: [number, number][] = [];
  CIDADES_ABERTAS.forEach((a, i) => CIDADES_ABERTAS.forEach((b, j) => {
    if (j > i && (mapa.regiao!(i) === mapa.regiao!(j)) && caminho([a, b]).length === 1) o.push([i, j]);
  }));
  return o;
}
export { CIDADES_ABERTAS, mapa };
