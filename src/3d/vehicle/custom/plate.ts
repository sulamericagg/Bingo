/* TEXTO NO CAMINHÃO — placa com o texto da pessoa e letreiro de pontos de luz no para-brisa. O texto já vem filtrado. */
import * as THREE from 'three';
import { MARCA } from '../../model/marca';
import { glassMat } from '../../model/mats';
import type { Kit } from '../kit';

const canvas = (w: number, h: number, fn: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const write = (x: CanvasRenderingContext2D, s: string, px: number, mw: number, cx: number, cy: number, font: string): void => {
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `800 ${px}px ${font}`;
  const l = x.measureText(s).width;
  if (l > mw) x.font = `800 ${(px * mw) / l}px ${font}`;
  x.fillText(s, cx, cy);
};
/** placa: mesmo desenho das placas da frota (model/decals.ts), com o texto escolhido */
const plateTex = (s: string) => canvas(512, 192, (x) => {
  x.fillStyle = '#eceee9';
  x.beginPath();
  x.roundRect(4, 4, 504, 184, 22);
  x.fill();
  x.fillStyle = '#2456a6';
  x.beginPath();
  x.roundRect(4, 4, 504, 42, [22, 22, 0, 0]);
  x.fill();
  x.fillStyle = '#ffffff';
  write(x, MARCA.nome.toUpperCase(), 28, 300, 256, 27, "Fredoka, 'Arial Black', Arial, sans-serif");
  x.strokeStyle = '#9da19b';
  x.lineWidth = 4;
  x.beginPath();
  x.roundRect(5, 5, 502, 182, 21);
  x.stroke();
  x.fillStyle = '#17181a';
  write(x, s, 118, 460, 256, 120, "'Arial Narrow', Fredoka, Arial, sans-serif");
});
/** pontos de luz: o texto é desenhado pequeno e cada ponto aceso vira uma bolinha */
function signTex(s: string, color: string): THREE.CanvasTexture {
  const H = 11;
  const m = document.createElement('canvas');
  const c = m.getContext('2d', { willReadFrequently: true })!;
  const font = `700 ${H}px Arial, sans-serif`;
  c.font = font;
  const W = Math.max(48, Math.min(120, Math.ceil(c.measureText(s).width) + 6));
  m.width = W;
  m.height = H + 2;
  c.font = font;
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(s, W / 2, (H + 2) / 2 + 0.5);
  const d = c.getImageData(0, 0, W, H + 2).data;
  const q = 10;
  const t = canvas(W * q, (H + 2) * q, (x) => {
    x.fillStyle = '#060708';
    x.fillRect(0, 0, W * q, (H + 2) * q);
    for (let j = 0; j < H + 2; j++) for (let i = 0; i < W; i++) {
      const on = d[(j * W + i) * 4 + 3] > 118;
      x.fillStyle = on ? color : '#14171a';
      x.beginPath();
      x.arc((i + 0.5) * q, (j + 0.5) * q, q * (on ? 0.42 : 0.24), 0, 7);
      x.fill();
    }
  });
  t.userData = { ratio: W / (H + 2) };
  return t;
}
/** o ponto mais baixo do para-brisa: [y, z] por fora, achado na própria malha do vidro */
const seen = new Map<string, [number, number]>();
function sill(kit: Kit): [number, number] {
  const id = kit.spec.chassis;
  const was = seen.get(id);
  if (was) return was;
  const e = kit.def.eye;
  const hits: [number, number][] = [];
  const v = new THREE.Vector3();
  kit.cab.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.material !== glassMat()) return;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (Math.abs(v.x) < 0.35 && v.z > e[2] + 0.3) hits.push([v.y, v.z]);
    }
  });
  const y0 = hits.length ? Math.min(...hits.map((h) => h[0])) : e[1] - 0.5;
  const near = hits.filter((h) => h[0] < y0 + 0.12);
  const out: [number, number] = [y0, near.length ? Math.min(...near.map((h) => h[1])) : kit.def.inner.dash + 0.45];
  seen.set(id, out);
  return out;
}
export class Texts {
  private live: THREE.Mesh[] = [];
  private box: THREE.Mesh | null = null;
  private was = '';
  /** placa '' = a da fila; letreiro '' ou 'nada' = sem letreiro */
  set(kit: Kit, plate: string, sign: string, color: string): void {
    const key = [kit.spec.chassis, plate, sign, color].join('|');
    // peça trocada refaz a malha do quadro e a lista de placas, mas os quadros ficam nos grupos, que são os mesmos
    if (key === this.was && this.live.every((m) => m.parent)) return;
    this.dispose();
    this.was = key;
    if (plate) {
      const map = plateTex(plate.toUpperCase().slice(0, 8));
      const mat = new THREE.MeshLambertMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      for (const q of kit.plates) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.h), mat);
        const out = new THREE.Vector3(...q.out);
        const up = new THREE.Vector3(...q.up);
        m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(out), up, out));
        m.position.set(...q.p).addScaledVector(out, 0.0025);
        this.live.push(m);
        (q.cab ? kit.cab : kit.chassis).add(m);
      }
    }
    if (sign && sign !== 'nada') {
      const map = signTex(sign.replaceAll('_', ' ').toUpperCase(), color);
      const h = 0.13;
      const w = Math.min(1.35, h * (map.userData as { ratio: number }).ratio);
      const [y, z] = sill(kit);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
      face.position.set(0, y + h / 2 + 0.05, z - 0.07);
      const c = (this.box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.028), new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.6 })));
      c.position.z = -0.0155;
      face.add(c);
      this.live.push(face);
      kit.cab.add(face);
    }
  }
  dispose(): void {
    const mats = new Set<THREE.Material>();
    for (const m of [...this.live, ...(this.box ? [this.box] : [])]) {
      m.removeFromParent();
      m.geometry.dispose();
      mats.add(m.material as THREE.Material);
    }
    for (const m of mats) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
    this.live = [];
    this.box = null;
  }
}
