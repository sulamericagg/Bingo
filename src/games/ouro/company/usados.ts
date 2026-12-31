/* ============================================================
 *  OURO TRUCK — CAMINHÕES USADOS (lógica pura): valor de tabela, defeitos, anúncios que mudam com os dias, comprar e
 *  vender. O preço sai sempre das mesmas contas, e vender rende menos do que qualquer jeito de comprar e consertar
 *  (prova em scripts/dev/ouro-usados.ts): não existe lucro parado.
 *    anuncios(s)   comprar(s, a)   venda(caminhao)   ficou(caminhao) = defeito que gasta a cada viagem
 * ============================================================ */
import { t } from '../../../i18n';
import { rng } from '../freight';
import type { Slot } from '../save';
import { newWear, PARTS, wearOf, WHEELS, type Wear } from '../wear';
import { holder, repairCost, spareCost, companyLevel } from './staff';
import { addTruck, ENGINE, MODELS, type Defeito, type DefK, type Owned } from './trucks';

/* ------------------------------ defeitos ------------------------------ */
/** conserto, em fração do caminhão novo */
const CUSTO: Record<DefK, number> = { motor: 0.07, cambio: 0.06, chassi: 0.08, ferrugem: 0.04, ar: 0.02, eletrica: 0.02, radiador: 0.025, km: 0 };
const TIPOS = Object.keys(CUSTO) as DefK[];
export const defNome = (k: DefK): string =>
  ({
    motor: t('ouro.us.motor', 'Motor queimando óleo'), cambio: t('ouro.us.cambio', 'Câmbio arranhando'), chassi: t('ouro.us.chassi', 'Chassi trincado e soldado'), ferrugem: t('ouro.us.ferrugem', 'Ferrugem embaixo da cabine'),
    ar: t('ouro.us.ar', 'Freio vazando ar'), eletrica: t('ouro.us.eletrica', 'Fiação remendada'), radiador: t('ouro.us.radiador', 'Radiador furado'), km: t('ouro.us.km', 'Quilometragem voltada'),
  })[k];
/** o que ele faz enquanto não for consertado */
export const defFaz = (k: DefK): string =>
  ({
    motor: t('ouro.us.motorP', 'Gasta motor e óleo a cada viagem'), cambio: t('ouro.us.cambioP', 'Gasta motor e suspensão a cada viagem'), chassi: t('ouro.us.chassiP', 'Gasta suspensão e pneu a cada viagem'), ferrugem: t('ouro.us.ferrugemP', 'Come o tanque e derruba o valor'),
    ar: t('ouro.us.arP', 'Gasta freio a cada viagem'), eletrica: t('ouro.us.eletricaP', 'Gasta o alternador a cada viagem'), radiador: t('ouro.us.radiadorP', 'Perde água a cada viagem'), km: t('ouro.us.kmP', 'Rodou mais do que o painel mostra'),
  })[k];
/** a desculpa do vendedor: quem lê com atenção desconfia */
const fala = (k: DefK | ''): string =>
  ({
    '': t('ouro.us.f0', 'Caminhão de família, só pegar e trabalhar.'), motor: t('ouro.us.f1', 'Solta uma fumacinha azul de manhã, mas é normal.'), cambio: t('ouro.us.f2', 'A terceira marcha tem um jeitinho de entrar.'), chassi: t('ouro.us.f3', 'Já foi reforçado por baixo, ficou até melhor.'),
    ferrugem: t('ouro.us.f4', 'Trabalhou no litoral, mas sempre lavado.'), ar: t('ouro.us.f5', 'De manhã demora um pouco para encher o ar.'), eletrica: t('ouro.us.f6', 'O painel pisca de vez em quando, é mau contato.'), radiador: t('ouro.us.f7', 'Leve sempre um galão de água, por garantia.'),
    km: t('ouro.us.f8', 'Pouco rodado, nem parece a idade que tem.'),
  })[k];
