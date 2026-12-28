/* ============================================================
 *  VÔLEI BLOOP — PONTO ÚNICO de céu, luz, névoa, materiais e do "desenhar o quadro".
 *
 *  O módulo gráfico novo (src/3d/gfx, `createEnvironment`) entra SÓ AQUI: a interface `Look` já tem o mesmo
 *  formato (hora + clima + cor do chão → sol, hemisférica, névoa; `update(dt)`, `render()`, `dispose()`).
 *  Para ligar: em `createLook`, trocar o domo/luzes por
 *     const env = createEnvironment(r, scene, cam, { quality: tier, hour: o.hour, weather: o.weather, ground: o.ground });
 *  e devolver `{ sun: env.sun, hemi: env.hemi, update: env.update, render: env.render, ... }`; os materiais
 *  `solid()`, `glow()` e `floorMat()` podem passar a vir de `pbrMaterial`. Nenhum outro arquivo do vôlei cria luz ou céu.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';

export type Weather = 'clear' | 'fair' | 'cloudy' | 'overcast' | 'rain' | 'snow' | 'fog' | 'ash' | 'space' | 'sea' | 'indoor';
export interface LookOpts {
  tier: Tier;
  /** 0–24 */
  hour: number;
  weather: Weather;
  /** cor média do chão (luz rebatida) */
  ground: string;
  /** cenários fechados: cor do ar/teto e força das lâmpadas */
  indoor?: string;
  /** troca as cores do céu (planeta, doce, fundo do mar) [zênite, horizonte] */
  sky?: [string, string];
}
export interface Look {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  /** cor que multiplica os personagens de papel (material sem luz) */
  paper: THREE.Color;
  night: boolean;
  update(dt: number): void;
  render(): void;
  setCamera(c: THREE.PerspectiveCamera): void;
  dispose(): void;
}
const C = (h: string) => new THREE.Color(h);
const mix = (a: string, b: string, k: number) => C(a).lerp(C(b), k);

/** cores por hora: [hora, zênite, horizonte, sol, força do sol, força do ambiente] */
const KEYS: [number, string, string, string, number, number][] = [
  [0, '#070b26', '#1b2450', '#b4c4ff', 1.25, 1.55],
  [5, '#141b48', '#6b4a78', '#ffb090', 1.1, 1.45],
  [6.6, '#3f6fc0', '#ffc39a', '#ffc08a', 1.9, 1.35],
  [9, '#2f7ce0', '#bfe4ff', '#fff0d4', 2.7, 1.55],
  [13, '#2374e0', '#c6e8ff', '#fff8e8', 3.0, 1.6],
  [16.4, '#3a7ad6', '#ffe2b8', '#ffe0a8', 2.6, 1.5],
  [17.9, '#4a4fa8', '#ff9a5c', '#ff9a50', 2.2, 1.25],
  [18.8, '#25245e', '#d8607a', '#ff9a80', 1.5, 1.5],
  [20, '#0b1033', '#2c2f66', '#b8c4ff', 1.25, 1.55],
  [24, '#070b26', '#1b2450', '#b4c4ff', 1.25, 1.55],
];
function at(h: number): { top: THREE.Color; hor: THREE.Color; sun: THREE.Color; si: number; hi: number } {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const k = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0])));
  return { top: mix(a[1], b[1], k), hor: mix(a[2], b[2], k), sun: mix(a[3], b[3], k), si: a[4] + (b[4] - a[4]) * k, hi: a[5] + (b[5] - a[5]) * k };
}

