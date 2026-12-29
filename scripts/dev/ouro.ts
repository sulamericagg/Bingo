/* Vitrine do caminhão personalizável (dev): closes de cada peça. Usada por scripts/dev/ouro-shots.mjs */
import * as THREE from 'three';
import { setLod } from '../../src/3d/model/level';
import { Grime } from '../../src/3d/surface/grime';
import { buildHauler } from '../../src/3d/vehicle/custom/hauler';
import { itemMesh } from '../../src/3d/vehicle/custom/item';
import { shopCat } from '../../src/3d/vehicle/shop';
import { LOOK_GOLD, LOOK_OLD, susOf, type TruckLook } from '../../src/3d/vehicle/custom/look';
import { buildCart, dye } from '../../src/games/ouro/loads';
import type { Cargo } from '../../src/games/ouro/freight';

const q = new URLSearchParams(location.search);
setLod(q.get('leve') ? 1 : 0);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(r.domElement);
const sc = new THREE.Scene();
sc.background = new THREE.Color(0x9fc3e2);
const hemi = new THREE.HemisphereLight(0xdcecff, 0x8a7a66, 1.7);
const sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
sun.position.set(6, 11, 13);
sun.target.position.set(0, 1.5, 3.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.012;
const gr = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.85 }));
gr.rotation.x = -Math.PI / 2;
gr.receiveShadow = true;
const poste = new THREE.PointLight(0xffd9a0, 0, 30);
poste.position.set(5.5, 5.5, 8.5);
sc.add(hemi, sun, sun.target, gr, poste);
const t0 = performance.now();
const base = q.get('velho') ? LOOK_OLD : LOOK_GOLD;
const t = buildHauler(base);
const t1 = performance.now();
const g = new Grime(t.root, { skip: t.inside, mat: t.paint.mat });
g.fill(Number(q.get('sujo') ?? 0));
const t2 = performance.now();
sc.add(t.root);
t.root.traverse((o) => {
  if ((o as THREE.Mesh).isMesh) o.receiveShadow = true;
});
g.update(0.1);
const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.03, 200);
/** de onde, para onde, abertura */
const V: Record<string, [number[], number[], number]> = {
  tresq: [[6.6, 2.5, 9.6], [0, 1.95, 3.1], 34],
  roda: [[2.9, 0.85, 5.2], [1.1, 0.56, 4.63], 36],
  bico: [[3.2, 1.75, 8.6], [0.35, 1.35, 5.2], 34],
  cabine: [[-0.5, 2.95, 3.95], [0.45, 2.05, 5.0], 80],
  dirige: [[0, 0, 0], [0, 0, 1], 62],
  todo: [[8.6, 3.0, 10.4], [0, 1.75, 2.35], 34],
  trem: [[15.5, 2.6, 7.5], [0, 1.9, -2.6], 44],
  lateral: [[24, 2.3, -2.6], [0, 1.9, -2.6], 34],
  traz: [[2.2, 1.5, -5.6], [0, 1.0, -0.6], 34],
  gas: [[7.6, 1.5, 7.6], [0, 1.6, 2.2], 36],
  perfil: [[14, 1.9, 2.5], [0, 1.9, 2.4], 34],
  frente: [[4.6, 2.3, 11.4], [0, 1.75, 3.6], 34],
  teto: [[2.4, 4.0, 9.4], [0, 3.3, 5.2], 34],
  lado: [[9.5, 2.0, 3.2], [0, 1.9, 2.6], 34],
  volante: [[0.56, 2.72, 4.66], [0.56, 2.25, 5.12], 50],
  painel: [[0.56, 2.52, 4.98], [0.56, 2.29, 5.34], 44],
  meio: [[0.2, 2.45, 4.75], [0.02, 2.05, 5.3], 52],
  largo: [[0.1, 2.75, 4.35], [0, 2.1, 5.4], 82],
  banco: [[-0.02, 2.35, 5.2], [-0.56, 1.98, 4.42], 46],
  costura: [[-0.42, 2.12, 4.78], [-0.52, 1.92, 4.5], 34],
  pneu: [[2.35, 0.75, 5.35], [1.1, 0.55, 4.3], 38],
  banda: [[1.5, 0.95, 5.35], [1.06, 0.62, 4.62], 40],
  porta: [[0.2, 2.3, 4.6], [1.15, 1.95, 4.95], 60],
  cama: [[0.0, 2.75, 5.1], [0, 2.05, 3.8], 70],
  console: [[0.0, 2.3, 4.3], [0, 1.72, 4.75], 50],
};
let haul: THREE.Object3D | null = null;
const minis = new THREE.Group();
sc.add(minis);
const w = window as unknown as { __o: unknown };
w.__o = {
  info: { ms: Math.round(t1 - t0), sujeira: Math.round(t2 - t1) },
  t, THREE, cam, g, sun, hemi,
  views: Object.keys(V),
  /** noite: lua fraca, um poste ao lado e a luz da cabine acesa */
  noite(on = true) {
    sun.intensity = on ? 0.12 : 3.4;
    hemi.intensity = on ? 0.16 : 1.7;
    hemi.color.set(on ? 0x6f86b8 : 0xdcecff);
    sc.background = new THREE.Color(on ? 0x0b1020 : 0x9fc3e2);
    poste.intensity = on ? 90 : 0;
    t.trim.led.value = on ? 1 : 0;
    t.kit().night(on ? 1 : 0);
  },
  /** carroceria: basculada, tampa aberta, carga que resta (0..1) */
  caixa(tip = 0, gate = 0, fill = 1) {
    const k = t.kit();
    k.tip(tip);
    k.gate(gate);
    k.fill(fill);
  },
  /** freio quente e pneu rasgado na roda i */
  roda(i: number, heat: number, burst = false) {
    t.kit().burst(i, burst);
    t.kit().heat(i, heat);
  },
  /** engata uma carreta carregada; a frente dela sobe junto com a quinta roda */
  carreta(c: Cargo | '') {
    haul?.removeFromParent();
    haul = null;
    if (!c) return;
    const k = buildCart(c, 3);
    if (k.haul.grain) dye(k.cart, c);
    k.cart.setLoad(1);
    k.cart.legs.position.y = 0.42;
    haul = k.cart.root;
    const body = new THREE.Group();
    const wh = new Set(k.cart.wheels);
    for (const q of [...haul.children]) if (!wh.has(q)) body.add(q);
    haul.add(body);
    const def = t.kit().def;
    const [f, b] = susOf(t.look);
    const [z0, , len] = [def.king![2], 0, k.haul.len];
    // altura da quinta roda: reta entre os eixos
    const h = b + ((f - b) * z0) / def.front;
    body.rotation.x = -Math.atan2(h, len);
    haul.position.set(0, 0, z0 - len);
    haul.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
    sc.add(haul);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, far: 45 });
    sun.shadow.camera.updateProjectionMatrix();
  },
  /** quanto do quadro e da cabine entra no cilindro de cada pneu (vértices dentro; tem de ser 0) */
  pneu() {
    t.root.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    const R = t.kit().def.r;
    const out: string[] = [];
    for (const w of t.wheels) {
      const c = w.o.position;
      const rear = !w.steer;
      let n = 0;
      let deep = 0;
      for (const g of [t.kit().chassis, t.kit().cab]) g.traverse((o) => {
        if (!(o as THREE.LOD).isLOD) return;
        (o as THREE.LOD).levels[0].object.traverse((q) => {
          const m = q as THREE.Mesh;
          if (!m.isMesh) return;
          const a = m.geometry.attributes.position;
          for (let i = 0; i < a.count; i++) {
            p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld);
            const d = Math.hypot(p.y - c.y, p.z - c.z);
            if (d < R - 0.004 && Math.abs(Math.abs(p.x) - Math.abs(c.x)) < (rear ? 0.28 : 0.13) && Math.sign(p.x) === Math.sign(c.x)) { n++; deep = Math.max(deep, R - d); }
          }
        });
      });
      if (n) out.push(`${rear ? 'tras' : 'frente'} z${c.z} ${n} v, ${(deep * 100).toFixed(1)} cm`);
    }
    return out.join(' | ') || 'livre';
  },
  trisDe: (k: string) => { let n = 0; const go = (o: THREE.Object3D): void => { const m = o as THREE.Mesh; if (m.isMesh) n += m.geometry.index!.count / 3; const L = (o as THREE.LOD).isLOD ? [(o as THREE.LOD).levels[0].object] : o.children; L.forEach(go); }; if (t.nodes[k]) go(t.nodes[k]); return n; },
  /** triângulos do caminhão inteiro em cada nível [perto, médio, longe], sem sombra */
  niveis: () => [0, 1, 2].map((l) => { let n = 0; const go = (o: THREE.Object3D): void => { const m = o as THREE.Mesh; if (!o.visible && o.parent && !(o.parent as THREE.LOD).isLOD) return; if (m.isMesh && m.geometry.index) n += (m.geometry.index.count / 3) * ((m as unknown as THREE.InstancedMesh).count ?? 1); const L = (o as THREE.LOD).isLOD ? (o as THREE.LOD).levels.slice(l, l + 1).map((q) => q.object) : o.children; L.forEach(go); }; go(t.root); return Math.round(n / 100) / 10; }).join(' / '),
  apply: (p: Partial<TruckLook>) => {
    const a = performance.now();
    t.apply({ ...t.look, ...p });
    return Math.round(performance.now() - a);
  },
  show(v: string, W: number, H: number, hands = false) {
    const st = (w as unknown as { __st?: number }).__st ?? 0;
    r.setSize(W, H);
    t.cockpit.show(hands || (v === 'olho' || v === 'dirige'), 0xf0a030);
    t.cockpit.tick(0.2, { steer: st, gauges: { kmh: 62, max: 120, rpm: 0.5, gear: '8', fuel: 0.7, temp: 0.4, load: 0.5 } });
    for (let i = 0; i < 30; i++) t.cluster.update(0.1, { kmh: 62, rpm: 0.46, gear: 'D8', fuel: 0.72, temp: 0.42, tell: [false, true, true, false, false, false, true, true], km: 5.4, goal: '3 min' }, 0.2);
    if (v.startsWith('w-')) {
      // câmera da oficina: hauler.where(campo)
      const q = t.where(v.slice(2) as keyof TruckLook);
      t.root.updateMatrixWorld(true);
      const p = new THREE.Vector3(...q.p);
      cam.fov = 42;
      cam.position.set(p.x + Math.sin(q.yaw) * Math.cos(q.pitch) * q.dist, p.y + Math.sin(q.pitch) * q.dist, p.z + Math.cos(q.yaw) * Math.cos(q.pitch) * q.dist);
      cam.lookAt(p);
    } else if (v.startsWith('i-')) {
      // miniaturas: i-campo
      const c = shopCat(v.slice(2) as keyof TruckLook)!;
      t.root.visible = false;
      minis.clear();
      c.items.forEach((it, i) => { const m = itemMesh(c.id, it.id, t.look); if (m) { m.position.set((i - (c.items.length - 1) / 2) * 1.25, 1.2, 0); minis.add(m); } });
      cam.fov = 30;
      cam.position.set(1.2, 2.0, Math.max(3.4, c.items.length * 1.35));
      cam.lookAt(0, 1.2, 0);
    } else if ((v === 'olho' || v === 'dirige')) {
      t.root.updateMatrixWorld(true);
      cam.fov = 62;
      t.cockpit.camera(cam, 0, 0);
    } else {
      const [a, b, f] = V[v];
      cam.position.fromArray(a);
      cam.fov = f;
      cam.lookAt(new THREE.Vector3().fromArray(b));
    }
    if (!v.startsWith('i-')) { t.root.visible = true; minis.clear(); }
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    t.cockpit.mirrorPass(r, sc, 3);
    r.info.autoReset = false;
    r.info.reset();
    r.render(sc, cam);
    return { tris: r.info.render.triangles, calls: r.info.render.calls };
  },
};
