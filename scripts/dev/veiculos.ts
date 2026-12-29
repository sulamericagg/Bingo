// Folha do trânsito: todo veículo da estrada de frente, de lado e de trás, de perto.
//   PAGINA=veiculos VISTA=1500x1500 /home/user/pesado.sh node scripts/dev/brasil-shots.mjs <pasta> "js@return h.folha(['onibus0','onibus1'])"
// EVAL='__br.custo()' devolve triângulos e chamadas por nível de cada um.
import * as THREE from 'three';
import { buildRoadCar, fleetColor, frota, pesado, type Car } from '../../src/3d/road/cars';

const faz = (k: string): Car => {
  const m = /^([a-z]+)(\d*)$/.exec(k)!;
  const id = +(m[2] || 1);
  const cor = fleetColor((id * 0.618034 + 0.13) % 1, !['hatch', 'wagon', 'van'].includes(m[1]));
  return ['hatch', 'wagon', 'van', 'truck'].includes(m[1]) ? buildRoadCar(m[1] as 'hatch', cor, id) : pesado(m[1] as 'onibus', cor, id);
};
const cena = new THREE.Scene();
cena.background = new THREE.Color(0xa9c3d6);
const sol = new THREE.DirectionalLight(0xfff0d0, 3);
sol.position.set(9, 14, 8);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
cena.add(new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 1.7), sol);
const chao = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshLambertMaterial({ color: 0x5d5d60 }));
chao.rotation.x = -Math.PI / 2;
chao.receiveShadow = true;
cena.add(chao);
/** céu simples em volta: o cromado e o vidro precisam do que refletir */
function ceu(r: THREE.WebGLRenderer): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 32);
  for (const [k, v] of [[0, '#5f93c9'], [0.45, '#dbe8f0'], [0.52, '#7d7a68'], [1, '#4b4b4d']] as const) g.addColorStop(k, v);
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 32);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.PMREMGenerator(r).fromEquirectangular(t).texture;
}
/** uma linha por veículo: frente, lado e traseira; dist = a quantos metros está a câmera (0 = enche o quadro) */
function folha(l: string[], dist = 0): string {
  document.querySelectorAll('canvas').forEach((q) => q.remove());
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(innerWidth, innerHeight);
  r.shadowMap.enabled = true;
  document.body.appendChild(r.domElement).style.cssText = 'position:fixed;inset:0';
  cena.environment = ceu(r);
  r.setScissorTest(true);
  const h = innerHeight / l.length;
  const w = innerWidth / 3;
  const k = new THREE.PerspectiveCamera(32, w / h, 0.1, 400);
  l.forEach((q, i) => {
    const c = faz(q);
    cena.add(c.root);
    const L = c.len;
    const alt = L > 7 ? 1.7 : L > 5 ? 1.1 : 0.7;
    const D = dist || L * 1.28 + 3.2;
    const V: [number, number, number, number][] = [[0.62, 0.78, 2.0, L * 0.12], [1, 0, 1.7, 0], [-0.62, -0.78, 2.4, -L * 0.12]];
    V.forEach(([x, z, y, az], j) => {
      const d = (j === 1 ? (L * 0.6) / Math.tan((k.fov * Math.PI) / 360) / k.aspect : D * 0.92) || D;
      k.position.set(x * (dist || d), y, z * (dist || d) + (j === 1 ? 0 : az));
      k.lookAt(0, alt, az);
      r.setViewport(j * w, innerHeight - (i + 1) * h, w, h);
      r.setScissor(j * w, innerHeight - (i + 1) * h, w, h);
      r.render(cena, k);
    });
    cena.remove(c.root);
  });
  return l.join(' ');
}
/** [triângulos, chamadas] em cada nível de distância */
function custo(l: string[]): unknown {
  return Object.fromEntries(l.map((q) => {
    const n = [[0, 0], [0, 0], [0, 0]];
    const vai = (o: THREE.Object3D, i: number) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) for (const j of i < 0 ? [0, 1, 2] : [i]) (n[j][0] += (m.geometry.index?.count ?? m.geometry.attributes.position?.count ?? 0) / 3), n[j][1]++;
      if ((o as THREE.LOD).isLOD) (o as THREE.LOD).levels.forEach((e, j) => vai(e.object, j));
      else o.children.forEach((e) => vai(e, i));
    };
    vai(faz(q).root, -1);
    return [q, n];
  }));
}
Object.assign(window, { __ms: 0, __br: { tRota: 0, folha, custo, frota } });
