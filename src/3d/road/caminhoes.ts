/* ============================================================
 *  CAMINHÕES DO TRÂNSITO — as cabines da oficina (vehicle/kit) rodando na estrada, com carroceria ou puxando carreta.
 *  Tudo é sorteado: cabine, carroceria, carga, peças, cor, roda, tanque, parachoque. Mesmo número = mesmo caminhão.
 *  No fim as peças paradas viram uma malha por material e por nível: dezenas de desenhos viram três ou quatro.
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildGrain, type TrailerParts } from '../../games/garimpo/models/trailers';
import { buildCart, haulOf } from '../../games/ouro/loads';
import type { Cargo } from '../../games/ouro/freight';
import { levels } from '../model/mb';
import { newPlate } from '../model/decals';
import { type RimStyle, wheelMesh } from '../model/parts';
import { buildKit, CHASSIS, type ChassisId, type Finish, type KitSpec, type Pick } from '../vehicle/kit';
import type { Car } from './cars';

export interface Receita {
  chassis: ChassisId;
  parts: KitSpec['parts'];
  trim: number;
  rim: number;
  estilo: RimStyle;
  /** carreta e o que vai nela; vazio = carroceria no próprio caminhão */
  carreta?: 'graneleira' | 'tanque' | Cargo;
  /** quanto de barro já traz (0..1) */
  sujo: number;
}
/** quem leva carroceria e quem puxa carreta. Os antigos e os médios aparecem mais: é o que se vê aqui */
const RIGIDOS: ChassisId[] = ['vovo', 'toco', 'redondo', 'caixote', 'vovo', 'quadrado', 'toco'];
const CAVALOS: ChassisId[] = ['redondo', 'avancado', 'quadrado', 'bicudo', 'avancado', 'gota', 'tita'];
const LEITOS = ['madeira', 'amarrada', 'bau', 'graneleiro', 'lonada', 'cacamba', 'cheia', 'madeira', 'trator', 'prancha', 'bau'];
const REBOQUES: NonNullable<Receita['carreta']>[] = ['graneleira', 'brinquedo', 'madeira', 'tanque', 'tijolo', 'graneleira', 'movel', 'tubo', 'racao', 'escavadeira', 'remedio', 'motor', 'fruta'];
const TRIM = [0xe9e4d6, 0x2a2b2d, 0xb23327, 0x20508c, 0x2f6b41, 0xd0a030, 0x7c8286, 0xe9e4d6];
const RIM = [0xb9bec2, 0xd8dadb, 0x8b8f92, 0xe6e2d8, 0xa53226, 0xcfa53a];

/** números de 0 a 1 que só dependem da semente */
export function sorte(semente: number): () => number {
  let s = (Math.imul(semente + 11, 2654435761) >>> 0) % 2147483646 + 1;
  for (let i = 0; i < 3; i++) s = (s * 16807) % 2147483647;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
export function receita(i: number, puxa = i % 2 === 1): Receita {
  const r = sorte(i * 7 + (puxa ? 3 : 0));
  const de = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length) % l.length];
  // a vez de cada cabine roda pela lista: dois seguidos nunca saem iguais
  const k = Math.floor(i / 2);
  const chassis = puxa ? CAVALOS[k % CAVALOS.length] : RIGIDOS[k % RIGIDOS.length];
  const fin = (...f: Finish[]) => de(f);
  const talvez = (p: number, id: string, f: Finish, a = 0.85, b = 1.2): Pick | null => (r() < p ? { id, finish: f, size: a + r() * (b - a) } : null);
  const velho = chassis === 'vovo' || chassis === 'redondo' || chassis === 'quadrado' || chassis === 'caixote';
  const parts: KitSpec['parts'] = {
    grade: { id: de(['laminas', 'colmeia', 'barras']), finish: fin('preto', 'cromado', 'aco') },
    parachoque: { id: r() < 0.62 ? 'liso' : de(['lamina', 'quebramato']), finish: velho ? fin('pintado', 'aco', 'cromado', 'preto') : fin('pintado', 'preto', 'cromado') },
    retrovisor: { id: velho ? 'bracos' : 'duplo', finish: fin('preto', 'cromado', 'pintado') },
    tanque: { id: de(['aluminio', 'cilindro', 'caixa']), finish: fin('aco', 'cromado', 'preto') },
    paralama: { id: de(['arco', 'gomo', 'quarto']), finish: fin('preto', 'pintado', 'aco') },
    antena: talvez(0.55, de(['px', 'chicote']), 'preto'),
    buzina: talvez(0.35, de(['dupla', 'trio']), 'cromado'),
    pala: talvez(0.5, 'fume', fin('preto', 'pintado')),
    luzteto: talvez(0.45, 'ambar', 'preto'),
    clima: talvez(0.3, de(['caixa', 'baixo']), fin('detalhe', 'preto')),
    escape: talvez(puxa ? 0.45 : 0.2, de(['curvo', 'canhao', 'lateral']), fin('cromado', 'preto', 'aco')),
    defletor: puxa ? talvez(velho ? 0.15 : 0.6, de(['baixo', 'alto']), 'pintado', 0.85, 1.1) : null,
    saia: puxa ? talvez(velho ? 0.1 : 0.4, 'lisa', 'pintado', 1, 1) : null,
    milha: talvez(0.25, de(['redondo', 'amarelo']), 'cromado'),
    carroceria: puxa ? null : { id: LEITOS[(k * 3 + 1) % LEITOS.length], finish: fin('detalhe', 'pintado', 'detalhe') },
  };
  return {
    chassis, parts, trim: de(TRIM), rim: de(RIM), estilo: 'road',
    carreta: puxa ? REBOQUES[(k * 4) % REBOQUES.length] : undefined,
    sujo: r(),
  };
}

