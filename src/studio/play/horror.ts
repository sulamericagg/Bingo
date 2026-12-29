/* ============================================================
 *  BLOOP STUDIO — kit de terror na hora de jogar: sons, lanterna,
 *  coração quando a criatura chega perto e a cara do susto.
 *  Sem sangue. O susto não pisca (um clarão só, e parado para quem
 *  pediu menos movimento no aparelho).
 * ============================================================ */
import * as THREE from 'three';
import { engine } from '../../audio/engine';
import { definePack, play, preloadPack, type SoundDef } from '../../audio/sound';
import { grains, knock, noise, thump, tone, type V } from '../../audio/dsp';

const S = (r: (v: V) => void, dur: number, o: Partial<SoundDef> = {}): SoundDef => ({ r, dur, ...o });
let ready = false;
/** receitas próprias, tocadas pelo nome completo do pacote */
function sounds(): void {
  if (ready) return;
  ready = true;
  definePack({
    id: 'terror',
    name: 'Terror (Estúdio)',
    sounds: {
      // dobradiça seca: estalos que aceleram e param
      creak: S((v) => {
        for (let t = 0, i = 0; t < 1.5 && i < 70; i++) {
          const k = t / 1.5;
          knock(v, { fs: [420 + 260 * k, 1150 + 500 * k], dur: 0.05, vol: 0.32 * (0.35 + Math.sin(Math.PI * k)), q: 16, delay: t, kind: 'pink' });
          t += 1 / (16 + 34 * k + v.r() * 6);
        }
        tone(v, { f: 210, f2: 330, dur: 1.4, vol: 0.05, type: 'sawtooth', lp: 900, a: 0.3, vib: [9, 60] });
      }, 1.8, { rev: 0.35, max: 2 }),
      growl: S((v) => {
        tone(v, { f: 62, f2: 44, dur: 1.5, vol: 0.4, type: 'sawtooth', lp: 380, q: 5, a: 0.25, vib: [27, 160] });
        tone(v, { f: 93, f2: 70, dur: 1.3, vol: 0.2, type: 'sawtooth', lp: 620, q: 3, a: 0.3, vib: [31, 200] });
        noise(v, { kind: 'brown', dur: 1.5, vol: 0.3, ft: 'lowpass', f: 420, a: 0.3 });
      }, 1.8, { rev: 0.3, max: 2 }),
      heart: S((v) => {
        thump(v, { f: 62, dur: 0.16, vol: 0.7 });
        thump(v, { f: 52, dur: 0.2, vol: 0.5, delay: 0.24 });
      }, 0.6, { max: 1, pitch: 0 }),
      whisper: S((v) => {
        for (let i = 0; i < 5; i++) noise(v, { kind: 'white', dur: 0.16 + v.r() * 0.14, vol: 0.12, f: 2200 + v.r() * 2600, q: 2.5, a: 0.05, delay: i * 0.24 + v.r() * 0.06 });
      }, 1.6, { rev: 0.6, max: 2 }),
      scream: S((v) => {
        for (const [f, d] of [[880, 0], [932, 0.01], [1318, 0.02]] as const) tone(v, { f: f * 0.7, f2: f * 1.25, dur: 0.95, vol: 0.16, type: 'sawtooth', lp: 5200, a: 0.015, vib: [13, 220], delay: d });
        noise(v, { kind: 'white', dur: 0.8, vol: 0.22, f: 2400, q: 0.9, a: 0.01 });
        thump(v, { f: 48, dur: 0.6, vol: 0.8 });
        grains(v, { n: 12, span: 0.3, dur: 0.05, vol: 0.15, f: [900, 4200], q: 4 });
      }, 1.3, { rev: 0.3, max: 1, duck: 0.6, db: 3 }),
    },
  });
}
export type HorrorSound = 'creak' | 'growl' | 'heart' | 'whisper' | 'scream';
export function horrorSound(n: HorrorSound, db = 0): void {
  sounds();
  engine.unlock();
  play('terror.' + n, { db });
}
/** deixa os sons prontos antes da hora (susto atrasado não assusta) */
export function loadHorror(): void {
  sounds();
  void preloadPack('terror').catch(() => undefined);
}

