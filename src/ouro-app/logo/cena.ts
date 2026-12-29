/* ============================================================
 *  CENA DA ABERTURA — 7 segundos no motor do jogo:
 *   0,0  câmera rente ao asfalto, fora de foco, correndo para TEAM ROSS pintado na pista
 *   1,3  a lente acha o foco nas letras
 *   2,5  as letras se soltam do chão, uma a uma, e ficam de pé (a tinta deixa a marca)
 *   4,6  escurece; a logo do Ouro Truck entra, a rodovia dela se estende e o brilho passa
 *  desenha(t) é função do tempo: o teste fotografa qualquer instante. Estrada e céu são os da viagem (3d/road, 3d/gfx).
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { relief } from '../../3d/model/letras';
import { roadNoise } from '../../3d/road/ground';
import { Road } from '../../3d/road/road';
import { RoadWorld } from '../../3d/road/world';
import { Atmos } from '../../games/garimpo/atmos';
import { setLod } from '../../games/garimpo/kit';
import { estudio, logo3d, type Logo } from './logo3d';

export const FIM = 7;
const VIRA = 4.75;
const TXT = 'TEAM ROSS';
const FONTE = "800 200px 'Barlow SC', 'Roboto Condensed', system-ui, sans-serif";
/** altura da maiúscula da fonte, em pixels de 200 */
const CAP = 140;
/** tamanho da pintura na pista: largura e comprimento (m) */
const LARG = 7;
const COMP = 3.3;
/** meio do vão entre dois traços da faixa central */
const ONDE = 404;

const ss = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** chega passando um pouco do ponto */
const mola = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2));

interface Letra {
  m: THREE.Mesh;
  /** centro em metros, a partir do meio da palavra */
  x: number;
  i: number;
}

