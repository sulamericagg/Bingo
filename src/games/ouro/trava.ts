/* ============================================================
 *  TRAVA DA CARRETA: com a carreta solta, o cavalo só anda em volta dela. Chegando no limite acende uma barreira listrada
 *  com a placa PARE (só quem está com a carreta solta vê) e o caminhão é segurado macio, sem batida nem estrago.
 *    trava.step(dt, rig, carreta, cena)   uma vez por quadro;   trava.some()  esconde;   trava.perto  = avisar "volte"
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import type { Rig } from '../../3d/vehicle/rig';

/** até onde dá para se afastar da carreta (m): cabe a manobra de engate com sobra */
export const RAIO = 62;
/** a barreira começa a aparecer a esta distância do limite */
const AVISO = 24;
const W = 34;

export class Trava {
  /** está encostando no limite: o jogo manda voltar */
  perto = false;
  private g: THREE.Group | null = null;
  private mats: THREE.MeshBasicMaterial[] = [];
  private vis = 0;

  private monta(cena: THREE.Object3D): void {
    const faixa = document.createElement('canvas');
    faixa.width = 128;
    faixa.height = 64;
    const x = faixa.getContext('2d')!;
    x.fillStyle = '#f4f1ea';
    x.fillRect(0, 0, 128, 64);
    x.fillStyle = '#c9201a';
    for (const a of [-64, 0, 64, 128]) (x.beginPath(), x.moveTo(a, 64), x.lineTo(a + 32, 64), x.lineTo(a + 96, 0), x.lineTo(a + 64, 0), x.fill());
    const f = new THREE.CanvasTexture(faixa);
    f.colorSpace = THREE.SRGBColorSpace;
    f.wrapS = THREE.RepeatWrapping;
    f.repeat.x = W / 2.4;
    const placa = document.createElement('canvas');
    placa.width = placa.height = 256;
    const y = placa.getContext('2d')!;
    const oito = (r: number, c: string) => {
      y.fillStyle = c;
      y.beginPath();
      for (let i = 0; i < 8; i++) y.lineTo(128 + Math.cos(((i + 0.5) * Math.PI) / 4) * r, 128 + Math.sin(((i + 0.5) * Math.PI) / 4) * r);
      y.fill();
    };
    oito(126, '#ffffff');
    oito(116, '#c9201a');
    y.fillStyle = '#ffffff';
    y.textAlign = 'center';
    y.textBaseline = 'middle';
    y.font = "800 84px 'Barlow SC',Fredoka,system-ui,sans-serif";
    y.fillText(t('ouro.stopSign', 'PARE'), 128, 134, 190);
    const p = new THREE.CanvasTexture(placa);
    p.colorSpace = THREE.SRGBColorSpace;
    const mat = (map: THREE.Texture) => {
      const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
      this.mats.push(m);
      return m;
    };
    const g = (this.g = new THREE.Group());
    const [a, b] = [mat(f), mat(p)];
    for (const h of [0.75, 1.55]) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.42), a);
      r.position.y = h;
      g.add(r);
    }
    for (const q of [-9, 0, 9]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), b);
      s.position.set(q, 3.1, 0.02);
      g.add(s);
    }
    g.renderOrder = 6;
    cena.add(g);
  }
  step(dt: number, rig: Rig, u: { x: number; z: number; yaw: number; len: number }, cena: THREE.Object3D): void {
    // o centro é o pino da carreta
    const cx = u.x + Math.sin(u.yaw) * u.len;
    const cz = u.z + Math.cos(u.yaw) * u.len;
    let dx = rig.tr.x - cx;
    let dz = rig.tr.z - cz;
    const d = Math.hypot(dx, dz);
    dx /= d || 1;
    dz /= d || 1;
    const falta = RAIO - d;
    this.perto = falta < 9;
    const alvo = falta < AVISO ? Math.min(1, 1.15 - falta / AVISO) : 0;
    this.vis += (alvo - this.vis) * Math.min(1, dt * 8);
    // quanto da velocidade é para longe da carreta
    const fora = rig.v * (Math.sin(rig.tr.yaw) * dx + Math.cos(rig.tr.yaw) * dz);
    const max = Math.max(0, falta - 1.5) * 0.55;
    if (fora > max) rig.v *= max < 0.05 ? 0 : Math.max(max / fora, 1 - dt * 7);
    if (this.vis < 0.02) return void (this.g && (this.g.visible = false));
    if (!this.g) this.monta(cena);
    const g = this.g!;
    if (g.parent !== cena) cena.add(g);
    g.visible = true;
    // a frente do caminhão fica uns 6 m adiante do eixo: a barreira fica logo depois dela
    const r = RAIO + 6.5;
    g.position.set(cx + dx * r, rig.tr.y ?? 0, cz + dz * r);
    g.rotation.y = Math.atan2(-dx, -dz);
    for (const m of this.mats) m.opacity = this.vis * 0.92;
  }
  some(): void {
    this.perto = false;
    this.vis = 0;
    if (this.g) this.g.visible = false;
  }
}
