/* ============================================================
 *  POUSO FORÇADO — ABERTURA (≈40 s, "Pular" sempre visível; base: src/3d/cine).
 *  Toca em todo save novo (nenhum voo feito) e pode ser revista em Ajustes → Abertura.
 *  Tudo com os modelos do próprio jogo (avião, aeroporto, céu):
 *   1. Amanhecer: grua sobre a cidade e o aeroporto acordando.
 *   2. No pátio: aviões nos fingers, carrinhos de mala, pessoal acenando.
 *   3. Motor de pertinho: as pás ganham rotação.
 *   4. Decolagem: câmera baixa na beira da pista, o jato passa e sobe.
 *   5. Acima das nuvens, tudo calmo.
 *   6. Alarme: fumaça no motor, o avião balança — o comandante desmaiou.
 *   7. Pôr do sol, a pista lá na frente → título.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { audio } from '../../../core/audio';
import { detectInitialTier } from '../../../core/quality';
import { music } from '../../../audio';
import { play as playSound } from '../../../audio/sound';
import { MODES } from '../../../audio/music/player';
import { sfx } from '../../../3d/common/sfx';
import { Particles, PT } from '../../../3d/common/particles';
import { Cine, Track3, clamp, ease, handheld, lerp, registerTheme, seg, type Stage3D } from '../../../3d/cine';
import { Airport } from '../airport3d';
import { Ambiente, GROUND_ORDER, skyEnv, worldMat } from '../ambiente';
import { groundTexture, runwayTexture } from '../models';
import { vIcon } from '../icons';
import { CG_Z, ENG, WHEEL_Y, buildPlane, gearPose, type ExtRefs } from '../plane3d';
import { liveryOf, loadSave } from '../save';

registerTheme({
  id: 'vooIntro',
  name: 'Voo — Abertura (primeira decolagem)',
  bpm: 96,
  root: 62,
  mode: MODES.lydian,
  prog: [0, 4, 5, 1],
  seed: 5150,
  db: 0.6,
  parts: [
    { role: 'pad', inst: 'strings', vol: 0.7, len: 16, st: { calm: 1, tension: 1, victory: 1 } },
    { role: 'arp', inst: 'epiano', vol: 0.55, oct: 0, pat: 'x.x.x.x.x.x.x.x.', order: [0, 1, 2, 3, 2, 1], st: { calm: 1, victory: 1 } },
    { role: 'bass', inst: 'roundBass', vol: 0.8, pat: 'x.......x...o...', st: { calm: 0.8, tension: 1, victory: 1 } },
    { role: 'lead', inst: 'whistle', vol: 0.5, oct: 1, dens: 0.32, st: { calm: 1, victory: 0.6 } },
    { role: 'lead', inst: 'brass', vol: 0.6, oct: 0, dens: 0.42, st: { victory: 1 } },
    { role: 'perc', inst: 'lowTom', vol: 0.65, pat: 'x..x..x.x..x..x.', st: { tension: 1 } },
    { role: 'drone', inst: 'padDark', vol: 0.7, len: 16, st: { tension: 1 } },
    { role: 'perc', inst: 'brush', vol: 0.6, pat: '..x...x...x...x.', st: { calm: 1, victory: 1 } },
  ],
});

/* ------------------------------ roteiro (s) ------------------------------ */
const T_APRON = 6.4;
const T_ENGINE = 12;
const T_ROLL = 16.6;
const T_ABOVE = 23.6;
const T_ALARM = 28.8;
const T_SUNSET = 33.6;
const T_TITLE = 35;
const DUR = 41;
const FADE = 0.28;

const _v = new THREE.Vector3();
const _p = new THREE.Vector3();

class VooIntro {
  private c: Cine;
  private st: Stage3D;
  private amb: Ambiente;
  private air: Airport;
  private e: ExtRefs;
  private plane = new THREE.Group();
  private fx = new Particles(260);
  private tier = detectInitialTier();
  private done = new Set<string>();
  private junk: { dispose(): void }[] = [];
  private sun: THREE.DirectionalLight;
  // trilhas de câmera
  private a = new Track3([[0, -420, 210, -1720], [3, -230, 118, -1420], [T_APRON + 0.4, 20, 46, -1130]]);
  private aL = new Track3([[0, 520, 0, -700], [T_APRON + 0.4, 420, 14, -700]]);
  private b = new Track3([[T_APRON, 214, 9, -655], [T_ENGINE + 0.3, 236, 3.4, -575]]);
  private bL = new Track3([[T_APRON, 300, 6, -600], [T_ENGINE + 0.3, 296, 7, -510]]);

