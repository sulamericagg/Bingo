/* ============================================================
 *  SUJEIRA DO TRÂNSITO — cada veículo tem a sua: poeira por cima, barro na barra e nas rodas.
 *  A chuva lava o grosso de cima e piora a barra de baixo; estrada de terra suja depressa e mais alto.
 *  Quatro números por veículo, lidos pelo material de todas as peças dele (mats.ts, aSujo): não custa desenho nenhum.
 * ============================================================ */
import * as THREE from 'three';

export class Suja {
  barro = 0;
  poeira = 0;
  /** até onde o barro sobe (m) */
  alto = 0.7;
  private corpo = this.at();
  private roda = this.at();
  private at(): THREE.InstancedBufferAttribute {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    return a;
  }
  constructor(root: THREE.Object3D, wheels: THREE.Object3D[], private pesado: boolean) {
    const deRoda = new Set<THREE.Object3D>();
    for (const w of wheels) w.traverse((o) => deRoda.add(o));
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry.attributes.aM) return;
      const r = deRoda.has(o);
      if (r) {
        // a malha da roda é de todos: cópia rasa, mesmos dados, com a sujeira deste carro
        const g = new THREE.BufferGeometry();
        for (const k in m.geometry.attributes) g.setAttribute(k, m.geometry.attributes[k]);
        g.setIndex(m.geometry.index);
        g.boundingSphere = m.geometry.boundingSphere;
        m.geometry = g;
      }
      m.geometry.setAttribute('aSujo', r ? this.roda : this.corpo);
    });
  }
  /** veículo novo na estrada: uns saíram do lava-jato, uns vêm de longe, uns vêm da lavoura */
  sorteia(a: number, b: number, terra: number, chuva: number): void {
    this.poeira = a < 0.14 ? 0.05 : 0.14 + a * a * 0.62;
    this.barro = b < 0.35 ? 0.12 + b * 0.5 : 0.25 + b * b * 0.5;
    this.alto = (this.pesado ? 0.95 : 0.55) * (0.8 + b * 0.5);
    if (chuva > 0.2) (this.poeira *= 0.45), (this.barro = Math.min(1, this.barro + 0.3));
    if (terra > 0.3) (this.barro = Math.min(1, this.barro + 0.45)), (this.alto *= 1.7), (this.poeira = Math.min(0.9, this.poeira + 0.3));
    this.manda();
  }
  /** dt em segundos, v em m/s, chuva e terra 0..1 */
  anda(dt: number, v: number, chuva: number, terra: number): void {
    const g = Math.min(1, v / 18);
    if (chuva > 0.08) {
      // a água lava de cima para baixo; o que a roda levanta gruda embaixo
      this.poeira += (0.07 - this.poeira) * Math.min(1, dt * 0.02 * chuva);
      this.barro += (0.8 - this.barro) * Math.min(1, dt * 0.016 * chuva * g);
    }
    if (terra > 0.2) {
      this.barro += (1 - this.barro) * Math.min(1, dt * 0.05 * terra * g);
      this.alto += ((this.pesado ? 2 : 1.25) - this.alto) * Math.min(1, dt * 0.02 * terra * g);
      if (chuva < 0.1) this.poeira += (0.85 - this.poeira) * Math.min(1, dt * 0.025 * terra * g);
    }
    this.manda();
  }
  private manda(): void {
    const b = Math.round(this.barro * 200) / 200;
    const p = Math.round(this.poeira * 200) / 200;
    const c = this.corpo.array as Float32Array;
    if (Math.abs(c[0] - b) < 1e-4 && Math.abs(c[1] - p) < 1e-4) return;
    this.corpo.setXYZW(0, b, p, this.alto, 0);
    this.roda.setXYZW(0, b, p, 1, 1);
    this.corpo.needsUpdate = this.roda.needsUpdate = true;
  }
}
