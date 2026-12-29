/* GENTE — A PESSOA GRANDE em 3D na tela de escolha: da coxa para cima, luz de estúdio, gira com o dedo. Um desenho só,
 * com contexto próprio, que fecha junto com a tela. Enquanto a pessoa carrega, fica a foto de perfil dela. */
import * as THREE from 'three';
import { DRIVERS } from './cast';
import { Actor } from './motion';
import { makePerson, type Person } from './person';

export interface Palco {
  mostra(n: number): void;
  fecha(): void;
}
export function abrePalco(el: HTMLElement, leve: boolean, pronto: (n: number) => void): Palco {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, leve ? 1.5 : 2.25));
  r.setClearColor(0, 0);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(20, 1, 0.1, 20);
  const key = new THREE.DirectionalLight(0xffeedd, 2.7), back = new THREE.DirectionalLight(0xbfd6ff, 2.8), fill = new THREE.DirectionalLight(0xdfe8ff, 0.5);
  key.position.set(-1.5, 2.6, 2.6);
  back.position.set(1.8, 2.3, -2);
  fill.position.set(2, 1.2, 2.2);
  s.add(new THREE.HemisphereLight(0xe2ebf5, 0x7d6a58, 1.35), key, back, fill);
  el.appendChild(r.domElement);
  let p: Person | null = null, a: Actor | null = null, quer = -1, vez = 0, fim = false, raf = 0, antes = 0, giro = 0.25, dedo = -1, x0 = 0, w = 0, h = 0;
  const baixa = (e: PointerEvent): void => { dedo = e.pointerId; x0 = e.clientX; r.domElement.setPointerCapture?.(dedo); };
  const move = (e: PointerEvent): void => { if (e.pointerId === dedo) (giro += (e.clientX - x0) * 0.011), (x0 = e.clientX); };
  const solta = (e: PointerEvent): void => { if (e.pointerId === dedo) dedo = -1; };
  r.domElement.addEventListener('pointerdown', baixa);
  r.domElement.addEventListener('pointermove', move);
  r.domElement.addEventListener('pointerup', solta);
  r.domElement.addEventListener('pointercancel', solta);
  const quadro = (t: number): void => {
    raf = requestAnimationFrame(quadro);
    const dt = Math.min(0.05, (t - antes) / 1000);
    antes = t;
    if (!p || !a || !el.clientWidth || document.hidden) return;
    if (w !== el.clientWidth || h !== el.clientHeight) {
      w = el.clientWidth;
      h = el.clientHeight;
      r.setSize(w, h);
    }
    // cabe a pessoa mais larga: de um pouco acima da cabeça até a coxa
    const alto = Math.max(1.2, (0.92 * h) / w), y = p.shape.height + 0.09 - alto / 2, d = alto / 2 / Math.tan((c.fov * Math.PI) / 360);
    c.aspect = w / h;
    c.position.set(0, y + 0.06, d);
    c.lookAt(0, y, 0);
    c.updateProjectionMatrix();
    if (dedo < 0) giro += (0.25 * Math.sin(t / 2600) - giro) * Math.min(1, dt * 1.2);
    p.root.rotation.y = giro;
    a.look = c.position;
    a.update(dt);
    r.render(s, c);
  };
  raf = requestAnimationFrame(quadro);
  const troca = async (): Promise<void> => {
    if (vez) return;
    // uma por vez: quem passa o dedo depressa só espera a última
    while (!fim && quer !== vez - 1) {
      const n = quer;
      vez = n + 1;
      const q = await makePerson(DRIVERS[n].look, { size: leve ? 512 : 1024 }).catch(() => null);
      if (!q || fim) { q?.dispose(); continue; }
      if (quer !== n) { q.dispose(); continue; }
      p?.dispose();
      p = q;
      a = new Actor(q, n + 1);
      a.update(0.3);
      s.add(q.root);
      pronto(n);
    }
    vez = 0;
  };
  return {
    mostra(n) {
      if (n === quer) return;
      quer = n;
      void troca();
    },
    fecha() {
      fim = true;
      cancelAnimationFrame(raf);
      p?.dispose();
      r.dispose();
      r.forceContextLoss();
      r.domElement.remove();
    },
  };
}
