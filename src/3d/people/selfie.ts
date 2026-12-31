/* SELFIE — a câmera é o celular na mão direita da própria pessoa: braço esticado saindo do quadro, lente aberta de perto,
 * quadro um pouco torto. A esquerda faz o gesto. */
import * as THREE from 'three';
import type { Actor } from './motion';
import { LID } from './motion';
import type { Person } from './person';
import { mix, type HandP, type Pose, type V3 } from './pose';

interface Selfie {
  /** celular em relação aos olhos, e quanto ele está torto */
  cam: V3;
  torto: number;
  /** cabeça: frente, giro e tombo */
  cab: V3;
  riso: number;
  pisca?: boolean;
  /** mão esquerda; `at` a partir do meio dos olhos */
  mao?: HandP;
}
const FECHADA = 0.95;
const paz = (at: V3, dir: V3): HandP => ({ at, dir, palm: [-0.12, -0.05, 1], elbow: [0.75, -1, -0.15], curl: [0.8, 0.02, 0.04, FECHADA, FECHADA], fan: 0.75, hold: 0 });
export const SELFIES: Selfie[] = [
  { cam: [-0.03, 0.03, 0.56], torto: 0, cab: [0, 0, 0], riso: 0 },
  { cam: [-0.03, 0.04, 0.56], torto: 0.02, cab: [0, 0, 0.03], riso: 1 },
  { cam: [-0.08, 0.08, 0.6], torto: 0.22, cab: [-0.03, 0.05, 0.04], riso: 1, mao: paz([0.2, -0.17, 0.06], [-0.42, 1, 0.1]) },
  { cam: [-0.06, 0.04, 0.6], torto: 0.03, cab: [0, 0.04, 0.05], riso: 1, mao: { at: [0.18, -0.23, 0.1], dir: [-0.72, 0.72, 0.2], palm: [-0.2, 0, -1], elbow: [0.9, -0.7, -0.2], curl: [0, FECHADA, FECHADA, FECHADA, FECHADA], fan: 0, hold: 0, dedao: [0, 0, 0, 0] } },
  { cam: [-0.06, 0.05, 0.56], torto: 0.05, cab: [0.02, 0.03, 0.17], riso: 0.95, pisca: true },
  { cam: [-0.08, 0.05, 0.6], torto: 0.07, cab: [-0.02, 0.08, 0.13], riso: 1, pisca: true, mao: paz([0.215, -0.17, 0.06], [-0.55, 0.95, 0.1]) },
  { cam: [-0.08, 0.07, 0.6], torto: 0.1, cab: [-0.03, 0.1, 0.1], riso: 0.6, mao: { at: [0.17, -0.12, 0.02], dir: [-0.75, 0.5, 0.35], palm: [-0.3, -0.35, -0.9], elbow: [1, -0.25, 0.3], curl: [0.6, FECHADA, FECHADA, FECHADA, FECHADA], fan: 0, hold: 0 } },
];
/** põe a pessoa e a câmera na pose; devolve o que falta fazer no rosto depois do último quadro */
export function posa(i: number, p: Person, a: Actor, c: THREE.PerspectiveCamera): () => void {
  const s = SELFIES[i] ?? SELFIES[0];
  a.play('parado', {}, true);
  p.root.updateMatrixWorld(true);
  const e = a.rig.point('eyeL').add(a.rig.point('eyeR')).multiplyScalar(0.5);
  const soma = (v: V3): V3 => [e.x + v[0], e.y + v[1], e.z + v[2]];
  a.smile = s.riso;
  a.over = (q: Pose): Pose => {
    const [x, y, z] = soma(s.cam);
    // a mão fica logo abaixo e atrás da lente: o antebraço corta o canto do quadro, como em toda selfie
    const R: HandP = { ...q.R, at: [x - 0.23, y - 0.27, z - 0.06], dir: [0.45, 0.85, 0.2], palm: [0.5, 0.1, -0.8], elbow: [-0.8, -1, 0], curl: [0.3, 0.4, 0.45, 0.5, 0.55], bar: undefined, hold: 0 };
    return {
      ...q,
      R: mix<HandP>({ ...q.R, bar: undefined }, R, 1),
      L: s.mao ? { ...s.mao, at: soma(s.mao.at) } : q.L,
      shR: [0.03, 0.05],
      shL: s.mao ? [0.04, 0.03] : q.shL,
      neck: [q.neck[0] + s.cab[0] * 0.4, q.neck[1] + s.cab[1] * 0.4, q.neck[2] + s.cab[2] * 0.4],
      head: [q.head[0] + s.cab[0] * 0.6, q.head[1] + s.cab[1] * 0.6, q.head[2] + s.cab[2] * 0.6],
    };
  };
  c.fov = 41;
  c.aspect = 1;
  c.position.set(...soma(s.cam));
  a.look = c.position.clone();
  c.up.set(Math.sin(s.torto), Math.cos(s.torto), 0);
  c.lookAt(e.x + (s.mao ? 0.05 : 0), e.y - 0.04, e.z);
  c.up.set(0, 1, 0);
  c.updateProjectionMatrix();
  return () => {
    // olho bem aberto para a lente; o sorriso mostra os dentes
    p.face.blinkL = p.face.blinkR = LID * 0.4;
    p.face.browUp = 0.15 + s.riso * 0.25;
    p.face.open = s.riso * 0.2;
    if (!s.pisca) return;
    p.face.blinkR = 1;
    p.face.squint = 0.6;
  };
}
