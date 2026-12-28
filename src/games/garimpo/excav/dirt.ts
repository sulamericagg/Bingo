/* ============================================================
 *  GARIMPO BRUTO — TERRA SOLTA COM FÍSICA (torrões) + POEIRA.
 *  Tudo o que a caçamba despeja vira TORRÕES que caem, quicam, rolam morro abaixo e, quando
 *  param, viram terreno de verdade (Terrain.deposit) — o monte nasce onde a terra caiu; se
 *  caírem numa caçamba de caminhão / moega / calha, entram nela. O volume e o ouro são
 *  conservados: cada torrão carrega a sua parte.
 *  Por nível de qualidade: menos torrões (cada um leva mais terra) e menos poeira no tablet velho.
 *  2 draw calls (1 InstancedMesh + 1 Points), sem alocação por quadro.
 * ============================================================ */
import * as THREE from 'three';
import type { Terrain } from '../terrain';

export interface DirtHost {
  T: Terrain;
  /** caçamba/moega embaixo do ponto (ou null) */
  receiverAt(x: number, y: number, z: number): { take(vol: number, gold: number): number } | null;
  waterY(x: number, z: number): number;
  splash?(x: number, z: number): void;
  thud?(): void;
}

/** [tablet velho … topo] */
const MAX = [36, 72, 130, 190];
const UNIT = [0.034, 0.022, 0.013, 0.0095];
const DUST = [0, 26, 48, 80];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

export class DirtClods {
  readonly mesh: THREE.InstancedMesh;
  private max: number;
  private unit: number;
  private n = 0;
  private px: Float32Array;
  private py: Float32Array;
  private pz: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private vz: Float32Array;
  private vol: Float32Array;
  private gold: Float32Array;
  private rad: Float32Array;
  private rot: Float32Array;
  /** 0 voando, 1 já quicou, 2 assentando (afunda no monte) */
  private st: Uint8Array;
  private tm: Float32Array;
  private accV = 0;
  private accG = 0;
  private relaxAcc = 0;
  private thudT = 0;
  /** estatística (testes): torrões criados / volume entregue ao terreno e a caçambas */
  stat = { made: 0, toGround: 0, toRecv: 0 };
  readonly dust: Dust;

