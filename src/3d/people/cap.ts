/* ============================================================
 *  GENTE — BONÉ de caminhoneiro, desenho nosso: frente alta e firme, tela atrás, aba curva, botão em cima.
 *  Nasce da cabeça de cada um (mede o crânio volta por volta), então serve em qualquer pessoa.
 * ============================================================ */
import { KIND, normals, type Part } from './shape';

type V3 = [number, number, number];
const W = 744;
const H = 1392;
const NT = 56;
const NF = 13;
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** ponto do rosto pelo desenho (x para baixo, y de lado) */
export function faceAt(head: Part, x: number, y: number): V3 {
  let best = 1e9;
  let k = 0;
  for (let i = 0; i < head.uv.length / 2; i++) {
    const d = (head.uv[i * 2] * W - x) ** 2 + (head.uv[i * 2 + 1] * H - y) ** 2;
    if (d < best) { best = d; k = i; }
  }
  return [head.pos[k * 3], head.pos[k * 3 + 1], head.pos[k * 3 + 2]];
}

export function capGeo(head: Part, _at: V3, bone: number): { part: Part; shade: (p: Part) => void; clip: (p: Float32Array, ix: Uint16Array) => Uint16Array; press: (p: Float32Array) => void; rim: (p: V3) => number } {
  const F = faceAt(head, 326, 695.5);
  const A = faceAt(head, 366, 695.5 - 290);
  const B = faceAt(head, 366, 695.5 + 290);
  let up = norm(cross(sub(A, F), sub(B, F)));
  if (up[1] < 0) up = [-up[0], -up[1], -up[2]];
  up = norm([0, up[1], up[2]]);
  const side: V3 = [1, 0, 0];
  const fwd = norm(cross(side, up));
  // meio do crânio no plano da borda
  const P: V3[] = [];
  let z0 = 9, z1 = -9, top = 0;
  for (let i = 0; i < head.pos.length; i += 3) {
    const v = sub([head.pos[i], head.pos[i + 1], head.pos[i + 2]], F);
    const h = dot(v, up);
    if (h < -0.035) continue;
    const z = dot(v, fwd);
    P.push([v[0], h, z]);
    if (Math.abs(h) < 0.02) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    top = Math.max(top, h);
  }
  const zc = (z0 + z1) / 2;
  const O: V3 = [0, F[1] + fwd[1] * zc, F[2] + fwd[2] * zc];
  const cx = -F[0];
  for (const p of P) { p[0] -= cx; p[2] -= zc; }
  const HT = top + 0.009;
  // raio do crânio por direção e altura (t = 0 atrás, metade da volta = testa)
  const rad = new Float32Array(NT * NF);
  const dir = (t: number): [number, number] => { const a = (t / NT) * Math.PI * 2 - Math.PI; return [Math.sin(a), Math.cos(a)]; };
  for (let t = 0; t < NT; t++) {
    const [dx, dz] = dir(t);
    for (let f = 0; f < NF; f++) {
      const h = (f / (NF - 1)) * HT;
      let r = 0;
      for (const p of P) {
        if (Math.abs(p[1] - h) > 0.013) continue;
        const q = p[0] * dx + p[2] * dz;
        if (q > r && q > 0.94 * Math.hypot(p[0], p[2])) r = q;
      }
      rad[t * NF + f] = r;
    }
  }
  // a orelha não conta: a borda não passa da largura do crânio logo acima
  for (let t = 0; t < NT; t++) if (Math.abs(dir(t)[0]) > 0.6) for (let f = 0; f < 4; f++) rad[t * NF + f] = Math.min(rad[t * NF + f], rad[t * NF + 4] * 1.01 + 0.002);
  const smooth = (): void => {
    const s = rad.slice();
    for (let t = 0; t < NT; t++) for (let f = 0; f < NF; f++) rad[t * NF + f] = 0.25 * s[((t + NT - 1) % NT) * NF + f] + 0.5 * s[t * NF + f] + 0.25 * s[((t + 1) % NT) * NF + f];
  };
  for (let i = 0; i < 7; i++) smooth();
  // e de baixo para cima, para a copa não ondular
  for (let i = 0; i < 2; i++) { const s = rad.slice(); for (let t = 0; t < NT; t++) for (let f = 1; f < NF - 3; f++) rad[t * NF + f] = 0.25 * s[t * NF + f - 1] + 0.5 * s[t * NF + f] + 0.25 * s[t * NF + f + 1]; }
  const calc = (t: number, f: number): number => {
    const a = ((t / NT) * 2 - 1) * Math.PI;
    const front = Math.max(0, Math.cos(a) - 0.35) / 0.65;
    const r0 = rad[t * NF] + 0.0045;
    const k = f / (NF - 1);
    const pr = r0 * Math.pow(Math.max(0, 1 - Math.pow(k, 2.5 + 1.5 * front)), 1 / 2.15) * (1 + 0.035 * front * Math.sin(Math.min(1, k * 1.5) * Math.PI));
    return Math.max(pr, f < NF - 2 && rad[t * NF + f] ? rad[t * NF + f] + 0.0055 : 0);
  };
  // forma final, alisada: sem quina na passagem do crânio para o alto da copa
  let grid = Float32Array.from({ length: NT * NF }, (_, i) => calc(Math.floor(i / NF), i % NF));
  for (let n = 0; n < 4; n++) {
    const s = grid;
    grid = s.slice();
    for (let t = 0; t < NT; t++) for (let f = 1; f < NF - 1; f++) grid[t * NF + f] = 0.5 * s[t * NF + f] + 0.16 * (s[t * NF + f - 1] + s[t * NF + f + 1]) + 0.09 * (s[((t + 1) % NT) * NF + f] + s[((t + NT - 1) % NT) * NF + f]);
  }
  const R = (t: number, f: number): number => grid[t * NF + f];
  const pos: number[] = [], uv: number[] = [], I: number[] = [];
  const put = (x: number, h: number, z: number, u: number, v: number): number => {
    pos.push(O[0] + cx + x, O[1] + up[1] * h + fwd[1] * z, O[2] + up[2] * h + fwd[2] * z);
    uv.push(u, v);
    return pos.length / 3 - 1;
  };
  // copa, com a borda virada para dentro
  for (let f = -1; f < NF; f++)
    for (let t = 0; t <= NT; t++) {
      const [dx, dz] = dir(t);
      const tt = t % NT;
      const k = Math.max(0, f) / (NF - 1);
      const r = f < 0 ? R(tt, 0) - 0.005 : R(tt, f);
      // gomos: a costura afunda um fio
      const gomo = f > 0 && f < NF - 1 && t % (NT / 8) === 0 ? 0.0012 : 0;
      put(dx * (r - gomo), f < 0 ? 0.012 : k * HT, dz * (r - gomo), f < 0 ? 0.75 : 0.006 + (t / NT) * 0.988, f < 0 ? 0.97 : 0.62 * (1 - k * 0.985));
    }
  const row = NT + 1;
  for (let f = 0; f < NF; f++) for (let t = 0; t < NT; t++) { const a = f * row + t; I.push(a, a + 1, a + row, a + 1, a + row + 1, a + row); }
  // botão
  const bt = put(0, HT + 0.0035, 0, 0.5, 0.004);
  const ring: number[] = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832; ring.push(put(Math.sin(a) * 0.0075, HT - 0.0005, Math.cos(a) * 0.0075, 0.5 + Math.sin(a) * 0.01, 0.008)); }
  for (let i = 0; i < 10; i++) I.push(ring[i], ring[(i + 1) % 10], bt);
  // aba: sai da borda da frente, desce nas pontas
  const NV = 20, NL = 6;
  const visor = (y: number, u0: number, flip: boolean): number => {
    const o = pos.length / 3;
    for (let j = 0; j <= NL; j++)
      for (let i = 0; i <= NV; i++) {
        const s = (i / NV) * 2 - 1;
        const a = s * 1.12;
        const tf = ((a + Math.PI) / (Math.PI * 2)) * NT;
        const t0 = Math.floor(tf);
        const r = R(t0 % NT, 0) * (1 - tf + t0) + R((t0 + 1) % NT, 0) * (tf - t0) - 0.002;
        const g = j / NL;
        const end = Math.max(0, Math.abs(s) - 0.72) / 0.28; // a ponta sobe e some por baixo da copa
        const L = 0.072 * Math.pow(Math.max(0, 1 - Math.abs(s) ** 2.4), 0.8);
        const x = Math.sin(a) * r * (1 + g * 0.05 * (1 - s * s));
        const z = Math.cos(a) * r + L * g;
        const h = 0.004 - (0.016 * s * s - 0.019 * end * end) * (0.35 + 0.65 * g) - g * L * 0.2 - 0.006 * g * g + y;
        put(x, h, z, u0 + 0.02 + (i / NV) * 0.46, 0.66 + g * 0.32);
      }
    for (let j = 0; j < NL; j++) for (let i = 0; i < NV; i++) { const q = o + j * (NV + 1) + i; if (flip) I.push(q, q + 1, q + NV + 1, q + 1, q + NV + 2, q + NV + 1); else I.push(q, q + NV + 1, q + 1, q + 1, q + NV + 1, q + NV + 2); }
    return o;
  };
  const va = visor(0.0012, 0, false);
  const vb = visor(-0.0012, 0.5, true);
  for (let i = 0; i < NV; i++) { const a = va + NL * (NV + 1) + i, b = vb + NL * (NV + 1) + i; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const pf = Float32Array.from(pos);
  // sentido certo dos triângulos: a normal da copa aponta para fora
  const n0 = normals(pf, I);
  const c0 = row * 4 + NT / 2;
  if (n0[c0 * 3] * fwd[0] + n0[c0 * 3 + 1] * fwd[1] + n0[c0 * 3 + 2] * fwd[2] < 0) for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
  const nor = normals(pf, I);
  // emenda da volta
  for (let f = 0; f <= NF; f++) for (let c = 0; c < 3; c++) { const a = (f * row) * 3 + c, b = (f * row + NT) * 3 + c; nor[a] = nor[b] = (nor[a] + nor[b]) / 2; }
  const n = pf.length / 3;
  const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 255; }
  const ix = Uint16Array.from(I);
  /** de longe: pula voltas da copa e colunas da aba, nos mesmos vértices */
  const far = (st: number, sf: number, sv: number, sl: number, full: Uint16Array): Uint16Array => {
    const o: number[] = [];
    const quad = (a: number, b: number, c: number, d: number): void => void o.push(a, b, c, b, d, c);
    const fl = [...Array(NF + 1).keys()].filter((f) => f > 0 && ((f - 1) % sf === 0 || f === NF));
    for (let q = 0; q < fl.length - 1; q++) for (let t = 0; t < NT; t += st) quad(fl[q] * row + t, fl[q] * row + t + st, fl[q + 1] * row + t, fl[q + 1] * row + t + st);
    for (const [v, k] of [[va, 0], [vb, 1]]) for (let j = 0; j < NL; j += sl) for (let i = 0; i < NV; i += sv) {
      const p = v + j * (NV + 1) + i, r = p + sl * (NV + 1);
      if (k) quad(p, p + sv, r, r + sv); else quad(p + sv, p, r + sv, r);
    }
    // mesmo sentido da malha cheia
    const s0 = full[0] === 0 ? 1 : -1;
    if (s0 < 0) for (let i = 0; i < o.length; i += 3) [o[i], o[i + 1]] = [o[i + 1], o[i]];
    return Uint16Array.from(o);
  };
  const loc = (p: Float32Array, i: number): V3 => { const v = sub([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], O); return [v[0] - cx, dot(v, up), dot(v, fwd)]; };
  return {
    part: { id: 'cap', tile: 'bone', hair: false, kind: KIND.cloth, rough: 0.88, pos: pf, nor, uv: Float32Array.from(uv), si, sw, ix: [ix, far(2, 2, 2, 3, ix), far(4, 3, 5, 6, ix)] },
    /** altura sobre a borda (negativo = abaixo dela) */
    rim: (p) => dot(sub(p, O), up),
    // a testa embaixo da aba e a borda da copa não veem o céu
    shade: (p) => {
      p.ao ??= new Float32Array(p.pos.length / 3).fill(1);
      for (let i = 0; i < p.ao.length; i++) {
        const v = loc(p.pos, i);
        if (v[1] < -0.05 || v[1] > 0.06) continue;
        const fr = Math.max(0, v[2] / (Math.hypot(v[0], v[2]) || 1) - 0.2) / 0.8;
        const reach = 0.008 + 0.034 * fr;
        const k = Math.min(1, Math.max(0, -v[1] / reach));
        p.ao[i] *= 0.3 + 0.7 * k * k * (3 - 2 * k);
      }
    },
    clip: (p, q) => { const o: number[] = []; for (let i = 0; i < q.length; i += 3) if (Math.min(loc(p, q[i])[1], loc(p, q[i + 1])[1], loc(p, q[i + 2])[1]) < 0.006) o.push(q[i], q[i + 1], q[i + 2]); return Uint16Array.from(o); },
    press: (p) => {
      for (let i = 0; i < p.length / 3; i++) {
        const v = loc(p, i);
        if (v[1] < -0.12) continue;
        const r = Math.hypot(v[0], v[2]) || 1;
        const t = Math.round(((Math.atan2(v[0], v[2]) + Math.PI) / (Math.PI * 2)) * NT) % NT;
        // embaixo da borda o cabelo da nuca acompanha a cabeça, sem fio solto no ar
        const back = Math.max(0, -v[2] / r);
        const m = Math.min(1, (rad[t * NF] + 0.003 - Math.max(0, -v[1]) * 0.12 * back) / r);
        const h = Math.min(v[1], 0.008);
        const x = v[0] * m, z = v[2] * m;
        p[i * 3] = O[0] + cx + x;
        p[i * 3 + 1] = O[1] + up[1] * h + fwd[1] * z;
        p[i * 3 + 2] = O[2] + up[2] * h + fwd[2] * z;
      }
    },
  };
}
