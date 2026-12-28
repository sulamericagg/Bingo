/* ============================================================
 *  PALHEIRO MALUCO — o celeiro: chão de terra, paredes de tábua com frestas, telhado com telhas de vidro, tesouras
 *  de madeira, porta aberta para o quintal ensolarado, feixes de luz e poeira que só brilha dentro do sol.
 *  As frestas das paredes são vãos de verdade, nos mesmos lugares que palSun() usa para deixar o sol passar.
 *  Visibilidade: cada parede, telhado e o quintal são malhas próprias (o three corta fora da câmera). Parede com
 *  fresta NÃO é tapador: por ela se vê o quintal, então nada é escondido atrás dela.
 * ============================================================ */
import * as THREE from 'three';
import { Mb } from '../../garimpo/models/mb';
import { S } from '../../garimpo/models/mats';
import { BARN, RAMP } from '../data';
import { DOOR, EAVE, palSolid, patchSun, RIDGE, SKY, SLOPE, SUN, SUN_GLSL, U } from './mat';
import { VIEW } from './pool';
import { strawGeo, strawMat, type Seg } from './straw';
import { dirtTex, grainTex, Planks, texMat } from './wood';

const PITCH = 0.44;
const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};
/** meia largura da fresta entre as tábuas i-1 e i (igual ao shader) */
const slit = (i: number, sd: number) => 0.036 * Math.max(0, hash(i + sd) - 0.42) * 1.7;
const W1 = 0x8d6a48;
const W2 = 0x6f4f33;
const RED = 0x9c3526;
type AddMesh = (g: THREE.BufferGeometry, m: THREE.Material, p?: THREE.Object3D) => THREE.Mesh;
type Own = { dispose(): void }[];

