/* ============================================================
 *  A MÃO 3D DO BLOOP — punho fechado de verdade (palma, quatro
 *  dedos que dão a volta no cabo, polegar por cima, punho da manga
 *  e antebraço que sai da tela). Usa as mesmas cores da mão 2D
 *  (`handColors`) para jogos em 1ª pessoa que seguram objetos 3D.
 *
 *  Espaço local: o cabo segurado passa pela origem no eixo Y.
 *  `grip` recebe a malha do punho; `setArm` estica o braço até o
 *  "cotovelo" (fora do quadro) no espaço do pai.
 * ============================================================ */
import * as THREE from 'three';
import type { HandColors } from './hand';

const TAU = Math.PI * 2;

/** tubo com pontas redondas seguindo uma curva; raio por trecho (0..1) */
function dedo(pts: THREE.Vector3[], raio: (t: number) => number, seg = 14, lados = 10): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const fr = c.computeFrenetFrames(seg, false);
  const P: number[] = [],
    N: number[] = [],
    I: number[] = [];
  const p = new THREE.Vector3(),
    n = new THREE.Vector3();
  const anel = (o: THREE.Vector3, k: number, r: number, tan: number): void => {
    for (let j = 0; j <= lados; j++) {
      const a = (j / lados) * TAU;
      n.copy(fr.normals[k]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[k], Math.sin(a));
      P.push(o.x + n.x * r, o.y + n.y * r, o.z + n.z * r);
      n.addScaledVector(fr.tangents[k], tan).normalize();
      N.push(n.x, n.y, n.z);
    }
  };
  let rows = 0;
  // ponta de trás, corpo, ponta da frente
  const capa = (k: number, sinal: number): void => {
    const r = raio(k / seg);
    for (let q = 0; q < 4; q++) {
      const f = sinal < 0 ? 1 - q / 4 : (q + 1) / 4;
      const a = f * Math.PI * 0.5;
      p.copy(c.getPointAt(k / seg)).addScaledVector(fr.tangents[k], sinal * Math.sin(a) * r);
      anel(p, k, Math.max(1e-5, Math.cos(a) * r), sinal * Math.tan(Math.min(a, 1.5)));
      rows++;
    }
  };
  capa(0, -1);
  for (let k = 0; k <= seg; k++) {
    anel(c.getPointAt(k / seg), k, raio(k / seg), 0);
    rows++;
  }
  capa(seg, 1);
  const w = lados + 1;
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < lados; j++) {
      const a = i * w + j,
        b = a + w;
      I.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I);
  return g;
}

export class Hand3D {
  /** o punho: gire/posicione para casar com o cabo */
  readonly grip = new THREE.Group();
  /** antebraço (irmão do punho: ponha no mesmo pai do objeto que balança) */
  readonly arm = new THREE.Group();
  /** onde o braço nasce, no espaço do punho */
  readonly pulso = new THREE.Vector3(0.052, -0.012, 0.062);
  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private braco: THREE.Mesh;

