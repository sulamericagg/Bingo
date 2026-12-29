// Altura de cada carga em cima da carreta, com a traseira arqueada no máximo. Expõe window.__alt
import * as THREE from 'three';
import { KINDS, SPECIAL, CARGO } from '../../src/games/ouro/freight';
import { buildCart } from '../../src/games/ouro/loads';
const out: [string, number, number][] = [];
const b = new THREE.Box3();
for (const c of Object.keys(CARGO) as (keyof typeof CARGO)[]) {
  try {
    const k = buildCart(c, 2);
    k.cart.root.updateMatrixWorld(true);
    let top = -9, lado = 0;
    k.cart.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.visible) return;
      b.setFromObject(m);
      if (Number.isFinite(b.max.y)) (top = Math.max(top, b.max.y)), (lado = Math.max(lado, b.max.x, -b.min.x));
    });
    out.push([c + (KINDS.includes(c) || SPECIAL.includes(c) ? '' : ' (fora do mural)'), +top.toFixed(2), +(lado * 2).toFixed(2)]);
  } catch (e) { out.push([c + ' ERRO ' + (e as Error).message.slice(0, 80), 0, 0]); }
}
Object.assign(window, { __alt: out.sort((a, b) => b[1] - a[1]) });
