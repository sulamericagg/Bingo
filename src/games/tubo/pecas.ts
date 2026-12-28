/* ============================================================
 *  PEÇAS DO TUBO: parede inflável com pontas, arco verde, moeda, bolha e o Bloop na boia.
 *  Cada forma é feita uma vez ao abrir o jogo e reaproveitada (nada é criado durante a descida).
 *  Medidas no corte do tubo: x = direita, y = cima, +z = de onde o Bloop vem.
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { handColors } from '../../3d/common/hand';
import { ARCOS, PAREDES, RAIO } from './regras';

const R0 = RAIO + 0.12;
/** a parede deixa o miolo do tubo livre (a câmera passa por ali) */
const R1 = 1.62;

const pinta = (g: THREE.BufferGeometry, c: string): THREE.BufferGeometry => {
  const k = new THREE.Color(c);
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const junta = (l: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const p = l.map((h) => {
    for (const k of Object.keys(h.attributes)) if (!['position', 'normal', 'color'].includes(k)) h.deleteAttribute(k);
    if (!h.index) h.setIndex([...Array(h.getAttribute('position').count).keys()]);
    return h;
  });
  const m = mergeGeometries(p, false)!;
  for (const g of l) g.dispose();
  return m;
};

/** parede inflável: gomos costurados, vermelhos e brancos, com pontas arredondadas na frente e na beirada */
export function geoParede(larg: number, det: number): THREE.BufferGeometry {
  const gomos = Math.max(2, Math.round((larg * 3) / 1.25));
  const na = gomos * Math.max(4, Math.round(8 * det));
  const np = Math.max(14, Math.round(30 * det));
  const pos = new Float32Array((na + 1) * np * 3);
  const col = new Float32Array((na + 1) * np * 3);
  const verm = new THREE.Color('#d80a26');
  const bran = new THREE.Color('#ffe6df');
  const H = (R0 - R1) / 2;
  const rm = (R0 + R1) / 2;
  const c = new THREE.Color();
  for (let i = 0; i <= na; i++) {
    const u = i / na;
    const a = (u - 0.5) * larg;
    // a ponta fecha redonda, como almofada
    const e = Math.min(u, 1 - u) * larg * rm;
    const tampa = Math.sqrt(1 - Math.pow(1 - Math.min(1, e / 0.62), 2));
    const g = u * gomos;
    const costura = Math.pow(Math.abs(Math.sin(g * Math.PI)), 0.42);
    const branco = Math.floor(Math.min(g, gomos - 1e-6)) % 2 === 1;
    c.copy(branco ? bran : verm);
    const esc = 0.8 + 0.2 * costura;
    for (let j = 0; j < np; j++) {
      const f = (j / np) * Math.PI * 2;
      const cy = Math.cos(f);
      const cz = Math.sin(f);
      // corte: alto e fofo (superelipse), com a barriga da frente estufada
      const pr = Math.sign(cy) * Math.pow(Math.abs(cy), 0.62);
      const pz = Math.sign(cz) * Math.pow(Math.abs(cz), 0.8);
      // a base fica sempre presa no tubo; é o topo que abaixa na ponta e na costura
      const r = R0 - (1 - pr) * H * (0.93 + 0.07 * costura) * (0.42 + 0.58 * tampa);
      const z = pz * 0.62 * esc * Math.max(0.02, tampa);
      const o = (i * np + j) * 3;
      pos[o] = Math.sin(a) * r; pos[o + 1] = -Math.cos(a) * r; pos[o + 2] = z;
      const s = 0.72 + 0.28 * costura; // sujeirinha e sombra na costura
      col[o] = c.r * s; col[o + 1] = c.g * s; col[o + 2] = c.b * s;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < na; i++)
    for (let j = 0; j < np; j++) {
      const a = i * np + j, b = i * np + ((j + 1) % np), d = a + np, e = b + np;
      idx.push(a, b, d, d, b, e);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // frente para fora (volume positivo)
  let vol = 0;
  const V = (i: number) => i * 3;
  for (let k = 0; k < idx.length; k += 3) {
    const a = V(idx[k]), b = V(idx[k + 1]), d = V(idx[k + 2]);
    vol += pos[a] * (pos[b + 1] * pos[d + 2] - pos[b + 2] * pos[d + 1]) - pos[a + 1] * (pos[b] * pos[d + 2] - pos[b + 2] * pos[d]) + pos[a + 2] * (pos[b] * pos[d + 1] - pos[b + 1] * pos[d]);
  }
  if (vol < 0) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  g.setIndex(idx);
  g.computeVertexNormals();
  const partes = [g];
  // pontas macias: uma por gomo na frente e na beirada de dentro
  const ponta = new THREE.LatheGeometry([[0.0, 0.62], [0.05, 0.6], [0.1, 0.52], [0.17, 0.3], [0.25, 0.08], [0.33, -0.06]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), Math.max(8, Math.round(14 * det)));
  for (let k = 0; k < gomos; k++) {
    const a = ((k + 0.5) / gomos - 0.5) * larg;
    const cor = k % 2 ? '#e0142f' : '#ffe6df';
    const lugar = (r: number, z: number, esc: number) => {
      const p = ponta.clone();
      p.rotateX(Math.PI / 2).scale(esc, esc, esc).translate(0, r, z).rotateZ(a + Math.PI);
      partes.push(pinta(p, cor));
    };
    lugar(rm + 0.5, 0.5, 1.5);
    if (det >= 1) lugar(rm - 0.62, 0.5, 1.15);
    // beirada: aponta para o centro do tubo
    const q = ponta.clone().rotateZ(Math.PI).scale(1.35, 1.2, 1.35).translate(0, R1 + 0.14, 0).rotateZ(a + Math.PI);
    partes.push(pinta(q, cor));
  }
  ponta.dispose();
  const m = junta(partes);
  m.computeBoundingSphere();
  return m;
}

/** arco verde por onde se passa: tubo macio com anéis brancos e pés de borracha */
export function geoArco(meia: number, det: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const f = (Math.PI * i) / 40;
    const c = Math.cos(f);
    const a = -Math.sign(c) * Math.pow(Math.abs(c), 0.72) * meia;
    const r = R0 - (R0 - 1.2) * Math.pow(Math.sin(f), 0.62);
    pts.push(new THREE.Vector3(Math.sin(a) * r, -Math.cos(a) * r, 0));
  }
  const nl = Math.round(56 * det) + 8;
  const nr = Math.max(8, Math.round(14 * det));
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), nl, 0.31, nr, false);
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  const v = new THREE.Color('#06b43c');
  const b = new THREE.Color('#f4fff6');
  for (let i = 0; i < n; i++) {
    const l = Math.floor(i / (nr + 1)) / nl;
    const k = (l * 6.5) % 1 > 0.8 ? b : v;
    a.set([k.r, k.g, k.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  const pes = [-1, 1].map((s) => pinta(new THREE.CylinderGeometry(0.34, 0.42, 0.34, 18).translate(0, R0 - 0.2, 0).rotateZ(Math.PI + s * meia), '#0a7c34'));
  return junta([g, ...pes]);
}

/** colar branco preso no tubo onde fica cada anel */
export function geoColar(det: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const f = (i / 12) * Math.PI;
    pts.push(new THREE.Vector2(RAIO + 0.03 - Math.sin(f) * 0.13, Math.cos(f) * 0.3));
  }
  return new THREE.LatheGeometry(pts, Math.round(64 * det) + 24).rotateX(Math.PI / 2);
}

export function geoMoeda(det: number): THREE.BufferGeometry {
  const seg = Math.round(28 * det) + 8;
  const perfil = [[0, 0.055], [0.3, 0.055], [0.33, 0.1], [0.4, 0.1], [0.43, 0.06], [0.43, -0.06], [0.4, -0.1], [0.33, -0.1], [0.3, -0.055], [0, -0.055]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  const disco = pinta(new THREE.LatheGeometry(perfil, seg).rotateX(Math.PI / 2), '#ffc21a');
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.11 : 0.235;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const est = pinta(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 }).translate(0, 0, -0.06), '#fff0a8');
  return junta([disco, est]);
}

export type Mat = (o: { cor?: string; vert?: boolean; liso?: number; metal?: number; brilho?: string; forca?: number }) => THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;

/** bolha de sabão: só a borda e um brilho aparecem, o que está dentro fica nítido */
export function matBolha(cheia: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uC: { value: cheia } },
    vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; v = -m.xyz; gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec3 n; varying vec3 v; uniform float uC;
void main(){ vec3 N = normalize(n); float f = pow(1.0 - abs(dot(N, normalize(v))), 4.2); float b = smoothstep(0.972, 0.985, dot(N, normalize(vec3(-0.5, 0.7, 0.55))));
vec3 c = mix(vec3(0.12, 0.55, 0.95), vec3(0.75, 0.55, 1.0), 0.5 + 0.5 * N.y); c = mix(c, vec3(1.0), b + f * 0.35);
gl_FragColor = vec4(c, clamp(f * 0.7 + b * 0.6 + uC * 0.3, 0.0, 1.0));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
}

/** O Bloop sentado na boia. Frente = -Z, pés da boia em y = 0. */
export class Descedor {
  readonly raiz = new THREE.Group();
  private corpo = new THREE.Group();
  private cara = new THREE.Group();
  private palp: THREE.Mesh[] = [];
  private bracos: THREE.Group[] = [];
  private ant = new THREE.Group();
  readonly bolha: THREE.Mesh;
  private mb: THREE.Material;
  private geos: THREE.BufferGeometry[] = [];
  private pisca = 2;

  constructor(m: Mat, det: number) {
    const c = handColors();
    const G = <T extends THREE.BufferGeometry>(g: T): T => (this.geos.push(g), g);
    const add = (g: THREE.BufferGeometry, mat: THREE.Material, p: THREE.Object3D) => {
      const o = new THREE.Mesh(G(g), mat);
      p.add(o);
      return o;
    };
    const s = (n: number) => Math.max(8, Math.round(n * det));
    // boia: gomos listrados, alça e pito
    const boia = new THREE.TorusGeometry(0.66, 0.33, s(22), s(60));
    const p = boia.getAttribute('position');
    const cor = new Float32Array(p.count * 3);
    const c1 = new THREE.Color('#ffffff');
    const c2 = new THREE.Color('#1597e6');
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getY(i), p.getX(i));
      const g = ((a / (Math.PI * 2)) * 10 + 10) % 10;
      const v = 1 + 0.05 * (Math.pow(Math.abs(Math.sin(g * Math.PI)), 0.4) - 1);
      const l = Math.hypot(p.getX(i), p.getY(i));
      const nl = 0.66 + (l - 0.66) * v;
      p.setXYZ(i, (p.getX(i) / l) * nl, (p.getY(i) / l) * nl, p.getZ(i) * v);
      const k = Math.floor(g) % 2 ? c1 : c2;
      cor.set([k.r, k.g, k.b], i * 3);
    }
    boia.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    boia.computeVertexNormals();
    // o fecho do toro repete vértices: a normal do fecho tem que ser a mesma dos dois lados
    const N = boia.getAttribute('normal');
    const radial = s(22), tubular = s(60);
    const media = (i: number, j: number) => {
      const v = new THREE.Vector3(N.getX(i) + N.getX(j), N.getY(i) + N.getY(j), N.getZ(i) + N.getZ(j)).normalize();
      N.setXYZ(i, v.x, v.y, v.z);
      N.setXYZ(j, v.x, v.y, v.z);
    };
    for (let j = 0; j <= radial; j++) media(j * (tubular + 1), j * (tubular + 1) + tubular);
    for (let i = 0; i <= tubular; i++) media(i, radial * (tubular + 1) + i);
    boia.rotateX(Math.PI / 2).translate(0, 0.33, 0);
    add(boia, m({ vert: true, liso: 0.28 }), this.raiz);
    // corpo
    const pele = m({ cor: c.light, liso: 0.42 });
    const esc = m({ cor: c.dark, liso: 0.5 });
    const bar = m({ cor: c.belly, liso: 0.5 });
    const branco = m({ cor: '#ffffff', liso: 0.12 });
    const tinta = m({ cor: '#1d0d33', liso: 0.08 });
    this.corpo.position.y = 0.72;
    this.raiz.add(this.corpo);
    const perfil: THREE.Vector2[] = [];
    for (let i = 0; i <= 28; i++) {
      const f = -Math.PI / 2 + (i / 28) * Math.PI;
      perfil.push(new THREE.Vector2(Math.max(0, Math.cos(f)) * (0.6 - 0.05 * Math.sin(f)), Math.sin(f) * 0.58));
    }
    // pele com volume: mais escura embaixo, onde entra na boia, e pintinhas nas costas (é o que se vê jogando)
    const tronco = new THREE.LatheGeometry(perfil, s(40));
    const tp = tronco.getAttribute('position');
    const tc = new Float32Array(tp.count * 3);
    const cl = new THREE.Color(c.light);
    const cd = new THREE.Color(c.dark);
    const cc = new THREE.Color();
    for (let i = 0; i < tp.count; i++) {
      const k = Math.min(1, Math.max(0, (tp.getY(i) + 0.3) / 0.75));
      cc.copy(cd).lerp(cl, 0.15 + 0.85 * k * k * (3 - 2 * k));
      tc.set([cc.r, cc.g, cc.b], i * 3);
    }
    tronco.setAttribute('color', new THREE.BufferAttribute(tc, 3));
    add(tronco, m({ vert: true, liso: 0.38 }), this.corpo);
    for (const [px, py, pr] of [[-0.2, 0.2, 0.1], [0.17, 0.27, 0.075], [0.03, 0.05, 0.12], [0.27, 0.04, 0.06], [-0.3, 0.0, 0.055]]) {
      const v = new THREE.Vector3(px, py, Math.sqrt(Math.max(0, 0.335 - px * px - py * py))).normalize();
      const pinta = add(new THREE.SphereGeometry(pr, s(16), s(10)), esc, this.corpo);
      pinta.position.set(v.x * 0.565, v.y * 0.552, v.z * 0.565);
      pinta.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v);
      pinta.scale.z = 0.35;
    }
    const b = add(new THREE.SphereGeometry(0.46, s(28), s(20)), bar, this.cara);
    b.scale.set(1, 0.86, 0.5);
    b.position.set(0, -0.12, -0.37);
    for (const l of [-1, 1]) {
      const o = add(new THREE.SphereGeometry(0.155, s(22), s(16)), branco, this.cara);
      o.scale.set(0.92, 1.16, 0.62);
      o.position.set(l * 0.2, 0.15, -0.49);
      const i = add(new THREE.SphereGeometry(0.088, s(18), s(12)), tinta, this.cara);
      i.scale.set(1, 1.15, 0.5);
      i.position.set(l * 0.19, 0.15, -0.572);
      const luz = add(new THREE.SphereGeometry(0.03, 10, 8), m({ cor: '#ffffff', brilho: '#ffffff', forca: 0.8 }), this.cara);
      luz.position.set(l * 0.19 + 0.03, 0.2, -0.612);
      const pa = add(new THREE.SphereGeometry(0.166, s(18), s(12)), pele, this.cara);
      pa.position.copy(o.position);
      pa.scale.set(0.95, 0.02, 0.66);
      this.palp.push(pa);
      const bo = add(new THREE.SphereGeometry(0.075, s(14), s(10)), m({ cor: '#ff8fb0', liso: 0.6 }), this.cara);
      bo.scale.set(1, 0.6, 0.35);
      bo.position.set(l * 0.35, -0.02, -0.465);
    }
    const boca = add(new THREE.TorusGeometry(0.095, 0.022, 8, s(18), Math.PI), tinta, this.cara);
    boca.rotation.z = Math.PI;
    boca.position.set(0, -0.0, -0.6);
    this.corpo.add(this.cara);
    // antena com bolinha
    const haste = new THREE.CatmullRomCurve3([[0, 0, 0], [0.01, 0.14, 0.02], [0.05, 0.27, 0.07]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    add(new THREE.TubeGeometry(haste, 10, 0.03, 8), esc, this.ant);
    add(new THREE.SphereGeometry(0.09, s(18), s(14)), m({ cor: '#ffd23e', liso: 0.25, brilho: '#ffb300', forca: 0.35 }), this.ant).position.set(0.05, 0.32, 0.08);
    this.ant.position.y = 0.54;
    this.corpo.add(this.ant);
    // braços apoiados na boia e pés para a frente
    for (const l of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(l * 0.5, 0.0, -0.06);
      const br = new THREE.CatmullRomCurve3([[0, 0, 0], [l * 0.16, 0.04, -0.06], [l * 0.27, -0.12, -0.12]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      add(new THREE.TubeGeometry(br, 12, 0.082, s(12)), pele, g);
      const mao = add(new THREE.SphereGeometry(0.12, s(16), s(12)), pele, g);
      mao.position.set(l * 0.29, -0.15, -0.13);
      mao.scale.set(1, 0.75, 1.1);
      this.corpo.add(g);
      this.bracos.push(g);
      const pe = add(new THREE.SphereGeometry(0.15, s(18), s(14)), esc, this.raiz);
      pe.scale.set(0.95, 0.78, 1.25);
      pe.position.set(l * 0.24, 0.72, -0.72);
      pe.rotation.x = 0.45;
    }
    const mb = (this.mb = matBolha(0));
    this.bolha = add(new THREE.SphereGeometry(1.18, s(36), s(24)), mb, this.raiz);
    this.bolha.position.y = 0.72;
    this.bolha.visible = false;
  }

  /** tomba = -1..1 (para onde vai); vira = giro do corpo (π = olhando para a câmera); amassa = mola do corpo */
  anima(dt: number, t: number, tomba: number, vira: number, amassa: number, tonto: number): void {
    this.corpo.rotation.set(0.04 + tonto * Math.sin(t * 13) * 0.12, vira - tomba * 0.75, -tomba * 0.34 + tonto * Math.sin(t * 17) * 0.2, 'YXZ');
    const sy = 1 - amassa + Math.sin(t * 5.2) * 0.012;
    this.corpo.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    this.ant.rotation.set(0.35 + Math.sin(t * 9) * 0.06 + amassa * 0.8, 0, tomba * 0.7);
    this.bracos[0].rotation.z = Math.max(0, tomba) * 0.9;
    this.bracos[1].rotation.z = Math.min(0, tomba) * 0.9;
    this.pisca -= dt;
    if (this.pisca < -0.12) this.pisca = 1.8 + Math.random() * 2.6;
    const f = this.pisca < 0 || tonto > 0.3 ? 1.18 : 0.02;
    for (const p of this.palp) p.scale.y = f;
  }
  solta(): void {
    for (const g of this.geos) g.dispose();
    this.mb.dispose();
  }
}

export const larguras = PAREDES;
export const meias = ARCOS;
