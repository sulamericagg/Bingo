/* Medidas da direção (dev): node roda o Rig numa reta plana.  npx esbuild scripts/dev/volante.ts --bundle --format=esm | node --input-type=module */
import { Feel } from '../../src/3d/vehicle/feel';
import { Rig, type RigRoad } from '../../src/3d/vehicle/rig';
const road: RigRoad = { half: 9e4, project: (x, z, _g, o) => ((o.s = z), (o.lat = x)), sample: (s, o) => ((o[0] = o[1] = o[3] = o[4] = 0), (o[2] = s)), grade: () => 0, ground: () => 0 };
const mk = (v: number) => { const r = new Rig(road, 1, 10.5); r.free = r.coupled = true; r.loadT = 22; r.placeAt(0, 0); r.v = v; const f = new Feel(r, road, { front: 4.3, rear: [0.65, -0.65] }); return { r, f }; };
const in1 = (steer: number, r: Rig) => ({ steer, gas: 0, brake: 0, simple: false, cruise: r.v, sel: 1 as const });
const g = (x: number) => +((x * 180) / Math.PI).toFixed(1);
for (const kmh of [0, 10, 30, 50, 80, 100]) {
  const v = kmh / 3.6, h = 1 / 120;
  const { r, f } = mk(v);
  let t = 0;
  const go = (st: number) => { f.advance(h, (q) => { r.v = v; r.step(q, in1(st, r)); r.v = v; }); t += h; };
  while (r.steer < 0.9 && t < 6) go(1);
  const in90 = t;
  for (t = 0; t < 4; ) go(1);
  const roda = r.delta, yaw = r.tr.yaw, incl = f.chassis.roll, carr = f.carts[0].roll, ay = r.ay;
  void yaw;
  for (t = 0; r.steer > 0.1 && t < 9.99; ) go(0);
  console.log(`${kmh} km/h | roda ${g(Math.abs(roda))}° | até 90% ${in90.toFixed(2)} s | volta sozinho a 10% ${t > 9.9 ? 'não volta' : t.toFixed(2) + ' s'} | lateral ${Math.abs(ay).toFixed(1)} m/s² | cavalo inclina ${g(incl)}° carreta ${g(carr)}°`);
}
