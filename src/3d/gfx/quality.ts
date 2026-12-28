/* ============================================================
 *  GFX — orçamento por nível de qualidade + capacidades do aparelho.
 *  Fonte única dos custos de src/3d/gfx (ver docs/GFX.md):
 *    0 Mínimo  céu analítico barato, nuvens 2D (2 amostras), sem pós, partículas mínimas
 *    1 Baixo   idem com mais oitavas/partículas, sem pós
 *    2 Médio   nuvens volumétricas (1/4 da tela, reprojeção), pós HDR (bloom, FXAA), mapa de ambiente
 *    3 Alto    volumétricas com mais passos, motion blur, partículas suaves, texturas 512
 *  Tudo aqui é número: nenhum efeito decide sozinho o que liga.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';

export type { Tier };

export interface GfxQ {
  tier: Tier;
  /* ---- céu ---- */
  /** estrelas procedurais no shader do céu */
  stars: boolean;
  /** amostras da integração de dispersão no shader do céu (0 = fórmula fechada) */
  skySteps: number;
  /* ---- nuvens ---- */
  /** 'flat' = camada 2D no shader do céu; 'volume' = raymarch em alvo de baixa resolução */
  clouds: 'flat' | 'volume';
  /** oitavas da camada 2D (2..4) */
  cloudOctaves: number;
  /** fração linear da tela do alvo das nuvens volumétricas */
  cloudScale: number;
  cloudSteps: number;
  cloudLightSteps: number;
  /** lado da textura 3D de ruído */
  cloudNoise: number;
  /* ---- materiais ---- */
  /** lado das texturas PBR procedurais */
  texSize: number;
  /** normal map + roughness/AO (MeshStandardMaterial); senão Lambert só com albedo */
  pbr: boolean;
  /** mapa de ambiente (PMREM do céu) para reflexos; lado do cubo de captura (0 = sem) */
  envSize: number;
  /** segundos mínimos entre recapturas do ambiente */
  envEvery: number;
  anisotropy: number;
  /* ---- partículas ---- */
  /** teto de partículas vivas do pool de eventos (fumaça, fogo, faíscas...) */
  particles: number;
  /** partículas dos campos de clima (chuva/neve/poeira/folhas) com intensidade 1 */
  weatherParticles: number;
  /** partículas suaves (some perto da geometria) em alvo de meia resolução — precisa do pós */
  softParticles: boolean;
  /* ---- pós ---- */
  post: boolean;
  bloom: boolean;
  /** níveis da pirâmide do bloom */
  bloomMips: number;
  fxaa: boolean;
  /** amostras do motion blur de câmera (0 = desligado no nível) */
  motionBlurTaps: number;
  /** brilho do sol na névoa (perspectiva aérea direcional) no passe final */
  aerial: boolean;
  /** escala mínima da resolução dinâmica (1 = fixa) */
  minScale: number;
  /* ---- água ---- */
  waterWaves: number;
  /** anéis × setores da malha polar do oceano */
  waterRings: number;
  waterSectors: number;
  /** 0 = 1 normal map, 1 = 2, 2 = 4 + cintilância + reflexo do cubo do céu */
  waterDetail: 0 | 1 | 2;
  /* ---- geometria ---- */
  /** multiplicador de subdivisão do procgeo (rochas, torno, varredura) */
  geoDetail: number;
}

