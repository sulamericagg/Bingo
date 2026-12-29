/* Atualizar o jogo não pode tirar nada de ninguém: abre saves de versões antigas e estragados na versão de agora.
 * npx esbuild scripts/dev/saves.ts --bundle --platform=node --format=esm --loader:.webp=empty --loader:.woff2=empty --loader:.css=empty --define:import.meta.env='{}' --define:import.meta.glob=Object --outfile=/tmp/s.mjs && node /tmp/s.mjs */
import './semtela';
import { load, store, type Slot } from '../../src/games/ouro/save';
import { MODELS } from '../../src/games/ouro/company/trucks';
import { CIDADES_ABERTAS, mapa } from '../../src/ouro-app/brasil/mapa';
import { useTowns } from '../../src/games/ouro/freight';

const m = new Map<string, string>();
(globalThis as unknown as { localStorage: object }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
let ruim = 0;
const prova = (nome: string, ok: boolean, x: unknown = ''): void => {
  if (!ok) ruim++;
  console.log(ok ? 'ok    ' : 'FALHOU', nome, ok ? '' : x);
};
useTowns(mapa);

// 1. cidades: o número de cada uma está gravado no aparelho das pessoas. Só entra cidade nova no fim
const SAIU = 'livramento rosario santamaria poa saogabriel santacruz cruzalta passofundo erechim osorio tubarao floripa itajai joinville chapeco portouniao curitiba pontagrossa irati beltrao cascavel platina altamira medicilandia uruara ruropolis itaituba jacareacanga pacaja novorep maraba'.split(' ');
prova('cidades na mesma ordem', SAIU.every((c, i) => CIDADES_ABERTAS[i] === c), CIDADES_ABERTAS);
// 2. caminhões que já saíram continuam existindo
prova('caminhões que já saíram', ['carcara', 'bicudo', 'cometa', 'trovao', 'coronel', 'toco'].every((id) => MODELS.some((q) => q.id === id)));

// 3. save da 1.0.0 (sem empresa registrada, sem energia, sem data de criação)
const antigo = (): Partial<Slot> => ({ money: 48231, day: 37, town: 23, trips: 41, km: 15980, cam: 1, last: 1766900000000, look: { body: '#123456' } as Slot['look'], trip: null, fleet: [{ id: 1, model: 'carcara' }, { id: 2, model: 'trovao' }] as unknown as Slot['fleet'], cur: 1, own: ['rodas:aro5', 'buzina:marinha'], v: 2 });
m.set('bw-ouro', JSON.stringify({ sel: 1, best: 41, slots: [null, antigo(), null] }));
let f = load();
let s = f.slots[1]!;
prova('save antigo abre', !!s && f.sel === 1);
prova('dinheiro, dia, viagens, km, cidade', [s.money, s.day, s.trips, s.km, s.town].join() === '48231,37,41,15980,23', [s.money, s.day, s.trips, s.km, s.town]);
prova('frota e caminhão em uso', s.fleet.length === 2 && s.cur === 1 && (s.fleet[1] as unknown as { model: string }).model === 'trovao', s.fleet);
prova('pintura e peças', s.look.body === '#123456' && s.own.length === 2);
// 4. grava, abre de novo: igual
store(f);
const g = load();
prova('gravar e abrir não muda nada', JSON.stringify(g.slots) === JSON.stringify(f.slots));
// 5. campo que esta versão não conhece (veio de uma mais nova) continua lá
m.set('bw-ouro', JSON.stringify({ sel: 1, best: 41, futuro: 7, slots: [null, { ...antigo(), coisaNova: { a: 1 } }, null] }));
f = load();
store(f);
prova('campo de versão mais nova fica', m.get('bw-ouro')!.includes('coisaNova') && m.get('bw-ouro')!.includes('futuro'));
// 6. save cortado no meio (celular desligou gravando): volta a cópia, e o estragado fica guardado
m.set('bw-ouro-bak', JSON.stringify({ sel: 0, best: 41, slots: [antigo(), null, null] }));
m.set('bw-ouro', '{"sel":0,"best":41,"slots":[{"money":48');
f = load();
prova('save cortado: volta a cópia', f.slots[0]?.money === 48231, f.slots[0]);
prova('save cortado: fica guardado', !!m.get('bw-ouro-ruim'));
// 7. uma empresa estragada não derruba as outras
m.set('bw-ouro', JSON.stringify({ sel: 0, best: 41, slots: [{ ...antigo(), money: 99 }, { ...antigo(), fleet: [null] }, null] }));
m.set('bw-ouro-bak', JSON.stringify({ sel: 0, best: 41, slots: [null, antigo(), null] }));
f = load();
prova('uma estragada: a outra fica, ela volta da cópia', f.slots[0]?.money === 99 && f.slots[1]?.money === 48231, f.slots.map((q) => q?.money));
console.log(ruim ? 'FALHOU ' + ruim : 'NADA SE PERDE: tudo certo');
process.exit(ruim ? 1 : 0);
