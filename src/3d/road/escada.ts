/* ============================================================
 *  O UNO COM ESCADA — meme brasileiro: carro de firma de internet que, com a escada no teto, anda mais que todo mundo.
 *  Aqui ficam a escada com rack (malha do jogo), o adesivo da porta e o que cai no chão numa pancada: a escada que
 *  tomba e quica, e os cacos de vidro.
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../model/mats';
import { part } from '../model/mb';

/** escada de alumínio de 3,6 m sobre dois travessões; `teto` = altura do teto do carro */
export function escada(teto: number, rack = true): THREE.Group {
  return part((b) => {
    const y = teto + 0.1, a = -2.0, z = 1.35;
    if (rack) for (const q of [-0.95, 0.12]) {
      b.use(S.plastic, 0x1b1d20).box(1.12, 0.035, 0.05, 0, teto + 0.055, q, 0.01);
      for (const s of [1, -1]) b.box(0.05, 0.1, 0.07, s * 0.55, teto + 0.012, q, 0.01);
    }
    b.use(S.steel, 0xb9bfc4);
    for (const s of [1, -1]) b.box(0.028, 0.075, z - a, s * 0.2, y + 0.02, (a + z) / 2, 0.006);
    const n = b.far ? 5 : 11;
    for (let i = 0; i < n; i++) b.box(0.4, 0.028, 0.034, 0, y + 0.02, a + 0.16 + (i / (n - 1)) * (z - a - 0.32), 0);
    // pontas de borracha laranja e paninho vermelho na sobra de trás
    b.use(S.plastic, 0xd9641a);
    for (const s of [1, -1]) for (const q of [a, z]) b.box(0.036, 0.084, 0.05, s * 0.2, y + 0.02, q, 0.006);
    b.use(S.leather, 0xc01818).box(0.3, 0.26, 0.012, 0, y - 0.1, a - 0.03, 0);
  }, 34, 0.05);
}
let papel: THREE.MeshLambertMaterial | null = null;
/** adesivo das duas portas (firma inventada) */
export function firma(meia: number): THREE.Group {
  if (!papel) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const x = c.getContext('2d')!;
    x.textAlign = 'center';
    x.fillStyle = '#0b5fd0';
    x.font = "italic 900 118px 'Barlow SC', 'Arial Black', sans-serif";
    x.fillText('VAPT NET', 256, 104, 500);
    x.fillStyle = '#e2571b';
    x.fillRect(28, 122, 456, 9);
    x.fillStyle = '#20262c';
    x.font = "800 44px 'Barlow SC', Arial, sans-serif";
    x.fillText('INTERNET · ANTENA', 256, 176, 480);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    papel = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.25, polygonOffset: true, polygonOffsetFactor: -2 });
  }
  const g = new THREE.Group();
  for (const s of [1, -1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.32), papel);
    m.position.set(s * (meia - 0.105), 0.62, 0.02);
    m.rotation.y = (s * Math.PI) / 2;
    g.add(m);
  }
  return g;
}

