/* ============================================================
 *  BICHOS — ESCULPIR FORA DO QUADRO: a malha sai de um worker, para o jogo não travar quando o bicho
 *  aparece. O bicho já anda (invisível) e ganha corpo quando a malha chega. Sem worker, esculpe aqui
 *  mesmo, uma espécie por vez.
 * ============================================================ */
import * as THREE from 'three';
import type { BodyPlan } from './plan';
import { furShells, type BuildO, type Sculpt } from './sculpt';

export interface BakeO {
  cells: [number, number, number];
  fine?: BuildO['fine'];
  /** níveis pedidos (0 completo … 2 longe) */
  lv: number[];
  /** camadas de pelo */
  fur: number;
}
export interface Baked {
  geo: THREE.BufferGeometry[];
  fur: THREE.BufferGeometry | null;
}
export function bakeNow(s: Sculpt, o: BakeO): Baked {
  const geo = o.lv.map((i) => s.build({ cell: o.cells[i], fine: i < 2 ? o.fine : undefined, far: i === 2, thin: [0.45, 0.72, 0.8][i] }));
  return { geo, fur: o.fur ? furShells(geo[Math.max(0, o.lv.indexOf(1))], o.fur) : null };
}

/* ---- ida e volta pela mensagem ---- */
interface PAttr {
  n: string;
  a: ArrayBufferView & { buffer: ArrayBuffer };
  size: number;
  norm: boolean;
  stride: number;
}
export interface PGeo {
  at: PAttr[];
  ix: Uint16Array | Uint32Array;
  c: [number, number, number, number];
  box: number[];
  ud: Record<string, unknown>;
}
export function pack(g: THREE.BufferGeometry, out: Transferable[]): PGeo {
  const at: PAttr[] = Object.entries(g.attributes).map(([n, q]) => {
    const il = (q as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute;
    const a = (il ? (q as THREE.InterleavedBufferAttribute).data.array : (q as THREE.BufferAttribute).array) as unknown as PAttr['a'];
    out.push(a.buffer);
    return { n, a, size: q.itemSize, norm: q.normalized, stride: il ? (q as THREE.InterleavedBufferAttribute).data.stride : 0 };
  });
  const ix = g.index!.array as Uint16Array;
  out.push(ix.buffer as ArrayBuffer);
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!g.boundingBox) g.computeBoundingBox();
  const s = g.boundingSphere!;
  return { at, ix, c: [s.center.x, s.center.y, s.center.z, s.radius], box: [...g.boundingBox!.min.toArray(), ...g.boundingBox!.max.toArray()], ud: { ...g.userData } };
}
export function unpack(p: PGeo): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const q of p.at) {
    const a = q.a as unknown as THREE.TypedArray;
    g.setAttribute(q.n, q.stride ? new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a, q.stride), q.size, 0, q.norm) : new THREE.BufferAttribute(a, q.size, q.norm));
  }
  g.setIndex(new THREE.BufferAttribute(p.ix, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(p.c[0], p.c[1], p.c[2]), p.c[3]);
  g.boundingBox = new THREE.Box3(new THREE.Vector3().fromArray(p.box, 0), new THREE.Vector3().fromArray(p.box, 3));
  g.userData = p.ud;
  return g;
}
export interface BakeMsg {
  key: string;
  id: string;
  o: BakeO;
  /** bicho por molde (plan.ts): triângulos pedidos em cada nível */
  mold?: { plan: BodyPlan; tri: number[]; monster: boolean };
}
export interface BakeAns {
  key: string;
  geo: PGeo[];
  fur: PGeo | null;
}

/* ---- fila ---- */
let wk: Worker | null = null;
let bad = false;
let off = 0;
interface Job {
  m: BakeMsg;
  now: () => Baked | Promise<Baked>;
  ok: (b: Baked) => void;
}
const wait = new Map<string, Job>();
let slow = Promise.resolve();
/** esculpe nesta linha mesmo, uma espécie por vez, deixando quadros passarem no meio */
function here(q: Job): void {
  wait.delete(q.m.key);
  slow = slow.then(() => new Promise<void>((r) => setTimeout(async () => {
    try {
      q.ok(await q.now());
    } finally {
      r();
    }
  }, 30)));
}
function broke(): void {
  bad = true;
  wk?.terminate();
  wk = null;
  for (const q of [...wait.values()]) here(q);
}
export function bake(key: string, id: string, s: Sculpt, o: BakeO): Promise<Baked> {
  return ask({ key, id, o }, () => bakeNow(s, o));
}
/** bicho por molde; `geo.userData` traz neck/headY/headZ/cell */
export function bakeMold(key: string, mold: NonNullable<BakeMsg['mold']>): Promise<Baked> {
  return ask({ key, id: '', o: { cells: [0, 0, 0], lv: [], fur: 0 }, mold }, async () => {
    const { moldAll } = await import('./plan');
    return { geo: moldAll(mold), fur: null };
  });
}
function ask(m: BakeMsg, now: Job['now']): Promise<Baked> {
  return new Promise((ok) => {
    const q: Job = { m, now, ok };
    wait.set(m.key, q);
    if (!bad && !wk) {
      try {
        wk = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' });
        wk.onmessage = (e: MessageEvent<BakeAns>) => {
          const w = wait.get(e.data.key);
          wait.delete(e.data.key);
          w?.ok({ geo: e.data.geo.map(unpack), fur: e.data.fur && unpack(e.data.fur) });
          // sem pedido por um tempo: devolve a memória
          clearTimeout(off);
          if (!wait.size) off = setTimeout(() => {
            if (wait.size) return;
            wk?.terminate();
            wk = null;
          }, 15000) as unknown as number;
        };
        wk.onerror = broke;
        wk.onmessageerror = broke;
      } catch {
        bad = true;
      }
    }
    if (wk) wk.postMessage(q.m);
    else here(q);
  });
}
