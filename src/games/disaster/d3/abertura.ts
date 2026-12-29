/* ============================================================
 *  DESASTRES 3D — abertura no próprio motor (≈17 s, "Pular" sempre visível): a Cidade de verdade, com os
 *  Bloops correndo; caem meteoros, passa o tornado e a onda entra pela avenida, até o nome do jogo.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import type { Disaster3D } from './game3d';

const CSS = `
.d3-root.abre .d3-hud,.d3-root.abre .d3-ctl,.d3-root.abre>*:not(canvas):not(.d3-ab):not(.d3-fade):not(.d3-cine){visibility:hidden!important}
.d3-ab{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:'Fredoka',system-ui,sans-serif;color:#fff}
.d3-ab i{position:absolute;left:0;right:0;height:8.5%;background:#05060b}.d3-ab i.a{top:0}.d3-ab i.b{bottom:0}
.d3-ab button{position:absolute;right:calc(var(--edge-r,10px) + 6px);top:calc(8.5% + 8px);pointer-events:auto;min-width:64px;min-height:40px;border:0;border-radius:10px;background:rgba(12,16,28,.55);color:#fff;font:500 14px 'Fredoka',system-ui,sans-serif;cursor:pointer}
.d3-ab b{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;font-weight:600;font-size:min(7.2vw,54px);line-height:1.05;letter-spacing:.3px;text-shadow:0 2px 18px rgba(0,0,0,.55);opacity:0;transition:opacity .7s ease}
.d3-ab b.on{opacity:1}
.d3-ab u{position:absolute;inset:0;background:#0b0f18;opacity:1;transition:opacity .35s linear;text-decoration:none}
.d3-ab u.off{opacity:0}.d3-ab u.off.meio{opacity:.42}
.d3-ab b,.d3-ab button{z-index:2}
`;
const A = 11.7; // eixo das avenidas
type V = [number, number, number];
/** planos: [início, fim, de, para, olhaDe, olhaPara, fov] */
const PLANOS: [number, number, V, V, V, V, number][] = [
  [0, 3.9, [-A - 1.2, 1.5, -31], [-A - 0.4, 2.1, -15], [-A, 3.4, 4], [-A + 0.4, 5, 10], 60],
  [3.9, 8.3, [-A + 2.6, 1.3, -14], [-A + 3.2, 2.2, -16.5], [-A - 1, 5, 2], [-A - 1, 2.4, 2], 64],
  [8.3, 12.2, [A - 2.4, 1.5, -25], [A - 3, 2.6, -28], [A, 7, 6], [A, 8.5, -4], 66],
  [12.2, 17.4, [3.5, 6.4, -A - 0.5], [9, 8.6, -A], [-22, 2.4, -A + 1], [-16, 3.4, -A + 1], 62],
];
export class Abertura {
  private t = 0;
  private el: HTMLElement;
  private feito = new Set<string>();
  private ended = false;
  constructor(private g: Disaster3D) {
    if (!document.getElementById('d3-ab-css')) {
      const st = document.createElement('style');
      st.id = 'd3-ab-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const el = (this.el = document.createElement('div'));
    el.className = 'd3-ab';
    el.innerHTML = '<i class="a"></i><i class="b"></i><b></b><u></u><button type="button" data-touch-ignore></button>';
    (el.children[2] as HTMLElement).textContent = t('dz.name', 'Sobreviva aos Desastres');
    const bt = el.querySelector('button')!;
    bt.textContent = t('intro2.skip', 'Pular');
    bt.addEventListener('click', (e) => {
      e.stopPropagation();
      this.fim();
    });
    g.root.appendChild(el);
    g.root.classList.add('abre');
    g.forceRound('cidade', ['meteoros'], 77, 2);
    g.phase = 'prepare';
    g.phaseT = 0;
    g.phaseDur = 1e9;
    for (const p of g.players) if (p.bot) g.plan(p, 'meteoros');
  }
  private uma(k: string, t0: number, f: () => void): void {
    if (this.t < t0 || this.feito.has(k)) return;
    this.feito.add(k);
    f();
  }
  step(dt: number): void {
    const g = this.g;
    this.t += Math.min(dt, 0.05);
    const me = g.me;
    me.alive = true;
    me.pos.set(0, 40, 0);
    me.vel.set(0, 0, 0);
    this.uma('abre', 0.15, () => this.el.children[3].classList.add('off'));
    const bate = (x: number, y: number, z: number, r: number, pw: number, cava: boolean) => {
      g.kit?.blast(x, y, z, r, pw);
      if (cava) g.kit?.dig(x, z, 1.9, 1.1);
      g.env.gfx?.particles.burst('fire', { x, y: y + 0.4, z }, { count: 26, size: 2.4, speed: 5 });
      g.env.gfx?.particles.burst('smoke', { x, y: y + 0.6, z }, { count: 16, size: 3.4, speed: 3 });
      g.puff(new THREE.Vector3(x, y, z), 10, 6);
      g.shake = 0.7;
    };
    this.uma('ceu', 3.4, () => {
      g.setPhase('disaster', 1e9);
      g.beginDisaster('meteoros');
    });
    this.uma('m1', 4.7, () => bate(-A - 4.2, 5.4, 0, 3.4, 160, false));
    this.uma('m2', 5.6, () => bate(-A + 0.6, 0, -4.5, 2.6, 60, true));
    this.uma('m3', 6.6, () => bate(-A - 4.2, 2.2, 3, 3.6, 220, false));
    this.uma('tn', 8.2, () => {
      g.endDisasters(true);
      g.beginDisaster('tornado');
      Object.assign(g.tornado, { x: A - 1, z: 13, vx: 0, vz: -2.6 });
    });
    this.uma('on', 12.1, () => {
      g.endDisasters(true);
      g.tornadoMesh.visible = false;
      g.beginDisaster('tsunami');
      if (g.fluid) {
        g.fluid.front = -33;
        g.fluid.level = 3.6;
        g.fluid.target = 4.2;
      }
    });
    this.uma('nome', 14.2, () => {
      this.el.children[2].classList.add('on');
      this.el.children[3].classList.add('meio');
    });
    this.uma('apaga', 17, () => this.el.children[3].classList.remove('off', 'meio'));
    if (this.t > 17.4) this.fim();
  }
  camera(cam: THREE.PerspectiveCamera): void {
    const p = PLANOS.find((q) => this.t < q[1]) ?? PLANOS[PLANOS.length - 1];
    const u = Math.min(1, Math.max(0, (this.t - p[0]) / (p[1] - p[0])));
    const k = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
    const m = (a: V, b: V, i: number) => a[i] + (b[i] - a[i]) * k;
    const s = this.g.shake * 0.12;
    cam.position.set(m(p[2], p[3], 0) + (Math.random() - 0.5) * s, m(p[2], p[3], 1) + (Math.random() - 0.5) * s, m(p[2], p[3], 2));
    cam.lookAt(m(p[4], p[5], 0), m(p[4], p[5], 1), m(p[4], p[5], 2));
    if (cam.fov !== p[6]) {
      cam.fov = p[6];
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }
  fim(): void {
    if (this.ended) return;
    this.ended = true;
    this.el.remove();
    this.g.root.classList.remove('abre');
    this.g.endDisasters(true);
    this.g.fimAbertura();
  }
}
