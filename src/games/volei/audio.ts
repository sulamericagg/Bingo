/* ============================================================
 *  VÔLEI BLOOP — sons e músicas próprios (sintetizados; docs/AUDIO.md). Pacote 'volei'.
 * ============================================================ */
import { definePack, lib, THEMES } from '../../audio';
import { MODES } from '../../audio/music/player';

const { S, both, later, knock, noise, bell, tone, pop, arp, fanfare, softFail, thud, whoosh, thump, grains, swish, murmurBed } = lib;
type V = lib.V;

// jogo: samba-pop de arquibancada (Ré maior, 124) — calma entre pontos, tensão no rali, vitória no ponto
THEMES.volei ??= {
  id: 'volei',
  name: 'Vôlei Bloop — Arquibancada',
  db: 1.5,
  bpm: 124,
  root: 62,
  mode: MODES.major,
  prog: [0, 4, 5, 3],
  seed: 9119,
  swing: 0.12,
  parts: [
    { role: 'perc', inst: 'kick', vol: 0.6, pat: 'x..x..x.x..x..x.', st: { calm: 0.8, tension: 1, victory: 1 } },
    { role: 'perc', inst: 'shaker', vol: 0.4, pat: 'x.xxx.xxx.xxx.xx', st: { calm: 1, tension: 1, victory: 1 } },
    { role: 'perc', inst: 'cowbell', vol: 0.24, pat: 'x..x..x...x.x...', st: { tension: 1, victory: 1 } },
    { role: 'perc', inst: 'clap', vol: 0.42, pat: '....x.......x..x', st: { calm: 0.5, tension: 1, victory: 1 } },
    { role: 'bass', inst: 'roundBass', vol: 0.8, pat: 'x..x..x.x..x..x.', st: { calm: 1, tension: 1, victory: 1 } },
    { role: 'chord', inst: 'epiano', vol: 0.45, pat: '..x..x..x..x.x..', len: 1, st: { calm: 1, tension: 0.8, victory: 1 } },
    { role: 'lead', inst: 'marimba', vol: 0.55, oct: 1, dens: 0.42, st: { calm: 1, victory: 1 } },
    { role: 'arp', inst: 'pluck', vol: 0.42, pat: 'x.x.x.x.x.x.x.x.', order: [0, 2, 1, 2], st: { tension: 1, victory: 1 } },
  ],
};
// casa do treinador: violão e palmas, bem leve
THEMES.voleiCasa ??= {
  id: 'voleiCasa',
  name: 'Vôlei Bloop — Casa do treinador',
  db: 1,
  bpm: 96,
  root: 67,
  mode: MODES.major,
  prog: [0, 3, 0, 4],
  seed: 404,
  swing: 0.16,
  parts: [
    { role: 'arp', inst: 'pluck', vol: 0.6, pat: 'x..x.x..x..x.x..', order: [0, 1, 2, 1], st: { calm: 1, victory: 1 } },
    { role: 'bass', inst: 'pluckBass', vol: 0.65, pat: 'x.....x.x.......', st: { calm: 1, victory: 1 } },
    { role: 'lead', inst: 'vibes', vol: 0.5, oct: 1, dens: 0.28, st: { calm: 1, victory: 1 } },
    { role: 'perc', inst: 'snap', vol: 0.32, pat: '....x.......x...', st: { calm: 1, victory: 1 } },
    { role: 'perc', inst: 'shaker', vol: 0.26, pat: '..x...x...x...x.', st: { calm: 1, victory: 1 } },
  ],
};

