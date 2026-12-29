/* ============================================================
 *  JANGADA BLOOP — donos das ilhas (facções originais, fofas):
 *   - AMIGOS (Reino dos Caranguejos, Colônia dos Pinguins): o chefe
 *     acena e troca coisas (e dá um pedido que revela ilhas no mapa);
 *     os cidadãos passeiam.
 *   - TERRITORIAIS (Tribo dos Macacos, Lagartos de Fogo, Piratas
 *     Fantasmas): rondam o baú raro. Se virem você ("!"), correm e dão
 *     uma "bonkada" (dano pequeno + empurrão). Dá para:
 *       · ESGUEIRAR (agachado eles só enxergam bem de perto),
 *       · DISTRAIR (jogue uma comida: eles vão comer),
 *       · VENCER (lança/arpão: ficam tontos com estrelinhas, sem sangue).
 *     Piratas fantasmas fogem da luz da lanterna.
 *     Macacos sobem no coqueiro, sentam na copa e jogam coco em quem
 *     chega perto (derrube o coqueiro ou acerte uma lança: eles caem).
 *  Corpo do caranguejo e do macaco: `src/3d/creature`.
 *  Simulação local em cada aparelho (só o resultado — baú aberto — é
 *  sincronizado pelo anfitrião).
 * ============================================================ */
import * as THREE from 'three';
import { FACTIONS, type Faction } from './biomes';
import type { Tier } from '../../core/quality';
import { crab, kingCrab, monkey, type Creature, type Monkey } from '../../3d/creature';
import type { INode, Island } from './island';
import { MAT } from './models';
import { alertMark, dizzyStars, npcModel, type NpcModel } from './models2';

export type NpcSt = 'idle' | 'walk' | 'patrol' | 'alert' | 'chase' | 'eat' | 'dizzy' | 'home' | 'wave' | 'climb' | 'perch' | 'fall';
export interface Npc {
  id: number;
  f: Faction;
  chief: boolean;
  /** corpo antigo (pinguim, lagarto, fantasma) */
  m: NpcModel | null;
  /** corpo do módulo de bichos (caranguejo, macaco) */
  c: Creature | null;
  root: THREE.Group;
  /** coqueiro onde sobe */
  tree: INode | null;
  /** inclinação atual do corpo (suavizada) */
  q?: THREE.Quaternion;
  /** sobe (1) ou desce (−1) */
  dir: number;
  vy: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  st: NpcSt;
  t: number;
  hx: number;
  hz: number;
  tx: number;
  tz: number;
  hp: number;
  bonkT: number;
  /** vida cheia (o rei em luta) */
  max: number;
  ph: number;
  mark: THREE.Mesh;
  stars: THREE.Group;
  food: THREE.Mesh | null;
}
export interface OwnerCtx {
  /** jogador (mundo) */
  px: number;
  py: number;
  pz: number;
  sneak: boolean;
  swim: boolean;
  /** lanterna acesa na mão (luz) */
  light: boolean;
  night: number;
  /** guarda bateu no jogador */
  bonk(dmg: number, fromX: number, fromZ: number): void;
  /** coco caiu no chão ou na água (mundo) */
  puff(x: number, y: number, z: number, sea: boolean): void;
  /** guarda viu o jogador (som/aviso) */
  seen(n: Npc): void;
  /** fala/sons */
  voice(n: Npc, kind: 'hi' | 'alert' | 'bonk' | 'eat' | 'dizzy'): void;
  /** pancada do rei no chão (poeira, tremor) */
  slam?(x: number, y: number, z: number): void;
  /** a luta com o rei acabou: venceu (true) ou o jogador fugiu/caiu (false) */
  kingEnd?(won: boolean): void;
}
const angTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

