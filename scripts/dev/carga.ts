/* vitrine de uma carga: window.F(id, giro, altura, distância) → foto */
import * as THREE from 'three';
import { CARGAS } from '../../src/3d/vehicle/cargo';
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
R.setSize(760, 520);
R.toneMapping = THREE.ACESFilmicToneMapping;
const S = new THREE.Scene();
S.background = new THREE.Color(0xa9bccb);
const sol = new THREE.DirectionalLight(0xfff0d8, 3);
sol.position.set(4, 8, 5);
S.add(sol, new THREE.HemisphereLight(0xcfe0f0, 0x6b6250, 1.4), new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6a6358 })));
const C = new THREE.PerspectiveCamera(30, 760 / 520, 0.1, 200);
let atual: THREE.Object3D | null = null;
(window as unknown as { F: unknown }).F = (id: keyof typeof CARGAS, giro: number, alt: number, d: number) => {
  atual?.removeFromParent();
  S.add((atual = CARGAS[id].build(2)));
  C.position.set(Math.sin(giro) * d, alt, Math.cos(giro) * d);
  C.lookAt(0, 1.4, 0);
  R.render(S, C);
  return R.domElement.toDataURL('image/jpeg', 0.92);
};
