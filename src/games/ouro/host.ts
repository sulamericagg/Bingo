/* ============================================================
 *  OURO TRUCK — QUEM HOSPEDA O JOGO. O jogo roda dentro do Bloop World e também sozinho, em aplicativo próprio.
 *  Tudo que vem de fora (identidade, rostos, carteira, vídeo com prêmio, amigos) passa por aqui e só por aqui.
 *    Bloop World:        useHost(bloop)   em host-bloop.ts
 *    aplicativo próprio: useHost({...})   com os personagens realistas
 *  Sem ninguém chamar useHost, vale o básico: sem internet, sem vídeo, rosto simples. O jogo inteiro funciona.
 * ============================================================ */
import type { Object3D } from 'three';

export interface Who {
  id: string;
  name: string;
  /** visual da pessoa, no elenco de quem hospeda */
  skin: string;
}
/** corpo inteiro: origem no chão, frente para +z, em metros */
export interface Body {
  root: Object3D;
  act(a: 'parado' | 'andar' | 'digitar' | 'sentar' | 'falar'): void;
  tick(dt: number): void;
  dispose(): void;
}
/** elenco: ÚNICO lugar de onde sai uma pessoa. Devolve um elemento quadrado de `size` px */
export interface Cast {
  /** eu */
  me(size: number): HTMLElement;
  /** monta a foto de perfil sob medida dentro de `el`; sem isto, a foto é a do personagem */
  editaFoto?(el: HTMLElement): void;
  /** outro jogador */
  player(skin: string, size: number): HTMLElement;
  /** quantos personagens prontos existem (0 … people-1) */
  people: number;
  /** qual deles é o jogador; −1 = nenhum. Nunca aparece para contratar */
  mine(): number;
  /** guarda a escolha do jogador; nulo = aqui não se escolhe */
  pick: ((n: number) => void) | null;
  /** motorista contratado; `n` é o número do personagem */
  driver(n: number, size: number): HTMLElement;
  /** gente do escritório */
  staff(role: 'secretaria' | 'mecanico' | 'contador', size: number): HTMLElement;
  /** nome próprio do personagem; sem isto, o nome é sorteado */
  name?(n: number): string;
  /** corpo para andar no escritório; sem isto, ninguém aparece lá */
  /** ordem da grade de escolha de cada sexo, e de que sexo é cada um */
  grade?: { lista(sexo: 'm' | 'f'): number[]; sexo(n: number): 'm' | 'f' };
  /** a pessoa grande em 3D dentro de `el`; avisa quando a de número `n` apareceu */
  palco?(el: HTMLElement, leve: boolean, pronto: (n: number) => void): Promise<{ mostra(n: number): void; fecha(): void }>;
  body?(who: number | 'secretaria' | 'mecanico' | 'contador'): Promise<Body | null>;
}
export interface Host {
  cast: Cast;
  /** jogador da rede; nulo = sem internet */
  who(): Promise<Who | null>;
  /** endereço de WebSocket de um caminho da API */
  ws(path: string): string;
  /** vídeo com prêmio; nulo = não tem */
  ad: { ready(): boolean; show(): Promise<boolean> } | null;
  /** troca de moedas da casa por dinheiro do jogo; nulo = não tem */
  coins: { have(): number; spend(n: number): boolean; icon: string } | null;
  /** aviso no celular quando uma viagem de funcionário acaba; nulo = não tem. `plan` troca a lista inteira */
  remind: { ask(): Promise<boolean>; plan(list: { at: number; title: string; body: string }[]): void } | null;
  /** amigos; nulo = não tem */
  friends: { call(): void; strip(el: HTMLElement): void } | null;
}
const TONE = ['#f2c9a0', '#d9a06b', '#a8693c', '#74432a', '#e8b58a'];
const HAIR = ['#2a1c14', '#5b3a1e', '#8d8d92', '#b5651d', '#141414'];
const HAT = ['#c8322a', '#1f5fa8', '#e0a01c', '#2f8a4a', ''];
/** rosto simples desenhado aqui mesmo, até o elenco de verdade entrar */
function plain(n: number, size: number): HTMLElement {
  const e = document.createElement('span');
  const p = <T>(l: T[], k: number): T => l[(Math.abs(Math.floor(n / k)) + k) % l.length];
  const [skin, hair, hat] = [p(TONE, 1), p(HAIR, 7), p(HAT, 31)];
  e.style.cssText = `display:block;width:${size}px;height:${size}px`;
  e.innerHTML = `<svg viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true"><path d="M5 40c1-9 7-12 15-12s14 3 15 12z" fill="#2c4a63"/><path d="M16 24h8v7a4 4 0 0 1-8 0z" fill="${skin}"/><ellipse cx="20" cy="17.5" rx="8" ry="9.5" fill="${skin}"/><path d="M11.6 17C11 9 15 6 20 6s9 3 8.400 11c-1-4-3-6-8.400-6s-7.400 2-8.400 6z" fill="${hair}"/>${hat ? `<path d="M11 12.500C11.500 6 15.500 4 20 4s8.500 2 9 8.500z" fill="${hat}"/><path d="M10 12.200h21.500c1 1.600-1 2-3 2H12c-1.500 0-2.500-.8-2-2z" fill="${hat}"/>` : ''}<circle cx="16.800" cy="17.800" r="1.100" fill="#1d1510"/><circle cx="23.200" cy="17.800" r="1.100" fill="#1d1510"/><path d="M16.800 22.200q3.200 2.300 6.400 0" fill="none" stroke="#7a3f2a" stroke-width="1.200" stroke-linecap="round"/></svg>`;
  return e;
}
const hash = (s: string): number => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const MINE = 'bw-ouro-eu';
const saved = (): number => {
  try {
    return Number(localStorage.getItem(MINE) ?? -1);
  } catch {
    return -1;
  }
};
const store = (n: number): void => {
  try {
    localStorage.setItem(MINE, String(n));
  } catch {
    /* sem espaço */
  }
};
let cur: Host = {
  cast: { people: 24, mine: saved, pick: store, me: (z) => plain(Math.max(0, saved()), z), player: (s, z) => plain(hash(s), z), driver: plain, staff: (r, z) => plain(r === 'mecanico' ? 64 : r === 'contador' ? 127 : 4, z) },
  who: () => Promise.resolve(null),
  ws: (p) => p,
  ad: null,
  coins: null,
  remind: null,
  friends: null,
};
export const host = (): Host => cur;
export const useHost = (h: Partial<Host>): void => void (cur = { ...cur, ...h });