/** cara do susto: desenho nosso, olhos fundos e boca aberta, sem sangue */
const FACE = `<svg viewBox="0 0 200 240" aria-hidden="true"><defs><radialGradient id="bsf" cx="50%" cy="42%" r="62%"><stop offset="0" stop-color="#e9e6dc"/><stop offset=".62" stop-color="#a9a596"/><stop offset="1" stop-color="#24221e"/></radialGradient><radialGradient id="bse"><stop offset=".45" stop-color="#000"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
<path d="M100 6c52 0 80 42 78 96-2 62-38 132-78 132S24 164 22 102C20 48 48 6 100 6z" fill="url(#bsf)"/>
<ellipse cx="65" cy="92" rx="33" ry="36" fill="url(#bse)"/><ellipse cx="135" cy="92" rx="33" ry="36" fill="url(#bse)"/>
<circle cx="67" cy="96" r="4.5" fill="#fff"/><circle cx="133" cy="96" r="4.5" fill="#fff"/>
<path d="M92 128l8-12 8 12" fill="none" stroke="#3a372f" stroke-width="3"/>
<path d="M100 146c22 0 32 16 30 40-1 22-14 38-30 38s-29-16-30-38c-2-24 8-40 30-40z" fill="#050505"/>
<path d="M34 60c14-14 32-14 46-2M166 60c-14-14-32-14-46-2M46 150c4 18 10 30 18 42M154 150c-4 18-10 30-18 42" fill="none" stroke="#5a564a" stroke-width="3" stroke-linecap="round" opacity=".7"/></svg>`;

export class Horror {
  private torch: THREE.SpotLight | null = null;
  private beatT = 0;
  private growlT = 2;
  private face: HTMLElement | null = null;
  private faceT = 0;
  /** tremor da câmera (s restantes) */
  shake = 0;

  constructor(
    private root: THREE.Object3D,
    private layer: HTMLElement,
    torch: boolean,
  ) {
    loadHorror();
    if (torch) {
      this.torch = new THREE.SpotLight('#fff0cf', 60, 34, 0.5, 0.55, 1.35);
      root.add(this.torch, this.torch.target);
    }
  }

  /** `near` = distância da criatura mais perto que está vindo (Infinity = nenhuma) */
  update(dt: number, me: THREE.Vector3, cam: THREE.Camera, near: number): void {
    if (this.torch) {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      this.torch.position.set(me.x, me.y + 0.75, me.z).addScaledVector(f, 0.55);
      this.torch.target.position.copy(this.torch.position).addScaledVector(f, 8);
    }
    this.beatT -= dt;
    if (near < 14 && this.beatT <= 0) {
      this.beatT = 0.45 + near * 0.06;
      horrorSound('heart', 2 - near * 0.8);
    }
    this.growlT -= dt;
    if (near < 18 && this.growlT <= 0) {
      this.growlT = 5 + Math.random() * 4;
      horrorSound('growl', -near * 0.6);
    }
    this.shake = Math.max(0, this.shake - dt);
    if (this.face && (this.faceT -= dt) <= 0) {
      this.face.remove();
      this.face = null;
    }
  }

  scare(): void {
    horrorSound('scream');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.shake = 0.6;
    this.face?.remove();
    this.face = document.createElement('div');
    this.face.className = 'bs-scare';
    this.face.innerHTML = FACE;
    this.layer.appendChild(this.face);
    this.faceT = 0.85;
  }

  dispose(): void {
    this.face?.remove();
    if (this.torch) {
      this.root.remove(this.torch, this.torch.target);
      this.torch.dispose();
    }
  }
}
