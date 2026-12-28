/**
 * RECONHECIMENTO TOLERANTE da fala de criança (pt-BR) — sem rede, sem 3D, dá para testar no Node.
 *
 *   entende(['trapuline azul', 'tampolim azul']) → { texto: 'trampolim azul', melhor: {id:'trampolim'…}, opcoes, certo }
 *
 * 1. som(): escreve a palavra "como soa" (ç/s/ss, ch/x, lh, nh, rr, ão, l final = u, vogal final fraca).
 * 2. custo(): distância de edição com PESOS da fala infantil: r/l, r/rr, lh/i, nh/n, surda/sonora (p/b, t/d, k/g,
 *    f/v, s/z, x/j), k/t e g/d, ch/s, encontro reduzido (tr→t), fim de sílaba e 1ª sílaba engolidas custam pouco.
 * 3. A frase é cortada em pedaços de 1 a 3 palavras (o reconhecedor quebra "trampo lindo") e cada pedaço vira a
 *    palavra do vocabulário que soa mais parecida; ganha o corte/alternativa de maior nota.
 * 4. `certo` = nota alta E sem rival perto. Sem certeza, o jogo mostra `opcoes` (figuras para tocar).
 */
import { CONCEPTS } from './concepts3';
import { fold, palavrasConhecidas, variants } from './index';

const VOG = 'aeiou';
/** escreve como soa (1 letra = 1 som): X=ch, J=j, Y=lh, N=nh, R=rr/r inicial, M=nasal de fim de sílaba, A=ão */
export function som(w: string): string {
  let s = fold(w).replace(/ /g, '');
  s = s
    .replace(/ph/g, 'f')
    .replace(/(ch|sh)/g, 'X')
    .replace(/lh/g, 'Y')
    .replace(/nh/g, 'N')
    .replace(/h/g, '')
    .replace(/qu([ei])/g, 'k$1')
    .replace(/qu/g, 'ku')
    .replace(/gu([ei])/g, 'g$1')
    .replace(/g([ei])/g, 'J$1')
    .replace(/j/g, 'J')
    .replace(/(s|x)c([ei])/g, 's$2')
    .replace(/c([ei])/g, 's$1')
    .replace(/ck?/g, 'k')
    .replace(/q/g, 'k')
    .replace(/w/g, 'u')
    .replace(/y/g, 'i')
    .replace(/x/g, 'X')
    .replace(/ss/g, 'S')
    .replace(/([aeiou])s([aeiou])/g, '$1z$2')
    .replace(/S/g, 's')
    .replace(/z$/, 's')
    .replace(/^r/, 'R')
    .replace(/rr/g, 'R')
    .replace(/(ao|aum|am|on)$/, 'A')
    .replace(/(ao|aum)(?=s$)/, 'A')
    .replace(/[mn](?=[^aeiouAMN]|$)/g, 'M')
    .replace(/l(?=[^aeiouAY]|$)/g, 'u')
    .replace(/(.)\1+/g, '$1')
    .replace(/e$/, 'i')
    .replace(/o$/, 'u')
    .replace(/e(s?)$/, 'i$1')
    .replace(/o(s?)$/, 'u$1')
    .replace(/^e(?=s[^aeiou])/, 'i');
  return s;
}

