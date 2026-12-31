/* ============================================================
 *  MAPA DO BRASIL NO JOGO — o encaixe que o Ouro Truck conhece (src/games/ouro/mapa.ts): cidades, distâncias e a
 *  viagem aberta com estrada, placas, trevos, casas e bichos.
 * ============================================================ */
import { remoto } from '../../games/ouro/remoto';
import type { Mapa } from '../../games/ouro/mapa';
import type { Jogo, Trajeto } from '../../games/ouro/trajeto';
import { PECA } from '../../3d/road/look';
import { usaAtlas } from '../../3d/road/parceiros';
import type { Solids } from '../../3d/road/solids';
import universo from '../arte/universo.webp';
import { Acontece, type Tipo } from './acontece';
import { Balsa, Terra } from './amazonia';
import { CASAS, malhaCasa } from './casario';
import { CIDADES } from './dados';
import { PAINEL } from './letreiro';
import { type Escala, Gado, kmReal, viagem } from './index';
import { Resgates } from './resgate-vivo';
import { ANTES, PASSO } from './rota';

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
/** acontecimentos que já valem (acontece.ts); os outros estão prontos no código e entram na próxima atualização */
const VALE: Tipo[] = ['sinistro', 'quebrado', 'obra', 'blitz'];
/** o ajuste à distância pode desligar tudo, ou só o sinistro */
const vale = (): Tipo[] => (remoto().evento ? VALE.filter((q) => q !== 'sinistro' || remoto().sinistro > 0) : []);
const ESCALA: Escala = 20;
const guarda = new Map<number, number>();
const LIVRE = 74;
const O = [0, 0, 0, 0, 0];