const _tk = new THREE.Vector3();
const _nrm = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
export class Owners {
  readonly npcs: Npc[] = [];
  readonly faction: Faction;
  readonly friendly: boolean;
  private time = 0;
  private alertT = 0;
  private cocos: { m: THREE.Mesh; v: THREE.Vector3; t: number; hit: boolean }[] = [];
  /** o chefe amigo: 0 = troca com você · 1 = em luta · 2 = derrotado · 3 = bravo (não troca mais) */
  king = 0;
  /** segundos longe do rei durante a luta (fugiu = acaba) */
  private kingFar = 0;
  constructor(
    private isl: Island,
    tier: Tier,
    king = 0,
  ) {
    this.king = king;
    this.faction = isl.def.owner;
    this.friendly = this.faction === 'crab' || this.faction === 'penguin';
    if (this.faction === 'none') return;
    let id = 1;
    for (const [i, [x, z]] of isl.ownerSpots.entries()) {
      const chief = this.friendly && i === 0;
      // rei derrotado não volta
      if (chief && king === 2) continue;
      const f = this.faction;
      const b = f === 'crab' ? (chief ? kingCrab(tier) : crab(tier).resize(0.62 + ((i * 7) % 5) * 0.07)) : f === 'monkey' ? monkey(tier) : null;
      b?.tint(1.75);
      const m = b ? null : npcModel(f, chief);
      const root = b ? b.root : m!.root;
      const k = 1 / (b ? b.scale : 1);
      const mark = alertMark();
      mark.position.y = b ? 2 * k : 2.1;
      mark.visible = false;
      const stars = dizzyStars();
      stars.position.y = b ? 1.75 * k : f === 'penguin' ? 1.7 : 1.55;
      stars.visible = false;
      if (b) {
        mark.scale.multiplyScalar(k);
        stars.scale.multiplyScalar(k);
      }
      root.add(mark, stars);
      const y = isl.hLocal(x, z);
      const n: Npc = { id: id++, f, chief, m, c: b, root, tree: null, dir: 0, vy: 0, x, z, y, yaw: Math.random() * 6.28, st: this.friendly ? (chief ? 'idle' : 'walk') : 'patrol', t: Math.random() * 3, hx: x, hz: z, tx: x, tz: z, hp: 3, max: 3, bonkT: 0, ph: Math.random() * 6.28, mark, stars, food: null };
      root.position.set(x, y, z);
      if (f === 'monkey') {
        const co = new THREE.Mesh(coconutGeo(), MAT.vc);
        co.scale.setScalar(1 / b!.scale);
        (b as Monkey).hold.add(co);
        (b as Monkey).hold.visible = false;
        // o primeiro do bando já mora no coqueiro
        if (i === 0 && this.findTree(n)) {
          n.st = 'perch';
          n.y = this.top(n);
          this.onTrunk(n, 0);
        }
      }
      isl.group.add(root);
      this.npcs.push(n);
    }
  }
  /** coqueiro livre mais perto do baú */
  private findTree(n: Npc): boolean {
    const g = this.isl.guard;
    const gx = g ? g.x : n.hx;
    const gz = g ? g.z : n.hz;
    let bd = 13;
    n.tree = null;
    for (const q of this.isl.nodes) {
      if (q.k !== 'palm' || !q.alive || !q.obj || this.npcs.some((o) => o !== n && o.tree === q)) continue;
      const d = Math.hypot(q.x - gx, q.z - gz);
      if (d < bd) {
        bd = d;
        n.tree = q;
      }
    }
    return !!n.tree;
  }
  /** altura (local) onde ele senta na copa */
  private top(n: Npc): number {
    return n.tree!.y + this.isl.trunkAt(n.tree!, 0, _tk).y + 0.07;
  }
  /** encosta no tronco, na altura em que está; `gap` = distância do meio do tronco */
  private onTrunk(n: Npc, gap: number): void {
    const q = n.tree!;
    this.isl.trunkAt(q, n.y - q.y + (gap ? 0.7 : 0), _tk);
    n.x = q.x + _tk.x - Math.sin(n.yaw) * gap;
    n.z = q.z + _tk.z - Math.cos(n.yaw) * gap;
  }
  /** larga o coqueiro e cai */
  private drop(n: Npc): void {
    n.tree = null;
    n.st = 'fall';
    n.vy = 1.2;
  }
  private throwCoco(n: Npc, px: number, py: number, pz: number): void {
    const m = new THREE.Mesh(coconutGeo(), MAT.vc);
    m.castShadow = true;
    const p = n.c!.boneAt('fiR', new THREE.Vector3());
    this.isl.group.worldToLocal(p);
    m.position.copy(p);
    const d = Math.hypot(px - p.x, pz - p.z);
    const T = Math.max(0.45, d / 11);
    // mira um pouco torta: dá para desviar
    const e = 0.5 + d * 0.05;
    const v = new THREE.Vector3((px + (Math.random() - 0.5) * e - p.x) / T, (py + 0.9 - p.y + 4.9 * T * T) / T, (pz + (Math.random() - 0.5) * e - p.z) / T);
    this.isl.group.add(m);
    this.cocos.push({ m, v, t: 0, hit: false });
  }
  private flyCocos(dt: number, c: OwnerCtx): void {
    const I = this.isl;
    for (const o of this.cocos) {
      o.t += dt;
      const p = o.m.position;
      if (o.t > 6) continue;
      if (o.v.lengthSq() === 0) continue;
      o.v.y -= 9.8 * dt;
      p.addScaledVector(o.v, dt);
      o.m.rotation.x += o.v.length() * dt * 1.4;
      o.m.rotation.z += dt * 2;
      const dy = p.y - (c.py);
      if (!o.hit && dy > -0.1 && dy < 1.8 && Math.hypot(p.x + I.x - c.px, p.z + I.z - c.pz) < 0.5) {
        o.hit = true;
        c.bonk(3, p.x + I.x - o.v.x, p.z + I.z - o.v.z);
        o.v.set(-o.v.x * 0.2, 2, -o.v.z * 0.2);
      }
      const g = Math.max(-0.1, I.hLocal(p.x, p.z)) + 0.12;
      if (p.y < g) {
        const sea = I.hLocal(p.x, p.z) < -0.1;
        c.puff(p.x + I.x, g, p.z + I.z, sea);
        p.y = g;
        o.hit = true;
        if (sea) o.t = 9;
        else if (Math.abs(o.v.y) > 2) o.v.set(o.v.x * 0.45, -o.v.y * 0.3, o.v.z * 0.45);
        else o.v.set(0, 0, 0);
      }
    }
    this.cocos = this.cocos.filter((o) => {
      if (o.t < 6) return true;
      o.m.removeFromParent();
      return false;
    });
  }
  get chief(): Npc | null {
    return this.npcs.find((n) => n.chief) ?? null;
  }
  get name(): string {
    return this.faction === 'none' ? '' : FACTIONS[this.faction].n();
  }
  /** algum guarda alerta/perseguindo? */
  get danger(): boolean {
    return this.npcs.some((n) => n.st === 'alert' || n.st === 'chase' || (n.st === 'perch' && n.dir > 0));
  }
  update(dt: number, c: OwnerCtx): void {
    this.time += dt;
    const isl = this.isl;
    const plx = c.px - isl.x;
    const plz = c.pz - isl.z;
    const onLand = !c.swim;
    if (this.alertT > 0) this.alertT -= dt;
    for (const n of this.npcs) {
      n.t -= dt;
      if (n.bonkT > 0) n.bonkT -= dt;
      const dx = plx - n.x;
      const dz = plz - n.z;
      const dP = Math.hypot(dx, dz);
      let speed = 0;
      const goTo = (tx: number, tz: number, v: number) => {
        const ddx = tx - n.x;
        const ddz = tz - n.z;
        const d = Math.hypot(ddx, ddz);
        if (d > 0.05) {
          const a = Math.atan2(ddx, ddz);
          n.yaw += angTo(n.yaw, a) * Math.min(1, dt * 6);
          const s = Math.min(d, v * dt);
          const nx = n.x + Math.sin(n.yaw) * s;
          const nz = n.z + Math.cos(n.yaw) * s;
          // não entra no mar fundo nem nas paredes
          if (isl.hLocal(nx, nz) > -0.3 && !isl.blocks(nx + isl.x, nz + isl.z, 0.3)) {
            n.x = nx;
            n.z = nz;
          }
          speed = v;
        }
        return d;
      };
      if (n.chief && this.king === 2) {
        // caído: fica onde tombou
      } else if (n.chief && this.king === 1) {
        // LUTA DE CHEFE: corre atrás, ergue as pinças (aviso) e bate no chão; quem estiver perto leva
        this.kingFar = dP > 26 || !onLand ? this.kingFar + dt : 0;
        if (this.kingFar > 7) {
          this.king = 3;
          n.hp = n.max;
          n.st = 'home';
          n.t = 8;
          c.kingEnd?.(false);
        } else if (n.st === 'alert') {
          // pinças no alto: dá tempo de sair de perto
          n.yaw += angTo(n.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 3);
          if (n.t <= 0) {
            n.st = 'chase';
            n.bonkT = 1.5;
            n.c?.attack(0.5);
            c.slam?.(n.x + isl.x + Math.sin(n.yaw) * 1.3, n.y, n.z + isl.z + Math.cos(n.yaw) * 1.3);
            if (dP < 3 && onLand) c.bonk(n.hp < n.max * 0.4 ? 16 : 12, n.x + isl.x, n.z + isl.z);
          }
        } else {
          n.st = 'chase';
          // para a um passo de você (não entra em cima de quem apanha) e fica de frente
          const d = dP > 2.05 ? goTo(plx, plz, n.hp < n.max * 0.4 ? 3.3 : 2.5) : dP;
          if (dP <= 2.05) n.yaw += angTo(n.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 5);
          if (d < 2.4 && n.bonkT <= 0 && onLand) {
            n.st = 'alert';
            n.t = 0.75;
            c.voice(n, 'alert');
          }
        }
      } else if (this.friendly && this.king === 1) {
        // os súditos defendem o rei: beliscam de perto
        const d = goTo(plx, plz, 2.1);
        if (d < 0.95 && n.bonkT <= 0 && onLand) {
          n.bonkT = 1.6;
          n.c?.attack(0.5);
          c.voice(n, 'bonk');
          c.bonk(3, n.x + isl.x, n.z + isl.z);
        }
      } else if (this.friendly) {
        if (n.chief && n.st === 'home') {
          // depois da briga volta para casa
          if (goTo(n.hx, n.hz, 1.4) < 0.5 || n.t <= 0) n.st = 'idle';
        } else if (n.chief) {
          // acena quando você chega (bravo não acena); sozinho, passeia pelo reino
          if (dP >= 7 || !onLand || this.king) {
            if (n.st === 'wave') n.st = 'idle';
            if (n.t <= 0) {
              n.t = 3 + Math.random() * 5;
              const a = Math.random() * 6.28;
              const rr = 1.5 + Math.random() * 3.5;
              n.tx = n.hx + Math.cos(a) * rr;
              n.tz = n.hz + Math.sin(a) * rr;
            }
            if (Math.hypot(n.tx - n.x, n.tz - n.z) > 0.3) goTo(n.tx, n.tz, 0.8);
          }
          if (this.king) {
            // bravo: fica de olho em você de pinça armada
            if (dP < 6 && onLand) n.yaw += angTo(n.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 4);
          } else if (dP < 7 && onLand) {
            n.yaw += angTo(n.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 4);
            if (n.st !== 'wave') {
              n.st = 'wave';
              n.t = 2;
              c.voice(n, 'hi');
            }
          } else if (n.st === 'wave' && n.t <= 0) n.st = 'idle';
        } else {
          if (n.t <= 0) {
            n.t = 2 + Math.random() * 4;
            const a = Math.random() * 6.28;
            n.tx = n.hx + Math.cos(a) * 3;
            n.tz = n.hz + Math.sin(a) * 3;
          }
          goTo(n.tx, n.tz, 0.7);
        }
      } else {
        // territoriais
        const g = isl.guard;
        const gx = g ? g.x : n.hx;
        const gz = g ? g.z : n.hz;
        const fromChest = Math.hypot(plx - gx, plz - gz);
        const facing = Math.cos(angTo(n.yaw, Math.atan2(dx, dz)));
        let sight = (c.sneak ? 3.2 : 9) * (1 - c.night * 0.35);
        if (this.faction === 'pirate' && c.light && dP < 9) {
          // a luz espanta os piratas fantasmas
          if (n.st !== 'dizzy') {
            n.st = 'dizzy';
            n.t = 25;
            c.voice(n, 'dizzy');
          }
          sight = 0;
        }
        const sees = onLand && dP < sight && (facing > 0.2 || dP < 2.2);
        switch (n.st) {
          case 'patrol': {
            if (n.t <= 0) {
              // macaco: de vez em quando volta para a copa
              if (n.f === 'monkey' && Math.random() < 0.3 && this.findTree(n)) {
                n.st = 'climb';
                n.dir = 0;
                n.t = 12;
                break;
              }
              n.t = 2.5 + Math.random() * 3;
              const a = Math.random() * 6.28;
              n.tx = gx + Math.cos(a) * 2.8;
              n.tz = gz + Math.sin(a) * 2.8;
            }
            goTo(n.tx, n.tz, 0.9);
            if (sees) {
              n.st = 'alert';
              n.t = 0.55;
              c.seen(n);
              c.voice(n, 'alert');
              // avisa os outros
              for (const o of this.npcs) if (o !== n && o.st === 'patrol' && Math.hypot(o.x - n.x, o.z - n.z) < 8) {
                o.st = 'alert';
                o.t = 0.8;
              }
            }
            break;
          }
          case 'alert':
            n.yaw += angTo(n.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
            if (n.t <= 0) {
              n.st = 'chase';
              n.t = 9;
            }
            break;
          case 'chase': {
            const d = goTo(plx, plz, this.faction === 'lizard' ? 3.1 : 2.7);
            if (d < 1.0 && n.bonkT <= 0 && onLand) {
              n.bonkT = 1.3;
              c.voice(n, 'bonk');
              n.c?.attack(0.6);
              c.bonk(this.faction === 'pirate' ? 6 : 4, n.x + isl.x, n.z + isl.z);
            }
            if (n.t <= 0 || fromChest > 15 || !onLand) {
              n.st = 'home';
              n.t = 6;
            }
            break;
          }
          case 'home': {
            const d = goTo(n.hx, n.hz, 1.6);
            if (sees && n.t < 4) {
              n.st = 'alert';
              n.t = 0.4;
            } else if (d < 0.4 || n.t <= 0) {
              n.st = 'patrol';
              n.t = 1;
            }
            break;
          }
          case 'climb': {
            const q = n.tree;
            if (!q || !q.alive) {
              if (n.dir) this.drop(n);
              else n.st = 'patrol';
              break;
            }
            if (!n.dir) {
              // chega no pé do coqueiro
              if (sees) {
                n.tree = null;
                n.st = 'alert';
                n.t = 0.55;
                c.seen(n);
                c.voice(n, 'alert');
              } else if (goTo(q.x, q.z, 1.8) < 0.75) {
                n.dir = 1;
                n.y = this.isl.hLocal(n.x, n.z);
              } else if (n.t <= 0) {
                n.tree = null;
                n.st = 'patrol';
              }
              break;
            }
            n.y += n.dir * 1.25 * dt;
            this.onTrunk(n, 0.33);
            if (n.dir > 0 && n.y > this.top(n) - 0.75) {
              n.st = 'perch';
              n.t = 14 + Math.random() * 14;
              n.dir = 0;
            } else if (n.dir < 0 && n.y <= this.isl.hLocal(n.x, n.z)) {
              n.tree = null;
              n.st = 'patrol';
              n.t = 1;
            }
            break;
          }
          case 'perch': {
            const q = n.tree;
            if (!q || !q.alive) {
              this.drop(n);
              break;
            }
            n.y += (this.top(n) - n.y) * Math.min(1, dt * 6);
            const far = dP > (c.sneak ? 6 : 13) * (1 - c.night * 0.3) || !onLand;
            this.onTrunk(n, 0);
            if (far) {
              n.dir = 0;
              if (n.t <= 0) {
                n.st = 'climb';
                n.dir = -1;
              }
              n.yaw += Math.sin(this.time * 0.4 + n.ph) * dt * 0.5;
              break;
            }
            // viu alguém: vira e joga coco
            if (!n.dir) {
              n.dir = 1;
              n.bonkT = 1;
              c.seen(n);
              c.voice(n, 'alert');
            }
            n.t = Math.max(n.t, 4);
            n.yaw += angTo(n.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
            const mk = n.c as Monkey;
            if (n.bonkT <= 0) {
              n.bonkT = 2.4 + Math.random();
              mk.attack(0.95);
            }
            if (mk.released) {
              this.throwCoco(n, plx, c.py, plz);
              c.voice(n, 'bonk');
            }
            break;
          }
          case 'fall': {
            n.vy -= 9.8 * dt;
            n.y += n.vy * dt;
            const g = isl.hLocal(n.x, n.z);
            if (n.y <= g) {
              n.y = g;
              n.c?.hurt();
              n.st = 'dizzy';
              n.t = n.hp <= 0 ? 40 : 4;
              c.voice(n, 'dizzy');
            }
            break;
          }
          case 'eat':
            if (goTo(n.tx, n.tz, 1.8) < 0.9 && n.food) n.food.scale.setScalar(Math.max(0.01, n.food.scale.x - dt * 0.06));
            if (n.t <= 0) {
              if (n.food) {
                n.food.removeFromParent();
                n.food = null;
              }
              n.st = 'home';
              n.t = 6;
            }
            break;
          case 'dizzy':
            if (n.t <= 0) {
              n.st = 'home';
              n.t = 5;
              n.hp = 3;
            }
            break;
        }
      }
      // visual
      const dizzy = n.st === 'dizzy';
      n.mark.visible = !(this.friendly && !n.chief) && (n.st === 'alert' || n.st === 'chase' || (n.st === 'perch' && n.dir > 0));
      n.mark.rotation.y = this.time * 3;
      n.stars.visible = dizzy && !(n.chief && this.king === 2);
      n.stars.rotation.y = this.time * 4;
      const up = n.st === 'perch' || n.st === 'fall' || (n.st === 'climb' && n.dir !== 0);
      if (!up) n.y += (isl.hLocal(n.x, n.z) - n.y) * Math.min(1, dt * 10);
      if (n.c) {
        const b = n.c;
        b.act = n.chief && this.king === 2 ? 'dead' : dizzy ? 'stun' : n.st === 'wave' ? 'wave' : n.st === 'alert' ? 'alert' : n.st === 'eat' && speed === 0 ? 'eat' : n.st === 'perch' ? 'sit' : n.st === 'climb' && n.dir ? 'climb' : n.st === 'fall' ? 'hang' : 'live';
        // olha para quem está perto
        const la = angTo(n.yaw, Math.atan2(dx, dz));
        const see = dP < 9 && Math.abs(la) < 1.6;
        b.look[0] = see ? Math.max(-1, Math.min(1, la)) : 0;
        b.look[1] = see ? Math.max(-0.7, Math.min(0.7, Math.atan2(c.py + 1.2 - n.y - 0.7, dP))) : 0;
        if (n.f === 'monkey') {
          const mk = b as Monkey;
          mk.climbV = n.st === 'climb' ? n.dir * 1.25 : 0;
          mk.grip = 0.18;
          if (n.st !== 'perch') mk.hold.visible = false;
        }
        if (n.chief && this.king === 3 && n.st !== 'home') b.act = 'guard';
        b.place(n.x, n.y, n.z, n.yaw, dt);
        // no chão: o corpo deita na inclinação do terreno e a altura é a média debaixo das patas (não afunda de um lado)
        if (!up) this.onSlope(n, b);
        if (n.f === 'monkey' && (n.st !== 'perch' || n.dir <= 0)) (b as Monkey).hold.visible = false;
        continue;
      }
      const m = n.m!;
      const ghost = this.faction === 'pirate';
      m.root.position.set(n.x, n.y + (ghost ? 0.35 + Math.sin(this.time * 2 + n.ph) * 0.12 : 0), n.z);
      m.root.rotation.y = n.yaw;
      const w = this.time * (speed > 1.5 ? 14 : 8) + n.ph;
      const mv = speed > 0.1 ? 1 : 0;
      m.body.position.y = Math.abs(Math.sin(w)) * 0.05 * mv;
      for (let i = 0; i < m.legs.length; i++) m.legs[i].rotation.x = Math.sin(w + (i % 2) * Math.PI) * 0.6 * mv;
      if (n.st === 'wave') {
        m.armR.rotation.z = -2.2 + Math.sin(this.time * 9) * 0.4;
        m.armL.rotation.z = 0;
      } else if (n.st === 'chase' || n.st === 'alert') {
        m.armR.rotation.x = -1.4 + Math.sin(this.time * 12) * 0.6;
        m.armL.rotation.x = -1.4 - Math.sin(this.time * 12) * 0.6;
      } else if (n.st === 'eat') {
        m.armR.rotation.x = -1.2 + Math.sin(this.time * 10) * 0.3;
        m.armL.rotation.x = -1.2;
      } else {
        m.armR.rotation.set(Math.sin(w) * 0.4 * mv + Math.sin(this.time * 1.5 + n.ph) * 0.12, 0, 0);
        m.armL.rotation.set(-Math.sin(w) * 0.4 * mv - Math.sin(this.time * 1.5 + n.ph) * 0.12, 0, 0);
      }
      if (m.head) m.head.rotation.z = dizzy ? Math.sin(this.time * 4) * 0.25 : 0;
      m.root.rotation.z = dizzy ? Math.sin(this.time * 3 + n.ph) * 0.12 : 0;
    }
    if (this.cocos.length) this.flyCocos(dt, c);
  }
  /** npc na mira (raio a partir do olho, mundo) */
  aim(o: THREE.Vector3, d: THREE.Vector3, maxD: number): Npc | null {
    let best: Npc | null = null;
    let bd = maxD;
    const p = new THREE.Vector3();
    for (const n of this.npcs) {
      p.set(n.x + this.isl.x, n.y + 0.8, n.z + this.isl.z).sub(o);
      const along = p.dot(d);
      if (along < 0 || along > bd) continue;
      const perp = p.addScaledVector(d, -along).length();
      if (perp < 0.75) {
        bd = along;
        best = n;
      }
    }
    return best;
  }
  /** deita o bicho na inclinação do chão (amostras debaixo das patas) */
  private onSlope(n: Npc, b: Creature): void {
    const isl = this.isl;
    const r = Math.max(0.25, 0.55 * b.scale);
    const hx0 = isl.hLocal(n.x - r, n.z);
    const hx1 = isl.hLocal(n.x + r, n.z);
    const hz0 = isl.hLocal(n.x, n.z - r);
    const hz1 = isl.hLocal(n.x, n.z + r);
    _nrm.set(hx0 - hx1, 2 * r, hz0 - hz1).normalize();
    _qa.setFromUnitVectors(_up, _nrm);
    _qb.setFromAxisAngle(_up, n.yaw);
    // suave: o corpo não "pula" quando o terreno muda
    b.root.quaternion.copy(n.q ? n.q.slerp(_qa, 0.2) : (n.q = _qa.clone())).multiply(_qb);
    b.root.position.y = Math.max(n.y, (hx0 + hx1 + hz0 + hz1) / 4) + (n.y - isl.hLocal(n.x, n.z));
  }
  /** o raio do corpo (o jogador não atravessa) */
  bodyR(n: Npc): number {
    return n.c ? (n.chief ? 0.9 : 0.42) * n.c.scale : 0.42;
  }
  /** bateu no chefe amigo: começa a luta (true) — a troca nesta ilha acaba */
  strikeKing(n: Npc, dmg: number, fromX: number, fromZ: number): 'start' | 'hit' | 'down' {
    const start = this.king !== 1;
    if (start) {
      this.king = 1;
      this.kingFar = 0;
      n.max = 26;
      n.hp = n.max;
      n.bonkT = 1.2;
    }
    n.hp -= dmg;
    n.c?.hurt(fromX, fromZ);
    if (n.hp <= 0) {
      this.king = 2;
      n.st = 'dizzy';
      n.t = 1e9;
      return 'down';
    }
    return start ? 'start' : 'hit';
  }
  /** vida do rei em luta (0..1) ou null */
  get kingHp(): number | null {
    const n = this.chief;
    return n && this.king === 1 ? Math.max(0, n.hp / n.max) : null;
  }
  /** levou uma lançada: true = ficou tonto */
  strike(n: Npc, dmg: number, fromX: number, fromZ: number): boolean {
    if (this.friendly || n.st === 'dizzy') return false;
    n.hp -= dmg;
    n.c?.hurt(fromX, fromZ);
    if (n.tree && n.dir + (n.st === 'perch' ? 1 : 0) !== 0) {
      this.drop(n);
      return n.hp <= 0;
    }
    n.tree = null;
    // empurrãozinho
    const a = Math.atan2(n.x + this.isl.x - fromX, n.z + this.isl.z - fromZ);
    n.x += Math.sin(a) * 0.6;
    n.z += Math.cos(a) * 0.6;
    if (n.hp <= 0) {
      n.st = 'dizzy';
      n.t = 40;
      return true;
    }
    if (n.st === 'patrol' || n.st === 'home') {
      n.st = 'chase';
      n.t = 8;
    }
    return false;
  }
  /** jogou comida perto: vai comer (distraído) */
  bait(wx: number, wz: number, mesh: THREE.Mesh): number {
    const lx = wx - this.isl.x;
    const lz = wz - this.isl.z;
    mesh.position.set(lx, this.isl.hLocal(lx, lz) + 0.1, lz);
    this.isl.group.add(mesh);
    let n = 0;
    for (const g of this.npcs) {
      if (g.st === 'dizzy' || g.st === 'perch' || g.st === 'fall' || (g.st === 'climb' && g.dir) || this.friendly) continue;
      g.tree = null;
      if (Math.hypot(g.x - lx, g.z - lz) > 14) continue;
      if (g.food) g.food.removeFromParent();
      g.food = n === 0 ? mesh : null;
      const a = (n / 3) * Math.PI * 2;
      g.tx = lx + Math.cos(a) * 0.7;
      g.tz = lz + Math.sin(a) * 0.7;
      g.st = 'eat';
      g.t = 14;
      n++;
    }
    if (!n) setTimeout(() => mesh.removeFromParent(), 8000);
    return n;
  }
  dispose(): void {
    for (const o of this.cocos) o.m.removeFromParent();
    this.cocos = [];
    for (const n of this.npcs) {
      n.c?.dispose();
      if (!n.m) continue;
      n.m.root.removeFromParent();
      n.m.root.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      for (const m of n.m.mats) m.dispose();
    }
  }
}

let COCO: THREE.BufferGeometry | null = null;
/** coco seco: casca de fibra com os três furinhos */
function coconutGeo(): THREE.BufferGeometry {
  if (COCO) return COCO;
  const g = new THREE.IcosahedronGeometry(0.13, 4);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const a = new THREE.Color('#6b4526');
  const b = new THREE.Color('#a87a48');
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const an = Math.atan2(z, x);
    const f = 0.5 + 0.5 * Math.sin(an * 17 + Math.sin(y * 60) * 1.5);
    const hole = Math.min(...[0, 2.1, 4.2].map((h) => Math.hypot(x - Math.cos(h) * 0.036, y - 0.12, z - Math.sin(h) * 0.036)));
    const k = 1 + (f - 0.5) * 0.05 - (hole < 0.02 ? 0.08 : 0);
    p.setXYZ(i, x * k, y * 1.12 * k, z * k);
    c.copy(a).lerp(b, f * 0.7).multiplyScalar(hole < 0.02 ? 0.25 : 1);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return (COCO = g);
}