  constructor(
    col: HandColors,
    /** raio do cabo que a mão abraça (m) */
    cabo = 0.017,
  ) {
    const pele = new THREE.MeshPhongMaterial({ color: col.light, specular: '#ffffff', shininess: 28 });
    pele.specular.setScalar(0.09);
    const escura = new THREE.MeshPhongMaterial({ color: new THREE.Color(col.light).lerp(new THREE.Color(col.dark), 0.45), specular: '#111111', shininess: 20 });
    const manga = new THREE.MeshPhongMaterial({ color: col.belly, specular: '#111111', shininess: 12 });
    this.mats.push(pele, escura, manga);
    const put = (g: THREE.BufferGeometry, m: THREE.Material, pai: THREE.Object3D = this.grip): THREE.Mesh => {
      this.geos.push(g);
      const o = new THREE.Mesh(g, m);
      pai.add(o);
      return o;
    };
    // palma: almofada alta do lado direito do cabo, afinando para o pulso
    const pal = new THREE.SphereGeometry(1, 22, 16);
    const pp = pal.getAttribute('position');
    for (let i = 0; i < pp.count; i++) {
      // superelipse: cantos cheios, sem virar ovo
      const q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.72);
      const x = q(pp.getX(i)),
        y = q(pp.getY(i)),
        z = q(pp.getZ(i));
      const f = 1 - 0.16 * Math.max(0, z);
      pp.setXYZ(i, x * 0.021 * f, y * 0.049 * f, z * 0.045);
    }
    pal.computeVertexNormals();
    put(pal, pele).position.set(cabo + 0.019, 0, 0.012);
    // quatro dedos: saem da palma, passam pela frente do cabo e fecham do lado esquerdo
    const R = cabo + 0.0125;
    for (let i = 0; i < 4; i++) {
      const y = 0.0365 - i * 0.0243;
      const k = [0.96, 1.04, 1, 0.86][i];
      const pts: THREE.Vector3[] = [];
      const de = 0.5,
        ate = 3.55 + (i === 3 ? -0.25 : 0);
      for (let s = 0; s <= 7; s++) {
        const a = de + ((ate - de) * s) / 7;
        // nós dos dedos saltam no começo
        const rr = R + 0.012 * Math.max(0, 1 - s / 2.4) + (s === 2 ? 0.0035 : 0);
        pts.push(new THREE.Vector3(Math.cos(a) * rr + 0.004, y + (s - 3) * -0.0006, -Math.sin(a) * rr));
      }
      put(dedo(pts, (t) => 0.0132 * k * (1 - 0.2 * t * t)), pele);
    }
    // vinco escuro entre os dedos e a palma (dá leitura de "mão fechada")
    put(new THREE.CapsuleGeometry(cabo + 0.004, 0.058, 4, 12), escura).position.set(0.002, 0, 0);
    // polegar: nasce na base da palma, cruza por cima dos dedos do lado de quem olha
    put(
      dedo([new THREE.Vector3(cabo + 0.024, -0.012, 0.042), new THREE.Vector3(cabo + 0.008, 0.012, R + 0.03), new THREE.Vector3(-0.008, 0.026, R + 0.021), new THREE.Vector3(-R - 0.002, 0.031, R + 0.002)], (t) => 0.0172 * (1 - 0.18 * t), 12, 10),
      pele,
    );
    // base do polegar
    const bp = put(new THREE.SphereGeometry(0.026, 14, 10), pele);
    bp.scale.set(0.86, 1.15, 1);
    bp.position.set(cabo + 0.019, -0.008, 0.038);
    // braço: afina no pulso, engrossa no cotovelo; punho da manga
    const br = new THREE.CylinderGeometry(1, 1, 1, 20, 6, true);
    const bv = br.getAttribute('position');
    for (let i = 0; i < bv.count; i++) {
      const t = bv.getY(i) + 0.5;
      const r = 0.029 + 0.021 * Math.pow(t, 0.8) + 0.004 * Math.sin(t * Math.PI);
      bv.setXYZ(i, bv.getX(i) * r, t, bv.getZ(i) * r);
    }
    br.computeVertexNormals();
    this.braco = put(br, pele, this.arm);
    const bracelete = new THREE.LatheGeometry([[0.031, -0.004], [0.0375, 0], [0.04, 0.008], [0.04, 0.026], [0.0375, 0.034], [0.031, 0.038]].map(([x, y]) => new THREE.Vector2(x, y)), 22);
    put(bracelete, manga, this.arm).position.y = 0.022;
  }

  /** estica o braço do pulso (já no espaço do pai) até o cotovelo */
  setArm(pulso: THREE.Vector3, cotovelo: THREE.Vector3): void {
    D.subVectors(cotovelo, pulso);
    const L = D.length() || 1;
    this.arm.position.copy(pulso);
    this.arm.quaternion.setFromUnitVectors(Y, D.multiplyScalar(1 / L));
    this.braco.scale.y = L;
  }
  set visible(v: boolean) {
    this.grip.visible = v;
    this.arm.visible = v;
  }
  dispose(): void {
    this.grip.removeFromParent();
    this.arm.removeFromParent();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
const D = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