  constructor(private host: DirtHost, tier: number) {
    this.max = MAX[tier] ?? 130;
    this.unit = UNIT[tier] ?? 0.013;
    const geo = new THREE.DodecahedronGeometry(1, 0);
    // torrão irregular (não uma bolinha): achata e entorta os vértices
    const P = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      const k = 0.82 + (((i * 7919) % 13) / 13) * 0.36;
      P.setXYZ(i, P.getX(i) * k, P.getY(i) * k * 0.8, P.getZ(i) * k);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ flatShading: true }), this.max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = tier >= 3;
    this.mesh = mesh;
    const f = () => new Float32Array(this.max);
    this.px = f();
    this.py = f();
    this.pz = f();
    this.vx = f();
    this.vy = f();
    this.vz = f();
    this.vol = f();
    this.gold = f();
    this.rad = f();
    this.rot = f();
    this.tm = f();
    this.st = new Uint8Array(this.max);
    this.dust = new Dust(DUST[tier] ?? 48);
  }
  get count(): number {
    return this.n;
  }
  /** volume ainda no ar (m³) */
  get airborne(): number {
    let v = this.accV;
    for (let i = 0; i < this.n; i++) if (this.st[i] < 2) v += this.vol[i];
    return v;
  }

  /** despeja `vol` m³ (com `gold` g) a partir de (x,y,z); `spread` = largura da boca da caçamba */
  pour(x: number, y: number, z: number, vol: number, gold: number, spread = 0.4, vx = 0, vz = 0): void {
    this.accV += vol;
    this.accG += gold;
    while (this.accV >= this.unit) {
      const g = (this.accG * this.unit) / this.accV;
      this.accV -= this.unit;
      this.accG -= g;
      this.emit(x, y, z, this.unit, g, spread, vx, vz);
    }
  }
  /** fim do despejo: o restinho sai num torrão pequeno */
  flush(x: number, y: number, z: number): void {
    if (this.accV > 1e-5) this.emit(x, y, z, this.accV, this.accG, 0.2, 0, 0);
    this.accV = this.accG = 0;
  }
  private emit(x: number, y: number, z: number, vol: number, gold: number, spread: number, vx: number, vz: number): void {
    if (this.n >= this.max) {
      // sem vaga: vai direto para o chão (nada se perde)
      this.land(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread, vol, gold);
      return;
    }
    const i = this.n++;
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * spread;
    this.px[i] = x + Math.cos(a) * d;
    this.py[i] = y - Math.random() * 0.15;
    this.pz[i] = z + Math.sin(a) * d;
    this.vx[i] = vx + (Math.random() - 0.5) * 0.9;
    this.vy[i] = -0.4 - Math.random() * 0.8;
    this.vz[i] = vz + (Math.random() - 0.5) * 0.9;
    this.vol[i] = vol;
    this.gold[i] = gold;
    this.rad[i] = Math.cbrt(vol) * (0.5 + Math.random() * 0.14);
    this.rot[i] = Math.random() * 6.28;
    this.st[i] = 0;
    this.tm[i] = 0;
    // cor da terra revirada (mais escura e avermelhada que a superfície seca), com variação
    const c = 0.72 + Math.random() * 0.5;
    this.mesh.instanceColor!.setXYZ(i, 0.4 * c, 0.2 * c, 0.1 * c);
    this.stat.made++;
  }
  private land(x: number, y: number, z: number, vol: number, gold: number): void {
    const rc = this.host.receiverAt(x, y, z);
    let took = 0;
    if (rc) took = rc.take(vol, gold);
    this.stat.toRecv += took;
    if (took < vol - 1e-6) {
      const rest = vol - took;
      const T = this.host.T;
      T.deposit(x, z, rest, 0.55, (gold / vol) * 1);
      this.stat.toGround += rest;
      // o monte escorrega no ângulo de repouso (de vez em quando: é a parte cara)
      this.relaxAcc += rest;
      if (this.relaxAcc > 0.06) {
        this.relaxAcc = 0;
        T.relax(x, z, 2.2);
      }
    }
  }

  update(dt: number): void {
    const T = this.host.T;
    this.thudT -= dt;
    let i = 0;
    while (i < this.n) {
      let dead = false;
      const r = this.rad[i];
      if (this.st[i] < 2) {
        this.vy[i] -= 9.8 * dt;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        this.rot[i] += dt * (3 + Math.abs(this.vx[i]) + Math.abs(this.vz[i])) * 1.6;
        const x = this.px[i];
        const z = this.pz[i];
        const g = T.heightAt(x, z);
        const wy = this.host.waterY(x, z);
        // caçamba/moega embaixo: entra nela
        if (this.vy[i] < 0 && this.py[i] < g + 4.5) {
          const rc = this.host.receiverAt(x, this.py[i], z);
          if (rc) {
            const took = rc.take(this.vol[i], this.gold[i]);
            if (took > 1e-6) {
              this.stat.toRecv += took;
              const rest = this.vol[i] - took;
              if (rest > 1e-5) {
                // caçamba cheia: o resto escorre pela lateral
                this.gold[i] *= rest / this.vol[i];
                this.vol[i] = rest;
                this.vx[i] += (Math.random() - 0.5) * 3;
                this.vz[i] += (Math.random() - 0.5) * 3;
                this.vy[i] = 1.2;
              } else dead = true;
              if (this.thudT <= 0) {
                this.thudT = 0.16;
                this.host.thud?.();
              }
            }
          }
        }
        if (!dead && wy > g + 0.15 && this.py[i] < wy) {
          // caiu na água: vira fundo do rio
          this.host.splash?.(x, z);
          T.deposit(x, z, this.vol[i], 0.6, this.gold[i] / this.vol[i]);
          this.stat.toGround += this.vol[i];
          dead = true;
        } else if (!dead && this.py[i] < g + r * 0.55) {
          this.py[i] = g + r * 0.55;
          const sp = Math.hypot(this.vx[i], this.vy[i], this.vz[i]);
          if (this.st[i] === 0 && sp > 2.2) {
            // 1º toque: quica pouco e rola morro abaixo
            const e = 0.6;
            const nx = (T.heightAt(x - e, z) - T.heightAt(x + e, z)) / (2 * e);
            const nz = (T.heightAt(x, z - e) - T.heightAt(x, z + e)) / (2 * e);
            this.vy[i] = Math.min(2.2, -this.vy[i] * 0.22);
            this.vx[i] = this.vx[i] * 0.45 + nx * 2.4;
            this.vz[i] = this.vz[i] * 0.45 + nz * 2.4;
            this.st[i] = 1;
            if (Math.random() < 0.5) this.dust.puff(x, g + 0.1, z, 0.5);
            if (this.thudT <= 0) {
              this.thudT = 0.18;
              this.host.thud?.();
            }
          } else {
            // parou: vira terreno (o monte cresce aqui) e o torrão afunda nele
            this.land(x, this.py[i], z, this.vol[i], this.gold[i]);
            this.st[i] = 2;
            this.tm[i] = 0;
            this.py[i] = T.heightAt(x, z) + r * 0.3;
          }
        }
      } else {
        this.tm[i] += dt;
        if (this.tm[i] > 0.7) dead = true;
      }
      if (dead) {
        const l = --this.n;
        if (i !== l) {
          this.px[i] = this.px[l];
          this.py[i] = this.py[l];
          this.pz[i] = this.pz[l];
          this.vx[i] = this.vx[l];
          this.vy[i] = this.vy[l];
          this.vz[i] = this.vz[l];
          this.vol[i] = this.vol[l];
          this.gold[i] = this.gold[l];
          this.rad[i] = this.rad[l];
          this.rot[i] = this.rot[l];
          this.st[i] = this.st[l];
          this.tm[i] = this.tm[l];
          this.mesh.instanceColor!.setXYZ(i, this.mesh.instanceColor!.getX(l), this.mesh.instanceColor!.getY(l), this.mesh.instanceColor!.getZ(l));
        }
        continue;
      }
      i++;
    }
    // malhas
    for (let k = 0; k < this.n; k++) {
      const sc = this.st[k] === 2 ? this.rad[k] * Math.max(0.05, 1 - this.tm[k] / 0.7) : this.rad[k];
      _e.set(this.rot[k], this.rot[k] * 0.7, this.rot[k] * 0.4);
      _q.setFromEuler(_e);
      _p.set(this.px[k], this.py[k] - (this.st[k] === 2 ? this.tm[k] * 0.12 : 0), this.pz[k]);
      _s.setScalar(sc);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(k, _m);
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.dust.update(dt);
  }
  clear(): void {
    this.n = 0;
    this.mesh.count = 0;
    this.accV = this.accG = 0;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.dust.dispose();
  }
}

