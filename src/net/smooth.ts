/* ============================================================
 *  POSIÇÃO DOS OUTROS SEM TRANCO (lógica pura) — recebe amostras com o relógio de quem mandou e devolve um
 *  movimento liso: toca um pouco no passado (o atraso se ajusta à rede), interpola, adivinha só um instante quando
 *  falta pacote e NUNCA anda para trás por correção: quem vai para a frente só vai para a frente.
 *    const tr = new Track(4);            // 4 campos extras interpolados
 *    tr.push(agora, [t, s, v, ...extras]);
 *    tr.step(agora, dt);  tr.s  tr.v  tr.x[i]  tr.age  tr.lag
 * ============================================================ */
export class Track {
  s = 0;
  v = 0;
  readonly x: number[];
  /** segundos desde o último pacote novo */
  age = 0;
  /** quanto a rede está atrasando além do mínimo (s) */
  lag = 0;
  /** já tem posição */
  ready = false;
  /** deu um salto neste passo (volta de queda longa, guincho) */
  jumped = false;
  private q: number[][] = [];
  private off = Infinity;
  private offAt = 0;
  private play = 0;
  private last = -Infinity;
  constructor(readonly n: number) {
    this.x = Array.from({ length: n }, () => 0);
  }
  /** a = [relógio de quem mandou (s), s, v, ...extras]; aceita fora de ordem e repetido */
  push(now: number, a: number[]): void {
    if (a.length !== this.n + 3 || a.some((k) => !Number.isFinite(k))) return;
    const d = now - a[0];
    // quem mandou reiniciou o relógio (reabriu o jogo)
    if (this.ready && a[0] < this.last - 20) this.reset();
    this.off = Math.min(d, this.off + (now - this.offAt) * 0.002);
    this.offAt = now;
    this.lag = Math.max(d - this.off, this.lag);
    if (a[0] <= this.play && this.ready && a[0] < this.last) return;
    let i = this.q.length;
    while (i && this.q[i - 1][0] > a[0]) i--;
    if (i && this.q[i - 1][0] === a[0]) return;
    this.q.splice(i, 0, a);
    if (this.q.length > 40) this.q.shift();
    if (a[0] > this.last) {
      this.last = a[0];
      this.age = 0;
    }
    if (!this.ready) {
      this.ready = true;
      this.play = a[0] - 0.12;
      this.take(a);
    }
  }
  reset(): void {
    this.q.length = 0;
    this.off = Infinity;
    this.last = -Infinity;
    this.lag = 0;
    this.ready = false;
  }
  private take(a: number[]): void {
    this.s = a[1];
    this.v = a[2];
    for (let i = 0; i < this.n; i++) this.x[i] = a[i + 3];
  }
  step(now: number, dt: number): void {
    this.jumped = false;
    if (!this.ready) return;
    this.age += dt;
    // engasgo grande e único some logo (acima de 0,55 s o atraso já não muda o que se vê); o tremido normal, devagar
    this.lag = Math.max(0, this.lag - dt * (this.lag > 0.55 ? 0.05 + (this.lag - 0.5) * 0.6 : 0.03));
    // relógio de tocar: anda sempre para a frente, um pouco mais rápido ou devagar até o atraso certo
    const want = now - this.off - Math.min(0.75, 0.12 + this.lag * 1.1);
    const e = want - this.play;
    if (Math.abs(e) > 2.5) this.play = want;
    else this.play += dt * Math.max(0.85, Math.min(1.15, 1 + e * 0.6));
    const q = this.q;
    while (q.length > 2 && q[1][0] <= this.play) q.shift();
    const a = q[0];
    const b = q[1];
    let s: number;
    let v: number;
    if (b && this.play < b[0]) {
      const k = Math.max(0, Math.min(1, (this.play - a[0]) / (b[0] - a[0])));
      s = a[1] + (b[1] - a[1]) * k;
      v = a[2] + (b[2] - a[2]) * k;
      for (let i = 0; i < this.n; i++) this.x[i] = a[i + 3] + (b[i + 3] - a[i + 3]) * k;
    } else {
      // faltou pacote: segue reto perdendo velocidade; para macio se a pessoa sumiu
      const z = b ?? a;
      const over = Math.max(0, this.play - z[0]);
      const T = 0.45;
      v = z[2] * Math.exp(-over / T);
      s = z[1] + z[2] * T * (1 - Math.exp(-over / T));
      for (let i = 0; i < this.n; i++) this.x[i] = z[i + 3];
    }
    const gap = s - this.s;
    if (Math.abs(gap) > 45) {
      this.s = s;
      this.v = v;
      this.jumped = true;
      return;
    }
    const go = v * dt + (gap - v * dt) * Math.min(1, dt * 9);
    const cap = (Math.abs(v) * 1.35 + 4) * dt;
    this.s += v > -0.25 ? Math.max(0, Math.min(cap, go)) : Math.min(0, Math.max(-cap, go));
    this.v = v;
  }
}
