/* ============================================================
 *  BLOOP PINK / MERCADINHO — guia de posicionar móvel, desenhado no chão:
 *   verde = chão livre, vermelho = ocupado; contorno = onde o móvel assenta;
 *   azul = onde o cliente para; laranja = onde o atendente fica.
 *  Tudo é um plano por área (4 chamadas de desenho no máximo), só enquanto posiciona.
 * ============================================================ */
import * as THREE from 'three';
import type { Grid, Zone } from './regras';

const mat = (tex: THREE.Texture, order: number) => {
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 - order, polygonOffsetUnits: -2 - order });
  m.fog = false;
  return m;
};
const texOf = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
};
/** gente de cima do ombro para cima, com avental (atendente) ou sacola (cliente) */
function person(g: CanvasRenderingContext2D, x: number, y: number, s: number, staff: boolean): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(0, -26, 15, 0, 7);
  g.fill();
  g.beginPath();
  g.roundRect(-25, -8, 50, 46, 18);
  g.fill();
  if (staff) {
    // boné e avental
    g.fillStyle = '#b4560c';
    g.beginPath();
    g.arc(0, -29, 15.5, Math.PI, 0);
    g.fill();
    g.fillRect(-15, -31, 34, 5);
    g.beginPath();
    g.roundRect(-13, 4, 26, 30, 5);
    g.fill();
    g.fillRect(-13, -8, 5, 14);
    g.fillRect(8, -8, 5, 14);
  } else {
    // sacola
    g.fillStyle = '#1a5fb4';
    g.beginPath();
    g.roundRect(8, 10, 26, 26, 4);
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#1a5fb4';
    g.beginPath();
    g.arc(21, 10, 8, Math.PI, 0);
    g.stroke();
  }
  g.restore();
}
function zoneTex(who: Zone['who'], w: number, d: number): THREE.Texture {
  const k = 200;
  const [c, g] = canvas(Math.max(64, Math.round(w * k)), Math.max(64, Math.round(d * k)));
  const W = c.width;
  const H = c.height;
  const col = who === 'staff' ? '#ff9a2e' : '#3a9bff';
  g.fillStyle = col;
  g.globalAlpha = 0.62;
  g.beginPath();
  g.roundRect(5, 5, W - 10, H - 10, 22);
  g.fill();
  g.globalAlpha = 1;
  g.lineWidth = 8;
  g.strokeStyle = '#fff';
  g.setLineDash([26, 16]);
  g.stroke();
  person(g, W / 2, H / 2 - 4, Math.min(1.35, H / 100), who === 'staff');
  return texOf(c);
}

export class PlaceGuide {
  readonly group = new THREE.Group();
  private zones: { who: string; m: THREE.Mesh }[] = [];
  private foot: THREE.Mesh;
  private footTex: Record<'ok' | 'bad', THREE.Texture>;
  constructor(
    scene: THREE.Object3D,
    /** grades do chão da loja */
    rooms: Grid[],
    free: (x: number, z: number) => boolean,
    private size: [number, number],
    zones: Zone[],
  ) {
    this.group.name = 'placeGuide';
    this.group.renderOrder = 3;
    for (const r of rooms) this.floor(r, free);
    const mk = (col: string) => {
      const [c, g] = canvas(256, 256);
      g.fillStyle = col;
      g.globalAlpha = 0.45;
      g.beginPath();
      g.roundRect(6, 6, 244, 244, 18);
      g.fill();
      g.globalAlpha = 1;
      g.lineWidth = 11;
      g.strokeStyle = col;
      g.stroke();
      return texOf(c);
    };
    this.footTex = { ok: mk('#38d273'), bad: mk('#ff4b5c') };
    this.foot = this.plane(size[0], size[1], this.footTex.ok, 0.018, 2);
    for (const z of zones) {
      const w = z.x1 - z.x0;
      const d = z.z1 - z.z0;
      this.zones.push({ who: z.who, m: this.plane(w - 0.02, d - 0.02, zoneTex(z.who, w, d), 0.016, 1) });
    }
    scene.add(this.group);
  }
  private plane(w: number, d: number, tex: THREE.Texture, y: number, order: number): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat(tex, order));
    m.position.y = y;
    m.renderOrder = 3 + order;
    this.group.add(m);
    return m;
  }
  private floor(r: Grid, free: (x: number, z: number) => boolean): void {
    const { nx, nz } = r;
    const px = nx * nz > 1200 ? 16 : 32;
    const [c, g] = canvas(nx * px, nz * px);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const ok = free(r.x0 + (i + 0.5) * r.cx, r.z0 + (j + 0.5) * r.cz);
        g.fillStyle = ok ? 'rgba(74,222,128,.34)' : 'rgba(255,86,100,.30)';
        g.beginPath();
        g.roundRect(i * px + 1.5, j * px + 1.5, px - 3, px - 3, px * 0.2);
        g.fill();
      }
    const m = this.plane(nx * r.cx, nz * r.cz, texOf(c), 0.013, 0);
    m.position.x = r.x0 + (nx * r.cx) / 2;
    m.position.z = r.z0 + (nz * r.cz) / 2;
  }
  /** contorno do tamanho exato dos quadradinhos ocupados (já girado) */
  fit(w: number, d: number): void {
    this.foot.scale.set(w / this.size[0], 1, d / this.size[1]);
  }
  /** move o contorno e as áreas; as áreas saem do cálculo já giradas */
  update(x: number, z: number, r: number, ok: boolean, zones: Zone[], t: number): void {
    this.foot.position.x = x;
    this.foot.position.z = z;
    const fm = this.foot.material as THREE.MeshBasicMaterial;
    fm.map = ok ? this.footTex.ok : this.footTex.bad;
    fm.opacity = 0.8 + Math.sin(t * 5) * 0.2;
    zones.forEach((zn, i) => {
      const m = this.zones[i]?.m;
      if (!m) return;
      m.position.x = (zn.x0 + zn.x1) / 2;
      m.position.z = (zn.z0 + zn.z1) / 2;
      m.rotation.y = (r * Math.PI) / 2;
    });
  }
  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.group.children as THREE.Mesh[]) {
      o.geometry.dispose();
      (o.material as THREE.MeshBasicMaterial).map?.dispose();
      (o.material as THREE.Material).dispose();
    }
    this.footTex.ok.dispose();
    this.footTex.bad.dispose();
  }
}
