/* bancada (só em desenvolvimento): dois motoristas chegam andando e sentam no banquinho, ao lado da cozinha da carreta. window.A.t(seg) */
import * as THREE from 'three';
import { Actor, DRIVERS, makePerson, mix, sitAt, TIOZAO, type Look } from '../../../3d/people';
import { Lateral } from './lateral';

const SOLO = -0.56, BANCO = 0.448, V = 1.2;
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
R.setSize(innerWidth, innerHeight);
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping;
R.toneMappingExposure = 0.95;
document.body.append(R.domElement);
const cam = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.05, 200);
const ss = (k: number): number => { const q = Math.max(0, Math.min(1, k)); return q * q * (3 - 2 * q); };
const giro = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

class Chega {
  a!: Actor;
  private curva: THREE.CatmullRomCurve3;
  private L: number;
  private em: THREE.Vector3;
  private yaw0: number;
  constructor(readonly banco: THREE.Vector3, readonly yaw: number, caminho: [number, number][], readonly espera: number, readonly passo: number) {
    this.em = banco.clone().add(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(passo));
    this.curva = new THREE.CatmullRomCurve3([...caminho.map(([x, z]) => new THREE.Vector3(x, SOLO, z)), this.em]);
    this.L = this.curva.getLength();
    const t = this.curva.getTangentAt(1);
    this.yaw0 = Math.atan2(t.x, t.z);
  }
  async nasce(l: Look, seed: number, S: THREE.Scene): Promise<void> {
    const p = await makePerson(l, { size: 2048 });
    p.root.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    S.add(p.root);
    this.a = new Actor(p, seed);
  }
  passoDe(t: number, dt: number): void {
    const { a } = this, r = a.p.root, ta = this.L / V, q = t - this.espera;
    if (q < ta) {
      const u = Math.max(0, q / ta), g = this.curva.getTangentAt(u);
      r.position.copy(this.curva.getPointAt(u));
      r.rotation.y = Math.atan2(g.x, g.z);
      a.play('andar', { speed: V });
    } else {
      // vira com passinhos no lugar, depois senta: o quadril vai para trás e o pé fica
      const v = ss((q - ta) / 0.75), k = ss((q - ta - 0.95) / 1.05);
      r.rotation.y = giro(this.yaw0, this.yaw, v);
      r.position.lerpVectors(this.em, this.banco, k);
      if (v < 1) a.play('andar', { speed: 0.35 });
      else a.play('parado');
      a.over = k > 0 ? (o, m) => {
        const s = mix(o, sitAt(m, BANCO, t), k), i = Math.sin(Math.PI * k);
        s.spine = [s.spine[0] + 0.42 * i, s.spine[1], s.spine[2]];
        s.neck = [s.neck[0] - 0.2 * i, s.neck[1], s.neck[2]];
        return s;
      } : null;
    }
    a.update(dt);
  }
}
const eu = new Chega(new THREE.Vector3(-0.1, SOLO, 0.86), Math.PI, [[-5.2, 1.75], [-3.4, 1.5], [-1.5, 0.75]], 0, 0.44);
const bot = new Chega(new THREE.Vector3(1.15, SOLO, 1.0), Math.PI * 1.28, [[-6.0, 2.5], [-3.6, 2.2], [-1.2, 1.95], [0.35, 1.5]], 0.15, 0.44);
async function pronta(): Promise<(t: number) => void> {
  const S = new THREE.Scene(), l = Lateral.novo(2, { cor: '#1c5fb8', hora: 15.2 });
  l.mesa(S);
  const banco = S.children[8];
  S.remove(banco);
  for (const g of [eu, bot]) {
    const b = new THREE.Group(), c = banco.clone();
    c.position.set(0.02, -SOLO, -0.66);
    b.add(c);
    b.position.copy(g.banco);
    b.rotation.y = g.yaw;
    S.add(b);
  }
  S.environment = l.reflexo(R);
  R.setRenderTarget(null);
  S.environmentIntensity = 0.42;
  for (const o of [...l.fora.children]) S.add(o);
  S.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !((o as THREE.Mesh).material as THREE.Material).transparent) o.castShadow = o.receiveShadow = true;
    const d = o as THREE.DirectionalLight;
    if (d.isDirectionalLight) {
      d.castShadow = true;
      d.shadow.mapSize.set(2048, 2048);
      Object.assign(d.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 45 });
      d.shadow.bias = -0.0004;
      d.shadow.normalBias = 0.02;
    }
  });
  await eu.nasce(TIOZAO, 1, S);
  await bot.nasce(DRIVERS[3].look, 4, S);
  let T = 0;
  return (t: number) => {
    while (T < t - 1e-6) {
      const d = Math.min(1 / 60, t - T);
      T += d;
      eu.passoDe(T, d);
      bot.passoDe(T, d);
      l.passo(d);
    }
    l.abre(3);
    // conversa depois de sentado
    if (T > 7.6) { eu.a.look = bot.a.rig.point('eyeL').applyMatrix4(bot.a.p.root.matrixWorld); bot.a.look = eu.a.rig.point('eyeL').applyMatrix4(eu.a.p.root.matrixWorld); }
    const k = ss((T - 0.8) / 5.4);
    cam.position.set(-1.2 - 1.75 * k, 0.75 - 0.05 * k, 6.4 - 3.1 * k);
    cam.lookAt(-2.6 + 2.95 * k, 0.12 - 0.02 * k, 0.9 - 0.2 * k);
    l.olho(1 / 60, cam);
    R.render(S, cam);
  };
}
void pronta().then((f) => { (window as unknown as { A: object }).A = { t: f, eu, bot, R, cam, THREE }; });
