/* Quanto cada roda pode subir antes de encostar no para-lama, na lataria ou no quadro (cm), por carroceria e altura de oficina, e nas carretas.
 * npx esbuild scripts/dev/folga.ts --bundle --platform=node --format=esm --loader:.webp=empty --loader:.woff2=empty --loader:.css=empty --define:import.meta.env='{}' --outfile=/tmp/folga.mjs && node /tmp/folga.mjs */
import './semtela';
import * as THREE from 'three';
import { partsOf, LOOK_GOLD } from '../../src/3d/vehicle/custom/look';
import { buildKit, CHASSIS } from '../../src/3d/vehicle/kit';
import { buildCart } from '../../src/games/ouro/loads';

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3();
/** menor subida livre e quanto o desenho já encosta parado */
export function folga(objs: THREE.Object3D[], x: number, z: number, r: number, w: number): [number, number] {
  let min = 9, dentro = 0;
  const ponto = () => {
    if (Math.abs(p.x - x) > w || Math.abs(p.z - z) > r * 0.985 || p.y < r) return;
    const g = p.y - r - Math.sqrt(r * r - (p.z - z) ** 2);
    if (g < -0.004) dentro = Math.min(dentro, g);
    else min = Math.min(min, g);
  };
  for (const o of objs) {
    o.updateMatrixWorld(true);
    o.traverse((q) => {
      const l = q as THREE.LOD;
      if (!l.isLOD) return;
      l.levels[0].object.traverse((k) => {
        const m = k as THREE.Mesh;
        if (!m.isMesh) return;
        const P = m.geometry.getAttribute('position');
        if (!P) return;
        const I = m.geometry.index;
        const n = I ? I.count : P.count;
        for (let i = 0; i < n; i += 3) {
          const [i0, i1, i2] = I ? [I.getX(i), I.getX(i + 1), I.getX(i + 2)] : [i, i + 1, i + 2];
          a.fromBufferAttribute(P, i0).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, i1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, i2).applyMatrix4(m.matrixWorld);
          if (Math.max(a.y, b.y, c.y) < r || Math.min(a.z, b.z, c.z) > z + r || Math.max(a.z, b.z, c.z) < z - r || Math.min(a.x, b.x, c.x) > x + w || Math.max(a.x, b.x, c.x) < x - w) continue;
          const N = Math.min(40, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), a.distanceTo(c)) / 0.04)));
          for (let u = 0; u <= N; u++) for (let v = 0; v <= N - u; v++) { p.copy(a).multiplyScalar(1 - (u + v) / N).addScaledVector(b, u / N).addScaledVector(c, v / N); ponto(); }
        }
      });
    });
  }
  return [min, dentro];
}
const cm = (v: number) => (v > 8 ? '  - ' : (v * 100).toFixed(1).padStart(4));
const k0 = { ...partsOf(LOOK_GOLD) };
for (const ch of Object.keys(CHASSIS) as (keyof typeof CHASSIS)[]) {
  const l: string[] = [];
  for (const h of [-0.1, -0.05, 0, 0.1]) {
    const k = buildKit({ chassis: ch, parts: k0, sus: [h, h] }, { inside: false });
    const d = k.def;
    const [f, fi] = folga([k.chassis, k.cab], d.xf, d.front, d.r, 0.15);
    const t = d.rear.map((z) => folga([k.chassis, k.cab], d.xr, z, d.r, 0.31));
    l.push(`${h * 100}: f${cm(f)}${fi ? '!' + cm(fi) : ''} t${cm(Math.min(...t.map((q) => q[0])))}${Math.min(...t.map((q) => q[1])) ? '!' + cm(Math.min(...t.map((q) => q[1]))) : ''}`);
  }
  console.log(ch.padEnd(10), l.join(' | '));
}
for (const [n, cg] of [['graneleira', 'graos'], ['tanque', 'combustivel'], ['prancha', 'tijolo']] as const) {
  const k = buildCart(cg, 1);
  const l: string[] = [];
  for (const h of [-0.09, -0.02, 0, 0.1]) {
    k.rake.set(h, h);
    const m = new Set(k.cart.wheels.map((w) => +w.position.z.toFixed(2)));
    const r = k.cart.wheels[0].position.y;
    const q = [...m].map((z) => folga([k.rake.stance], k.cart.wheels[0].position.x, z, r, 0.26));
    l.push(`${h * 100}: ${q.map((v) => cm(v[0]) + (v[1] ? '!' + cm(v[1]) : '')).join(' ')}`);
  }
  console.log(n.padEnd(10), 'r', k.cart.wheels[0].position.y, 'x', k.cart.wheels[0].position.x, l.join(' | '));
}
