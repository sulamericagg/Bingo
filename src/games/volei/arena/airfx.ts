/* Coisas no ar do cenário (chuva, neve, pétalas, folhas, bolhas…): 1 chamada de desenho, movimento só no shader. */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import type { AirFx } from './venues';

interface Def {
  n: number;
  /** velocidade vertical (− desce), deriva, balanço, tamanho, esticado */
  v: number;
  d: number;
  w: number;
  s: number;
  cols: string[];
  shape: number;
  a: number;
}
const DEF: Record<AirFx, Def> = {
  rain: { n: 700, v: -15, d: 1.5, w: 0, s: 0.42, cols: ['#cfe6ff'], shape: 1, a: 0.5 },
  snow: { n: 420, v: -1.4, d: 0.6, w: 0.5, s: 0.1, cols: ['#ffffff'], shape: 0, a: 0.95 },
  petals: { n: 160, v: -0.9, d: 0.9, w: 0.9, s: 0.15, cols: ['#ffc0dc', '#ff9cc8', '#ffe4f0'], shape: 2, a: 1 },
  leaves: { n: 140, v: -1.1, d: 1, w: 1, s: 0.2, cols: ['#e8862e', '#d8482e', '#f0c03a'], shape: 2, a: 1 },
  bubbles: { n: 200, v: 1.2, d: 0.1, w: 0.3, s: 0.16, cols: ['#e0fbff'], shape: 3, a: 0.8 },
  embers: { n: 160, v: 1.3, d: 0.5, w: 0.6, s: 0.08, cols: ['#ff9a3a', '#ffd34a', '#ff6a2a'], shape: 0, a: 1 },
  sand: { n: 200, v: -0.15, d: 5, w: 0.3, s: 0.07, cols: ['#ffe0a8'], shape: 0, a: 0.6 },
  fireflies: { n: 110, v: 0.12, d: 0.2, w: 1.2, s: 0.11, cols: ['#fff08a', '#a8ffb8'], shape: 0, a: 1 },
  confetti: { n: 170, v: -1, d: 0.3, w: 0.8, s: 0.13, cols: ['#ff5a7a', '#ffd34a', '#5ac8f0', '#8ae06a', '#c88af0'], shape: 2, a: 1 },
};
export class AirFxView {
  readonly obj: THREE.Points;
  private u = { t: { value: 0 }, scale: { value: 400 }, cen: { value: new THREE.Vector3() } };
  constructor(kind: AirFx, tier: Tier) {
    const f = DEF[kind];
    const n = Math.round(f.n * [0.35, 0.6, 0.85, 1][tier]);
    const p = new Float32Array(n * 3);
    const c = new Float32Array(n * 3);
    const r = new Float32Array(n);
    const C = new THREE.Color();
    for (let i = 0; i < n; i++) {
      p[i * 3] = Math.random();
      p[i * 3 + 1] = Math.random();
      p[i * 3 + 2] = Math.random();
      r[i] = Math.random();
      C.set(f.cols[i % f.cols.length]);
      c.set([C.r, C.g, C.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('rnd', new THREE.BufferAttribute(r, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `attribute vec3 color; attribute float rnd; uniform float t,scale; uniform vec3 cen; varying vec3 vc; varying float vr;
        void main(){ vec3 b=vec3(36.0,12.0,40.0); vec3 q=position*b; q.y+=t*${f.v.toFixed(2)}*(0.7+rnd*0.6); q.x+=t*${f.d.toFixed(2)}+sin(t*(0.6+rnd)+rnd*40.0)*${f.w.toFixed(2)}; q.z+=cos(t*(0.5+rnd)+rnd*20.0)*${f.w.toFixed(2)};
          vec3 o=vec3(cen.x-18.0,0.0,cen.z-34.0); q=mod(q-o,b)+o; vc=color; vr=rnd*6.28+t*(1.0+rnd*2.0);
          vec4 mv=modelViewMatrix*vec4(q,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=min(90.0,${f.s.toFixed(2)}*(0.7+rnd*0.6)*scale/max(0.6,-mv.z)); }`,
      fragmentShader: `varying vec3 vc; varying float vr; void main(){ vec2 p=gl_PointCoord-0.5; float a;
        ${f.shape === 1 ? 'a=smoothstep(0.045,0.0,abs(p.x+p.y*0.08))*smoothstep(0.5,0.1,abs(p.y));' : f.shape === 2 ? 'float c=cos(vr),s=sin(vr); p=mat2(c,-s,s,c)*p; p.y/=0.35+0.65*abs(sin(vr*1.7)); a=step(length(p*vec2(1.0,1.6)),0.42);' : f.shape === 3 ? 'float d=length(p); a=smoothstep(0.5,0.44,d)*(smoothstep(0.3,0.48,d)*0.9+0.12)+smoothstep(0.1,0.02,length(p+vec2(0.16,0.16)));' : 'a=smoothstep(0.5,0.1,length(p));'}
        if(a<0.03) discard; gl_FragColor=vec4(vc,a*${f.a.toFixed(2)});
        #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: kind === 'embers' || kind === 'fireflies' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.obj = new THREE.Points(g, m);
    this.obj.frustumCulled = false;
    this.obj.renderOrder = 6;
  }
  update(t: number, cam: THREE.PerspectiveCamera, h: number): void {
    this.u.t.value = t;
    this.u.cen.value.copy(cam.position);
    this.u.scale.value = h / 2 / Math.tan((cam.fov * Math.PI) / 360);
  }
  dispose(): void {
    this.obj.geometry.dispose();
    (this.obj.material as THREE.Material).dispose();
    this.obj.removeFromParent();
  }
}
