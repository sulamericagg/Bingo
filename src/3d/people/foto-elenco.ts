/* estúdio das fotos de perfil (só em desenvolvimento): scripts/people/retratos.mjs usa window.F */
import * as THREE from 'three';
import { DRIVERS } from './cast';
import { Actor } from './motion';
import { makePerson } from './person';
import { shoot } from './portrait';
import { COLS, LADO } from './rostos';

const G = 2, grande = document.createElement('canvas');
grande.width = COLS * LADO * G;
grande.height = Math.ceil(DRIVERS.length / COLS) * LADO * G;
const cx = grande.getContext('2d')!;
async function foto(n: number, z: number): Promise<HTMLCanvasElement> {
  const w = Math.round(z / 0.62), m = await createImageBitmap(await shoot(DRIVERS[n].look, w, w));
  const c = document.createElement('canvas');
  c.width = c.height = z;
  const x = c.getContext('2d')!, g = x.createRadialGradient(z * 0.5, z * 0.42, z * 0.08, z * 0.5, z * 0.5, z * 0.78);
  // fundo escuro da tela de criar empresa, com um clarão atrás da cabeça
  g.addColorStop(0, '#3d4c5c');
  g.addColorStop(1, '#161d26');
  x.fillStyle = g;
  x.fillRect(0, 0, z, z);
  x.drawImage(m, (z - w) / 2, -w * 0.12);
  return c;
}
const F = {
  total: DRIVERS.length,
  um: async (n: number): Promise<string> => (await foto(n, 640)).toDataURL(),
  async poe(n: number): Promise<void> {
    cx.drawImage(await foto(n, LADO * G), (n % COLS) * LADO * G, Math.floor(n / COLS) * LADO * G);
  },
  folha: (): string => grande.toDataURL('image/jpeg', 0.9),
  /** o mesmo desenho no tamanho do jogo, na melhor qualidade que cabe em `max` bytes */
  atlas(max: number): string {
    const c = document.createElement('canvas');
    c.width = grande.width / G;
    c.height = grande.height / G;
    const x = c.getContext('2d')!;
    x.imageSmoothingQuality = 'high';
    x.drawImage(grande, 0, 0, c.width, c.height);
    let q = 0.92, s = '';
    do s = c.toDataURL('image/webp', (q -= 0.03)); while ((s.length * 3) / 4 > max && q > 0.3);
    return s;
  },
  async corpos(l: number[], w = 300, h = 760): Promise<string> {
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), s = new THREE.Scene();
    r.setSize(w * l.length, h);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    s.background = new THREE.Color(0x8d9aa5);
    const k = new THREE.DirectionalLight(0xfff0dc, 3), f = new THREE.DirectionalLight(0xbfd8ff, 1.2);
    k.position.set(-2, 4, 5);
    f.position.set(3, 2, -3);
    s.add(k, f, new THREE.HemisphereLight(0xe2ebf5, 0x7d6a58, 1.5));
    const gap = 0.86, tall = 2.1;
    for (const [i, n] of l.entries()) {
      const p = await makePerson(DRIVERS[n].look, { size: 1024 }), a = new Actor(p, n + 1);
      p.root.position.x = (i - (l.length - 1) / 2) * gap;
      for (let q = 0; q < 40; q++) a.update(1 / 60);
      p.flush();
      s.add(p.root);
    }
    const H = tall / 2, W = (H * w * l.length) / h, c = new THREE.OrthographicCamera(-W, W, H, -H, 0.1, 30);
    c.position.set(0, 0.98, 12);
    r.render(s, c);
    return r.domElement.toDataURL();
  },
};
(window as unknown as { F: typeof F }).F = F;
