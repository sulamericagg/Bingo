/* ============================================================
 *  GFX — modelo de atmosfera (CPU): dispersão de Rayleigh + Mie + ozônio
 *  numa atmosfera esférica, integrada numa TABELA pequena (LUT 32×32,
 *  azimute relativo ao sol × elevação). O shader do céu só lê a tabela
 *  (1 amostra): o custo por pixel é o mesmo no nível Mínimo e no Alto.
 *  A mesma tabela responde na CPU: cor da névoa, luz do sol, luz ambiente.
 *  Custo: ~1000 texels × 8 passos × 3 de sombra ≈ 0,3–1 ms, só quando o sol
 *  ou o clima mudam de verdade (não é por quadro).
 * ============================================================ */
import * as THREE from 'three';

export const LUT_W = 32;
export const LUT_H = 32;

const RE = 6360e3;
const RA = 6420e3;
const HR = 8000;
const HM = 1200;
const BR = [5.802e-6, 13.558e-6, 33.1e-6];
const BM_S = 3.996e-6;
const BM_E = 4.44e-6;
const BO = [0.65e-6, 1.881e-6, 0.085e-6];
/** irradiância do sol (unidades de cena): calibrada para o céu do meio-dia sair ~0,2–0,9 linear */
const E_SUN = 22;
const STEPS = 8;
const SUN_STEPS = 3;

export interface AtmoParams {
  /** direção do sol (unitária, y para cima) */
  sun: THREE.Vector3;
  /** multiplicador de aerossol (1 = limpo, 3 = abafado, 8+ = cerração/tempestade) */
  haze: number;
  /** multiplicador de Rayleigh (1 = Terra) */
  rayleigh: number;
  /** 0..1,7: quanto as nuvens tapam o sol (acima de 1 = tempestade, só escurece) (escurece a luz direta e acinzenta o céu) */
  overcast: number;
  /** cor do chão (rebate na luz ambiente) */
  ground: THREE.Color;
  /** altitude da câmera em metros (0–8000) */
  altitude: number;
}

function raySphere(py: number, dy: number, r: number): number {
  // origem (0, py, 0), direção com componente vertical dy (|d| = 1): distância até a esfera de raio r (ou -1)
  const b = py * dy;
  const c = py * py - r * r;
  const disc = b * b - c;
  if (disc < 0) return -1;
  return -b + Math.sqrt(disc);
}

/** abaixo desta altura (seno) o sol da tabela fica parado e o céu só apaga (crepúsculo) */
const SUN_FLOOR = 0.012;
const _o = [0, 0, 0];
/** profundidade óptica (R, M, O) de um ponto (raio r, cosseno zenital mu) até o topo da atmosfera */
function sunDepth(r: number, mu: number, out: number[]): boolean {
  // sombra da Terra
  const b = r * mu;
  const c = r * r - RE * RE;
  if (mu < 0 && b * b - c > 0) return false;
  const tMax = -b + Math.sqrt(Math.max(0, b * b - (r * r - RA * RA)));
  let oR = 0;
  let oM = 0;
  let oO = 0;
  let t0 = 0;
  for (let i = 0; i < SUN_STEPS; i++) {
    const k1 = (i + 1) / SUN_STEPS;
    const t1 = tMax * k1 * k1;
    const t = (t0 + t1) * 0.5;
    const dt = t1 - t0;
    const h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * t * mu) - RE);
    oR += Math.exp(-h / HR) * dt;
    oM += Math.exp(-h / HM) * dt;
    oO += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt;
    t0 = t1;
  }
  out[0] = oR;
  out[1] = oM;
  out[2] = oO;
  return true;
}

export class Atmosphere {
  /** radiância do céu, linear, HDR: [u = sen(azimute/2), v = √(sen elevação)] */
  readonly data = new Float32Array(LUT_W * LUT_H * 3);
  readonly texture: THREE.DataTexture;
  private half = new Uint16Array(LUT_W * LUT_H * 4);
  /** transmitância do sol até o chão (cor da luz direta, sem intensidade) */
  readonly sunTrans = new THREE.Color(1, 1, 1);
  /** irradiância difusa do céu (média ponderada pelo cosseno) */
  readonly skyIrr = new THREE.Color();
  /** cor média do horizonte e do zênite (névoa, reflexos baratos, código legado) */
  readonly horizon = new THREE.Color();
  readonly zenith = new THREE.Color();
  private last = { sx: 9, sy: 9, haze: -1, ray: -1, over: -1, alt: -1 };
  /** quantas vezes a tabela foi refeita (telemetria/QA) */
  rebuilds = 0;
  /** saturação do céu (1 = físico; padrão mais vivo, de desenho) */
  vivid = 1.4;
  /** quanto o horizonte muito claro é comprimido (0 = físico) */
  compress = 0.6;
  /** de dia: quanto o horizonte azula e o zênite escurece (0 = físico) */
  deepen = 1;
  /** força do tom azul-violeta no alto do céu com o sol baixo (0 = físico) */
  twilight = 1;

