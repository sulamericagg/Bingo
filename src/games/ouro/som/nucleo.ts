/* ============================================================
 *  OURO TRUCK — MOTOR A DIESEL AMOSTRA POR AMOSTRA. Nada gravado: cada cilindro queima na hora certa.
 *   estouro de cada cilindro → cano de escape do lado dele (um tubo com eco, que dá a nota) → abafador
 *   batida da queima no bloco, tuchos, engrenagens · turbina com inércia, apito e espirro · admissão
 *   arranque, pega, lenta tremida, desligada balançando, freio-motor (descompressão seca)
 *
 *  `nucleo` roda dentro do AudioWorklet a partir do próprio texto (motor.ts faz String(nucleo)).
 *  Por isso é UMA função fechada: não use nada de fora dela, nem campo de classe, nem import que não seja de tipo.
 * ============================================================ */
export interface Motor {
  /** graus do ciclo (0..720) em que cada cilindro queima, e por qual dos dois canos ele sopra */
  fogo: number[];
  cano: number[];
  litros: number;
  lenta: number;
  corte: number;
  /** comprimento de cada cano em metros (maior = nota mais grave) e quanto o cano ressoa 0..1 */
  tubo: number;
  tubo2: number;
  eco: number;
  /** corte do abafador em Hz (maior = mais aberto) */
  abafa: number;
  /** centro (Hz) e força do ruído de gás rasgando */
  rouco: number;
  sopro: number;
  /** estalo seco do estouro, força do grave e nota do peito (Hz) */
  seco: number;
  grave: number;
  peito: number;
  /** batida do diesel, nota do bloco (Hz), tuchos */
  bate: number;
  bloco: number;
  tuchos: number;
  /** lenta tremida e diferença entre os cilindros */
  treme: number;
  folga: number;
  /** turbina: volume, faixa do apito (Hz), segundos para encher, espirro e quanto ele treme */
  turbo: number;
  apitoMin: number;
  apitoMax: number;
  atraso: number;
  espirro: number;
  vibra: number;
  /** ronco da admissão */
  ar: number;
  freio: number;
  cambio: number;
  arranque: number;
  vol: number;
}
/** comandos de cada bloco. liga: 0 desligado, 1 arranque, 2 funcionando; vel em m/s; freio 0..1 */
export interface Comando {
  rpm: number;
  gas: number;
  carga: number;
  freio: number;
  liga: number;
  vel: number;
}
export interface Nucleo {
  /** troca os números sem parar o som */
  muda(m: Motor): void;
  /** já funcionando naquele giro, sem arranque */
  pronto(rpm: number): void;
  /** escreve `n` amostras em cada saída: escape, bloco e admissão, turbina */
  roda(c: Comando, esc: Float32Array, blo: Float32Array, tur: Float32Array, n: number): void;
  readonly giro: number;
  readonly pressao: number;
}

