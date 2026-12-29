/* ============================================================
 *  FRETE DO GARIMPO — caminhão + carreta com as etapas na mão (lona, cintas, pipa, correntes).
 *  Só do Garimpo: o carregador comum a todos os jogos é src/3d/vehicle/loader.ts. Não ampliar aqui. Carretas, física da lona, volumes, cintas, correntes, pipa e máquina
 *  são os do frete do Garimpo.
 *    const kit = newCargo('box', { tons: 20 });                       // 'gold' | 'box' | 'water' | 'machine'
 *    scene.add(kit.truck.root, kit.world, ...kit.trailers.map(q => q.root)); // o jogo põe cada um no lugar
 *    const load = autoLoad(kit);                                      // animação inteira, passo a passo
 *    if (load(dt) >= 1) partir();                                     // 1x por quadro; devolve 0..1
 *    if (unloadCargo(kit, dt)) receber();                             // descarga no destino
 *  Na mão: `kit.acts(true)` dá os botões da vez e `kit.missing()` diz o que falta (null = pronto).
 *  Na estrada: `kit.step(env, false)` a cada quadro (vento, curva, chuva, tranco).
 * ============================================================ */
import { COMBOS, type Trip } from '../../games/garimpo/haul/freight';
import { hush, makeKit, type CargoKit, type Env, type Job } from '../../games/garimpo/haul/cargo';

export type { Act, CargoKit, CargoSave, Env, Job } from '../../games/garimpo/haul/cargo';

export interface CargoOpt {
  /** toneladas a granel (só 'gold') */
  tons?: number;
  /** carretas em fila: 1 a 4 (só 'gold') */
  trailers?: number;
  /** já carregada e presa (viagem retomada, amigos no online) */
  ready?: boolean;
}
/** cria a composição com a carga ainda no pátio (ou pronta, com `ready`) */
export function newCargo(job: Job, o: CargoOpt = {}): CargoKit {
  const combo = Math.max(0, COMBOS.findIndex((c) => c.n === (o.trailers ?? 1)));
  const trip = { dest: 0, combo, gold: (o.tons ?? COMBOS[combo].cap) * 40, s: 0, dmg: 0, day: 1, hour: 8, fuel: 1, coupled: true, night: 0, job, yard: true } as Trip;
  if (!o.ready) return makeKit(trip);
  // pronta: monta uma vez em silêncio, guarda o estado e as próximas já nascem com ele
  const key = `${job}/${combo}`;
  let done = READY.get(key);
  if (!done) {
    hush.on = true;
    const run = autoLoad(makeKit(trip), 0);
    for (let i = 0; i < 6000 && run(1 / 20) < 1; i++);
    hush.on = false;
    READY.set(key, (done = JSON.stringify(trip.cargo)));
  }
  return makeKit({ ...trip, yard: false, cargo: JSON.parse(done) });
}
const READY = new Map<string, string>();
const calm: Env = { dt: 0, v: 0, ax: 0, ay: 0, bump: 0, rain: 0, wind: 0.8, time: 0 };
/** faz os passos na ordem certa (abre, carrega, amarra, fecha), com `gap` s entre um e outro; chame 1x por quadro: devolve 0..1 e 1 = pronto para sair */
export function autoLoad(kit: CargoKit, gap = 0.35): (dt: number) => number {
  const need = { gold: 1 + (kit.trailers[0]?.hooks?.length ?? 8), box: 16, water: 3, machine: 7 }[kit.trip.job ?? 'gold'];
  let wait = gap;
  let n = 0;
  let quiet = 0;
  return (dt) => {
    calm.dt = dt;
    calm.time += dt;
    kit.step(calm, false);
    wait -= dt;
    const left = kit.missing();
    // pronto só depois de tudo assentar (porta, rampa e lona paradas)
    quiet = left ? 0 : quiet + dt;
    if (quiet > 0.5) return 1;
    if (left && wait <= 0) {
      const a = kit.acts(true).find((q) => q.cls === 'green');
      if (a) {
        a.run();
        n++;
        wait = gap;
      }
    }
    return Math.min(0.99, n / need);
  };
}
/** descarga no destino com a animação da carga; true quando terminou */
export function unloadCargo(kit: CargoKit, dt: number): boolean {
  calm.dt = dt;
  calm.time += dt;
  kit.step(calm, false);
  return kit.unload(dt);
}
