// Ônibus de perto: uma foto por vez, na estrada, com céu, morro e asfalto de verdade.
//   PAGINA=onibus VISTA=1600x1200 /home/user/pesado.sh node scripts/dev/brasil-shots.mjs <pasta> "js@return h.foto('urbano',4,{porta:1},[x,y,z],[ax,ay,az],40)"
import * as THREE from 'three';
import { setLod } from '../../src/3d/model/level';
import { monta, type Onibus, type Tipo } from '../../src/3d/road/onibus';

const Q = new URLSearchParams(location.search);
setLod(+(Q.get('n') ?? 2) <= 1 ? 1 : 0);
const cena = new THREE.Scene();
const tela = (w: number, h: number, f: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  f(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const R = (i: number) => Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
const ceu = tela(2048, 1024, (x) => {
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#2f6fb8'); g.addColorStop(0.75, '#9cc4e2'); g.addColorStop(1, '#e4ecec');
  x.fillStyle = g; x.fillRect(0, 0, 2048, 512);
  for (let i = 0; i < 26; i++) for (let k = 0; k < 14; k++) {
    const cx = R(i) * 2048 + (R(i * 20 + k) - 0.5) * 210, cy = 300 + R(i + 60) * 150 + (R(i * 31 + k) - 0.5) * 44, r = 18 + R(i * 7 + k) * 42;
    const q = x.createRadialGradient(cx, cy - r * 0.3, 0, cx, cy, r);
    q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(235,240,246,0)');
    x.fillStyle = q; x.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  for (const [y, h, c] of [[500, 50, '#7f9a94'], [508, 34, '#4f7046']] as const) {
    x.fillStyle = c; x.beginPath(); x.moveTo(0, 530);
    for (let i = 0; i <= 2048; i += 16) x.lineTo(i, y - h * (0.5 + 0.5 * Math.sin((i / 2048) * Math.PI * 8 + h) * Math.cos((i / 2048) * Math.PI * 14)));
    x.lineTo(2048, 530); x.fill();
  }
  x.fillStyle = '#5c5c58'; x.fillRect(0, 512, 2048, 512);
});
ceu.mapping = THREE.EquirectangularReflectionMapping;
cena.background = ceu;
const sol = new THREE.DirectionalLight(0xfff0d4, 3.4);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.bias = -0.0004;
Object.assign(sol.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
cena.add(new THREE.HemisphereLight(0xcfe4ff, 0x5d5648, 1.5), sol);
const asf = tela(1024, 1024, (x) => {
  x.fillStyle = '#4c4d50'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 60000; i++) { const v = 52 + R(i) * 60; x.fillStyle = `rgb(${v},${v},${v + 2})`; x.fillRect(R(i + 0.3) * 1024, R(i + 0.7) * 1024, 1.6, 1.6); }
  for (const p of [330, 640]) { x.fillStyle = 'rgba(24,24,26,.16)'; x.fillRect(p, 0, 90, 1024); }
});
asf.wrapS = asf.wrapT = THREE.RepeatWrapping;
asf.repeat.set(3, 60);
asf.anisotropy = 8;
const pista = new THREE.Mesh(new THREE.PlaneGeometry(11, 220), new THREE.MeshStandardMaterial({ map: asf, roughness: 0.92 }));
pista.rotation.x = -Math.PI / 2;
pista.position.x = 1.8;
const mato = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0x66763f }));
mato.rotation.x = -Math.PI / 2;
mato.position.y = -0.04;
cena.add(pista, mato);
for (const [px, w, tr] of [[-3.2, 0.14, 0], [6.9, 0.14, 0], [1.85, 0.14, 1]]) for (let z = -100; z < 100; z += tr ? 9 : 200) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, tr ? 4 : 200), new THREE.MeshLambertMaterial({ color: tr ? 0xe0b030 : 0xe8e6de }));
  m.rotation.x = -Math.PI / 2; m.position.set(px, 0.006, tr ? z : 0); m.receiveShadow = true;
  cena.add(m);
}
pista.receiveShadow = mato.receiveShadow = true;
let r: THREE.WebGLRenderer | null = null;
type V3 = [number, number, number];
function foto(T: Tipo, id: number, o: { porta?: number; motor?: number; alerta?: boolean; sol?: V3 }, cam: V3, alvo: V3, fov = 40): string {
  if (!r) {
    r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    document.body.appendChild(r.domElement).style.cssText = 'position:fixed;inset:0';
    cena.environment = new THREE.PMREMGenerator(r).fromEquirectangular(ceu).texture;
  }
  const b: Onibus = monta(T, id);
  b.porta(o.porta ?? 0); b.motor(o.motor ?? 0); b.alerta(!!o.alerta);
  b.root.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.receiveShadow = true; });
  sol.position.set(...(o.sol ?? [-9, 13, 12]));
  cena.add(b.root);
  const k = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.05, 900);
  k.position.set(...cam);
  k.lookAt(...alvo);
  r.render(cena, k);
  const i = r.info.render;
  cena.remove(b.root);
  return `${T} ${id}: ${i.triangles} tri, ${i.calls} chamadas (com chão e sombra)`;
}
/** [triângulos, chamadas] por nível, com porta, tampa e rodas */
function custo(): unknown {
  return Object.fromEntries((['urbano', 'onibus', 'escolar'] as Tipo[]).map((q) => {
    const n = [[0, 0], [0, 0], [0, 0]];
    const vai = (o: THREE.Object3D, i: number) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.visible) for (const j of i < 0 ? [0, 1, 2] : [i]) (n[j][0] += (m.geometry.index?.count ?? 0) / 3), n[j][1]++;
      if ((o as THREE.LOD).isLOD) (o as THREE.LOD).levels.forEach((e, j) => vai(e.object, j));
      else o.children.forEach((e) => vai(e, i));
    };
    const t = performance.now();
    vai(monta(q, 1).root, -1);
    return [q, [...n, Math.round(performance.now() - t) + ' ms']];
  }));
}
Object.assign(window, { __ms: 0, __br: { tRota: 0, foto, custo } });