/** torcida: muitas vozes desenhadas com ruído e vogais — sobe e cai */
const roar = (dur: number, vol: number, hi = 1) => (v: V) => {
  noise(v, { kind: 'pink', dur, vol: vol * 0.7, f: 900 * hi, f2: 700 * hi, q: 0.7, a: dur * 0.14, hold: 0.45 });
  noise(v, { kind: 'pink', dur: dur * 0.9, vol: vol * 0.45, f: 2300 * hi, q: 1, a: dur * 0.1, hold: 0.4 });
  for (let i = 0; i < 12; i++) {
    const f = (240 + v.r() * 330) * hi;
    tone(v, { f, f2: f * (1.05 + v.r() * 0.25), dur: dur * (0.5 + v.r() * 0.4), vol: vol * 0.05, type: 'sawtooth', lp: 1500 + v.r() * 900, a: 0.08 + v.r() * 0.1, delay: v.r() * 0.18, vib: [5 + v.r() * 3, 14] });
  }
};
const claps = (n: number, span: number, vol: number) => (v: V) => grains(v, { n, span, dur: 0.022, vol, f: [900, 2600], q: 1.4, kind: 'pink', decay: 0.8 });
const slap = (f: number, vol: number, snap: number) => (v: V) => {
  thump(v, { f, dur: 0.13, vol });
  knock(v, { fs: [f * 3.1, f * 5.3], dur: 0.05, vol: vol * 0.6, q: 3, kind: 'pink' });
  noise(v, { kind: 'white', dur: 0.03, vol: vol * snap, f: 3200, q: 0.8 });
};
const pea = (v: V, dur: number, delay = 0) => {
  tone(v, { f: 2750, f2: 2820, dur, vol: 0.15, type: 'sine', vib: [34, 110], delay });
  tone(v, { f: 3180, f2: 3120, dur, vol: 0.08, type: 'sine', vib: [31, 90], delay });
  noise(v, { kind: 'white', dur, vol: 0.05, f: 3000, q: 3, a: 0.01, hold: 0.8, delay });
};
const squeak = (v: V) => tone(v, { f: 1500 + v.r() * 700, f2: 2300 + v.r() * 500, dur: 0.07, vol: 0.05, type: 'triangle' });

