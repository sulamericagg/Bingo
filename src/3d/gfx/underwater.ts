/**
 * Visão de dentro d'água: volume turvo em volta da câmera (cascas concêntricas que escurecem com a
 * distância), raios de luz vindos de cima, bolhas subindo e sujeira correndo com a correnteza.
 *
 * Não depende de pós-processamento nem da névoa da cena: vale em todos os níveis e para qualquer material
 * (o que está longe some na turbidez, o que está perto continua visível). Custo: 2 desenhos no Mínimo,
 * 3 nos outros, sem textura.
 *
 *   const uw = new Underwater(scene, q);
 *   uw.setLook('#1b2417', '#6f7a4c');                 // cor do fundo e cor da luz que entra
 *   uw.update(dt, camera, profundidadeDaCamera, { flowX, flowZ });   // profundidade > 0 = dentro d'água
 */
import * as THREE from 'three';
import type { GfxQ } from './quality';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uDeep; uniform vec3 uLight;
uniform float uK; uniform float uAlpha; uniform float uTime; uniform float uLayer; uniform float uRush; uniform float uDepth;
uniform vec2 uFlow;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 d = normalize(vDir);
  float up = d.y * 0.5 + 0.5;
  // quanto mais fundo, menos luz chega
  float lit = exp(-max(uDepth, 0.0) * 0.22);
  vec3 col = mix(uDeep, uLight * (0.35 + 0.65 * lit), pow(up, 2.4));
  float a = atan(d.z, d.x);
  float eq = 1.0 - abs(d.y);
  // raios de luz que entram pela superfície e balançam
  float rays = sin(a * 7.0 + uTime * 0.45 + sin(a * 3.0 - uTime * 0.27) * 2.0) * 0.5 + 0.5;
  col += uLight * rays * rays * smoothstep(0.05, 0.85, d.y) * 0.4 * lit;
  // sujeira em suspensão correndo com a correnteza (cada casca tem a sua: dá paralaxe)
  float fa = atan(uFlow.y, uFlow.x);
  float side = sin(a - fa);
  vec2 g = vec2(a * (6.0 + uLayer * 4.0) + side * uTime * (0.5 + 0.25 * uLayer) * length(uFlow), d.y * (7.0 + uLayer * 5.0) + uTime * 0.05);
  vec2 c = floor(g); vec2 f = fract(g) - 0.5;
  float hh = h21(c + uLayer * 17.0);
  vec2 o = (vec2(h21(c + 3.1), h21(c + 7.7)) - 0.5) * 0.6;
  float r = 0.03 + 0.11 * h21(c + 11.3);
  // lasca escura esticada no sentido do fluxo, ou cisco claro
  float sp = 1.0 - smoothstep(r * 0.5, r, length((f - o) * vec2(0.45, 1.0)));
  col = mix(col, uDeep * 0.35, sp * step(0.55, hh) * 0.75 * eq);
  col += uLight * sp * step(hh, 0.3) * 0.3 * eq;
  // bolhas subindo (muitas logo depois do mergulho)
  vec2 gb = vec2(a * (9.0 + uLayer * 5.0), d.y * 6.0 - uTime * (1.1 + 0.4 * uLayer));
  vec2 cb = floor(gb); vec2 fb = fract(gb) - 0.5;
  float hb = h21(cb + 31.0 + uLayer * 5.0);
  vec2 ob = vec2(sin(uTime * 2.3 + hb * 40.0) * 0.12 + (hb - 0.5) * 0.5, (h21(cb + 2.2) - 0.5) * 0.5);
  float rb = 0.05 + 0.1 * h21(cb + 9.0);
  float db = length(fb - ob);
  float bub = (smoothstep(rb, rb * 0.75, db) - smoothstep(rb * 0.72, rb * 0.4, db) * 0.7) * step(1.0 - (0.14 + 0.6 * uRush), hb);
  col += (uLight * 0.9 + 0.25) * bub * eq * (0.5 + 0.5 * lit);
  gl_FragColor = vec4(col, uAlpha * uK);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Underwater {
  readonly group = new THREE.Group();
  /** 0 fora d'água … 1 dentro (suavizado) */
  k = 0;
  private shells: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>[] = [];
  private deep = new THREE.Color('#12261f');
  private light = new THREE.Color('#5f8f7a');
  private rush = 0;
  private time = 0;
  private flow = new THREE.Vector2(1, 0);
  private was = false;

  constructor(scene: THREE.Object3D, q: GfxQ) {
    // [raio, opacidade]: a última casca fecha a vista (o céu e o que está longe somem na turbidez)
    const L: [number, number][] = q.tier <= 0 ? [[2.6, 0.55], [6.5, 1]] : [[1.9, 0.34], [4.2, 0.55], [8, 1]];
    const geo = new THREE.SphereGeometry(1, q.tier <= 0 ? 20 : 32, q.tier <= 0 ? 12 : 20);
    L.forEach(([r, a], i) => {
      const m = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          uDeep: { value: this.deep },
          uLight: { value: this.light },
          uK: { value: 0 },
          uAlpha: { value: a },
          uTime: { value: 0 },
          uLayer: { value: i },
          uRush: { value: 0 },
          uDepth: { value: 0 },
          uFlow: { value: this.flow },
        },
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        fog: false,
      });
      const s = new THREE.Mesh(geo, m);
      s.scale.setScalar(r);
      s.frustumCulled = false;
      // de longe para perto, depois da água e das partículas
      s.renderOrder = 60 + (L.length - i);
      this.group.add(s);
      this.shells.push(s);
    });
    this.group.visible = false;
    scene.add(this.group);
  }

  /** cor do fundo (longe/embaixo) e da luz que entra por cima */
  setLook(deep: THREE.ColorRepresentation, light: THREE.ColorRepresentation): void {
    this.deep.set(deep);
    this.light.set(light);
  }

  /**
   * `depth` = quanto a câmera está abaixo da superfície (m); ≤ 0 = fora d'água.
   * `flowX/flowZ` = correnteza (m/s) para a sujeira correr.
   */
  update(dt: number, camera: THREE.Camera, depth: number, o: { flowX?: number; flowZ?: number } = {}): void {
    const inside = depth > 0;
    if (inside && !this.was) this.rush = 1;
    this.was = inside;
    // entra rápido (a água fecha de uma vez), sai um pouco mais devagar (escorre)
    this.k += ((inside ? 1 : 0) - this.k) * Math.min(1, dt * (inside ? 14 : 7));
    if (this.k < 0.01) {
      this.k = 0;
      this.group.visible = false;
      return;
    }
    this.time += dt;
    this.rush = Math.max(0, this.rush - dt * 0.45);
    this.flow.set(o.flowX ?? 0, o.flowZ ?? 0);
    if (this.flow.lengthSq() < 0.01) this.flow.set(0.3, 0);
    this.group.visible = true;
    this.group.position.copy(camera.position);
    for (const s of this.shells) {
      const u = s.material.uniforms;
      u.uK.value = this.k;
      u.uTime.value = this.time;
      u.uRush.value = this.rush;
      u.uDepth.value = depth;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    this.shells[0]?.geometry.dispose();
    for (const s of this.shells) s.material.dispose();
    this.shells.length = 0;
  }
}