const N = 90;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
interface Caco { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; w: THREE.Vector3; t: number; k: number; chao: number }
/** o que se solta numa batida */
export class Solto {
  readonly root = new THREE.Group();
  private cacos: Caco[] = [];
  private malha: THREE.InstancedMesh;
  private quedas: { g: THREE.Group; v: THREE.Vector3; w: THREE.Vector3; chao: number; t: number }[] = [];
  constructor(cena: THREE.Object3D) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.35, 0.55, 0, -0.2, 0.05, 0, 0.6], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    this.malha = new THREE.InstancedMesh(g, new THREE.MeshPhongMaterial({ color: 0xbfe3ea, emissive: 0x1c2b30, specular: 0xffffff, shininess: 90, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }), N);
    this.malha.frustumCulled = false;
    this.malha.count = 0;
    this.root.add(this.malha);
    cena.add(this.root);
  }
  /** estilhaça: `n` cacos saindo de `at` junto com o carro (`v`, m/s) */
  vidro(at: THREE.Vector3, v: THREE.Vector3, n: number, chao: number): void {
    const r = (a: number) => (Math.random() - 0.5) * 2 * a;
    for (let i = 0; i < n; i++) {
      const c: Caco = {
        p: new THREE.Vector3(at.x + r(0.45), at.y + 0.25 + r(0.3), at.z + r(0.45)), v: new THREE.Vector3(v.x * 0.7 + r(2.4), 1.2 + Math.random() * 2.6, v.z * 0.7 + r(2.4)),
        r: new THREE.Vector3(r(3), r(3), r(3)), w: new THREE.Vector3(r(14), r(14), r(14)), t: 0, k: 0.025 + Math.random() * 0.055, chao,
      };
      if (this.cacos.length < N) this.cacos.push(c);
      else this.cacos[Math.floor(Math.random() * N)] = c;
    }
  }
  /** a escada sai voando de onde estava */
  cai(de: THREE.Object3D, teto: number, v: THREE.Vector3, chao: number): void {
    const g = new THREE.Group();
    const e = escada(teto, false);
    // o centro dela vira o centro de giro
    e.position.set(0, -teto - 0.12, 0.32);
    g.add(e);
    de.updateWorldMatrix(true, false);
    g.position.set(0, teto + 0.12, -0.32).applyMatrix4(de.matrixWorld);
    de.getWorldQuaternion(g.quaternion);
    this.root.parent!.updateWorldMatrix(true, false);
    this.root.worldToLocal(g.position);
    this.root.add(g);
    this.quedas.push({ g, v: new THREE.Vector3(v.x * 1.1, 2.6, v.z * 1.1), w: new THREE.Vector3((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2), chao, t: 0 });
    if (this.quedas.length > 2) this.root.remove(this.quedas.shift()!.g);
  }
  passo(dt: number): void {
    if (!this.cacos.length && !this.quedas.length) return;
    this.cacos = this.cacos.filter((c) => (c.t += dt) < 7);
    this.cacos.forEach((c, i) => {
      if (c.p.y > c.chao + 0.02 || c.v.y > 0) {
        c.v.y -= 9.8 * dt;
        c.p.addScaledVector(c.v, dt);
        c.r.addScaledVector(c.w, dt);
        if (c.p.y <= c.chao + 0.02) {
          c.p.y = c.chao + 0.015;
          if (c.v.y < -2) (c.v.y *= -0.22), c.v.multiplyScalar(0.55);
          else c.v.set(0, 0, 0), c.r.set(0, c.r.y, 0);
        }
      }
      const k = c.k * Math.min(1, (7 - c.t) / 1.5);
      this.malha.setMatrixAt(i, _m.compose(c.p, _q.setFromEuler(_e.set(c.r.x, c.r.y, c.r.z)), _s.setScalar(k)));
    });
    this.malha.count = this.cacos.length;
    this.malha.instanceMatrix.needsUpdate = true;
    this.quedas = this.quedas.filter((q) => {
      q.t += dt;
      const y = this.root.localToWorld(_p.copy(q.g.position)).y - q.chao;
      if (y > 0.07 || q.v.y > 0) {
        q.v.y -= 9.8 * dt;
        q.g.position.addScaledVector(q.v, dt);
        q.g.quaternion.premultiply(_q.setFromEuler(_e.set(q.w.x * dt, q.w.y * dt, q.w.z * dt)));
      }
      if (y <= 0.07) {
        // assenta deitada, arrastando
        q.g.position.y += 0.07 - y;
        if (q.v.y < -1.5) (q.v.y *= -0.3), q.w.multiplyScalar(0.6);
        else q.v.y = 0;
        const at = Math.exp(-dt * 2.2);
        q.v.x *= at;
        q.v.z *= at;
        q.w.multiplyScalar(at);
        q.g.position.x += q.v.x * dt;
        q.g.position.z += q.v.z * dt;
        _e.setFromQuaternion(q.g.quaternion, 'YXZ');
        q.g.quaternion.slerp(_q.setFromEuler(_e.set(0, _e.y, 0, 'YXZ')), 1 - Math.exp(-dt * 7));
      }
      if (q.t < 45) return true;
      this.root.remove(q.g);
      return false;
    });
  }
  /** o mundo foi puxado de volta para perto do zero */
  shift(dx: number, dz: number): void {
    for (const c of this.cacos) (c.p.x -= dx), (c.p.z -= dz);
    for (const q of this.quedas) (q.g.position.x -= dx), (q.g.position.z -= dz);
  }
}
