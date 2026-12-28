/* ============================================================
 *  VISIBILIDADE — cartaz de vários ângulos ("impostor octaédrico").
 *  Ao carregar, o próprio modelo é fotografado de N×N direções da metade de
 *  cima do céu: uma foto de COR (sem luz) e uma de NORMAL. Ao longe, um quadrado
 *  mostra a mistura das 3 fotos mais próximas do ângulo de quem olha e recebe
 *  a luz, a sombra e a neblina do jogo. Serve para árvore, casa, veículo,
 *  boneco parado: qualquer Object3D com materiais do three.
 *
 *  Todos os modelos moram num atlas só → todos os cartazes do mapa saem em
 *  UMA chamada de desenho, 2 triângulos cada.
 * ============================================================ */
import * as THREE from 'three';
import { FADE_F, FADE_PARS_F, FADE_PARS_V, FADE_V } from './fade';

export interface ImpostorQ {
  /** fotos por lado da grade (par) */
  n: number;
  /** px de cada foto */
  px: number;
  /** quantos modelos cabem (define o atlas) */
  cap: number;
}

/** direção da foto (i,j) numa grade n×n (metade de cima do octaedro) */
function dirOf(i: number, j: number, n: number, out: THREE.Vector3): THREE.Vector3 {
  const ex = (i / (n - 1)) * 2 - 1;
  const ey = (j / (n - 1)) * 2 - 1;
  const x = (ex + ey) * 0.5;
  const z = (ex - ey) * 0.5;
  return out.set(x, 1 - Math.abs(x) - Math.abs(z), z).normalize();
}

/** copia do material que escreve cor crua (0) ou normal do objeto (1) no lugar da luz */
function captureMaterial(src: THREE.Material, mode: 0 | 1): THREE.Material {
  const m = src.clone();
  const own = src.onBeforeCompile;
  const key = src.customProgramCacheKey.bind(src);
  const lit = !(src as THREE.MeshBasicMaterial).isMeshBasicMaterial;
  m.onBeforeCompile = (sh, r) => {
    own.call(src, sh, r);
    const out = mode === 0 ? 'gl_FragColor = vec4( sqrt( clamp( diffuseColor.rgb, 0.0, 1.0 ) ), 1.0 );' : lit ? 'gl_FragColor = vec4( normalize( normal * mat3( viewMatrix ) ) * 0.5 + 0.5, 1.0 );' : 'gl_FragColor = vec4( 0.5, 1.0, 0.5, 1.0 );';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <opaque_fragment>', out)
      .replace('#include <tonemapping_fragment>', '')
      .replace('#include <colorspace_fragment>', '')
      .replace('#include <fog_fragment>', '')
      .replace('#include <premultiplied_alpha_fragment>', '')
      .replace('#include <dithering_fragment>', '');
  };
  m.customProgramCacheKey = () => key() + '|cap' + mode;
  (m as THREE.MeshBasicMaterial).fog = false;
  m.transparent = false;
  m.blending = THREE.NoBlending;
  return m;
}

export interface ImpostorSlot {
  id: number;
  /** centro e raio da esfera fotografada (espaço do modelo) */
  c: THREE.Vector3;
  r: number;
  ready: boolean;
}

export class ImpostorAtlas {
  readonly color: THREE.WebGLRenderTarget;
  readonly normal: THREE.WebGLRenderTarget;
  readonly grid: number;
  readonly slots: ImpostorSlot[] = [];
  readonly mat: THREE.MeshLambertMaterial;
  private queue: { slot: ImpostorSlot; make: () => THREE.Object3D }[] = [];
  /** ms gastos nas fotos (estatística) */
  ms = 0;