export const custoDef = (o: Pick<Owned, 'm'>, k: DefK): number => Math.round((spareCost(o.m) * CUSTO[k]) / 50) * 50;
export const custoDefs = (o: Pick<Owned, 'm' | 'def'>): number => (o.def ?? []).reduce((n, d) => n + custoDef(o, d.k), 0);
/** cada viagem com defeito cobra o seu. O que estava escondido aparece. Devolve o que o motorista acabou de descobrir */
export function ficou(o: Owned): DefK[] {
  const w = wearOf(o);
  const tira = (p: 'motor' | 'radiador' | 'alternador' | 'tanque' | 'suspensao', n: number) => (w[p] = Math.max(0, w[p] - n));
  const roda = (p: 'freio' | 'pneu', n: number) => (w[p] = w[p].map((v) => Math.max(0, v - n)));
  const novos: DefK[] = [];
  for (const d of o.def ?? []) {
    if (!d.v) novos.push(d.k);
    d.v = true;
    if (d.k === 'motor') (tira('motor', 14), (w.oleo = Math.max(0, w.oleo - 0.2)));
    else if (d.k === 'cambio') (tira('motor', 6), tira('suspensao', 6));
    else if (d.k === 'chassi') (tira('suspensao', 14), roda('pneu', 5));
    else if (d.k === 'ferrugem') tira('tanque', 6);
    else if (d.k === 'ar') roda('freio', 10);
    else if (d.k === 'eletrica') tira('alternador', 14);
    else if (d.k === 'radiador') (tira('radiador', 12), (w.agua = Math.max(0, w.agua - 0.25)));
  }
  return novos;
}

/* ------------------------------ valor ------------------------------ */
const redondo = (n: number): number => Math.round(n / 50) * 50;
/** tabela: quanto vale um igual, com esta quilometragem, em bom estado */
export const tabela = (o: Pick<Owned, 'm' | 'km' | 'eng'>): number => redondo(spareCost(o.m) * Math.max(0.3, 0.88 - (o.km ?? 0) / 1_400_000) + 0.4 * ENGINE[o.eng]);
/** quanto a loja paga agora: 80% da tabela, menos o que falta consertar */
export const venda = (o: Owned): number => Math.max(500, redondo(0.8 * tabela(o) - repairCost(o) - custoDefs(o)));
export type NaoVende = '' | 'unico' | 'seu' | 'rua';
export function vende(s: Slot, o: Owned): NaoVende {
  if (s.fleet.length < 2) return 'unico';
  const w = holder(s, o);
  return w === 'eu' ? 'seu' : w ? 'rua' : '';
}
/** vende e devolve quanto entrou (0 = não pode) */
export function vender(s: Slot, o: Owned): number {
  const i = s.fleet.indexOf(o);
  if (i < 0 || vende(s, o)) return 0;
  const n = venda(o);
  s.fleet.splice(i, 1);
  if (s.cur > i) s.cur--;
  s.money += n;
  return n;
}
/** conserta um defeito (o dinheiro já saiu) */
export function sara(o: Owned, k: DefK): void {
  o.def = (o.def ?? []).filter((d) => d.k !== k);
}

