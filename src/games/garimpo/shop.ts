/* ============================================================
 *  GARIMPO — loja: abas à esquerda, vitrine que rola à direita, tudo sobre fundo OPACO
 *  (fundo transparente em lista que rola deixa rastro no WebView do Android).
 *  Cada figurinha é o próprio modelo 3D do jogo (src/ui/itemthumb).
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import { part } from '../../3d/model/mb';
import { defineThumbs, itemThumb, paintThumbs } from '../../ui/itemthumb';
import { THING, tyreObj } from './things';
import { makeMachine } from './machines';
import { buildBarrow, buildShovel } from './models';
import { buildPlant, buildPortal } from './models/plant';
import { buildGoldRoom, buildGrizzly, buildRuns, buildShaker, buildSluice } from './proc/models';
import type { Kind } from './machines';

const MACH = ['pickup', 'excavator', 'truck', 'dozer', 'heli'];
/** `mach.excavator`, `obj.dynamite`, `big.plant`… → objeto 3D */
function make(id: string): THREE.Object3D | null {
  const n = id.slice(4);
  if (id.startsWith('big.')) {
    if (MACH.includes(n)) {
      const g = makeMachine(n as Kind).group;
      // disco borrado do rotor: só com ele girando
      g.traverse((o) => void (o.name === 'blur' && (o.scale.setScalar(1e-4), (o.visible = false))));
      return g;
    }
    if (n === 'plant') return buildPlant().root;
    if (n === 'mine') return buildPortal();
    if (n === 'grizzly') return buildGrizzly();
    if (n === 'runs') return buildRuns().root;
    if (n === 'shaker') return buildShaker().root;
    if (n === 'goldroom') return buildGoldRoom();
    if (n === 'trommel') return buildPlant().trommel;
  }
  if (n === 'sluice') return buildSluice().root;
  if (n === 'tyre' || n === 'kit') return tyreObj();
  if (n === 'shovel') return stand(buildShovel(), -1.15, 0.5);
  if (n === 'barrow') return buildBarrow().root;
  return THING[n] ? part(THING[n], 1e6, 0) : null;
}
function stand(o: THREE.Object3D, rx: number, rz: number): THREE.Object3D {
  o.rotation.set(rx, 0, rz);
  const g = new THREE.Group();
  g.add(o);
  return g;
}
defineThumbs('garimpo', 1, make, false);

export const thingIcon = (id: string, size = 60): string => itemThumb('garimpo', (MACH.includes(id) || ['plant', 'mine', 'grizzly', 'runs', 'shaker', 'goldroom', 'trommel'].includes(id) ? 'big.' : 'obj.') + id, size);

export interface ShopTab {
  id: string;
  name: string;
  icon: string;
  html: string;
}
export const TAB_NAME = {
  mach: () => t('gb.sh.mach', 'Máquinas'),
  team: () => t('gb.sh.team', 'Equipe'),
  tool: () => t('gb.sh.tool', 'Ferramentas'),
  water: () => t('gb.sh.water', 'Água'),
  wash: () => t('gb.sh.wash', 'Lavagem'),
  mine: () => t('gb.sh.mine', 'Mina'),
  fix: () => t('gb.rep.shop', 'Oficina'),
};
let last = '';
/** última aba aberta (a loja volta nela) */
export const shopTab = (tabs: ShopTab[]): ShopTab => tabs.find((x) => x.id === last) ?? tabs[0];
export const setShopTab = (id: string): void => void (last = id);
export function shopBody(tabs: ShopTab[], money: string, close: string): string {
  const on = shopTab(tabs);
  return `<header class="gbs-top"><b>${money}</b><button class="gb-b gb-x" data-x aria-label="${t('common.close', 'Fechar')}">${close}</button></header>
    <nav class="gbs-tabs" ${tabs.length < 2 ? 'hidden' : ''}>${tabs.map((x) => `<button data-tab="${x.id}" class="${x === on ? 'on' : ''}">${thingIcon(x.icon, 34)}<span>${x.name}</span></button>`).join('')}</nav>
    <div class="gbs-list"><div class="gb-shopgrid">${on.html}</div></div>`;
}
/** desenha as figurinhas da fila enquanto a tela está aberta (o jogo está parado atrás) */
export function runThumbs(r: () => THREE.WebGLRenderer | null, host: HTMLElement): void {
  const step = () => {
    const R = r();
    if (!host.isConnected || !R) return;
    if (paintThumbs(R, 1)) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
