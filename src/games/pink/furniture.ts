/* ============================================================
 *  BLOOP PINK — móveis 3D (bordas arredondadas, laca, madeira, mármore, vidro, LED).
 *  Cada móvel é montado com o Builder (um Mesh por material) + sombra de contato.
 *  Espaço local: frente = +z (lado do cliente), chão em y = 0.
 * ============================================================ */
import * as THREE from 'three';
import { FURN, slotSpecs, type FurnKind, type SlotSpec } from './data';
import type { Kit } from './mats';
import { buildMovel } from './moveis';
import { buildMovel2 } from './moveis2';
import { Builder } from './shapes';

export interface FurnModel {
  group: THREE.Group;
  slots: SlotSpec[];
  /** porta, tampa, gaveta: 0 fechado … 1 aberto */
  open?: (k: number) => void;
  /** esteira do caixa (metros andados) */
  belt?: (m: number) => void;
}


function rugCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f6c6d8';
  x.fillRect(0, 0, 256, 256);
  for (let r = 120; r > 0; r -= 14) {
    x.strokeStyle = r % 28 ? '#fbe2ec' : '#e89ab8';
    x.lineWidth = 6;
    x.beginPath();
    x.ellipse(128, 128, r, r * 0.95, 0, 0, Math.PI * 2);
    x.stroke();
  }
  // fiapos
  for (let i = 0; i < 4000; i++) {
    x.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`;
    x.fillRect(Math.random() * 256, Math.random() * 256, 1, 2);
  }
  return c;
}

export function buildFurniture(kit: Kit, kind: FurnKind): FurnModel {
  const def = FURN[kind];
  const b = new Builder();
  const W = def.w;
  const D = def.d;
  const H = def.h;

  const group0 = new THREE.Group();
  const mov = buildMovel(kit, kind, W, D, H, b, group0);
  if (!mov && !buildMovel2(kit, kind, W, D, H, b) && kind === 'rug') {
    const g = new THREE.CircleGeometry(1, 48);
    g.rotateX(-Math.PI / 2);
    g.scale(W / 2, 1, D / 2);
    b.add(g, kit.canvasMat('rug', kit.has('rug') ? (null as never) : rugCanvas(), { rough: 0.95 }), 0, 0.006, 0);
  }
  const group = b.build({ shadow: kit.tier >= 3, receive: true });
  for (const c of [...group0.children]) group.add(c);
  // sombra de contato (AO assada)
  if (!def.flat) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), kit.shadowMat());
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.004;
    if (kind === 'art') sh.visible = false;
    const round = kind === 'tableRound' || kind === 'plant' || kind === 'pouf' || kind === 'flowers' || kind === 'lamp';
    sh.scale.set(W * (round ? 1.5 : 1.35) + 0.15, D * (round ? 1.5 : 1.5) + 0.15, 1);
    sh.renderOrder = -1;
    group.add(sh);
  }
  group.userData.kind = kind;
  return { group, slots: slotSpecs(kind), open: mov?.open, belt: mov?.belt };
}