/** cor de caminhão daqui: muito branco, e bastante cor viva nos antigos */
const PINTURA: [number, number][] = [
  [0xdcdad3, 24], [0xa92a20, 12], [0x1f4c8f, 12], [0xd19a22, 9], [0x23613f, 7], [0xc05a22, 7], [0x9da0a1, 8], [0x1c2f52, 6], [0x5f1f22, 5], [0x26282b, 5], [0x4f86ad, 5], [0xc9b991, 4],
];
export function corCaminhao(r: number): number {
  let k = (r % 1) * PINTURA.reduce((a, c) => a + c[1], 0);
  let i = 0;
  while (i < PINTURA.length - 1 && k >= PINTURA[i][1]) k -= PINTURA[i++][1];
  return PINTURA[i][0];
}
const CARRETA = [0xcf9a1e, 0xb5341f, 0x24539a, 0xd9d6cc, 0x2c6b47, 0x7e858a, 0xc4591f, 0x33383d];
const _c = new THREE.Color();
const _h = { h: 0, s: 0, l: 0 };
/** troca a cor de fábrica da carreta (amarela ou laranja viva) pela sorteada, guardando claro e escuro */
function repinta(raiz: THREE.Object3D, cor: number, h0: number, h1: number): void {
  const alvo = new THREE.Color(cor);
  const vistos = new Set<THREE.BufferAttribute>();
  raiz.traverse((o) => {
    const a = (o as THREE.Mesh).geometry?.attributes.color as THREE.BufferAttribute | undefined;
    if (!a || vistos.has(a) || !(a.array instanceof Uint16Array)) return;
    vistos.add(a);
    for (let i = 0; i < a.count; i++) {
      _c.setRGB(a.getX(i), a.getY(i), a.getZ(i)).getHSL(_h);
      if (_h.s < 0.72 || _h.h < h0 || _h.h > h1 || Math.max(_c.r, _c.g, _c.b) < 0.12) continue;
      const k = Math.min(1.25, Math.max(_c.r, _c.g, _c.b) / 0.6);
      a.setXYZ(i, Math.min(1, alvo.r * k), Math.min(1, alvo.g * k), Math.min(1, alvo.b * k));
    }
  });
}
const _i = new THREE.Matrix4();
/** junta tudo o que não se mexe: um nível por distância, uma malha por material */
function assa(raiz: THREE.Object3D, longe: number): THREE.Object3D {
  raiz.updateWorldMatrix(true, true);
  _i.copy(raiz.matrixWorld).invert();
  const lista: { m: THREE.Mesh; n: number; de: number }[] = [];
  const anda = (o: THREE.Object3D, n: number, de: number) => {
    if (!o.visible && !(o.parent as THREE.LOD | null)?.isLOD) return;
    const L = o as THREE.LOD;
    if (L.isLOD) return void L.levels.forEach((v, i) => anda(v.object, i, L.levels.length));
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry.attributes.position?.count && !(m as unknown as THREE.InstancedMesh).isInstancedMesh) lista.push({ m, n, de });
    for (const c of o.children) anda(c, n, de);
  };
  anda(raiz, 0, 0);
  const nivel = (l: number) => {
    const g = new Map<string, { m: THREE.Mesh; q: THREE.BufferGeometry[] }>();
    for (const { m, n, de } of lista) {
      // peça sem níveis entra em todos. No aparelho simples a peça só tem os dois últimos níveis: conta de trás para a frente
      if (de && n !== Math.max(0, l - (3 - de))) continue;
      const mt = m.material as THREE.Material;
      const at = Object.keys(m.geometry.attributes).sort();
      const k = [mt.uuid, m.renderOrder, m.castShadow, ...at.map((a) => { const x = m.geometry.attributes[a]; return `${a}${x.itemSize}${x.array.constructor.name}${x.normalized}`; })].join();
      const q = m.geometry.index ? m.geometry.clone() : m.geometry.clone().setIndex([...Array(m.geometry.attributes.position.count).keys()]);
      q.applyMatrix4(new THREE.Matrix4().multiplyMatrices(_i, m.matrixWorld));
      let e = g.get(k);
      if (!e) g.set(k, (e = { m, q: [] }));
      e.q.push(q);
    }
    const out: THREE.Mesh[] = [];
    for (const { m, q } of g.values()) {
      const j = q.length > 1 ? mergeGeometries(q) : q[0];
      if (!j) continue;
      if (q.length > 1) q.forEach((x) => x.dispose());
      j.computeBoundingSphere();
      const n = new THREE.Mesh(j, m.material);
      n.castShadow = m.castShadow;
      n.receiveShadow = m.receiveShadow;
      n.renderOrder = m.renderOrder;
      out.push(n);
    }
    return out;
  };
  return levels((l) => nivel(l), longe);
}
/** as rodas da peça saem e entram as do trânsito, que dividem malha entre todos */
function rodas(de: THREE.Object3D[], r: number, dupla: (z: number) => boolean, cor: number, estilo: RimStyle, para: THREE.Object3D): THREE.Object3D[] {
  return de.map((o) => {
    const p = o.getWorldPosition(new THREE.Vector3());
    const d = dupla(p.z);
    const m = wheelMesh(r, d ? 0.5 : 0.3, cor, d ? 'roadDual' : estilo, 40);
    m.position.set(p.x, r, p.z);
    if (p.x < 0) m.rotation.y = Math.PI;
    const g = new THREE.Group();
    g.add(m);
    para.add(g);
    return m;
  });
}
/** reboque que vira junto com a pista: o trânsito gira `g` em volta do pino */
export interface Engate {
  g: THREE.Group;
  /** z do pino no caminhão e distância dele até o eixo da carreta */
  pino: number;
  len: number;
}
export function caminhaoBR(i: number, tinta: number, tier: number, puxa?: boolean): Car {
  const R = receita(i, puxa);
  newPlate(i * 7 + 3);
  const def = CHASSIS[R.chassis];
  const kit = buildKit({ chassis: R.chassis, parts: R.parts }, { body: tinta, trim: R.trim });
  const root = new THREE.Group();
  const todas: THREE.Object3D[] = [];
  kit.root.updateWorldMatrix(true, true);
  const rk = rodas(kit.wheels.map((w) => w.o), def.r, (z) => z < def.front - 0.5, R.rim, R.estilo, root);
  for (const w of kit.wheels) w.o.removeFromParent();
  todas.push(...rk);
  const casca = new THREE.Group();
  casca.add(assa(kit.root, 46));
  const cx = new THREE.Box3().setFromObject(casca);
  let tras = cx.min.z;
  let engate: Engate | undefined;
  if (R.carreta) {
    let t: TrailerParts;
    let len: number;
    if (R.carreta === 'graneleira') {
      len = 9.6;
      t = buildGrain(len, true, 3, true);
      t.setLoad(0.55 + (R.sujo * 0.45));
    } else if (R.carreta === 'tanque') {
      const c = buildCart('leite' as Cargo, tier);
      (t = c.cart), (len = c.haul.len);
    } else {
      const cor = CARRETA[Math.floor(R.sujo * 997) % CARRETA.length];
      const c = buildCart(R.carreta, tier, null, haulOf(R.carreta).reta === 'bau' ? undefined : cor);
      // baú fechado: ninguém vê o que tem dentro
      if (haulOf(R.carreta).reta === 'bau') c.cart.load.removeFromParent();
      (t = c.cart), (len = c.haul.len);
    }
    t.legs.visible = false;
    if (R.carreta === 'graneleira' || (R.carreta !== 'tanque' && !haulOf(R.carreta).reta)) {
      const cor = CARRETA[Math.floor(R.sujo * 997) % CARRETA.length];
      if (R.carreta === 'graneleira') repinta(t.root, cor, 0.08, 0.17);
      else for (const o of t.root.children) if (o !== t.load) repinta(o, cor, 0.0, 0.09);
    }
    const king = def.king?.[2] ?? 0;
    const g = new THREE.Group();
    const w = rodas(t.wheels, 0.5, () => true, R.rim, R.estilo, g);
    for (const o of t.wheels) o.removeFromParent();
    todas.push(...w);
    g.add(assa(t.root, 46));
    const b = new THREE.Box3().setFromObject(g);
    // gira no pino-rei
    for (const o of g.children) o.position.z -= len;
    g.position.z = king;
    casca.add(g);
    engate = { g, pino: king, len };
    tras = king - len + b.min.z;
  }
  // o trânsito conta o veículo pelo meio do comprimento
  const meio = (cx.max.z + tras) / 2;
  root.add(casca);
  // o primeiro filho é o que amassa
  root.children.sort((a, b) => +(b === casca) - +(a === casca));
  for (const o of root.children) o.position.z -= meio;
  const f = cx.max.z - meio;
  if (engate) engate.pino -= meio;
  return {
    root, wheels: todas, r: def.r, box: true, br: true, bau: false, pesado: true, len: cx.max.z - tras, engate,
    luz: { x: 0.9, yf: 0.85, zf: f, yr: 0.95, zr: tras - meio },
  };
}