/** POEIRA: nuvenzinhas que sobem e somem (Points com tamanho e transparência por partícula) */
export class Dust {
  readonly points: THREE.Points;
  private n = 0;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private aS: Float32Array;
  private aA: Float32Array;
  constructor(private max: number) {
    const m = Math.max(1, max);
    this.pos = new Float32Array(m * 3);
    this.vel = new Float32Array(m * 3);
    this.life = new Float32Array(m);
    this.aS = new Float32Array(m);
    this.aA = new Float32Array(m);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.aS, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(this.aA, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uC: { value: new THREE.Color(0xc9a27a) }, uH: { value: 600 } },
      vertexShader: 'attribute float aS;attribute float aA;varying float vA;uniform float uH;void main(){vA=aA;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=aS*uH/max(0.5,-mv.z);}',
      fragmentShader: 'uniform vec3 uC;varying float vA;void main(){vec2 d=gl_PointCoord-0.5;float r=dot(d,d)*4.0;if(r>1.0)discard;gl_FragColor=vec4(uC,(1.0-r)*(1.0-r)*vA);}',
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    g.setDrawRange(0, 0);
  }
  setViewport(h: number): void {
    (this.points.material as THREE.ShaderMaterial).uniforms.uH.value = h;
  }
  /** nuvem em (x,y,z); k = força 0..1 */
  puff(x: number, y: number, z: number, k = 1): void {
    if (!this.max) return;
    const cnt = k > 0.7 ? 2 : 1;
    for (let c = 0; c < cnt; c++) {
      let i = this.n;
      if (i >= this.max) i = (Math.random() * this.max) | 0;
      else this.n++;
      this.pos[i * 3] = x + (Math.random() - 0.5) * 0.5;
      this.pos[i * 3 + 1] = y + Math.random() * 0.2;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
      this.vel[i * 3] = (Math.random() - 0.5) * 0.9;
      this.vel[i * 3 + 1] = 0.35 + Math.random() * 0.6;
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
      this.life[i] = 1;
      this.aS[i] = 0.5 + Math.random() * 0.4 * k;
    }
  }
  update(dt: number): void {
    if (!this.max) return;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        this.aA[i] = 0;
        continue;
      }
      this.life[i] -= dt * 0.75;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3 + 1] *= 1 - dt * 0.8;
      this.aS[i] += dt * 0.9;
      const l = Math.max(0, this.life[i]);
      this.aA[i] = Math.min(1, (1 - l) * 6) * l * 0.42;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, this.n);
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aS as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aA as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