export interface Barn {
  group: THREE.Group;
  woodM: THREE.Material;
  update(t: number): void;
  dispose(): void;
}
export function buildBarn(tier: number): Barn {
  const group = new THREE.Group();
  const hi = tier >= 1;
  const own: Own = [];
  const woodM = texMat(grainTex(), hi, 'w' + (hi ? 1 : 0), 0.84, 1);
  const dirtM = texMat(dirtTex(), hi, 'd' + (hi ? 1 : 0), 0.97, 0.8);
  own.push(woodM, dirtM);
  const mesh: AddMesh = (g, m, parent = group) => {
    const o = new THREE.Mesh(g, m);
    o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    parent.add(o);
    own.push(g);
    return o;
  };

  /* chão */
  {
    const g = new THREE.PlaneGeometry(26, 20, 52, 40);
    g.rotateX(-Math.PI / 2);
    const P = g.attributes.position;
    const uv = g.attributes.uv;
    const c = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i);
      const z = P.getZ(i);
      uv.setXY(i, x / 2.7, z / 2.7);
      const e = Math.min(BARN.x1 - Math.abs(x), z > 0 && Math.abs(x) < 2.6 ? 9 : BARN.z1 - Math.abs(z));
      // canto das paredes na sombra; caminho mais claro no meio (muito pisado)
      let k = 0.52 + 0.4 * Math.min(1, Math.max(0, e) / 1.7);
      k += 0.1 * Math.exp(-((z - 4.6) ** 2) / 5) * (x > -6 ? 1 : 0.4);
      k *= 0.95 + 0.1 * Math.sin(x * 1.7 + z * 0.9) * Math.sin(z * 1.3 - x * 0.6);
      c.set([k * 0.95, k * 0.86, k * 0.74], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    mesh(g, dirtM);
  }

  /* paredes: tábuas em pé com frestas */
  const H = EAVE;
  const board = (p: Planks, along: 'x' | 'z', at: number, i: number, sd: number, y0: number, y1: number, out: number) => {
    const a = i * PITCH + slit(i, sd) + 0.002;
    const b = (i + 1) * PITCH - slit(i + 1, sd) - 0.002;
    const w = b - a;
    const m = (a + b) / 2;
    const col = p.rnd() < 0.14 ? W2 : W1;
    if (along === 'x') p.add(w, y1 - y0, 0.045, m, (y0 + y1) / 2, at + out * 0.05, col, 0, 0, (p.rnd() - 0.5) * 0.004, 0.005);
    else p.add(0.045, y1 - y0, w, at + out * 0.05, (y0 + y1) / 2, m, col, (p.rnd() - 0.5) * 0.004, 0, 0, 0.005);
  };
  const gable = (z: number) => RIDGE - SLOPE * Math.abs(z);
  const nx = Math.ceil(BARN.x1 / PITCH);
  const nz = Math.ceil(BARN.z1 / PITCH);
  for (const s of [-1, 1]) {
    // metade oeste e leste da parede sul (com a porta no meio)
    const p = new Planks();
    for (let i = s < 0 ? -nx : 0; i < (s < 0 ? 0 : nx); i++) board(p, 'x', BARN.z1, i, 9, Math.abs((i + 0.5) * PITCH) < DOOR.hw ? DOOR.h : 0, H, 1);
    const l = BARN.x1 - DOOR.hw;
    p.add(l, 0.2, 0.09, s * (DOOR.hw + l / 2), 2.3, BARN.z1 - 0.02, W2).add(12, 0.22, 0.12, s * 6, H - 0.1, BARN.z1 - 0.04, W2).add(l, 0.16, 0.08, s * (DOOR.hw + l / 2), 0.12, BARN.z1 - 0.03, W2);
    mesh(p.build(), woodM);
  }
  {
    const p = new Planks();
    for (let i = -nx; i < nx; i++) board(p, 'x', BARN.z0, i, 21, 0, H, -1);
    p.add(24, 0.2, 0.09, 0, 2.3, BARN.z0 + 0.02, W2).add(24, 0.22, 0.12, 0, H - 0.1, BARN.z0 + 0.04, W2).add(24, 0.16, 0.08, 0, 0.12, BARN.z0 + 0.03, W2);
    mesh(p.build(), woodM);
  }
  for (const s of [-1, 1]) {
    const p = new Planks();
    for (let i = -nz; i < nz; i++) board(p, 'z', s * BARN.x1, i, s > 0 ? 33 : 47, 0, gable((i + 0.5) * PITCH) - 0.02, s);
    p.add(0.09, 0.2, 18, s * (BARN.x1 - 0.02), 2.3, 0, W2).add(0.12, 0.22, 18, s * (BARN.x1 - 0.04), H - 0.1, 0, W2).add(0.08, 0.16, 18, s * (BARN.x1 - 0.03), 0.12, 0, W2);
    mesh(p.build(), woodM);
  }

  /* telhado: tábuas na descida, com os furos das telhas de vidro */
  const slope = Math.atan(SLOPE);
  for (const s of [-1, 1]) {
    const p = new Planks();
    p.mud = 0;
    const sd = s < 0 ? 40 : 70;
    for (let i = -nx - 1; i <= nx; i++) {
      const a = i * PITCH + slit(i, sd);
      const b = (i + 1) * PITCH - slit(i + 1, sd);
      const m = (a + b) / 2;
      let cuts: [number, number][] = [[0, 9.6]];
      if (s > 0)
        for (const [x, z, hw, hd] of SKY)
          if (Math.abs(m - x) < hw + PITCH * 0.5)
            cuts = cuts.flatMap(([p0, p1]) => ([[p0, Math.min(p1, z - hd)], [Math.max(p0, z + hd), p1]] as [number, number][]).filter(([q0, q1]) => q1 - q0 > 0.05));
      for (const [z0, z1] of cuts) {
        const zm = (z0 + z1) / 2;
        p.add(b - a, 0.05, (z1 - z0) / Math.cos(slope), m, RIDGE - SLOPE * zm + 0.09, s * zm, p.rnd() < 0.2 ? 0x5b4330 : 0x765638, s * slope, 0, 0, 0);
      }
    }
    for (const z of [1.6, 4.0, 6.4, 8.6]) p.add(24.6, 0.16, 0.12, 0, RIDGE - SLOPE * z - 0.03, s * z, W2, s * slope);
    mesh(p.build(), woodM);
  }

  /* esqueleto: pilares, tesouras, mãos-francesas */
  {
    const p = new Planks();
    p.add(24.4, 0.3, 0.2, 0, RIDGE - 0.12, 0, W2);
    for (const x of [-11.86, -7.6, -3.4, 3.4, 7.6, 11.86]) {
      for (const s of [-1, 1]) {
        p.add(0.26, H + 0.1, 0.26, x, H / 2, s * 8.82, W2, 0, 0, 0, 0.02);
        p.beam([x, H - 0.06, s * 8.9], [x, RIDGE - 0.2, 0], 0.16, 0.22, W2);
        p.beam([x, H - 1.15, s * 8.7], [x, H - 0.02, s * 7.5], 0.13, 0.15, W2);
        // tesoura alta: o meio fica livre para o monte grande
        p.beam([x, H + 0.85, s * 6.4], [x, RIDGE - 0.75, 0], 0.12, 0.15, W2);
      }
      p.add(0.16, 0.7, 0.16, x, RIDGE - 0.5, 0, W2);
    }
    for (const x of [-11.86, 3.4, 7.6, 11.86]) p.add(0.18, 0.26, 17.7, x, H - 0.02, 0, W2, 0, 0, 0, 0.016);
    // batente da porta
    for (const s of [-1, 1]) p.add(0.2, DOOR.h + 0.1, 0.24, s * (DOOR.hw + 0.08), DOOR.h / 2, BARN.z1, 0xb9a184);
    p.add(DOOR.hw * 2 + 0.5, 0.24, 0.26, 0, DOOR.h + 0.1, BARN.z1, 0xb9a184);
    mesh(p.build(), woodM);
  }
  /* rampa até a boca da esteira */
  {
    const p = new Planks();
    p.mud = 0.2;
    const L = RAMP.x1 - RAMP.x0;
    const an = Math.atan2(RAMP.h, L);
    const zm = (RAMP.z0 + RAMP.z1) / 2;
    const w = RAMP.z1 - RAMP.z0;
    for (let i = 0; i < 7; i++) p.add(Math.hypot(L, RAMP.h) / 7 - 0.012, 0.05, w, RAMP.x0 + (L * (i + 0.5)) / 7, (RAMP.h * (i + 0.5)) / 7 - 0.02, zm, 0xa98256, 0, 0, an);
    for (let i = 0; i < 4; i++) p.add((RAMP.x2 - RAMP.x1) / 4 - 0.012, 0.05, w, RAMP.x1 + ((RAMP.x2 - RAMP.x1) * (i + 0.5)) / 4, RAMP.h - 0.025, zm, 0xa98256);
    for (const z of [RAMP.z0 + 0.05, RAMP.z1 - 0.05]) {
      p.beam([RAMP.x0 + 0.25, 0.01, z], [RAMP.x1, RAMP.h - 0.09, z], 0.09, 0.09, W2).add(RAMP.x2 - RAMP.x1, 0.12, 0.09, (RAMP.x1 + RAMP.x2) / 2, RAMP.h - 0.11, z, W2);
      for (const x of [RAMP.x1 - 0.5, RAMP.x1 + 0.05, RAMP.x2 - 0.06]) p.add(0.1, RAMP.h - 0.06, 0.1, x, (RAMP.h - 0.06) / 2, z, W2);
    }
    // ripas para o pé não escorregar
    for (let i = 1; i < 6; i++) p.add(0.05, 0.022, w - 0.3, RAMP.x0 + (L * i) / 6, (RAMP.h * i) / 6 + 0.012, zm, 0x7a5a38, 0, 0, an);
    mesh(p.build(), woodM);
  }

  /* mezanino de feno no canto leste-norte, com escada (cenário) */
  {
    const p = new Planks();
    p.mud = 0;
    for (let i = 0; i < 9; i++) p.add(3.9, 0.06, 0.33, 10, 3.0, -8.7 + i * 0.345, 0x8f6d4a);
    p.add(3.9, 0.2, 0.14, 10, 2.88, -5.75, W2).add(0.16, 2.8, 0.16, 8.15, 1.4, -5.75, W2);
    p.add(3.9, 0.07, 0.07, 10, 3.75, -5.72, W1).add(0.08, 0.8, 0.08, 8.12, 3.4, -5.72, W1).add(0.08, 0.8, 0.08, 10, 3.4, -5.72, W1).add(0.08, 0.8, 0.08, 11.85, 3.4, -5.72, W1);
    for (const x of [8.55, 9.05]) p.beam([x, 0, -5.0], [x, 3.55, -5.62], 0.06, 0.08, 0xa58055);
    for (let i = 1; i < 11; i++) p.add(0.46, 0.045, 0.05, 8.8, i * 0.31, -5.02 - i * 0.054, 0xa58055);
    mesh(p.build(), woodM);
  }

  const yard = new THREE.Group();
  group.add(yard);
  buildYard(yard, mesh, dirtM, woodM, own, tier);

  /* céu */
  {
    const g = new THREE.SphereGeometry(80, 24, 12);
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD; uniform vec3 uSunD;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){ vec3 d = normalize(vD); float y = max(d.y,0.0); vec3 c = mix(vec3(0.86,0.92,0.95), vec3(0.2,0.47,0.86), pow(y,0.5));
          vec2 q = d.xz/(d.y+0.22)*1.6; float cl = n(q)*0.5+n(q*2.1)*0.27+n(q*4.3)*0.15+n(q*9.0)*0.08;
          float m = smoothstep(0.5,0.72,cl)*smoothstep(0.02,0.25,d.y);
          c = mix(c, mix(vec3(0.78,0.83,0.9), vec3(1.0,0.99,0.96), smoothstep(0.5,0.85,cl)), m);
          c += vec3(1.0,0.85,0.55)*pow(max(0.0,dot(d,uSunD)),32.0)*0.5;
          gl_FragColor = vec4(c*1.15,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      uniforms: { uSunD: U.uSunD },
    });
    const o = mesh(g, m);
    o.renderOrder = -5;
    o.frustumCulled = false; // céu em volta de tudo: sempre visível por alguma fresta
    own.push(m);
  }

  const shafts = buildShafts(tier);
  const dust = buildDust(tier);
  group.add(shafts, dust);
  own.push(shafts.geometry, shafts.material as THREE.Material, dust.geometry, dust.material as THREE.Material);

  /* ferragens fixas: trilho da porta, lampiões, moldura das telhas de vidro */
  {
    const b = new Mb(tier < 1);
    b.use(S.iron, 0x3a3d42).box(11, 0.09, 0.05, 0, DOOR.h + 0.32, BARN.z1 + 0.22, 0.01);
    for (const x of [-4.7, -3.2, 3.2, 4.7]) b.box(0.07, 0.4, 0.03, x, DOOR.h + 0.18, BARN.z1 + 0.32, 0.006).cyl(0.09, 0.05, 'z', x, DOOR.h + 0.36, BARN.z1 + 0.26, 14);
    for (const [x, z] of LAMPS) lampAt(b, x, H - 0.16, z);
    for (const [x, z, hw, hd] of SKY) {
      const l = hd / Math.cos(slope);
      b.at(x, RIDGE - SLOPE * z + 0.07, z, () => {
        b.use(S.paintMatte, 0xd8cfbb).box(hw * 2 + 0.14, 0.1, 0.09, 0, 0, l, 0.01).box(hw * 2 + 0.14, 0.1, 0.09, 0, 0, -l, 0.01);
        for (const s of [-1, 0, 1]) b.box(s ? 0.09 : 0.05, 0.1, l * 2, s * (hw + 0.02), 0, 0, 0.01);
        b.box(hw * 2, 0.06, 0.05, 0, 0, 0, 0.01);
      }, slope);
    }
    for (const o of b.build()) {
      (o as THREE.Mesh).material = palSolid();
      group.add(o);
      own.push((o as THREE.Mesh).geometry);
    }
  }

  return {
    group,
    woodM,
    update(t) {
      U.uTime.value = t;
      const inside = VIEW.cam.z < BARN.z1 && Math.abs(VIEW.cam.x) < BARN.x1;
      dust.visible = inside;
      shafts.visible = inside;
    },
    dispose() {
      for (const d of own) d.dispose();
    },
  };
}
export const LAMPS: [number, number][] = [[-7.6, 5.2], [3.4, 0.4], [7.6, -3.2]];
function lampAt(b: Mb, x: number, y: number, z: number): void {
  b.use(S.iron, 0x2f3236).bar([x, y, z], [x, y - 0.75, z], 0.008, 6);
  b.use(S.paintMatte, 0x3f5a4c).lathe([[0, -0.81], [0.09, -0.82], [0.255, -0.95], [0.27, -0.95], [0.25, -0.92], [0.09, -0.8], [0.05, -0.74], [0.02, -0.72]], 'y', x, y, z, 18);
  b.light(0xffd58a, 1).ball(0.075, x, y - 0.92, z, 12, 1, 1.15, 1);
}

