/* ============================================================
 *  VÔLEI BLOOP — abertura (≈29 s, pulável; toca em TODO save novo).
 *   1) praia no fim da tarde: o Bloop treina sozinho, bola para o alto... e a bola foge;
 *   2) ela para na mão do treinador, que procura gente para o time; ele devolve a bola e joga o uniforme;
 *   3) corta para a Grande Final sonhada: levantamento, corrida, salto em câmera lenta, cortada, torcida + título.
 *  Mesmos cenários, atletas e bola do jogo; tudo em função do tempo (dá para pular para qualquer ponto).
 * ============================================================ */
import * as THREE from 'three';
import { detectInitialTier } from '../../../core/quality';
import { sfx } from '../../../audio';
import { MODES } from '../../../audio/music/player';
import { Cine, clamp, ease, easeOut, lerp, registerTheme, seg, Track3 } from '../../../3d/cine';
import { Particles, PT } from '../../../3d/common/particles';
import { mySpec, npcSpec } from '../../../3d/paper';
import { t } from '../../../i18n';
import '../audio';
import { type AthleteDef, AthleteSet, type AthState, newAth } from '../athlete';
import { Arena } from '../arena/arena';
import { createLook, type Look } from '../arena/look';
import { venueById } from '../arena/venues';
import { ballById, teamById, uniById } from '../data';
import { ic } from '../icons';
import { BallMesh } from '../view';

registerTheme({
  id: 'voleiIntro',
  name: 'Vôlei Bloop — Abertura (falta um)',
  bpm: 122,
  root: 62,
  mode: MODES.mixo,
  prog: [0, 3, 4, 3],
  seed: 9907,
  db: 0.8,
  parts: [
    { role: 'pad', inst: 'padWarm', vol: 0.55, len: 16, st: { calm: 1, victory: 0.8 } },
    { role: 'arp', inst: 'musicbox', vol: 0.55, pat: 'x..x..x.x..x..x.', order: [0, 2, 1, 2], st: { calm: 1, victory: 1 } },
    { role: 'bass', inst: 'pluckBass', vol: 0.75, pat: 'x.....x.x.......', st: { calm: 1, victory: 1 } },
    { role: 'perc', inst: 'snap', vol: 0.5, pat: '....x.......x...', st: { calm: 1, victory: 1 } },
    { role: 'lead', inst: 'vibes', vol: 0.7, oct: 1, dens: 0.45, st: { calm: 0.8, victory: 1 } },
    { role: 'perc', inst: 'shaker', vol: 0.45, pat: 'x.x.x.x.x.x.x.x.', st: { victory: 1 } },
    { role: 'bell', inst: 'bell', vol: 0.4, oct: 2, len: 2, st: { victory: 1 } },
  ],
});

/* ------------------------------ roteiro (s) ------------------------------ */
const T_LOST = 5.6; // a bola escapa
const T_CATCH = 7.3; // treinador segura
const T_ASK = 9.2;
const T_BACK = 11.6; // devolve a bola
const T_WEAR = 13.4; // uniforme
const T_ARENA = 16;
const T_SET = 18; // levantamento
const T_JUMP = 19.35;
const T_HIT = 21; // cortada (depois da câmera lenta)
const T_FLOOR = 21.45;
const T_TITLE = 23;
const T_END = 29;

