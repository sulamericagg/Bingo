/* ============================================================
 *  CARGAS DO OURO TRUCK — tabela única: tamanho e peso de verdade, em que reboque vai e o modelo já amarrado.
 *    const c = CARGAS.iate; low.load.add(c.build(tier));   // y = 0 no piso, frente em +z
 *    cargoThumb('iate', 64)                                // ícone tirado do próprio modelo
 *  Prancha: buildLowboy(c.prancha) (src/games/garimpo/models/trailers) e a carga entra em `load`.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { defineThumbs, itemThumb } from '../../../ui/itemthumb';
import { lod, setLod } from '../../model/level';
import { levels, Mb, part } from '../../model/mb';
import { container, crate, glassRack, pipes } from './common';
import { fuse, show, type Fused } from './fuse';
import { herd } from './herd';
import { kiln } from './kiln';
import { excavatorLoad, haulerLoad } from './machines';
import { amarras } from './tie';
import { tractorLoad } from './trator';
import { yacht } from './yacht';

export { animateCargo } from './herd';
export { buildEscort, type Escort, type EscortKind, type Seta } from './escort';

export type Reboque = 'prancha' | 'bau' | 'sider' | 'tanque' | 'cegonha' | 'plataforma';
export interface Carga {
  id: string;
  nome(): string;
  reboque: Reboque;
  /** comprimento da prancha para buildLowboy() */
  prancha?: number;
  /** largura, altura e comprimento (m), com a amarração */
  tamanho: [number, number, number];
  /** toneladas */
  peso: number;
  /** passa da faixa: pede carro de escolta e anda devagar */
  larga?: true;
  build(tier: number): THREE.Group;
}

const made = new Map<string, Fused>();
const tiras = new Map<string, ((b: Mb) => void)[][]>();
const def = (c: Omit<Carga, 'build'>, make: () => THREE.Object3D, extra?: (lvl: number) => THREE.Object3D, far = 26): Carga => ({
  ...c,
  build(tier) {
    const was = lod();
    setLod(tier <= 1 ? 1 : 0);
    const k = c.id + lod();
    let f = made.get(k);
    if (!f) {
      amarras.guarda = [[], [], []];
      f = fuse(make);
      const l = amarras.guarda;
      amarras.guarda = null;
      made.set(k, f);
      tiras.set(k, l);
    }
    const g = show(f, far, extra);
    const l = tiras.get(k)!;
    // calço, berço e bandeirola: entram depois que a máquina parou no lugar
    if (f.calco) {
      const q = show(f.calco, far);
      q.userData.calco = true;
      g.add(q);
    }
    if (l.some((q) => q.length)) {
      const a = levels((n) => {
        const b = new Mb(n, 0.1);
        for (const fn of l[n].length ? l[n] : l[1]) fn(b);
        return b.build();
      }, far);
      a.userData.amarra = true;
      // catraca do lado do acostamento: quem reaperta fica longe dos carros
      a.scale.x = -1;
      g.add(a);
    }
    setLod(was);
    g.name = 'carga:' + c.id;
    return g;
  },
});

export const CARGAS = {
  iate: def({ id: 'iate', nome: () => t('ouro.c.iate', 'Iate'), reboque: 'prancha', prancha: 11.4, tamanho: [3.5, 3.6, 12.4], peso: 14, larga: true }, () => part(yacht, 30, 0.14)),
  escavadeira: def({ id: 'escavadeira', nome: () => t('ouro.c.escavadeira', 'Escavadeira'), reboque: 'prancha', prancha: 10.4, tamanho: [3.0, 3.4, 8.6], peso: 22, larga: true }, excavatorLoad),
  trator: def({ id: 'trator', nome: () => t('ouro.c.trator2', 'Trator de roça'), reboque: 'prancha', prancha: 8.4, tamanho: [2.7, 3.05, 5.9], peso: 9, larga: true }, tractorLoad),
  forno: def({ id: 'forno', nome: () => t('ouro.c.forno', 'Forno industrial'), reboque: 'prancha', prancha: 11, tamanho: [3.3, 3.45, 8.2], peso: 38, larga: true }, () => part(kiln, 30, 0.12)),
  foraestrada: def({ id: 'foraestrada', nome: () => t('ouro.c.foraestrada', 'Caminhão fora de estrada'), reboque: 'prancha', prancha: 9.8, tamanho: [2.9, 3.4, 8.2], peso: 16 }, haulerLoad),
  tubos: def({ id: 'tubos', nome: () => t('ouro.c.tubos', 'Tubos de concreto'), reboque: 'plataforma', prancha: 10.4, tamanho: [2.7, 2.4, 9.4], peso: 24 }, () => part(pipes, 30, 0.12)),
  conteiner: def({ id: 'conteiner', nome: () => t('ouro.c.conteiner', 'Contêiner'), reboque: 'plataforma', prancha: 7.2, tamanho: [2.6, 2.7, 6.2], peso: 20 }, () => part(container, 30, 0.12)),
  vidro: def({ id: 'vidro', nome: () => t('ouro.c.vidro', 'Vidro'), reboque: 'plataforma', prancha: 10.4, tamanho: [2.1, 2.5, 9.6], peso: 12 }, () => part(glassRack, 30, 0.12)),
  animais: def({ id: 'animais', nome: () => t('ouro.c.animais', 'Animais da fazenda'), reboque: 'plataforma', prancha: 9.4, tamanho: [2.7, 2.5, 8.8], peso: 6 }, () => part(crate, 30, 0.12), herd),
} satisfies Record<string, Carga>;
export type CargaId = keyof typeof CARGAS;
export const CARGA_IDS = Object.keys(CARGAS) as CargaId[];

defineThumbs('carga', 1, (id) => (CARGAS as Record<string, Carga>)[id]?.build(1) ?? null, true);
/** <img> com a carga desenhada (precisa de paintThumbs(renderer) no laço da tela) */
export const cargoThumb = (id: CargaId, size = 64): string => itemThumb('carga', id, size);
