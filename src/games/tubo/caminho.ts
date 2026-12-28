/* ============================================================
 *  CAMINHO DO TUBO — curva suave e sem fim, sempre descendo.
 *  A direção é uma função contínua de `s` (senos); a posição é a soma dela, metro a metro, numa fila circular.
 *  Sem rolagem: "em cima" continua em cima, então as janelas ficam no teto e o sol entra pelo lado certo.
 * ============================================================ */
const N = 512;

export interface Quadro {
  /** centro do tubo */
  x: number; y: number; z: number;
  /** frente, direita, cima */
  tx: number; ty: number; tz: number;
  rx: number; ry: number; rz: number;
  ux: number; uy: number; uz: number;
}
export const novoQuadro = (): Quadro => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0 });

export class Caminho {
  private p = new Float64Array(N * 3);
  /** último metro já somado */
  private fim = 0;

  private guina(s: number): number {
    const r = Math.min(1, Math.max(0, (s - 30) / 180));
    return r * r * (3 - 2 * r) * (0.35 * Math.sin(s / 97) + 0.18 * Math.sin(s / 61 + 1.3));
  }
  private mergulho(s: number): number {
    return -0.17 + 0.1 * Math.sin(s / 73 + 0.5) + 0.06 * Math.sin(s / 47);
  }
  private direcao(s: number, q: Quadro): void {
    const y = this.guina(s);
    const p = this.mergulho(s);
    const cy = Math.cos(y);
    const sy = Math.sin(y);
    const cp = Math.cos(p);
    const sp = Math.sin(p);
    q.tx = sy * cp; q.ty = sp; q.tz = -cy * cp;
    q.rx = cy; q.ry = 0; q.rz = sy;
    // cima = direita × frente
    q.ux = q.ry * q.tz - q.rz * q.ty;
    q.uy = q.rz * q.tx - q.rx * q.tz;
    q.uz = q.rx * q.ty - q.ry * q.tx;
  }
  private q = novoQuadro();
  private soma(ate: number): void {
    while (this.fim < ate) {
      const i = this.fim;
      const a = (i % N) * 3;
      const b = ((i + 1) % N) * 3;
      this.direcao(i + 0.5, this.q);
      this.p[b] = this.p[a] + this.q.tx;
      this.p[b + 1] = this.p[a + 1] + this.q.ty;
      this.p[b + 2] = this.p[a + 2] + this.q.tz;
      this.fim++;
    }
  }
  /** centro e eixos em `s` (até ~400 m atrás do ponto mais longe já pedido) */
  em(s: number, q: Quadro): Quadro {
    if (s < 0) {
      this.em(0, q);
      q.x += q.tx * s; q.y += q.ty * s; q.z += q.tz * s;
      return q;
    }
    const i = Math.floor(s);
    this.soma(i + 2);
    const f = s - i;
    const a = (i % N) * 3;
    const b = ((i + 1) % N) * 3;
    // Hermite: a posição passa pelos metros inteiros e a direção é contínua entre eles (câmera sem degrau)
    this.direcao(i, q);
    const t0x = q.tx, t0y = q.ty, t0z = q.tz;
    this.direcao(i + 1, q);
    const t1x = q.tx, t1y = q.ty, t1z = q.tz;
    this.direcao(s, q);
    const f2 = f * f;
    const f3 = f2 * f;
    const h1 = 2 * f3 - 3 * f2 + 1, h2 = f3 - 2 * f2 + f, h3 = 3 * f2 - 2 * f3, h4 = f3 - f2;
    q.x = this.p[a] * h1 + t0x * h2 + this.p[b] * h3 + t1x * h4;
    q.y = this.p[a + 1] * h1 + t0y * h2 + this.p[b + 1] * h3 + t1y * h4;
    q.z = this.p[a + 2] * h1 + t0z * h2 + this.p[b + 2] * h3 + t1z * h4;
    return q;
  }
}
