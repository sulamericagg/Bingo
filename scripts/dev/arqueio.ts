/* Folha de prova (dev): arqueamento, mangueiras e Tocos com cada carroceria.  ?n=0..2 nível de detalhe  ?q=vista  (sem q = todas) */
import * as THREE from 'three';
import { setLod } from '../../src/3d/model/level';
import { buildHauler } from '../../src/3d/vehicle/custom/hauler';
import { cartSus, LOOK_GOLD, type TruckLook } from '../../src/3d/vehicle/custom/look';
import type { Cargo, RigKind } from '../../src/games/ouro/freight';
import { Hoses } from '../../src/3d/vehicle/kit/hoses';
import { buildCart, dye, rakeAll, skinOf, wagons } from '../../src/games/ouro/loads';
import { dressCart } from '../../src/games/ouro/skin/cart';

const Q = new URLSearchParams(location.search);
setLod(+(Q.get('n') ?? 0) as 0);
const L = (o: Record<string, string>) => ({ ...LOOK_GOLD, ...o }) as TruckLook;
const W = innerWidth, H = innerHeight;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H);
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
r.toneMapping = THREE.ACESFilmicToneMapping;
r.setScissorTest(true);
document.body.appendChild(r.domElement);
type V = { nome: string; o: THREE.Object3D[]; cam: number[]; to: number[]; fov?: number };
const vs: V[] = [];
const conj = (look: TruckLook, cargo: Cargo, art: number, ay = 0) => {
  const t = buildHauler(look), c = buildCart(cargo, 1);
  c.cart.setLoad(1);
  c.cart.legs.position.y = 0.42;
  dressCart(c.rake.stance, look.skin, null, 0, skinOf(c.haul));
  if (c.haul.grain) dye(c.cart, cargo);
  c.rake.set(...cartSus(look));
  c.cart.root.position.set(-Math.sin(art) * c.haul.len, 0, 0.35 - Math.cos(art) * c.haul.len);
  c.cart.root.rotation.y = art;
  for (let i = 0; i < 80; i++) t.kit().hoses?.pull(c.rake.stance, c.cart.glad!, 1 / 60, 0, ay, 20);
  return [t.root, c.cart.root];
};
const um = (look: TruckLook) => [buildHauler(look).root];
const azul = { body: '#1c4fb0', trim: '#e9eef5', livery: 'onda' }, verm = { body: '#c21f1f', trim: '#f4ead2', livery: 'faixas' };
const add = (nome: string, o: () => THREE.Object3D[], cam: number[], to: number[], fov = 30) => { if (!Q.get('q') || Q.get('q')!.includes(nome[0])) vs.push({ nome, o: o(), cam, to, fov }); };
const LADO = [[26, 2.2, -3], [0, 1.6, -3]];
add('A cavalo reto, carreta arqueada', () => conj(L({ ...azul, susF: '0', susR: '42' }), 'graos', 0), LADO[0], LADO[1], 23);
add('B de fabrica', () => conj(L({ ...azul }), 'graos', 0), LADO[0], LADO[1], 23);
add('C rebaixado e arqueado, prancha', () => conj(L({ ...verm, chassis: 'tita', susF: '-10', susR: '42' }), 'tijolo', 0), LADO[0], LADO[1], 23);
add('D eixos da carreta', () => conj(L({ ...azul, susR: '42' }), 'graos', 0), [6, 1.3, -13.5], [0, 0.9, -10.2], 34);
add('E inteiro arqueado', () => um(L({ ...verm, bed: 'cheia-p', susF: '-4', susR: '30' })), [17, 1.9, 1.3], [0, 1.5, 1.3], 30);
add('F soltas no suporte', () => um(L({ ...azul, defletor: 'nada' })), [2.1, 2.9, -0.9], [0, 1.8, 3.1], 34);
add('G ligadas, reto', () => conj(L({ ...azul, susR: '30' }), 'graos', 0), [4.6, 3.1, 2.3], [0, 1.75, 2.1], 34);
add('H ligadas, em curva', () => conj(L({ ...azul, susR: '30' }), 'graos', 0.75, 2.5), [4.4, 3.6, 3.0], [0, 1.7, 2.1], 36);
['cacamba-p', 'madeira-d', 'prancha-k', 'graneleiro-p', 'guincho-p', 'bau-a', 'nada', 'cheia-p'].forEach((bed, i) => add('T toco ' + bed, () => um(L({ ...(i % 2 ? azul : verm), chassis: 'toco', bed, defletor: 'nada', escape: 'nada', susR: i === 0 ? '26' : '0' })), [9, 3.6, i % 3 ? -7.5 : 9.5], [0, 1.35, 1], 28));
const tq = () => conj(L({ ...verm, susR: '14' }), 'combustivel', 0);
add('J tanque de lado', tq, [-24, 3.2, -4], [0, 1.8, -4], 27);
add('K tanque por tras', tq, [-4.2, 3.4, -18.5], [0.2, 1.8, -11], 32);
add('L valvulas', tq, [-5.6, 2.0, -3.6], [-1, 1.2, -5.2], 34);
add('M em cima', tq, [5.4, 5.6, -13], [0, 2.9, -7], 34);
add('N lado esquerdo', tq, [15, 3, 2], [0, 1.7, -4.5], 34);
add('O leite', () => conj(L({ ...azul }), 'leite', 0), [15, 3.4, -13], [0, 1.8, -4.5], 34);
const fo = () => conj(L({ ...azul, susR: '14' }), 'forno', 0);
add('P forno de lado', fo, [22, 3.2, -4], [0, 2, -4], 28);
add('R forno por tras', fo, [5.4, 3.6, -19], [0, 2.1, -10], 34);
add('S forno perto', fo, [6.5, 2.6, -3.2], [0.6, 1.6, -6.2], 36);
add('U forno da frente', fo, [8.5, 4.6, 1.5], [0, 2.2, -4], 36);
// conjuntos longos: ?q=1..9
const trem = (look: TruckLook, cargo: Cargo, rig: RigKind, art: number[] = [], tip = -1) => {
  const t = buildHauler(look), c = buildCart(cargo, 1, null, rig);
  const g: THREE.Object3D[] = [t.root];
  rakeAll(c, ...cartSus(look));
  let x = 0, z = 0.35, a = 0;
  let host: THREE.Object3D | null = null, tail: [number, number, number] | null = null;
  wagons(c).forEach((u, i) => {
    a += art[i] ?? 0;
    x -= Math.sin(a) * u.len; z -= Math.cos(a) * u.len;
    u.cart.root.position.set(x, 0, z); u.cart.root.rotation.y = a;
    u.cart.setLoad(tip === i ? 0.4 : 1); u.cart.legs.position.y = 0.42;
    if (c.haul.grain) dye(u.cart, cargo);
    if (tip === i) u.cart.tip?.(1);
    g.push(u.cart.root);
    if (u.cart.glad) {
      if (!i) for (let k = 0; k < 80; k++) t.kit().hoses?.pull(u.rake.stance, u.cart.glad, 1 / 60, 0, 0, 20);
      else if (host && tail) { const h = new Hoses(tail, { floor: 1.22 }); host.add(h.mesh); for (const o of g) o.updateMatrixWorld(true); h.pull(u.rake.stance, u.cart.glad, 1 / 60, 0, 0, 0); }
    }
    if (u.cart.tail) (host = u.rake.stance), (tail = u.cart.tail);
    x += Math.sin(a) * u.hook; z += Math.cos(a) * u.hook;
  });
  return g;
};
const LT = [[100, 4, -9.4], [0, 2.1, -9.4]];
add('1 bitrem 19,80 m, 57 t, 7 eixos', () => trem(L({ ...verm }), 'combustivel', 'bitrem'), LT[0], LT[1], 3.4);
add('2 rodotrem 25,00 m, 74 t, 9 eixos', () => trem(L({ ...azul }), 'brita', 'rodotrem'), LT[0], LT[1], 3.4);
add('3 tritrem 30,00 m, 74 t, 9 eixos', () => trem(L({ ...verm, chassis: 'tita' }), 'madeira', 'tritrem'), LT[0], LT[1], 3.4);
add('4 engate do bitrem', () => trem(L({ ...azul }), 'combustivel', 'bitrem'), [3.6, 2.3, -5.4], [0, 1.25, -6.1], 34);
add('A engate do tritrem', () => trem(L({ ...azul }), 'madeira', 'tritrem'), [3.6, 2.4, -6.1], [0, 1.3, -6.8], 34);
add('B bitrem a 70 graus', () => trem(L({ ...azul }), 'combustivel', 'bitrem', [0, 1.222]), [3.4, 3.2, -4.6], [0, 1.3, -6.2], 38);
add('C tritrem a 70 graus', () => trem(L({ ...azul }), 'madeira', 'tritrem', [0, 1.222, 0]), [3.4, 3.4, -5.2], [0, 1.4, -6.8], 38);
add('5 fim', () => trem(L({ ...azul }), 'graos', 'bitrem'), [4.6, 2.9, -20.5], [0, 1.5, -13.5], 34);
add('6 mesa sozinha', () => trem(L({ ...azul }), 'graos', 'bitrem').slice(0, 2), [2.6, 2.3, -11.2], [0, 1.1, -7.2], 40);
add('7 dolly', () => trem(L({ ...azul }), 'brita', 'rodotrem'), [4.6, 2.8, -8.6], [0, 1.2, -9.2], 40);
add('8 cana em curva', () => trem(L({ ...azul }), 'cana', 'tritrem', [0.5, 0.75, 0.9]), [14, 15, -2], [-9, 1, -9], 44);
add('9 basculante tombando', () => trem(L({ ...verm }), 'areia', 'bitrem', [], 0), [-9, 4.5, 2.5], [0, 2, -6.5], 44);
const n = +(Q.get('col') ?? 0) || Math.ceil(Math.sqrt(vs.length)) || 1, m = Math.ceil(vs.length / n);
const out: Record<string, number> = {};
vs.forEach((v, i) => {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0xa9c6d8);
  sc.add(new THREE.HemisphereLight(0xdcecff, 0x8a7a66, 2));
  const sun = new THREE.DirectionalLight(0xffe9c8, 3.4);
  sun.position.set(18, 22, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 110 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  const ch = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x6b6a67, roughness: 0.9 }));
  ch.rotation.x = -Math.PI / 2; ch.receiveShadow = true;
  sc.add(sun, ch, ...v.o);
  if ('123'.includes(v.nome[0])) { const bb = new THREE.Box3(); for (const o of v.o) { o.updateMatrixWorld(true); bb.expandByObject(o); } out['m ' + v.nome] = +(bb.max.z - bb.min.z).toFixed(2); out['frente ' + v.nome] = +bb.max.z.toFixed(2); }
  sc.traverse((o) => { const L = o as THREE.LOD; if (L.isLOD) { L.autoUpdate = false; L.levels.forEach((q, k) => (q.object.visible = k === 0)); } if ((o as THREE.Mesh).isMesh) { o.receiveShadow = true; o.castShadow = o !== ch; } });
  const w = Math.floor(W / n), h = Math.floor(H / m), x = (i % n) * w, y = Math.floor(i / n) * h;
  const cam = new THREE.PerspectiveCamera(v.fov, w / h, 0.1, 300);
  cam.position.set(v.cam[0], v.cam[1], v.cam[2]); cam.lookAt(v.to[0], v.to[1], v.to[2]);
  r.setViewport(x, H - y - h, w, h); r.setScissor(x, H - y - h, w, h);
  r.render(sc, cam); r.render(sc, cam); out[v.nome] = r.info.render.triangles;
  const b = document.createElement('b'); b.textContent = v.nome.slice(2); b.style.left = x + 'px'; b.style.top = y + 'px'; document.body.append(b);
});
(window as unknown as { pronto: unknown }).pronto = out;
