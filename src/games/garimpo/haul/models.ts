/* ============================================================
 *  GARIMPO — modelos da estrada: bomba de posto, placa, casinhas de cidade e carros do trânsito
 *  (caminhões e carretas estão em ../models/).
 *  Tudo no Kit (cantos arredondados, vidro/cromo, luzes acesas, sujeira embaixo).
 *  Origem: centro do eixo traseiro no chão; frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { Kit } from '../kit';
import { C } from '../models';

const TIRE = 0x1c1c1f;

/** bomba de combustível com cobertura (posto) */
export function buildPump(): THREE.Group {
  const k = new Kit();
  k.rbox(9, 0.3, 6, 0.08, C.white, 0, 5.2, 0);
  k.rbox(9.1, 0.35, 0.2, 0.05, C.red, 0, 5.05, 3.0);
  k.rbox(9.1, 0.35, 0.2, 0.05, C.red, 0, 5.05, -3.0);
  for (const x of [-3.8, 3.8]) k.rbox(0.35, 5, 0.35, 0.05, C.white, x, 2.5, 0);
  for (const x of [-1.6, 1.6]) {
    k.rbox(0.9, 1.7, 0.6, 0.1, 0x2fa84a, x, 0.85, 0);
    k.rbox(0.7, 0.4, 0.04, 0.03, 0xe8fff0, x, 1.3, 0.31);
    k.cyl(0.04, 0.04, 0.9, C.black, x + 0.5, 0.9, 0.1, 6, 0, 0, 0.4);
  }
  k.rbox(1.2, 0.3, 4.5, 0.05, C.concrete, 0, 0.15, 0);
  k.fine((kk) => kk.use('glow').box(8.6, 0.06, 5.6, 0xfff3d0, 0, 5.03, 0).use('paint'));
  return k.build();
}

/** casinha de cidade/parada (cores variadas) */
export function buildShop(col: number, sign: number): THREE.Group {
  const k = new Kit({ y: 0.6, k: 0.3 });
  k.rbox(8, 3.2, 6, 0.08, col, 0, 1.6, 0);
  k.rbox(8.6, 0.3, 6.6, 0.05, C.roof, 0, 3.35, 0);
  k.rbox(8.4, 0.6, 1.8, 0.05, sign, 0, 3.0, 3.6, -0.15);
  k.box(1.4, 2.2, 0.06, C.wood, -2, 1.1, 3.02);
  k.use('shiny').box(2.6, 1.3, 0.05, C.glassL, 1.6, 1.6, 3.02).use('paint');
  k.fine((kk) => {
    for (const x of [-3, 3]) kk.use('glow').box(0.25, 0.25, 0.1, 0xffe0a0, x, 2.6, 3.1).use('paint');
  });
  return k.build();
}

/** carro do trânsito (pequeno, uma malha) */
export function buildCar(col: number): THREE.Group {
  const k = new Kit({ y: 0.4, k: 0.3 });
  k.rbox(1.8, 0.6, 4.2, 0.18, col, 0, 0.6, 0);
  k.rbox(1.6, 0.55, 2.2, 0.2, col, 0, 1.15, -0.2);
  k.use('shiny').box(1.5, 0.45, 0.04, C.glass, 0, 1.15, 0.92, -0.4).box(1.5, 0.45, 0.04, C.glass, 0, 1.15, -1.32, 0.3).use('paint');
  for (const x of [0.8, -0.8]) for (const z of [1.3, -1.3]) k.cylX(0.33, 0.24, TIRE, x, 0.33, z, 10);
  for (const s of [1, -1]) {
    k.use('glow').box(0.32, 0.14, 0.03, C.light, s * 0.6, 0.7, 2.1).use('paint');
    k.use('glow').box(0.3, 0.14, 0.03, C.redL, s * 0.6, 0.75, -2.11).use('paint');
  }
  return k.build();
}

/** placa verde de rodovia (texto desenhado no canvas) */
export function buildSign(lines: string[]): THREE.Group {
  const g = new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const x = cv.getContext('2d')!;
  x.fillStyle = '#1f6a3a';
  x.fillRect(0, 0, 512, 256);
  x.strokeStyle = '#fff';
  x.lineWidth = 10;
  x.strokeRect(10, 10, 492, 236);
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  lines.forEach((l, i) => {
    x.font = `800 ${i === 0 ? 54 : 46}px system-ui, sans-serif`;
    x.fillText(l, 256, 256 / (lines.length + 1) * (i + 1), 470);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.5), new THREE.MeshLambertMaterial({ map: tex }));
  board.position.y = 5.2;
  g.add(board);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.5), new THREE.MeshLambertMaterial({ color: 0x8a8f96 }));
  back.rotation.y = Math.PI;
  back.position.y = 5.2;
  back.position.z = -0.02;
  g.add(back);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6.4, 6), new THREE.MeshLambertMaterial({ color: 0x8a8f96 }));
  for (const px of [-1.8, 1.8]) {
    const p = pole.clone();
    p.position.set(px, 3.2, -0.08);
    g.add(p);
  }
  return g;
}
