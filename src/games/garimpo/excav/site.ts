/* ============================================================
 *  GARIMPO BRUTO — ÁREA DE ESCAVAÇÃO marcada com ESTACAS.
 *  Um retângulo na frente da escavadeira, com 4 estacas, fita em volta e uma PROFUNDIDADE ALVO
 *  (a camada mais rica dali: o ouro está em camadas — Terrain.grade). O chão dentro da área fica
 *  pintado: laranja = falta cavar, verde = no nível, azul = fundo demais (Terrain.overlay).
 *  Cavou a área inteira até o nível: bônus em moedas, e dá para marcar a próxima camada, mais funda.
 * ============================================================ */
import * as THREE from 'three';
import { CELL, N, V, type Terrain } from '../terrain';

export const SITE_HX = 1.75;
export const SITE_HZ = 1.25;
export const SITE_TOL = 0.14;

export class DigSite {
  readonly group = new THREE.Group();
  readonly floorY: number;
  readonly topY: number;
  /** teor médio (g/m³) da camada do piso */
  readonly grade: number;
  done = false;
  private mask: Uint8Array;
  private i0: number;
  private j0: number;
  private i1: number;
  private j1: number;
  private bw: number;
  private nIn = 0;
  private line: THREE.LineSegments;
  private cos: number;
  private sin: number;
  /** volume inicial a cortar (m³) */
  readonly vol0: number;

