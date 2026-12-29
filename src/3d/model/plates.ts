/* Placa de carro com número próprio: um retângulo fino com desenho nosso, para pôr por cima da peça branca. */
import * as THREE from 'three';

const L = 'ABCDEFGHJKLMNPRSTUVWXYZ';
/** número fixo para cada semente (nunca repete entre vizinhos) */
export function plateText(seed: number): string {
  let s = (Math.imul(seed + 11, 2654435761) >>> 0) + 1;
  const r = (n: number) => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 8) % n;
  return `${L[r(23)]}${L[r(23)]}${L[r(23)]} ${r(10)}${L[r(10)]}${r(10)}${r(10)}`;
}
export function plateMat(text: string): THREE.MeshLambertMaterial {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const x = c.getContext('2d')!;
  x.fillStyle = '#eceee9';
  x.fillRect(0, 0, 256, 80);
  x.fillStyle = '#2456a6';
  x.fillRect(0, 0, 256, 17);
  x.fillStyle = '#17181a';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '700 52px Fredoka, system-ui, sans-serif';
  x.fillText(text, 128, 51, 236);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
}
export function plate(m: THREE.Material, w: number, h: number, y: number, z: number, back = false): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 4, 1), m);
  o.position.set(0, y, z);
  if (back) o.rotation.y = Math.PI;
  return o;
}
