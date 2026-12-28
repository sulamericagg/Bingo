/* ============================================================
 *  GARIMPO BRUTO — ESCAVAÇÃO (o conjunto): terra solta com física, poeira, área marcada com
 *  estacas + bônus, cabine com monitor e som hidráulico. O jogo chama step()/present() e passa
 *  os ganchos pour/dust/digFloor para as máquinas (machines.ts → Env).
 * ============================================================ */
import * as THREE from 'three';
import './excav.css';
import { t } from '../../../i18n';
import { sfx } from '../../../3d/common/sfx';
import { audio } from '../../../core/audio';
import { success, tap } from '../../../core/haptics';
import { bigMoment, notify } from '../../../ui/notify';
import { speak } from '../../voo/voice';
import type { Excavator } from '../machines';
import { V, type Terrain } from '../terrain';
import { CabUi, type MonData } from './cab';
import { DirtClods } from './dirt';
import { DigSite } from './site';
import { ExcSound } from './sound';

export interface ExcavHost {
  scene: THREE.Scene;
  T: Terrain;
  tier: number;
  root: HTMLElement;
  receiverAt(x: number, y: number, z: number): { take(vol: number, gold: number): number } | null;
  waterY(x: number, z: number): number;
  splash(x: number, z: number): void;
  /** migalha de terra só visual (partícula barata) */
  crumb(x: number, y: number, z: number): void;
  /** paga o bônus da área pronta */
  reward(coins: number): void;
  /** convidado numa sala: não marca área nem ganha bônus (o terreno é do anfitrião) */
  guest: boolean;
}

const TUT_KEY = 'bw-garimpo-exctut';
const _v = new THREE.Vector3();

export class ExcavSystem {
  readonly clods: DirtClods;
  readonly snd = new ExcSound();
  readonly cab: CabUi;
  site: DigSite | null = null;
  private exc: Excavator | null = null;
  private pourT = 9;
  private pourX = 0;
  private pourY = 0;
  private pourZ = 0;
  private progT = 0;
  private prog = 0;
  private mon: MonData = { site: null, tx: 0, ty: 0, tz: 0, ground: 0, ground0: 0, oreD: 0, oreG: 0, grade: 0, fill: 0, yaw: 0, prog: 0 };
  /** áreas terminadas nesta sessão (testes) */
  sitesDone = 0;

  constructor(private h: ExcavHost) {
    this.clods = new DirtClods(
      {
        T: h.T,
        receiverAt: (x, y, z) => h.receiverAt(x, y, z),
        waterY: (x, z) => h.waterY(x, z),
        splash: (x, z) => h.splash(x, z),
        thud: () => sfx.thud(),
      },
      h.tier,
    );
    h.scene.add(this.clods.mesh, this.clods.dust.points);
    this.cab = new CabUi(h.root, () => this.toggleSite(), h.tier <= 0);
  }

  /* ---------------- ganchos das máquinas ---------------- */
  pour = (x: number, y: number, z: number, vol: number, gold: number, spread: number): void => {
    this.clods.pour(x, y, z, vol, gold, spread);
    // migalhas (só visual): o fio de terra fininha entre os torrões
    if (this.h.tier >= 1 && Math.random() < 0.3 * this.h.tier) this.h.crumb(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread);
    this.pourT = 0;
    this.pourX = x;
    this.pourY = y;
    this.pourZ = z;
  };
  dust = (x: number, y: number, z: number, k: number): void => this.clods.dust.puff(x, y, z, k);
  digFloor = (x: number, z: number): number => (this.site && !this.site.done && this.site.inside(x, z) ? this.site.floorY : -1e9);

  private aim = { yaw: 0, dist: 0 };
  digAim = (x: number, z: number): { yaw: number; dist: number } | null => (this.site && !this.site.done && this.site.highest(x, z, 3.6, 8.6, this.aim) ? this.aim : null);

