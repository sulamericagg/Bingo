/* ============================================================
 *  MAPA DO BRASIL NO JOGO — o encaixe que o Ouro Truck conhece (src/games/ouro/mapa.ts): cidades, distâncias e a
 *  viagem aberta com estrada, placas, trevos, casas e bichos.
 * ============================================================ */
import type { Mapa } from '../../games/ouro/mapa';
import type { Jogo, Trajeto } from '../../games/ouro/trajeto';
import { PECA } from '../../3d/road/look';
import { usaAtlas } from '../../3d/road/parceiros';
import type { Solids } from '../../3d/road/solids';
import universo from '../arte/universo.webp';
import { Acontece, type Tipo } from './acontece';
import { CASAS, malhaCasa } from './casario';
import { CIDADES } from './dados';
import { type Escala, Gado, kmReal, viagem } from './index';
import { ANTES, PASSO } from './rota';

/** Livramento é a primeira: é de lá que o motorista novo sai. Só entra cidade com estrada até ela. */
const LIGADAS = [...CIDADES].filter((c) => c.id === 'livramento' || kmReal(['livramento', c.id]) > 0);
/** abertas nesta versão: só entra no mural a cidade cuja viagem foi dirigida de ponta a ponta e vista em foto */
const ABERTAS = ['livramento', 'rosario', 'santamaria', 'poa'];
const L = LIGADAS.filter((c) => ABERTAS.includes(c.id));
/** acontecimentos que já valem (acontece.ts); os outros estão prontos no código e entram na próxima atualização */
const VALE: Tipo[] = ['sinistro', 'quebrado', 'obra', 'blitz'];
const ESCALA: Escala = 20;
const guarda = new Map<number, number>();
const LIVRE = 74;
const O = [0, 0, 0, 0, 0];

export const mapa: Mapa = {
  cidades: L.map((c) => ({ nome: c.nome, uf: c.uf })),
  km(a, b) {
    const k = Math.min(a, b) * 1000 + Math.max(a, b);
    let v = guarda.get(k);
    if (v === undefined) guarda.set(k, (v = Math.round(kmReal([L[a].id, L[b].id]))));
    return v;
  },
  // o mesmo tamanho que a rota terá: a escala mais os dois pátios
  dirige: (km) => Math.round((km / ESCALA + 0.7) * 10) / 10,
  abre(job, s): Trajeto & { vida(): Acontece | null; outdoors(): { s: number; lado: 1 | -1; i: number }[] } {
    usaAtlas(universo);
    const { rota, road, look, lugares } = viagem([L[job.from].id, L[job.to].id], ESCALA, s, job.seed);
    let gado: Gado | null = null;
    let vida: Acontece | null = null;
    let quem: Jogo['eu'] | null = null;
    let duros: Solids | null = null;
    const em = (A: Float32Array) => (q: number) => {
      const x = Math.max(0, Math.min(A.length - 1.001, (q + ANTES) / PASSO));
      const i = Math.floor(x);
      return A[i] + (A[i + 1] - A[i]) * (x - i);
    };
    return {
      road,
      lugar: {
        L: rota.L,
        y: em(rota.Y),
        k: em(rota.K),
        rios: rota.pontes.map((b) => (b.s0 + b.s1) / 2),
        regiao: (q) => (rota.bio(q) === 'pampa' ? 'campanha' : rota.bio(q) === 'araucaria' ? 'serra' : 'outra'),
      },
      limite(q) {
        if (q < 132 || q > rota.L - 104 || vida?.lento(q)) return 40;
        for (const p of rota.pontos) if ((p.tipo === 'cidade' || p.tipo === 'passa') && Math.abs(p.s - q) < 210) return 60;
        // na curva fechada a placa manda reduzir antes de entrar: 80 num raio de 145 m vira o caminhão carregado
        for (const c of rota.curvas) if (q > c.s0 - 70 && q < c.s1 + 10) return c.r < 120 ? 40 : 60;
        return 80;
      },
      falta: (q) => Math.max(0, (rota.total - rota.km(q)) / 1000),
      ar: (q) => look.ar(q) / 0.6,
      solidos(p) {
        duros = p;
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
        vida = new Acontece(cena, land, road, look, gado, nivel, jogo, VALE, () => duros);
        quem = jogo.eu;
        road.foco(s);
      },
      anda: (q) => road.foco(q),
      quadro(cam, dt, q, t) {
        vida?.update(dt, t, quem?.() ?? { s: q, lat: 0, v: 0 }, cam.position);
        gado?.update(cam, dt, q, t);
      },
      avisos: (q) => vida?.avisos(q) ?? [],
      comunica() {
        const s = vida?.pede(quem?.() ?? { s: -1e9, lat: 0, v: 0 });
        return s === undefined || s === null ? null : { br: rota.rodovia(s), km: Math.round(rota.km(s) / 1000) };
      },
      chama: () => vida?.chama(),
      /** o que está acontecendo (conferência) */
      vida: () => vida,
      outdoors: () => lugares.outdoors,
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
