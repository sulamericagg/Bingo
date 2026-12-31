/* TELEFONE NA MÃO, A PÉ — a direita segura na altura do peito, com a tela para o rosto; na hora do Pix o braço estica e o
 * aparelho gira para quem está na frente, com o QR aceso. O telefone de mexer é o de sempre (telefone.ts). */
import * as THREE from 'three';
import type { HandP, Metrics, Pose } from '../../../3d/people';
import { mix } from '../../../3d/people/pose';
import type { Pe } from './pe';

const _y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), suave = (k: number): number => k * k * (3 - 2 * k);
function telaDe(qr: HTMLCanvasElement | null): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, qr ? '#f4f5f7' : '#24507f');
  g.addColorStop(1, qr ? '#e6e9ee' : '#0d1b2e');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 256);
  if (qr) (x.imageSmoothingEnabled = false), x.drawImage(qr, 12, 66, 104, 104);
  else {
    // tela inicial: os ícones, só de longe
    for (let i = 0; i < 16; i++) {
      x.fillStyle = ['#2f9e5b', '#d8dbe0', '#c9782a', '#3b7fc4', '#8a45c9', '#c2413a'][i % 6];
      x.beginPath();
      x.roundRect(14 + (i % 4) * 27, 60 + Math.floor(i / 4) * 34, 19, 19, 5);
      x.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** aparelho de cantos redondos; a tela olha para +z */
function aparelho(tela: THREE.MeshBasicMaterial): THREE.Group {
  const W = 0.074, H = 0.156, r = 0.012, s = new THREE.Shape(), g = new THREE.Group();
  s.moveTo(-W / 2 + r, -H / 2).lineTo(W / 2 - r, -H / 2).quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r).lineTo(W / 2, H / 2 - r).quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2).lineTo(-W / 2 + r, H / 2).quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - r).lineTo(-W / 2, -H / 2 + r).quadraticCurveTo(-W / 2, -H / 2, -W / 2 + r, -H / 2);
  const corpo = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelSize: 0.0014, bevelThickness: 0.0014, bevelSegments: 3, curveSegments: 6 });
  const escuro = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.35, metalness: 0.5 });
  const m = new THREE.Mesh(corpo, escuro), t = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.005, H - 0.006), tela), lente = new THREE.CylinderGeometry(0.0065, 0.0065, 0.003, 20);
  m.position.z = -0.0055;
  t.position.z = 0.0014;
  g.add(m, t);
  for (const y of [0.058, 0.04]) {
    const l = new THREE.Mesh(lente, new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.08, metalness: 0.7 }));
    l.rotation.x = Math.PI / 2;
    l.position.set(0.02, y, -0.0085);
    g.add(l);
  }
  g.traverse((o) => (o.castShadow = true));
  return g;
}
export class FoneMao {
  private mat = new THREE.MeshBasicMaterial({ toneMapped: false });
  private casa = telaDe(null);
  private qr: THREE.CanvasTexture | null = null;
  readonly obj = aparelho(this.mat);
  /** 0 guardado … 1 na mão; 0 para mim … 1 virado para o outro */
  private k = 0;
  private v = 0;
  private local = new THREE.Vector3();
  constructor(private pe: Pe, cena: THREE.Object3D) {
    this.mat.map = this.casa;
    this.obj.visible = false;
    cena.add(this.obj);
  }
  private onde(m: Metrics, q: Pose): THREE.Vector3 {
    const v = suave(this.v), s = suave(this.k);
    // sai do bolso, sobe até o peito; virado, vai para a frente e um pouco para cima
    return this.local.set(-0.13 + 0.07 * s + 0.02 * v, m.shoulder[1] - 0.62 + 0.4 * s + 0.1 * v + q.hips[1], m.front + 0.1 + 0.15 * s + 0.08 * v + q.hips[2]);
  }
  private corpo = (q: Pose, m: Metrics): Pose => {
    const s = suave(this.k), v = suave(this.v), p = this.onde(m, q);
    const R: HandP = { at: [p.x - 0.045, p.y - 0.075, p.z - 0.05 + 0.02 * v], dir: [0.5, 0.62, 0.42], palm: [0.42, 0.3, -0.8 + 0.5 * v], elbow: [-0.55, -0.85, -0.25], curl: [0.32, 0.42, 0.5, 0.55, 0.6], fan: 0.1, hold: 0 };
    return { ...q, R: mix<HandP>({ ...q.R, bar: undefined }, { ...R, bar: undefined }, s), neck: [q.neck[0] + 0.24 * s * (1 - v), q.neck[1], q.neck[2]], head: [q.head[0] + 0.16 * s * (1 - v), q.head[1], q.head[2]] };
  };
  /** `qr` = o código que está na tela, quando ela está virada para a outra pessoa */
  passo(dt: number, aberto: boolean, qr: HTMLCanvasElement | null): void {
    const { pe } = this, livre = pe.estado === 'pe' && (!pe.ator.over || pe.ator.over === this.corpo), on = aberto && livre;
    this.k = Math.max(0, Math.min(1, this.k + (on ? dt / 0.45 : -dt / 0.35)));
    this.v = Math.max(0, Math.min(1, this.v + (on && qr ? dt : -dt) / 0.5));
    if (qr && !this.qr) this.mat.map = this.qr = telaDe(qr);
    else if (!qr && this.qr && this.v < 0.5) this.qr.dispose(), (this.qr = null), (this.mat.map = this.casa);
    this.obj.visible = this.k > 0.25;
    if (this.k > 0) pe.ator.over ??= this.corpo;
    else if (pe.ator.over === this.corpo) pe.ator.over = null;
    if (pe.ator.over !== this.corpo) return void (this.obj.visible = false);
    const v = suave(this.v);
    // preso no punho de verdade: se o braço não alcança, o aparelho fica com a mão
    this.local.copy(pe.ator.rig.point('handR')).add(_d.set(0.045, 0.075, 0.05 - 0.02 * v));
    this.obj.position.copy(this.local).applyAxisAngle(_y, pe.yaw).add(pe.pos);
    // a tela olha para o rosto (para trás e para cima) e gira meia volta para quem está na frente
    this.obj.rotation.set(-0.6 * (1 - v) - 0.08 * v, pe.yaw + Math.PI * (1 - v), 0, 'YXZ');
  }
  dispose(): void {
    if (this.pe.ator.over === this.corpo) this.pe.ator.over = null;
    this.obj.removeFromParent();
    this.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.casa.dispose();
    this.qr?.dispose();
    this.mat.dispose();
  }
}