/* pesos de troca (simétricos) */
const SUB = new Map<string, number>();
const par = (l: string, v: number) => l.split(' ').forEach((p) => (SUB.set(p[0] + p[1], v), SUB.set(p[1] + p[0], v)));
par('sz ei ou iY MA', 0.22);
par('rl rR lY Nn sX zJ XJ', 0.28);
par('pb td kg fv vb kt gd nm iN au', 0.36);
par('lR lu ru sJ zX tX dJ fp st zd aA', 0.48);
par('ln rn rd mb nd ld rY rk ks li ri kR tR', 0.6);
par('ae ao eo iu', 0.55);
par('ai au eu oi', 0.65);
const isV = (c: string) => VOG.includes(c) || c === 'A';
function sub(a: string, b: string): number {
  if (a === b) return 0;
  return SUB.get(a + b) ?? (isV(a) !== isV(b) ? 1.15 : isV(a) ? 0.7 : 0.9);
}
/** custo de sumir (ou aparecer) o som i de w */
function gap(w: string, i: number): number {
  const c = w[i],
    p = w[i - 1],
    n = w[i + 1];
  if (c === 'r' || c === 'l') {
    if (p && !isV(p) && n && isV(n)) return 0.22; // encontro: tr-ator → tator
    if (!n || !isV(n)) return 0.2; // fim de sílaba: por-co → poco
    return 0.45; // no meio: jacaré → jacaé
  }
  if (c === 'u' && p && isV(p)) return 0.25;
  if ((c === 's' || c === 'M') && (!n || !isV(n))) return 0.3;
  if (c === 'i' && (i === 0 || (p && isV(p)))) return 0.25;
  if (c === 'i' || c === 'u') return n ? 0.45 : 0.35;
  if (i < 2) return 0.55; // 1ª sílaba engolida: he-licóptero
  if (!n || i >= w.length - 2) return isV(c) ? 0.5 : 0.65;
  return isV(c) ? 0.55 : 0.75;
}
/** distância ponderada entre dois "sons" (corta cedo se passar de max) */
export function custo(a: string, b: string, max = 9): number {
  if (a === b) return 0;
  const n = a.length,
    m = b.length;
  let p2: number[] = [];
  let prev = [0];
  for (let j = 1; j <= m; j++) prev[j] = prev[j - 1] + gap(b, j - 1);
  for (let i = 1; i <= n; i++) {
    const cur = [prev[0] + gap(a, i - 1)];
    let lo = cur[0];
    for (let j = 1; j <= m; j++) {
      let v = Math.min(prev[j - 1] + sub(a[i - 1], b[j - 1]), prev[j] + gap(a, i - 1), cur[j - 1] + gap(b, j - 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 0.45);
      cur[j] = v;
      if (v < lo) lo = v;
    }
    if (lo > max) return 9;
    p2 = prev;
    prev = cur;
  }
  return prev[m];
}
/** nota 0..1: palavra curta exige mais (1 som trocado em "uva" pesa mais que em "helicóptero") */
export function nota(a: string, b: string): number {
  const L = Math.max(a.length, b.length);
  const max = L * 0.45;
  const c = custo(a, b, max);
  return c >= 9 ? 0 : Math.max(0, 1 - c / (L * 0.82 + 0.5));
}

/** o que criança mais pede: desempata a favor (pouquinho) */
const COMUNS = new Set(
  ('trampolim cachorro gato cavalo vaca coelho elefante girafa macaco jacare borboleta passaro galinha tubarao baleia dinossauro dragao unicornio fantasma monstro robo sereia carro caminhao aviao helicoptero foguete bicicleta moto trator trem barco onibus castelo casa escorregador piscina ponte escada sorvete chocolate pizza hamburguer morango banana arvore flor estrela boneco guarda_chuva espada canhao coroa televisao computador cadeira tartaruga aranha abelha cobra sapo porco pato pinguim polvo golfinho leao tigre zebra urso coruja morcego fada bruxa pirata princesa bombeiro skate navio disco_voador torre balanco cama mesa sofa bolo pirulito pipoca biscoito maca uva queijo vulcao nuvem arco_iris presente bola chapeu bau escudo martelo livro sol lua peixe rato urso_de_pelucia casa_na_arvore pistola_de_agua arma').split(' '),
);

interface Entrada {
  id: string;
  /** palavra(s) do catálogo, sem acento */
  w: string;
  /** palavra(s) como está escrita no catálogo (com acento) */
  s: string;
  n: number;
}
let VOC: Entrada[] | null = null;
let EXATO: Map<string, Entrada> | null = null;
function voc(): Entrada[] {
  if (VOC) return VOC;
  VOC = [];
  EXATO = new Map();
  const EN = /\b(the|of|with|bear|house|truck|car|ball|horse|dog|cat|cake)\b/;
  for (const c of CONCEPTS)
    for (const raw of c.words) {
      const w = fold(raw);
      if (!w) continue;
      const e: Entrada = { id: c.id, w, s: som(w), n: w.split(' ').length };
      if (EXATO.has(w)) continue;
      EXATO.set(w, e);
      if (e.s.length >= 2 && !EN.test(w)) VOC.push(e);
    }
  return VOC;
}
export function vocabFala(): number {
  return voc().length;
}
/** esquece o índice (o catálogo mudou — só testes) */
export function limpaFala(): void {
  VOC = null;
  EXATO = null;
  cache.clear();
}

export interface Achado {
  id: string;
  /** palavra do catálogo que soou parecida */
  palavra: string;
  nota: number;
}
const cache = new Map<string, Achado[]>();
/** as palavras do catálogo que mais soam como `txt` (uma por conceito), melhores primeiro */
export function parecidas(txt: string, quantas = 6): Achado[] {
  const f = fold(txt);
  if (!f) return [];
  const hit = cache.get(f);
  if (hit) return hit;
  voc();
  const ex = EXATO!.get(f);
  const nt = f.split(' ').length;
  const best = new Map<string, Achado>();
  const put = (id: string, palavra: string, k: number) => {
    const o = best.get(id);
    if (!o || k > o.nota) best.set(id, { id, palavra, nota: k });
  };
  if (ex) {
    // falou a palavra certinha: nem procura parecidas (é o caso comum, e fica instantâneo)
    const out = [{ id: ex.id, palavra: ex.w, nota: 1 }];
    cache.set(f, out);
    return out;
  }
  // formas (plural, diminutivo...) da palavra falada, cada uma como soa
  const forms = nt === 1 ? variants(f, false).map(([v]) => v) : [f];
  const sons = [...new Set(forms.map(som))].filter((x) => x.length >= 2);
  forms.forEach((v, i) => {
    const e = i ? EXATO!.get(v) : undefined;
    if (e) put(e.id, e.w, 0.985);
  });
  for (const e of VOC!) {
    for (let i = 0; i < sons.length; i++) {
      const a = sons[i];
      const L = Math.max(a.length, e.s.length);
      if (Math.abs(a.length - e.s.length) > Math.max(2, L * 0.42)) continue;
      let k = nota(a, e.s) * (i ? 0.97 : 0.995);
      if (k < 0.5) continue;
      if (COMUNS.has(e.id)) k += 0.025;
      if (a[0] === e.s[0]) k += 0.01;
      put(e.id, e.w, Math.min(k, nt > 1 ? 0.98 : 0.985));
    }
  }
  const out = [...best.values()].sort((a, b) => b.nota - a.nota).slice(0, quantas);
  if (cache.size > 3000) cache.clear();
  cache.set(f, out);
  return out;
}

const cacheAdj = new Map<string, [string, number] | null>();
/** adjetivo/verbo/ligação que soa como `w` ("ganti" → "gigante", "tolorido" → "colorido") */
function adjetivo(w: string): [string, number] | null {
  if (w.length < 5) return null;
  const c = cacheAdj.get(w);
  if (c !== undefined) return c;
  const a = som(w);
  let best: [string, number] | null = null;
  for (const v of palavrasConhecidas()) {
    if (v.length < 4 || Math.abs(v.length - w.length) > 3) continue;
    const k = nota(a, som(v));
    if (k > 0.8 && (!best || k > best[1])) best = [v, k];
  }
  if (cacheAdj.size > 3000) cacheAdj.clear();
  cacheAdj.set(w, best);
  return best;
}

export interface Entendido {
  /** frase corrigida (pronta para o gerador) */
  texto: string;
  /** frase como veio (a alternativa escolhida) */
  ouvido: string;
  melhor: Achado | null;
  /** até 3 conceitos diferentes para mostrar em figuras; `texto` = frase com aquele conceito no lugar */
  opcoes: (Achado & { texto: string })[];
  /** certeza alta: cria direto */
  certo: boolean;
}
interface Pedaco {
  i: number;
  n: number;
  k: number;
  txt: string;
  subs?: Achado[];
}
const CERTO = 0.8;
const MIN = 0.62;

function corta(txt: string): { ps: Pedaco[]; nota: number } {
  const toks = fold(txt).split(' ').filter(Boolean).slice(0, 14);
  const known = palavrasConhecidas();
  const N = toks.length;
  // melhor[i] = melhor corte de i até o fim
  const best: { k: number; p: Pedaco | null }[] = new Array(N + 1);
  best[N] = { k: 0, p: null };
  for (let i = N - 1; i >= 0; i--) {
    let b: { k: number; p: Pedaco | null } = { k: -1, p: null };
    for (let n = 1; n <= 3 && i + n <= N; n++) {
      const seg = toks.slice(i, i + n);
      const s = seg.join(' ');
      // todas as palavras já são certas ("gato voador"): juntar para virar OUTRA coisa ("gancho voador") seria roubo
      if (n > 1 && !EXATO!.has(s) && seg.every((w) => known.has(w) || EXATO!.has(w))) continue;
      const cand: Pedaco[] = [];
      if (n === 1 && known.has(s)) cand.push({ i, n, k: 1, txt: s });
      // pedaço só de ligações/enchimento não vira substantivo
      const soLig = seg.every((w) => known.has(w));
      const ach = n === 1 && known.has(s) && !EXATO?.has(s) ? [] : parecidas(s);
      const a0 = ach[0];
      if (a0 && (a0.nota >= 0.985 || (a0.nota >= MIN && !soLig)) && !(n > 1 && (known.has(seg[0]) || known.has(seg[n - 1])) && a0.nota < 0.72)) {
        // juntar palavras custa um pouco, a não ser que o catálogo tenha a frase
        const k = a0.nota * n + (n > 1 ? (a0.nota >= 0.985 ? 0.14 * n : a0.nota >= 0.84 ? 0.2 : -0.12 * (n - 1)) : 0) + 0.06;
        cand.push({ i, n, k, txt: a0.nota >= 0.985 && a0.nota < 1 && n === 1 ? s : a0.palavra, subs: ach });
      }
      if (n === 1 && !cand.length) {
        const ad = adjetivo(s);
        cand.push(ad ? { i, n, k: ad[1] * 0.9, txt: ad[0] } : { i, n, k: 0.2, txt: s });
      }
      for (const p of cand) {
        const k = p.k + best[i + n].k;
        if (k > b.k) b = { k, p };
      }
    }
    best[i] = b;
  }
  const ps: Pedaco[] = [];
  for (let i = 0; i < N; ) {
    const p = best[i].p!;
    ps.push(p);
    i += p.n;
  }
  return { ps, nota: N ? best[0].k / N : 0 };
}

/** escolhe a melhor alternativa do reconhecedor e devolve a frase corrigida + opções */
export function entende(alts: string[]): Entendido {
  voc();
  let melhor: { ps: Pedaco[]; txt: string; k: number; head: Pedaco | null } | null = null;
  const votos = new Map<string, Achado>();
  alts.slice(0, 8).forEach((a, i) => {
    if (!a?.trim()) return;
    const { ps, nota: k0 } = corta(a);
    const head = ps.find((p) => p.subs) ?? null;
    const k = k0 + (head ? 0.35 * head.subs![0].nota : 0) - i * 0.015;
    // quando cada alternativa puxa para um lado, todas entram na lista de opções
    if (head) for (const s of head.subs!) if (!votos.has(s.id) || votos.get(s.id)!.nota < s.nota - i * 0.01) votos.set(s.id, { ...s, nota: s.nota - i * 0.01 });
    if (!melhor || k > melhor.k) melhor = { ps, txt: a, k, head };
  });
  const m = melhor as { ps: Pedaco[]; txt: string; k: number; head: Pedaco | null } | null;
  if (!m) return { texto: '', ouvido: '', melhor: null, opcoes: [], certo: false };
  const frase = (w?: string) => m.ps.map((p) => (w && p === m.head ? w : p.txt)).join(' ');
  // sem nada parecido: mostra as mais próximas mesmo com nota baixa
  const cands = m.head ? [...votos.values()] : m.txt.split(/\s+/).flatMap((w) => (palavrasConhecidas().has(fold(w)) ? [] : parecidas(w, 3)));
  cands.sort((a, b) => b.nota - a.nota);
  if (m.head) {
    const h = m.head.subs![0];
    const at = cands.findIndex((c) => c.id === h.id);
    if (at > 0) cands.unshift(...cands.splice(at, 1));
  }
  const vistos = new Set<string>();
  const opcoes = cands.filter((c) => !vistos.has(c.id) && vistos.add(c.id) && c.nota > 0.5).slice(0, 3).map((c) => ({ ...c, texto: m.head ? frase(c.id === m.head.subs![0].id ? undefined : c.palavra) : c.palavra }));
  const b = m.head?.subs![0] ?? null;
  const rival = m.head?.subs![1]?.nota ?? 0;
  const certo = !!b && (b.nota >= 0.98 || (b.nota >= CERTO && b.nota - rival >= 0.035) || (b.nota >= 0.7 && b.nota - rival >= 0.12));
  return { texto: frase(), ouvido: m.txt.trim(), melhor: b, opcoes, certo };
}
