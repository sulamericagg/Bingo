/* Vitrine dos bichos (dev): window.__b.shot({id, act, speed, t, yaw, pitch, dist, tier, lod, atk}) */
import * as THREE from 'three';
import * as C from '../../src/3d/creature';
import type { Creature, Act } from '../../src/3d/creature';
import type { Tier } from '../../src/core/quality';

const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(r.domElement);
const sc = new THREE.Scene();
sc.background = new THREE.Color('#b9cfe0');
const sun = new THREE.DirectionalLight('#fff1d8', 3.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.02;
const hemi = new THREE.HemisphereLight('#cfe2f5', '#6b5a40', 1.5);
sc.add(sun, sun.target, hemi);
const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8b8a63', roughness: 1 }));
ground.receiveShadow = true;
sc.add(ground);
const cam = new THREE.PerspectiveCamera(32, 1.6, 0.02, 200);
export interface Shot { id: string; act?: Act; speed?: number; t?: number; yaw?: number; pitch?: number; dist?: number; tier?: Tier; lod?: number; atk?: number; hit?: number; at?: [number, number, number]; o?: Record<string, unknown>; night?: boolean; y?: number; rot?: Record<string, [number, number, number]> }
const make = C.MAKERS as Record<string, (t: Tier) => Creature>;
let cur: Creature | null = null;
const shot = async (s: Shot, w = 640, h = 440): Promise<{ tris: number; calls: number; ms: number; url: string }> => {
  if (cur) cur.dispose();
  const c = (cur = make[s.id](s.tier ?? 3));
  sc.add(c.root);
  await c.ready;
  Object.assign(c, s.o ?? {});
  c.act = s.act ?? 'live';
  c.t = 1;
  const n = Math.round((s.t ?? 1) * 60);
  let z = -(s.speed ?? 0) * (n / 60);
  for (let i = 0; i <= n; i++) {
    if (s.atk !== undefined && i === n) { c.atk = s.atk; c.atkLen = 1e9; }
    if (s.hit !== undefined) { c.hit = s.hit + 0.04; c.hurt; }
    c.place(0, 0, z, 0, 1 / 60);
    z += (s.speed ?? 0) / 60;
  }
  c.root.position.set(0, s.y ?? 0, 0);
  for (const [b, v] of Object.entries(s.rot ?? {})) c.rig.b(b).rotation.set(...v);
  c.root.updateMatrixWorld(true);
  if (s.lod !== undefined) { c.lod.autoUpdate = false; c.lod.levels.forEach((l, i) => (l.object.visible = i === Math.min(s.lod!, c.lod.levels.length - 1))); }
  r.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  const at = new THREE.Vector3(...(s.at ?? [0, 0.7, 0]));
  const d = s.dist ?? 4;
  const y = s.yaw ?? 0.7;
  const p = s.pitch ?? 0.15;
  cam.position.set(at.x + Math.sin(y) * Math.cos(p) * d, Math.max(0.05, at.y + Math.sin(p) * d), at.z + Math.cos(y) * Math.cos(p) * d);
  cam.lookAt(at);
  sun.position.set(4, 7, 5);
  sun.intensity = s.night ? 0.5 : 3.1;
  hemi.intensity = s.night ? 0.35 : 1.5;
  sc.background = new THREE.Color(s.night ? '#141c34' : '#b9cfe0');
  const S = Math.max(2, d);
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 0.5, far: 30 });
  sun.shadow.camera.updateProjectionMatrix();
  r.render(sc, cam);
  return { tris: r.info.render.triangles, calls: r.info.render.calls, ms: Math.max(...Object.values(C.sculptMs)), url: r.domElement.toDataURL('image/jpeg', 0.92) };
};
(window as never as { __b: unknown }).__b = { shot, ids: Object.keys(make), ms: () => [C.sculptMs, C.sculptInfo] };