export function createLook(r: THREE.WebGLRenderer, scene: THREE.Scene, cam0: THREE.PerspectiveCamera, o: LookOpts): Look {
  let cam = cam0;
  const indoor = o.weather === 'indoor';
  const k = at(o.hour);
  if (o.sky) {
    k.top = C(o.sky[0]);
    k.hor = C(o.sky[1]);
  }
  const night = !indoor && (o.hour < 5.6 || o.hour > 19.2 || o.weather === 'space');
  const grey = o.weather === 'overcast' ? 0.75 : o.weather === 'rain' ? 0.85 : o.weather === 'fog' ? 0.8 : o.weather === 'snow' ? 0.6 : o.weather === 'ash' ? 0.7 : o.weather === 'cloudy' ? 0.3 : 0;
  if (grey) {
    const g = o.weather === 'ash' ? C('#5a3a34') : C(night ? '#1c2136' : '#a9b8c6');
    k.top.lerp(g, grey * 0.8);
    k.hor.lerp(o.weather === 'ash' ? C('#c8643a') : g.clone().lerp(C('#ffffff'), 0.25), grey);
    k.si *= 1 - grey * 0.55;
    k.hi *= 1 + grey * 0.12;
    k.sun.lerp(C('#dfe8f0'), grey * 0.7);
  }
  // sol: sempre pelo lado e um pouco à frente (sombra comprida no fim do dia)
  const el = indoor ? 1.15 : night ? 0.9 : Math.max(0.22, Math.sin(((o.hour - 5.8) / 12.6) * Math.PI) * 1.15);
  const az = indoor ? 0.5 : -1.1 + ((o.hour - 6) / 12) * 2.1;
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -0.35 + Math.cos(az) * Math.cos(el) * 0.75).normalize();

  const hemi = new THREE.HemisphereLight(indoor ? C('#ffffff') : k.top.clone().lerp(C('#ffffff'), 0.55), C(o.ground).lerp(C('#ffffff'), 0.2), indoor ? 1.7 : k.hi * 1.15);
  const sun = new THREE.DirectionalLight(indoor ? C('#fff4e2') : k.sun, indoor ? 1.9 : k.si);
  sun.position.copy(dir).multiplyScalar(34);
  scene.add(hemi, sun, sun.target);
  const shadows = r.shadowMap.enabled;
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const s = sun.shadow.camera;
    s.left = -12;
    s.right = 12;
    s.top = 14;
    s.bottom = -14;
    s.near = 4;
    s.far = 70;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
  }
  const fogC = indoor ? C(o.indoor ?? '#39406a') : k.hor.clone().lerp(k.top, 0.18);
  scene.fog = new THREE.Fog(fogC, o.weather === 'fog' ? 14 : o.weather === 'sea' ? 12 : 38, o.weather === 'fog' ? 62 : o.weather === 'sea' ? 78 : indoor ? 120 : o.weather === 'rain' || o.weather === 'snow' ? 95 : 190);
  scene.background = fogC.clone();

  // domo do céu: gradiente + sol/lua + nuvens suaves + estrelas (1 desenho, sem textura)
  let dome: THREE.Mesh | null = null;
  let mat: THREE.ShaderMaterial | null = null;
  if (!indoor) {
    mat = new THREE.ShaderMaterial({
      uniforms: {
        top: { value: k.top },
        hor: { value: k.hor },
        sc: { value: k.sun },
        sd: { value: dir },
        t: { value: 0 },
        cov: { value: o.weather === 'space' || o.weather === 'sea' ? 0 : o.weather === 'clear' ? 0.22 : o.weather === 'fair' ? 0.45 : o.weather === 'cloudy' ? 0.62 : 0.85 },
        star: { value: night ? 1 : 0 },
        sea: { value: o.weather === 'sea' ? 1 : 0 },
      },
      vertexShader: 'varying vec3 d; void main(){ d=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 top,hor,sc,sd; uniform float t,cov,star,sea;
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec3 v=normalize(d); float y=max(v.y,0.0); vec3 c=mix(hor,top,pow(y,0.55));
          float s=max(dot(v,sd),0.0);
          c+=sc*(pow(s,8.0)*0.16+pow(s,64.0)*0.3)*(1.0-star*0.6);
          c=mix(c,mix(sc,vec3(1.0),0.6),smoothstep(0.9975,0.9988,s)*(1.0-sea));
          if(star>0.5){ vec2 q=v.xz/(v.y+0.35)*46.0; float r=h(floor(q)); vec2 f=fract(q)-0.5; c+=step(0.965,r)*smoothstep(0.16,0.0,length(f))*(0.5+0.5*sin(t*2.0+r*90.0))*smoothstep(0.02,0.25,v.y); }
          if(cov>0.0&&v.y>0.015){ vec2 q=v.xz/(v.y+0.12)*1.5+vec2(t*0.006,0.0);
            float f=n(q)*0.5+n(q*2.1+3.1)*0.27+n(q*4.3+7.7)*0.15+n(q*9.1)*0.08; float m=smoothstep(1.0-cov,1.28-cov,f+0.12);
            float g=n(q*2.1+vec2(sd.x,sd.z)*0.35+3.1);
            vec3 cl=mix(mix(hor,vec3(1.0),0.75),mix(top,hor,0.8)*0.96,clamp(g*0.6,0.0,1.0)); cl=mix(cl,top*1.6+0.03,star*0.8);
            c=mix(c,cl+sc*pow(s,6.0)*0.12,m*smoothstep(0.015,0.16,v.y)*0.92); }
          if(sea>0.5){ float w=n(v.xz/(v.y+0.3)*5.0+t*0.35)*n(v.xz/(v.y+0.3)*7.0-t*0.28); c+=vec3(0.25,0.5,0.55)*smoothstep(0.18,0.6,w)*smoothstep(0.1,0.7,v.y); }
          gl_FragColor=vec4(c,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    dome = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 14), mat);
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    scene.add(dome);
  }
  // papel: branco de dia, puxado para a cor da luz no fim da tarde e à noite
  const paper = indoor ? C('#ffffff') : C('#ffffff').lerp(k.sun, night ? 0.5 : 0.28).multiplyScalar(night ? 0.92 : grey > 0.5 ? 0.92 : 1);
  return {
    sun,
    hemi,
    paper,
    night,
    update(dt) {
      if (mat && dome) {
        mat.uniforms.t.value += dt;
        dome.position.copy(cam.position);
      }
    },
    render() {
      r.render(scene, cam);
    },
    setCamera(c) {
      cam = c;
    },
    dispose() {
      scene.remove(hemi, sun, sun.target);
      sun.shadow.map?.dispose();
      if (dome) {
        dome.geometry.dispose();
        mat!.dispose();
        scene.remove(dome);
      }
    },
  };
}

/* ------------------------------ materiais ------------------------------ */
/** peças do cenário com cor por vértice */
export function solid(tier: Tier, rough = 0.85): THREE.Material {
  return tier >= 2 ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 }) : new THREE.MeshLambertMaterial({ vertexColors: true });
}
/** luzes, janelas acesas, telões: sem sombra nem luz */
export function glow(): THREE.Material {
  return new THREE.MeshBasicMaterial({ vertexColors: true });
}
export function textured(tier: Tier, map: THREE.Texture, normal: THREE.Texture | null, color: string, rough: number, nScale = 0.6): THREE.Material {
  return tier >= 2
    ? new THREE.MeshStandardMaterial({ map, normalMap: normal, normalScale: new THREE.Vector2(nScale, nScale), color, roughness: rough, metalness: 0 })
    : new THREE.MeshLambertMaterial({ map, color });
}
