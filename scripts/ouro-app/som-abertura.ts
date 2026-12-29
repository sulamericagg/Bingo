/* SOM DA ABERTURA, todo sintetizado aqui (nada gravado nem baixado). Três pedaços, para casar com o filme mesmo se o aparelho engasgar:
 *  pista: motor chegando e passando · letras: cada letra de TEAM ROSS batendo de pé · marca: pancada da logo, estrada, estrelas e a vinheta
 * npx esbuild scripts/ouro-app/som-abertura.ts --bundle --platform=node --format=esm --outfile=/tmp/sa.mjs && node /tmp/sa.mjs <pasta dos wav> */
import { writeFileSync } from 'node:fs';
import { MOTORES } from '../../src/games/ouro/som/motores';
import { nucleo } from '../../src/games/ouro/som/nucleo';
const SR = 44100, TAU = Math.PI * 2;
let sd = 9;
const ru = (): number => ((sd = (Math.imul(sd, 1664525) + 1013904223) | 0), sd / 2147483648);
const ss = (a: number, b: number, x: number): number => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
type Faixa = [Float32Array, Float32Array];
const nova = (s: number): Faixa => [new Float32Array(s * SR), new Float32Array(s * SR)];
/** soma um som em `t0`; pan −1..1 */
function poe(f: Faixa, t0: number, dur: number, v: number, pan: number, g: (t: number) => number): void {
  const i0 = Math.round(t0 * SR), n = Math.round(dur * SR), a = v * Math.cos(((pan + 1) * Math.PI) / 4), b = v * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < n && i0 + i < f[0].length; i++) { const s = g(i / SR); f[0][i0 + i] += s * a; f[1][i0 + i] += s * b; }
}
const passa = (hz: number) => { let y = 0; return (x: number, h = hz) => (y += (1 - Math.exp((-TAU * h) / SR)) * (x - y)); };
const bumbo = (f: Faixa, t: number, v: number, base = 48): void => { let p = 0; poe(f, t, 0.7, v, 0, (q) => ((p += (TAU * (base + 110 * Math.exp(-q * 34))) / SR), Math.tanh(Math.sin(p) * 1.8) * Math.exp(-q * 7) + ru() * 0.35 * Math.exp(-q * 160))); };
const caixa = (f: Faixa, t: number, v: number): void => { const l = passa(6500), h = passa(700); poe(f, t, 0.35, v, 0.08, (q) => { const x = l(ru()); return (x - h(x)) * 1.5 * Math.exp(-q * 17) + Math.sin(TAU * 190 * q) * 0.6 * Math.exp(-q * 28); }); };
const prato = (f: Faixa, t: number, v: number, d: number): void => { const h = passa(5200); poe(f, t, d * 5, v, -0.2, (q) => { const x = ru(); return (x - h(x)) * Math.exp(-q / d); }); };
const ferro = (f: Faixa, t: number, v: number, pan: number, hz: number): void => poe(f, t, 1.1, v, pan, (q) => [1, 2.76, 5.4, 8.93].reduce((s, k, i) => s + Math.sin(TAU * hz * k * q) * Math.exp(-q * (6 + i * 7)) * [1, 0.6, 0.35, 0.2][i], 0) * 0.45);
/** guitarra: corda pinçada, com distorção de amplificador e caixa */
function corda(f: Faixa, t: number, dur: number, hz: number[], v: number, pan: number, suja: number, abafa = 0.9965): void {
  const C = hz.map((h) => { const n = SR / h, d = new Float32Array(Math.ceil(n) + 2), l = passa(4200); for (let i = 0; i < d.length; i++) d[i] = l(ru()) * 2.4; return { n, d, w: 0, y: 0 }; });
  const cx = passa(3400), cy = passa(3400), sub = passa(75);
  poe(f, t, dur, v, pan, (q) => {
    let s = 0;
    for (const c of C) {
      const L = c.d.length; let r = c.w - c.n + L * 2; const i = Math.floor(r); r -= i;
      const x = c.d[i % L] * (1 - r) + c.d[(i + 1) % L] * r;
      c.y += 0.62 * (x - c.y); c.d[c.w] = c.y * abafa; c.w = (c.w + 1) % L; s += x;
    }
    const y = suja ? Math.tanh((s / Math.sqrt(hz.length)) * suja) * 0.7 : s * 0.6;
    const z = suja ? cy(cx(y)) * 1.5 : y;
    return (z - sub(z)) * Math.min(1, (dur - q) * 14);
  });
}
/** sala: dois ecos curtos cruzados */
function sala(f: Faixa, v: number): void {
  for (const [d, k] of [[0.031, 0.5], [0.047, 0.42], [0.071, 0.34], [0.113, 0.26], [0.171, 0.2]] as [number, number][]) { const n = Math.round(d * SR); for (let i = f[0].length - 1; i >= n; i--) { const a = f[0][i - n], b = f[1][i - n]; f[0][i] += b * k * v; f[1][i] += a * k * v; } }
}
function grava(nome: string, f: Faixa, pico: number): void {
  let m = 0; for (const c of f) for (const x of c) m = Math.max(m, Math.abs(x));
  const n = f[0].length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  // teto macio: segura a pancada sem estalar
  const g = 1.35 / m; for (let i = 0; i < n; i++) for (const c of [0, 1]) b.writeInt16LE(Math.round(Math.tanh(f[c][i] * g) / Math.tanh(1.35) * pico * 32767), 44 + i * 4 + c * 2);
  writeFileSync(`${process.argv[2]}/${nome}.wav`, b);
}

