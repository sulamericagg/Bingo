/* ============================================================
 *  VÔLEI BLOOP — treino do quintal: saque no alvo, recepção e ataque. 8 bolas, até 3 estrelas.
 *  Usa a mesma partida (Match com `drill`) e a mesma tela (Play): o que se treina é o que se joga.
 * ============================================================ */
import * as THREE from 'three';
import { sfx } from '../../audio';
import { t } from '../../i18n';
import { ic } from './icons';
import type { Play } from './play';
import { lob, newBall } from './sim/ball';
import type { Ev } from './sim/match';

export type DrillId = 'serve' | 'recv' | 'atk';
const BALLS = 8;
interface Target {
  x: number;
  z: number;
  r: number;
  pts: number;
  m: THREE.Mesh;
}
function targetTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  for (const [r, f] of [[62, '#2a1650'], [57, '#ff5a5a'], [42, '#ffffff'], [27, '#ff5a5a'], [12, '#ffd34a']] as const) {
    x.fillStyle = f;
    x.beginPath();
    x.arc(64, 64, r, 0, 7);
    x.fill();
  }
  const k = new THREE.CanvasTexture(c);
  k.colorSpace = THREE.SRGBColorSpace;
  return k;
}
export class Training {
  private n = 0;
  private pts = 0;
  private wait = 1.4;
  private live = false;
  private tg: Target[] = [];
  private tex: THREE.CanvasTexture | null = null;
  private over = false;
  private touched = 0;
  constructor(
    readonly p: Play,
    readonly id: DrillId,
    readonly done: (stars: number, pts: number) => void,
  ) {
    const { m, view } = p;
    if (id !== 'recv') {
      this.tex = targetTex();
      const g = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
      const L: [number, number, number, number][] = id === 'serve' ? [[-2.6, -6.8, 1.45, 3], [2.4, -6.2, 1.45, 2], [0, -3.4, 1.3, 3]] : [[-2.9, -6.9, 1.5, 3], [2.9, -6.9, 1.5, 3], [0, -5, 1.5, 1]];
      for (const [x, z, r, pts] of L) {
        const e = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
        e.position.set(x, 0.018, z);
        e.scale.setScalar(r);
        view.extra.add(e);
        this.tg.push({ x, z, r, pts, m: e });
      }
    }
    m.onFloor = (x, z) => this.floor(x, z);
    p.hook = { ev: (e) => this.ev(e), tick: (dt) => this.tick(dt) };
    this.ui();
    const h = id === 'serve' ? t('volei.t.h1', 'Mire com o direcional e solte no verde!') : id === 'recv' ? t('volei.t.h2', 'Corra até o círculo e aperte PASSE!') : t('volei.t.h3', 'Aperte ATACAR e mire nos alvos!');
    p.hud.hint('t', id === 'serve' ? 'target' : id === 'recv' ? 'bump' : 'spike', h);
    m.held = -1;
    this.place();
  }
  private ui(): void {
    this.p.hud.drill(`<div class="vb-t" style="--c:#ff7a4a"><span>${ic('ball', 22)}</span><b>${Math.min(BALLS, this.n)}/${BALLS}</b></div><div class="vb-t" style="--c:#3ac468"><span>${ic('star', 22)}</span><b>${this.pts}</b></div>`);
  }
  private place(): void {
    const { m } = this.p;
    const me = m.pl[0];
    const [x, z] = this.id === 'serve' ? [1.4, 9.75] : this.id === 'recv' ? [0, 6] : [-1.2, 4.6];
    me.mem.tx = x;
    me.mem.tz = z;
  }
  private next(): void {
    const { m } = this.p;
    const me = m.pl[0];
    this.live = true;
    this.touched = 0;
    this.n++;
    this.ui();
    if (this.id === 'serve') {
      m.toPre(false);
      this.place();
      return;
    }
    if (this.id === 'recv') {
      // saque de máquina: cada vez um pouco mais longe da criança
      const hard = this.n / BALLS;
      const b = newBall();
      const tx = Math.max(-3.6, Math.min(3.6, me.x + (m.rnd() - 0.5) * (2 + hard * 4.5)));
      const tz = 4 + m.rnd() * 3.6;
      m.launch(
        (o) => {
          Object.assign(o, b, { x: (m.rnd() - 0.5) * 5, y: 1.7, z: -8.8 });
          lob(o, m.spec, tx, 0.2, tz, 4.6 - hard * 0.9);
        },
        1,
        0,
      );
      sfx.play('volei.bump');
      return;
    }
    const tx = (m.rnd() - 0.5) * 4.6;
    m.launch(
      (o) => {
        Object.assign(o, newBall(), { x: tx * 0.2 + 1.6, y: 1.9, z: 1.7 });
        lob(o, m.spec, tx, 2.4, 1.15, 4.9);
      },
      0,
      2,
      'set',
    );
    // na 2ª bola do time a cortada é livre
    m.touches = 1;
    sfx.play('volei.set');
  }
  private score(n: number, text: string): void {
    this.live = false;
    this.wait = 1.25;
    this.pts += n;
    this.ui();
    const { hud } = this.p;
    if (n >= 3) {
      hud.big('+3', text, '#ffe04a');
      sfx.play('volei.point');
    } else if (n > 0) {
      hud.big('+' + n, text);
      sfx.play('volei.coin');
    } else {
      hud.msg(text, 'ball');
      sfx.play('volei.lost', { db: -8 });
    }
  }
  private floor(x: number, z: number): void {
    if (!this.live) return;
    if (this.id === 'recv') return void this.score(0, t('volei.t.miss', 'Quase! Mais uma!'));
    let best = 0;
    for (const g of this.tg)
      if (Math.hypot(x - g.x, z - g.z) < g.r + 0.12) {
        best = Math.max(best, g.pts);
        g.m.scale.setScalar(g.r * 1.25);
      }
    const inn = z < 0 && Math.abs(x) <= 4.65 && z > -9.2;
    if (best) this.p.view.confetti(x, z, 24);
    this.score(best || (inn ? 1 : 0), best ? t('volei.t.bull', 'No alvo!') : inn ? t('volei.t.in', 'Dentro!') : t('volei.t.miss', 'Quase! Mais uma!'));
  }
  private ev(e: Ev): void {
    if (e.k !== 'touch' || !this.live) return;
    if (this.id === 'recv') {
      this.touched++;
      if (this.touched === 1) this.score(e.q > 0.8 ? 3 : e.q > 0.45 ? 2 : 1, e.q > 0.8 ? t('volei.m.perfect', 'Perfeito!') : t('volei.m.good', 'Boa!'));
    }
  }
  private tick(dt: number): void {
    if (this.over) return;
    for (const g of this.tg) g.m.scale.x += (g.r - g.m.scale.x) * Math.min(1, dt * 6);
    for (const g of this.tg) g.m.scale.setScalar(g.m.scale.x);
    if (this.live) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.n >= BALLS) {
      this.over = true;
      const max = BALLS * 3;
      this.done(this.pts >= max * 0.62 ? 3 : this.pts >= max * 0.38 ? 2 : this.pts >= max * 0.15 ? 1 : 0, this.pts);
      return;
    }
    this.next();
  }
  dispose(): void {
    this.p.hook = null;
    this.p.m.onFloor = null;
    for (const g of this.tg) {
      g.m.geometry.dispose();
      (g.m.material as THREE.Material).dispose();
      g.m.removeFromParent();
    }
    this.tex?.dispose();
  }
}
