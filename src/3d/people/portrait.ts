/* ============================================================
 *  GENTE — RETRATO: rosto e ombros com fundo transparente. O elenco fixo já vem fotografado (rostos.ts); quem nasce de um número sorteado é fotografado na hora, uma vez só, e fica guardado.
 * ============================================================ */
import * as THREE from 'three';
import { driverById } from './cast';
import type { Look } from './look';
import { Actor, LID } from './motion';
import { makePerson } from './person';
import { posa } from './selfie';

/** muda quando o desenho das pessoas muda: os guardados antigos deixam de valer */
const STORE = 'gente-retratos-2';
const live = new Map<string, Promise<string>>();
export const SIZE = [384, 480] as const;

/** endereço da imagem; `look` só para quem não é do elenco fixo */
export function portrait(id: string, look?: Look, selfie = -1): Promise<string> {
  let p = live.get(id);
  if (!p) {
    const l = look ?? driverById(id)?.look;
    p = l ? kept(id, l, selfie) : Promise.reject(new Error('sem retrato: ' + id));
    p.catch(() => live.delete(id));
    live.set(id, p);
  }
  return p;
}
async function kept(id: string, l: Look, selfie: number): Promise<string> {
  const key = `/retrato/${encodeURIComponent(id)}`;
  // sem armazenamento (página sem https, modo privado) só não guarda entre uma abertura e outra
  const box = await globalThis.caches?.open(STORE).catch(() => null);
  const old = await box?.match(key).catch(() => undefined);
  if (old) return URL.createObjectURL(await old.blob());
  const b = await queue(() => (selfie < 0 ? shoot(l) : shoot(l, 512, 512, selfie)));
  await box?.put(key, new Response(b, { headers: { 'Content-Type': b.type } })).catch(() => 0);
  return URL.createObjectURL(b);
}
let last: Promise<unknown> = Promise.resolve();
/** uma foto por vez */
const queue = <T>(f: () => Promise<T>): Promise<T> => {
  const p = last.then(f, f);
  last = p.catch(() => 0);
  return p;
};

let studio: { r: THREE.WebGLRenderer; s: THREE.Scene; c: THREE.PerspectiveCamera } | null = null;
let off = 0;
function open(): NonNullable<typeof studio> {
  if (studio) return studio;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setClearColor(0, 0);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const s = new THREE.Scene();
  // luz de estúdio: principal quente de lado, enchimento fraco e contorno frio por trás
  const key = new THREE.DirectionalLight(0xffeedd, 2.6), back = new THREE.DirectionalLight(0xbfd6ff, 3), fill = new THREE.DirectionalLight(0xdfe8ff, 0.5);
  key.position.set(-1.5, 2.4, 2.4);
  back.position.set(1.8, 2.3, -2);
  fill.position.set(2, 1.2, 2.2);
  s.add(new THREE.HemisphereLight(0xe2ebf5, 0x7d6a58, 1.35), key, back, fill);
  return (studio = { r, s, c: new THREE.PerspectiveCamera(20, 1, 0.1, 10) });
}
/** fotografa; o segundo contexto gráfico fecha sozinho depois de um tempo parado */
export async function shoot(l: Look, w: number = SIZE[0], h: number = SIZE[1], selfie = -1): Promise<Blob> {
  const p = await makePerson(l, { size: 1024 });
  const { r, s, c } = open();
  clearTimeout(off);
  s.add(p.root);
  const a = new Actor(p);
  if (selfie >= 0) {
    const rosto = posa(selfie, p, a, c);
    for (let i = 0; i < 70; i++) a.update(1 / 60);
    rosto();
  } else {
    a.play('parado', {}, true);
    p.root.updateMatrixWorld(true);
    const e = a.rig.point('eyeL').add(a.rig.point('eyeR')).multiplyScalar(0.5);
    c.position.set(e.x + 0.42, e.y - 0.02, e.z + 1.62);
    a.look = c.position.clone();
    for (let i = 0; i < 50; i++) a.update(1 / 60);
    p.face.blinkL = p.face.blinkR = LID;
    c.fov = 20;
    c.aspect = w / h;
    c.lookAt(e.x, e.y - 0.06, e.z - 0.06);
    c.updateProjectionMatrix();
  }
  p.flush();
  r.setSize(w, h, false);
  r.render(s, c);
  const b = await new Promise<Blob | null>((ok) => r.domElement.toBlob(ok, 'image/webp', 0.86));
  p.dispose();
  off = window.setTimeout(() => { studio?.r.dispose(); studio?.r.forceContextLoss(); studio = null; }, 4000);
  if (!b) throw new Error('retrato não saiu');
  return b;
}
