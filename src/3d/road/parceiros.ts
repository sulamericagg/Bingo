/* ============================================================
 *  EMPRESAS DOS NOSSOS OUTROS JOGOS NA ESTRADA — baú pintado e outdoor. Uma textura só (2×2 quadros 3:1) para
 *  tudo; os baús são UM desenho instanciado para todos os caminhões. Só existe em quem entrega a textura
 *  (usaAtlas, chamado pelo mapa do Ouro Truck); sem ela, nada muda no trânsito.
 *  A textura é feita por scripts/ouro-app/universo.mjs a partir da marca de cada jogo.
 * ============================================================ */
import * as THREE from 'three';
import { geom } from '../model/mb';
import { S, solidMat } from '../model/mats';

/** quadros da textura, nesta ordem, com a cor da cabine de cada empresa */
export const PARCEIROS = ['pink', 'fabrica', 'mercadinho', 'mundo'] as const;
export const CABINE = [0xe0558f, 0x2f6fc0, 0x3a8f43, 0x5b33a8];
let mat: THREE.MeshLambertMaterial | null = null;
export const temAtlas = (): boolean => !!mat;
export function usaAtlas(url: string): void {
  if (mat) return;
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  mat = new THREE.MeshLambertMaterial({ map: tex });
}
const canto = (i: number): [number, number] => [(i % 2) / 2, i < 2 ? 0.5 : 0];
/** põe o plano no quadro i (com uma beirada para a cor do vizinho não vazar de longe) */
function quadro(g: THREE.BufferGeometry, i: number): THREE.BufferGeometry {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const [u, v] = canto(i);
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u + (0.008 + uv.getX(k) * 0.984) / 2, v + (0.02 + uv.getY(k) * 0.96) / 2);
  return g;
}
/** os dois lados do baú (medidas de pesados.ts) */
export class Baus {
  private m: THREE.InstancedMesh;
  private cel: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(cena: THREE.Object3D, private max = 4) {
    const g = new THREE.BufferGeometry();
    const p: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    for (const e of [1, -1])
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        // de fora, o começo do letreiro fica à esquerda de quem lê
        p.push(e * 1.252, 1.17 + b * 2.31, -1.25 + e * (3.86 - a * 7.72));
        nor.push(e, 0, 0);
        uv.push((0.008 + a * 0.984) / 2, (0.02 + b * 0.96) / 2);
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.cel = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    g.setAttribute('aCel', this.cel);
    const q = mat!.clone();
    q.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCel;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv += aCel;');
    };
    q.customProgramCacheKey = () => 'bau-parceiro';
    this.m = new THREE.InstancedMesh(g, q, max);
    this.m.frustumCulled = false;
    this.m.count = 0;
    this.m.visible = false;
    this.m.userData.own = true;
    cena.add(this.m);
  }
  begin(): void {
    this.n = 0;
  }
  put(o: THREE.Object3D, i: number): void {
    if (this.n >= this.max) return;
    o.updateMatrix();
    this.m.setMatrixAt(this.n, o.matrix);
    this.cel.setXY(this.n++, ...canto(i));
  }
  end(): void {
    this.m.count = this.n;
    this.m.visible = this.n > 0;
    if (!this.n) return;
    this.m.instanceMatrix.needsUpdate = true;
    this.cel.needsUpdate = true;
  }
}
/** outdoor de beira de estrada: 9 × 3 m sobre postes. Frente em +z, pé no chão */
export function outdoor(i: number): THREE.Group {
  const G = new THREE.Group();
  const y = 4.3;
  const m = new THREE.Mesh(quadro(new THREE.PlaneGeometry(9, 2.93), i), mat!);
  m.position.set(0, y, 0.09);
  const v = new THREE.Mesh(
    geom((b) => {
      b.use(S.paintMatte, 0xe9e6dd).box(9.3, 3.22, 0.1, 0, y, 0.02, 0.02);
      b.use(S.wood, 0x6f6256);
      for (const x of [-3.6, -1.2, 1.2, 3.6]) b.box(0.2, y + 2.3, 0.2, x, (y + 0.7) / 2, -0.16, 0.02);
      b.use(S.wood, 0x7d6f60);
      for (const h of [y - 1.2, y, y + 1.2]) b.box(9.1, 0.14, 0.08, 0, h, -0.07, 0.01);
      for (const x of [-3.6, 3.6]) b.bar([x, y - 0.6, -0.2], [x, -0.7, -2.1], 0.09, 6);
    }),
    solidMat(),
  );
  m.userData.own = v.userData.own = true;
  G.add(m, v);
  return G;
}
