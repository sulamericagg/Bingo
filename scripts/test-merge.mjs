#!/usr/bin/env node
/** Junção de saves de dois aparelhos (src/account/merge.ts) e o filtro de chaves. `node scripts/test-merge.mjs` */
import { build } from 'esbuild';

const out = await build({ stdin: { contents: "export * from './src/account/merge'; export * from './src/account/keys';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm' });
const { mergeSave, syncable, outgoing, incoming } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

let bad = 0;
const ok = (n, c, x) => (console.log(c ? '  ✔' : '  ✘', n, c ? '' : JSON.stringify(x)), c || bad++);
const J = JSON.stringify;
const m = (k, b, l, c, tl = 2, tc = 1, slot) => {
  const r = mergeSave(k, b === null ? null : J(b), { raw: J(l), t: tl }, { raw: J(c), t: tc }, slot);
  return { ...r, o: JSON.parse(r.raw) };
};
const M = 'bloop-orbit-save-v1';

let r = m(M, { coins: 100, gems: 10 }, { coins: 150, gems: 4 }, { coins: 80, gems: 30 });
ok('moedas: soma o que cada aparelho ganhou e gastou', r.o.coins === 130 && r.o.gems === 24, r.o);
r = m(M, null, { coins: 150, ownedSkins: ['a'] }, { coins: 80, ownedSkins: ['b'] });
ok('sem base: fica o maior e junta as skins', r.o.coins === 150 && r.o.ownedSkins.length === 2, r.o);
r = m(M, { homeItems: ['x', 'y'] }, { homeItems: ['x'] }, { homeItems: ['x', 'y', 'z'] });
ok('item gasto de um lado não ressuscita', J(r.o.homeItems) === J(['x', 'z']), r.o);
r = m(M, { dailyDay: 9, dailyStreak: 4 }, { dailyDay: 10, dailyStreak: 5 }, { dailyDay: 12, dailyStreak: 1 });
ok('sequência diária acompanha o dia certo', r.o.dailyDay === 12 && r.o.dailyStreak === 1, r.o);
r = m(M, { pass: { season: 1, xp: 5 } }, { pass: { season: 2, xp: 10 } }, { pass: { season: 1, xp: 900 } });
ok('passes de temporadas diferentes não se misturam', r.o.pass.season === 2 && r.o.pass.xp === 10, r.o);
r = m(M, { firstSeen: 5 }, { firstSeen: 9 }, { firstSeen: 5 });
ok('primeira abertura: a mais antiga', r.o.firstSeen === 5 || r.o.firstSeen === 9, r.o);
r = m(M, null, { firstSeen: 9 }, { firstSeen: 5 });
ok('primeira abertura sem base', r.o.firstSeen === 5, r.o);

const A = { day: 12, gold: 5000 };
const B = { day: 3, gold: 90 };
const jg = (slot, ...w) => ({ v: 1, slot, world: w[slot], slots: w, meta: w.map((x) => (x ? { diff: x.day, last: 1 } : null)), diff: 1, plays: 1 });
r = m('bw-jangada', jg(0, null, null, null), jg(0, B, null, null), jg(1, A, B, null));
ok('vaga com as duas jogadas: fica a mais avançada, a outra vira cópia', r.o.slots[0].day === 12 && r.o.slots[1].day === 3 && r.o.world.day === 12 && r.o.meta[0].diff === 12 && J(r.lost) === J(['local']), r);
r = m('bw-jangada', jg(0, A, null, null), jg(1, A, B, null), jg(2, A, null, B));
ok('vagas diferentes: ficam as duas, sem cópia', r.o.slots[1] && r.o.slots[2] && r.o.slot === 1 && r.o.world.day === 3 && r.lost.length === 0, r);
r = m('bw-jangada', jg(0, A, null, null), jg(0, null, null, null), jg(1, A, B, null));
ok('vaga apagada de propósito continua apagada', r.o.slots[0] === null && r.o.world === null && r.o.slots[1], r);
r = m('bw-pink', null, { shop: [{ data: null }, { data: B, last: 1 }], factory: [], grocery: [] }, { shop: [{ data: A, last: 1 }, { data: null }], factory: [], grocery: [] });
ok('Bloop Pink: vaga vazia não vence nem vira cópia', r.o.shop[0].data && r.o.shop[1].data && r.lost.length === 0, r);
r = m('bw-garimpo-0', B, { ...B, gold: 100 }, A);
ok('mina inteira: a mais avançada', r.o.day === 12 && J(r.lost) === J(['local']), r);
r = m('bw-garimpo', null, [{ sold: 1 }, null], [{ sold: 9 }, { sold: 2 }], 2, 1, (i) => (i === 0 ? 'l' : 'c'));
ok('o resumo do Garimpo acompanha a mina que ficou', r.o[0].sold === 1 && r.o[1].sold === 2, r);
r = m('bw-mundo-idx', [{ id: 'a' }], [{ id: 'a' }, { id: 'b' }], [{ id: 'a' }, { id: 'c' }]);
ok('lista de mundos: união', r.o.length === 3, r);
r = m('bw-lugar', { stars: { 1: 1 } }, { stars: { 1: 3 } }, { stars: { 1: 1, 2: 2 } });
ok('estrelas por fase', r.o.stars[1] === 3 && r.o.stars[2] === 2, r);
r = m('bw-lugar', null, { stars: [1, 3, 0] }, { stars: [2, 1, 0] });
ok('listas de estrelas: a melhor de cada', J(r.o.stars) === J([2, 3, 0]), r);
r = mergeSave('bw-cor', null, { raw: 'quebrado{', t: 9 }, { raw: '{"xp":1}', t: 1 });
ok('save corrompido perde para o bom', r.raw === '{"xp":1}', r);

ok('chaves: jogo novo entra sozinho', syncable('bw-jogo-novo') && syncable(M) && syncable('noites-save') && syncable('bw-mundo-w:abc'));
ok('chaves: identidade, voz e aparelho ficam', !['bo-player', 'bw-acc', 'bw-acc-pics', 'bw-cavafala-phrase', 'bw-cavafala-learn', 'bo-quality-v2', 'bw-controls', 'outra', 'bloop-home-v1'].some(syncable));
const caca = J({ mons: [1], anchor: [-23.5, -46.6], joyPos: [1, 2], stops: { a: 1 }, done: ['x'] });
ok('lugar da criança não sobe', !/anchor|joyPos|stops|done|46\.6/.test(outgoing('bw-caca', caca)), outgoing('bw-caca', caca));
ok('… e não se perde ao baixar', JSON.parse(incoming('bw-caca', J({ mons: [1, 2] }), caca)).anchor[0] === -23.5);
console.log(bad ? `\n${bad} falha(s)` : '\ntudo certo');
process.exit(bad ? 1 : 0);
