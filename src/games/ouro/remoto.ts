/* AJUSTE À DISTÂNCIA — só números, textos e liga/desliga, nunca código. O servidor manda (server/ouro-config.ts), o
 * aplicativo confere campo a campo e guarda uma cópia (src/ouro-app/servidor.ts). Sem internet valem a cópia ou o de
 * fábrica. Campo novo: ponha o valor de fábrica em FABRICA e a linha em `le`. Os dois lados usam este arquivo. */
import { ESTADOS, type Quatro } from './precos-anp';

export interface Remoto {
  /** comboio com amigos ligado */
  online: boolean;
  /** acontecimentos da estrada (obra, sinistro, comando) ligados (src/ouro-app/brasil/mapa.ts) */
  evento: boolean;
  /** carros na pista: 1 = o de sempre */
  transito: number;
  /** quanto o sinistro aparece: 1 = o de sempre, 0 = nunca, 2 = o dobro */
  sinistro: number;
  /** quanto o frete paga: 1 = o de sempre */
  frete: number;
  /** força do efeito de tela (brilho e borda escura): 1 = o de sempre, 0 = sem */
  efeito: number;
  /** recado no menu; vazio = nenhum */
  aviso: { id: string; texto: string };
  /** código (versao.json) mais antigo que ainda serve; abaixo dele o menu pede para atualizar */
  minimo: number;
  /** preço do combustível por estado, quando o dono quer outro que não o da ANP (precos.ts): S10, S500, gasolina, etanol; 0 = o da ANP */
  precos: Record<string, Quatro>;
}
export const FABRICA: Remoto = { online: true, evento: true, transito: 1, sinistro: 1, frete: 1, efeito: 1, aviso: { id: '', texto: '' }, minimo: 0, precos: {} };

/** o que veio de fora vira ajuste válido; campo que falta ou não presta fica com o de fábrica */
export function le(o: unknown): Remoto {
  const j = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  const sim = (k: 'online' | 'evento'): boolean => (typeof j[k] === 'boolean' ? (j[k] as boolean) : FABRICA[k]);
  const num = (k: 'transito' | 'sinistro' | 'frete' | 'efeito' | 'minimo', a: number, b: number): number => {
    const v = j[k];
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : FABRICA[k];
  };
  const a = (j.aviso && typeof j.aviso === 'object' ? j.aviso : {}) as Record<string, unknown>;
  const txt = (v: unknown, n: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, n) : '');
  const precos: Record<string, Quatro> = {};
  const pj = (j.precos && typeof j.precos === 'object' ? j.precos : {}) as Record<string, unknown>;
  for (const uf of Object.keys(ESTADOS)) {
    const q = pj[uf];
    if (!Array.isArray(q)) continue;
    // fora de R$ 1 a R$ 30 é erro de digitação: vale o da ANP
    const v = [0, 1, 2, 3].map((i) => (typeof q[i] === 'number' && q[i] >= 1 && q[i] <= 30 ? Math.round(q[i] * 100) / 100 : 0)) as Quatro;
    if (v.some(Boolean)) precos[uf] = v;
  }
  return {
    precos,
    online: sim('online'),
    evento: sim('evento'),
    transito: num('transito', 0.3, 1.5),
    sinistro: num('sinistro', 0, 3),
    frete: num('frete', 0.5, 3),
    efeito: num('efeito', 0, 1.5),
    aviso: { id: txt(a.id, 24), texto: txt(a.texto, 160) },
    // número absurdo é erro de digitação: não tranca ninguém
    minimo: typeof j.minimo === 'number' && j.minimo > 9999 ? 0 : Math.floor(num('minimo', 0, 9999)),
  };
}
let cur = FABRICA;
export const remoto = (): Remoto => cur;
export const usaRemoto = (r: Remoto): void => void (cur = r);