const TABLE: Record<Tier, Omit<GfxQ, 'tier'>> = {
  0: {
    stars: false, skySteps: 0, clouds: 'flat', cloudOctaves: 2, cloudScale: 0, cloudSteps: 0, cloudLightSteps: 0, cloudNoise: 0,
    texSize: 128, pbr: false, envSize: 0, envEvery: 0, anisotropy: 1,
    particles: 256, weatherParticles: 350, softParticles: false,
    post: false, bloom: false, bloomMips: 0, fxaa: false, motionBlurTaps: 0, aerial: false, minScale: 1,
    waterWaves: 3, waterRings: 40, waterSectors: 48, waterDetail: 0, geoDetail: 0.5,
  },
  1: {
    stars: true, skySteps: 0, clouds: 'flat', cloudOctaves: 3, cloudScale: 0, cloudSteps: 0, cloudLightSteps: 0, cloudNoise: 0,
    texSize: 128, pbr: false, envSize: 0, envEvery: 0, anisotropy: 2,
    particles: 512, weatherParticles: 700, softParticles: false,
    post: false, bloom: false, bloomMips: 0, fxaa: false, motionBlurTaps: 0, aerial: false, minScale: 1,
    waterWaves: 5, waterRings: 56, waterSectors: 72, waterDetail: 1, geoDetail: 0.75,
  },
  2: {
    stars: true, skySteps: 0, clouds: 'volume', cloudOctaves: 4, cloudScale: 0.25, cloudSteps: 14, cloudLightSteps: 2, cloudNoise: 48,
    texSize: 256, pbr: true, envSize: 64, envEvery: 6, anisotropy: 4,
    particles: 1024, weatherParticles: 1200, softParticles: false,
    post: true, bloom: true, bloomMips: 3, fxaa: true, motionBlurTaps: 0, aerial: true, minScale: 0.7,
    waterWaves: 6, waterRings: 72, waterSectors: 96, waterDetail: 2, geoDetail: 1,
  },
  3: {
    stars: true, skySteps: 0, clouds: 'volume', cloudOctaves: 4, cloudScale: 0.34, cloudSteps: 22, cloudLightSteps: 3, cloudNoise: 64,
    texSize: 512, pbr: true, envSize: 128, envEvery: 2.5, anisotropy: 8,
    particles: 2048, weatherParticles: 2000, softParticles: true,
    post: true, bloom: true, bloomMips: 4, fxaa: true, motionBlurTaps: 6, aerial: true, minScale: 0.75,
    waterWaves: 8, waterRings: 84, waterSectors: 120, waterDetail: 2, geoDetail: 1.5,
  },
};

/** Orçamento do nível. `over` permite um jogo apertar/afrouxar um item. */
export function gfxQ(tier: Tier | number, over?: Partial<GfxQ>): GfxQ {
  const t = (tier <= 0 ? 0 : tier >= 3 ? 3 : Math.round(tier)) as Tier;
  return { tier: t, ...TABLE[t], ...over };
}

/* ------------------------------ capacidades ------------------------------ */
export interface GfxCaps {
  /** alvo de cor em meio-float (HDR) */
  halfFloat: boolean;
  /** filtro linear em textura meio-float */
  halfFloatLinear: boolean;
  /** textura de profundidade como anexo */
  depthTex: boolean;
  /** texturas 3D como alvo de render (camadas) */
  tex3d: boolean;
  maxTex: number;
  maxAniso: number;
}
const capsCache = new WeakMap<THREE.WebGLRenderer, GfxCaps>();
/** Mede uma vez por renderer. three 0.170 só roda em WebGL2: derivadas e 3D são do núcleo; float de cor é extensão. */
export function gfxCaps(r: THREE.WebGLRenderer): GfxCaps {
  let c = capsCache.get(r);
  if (c) return c;
  const gl = r.getContext() as WebGL2RenderingContext;
  const ext = (n: string) => {
    try {
      return !!gl.getExtension(n);
    } catch {
      return false;
    }
  };
  const forced = typeof location !== 'undefined' && /[?&]gfxnofloat\b/.test(location.search);
  const halfFloat = !forced && (ext('EXT_color_buffer_float') || ext('EXT_color_buffer_half_float'));
  c = {
    halfFloat,
    halfFloatLinear: true,
    depthTex: true,
    tex3d: typeof gl.texImage3D === 'function' && !(typeof location !== 'undefined' && /[?&]gfxno3d\b/.test(location.search)),
    maxTex: r.capabilities.maxTextureSize,
    maxAniso: r.capabilities.getMaxAnisotropy(),
  };
  capsCache.set(r, c);
  return c;
}

/* ------------------------------ preferências do jogador ------------------------------ */
const MB_KEY = 'bo-motionblur';
/** Chave "Desfoque de movimento" dos Ajustes (padrão ligado; só vale em níveis que têm o efeito). */
export function motionBlurPref(): boolean {
  try {
    return localStorage.getItem(MB_KEY) !== '0';
  } catch {
    return true;
  }
}
export function setMotionBlurPref(on: boolean): void {
  try {
    localStorage.setItem(MB_KEY, on ? '1' : '0');
  } catch {
    /* storage indisponível */
  }
  for (const f of mbListeners) f(on);
}
const mbListeners = new Set<(on: boolean) => void>();
export function onMotionBlurPref(f: (on: boolean) => void): () => void {
  mbListeners.add(f);
  return () => mbListeners.delete(f);
}
