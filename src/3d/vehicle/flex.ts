/* ============================================================
 *  O QUE SE DEFORMA — pneu que amassa no chão e estufa do lado; eixo, bolsa, amortecedor e cardã que esticam entre a roda e o quadro.
 *  Tudo no sombreador, com a malha que já existe: por roda vão 4 números numa memória só, enviada uma vez por quadro.
 *    const t = new Tyres(rodas);  t.set(i, nx, nz, d, s);  t.send();
 *    const e = new AxleFlex(grupoDosEixos, [4.3, 0.65, -0.65]);  e.set(i, altura, inclinacao);  e.body(y, nariz, inclina);
 * ============================================================ */
import * as THREE from 'three';

type Patch = (sh: { vertexShader: string; uniforms: Record<string, unknown> }) => void;
/** cópia do material que faz tudo o que ele faz e mais a deformação; morre junto com ele */
function variant(m: THREE.Material, key: string, patch: Patch): THREE.Material {
  const c = m.clone();
  c.onBeforeCompile = (sh, r) => {
    m.onBeforeCompile(sh, r);
    patch(sh as never);
  };
  const base = m.customProgramCacheKey.bind(m);
  c.customProgramCacheKey = () => base() + key;
  m.addEventListener('dispose', () => c.dispose());
  return c;
}
/* aSq: normal do chão (x, z), distância do cubo ao chão, quanto o pneu amassou */
const TYRE = /* glsl */ `
{
  mat3 fM = mat3(modelMatrix);
  vec3 fN = vec3(aSq.x, sqrt(max(0.0, 1.0 - aSq.x * aSq.x - aSq.y * aSq.y)), aSq.y);
  float fR = length(transformed.yz);
  float fB = smoothstep(aSq.z * 0.62, aSq.z * 0.8, fR);
  if (aSq.w > 0.0 && fB > 0.0) {
    vec3 fP = fM * transformed;
    float fH = dot(fP, fN) + aSq.z;
    // a barriga do pneu, logo acima do chão, estufa para os lados
    float fL = clamp(1.0 - max(fH, 0.0) / (aSq.z * 0.46), 0.0, 1.0);
    vec3 fO = fM * vec3(normal.x, 0.0, 0.0);
    fP += fO * (aSq.w * 0.95 * fL * fL * (3.0 - 2.0 * fL) * fB);
    // a banda deita no chão e não passa dele
    fP += fN * max(0.0, 0.004 - fH);
    transformed = fP * fM;
  }
}
`;
const tyred = new WeakMap<THREE.Material, THREE.Material>();
function tyreMat(m: THREE.Material): THREE.Material {
  let c = tyred.get(m);
  if (!c) {
    c = variant(m, '-pneu', (sh) => {
      sh.vertexShader = 'attribute vec4 aSq;\n' + sh.vertexShader.replace('#include <project_vertex>', TYRE + '#include <project_vertex>');
    });
    tyred.set(m, c);
  }
  return c;
}
export class Tyres {
  private a: Float32Array;
  private buf: THREE.InstancedInterleavedBuffer;
  private seen: (THREE.Object3D | undefined)[] = [];
  constructor(private wheels: THREE.Object3D[]) {
    const n = Math.max(1, wheels.length);
    this.a = new Float32Array(n * 4);
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, n * 4, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
  }
  /** pneu trocado, estourado ou montado de novo: veste a malha nova */
  private dress(i: number): void {
    const w = this.wheels[i];
    this.seen[i] = w.children[0];
    const at = new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4);
    w.traverse((o) => {
      const l = o as THREE.LOD;
      if (!l.isLOD) return;
      // de longe ninguém vê o pneu amassar
      l.levels.slice(0, -1).forEach(({ object }) =>
        object.traverse((q) => {
          const m = q as THREE.Mesh;
          const g = m.geometry;
          if (!m.isMesh || !g.getAttribute('position') || !g.getAttribute('normal')) return;
          if (!g.boundingSphere) g.computeBoundingSphere();
          const v = new THREE.InstancedBufferGeometry();
          v.index = g.index;
          for (const k of Object.keys(g.attributes)) if (k !== 'aSq') v.setAttribute(k, g.attributes[k]);
          v.setAttribute('aSq', at);
          for (const p of g.groups) v.addGroup(p.start, p.count, p.materialIndex);
          v.instanceCount = 1;
          v.boundingSphere = g.boundingSphere;
          m.geometry = v;
          m.material = tyreMat(m.material as THREE.Material);
        }),
      );
    });
  }
  set(i: number, nx: number, nz: number, d: number, s: number): void {
    if (this.wheels[i].children[0] !== this.seen[i]) this.dress(i);
    const { a } = this;
    a[i * 4] = nx;
    a[i * 4 + 1] = nz;
    a[i * 4 + 2] = d;
    a[i * 4 + 3] = s;
  }
  send(): void {
    this.buf.needsUpdate = true;
  }
}