  constructor() {
    const t = new THREE.DataTexture(this.half, LUT_W, LUT_H, THREE.RGBAFormat, THREE.HalfFloatType);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
    t.colorSpace = THREE.NoColorSpace;
    this.texture = t;
  }

  /** Refaz a tabela se algo mudou além do limiar. Devolve true se refez. */
  update(p: AtmoParams, force = false): boolean {
    const L = this.last;
    // crepúsculo: sem espalhamento múltiplo de verdade o céu apagaria de uma vez quando o sol
    // some. Abaixo de ~0,7° a tabela é a do sol rasante, apagando aos poucos e azulando.
    const syTrue = p.sun.y;
    const sy = Math.max(syTrue, SUN_FLOOR);
    const below = Math.min(0, syTrue - SUN_FLOOR);
    const moved = Math.abs(syTrue - L.sy) > 0.004 || Math.abs(p.haze - L.haze) > 0.03 || Math.abs(p.rayleigh - L.ray) > 0.02 || Math.abs(p.overcast - L.over) > 0.01 || Math.abs(p.altitude - L.alt) > 50;
    if (!force && !moved) return false;
    L.sy = syTrue;
    L.haze = p.haze;
    L.ray = p.rayleigh;
    L.over = p.overcast;
    L.alt = p.altitude;
    this.rebuilds++;
    const bR = [BR[0] * p.rayleigh, BR[1] * p.rayleigh, BR[2] * p.rayleigh];
    const bMs = BM_S * p.haze;
    const bMe = BM_E * p.haze;
    const r0 = RE + Math.max(1, p.altitude);
    // sol no plano xy (o azimute é relativo): s = (cs, sy, 0)
    const cs = Math.sqrt(Math.max(0, 1 - sy * sy));
    const d = this.data;
    const lowSun = 1 - Math.min(1, Math.max(0, (syTrue - 0.02) / 0.33));
    const fadeR = Math.exp(below * 22);
    const fadeG = Math.exp(below * 17);
    const fadeB = Math.exp(below * 13);
    const g = 0.76;
    const g2 = g * g;
    for (let j = 0; j < LUT_H; j++) {
      const v = j / (LUT_H - 1);
      const mu = v * v;
      const sinE = Math.sqrt(Math.max(0, 1 - mu * mu));
      const tMax = raySphere(r0, mu, RA);
      for (let i = 0; i < LUT_W; i++) {
        const u = i / (LUT_W - 1);
        // u = sen(phi/2) → cos(phi) = 1 − 2u²
        const cphi = 1 - 2 * u * u;
        const sphi = Math.sqrt(Math.max(0, 1 - cphi * cphi));
        const dx = sinE * cphi;
        const dz = sinE * sphi;
        const cosT = dx * cs + mu * sy;
        const pR = (3 / (16 * Math.PI)) * (1 + cosT * cosT);
        const pM = ((3 / (8 * Math.PI)) * ((1 - g2) * (1 + cosT * cosT))) / ((2 + g2) * Math.pow(1 + g2 - 2 * g * cosT, 1.5));
        const pIso = 1 / (4 * Math.PI);
        let oR = 0;
        let oM = 0;
        let oO = 0;
        let r = 0;
        let gg = 0;
        let b = 0;
        let t0 = 0;
        for (let s = 0; s < STEPS; s++) {
          const k1 = (s + 1) / STEPS;
          const t1 = tMax * k1 * k1;
          const t = (t0 + t1) * 0.5;
          const dt = t1 - t0;
          t0 = t1;
          // posição: (dx t, r0 + mu t, dz t)
          const px = dx * t;
          const py = r0 + mu * t;
          const pz = dz * t;
          const rr = Math.sqrt(px * px + py * py + pz * pz);
          const h = Math.max(0, rr - RE);
          const dR = Math.exp(-h / HR);
          const dM = Math.exp(-h / HM);
          const dO = Math.max(0, 1 - Math.abs(h - 25000) / 15000);
          oR += dR * dt * 0.5;
          oM += dM * dt * 0.5;
          oO += dO * dt * 0.5;
          const muS = (px * cs + py * sy) / rr;
          if (sunDepth(rr, muS, _o)) {
            for (let c = 0; c < 3; c++) {
              const tau = bR[c] * (oR + _o[0]) + bMe * (oM + _o[1]) + BO[c] * (oO + _o[2]);
              const T = Math.exp(-tau);
              // espalhamento múltiplo aproximado: parcela isotrópica extra
              const sc = (bR[c] * dR * (pR + pIso * 0.55) + bMs * dM * (pM + pIso * 0.55)) * T * dt;
              if (c === 0) r += sc;
              else if (c === 1) gg += sc;
              else b += sc;
            }
          }
          oR += dR * dt * 0.5;
          oM += dM * dt * 0.5;
          oO += dO * dt * 0.5;
        }
        // acabamento de desenho animado (barato, só na CPU): comprime o horizonte estourado,
        // satura, e puxa o alto do céu para o azul-violeta quando o sol está baixo
        r *= E_SUN;
        gg *= E_SUN;
        b *= E_SUN;
        const lum = r * 0.2126 + gg * 0.7152 + b * 0.0722;
        const comp = 1 / (1 + this.compress * lum);
        r = Math.max(0, lum + (r - lum) * this.vivid) * comp;
        gg = Math.max(0, lum + (gg - lum) * this.vivid) * comp;
        b = Math.max(0, lum + (b - lum) * this.vivid) * comp;
        // dia claro: horizonte puxa para o azul-claro (não para o branco) e o alto fica mais fundo
        const dayK = (1 - lowSun) * this.deepen;
        const hz = (1 - v) * (1 - v) * dayK;
        const l2 = r * 0.2126 + gg * 0.7152 + b * 0.0722;
        const hk = 0.85 * hz;
        const hl = l2 * (1 - 0.14 * hz);
        r += (hl * 0.56 - r) * hk;
        gg += (hl * 0.85 - gg) * hk;
        b += (hl * 1.26 - b) * hk;
        const zk = 1 - 0.3 * v * dayK;
        r *= zk * (1 - 0.12 * v * dayK);
        gg *= zk;
        b *= zk * (1 + 0.06 * v * dayK);
        const tk = lowSun * v * (0.35 + 0.65 * u) * this.twilight;
        const o = (j * LUT_W + i) * 3;
        d[o] = r * (1 - 0.4 * tk) * fadeR;
        d[o + 1] = gg * (1 - 0.1 * tk) * fadeG;
        d[o + 2] = (b * (1 + 1.1 * tk) + lum * 0.25 * tk) * fadeB;
      }
    }
    // luz direta: transmitância do sol no chão
    if (sunDepth(r0, sy, _o)) this.sunTrans.setRGB(Math.exp(-(bR[0] * _o[0] + bMe * _o[1] + BO[0] * _o[2])), Math.exp(-(bR[1] * _o[0] + bMe * _o[1] + BO[1] * _o[2])), Math.exp(-(bR[2] * _o[0] + bMe * _o[1] + BO[2] * _o[2])));
    else this.sunTrans.setRGB(0, 0, 0);
    this.sunTrans.multiplyScalar(Math.min(1, Math.max(0, (syTrue + 0.035) / (SUN_FLOOR + 0.035))));
    // encoberto: o céu vira a média cinzenta do próprio céu, mais escuro
    if (p.overcast > 0.001) {
      let ar = 0;
      let ag = 0;
      let ab = 0;
      const n = LUT_W * LUT_H;
      for (let i = 0; i < n; i++) {
        ar += d[i * 3];
        ag += d[i * 3 + 1];
        ab += d[i * 3 + 2];
      }
      const lum = (ar * 0.3 + ag * 0.5 + ab * 0.2) / n;
      // acima de 1 (tempestade) o céu não fica mais cinza, só mais escuro
      const k = Math.min(1, p.overcast) * 0.9;
      const dark = 1 - Math.min(1.7, p.overcast) * 0.43;
      const gr = lum * 0.95 * dark;
      const gg2 = lum * 1.0 * dark;
      const gb = lum * 1.08 * dark;
      for (let i = 0; i < n; i++) {
        d[i * 3] += (gr - d[i * 3]) * k;
        d[i * 3 + 1] += (gg2 - d[i * 3 + 1]) * k;
        d[i * 3 + 2] += (gb - d[i * 3 + 2]) * k;
      }
    }
    // derivados
    let ir = 0;
    let ig = 0;
    let ib = 0;
    let wsum = 0;
    for (let j = 0; j < LUT_H; j++) {
      const v = j / (LUT_H - 1);
      const mu = v * v;
      // dμ = 2v dv; peso do cosseno = μ
      const w = mu * 2 * v + 0.002;
      for (let i = 0; i < LUT_W; i++) {
        const o = (j * LUT_W + i) * 3;
        ir += d[o] * w;
        ig += d[o + 1] * w;
        ib += d[o + 2] * w;
        wsum += w;
      }
    }
    this.skyIrr.setRGB(ir / wsum, ig / wsum, ib / wsum);
    const avgRow = (j: number, out: THREE.Color) => {
      let r = 0;
      let g3 = 0;
      let b3 = 0;
      for (let i = 0; i < LUT_W; i++) {
        const o = (j * LUT_W + i) * 3;
        r += d[o];
        g3 += d[o + 1];
        b3 += d[o + 2];
      }
      out.setRGB(r / LUT_W, g3 / LUT_W, b3 / LUT_W);
    };
    avgRow(3, this.horizon);
    avgRow(LUT_H - 3, this.zenith);
    // sobe para a GPU em meio-float (filtro linear é do núcleo do WebGL2)
    const hf = this.half;
    const n = LUT_W * LUT_H;
    for (let i = 0; i < n; i++) {
      hf[i * 4] = THREE.DataUtils.toHalfFloat(Math.min(6e4, d[i * 3]));
      hf[i * 4 + 1] = THREE.DataUtils.toHalfFloat(Math.min(6e4, d[i * 3 + 1]));
      hf[i * 4 + 2] = THREE.DataUtils.toHalfFloat(Math.min(6e4, d[i * 3 + 2]));
      hf[i * 4 + 3] = 15360; // 1.0
    }
    this.texture.needsUpdate = true;
    return true;
  }