export const mapa: Mapa = {
  cidades: L.map((c) => ({ nome: c.nome, uf: c.uf, x: c.lon, y: c.lat })),
  regiao: (i) => ABERTAS[i]?.[1] ?? 0,
  // os trechos que apresentam cada região: barro, ponte de tábua e balsa lá; mar e serra aqui
  vitrine: ([['medicilandia', 'uruara'], ['ruropolis', 'itaituba'], ['uruara', 'ruropolis'], ['uruara', 'medicilandia'], ['floripa', 'itajai'], ['poa', 'osorio'], ['joinville', 'curitiba'], ['santamaria', 'rosario']] as const).map(([a, b]) => [CIDADES_ABERTAS.indexOf(a), CIDADES_ABERTAS.indexOf(b)]),
  km(a, b) {
    const k = Math.min(a, b) * 1000 + Math.max(a, b);
    let v = guarda.get(k);
    if (v === undefined) guarda.set(k, (v = Math.round(kmReal([L[a].id, L[b].id]))));
    return v;
  },
  // o mesmo tamanho que a rota terá: a escala mais os dois pátios
  dirige: (km) => Math.round((km / ESCALA + 0.7) * 10) / 10,
  abre(job, s): Trajeto & { resumo(): { terra: number; balsas: number; pontes: number; madeira: number }; vida(): Acontece | null; resgates(): Resgates | null; outdoors(): { s: number; lado: 1 | -1; i: number }[] } {
    usaAtlas(universo);
    const { rota, road, look, lugares } = viagem([L[job.from].id, L[job.to].id], ESCALA, s, job.seed);
    let gado: Gado | null = null;
    let vida: Acontece | null = null;
    let resg: Resgates | null = null;
    let quem: Jogo['eu'] | null = null;
    let terra: Terra | null = null;
    let dono: Jogo | null = null;
    const balsas = road.todasPontes.filter((b) => b.feitio === 'balsa').map((b) => new Balsa(road, b, s));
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
        if (q < 132 || q > rota.L - 104 || (vida?.lento(q) && !vida.sinistros.some((p) => Math.abs(p.s - q) < 210 && resg?.falta(p.s) === 0))) return 40;
        for (const b of balsas) if (q > b.br.s0 - 90 && q < b.br.s1 + 60) return 30;
        for (const p of rota.pontos) if ((p.tipo === 'cidade' || p.tipo === 'passa') && Math.abs(p.s - q) < 210) return 60;
        // na curva fechada a placa manda reduzir antes de entrar: 80 num raio de 145 m vira o caminhão carregado
        for (const c of rota.curvas) if (q > c.s0 - 70 && q < c.s1 + 10) return c.r < 120 ? 40 : 60;
        return rota.barro(q) ? 60 : 80;
      },
      piso(rig, dt, out) {
        for (const b of balsas) if (b.passo(rig, dt)) return (out.grip = 0.01), (out.drag = 0), true;
        return terra?.sente(rig, dt, out) ?? false;
      },
      resumo: () => ({ terra: Math.round((Array.from({ length: 400 }, (_, i) => +rota.barro((rota.L * i) / 400)).reduce((x, y) => x + y, 0) / 400) * 100), balsas: balsas.length, pontes: rota.pontes.length, madeira: rota.pontes.filter((b) => b.feitio === 'madeira').length }),
      falta: (q) => Math.max(0, (rota.total - rota.km(q)) / 1000),
      onde(q) {
        let uf = L[job.from].uf;
        let cidade = L[q < rota.L / 2 ? job.from : job.to];
        let perto = 1e9;
        for (const p of rota.pontos) {
          if (p.tipo === 'divisa' && p.s <= q) uf = p.nome;
          const c = p.id ? CIDADES.find((o) => o.id === p.id) : undefined;
          if (c && Math.abs(p.s - q) < perto) (perto = Math.abs(p.s - q)), (cidade = c);
        }
        // a cidade mais perto pode ficar do outro lado da divisa
        return { uf, cidade: cidade.uf === uf ? cidade.id : '' };
      },
      ar: (q) => look.ar(q) / 0.6,
      solidos(p) {
        duros = p;
        lugares.solidos(p);
        for (const q of road.todasParadas) {
          if (q.kind !== 'station' && q.kind !== 'rest') continue;
          const s = q.s - (q.half ?? 45) - PAINEL.antes;
          road.sample(s, O);
          p.add(O[0] + Math.cos(O[3]) * q.side * PAINEL.lat, O[2] - Math.sin(O[3]) * q.side * PAINEL.lat, O[3], 2, 0.3, s);
        }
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
        vida = new Acontece(cena, land, road, look, gado, nivel, jogo, vale(), () => duros);
        // o tombo é do resgate (resgate-vivo.ts): aqui ele só guarda o lugar
        for (const q of vida.sinistros) if (q.tipo === 'tombo') vida['pos'].add(q);
        resg = new Resgates(cena, land, road, jogo, vida.sinistros, () => duros);
        quem = jogo.eu;
        dono = jogo;
        if (rota.temTerra) terra = new Terra(road, land, jogo, job.sky);
        for (const b of balsas) b.nasce(cena, land, jogo);
        road.foco(s);
      },
      anda: (q) => road.foco(q),
      quadro(cam, dt, q, t) {
        vida?.update(dt, t, quem?.() ?? { s: q, lat: 0, v: 0 }, cam.position);
        resg?.update(dt, cam.position);
        gado?.update(cam, dt, q, t);
        terra?.quadro(dt, t);
        for (const b of balsas) b.quadro(t, dono!);
      },
      avisos: (q) => (vida?.avisos(q) ?? []).map((a) => ({ ...a, falta: resg?.falta(a.s) })).filter((a) => a.falta !== 0),
      helicoptero: () => resg?.helicoptero ?? false,
      filma: (cam, yaw, pitch) => resg?.filma(cam, yaw, pitch) ?? null,
      trecho: (q) => ({ br: rota.rodovia(q), km: Math.round(rota.km(q) / 1000) }),
      comunica() {
        const s = vida?.pede(quem?.() ?? { s: -1e9, lat: 0, v: 0 });
        return s === undefined || s === null ? null : { br: rota.rodovia(s), km: Math.round(rota.km(s) / 1000) };
      },
      chama: () => vida?.chama(),
      /** o que está acontecendo (conferência) */
      vida: () => vida,
      resgates: () => resg,
      outdoors: () => lugares.outdoors,
      shift(dx, dz) {
        gado?.shift();
        vida?.shift(dx, dz);
      },
      fecha() {
        resg?.dispose();
        resg = null;
        vida?.dispose();
        vida = null;
        gado?.dispose();
        gado = null;
        terra?.fecha();
        terra = null;
        for (const b of balsas) b.fecha();
      },
    };
  },
};
