// Página de desenvolvimento: a estrada do Brasil sozinha (sem o jogo). Expõe window.__br
import '../../src/ui/styles.css';
import * as THREE from 'three';
import type { Tier } from '../../src/core/quality';
import { buildHauler } from '../../src/3d/vehicle/custom/hauler';
import { LOOK_GOLD } from '../../src/3d/vehicle/custom/look';
import { Traffic } from '../../src/3d/road/traffic';
import { Places } from '../../src/3d/road/places';
import { RoadWorld } from '../../src/3d/road/world';
import { setLod } from '../../src/3d/model/level';
import { Atmos } from '../../src/games/garimpo/atmos';
import { Acontece, type Escala, Gado, viagem } from '../../src/ouro-app/brasil';
import { Balsa, Terra } from '../../src/ouro-app/brasil/amazonia';

const q = new URLSearchParams(location.search);
const tier = +(q.get('n') ?? 2) as Tier;
// a mesma escolha de malha do jogo (drive.ts)
setLod(tier <= 1 ? 1 : 0);
const wrap = document.getElementById('app')!;
const cv = document.createElement('canvas');
cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
wrap.appendChild(cv);
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: tier >= 2, preserveDrawingBuffer: true });
r.setPixelRatio(+(q.get('pr') ?? 1));
r.setSize(innerWidth, innerHeight, false);
const FOG_OF = [0.0155, 0.0115, 0.0085, 0.0058];
const t0 = performance.now();
const V = viagem((q.get('ids') ?? 'livramento,rosario,santamaria').split(','), +(q.get('e') ?? 20) as Escala, +(q.get('s') ?? 0));
const tRota = performance.now() - t0;
const { rota, road, look, lugares } = V;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 1500);
const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
const hemi = new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 2);
scene.add(hemi, sun, sun.target);
const atmos = new Atmos(r, scene, camera, sun, hemi, tier, '#6a7048', (0.0021 / FOG_OF[tier]) * (+(q.get('ar') ?? 0) || look.ar(+(q.get('s') ?? 0)) / 0.6));
const hour = +(q.get('h') ?? 9.5);
const ceu = q.get('c') ?? 'clear';
const clima = { hour, rain: ceu === 'rain' ? 0.8 : 0, storm: 0, cloud: ceu === 'clear' ? 0.12 : 0.6, fog: 0, heat: 0, wind: 0.3, flash: 0 };
for (let i = 0; i < 4; i++) atmos.drive(clima);
// ?p=1 põe também pátio, posto, parada e chegada (o jogo monta os dois juntos)
const lugar = q.get('p') ? new Places(road, { from: 'Santana do Livramento', to: 'Santa Maria', glow: new THREE.CanvasTexture(document.createElement('canvas')), carga: q.get('carga') ?? 'racao', leve: tier === 0, firma: q.get('firma') ?? 'Transportes Quero-Quero' } as ConstructorParameters<typeof Places>[1]) : null;
const tLugar = performance.now();
await lugar?.stock(async () => undefined);
console.log('estoque', Math.round(performance.now() - tLugar));
const land = new RoadWorld(road, scene, r, atmos.env, tier, function* (a, b, g) {
  if (lugar) yield* lugar.steps(a, b, g);
  yield* lugares.extra(a, b, g);
});
lugares.land = land;
land.tail = 520;
const gado = new Gado(scene, road, look, tier);
gado.tudo();
let euS = 0;
const vida = new Acontece(scene, land, road, look, gado, tier, { fx: atmos.env.particles ?? null, hora: () => hour, chuva: () => clima.rain, trafego: () => traffic, eu: () => ({ s: euS, lat: -1.9, v: 0 }) });
const eu = { fx: atmos.env.particles ?? null, hora: () => hour, chuva: () => clima.rain, trafego: () => traffic, eu: () => ({ s: euS, lat: -1.9, v: +(q.get('v') ?? 0) }) };
const terra = rota.temTerra ? new Terra(road, land, eu, ceu as 'clear', q.has('rico') ? q.get('rico') === '1' : undefined) : null;
const balsas = road.todasPontes.filter((b) => b.feitio === 'balsa').map((b) => new Balsa(road, b, 0));
for (const b of balsas) b.nasce(scene, land, eu);
const truck = buildHauler(LOOK_GOLD);
scene.add(truck.root);
let traffic: Traffic | null = null;
const O = [0, 0, 0, 0, 0];
let tempo = 3;
const at = (s: number, lat: number, y: number, chao = true): THREE.Vector3 => {
  road.sample(s, O);
  return new THREE.Vector3(O[0] + Math.cos(O[3]) * lat, (chao ? road.terrain(s, lat, O[1]) : O[1]) + y, O[2] - Math.sin(O[3]) * lat);
};
let evento: { tipo: string; ds: number; seg: number } | null = null;
/** vai até s com tudo montado; cam = [ds, lat, alt, ds2, lat2, alt2] ou 'cab' | 'fora' */
function vai(s: number, cam: string | number[], carros = true): Record<string, unknown> {
  const tb = performance.now();
  road.foco(s);
  const p = at(s, -1.9, 0, false);
  road.sample(s, O);
  truck.root.position.copy(p);
  truck.root.rotation.set(-Math.atan(road.ground(s + 3, -1.9, 0) * 0), O[3], 0);
  land.stream(s, p.x, p.z, true, 1);
  const ms = performance.now() - tb;
  if (!traffic) traffic = new Traffic(road, scene, [6, 8, 10, 12][tier], () => 22, s);
  traffic.cars.forEach((c, i) => {
    c.s = c.s0 = carros ? s + 46 + i * 62 : s - 900;
    c.v = 20;
  });
  traffic.draw(1, s - 260, s + land.ahead);
  if (cam === 'cab') {
    camera.position.copy(at(s + 4.6, -1.2, 2.65, false));
    camera.lookAt(at(s + 60, -1.6, 2.2, false));
  } else if (cam === 'fora') {
    camera.position.copy(at(s - 11, -0.6, 5, false));
    camera.lookAt(at(s + 22, -1.9, 2, false));
  } else {
    const c = cam as number[];
    camera.position.copy(at(s + c[0], c[1], c[2]));
    camera.lookAt(at(s + c[3], c[4], c[5]));
  }
  truck.root.visible = cam !== 'cab';
  quadro(1 / 60, s);
  for (let i = 0; i < 40; i++) land.update(camera, 0.05, s, clima.rain);
  // acontecimento pedido: anda `segundos` antes da foto
  euS = s;
  if (terra) for (let i = 0; i < 50; i++) {
    euS = s - (50 - i) * 0.4;
    terra.quadro(1 / 30, i / 30);
    for (const b of balsas) b.quadro(i / 30, eu);
    atmos.env.particles?.update(1 / 30, camera);
    if (i === 49) euS = s;
  }
  if (evento) {
    vida.dispose();
    vida.poe(evento.tipo as never, s + evento.ds);
    for (let i = 0; i < evento.seg * 30; i++) {
      vida.update(1 / 30, (tempo += 1 / 30), { s, lat: -1.9, v: 0 });
      atmos.env.particles?.update(1 / 30, camera);
      traffic.step(1 / 30, [{ s, lat: -1.9, v: 0, fore: 6, aft: 12 }]);
    }
    traffic.draw(1, s - 260, s + land.ahead);
  }
  gado.update(camera, 9, s, tempo);
  land.carros!.begin();
  const cam3 = truck.root;
  if (cam3.visible) land.veiculo(cam3.position.x, cam3.position.y, cam3.position.z, cam3.rotation.y, 0, 2.5, 6.6, 3.5);
  for (const c of traffic.cars) {
    const o = c.car.root;
    if (o.visible) land.veiculo(o.position.x, o.position.y, o.position.z, o.rotation.y, o.rotation.x, 1.8, c.len, c.len > 6 ? 2.8 : 1.5);
  }
  land.carros!.end();
  for (let i = 0; i < 3; i++) desenha();
  const st = atmos.env.stats();
  return { s: Math.round(s), km: +(rota.km(s) / 1000).toFixed(1), montar: Math.round(ms), calls: st.calls, tris: st.triangles };
}
function quadro(dt: number, s: number): void {
  tempo += dt;
  atmos.drive(clima);
  land.update(camera, dt, s, clima.rain);
  gado.update(camera, dt, s, tempo);
}
const desenha = () => {
  atmos.render(1 / 60);
};
/** passeio: anda a `v` m/s por `n` quadros medindo a CPU de montar e desenhar */
function passeio(s: number, v: number, n: number): Record<string, unknown> {
  vai(s, 'cab');
  const m: number[] = [];
  const w: number[] = [];
  for (let i = 0; i < n; i++) {
    s += v / 60;
    const p = at(s + 4.6, -1.2, 2.65, false);
    camera.position.copy(p);
    camera.lookAt(at(s + 60, -1.6, 2.2, false));
    const a = performance.now();
    road.foco(s);
    land.stream(s, p.x, p.z, false, 1);
    const b = performance.now();
    quadro(1 / 60, s);
    traffic!.step(1 / 60, [{ s, lat: -1.9, v, fore: 6, aft: 12 }]);
    traffic!.draw(1, s - 260, s + land.ahead);
    m.push(b - a);
    w.push(performance.now() - a);
    if (i % 20 === 0) desenha();
  }
  const o = (l: number[]) => {
    const q = [...l].sort((x, y) => x - y);
    return { media: +(l.reduce((x, y) => x + y, 0) / l.length).toFixed(2), p95: +q[Math.floor(q.length * 0.95)].toFixed(2), pior: +q[q.length - 1].toFixed(2) };
  };
  return { montar: o(m), quadro: o(w), pedacos: land.stat, geometrias: r.info.memory.geometries, texturas: r.info.memory.textures };
}
/** triângulos e chamadas de cada peça do estoque, por nível de distância */
const pecas = () => Object.fromEntries([...((lugar as unknown as { made: Map<string, THREE.Object3D> })?.made ?? [])].map(([k, o]) => {
  const n: number[][] = [];
  const conta = (q: THREE.Object3D, i: number) => {
    const m = q as THREE.Mesh;
    if ((m as unknown as THREE.Sprite).isSprite) ((n[0] ??= [0, 0])[1]++);
    if (m.isMesh) ((n[i] ??= [0, 0])[0] += (m.geometry.index?.count ?? 0) / 3), n[i][1]++;
    if ((q as THREE.LOD).isLOD) (q as THREE.LOD).levels.forEach((l, j) => conta(l.object, j));
    else q.children.forEach((c) => conta(c, i));
  };
  conta(o, 0);
  return [k, n.map((q) => q?.join('t ') + 'c').join(' | ')];
}));
/** prova da vegetação: anda `m` metros a 80 km/h (30 quadros por segundo), metade olhando para a frente e metade
 *  girando a câmera, e compara quadros seguidos. O que muda de uma vez na tela mais que `lim` px reprova */
