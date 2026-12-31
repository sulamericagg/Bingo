/* tira o molde leve do elenco para a gente de beira de estrada (só em desenvolvimento): scripts/people/molde.mjs usa window.MD */
import * as THREE from 'three';
import { DRIVERS } from './cast';
import type { Look } from './look';
import { makePerson } from './person';

/** osso do molde de cada osso da pessoa: 0 quadril · 1 tronco · 2 cabeça · 3/4/5 braço esquerdo · 6/7/8 direito · 9/10/11 perna esquerda · 12/13/14 direita */
function osso(n: string): number {
  if (n === 'hips') return 0;
  if (/^(neck|head|eye)/.test(n)) return 2;
  const d = n.endsWith('R') ? 3 : 0;
  if (/^arm/.test(n)) return 3 + d;
  if (/^fore/.test(n)) return 4 + d;
  if (/^(hand|f\d)/.test(n)) return 5 + d;
  if (/^leg/.test(n)) return 9 + d;
  if (/^calf/.test(n)) return 10 + d;
  if (/^(foot|toe)/.test(n)) return 11 + d;
  return 1;
}
const JUNTA = ['hips', 'spine', 'neck', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'calfL', 'footL', 'legR', 'calfR', 'footR'];
const CIMA = /^(shirt|teef|polo|work|camisetam|sueter|gola|botoes|dobra)/, BAIXO = /^(jeans|jeansf|bermuda)/;
const lo = (d: Partial<Look>, i: number): Look => ({ ...DRIVERS[i].look, ...d });
/** a ordem vale: TIPO em src/ouro-app/brasil/molde.ts */
const careca = (i: number): Look => lo({ hair: null, cap: undefined }, i);
const LISTA: Look[] = [0, 9, 16, 20, 4, 8, 6, 7, 11, 17, 25, 31, 29, 30, 28, 44].map((i) => DRIVERS[i].look).concat([careca(19), careca(14), careca(23)]);
interface Molde {
  alt: number;
  j: number[];
  palma: number[];
  p: number[];
  b: number[];
  c: number[];
  i: number[];
}
async function molde(l: Look, nivel = 2): Promise<Molde> {
  // manga comprida solta: a dobra do punho abria um buraco no molde leve
  const p = await makePerson({ ...l, wear: l.wear.map((w) => ({ ...w, roll: undefined })) }, { size: 1024 });
  const img = (p as unknown as { tex: THREE.Texture[] }).tex[0].image as HTMLCanvasElement;
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const x = cv.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0);
  const D = x.getImageData(0, 0, cv.width, cv.height).data;
  const o: Molde = { alt: p.shape.height, j: JUNTA.flatMap((n) => [...p.joint[n].at]), palma: [], p: [], b: [], c: [], i: [] };
  const v = (n: string) => new THREE.Vector3(...p.joint[n].at);
  for (const s of ['L', 'R']) {
    const w = v('hand' + s), dir = v('f31' + s).sub(w).normalize(), ac = v('f21' + s).sub(v('f51' + s)).normalize();
    const q = new THREE.Vector3().crossVectors(ac, dir).normalize();
    if (q.y > 0) q.negate();
    o.palma.push(q.x, q.y, q.z, dir.x, dir.y, dir.z);
  }
  const nomes = p.shape.joints.map((j) => osso(j.n));
  for (const cab of [false, true]) {
    let base = 0;
    const g = (cab ? p.hair : p.mesh).geometry, uv = g.attributes.uv, col = g.attributes.color;
    const flip = (p as unknown as { tex: THREE.Texture[] }).tex[0].flipY;
    for (const q of p.shape.parts.filter((e) => !!e.hair === cab)) {
      const ix = q.ix[nivel] ?? [], novo = new Map<number, number>();
      const cls = q.kind === 1 ? 0 : CIMA.test(q.id) || (q.id === 'macacao') ? 1 : BAIXO.test(q.id) ? 2 : q.id === 'cap' ? 4 : 3;
      const ini = o.p.length / 3;
      const L: number[] = [];
      for (const t of ix) {
        let n = novo.get(t);
        if (n === undefined) {
          novo.set(t, (n = o.p.length / 3));
          o.p.push(q.pos[t * 3], q.pos[t * 3 + 1], q.pos[t * 3 + 2]);
          const w = new Map<number, number>();
          for (let k = 0; k < 4; k++) w.set(nomes[q.si[t * 4 + k]], (w.get(nomes[q.si[t * 4 + k]]) ?? 0) + q.sw[t * 4 + k]);
          const m = [...w].sort((a, b) => b[1] - a[1]), s = (m[0][1] + (m[1]?.[1] ?? 0)) || 1;
          o.b.push(m[0][0], m[1]?.[0] ?? m[0][0], Math.round((m[0][1] / s) * 255));
          let r: number[];
          if (cab) r = [0, 1, 2].map((k) => Math.round(new THREE.Color(col.getX(base + t), col.getY(base + t), col.getZ(base + t)).convertLinearToSRGB().toArray()[k] * 255));
          else {
            const X = Math.min(cv.width - 1, Math.floor(uv.getX(base + t) * cv.width)), Y0 = uv.getY(base + t), Y = Math.min(cv.height - 1, Math.floor((flip ? 1 - Y0 : Y0) * cv.height));
            const e = (Y * cv.width + X) * 4;
            r = [D[e], D[e + 1], D[e + 2]];
          }
          o.c.push(...r, q.id === 'macacao' ? (q.pos[t * 3 + 1] > p.joint.hips.at[1] ? 1 : 2) : cls);
          L.push((r[0] + r[1] + r[2]) / 3);
        }
        o.i.push(n);
      }
      // pano: guarda só o claro e escuro, em volta de 128; a cor vem de quem usa
      if (cls === 1 || cls === 2 || cls === 4) {
        const med = L.reduce((a, b) => a + b, 0) / (L.length || 1) || 1;
        for (let n = ini; n < o.p.length / 3; n++) {
          const k = Math.max(40, Math.min(255, Math.round((L[n - ini] / med) * 128)));
          o.c[n * 4] = o.c[n * 4 + 1] = o.c[n * 4 + 2] = k;
        }
      }
      base += q.pos.length / 3;
    }
  }
  // camisa por dentro da calça: a barra desce até sumir no cós, senão abre um rasgo na cintura
  const ys = (c: number) => o.b.length && Array.from({ length: o.p.length / 3 }, (_, q) => q).filter((q) => o.c[q * 4 + 3] === c && o.b[q * 3] <= 1).map((q) => o.p[q * 3 + 1]);
  const barra = Math.min(...(ys(1) as number[])), cos = Math.max(...(ys(2) as number[]).concat(0));
  for (let q = 0; q < o.p.length / 3; q++) if (o.c[q * 4 + 3] === 1 && o.b[q * 3] <= 1 && barra > cos - 0.05 && o.p[q * 3 + 1] < barra + 0.075) o.p[q * 3 + 1] -= 0.05;
  // pele debaixo do pano entra um dedo para dentro: no molde leve ela furava a camisa
  const N = new Float32Array(o.p.length), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let t = 0; t < o.i.length; t += 3) {
    const [a, b, c] = [o.i[t] * 3, o.i[t + 1] * 3, o.i[t + 2] * 3];
    A.fromArray(o.p, a);
    B.fromArray(o.p, b).sub(A);
    C.fromArray(o.p, c).sub(A);
    B.cross(C);
    for (const e of [a, b, c]) (N[e] += B.x), (N[e + 1] += B.y), (N[e + 2] += B.z);
  }
  const nv = o.p.length / 3;
  for (let q = 0; q < nv; q++) {
    if (o.c[q * 4 + 3] !== 0 || [2, 4, 5, 7, 8].includes(o.b[q * 3])) continue;
    let perto = 9;
    for (let e = 0; e < nv; e++) {
      const c = o.c[e * 4 + 3];
      if (c === 1 || c === 2) perto = Math.min(perto, Math.hypot(o.p[q * 3] - o.p[e * 3], o.p[q * 3 + 1] - o.p[e * 3 + 1], o.p[q * 3 + 2] - o.p[e * 3 + 2]));
    }
    if (perto > 0.045) continue;
    const l = Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) o.p[q * 3 + k] -= (N[q * 3 + k] / l) * 0.011;
  }
  p.dispose();
  return o;
}
/** um arquivo só: [n] e, por molde, cabeçalho (vértices, índices, altura, juntas, palmas) e os vetores em 16 e 8 bits */
async function tudo(): Promise<string> {
  const M: Molde[] = [];
  for (const l of LISTA) M.push(await molde(l));
  const partes: Uint8Array[] = [];
  const poe = (a: ArrayBufferView) => {
    partes.push(new Uint8Array(a.buffer.slice(0)));
    const f = (4 - (a.byteLength % 4)) % 4;
    if (f) partes.push(new Uint8Array(f));
  };
  poe(Int32Array.of(M.length));
  for (const m of M) {
    poe(Int32Array.of(m.p.length / 3, m.i.length));
    poe(Float32Array.from([m.alt, ...m.j, ...m.palma]));
    poe(Int16Array.from(m.p.map((q) => Math.round(q * 10000))));
    poe(Uint8Array.from(m.b));
    poe(Uint8Array.from(m.c));
    poe(Uint16Array.from(m.i));
  }
  console.log(M.map((m) => `${m.p.length / 3}v ${m.i.length / 3}t`).join(' | '));
  const n = partes.reduce((a, b) => a + b.length, 0), u = new Uint8Array(n);
  let k = 0;
  for (const q of partes) u.set(q, k), (k += q.length);
  let s = '';
  for (let i = 0; i < n; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
}
const MD = { tudo };
(window as unknown as { MD: typeof MD }).MD = MD;
