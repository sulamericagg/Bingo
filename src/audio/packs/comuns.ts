/* ============================================================
 *  SONS COMUNS GRAVADOS — tempo, água, bichos, cidade, estrada, menu e blocos (origem em docs/AUDIO.md).
 *  Qualquer jogo usa pelo nome: play('estrada.freada'), loop('agua.mar'), play('menu.porta_abre').
 *  Camas de ambiente (chuva, vento, cidade…): prefira cena.set() em src/audio/cena.ts.
 *  A receita ao lado de cada um é a síntese que toca se o arquivo não carregar.
 * ============================================================ */
import { definePack, type SoundDef } from '../sound';
import {
  S, birdChirp, birdsBed, both, bubble, cricketsBed, creak, dirt, drip, glass, humBed, later, leaves, metalClick, murmurBed, noise, rocks, sand,
  splash, streamBed, swish, thud, thump, tone, windBed, woodClick, woodHit, type V,
} from './lib';

const cama = (r: (v: V) => void, dur: number, rec: string, db = 0): SoundDef => S(r, dur, { loop: true, bus: 'amb', max: 2, rec, db });

definePack({
  id: 'tempo', name: 'Tempo (gravado)', theme: null,
  sounds: {
    chuva: cama(streamBed(0.3, 8), 8, 'tempo.chuva'),
    // batendo no teto: está em volta do ouvinte, não "lá fora" (não abafa)
    chuva_teto: S(streamBed(0.3, 8), 8, { loop: true, max: 1, rec: 'tempo.chuva_teto', db: -8 }),
    vento: cama(windBed(500, 0.4, 0.7, 12), 12, 'tempo.vento'),
    trovao: S((v) => noise(v, { kind: 'brown', dur: 3, vol: 0.6, ft: 'lowpass', f: 500, f2: 110, a: 0.1 }), 3.2, { bus: 'amb', variants: 2, max: 2, pitch: 120, rec: 'tempo.trovao', db: 10 }),
  },
});
definePack({
  id: 'agua', name: 'Água (gravada)', theme: null,
  sounds: {
    rio: cama(streamBed(0.3, 8), 8, 'agua.rio'),
    riacho: cama(streamBed(0.3, 8), 8, 'agua.riacho', -2),
    mar: cama(windBed(300, 0.4, 0.4, 12), 12, 'agua.mar'),
    gotas: cama((v) => { for (let i = 0; i < 9; i++) drip(0.2)({ ...v, t: v.t + i + v.r() * 0.7 }); }, 9, 'agua.gotas', -4),
    mergulho: S(splash(0.5), 0.6, { rec: 'blocos.mergulho', max: 2, pitch: 80 }),
  },
});
definePack({
  id: 'bichos', name: 'Bichos (gravados)', theme: null,
  sounds: {
    passaros: cama(birdsBed(0.06, 10), 10, 'bichos.passaros', -4),
    grilos: cama(cricketsBed(0.08, 8, 3), 8, 'bichos.grilos', -5),
    pio: S(birdChirp(3200, 3, 0.12), 0.5, { bus: 'amb', rec: 'bichos.pio', db: -4, pitch: 90 }),
  },
});
definePack({
  id: 'cidade', name: 'Cidade (gravada)', theme: null,
  sounds: {
    transito: cama(humBed(85, 0.3, 8, 0.6), 8, 'cidade.transito'),
    // burburinho embaralhado de propósito: não há palavra para entender nem voz para reconhecer
    conversa: cama(murmurBed(0.2, 10), 10, 'cidade.conversa', -1),
  },
});
definePack({
  id: 'estrada', name: 'Estrada e veículos (gravados)', theme: null,
  sounds: {
    passa: S(swish(180, 700, 2.4, 0.5), 2.6, { rec: 'estrada.passa', max: 3, pitch: 120, db: -4 }),
    freada: S((v) => tone(v, { f: 760, f2: 620, dur: 0.8, vol: 0.15, type: 'triangle', lp: 1800, a: 0.03 }), 0.9, { rec: 'estrada.freada', max: 1, pitch: 90, cool: 0.6, db: -6 }),
    derrapa: S((v) => noise(v, { kind: 'pink', dur: 1.4, vol: 0.3, f: 1100, q: 3, hold: 0.9 }), 1, { loop: true, rec: 'estrada.derrapa', max: 1, db: -10 }),
    arfreio: S((v) => noise(v, { dur: 0.7, vol: 0.3, f: 2400, f2: 1400, q: 0.8 }), 0.8, { rec: 'estrada.arfreio', max: 2, db: -7, cool: 0.5 }),
    buzina: S((v) => { tone(v, { f: 420, dur: 0.4, vol: 0.2, type: 'sawtooth', lp: 1600, a: 0.02 }); tone(v, { f: 530, dur: 0.4, vol: 0.16, type: 'sawtooth', lp: 1600, a: 0.02 }); }, 0.45, { rec: 'estrada.buzina', max: 1, pitch: 0, db: -4 }),
    seta_liga: S(woodClick(1500, 0.3), 0.06, { rec: 'estrada.seta_liga', variants: 1, pitch: 0, gj: 0.4, db: -9 }),
    seta_desliga: S(woodClick(1150, 0.3), 0.06, { rec: 'estrada.seta_desliga', variants: 1, pitch: 0, gj: 0.4, db: -10 }),
    limpador: S(swish(500, 300, 0.45, 0.2), 0.5, { rec: 'estrada.limpador', max: 1, pitch: 30, db: -10 }),
    vidro: S((v) => tone(v, { f: 150, f2: 170, dur: 1.4, vol: 0.12, type: 'sawtooth', lp: 500, a: 0.05 }), 1.5, { rec: 'estrada.vidro', max: 1, db: -8 }),
    porta_abre: S(both(metalClick(600, 0.3), later(0.12, creak(0.1))), 0.6, { rec: 'estrada.porta_abre', max: 2, db: -3 }),
    porta_fecha: S(both(thud(85, 0.2, 0.5), metalClick(500, 0.25)), 0.35, { rec: 'estrada.porta_fecha', max: 2, db: -1 }),
    chave: S(metalClick(1900, 0.3), 0.2, { rec: 'estrada.chave', max: 1, db: -6 }),
    partida: S((v) => { for (let i = 0; i < 6; i++) thump(v, { f: 60, dur: 0.12, vol: 0.4, delay: i * 0.13 }); }, 1.2, { rec: 'estrada.partida', max: 1, db: -2 }),
  },
});
definePack({
  id: 'menu', name: 'Menus, portas e câmera (gravados)', theme: null,
  sounds: {
    toque: S(bubble(620, 2.2, 0.45), 0.12, { bus: 'ui', rec: 'menu.toque', pitch: 40, max: 3 }),
    abre: S(both(woodClick(700, 0.3), later(0.06, woodClick(950, 0.35))), 0.2, { bus: 'ui', rec: 'menu.abre', variants: 1, pitch: 20 }),
    volta: S(both(woodClick(950, 0.3), later(0.06, woodClick(700, 0.35))), 0.2, { bus: 'ui', rec: 'menu.volta', variants: 1, pitch: 20 }),
    liga: S(woodClick(1200, 0.3), 0.08, { bus: 'ui', rec: 'menu.liga', pitch: 30 }),
    confirma: S(later(0.05, glass(0.1)), 0.4, { bus: 'ui', rec: 'menu.confirma', variants: 1, pitch: 0 }),
    rolha: S(bubble(300, 1.4, 0.4), 0.2, { rec: 'menu.rolha', pitch: 120, max: 4, db: -6 }),
    foto: S(both(metalClick(2200, 0.2), later(0.08, metalClick(1600, 0.2))), 0.25, { rec: 'menu.foto', db: -7, max: 1 }),
    foto_velha: S(metalClick(1900, 0.3), 0.15, { rec: 'menu.foto_velha', db: -5, max: 1 }),
    porta_abre: S(both(metalClick(800, 0.2), later(0.12, creak(0.1))), 0.6, { rec: 'menu.porta_abre', db: -5, pitch: 60, max: 2 }),
    porta_fecha: S(both(thud(110, 0.16, 0.5), woodClick(380, 0.25)), 0.3, { rec: 'menu.porta_fecha', db: -3, pitch: 60, max: 2 }),
    gaveta: S(both(swish(500, 300, 0.15, 0.2), later(0.1, woodClick(420, 0.3))), 0.3, { rec: 'menu.gaveta', db: -6, pitch: 60, max: 2 }),
  },
});

