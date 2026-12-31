/* ============================================================
 *  HOMEM DA PLACA E POLICIAL — gente que manda no trânsito com o corpo: levanta a mão espalmada, chama com o braço
 *  (movimento tirado do vídeo do dono: braço aberto, dobra no cotovelo e varre até o peito) e GIRA a placa no cabo.
 *  As mãos têm ponto certo (mão no cabo, mão no ar) e o braço chega nelas por dois ossos: nada estica nem atravessa.
 *  Fala com uma voz só. Pé no chão em y 0, de frente para +z.
 * ============================================================ */
import * as THREE from 'three';
import { solidMat } from '../../3d/model/mats';
import { geom } from '../../3d/model/mb';
import { toca } from '../../games/ouro/som/gravado';
import { bastao } from './placas';
import { type Gente, PELES, pessoa } from './gente';
import { Vivo } from './molde';

const BR = 0.29;
const AN = 0.3;
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const PARA_BAIXO = new THREE.Vector3(0, -1, 0);
const macio = (k: number): number => (k = Math.max(0, Math.min(1, k))) * k * (3 - 2 * k);

class Braco {
  readonly g = new THREE.Group();
  readonly mao = new THREE.Vector3();
  private cima: THREE.Mesh;
  private baixo: THREE.Mesh;
  private ombro: THREE.Vector3;
  constructor(private lado: 1 | -1, q: Gente) {
    this.ombro = new THREE.Vector3(lado * 0.19, 1.4, 0);
    const pele = q.pele ?? PELES[1];
    this.cima = new THREE.Mesh(geom((b) => b.use([0.94, 0, 0, 0], q.camisa).tube([[0, 0.02, 0], [0, -BR, 0]], 0.052, 8, 2).ball(0.056, 0, 0, 0, 8).ball(0.045, 0, -BR, 0, 7)), solidMat());
    this.baixo = new THREE.Mesh(
      geom((b) => {
        b.use([0.62, 0, 0, 0], pele).tube([[0, 0, 0], [0, -AN * 0.5, 0], [0, -AN + 0.03, 0]], 0.036, 8, 2);
        // palma e quatro dedos juntos, polegar para fora: lê como mão de longe
        b.box(0.085, 0.1, 0.03, 0, -AN - 0.02, 0, 0.012).box(0.078, 0.085, 0.022, 0, -AN - 0.105, 0.004, 0.01).box(0.026, 0.075, 0.024, -lado * 0.055, -AN - 0.02, 0.01, 0.01);
      }),
      solidMat(),
    );
    for (const m of [this.cima, this.baixo]) (m.userData.own = true), (m.castShadow = true);
    this.g.add(this.cima, this.baixo);
    this.mao.set(lado * 0.27, 0.84, 0.05);
  }
  /** leva a mão ao ponto; `aberto` 0 = cotovelo para baixo, 1 = para o lado */
  poe(p: THREE.Vector3, aberto: number): void {
    this.mao.copy(p);
    const o = this.ombro;
    _a.copy(p).sub(o);
    const d = Math.min(BR + AN - 0.004, Math.max(0.12, _a.length()));
    _a.normalize();
    const x = (BR * BR - AN * AN + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, BR * BR - x * x));
    _b.set(this.lado * (0.25 + aberto), -1 + aberto * 0.75, -0.35);
    _b.addScaledVector(_a, -_b.dot(_a)).normalize();
    _c.copy(o).addScaledVector(_a, x).addScaledVector(_b, h);
    this.cima.position.copy(o);
    this.cima.quaternion.setFromUnitVectors(PARA_BAIXO, _b.copy(_c).sub(o).normalize());
    this.baixo.position.copy(_c);
    this.baixo.quaternion.setFromUnitVectors(PARA_BAIXO, _b.copy(o).addScaledVector(_a, d).sub(_c).normalize());
  }
}
export type Manda = 'para' | 'vai' | 'nada';
export class Bandeira {
  readonly g = new THREE.Group();
  private e: Braco;
  private d: Braco;
  private corpo: THREE.Mesh;
  private vivo: Vivo | null = null;
  private pau: THREE.Group | null = null;
  private giro = 0;
  private manda: Manda = 'nada';
  private t = 0;
  private fala = 1.5;
  /** 0 = braço solto … 1 = no gesto */
  private k = 0;
  private fase: number;
  constructor(q: Gente, placa: boolean, private vozes: { vai: string; para: string } = { vai: 'voz-vai', para: 'voz-para' }) {
    this.corpo = new THREE.Mesh(geom((b) => pessoa(b, { ...q, semBraco: true, alt: 1 })), solidMat());
    this.corpo.userData.own = true;
    this.corpo.castShadow = true;
    this.e = new Braco(1, q);
    this.d = new Braco(-1, q);
    this.g.add(this.corpo, this.e.g, this.d.g);
    if (Vivo.tem()) {
      // gente de verdade, com esqueleto: o corpo e os braços antigos nem entram
      this.g.remove(this.corpo, this.e.g, this.d.g);
      for (const m of [this.corpo, ...(this.e.g.children as THREE.Mesh[]), ...(this.d.g.children as THREE.Mesh[])]) m.geometry.dispose();
      this.vivo = new Vivo({ ...q, alt: 1 }, solidMat(), [placa, false]);
      this.vivo.malha.userData.own = true;
      this.vivo.malha.castShadow = true;
      this.g.add(this.vivo.malha);
    }
    this.fase = Math.random() * 6;
    if (placa) {
      // placa de duas caras no mesmo cabo: PARE na frente, SIGA nas costas
      this.pau = new THREE.Group();
      const [p, s] = [bastao(true), bastao(false)];
      s.children[1].removeFromParent();
      s.rotation.y = Math.PI;
      this.pau.add(p, s);
      this.pau.position.set(0.36, 0, 0.3);
      this.g.add(this.pau);
    }
  }
  /** `m` metros até quem dirige (para a fala e o braço), negativo = já passou */
  passo(dt: number, manda: Manda, m: number): void {
    this.t += dt;
    const perto = m > -14 && m < 150;
    if (manda !== this.manda) {
      this.manda = manda;
      this.t = 0;
      this.fala = Math.min(this.fala, 0.35);
    }
    // ----- placa: levanta um palmo, meia-volta no cabo, assenta
    if (this.pau) {
      const alvo = manda === 'vai' ? Math.PI : 0;
      const antes = this.giro;
      this.giro += Math.max(-dt * 4.4, Math.min(dt * 4.4, alvo - this.giro));
      const r = macio(this.giro / Math.PI);
      this.pau.rotation.y = r * Math.PI;
      this.pau.position.y = Math.sin(r * Math.PI) * 0.13;
      this.pau.rotation.x = 0.03 + (antes !== this.giro ? 0.05 * Math.sin(r * Math.PI) : 0);
      this.e.poe(_v.set(0.36, 1.12 + this.pau.position.y, 0.3), 0.25);
    }
    // ----- braço livre
    const chama = manda === 'vai' && perto;
    const segura = manda === 'para' && perto && (this.t < 5 || (this.t % 9 < 3.4 && m < 70));
    this.k += ((chama || segura ? 1 : 0) - this.k) * Math.min(1, dt * 7);
    const solto = _s.set(-0.27, 0.85, 0.05 + Math.sin(this.t * 0.9 + this.fase) * 0.012);
    if (chama) {
      // aberto → varre até o peito rápido → volta por baixo devagar
      const c = (this.t % 1.15) / 1.15;
      const w = c < 0.42 ? macio(c / 0.42) : 1 - macio((c - 0.42) / 0.5);
      const alto = c < 0.42 ? 0.1 : -0.1;
      _v.set(-0.74 + 0.8 * w, 1.42 + alto * Math.sin(w * Math.PI) - 0.04 * w, 0.2 + 0.13 * w + 0.24 * Math.sin(w * Math.PI));
      this.corpo.rotation.y = this.d.g.rotation.y = (w - 0.5) * -0.1;
      this.gesto.lerp(_v, Math.min(1, dt * 16));
      this.aberto += (0.75 - this.aberto) * Math.min(1, dt * 8);
    } else {
      // mão espalmada no alto, com o tremidinho de quem segura
      _v.set(-0.33, 1.8 + Math.sin(this.t * 5) * 0.012, 0.36);
      this.gesto.lerp(_v, Math.min(1, dt * 10));
      this.aberto += (0.45 - this.aberto) * Math.min(1, dt * 8);
    }
    this.d.poe(_v.copy(solto).lerp(this.gesto, macio(this.k)), this.aberto * this.k + 0.1);
    // sem placa (policial): o outro braço aponta o caminho
    if (!this.pau) {
      this.kp += ((chama ? 1 : 0) - this.kp) * Math.min(1, dt * 5);
      this.e.poe(_v.set(0.27, 0.85, 0.05).lerp(_s.set(0.76, 1.44, 0.12), macio(this.kp)), 0.3);
    }
    if (this.vivo) {
      this.vivo.malha.rotation.y = this.corpo.rotation.y;
      const [a, b] = [this.e.mao, this.d.mao];
      this.vivo.poe({ maoE: [a.x, a.y, a.z], maoD: [b.x, b.y, b.z] }, [this.pau ? 0.25 : 0.3, this.aberto * this.k + 0.1]);
    }
    // ----- fala: só com alguém por perto, sem repetir de seguida
    if ((this.fala -= dt) > 0 || manda === 'nada' || m < -6 || m > 48) return;
    this.fala = 5.5 + Math.random() * 5;
    toca(manda === 'vai' ? this.vozes.vai : this.vozes.para, Math.min(0.95, 1.15 - Math.abs(m) / 52), 1);
  }
  private gesto = new THREE.Vector3(-0.4, 1.3, 0.3);
  private aberto = 0.4;
  private kp = 0;
}
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
