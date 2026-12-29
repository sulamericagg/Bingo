/* ============================================================
 *  MUNDO — céu, nuvens, luz, névoa, água e pós pelos módulos comuns (src/3d/gfx),
 *  os mesmos do Garimpo e da Jangada. O jogo só diz a hora, o bioma e se a câmera
 *  está numa caverna ou dentro d'água; `render(dt)` entra no lugar de renderer.render.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { createEnvironment, disposeGfxCaches, Underwater, Water, WEATHER, type Environment, type WeatherState } from '../../../3d/gfx';

/** clima de cada bioma por cima do tempo bom (o resto fica no tempo bom) */
const BIOME_AIR: Record<string, Partial<WeatherState>> = {
  nevado: { cover: 0.62, snow: 0.3, haze: 1.8 },
  montanha: { cover: 0.5, haze: 1.4 },
  tropical: { cover: 0.42, haze: 2 },
  pantano: { cover: 0.55, haze: 3.2, fog: 0.16 },
  cogumelos: { cover: 0.5, haze: 2.4, fog: 0.06 },
  deserto: { cover: 0.12, haze: 2.2, dust: 0.05 },
  savana: { cover: 0.22, haze: 1.8 },
  bambu: { cover: 0.42, haze: 2.4, fog: 0.05 },
};
/** rio e lago de mata: verde-azulado fundo, não piscina */
const WATER = { deep: '#0a3d56', shallow: '#2f8f92', opacity: 0.7, emissive: 0, spec: 1, flow: 1, kind: 0 } as const;
const CAVE_FOG = new THREE.Color('#15131c');
const CAVE_TOP = new THREE.Color('#b9b6cc');
const CAVE_LOW = new THREE.Color('#6b5f55');

export class WorldAtmos {
  readonly env: Environment;
  /** dona do material da água: as malhas são dos pedaços do mundo (só onde existe água) */
  readonly water: Water;
  readonly dive: Underwater;
  /** 0 céu aberto … 1 caverna */
  cave = 0;
  /** metros da câmera abaixo da superfície (≤ 0 = fora d'água) */
  depth = 0;
  private air = '';
  private woke = false;

  constructor(
    private r: THREE.WebGLRenderer,
    scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    private sun: THREE.DirectionalLight,
    private hemi: THREE.HemisphereLight,
    tier: Tier,
    /** até onde o mundo é desenhado (m): a névoa fecha antes da borda */
    far: number,
    hour: number,
  ) {
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.3;
    this.env = createEnvironment(r, scene, camera, { quality: tier, hour, weather: 'fair', sun, hemi, ground: '#6d7048', fogBase: 1.3 / far, sunDistance: 100, followCamera: false });
    this.env.sky.minSun = 0.3;
    this.water = Water.lake(this.env.quality, this.env.sky, { look: WATER, size: [1, 1], segments: 1, depth: 9, shore: 0.32, rough: 0.55, amplitude: 0.16, underwater: true });
    this.dive = new Underwater(scene, this.env.quality);
    this.dive.setLook('#0d3f5e', '#6fc3cf');
  }

  setHour(h: number): void {
    this.env.sky.hour = h;
  }
  setBiome(id: string): void {
    if (id === this.air) return;
    this.env.setWeather({ ...WEATHER.fair, ...BIOME_AIR[id] }, this.air ? 12 : 0);
    this.air = id;
  }

  render(dt: number): void {
    const env = this.env;
    env.update(dt);
    const L = env.sky.light;
    // a mata em volta devolve luz: sombra menos azul
    const hc = this.hemi.color;
    const g = (hc.r + hc.g + hc.b) / 3;
    hc.r += (g * 1.03 - hc.r) * 0.45;
    hc.g += (g * 1.02 - hc.g) * 0.45;
    hc.b += (g * 0.97 - hc.b) * 0.45;
    // sol baixo doura
    const gold = L.night > 0.6 ? 0 : Math.max(0, 1 - Math.abs(L.dir.y - 0.1) / 0.24);
    if (gold > 0) {
      hc.r *= 1 + gold * 0.16;
      hc.b *= 1 - gold * 0.22;
      this.sun.intensity *= 1 + gold * 0.8;
      this.sun.color.b *= 1 - gold * 0.3;
    }
    // olho que se acostuma: cedo, tarde e noite a imagem abre um pouco
    const lum = L.hemiIntensity * 0.75 + L.sunIntensity * Math.max(0.12, L.dir.y) * 0.8;
    const want = Math.max(1.2, Math.min(1.95, 1.3 * Math.pow(2.0 / Math.max(0.3, lum), 0.6)));
    this.r.toneMappingExposure += (want - this.r.toneMappingExposure) * (this.woke ? 1 - Math.exp(-dt * 1.5) : 1);
    this.woke = true;
    // caverna: sem sol, luz baixa e neutra, névoa escura e curta
    const u = this.cave;
    if (u > 0.005) {
      this.sun.intensity *= 1 - u;
      this.hemi.intensity += (0.55 - this.hemi.intensity) * u;
      hc.lerp(CAVE_TOP, u);
      this.hemi.groundColor.lerp(CAVE_LOW, u);
      env.fog.color.lerp(CAVE_FOG, u);
      env.fog.density += (0.034 - env.fog.density) * u;
    }
    this.water.update(dt, this.camera, env.fog.density);
    this.dive.update(dt, this.camera, this.depth);
    env.render();
  }

  dispose(): void {
    this.dive.dispose();
    this.water.dispose();
    this.env.dispose();
  }
}
export { disposeGfxCaches };