  constructor(readonly q: ImpostorQ) {
    this.grid = Math.max(1, Math.ceil(Math.sqrt(q.cap)));
    const side = this.grid * q.n * q.px;
    const mk = (k: number) => {
      const t = new THREE.WebGLRenderTarget(side * k, side * k, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, type: THREE.UnsignedByteType });
      t.texture.anisotropy = 1;
      return t;
    };
    this.color = mk(1);
    // relevo é macio: metade do tamanho basta (¼ da memória)
    this.normal = mk(0.5);
    this.mat = this.material();
  }

  /**
   * Reserva um lugar. `c`/`r` = esfera que envolve o modelo; `make` devolve o objeto a fotografar
   * (chamado na hora da foto). A foto sai em shoot(); até lá slot.ready = false e quem usa mostra a malha simples.
   */
  add(c: THREE.Vector3, r: number, make: () => THREE.Object3D): ImpostorSlot | null {
    if (this.slots.length >= this.grid * this.grid) return null;
    const s: ImpostorSlot = { id: this.slots.length, c: c.clone(), r: r * 1.04, ready: false };
    this.slots.push(s);
    this.queue.push({ slot: s, make });
    return s;
  }
  get pending(): number {
    return this.queue.length;
  }

  /** fotografa até `max` modelos da fila. Chamar no carregamento (ou 1 por quadro). */
  shoot(r: THREE.WebGLRenderer, max = 1e9): void {
    if (!this.queue.length) return;
    const t0 = performance.now();
    const { n, px } = this.q;
    const SS = 2;
    const side = n * px * SS;
    const tmp = new THREE.WebGLRenderTarget(side, side, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
    const sc = new THREE.Scene();
    const d = new THREE.Vector3();
    // cópia reduzida (2×2 → 1) com cor já multiplicada pela cobertura: borda limpa
    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ uniforms: { t: { value: tmp.texture } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = texture2D(t, v); }', depthTest: false, depthWrite: false, blending: THREE.NoBlending }),
    );
    quad.frustumCulled = false;
    const qs = new THREE.Scene();
    qs.add(quad);
    const old = { rt: r.getRenderTarget(), auto: r.autoClear, sh: r.shadowMap.enabled, a: r.getClearAlpha(), c: r.getClearColor(new THREE.Color()) , info: r.info.autoReset, xr: r.xr.enabled };
    r.autoClear = false;
    r.shadowMap.enabled = false;
    r.xr.enabled = false;
    r.setClearColor(0x000000, 0);
    const flat: THREE.Material[] = [];
    const dead: THREE.Object3D[] = [];
    while (this.queue.length && max-- > 0) {
      const { slot, make } = this.queue.shift()!;
      const obj = make();
      const holder = new THREE.Group();
      holder.add(obj);
      sc.add(holder);
      sc.updateMatrixWorld(true);
      const meshes: { m: THREE.Mesh; mats: THREE.Material | THREE.Material[]; cap: [THREE.Material | THREE.Material[], THREE.Material | THREE.Material[]] }[] = [];
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.material) return;
        const conv = (mode: 0 | 1) => {
          const f = (x: THREE.Material) => {
            const c = captureMaterial(x, mode);
            flat.push(c);
            return c;
          };
          return Array.isArray(m.material) ? m.material.map(f) : f(m.material);
        };
        m.frustumCulled = false;
        meshes.push({ m, mats: m.material, cap: [conv(0), conv(1)] });
      });
      cam.left = cam.bottom = -slot.r;
      cam.right = cam.top = slot.r;
      cam.near = 0.01;
      cam.far = slot.r * 4;
      cam.updateProjectionMatrix();
      const gx = slot.id % this.grid;
      const gy = Math.floor(slot.id / this.grid);
      for (const mode of [0, 1] as const) {
        for (const e of meshes) e.m.material = e.cap[mode];
        r.setRenderTarget(tmp);
        tmp.scissorTest = false;
        tmp.viewport.set(0, 0, side, side);
        r.setRenderTarget(tmp);
        r.clear(true, true, false);
        for (let j = 0; j < n; j++)
          for (let i = 0; i < n; i++) {
            dirOf(i, j, n, d);
            cam.position.copy(slot.c).addScaledVector(d, slot.r * 2);
            cam.up.set(0, 1, 0);
            cam.lookAt(slot.c);
            cam.updateMatrixWorld(true);
            tmp.viewport.set(i * px * SS, j * px * SS, px * SS, px * SS);
            r.setRenderTarget(tmp);
            r.render(sc, cam);
          }
        const dst = mode ? this.normal : this.color;
        const w = n * px * (mode ? 0.5 : 1);
        dst.viewport.set(gx * w, gy * w, w, w);
        r.setRenderTarget(dst);
        r.render(qs, cam);
      }
      for (const e of meshes) e.m.material = e.mats;
      sc.remove(holder);
      dead.push(obj);
      slot.ready = true;
    }
    // os mipmaps saem do último render de cada alvo (three gera ao soltar o alvo)
    r.setRenderTarget(old.rt);
    r.autoClear = old.auto;
    r.shadowMap.enabled = old.sh;
    r.xr.enabled = old.xr;
    r.setClearColor(old.c, old.a);
    r.info.autoReset = old.info;
    for (const m of flat) m.dispose();
    tmp.dispose();
    quad.geometry.dispose();
    (quad.material as THREE.Material).dispose();
    this.ms += performance.now() - t0;
  }

  /** o contexto de vídeo voltou do zero: refaz as fotos (o dono chama com os mesmos make) */
  requeue(makes: (() => THREE.Object3D)[]): void {
    this.queue = this.slots.map((slot, i) => ((slot.ready = false), { slot, make: makes[i] }));
  }

  private material(): THREE.MeshLambertMaterial {
    const { n, px } = this.q;
    const U = { uImpC: { value: this.color.texture }, uImpN: { value: this.normal.texture } };
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    const grid = this.grid;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
${FADE_PARS_V}
attribute vec4 iPos;   // x, y, z do pé; escala
attribute vec4 iBall;  // centro y, raio, giro, lugar no atlas
attribute vec3 iCol;
varying vec2 vF0; varying vec2 vF1; varying vec2 vF2;
varying vec2 vQ0; varying vec2 vQ1; varying vec2 vQ2;
varying vec3 vFW;
varying vec3 vICol;
varying vec2 vRot;
varying float vSlot;
vec3 impN;
vec3 impDir(vec2 g) {
  vec2 e = g / ${(n - 1).toFixed(1)} * 2.0 - 1.0;
  vec2 t = vec2(e.x + e.y, e.x - e.y) * 0.5;
  return normalize(vec3(t.x, 1.0 - abs(t.x) - abs(t.y), t.y));
}
vec2 impUv(vec3 p, vec3 d) {
  vec3 rg = normalize(cross(vec3(0.0, 1.0, 0.0), d));
  vec3 up = cross(d, rg);
  return vec2(dot(p, rg), dot(p, up)) * 0.5 + 0.5;
}`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 impT;
{
  float cr = cos(iBall.z); float sr = sin(iBall.z);
  vec3 cen = iPos.xyz + vec3(0.0, iBall.x * iPos.w, 0.0);
  vec3 wv = isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : cameraPosition - (modelMatrix * vec4(cen, 1.0)).xyz;
  // para o espaço do modelo (desfaz o giro em Y); por baixo, usa a foto do horizonte
  vec3 dl = vec3(wv.x * cr - wv.z * sr, max(wv.y, 0.0), wv.x * sr + wv.z * cr);
  dl = normalize(dl);
  // quadrado de frente para quem olha
  vec3 rg = normalize(cross(vec3(0.0, 1.0, 0.0), dl) + vec3(1e-5, 0.0, 0.0));
  vec3 up = cross(dl, rg);
  vec3 pl = rg * position.x + up * position.y;
  vec3 o = dl / (abs(dl.x) + abs(dl.y) + abs(dl.z));
  vec2 g = (vec2(o.x + o.z, o.x - o.z) * 0.5 + 0.5) * ${(n - 1).toFixed(1)};
  vec2 g0 = min(floor(g), vec2(${(n - 2).toFixed(1)}));
  vec2 f = g - g0;
  vec2 g1 = g0 + (f.x > f.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  vec2 g2 = g0 + 1.0;
  vFW = f.x > f.y ? vec3(1.0 - f.x, f.x - f.y, f.y) : vec3(1.0 - f.y, f.y - f.x, f.x);
  vF0 = g0; vF1 = g1; vF2 = g2;
  vQ0 = impUv(pl, impDir(g0)); vQ1 = impUv(pl, impDir(g1)); vQ2 = impUv(pl, impDir(g2));
  vec3 pw = vec3(pl.x * cr + pl.z * sr, pl.y, -pl.x * sr + pl.z * cr);
  impT = cen + pw * iBall.y * iPos.w;
  impN = vec3(dl.x * cr + dl.z * sr, dl.y, -dl.x * sr + dl.z * cr);
  vRot = vec2(cr, sr);
  vICol = iCol;
  vSlot = iBall.w;
}
vec3 objectNormal = impN;`,
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = impT;\n' + FADE_V);
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
${FADE_PARS_F}
uniform sampler2D uImpC; uniform sampler2D uImpN;
varying vec2 vF0; varying vec2 vF1; varying vec2 vF2;
varying vec2 vQ0; varying vec2 vQ1; varying vec2 vQ2;
varying vec3 vFW; varying vec3 vICol; varying vec2 vRot; varying float vSlot;
vec4 impC; vec4 impNn;
void impTap(vec2 f, vec2 q, float w, float lod) {
  if (w < 0.02 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return;
  vec2 base = vec2(mod(vSlot + 0.5, ${grid.toFixed(1)}) - 0.5, floor((vSlot + 0.5) / ${grid.toFixed(1)}));
  // meio texel de folga em cada nível: a foto vizinha nunca vaza
  float pad = exp2(max(lod, 1.0)) * 0.5 / ${px.toFixed(1)};
  vec2 uv = (base + (floor(f + 0.5) + clamp(q, pad, 1.0 - pad)) / ${n.toFixed(1)}) / ${grid.toFixed(1)};
  impC += textureLod(uImpC, uv, lod) * w;
  impNn += textureLod(uImpN, uv, max(lod - 1.0, 0.0)) * w;
}`,
        )
        .replace(
          '#include <map_fragment>',
          `${FADE_F}
{
  impC = vec4(0.0); impNn = vec4(0.0);
  vec2 dx = dFdx(vQ0) * ${px.toFixed(1)}; vec2 dy = dFdy(vQ0) * ${px.toFixed(1)};
  float lod = clamp(0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-4)), 0.0, 4.0);
  impTap(vF0, vQ0, vFW.x, lod); impTap(vF1, vQ1, vFW.y, lod); impTap(vF2, vQ2, vFW.z, lod);
  // cobertura: folhagem rala ao longe não some
  if (impC.a * (1.0 + lod * 0.22) < 0.42) discard;
  vec3 ic = impC.rgb / impC.a;
  diffuseColor.rgb *= ic * ic * vICol;
}`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `vec3 mn = impNn.xyz / max(impNn.a, 1e-3) * 2.0 - 1.0;
mn = vec3(mn.x * vRot.x + mn.z * vRot.y, mn.y, -mn.x * vRot.y + mn.z * vRot.x);
vec3 normal = normalize((viewMatrix * vec4(mn, 0.0)).xyz);
vec3 nonPerturbedNormal = normal;`,
        )
        .replace(
          '#include <lights_lambert_pars_fragment>',
          THREE.ShaderChunk.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.3 ) / 1.3 );'),
        );
    };
    m.customProgramCacheKey = () => `imp1_${n}_${px}_${grid}`;
    return m;
  }

  dispose(): void {
    this.color.dispose();
    this.normal.dispose();
    this.mat.dispose();
  }
}

/** malha única com todos os cartazes do mapa */
export class ImpostorMesh {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private pos!: THREE.InstancedBufferAttribute;
  private ball!: THREE.InstancedBufferAttribute;
  private col!: THREE.InstancedBufferAttribute;
  private fade!: THREE.InstancedBufferAttribute;
  n = 0;
  private cap = 0;
  constructor(
    readonly atlas: ImpostorAtlas,
    parent: THREE.Object3D,
    cap = 256,
  ) {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.grow(cap);
    this.mesh = new THREE.Mesh(this.geo, atlas.mat);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'cartazes';
    this.mesh.visible = false;
    parent.add(this.mesh);
  }
  private grow(cap: number): void {
    const mk = (o: THREE.InstancedBufferAttribute | undefined, k: number, name: string, norm = false) => {
      const a = norm ? new Uint8Array(cap * k) : new Float32Array(cap * k);
      if (o) a.set(o.array as never);
      const b = new THREE.InstancedBufferAttribute(a, k, norm);
      b.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, b);
      return b;
    };
    if (this.cap) this.geo.dispose();
    this.pos = mk(this.pos, 4, 'iPos');
    this.ball = mk(this.ball, 4, 'iBall');
    this.col = mk(this.col, 3, 'iCol');
    this.fade = mk(this.fade, 1, 'aFade');
    this.cap = cap;
  }
  begin(): void {
    this.n = 0;
  }
  push(s: ImpostorSlot, x: number, y: number, z: number, scale: number, rot: number, r: number, g: number, b: number, fade: number): void {
    if (this.n >= this.cap) this.grow(Math.ceil(this.cap * 1.7));
    const i = this.n++;
    const p = this.pos.array as Float32Array;
    p[i * 4] = x;
    p[i * 4 + 1] = y;
    p[i * 4 + 2] = z;
    p[i * 4 + 3] = scale;
    const q = this.ball.array as Float32Array;
    q[i * 4] = s.c.y;
    q[i * 4 + 1] = s.r;
    q[i * 4 + 2] = rot;
    q[i * 4 + 3] = s.id;
    const c = this.col.array as Float32Array;
    c[i * 3] = r;
    c[i * 3 + 1] = g;
    c[i * 3 + 2] = b;
    (this.fade.array as Float32Array)[i] = fade;
  }
  end(): void {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (const a of [this.pos, this.ball, this.col, this.fade]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
  dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.geo.dispose();
  }
}