function surge(s: number, m: number, lim = 6): Record<string, unknown> {
  vai(s, 'fora');
  const f = land.green.mata.field;
  type V = { q: number; k: number; px: number; x: number; y: number; z: number };
  const visto = new Map<number, V>();
  const fr = new THREE.Frustum();
  const antes = new THREE.Frustum();
  const P = new THREE.Vector3();
  const pm = new THREE.Matrix4();
  let q = 0;
  let pior = 0;
  let max = 0;
  const ruim: string[] = [];
  const grupos = new Map<string, number>();
  let nasceu = 0;
  let trisMax = 0;
  const erro = (t: string, id: number, px: number, d: number) => {
    pior++;
    const g = `${t}|modelo ${f.modelOf(id)}|${Math.round(d / 100)}00m|q${Math.floor(q / 20) * 20}`;
    grupos.set(g, (grupos.get(g) ?? 0) + 1);
    if (ruim.length < 12) ruim.push(`${t} ${px.toFixed(0)}px a ${d.toFixed(0)}m quadro ${q} obj ${id}`);
  };
  f.probe = (id, px, k, x, y, z) => {
    const o = visto.get(id);
    const novo = !o || Math.hypot(o.x - x, o.z - z) > 0.5;
    P.set(x, y, z);
    if (q > 0 && antes.containsPoint(P) && fr.containsPoint(P)) {
      const dk = k - (novo || o!.q !== q - 1 ? 0 : o!.k);
      max = Math.max(max, dk * px);
      if (dk * px > lim) erro(novo ? 'nasceu' : 'surgiu', id, dk * px, P.distanceTo(camera.position));
      if (novo && px > lim && k > 0.3) nasceu++;
    }
    visto.set(id, { q, k, px, x, y, z });
  };
  const N = Math.round(m / (22 / 30));
  for (; q < N; q++) {
    s += 22 / 30;
    const p = at(s - 17, -1.9, 5.2, false);
    camera.position.copy(p);
    const c = at(s + 30, -1.9, 1.5, false);
    camera.lookAt(c);
    if (q > N / 2) camera.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), (q - N / 2) * 0.02);
    camera.updateMatrixWorld();
    antes.copy(fr);
    fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    road.foco(s);
    land.stream(s, p.x, p.z, false, 1);
    f.update(camera, innerHeight, 1 / 30);
    trisMax = Math.max(trisMax, f.stats.tris);
    // o que estava na tela e sumiu de uma vez
    for (const [id, o] of visto) {
      if (o.q === q) continue;
      P.set(o.x, o.y, o.z);
      if (o.q === q - 1 && antes.containsPoint(P) && fr.containsPoint(P) && o.k * o.px > lim) erro('sumiu', id, o.k * o.px, P.distanceTo(camera.position));
      visto.delete(id);
    }
  }
  f.probe = null;
  return { quadros: N, reprovados: pior, maiorSaltoPx: +max.toFixed(1), nasceuNaTela: nasceu, grupos: [...grupos].sort((a, b) => b[1] - a[1]).slice(0, 14).map((g) => g.join(' ×')), trisMataMax: trisMax, ruim };
}
Object.assign(window, { __br: { surge, ...V, land, lugar, pecas, vai, passeio, vida, evento: (tipo: string | null, ds = 40, seg = 6) => void (evento = tipo ? { tipo, ds, seg } : null), desenha, camera, scene, gado, atmos, r, THREE, at, tRota: Math.round(tRota) }, __ms: Math.round(performance.now() - t0) });