const IC = (n: string) => ic(n, 28);
const SUBS = [
  { t: 0.7, end: 5.2, icons: [IC('ball')], text: () => t('volei.i.s1', 'Todo fim de tarde, o Bloop treinava sozinho.') },
  { t: T_LOST + 0.1, end: T_ASK - 0.2, icons: [IC('whistle')], text: () => t('volei.i.s2', 'Um dia, a bola parou na mão do treinador.') },
  { t: T_ASK, end: T_WEAR - 0.1, icons: [IC('people')], text: () => t('volei.i.s3', '"Falta gente no meu time. Quer jogar?"') },
  { t: T_WEAR, end: T_ARENA - 0.3, icons: [IC('shirt'), IC('star')], text: () => t('volei.i.s4', 'Uniforme novo, sonho novo!') },
  { t: T_ARENA + 0.4, end: T_HIT - 0.3, icons: [IC('trophy')], text: () => t('volei.i.s5', 'Da várzea até a Grande Final!') },
];
/** parábola entre dois pontos com altura extra h */
const arc = (o: THREE.Vector3, k: number, a: readonly number[], b: readonly number[], h: number) => o.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k) + h * 4 * k * (1 - k), lerp(a[2], b[2], k));

interface Set3 {
  scene: THREE.Scene;
  look: Look;
  arena: Arena;
  set: AthleteSet;
  st: AthState[];
}
export async function playIntro(root: HTMLElement): Promise<void> {
  const tier = detectInitialTier();
  const c = new Cine({
    id: 'volei',
    root,
    duration: T_END,
    music: 'voleiIntro',
    vignette: 'rgba(40,16,70,.35)',
    grade: 'saturate(1.06)',
    iconBg: 'rgba(255,122,74,.9)',
    subs: SUBS,
    title: { at: T_TITLE, text: () => t('volei.name', 'Vôlei Bloop').toUpperCase(), tagline: () => t('volei.tagline', 'Saque, levante e corte: da várzea à Grande Final!'), colors: ['#fff8d8', '#ffd34a', '#ff7a2a', '#4a1a6a'], top: '9%' },
  });
  const stage = c.stage3d(tier, { fov: 44, far: 420, shadows: true });
  const { r, cam } = stage;
  r.shadowMap.enabled = tier === 3;
  const make = (id: string, hour: number, defs: AthleteDef[]): Set3 => {
    const v = { ...venueById(id), hour };
    const scene = new THREE.Scene();
    const look = createLook(r, scene, cam, { tier, hour, weather: v.weather, ground: v.groundCol, sky: v.sky, indoor: v.wall });
    const arena = new Arena(v, tier, look.paper);
    const set = new AthleteSet(defs, { aa: tier >= 2, shadows: tier === 3 });
    set.light.copy(look.paper);
    scene.add(arena.obj, set.obj);
    return { scene, look, arena, set, st: defs.map(() => newAth()) };
  };
  const coach: AthleteDef = { spec: npcSpec('#8a5ae0', '#ffffff', { head: 'h_none', eyes: 'e_cute' }), uni: { a: '#ff8a2a', b: '#ffffff', pat: 'stripes' }, num: 0 };
  const home = uniById('casa');
  const plain: AthleteDef = { spec: mySpec(), uni: { a: '#f4f0ff', b: '#d8d0f0', pat: 'plain' }, num: 1 };
  const mine: AthleteDef = { spec: mySpec(), uni: home, num: 7 };
  const rivals = teamById('raio').uni;
  const beach = make('praia', 17.5, [plain, coach]);
  const mk = (col: string, uni: AthleteDef['uni'], num: number): AthleteDef => ({ spec: npcSpec(col, '#ffffff', { eyes: 'e_cute' }), uni, num });
  const final = make('grandearena', 12, [mine, mk('#5ac8f0', home, 4), mk('#8ae06a', rivals, 9), mk('#ffb42a', rivals, 2)]);
  const ball = new BallMesh(ballById('classica'), tier);
  const fx = new Particles([80, 140, 220, 320][tier]);
  beach.scene.add(ball.obj, fx.obj);

  const camA = new Track3([
    [0, 5.4, 1.15, 9.4],
    [T_LOST, 3.2, 1.35, 9.2],
    [T_CATCH, 1.2, 1.6, 9.6],
    [T_ASK + 1, 0.4, 1.45, 9.1],
    [T_WEAR, 0.5, 1.35, 8.5],
    [T_ARENA, -0.4, 1.25, 7.7],
  ]);
  const lookA = new Track3([
    [0, 0.6, 1.9, 5],
    [T_LOST, 0.2, 1.9, 5],
    [T_CATCH, -1.6, 1.2, 4.6],
    [T_ASK + 1, -1.4, 1.05, 4.6],
    [T_WEAR, -0.4, 1.05, 4.7],
    [T_ARENA, 0.2, 1.1, 4.8],
  ]);
  const camB = new Track3([
    [T_ARENA, -7.5, 5.6, 12.5],
    [T_SET, -5.2, 1.5, 7.4],
    [T_JUMP, -4.2, 1.1, 4.3],
    [T_HIT, -3.5, 1.7, 3.3],
    [T_FLOOR + 0.4, -3.4, 2.3, 4.6],
    [T_TITLE, 0.4, 1.5, 9.2],
    [T_END, -0.5, 1.7, 8],
  ]);
  const lookB = new Track3([
    [T_ARENA, 0, 1.2, 0],
    [T_SET, 0, 1.5, 2.6],
    [T_JUMP, -0.4, 1.7, 1.6],
    [T_HIT, -0.6, 2.2, 0.6],
    [T_FLOOR + 0.4, 0, 1.2, -2],
    [T_TITLE, 0.6, 1.95, 3.4],
    [T_END, 0.6, 1.95, 3.4],
  ]);
  const v = new THREE.Vector3();
  const B = new THREE.Vector3();
  const L = new THREE.Vector3();
  let cur = beach;
  let worn = false;
  let clock = 0;
  let faded = false;
  const fired = new Set<string>();
  /** acontece uma vez quando o tempo passa por `at` (pular para depois não dispara atrasado) */
  const once = (id: string, tt: number, at: number, f: () => void) => {
    if (tt < at || fired.has(id)) return;
    fired.add(id);
    if (tt < at + 0.5) f();
  };
  const confetti = (n: number, x: number, y: number, z: number, w: number) => {
    const C = ['#ff5a7a', '#ffd34a', '#5ac8f0', '#8ae06a', '#c88af0'];
    for (let i = 0; i < n; i++) fx.emit(x + (Math.random() - 0.5) * w, y + Math.random() * 1.5, z + (Math.random() - 0.5) * w * 0.5, (Math.random() - 0.5) * 3, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 3, { tile: PT.Chunk, color: C[i % 5], life: 2 + Math.random(), size: 0.1, grav: 3.4, drag: 1.4 });
  };
  /** posição + velocidade (a passada do atleta sai da velocidade, então o pé não escorrega) */
  const put = (s: AthState, x: number, z: number, dt: number, yaw?: number) => {
    const far = Math.hypot(x - s.x, z - s.z) > 1.2;
    s.vx = far || dt <= 0 ? 0 : (x - s.x) / dt;
    s.vz = far || dt <= 0 ? 0 : (z - s.z) / dt;
    s.x = x;
    s.z = z;
    const w = yaw ?? (Math.hypot(s.vx, s.vz) > 0.4 ? Math.atan2(-s.vx, -s.vz) : s.yaw);
    s.yaw += Math.atan2(Math.sin(w - s.yaw), Math.cos(w - s.yaw)) * (far ? 1 : Math.min(1, dt * 12));
  };
  const anim = (s: AthState, a: AthState['anim'], at: number) => {
    s.anim = a;
    s.at = at;
  };

  const sceneA = (tt: number, dt: number) => {
    const [me, co] = beach.st;
    // toques para o alto, cada um mais alto; no 4º a bola foge
    const HITS = [0.4, 1.9, 3.5, T_LOST];
    const mx = 0.6;
    const mz = 5;
    const hand = [mx, 1.75, mz - 0.18];
    const cx = -2.1;
    const cz = 4.5;
    let i = 0;
    while (i < 2 && tt >= HITS[i + 1]) i++;
    if (tt < T_LOST) {
      const k = clamp((tt - HITS[i]) / (HITS[i + 1] - HITS[i]));
      arc(B, k, hand, hand, 1 + i * 0.75);
      const near = tt - HITS[i] < 0.42 ? tt - HITS[i] : -1;
      if (near >= 0) anim(me, 'set', near);
      else anim(me, 'armed', 0);
      put(me, mx, mz, dt, -0.7);
    } else if (tt < T_CATCH) {
      arc(B, seg(tt, T_LOST, T_CATCH), hand, [cx + 0.34, 1.12, cz + 0.12], 1.5);
      anim(me, tt < T_LOST + 0.42 ? 'set' : 'none', tt - T_LOST);
      put(me, lerp(mx, 0.1, ease(seg(tt, T_LOST + 0.6, T_CATCH + 0.4))), mz - 0.1 * ease(seg(tt, T_LOST + 0.6, T_CATCH + 0.4)), dt, 1.5);
    } else {
      // na mão do treinador, depois um passe suave de volta para o Bloop
      const my = [0.1 - 0.3, 1.0, 4.72];
      if (tt < T_BACK) B.set(cx + 0.34, 1.12 + Math.abs(Math.sin((tt - T_CATCH) * 3.2)) * 0.22, cz + 0.12);
      else if (tt < T_BACK + 0.8) arc(B, seg(tt, T_BACK, T_BACK + 0.8), [cx + 0.34, 1.1, cz + 0.12], my, 0.7);
      else B.set(my[0], my[1] + (worn ? Math.abs(Math.sin((tt - T_WEAR) * 6)) * 0.1 : 0), my[2]);
      put(me, 0.1, 4.9, dt, tt > T_WEAR ? lerp(1.5, 2.9, ease(seg(tt, T_WEAR + 0.2, T_WEAR + 0.9))) : 1.5);
      if (tt > T_WEAR && tt < T_WEAR + 1.9) anim(me, 'joy', tt - T_WEAR);
      else if (tt > T_BACK + 0.25) anim(me, 'armed', 0);
      else anim(me, 'none', 0);
      if (tt > T_WEAR) B.set(0.75, 0.2, 5.15);
    }
    put(co, lerp(-10.5, cx, easeOut(seg(tt, 4.9, T_CATCH - 0.3))), cz, dt, tt > T_CATCH - 0.7 ? -1.45 : undefined);
    if (tt > T_CATCH - 0.5 && tt < T_BACK) anim(co, 'armed', 0);
    else if (tt >= T_BACK && tt < T_BACK + 0.7) anim(co, 'toss', tt - T_BACK);
    else if (tt > T_WEAR + 0.2) anim(co, 'joy', tt - T_WEAR);
    else anim(co, 'none', 0);
    me.y = tt > T_WEAR && tt < T_WEAR + 1.8 ? Math.abs(Math.sin((tt - T_WEAR) * 5.2)) * 0.3 : 0;
    HITS.forEach((h, n) => once('h' + n, tt, h, () => sfx.play('volei.set')));
    once('catch', tt, T_CATCH, () => sfx.play('volei.bump'));
    once('whistle', tt, T_ASK - 0.4, () => sfx.play('volei.whistle', { db: -6 }));
    once('toss', tt, T_BACK, () => sfx.play('volei.tip'));
    if (tt >= T_WEAR !== worn) {
      worn = tt >= T_WEAR;
      beach.set.repaint(0, worn ? mine : plain);
      if (worn && tt < T_WEAR + 0.5) {
        c.flash(0.55, '#fff2c0');
        sfx.play('volei.wear');
        fx.burst(0.1, 1, 4.9, 26, 'poof', '#ffffff', 2.4);
        confetti(26, 0.1, 1.4, 4.9, 1.4);
      }
    }
    camA.at(tt, v);
    lookA.at(tt, L);
    // acompanha a bola quando ela sobe
    if (tt < T_LOST) L.y = lerp(L.y, Math.max(1.35, B.y * 0.72), 0.5);
  };

  const sceneB = (tt: number, dt: number) => {
    const [me, mate, r1, r2] = final.st;
    const setAt = [1.5, 1.85, 1.5];
    const top = [-0.75, 2.78, 0.95];
    const bounce = [-2.3, 0.2, -6.2];
    // câmera lenta: entre o salto e a cortada o relógio do lance anda mais devagar
    const air = seg(tt, T_JUMP, T_HIT);
    if (tt < T_SET) {
      const k = seg(tt, T_ARENA + 0.5, T_SET);
      arc(B, k, [-1.4, 0.95, 5.6], setAt, 2.3);
    } else if (tt < T_HIT) {
      const k = seg(tt, T_SET, T_HIT);
      arc(B, 1 - Math.pow(1 - k, 1.35), setAt, top, 1.25);
    } else if (tt < T_FLOOR) arc(B, seg(tt, T_HIT, T_FLOOR), top, bounce, 0);
    else {
      const k = clamp((tt - T_FLOOR) / 1.5);
      arc(B, k, bounce, [-5.4, 0.2, -12.5], 2.2);
    }
    // eu: recepção → corrida → salto → cortada → comemoração
    const run = ease(seg(tt, T_SET - 0.35, T_JUMP));
    const jy = tt < T_JUMP ? 0 : tt < T_HIT ? 0.98 * Math.sin(air * Math.PI * 0.5) : 0.98 * (1 - Math.pow(seg(tt, T_HIT, T_HIT + 0.5), 2));
    const back = ease(seg(tt, T_FLOOR + 0.45, T_TITLE));
    put(me, lerp(lerp(-1.4, -0.95, run), 0, back), lerp(lerp(5.7, 1.35, run) - air * 0.12, 3.6, back), dt, tt > T_TITLE - 0.5 ? Math.PI : tt > T_JUMP - 0.3 && tt < T_FLOOR + 0.4 ? 0 : tt < T_ARENA + 1 ? 0 : undefined);
    me.y = jy;
    if (tt < T_ARENA + 0.5) anim(me, 'armed', 0);
    else if (tt < T_ARENA + 0.95) anim(me, 'bump', tt - T_ARENA - 0.5);
    else if (tt >= T_JUMP && tt < T_HIT + 0.6) anim(me, 'spike', tt < T_HIT ? 0.3 * easeOut(air) : 0.31 + (tt - T_HIT));
    else if (tt > T_TITLE - 0.6) anim(me, 'joy', tt - T_TITLE + 0.6), (me.y = Math.abs(Math.sin((tt - T_TITLE) * 5)) * 0.35);
    else anim(me, 'none', 0);
    const mb = ease(seg(tt, T_FLOOR + 0.6, T_TITLE));
    put(mate, lerp(1.62, 1.35, mb), lerp(1.72, 3.9, mb), dt, tt > T_TITLE - 0.5 ? Math.PI : tt < T_FLOOR + 0.5 ? 1.2 : undefined);
    if (tt >= T_SET - 0.05 && tt < T_SET + 0.4) anim(mate, 'set', tt - T_SET + 0.05);
    else if (tt < T_SET) anim(mate, 'armed', 0);
    else if (tt > T_FLOOR + 0.1) anim(mate, 'joy', tt - T_FLOOR), (mate.y = Math.abs(Math.sin((tt - T_FLOOR) * 5.6 + 1)) * 0.28);
    else anim(mate, 'none', 0);
    // rivais: um sobe no bloqueio, o outro mergulha e não chega
    put(r1, lerp(0.9, 0.55, run), -0.75, dt, Math.PI);
    if (tt > T_JUMP + 0.4 && tt < T_HIT + 0.5) anim(r1, 'block', lerp(0, 0.45, seg(tt, T_JUMP + 0.4, T_HIT + 0.5)));
    else anim(r1, tt > T_FLOOR + 0.5 ? 'sad' : 'none', tt);
    r1.y = tt > T_JUMP + 0.4 ? 0.6 * Math.sin(seg(tt, T_JUMP + 0.4, T_HIT + 0.5) * Math.PI) : 0;
    put(r2, lerp(0.8, -0.7, ease(seg(tt, T_HIT - 0.2, T_FLOOR + 0.2))), -5.6, dt, tt > T_HIT - 0.2 && tt < T_FLOOR + 1 ? Math.PI / 2 : Math.PI);
    if (tt > T_HIT + 0.1 && tt < T_HIT + 1.1) anim(r2, 'dive', tt - T_HIT - 0.1);
    else anim(r2, tt > T_HIT ? 'sad' : 'none', tt);
    final.arena.excite = tt < T_JUMP ? 0.45 : tt < T_HIT ? 0.7 : 1;
    once('b', tt, T_ARENA + 0.5, () => sfx.play('volei.bump'));
    once('s', tt, T_SET, () => sfx.play('volei.set'));
    once('j', tt, T_JUMP, () => sfx.play('volei.jump'));
    once('hit', tt, T_HIT, () => {
      sfx.play('volei.smash');
      c.flash(0.4, '#fff6c8');
      fx.burst(B.x, B.y, B.z, 22, 'spark', '#fff2a8', 4);
    });
    once('fl', tt, T_FLOOR, () => {
      sfx.play('volei.floorHard');
      sfx.play('volei.cheer');
      fx.burst(bounce[0], 0.1, bounce[2], 14, 'poof', '#ffe0b0', 2);
    });
    once('c1', tt, T_TITLE - 0.4, () => confetti(80, 0, 3.4, 2.6, 7));
    once('c2', tt, T_TITLE + 1.6, () => confetti(60, 0, 3.8, 3, 7));
    camB.at(tt, v);
    lookB.at(tt, L);
  };

  const pb = new THREE.Vector3();
  const draw = (tt: number, dt: number) => {
    clock += dt;
    const want = tt < T_ARENA ? beach : final;
    if (want !== cur) {
      cur = want;
      cur.scene.add(ball.obj, fx.obj);
    }
    pb.copy(ball.obj.position);
    if (tt < T_ARENA) sceneA(tt, dt);
    else sceneB(tt, dt);
    ball.obj.position.copy(B);
    if (dt > 0) ball.spin(((B.z - pb.z) / dt) * 1.4, 1, (-(B.x - pb.x) / dt) * 1.4, dt);
    for (const s of cur.st) (s.bx = B.x), (s.by = B.y), (s.bz = B.z);
    // retrato: abre a distância para caber
    const far = stage.w < stage.h ? 1.35 : 1;
    cam.position.set(L.x + (v.x - L.x) * far, L.y + (v.y - L.y) * far, L.z + (v.z - L.z) * far);
    if (tt >= T_HIT && tt < T_HIT + 0.35) cam.position.y += Math.sin(tt * 90) * 0.04 * (1 - seg(tt, T_HIT, T_HIT + 0.35));
    cam.lookAt(L);
    cur.set.update(cur.st, dt, cam.position, clock);
    cur.arena.update(dt, clock);
    fx.update(dt, cam.fov, stage.h * r.getPixelRatio());
    cur.look.update(dt);
    cur.look.render();
  };
  c.onFrame = (tt, dt) => {
    const cut = tt >= T_ARENA - 0.35 && tt < T_ARENA;
    if (cut !== faded) c.fade((faded = cut));
    draw(tt, dt);
  };
  c.onDispose = () => {
    ball.dispose();
    fx.dispose();
    for (const s of [beach, final]) {
      s.set.dispose();
      s.arena.dispose();
      s.look.dispose();
    }
  };
  // aquece os dois cenários (sem engasgo no corte)
  try {
    draw(T_ARENA + 0.1, 0);
    draw(0, 0);
  } catch {
    /* */
  }
  fired.clear();
  worn = false;
  await c.play();
}
