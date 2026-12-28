/* ============================================================
 *  GARIMPO — CÉU DO DIA E DA NOITE (visual do clima compartilhado).
 *  Passa hora e clima para o módulo comum (atmos.ts) e cuida do que é do lugar: risco do
 *  relâmpago, faróis acesos nas máquinas, lanterna na cabeça do garimpeiro e postes.
 *  Sem alocação por quadro: cores/vetores pré-alocados.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { windTime } from '../../../3d/nature';
import { buildLampPost, buildWire, LAMP_H, LAMP_X } from '../scenery';
import { weather } from '../weather';
import type { Machine } from '../machines';
import type { World } from '../world';

const _v = new THREE.Vector3();

/** posições dos faróis por máquina (locais; frente +z) */
const LAMPS: Record<string, [number, number, number, number]> = {
  pickup: [0.68, 0.26, 2.5, 7],
  truck: [0.95, 0.42, 3.7, 9],
  excavator: [0.45, 2.15, 1.2, 8],
  dozer: [0.5, 0.6, 2.2, 8],
};

export function glowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,240,200,.55)');
  g.addColorStop(1, 'rgba(255,220,160,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** cone de luz aditivo (farol), apontado para +z, ápice na origem */
let beamGeo: THREE.BufferGeometry | null = null;
export const beamU = { uK: { value: 0 } };
let beamMat: THREE.ShaderMaterial | null = null;
export function beam(len: number, rad: number): THREE.Mesh {
  if (!beamGeo) {
    const g = new THREE.CylinderGeometry(1, 0.06, 1, 14, 1, true);
    g.translate(0, -0.5, 0);
    g.rotateX(-Math.PI / 2);
    beamGeo = g;
  }
  if (!beamMat)
    beamMat = new THREE.ShaderMaterial({
      uniforms: beamU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: 'varying float vL; varying float vE; void main(){ vL = position.z; vec4 v = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normal); vE = abs(dot(n, normalize(v.xyz))); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'uniform float uK; varying float vL; varying float vE; void main(){ float a = pow(clamp(1.0 - vL, 0.0, 1.0), 2.5) * vE * vE * 0.045 * uK; gl_FragColor = vec4(1.0, 0.93, 0.72, a); }',
    });
  const m = new THREE.Mesh(beamGeo, beamMat);
  m.scale.set(rad, rad * 0.55, len);
  m.rotation.x = 0.1;
  m.renderOrder = 5;
  m.frustumCulled = false;
  return m;
}

export interface LampPost {
  x: number;
  z: number;
  y: number;
}

export class SkyRig {
  private beams = new Map<Machine, THREE.Group>();
  private head: THREE.Group;
  private spot: THREE.SpotLight | null = null;
  private campL: THREE.PointLight[] = [];
  private halos: THREE.Sprite[] = [];
  private bulbs: THREE.Mesh[] = [];
  private bulbMat = new THREE.MeshBasicMaterial({ color: 0x5a5040 });
  private glow = glowTex();
  private windPh = 0;
  private bolt: THREE.Mesh;
  private boltPos: Float32Array;
  private lastFlash = 0;
  /** 0..1 noite efetiva usada pelos faróis (inclui temporal escuro) */
  dark = 0;

  constructor(
    private w: World,
    private tier: Tier,
    lamps: LampPost[],
    /** COMEÇO DO ZERO: postes de luz pertencem à lavadora (aparecem quando ela é construída) */
    own: (o: THREE.Object3D) => void = () => {},
  ) {
    const sc = w.scene;
    // raio: 20 segmentos em zigue-zague (buffer fixo, refeito a cada relâmpago)
    this.boltPos = new Float32Array(20 * 6 * 3);
    const bg0 = new THREE.BufferGeometry();
    bg0.setAttribute('position', new THREE.BufferAttribute(this.boltPos, 3));
    this.bolt = new THREE.Mesh(bg0, new THREE.MeshBasicMaterial({ color: 0xf4f0ff, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    this.bolt.renderOrder = -7;
    sc.add(this.bolt);
    // lanterna de cabeça do garimpeiro
    this.head = new THREE.Group();
    const hb = beam(6, 1.6);
    hb.position.set(0, 1.75, 0.2);
    hb.rotation.x = 0.35;
    this.head.add(hb);
    // farol de verdade só na máquina do jogador (custa uma luz no shader: Baixo+)
    if (tier >= 1) {
      const sp = new THREE.SpotLight(0xfff0d0, 0, 46, 0.62, 0.55, 1);
      sp.castShadow = false;
      sc.add(sp, sp.target);
      this.spot = sp;
    }
    // postes do acampamento
    const bg = new THREE.SphereGeometry(0.085, 12, 8);
    const wire: THREE.Vector3[] = [];
    lamps.forEach((l, i) => {
      const pole = buildLampPost();
      const ry = i * 1.9 + 0.4;
      const bx = l.x + Math.cos(ry) * LAMP_X;
      const bz = l.z - Math.sin(ry) * LAMP_X;
      pole.position.set(l.x, l.y, l.z);
      pole.rotation.y = ry;
      wire.push(new THREE.Vector3(l.x, l.y + 4.62, l.z));
      sc.add(pole);
      own(pole);
      const b = new THREE.Mesh(bg, this.bulbMat);
      b.position.set(bx, l.y + LAMP_H, bz);
      sc.add(b);
      own(b);
      this.bulbs.push(b);
      const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: 0xffd890, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: 0 }));
      h.scale.setScalar(1.5);
      h.position.copy(b.position);
      sc.add(h);
      own(h);
      this.halos.push(h);
      if (tier >= 1 && i < (tier >= 3 ? 3 : 2)) {
        const pl = new THREE.PointLight(0xffc878, 0, 22, 1.4);
        pl.position.set(bx, l.y + LAMP_H - 0.25, bz);
        sc.add(pl);
        own(pl);
        this.campL.push(pl);
      }
    });
    if (wire.length > 1) {
      const wl = buildWire(wire);
      sc.add(wl);
      own(wl);
    }
  }

  /** faróis em todas as máquinas (cones aditivos; aparecem só à noite) */
  private beamsFor(ms: Machine[]): void {
    for (const m of ms) {
      if (this.beams.has(m)) continue;
      const L = LAMPS[m.kind];
      const g = new THREE.Group();
      if (L) {
        for (const sx of [1, -1]) {
          const b = beam(L[3], 1.7);
          b.position.set(L[0] * sx, L[1], L[2]);
          g.add(b);
        }
      } else if (m.kind === 'heli') {
        const b = beam(14, 3);
        b.position.set(0, -0.6, 1.5);
        b.rotation.x = 1.0;
        g.add(b);
      }
      g.visible = false;
      m.group.add(g);
      this.beams.set(m, g);
    }
    for (const [m, g] of this.beams)
      if (!ms.includes(m)) {
        g.removeFromParent();
        this.beams.delete(m);
      }
  }

  /** aplica hora + clima na cena (depois do World.setRain, antes de desenhar) */
  apply(dt: number, cam: THREE.Camera, ms: Machine[], cur: Machine | null, worker: Machine | null, rainK: number): void {
    const w = this.w;
    const night = weather.night;
    // céu, luz e névoa: módulo comum
    w.atmos?.drive({ hour: weather.hour, rain: rainK, storm: weather.storm, cloud: weather.cloud, fog: weather.fog, heat: weather.heat, wind: weather.wind, flash: weather.flash });
    // raio visível no céu enquanto o clarão está forte
    const fl = weather.flash;
    if (fl > this.lastFlash + 0.25) this.makeBolt(cam);
    this.lastFlash = fl;
    this.bolt.visible = fl > 0.35;
    (this.bolt.material as THREE.MeshBasicMaterial).opacity = Math.min(1, fl * 1.4);
    // vento: o tempo do vento corre mais rápido no temporal (as copas chacoalham)
    this.windPh += dt * (1 + weather.wind * 2.2);
    windTime.value = this.windPh;
    // luzes: faróis/postes acendem no fim da tarde, na chuva forte e no temporal
    const dark = Math.max(night, Math.min(1, (rainK - 0.55) * 1.5 + weather.storm * 0.4));
    this.dark = dark;
    beamU.uK.value = dark * (this.tier >= 2 ? 0.5 : 1); // com HDR o mesmo feixe parece mais forte
    this.beamsFor(ms);
    for (const [m, g] of this.beams) g.visible = dark > 0.05 && (m === cur || !!m.veh?.input.gas || m.kind === 'heli' || m.veh !== null);
    if (worker) {
      if (this.head.parent !== worker.group) worker.group.add(this.head);
      this.head.visible = dark > 0.3 && cur === worker;
    }
    if (this.spot) {
      const sp = this.spot;
      const on = !!cur && cur !== worker && !!cur.veh && dark > 0.05;
      sp.intensity = on ? 60 * dark : 0;
      if (on && cur) {
        const L = LAMPS[cur.kind] ?? [0, 1, 2, 8];
        cur.group.updateMatrixWorld();
        _v.set(0, L[1] + 0.3, L[2]);
        cur.group.localToWorld(_v);
        sp.position.copy(_v);
        _v.set(0, -1.5, L[2] + 14);
        cur.group.localToWorld(_v);
        sp.target.position.copy(_v);
      }
    }
    const lit = Math.max(0, Math.min(1, (dark - 0.15) * 1.6));
    this.bulbMat.color.setRGB(0.35 + lit * 0.65, 0.31 + lit * 0.6, 0.25 + lit * 0.4);
    for (const hs of this.halos) (hs.material as THREE.SpriteMaterial).opacity = lit * 0.6;
    for (const pl of this.campL) pl.intensity = lit * 26;
  }

  private makeBolt(cam: THREE.Camera): void {
    // um pouco à frente da câmera, ao longe
    cam.getWorldDirection(_v);
    const a = Math.atan2(_v.x, _v.z) + (Math.random() - 0.5) * 1.2;
    const R = 120;
    let x = cam.position.x + Math.sin(a) * R;
    let z = cam.position.z + Math.cos(a) * R;
    let y = cam.position.y + 70;
    const P = this.boltPos;
    // largura para o lado da câmera (fita virada para ela)
    const rx = Math.cos(a) * 0.7;
    const rz = -Math.sin(a) * 0.7;
    let k = 0;
    for (let i = 0; i < 20; i++) {
      const w = 1 - i / 26;
      const nx = x + (Math.random() - 0.5) * 10;
      const nz = z + (Math.random() - 0.5) * 4;
      const ny = y - 3.8 - Math.random() * 1.6;
      const v = [x - rx * w, y, z - rz * w, x + rx * w, y, z + rz * w, nx + rx * w, ny, nz + rz * w, x - rx * w, y, z - rz * w, nx + rx * w, ny, nz + rz * w, nx - rx * w, ny, nz - rz * w];
      for (let j = 0; j < 18; j++) P[k++] = v[j];
      x = nx;
      y = ny;
      z = nz;
    }
    (this.bolt.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    for (const g of this.beams.values()) g.removeFromParent();
    this.beams.clear();
    this.head.removeFromParent();
    this.glow.dispose();
  }
}
