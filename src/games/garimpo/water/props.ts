/* ============================================================
 *  GARIMPO BRUTO — água: modelos (poço, bomba com gerador, cano, dinamite, cano da represa)
 *  e ícones (do kit src/ui/hud3d).
 * ============================================================ */
import * as THREE from 'three';
import { H3I } from '../../../ui/hud3d/icons';
import { Kit } from '../kit';
import { C } from '../models';
import type { Terrain } from '../terrain';

export const WIC = {
  drop: H3I.drop, dyn: H3I.dynamite, well: H3I.well, pump: H3I.pump, pipe: H3I.pipe, fuel: H3I.fuel,
  end: H3I.check, cancel: H3I.close, dam: H3I.dam, tank: H3I.tank,
};

export function buildWell(): THREE.Group {
  const k = new Kit({ y: 0.3, k: 0.3 });
  k.cyl(1.0, 1.1, 0.8, C.concrete, 0, 0.4, 0, 14);
  k.cyl(0.78, 0.78, 0.82, 0x1d3440, 0, 0.42, 0, 14);
  for (const sx of [0.95, -0.95]) k.box(0.14, 1.9, 0.14, C.wood, sx, 1.3, 0);
  k.rbox(2.4, 0.12, 1.4, 0.04, C.roof, 0, 2.3, 0.35, 0.45, 0, 0);
  k.rbox(2.4, 0.12, 1.4, 0.04, C.roof, 0, 2.3, -0.35, -0.45, 0, 0);
  k.cylX(0.1, 1.9, C.woodL, 0, 1.6, 0);
  k.box(0.08, 0.5, 0.08, C.steel, 1.0, 1.4, 0.2);
  k.cyl(0.18, 0.15, 0.3, C.steelD, 0, 1.0, 0, 8);
  return k.build();
}
export function buildPump(): THREE.Group {
  const k = new Kit({ y: 0.3, k: 0.4 });
  k.rbox(1.7, 0.18, 1.1, 0.04, C.steelD, 0, 0.09, 0);
  // gerador a diesel
  k.rbox(0.9, 0.7, 0.9, 0.08, C.yellow, -0.35, 0.55, 0);
  k.rbox(0.5, 0.25, 0.7, 0.05, C.dark, -0.35, 1.0, 0);
  k.cyl(0.05, 0.05, 0.5, C.steel, -0.65, 1.2, 0.3, 6);
  // bomba centrífuga
  k.cylX(0.32, 0.4, C.teal, 0.45, 0.45, 0, 14);
  k.cylX(0.12, 0.5, C.steel, 0.85, 0.45, 0);
  k.cyl(0.1, 0.1, 0.5, C.steel, 0.45, 0.85, 0, 8);
  k.decal('warn', 0.3, 0.3, -0.35, 0.6, 0.46);
  return k.build();
}
export function buildDynamite(): THREE.Group {
  const k = new Kit();
  for (let i = 0; i < 3; i++) k.cyl(0.07, 0.07, 0.42, C.red, (i - 1) * 0.15, 0.21, 0, 8);
  k.box(0.48, 0.06, 0.16, C.black, 0, 0.3, 0);
  k.use('glow').ball(0.06, 0xffd23a, 0.05, 0.55, 0);
  return k.build(false);
}

const pipeMat = new THREE.MeshPhongMaterial({ color: 0x2b5f8a, shininess: 40 });
const pipeMatOutlet = new THREE.MeshPhongMaterial({ color: 0x5c5f63, shininess: 30 });
/** cano deitado no chão entre dois pontos (segue o terreno, levantado 0,2 m) */
export function buildPipe(T: Terrain, ax: number, az: number, bx: number, bz: number, outlet = false): THREE.Mesh {
  const L = Math.hypot(bx - ax, bz - az);
  // amostra a cada ~1,2 m: o cano deita no chão (não atravessa morrinhos)
  const n = Math.max(2, Math.min(110, Math.ceil(L / 1.2)));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    // nunca enterra: maior altura do terreno perto do ponto
    let y = -1e9;
    for (const o of [-0.45, 0, 0.45]) y = Math.max(y, T.heightAt(x + ((bx - ax) / L) * o, z + ((bz - az) / L) * o));
    pts.push(new THREE.Vector3(x, y + (outlet ? 0.22 : 0.14), z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, n * 2, outlet ? 0.2 : 0.13, 6, false);
  const m = new THREE.Mesh(g, outlet ? pipeMatOutlet : pipeMat);
  m.castShadow = false;
  return m;
}