export class Cena {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 2, 0.08, 1400);
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private hemi = new THREE.HemisphereLight();
  private atmos: Atmos;
  private road: Road;
  private land!: RoadWorld;
  private frente = new THREE.Scene();
  private escuro: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private fundo = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private veu = new THREE.Scene();
  private letras: Letra[] = [];
  private saiu = new Float32Array(9);
  private pinta!: THREE.ShaderMaterial;
  private gasta = { value: 1 };
  private po!: THREE.Points;
  private poT = { value: 0 };
  private logo!: Logo;
  private logoS = new THREE.Scene();
  private logoC = new THREE.PerspectiveCamera(32, 2, 0.1, 100);
  private halo!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private lixo: { dispose(): void }[] = [];
  private O = [0, 0, 0, 0, 0];
  private antes = -1;
  private luz: THREE.DirectionalLight;

  constructor(
    private r: THREE.WebGLRenderer,
    private tier: Tier,
  ) {
    setLod(tier <= 1 ? 1 : 0);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.atmos = new Atmos(r, this.scene, this.camera, this.sun, this.hemi, tier, '#6a7048', 0.13);
    this.road = new Road(11, 1.4, { stops: [], bridges: [], radius: 420, after: 700 });
    this.escuro = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x050302, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    this.veu.add(this.escuro);
    this.luz = new THREE.DirectionalLight(0xffe6c4, 2.4);
    this.frente.add(this.luz, this.luz.target, new THREE.HemisphereLight(0xbfd0ea, 0x4a3a2a, 1.1));
  }

  /** monta em etapas; `tick` devolve a vez para a tela entre uma e outra */
  async monta(tick: () => Promise<void>): Promise<void> {
    const { road, r } = this;
    this.land = new RoadWorld(road, this.scene, r, this.atmos.env, this.tier);
    // a cena só olha para a frente por uns metros: não monta a estrada inteira
    this.land.ahead = 320;
    const O = this.at(ONDE - 14);
    await tick();
    this.land.stream(ONDE - 14, O[0], O[2], true, 1);
    await tick();
    const env = estudio(r);
    this.lixo.push(env);
    this.pintura();
    this.relevo(env);
    this.poeira();
    await tick();
    this.logo = logo3d(env);
    this.logoS.add(this.logo.root);
    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false, depthWrite: false,
        uniforms: { uK: { value: 0 }, uR: { value: 2 } },
        vertexShader: 'varying vec2 u; void main(){ u = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: `varying vec2 u; uniform float uK; uniform float uR; void main(){ vec2 p = vec2(u.x * uR, u.y); float d = length(p * vec2(0.62, 1.0));
          vec3 c = mix(vec3(0.07, 0.036, 0.012), vec3(0.006, 0.004, 0.003), smoothstep(0.0, 1.25, d)) * uK;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
          float g = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); gl_FragColor.rgb += (g - 0.5) / 200.0;
        }`,
      }),
    );
    this.halo.renderOrder = -9;
    this.halo.frustumCulled = false;
    this.logoS.add(this.halo);
    this.lixo.push(this.halo.geometry, this.halo.material, this.escuro.geometry, this.escuro.material);
    await tick();
    this.pose(0);
    this.atmos.drive({ hour: 17.88, rain: 0, storm: 0, cloud: 0.35, fog: 0, heat: 0, wind: 0.2, flash: 0 });
    try {
      await Promise.all([r.compileAsync(this.scene, this.camera), r.compileAsync(this.frente, this.camera), r.compileAsync(this.logoS, this.logoC)]);
    } catch {
      /* compila no primeiro quadro */
    }
    await tick();
  }

  private at(s: number, lat = 0): number[] {
    const { O } = this;
    this.road.sample(s, O);
    O[0] += Math.cos(O[3]) * lat;
    O[2] -= Math.sin(O[3]) * lat;
    return O;
  }

  /** avanço de cada letra, em pixels da fonte */
  private medidas(): { x: CanvasRenderingContext2D; c: number[]; w: number[]; total: number } {
    const x = document.createElement('canvas').getContext('2d')!;
    x.font = FONTE;
    const vao = 16;
    const w = [...TXT].map((ch) => (ch === ' ' ? 62 : x.measureText(ch).width));
    const total = w.reduce((a, b) => a + b, 0) + vao * (TXT.length - 1);
    let p = -total / 2;
    const c = w.map((v) => {
      const m = p + v / 2;
      p += v + vao;
      return m;
    });
    return { x, c, w, total };
  }

  /** tinta na pista: acompanha o caimento, gasta no mesmo grão do asfalto */
  private pintura(): void {
    const { c, w, total } = this.medidas();
    const cv = document.createElement('canvas');
    cv.width = 2048;
    cv.height = 512;
    const x = cv.getContext('2d')!;
    // vermelho = tinta; verde = que letra é (para cada uma sair sozinha)
    x.fillStyle = '#000';
    x.fillRect(0, 0, 2048, 512);
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.font = FONTE;
    const k = (2048 * 0.94) / total;
    [...TXT].forEach((ch, i) => {
      x.save();
      x.beginPath();
      const meio = 1024 + c[i] * k;
      const l = (w[i] / 2 + 8) * k;
      x.rect(meio - l, 0, l * 2, 512);
      x.clip();
      x.fillStyle = `rgb(0,${i * 24 + 12},0)`;
      x.fillRect(meio - l, 0, l * 2, 512);
      x.translate(meio, 492);
      x.scale(k, 472 / CAP);
      x.fillStyle = `rgb(255,${i * 24 + 12},0)`;
      x.fillText(ch, 0, 0);
      x.restore();
    });
    const t = new THREE.CanvasTexture(cv);
    t.anisotropy = 8;
    const NX = 16, NZ = 12;
    const L = LARG / 0.94, C = COMP * (512 / 472);
    const p: number[] = [], uv: number[] = [], rd: number[] = [], ix: number[] = [];
    for (let j = 0; j <= NZ; j++)
      for (let i = 0; i <= NX; i++) {
        const la = -(i / NX - 0.5) * L;
        const s = ONDE + (j / NZ - 0.5) * C;
        const O = this.at(s, la);
        p.push(O[0], this.road.ground(s, la, O[1]) + 0.014, O[2]);
        uv.push(i / NX, j / NZ);
        rd.push(la, s);
        if (i && j) {
          const a = j * (NX + 1) + i;
          ix.push(a - NX - 2, a - NX - 1, a, a - NX - 2, a, a - 1);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aR', new THREE.Float32BufferAttribute(rd, 2));
    g.setIndex(ix);
    this.pinta = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      // a malha da pista é mais grossa que a da pintura e furava o meio dela; nada passa na frente
      depthTest: false,
      uniforms: { uT: { value: t }, uN: { value: roadNoise() }, uS: { value: this.saiu }, uSol: { value: new THREE.Color() } },
      vertexShader: 'attribute vec2 aR; varying vec2 u; varying vec2 q; void main(){ u = uv; q = aR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 u; varying vec2 q; uniform sampler2D uT; uniform sampler2D uN; uniform float uS[9]; uniform vec3 uSol;
        void main(){ vec4 t = texture2D(uT, u); int n = int(floor(t.g * 255.0 / 24.0)); float s = 0.0; for (int i = 0; i < 9; i++) if (i == n) s = uS[i];
          vec4 a = texture2D(uN, q * 0.1); vec4 b = texture2D(uN, q * 0.0375 + 0.31); vec4 c = texture2D(uN, q * 0.5 + 0.43); vec4 f = texture2D(uN, q * 1.7);
          float gasto = smoothstep(0.16, 0.5, a.g * 0.46 + b.g * 0.3 + c.r * 0.34 + (f.r - 0.5) * 0.3);
          float m = smoothstep(0.42, 0.58, t.r + (f.g - 0.5) * 0.16) * mix(0.35, 1.0, gasto);
          vec3 tinta = vec3(0.8, 0.79, 0.75) * (0.7 + c.r * 0.42) * (0.9 + 0.2 * f.g);
          // saiu a letra: sobra a sombra da tinta velha
          gl_FragColor = vec4(mix(tinta, tinta * 0.42, s) * uSol, m * mix(0.95, 0.24, s));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const o = new THREE.Mesh(g, this.pinta);
    o.renderOrder = 5;
    this.scene.add(o);
    this.lixo.push(g, this.pinta, t);
  }

  private base = new THREE.Group();
  /** as mesmas letras em relevo: começam deitadas em cima da tinta */
  private relevo(env: THREE.Texture): void {
    const { c, w, total } = this.medidas();
    const k = LARG / total;
    const O = this.at(ONDE);
    // três eixos da pista: direita, frente e para cima
    this.base.position.set(O[0], this.road.ground(ONDE, 0, O[1]) + 0.02, O[2]);
    this.base.rotation.y = O[3] + Math.PI;
    this.frente.add(this.base);
    const face = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.3, envMap: env, envMapIntensity: 0.9 });
    const lado = new THREE.MeshStandardMaterial({ color: 0xf0a020, metalness: 1, roughness: 0.22, envMap: env, envMapIntensity: 1.25 });
    face.onBeforeCompile = (s) => {
      s.uniforms.uGa = this.gasta;
      s.uniforms.uN = { value: roadNoise() };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uGa; uniform sampler2D uN;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float gg = texture2D(uN, vW.xy * 0.6).r * 0.6 + texture2D(uN, vW.xy * 0.13).g * 0.5; float gk = smoothstep(uGa * 0.95 - 0.28, uGa * 0.95 + 0.02, gg);
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.34, diffuseColor.rgb, gk);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.9, uGa);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1.0 - uGa);');
    };
    this.lixo.push(face, lado);
    [...TXT].forEach((ch, i) => {
      if (ch === ' ') return;
      const W = Math.ceil(w[i]) + 24;
      const rl = relief(
        (x) => {
          x.font = FONTE;
          x.textAlign = 'center';
          x.textBaseline = 'alphabetic';
          x.fillStyle = '#fff';
          x.fillText(ch, W / 2, 180);
        },
        W, 220, W * k, 0.36, { bevel: 0.035, eps: 0.45 },
      );
      // face levemente abaulada: o reflexo corre de cima a baixo da letra
      const nn = rl.front.getAttribute('normal'), pp = rl.front.getAttribute('position');
      for (let q = 0; q < nn.count; q++) {
        const y = pp.getY(q) * 0.75, m = Math.hypot(y, 1);
        nn.setXYZ(q, 0, y / m, 1 / m);
      }
      const g = new THREE.Group() as unknown as THREE.Mesh;
      for (const [geo, mat] of [[rl.front, face], [rl.side, lado]] as const) {
        // centro da letra no meio da altura da maiúscula
        geo.translate(0, (180 - CAP / 2 - 110) * k, 0);
        g.add(new THREE.Mesh(geo, mat));
        this.lixo.push(geo);
      }
      g.visible = false;
      this.base.add(g);
      this.letras.push({ m: g, x: c[i] * k, i });
    });
  }

  /** lascas de tinta e pó que sobem com as letras */
  private poeira(): void {
    const n = this.tier === 0 ? 90 : 220;
    const p: number[] = [], v: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.sin(i * 91.7) * 43758.5, b = Math.sin(i * 47.3) * 24634.6, c = Math.sin(i * 12.9) * 8213.1;
      const r1 = a - Math.floor(a), r2 = b - Math.floor(b), r3 = c - Math.floor(c);
      p.push((r1 - 0.5) * LARG, 0.02, (r2 - 0.5) * COMP);
      v.push((r2 - 0.5) * 0.9, 0.35 + r3 * 1.5, 0.2 + r1 * 0.7, r3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aV', new THREE.Float32BufferAttribute(v, 4));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uT: this.poT, uH: { value: 400 } },
      vertexShader: `attribute vec4 aV; uniform float uT; uniform float uH; varying float vA; varying float vG;
        void main(){ float t = max(0.0, uT - (position.x / ${LARG.toFixed(1)} + 0.5) * 0.5 - aV.w * 0.25); float q = 1.0 - exp(-t * 1.9);
          vec3 p = position + vec3(aV.x, aV.y, aV.z) * q * 1.35; p.x += sin(t * 3.0 + aV.w * 40.0) * 0.06; p.y -= t * t * 0.05;
          vec4 m = modelViewMatrix * vec4(p, 1.0); vG = aV.w; vA = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.8, 2.2, t));
          gl_Position = projectionMatrix * m; gl_PointSize = uH * (vG > 0.7 ? 0.05 : 0.018) / -m.z; }`,
      fragmentShader: `varying float vA; varying float vG; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = vG > 0.7 ? (1.0 - d) * 0.22 : smoothstep(1.0, 0.7, d) * 0.85;
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.85), a * vA); }`,
    });
    this.po = new THREE.Points(g, m);
    this.po.frustumCulled = false;
    this.base.add(this.po);
    this.lixo.push(g, m);
  }

  tamanho(w: number, h: number): void {
    this.camera.aspect = this.logoC.aspect = w / h;
    this.logoC.updateProjectionMatrix();
    const px = this.r.getDrawingBufferSize(new THREE.Vector2()).y;
    if (this.po) (this.po.material as THREE.ShaderMaterial).uniforms.uH.value = px * 1.6;
    if (this.halo) this.halo.material.uniforms.uR.value = w / h;
  }

  /** borrão da lente (0 = nítido), para o filtro da tela: funciona em todos os níveis */
  borrao(t: number): number {
    return Math.max(0, 1 - ss(0.75, 1.5, t)) + 0.16 * Math.sin(Math.max(0, Math.min(1, (t - 1.5) / 0.45)) * Math.PI);
  }

  private pose(t: number): void {
    const c = this.camera;
    // corre rente ao chão e freia em cima do nome
    const e = 1 - Math.pow(1 - Math.min(1, t / 2.7), 2.4);
    const atras = mix(22, 6.9, e) - ss(2.4, 4.6, t) * 0.4;
    const alto = mix(0.4, 1.95, ss(0.2, 2.4, t)) - ss(2.5, 3.8, t) * 0.7;
    const O = this.at(ONDE - atras, mix(1.5, 0, ss(0, 2.2, t)));
    const [x, y, z] = [O[0], O[1], O[2]];
    c.position.set(x, y + alto + Math.sin(t * 21) * 0.004 * (1 - e), z);
    const M = this.at(ONDE + mix(26, -0.9, ss(0.1, 2.0, t)));
    c.lookAt(M[0], M[1] + mix(0.7, 0.1, ss(0.3, 2.0, t)) + ss(2.5, 3.8, t) * 1.16, M[2]);
    // a lente respira quando acha o foco; em tela estreita abre para o nome caber
    const cabe = Math.max(1, 1.95 / c.aspect);
    c.fov = Math.min(80, (mix(44, 33, ss(0.4, 1.6, t)) + 1.2 * Math.sin(ss(1.3, 1.95, t) * Math.PI)) * cabe);
    c.rotateZ(mix(0.05, 0, ss(0, 2, t)));
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
  }

  desenha(t: number): void {
    const { r } = this;
    const dt = this.antes < 0 ? 1 / 60 : Math.max(0.001, Math.min(0.1, t - this.antes));
    this.antes = t;
    if (t < VIRA) this.pista(t, dt);
    else this.marca(t);
    r.autoClear = true;
  }

  private pista(t: number, dt: number): void {
    const { r } = this;
    this.pose(t);
    for (const l of this.letras) {
      const n = l.i / 8;
      const a = ss(2.45 + n * 0.45, 3.35 + n * 0.45, t);
      const b = mola(Math.max(0, Math.min(1, (t - 2.6 - n * 0.45) / 1.0)));
      l.m.visible = t > 2.45 + n * 0.45;
      this.saiu[l.i] = l.m.visible ? 1 : 0;
      // deitada e comprida como tinta de estrada → de pé, na proporção certa, em leque
      const f = l.x / LARG;
      const k = mix(1, 0.8, b);
      l.m.position.set(l.x * mix(1, 0.82, b), mix(0, 1.34, b) + Math.sin(t * 1.7 + l.i) * 0.012 * a, mix(0, 0.9, b) + f * f * 1.3 * b);
      l.m.rotation.set(-Math.PI / 2 + (Math.PI / 2 - 0.02) * b, -f * 0.42 * b + (1 - b) * a * 0.25, 0);
      const capM = (LARG / this.larguraPx) * CAP;
      l.m.scale.set(k, mix(COMP / capM, 1.5, b) * k, Math.max(0.02, a));
    }
    this.gasta.value = 1 - ss(2.6, 3.7, t);
    this.poT.value = Math.max(0, t - 2.45);
    this.po.visible = t > 2.45;
    this.land.update(this.camera, dt, ONDE - 14, 0);
    const L = this.atmos.env.sky.light;
    this.atmos.render(dt);
    // a tinta usa a mesma luz do chão (sol na horizontal da pista + céu)
    const u = this.pinta.uniforms.uSol.value as THREE.Color;
    const s = this.sun.intensity * Math.max(0.05, L.dir.y) / Math.PI;
    const h = this.hemi.intensity / Math.PI;
    u.setRGB(this.sun.color.r * s + this.hemi.color.r * h, this.sun.color.g * s + this.hemi.color.g * h, this.sun.color.b * s + this.hemi.color.b * h);
    this.luz.position.copy(this.base.position).addScaledVector(L.dir, 20);
    this.luz.target.position.copy(this.base.position);
    // escurece em volta das letras; no fim, tudo
    r.autoClear = false;
    const e = r.toneMappingExposure;
    r.toneMappingExposure = 1.1;
    this.escuro.material.opacity = Math.max(ss(0.35, 0, t), 0.8 * ss(2.7, 3.9, t));
    r.render(this.veu, this.fundo);
    if (t > 2.45) {
      r.clearDepth();
      r.render(this.frente, this.camera);
    }
    if (t > 4.3) {
      this.escuro.material.opacity = ss(4.35, VIRA - 0.02, t);
      r.render(this.veu, this.fundo);
    }
    r.toneMappingExposure = e;
  }
  private larguraPx = this.medidas().total;

  private marca(t: number): void {
    const { r, logo, logoC } = this;
    const q = t - VIRA;
    r.setRenderTarget(null);
    r.toneMappingExposure = 1.15 * ss(0, 0.3, q) + 0.0001;
    const k = 1 - Math.pow(1 - Math.min(1, q / 0.85), 3);
    logo.root.rotation.set(mix(0.5, 0, k), mix(-0.75, 0, k) + Math.sin(q * 0.8) * 0.045, 0);
    logo.root.scale.setScalar(mix(0.72, 1, k) + q * 0.008);
    logo.estrada.value = ss(0.25, 1.1, q);
    logo.anda.value = q * 0.9;
    logo.brilho.value = q < 0.8 ? 0 : ((q - 0.8) / 0.95) % 2.6;
    logo.estrelas.forEach((s, i) => {
      const a = mola(Math.max(0, Math.min(1, (q - 0.95 - i * 0.09) / 0.4)));
      s.scale.setScalar(Math.max(0.001, a));
      s.rotation.y = (1 - a) * 4 + Math.sin(t * 1.4 + i) * 0.25;
    });
    const d = 6.7 * Math.max(1, 1.75 / logoC.aspect);
    logoC.position.set(-1.1 * (d / 11), -1.0, d);
    logoC.lookAt(0.5, -0.12, 0);
    this.halo.material.uniforms.uK.value = ss(0, 0.7, q);
    r.render(this.logoS, logoC);
  }

  dispose(): void {
    this.land?.dispose();
    this.logo?.dispose();
    this.atmos.dispose();
    for (const x of this.lixo) x.dispose();
  }
}
