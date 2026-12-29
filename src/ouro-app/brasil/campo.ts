/* ============================================================
 *  COISAS DO CAMPO — gente e máquina trabalhando em volta da estrada: colheitadeira com o trator graneleiro ao lado,
 *  trator gradeando com as garças atrás, pivô molhando a roça, fumaça de chaminé, palha queimando, peão tocando
 *  boiada na beira da cerca, trem de carga longe, trator parado debaixo de chuva, vaga-lume e janela acesa.
 *  O mesmo contrato das coisas do céu (`Vida`, em ceu.ts).
 * ============================================================ */
import * as THREE from 'three';
import { S, solidMat } from '../../3d/model/mats';
import { geom, type Mb, type P3 } from '../../3d/model/mb';
import { hash2 } from '../../3d/nature';
import { Lamps } from '../../3d/road/lamps';
import type { Bichinho } from './acontece';
import { colheitadeira, sorteio, trator } from './cenario';
import { type Mundo, Preso, ss, type Vida } from './ceu';
import { alguem, pessoa } from './gente';

const O = [0, 0, 0, 0, 0];
const VIU = (s: number, antes: number, depois = 30) => (eu: { s: number }) => eu.s > s - antes && eu.s < s + depois;
const CORES = [0x4e6b45, 0xa7843a, 0x8f4034, 0x3f5f7a];
/** leva uma peça que anda pela roça, com o corpo assentado no morro */
function assenta(p: Preso, m: THREE.Object3D, s: number, lat: number, volta: boolean, meio: number): THREE.Vector3 {
  const a = p.em(s - meio, lat);
  const b = p.em(s + meio, lat);
  m.position.addVectors(a, b).multiplyScalar(0.5);
  const k = volta ? -1 : 1;
  m.rotation.set(-Math.atan2((b.y - a.y) * k, meio * 2), Math.atan2((b.x - a.x) * k, (b.z - a.z) * k), 0, 'YXZ');
  return m.position;
}
/** carreta que recebe o grão do lado da colheitadeira */
function graneleiro(b: Mb): void {
  b.use([0.6, 0, 0.25, 0.3], 0x7f8a72).loft([[-6.8, 0.9, 1.2, 2.3], [-6.8, 1.25, 1.9, 2.75], [-2.7, 1.25, 1.9, 2.75], [-2.7, 0.9, 1.2, 2.3]].map(([z, w, y0, y1]): P3[] => [[-w, y1, z], [-w * 0.6, y0, z], [w * 0.6, y0, z], [w, y1, z]]), 30);
  b.use([0.95, 0, 0, 0], 0xb48f4e).box(2.2, 0.3, 3.9, 0, 2.7, -4.75, 0.14);
  b.use(S.iron, 0x3b3f42).box(0.18, 0.18, 5.6, 0, 1.0, -4, 0.03);
  b.both(() => b.use(S.rubber, 0x26282a).cyl(0.62, 0.42, 'x', 1.15, 0.62, -4.8, b.lo ? 12 : 20, 0.05));
}
/** colheita: a máquina abre a passada, o trator com a carreta anda junto, a palha e a poeira ficam para trás */
export function colheita(w: Mundo, s: number, sg: 1 | -1, semente: number): Vida {
  const p = new Preso(w, s);
  const cor = CORES[Math.floor(hash2(semente, 1) * 3)];
  const m = p.peca(colheitadeira(cor));
  const t2 = p.peca((b) => (trator(CORES[Math.floor(hash2(semente, 2) * 4)])(b), graneleiro(b)));
  const lat = sg * (33 + hash2(semente, 3) * 9);
  let q = -30;
  let vai = 1;
  let v = 1.9;
  let pol = 0;
  let para = false;
  return {
    q: 'colheita', s, custo: 2, fora: false, ve: VIU(s, 300),
    recolhe: () => void (para = true),
    passo(dt, _t, eu) {
      p.acerta();
      p.grp.visible = eu.s > s - w.land.ahead && eu.s < s + 420;
      if (!p.grp.visible) return void (this.fora = eu.s > s + 420);
      // na chuva a máquina encosta onde está e fica
      v += ((para ? 0 : 1.9) - v) * Math.min(1, dt * 0.7);
      q += vai * v * dt;
      if (Math.abs(q) > 64) (vai = -vai), (q = Math.sign(q) * 63.9);
      const c = assenta(p, m, s + q, lat, vai < 0, 2.4);
      assenta(p, t2, s + q + vai * 2.4, lat + sg * 7, vai < 0, 2.2);
      m.position.y += Math.sin(_t * 23) * 0.012;
      pol += dt * v * 3;
      while (pol > 1) {
        pol--;
        const R = Math.random;
        w.rolos.solta({ x: p.ax + c.x + (R() - 0.5) * 5, y: c.y + 1.2 + R(), z: p.az + c.z + (R() - 0.5) * 5, vx: 0, vy: 1, vz: 0, dura: 4.5 + R() * 2.5, de: 2.6, ate: 11 + R() * 5, cor: R() < 0.5 ? 0xc9ad7c : 0xb3966a, a: 0.42, g: -0.35, freio: 0.8, vento: 0.7, desmancha: 0.9, chao: c.y });
      }
      w.som('trator', Math.min(1, v), p.grp.position.x + c.x, c.y, p.grp.position.z + c.z);
    },
    dispose: () => (w.som('trator', 0, 0, 0, 0), p.dispose()),
  };
}
/** trator puxando a grade: terra levantada e garças que vão atrás da minhoca */
export function gradeia(w: Mundo, s: number, sg: 1 | -1, semente: number): Vida {
  const p = new Preso(w, s);
  const m = p.peca((b) => {
    trator(CORES[Math.floor(hash2(semente, 5) * 4)])(b);
    b.use(S.iron, 0x5b4a3c).box(3.6, 0.12, 0.12, 0, 0.62, -2.2, 0.02).box(3.6, 0.12, 0.12, 0, 0.62, -3, 0.02).bar([0, 0.6, -1.4], [0, 0.62, -2.2], 0.07, 5);
    for (const z of [-2.2, -3]) for (let i = 0; i < 8; i++) b.use(S.worn, 0x8a8176).lathe([[0, -0.02], [0.3, 0.03], [0, 0.05]], 'x', -1.6 + i * 0.46, 0.28, z, 9);
  });
  // garças que andam no sulco: uma malha, cada uma num lugar
  const n = 6;
  const g = new THREE.InstancedMesh(geom((b) => {
    b.use([0.8, 0, 0, 0], 0xe9e6dd).ball(0.13, 0, 0.42, 0, 6, 0.85, 0.85, 1.7).tube([[0, 0.48, 0.16], [0, 0.66, 0.2], [0, 0.78, 0.13], [0, 0.86, 0.2]], 0.032, 5, 2).ball(0.045, 0, 0.87, 0.22, 5);
    b.use([0.6, 0, 0, 0], 0xcf9a3a).bar([0, 0.87, 0.25], [0, 0.85, 0.37], 0.012, 3).use([0.8, 0, 0, 0], 0x35312d).bar([0.05, 0, 0], [0.05, 0.36, 0], 0.012, 3).bar([-0.05, 0, 0.06], [-0.05, 0.36, 0], 0.012, 3);
  }, 1), solidMat(), n);
  g.frustumCulled = false;
  p.grp.add(g);
  const lat = sg * (28 + hash2(semente, 6) * 14);
  let q = -40;
  let vai = 1;
  let v = 1.6;
  let pol = 0;
  let para = false;
  const m4 = new THREE.Matrix4();
  const qt = new THREE.Quaternion();
  const e = new THREE.Vector3(1.25, 1.25, 1.25);
  const passo = Array.from({ length: n }, (_, i) => ({ d: 7 + i * 2.4 + hash2(semente, i + 9) * 2, l: (hash2(semente, i + 20) - 0.5) * 4 }));
  return {
    q: 'trator', s, custo: 2, fora: false, ve: VIU(s, 260),
    recolhe: () => void (para = true),
    passo(dt, t, eu) {
      p.acerta();
      p.grp.visible = eu.s > s - w.land.ahead && eu.s < s + 400;
      if (!p.grp.visible) return void (this.fora = eu.s > s + 400);
      v += ((para ? 0 : 1.6) - v) * Math.min(1, dt * 0.7);
      q += vai * v * dt;
      if (Math.abs(q) > 60) (vai = -vai), (q = Math.sign(q) * 59.9);
      const c = assenta(p, m, s + q, lat, vai < 0, 1.4);
      passo.forEach((k, i) => {
        // passinho, para, bica
        const x = Math.max(-66, Math.min(66, q - vai * (k.d + Math.sin(t * 0.5 + i * 2) * 1.2)));
        const a = p.em(s + x, lat + k.l + Math.sin(t * 0.3 + i) * 0.8, Math.abs(Math.sin(t * 5 + i)) * 0.03);
        g.setMatrixAt(i, m4.compose(a, qt.setFromAxisAngle(UP, p.h + (vai > 0 ? 0 : Math.PI) + Math.sin(t * 0.7 + i * 2.2) * 0.9), e));
      });
      g.instanceMatrix.needsUpdate = true;
      pol += dt * v * 2.4;
      while (pol > 1) {
        pol--;
        const R = Math.random;
        const a = p.em(s + q - vai * 3.4, lat + (R() - 0.5) * 3);
        w.rolos.solta({ x: p.ax + a.x, y: a.y + 0.4, z: p.az + a.z, vx: 0, vy: 0.7, vz: 0, dura: 3.6 + R() * 2, de: 1.6, ate: 8 + R() * 4, cor: 0xa9805a, a: 0.42, g: -0.25, freio: 0.9, vento: 0.7, desmancha: 0.9, chao: a.y });
      }
      w.som('trator', Math.min(1, v * 0.8), p.grp.position.x + c.x, c.y, p.grp.position.z + c.z);
    },
    dispose: () => (w.som('trator', 0, 0, 0, 0), g.dispose(), p.dispose()),
  };
}
/** pivô central: braço comprido sobre torres de roda, com a cortina de água embaixo */
export function pivo(w: Mundo, s: number, sg: 1 | -1): Vida {
  const p = new Preso(w, s, sg * 150);
  const V = 3;
  const VAO = 38;
  const c = p.em(s, sg * 150);
  // braço aponta para a estrada e termina a uns 30 m dela
  const dir = new THREE.Vector3(-Math.cos(p.h) * sg, 0, Math.sin(p.h) * sg);
  const alt = Array.from({ length: V + 1 }, (_, i) => p.em(s, sg * (150 - i * VAO)).y - c.y);
  const m = p.peca((b) => {
    for (let i = 0; i < V; i++) {
      const y0 = alt[i] + 3.9;
      const y1 = alt[i + 1] + 3.9;
      const at = (u: number, y: number, x: number): P3 => [x, y0 + (y1 - y0) * u + y + Math.sin(u * Math.PI) * 0.75, (i + u) * VAO];
      b.use([0.4, 0.75, 0.08, 0.05], 0xb9bdbd);
      for (let k = 0; k < 6; k++) {
        b.bar(at(k / 6, 0, 0), at((k + 1) / 6, 0, 0), 0.1, 5);
        for (const x of [0.7, -0.7]) b.bar(at((k + 0.5) / 6, -1, x), at(Math.min(1, (k + 1.5) / 6), -1, x), 0.03, 3).bar(at(k / 6, 0, 0), at((k + 0.5) / 6, -1, x), 0.03, 3).bar(at((k + 0.5) / 6, -1, x), at((k + 1) / 6, 0, 0), 0.03, 3);
      }
      const z = (i + 1) * VAO;
      const y = alt[i + 1];
      for (const x of [1.9, -1.9]) {
        b.use([0.4, 0.75, 0.08, 0.05], 0xaeb2b2).bar([x, y + 0.7, z], [0, y + 3.9, z], 0.05, 4);
        b.use(S.rubber, 0x25272a).cyl(0.62, 0.3, 'z', x, y + 0.6, z, 12, 0.04);
      }
      b.use([0.4, 0.75, 0.08, 0.05], 0xaeb2b2).bar([1.9, y + 0.7, z], [-1.9, y + 0.7, z], 0.06, 4);
    }
    b.use(S.concrete, 0x9c978b).box(1.6, 0.4, 1.6, 0, 0.1, 0, 0.04);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.use(S.steel, 0xa5a9a9).bar([x * 0.9, 0.1, z * 0.9], [x * 0.2, 4, z * 0.2], 0.05, 4);
  }, 1);
  const g = new THREE.PlaneGeometry(1, 1, 18, 1);
  const P = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i) + 0.5;
    const k = Math.min(V - 1e-3, u * V);
    const j = Math.floor(k);
    const y = alt[j] + (alt[j + 1] - alt[j]) * (k - j);
    P.setXYZ(i, 0, P.getY(i) > 0 ? y + 3 + Math.sin((k - j) * Math.PI) * 0.7 : y + 0.2, 3 + u * (V * VAO - 3));
  }
  const u = { uT: { value: 0 }, uC: { value: new THREE.Color() }, uK: { value: 1 } };
  const a = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; vec3 p = position; p.x += (1.0 - uv.y) * 1.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: `uniform float uT; uniform vec3 uC; uniform float uK; varying vec2 vU;
float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  // um leque por bico, a cada dois metros e pouco; as gotas correm para baixo
  float b = vU.x * 48.0; float d = abs(fract(b) - 0.5) * 2.0; float y = vU.y;
  float leque = smoothstep(1.25, 0.2, d / (0.25 + (1.0 - y) * 1.1));
  float gota = 0.55 + 0.45 * n(vec2(b * 6.0, y * 5.0 + uT * 7.0));
  float al = leque * gota * smoothstep(0.0, 0.3, y) * smoothstep(1.02, 0.85, y) * 0.42 + (1.0 - y) * 0.09 * smoothstep(0.0, 0.15, y);
  gl_FragColor = vec4(uC, al * uK * smoothstep(0.0, 0.02, vU.x) * smoothstep(1.0, 0.98, vU.x));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  a.renderOrder = 2;
  const giro = new THREE.Group();
  giro.add(m, a);
  p.grp.add(giro);
  giro.position.copy(c);
  giro.rotation.y = Math.atan2(dir.x, dir.z) - 0.2;
  let fecha = false;
  return {
    q: 'pivo', s, custo: 2, fora: false, ve: VIU(s, 340),
    recolhe: () => void (fecha = true),
    passo(dt, t, eu, _cam, L) {
      p.acerta();
      p.grp.visible = eu.s > s - w.land.ahead - 60 && eu.s < s + 420;
      this.fora = eu.s > s + 420;
      u.uT.value = t % 1000;
      u.uK.value = Math.max(0, Math.min(1, u.uK.value + (fecha ? -dt / 5 : dt)));
      u.uC.value.copy(L.sunColor).multiplyScalar(L.sunIntensity * 0.28).add(_c.copy(L.skyColor).multiplyScalar(L.hemiIntensity * 0.36));
    },
    dispose: () => p.dispose(),
  };
}
const _c = new THREE.Color();
/** chaminé de casa (fio fino) ou palha queimando lá no fundo (coluna que se vê de longe) */
export function fumo(w: Mundo, s: number, lat: number, palha: boolean): Vida {
  const p = new Preso(w, s);
  const a = palha ? p.em(s, lat, 1) : p.em(s, lat, 5.2);
  p.dispose();
  let q = 0;
  let sai = 1;
  let vai = false;
  const solta = (idade: number) => {
    const R = Math.random;
    if (palha) w.rolos.solta({ x: p.ax + a.x + (R() - 0.5) * 34, y: a.y + 2 + idade * 3.6, z: p.az + a.z + (R() - 0.5) * 20, vx: 0, vy: 3.6, vz: 0, dura: 20 + R() * 5, idade, de: 7, ate: 34 + R() * 12, cor: R() < 0.6 ? 0xb9b2a6 : 0x8d857a, a: 0.6, g: -3.8, freio: 0.4, brasa: 0.7, desmancha: 0.85, chao: a.y });
    else w.rolos.solta({ x: p.ax + a.x, y: a.y + idade * 0.9, z: p.az + a.z, vx: 0, vy: 1.1, vz: 0, dura: 9 + R() * 3, idade, de: 0.6, ate: 5 + R() * 2, cor: 0xb8b6b2, a: 0.4, g: -0.9, freio: 0.5, vento: 0.55, desmancha: 0.9, chao: a.y - 8 });
  };
  let quente = false;
  const taxa = palha ? 1.1 : 1.3;
  return {
    q: palha ? 'palha' : 'chamine', s, custo: 0, fora: false, ve: VIU(s, palha ? 700 : 260, palha ? 60 : 10),
    recolhe: () => void (vai = true),
    passo(dt, _t, eu) {
      if (eu.s < s - w.land.ahead - 100) return;
      if (!quente) {
        quente = true;
        for (let k = 0; k < (palha ? 20 : 9); k += 1 / taxa) solta(k);
      }
      if (vai) sai = Math.max(0, sai - dt / 12);
      q += dt * taxa * sai;
      while (q > 1) q--, solta(0);
      if (eu.s > s + (palha ? 420 : 160)) this.fora = true;
    },
    dispose: () => undefined,
  };
}
/** peão a cavalo tocando a boiada pelo corredor da cerca */
export function tropa(w: Mundo, s: number, sg: 1 | -1, semente: number, raca: string): Vida {
  const p = new Preso(w, s);
  const rnd = sorteio(semente);
  for (let i = 0; i < 4; i++) rnd();
  const miudo = raca === 'bode' || raca === 'ovelha';
  const quem = p.peca((b) => {
    pessoa(b, { ...alguem(rnd, { saia: false, chapeu: 'palha', corChapeu: 0x4a3a2a }), montado: true, maoE: [0.12, 1.02, 0.4], maoD: [-0.5, 1.7, 0.1] });
    b.use(S.leather, 0x6d4a30).box(0.46, 0.12, 0.6, 0, 0.86, 0, 0.05).use(S.leather, 0x4a3422).tube([[-0.5, 1.7, 0.1], [-0.75, 2.3, 0.4], [-0.9, 2.2, 1.2], [-0.95, 1.6, 1.7]], 0.014, 4, 4);
  });
  const N = miudo ? 16 : 13;
  const l = Array.from({ length: N }, (_, i) => ({ d: (i / N) * 26 + rnd() * 2.4, a: (rnd() - 0.5) * 6.4, k: (i % 5 === 4 ? 0.66 : 0.95) + rnd() * 0.1, tom: 0.84 + rnd() * 0.24, seed: rnd() }));
  const lat = sg * 22.5;
  const vai = hash2(semente, 8) < 0.5 ? 1 : -1;
  const V = 1.25;
  let q = 0;
  const bichos: Bichinho[] = l.map((b) => ({ r: raca, x: 0, y: 0, z: 0, yaw: 0, k: b.k, seed: b.seed, tom: b.tom, ciclo: b.seed * 6, passo: 1 }));
  const cav: Bichinho[] = [0].map(() => ({ r: 'cavalo', x: 0, y: 0, z: 0, yaw: 0, k: 1.05, seed: 0.4, tom: 0.95, ciclo: 0, passo: 1 }));
  const chave = {};
  let pol = 0;
  return {
    q: 'peao', s, custo: 3, fora: false, ve: VIU(s, 220),
    passo(dt, t, eu) {
      p.acerta();
      const on = eu.s > s - Math.min(430, w.land.ahead) && eu.s < s + 330;
      p.grp.visible = on;
      if (!on) {
        w.gado?.extra.delete(chave);
        this.fora = eu.s > s + 330;
        return;
      }
      q += dt * V * vai;
      const põe = (b: Bichinho, d: number, a: number) => {
        const x = s + q - vai * d;
        const c = p.em(x, lat + a);
        const f = p.em(x + vai, lat + a);
        b.x = c.x + p.grp.position.x;
        b.y = c.y - 0.02;
        b.z = c.z + p.grp.position.z;
        b.yaw = Math.atan2(f.x - c.x, f.z - c.z) + Math.sin(t * 0.7 + b.seed * 20) * 0.12;
        b.ciclo += (dt * V * 4.4) / b.k;
        return c;
      };
      l.forEach((b, i) => põe(bichos[i], b.d + Math.sin(t * 0.3 + b.seed * 9) * 0.6, b.a + Math.sin(t * 0.21 + b.seed * 12) * 0.5));
      const c = põe(cav[0], 30 + Math.sin(t * 0.2) * 1.5, Math.sin(t * 0.17) * 2.6);
      quem.position.set(c.x, c.y + 0.62 + Math.abs(Math.sin(cav[0].ciclo)) * 0.04, c.z);
      quem.rotation.y = cav[0].yaw;
      w.gado?.extra.set(chave, [...bichos, ...cav]);
      pol += dt * 2.2;
      if (pol > 1) {
        pol = 0;
        const k = bichos[Math.floor(Math.random() * N)];
        w.rolos.solta({ x: k.x - p.grp.position.x + p.ax, y: k.y + 0.3, z: k.z - p.grp.position.z + p.az, vx: 0, vy: 0.5, vz: 0, dura: 3, de: 1, ate: 4.4, cor: 0xb9946c, a: 0.26, g: -0.2, freio: 1, vento: 0.6, desmancha: 1, chao: k.y });
      }
    },
    dispose: () => (w.gado?.extra.delete(chave), p.dispose()),
  };
}
/** trem de carga atravessando o fundo do campo */
export function trem(w: Mundo, s: number, sg: 1 | -1, semente: number): Vida {
  const p = new Preso(w, s);
  const L = sg * 215;
  const N = 26;
  // trilho: linha macia por cima do relevo, com aterro
  const n = 45;
  const pts = Array.from({ length: n }, (_, i) => p.em(s - 660 + i * 30, L));
  for (let k = 0; k < 10; k++) for (let i = 1; i < n - 1; i++) pts[i].y = Math.max(pts[i].y, (pts[i - 1].y + pts[i + 1].y) / 2);
  for (const q of pts) q.y += 1.6;
  const curva = new THREE.CatmullRomCurve3(pts);
  const T = curva.getLength();
  const aterro = p.peca((b) => {
    b.use(S.soil, 0x7a5f45).surf((u, v) => {
      const c = curva.getPoint(u);
      const t = curva.getTangent(u);
      const x = [-8, -1.7, 1.7, 8][Math.round(v * 3)];
      return [c.x + t.z * x, c.y - (Math.abs(x) > 2 ? 5 : 0.1), c.z - t.x * x];
    }, 60, 3, { crease: 30, flip: true });
  }, 1);
  aterro.castShadow = false;
  const g = geom((b) => {
    b.use([0.7, 0, 0.3, 0.35], 0xffffff).box(2.9, 2.5, 13.6, 0, 2.35, 0, 0.08).box(2.6, 0.5, 13, 0, 3.7, 0, 0.12);
    b.use(S.iron, 0x2a2826).box(2.5, 0.35, 14, 0, 0.95, 0, 0.03).both(() => [-4.6, 4.6].forEach((z) => b.cyl(0.46, 0.2, 'x', 0.8, 0.46, z + 0.9, 8, 0.02).cyl(0.46, 0.2, 'x', 0.8, 0.46, z - 0.9, 8, 0.02)));
  }, 1);
  const m = new THREE.InstancedMesh(g, solidMat(), N);
  m.frustumCulled = false;
  const cor = new THREE.Color();
  const VAG = [0x7a4434, 0x6a5a4a, 0x8a4a35, 0x59646a];
  for (let i = 0; i < N; i++) m.setColorAt(i, cor.set(i < 2 ? [0xc9992a, 0xc9992a][i] : VAG[Math.floor(hash2(semente, i >> 2) * 4)]));
  p.grp.add(m);
  const vai = hash2(semente, 3) < 0.5 ? 1 : -1;
  let d = -80;
  let fu = 0;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const um = new THREE.Vector3(1, 1, 1);
  return {
    q: 'trem', s, custo: 2, fora: false, ve: VIU(s, 480),
    passo(dt, _t, eu) {
      p.acerta();
      p.grp.visible = eu.s > s - w.land.ahead - 200 && eu.s < s + 560;
      this.fora = eu.s > s + 560;
      if (!p.grp.visible) return;
      if (eu.s > s - 620) d += dt * 13;
      let c = 0;
      for (let i = 0; i < N; i++) {
        const x = d - i * 14.6;
        if (x < 0 || x > T) continue;
        const u = vai > 0 ? x / T : 1 - x / T;
        const a = curva.getPointAt(u);
        const t = curva.getTangentAt(u).multiplyScalar(vai);
        // some e aparece atrás do morro das pontas: encolhe onde o trilho acaba
        const k = ss(0, 60, x) * ss(T, T - 60, x);
        m.setMatrixAt(i, m4.compose(a.setY(a.y - (1 - k) * 6), q.setFromEuler(e.set(-Math.asin(t.y), Math.atan2(t.x, t.z), 0, 'YXZ')), um));
        c = i + 1;
        if (!i && (fu += dt * 1.6) > 1) {
          fu = 0;
          w.rolos.solta({ x: p.ax + a.x, y: a.y + 4.6, z: p.az + a.z, vx: t.x * 6, vy: 3, vz: t.z * 6, dura: 6, de: 1.6, ate: 9, cor: 0x4b4844, a: 0.5, g: -1.6, freio: 0.8, desmancha: 0.9, chao: a.y - 20 });
        }
        if (!i) w.som('trem', 1, p.grp.position.x + a.x, a.y, p.grp.position.z + a.z);
      }
      m.count = c;
      m.instanceMatrix.needsUpdate = true;
    },
    dispose: () => (w.som('trem', 0, 0, 0, 0), m.dispose(), p.dispose()),
  };
}
/** dia de chuva: o trator ficou onde estava, coberto com lona */
export function parado(w: Mundo, s: number, sg: 1 | -1, semente: number): Vida {
  const p = new Preso(w, s);
  const m = p.peca((b) => {
    trator(CORES[Math.floor(hash2(semente, 5) * 4)])(b);
    b.use([0.55, 0, 0.05, 0.05], 0x3f6076).surf((u, v) => [(u - 0.5) * 1.9, 2.85 - Math.abs(u - 0.5) ** 2 * 3 - Math.abs(v - 0.5) ** 3 * 3.4 + Math.sin(u * 9 + v * 7) * 0.03, -0.55 + (v - 0.5) * 2.2], 7, 6, { two: 0.02, crease: 60 });
  }, 1);
  assenta(p, m, s, sg * (21 + hash2(semente, 7) * 9), hash2(semente, 9) < 0.5, 1.4);
  m.rotation.y += (hash2(semente, 6) - 0.5) * 1.4;
  return { q: 'parado', s, custo: 1, fora: false, ve: VIU(s, 230), passo(_dt, _t, eu) { p.acerta(); p.grp.visible = eu.s > s - w.land.ahead; this.fora = eu.s > s + 260; }, dispose: () => p.dispose() };
}
/** noite: janela acesa nos sítios e vaga-lume em cima do capim, no mesmo desenho */
export class Noturno {
  private l: Lamps;
  private o = new THREE.Object3D();
  constructor(private w: Mundo, private casas: { s: number; lat: number }[]) {
    this.l = new Lamps(w.cena, 60);
  }
  passo(t: number, eu: { s: number }, cam: THREE.Vector3, luz: boolean, vaga: boolean): void {
    this.l.begin();
    const { road } = this.w;
    const o = this.o;
    const put = (s: number, lat: number, dy: number, tam: number, cor: number, k: number) => {
      road.sample(s, O);
      o.position.set(O[0] + Math.cos(O[3]) * lat, road.terrain(s, lat, O[1]) + dy, O[2] - Math.sin(O[3]) * lat);
      o.rotation.y = Math.atan2(cam.x - o.position.x, cam.z - o.position.z);
      this.l.put(o, 0, 0, 0, tam, cor, k, false, cam);
    };
    if (luz) for (const c of this.casas) if (c.s > eu.s - 60 && c.s < eu.s + 560) for (const k of [-1.7, 1.4]) put(c.s + k, c.lat - Math.sign(c.lat) * 5.2, 1.7, 1.5, 0xffb45a, 0.8);
    if (vaga)
      for (let i = 0; i < 30; i++) {
        const c = Math.floor(eu.s / 90) + (i % 2);
        const f = hash2(c * 31 + i, 5);
        const pisca = Math.sin(t * (1.1 + f) + f * 40);
        if (pisca < 0.35) continue;
        const sg = i % 4 < 2 ? 1 : -1;
        put(c * 90 + hash2(c * 31 + i, 6) * 90 + Math.sin(t * 0.4 + i) * 2, sg * (9.5 + hash2(c * 31 + i, 7) * 20) + Math.sin(t * 0.33 + i * 2), 0.5 + f * 1.3 + Math.sin(t * 0.6 + i) * 0.4, 0.2, 0xb8ff4a, (pisca - 0.35) * 1.4);
      }
    this.l.end();
    this.l.mesh.visible = this.l.mesh.count > 0;
  }
  dispose(): void {
    this.l.dispose();
    this.l.mesh.removeFromParent();
  }
}
const UP = new THREE.Vector3(0, 1, 0);
