/* ============================================================
 *  PUNHO 3D da 1ª pessoa — palma, quatro dedos, polegar e antebraço
 *  nas cores do personagem. O cabo passa pelo eixo y; os dedos fecham
 *  para -x e o antebraço sai para +x, para baixo. ~12 cm, uma malha só.
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HandColors } from './hand';

const cache = new Map<string, THREE.BufferGeometry>();
/** `open`: palma para cima (segura uma coisa em cima da mão) */
export function fistGeo(c: HandColors, open = false): THREE.BufferGeometry {
  const key = c.light + c.dark + c.belly + open;
  const old = cache.get(key);
  if (old) return old;
  const P: THREE.BufferGeometry[] = [];
  const blob = (x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: string, rz = 0, ry = 0): void => {
    const g = new THREE.SphereGeometry(1, 12, 9).scale(sx, sy, sz).rotateZ(rz).rotateY(ry).translate(x, y, z).toNonIndexed();
    const col = new THREE.Color(hex);
    const low = new THREE.Color(c.dark).lerp(col, 0.45);
    const nor = g.getAttribute('normal');
    const n = nor.count;
    const a = new Float32Array(n * 3);
    const k = new THREE.Color();
    for (let i = 0; i < n; i++) {
      k.copy(low).lerp(col, Math.min(1, Math.max(0, nor.getY(i) * 0.6 + 0.62)));
      a.set([k.r, k.g, k.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    P.push(g);
  };
  if (open) {
    blob(0, -0.03, 0, 0.085, 0.034, 0.075, c.light);
    blob(0, -0.012, 0, 0.06, 0.02, 0.052, c.belly);
    for (let i = 0; i < 4; i++) blob(-0.055 + i * 0.036, 0.004, -0.078 + Math.abs(i - 1.5) * 0.008, 0.019, 0.022, 0.034, c.light);
    blob(-0.092, 0.004, 0.0, 0.028, 0.021, 0.022, c.light, 0.5);
    blob(0.05, -0.1, 0.07, 0.055, 0.1, 0.055, c.light, 0.45);
  } else {
    blob(0.035, 0, 0, 0.047, 0.064, 0.052, c.light);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) blob(-0.006, 0.046 - i * 0.031, s * 0.032, 0.038, 0.0175, 0.024, c.light, 0, s * 0.25);
    for (let i = 0; i < 4; i++) blob(-0.036, 0.046 - i * 0.031, 0, 0.02, 0.016, 0.03, c.light);
    blob(-0.01, 0.068, 0.006, 0.036, 0.018, 0.024, c.belly, 0.35);
    blob(0.085, -0.085, 0, 0.052, 0.115, 0.052, c.light, 0.62);
  }
  const g = mergeGeometries(P)!;
  for (const q of P) q.dispose();
  cache.set(key, g);
  return g;
}
