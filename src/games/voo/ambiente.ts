/* POUSO FORÇADO — ponto único de céu, luz ambiente e reflexos do mundo lá fora.
 * Quando o módulo gráfico comum (src/3d/gfx) entrar, é aqui que ele se liga. */
import * as THREE from 'three';
import { canvas } from '../../3d/common/tex';
import { CloudField } from './clouds';
import { skyDome } from './models';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const _a = new THREE.Color();
const _b = new THREE.Color();
const _d = new THREE.Color();

const cache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** reflexo de céu aberto (azul em cima, horizonte claro, chão verde-acinzentado, sol) para a lataria */
export function skyEnv(r: THREE.WebGLRenderer): THREE.Texture {
  const old = cache.get(r);
  if (old) return old;
  const sc = new THREE.Scene();
  const g = new THREE.SphereGeometry(10, 32, 24);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 d; void main(){ vec3 n=normalize(d); float h=n.y;
      vec3 top=vec3(0.16,0.34,0.72), hor=vec3(0.95,0.92,0.9), gr=vec3(0.2,0.24,0.17);
      vec3 c = h>0.0 ? mix(hor,top,pow(h,0.5)) : mix(hor*0.7,gr,smoothstep(0.0,0.16,-h));
      float s=max(dot(n,normalize(vec3(0.5,0.62,-0.4))),0.0);
      c += vec3(1.0,0.9,0.72)*(pow(s,350.0)*18.0+pow(s,24.0)*0.5);
      gl_FragColor=vec4(c,1.0); }`,
  });
  sc.add(new THREE.Mesh(g, m));
  const p = new THREE.PMREMGenerator(r);
  const t = p.fromScene(sc, 0.02).texture;
  p.dispose();
  g.dispose();
  m.dispose();
  cache.set(r, t);
  return t;
}

/** céu, sol, neblina e nuvens do voo (k: 0 = manhã na partida .. 1 = pôr do sol no pouso) */
export class Ambiente {
  sky = skyDome();
  fog = new THREE.Fog('#ffd7a8', 2500, 70000);
  hemi = new THREE.HemisphereLight('#ffe8d0', '#aab0a4', 1.25);
  sunL = new THREE.DirectionalLight('#ffd8a0', 2.2);
  clouds: CloudField;
  /** direção do sol (unitária) */
  sunDir: THREE.Vector3;
  /** 0..1 quanto a câmera está dentro de uma nuvem */
  inCloud = 0;
  private u: Record<string, THREE.IUniform>;
  constructor(world: THREE.Scene, tier: number) {
    this.u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    this.sunDir = this.u.sunDir.value as THREE.Vector3;
    this.clouds = new CloudField(tier);
    world.fog = this.fog;
    world.add(this.sky, this.hemi, this.sunL, this.sunL.target, this.clouds.mesh);
  }
  update(k: number, cam: THREE.Vector3): void {
    const u = this.u;
    (u.top.value as THREE.Color).set('#3a78e0').lerp(_a.set('#3b3f96'), k);
    (u.mid.value as THREE.Color).set('#8cc0f5').lerp(_a.set('#f2a0a6'), k);
    (u.hor.value as THREE.Color).set('#dcebfa').lerp(_a.set('#ffb27a'), k);
    const el = lerp(0.66, 0.15, clamp(k * 1.1, 0, 1));
    this.sunDir.set(-Math.cos(el) * 0.9, Math.sin(el), Math.cos(el) * 0.42).normalize();
    this.fog.color.copy(u.hor.value as THREE.Color);
    this.sunL.color.set('#fff4e2').lerp(_a.set('#ffb585'), k);
    this.sunL.intensity = lerp(2.7, 2.2, k);
    this.sunL.position.copy(this.sunDir).multiplyScalar(1000).add(cam);
    this.sunL.target.position.copy(cam);
    this.hemi.color.set('#e4eeff').lerp(_a.set('#f3cdd2'), k);
    this.hemi.intensity = lerp(1.25, 1.6, k);
    this.sky.position.copy(cam);
    // dentro da nuvem: neblina fechada (medido pelas nuvens no quadro anterior)
    const c = this.inCloud;
    this.fog.near = lerp(2500, 20, c);
    this.fog.far = lerp(70000, 900, c);
    if (c > 0) this.fog.color.lerp(_a.set('#f4eef2'), c);
    this.clouds.setColors(_a.set('#ffffff').lerp(_b.set('#ffe2d2'), k), _d.set('#b9c9e8').lerp(_b.set('#c79aae'), k), this.fog);
  }
  dispose(): void {
    this.clouds.dispose();
  }
}

/** ruído repetível: R miúdo, G médio, B largo (multiplica a cor do chão e do asfalto) */
let noiseT: THREE.CanvasTexture | null = null;
function detailTex(): THREE.CanvasTexture {
  if (noiseT) return noiseT;
  const N = 256;
  const [cv, c] = canvas(N, N);
  const im = c.createImageData(N, N);
  let s = 4711;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const oct = (cells: number): Float32Array => {
    const g = new Float32Array(cells * cells).map(rnd);
    const o = new Float32Array(N * N);
    const st = N / cells;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const fx = x / st;
        const fy = y / st;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        let u = fx - ix;
        let v = fy - iy;
        u = u * u * (3 - 2 * u);
        v = v * v * (3 - 2 * v);
        const q = (a: number, b: number) => g[(b % cells) * cells + (a % cells)];
        o[y * N + x] = lerp(lerp(q(ix, iy), q(ix + 1, iy), u), lerp(q(ix, iy + 1), q(ix + 1, iy + 1), u), v);
      }
    return o;
  };
  const f = [oct(128), oct(64), oct(24), oct(9), oct(4)];
  for (let i = 0; i < N * N; i++) {
    im.data[i * 4] = 255 * (f[0][i] * 0.55 + f[1][i] * 0.45);
    im.data[i * 4 + 1] = 255 * (f[1][i] * 0.25 + f[2][i] * 0.45 + f[3][i] * 0.3);
    im.data[i * 4 + 2] = 255 * (f[2][i] * 0.2 + f[3][i] * 0.4 + f[4][i] * 0.4);
    im.data[i * 4 + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  noiseT = new THREE.CanvasTexture(cv);
  noiseT.wrapS = noiseT.wrapT = THREE.RepeatWrapping;
  noiseT.anisotropy = 8;
  return noiseT;
}

/** camadas do chão pintadas em ordem (sem disputa de profundidade, mesmo rasante ou a 10 km) */
export const GROUND_ORDER = -9;
/** material do mundo com textura de detalhe em metros (perto não fica borrado, longe não repete) */
export function worldMat(o: { map?: THREE.Texture; color?: string; vc?: boolean; kind: 'terra' | 'grama' | 'asfalto'; s?: [number, number, number]; layer?: number; fields?: THREE.Texture }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map: o.map ?? null, color: o.color ?? '#ffffff', vertexColors: !!o.vc, depthTest: !o.layer, depthWrite: !o.layer });
  const [a, b, c] = o.s ?? (o.kind === 'asfalto' ? [0.22, 0.2, 0.08] : [0.5, 0.42, 0.3]);
  const scale = o.kind === 'asfalto' ? 'vec3(1.0/6.0,1.0/70.0,1.0/420.0)' : 'vec3(1.0/9.0,1.0/130.0,1.0/1500.0)';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tDet = { value: detailTex() };
    if (o.fields) sh.uniforms.tFld = { value: o.fields };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp; varying vec2 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.0)).xz; vLp=position.xy;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vWp; varying vec2 vLp; uniform sampler2D tDet; ${o.fields ? 'uniform sampler2D tFld;' : ''}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        { vec3 sc=${scale};
          float n1=texture2D(tDet,vWp*sc.x).r-0.5, n2=texture2D(tDet,vWp*sc.y).g-0.5, n3=texture2D(tDet,vWp*sc.z).b-0.5;
          float k=1.0+n1*${a.toFixed(2)}+n2*${b.toFixed(2)}+n3*${c.toFixed(2)};
          diffuseColor.rgb*=k;
          ${o.kind === 'grama' ? 'float mow=smoothstep(-0.2,0.2,sin(vWp.x*0.16)); diffuseColor.rgb*=0.965+0.07*mow; diffuseColor.r*=1.0+n3*0.5;' : ''}
          ${o.fields ? `vec2 e=abs(vLp)/vec2(4500.0,6000.0); float ed=smoothstep(0.55,0.97,max(e.x,e.y)+n3*0.35);
          vec3 fl=texture2D(tFld,vec2((vWp.x+100000.0)/200000.0*3.0,(110000.0-vWp.y)/200000.0*3.0)).rgb*k; diffuseColor.rgb=mix(diffuseColor.rgb,fl,ed);` : ''}
        }`,
      );
  };
  m.customProgramCacheKey = () => `voo-${o.kind}-${!!o.fields}-${a}-${b}-${c}`;
  return m;
}
