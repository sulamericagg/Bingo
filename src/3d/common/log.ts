/** TORA — tronco cortado entre dois pontos: casca com friso, pontas serradas com anéis e, se pedir, queimada num trecho. */
import * as THREE from 'three';

export interface BarkLogO {
  seed?: number;
  radial?: number;
  /** trecho queimado ao longo da tora (0 = ponta a, 1 = ponta b); o carvão entra aos poucos */
  char?: [number, number];
  /** achata em cima (tronco de sentar): 1 = redondo */
  flat?: number;
}
const BARK = ['#6f4a2c', '#83593a', '#5f3f26'].map((h) => new THREE.Color(h));
const COAL = new THREE.Color('#15110f');
const RINGS: [number, THREE.Color][] = ([[1, '#5f3f26'], [0.88, '#e4c48d'], [0.66, '#cda063'], [0.54, '#e9cd98'], [0.34, '#c4955a'], [0.2, '#e6c891']] as [number, string][]).map(([k, h]) => [k, new THREE.Color(h)]);

export function barkLog(a: THREE.Vector3, b: THREE.Vector3, r: number, o: BarkLogO = {}): THREE.BufferGeometry {
  const RAD = o.radial ?? 10;
  const seed = o.seed ?? 1;
  const dir = b.clone().sub(a);
  const len = dir.length();
  dir.divideScalar(len);
  const u = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const s = new THREE.Vector3().crossVectors(dir, u).normalize();
  u.crossVectors(s, dir);
  const N = Math.max(4, Math.round(len / 0.17));
  const h = (i: number, j: number) => {
    const q = Math.sin(i * 12.98 + j * 78.23 + seed * 37.7) * 43758.5;
    return q - Math.floor(q);
  };
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const uv: number[] = [];
  let cap = false;
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  const burnt = (t: number) => {
    if (!o.char) return 0;
    const k = Math.min(1, Math.max(0, (t - o.char[0]) / Math.max(0.05, (o.char[1] - o.char[0]) * 0.45)));
    return k * k * (3 - 2 * k);
  };
  const put = (t: number, an: number, q: number, base: THREE.Color, k: number): number => {
    const cy = Math.cos(an);
    const y = cy * q * (cy > 0 ? (o.flat ?? 1) : 1);
    v.copy(a).addScaledVector(dir, t * len).addScaledVector(u, y).addScaledVector(s, Math.sin(an) * q);
    pos.push(v.x, v.y, v.z);
    // veio ao longo da tora; na ponta serrada só os anéis
    if (cap) uv.push(0, 0);
    else uv.push(t * len + seed * 0.37, an * r);
    const f = burnt(t);
    c.copy(base).multiplyScalar(k).lerp(COAL, f * 0.93);
    // beirada do queimado: um fio de cinza
    const rim = f * (1 - f) * 4;
    c.r += rim * 0.05;
    c.g += rim * 0.045;
    c.b += rim * 0.04;
    col.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  };
  const rad = (i: number, j: number) => r * (0.93 + 0.14 * h(3, j % RAD) + 0.06 * h(i, j % RAD)) * (1 - burnt(i / N) * 0.22);
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= RAD; j++) {
      const an = (j / RAD) * Math.PI * 2;
      put(i / N, an, rad(i, j), BARK[(h(9, j % RAD) * 3) | 0], 0.74 + 0.22 * (Math.cos(an) * 0.5 + 0.5) + 0.16 * h(i + 5, j % RAD));
    }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < RAD; j++) {
      const p = i * (RAD + 1) + j;
      const q = p + RAD + 1;
      idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
  cap = true;
  for (const e of [0, 1]) {
    let prev: number[] = [];
    RINGS.forEach(([k, hex], ri) => {
      const row: number[] = [];
      for (let j = 0; j < RAD; j++) row.push(put(e ? 1 - (ri ? 0.004 : 0) : ri ? 0.004 : 0, (j / RAD) * Math.PI * 2, rad(e ? N : 0, j) * k, hex, 1));
      if (ri)
        for (let j = 0; j < RAD; j++) {
          const n = (j + 1) % RAD;
          const t = [prev[j], prev[n], row[j], row[j], prev[n], row[n]];
          idx.push(...(e ? t : t.reverse()));
        }
      prev = row;
    });
    const m = put(e ? 0.996 : 0.004, 0, 0, RINGS[4][1], 1);
    for (let j = 0; j < RAD; j++) idx.push(...(e ? [prev[j], prev[(j + 1) % RAD], m] : [m, prev[(j + 1) % RAD], prev[j]]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
