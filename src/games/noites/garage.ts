/* ============================================================
 *  NOITES — GARAGEM: a tela de montar (src/3d/builder/editor) com as regras do jogo:
 *  preço em recursos, peças que a bancada libera e projetos guardados no aparelho.
 *  Máquina parada na garagem abre para mexer: paga só a diferença e recebe de volta o que tirar.
 * ============================================================ */
import type * as THREE from 'three';
import { sfx } from '../../3d/common/sfx';
import { ready, type Design } from '../../3d/builder';
import { MachineEditor } from '../../3d/builder/editor';
import { t } from '../../i18n';
import { ITEM, resName, type Res } from './data';
import { ic } from './icons';
import type { Sim } from './sim';
import { speak } from './speak';
import { info, loadDesigns, partBench, saveDesigns } from './vehicles';

export class Garage {
  readonly ed: MachineEditor;
  private mine = loadDesigns();
  /** máquina que está sendo mexida */
  readonly edit?: number;

  constructor(
    R: THREE.WebGLRenderer,
    parent: HTMLElement,
    private sim: Sim,
    private myId: string,
    onBuild: (d: Design, edit?: number) => void,
    onClose: () => void,
  ) {
    const me = sim.player(myId);
    const g = me && sim.nearGarage(me.x, me.z, 8);
    const v = g ? sim.parked(g.x, g.z) : undefined;
    const d0 = v && sim.designs.get(v.dk);
    if (v && d0) this.edit = v.id;
    this.ed = new MachineEditor(
      R,
      parent,
      {
        saved: () => this.mine,
        save: (d) => {
          this.mine = [d, ...this.mine.filter((q) => q.id !== d.id)].slice(0, 12);
          saveDesigns(this.mine);
        },
        forget: (id) => {
          this.mine = this.mine.filter((q) => q.id !== id);
          saveDesigns(this.mine);
        },
        allowed: (k) => sim.bench >= partBench(k),
        allowedReady: (id) => sim.bench >= info(ready(id)!).bench,
        bill: (d) => this.bill(d),
        done: (d) => {
          const I = info(d);
          if (sim.bench < I.bench) return t('noites.why.tier', 'Precisa da bancada nível {n}.', { n: I.bench });
          const no = this.missing(d);
          if (no.length) return t('noites.why.res', 'Falta {x}.', { x: no.map((k) => resName(k as Res)).join(', ') });
          onBuild(d, this.edit);
          return null;
        },
        close: onClose,
        say: (s) => speak(s, { cool: 200, urgent: true }),
        sound: (k) => {
          if (k === 'place') sfx.catch();
          else if (k === 'remove') sfx.pop();
          else if (k === 'no') sfx.thud();
          else if (k === 'done') sfx.fix();
          else sfx.pop();
        },
      },
      d0 ?? null,
    );
  }
  private missing(d: Design): string[] {
    const me = this.sim.player(this.myId);
    const c = this.sim.vBill(d, this.edit);
    return Object.keys(c).filter((k) => (c[k] ?? 0) > 0 && this.sim.avail(k, me) < c[k]!);
  }
  private bill(d: Design): { ok: boolean; items: { icon: string; need: number; ok: boolean }[] } {
    const c = this.sim.vBill(d, this.edit);
    const no = new Set(this.missing(d));
    const items = Object.keys(c)
      .filter((k) => (c[k] ?? 0) > 0)
      .map((k) => ({ icon: ic(ITEM[k]?.icon ?? k, 20), need: c[k]!, ok: !no.has(k) }));
    return { ok: !no.size, items };
  }
  frame(dt: number): void {
    this.ed.frame(dt);
  }
  destroy(): void {
    this.ed.dispose();
  }
}
