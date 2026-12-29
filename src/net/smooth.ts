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
  /** voltou de uma queda: refazendo o caminho perdido, mais depressa, sem cortar */
  volta = false;
  private visto = 0;
  private q: number[][] = [];
  private off = Infinity;
  private offAt = 0;
  private play = 0;
  private last = -Infinity;
  /** velocidade que se vê na tela, e quanto o relógio corre quando refaz o caminho */
  private u = 0;
  private ritmo = 1;
  /** de quanto em quanto tempo ele manda (o menor dos últimos: pacote perdido não conta) */
  private passos = [0.1, 0.1, 0.1];
  passo = 0.1;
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
    // buraco de uma queda (até 1 min, em velocidade de gente): em vez de saltar, toca de onde parou e alcança
    const falta = a[0] - this.last;
    if (this.ready && !this.volta && falta > Math.max(1.5, this.passo * 2.5) && falta < 60 && Math.abs(a[1] - this.s) < 55 * falta) {
      this.refazer();
    }
    this.lag = this.volta ? 0 : Math.max(d - this.off, this.lag);
    if (a[0] <= this.play && this.ready && a[0] < this.last) return;
    let i = this.q.length;
    while (i && this.q[i - 1][0] > a[0]) i--;
    if (i && this.q[i - 1][0] === a[0]) return;
    this.q.splice(i, 0, a);
    if (this.q.length > (this.volta ? 700 : 40)) this.q.shift();
    if (a[0] > this.last) {
      if (falta < 1.5) {
        this.passos.shift();
        this.passos.push(falta);
        this.passo = Math.max(0.05, Math.min(...this.passos));
      }
      this.last = a[0];
      this.age = 0;
    }
    if (!this.ready) {
      this.ready = true;
      this.play = a[0] - 0.12;
      this.take(a);
    }
  }
  /** pontos que faltaram (mandados depois da queda, com o horário de cada um): entram entre os que já chegaram */
  fila(l: number[][]): void {
    if (!this.ready) return;
    for (const a of l) {
      if (a.length !== this.n + 3 || a.some((k) => !Number.isFinite(k)) || a[0] <= this.play) continue;
      if (a[0] >= this.last) {
        // o caminho chegou antes da posição nova: abre o buraco daqui
        if (!this.volta && a[0] - this.last > 0.2) this.refazer();
        this.last = a[0];
        this.age = 0;
      }
      let i = this.q.length;
      while (i && this.q[i - 1][0] > a[0]) i--;
      if (!i || this.q[i - 1][0] !== a[0]) this.q.splice(i, 0, a);
    }
  }
  private refazer(): void {
    this.volta = true;
    this.play = Math.min(this.play, this.last);
    this.ritmo = Math.min(1.5, Math.abs(this.u) / Math.max(3, Math.abs(this.q[this.q.length - 1]?.[2] ?? this.v)));
  }
  reset(): void {
    this.volta = false;
    this.q.length = 0;
    this.off = Infinity;
    this.last = -Infinity;
    this.lag = 0;
    this.ready = false;
  }
  private take(a: number[]): void {
    this.s = a[1];
    this.v = this.u = a[2];
    for (let i = 0; i < this.n; i++) this.x[i] = a[i + 3];
  }
  step(now: number, dt: number): void {
    this.jumped = false;
    const real = Math.max(dt, Math.min(0.5, now - this.visto));
    this.visto = now;
    if (!this.ready) return;
    // refazendo o caminho vale o relógio de verdade: aparelho engasgado também alcança
    if (this.volta) dt = real;
    this.age += dt;
    // engasgo grande e único some logo (acima de 0,55 s o atraso já não muda o que se vê); o tremido normal, devagar
    this.lag = Math.max(0, this.lag - dt * (this.lag > 0.55 ? 0.05 + (this.lag - 0.5) * 0.6 : 0.03));
    // relógio de tocar: anda sempre para a frente, um pouco mais rápido ou devagar até o atraso certo.
    // quem está longe manda menos vezes: o atraso cresce junto, para sempre haver dois pontos
    const want = now - this.off - Math.min(0.75, 0.12 + this.lag * 1.1) - Math.max(0, this.passo - 0.1);
    const e = want - this.play;
    if (this.volta) return this.refaz(e, dt);
    if (Math.abs(e) > 2.5) this.play = want;
    else this.play += dt * Math.max(0.85, Math.min(1.15, 1 + e * 0.6));
    const [s, v] = this.toca();
    this.suave(dt);
    if (Math.abs(s - this.s) > 45) {
      this.s = s;
      this.v = this.u = v;
      this.jumped = true;
      return;
    }
    this.segue(s, v, dt);
    this.v = v;
  }
  /** persegue o alvo como um caminhão faria: acelera pouco, freia forte, e nunca volta para trás por correção */
  private segue(s: number, v: number, dt: number): void {
    const gap = s - this.s;
    const a = 36 * gap + 12 * (v - this.u);
    const was = this.u;
    this.u += Math.max(-60, Math.min(18, a)) * dt;
    const cap = Math.abs(v) * (this.volta ? 1 : 1.35) + (this.volta ? 1.8 : 4);
    this.u = v > -0.25 ? Math.max(0, Math.min(Math.max(cap, was - 60 * dt), this.u)) : Math.min(0, Math.max(-cap, this.u));
    // quadro comprido: a conta acima passaria do ponto
    if (dt > 0.05) {
      const go = v * dt + (gap - v * dt) * Math.min(1, dt * 6);
      this.u = (v > -0.25 ? Math.max(0, Math.min(cap * dt, go)) : Math.min(0, Math.max(-cap * dt, go))) / dt;
    }
    this.s += this.u * dt;
  }
  /** voltou de uma queda: segue pelo caminho perdido, de onde parou, um pouco mais depressa até alcançar */
  private refaz(e: number, dt: number): void {
    const q = this.q;
    if (q.length > 1) {
      // na queda ele seguiu um pouco no palpite: o relógio pula só até o ponto do caminho em que ele já está
      const ir = q[0][2] >= 0 ? 1 : -1;
      while (q.length > 2 && (q[1][1] - this.s) * ir <= 0) q.shift();
      const [a, b] = q;
      const d = b[1] - a[1];
      if (d * ir > 0.01) this.play = Math.max(this.play, a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (this.s - a[1]) / d)));
    }
    const base = Math.max(3, Math.abs(this.q[0][2]));
    // corte curto: no máximo uma vez e meia a velocidade dele; queda longa: até quatro vezes
    const alvo = Math.max(1, Math.min(4, Math.min(1 + e * 0.6, 1.5 + Math.max(0, e - 4) * 0.35)));
    // arranca da velocidade em que estava na tela, sem tranco
    this.ritmo += Math.max(-dt * 40 / base, Math.min(dt * 18 / base, alvo - this.ritmo));
    this.play += dt * this.ritmo;
    const [s, v] = this.toca();
    this.suave(dt);
    this.segue(s, v * this.ritmo, dt);
    this.v = v * this.ritmo;
    if (e < 0.1) this.volta = false;
  }
  private alvo: number[] = [];
  /** onde ele estava na hora `play`: [s, v], e os extras em `alvo` */
  private toca(): [number, number] {
    const q = this.q;
    while (q.length > 2 && q[1][0] <= this.play) q.shift();
    const a = q[0];
    const b = q[1];
    if (b && this.play < b[0]) {
      const T = b[0] - a[0];
      const k = Math.max(0, Math.min(1, (this.play - a[0]) / T));
      for (let i = 0; i < this.n; i++) this.alvo[i] = a[i + 3] + (b[i + 3] - a[i + 3]) * k;
      return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
    // faltou pacote: segue reto perdendo velocidade; para macio se a pessoa sumiu
    const z = b ?? a;
    const over = Math.max(0, this.play - z[0]);
    const T = 0.8;
    for (let i = 0; i < this.n; i++) this.alvo[i] = z[i + 3];
    return [z[1] + z[2] * T * (1 - Math.exp(-over / T)), z[2] * Math.exp(-over / T)];
  }
  private suave(dt: number): void {
    const k = Math.min(1, dt * 14);
    for (let i = 0; i < this.n; i++) this.x[i] += (this.alvo[i] - this.x[i]) * k;
  }
}