/* ------------------------------ anúncios ------------------------------ */
export interface Anuncio {
  id: string;
  m: string;
  /** o que o painel mostra e o que ele rodou mesmo */
  km: number;
  kmR: number;
  ano: number;
  cor: string;
  wear: Wear;
  def: Defeito[];
  preco: number;
  /** quem vende e o que diz */
  dono: string;
  fala: string;
  /** dias que ainda fica */
  dias: number;
  /** já passou pela vistoria */
  visto: boolean;
}
export const VISTORIA = 350;
export const vistoriaDe = (s: Slot): number => (companyLevel(s.co.xp) >= 3 ? 0 : VISTORIA);
/** de quantos em quantos dias cada anúncio troca */
const FICA = [3, 4, 5, 3, 6];
/** faixa de modelo de cada lugar, do mais barato ao mais caro */
const FAIXA: [number, number][] = [[0, 2], [1, 4], [3, 6], [0, 4], [2, 6]];
const DONOS = ['Seu Nestor', 'Dona Zilda', 'Transportes Lambari', 'Garagem do Olavo', 'Seu Quinca', 'Viação Tucumã', 'Dona Iracema', 'Pátio Boa Troca', 'Seu Amadeu', 'Frota Marreco'];
const CORES = ['#f4f1e8', '#b3201c', '#1c4fb0', '#14442f', '#9aa3ac', '#8a3a1e', '#e8a01c', '#2f7fcf', '#17181b', '#d9cfae'];
export const lugares = (s: Slot): number => 3 + (companyLevel(s.co.xp) >= 2 ? 1 : 0) + (companyLevel(s.co.xp) >= 6 ? 1 : 0);
function anuncio(s: Slot, i: number): Anuncio {
  const P = FICA[i];
  const n = Math.floor((s.day + i * 2) / P);
  const R = rng((((s.born ?? 77) % 100_000) * 31 + i * 7907 + n * 104_729) % 2_000_000_000 + 1);
  for (let k = 0; k < 4; k++) R();
  const L = [...MODELS].sort((a, b) => spareCost(a.id) - spareCost(b.id));
  const [a, b] = FAIXA[i];
  const m = L[a + Math.floor(R() * (Math.min(b, L.length) - a))].id;
  const kmR = Math.round((90_000 + R() ** 0.8 * 760_000) / 100) * 100 + Math.floor(R() * 100);
  // quanto mais rodado, mais gasto; e sempre um pouco de sorte
  const bom = Math.max(28, 96 - (kmR / 850_000) * 42 - R() * 22);
  const p = (k = 24) => Math.round(Math.max(18, Math.min(100, bom + (R() - 0.5) * k)));
  const w = newWear();
  for (const q of PARTS) w[q] = p();
  for (let e = 0; e < WHEELS; e += 2) {
    const [f, u] = [p(), p(34)];
    w.freio[e] = w.freio[e + 1] = f;
    w.pneu[e] = w.pneu[e + 1] = u;
  }
  w.agua = 0.5 + R() * 0.5;
  w.oleo = 0.45 + R() * 0.5;
  // de nenhum a três defeitos; metade das vezes o vendedor conta
  const def: Defeito[] = [];
  const q = R();
  const quantos = q < 0.3 ? 0 : q < 0.68 ? 1 : q < 0.92 ? 2 : 3;
  while (def.length < quantos) {
    const k = TIPOS[Math.floor(R() * TIPOS.length)];
    if (def.some((d) => d.k === k)) continue;
    def.push({ k, v: k !== 'km' && R() < 0.45 });
  }
  const km = def.some((d) => d.k === 'km') ? Math.round(kmR * (0.45 + R() * 0.2)) : kmR;
  const o = { id: 0, m, km, eng: 0, wear: w, def } as unknown as Owned;
  const T = tabela(o);
  const ped = T * (0.97 + R() * 0.13) - 0.9 * repairCost(o) - def.reduce((c, d) => c + custoDef(o, d.k) * (d.v ? 0.9 : 0.25), 0);
  const id = `${i}.${n}`;
  const visto = !!s.co.vist?.includes(id);
  const esconde = def.find((d) => !d.v);
  if (visto) for (const d of def) d.v = true;
  return {
    id, m, km, kmR, wear: w, def, preco: redondo(Math.max(0.35 * T, ped)), ano: 2026 - Math.max(1, Math.round(km / 95_000 + R() * 2)),
    cor: CORES[Math.floor(R() * CORES.length)], dono: DONOS[Math.floor(R() * DONOS.length)], fala: fala(esconde?.k ?? ''), dias: P - ((s.day + i * 2) % P), visto,
  };
}
/** o que está à venda hoje, menos o que já é seu */
export const anuncios = (s: Slot): Anuncio[] => Array.from({ length: lugares(s) }, (_, i) => anuncio(s, i)).filter((a) => !s.co.usad?.includes(a.id));
const guarda = (l: string[] | undefined, id: string): string[] => [...(l ?? []).slice(-11), id];
/** o mecânico olha: paga e passa a ver tudo. Falso = faltou dinheiro */
export function vistoria(s: Slot, a: Anuncio): boolean {
  const n = vistoriaDe(s);
  if (a.visto) return true;
  if (s.money < n) return false;
  s.money -= n;
  s.co.vist = guarda(s.co.vist, a.id);
  return true;
}
/** compra: o preço e o estado vêm do anúncio de hoje, nunca da tela. Nulo = saiu do ar ou faltou dinheiro */
export function comprar(s: Slot, id: string): Owned | null {
  const a = anuncios(s).find((q) => q.id === id);
  if (!a || s.money < a.preco) return null;
  s.money -= a.preco;
  s.co.usad = guarda(s.co.usad, id);
  const o = addTruck(s, a.m);
  Object.assign(o.look, { body: a.cor, livery: 'liso', finish: 'brilho' });
  o.wear = a.wear;
  o.km = a.kmR;
  o.def = a.def;
  o.dirt = 0.45;
  o.pago = a.preco;
  return o;
}
