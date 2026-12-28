/* ============================================================
 *  CAVA & FALA — coisas de SEGURAR que a criança falou (arma de
 *  tinta, espada, guitarra, lupa...). O objeto falado vira uma
 *  engenhoca de mão com a FUNÇÃO certa. Ninguém se machuca: tinta,
 *  água, espuma, plasma e pancadinhas só empurram.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import type { ObjSpec } from '../../../shared/cavaspec';
import { PALETTE } from '../../../shared/cavaspec';
import { buildSolid } from './creation';
import type { Beh, GDef, GKind } from './gadgets';
import { voxelize } from './voxel';

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const TIRO: Record<string, Beh> = { bubbles: 'bubble', confetti: 'confetti', snow: 'snow', foam: 'foam', water: 'water', paint: 'paint', plasma: 'plasma' };
/** o que quem está em outro aparelho vê (versões antigas só conhecem as engenhocas de fábrica) */
const REDE: Partial<Record<Beh, string>> = { bubble: 'bolhas', confetti: 'confete', snow: 'neve', digbomb: 'cavabomba', hammer: 'martelo', slash: 'luva', drill: 'broca', flashlight: 'lanterna', magnet: 'ima', balloon: 'balao' };

/** é de levar na mão? */
export const deSegurar = (s: ObjSpec): boolean => s.behaviors.some((b) => b.type === 'hold');

function funcao(s: ObjSpec): { kind: GKind; beh: Beh; som?: string } {
  const b = new Map(s.behaviors.map((x) => [x.type, x]));
  const n = fold(s.name);
  const som = b.get('sound')?.kind;
  if (/granada|bomba|dinamite|tnt/.test(n)) return { kind: 'weapon', beh: 'digbomb' };
  if (b.has('play')) return { kind: 'tool', beh: 'music', som: som ?? 'music' };
  const sh = b.get('shoots');
  if (sh) return { kind: 'weapon', beh: TIRO[sh.kind ?? 'foam'] ?? 'foam' };
  if (b.has('digs')) return /martelo|marreta|malho|hammer|machad|axe/.test(n) ? { kind: 'weapon', beh: 'hammer' } : { kind: 'tool', beh: 'drill' };
  if (b.has('sticks')) return { kind: 'tool', beh: 'magnet' };
  if (b.has('flies')) return { kind: 'tool', beh: 'balloon' };
  if (b.has('pushes')) return { kind: 'weapon', beh: 'wind' };
  if (som) return { kind: 'tool', beh: 'music', som };
  if (b.has('glows') && !/sabre|espada|sword|saber/.test(n)) return { kind: 'tool', beh: 'flashlight' };
  return { kind: 'weapon', beh: 'slash' };
}

/** modelo em blocos já no jeito da mão: cano para a frente (−z), cabo na origem */
function modelo(s: ObjSpec): THREE.Group {
  const vx = voxelize(s);
  const o = buildSolid(vx);
  const sz = [vx.max[0] - vx.min[0], vx.max[1] - vx.min[1], vx.max[2] - vx.min[2]];
  const L = Math.max(...sz, 0.1);
  const cano = sz[2] > sz[1] * 1.15 && s.behaviors.some((b) => b.type === 'shoots');
  const alto = sz[1] >= L * 0.98 && sz[1] > sz[0] * 1.5 && sz[1] > sz[2] * 1.5;
  const k = (alto ? 1.15 : cano ? 0.95 : 0.6) / L;
  o.position.set(-(vx.min[0] + vx.max[0]) / 2, -(vx.min[1] + sz[1] * (alto ? 0.12 : cano ? 0.35 : 0.3)), cano ? -(vx.min[2] + sz[2] * 0.32) : -(vx.min[2] + vx.max[2]) / 2);
  const g = new THREE.Group();
  g.add(o);
  g.scale.setScalar(k);
  g.rotation.set(alto ? -0.45 : 0, Math.PI, 0, 'YXZ');
  const fora = new THREE.Group();
  fora.userData.solid = true;
  fora.add(g);
  return fora;
}

/** objeto falado → engenhoca de mão */
export function gdefDaMao(s: ObjSpec, uid: string): GDef {
  const f = funcao(s);
  const cor = (i: number) => PALETTE[s.parts[Math.min(i, s.parts.length - 1)]?.color] ?? '#ffffff';
  const DESC: Partial<Record<Beh, () => string>> = {
    paint: () => t('cavafala.hold.paint', 'Solta tinta colorida!'), water: () => t('cavafala.hold.water', 'Molha tudo!'), plasma: () => t('cavafala.hold.plasma', 'Bolas de plasma que brilham!'), foam: () => t('cavafala.hold.foam', 'Solta espuma!'), bubble: () => t('cavafala.hold.bubble', 'Prende em bolhas!'), snow: () => t('cavafala.hold.snow', 'Joga neve!'), confetti: () => t('cavafala.hold.confetti', 'Festa de confete!'),
    slash: () => t('cavafala.hold.slash', 'Pancadinha que empurra longe!'), hammer: () => t('cavafala.hold.slash', 'Pancadinha que empurra longe!'), wind: () => t('cavafala.hold.wind', 'Sopra vento forte!'), music: () => t('cavafala.hold.music', 'Toca um som!'), drill: () => t('cavafala.hold.drill', 'Cava rapidinho!'), flashlight: () => t('cavafala.hold.light', 'Ilumina o caminho!'), magnet: () => t('cavafala.hold.magnet', 'Puxa para perto!'), balloon: () => t('cavafala.hold.fly', 'Faz subir!'), digbomb: () => t('cavafala.hold.bomb', 'Explode em tinta e confete!'),
  };
  const d = DESC[f.beh];
  return {
    id: '@h:' + uid,
    name: () => s.name,
    desc: () => (d ? d() : s.desc),
    kind: f.kind,
    beh: f.beh,
    words: [],
    cost: {},
    main: cor(0),
    acc: cor(1),
    parts: () => [],
    uses: f.beh === 'digbomb' ? 6 : 0,
    modelo: () => modelo(s),
    rede: REDE[f.beh] ?? (f.kind === 'weapon' ? 'canhao' : 'pa'),
    som: f.som,
  };
}
