/* ============================================================
 *  GARIMPO BRUTO — céu, luz, névoa e pós: liga o módulo comum (src/3d/gfx) à hora e ao
 *  clima do jogo (weather.ts). Serve ao garimpo, à estrada das viagens e à abertura.
 *  Chame `drive(...)` por quadro com a hora e o clima e `render(dt)` no lugar de renderer.render.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { createEnvironment, disposeGfxCaches, WEATHER, type Environment, type WeatherState } from '../../3d/gfx';

/** névoa com tempo limpo: fecha antes do corte da câmera de cada nível */
const FOG = [0.0155, 0.0115, 0.0085, 0.0058];
const KEYS = ['cover', 'density', 'storm', 'haze', 'fog', 'rain', 'dust', 'wind'] as const;

export interface Climate {
  hour: number;
  rain: number;
  storm: number;
  cloud: number;
  fog: number;
  heat: number;
  wind: number;
  flash: number;
}

export class Atmos {
  readonly env: Environment;
  /** abertura: hora fixa do céu (null = hora do jogo) */
  hold: number | null = null;
  private last: Partial<WeatherState> = {};
  private flashOn = false;
  private first = true;
  private woke = false;

  constructor(
    private r: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    private sun: THREE.DirectionalLight,
    private hemi: THREE.HemisphereLight,
    readonly tier: Tier,
    ground: THREE.ColorRepresentation = '#8a5636',
    fogK = 1,
  ) {
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.06;
    this.env = createEnvironment(r, scene, camera, { quality: tier, hour: 7, weather: 'fair', sun, hemi, ground, fogBase: FOG[tier] * fogK, sunDistance: 100, followCamera: false, sky: { latitude: -7 } });
    // embaixo de chuva ainda sobra sol para ler volume (casas, máquinas, paredes do buraco)
    this.env.sky.minSun = 0.3;
  }

  /** hora e clima do jogo → céu. Muda em transição; só o clarão é na hora */
  drive(c: Climate): void {
    const sky = this.env.sky;
    sky.hour = this.hold ?? c.hour;
    const R = WEATHER.rain;
    const S = WEATHER.storm;
    const F = WEATHER.fair;
    const calm = this.hold !== null;
    const rain = calm ? 0 : Math.min(1, c.rain);
    const storm = calm ? 0 : c.storm;
    const grey = calm ? 0 : Math.max(rain, storm);
    const mix = (k: (typeof KEYS)[number]) => {
      const a = F[k] + (R[k] - F[k]) * rain;
      return a + (S[k] - a) * storm;
    };
    const to = {
      cover: Math.max(mix('cover'), calm ? 0.3 : 0.24 + c.cloud * 0.62),
      density: mix('density'),
      storm: mix('storm'),
      haze: mix('haze') + c.heat * 1.5,
      fog: grey * 0.16 + (calm ? 0 : c.fog * 0.9),
      rain: rain * 0.85,
      dust: calm ? 0 : c.heat * 0.12,
      wind: 2 + c.wind * 12,
    };
    let diff = this.first;
    for (const k of KEYS) if (Math.abs((this.last[k] ?? -9) - to[k]) > (k === 'wind' ? 0.8 : k === 'haze' ? 0.2 : 0.03)) diff = true;
    if (diff) {
      this.env.setWeather(to, this.first ? 0 : 2.5);
      this.last = to;
      this.first = false;
    }
    const on = c.flash > 0.45;
    if (on && !this.flashOn) sky.flash(Math.min(1, c.flash));
    this.flashOn = on;
  }

  /** a origem do desenho andou (ver RoadWorld.shift) */
  shift(dx: number, dz: number): void {
    this.env.clouds.org.x += dx;
    this.env.clouds.org.y += dz;
  }

  /** de onde se olha: na cabine o painel, as mãos e o navegador ficam nítidos; por fora do veículo nada borra */
  eye(at: 'pe' | 'cabine' | 'fora'): void {
    const p = this.env.post;
    p.still = at === 'cabine' ? 3.2 : 1.2;
    p.motionBlur = at === 'fora' ? 0 : at === 'cabine' ? 0.35 : 0.55;
  }

  render(dt: number): void {
    this.env.update(dt);
    // sombra menos azul: a terra vermelha em volta devolve luz quente
    const hc = this.hemi.color;
    const g = (hc.r + hc.g + hc.b) / 3;
    hc.r += (g * 1.06 - hc.r) * 0.55;
    hc.g += (g - hc.g) * 0.55;
    hc.b += (g * 0.95 - hc.b) * 0.55;
    // sol baixo: tudo ganha o dourado do fim da tarde (e do nascer)
    const el = this.env.sky.light.dir.y;
    const gold = this.env.sky.light.night > 0.6 ? 0 : Math.max(0, 1 - Math.abs(el - 0.1) / 0.24);
    if (gold > 0) {
      hc.r *= 1 + gold * 0.16;
      hc.g *= 1 - gold * 0.03;
      hc.b *= 1 - gold * 0.24;
      this.sun.intensity *= 1 + gold * 0.9;
      this.sun.color.b *= 1 - gold * 0.3;
    }
    // olho que se acostuma: cedo, no fim da tarde e de noite a imagem abre um pouco (nunca fica um breu)
    const L = this.env.sky.light;
    const lum = L.hemiIntensity * 0.75 + L.sunIntensity * Math.max(0.12, L.dir.y) * 0.8;
    const abre = Math.max(1.22, Math.min(1.9, 1.3 * Math.pow(2.0 / Math.max(0.3, lum), 0.6)));
    // no breu o olho não inventa claridade
    const want = abre + (1.12 - abre) * this.env.sky.breu * L.night;
    this.r.toneMappingExposure += (want - this.r.toneMappingExposure) * (this.woke ? 1 - Math.exp(-dt * 1.5) : 1);
    this.woke = true;
    this.env.render();
  }
  dispose(): void {
    this.env.dispose();
  }
}

export { disposeGfxCaches };
