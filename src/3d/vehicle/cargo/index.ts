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
import { part } from '../../model/mb';
import { fuse, show, type Fused } from './fuse';
import { dozerLoad, excavatorLoad, haulerLoad } from './machines';
import { yacht } from './yacht';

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
const def = (c: Omit<Carga, 'build'>, make: () => THREE.Object3D, far = 26): Carga => ({
  ...c,
  build(tier) {
    const was = lod();
    setLod(tier <= 1 ? 1 : 0);
    const k = c.id + lod();
    let f = made.get(k);
    if (!f) made.set(k, (f = fuse(make)));
    const g = show(f, far);
    setLod(was);
    g.name = 'carga:' + c.id;
    return g;
  },
});

export const CARGAS = {
  iate: def({ id: 'iate', nome: () => t('ouro.c.iate', 'Iate'), reboque: 'prancha', prancha: 11.4, tamanho: [3.5, 3.6, 12.4], peso: 14, larga: true }, () => part(yacht, 30, 0.14)),
  escavadeira: def({ id: 'escavadeira', nome: () => t('ouro.c.escavadeira', 'Escavadeira'), reboque: 'prancha', prancha: 10.4, tamanho: [3.0, 3.4, 8.6], peso: 22, larga: true }, excavatorLoad),
  trator: def({ id: 'trator', nome: () => t('ouro.c.trator', 'Trator de esteira'), reboque: 'prancha', prancha: 8.4, tamanho: [3.5, 3.2, 6.2], peso: 18, larga: true }, dozerLoad),
  foraestrada: def({ id: 'foraestrada', nome: () => t('ouro.c.foraestrada', 'Caminhão fora de estrada'), reboque: 'prancha', prancha: 9.8, tamanho: [2.9, 3.4, 8.2], peso: 16 }, haulerLoad),
} satisfies Record<string, Carga>;
export type CargaId = keyof typeof CARGAS;
export const CARGA_IDS = Object.keys(CARGAS) as CargaId[];

defineThumbs('carga', 1, (id) => (CARGAS as Record<string, Carga>)[id]?.build(1) ?? null, true);
/** <img> com a carga desenhada (precisa de paintThumbs(renderer) no laço da tela) */
export const cargoThumb = (id: CargaId, size = 64): string => itemThumb('carga', id, size);