export function nucleo(sr: number, inicial: Motor, semente = 7): Nucleo {
  const TAU = Math.PI * 2;
  let r = (semente * 48271) % 2147483647 || 1;
  // ruído branco −1..1 (congruente, barato)
  const ru = (): number => {
    r = (Math.imul(r, 1664525) + 1013904223) | 0;
    return r / 2147483648;
  };
  const lim = (a: number, b: number, x: number): number => (x < a ? a : x > b ? b : x);
  const polo = (hz: number): number => 1 - Math.exp((-TAU * Math.min(hz, sr * 0.45)) / sr);
  const cai = (seg: number): number => Math.exp(-1 / (seg * sr));

  let m = inicial;
  let N = 0;
  let prox = 0;
  let ganho: number[] = [];
  let fogo: number[] = [];
  // dois canos
  const T = 4096;
  const linha = [new Float32Array(T), new Float32Array(T)];
  const w = [0, 0];
  const D = [100, 100];
  const p = { a: [0, 0], b: [0, 0], c: [0, 0], d: [0, 0], env: [0, 0], lp: [0, 0], m1: [0, 0], m2: [0, 0], ant: [0, 0], bp1: [0, 0], bp2: [0, 0] };
  // ressonadores do bloco: 4 modos
  const mf = [1, 1.63, 2.41, 3.7];
  const mq = [0.0065, 0.005, 0.004, 0.003];
  const ma = [1, 0.8, 0.55, 0.4];
  const mc1 = [0, 0, 0, 0];
  const mc2 = [0, 0, 0, 0];
  const mg = [0, 0, 0, 0];
  const y1 = [0, 0, 0, 0];
  const y2 = [0, 0, 0, 0];
  let kRapido = 0;
  let kLento = 0;
  let kEnv = 0;
  let kAbafa = 0;
  let gPulso = 1;
  let rc1 = 0;
  let rc2 = 0;
  let pc1 = 0;
  let pc2 = 0;
  // entrada de cada ressonador já dividida pelo ganho dele: o pico vale 1
  let rg = 0;
  let pg = 0;
  let duplo = false;
  function muda(novo: Motor): void {
    m = novo;
    N = m.fogo.length;
    prox = 0;
    fogo = m.fogo.map((g) => (g % 720) / 720);
    // cada cilindro é um pouco diferente do outro, sempre igual no mesmo motor
    ganho = fogo.map((_, i) => 1 + m.folga * 2 * (((Math.sin(i * 12.9898 + m.litros * 7.13) * 43758.5453) % 1) || 0));
    duplo = m.cano.some((c) => c === 1);
    const cil = m.litros / N;
    // cilindro maior solta um estouro mais comprido: mais grave
    kRapido = 1 - Math.exp(-1 / (0.00055 * Math.cbrt(cil / 2) * sr));
    kLento = 1 - Math.exp(-1 / (0.0024 * Math.pow(cil / 2, 0.6) * sr));
    kEnv = cai(0.0042 * Math.cbrt(cil / 2));
    kAbafa = polo(m.abafa);
    gPulso = Math.pow(cil / 2, 0.2);
    const cSom = 470; // gás quente
    D[0] = lim(8, T - 2, ((2 * m.tubo) / cSom) * sr);
    D[1] = lim(8, T - 2, ((2 * m.tubo2) / cSom) * sr);
    for (let i = 0; i < 4; i++) {
      const R = cai(mq[i]);
      mc1[i] = 2 * R * Math.cos((TAU * Math.min(m.bloco * mf[i], sr * 0.4)) / sr);
      mc2[i] = -R * R;
      mg[i] = Math.sin((TAU * Math.min(m.bloco * mf[i], sr * 0.4)) / sr);
    }
    const Rr = Math.exp((-Math.PI * m.rouco * 1.1) / sr);
    rc1 = 2 * Rr * Math.cos((TAU * m.rouco) / sr);
    rc2 = -Rr * Rr;
    rg = 2 * (1 - Rr) * Math.sin((TAU * m.rouco) / sr);
    const Rp = Math.exp((-Math.PI * m.peito * 0.7) / sr);
    pc1 = 2 * Rp * Math.cos((TAU * m.peito) / sr);
    pc2 = -Rp * Rp;
    pg = 2 * (1 - Rp) * Math.sin((TAU * m.peito) / sr);
  }
  muda(inicial);

  let fase = 0.03;
  let giro = 0;
  let pega = 0; // 0 acabou de pegar … 1 assentado
  let vivo = false;
  let tRun = 9;
  let tb = 0; // pressão da turbina
  let esp = 0; // espirro
  let gAnt = 0;
  let cg = 0;
  let fr = 0;
  let caca = 0;
  let cacaA = 0;
  let q1 = 0;
  let q2 = 0;
  let dc = 0;
  let dcx = 0;
  let fApito = 0;
  let fCam = 0;
  let fArr = 0;
  let fTre = 0;
  let arr = 0;
  let nt1 = 0;
  let nt2 = 0;
  let ns1 = 0;
  let ns2 = 0;
  let na1 = 0;
  let na2 = 0;
  let envA = 0;
  let envT = 0;
  let camLp = 0;
  let rl = 0;
  let sub = 0;
  let eE = 0.01;
  let eB = 0.001;
  let gE = 0.3;
  let gB = 0.5;
  const kDc = 1 - polo(28);
  const kSub = polo(48);
  const kMede = 1 - cai(0.16);
  let vento = 0;
  let falha = 0;

  function roda(c: Comando, esc: Float32Array, blo: Float32Array, tur: Float32Array, n: number): void {
    const dt = n / sr;
    const liga = c.liga > 1.5 ? 2 : c.liga > 0.5 ? 1 : 0;
    /* ---- giro ---- */
    caca += (ru() - caca) * lim(0, 1, dt * 5);
    cacaA += (caca - cacaA) * lim(0, 1, dt * 9);
    if (liga === 2) {
      if (!vivo) {
        vivo = true;
        tRun = giro > 350 ? 9 : 0;
      }
      tRun += dt;
      pega = lim(0, 1, tRun / 0.9);
      const lenta = lim(0, 1, 1 - (c.rpm - m.lenta) / 350);
      // pega, passa do ponto e assenta
      const sobe = tRun < 3 ? m.lenta * 0.42 * Math.exp(-tRun * 1.7) * lim(0, 1, tRun / 0.3) : 0;
      const alvo = Math.max(c.rpm, m.lenta * 0.8) * (1 + cacaA * 0.1 * m.treme * lenta) + sobe;
      giro += (alvo - giro) * lim(0, 1, dt * (tRun < 0.6 ? 7 : 22));
      arr *= Math.exp(-dt * 14);
    } else if (liga === 1) {
      vivo = false;
      giro += (185 * (1 + 0.12 * Math.sin(fase * N * TAU)) - giro) * lim(0, 1, dt * 14);
      arr += (1 - arr) * lim(0, 1, dt * 30);
    } else {
      vivo = false;
      // sem queima: a compressão segura o motor aos trancos até parar
      giro = Math.max(0, giro - dt * (330 + giro * 1.1) * (1 + 0.5 * Math.sin(fase * N * TAU)));
      arr *= Math.exp(-dt * 14);
    }
    const gas = vivo ? c.gas : 0;
    const k = lim(0, 1.1, (giro - m.lenta) / (m.corte - m.lenta));
    cg += (Math.max(vivo ? c.carga : 0, gas * 0.25) - cg) * lim(0, 1, dt * 11);
    fr += ((vivo && gas < 0.06 && giro > m.lenta * 1.35 ? c.freio : 0) - fr) * lim(0, 1, dt * 12);
    /* ---- turbina: a carga pede, a inércia dela demora ---- */
    const quer = lim(0, 1, (0.08 + cg * 1.05) * (0.25 + 0.95 * k) + fr * 0.35 * k) * (vivo ? 1 : 0);
    tb += (quer - tb) * lim(0, 1, dt / (quer > tb ? m.atraso * (1.15 - 0.55 * k) : 0.75));
    if (gAnt > 0.3 && gas < 0.22 && tb > 0.22) {
      esp = Math.max(esp, tb);
      gAnt = 0;
    }
    if (gas > gAnt) gAnt = gas;
    else if (gas < 0.1) gAnt = Math.min(gAnt, 0.1);
    // a queima tem mais força do que o pé pede só depois que a turbina enche
    const forca = vivo ? 0.2 + 0.1 * k + cg * (0.45 + 0.55 * tb) : 0;
    const dF = giro / 120 / sr;
    const dur = 1 - forca * 0.35;
    const refl = lim(0, 0.9, m.eco * (0.92 + 0.12 * cg));
    const kEco = polo(700 + 900 * cg);
    const abre = kAbafa * (0.42 + 0.58 * lim(0, 1, cg * 0.8 + k * 0.45 + fr * 0.5));
    const fT = m.apitoMin + (m.apitoMax - m.apitoMin) * Math.pow(tb, 0.75) * (1 - esp * 0.12);
    const gT = m.turbo * tb * tb * 0.2;
    const gChia = m.turbo * tb * tb * 0.22;
    const RbT = Math.exp((-Math.PI * 900) / sr);
    const tc1 = 2 * RbT * Math.cos((TAU * Math.min(fT * 1.9, sr * 0.4)) / sr);
    const tc2 = -RbT * RbT;
    const tg = 2 * (1 - RbT) * Math.sin((TAU * Math.min(fT * 1.9, sr * 0.4)) / sr);
    const fS = 900 + 2100 * esp;
    const RbS = Math.exp((-Math.PI * 1100) / sr);
    const sc1 = 2 * RbS * Math.cos((TAU * fS) / sr);
    const sc2 = -RbS * RbS;
    const sg = 2 * (1 - RbS) * Math.sin((TAU * fS) / sr);
    const RbA = Math.exp((-Math.PI * 260) / sr);
    const fA = 190 + 330 * k;
    const ac1 = 2 * RbA * Math.cos((TAU * fA) / sr);
    const ac2 = -RbA * RbA;
    const ag = 2 * (1 - RbA) * Math.sin((TAU * fA) / sr);
    const caiEsp = cai(0.3 + 0.12 * m.vibra);
    const caiAr = cai(0.012);
    const caiTu = cai(0.0014);
    const vel = Math.abs(c.vel);
    const gCam = m.cambio * lim(0, 1, vel / 9) * (0.25 + 0.75 * cg + fr * 0.4) * 0.05;
    const parado = vivo ? 1 : lim(0, 1, giro / 300) * 0.4;
    const alvoE = m.vol * (0.055 + 0.115 * cg + 0.03 * k + 0.08 * fr) * parado * (1 + (1 - pega) * (vivo ? 0.5 : 0));
    const alvoB = m.vol * (0.55 + 0.75 * m.bate) * (0.03 + 0.03 * cg + 0.025 * k + 0.02 * fr) * parado;
    gE += (lim(0.001, 14, alvoE / (Math.sqrt(eE) + 0.004)) - gE) * lim(0, 1, dt * 30);
    gB += (lim(0.001, 14, alvoB / (Math.sqrt(eB) + 0.002)) - gB) * lim(0, 1, dt * 30);
    const canos = duplo ? 2 : 1;
    const seco = m.seco * (0.35 + 0.9 * cg + 0.25 * k);
    const gGas = m.sopro * (0.12 + 1.15 * cg * (0.5 + 0.5 * k) + 0.5 * fr);
    // sem o ganho do corpo, giro alto soaria mais fraco que a lenta
    const passo = Math.sqrt(lim(0.35, 2.2, giro / 900));

    for (let i = 0; i < n; i++) {
      let i0 = 0;
      let i1 = 0;
      let bat = 0;
      fase += dF;
      const virou = fase >= 1;
      if (virou) fase -= 1;
      if (prox ? fase >= fogo[prox] : virou) {
        const e = prox;
        prox = prox + 1 >= N ? 0 : prox + 1;
        const lado = duplo ? m.cano[e] : 0;
        let a: number;
        if (vivo) {
          // ao pegar, alguns cilindros ainda falham; na lenta cada volta sai um pouco diferente
          falha = pega < 1 && Math.abs(ru()) > 0.35 + pega ? 0.15 : 1;
          const solto = m.treme * (0.2 * (1 - cg) * (1 - k) + 0.05);
          a = forca * ganho[e] * (1 + solto * ru()) * falha * (1 + (1 - pega) * 0.8);
          bat = m.bate * (0.32 + 0.5 * cg + 0.3 * (1 - k) * (1 - cg)) * ganho[e] * (1 + 0.35 * ru()) * falha;
          // freio-motor: a válvula abre com o cilindro cheio; quantos entram depende do estágio
          if (fr > 0.02) {
            const entra = fr > 0.85 || (fr > 0.5 ? e % 3 !== 2 : e % 2 === 0) ? 1 : 0.12;
            const j = fr * entra * m.freio * (0.45 + 0.75 * k);
            a = a * (1 - fr * 0.6) + j * 0.95;
            if (lado) p.d[1] += j * 5.5;
            else p.d[0] += j * 5.5;
            bat += j * 0.5;
          }
        } else {
          a = 0.055 * lim(0, 1, giro / 180);
          bat = 0.05 * m.tuchos;
        }
        const g = a * gPulso;
        if (lado) i1 = g;
        else i0 = g;
        p.env[lado] = Math.min(2.2, p.env[lado] + a);
        envA = Math.min(1.6, envA + 0.7);
        envT = 1;
      }
      const x = ru();
      /* escape */
      let som = 0;
      let ras = 0;
      for (let q = 0; q < canos; q++) {
        const u = (q ? i1 : i0) / (kLento * 2.72);
        const s = (q ? i1 : i0) / (kRapido * 2.72);
        // dois filtros iguais em série = pulso que sobe e desce sem quina
        p.a[q] += (u * dur - p.a[q]) * kLento;
        p.b[q] += (p.a[q] - p.b[q]) * kLento;
        p.c[q] += (s * seco + p.d[q] - p.c[q]) * kRapido;
        p.d[q] *= 0.93;
        p.lp[q] += (p.c[q] - p.lp[q]) * kRapido;
        p.env[q] *= kEnv;
        const rx = rc1 * p.bp1[q] + rc2 * p.bp2[q] + x * p.env[q] * gGas * rg * 8;
        p.bp2[q] = p.bp1[q];
        p.bp1[q] = rx;
        // o cano: a onda bate na boca e volta invertida
        const L = linha[q];
        let at = w[q] - D[q];
        if (at < 0) at += T;
        const b0 = at | 0;
        const v = L[b0] + (L[(b0 + 1) & (T - 1)] - L[b0]) * (at - b0);
        p.m1[q] += (v - p.m1[q]) * kEco;
        const y = p.b[q] * 2.6 * m.grave + p.lp[q] * 3 + rx - p.m1[q] * refl;
        L[w[q]] = y;
        w[q] = (w[q] + 1) & (T - 1);
        // na boca o que se ouve é a variação do sopro: soma de corpo e derivada
        const dy = y - p.ant[q];
        p.ant[q] = y;
        som += y * 0.05 + dy * 5;
        ras += rx;
      }
      if (canos === 2) som *= 0.82;
      p.m2[0] += (som - p.m2[0]) * abre;
      p.m2[1] += (p.m2[0] - p.m2[1]) * abre;
      // o gás rasgando escapa também pela chapa do abafador, sem passar pelo cano todo
      rl += (ras - rl) * abre;
      let e0 = p.m2[1] * 0.7 + p.m2[0] * 0.3 + rl * 1.1;
      const pt = pc1 * q1 + pc2 * q2 + e0 * pg * 3.4 * m.grave;
      q2 = q1;
      q1 = pt;
      e0 = (e0 + pt) / passo;
      // tira o que nenhum alto-falante toca (abaixo de uns 28 Hz)
      dc = kDc * (dc + e0 - dcx);
      dcx = e0;
      // volume pedido pela situação, seja qual for o motor: mede o que se ouve (sem o subgrave) e corrige devagar
      sub += (dc - sub) * kSub;
      const ov = dc - sub;
      eE += (ov * ov - eE) * kMede;
      const o = dc * gE;
      // aberto em carga, o escape racha: saturação de leve, gera os harmônicos
      esc[i] = o / (1 + Math.abs(o) * 0.8);

      /* bloco: batida da queima, tuchos entre uma e outra, admissão, câmbio e arranque */
      envT *= caiTu;
      const ex = (bat ? bat * 3 : 0) + x * envT * (m.bate * 0.16 * (0.5 + cg) + m.tuchos * 0.05) * (vivo ? 1 : 0.25);
      let b = 0;
      for (let q = 0; q < 4; q++) {
        const y = mc1[q] * y1[q] + mc2[q] * y2[q] + ex * ma[q] * mg[q];
        y2[q] = y1[q];
        y1[q] = y;
        b += y;
      }
      envA *= caiAr;
      const ad = ac1 * na1 + ac2 * na2 + x * ag * envA * m.ar * (0.05 + 0.95 * cg * (0.3 + 0.7 * k)) * 2.2;
      na2 = na1;
      na1 = ad;
      // ventoinha e correias: sopro baixo que sobe com o giro
      vento += (ru() * k * k * 0.12 - vento) * 0.12;
      let cam = 0;
      if (gCam > 0.0004) {
        fCam += (vel * 34) / sr;
        if (fCam >= 1) fCam -= 1;
        camLp += (Math.abs(fCam * 4 - 2) - 1 - camLp) * 0.3;
        cam = camLp * gCam;
      }
      let st = 0;
      if (arr > 0.003) {
        fArr += (giro * 3.05) / sr;
        if (fArr >= 1) fArr -= 1;
        // o motor elétrico geme e cede a cada compressão
        st = ((fArr < 0.5 ? 1 : -1) * 0.05 + Math.sin(fArr * TAU * 3) * 0.05 + x * 0.05) * arr * m.arranque * (0.65 + 0.35 * Math.sin(fase * N * TAU));
      }
      const bb = b + ad + vento;
      eB += (bb * bb - eB) * kMede;
      const oB = bb * gB + cam + st;
      blo[i] = oB / (1 + Math.abs(oB) * 0.4);

      /* turbina */
      let tt = 0;
      if (tb > 0.01) {
        fApito += (fT * (1 + 0.004 * cacaA)) / sr;
        if (fApito >= 1) fApito -= 1;
        const nz = tc1 * nt1 + tc2 * nt2 + x * tg * 2;
        nt2 = nt1;
        nt1 = nz;
        const f1 = fApito * TAU;
        tt = Math.sin(f1) * gT + Math.sin(f1 * 2) * gT * 0.22 + nz * gChia;
      }
      if (esp > 0.004) {
        esp *= caiEsp;
        fTre += (13 + 17 * esp) / sr;
        if (fTre >= 1) fTre -= 1;
        // compressor soluçando: o ar volta aos trancos
        const tre = 1 - m.vibra * (fTre < 0.45 ? 0 : 0.95);
        const sz = sc1 * ns1 + sc2 * ns2 + x * tre * sg * 2.6;
        ns2 = ns1;
        ns1 = sz;
        tt += sz * esp * m.espirro * 1.1;
      }
      tur[i] = tt / (1 + Math.abs(tt) * 0.5);
    }
  }
  return {
    muda,
    pronto(rpm: number): void {
      giro = rpm;
      vivo = true;
      tRun = 9;
      pega = 1;
    },
    roda,
    get giro() {
      return giro;
    },
    get pressao() {
      return tb;
    },
  };
}
