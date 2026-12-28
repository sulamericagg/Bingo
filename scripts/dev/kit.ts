/* Vitrine do caminhão por peças (dev). Usada por scripts/dev/kit-shots.mjs */
import * as THREE from 'three';
import { setLod } from '../../src/3d/model/level';
import { roadEnv } from '../../src/3d/vehicle/custom/env';
import { PAINT, paintMat } from '../../src/3d/vehicle/custom/paint';
import { buildKit, type Kit, type KitSpec } from '../../src/3d/vehicle/kit';

const q = new URLSearchParams(location.search);
setLod(q.get('leve') ? 1 : 0);
void roadEnv;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(r.domElement);
const sc = new THREE.Scene();
const hemi = new THREE.HemisphereLight(0xdcecff, 0x8a7a66, 1.7);
const sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
sun.position.set(9, 13, 17);
sun.target.position.set(0, 1, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 45 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.012;
const gr = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: 0x5d5b58, roughness: 0.8 }));
gr.rotation.x = -Math.PI / 2;
gr.receiveShadow = true;
sc.add(hemi, sun, sun.target, gr);
interface One { spec: KitSpec; x?: number; z?: number; yaw?: number; body?: string; trim?: string; rim?: string; finish?: string; livery?: string }
let list: { t: Kit; beams: THREE.SpotLight[] }[] = [];
const cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 300);
(window as unknown as { __k: unknown }).__k = {
  build(cfg: One[]) {
    for (const l of list) { l.t.root.removeFromParent(); l.t.dispose(); }
    const t0 = performance.now();
    list = cfg.map((c) => {
      const p = paintMat();
      p.body.set(c.body ?? '#c2261c');
      p.trim.set(c.trim ?? '#f3ead6');
      p.rim.set(c.rim ?? '#e9ecee');
      p.set({ finish: (c.finish ?? 'brilho') as 'brilho', livery: (c.livery ?? 'liso') as 'liso', rimFinish: 'espelho' });
      const t = buildKit(c.spec, { mat: p.mat, body: PAINT.corpo, trim: PAINT.detalhe });
      t.root.position.set(c.x ?? 0, 0, c.z ?? 0);
      t.root.rotation.y = c.yaw ?? 0;
      t.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.receiveShadow = true; });
      const f = t.lamps.filter((l) => l.kind === 'farol');
      const beams = [0].map(() => { const s = new THREE.SpotLight(0xfff0d0, 0, 60, 0.6, 0.6, 1); const y = f[0].p[1]; const z = Math.max(...f.map((l) => l.p[2])); s.position.set(0, y + 0.1, z + 0.3); s.target.position.set(0, -0.4, z + 13); t.root.add(s, s.target); return s; });
      sc.add(t.root);
      return { t, beams };
    });
    return Math.round(performance.now() - t0);
  },
  /** troca uma peça e mede o tempo */
  set(i: number, slot: 'antena', p: never) { const a = performance.now(); const ch = list[i].t.set(slot, p); return [ch, Math.round(performance.now() - a)]; },
  show(at: number[], to: number[], fov: number, W: number, H: number, night: number, lod = -1) {
    r.setSize(W, H);
    sc.background = new THREE.Color(night ? 0x0a1020 : 0x9fc3e2);
    hemi.intensity = night ? 0.22 : 1.7;
    hemi.color.set(night ? 0x5a74a8 : 0xdcecff);
    sun.intensity = night ? 0.28 : 3.4;
    sun.color.set(night ? 0x9ab4e8 : 0xfff0d8);
    for (const l of list) { l.t.night(night); for (const s of l.beams) s.intensity = night * 90; l.t.root.traverse((o) => { const L = o as THREE.LOD; if (L.isLOD) { L.autoUpdate = lod < 0; if (lod >= 0) L.levels.forEach((v, i) => (v.object.visible = i === Math.min(lod, L.levels.length - 1))); } }); }
    cam.position.fromArray(at);
    cam.fov = fov;
    cam.aspect = W / H;
    cam.lookAt(new THREE.Vector3().fromArray(to));
    cam.updateProjectionMatrix();
    r.info.autoReset = false;
    r.info.reset();
    gr.visible = lod < 0;
    r.shadowMap.enabled = lod < 0;
    r.render(sc, cam);
    gr.visible = true;
    return { tris: r.info.render.triangles, calls: r.info.render.calls };
  },
};
