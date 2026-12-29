// Prova automática da rede: monta cada trecho pelas regras do jogo e confere a pista metro a metro (sem tela).
import { hash2 } from '../../src/3d/nature';
import { CASAS } from '../../src/ouro-app/brasil/casario';
import { LIGA } from '../../src/ouro-app/brasil/dados';
import { CENTRO } from '../../src/ouro-app/brasil/trevo';
import { caminho, type Escala, MEIO, viagem } from '../../src/ouro-app/brasil';
import { PECA } from '../../src/3d/road/look';
import { DS, HALF } from '../../src/3d/road/road';

/** janela da amostra (m de pista) */
const JAN = 250;
type Erro = { onde: string; s: number; que: string; v: number };
interface Conta {
  nome: string;
  L: number;
  amostras: number;
  boas: number;
}
const erros: Erro[] = [];
const contas: Conta[] = [];
function confere(ids: string[], escala: Escala): void {
  const nome = `${ids[0]}→${ids[ids.length - 1]} 1:${escala}`;
  const { rota, road, look, lugares } = viagem(ids, escala);
  const N = Math.floor(rota.L / JAN);
  const ruim = new Set<number>();
  const visto = new Set<string>();
  const erra = (s: number, que: string, v: number) => {
    ruim.add(Math.max(0, Math.min(N - 1, Math.floor(s / JAN))));
    // um exemplo por tipo e trecho basta para achar o lugar
    if (visto.has(que)) return;
    visto.add(que);
    erros.push({ onde: nome, s: Math.round(s), que, v: +v.toFixed(3) });
  };
  const { X, Y, Z, H, K } = road;
  const n = Math.min(road.n - 12, Math.floor((rota.L - road.s0) / DS));
  const i0 = Math.floor(-road.s0 / DS);
  // 1. pista: contínua, com curva e rampa possíveis
  for (let i = i0; i < n; i++) {
    const s = road.s0 + i * DS;
    if (!Number.isFinite(X[i] + Y[i] + Z[i] + H[i] + K[i])) erra(s, 'número inválido', i);
    const d = Math.hypot(X[i + 1] - X[i], Z[i + 1] - Z[i]);
    if (Math.abs(d - DS) > 0.12) erra(s, 'degrau no traçado', d);
    const dh = Math.abs(H[i + 1] - H[i]);
    if (dh > DS / 110) erra(s, 'curva fechada demais', DS / dh);
    const g = (Y[i + 5] - Y[i]) / (5 * DS);
    if (Math.abs(g) > 0.085) erra(s, 'rampa impossível', g);
    const g2 = (Y[i + 10] - Y[i + 5]) / (5 * DS);
    if (Math.abs(g2 - g) > 0.02) erra(s, 'quebra seca na rampa', g2 - g);
  }
  // 2. a pista não passa por cima dela mesma (o que é plantado de um lado cairia no asfalto do outro)
  const cel = new Map<number, number[]>();
  const C = 60;
  const key = (x: number, z: number) => Math.floor(x / C) * 100003 + Math.floor(z / C);
  const volta = (x: number, z: number, f: (j: number) => void) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cel.get(key(x + a * C, z + b * C)) ?? []) f(j);
  };
  for (let i = i0; i < n; i += 10) {
    volta(X[i], Z[i], (j) => {
      if ((i - j) * DS > 400 && Math.hypot(X[i] - X[j], Z[i] - Z[j]) < 60) erra(road.s0 + i * DS, 'pista em cima da pista', road.s0 + j * DS);
    });
    const k = key(X[i], Z[i]);
    const l = cel.get(k);
    if (l) l.push(i);
    else cel.set(k, [i]);
  }
  /** lugar da pista que o círculo toca (ou −1e9) */
  const naPista = (x: number, z: number, r: number): number => {
    let at = -1e9;
    volta(x, z, (j) => {
      if (at > -1e8 || Math.hypot(X[j] - x, Z[j] - z) > r + HALF + 12) return;
      for (let q = Math.max(0, j - 10); q <= j + 10; q++) if (Math.hypot(X[q] - x, Z[q] - z) < r + HALF + 0.6) at = road.s0 + q * DS;
    });
    return at;
  };
  // 3. chão: sem buraco e sem parede ao lado da pista
  const O = [0, 0, 0, 0, 0];
  const lats = [-124, -90, -60, -40, -26, -16, -9.5, -6.4, -3, 0, 3, 6.4, 9.5, 16, 26, 40, 60, 90, 124];
  const wet = new Float32Array(look.species.length);
  const open = new Float32Array(look.species.length);
  const perfil = (q: number) => {
    road.sample(q, O);
    return lats.map((l) => road.terrain(q, l, O[1]));
  };
  for (let w = 0; w < N; w++) {
    const s = w * JAN + 20 + hash2(w, 5) * (JAN - 40);
    road.foco(s);
    const a = perfil(s);
    const ya = O[1];
    const b = perfil(s + 2);
    const c = perfil(s + 4);
    const ponte = road.bridges.some((q) => s > q.s0 - 60 && s < q.s1 + 60);
    const ac = look.acude(s);
    lats.forEach((l, i) => {
      if (!Number.isFinite(a[i])) return erra(s, 'chão inválido', l);
      // a cova do açude é escondida pela malha dele
      if (ac && Math.hypot(ac.s - s, ac.lat - l) < ac.r * 1.5) return;
      // encosta íngreme de morro longe da pista pode; o que não pode é parede: subida que começa e acaba em 2 m
      // na cabeceira da ponte o aterro acaba mesmo: ali quem segura é o tabuleiro
      if (!road.bridges.some((q) => Math.min(Math.abs(s - q.s0), Math.abs(s - q.s1)) < 5) && Math.abs(b[i] - a[i]) > 1.6 && Math.abs(c[i] - 2 * b[i] + a[i]) > 0.9) erra(s, 'degrau no chão', b[i] - a[i]);
      if (!ponte && Math.abs(l) < 6.5 && Math.abs(a[i] - ya) > 0.5) erra(s, 'buraco ou calombo na pista', a[i] - ya);
      if (i && !ponte && Math.abs(l) < 61) {
        const g = Math.abs(a[i] - a[i - 1]) / (l - lats[i - 1]);
        if (g > 1.5) erra(s, 'paredão na beira', g);
      }
    });
    // encosta: nada acima de 30 graus; o barranco da beira (até 22 m) e a barranca do rio e do açude são de propósito
    if (!ac && !road.bridges.some((q) => s > q.s0 - 170 && s < q.s1 + 170))
      for (const l of [24, 32, 45, 60, 80, 100, 125, 160, 210, 300])
        for (const g of [l, -l]) {
          road.sample(s, O);
          // na curva, 3 m de pista são mais ou menos chão conforme o lado; perto do centro dela a conta não vale
          const largo = Math.abs(1 - O[4] * g);
          if (largo < 0.35) continue;
          const h = road.terrain(s, g, O[1]);
          const k = Math.hypot((road.terrain(s, g + 3, O[1]) - h) / 3, (road.sample(s + 3, O), road.terrain(s + 3, g, O[1]) - h) / (3 * largo));
          if (k > 0.5774) erra(s, 'encosta acima de 30 graus', (Math.atan(k) * 180) / Math.PI);
        }
    // 4. paisagem: nenhum trecho vazio
    look.trees(s, wet, open);
    if (!(wet.reduce((p, q) => p + q, 0) > 0.05)) erra(s, 'sem árvore da região', 0);
    if (!look.belt(s, 1) || !look.belt(s, -1)) erra(s, 'sem faixa de campo', 0);
  }
  // 5. o que é posto de propósito fica fora do asfalto e das pontes
  road.tudo();
  const noMundo = (s: number, lat: number): [number, number] => {
    road.sample(s, O);
    return [O[0] + Math.cos(O[3]) * lat, O[2] - Math.sin(O[3]) * lat];
  };
  for (let s = 0; s < rota.L; s += 160)
    look.rows(s, s + 160, (tree, q, lat) => {
      const casa = tree >= PECA;
      const at = naPista(...noMundo(q, lat), casa ? CASAS[tree - PECA].meia : 0.8);
      if (at > -1e8) erra(at, casa ? 'casa na pista' : 'árvore na pista', q);
    });
  for (const q of lugares.lista) {
    if (naPista(...noMundo(q.s, -(HALF + 2.6)), 0) > -1e8) erra(q.s, 'placa na pista', q.s);
    if (rota.pontes.some((b) => q.s > b.s0 && q.s < b.s1)) erra(q.s, 'placa em cima da ponte', q.s);
  }
  for (const p of rota.pontos) {
    if (p.tipo !== 'cidade' && p.tipo !== 'passa') continue;
    if (!p.nome) erra(p.s, 'cidade sem nome', 0);
    if (naPista(...noMundo(p.s, p.lado * CENTRO), 27) > -1e8) erra(p.s, 'rotatória na pista', 0);
    if (rota.pontes.some((b) => b.s1 > p.s - 150 && b.s0 < p.s + 150)) erra(p.s, 'trevo em cima de rio', 0);
    if (rota.pontos.some((q) => q !== p && q.tipo !== 'divisa' && Math.abs(q.s - p.s) < 330)) erra(p.s, 'dois trevos juntos', 0);
  }
  for (const id of ids) if (!rota.pontos.some((p) => p.id === id)) erra(0, 'cidade da viagem sem trevo', 0);
  contas.push({ nome, L: rota.L, amostras: N, boas: N - ruim.size });
}
const CAPITAIS = ['poa', 'floripa', 'curitiba', 'sp', 'rio', 'vitoria', 'bh', 'brasilia', 'goiania', 'cuiaba', 'cgrande', 'palmas', 'belem', 'saoluis', 'teresina', 'fortaleza', 'natal', 'jpessoa', 'recife', 'maceio', 'aracaju', 'salvador', 'pvelho', 'riobranco', 'manaus', 'boavista'];
export function prova(modo: string): { contas: Conta[]; erros: Erro[] } {
  const roda = (ids: string[], e: Escala) => {
    try {
      confere(ids, e);
    } catch (x) {
      erros.push({ onde: ids.join('→') + ' 1:' + e, s: 0, que: 'não montou: ' + (x as Error).stack!.slice(0, 260), v: 0 });
      contas.push({ nome: ids.join('→') + ' 1:' + e, L: 0, amostras: 1, boas: 0 });
    }
  };
  if (modo === 'pares') {
    // qualquer capital para qualquer capital tem caminho; a grande pelo meio e 16 sorteadas são montadas inteiras
    let sem = 0;
    for (const a of CAPITAIS) for (const b of CAPITAIS) if (a !== b && !caminho([a, b]).length) sem++;
    if (sem) erros.push({ onde: 'rede', s: 0, que: 'capitais sem estrada entre elas', v: sem });
    roda([MEIO[0], MEIO[MEIO.length - 1]], 20);
    for (let i = 0; i < 16; i++) {
      const a = Math.floor(hash2(i, 1) * CAPITAIS.length);
      roda([CAPITAIS[a], CAPITAIS[(a + 1 + Math.floor(hash2(i, 2) * (CAPITAIS.length - 1))) % CAPITAIS.length]], 20);
    }
  } else if (modo === 'aberto') {
    // tudo o que o mural desta versão pode sortear: as quatro cidades, nos dois sentidos
    const A = ['livramento', 'rosario', 'santamaria', 'poa'];
    for (const a of A) for (const b of A) if (a !== b) roda([a, b], 20);
  } else for (const [a, b] of LIGA) roda([a, b], +modo as Escala);
  return { contas, erros };
}
