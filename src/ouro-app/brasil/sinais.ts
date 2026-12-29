/* PLACAS DE TRÂNSITO num desenho só (arte/sinais.webp, scripts/ouro-app/sinais.mjs): uma textura e um material para
 * todas. `sinal(nome, lado)` devolve só a frente, virada para +z, centrada na origem; refletem o farol. */
import * as THREE from 'three';
import url from '../arte/sinais.webp';
import { retro } from '../../3d/road/retro';
import { CHEIO, COLUNAS, LINHAS, type Nome, SINAIS } from './sinais-lista';

let mat: THREE.Material | null = null;
const formas = new Map<string, THREE.PlaneGeometry>();
export function sinal(nome: Nome, lado: number): THREE.Mesh {
  if (!mat) {
    const tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    mat = retro(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5 }));
  }
  const k = nome + lado;
  let g = formas.get(k);
  if (!g) {
    const i = SINAIS[nome][0];
    g = new THREE.PlaneGeometry(lado / CHEIO, lado / CHEIO);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let q = 0; q < 4; q++) uv.setXY(q, ((i % COLUNAS) + uv.getX(q)) / COLUNAS, 1 - (Math.floor(i / COLUNAS) + 1 - uv.getY(q)) / LINHAS);
    formas.set(k, g);
  }
  return new THREE.Mesh(g, mat);
}
export { type Nome, SINAIS };