/* 1. pista, 5 s: V8 subindo de giro com duas trocas de marcha, passa por nós aos 2,3 s e vai embora; vento e chão */
{
  const f = nova(5), N = nucleo(SR, MOTORES.trovao, 5), B = 128, e = new Float32Array(B), b = new Float32Array(B), u = new Float32Array(B);
  N.pronto(900);
  const giro = (t: number): number => (t < 1.15 ? 950 + 950 * (t / 1.15) ** 1.2 : t < 1.32 ? 1900 - 600 * ((t - 1.15) / 0.17) : t < 2.75 ? 1300 + 720 * ((t - 1.32) / 1.43) : t < 2.92 ? 2020 - 640 * ((t - 2.75) / 0.17) : 1380 + 400 * Math.min(1, (t - 2.92) / 1.9));
  const troca = (t: number): boolean => (t > 1.12 && t < 1.34) || (t > 2.72 && t < 2.94);
  const l1 = passa(900), l2 = passa(900), v1 = passa(700), v2 = passa(160);
  for (let i = 0; i + B <= f[0].length; i += B) {
    const t = i / SR, d = Math.abs(t - 2.3), perto = 1 / (1 + d * d * 0.9), pan = Math.max(-0.75, Math.min(0.75, (t - 2.3) * 0.55));
    // chegando soa mais agudo, indo embora mais grave
    N.roda({ rpm: giro(t) * (1 + 0.035 * Math.tanh((2.3 - t) * 2)), gas: troca(t) ? 0 : 1, carga: troca(t) ? 0 : 0.95, freio: 0, liga: 2, vel: 8 + t * 4 }, e, b, u, B);
    const vol = (0.28 + 0.9 * perto) * ss(0, 0.35, t) * (1 - 0.72 * ss(2.6, 3.4, t)) * (1 - ss(4.3, 4.95, t)), abre = 700 + 5200 * perto;
    for (let k = 0; k < B; k++) {
      const x = e[k] + b[k] * 0.7 + u[k] * 0.6, w = ru(), ar = (v1(w, 300 + 1500 * perto) - v2(w)) * (0.25 + perto) * ss(0, 0.6, t) * (1 - ss(2.7, 4.2, t)) * 0.5;
      f[0][i + k] = l1(x, abre) * vol * Math.cos(((pan + 1) * Math.PI) / 4) + ar; f[1][i + k] = l2(x, abre) * vol * Math.sin(((pan + 1) * Math.PI) / 4) + ar;
    }
  }
  // coração: bumbo longe e baixo segurando a nota da vinheta
  for (const t of [0.35, 1.35, 2.35]) bumbo(f, t, 0.35, 42);
  poe(f, 0.2, 4.6, 0.13, 0, (t) => Math.tanh((Math.sin(TAU * 73.4 * t) + 0.5 * Math.sin(TAU * 110.1 * t) + 0.25 * Math.sin(TAU * 146.9 * t)) * 1.5) * ss(0, 1.5, t) * (1 - ss(4, 4.6, t)));
  grava('pista', f, 0.82);
}
/* 2. letras, 2,3 s a partir de 2,45: a tinta se solta, 8 pancadas em fila (a do meio é o espaço) e tudo assenta; no fim sobe o sopro da virada */
{
  const f = nova(2.6), h = passa(1500);
  poe(f, 0, 0.7, 0.32, 0, (t) => { const x = ru(); return (x - h(x)) * Math.sin(Math.PI * Math.min(1, t / 0.7)) * (0.5 + 0.5 * Math.sin(TAU * 31 * t)); });
  for (const i of [0, 1, 2, 3, 5, 6, 7, 8]) { const t = 0.58 + (i / 8) * 0.45, p = (i - 4) / 5; bumbo(f, t, i === 8 ? 1.15 : 0.62, 52 + i * 2); ferro(f, t, i === 8 ? 0.42 : 0.26, p, 220 * 2 ** ([0, 2, 5, 7, 0, 9, 12, 14, 19][i] / 12)); }
  prato(f, 1.03, 0.22, 0.25);
  const w = passa(400); poe(f, 1.45, 0.85, 0.75, 0, (t) => w(ru(), 200 + 5000 * (t / 0.85) ** 2) * (t / 0.85) ** 2.2);
  sala(f, 0.5); grava('letras', f, 0.86);
}
/* 3. marca, 6,5 s a partir de 4,75: pancada, vinheta de estrada (132 por minuto, em ré) e as estrelas */
{
  const f = nova(6.5), P = 60 / 132, n = (k: number) => 73.42 * 2 ** (k / 12), po = (k: number) => [n(k), n(k + 7), n(k + 12)];
  bumbo(f, 0, 1.3, 38); prato(f, 0, 0.42, 0.8);
  const R: [number, number, number][] = [[0, 0, 1.5], [1.5, 0, 0.5], [2, 5, 1], [3, 3, 1], [4, 0, 1.5], [5.5, 3, 0.5], [6, 5, 1], [7, 7, 1], [8, 0, 5.4]];
  for (const [b, k, d] of R) { corda(f, b * P, d * P + 0.04, po(k), 0.5, -0.6, 5); corda(f, b * P + 0.007, d * P + 0.04, po(k), 0.5, 0.6, 4.4); corda(f, b * P, d * P, [n(k) / 2], 0.85, 0, 1.6, 0.998); }
  // ponteio limpo por cima, estilo viola
  ([[2, 24, 0.5], [2.5, 26, 0.5], [3, 28, 0.5], [3.5, 31, 0.5], [4, 33, 1], [5, 31, 0.5], [5.5, 28, 0.5], [6, 26, 0.5], [6.5, 28, 0.5], [7, 31, 0.5], [7.5, 33, 0.5], [8, 36, 4]] as [number, number, number][]).forEach(([b, k, d]) => corda(f, b * P, d * P + 0.5, [n(k), n(k) * 1.003, n(k - 12)], 0.34, 0.15, 0, 0.9985));
  for (let b = 1; b < 8; b++) { if (b % 2) caixa(f, b * P, 0.55); else bumbo(f, b * P, 0.8); if (b === 5) bumbo(f, (b + 0.5) * P, 0.6); }
  for (let q = 0; q < 16; q++) prato(f, (q * P) / 2, q % 2 ? 0.07 : 0.12, 0.035);
  for (const q of [7.25, 7.5, 7.75]) caixa(f, q * P, 0.5);
  bumbo(f, 8 * P, 1.2, 40); prato(f, 8 * P, 0.4, 0.9);
  for (let i = 0; i < 5; i++) ferro(f, 0.95 + i * 0.09, 0.1, -0.4 + i * 0.2, 1175 * 2 ** ([0, 4, 7, 12, 16][i] / 12));
  sala(f, 0.42);
  for (let i = 0; i < f[0].length; i++) { const k = 1 - ss(4.6, 6.45, i / SR); f[0][i] *= k; f[1][i] *= k; }
  grava('marca', f, 0.88);
}
