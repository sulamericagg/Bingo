/* POUSO FORÇADO — ponto único de céu, luz ambiente e reflexos do mundo lá fora.
 * Quando o módulo gráfico comum (src/3d/gfx) entrar, é aqui que ele se liga. */
import * as THREE from 'three';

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