  /** radiância do céu numa direção (mesma conta do shader), `sunAz` = (x,z) normalizado do sol */
  sample(dir: THREE.Vector3, sunAzX: number, sunAzZ: number, out: THREE.Color): THREE.Color {
    const mu = Math.max(0, Math.min(1, dir.y));
    const hl = Math.hypot(dir.x, dir.z);
    const cphi = hl > 1e-4 ? (dir.x * sunAzX + dir.z * sunAzZ) / hl : 1;
    const u = Math.sqrt(Math.max(0, Math.min(1, 0.5 - 0.5 * cphi)));
    const v = Math.sqrt(mu);
    const fx = u * (LUT_W - 1);
    const fy = v * (LUT_H - 1);
    const x0 = Math.min(LUT_W - 2, Math.floor(fx));
    const y0 = Math.min(LUT_H - 2, Math.floor(fy));
    const tx = fx - x0;
    const ty = fy - y0;
    const d = this.data;
    const a = (y0 * LUT_W + x0) * 3;
    const b = a + 3;
    const c = a + LUT_W * 3;
    const e = c + 3;
    const l = (k: number) => (d[a + k] * (1 - tx) + d[b + k] * tx) * (1 - ty) + (d[c + k] * (1 - tx) + d[e + k] * tx) * ty;
    return out.setRGB(l(0), l(1), l(2));
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/* ------------------------------ sol e lua pela hora ------------------------------ */
/**
 * Direção do sol para a hora (0–24, 12 = meio-dia). `lat`/`decl` em radianos;
 * `north` gira o azimute (0 = norte em −Z, leste em +X: o sol nasce em +X).
 */
export function sunDirection(hour: number, out: THREE.Vector3, lat = -0.21, decl = 0.16, north = 0): THREE.Vector3 {
  const H = ((hour - 12) / 12) * Math.PI;
  const sl = Math.sin(lat);
  const cl = Math.cos(lat);
  const sd = Math.sin(decl);
  const cd = Math.cos(decl);
  const up = sl * sd + cl * cd * Math.cos(H);
  const east = -cd * Math.sin(H);
  const nor = cl * sd - sl * cd * Math.cos(H);
  const cn = Math.cos(north);
  const sn = Math.sin(north);
  // norte = −Z
  const x = east * cn + nor * sn;
  const z = -(nor * cn - east * sn);
  return out.set(x, up, z).normalize();
}
/** lua: órbita defasada do sol (cheia = oposta), um pouco inclinada */
export function moonDirection(hour: number, out: THREE.Vector3, lat = -0.21, north = 0): THREE.Vector3 {
  return sunDirection(hour + 11.2, out, lat, -0.3, north);
}