  constructor(
    private T: Terrain,
    scene: THREE.Scene,
    readonly x: number,
    readonly z: number,
    readonly yaw: number,
    readonly depth: number,
  ) {
    this.cos = Math.cos(yaw);
    this.sin = Math.sin(yaw);
    const R = Math.hypot(SITE_HX, SITE_HZ) + CELL;
    this.i0 = Math.max(1, Math.floor((x - R) / CELL));
    this.i1 = Math.min(N - 1, Math.ceil((x + R) / CELL));
    this.j0 = Math.max(1, Math.floor((z - R) / CELL));
    this.j1 = Math.min(N - 1, Math.ceil((z + R) / CELL));
    this.bw = this.i1 - this.i0 + 1;
    this.mask = new Uint8Array(this.bw * (this.j1 - this.j0 + 1));
    let sum = 0;
    for (let j = this.j0; j <= this.j1; j++)
      for (let i = this.i0; i <= this.i1; i++) {
        if (!this.inside(i * CELL, j * CELL) || T.lock[j * V + i]) continue;
        this.mask[(j - this.j0) * this.bw + i - this.i0] = 1;
        sum += T.h[j * V + i];
        this.nIn++;
      }
    this.topY = this.nIn ? sum / this.nIn : T.heightAt(x, z);
    this.floorY = this.topY - depth;
    let v = 0;
    let gr = 0;
    for (let j = this.j0; j <= this.j1; j++)
      for (let i = this.i0; i <= this.i1; i++) {
        if (!this.mask[(j - this.j0) * this.bw + i - this.i0]) continue;
        const k = j * V + i;
        v += Math.max(0, T.h[k] - this.floorY) * CELL * CELL;
        gr += T.grade(k, this.floorY + 0.25);
      }
    this.vol0 = Math.max(0.01, v);
    this.grade = this.nIn ? gr / this.nIn : 0;
    // estacas (1 malha instanciada) + bandeirolas (1) + fita (1 linha)
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.055, 1.35, 6), new THREE.MeshLambertMaterial({ color: 0xb98a4e }), 4);
    const flag = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.2, 0.02), new THREE.MeshBasicMaterial({ color: 0xff5a1f }), 4);
    const m = new THREE.Matrix4();
    const pts: number[] = [];
    const corners: [number, number][] = [[-SITE_HX, -SITE_HZ], [SITE_HX, -SITE_HZ], [SITE_HX, SITE_HZ], [-SITE_HX, SITE_HZ]];
    const top: THREE.Vector3[] = [];
    corners.forEach(([lx, lz], q) => {
      const wx = x + this.cos * lx + this.sin * lz;
      const wz = z - this.sin * lx + this.cos * lz;
      const wy = T.heightAt(wx, wz);
      m.makeTranslation(wx, wy + 0.6, wz);
      post.setMatrixAt(q, m);
      m.makeRotationY(yaw + q * 1.57).setPosition(wx, wy + 1.16, wz);
      flag.setMatrixAt(q, m);
      top.push(new THREE.Vector3(wx, wy + 1.0, wz));
    });
    for (let q = 0; q < 4; q++) {
      const a = top[q];
      const b = top[(q + 1) % 4];
      pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.line = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xff7a2a }));
    post.castShadow = true;
    this.group.add(post, flag, this.line);
    scene.add(this.group);
    T.overlayTol = SITE_TOL;
    T.overlay = (k) => {
      const i = (k % V) - this.i0;
      const j = ((k / V) | 0) - this.j0;
      if (i < 0 || j < 0 || i >= this.bw || j > this.j1 - this.j0 || !this.mask[j * this.bw + i]) return NaN;
      return T.h[k] - this.floorY;
    };
    T.markRect(this.i0, this.j0, this.i1, this.j1);
  }
  /** mundo → local da área: dentro do retângulo? */
  inside(wx: number, wz: number): boolean {
    const dx = wx - this.x;
    const dz = wz - this.z;
    return Math.abs(this.cos * dx - this.sin * dz) <= SITE_HX && Math.abs(this.sin * dx + this.cos * dz) <= SITE_HZ;
  }
  /** local (−1..1 em cada eixo) de um ponto do mundo — para o monitor */
  local(wx: number, wz: number, out: [number, number]): [number, number] {
    const dx = wx - this.x;
    const dz = wz - this.z;
    out[0] = (this.cos * dx - this.sin * dz) / SITE_HX;
    out[1] = (this.sin * dx + this.cos * dz) / SITE_HZ;
    return out;
  }
  /** altura do chão no ponto local (u,v em −1..1) menos o piso */
  above(u: number, v: number): number {
    const lx = u * SITE_HX;
    const lz = v * SITE_HZ;
    return this.T.heightAt(this.x + this.cos * lx + this.sin * lz, this.z - this.sin * lx + this.cos * lz) - this.floorY;
  }
  /**
   * onde morder agora — como operador de verdade: começa pela fileira mais LONGE da máquina, desce ali
   * até o piso (abre um corte com parede) e vem recuando. Entre r0 e r1 m de (mx,mz).
   */
  highest(mx: number, mz: number, r0: number, r1: number, out: { yaw: number; dist: number }): boolean {
    let best = -1e9;
    let ok = false;
    for (let b = -3; b <= 3; b++)
      for (let a = -4; a <= 4; a++) {
        const lx = (a / 4) * (SITE_HX - 0.3);
        const lz = (b / 3) * (SITE_HZ - 0.3);
        const wx = this.x + this.cos * lx + this.sin * lz;
        const wz = this.z - this.sin * lx + this.cos * lz;
        const d = Math.hypot(wx - mx, wz - mz);
        if (d < r0 || d > r1) continue;
        const above = this.T.heightAt(wx, wz) - this.floorY;
        if (above <= SITE_TOL) continue;
        const v = d + Math.min(above, 0.6) * 0.5;
        if (v > best) {
          best = v;
          out.yaw = Math.atan2(wx - mx, wz - mz);
          out.dist = d;
          ok = true;
        }
      }
    return ok;
  }
  /** quanto da área já saiu (0..1, por VOLUME: sobe a cada balde), fração de células no nível e volume que falta */
  progress(): { p: number; cells: number; left: number } {
    const T = this.T;
    let ok = 0;
    let left = 0;
    for (let j = this.j0; j <= this.j1; j++)
      for (let i = this.i0; i <= this.i1; i++) {
        if (!this.mask[(j - this.j0) * this.bw + i - this.i0]) continue;
        const d = T.h[j * V + i] - this.floorY;
        if (d <= SITE_TOL) ok++;
        else left += d * CELL * CELL;
      }
    return { p: Math.max(0, Math.min(1, 1 - left / this.vol0)), cells: this.nIn ? ok / this.nIn : 1, left };
  }
  finish(): void {
    this.done = true;
    (this.line.material as THREE.LineBasicMaterial).color.set(0x3fe06a);
  }
  dispose(): void {
    this.T.overlay = null;
    this.T.markRect(this.i0, this.j0, this.i1, this.j1);
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const me = o as THREE.Mesh;
      me.geometry?.dispose();
      (me.material as THREE.Material | undefined)?.dispose?.();
    });
  }
}
