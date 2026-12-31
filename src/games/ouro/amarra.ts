/* ============================================================
 *  OURO TRUCK — AMARRAÇÃO: a cinta sai firme do pátio, a carga assenta nos primeiros quilômetros e ela vai afrouxando com a
 *  estrada, o buraco, a curva e a freada. Verde, amarelo, vermelho. No vermelho a carga dança e cai mercadoria.
 *  Quem dirige para o caminhão, desce e reaperta (reaperta.ts).
 * ============================================================ */
import type * as THREE from 'three';
import { type Tiras, tirasDe } from '../../3d/vehicle/cargo/frouxa';

export const AMARELO = 0.4;
export const VERMELHO = 0.75;
export class Amarra {
  /** 0 firme … 1 bamba */
  folga = 0;
  tiras: Tiras | null = null;
  /** caiu mercadoria agora */
  onCai: (() => void) | null = null;
  private carga: THREE.Object3D | null = null;
  /** metros de estrada lisa até o amarelo */
  private vai = 6000;
  private rodou = 0;
  private yAnt = 0;
  private vAnt = 0;
  private a = 0;
  private va = 0;
  private espera = 0;
  private perdeu = 0;

  /** viagem nova. `dentro` = no baú, a carga vai travada nas ripas e não afrouxa */
  nova(carga: THREE.Object3D | null, dentro: boolean, km: number): void {
    this.carga = carga;
    this.tiras = dentro ? null : tirasDe(carga);
    this.vai = Math.max(2600, Math.min(9000, km * 380));
    this.folga = this.rodou = this.a = this.va = this.espera = this.perdeu = 0;
    this.tiras?.poe(0);
    this.tiras?.pedaco();
  }
  get tem(): boolean {
    return !!this.tiras;
  }
  get cor(): 'verde' | 'amarelo' | 'vermelho' {
    return this.folga >= VERMELHO ? 'vermelho' : this.folga >= AMARELO ? 'amarelo' : 'verde';
  }
  firma(): void {
    this.folga = 0;
    // a carga já assentou: daqui em diante afrouxa mais devagar
    this.rodou = Math.max(this.rodou, 3000);
    this.tiras?.poe(0);
    this.tiras?.pedaco();
  }
  /** `y` = altura da carreta sobre as molas (m); `ay`, `ax` = curva e freada (m/s²) */
  passo(dt: number, v: number, ay: number, ax: number, y: number): void {
    const { tiras, carga } = this;
    if (!tiras || !carga || dt <= 0) return;
    const sp = Math.abs(v);
    // tranco: aceleração para cima e para baixo, em g
    const vy = (y - this.yAnt) / dt;
    const tranco = Math.min(3, Math.abs(vy - this.vAnt) / dt / 9.8);
    this.yAnt = y;
    this.vAnt = vy;
    if (sp > 1) {
      this.rodou += sp * dt;
      this.folga += ((sp * dt) / this.vai) * AMARELO * (this.rodou < 2000 ? 1.6 : 1);
      this.folga += dt * (0.03 * Math.max(0, tranco - 0.6) + 0.012 * Math.max(0, Math.abs(ay) - 2) + 0.01 * Math.max(0, -ax - 4));
      this.folga = Math.min(1, this.folga);
    }
    tiras.poe(this.folga);
    tiras.anda(dt, Math.min(1, sp / 18));
    // bamba, a carga tomba para fora da curva e volta
    const k = Math.max(0, (this.folga - AMARELO) / (1 - AMARELO));
    const alvo = k * (Math.max(-3.5, Math.min(3.5, ay)) * 0.006 + (sp > 3 ? Math.sin(this.rodou * 0.21) * 0.0035 : 0));
    const h = Math.min(dt, 0.05);
    this.va += ((alvo - this.a) * 46 - this.va * 4.2) * h;
    this.a += this.va * h;
    carga.rotation.z = this.a;
    this.espera -= dt;
    if (this.folga >= VERMELHO && this.espera <= 0 && sp > 4 && this.perdeu < 5 && (Math.abs(ay) > 1.9 || tranco > 1.2 || ax < -4.5)) {
      this.espera = 14;
      this.perdeu++;
      this.onCai?.();
    }
  }
}