  /* ---------------- área com estacas ---------------- */
  /** marca (ou desmarca) a área na frente da escavadeira que está sendo operada */
  toggleSite(): void {
    const e = this.exc;
    if (!e || this.h.guest) return;
    sfx.click();
    if (this.site && !this.site.done) {
      this.site.dispose();
      this.site = null;
      return;
    }
    this.site?.dispose();
    const T = this.h.T;
    const yaw = e.headYaw();
    const cx = e.pos.x + Math.sin(yaw) * 6.2;
    const cz = e.pos.z + Math.cos(yaw) * 6.2;
    // PROFUNDIDADE = uma camada em direção à faixa mais rica dali (o ouro está em camadas)
    const k = T.idx(cx, cz);
    const dug = Math.max(0, T.h0[k] - T.h[k]);
    const peak = T.oreR[k] > 0 ? T.oreD[k] : 1;
    if (dug > 1.9) {
      // o braço não alcança mais fundo que isso daqui de cima
      notify(t('gb.x.deep', 'Aqui já está bem fundo! Marque em outro lugar.'), { icon: 'target', ms: 3200 });
      return;
    }
    const depth = Math.max(0.65, Math.min(0.9, peak + 0.3 - dug));
    this.site = new DigSite(T, this.h.scene, cx, cz, yaw, depth);
    this.prog = 0;
    this.progT = 0;
    tap('medium');
    sfx.thunk();
    notify(t('gb.x.staked', 'Área marcada! Cave até o chão ficar verde.'), { icon: 'target', ms: 3200 });
    speak(t('gb.x.stakedSay', 'Área marcada. Cave até o chão ficar verde!'), { gap: 600 });
  }
  private checkSite(dt: number): void {
    const s = this.site;
    if (!s || s.done) return;
    this.progT -= dt;
    if (this.progT > 0) return;
    this.progT = 0.35;
    const pr = s.progress();
    this.prog = pr.p;
    if (pr.cells >= 0.9 || pr.p >= 0.965) {
      s.finish();
      this.sitesDone++;
      this.prog = 1;
      // RECOMPENSA COM PESO: quanto mais terra a área pedia, maior o bônus
      const coins = Math.round((40 + s.vol0 * 14) / 5) * 5;
      this.h.reward(coins);
      audio.cash();
      sfx.yay();
      success();
      bigMoment(t('gb.x.done', 'Área pronta! +{n}', { n: coins }), { icon: 'coins', sub: t('gb.x.doneSub', 'Marque a próxima: mais fundo, mais ouro') });
      speak(t('gb.x.doneSay', 'Área pronta! Marque a próxima camada: mais fundo tem mais ouro.'), { gap: 600 });
    }
  }

  /* ---------------- laço ---------------- */
  /** simulação (anfitrião e convidado: os torrões são locais) */
  step(dt: number): void {
    this.pourT += dt;
    if (this.pourT > 0.25 && this.pourT - dt <= 0.25) this.clods.flush(this.pourX, this.pourY, this.pourZ);
    this.clods.update(dt);
    this.checkSite(dt);
  }
  /**
   * por quadro: `exc` = escavadeira que o jogador opera (ou null), `arm` = modo braço,
   * `fp` = câmera da cabine, `quiet` = jogo pausado / janela aberta
   */
  present(dt: number, exc: Excavator | null, arm: boolean, fp: boolean, quiet: boolean, viewH: number): void {
    this.exc = exc;
    this.clods.dust.setViewport(viewH);
    if (!exc || quiet) {
      this.snd.set(0, 0);
      if (!exc) this.snd.stop();
      this.cab.show(false, false);
      return;
    }
    this.snd.set(exc.hyd, exc.strain);
    this.cab.show(fp, arm);
    if (!arm) return;
    if (!this.h.guest) this.firstTime();
    const T = this.h.T;
    const m = this.mon;
    exc.tip(_v);
    const k = T.idx(_v.x, _v.z);
    m.site = this.site;
    m.tx = _v.x;
    m.ty = _v.y;
    m.tz = _v.z;
    m.ground = T.h[k];
    m.ground0 = T.h0[k];
    m.oreD = T.oreR[k] > 0 ? T.oreD[k] : 0;
    m.oreG = T.oreR[k];
    m.grade = T.grade(k, Math.min(_v.y, T.h[k]) - 0.1);
    m.fill = exc.fill;
    m.yaw = exc.headYaw();
    m.prog = this.prog;
    this.cab.draw(dt, m);
  }
  /** 1ª vez no braço: uma frase falada + aviso curto (ícone das estacas piscando no monitor) */
  private said = false;
  private firstTime(): void {
    if (this.said) return;
    this.said = true;
    try {
      if (localStorage.getItem(TUT_KEY) === '1') return;
      localStorage.setItem(TUT_KEY, '1');
    } catch {
      return;
    }
    notify(t('gb.x.tut', 'Toque nas estacas para marcar onde cavar. O monitor mostra a profundidade.'), { icon: 'target', ms: 5200 });
    speak(t('gb.x.tutSay', 'Toque nas estacas para marcar onde cavar. Segure cavar, gire e despeje no caminhão. O monitor mostra a profundidade e onde tem mais ouro.'), { gap: 600 });
  }
  /** estado resumido (testes) */
  info(): Record<string, number> {
    return { clods: this.clods.count, made: this.clods.stat.made, toGround: this.clods.stat.toGround, toRecv: this.clods.stat.toRecv, air: this.clods.airborne, site: this.site ? 1 : 0, prog: this.prog, done: this.sitesDone, floor: this.site?.floorY ?? 0, depth: this.site?.depth ?? 0, snd: this.snd.level, sndOn: this.snd.running ? 1 : 0, mon: this.cab.monitorOn ? 1 : 0, V };
  }
  dispose(): void {
    this.site?.dispose();
    this.site = null;
    this.snd.stop();
    this.clods.dispose();
    this.cab.dispose();
  }
}
