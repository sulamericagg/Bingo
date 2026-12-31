/* vitrine dos caminhões do trânsito: window.F(i, puxa, giro, altura, nivel) */
import * as THREE from 'three';

import { caminhaoBR, corCaminhao, receita } from '../../src/3d/road/caminhoes';
import { buildCart } from '../../src/games/ouro/loads';
import type { Cargo } from '../../src/games/ouro/freight';
import { Suja } from '../../src/3d/road/suja';
import { setLod } from '../../src/3d/model/level';
const q = new URLSearchParams(location.search);
setLod(q.has('leve') ? 1 : 0);
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
R.setSize(760, 400);
R.toneMapping = THREE.ACESFilmicToneMapping;
R.shadowMap.enabled = true;
document.body.append(R.domElement);
const S = new THREE.Scene();
S.background = new THREE.Color(0xa9bccb);
const sol = new THREE.DirectionalLight(0xfff0d8, 3);
sol.position.set(4, 8, 5);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
const ch = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x55585a, roughness: 0.95 }));
ch.receiveShadow = true;
S.add(sol, new THREE.HemisphereLight(0xcfe0f0, 0x6b6250, 1.4), ch);
const C = new THREE.PerspectiveCamera(30, 760 / 400, 0.1, 200);
let atual: THREE.Object3D | null = null;
const w = window as unknown as { F: unknown; pronto: boolean };
w.F = (i: number, puxa: boolean, giro: number, alt: number, nivel: number, k = 1.5, barro = 0, poeira = 0) => {
  atual?.removeFromParent();
  const t0 = performance.now();
  const c = caminhaoBR(i, corCaminhao((i * 0.618034 + 0.13) % 1), 2, puxa);
  const ms = performance.now() - t0;
  const sj = new Suja(c.root, c.wheels, true);
  sj.barro = barro; sj.poeira = poeira; sj.alto = 1.1 + barro * 0.7; sj.anda(0, 0, 0, 0);
  S.add((atual = c.root));
  c.root.traverse((o) => { const l = o as THREE.LOD; if (l.isLOD) { l.autoUpdate = false; l.levels.forEach((e, q) => (e.object.visible = q === Math.min(nivel, l.levels.length - 1))); } });
  const d = c.len * k;
  C.position.set(Math.sin(giro) * d, alt, Math.cos(giro) * d);
  C.lookAt(0, 1.6, 0);
  R.render(S, C);
  return { r: receita(i, puxa), len: c.len, ms: Math.round(ms), tri: R.info.render.triangles, calls: R.info.render.calls, url: R.domElement.toDataURL('image/jpeg', 0.9) };
};
w.pronto = true;
/** só a carreta com a carga: window.G(carga, giro, altura, distância) */
(w as unknown as { G: unknown }).G = (c: string, giro: number, alt: number, k: number, ab = 0) => {
  atual?.removeFromParent();
  const t = buildCart(c as Cargo, 2);
  t.cart.root.position.z = -t.haul.len / 2;
  t.cart.portas?.(ab);
  const g = new THREE.Group();
  g.add(t.cart.root);
  S.add((atual = g));
  C.position.set(Math.sin(giro) * k, alt, Math.cos(giro) * k);
  C.lookAt(0, 1.9, 0);
  R.render(S, C);
  return { tri: R.info.render.triangles, url: R.domElement.toDataURL('image/jpeg', 0.92) };
};
