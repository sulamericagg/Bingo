/* Prova do som sem tela: roda no Chromium (prova.mjs) com o código do jogo num OfflineAudioContext. */
import { Driveline, TRUCK_ENGINE } from '../../../src/3d/vehicle/driveline';
import { Engine, engine } from '../../../src/audio/engine';
import { lacoDe, type Passante, Transito, voz } from '../../../src/games/ouro/som/transito';
import { cadeia, FAIXAS, PRONTOS } from '../../../src/games/ouro/som/mesa';
import { MOTORES } from '../../../src/games/ouro/som/motores';
import { carrega, MotorSom } from '../../../src/games/ouro/som/motor';
import type { Motor } from '../../../src/games/ouro/som/nucleo';
import { amostra, cacos, ouvido, rodada, toca, TODOS } from '../../../src/games/ouro/som/toca';

const SR = 48000;
/** o motor de áudio de verdade (volumes, limitador, corte suave) montado em cima do contexto sem tela, com a mesa no meio */
function monta(seg: number, pronto: keyof typeof PRONTOS | 'seco', e: Engine = new Engine()): { c: OfflineAudioContext; e: Engine } {
  const c = new OfflineAudioContext(2, Math.ceil(seg * SR), SR);
  const AC = window.AudioContext;
  (window as unknown as { AudioContext: unknown }).AudioContext = function () {
    return c;
  };
  e.ensure();
  window.AudioContext = AC;
  const m = cadeia(c);
  const p = pronto === 'seco' ? { ...PRONTOS.normal, harm: 0 } : PRONTOS[pronto];
  m.ajusta(p.eq, p.harm, p.corte, true);
  e.master.disconnect();
  e.master.connect(m.entrada);
  m.saida.connect(e.limiter);
  e.master.gain.value = 1;
  return { c, e };
}
function wav(b: AudioBuffer): string {
  const [l, r] = [b.getChannelData(0), b.getChannelData(1)];
  const o = new DataView(new ArrayBuffer(44 + l.length * 4));
  const s = (p: number, x: string) => [...x].forEach((q, i) => o.setUint8(p + i, q.charCodeAt(0)));
  s(0, 'RIFF'), o.setUint32(4, 36 + l.length * 4, true), s(8, 'WAVEfmt '), o.setUint32(16, 16, true), o.setUint16(20, 1, true), o.setUint16(22, 2, true);
  o.setUint32(24, SR, true), o.setUint32(28, SR * 4, true), o.setUint16(32, 4, true), o.setUint16(34, 16, true), s(36, 'data'), o.setUint32(40, l.length * 4, true);
  for (let i = 0; i < l.length; i++) {
    o.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i])) * 32767, true);
    o.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i])) * 32767, true);
  }
  const u = new Uint8Array(o.buffer);
  let t = '';
  for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(t);
}
/** roteiro parado: [até quando, giro 0..1, pé, carga, liga] */
const ROTEIRO: [number, number, number, number, number][] = [
  [0.95, 0, 0, 0, 1], // partida
  [3.5, 0, 0, 0, 2], // lenta
  [4.2, 0.86, 1, 0.75, 2], // acelerão parado
  [5, 0.02, 0, 0, 2],
  [5.7, 0.94, 1, 0.8, 2],
  [6.6, 0, 0, 0, 2],
];
export const DUR = 14.9;
const lim = (x: number) => Math.max(0, Math.min(1, x));
interface Passo {
  t: number;
  rpm: number;
  gas: number;
  carga: number;
  freio: number;
  liga: number;
  vel: number;
}
/** parado pelo roteiro; andando, o câmbio e o motor de verdade do jogo (Driveline) puxando `massa` toneladas */
export function viagem(m: Motor, cv: number, massa: number, anda = 5.1, fim = DUR): Passo[] {
  const o: Passo[] = [];
  const e = new Driveline(TRUCK_ENGINE, cv / 440);
  let v = 3.2;
  e.gear = 3;
  let i = 0;
  let k = 0;
  let k0 = 0;
  let ini = 0;
  const h = 1 / 60;
  for (let t = 0; t < fim; t += h) {
    if (i < ROTEIRO.length && t >= ROTEIRO[i][0]) {
      ini = ROTEIRO[i][0];
      k0 = k;
      i++;
    }
    if (i < ROTEIRO.length) {
      const [ate, alvo, gas, carga, liga] = ROTEIRO[i];
      k = k0 + (alvo - k0) * Math.min(1, ((t - ini) / (ate - ini)) * 1.25);
      o.push({ t, rpm: m.lenta + k * (m.corte - m.lenta), gas, carga, freio: 0, liga, vel: 0 });
      continue;
    }
    const s = t - ROTEIRO[ROTEIRO.length - 1][0];
    const freia = s > anda && s < anda + 1.9;
    const para = s >= anda + 1.9;
    // no topo ele já vem embalado e desce no freio-motor
    if (freia && !e.retarder) (v = Math.max(v, 11)), (e.retarder = 3), (e.gear = 6);
    const gas = freia || para ? 0 : 1;
    const g = freia ? -0.05 : 0.02;
    const F = e.step(h, { gas, brake: 0, clutch: 0, v, mass: massa * 1000, grade: g });
    v = Math.max(0.5, v + (F / (massa * 1000) - 9.81 * (0.007 + g)) * h);
    const pe = e.shifting ? 0 : gas;
    o.push({ t, rpm: para ? m.lenta : m.lenta + ((e.rpm - 600) / 1700) * (m.corte - m.lenta), gas: pe, carga: lim(pe * (0.42 + Math.min(0.42, massa / 90) + Math.max(0, g) * 5)), freio: freia && !pe ? 1 : 0, liga: para && s > anda + 2.3 ? 0 : 2, vel: para ? 0 : v });
  }
  return o;
}
const CV: Record<string, number> = { toco: 280, carcara: 440, bicudo: 480, cometa: 520, trovao: 600, coronel: 680 };
function dirige(s: MotorSom, id: string, t0: number): void {
  // comando na hora, como no jogo: 30 por segundo
  viagem(MOTORES[id], CV[id], id === 'toco' ? 16 : 46).forEach(({ t, ...k }, i) => {
    if (i % 2) return;
    const c = s.c as OfflineAudioContext;
    void c.suspend(t0 + t + 0.0001).then(() => (s.comanda(c.currentTime, k, i ? undefined : { dentro: 0, atras: 0.45 }), c.resume()));
  });
}
async function motores(ids: string[], pronto: keyof typeof PRONTOS | 'seco' = 'normal') {
  const { c, e } = monta(DUR * ids.length, pronto);
  await carrega(c);
  ids.forEach((id, i) => {
    const s = new MotorSom(c, e.master, MOTORES[id]);
    s.saida.gain.setValueAtTime(i ? 0 : 0.81, 0);
    s.saida.gain.setValueAtTime(0.81, i * DUR);
    s.saida.gain.setValueAtTime(0, (i + 1) * DUR - 0.01);
    dirige(s, id, i * DUR);
  });
  return wav(await c.startRendering());
}
/** as batidas pelo caminho do jogo: toca() e cacos(), com distância e lado */
async function batidas() {
  const { c } = monta(19.5, 'normal', engine);
  Object.defineProperty(c, 'state', { get: () => 'running' });
  ouvido([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0);
  const P = (x: number, z: number) => ({ x, y: 0, z: -z });
  const lista: [number, () => void][] = [
    [0.2, () => toca('corrente', 0.5, P(-3, 4))], [0.9, () => toca('corrente', 0.8, P(2, 4))], [1.6, () => toca('gancho', 0.8, P(0, 4))], [2.4, () => toca('correnteArrasta', 0.8, P(3, 5))],
    [5, () => toca('sapata', 0.9, P(-4, 6))], [6.2, () => toca('hidraulico', 0.7, P(-3, 6))], [6.4, () => toca('caboTensiona', 0.9, P(2, 6))], [9.3, () => toca('caboEstala', 1, P(4, 8))],
    [10.2, () => toca('lataRaspa', 0.9, P(0, 8))], [12.2, () => (toca('pancada', 1, P(0, 9)), toca('lataAmassa', 0.9, P(1, 9)), toca('vidroQuebra', 0.8, P(1, 9)), cacos(18, 0.9, P(1, 5)))],
    ...[0, 0.55, 1.25, 1.36, 1.47].map((d, i): [number, () => void] => [17.6 + d, () => [-1, 1].forEach((lado) => rodada({ eixo: i, lado, corpo: i < 2 ? 0 : 1, forca: 0.75, tipo: 'lombada' }, P(lado * 1.2, 4 + i), 1))]),
    [14.4, () => toca('pneuBate', 1, P(-3, 5))], [15.4, () => toca('cone', 0.8, P(3, 4))], [15.7, () => toca('coneArrasta', 0.7, P(3, 4))], [16.6, () => toca('lona', 0.9, P(-2, 4))], [16.9, () => toca('porta', 0.9, P(1, 4))], [17.2, () => toca('arFreio', 1, P(0, 6))],
  ];
  for (const [t, f] of lista) void c.suspend(t).then(() => (f(), c.resume()));
  return wav(await c.startRendering());
}
/** um caminhão vem de frente e cruza a 44 m/s; depois um ônibus é ultrapassado a 8 m/s */
async function passagem() {
  const { c } = monta(9, 'normal', engine);
  Object.defineProperty(c, 'state', { get: () => 'running' });
  ouvido([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0);
  const tr = new Transito();
  const um = (len: number, v: number) => ({ v, car: { len, pesado: true, root: { visible: true, matrixWorld: { elements: new Array(16).fill(0) as number[] } } } });
  const [a, b] = [um(10.6, 22), um(12.4, 14)];
  for (let i = 0; i < 4; i++) tr.quadro(1, []);
  for (let t = 0; t < 8.9; t += 1 / 30)
    void c.suspend(t).then(() => {
      a.car.root.matrixWorld.elements.splice(12, 3, -3.8, 0, -(110 - 44 * t));
      b.car.root.matrixWorld.elements.splice(12, 3, 3.6, 0, -(52 - 8 * t));
      tr.quadro(1 / 30, [a, b] as unknown as Passante[]);
      return c.resume();
    });
  return wav(await c.startRendering());
}
/** % de um núcleo gasto no áudio */
async function custo() {
  const r: Record<string, number> = {};
  const seg = 20;
  for (const caso of ['vazio', 'motor', 'motor+6', 'motor+6+batidas']) {
    const { c, e } = monta(seg, 'normal');
    await carrega(c);
    if (caso !== 'vazio') {
      const s = new MotorSom(c, e.master, MOTORES.coronel, 1400);
      s.comanda(0, { rpm: 1400, gas: 1, carga: 1, freio: 0, liga: 2, vel: 18 }, { dentro: 0, atras: 0.5 });
    }
    if (caso.includes('6')) for (let i = 0; i < 6; i++) {
      const v = voz(c, (['carro', 'pesado', 'onibus'] as const)[i % 3], e.master);
      v.gm.gain.value = v.gr.gain.value = 0.2;
    }
    if (caso.includes('bat')) for (let t = 0; t < seg; t += 0.1) {
      const s = c.createBufferSource();
      s.buffer = amostra(c, TODOS[Math.round(t * 10) % 20]);
      const f = c.createBiquadFilter();
      const p = c.createStereoPanner();
      s.connect(f).connect(p).connect(e.sfxIn);
      s.start(t);
    }
    const t0 = performance.now();
    await c.startRendering();
    r[caso] = (performance.now() - t0) / seg / 10;
  }
  const c = new OfflineAudioContext(1, 128, SR);
  const t0 = performance.now();
  lacoDe(c, 'moto');
  r['ms para fazer um laço'] = performance.now() - t0;
  return r;
}
Object.assign(window, { motores, batidas, passagem, custo, viagem, FAIXAS });
