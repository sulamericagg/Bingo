/* ============================================================
 *  MAPA DO BRASIL NO JOGO — o encaixe que o Ouro Truck conhece (src/games/ouro/mapa.ts): cidades, distâncias e a
 *  viagem aberta com estrada, placas, trevos, casas e bichos.
 * ============================================================ */
import type { Mapa } from '../../games/ouro/mapa';
import type { Jogo, Trajeto } from '../../games/ouro/trajeto';
import { PECA } from '../../3d/road/look';
import { Acontece } from './acontece';
import { CASAS, malhaCasa } from './casario';
import { CIDADES } from './dados';
import { type Escala, Gado, kmReal, viagem } from './index';

export { caminho } from './rota';

/** abertas nesta versão, por região. Livramento é a primeira: é de lá que o motorista novo sai.
 *  O número da cidade fica gravado no jogo salvo: cidade nova só entra NO FIM da lista (a região dela diz onde fica). */
const ABERTAS: [string, number][] = [
  ...['livramento', 'rosario', 'santamaria', 'poa', 'saogabriel', 'santacruz', 'cruzalta', 'passofundo', 'erechim', 'osorio'].map((c) => [c, 0] as [string, number]),
  ...['tubarao', 'floripa', 'itajai', 'joinville', 'chapeco', 'portouniao'].map((c) => [c, 0] as [string, number]),
  ...['curitiba', 'pontagrossa', 'irati', 'beltrao', 'cascavel', 'platina'].map((c) => [c, 0] as [string, number]),
  // Transamazônica: região à parte, sem estrada aberta até o Sul
  ...['altamira', 'medicilandia', 'uruara', 'ruropolis', 'itaituba', 'jacareacanga', 'pacaja', 'novorep', 'maraba'].map((c) => [c, 1] as [string, number]),
];
export const CIDADES_ABERTAS = ABERTAS.map(([id]) => id);
const L = ABERTAS.map(([id]) => CIDADES.find((c) => c.id === id)!);
/** acontecimentos de beira de estrada (acontece.ts): prontos no código, entram na próxima atualização */
const ACONTECE = false;
const ESCALA: Escala = 20;
const guarda = new Map<number, number>();
const LIVRE = 74;
const O = [0, 0, 0, 0, 0];

export const mapa: Mapa = {
  cidades: L.map((c) => ({ nome: c.nome, uf: c.uf })),
  regiao: (i) => ABERTAS[i]?.[1] ?? 0,
  km(a, b) {
    const k = Math.min(a, b) * 1000 + Math.max(a, b);
    let v = guarda.get(k);
    if (v === undefined) guarda.set(k, (v = Math.round(kmReal([L[a].id, L[b].id]))));
    return v;
  },
  // o mesmo tamanho que a rota terá: a escala mais os dois pátios
  dirige: (km) => Math.round((km / ESCALA + 0.7) * 10) / 10,
  abre(job, s): Trajeto {
    const { rota, road, look, lugares } = viagem([L[job.from].id, L[job.to].id], ESCALA, s, job.seed);
    let gado: Gado | null = null;
    let vida: Acontece | null = null;
    let quem: Jogo['eu'] | null = null;
    return {
      road,
      limite(q) {
        if (q < 132 || q > rota.L - 104) return 40;
        for (const p of rota.pontos) if ((p.tipo === 'cidade' || p.tipo === 'passa') && Math.abs(p.s - q) < 210) return 60;
        // na curva fechada a placa manda reduzir antes de entrar: 80 num raio de 145 m vira o caminhão carregado
        for (const c of rota.curvas) if (q > c.s0 - 70 && q < c.s1 + 10) return c.r < 120 ? 40 : 60;
        return 80;
      },
      falta: (q) => Math.max(0, (rota.total - rota.km(q)) / 1000),
      ar: (q) => look.ar(q) / 0.6,
      solidos(p) {
        const meio = CASAS.map((_, i) => {
          const g = malhaCasa(i, 2);
          g.computeBoundingBox();
          const b = g.boundingBox!;
          return [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, (b.max.x - b.min.x) / 2 - 0.6, (b.max.z - b.min.z) / 2 - 0.6];
        });
        look.construcoes((tree, q, lat, tam, giro = 0) => {
          // a mesma conta de quem planta (roadside.ts); além do mato ninguém chega
          if (tree < PECA || Math.abs(lat) > LIVRE + 12) return;
          road.sample(q, O);
          const [cx, cz, w, l] = meio[tree - PECA];
          const yaw = O[3] + giro;
          const c = Math.cos(yaw);
          const n = Math.sin(yaw);
          p.add(O[0] + Math.cos(O[3]) * lat + (c * cx + n * cz) * tam, O[2] - Math.sin(O[3]) * lat + (c * cz - n * cx) * tam, yaw, w * tam, l * tam, q);
        });
      },
      *passos(a, b, g, casas) {
        yield* casas.steps(a, b, g);
        yield* lugares.extra(a, b, g);
      },
      mundo(land, cena, nivel, jogo) {
        lugares.land = land;
        gado = new Gado(cena, road, look, nivel);
        if (ACONTECE) vida = new Acontece(cena, land, road, look, gado, nivel, jogo);
        quem = jogo.eu;
        road.foco(s);
      },
      anda: (q) => road.foco(q),
      quadro(cam, dt, q, t) {
        vida?.update(dt, t, quem?.() ?? { s: q, lat: 0, v: 0 });
        gado?.update(cam, dt, q, t);
      },
      shift(dx, dz) {
        gado?.shift();
        vida?.shift(dx, dz);
      },
      fecha() {
        vida?.dispose();
        vida = null;
        gado?.dispose();
        gado = null;
      },
    };
  },
};
