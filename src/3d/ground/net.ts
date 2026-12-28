/* ============================================================
 *  CHÃO VIVO — rede. Quem manda (anfitrião) compara cada bloco com o que já mandou e envia só as
 *  células que mudaram o bastante para ver ou sentir. 10 bytes por célula; teto de bytes por envio.
 * ============================================================ */
import { Block, BN, type GroundField } from './field';

const NN = BN * BN;
const REC = 10;
const c8 = (v: number, k: number) => Math.max(0, Math.min(255, Math.round(v * k)));
const mix = (s: number, g: number) => (Math.round(s * 15) << 4) | Math.round(g * 15);

interface Sent {
  ver: number;
  h: Int16Array;
  w: Uint8Array;
}

export class GroundNet {
  private sent = new Map<Block, Sent>();
  private cur = 0;
  constructor(private g: GroundField) {}

  /** próximo pacote (null = nada mudou). `full` = estado inteiro para quem acabou de entrar */
  pack(maxBytes = 1400, full = false): Uint8Array | null {
    const L = this.g.live;
    const out: number[] = [];
    if (full) this.sent.clear();
    for (let n = 0; n < L.length && out.length < maxBytes; n++) {
      const b = L[(this.cur + n) % L.length];
      let s = this.sent.get(b);
      if (s && s.ver === b.ver) continue;
      if (!s) {
        // primeira vez: parte do que a base diz (o outro lado cria o bloco igual)
        const f = new Block(b.bx, b.bz);
        const t = this.blank(f);
        s = { ver: -1, h: t.h, w: t.w };
        this.sent.set(b, s);
      }
      const head = out.length;
      out.push(b.bx, b.bz & 255, b.bz >> 8, 0, 0);
      let cnt = 0;
      let done = true;
      for (let c = 0; c < NN; c++) {
        const h = Math.round(b.h[c] * 100);
        const w = c8(b.wet[c], 60);
        if (Math.abs(h - s.h[c]) < 2 && Math.abs(w - s.w[c]) < 3) continue;
        if (out.length > maxBytes) {
          done = false;
          break;
        }
        s.h[c] = h;
        s.w[c] = w;
        out.push(c & 255, c >> 8, h & 255, (h >> 8) & 255, c8(b.h[c] - b.b[c], 100), c8(b.wet[c], 255), c8(b.firm[c], 255), mix(b.sand[c], b.grav[c]), c8(b.top[c], 200), (b.log[c] ? 128 : 0) | (c8(b.q[c], 200) >> 1));
        cnt++;
      }
      if (done) s.ver = b.ver;
      if (!cnt) out.length = head;
      else {
        out[head + 3] = cnt & 255;
        out[head + 4] = cnt >> 8;
      }
      if (!done) {
        this.cur = (this.cur + n) % L.length;
        break;
      }
    }
    return out.length ? Uint8Array.from(out) : null;
  }
  private blank(b: Block): { h: Int16Array; w: Uint8Array } {
    const h = new Int16Array(NN);
    const w = new Uint8Array(NN);
    const s = { wet: 0, firm: 0, soft: 0, sand: 0, grav: 0, veg: 0 };
    for (let c = 0; c < NN; c++) {
      const x = (b.bx * BN + (c & 31)) * 0.25;
      const z = (b.bz * BN + (c >> 5)) * 0.25;
      h[c] = Math.round(this.g.base.height(x, z) * 100);
      this.g.base.soil(x, z, s);
      w[c] = c8(s.wet, 60);
    }
    return { h, w };
  }
  /** aplica um pacote recebido */
  apply(u: Uint8Array): void {
    let p = 0;
    while (p + 5 <= u.length) {
      const b = this.g.block(u[p], u[p + 1] | (u[p + 2] << 8));
      const n = u[p + 3] | (u[p + 4] << 8);
      p += 5;
      if (p + n * REC > u.length) return;
      if (b) {
        for (let k = 0; k < n; k++) {
          const q = p + k * REC;
          const c = (u[q] | (u[q + 1] << 8)) & (NN - 1);
          const h = ((u[q + 2] | (u[q + 3] << 8)) << 16) >> 16;
          b.h[c] = h / 100;
          b.b[c] = b.h[c] - u[q + 4] / 100;
          b.wet[c] = u[q + 5] / 255;
          b.firm[c] = u[q + 6] / 255;
          b.sand[c] = b.tSand[c] = (u[q + 7] >> 4) / 15;
          b.grav[c] = b.tGrav[c] = (u[q + 7] & 15) / 15;
          b.top[c] = u[q + 8] / 200;
          b.log[c] = u[q + 9] & 128 ? 230 : 0;
          b.q[c] = (u[q + 9] & 127) / 100;
          b.veg[c] = Math.min(b.veg[c], 40);
        }
        b.keep = true;
        b.ver++;
      }
      p += n * REC;
    }
  }
}