/* ---------------- blocos: bater (cavando), quebrar e colocar, por material ---------------- */
const MAT: Record<string, (v: V) => void> = {
  dirt: dirt(0.55, 0.15),
  stone: rocks(9, 0.4, 0.14),
  wood: woodHit(300, 0.55, 0.2),
  sand: sand(0.5, 0.2),
  glass: glass(0.3),
  leaves: leaves(0.45, 0.22),
  snow: both(sand(0.25, 0.12), (v) => noise(v, { kind: 'pink', dur: 0.15, vol: 0.3, ft: 'lowpass', f: 900 })),
  metal: metalClick(1500, 0.4),
  gravel: both(rocks(12, 0.35, 0.12), sand(0.3, 0.12)),
  cloth: (v) => noise(v, { kind: 'pink', dur: 0.16, vol: 0.4, ft: 'lowpass', f: 1100 }),
};
/** só madeira, pedra e terra têm gravação própria de colocar; o resto usa a batida leve do mesmo material */
const POE = new Set(['wood', 'stone', 'dirt']);
/** cavar vem várias vezes por segundo: fica abaixo da quebra, que é o prêmio */
export const BLOCOS: Record<string, SoundDef> = {};
for (const [m, r] of Object.entries(MAT)) {
  const longo = m === 'glass';
  BLOCOS[`dig_${m}`] = S(r, longo ? 0.8 : 0.4, { max: 4, pitch: 90, gj: 2, db: longo ? -9 : -5, rec: `blocos.bate_${m}` });
  BLOCOS[`break_${m}`] = S(both(r, later(0.04, r), (v) => thump(v, { f: 100, dur: 0.15, vol: 0.3 })), longo ? 0.9 : 0.55, { max: 3, pitch: 80, db: longo ? -3 : 0, rec: `blocos.quebra_${m}` });
  BLOCOS[`place_${m}`] = S(both(r, (v) => thump(v, { f: 120, dur: 0.1, vol: 0.25 })), longo ? 0.8 : 0.3, { max: 3, pitch: 70, db: longo ? -7 : -2, rec: `blocos.${POE.has(m) ? 'poe' : 'bate'}_${m}` });
}
