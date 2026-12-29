/* Vitrine de modelos (dev): um modelo por vez, três ângulos e a conta de triângulos por nível.
 * Usada por scripts/dev/vitrine-shots.mjs. Nome = grupo:id (carga:iate, escolta:furgao, …) */
import * as THREE from 'three';
import { setLod } from '../../src/3d/model/level';
import { buildLowboy } from '../../src/games/garimpo/models/trailers';

type Item = { o: THREE.Object3D; base?: THREE.Object3D; tick?: (t: number, n: number) => void };
const GRUPOS: Record<string, (id: string) => Promise<Item>> = {
  async carga(id) {
    const { CARGAS } = await import('../../src/3d/vehicle/cargo');
    const c = (CARGAS as Record<string, import('../../src/3d/vehicle/cargo').Carga>)[id];
    const o = c.build(3);
    if (!c.prancha) return { o };
    const p = buildLowboy(c.prancha);
    const base = new THREE.Group();
    base.add(p.root);
    p.load.add(o);
    base.position.z = -p.load.position.z;
    return { o, base };
  },
  async escolta(id) {
    const { buildEscort } = await import('../../src/3d/vehicle/cargo');
    const e = buildEscort(id as 'furgao');
    e.seta('esq');
    return { o: e.root, tick: (t, n) => e.tick(t, n) };
  },
  /** carros do trânsito, um a um: carro:0 … carro:3; carro:fila = vários lado a lado */
  async carro(id) {
    const { buildTraffic, fleetColor } = await import('../../src/3d/road/cars');
    if (!id.startsWith('fila')) return { o: buildTraffic(+id).root };
    const o = new THREE.Group();
    for (let i = 0; i < 6; i++) { const k = buildTraffic(i), c = k.root; if (id !== 'fila') k.paint(fleetColor((+id.slice(4) * 6 + i) * 0.37 % 1, k.box)); c.position.set((i % 3 - 1) * 2.9, 0, i < 3 ? 3.4 : -3.4); o.add(c); }
    return { o };
  },
  /** máquinas do Garimpo que dividem cabine, placa e adesivos com o resto */
  async garimpo(id) {
    if (id === 'semi') return { o: (await import('../../src/games/garimpo/models/semi')).buildSemi().root };
    if (id === 'picape') return { o: (await import('../../src/games/garimpo/models/pickup')).buildPickup().body };
    return { o: (await import('../../src/games/garimpo/models/truck')).buildTruck().body };
  },
  async jangada(id) {
    const { buildProp } = await import('../../src/games/jangada/props');
    const [k, lv] = id.split('-');
    const p = buildProp(k as 'chest', +(lv ?? 1));
    if (lv === 'aberto' && p.lid) p.lid.rotation.x = -1.7;
    const base = new THREE.Group();
    const { foundationGeo, MAT } = await import('../../src/games/jangada/models');
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { const f = new THREE.Mesh(foundationGeo(Math.abs(x * 7 + z * 13) % 11, x, z), MAT.wood); f.position.set(x * 1.5, 0, z * 1.5); f.userData.piso = true; base.add(f); }
    base.add(p.root);
    return { o: p.root, base };
  },
};
setLod(0);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(r.domElement);
const sc = new THREE.Scene();
const hemi = new THREE.HemisphereLight(0xdcecff, 0x8a7a66, 1.7);
const sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.012;
const gr = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x6b6964, roughness: 0.85 }));
gr.rotation.x = -Math.PI / 2;
gr.receiveShadow = true;
sc.add(hemi, sun, sun.target, gr);
const cam = new THREE.PerspectiveCamera(30, 1.6, 0.02, 400);
let it: Item | null = null;
const box = new THREE.Box3();
const mid = new THREE.Vector3();
const size = new THREE.Vector3();
const nivel = (o: THREE.Object3D, l: number) => o.traverse((q) => { const L = q as THREE.LOD; if (L.isLOD) { L.autoUpdate = false; L.levels.forEach((v, i) => (v.object.visible = i === Math.min(l, L.levels.length - 1))); } });
const conta = (o: THREE.Object3D) => {
  let t = 0;
  let c = 0;
  const w = (q: THREE.Object3D) => {
    if (!q.visible) return;
    const m = q as THREE.InstancedMesh;
    if (m.isMesh) { t += ((m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3) * (m.isInstancedMesh ? m.count : 1); c++; }
    q.children.forEach(w);
  };
  w(o);
  return [Math.round(t), c];
};
(window as unknown as { __v: unknown }).__v = {
  async make(nome: string) {
    it?.o.removeFromParent();
    it?.base?.removeFromParent();
    const [g, id] = nome.split(':');
    const t0 = performance.now();
    it = await GRUPOS[g](id);
    const ms = Math.round(performance.now() - t0);
    const top = it.base ?? it.o;
    sc.add(top);
    top.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.receiveShadow = true; });
    sc.updateMatrixWorld(true);
    const niv = [0, 1, 2].map((l) => { nivel(it!.o, l); return conta(it!.o); });
    nivel(top, 0);
    const caixa = (o: THREE.Object3D) => { const b = new THREE.Box3(); const w = (q: THREE.Object3D) => { if (!q.visible || q.userData.piso) return; if ((q as THREE.Mesh).isMesh) { const g = new THREE.Box3().setFromObject(q, true); b.union(g); } else q.children.forEach(w); }; w(o); return b; };
    box.copy(caixa(it.o));
    const s = box.getSize(size).toArray().map((v) => +v.toFixed(2));
    if (it.base) { const b2 = caixa(it.base); box.min.y = Math.min(b2.min.y, box.min.y); }
    box.getCenter(mid);
    box.getSize(size);
    return { niv, s, y0: +box.min.y.toFixed(3), ms };
  },
  shot(yaw: number, pitch: number, W: number, H: number, o: { lvl?: number; night?: number; zoom?: number; t?: number; dy?: number; dz?: number } = {}) {
    r.setSize(W, H);
    const n = o.night ?? 0;
    sc.background = new THREE.Color(n ? 0x0a1020 : 0x9fc3e2);
    hemi.intensity = n ? 0.25 : 1.7;
    hemi.color.set(n ? 0x5a74a8 : 0xdcecff);
    sun.intensity = n ? 0.3 : 3.4;
    nivel(it!.base ?? it!.o, o.lvl ?? 0);
    it!.tick?.(o.t ?? 0.42, n);
    const R = size.length() / 2;
    sun.position.copy(mid).add(new THREE.Vector3(0.45, 0.7, 0.6).multiplyScalar(R * 3));
    sun.target.position.copy(mid);
    Object.assign(sun.shadow.camera, { left: -R * 1.2, right: R * 1.2, top: R * 1.2, bottom: -R * 1.2, near: R * 0.5, far: R * 6 });
    sun.shadow.camera.updateProjectionMatrix();
    cam.aspect = W / H;
    // enquadra pelos cantos da caixa
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const at = mid.clone();
    at.y += (o.dy ?? 0) * size.y;
    at.z += (o.dz ?? 0) * size.z;
    let d = R * 0.5;
    const v = new THREE.Vector3();
    for (let k = 0; k < 60; k++) {
      cam.position.copy(at).addScaledVector(dir, d);
      cam.lookAt(at);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      let ok = true;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam);
        if (Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.93 || v.z > 1) ok = false;
      }
      if (ok) break;
      d *= 1.06;
    }
    cam.position.copy(at).addScaledVector(dir, d / (o.zoom ?? 1.22));
    cam.updateMatrixWorld();
    r.render(sc, cam);
    return r.domElement.toDataURL('image/jpeg', 0.93);
  },
};