  constructor(root: HTMLElement) {
    this.c = new Cine({
      id: 'voo',
      root,
      duration: DUR,
      music: 'vooIntro',
      vignette: 'rgba(20,8,48,.42)',
      grade: 'saturate(1.08) contrast(1.03)',
      iconBg: '#ffd34a',
      subs: [
        { t: 0.9, end: 6, icons: [vIcon('plane', 40)], text: () => t('voo.i.s1', 'Mais um dia começa no aeroporto da Bloop Air') },
        { t: 6.9, end: 11.6, icons: [vIcon('bag', 40), vIcon('crew', 40)], text: () => t('voo.i.s2', 'Malas a bordo, todo mundo no lugar!') },
        { t: 12.4, end: 16.2, icons: [vIcon('orbit', 40)], text: () => t('voo.i.s3', 'Motores ligados...') },
        { t: 17, end: 22.8, icons: [vIcon('up', 40)], text: () => t('voo.i.s4', 'E lá vamos nós!') },
        { t: 24, end: 28.4, icons: [vIcon('snack', 40)], text: () => t('voo.i.s5', 'Lá em cima, tudo calmo. Hora do lanche!') },
        { t: 29.4, end: 33.4, icons: [vIcon('warn', 40), vIcon('yoke', 40)], text: () => t('voo.i.s6', 'Ei! O comandante desmaiou! Quem pousa este avião?') },
      ],
      title: { at: T_TITLE, text: () => t('voo.name', 'Pouso Forçado').toUpperCase(), tagline: () => t('voo.i.tag', 'Agora é com vocês!'), colors: ['#fff2a8', '#ffc23a', '#ff7a1e', '#3a1168'], top: '26%' },
    });
    const tier = this.tier;
    const st = (this.st = this.c.stage3d(tier, { fov: 42, near: 1.2, far: 160000, shadows: true }));
    st.r.toneMapping = THREE.ACESFilmicToneMapping;
    st.r.toneMappingExposure = 1.05;
    this.amb = new Ambiente(st.scene, tier);
    this.sun = this.amb.sunL;
    if (tier >= 2) {
      const s = this.sun;
      s.castShadow = true;
      s.shadow.mapSize.set(2048, 2048);
      const sc = s.shadow.camera;
      sc.left = sc.bottom = -70;
      sc.right = sc.top = 70;
      sc.near = 200;
      sc.far = 1800;
      s.shadow.bias = -0.0008;
      s.shadow.normalBias = 0.12;
    }
    const gT = groundTexture(tier >= 2 ? 2048 : 1024);
    gT.repeat.set(3, 3);
    const rT = runwayTexture(tier >= 1);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200000, 200000), worldMat({ map: gT, kind: 'terra' }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -4, 10000);
    ground.renderOrder = GROUND_ORDER;
    st.scene.add(ground);
    this.air = new Airport(tier, gT, rT);
    st.scene.add(this.air.group, this.air.blob);
    this.e = buildPlane(liveryOf(loadSave()), { standard: tier >= 2, tier, env: tier >= 2 ? skyEnv(st.r) : null });
    this.e.group.position.z = -CG_Z;
    this.plane.add(this.e.group);
    st.scene.add(this.plane, this.fx.obj);
    this.fx.floorY = -9999;
    this.junk.push(gT, rT, this.air, this.amb, this.e, this.fx);
    this.c.onFrame = (tt, dt) => this.frame(tt, dt);
    this.c.onDispose = () => {
      audio.engineStop();
      for (const j of this.junk) j.dispose();
    };
    // aquece os programas antes do primeiro quadro (sem engasgo no meio da cena)
    st.r.compile(st.scene, st.cam);
  }
  play(): Promise<void> {
    audio.engineStart();
    audio.engineSet(0, 0);
    return this.c.play();
  }
  private cue(k: string, fn: () => void): void {
    if (this.done.has(k)) return;
    this.done.add(k);
    fn();
  }

  private frame(tt: number, dt: number): void {
    const c = this.st.cam;
    const e = this.e;
    const cuts = [0, T_APRON, T_ENGINE, T_ROLL, T_ABOVE, T_ALARM, T_SUNSET];
    let n = 0;
    while (n < cuts.length - 1 && tt >= cuts[n + 1]) n++;
    // corte com um piscar de fade
    const next = cuts[n + 1] ?? 1e9;
    this.c.fade(next - tt < FADE && n !== 4);

    // ---- avião ----
    let x = 0;
    let y = 0;
    let z = -70;
    let pitch = 0;
    let roll = 0;
    let gear = 1;
    let flap = 0.5;
    let rpm = 0.12;
    let sky = lerp(0.78, 0.5, seg(tt, 0, T_ENGINE));
    let speed = 0;
    if (n === 2) rpm = 0.12 + ease(seg(tt, T_ENGINE, T_ROLL)) * 0.75;
    if (n === 3) {
      const k = tt - T_ROLL;
      const a = 19;
      speed = a * k;
      z = -110 - 0.5 * a * k * k;
      rpm = 1;
      sky = 0.42;
      const u = Math.max(0, k - 4.3);
      pitch = ease(u / 1.5) * 0.24;
      y = u * u * 7;
      gear = 1 - seg(k, 5.8, 7.4);
    } else if (n >= 4) {
      // acima das nuvens / descendo no pôr do sol
      const k = tt - T_ABOVE;
      speed = 125;
      gear = 0;
      flap = 0;
      rpm = 0.8;
      if (n < 6) {
        z = 12000 - k * 125;
        y = 1580 + Math.sin(k * 0.6) * 4;
        pitch = 0.035;
        roll = Math.sin(k * 0.5) * 0.05;
        sky = 0.3;
        if (n === 5) {
          const q = tt - T_ALARM;
          roll = Math.sin(q * 2.1) * 0.3 * ease(q / 0.8) + 0.12;
          pitch = -0.1 * ease(q / 1.5) + Math.sin(q * 3.3) * 0.035;
          y -= q * q * 6;
          sky = lerp(0.3, 0.55, seg(q, 0, 4));
          rpm = 0.5;
        }
      } else {
        const q = tt - T_SUNSET;
        z = 1750 - q * 62;
        y = 118 - q * 4.6;
        x = Math.sin(q * 0.7) * 5;
        roll = Math.sin(q * 0.9) * 0.06;
        pitch = 0.05;
        gear = seg(q, 0.2, 2);
        flap = 1;
        sky = 0.93;
      }
    }
    this.plane.position.set(x, y - WHEEL_Y, z);
    this.plane.rotation.set(pitch, 0, -roll, 'YXZ');
    gearPose(e, gear, n === 3 && y < 0.5 ? (speed * dt) / 0.58 : 0);
    for (const f of e.flaps) (f.rotation.x = flap * 0.5), (f.children[0].position.z = flap * 0.36);
    for (const s of e.slats) (s.rotation.x = -flap * 0.3), s.children[0].position.set(0, -flap * 0.05, -flap * 0.18);
    for (const s of e.spoilers) s.rotation.x = 0;
    e.ailerons[0].rotation.x = -roll * 0.8;
    e.ailerons[1].rotation.x = roll * 0.8;
    for (const s of e.elevators) s.rotation.x = -pitch * 0.9;
    e.wings[0].rotation.z = -(n >= 3 ? 0.02 * Math.min(1, speed / 80) : 0);
    e.wings[1].rotation.z = -e.wings[0].rotation.z;
    for (let i = 0; i < 2; i++) {
      const r = n === 5 && i === 1 ? 0.25 : rpm;
      e.fans[i].rotation.z += dt * r * 60;
      e.fanBlur[i].rotation.z -= dt * r * 9;
      (e.fanBlur[i].material as THREE.MeshBasicMaterial).opacity = clamp((r - 0.35) * 1.3, 0, 0.8);
      const bad = n === 5 && i === 1;
      e.engFire[i].visible = bad;
      if (bad) e.engFire[i].scale.set(1 + Math.sin(tt * 23) * 0.15, 1 + Math.sin(tt * 17) * 0.25, 1);
    }
    e.beacon.visible = tt % 1.1 < 0.14;
    const sb = tt % 1.3;
    for (const s of e.strobes) s.visible = sb < 0.05 || (sb > 0.14 && sb < 0.19);
    for (const s of e.landing) s.visible = gear > 0.5;
    e.paint.emissiveIntensity = clamp((sky - 0.5) * 2, 0, 0.9);

    // ---- câmera (acompanha o avião nos planos do ar) ----
    const P = this.plane.position;
    c.rotation.set(0, 0, 0);
    let hand = 0.7;
    if (n === 0) {
      this.a.at(tt, c.position);
      c.lookAt(this.aL.at(tt, _v));
    } else if (n === 1) {
      this.b.at(tt, c.position);
      c.lookAt(this.bL.at(tt, _v));
    } else if (n === 2) {
      const k = ease(seg(tt, T_ENGINE, T_ROLL));
      c.position.set(lerp(-11.5, -8.6, k), lerp(3.4, 1.9, k), z - lerp(16, 12.6, k));
      c.lookAt(_v.set(lerp(-3.2, -ENG.x + 0.5, k), lerp(2.6, 1.75, k), z - 5.5));
      hand = 0.4 + k * 1.4;
    } else if (n === 3) {
      const k = tt - T_ROLL;
      c.position.set(-33, 1.7, -330);
      c.lookAt(_v.set(P.x, P.y + 1.2, P.z - 2));
      const d = c.position.distanceTo(P);
      hand = 1 + clamp(1 - Math.abs(d - 40) / 60, 0, 1) * 5;
      if (k > 3.6) this.cue('passa', () => sfx.whoosh());
    } else if (n === 4) {
      const k = seg(tt, T_ABOVE, T_ALARM);
      const a = lerp(-2.35, -1.5, ease(k));
      c.position.set(P.x + Math.sin(a) * 40, P.y + lerp(9, 3, k), P.z + Math.cos(a) * 46);
      c.lookAt(_v.set(P.x, P.y + 1, P.z));
    } else if (n === 5) {
      const q = tt - T_ALARM;
      c.position.set(P.x + 20 - q * 1.2, P.y + 5 + q, P.z - 27 + q * 1.5);
      c.lookAt(_v.set(P.x + 2, P.y + 0.6, P.z - 2));
      hand = 5 * (1 - seg(q, 2.5, 5) * 0.5);
    } else {
      const q = tt - T_SUNSET;
      c.position.set(P.x + 9 - q * 0.6, P.y + 11 + q * 0.5, P.z + 52 + q * 1.4);
      c.lookAt(_v.set(P.x * 0.5, P.y - 8, P.z - 160));
      hand = 0.8;
    }
    // em pé: recua para o avião inteiro caber na largura
    if (n >= 2 && n !== 3 && this.st.w < this.st.h) c.position.sub(P).multiplyScalar(n === 2 ? 1.25 : 1.6).add(P);
    if (n === 2) c.position.y = Math.min(c.position.y, 4);
    handheld(c, tt, hand);
    c.updateMatrixWorld();

    // ---- fumaça do motor doente ----
    if (n === 5) {
      _p.set(ENG.x, ENG.y + 0.3, ENG.z1 + 1 - CG_Z).applyEuler(this.plane.rotation).add(P);
      for (let i = 0; i < 2; i++)
        this.fx.emit(_p.x + (Math.random() - 0.5), _p.y, _p.z + Math.random() * 3, (Math.random() - 0.5) * 2, 1, 26 + Math.random() * 8 - 125, { tile: PT.Smoke, color: Math.random() < 0.7 ? '#3c3a46' : '#6a6470', life: 1.5, size: 1.6, grow: 4 });
    }
    this.fx.update(dt, c.fov, this.st.h);

    // ---- mundo ----
    if (n === 4) this.cue('mar', () => this.amb.clouds.sea(P));
    this.amb.update(sky, c.position);
    if (this.sun.castShadow) {
      _v.copy(n === 1 ? _p.set(280, 0, -560) : P);
      this.sun.position.copy(_v).addScaledVector(this.amb.sunDir, 900);
      this.sun.target.position.copy(_v);
    }
    const low = n < 4 || n === 6;
    this.air.update(dt, low, sky, 5, 1.2);
    const bl = this.air.blob;
    bl.visible = !this.sun.castShadow && n >= 2 && n <= 3;
    bl.position.set(P.x, 0.12, P.z);
    this.amb.inCloud = this.amb.clouds.update(dt, c.position, P, 0, n >= 4 && n < 6, tt) * 0.5;

    // ---- som ----
    audio.engineSet(n === 0 || n === 1 ? 0 : rpm * (n === 6 ? 0.4 : 0.85), clamp(speed / 160, 0, 1));
    if (n === 1) this.cue('dingdong', () => playSound('siren'));
    if (n === 3) this.cue('go', () => sfx.whoosh());
    if (n === 4) this.cue('ding', () => sfx.ding());
    if (n === 5) {
      this.cue('alarme', () => {
        music.setState('tension');
        audio.siren(2.4);
        sfx.crash();
        this.c.flash(0.7, '#ff4d4d');
      });
      const q = tt - T_ALARM;
      if (q > 1.4) this.cue('f2', () => this.c.flash(0.35, '#ff4d4d'));
      if (q > 2.8) this.cue('f3', () => this.c.flash(0.35, '#ff4d4d'));
    }
    if (n === 6) this.cue('fim', () => music.setState('victory'));

    const st = this.st;
    st.r.autoClear = false;
    st.r.clear();
    st.render();
    if (this.amb.clouds.wash.visible) st.r.render(this.amb.clouds.washScene, this.amb.clouds.washCam);
  }
}

export function playIntro(root: HTMLElement): Promise<void> {
  return new VooIntro(root).play();
}