definePack({
  id: 'volei',
  name: 'Vôlei Bloop',
  theme: 'volei',
  sounds: {
    click: S((v) => pop(v, { f: 840, vol: 0.3, up: 1.6, dur: 0.05 }), 0.08, { bus: 'ui' }),
    // bola
    bump: S(slap(150, 0.55, 0.12), 0.18, { pitch: 50 }),
    set: S((v) => {
      pop(v, { f: 420, vol: 0.28, up: 1.25, dur: 0.06 });
      knock(v, { fs: [700, 1500], dur: 0.035, vol: 0.14, q: 6 });
    }, 0.12, { pitch: 60 }),
    spike: S(both(slap(118, 0.95, 0.55), (v) => whoosh(v, { dur: 0.22, vol: 0.2, f: 2600, f2: 700, delay: 0.02 })), 0.32, { pitch: 40, duck: 0.15 }),
    smash: S(both(slap(92, 1.1, 0.8), later(0.02, swish(3000, 600, 0.3, 0.3))), 0.42, { duck: 0.3 }),
    tip: S((v) => pop(v, { f: 540, vol: 0.2, up: 1.2, dur: 0.05 }), 0.1, { pitch: 60 }),
    block: S(both(slap(135, 0.8, 0.4), later(0.03, slap(120, 0.5, 0.2))), 0.26),
    floorHard: S(both(thud(105, 0.12, 0.7), (v) => knock(v, { fs: [330, 760], dur: 0.06, vol: 0.22, q: 4 })), 0.24, { pitch: 60 }),
    floorHollow: S(both(thud(88, 0.18, 0.75), (v) => knock(v, { fs: [190, 420], dur: 0.12, vol: 0.3, q: 7 })), 0.3, { pitch: 50 }),
    floorSoft: S((v) => {
      thump(v, { f: 78, dur: 0.16, vol: 0.6 });
      noise(v, { kind: 'pink', dur: 0.2, vol: 0.28, f: 900, f2: 420, q: 0.7 });
    }, 0.28, { pitch: 60 }),
    net: S((v) => {
      noise(v, { kind: 'pink', dur: 0.28, vol: 0.26, f: 1500, f2: 700, q: 0.8, a: 0.005 });
      grains(v, { n: 9, span: 0.25, dur: 0.02, vol: 0.12, f: [1200, 2600], q: 4, kind: 'white', decay: 1 });
    }, 0.4),
    tape: S(both(thud(210, 0.06, 0.4), (v) => tone(v, { f: 190, f2: 150, dur: 0.3, vol: 0.12, type: 'triangle', vib: [24, 30] })), 0.36),
    wall: S(thud(140, 0.12, 0.4), 0.18, { max: 2 }),
    // corpo
    stepHard: S((v) => {
      knock(v, { fs: [240, 620], dur: 0.035, vol: 0.13, q: 3, kind: 'pink' });
      if (v.r() < 0.3) squeak(v);
    }, 0.1, { pitch: 80, max: 4, variants: 4, rec: 'passos.tile', db: -4 }),
    stepSoft: S((v) => noise(v, { kind: 'pink', dur: 0.09, vol: 0.13, f: 1100, f2: 600, q: 0.7, a: 0.008 }), 0.12, { pitch: 80, max: 4, variants: 4, rec: 'passos.sand', db: -5 }),
    jump: S(both(swish(420, 1300, 0.16, 0.16), (v) => squeak(v)), 0.24, { pitch: 80 }),
    land: S(thud(110, 0.09, 0.32), 0.14, { pitch: 80, max: 3 }),
    dive: S((v) => {
      whoosh(v, { dur: 0.26, vol: 0.2, f: 500, f2: 1500 });
      thump(v, { f: 95, dur: 0.2, vol: 0.45, delay: 0.22 });
      noise(v, { kind: 'pink', dur: 0.36, vol: 0.2, f: 1000, f2: 380, q: 0.7, delay: 0.24 });
    }, 0.65),
    air: S(swish(700, 2200, 0.16, 0.16), 0.2, { pitch: 80 }),
    // juiz e placar
    whistle: S((v) => pea(v, 0.42), 0.5, { max: 1, pitch: 0 }),
    whistlePt: S((v) => {
      pea(v, 0.15);
      pea(v, 0.42, 0.2);
    }, 0.7, { max: 1, pitch: 0 }),
    whistleEnd: S((v) => {
      pea(v, 0.24);
      pea(v, 0.24, 0.32);
      pea(v, 0.85, 0.64);
    }, 1.6, { max: 1, pitch: 0 }),
    perfect: S((v) => arp(v, [86, 90, 93], { step: 0.045, dur: 0.2, vol: 0.12, fm: true }), 0.36, { rev: 0.25, pitch: 0 }),
    point: S(fanfare([74, 78, 81], 0.075, 0.18, 'triangle', [86]), 0.8, { variants: 1, duck: 0.35 }),
    lost: S(softFail(60, 'triangle', 0.2), 0.7, { variants: 1 }),
    win: S(both(fanfare([74, 78, 81, 86], 0.11, 0.24, 'triangle', [81, 86, 90]), later(0.55, (v) => arp(v, [86, 90, 93, 98], { step: 0.055, dur: 0.3, vol: 0.11, fm: true }))), 1.9, { variants: 1, duck: 0.6, rev: 0.3 }),
    coin: S((v) => bell(v, { f: 2349, dur: 0.3, vol: 0.17, ratio: 2, index: 0.4 }), 0.35, { max: 6, pitch: 30 }),
    wear: S(both(swish(500, 1700, 0.18, 0.2), later(0.12, (v) => pop(v, { f: 700, vol: 0.18, up: 1.5, dur: 0.06 }))), 0.35),
    door: S((v) => {
      knock(v, { fs: [220, 520], dur: 0.07, vol: 0.3, q: 4 });
      noise(v, { kind: 'pink', dur: 0.4, vol: 0.09, f: 600, f2: 1100, q: 1.2, a: 0.08, delay: 0.05 });
    }, 0.55),
    charge: S((v) => tone(v, { f: 260, f2: 720, dur: 0.7, vol: 0.06, type: 'triangle', a: 0.05 }), 0.75, { max: 1 }),
    // torcida reativa
    cheer: S(both(roar(2.1, 0.5, 1.12), claps(90, 1.9, 0.16)), 2.4, { max: 1, bus: 'amb', db: -17, stereo: true, variants: 2 }),
    ohh: S((v) => {
      for (let i = 0; i < 14; i++) {
        const f = 200 + v.r() * 190;
        tone(v, { f: f * 1.18, f2: f * 0.86, dur: 0.9 + v.r() * 0.4, vol: 0.05, type: 'sawtooth', lp: 720, a: 0.1 + v.r() * 0.08, delay: v.r() * 0.1 });
      }
      noise(v, { kind: 'pink', dur: 1.1, vol: 0.12, f: 620, q: 0.8, a: 0.16 });
    }, 1.5, { max: 1, bus: 'amb', db: -18, stereo: true, variants: 2 }),
    clap: S(claps(70, 1.6, 0.24), 1.7, { max: 1, bus: 'amb', db: -20, stereo: true }),
    crowd: S(murmurBed(0.26, 8), 8, { loop: true, stereo: true, bus: 'amb', db: -15 }),
    // palmas ritmadas do rali longo
    chant: S((v) => {
      for (let i = 0; i < 4; i++) claps(26, 0.09, 0.42)({ ...v, t: v.t + i * 0.484 });
    }, 1.94, { loop: true, stereo: true, bus: 'amb', db: -19 }),
    room: S((v) => noise(v, { kind: 'brown', dur: 6.4, vol: 0.05, ft: 'lowpass', f: 420, a: 0.5, hold: 0.95 }), 6, { loop: true, bus: 'amb', db: -26 }),
  },
  amb: { layers: [{ id: 'room' }] },
});
