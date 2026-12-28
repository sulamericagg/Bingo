/* ============================================================
 *  A TURMA NA ABERTURA 3D — os Bloops dos outros jogadores do grupo andam com o protagonista do filme.
 *
 *    const crew = crewFor(bloop);                 // depois de criar o PaperChar do herói (sozinho: não faz nada)
 *    // no quadro, DEPOIS de posicionar o herói:
 *    crew.update(dt, cam, { yaw, speed, happy });
 *    crew.dispose();                              // no onDispose
 *
 *  Cada um fica num lugar fixo ao lado/atrás do herói, com um pequeno atraso no passo e no pulo.
 * ============================================================ */
import * as THREE from 'three';
import { PaperChar, specOf } from '../paper';
import { introCrew } from './together';

export interface CrewPose {
  yaw: number;
  speed?: number;
  happy?: boolean;
  /** distância entre eles (× raio do herói); padrão 2,1 */
  gap?: number;
  /** some com a turma nesta cena (ex.: close dentro de casa) */
  hide?: boolean;
  /** y do chão (padrão 0): só o que o herói sobe acima dele vira pulo da turma */
  floor?: number;
}
export interface Crew {
  readonly size: number;
  update(dt: number, cam: THREE.Camera, p: CrewPose): void;
  dispose(): void;
}
/** lugares relativos ao herói: [ao lado (direita +), atrás] */
const SPOTS: [number, number][] = [
  [-1, 0.45],
  [1, 0.55],
  [-2, 0.95],
  [2, 1.05],
];

export function crewFor(hero: PaperChar, radius = 0.42): Crew {
  const list = introCrew()
    .slice(0, 3)
    .map((m, i) => ({ ch: new PaperChar(specOf(m.skin, m.avatar), { radius: radius * 0.94, cell: 96, shadow: true }), spot: SPOTS[i], hop: 0, i }));
  const side = new THREE.Vector3();
  const back = new THREE.Vector3();
  const pos = new THREE.Vector3();
  let first = true;
  return {
    size: list.length,
    update(dt, cam, p) {
      if (!list.length) return;
      const g = radius * (p.gap ?? 2.1);
      const floor = p.floor ?? 0;
      // na tela, "ao lado" é ao lado para a CÂMERA: ninguém esconde ninguém, seja qual for o ângulo
      side.setFromMatrixColumn(cam.matrixWorld, 0).setY(0);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      back.set(-side.z, 0, side.x);
      // para longe da câmera
      const cx = cam.matrixWorld.elements[12] - hero.root.position.x;
      const cz = cam.matrixWorld.elements[14] - hero.root.position.z;
      if (back.x * cx + back.z * cz > 0) back.negate();
      for (const c of list) {
        if (c.ch.root.parent !== hero.root.parent) hero.root.parent?.add(c.ch.root);
        const on = !p.hide && hero.root.visible;
        c.ch.root.visible = on;
        if (!on) continue;
        pos.copy(hero.root.position).addScaledVector(side, c.spot[0] * g).addScaledVector(back, c.spot[1] * g);
        const h = Math.max(0, hero.root.position.y - floor);
        c.hop += (h - c.hop) * Math.min(1, dt * (9 - c.i * 2));
        const k = first ? 1 : Math.min(1, dt * (14 - c.i * 3));
        c.ch.root.position.x += (pos.x - c.ch.root.position.x) * k;
        c.ch.root.position.z += (pos.z - c.ch.root.position.z) * k;
        // corte de cena: não atravessa o cenário correndo
        if (Math.hypot(pos.x - c.ch.root.position.x, pos.z - c.ch.root.position.z) > g * 4) c.ch.root.position.set(pos.x, 0, pos.z);
        c.ch.root.position.y = floor + c.hop;
        c.ch.update(dt, cam, { yaw: p.yaw, speed: p.speed ?? 0, act: -1, happy: p.happy ?? true });
      }
      first = false;
    },
    dispose() {
      for (const c of list) {
        c.ch.root.removeFromParent();
        c.ch.dispose();
      }
    },
  };
}