const AXLE = /* glsl */ `
{
  int fI = int(aFx.x + 0.5);
  vec4 fA = uAx[fI];
  float fUp = fA.x + fA.y * transformed.x;
  float fBo = uBo.x - transformed.z * uBo.y + uBo.z * transformed.x;
  transformed.y += mix(fUp, fBo, aFx.y);
}
`;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** eixos numa malha só: cada ponto sabe de que eixo é e quanto dele anda com o quadro (0 = todo com a roda, 1 = todo com o quadro) */
export class AxleFlex {
  private u: { uAx: { value: THREE.Vector4[] }; uBo: { value: THREE.Vector4 } };
  private seen: THREE.Object3D | undefined;
  constructor(
    private root: THREE.Object3D,
    private z: number[],
    private r: number,
  ) {
    this.u = { uAx: { value: z.map(() => new THREE.Vector4()) }, uBo: { value: new THREE.Vector4() } };
  }
  private dress(): void {
    const { root, z, r } = this;
    this.seen = root.children[0];
    const mats = new Map<THREE.Material, THREE.Material>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      const P = m.isMesh ? m.geometry.getAttribute('position') : null;
      if (!P) return;
      const near = (q: number) => {
        let b = 0;
        for (let i = 1; i < z.length; i++) if (Math.abs(z[i] - q) < Math.abs(z[b] - q)) b = i;
        return b;
      };
      // topo da bolsa em cada eixo: ali já é o quadro
      const top = z.map(() => r + 0.2);
      for (let i = 0; i < P.count; i++) {
        const k = near(P.getZ(i));
        if (Math.abs(P.getZ(i) - z[k]) < 0.6 && Math.abs(P.getX(i)) > 0.25) top[k] = Math.max(top[k], P.getY(i));
      }
      const F = new Float32Array(P.count * 2);
      for (let i = 0; i < P.count; i++) {
        const q = P.getZ(i);
        const k = near(q);
        const y = P.getY(i);
        const mid = Math.abs(P.getX(i)) < 0.2;
        F[i * 2] = k;
        // do meio saem o diferencial (roda) e o cardã, que sobe devagar até o câmbio
        F[i * 2 + 1] = mid ? smooth(0.5, 1.9, Math.abs(q - z[k])) : Math.max(0, Math.min(1, (y - r - 0.12) / (top[k] - r - 0.12)));
      }
      m.geometry.setAttribute('aFx', new THREE.BufferAttribute(F, 2));
      const b = m.material as THREE.Material;
      let c = mats.get(b);
      if (!c) {
        c = variant(b, `-eixo${z.length}`, (sh) => {
          Object.assign(sh.uniforms, this.u);
          sh.vertexShader = `attribute vec2 aFx; uniform vec4 uAx[${z.length}]; uniform vec4 uBo;\n` + sh.vertexShader.replace('#include <project_vertex>', AXLE + '#include <project_vertex>');
        });
        mats.set(b, c);
      }
      m.material = c;
    });
  }
  set(i: number, y: number, tilt: number): void {
    this.u.uAx.value[i].set(y, tilt, 0, 0);
  }
  /** quadro: altura em z = 0, nariz (+ = para baixo) e inclinação */
  body(y: number, pitch: number, roll: number): void {
    if (this.root.children[0] !== this.seen) this.dress();
    this.u.uBo.value.set(y, pitch, roll, 0);
  }
}