/** folhagem: ramos de folhas num quadradinho com recorte (vários por copa) */
let leafT: THREE.CanvasTexture | null = null;
function leafTex(): THREE.CanvasTexture {
  if (leafT) return leafT;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  let s = 71;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const leaf = (px: number, py: number, a: number, l: number, g: number) => {
    x.save();
    x.translate(px, py);
    x.rotate(a);
    const k = 70 + g * 150;
    x.fillStyle = `rgb(${k * 0.72 | 0},${k | 0},${k * 0.36 | 0})`;
    x.beginPath();
    x.moveTo(0, 0);
    x.quadraticCurveTo(l * 0.5, -l * 0.36, l, 0);
    x.quadraticCurveTo(l * 0.5, l * 0.36, 0, 0);
    x.fill();
    x.strokeStyle = `rgba(255,255,190,${0.14 + g * 0.2})`;
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(l * 0.92, 0);
    x.stroke();
    x.restore();
  };
  x.strokeStyle = '#5a4026';
  for (let q = 0; q < 9; q++) {
    const a = (q / 9) * 6.283 + r() * 0.5;
    const L = 70 + r() * 44;
    x.lineWidth = 2.4;
    x.beginPath();
    x.moveTo(128, 128);
    x.lineTo(128 + Math.cos(a) * L, 128 + Math.sin(a) * L);
    x.stroke();
  }
  for (let q = 0; q < 190; q++) {
    const a = r() * 6.283;
    const d = Math.sqrt(r()) * 104;
    leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + (r() - 0.5) * 2.2, 17 + r() * 13, (q / 190) * 0.7 + r() * 0.3);
  }
  leafT = new THREE.CanvasTexture(c);
  leafT.colorSpace = THREE.SRGBColorSpace;
  leafT.anisotropy = 4;
  return leafT;
}
function buildYard(yard: THREE.Group, mesh: AddMesh, dirtM: THREE.Material, woodM: THREE.Material, own: Own, tier: number): void {
  const p = new Planks();
  // duas folhas vermelhas de correr, abertas para os lados
  for (const s of [-1, 1]) {
    const cx = s * (DOOR.hw + 1.45);
    const z = BARN.z1 + 0.3;
    for (let i = 0; i < 6; i++) p.add(0.41, DOOR.h - 0.1, 0.04, cx - 1.04 + i * 0.415, DOOR.h / 2, z, RED);
    const c = 0xe9dfcb;
    for (const y of [0.25, DOOR.h / 2, DOOR.h - 0.25]) p.add(2.5, 0.17, 0.05, cx, y, z + 0.04, c);
    for (const x of [-1.17, 1.17]) p.add(0.17, DOOR.h - 0.1, 0.05, cx + x, DOOR.h / 2, z + 0.04, c);
    p.beam([cx - 1.1, 0.3, z + 0.045], [cx + 1.1, DOOR.h / 2 - 0.1, z + 0.045], 0.05, 0.15, c).beam([cx - 1.1, DOOR.h / 2 + 0.1, z + 0.045], [cx + 1.1, DOOR.h - 0.3, z + 0.045], 0.05, 0.15, c);
  }
  // cerca
  for (let i = 0; i < 17; i++) {
    const x = -16 + i * 2;
    p.add(0.13, 1.25, 0.13, x, 0.62, 16.2, 0xa88f70);
    if (i < 16) for (const y of [0.45, 0.95]) p.add(1.96, 0.13, 0.05, x + 1, y, 16.12, 0xb59c7c, 0, 0, (p.rnd() - 0.5) * 0.03);
  }
  mesh(p.build(), woodM, yard);

  // terreiro, campo e morro
  const hill = (x: number, z: number) => Math.max(0, z - 20) * 0.06 + Math.sin(x * 0.2 + z * 0.13) * Math.min(1, Math.max(0, (z - 17) / 8)) * 0.5;
  const g = new THREE.PlaneGeometry(90, 56, 45, 28);
  g.rotateX(-Math.PI / 2);
  g.translate(0, -0.015, 37);
  const P = g.attributes.position;
  const uv = g.attributes.uv;
  const c = new Float32Array(P.count * 3);
  const grassAt = (x: number, z: number) => Math.min(1, Math.max(0, (z - 10.8) / 2.4)) * (1 - Math.exp(-((x + Math.sin(z * 0.3) * 1.2) ** 2) / 7) * 0.9);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i);
    const z = P.getZ(i);
    uv.setXY(i, x / 2.7, z / 2.7);
    const k = grassAt(x, z);
    const n = 0.9 + 0.2 * Math.sin(x * 1.1 + z * 0.7) * Math.sin(z * 1.9);
    c.set([(0.98 * (1 - k) + 0.3 * k) * n, (0.88 * (1 - k) + 0.52 * k) * n, (0.72 * (1 - k) + 0.17 * k) * n], i * 3);
    P.setY(i, -0.015 + hill(x, z));
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  mesh(g, dirtM, yard);

  let s = 5;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // capim: as mesmas fitas da palha, verdes, em pé, em touceiras
  const segs: Seg[] = [];
  const tc = new THREE.Color();
  const nT = [420, 800, 1500, 2400][tier];
  for (let i = 0; i < nT; i++) {
    const z = 11 + Math.pow(r(), 1.6) * 16;
    const x = (r() - 0.5) * (18 + (z - 9) * 1.6);
    if (grassAt(x, z) < 0.35 + r() * 0.4) continue;
    const y = hill(x, z);
    const far = 1 + (z - 10) * 0.08;
    for (let q = 0; q < 4; q++) {
      const a = r() * 6.283;
      const h = (0.16 + r() * 0.22) * far;
      const px = x + (r() - 0.5) * 0.24 * far;
      const pz = z + (r() - 0.5) * 0.24 * far;
      tc.setHSL(0.2 + r() * 0.07, 0.5 + r() * 0.15, 0.2 + r() * 0.17);
      segs.push({ a: [px, y - 0.02, pz], b: [px + Math.cos(a) * h * 0.4, y + h, pz + Math.sin(a) * h * 0.4], w: 0.012 * far, c: [tc.r, tc.g, tc.b] });
    }
  }
  mesh(strawGeo(segs), strawMat(), yard);

  // árvores: tronco com galhos + copa de ramos de folhas (cartões com normal de copa)
  const b = new Mb(tier < 2);
  const LP: number[] = [];
  const LN: number[] = [];
  const LU: number[] = [];
  const LC: number[] = [];
  const LI: number[] = [];
  const vx = new THREE.Vector3();
  const vy = new THREE.Vector3();
  const nn = new THREE.Vector3();
  const cards = [34, 50, 80, 120][tier];
  for (let i = 0; i < 12; i++) {
    const x = -27 + i * 4.7 + (r() - 0.5) * 3;
    const z = 26 + r() * 15 + Math.abs(x) * 0.12;
    const y = hill(x, z) - 0.1;
    const k = 0.85 + r() * 0.75;
    b.use([0.95, 0, 0, 0], 0x6e5138);
    b.tube([[x, y, z], [x + 0.06 * k, y + 1 * k, z], [x - 0.05 * k, y + 2 * k, z + 0.05], [x, y + 3.2 * k, z]], 0.17 * k, 8, 3);
    b.lathe([[0.34 * k, 0], [0.2 * k, 0.4 * k], [0.17 * k, 0.8 * k]], 'y', x, y, z, 9);
    for (let q = 0; q < 5; q++) {
      const a = q * 1.26 + r();
      b.bar([x, y + (1.6 + q * 0.28) * k, z], [x + Math.cos(a) * 1.25 * k, y + (2.6 + q * 0.3) * k, z + Math.sin(a) * 1.25 * k], 0.06 * k, 6);
    }
    const hue = 0.23 + r() * 0.06;
    for (let q = 0; q < cards; q++) {
      const u = r() * 2 - 1;
      const a = r() * 6.283;
      const d = 0.55 + 0.45 * Math.sqrt(r());
      nn.set(Math.cos(a) * Math.sqrt(1 - u * u), u, Math.sin(a) * Math.sqrt(1 - u * u));
      const lob = 1 + 0.18 * Math.sin(a * 3 + i) + 0.12 * Math.sin(u * 7);
      const cx = x + nn.x * 1.75 * k * d * lob;
      const cy = y + (3.35 + nn.y * 1.45 * d * lob) * k;
      const cz = z + nn.z * 1.75 * k * d * lob;
      const f = new THREE.Vector3(nn.x + (r() - 0.5), nn.y * 0.6 + (r() - 0.5), nn.z + (r() - 0.5)).normalize();
      vx.set(-f.z, 0, f.x).normalize();
      vy.crossVectors(f, vx);
      const sz = (0.62 + r() * 0.35) * k;
      const o = LP.length / 3;
      const li = (0.55 + 0.45 * (nn.y * 0.5 + 0.5)) * (0.55 + 0.45 * d);
      tc.setHSL(hue + (r() - 0.5) * 0.03, 0.45, 0.62 * li + r() * 0.06);
      for (const [q0, q1] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        LP.push(cx + (vx.x * q0 + vy.x * q1) * sz, cy + (vx.y * q0 + vy.y * q1) * sz, cz + (vx.z * q0 + vy.z * q1) * sz);
        LN.push(nn.x, nn.y + 0.3, nn.z);
        LU.push(q0 * 0.5 + 0.5, q1 * 0.5 + 0.5);
        LC.push(tc.r, tc.g, tc.b);
      }
      LI.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(LP, 3));
  lg.setAttribute('normal', new THREE.Float32BufferAttribute(LN, 3));
  lg.setAttribute('uv', new THREE.Float32BufferAttribute(LU, 2));
  lg.setAttribute('color', new THREE.Float32BufferAttribute(LC, 3));
  lg.setIndex(LI);
  const lm = new THREE.MeshLambertMaterial({ map: leafTex(), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });
  lm.onBeforeCompile = (sh) => {
    patchSun(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  lm.customProgramCacheKey = () => 'palha-folha';
  mesh(lg, lm, yard);
  own.push(lm);
  // silo com anéis, cúpula e escada
  b.use(S.steel, 0xb9bec2).lathe([[1.6, 0], [1.6, 5.6], [1.2, 6.5], [0.3, 7], [0, 7]], 'y', 9.5, 0.4, 29, 26);
  for (let y = 0.6; y < 6; y += 0.62) b.use(S.iron, 0x9aa0a4).lathe([[1.6, y - 0.04], [1.64, y], [1.6, y + 0.04]], 'y', 9.5, 0.4, 29, 26);
  b.use(S.iron, 0x6b7074);
  for (const q of [-0.2, 0.2]) b.bar([9.5 + q, 0.4, 27.3], [9.5 + q, 6.1, 27.3], 0.025, 6);
  for (let y = 0.8; y < 6; y += 0.36) b.bar([9.3, y, 27.3], [9.7, y, 27.3], 0.018, 5);
  for (const o of b.build()) {
    (o as THREE.Mesh).material = palSolid();
    yard.add(o);
    own.push((o as THREE.Mesh).geometry);
  }
}

/** luz no ar: pilhas de fatias paralelas ao sol, por telha de vidro e pela porta */
function buildShafts(tier: number): THREE.Mesh {
  const P: number[] = [];
  const A: number[] = [];
  const I: number[] = [];
  const quad = (a: THREE.Vector3, b: THREE.Vector3, len: number, k: number) => {
    const o = P.length / 3;
    for (const [p, u] of [[a, 0], [b, 1]] as [THREE.Vector3, number][])
      for (const v of [0, 1]) {
        P.push(p.x - SUN.x * len * v, p.y - SUN.y * len * v, p.z - SUN.z * len * v);
        A.push(u, v, k);
      }
    I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  };
  const N = tier >= 2 ? 6 : 4;
  for (const [x, z, hw, hd] of SKY) {
    const y = RIDGE - SLOPE * z;
    const len = y / SUN.y;
    for (let i = 0; i < N; i++) {
      const k = (i + 0.5) / N - 0.5;
      quad(new THREE.Vector3(x - hw, y - SLOPE * k * hd * 2, z + k * hd * 2), new THREE.Vector3(x + hw, y - SLOPE * k * hd * 2, z + k * hd * 2), len, 1 / N);
      quad(new THREE.Vector3(x + k * hw * 2, y + SLOPE * hd, z - hd), new THREE.Vector3(x + k * hw * 2, y - SLOPE * hd, z + hd), len, 1 / N);
    }
  }
  for (let i = 0; i < N; i++) {
    const k = (i + 0.5) / N;
    quad(new THREE.Vector3(-DOOR.hw, DOOR.h * k, BARN.z1), new THREE.Vector3(DOOR.hw, DOOR.h * k, BARN.z1), (DOOR.h * k) / SUN.y, 0.6 / N);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 3));
  g.setIndex(I);
  g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime },
    vertexShader: 'attribute vec3 aA; varying vec3 vA; varying vec3 vW; varying float vD; void main(){ vA = aA; vW = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vA; varying vec3 vW; varying float vD; uniform float uTime;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.98,78.2,37.7)))*43758.5);}
      float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){ float e = smoothstep(0.0,0.3,vA.x)*smoothstep(1.0,0.7,vA.x);
        float k = e * (0.95 - 0.7*vA.y) * smoothstep(0.35,2.2,vD) * vA.z;
        k *= 0.6 + 0.8*n(vW*vec3(1.4,0.8,1.4)+vec3(uTime*0.07,-uTime*0.05,uTime*0.04));
        gl_FragColor = vec4(vec3(1.0,0.83,0.52)*k*0.3, 1.0); }`,
  });
  const o = new THREE.Mesh(g, m);
  o.renderOrder = 6;
  return o;
}
/** poeira: pontos que flutuam e só acendem onde bate sol */
function buildDust(tier: number): THREE.Points {
  const n = [140, 260, 480, 800][tier];
  const P = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) P[i] = Math.random();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uSunD: U.uSunD, uC: U.uCam },
    vertexShader: `uniform float uTime; uniform vec3 uC; varying float vK; ${SUN_GLSL}
      void main(){ vec3 box = vec3(11.0,5.0,11.0);
        vec3 q = position*box + vec3(sin(uTime*0.13+position.y*40.0)*0.5 + uTime*0.03, sin(uTime*0.21+position.x*31.0)*0.3 - uTime*0.02, cos(uTime*0.11+position.x*50.0)*0.5);
        // caixa que anda com a câmera e repete
        vec3 o = vec3(uC.x, 2.5, uC.z) - box*0.5;
        vec3 p = o + mod(q - o, box);
        p.y = max(p.y, 0.05);
        float s = p.z < 8.9 && abs(p.x) < 11.9 ? palSun(p) : 0.0;
        vec4 mv = viewMatrix * vec4(p,1.0);
        vK = (0.05 + s) * smoothstep(0.3,1.2,-mv.z) * (0.5+0.5*sin(uTime*1.3+position.z*60.0));
        gl_Position = projectionMatrix * mv; gl_PointSize = clamp(${(tier >= 2 ? 26 : 16).toFixed(1)} / -mv.z, 1.0, 9.0); }`,
    fragmentShader: 'varying float vK; void main(){ vec2 d = gl_PointCoord-0.5; float a = smoothstep(0.5,0.0,length(d)); gl_FragColor = vec4(vec3(1.0,0.88,0.62)*a*vK*0.75,1.0); }',
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false; // acompanha a câmera no shader
  o.renderOrder = 7;
  return o;
}
