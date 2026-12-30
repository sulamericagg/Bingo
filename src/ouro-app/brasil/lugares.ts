/* ============================================================
 *  LUGARES DO BRASIL — o que a rota põe na beira da pista: trevos com o nome da cidade, placas com o
 *  quilômetro de verdade, açudes e marcos conhecidos. Entra no RoadWorld como `extra`, em fatias.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import { geom } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';
import { outdoor, PARCEIROS, temAtlas } from '../../3d/road/parceiros';
import { HALF } from '../../3d/road/road';
import type { Solids } from '../../3d/road/solids';
import type { RoadWorld } from '../../3d/road/world';
import { acude } from './acude';
import { margem, mouroes, ponteDeTabua } from './amazonia';
import { cerro } from './cerro';
import type { Look } from './bioma';
import { emObras, PAINEL, painel } from './letreiro';
import { parada } from './nomes';
import type { Estrada } from './estrada';
import { aviso, type Aviso, type Placa, placa } from './placas';
import { COLUNA, portico } from './portico';
import type { Ponto, Rota } from './rota';
import { chao, porte, trevo } from './trevo';

const O = [0, 0, 0, 0, 0];
const temTrevo = (p: Ponto) => p.tipo === 'cidade' || p.tipo === 'passa';
export const ESTADO: Record<string, string> = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};
interface Sinal {
  s: number;
  a: Aviso;
  v: number;
  /** lado da pista: −1 direita de quem vai */
  lado: 1 | -1;
}
interface Item {
  s: number;
  p: Placa;
  k: number;
}
export class Lugares {
  land!: RoadWorld;
  private itens: Item[] = [];
  /** as que passam por cima da pista: na saída da viagem e antes de cada cidade grande */
  private altas: { s: number; paineis: Placa[] }[] = [];
  get lista(): readonly Item[] {
    return this.itens;
  }
  /** pátio (posto, parada, saída, chegada) que ocupa este ponto da beira, contando a entrada, a saída e o painel que anuncia: ali não vai placa nenhuma */
  private patio(s: number): { de: number; ate: number } | null {
    for (const q of this.road.todasParadas) {
      if (q.kind === 'trevo') continue;
      const h = q.half ?? 45, de = q.s - h - PAINEL.antes - 45, ate = q.s + h + 30;
      if (s > de && s < ate) return { de, ate };
    }
    return null;
  }
  constructor(private rota: Rota, private road: Estrada, private look: Look) {
    this.placas();
    this.avisos();
    this.ultrapassar();
    this.espaca();
    this.propaganda();
  }
  /** outdoor das empresas dos outros jogos: um a cada 3 a 5 km, longe de trevo, ponte e placa, em lugar plano e aberto */
  readonly outdoors: { s: number; lado: 1 | -1; i: number }[] = [];
  private propaganda(): void {
    const { rota: R, road } = this;
    const O = [0, 0, 0, 0, 0];
    let i = road.seed % PARCEIROS.length;
    for (let s = 900 + (road.seed % 700); s < R.L - 500; s += 20) {
      const lado = i % 2 ? 1 : -1;
      const serve = ![-60, -30, 0, 30].some((d) => Math.abs(road.K?.[Math.round((s + d) / 2)] ?? 0) > 0.0012)
        && !R.pontes.some((b) => s > b.s0 - 90 && s < b.s1 + 60) && !R.pontos.some((p) => Math.abs(p.s - s) < 460) && !this.patio(s)
        && !this.itens.some((q) => Math.abs(q.s - s) < 55) && !this.sinais.some((q) => Math.abs(q.s - s) < 45);
      if (!serve) continue;
      road.sample(s, O);
      const h = [9, 13.5, 18].map((l) => road.ground(s, lado * l, O[1]) - O[1]);
      if (Math.max(...h) - Math.min(...h) > 1.1 || h[1] < -1.6 || h[1] > 2) continue;
      this.outdoors.push({ s, lado, i });
      i = (i + 1) % PARCEIROS.length;
      s += 3000 + ((road.seed * 31 + s * 7) % 2000);
    }
  }
  private sinais: Sinal[] = [];
  /** advertência: curva com o limite dela e as setas do lado de fora, ladeira, bicho solto */
  private avisos(): void {
    const { rota: R, sinais: l } = this;
    const ponte = (s: number) => R.pontes.some((b) => s > b.s0 - 10 && s < b.s1 + 10);
    const poe = (s: number, a: Aviso, v = 0, lado: 1 | -1 = -1) => {
      if (s < 120 || s > R.L - 130 || ponte(s)) return;
      while (a[0] !== 'c' && this.itens.some((q) => Math.abs(q.s - s) < 26)) s -= 28;
      l.push({ s, a, v, lado });
    };
    let antes = -999;
    for (const c of R.curvas) {
      if (c.s0 - antes > 160) poe(c.s0 - 105, c.lado > 0 ? 'esq' : 'dir', c.r < 120 ? 40 : 60);
      antes = c.s1;
      if (c.r < 210) for (let s = c.s0; s <= c.s1; s += Math.max(12, c.r * 0.12)) poe(s, c.lado > 0 ? 'chevronE' : 'chevronD', 0, c.lado > 0 ? -1 : 1);
    }
    for (const r of this.road.ramps) poe(r.s - 420, 'desce');
    for (let s = 700; s < R.L - 700; s += 2300) {
      const b = R.bio(s);
      if (b === 'pampa' || b === 'cerrado' || b === 'lavrado' || b === 'caatinga') poe(s + 90, 'boi');
      else if (b === 'pantanal' || b === 'amazonia') poe(s + 90, 'bicho');
    }
  }
  /** nunca duas placas coladas: 45 m entre uma e outra do mesmo lado, verde ou de aviso, 260 m para repetir a mesma; vale primeiro a de curva */
  private espaca(): void {
    const vale = (q: Sinal) => (q.a === 'esq' || q.a === 'dir' ? 0 : q.a === 'desce' ? 1 : q.a === 'naoPassa' ? 2 : 3);
    const seta = (q: Sinal): boolean => q.a === 'chevronE' || q.a === 'chevronD';
    const fica: Sinal[] = this.sinais.filter((q) => seta(q) && !(q.lado < 0 && this.patio(q.s)));
    for (const q of this.sinais.filter((o) => !seta(o)).sort((a, b) => vale(a) - vale(b) || a.s - b.s)) {
      // placa verde é marco e não sai do lugar: quem anda é o aviso, sempre para antes; sem lugar, só o de curva fica
      const livre = (x: number) => !this.itens.some((o) => Math.abs(o.s - x) < 45) && !this.patio(x);
      const h = q.lado < 0 && this.patio(q.s);
      if (h) {
        if (vale(q) > 1 || h.de < 120) continue;
        q.s = h.de;
      }
      if (q.lado < 0 && !livre(q.s)) {
        const d = [15, 30, 45, 60, 75, 90, 105].find((k) => livre(q.s - k));
        if (d && q.s - d > 60 && !this.rota.pontes.some((b) => q.s - d > b.s0 - 10 && q.s - d < b.s1 + 10)) q.s -= d;
        else if (vale(q) > 0) continue;
      }
      if (!fica.some((o) => o.lado === q.lado && Math.abs(o.s - q.s) < (o.a === q.a ? 260 : o.a[0] === 'c' ? 20 : 45))) fica.push(q);
    }
    this.sinais = fica.sort((a, b) => a.s - b.s);
  }
  /** onde a faixa do nosso lado fecha, a placa de proibido ultrapassar; em trecho comprido ela se repete */
  private ultrapassar(): void {
    const { rota: R, road, sinais: l } = this;
    const cabe = (s: number) => s > 130 && s < R.L - 160 && !R.pontes.some((b) => s > b.s0 - 12 && s < b.s1 + 12) && !this.patio(s) && !this.itens.some((q) => Math.abs(q.s - s) < 26) && !l.some((q) => q.lado < 0 && Math.abs(q.s - s) < 20);
    let abre = true;
    let ult = -1e9;
    for (let s = 120; s < R.L - 160; s += 10) {
      const p = road.faixas.pode(s, 1);
      if (!p && (abre || s - ult > 900)) {
        for (let d = 0; d < 90; d += 10) if (!road.faixas.pode(s + d, 1) && cabe(s + d)) {
          l.push({ s: s + d, a: 'naoPassa', v: 0, lado: -1 });
          ult = s + d;
          break;
        }
        if (ult < s) ult = s;
      }
      abre = p;
    }
  }
  /** todas as placas da viagem: só texto e lugar, a textura nasce quando o pedaço é montado */
  private placas(): void {
    const { rota: R, itens } = this;
    const L = R.pontos.filter(temTrevo);
    const km = (r: number, s: number) => `${Math.max(1, Math.round((r - R.km(s)) / 1000))} km`;
    const livre = (s: number) => s > 90 && s < R.L - 120 && !R.pontes.some((b) => s > b.s0 - 24 && s < b.s1 + 24) && !itens.some((q) => Math.abs(q.s - s) < 60) && !this.patio(s);
    const poe = (s: number, p: Placa, k = 1, folga = 90) => {
      for (let d = 0; d <= folga; d += 30) if (livre(s - d)) return void itens.push({ s: s - d, p, k });
      // caiu dentro de um pátio: vai para antes da entrada dele (o marco de quilômetro não pode mudar de lugar, então sai)
      const h = this.patio(s);
      if (h && k !== 0.5) for (let d = 0; d <= 120; d += 30) if (livre(h.de - d)) return void itens.push({ s: h.de - d, p, k });
    };
    L.forEach((p, i) => {
      const seta = p.lado > 0 ? '←' : '→';
      // no trevo: a seta da entrada, antes da alça
      poe(p.s - 134, { linhas: [{ t: p.nome, seta }] }, 1, 60);
      if (p.s > 900) poe(p.s - 430, { br: R.rodovia(p.s), linhas: [{ t: p.nome, seta }, ...(L[i + 1] ? [{ t: L[i + 1].nome, seta: '↑' as const }] : [])] }, 1.05);
      // depois do trevo: quanto falta para as próximas
      const adiante = [L[i + 1], L[i + 2], L[L.length - 1]].filter((q, k, a) => q && a.indexOf(q) === k);
      const s = p.s + 205;
      if (adiante.length) poe(s, { br: R.rodovia(s), linhas: adiante.map((q) => ({ t: q.nome, km: km(q.r, s) })) }, 1.1, 0);
    });
    for (const b of R.pontes) if (b.nome) poe(b.s0 - 60, { linhas: [{ t: b.nome }] }, 0.8, 60);
    for (const p of R.pontos) {
      if (p.tipo !== 'divisa') continue;
      poe(p.s - 12, { linhas: [{ t: t('otapp.divisa', 'Divisa de estado') }, { t: ESTADO[p.nome] ?? p.nome }] }, 1.15);
    }
    // confirmação no meio do caminho
    for (let s = 1500; s < R.L - 600; s += 1900) {
      const a = L.filter((q) => q.s > s + 500);
      const l = [a[0], a[a.length - 1]].filter((q, k, v) => q && v.indexOf(q) === k);
      if (l.length) poe(s, { br: R.rodovia(s), linhas: l.map((q) => ({ t: q.nome, km: km(q.r, s) })) }, 1.05, 180);
    }
    // marco de quilômetro
    for (let s = 1000; s < R.L - 300; s += 1000) poe(s + 40, { cor: 'azul', meio: true, linhas: [{ t: 'km' }, { t: `${Math.round(R.km(s + 40) / 1000)}` }] }, 0.5, 60);
    itens.sort((a, b) => a.s - b.s);
    const alta = (s: number, paineis: Placa[]) => {
      // longe de placa em pé: o caminhoneiro lê uma de cada vez
      // e nunca na boca de um pátio, onde a coluna barraria a entrada
      const vaga = (x: number) => livre(x) && !this.road.todasParadas.some((q) => Math.abs(q.s - x) < 130);
      for (let d = 0; d <= 240; d += 20) if (vaga(s - d)) return void this.altas.push({ s: s - d, paineis });
    };
    // as próximas cidades, com o quilômetro de verdade: até quatro, sempre com o destino no fim
    const lista = (s: number, n = 4): Placa | null => {
      const a = L.filter((q) => q.s > s + 340);
      if (!a.length) return null;
      const l = a.length > n ? [...a.slice(0, n - 1), a[a.length - 1]] : a;
      return { br: l.length < 3 ? R.rodovia(s) : undefined, linhas: l.map((q) => ({ t: q.nome, km: km(q.r, s) })) };
    };
    const viagem: Placa = { cor: 'azul', meio: true, linhas: [{ t: t('otapp.pl.resp', 'Motorista, respeite') }, { t: t('otapp.pl.sinal', 'a sinalização') }, { t: t('otapp.pl.boa', 'Boa viagem') }] };
    const cinto: Placa = { cor: 'branca', meio: true, topo: t('otapp.pl.rod', 'Rodovia federal'), linhas: [{ t: t('otapp.pl.cinto1', 'Uso obrigatório') }, { t: t('otapp.pl.cinto2', 'do cinto de segurança') }] };
    if (L[0]) {
      const l = lista(L[0].s + 330);
      if (l) alta(L[0].s + 330, [l, viagem]);
    }
    L.forEach((p, i) => {
      if (p.tipo !== 'cidade' || p.s < 900) return;
      const s = p.s - 260;
      const lado = p.lado > 0 ? '←' : '→';
      const entra: Placa = { linhas: [{ t: p.nome, seta: lado }, { t: t('otapp.pl.saida', 'Próxima saída') }] };
      const reto = L[i + 1] ? lista(s, 3) : null;
      alta(s, !reto ? [entra] : p.lado > 0 ? [entra, reto] : [reto, entra]);
    });
    for (const p of R.pontos) {
      if (p.tipo !== 'divisa') continue;
      const l = lista(p.s + 60);
      const bem: Placa = { cor: 'azul', meio: true, linhas: [{ t: t('otapp.divisa', 'Divisa de estado') }, { t: ESTADO[p.nome] ?? p.nome }, { t: t('otapp.pl.bem', 'Seja bem-vindo') }] };
      alta(p.s + 60, l ? [l, bem] : [bem]);
    }
    for (let s = 3000, n = 0; s < R.L - 1200; s += 4700, n++) {
      const l = lista(s);
      if (l && !this.altas.some((q) => Math.abs(q.s - s) < 900)) alta(s, [l, n % 2 ? viagem : cinto]);
    }
  }
  /** colunas dos pórticos, que seguram o caminhão */
  solidos(p: Solids): void {
    for (const q of this.altas) {
      this.road.sample(q.s, O);
      for (const l of [COLUNA, -COLUNA]) p.add(O[0] + Math.cos(O[3]) * l, O[2] - Math.sin(O[3]) * l, O[3], 0.55, 0.55, q.s);
    }
  }
  /** construções do pedaço [sA, sB) */
  *extra(sA: number, sB: number, grp: THREE.Group): Generator<void, void> {
    const { rota: R, road, land, look } = this;
    for (const q of this.itens) {
      if (q.s < sA || q.s >= sB) continue;
      yield;
      const km = q.p.linhas[0].t === 'km';
      const g = placa(q.p, q.k * 1.3, km);
      const larg = new THREE.Box3().setFromObject(g).max.x;
      land.place(grp, g, q.s, -(HALF + 2.6 + larg), Math.PI - 0.07);
      land.tomba.placa(grp, g, q.s, km ? 0 : larg * 0.64);
    }
    for (const q of this.altas) {
      if (q.s < sA || q.s >= sB) continue;
      yield;
      land.place(grp, portico(q.paineis), q.s, 0, Math.PI);
    }
    for (const q of this.sinais) {
      if (q.s < sA || q.s >= sB) continue;
      yield;
      const g = aviso(q.a, q.v);
      land.place(grp, g, q.s, q.lado * (HALF + 2.3), Math.PI);
      land.tomba.placa(grp, g, q.s, 0);
    }
    if (temAtlas())
      for (const q of this.outdoors) {
        if (q.s < sA || q.s >= sB) continue;
        yield;
        land.place(grp, outdoor(q.i), q.s, q.lado * (HALF + 8.2), Math.PI + q.lado * 0.22);
      }
    for (const p of R.pontos) {
      if (p.s < sA || p.s >= sB || !temTrevo(p)) continue;
      yield;
      yield* trevo(road, land, p, grp);
      yield* this.postes(p, grp);
      yield* this.marco(p, grp);
    }
    for (const b of road.bridges) {
      const m = (b.s0 + b.s1) / 2;
      if (!b.feitio || m < sA || m >= sB) continue;
      yield;
      if (b.feitio === 'balsa') margem(road, land, b, grp);
      else ponteDeTabua(road, land, b, grp);
    }
    for (const r of road.rails) {
      if (!r.madeira || r.s1 < sA || r.s0 > sB) continue;
      yield;
      mouroes(road, land, r, sA, sB, grp);
    }
    // fim do que está aberto, na frente e atrás
    for (const [s, d] of [[R.L + 184, 1], [-118, -1]] as const) if (s >= sA && s < sB) (yield, emObras(road, land, s, d, grp));
    for (const p of road.todasParadas) {
      const s = p.s - (p.half ?? 45) - PAINEL.antes;
      if ((p.kind !== 'station' && p.kind !== 'rest') || s < sA || s >= sB) continue;
      yield;
      const n = parada(R.uf(p.s), R.r(p.s) / 1000, p.kind === 'station');
      land.place(grp, painel(n.nome, n.fala, n.cor, land.tier < 2), s, p.side * PAINEL.lat, Math.PI + p.side * 0.12);
    }
    const pal = look.palomas;
    if (pal && pal.s >= sA && pal.s < sB) yield* cerro(road, land, look, pal, grp);
    const a = look.acude((sA + sB) / 2);
    for (const s of [sA + 30, (sA + sB) / 2, sB - 30]) {
      const q = look.acude(s) ?? a;
      if (!q || q.s < sA || q.s >= sB) continue;
      yield;
      yield* acude(road, land, look, q, grp);
      break;
    }
  }
  /** iluminação do trevo: postes de concreto com braço, dos dois lados da avenida e na rotatória */
  private *postes(p: Ponto, grp: THREE.Group): Generator<void, void> {
    const l: [number, number, number][] = [];
    for (const d of [-88, -48, 48, 88]) l.push([p.s + d, 13.5, 0]);
    const k = porte(p);
    for (let d = 80; d < (k > 1 ? 196 : k ? 126 : 100); d += 27) l.push([p.s + (Math.round(d / 27) % 2 ? 7.4 : -7.4), d, 1]);
    const at = l.map(([s, d, r]) => ({ c: chao(this.road, this.land, s, p.lado * d), r, s, yaw: (this.road.sample(s, O), O[3]) }));
    yield;
    const g = geom((b) => {
      for (const q of at) {
        // 0 = virado para a rodovia; 1 = para a avenida
        const ry = q.r ? q.yaw + (q.s > p.s ? Math.PI / 2 : -Math.PI / 2) : q.yaw + (p.lado > 0 ? Math.PI : 0);
        b.at(q.c[0], q.c[1], q.c[2], () => {
          b.use(S.concrete, 0xaaa598).cyl(0.13, 9.4, 'y', 0, 4.4, 0, b.lo ? 6 : 10, 0.02);
          b.use(S.steel, 0x8d9296).bar([0, 8.7, 0], [2.3, 9.3, 0], 0.04, 6).box(0.62, 0.12, 0.26, 2.5, 9.3, 0, 0.03);
          b.use(S.plastic, 0xd9d6c4).box(0.5, 0.04, 0.2, 2.5, 9.22, 0, 0);
        }, 0, ry, 0);
      }
    }, this.land.tier >= 2 ? 0 : 1);
    const m = new THREE.Mesh(g, solidMat());
    m.userData.own = true;
    grp.add(m);
  }
  /** marco conhecido da cidade, na nossa versão simplificada */
  private *marco(p: Ponto, grp: THREE.Group): Generator<void, void> {
    if (p.id !== 'livramento') return;
    yield;
    // Parque Internacional (1943): obelisco entre as duas bandeiras, a do Brasil e a do Uruguai
    const [x, y, z] = chao(this.road, this.land, p.s - 26, p.lado * 66);
    this.road.sample(p.s - 26, O);
    const g = geom((b) => {
      b.use(S.concrete, 0xb8b1a2).box(11, 0.5, 6, 0, 0, 0, 0.06).box(4.4, 0.5, 4.4, 0, 0.4, 0, 0.05);
      b.use(S.concrete, 0xcac3b4).box(2.2, 1.6, 2.2, 0, 1.2, 0, 0.06);
      b.lathe([[1.05, 2], [0.62, 13.2], [0, 14.4]], 'y', 0, 0, 0, 4);
      for (const s of [1, -1]) {
        b.use(S.steel, 0x9aa0a4).cyl(0.055, 9, 'y', s * 4.3, 4.6, 0, 8, 0.01);
        b.box(0.14, 0.14, 0.14, s * 4.3, 9.14, 0, 0.05);
      }
      bandeira(b, 4.35, 8.05, 'br');
      bandeira(b, -4.25, 8.05, 'uy');
    }, this.land.tier >= 2 ? 0 : 1);
    const m = new THREE.Mesh(g, solidMat());
    m.userData.own = true;
    m.position.set(x, y, z);
    m.rotation.y = O[3] + (p.lado > 0 ? -Math.PI / 2 : Math.PI / 2);
    grp.add(m);
  }
}
/** pano de bandeira em faixas que ondulam */
function bandeira(b: Parameters<Parameters<typeof geom>[0]>[0], x: number, y: number, qual: 'br' | 'uy'): void {
  const n = 10;
  const w = 2.4;
  const h = 1.6;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const z = Math.sin(u * 5.2) * 0.16 * u;
    const ry = -Math.cos(u * 5.2) * 0.35 * u;
    const X = x + u * w;
    const q = u * 2 - 1;
    if (qual === 'br') {
      b.use([0.8, 0, 0, 0], 0x2f6b41).box(w / n + 0.02, h, 0.025, X, y, z, 0, 0, ry, 0);
      const los = Math.max(0, 0.82 - Math.abs(q)) * h * 0.98;
      if (los > 0.02) b.use([0.8, 0, 0, 0], 0xcfa83a).box(w / n + 0.02, los, 0.035, X, y, z, 0, 0, ry, 0);
      const d = 0.36 ** 2 - (q * w * 0.5) ** 2;
      if (d > 0) b.use([0.8, 0, 0, 0], 0x34466f).box(w / n + 0.02, Math.sqrt(d) * 2, 0.045, X, y, z, 0, 0, ry, 0);
    } else {
      for (let k = 0; k < 9; k++) b.use([0.8, 0, 0, 0], k % 2 ? 0x4a6fa5 : 0xdedacd).box(w / n + 0.02, h / 9 + 0.002, 0.025, X, y + h / 2 - ((k + 0.5) * h) / 9, z, 0, 0, ry, 0);
      if (u < 0.42) b.use([0.8, 0, 0, 0], 0xdedacd).box(w / n + 0.02, (h * 5) / 9, 0.035, X, y + (h * 2) / 9, z, 0, 0, ry, 0);
      if (u > 0.08 && u < 0.34) b.use([0.8, 0, 0, 0], 0xc09a3a).box(w / n + 0.02, 0.42, 0.045, X, y + (h * 2) / 9, z, 0, 0, ry, 0);
    }
  }
}
