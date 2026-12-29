/* ============================================================
 *  OURO TRUCK — AQUAPLANAGEM (lógica pura; teste: scripts/dev/clima-sim.mjs; fontes: docs/OURO-CLIMA.md).
 *  Horne (NASA): a velocidade em que a água levanta o pneu cresce com a raiz da pressão. Para caminhão
 *  (Horne, Yager e Ivey, 1986): V(mph) = 7,95 · √(p / FAR), p em psi e FAR = largura ÷ comprimento da marca do
 *  pneu no chão. Vazio, a marca encurta, a FAR sobe e a velocidade cai muito. Sulco novo escoa e segura mais.
 * ============================================================ */
const cl = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const ss = (a: number, b: number, x: number): number => {
  const t = cl((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** pressão de pneu de estrada (psi) */
export const PSI = 100;
/** marca do pneu: carga de 0 (nada em cima) a 1 (no limite do eixo) */
export const far = (carga: number): number => 2.6 - 1.2 * cl(carga);
/** água (mm) que o asfalto e o sulco ainda engolem sem o pneu levantar */
export const engole = (sulco: number): number => 2 + 1.6 * cl(sulco);
export interface Roda {
  /** peso no eixo, 0..1 do limite */
  carga: number;
  /** 0 careca … 1 novo */
  sulco: number;
  /** altura da água na trilha da roda (mm) */
  agua: number;
  psi?: number;
}
/** velocidade (km/h) em que este eixo começa a boiar; Infinity = não há água para isso */
export function critica(o: Roda): number {
  if (o.agua <= engole(o.sulco)) return Infinity;
  const liso = 7.95 * Math.sqrt((o.psi ?? PSI) / far(o.carga)) * 1.609;
  return liso * (1 + 0.3 * cl(o.sulco)) * (1 + 0.1 * cl((6 - o.agua) / 4));
}
/** solto: 0 agarrado … 1 boiando · perto: 0..1, o aviso que cresce antes de soltar */
export function plana(kmh: number, o: Roda): { solto: number; perto: number } {
  const v = critica(o);
  if (v === Infinity) return { solto: 0, perto: 0 };
  const k = ss(0, 1.4, o.agua - engole(o.sulco));
  return { solto: ss(v, v * 1.2, kmh) * k, perto: ss(v * 0.85, v, kmh) * k };
}
export interface Conjunto {
  frente: number;
  tracao: number;
  carreta: number;
  perto: number;
}
/** os três grupos de eixo. carga 0 vazio … 1 cheio; pneus 0..100 (wear.ts: os dois primeiros são os da frente) */
export function conjunto(kmh: number, carga: number, engatada: boolean, pneu: number[], agua: number, saida: Conjunto): Conjunto {
  const media = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
  const sul = (n: number) => cl((n - 15) / 60);
  const f = plana(kmh, { carga: 0.8 + 0.1 * carga, sulco: sul(media(pneu.slice(0, 2))), agua });
  const t = plana(kmh, { carga: 0.32 + 0.63 * carga, sulco: sul(media(pneu.slice(2))), agua });
  const c = engatada ? plana(kmh, { carga: 0.18 + 0.77 * carga, sulco: sul(media(pneu)), agua }) : f;
  saida.frente = f.solto;
  saida.tracao = t.solto;
  saida.carreta = engatada ? c.solto : 0;
  saida.perto = Math.max(f.perto, t.perto, c.perto);
  return saida;
}
