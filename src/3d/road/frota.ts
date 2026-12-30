/* ============================================================
 *  FROTA MODELADA — carros brasileiros do trânsito, vindos de modelos CC-BY (créditos em CREDITOS) e passados na mesma
 *  régua por scripts/dev/frota/conv.mjs: metros, frente em +z, chão em 0, três níveis com o mesmo teto de triângulos,
 *  cor por vértice, sem emblema, sem placa e sem roda. Material, vidro, roda, placa e pintura são os do jogo.
 *  Enquanto o arquivo não chega (ou se faltar), quem pede recebe null e usa o carro desenhado em cars.ts.
 * ============================================================ */
import * as THREE from 'three';
import { glassMat, S, solidMat, type Surf } from '../model/mats';
import { levels, Mb } from '../model/mb';
import { newPlate } from '../model/decals';
import { wheelMesh } from '../model/parts';
import type { Car } from './cars';
import { escada, firma } from './escada';

/** autor e obra de cada modelo: aparece na tela de créditos (licença CC BY 4.0, modificados) */
export const CREDITOS: [string, string][] = [
  ['Delivery 9.150', 'lael.eugenio'], ['Voyage GL 1.8', 'lael.eugenio'], ['Fiat_147', 'lael.eugenio'],
  ['Chevette SL 76', 'Laerte.Hubaleque'], ['Uno 2001', 'B.M.A'], ['Beetle/Fusca', 'soujagah'],
];
interface Parte { v: number; t: number; p: number; n: number; c: number; m: number; i: number }
interface Cabeca {
  mats: { s: keyof typeof S; a: number }[];
  niveis: { solido?: Parte; vidro?: Parte }[];
  bb: number[];
  roda: { r: number; f: number; t: number; x: number; w: number; dupla?: 1 };
  luz: Car['luz'];
}
export const MODELOS = ['uninho', 'seda', 'besouro', 'chev', 'h147', 'bau'] as const;
export type Modelo = (typeof MODELOS)[number];
const URLS = import.meta.glob('./frota/*.bin', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const PRONTOS = new Map<Modelo, { h: Cabeca; b: ArrayBuffer; o: number }>();
let indo: Promise<void> | null = null;
/** chamar uma vez, cedo (tela de carregar) */
export function carregaFrota(): Promise<void> {
  return (indo ??= Promise.all(
    MODELOS.map(async (n) => {
      try {
        const r = await fetch(URLS[`./frota/${n}.bin`]);
        if (!r.ok) return;
        const b = await r.arrayBuffer();
        const l = new DataView(b).getUint32(0, true);
        PRONTOS.set(n, { h: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))) as Cabeca, b, o: 4 + l });
      } catch { /* fica o carro desenhado */ }
    }),
  ).then(() => undefined));
}
const _c = new THREE.Color();
const u16 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 65535);
function malha(q: { h: Cabeca; b: ArrayBuffer; o: number }, e: Parte, tinta: number, vidro: boolean): THREE.Mesh {
  const { h, b, o } = q;
  const g = new THREE.BufferGeometry();
  const p = new Int16Array(b, o + e.p, e.v * 3), n = new Int8Array(b, o + e.n, e.v * 3), c = new Uint8Array(b, o + e.c, e.v * 3), m = new Uint8Array(b, o + e.m, e.v);
  const P = new Float32Array(e.v * 3), N = new Int8Array(e.v * 4), C = new Uint16Array(e.v * 4), M = new Uint8Array(e.v * 4);
  _c.setHex(tinta);
  const T = [u16(_c.r), u16(_c.g), u16(_c.b)];
  for (let i = 0; i < e.v; i++) {
    const mt = h.mats[m[i] & 127];
    const s: Surf = m[i] & 128 ? S.paint : (S[mt.s] ?? S.plastic);
    for (let k = 0; k < 3; k++) {
      P[i * 3 + k] = p[i * 3 + k] / 4096;
      N[i * 4 + k] = n[i * 3 + k];
      C[i * 4 + k] = m[i] & 128 ? T[k] : u16((c[i * 3 + k] / 255) ** 2);
    }
    C[i * 4 + 3] = vidro ? u16(mt.a) : 0;
    for (let k = 0; k < 4; k++) M[i * 4 + k] = Math.round(s[k] * 255);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true));
  g.setAttribute('color', new THREE.BufferAttribute(C, 4, true));
  g.setAttribute('aM', new THREE.BufferAttribute(M, 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o + e.i, o + e.i + e.t * 6)), 1));
  g.computeBoundingSphere();
  const r = new THREE.Mesh(g, vidro ? glassMat() : solidMat());
  if (vidro) r.renderOrder = 1;
  return r;
}
/** carro pronto para rodar, com a cor-chave `tinta` na lataria; null se o modelo não carregou */
export function modelado(n: Modelo, tinta: number, id: number): Car | null {
  const q = PRONTOS.get(n);
  if (!q) return null;
  const { roda: R, bb } = q.h;
  newPlate(id * 7 + 3);
  const root = new THREE.Group();
  const casca = new THREE.Group();
  casca.add(levels((l) => {
    const e = q.h.niveis[l];
    const out: THREE.Mesh[] = [];
    if (e.solido) {
      const m = malha(q, e.solido, tinta, false);
      m.castShadow = true;
      m.receiveShadow = l === 0;
      out.push(m);
    }
    if (e.vidro) {
      const m = malha(q, e.vidro, tinta, l < 2);
      // vidro não faz sombra (o jogo liga castShadow em tudo); de longe é só uma chapa escura
      if (l < 2) Object.defineProperty(m, 'castShadow', { get: () => false, set: () => undefined, configurable: true });
      out.push(m);
    }
    if (l < 2) {
      const b = new Mb(l, 0.1);
      const y = n === 'bau' ? 0.62 : 0.4;
      b.decal('plate', 0.4, 0.13, 0, y, bb[5] + 0.012).decal('plate', 0.4, 0.13, 0, n === 'bau' ? 0.62 : 0.5, bb[2] - 0.012, Math.PI);
      out.push(...(b.build() as THREE.Mesh[]));
    }
    return out;
  }, n === 'bau' ? 36 : 28));
  root.add(casca);
  const wheels: THREE.Object3D[] = [];
  for (const s of [1, -1])
    for (const z of [R.f, R.t]) {
      const dupla = !!R.dupla && z === R.t;
      const w = dupla ? R.w * 1.9 : R.w;
      const m = wheelMesh(R.r, w, 0xb9bec2, dupla ? 'roadDual' : R.dupla ? 'road' : 'alloy', 22);
      m.position.set(s * (R.x - w / 2), R.r, z);
      if (s < 0) m.rotation.y = Math.PI;
      const g = new THREE.Group();
      g.add(m);
      root.add(g);
      wheels.push(m);
    }
  const car: Car = { root, wheels, r: R.r, len: bb[5] - bb[2], luz: q.h.luz, ...(n === 'bau' ? { box: true, pesado: true } : {}) };
  // o Uno da firma de internet: escada no teto e adesivo na porta, só quando o trânsito manda (Traffic.put)
  if (n === 'uninho') {
    car.escada = new THREE.Group();
    car.escada.add(escada(bb[4]));
    car.firma = firma(bb[3]);
    car.escada.visible = car.firma.visible = false;
    root.add(car.escada, car.firma);
  }
  return car;
}
