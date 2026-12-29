/* ============================================================
 *  GFX — AMBIENTE EM UMA CHAMADA.
 *
 *    const env = createEnvironment(renderer, scene, camera, { preset: 'day', quality: tier });
 *    // por quadro:
 *    env.update(dt);
 *    env.render();                 // no lugar de renderer.render(scene, camera)
 *    // quando quiser:
 *    env.setTime(18.2, 30);        // vai até o pôr do sol em 30 s
 *    env.setWeather('storm', 8);   // fecha o tempo em 8 s (nada muda de repente)
 *    env.particles.burst('debris', pos);
 *    // ao sair:
 *    env.dispose();                // libera TUDO que o env criou
 *
 *  Liga, conforme o nível: céu com dispersão atmosférica + sol/lua/estrelas,
 *  nuvens (2D ou volumétricas), luz direcional e hemisférica derivadas do céu,
 *  névoa da cor do horizonte, mapa de ambiente (PMREM do céu) para reflexos,
 *  partículas de GPU (clima incluso) e a cadeia de pós (bloom, motion blur...).
 *  Tamanho do canvas e pixel ratio são lidos do renderer: não precisa avisar.
 * ============================================================ */
import * as THREE from 'three';
import { Clouds } from './clouds';
import { GpuParticles } from './particles';
import { gfxTime, setGfxEnvMaps } from './pbr';
import { Post, type PostOptions, type PostStats } from './post';
import { gfxQ, type GfxQ, type Tier } from './quality';
import { Sky, type SkyOptions, type WeatherName, type WeatherState } from './sky';
import { groundState, tickGround, type GroundState } from './surface';

export type EnvPreset = 'day' | 'morning' | 'sunset' | 'night' | 'overcast' | 'storm' | 'desert' | 'snow' | 'volcano' | 'ocean';
const PRESETS: Record<EnvPreset, { hour: number; weather: WeatherName; ground: string; fogBase: number }> = {
  day: { hour: 11, weather: 'fair', ground: '#5a6a48', fogBase: 0.0035 },
  morning: { hour: 7.1, weather: 'fair', ground: '#5a6a48', fogBase: 0.005 },
  sunset: { hour: 17.75, weather: 'fair', ground: '#5a6a48', fogBase: 0.004 },
  night: { hour: 22.5, weather: 'clear', ground: '#3a4438', fogBase: 0.004 },
  overcast: { hour: 13, weather: 'overcast', ground: '#566050', fogBase: 0.005 },
  storm: { hour: 15, weather: 'storm', ground: '#4a5448', fogBase: 0.006 },
  desert: { hour: 13.5, weather: 'clear', ground: '#c8a878', fogBase: 0.003 },
  snow: { hour: 12, weather: 'snow', ground: '#dfe6f0', fogBase: 0.005 },
  volcano: { hour: 17.2, weather: 'ash', ground: '#3a302c', fogBase: 0.005 },
  ocean: { hour: 10, weather: 'fair', ground: '#1c5a7a', fogBase: 0.003 },
};

export interface EnvOptions {
  preset?: EnvPreset;
  /** nível 0..3 (do QualityGovernor) ou um orçamento já ajustado com gfxQ(tier, { ... }) */
  quality: Tier | number | GfxQ;
  hour?: number;
  weather?: WeatherName | Partial<WeatherState>;
  /** cor média do chão (luz rebatida) */
  ground?: THREE.ColorRepresentation;
  fogBase?: number;
  /** luzes já existentes do jogo (o env passa a controlar cor/intensidade/posição). Sem isto, cria. */
  sun?: THREE.DirectionalLight;
  hemi?: THREE.HemisphereLight;
  /** a luz do sol acompanha a câmera (sombra sempre perto do jogador). Padrão true. */
  followCamera?: boolean;
  /** distância da luz do sol ao alvo (padrão 60) */
  sunDistance?: number;
  /** desliga partes (padrão: tudo que o nível permite) */
  clouds?: boolean;
  particles?: boolean;
  post?: boolean | PostOptions;
  envMap?: boolean;
  /**
   * força do mapa de ambiente nos materiais Standard que NÃO vêm de `pbrMaterial` (padrão 0.3; os do gfx têm a sua por tipo). A luz hemisférica já é o ambiente
   * de todos os materiais; o mapa entra como reflexo + um pouco de luz, sem deixar o nível alto mais claro que o baixo.
   */
  envIntensity?: number;
  /** o clima do céu liga chuva/neve/poeira das partículas sozinho (padrão true) */
  weatherParticles?: boolean;
  /** opções finas do céu (latitude, norte, escalas de luz, exposição) */
  sky?: Partial<Omit<SkyOptions, 'quality'>>;
}

export interface EnvStats {
  tier: Tier;
  /** somados em todos os passes do último quadro */
  calls: number;
  triangles: number;
  passes: number;
  textures: number;
  geometries: number;
  programs: number;
  clouds: { mode: 'flat' | 'volume'; width: number; height: number };
  post: PostStats;
  particles: { pool: number; max: number; drawCalls: number };
  envMap: number;
  lutRebuilds: number;
}

export interface Environment {
  readonly quality: GfxQ;
  readonly sky: Sky;
  readonly clouds: Clouds;
  readonly post: Post;
  /** partículas de GPU (null se desligadas nas opções) */
  readonly particles: GpuParticles;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;
  /** chão molhado (0..1) e chuva: sobe com a chuva do clima, seca devagar; use com `groundSurface` */
  readonly ground: GroundState;
  /** Por quadro: hora/clima, luzes, névoa, partículas de clima, mapa de ambiente. */
  update(dt: number): void;
  /** Desenha o quadro (nuvens → cena → pós). */
  render(): void;
  setTime(hour: number, seconds?: number): void;
  setWeather(w: WeatherName | Partial<WeatherState>, seconds?: number): void;
  /** troca a câmera (ex.: 1ª/3ª pessoa com câmeras diferentes) */
  setCamera(camera: THREE.PerspectiveCamera): void;
  stats(): EnvStats;
  dispose(): void;
}

const _size = new THREE.Vector2();
const _v = new THREE.Vector3();
const _c = new THREE.Color();

class Env implements Environment {
  readonly quality: GfxQ;
  readonly sky: Sky;
  readonly clouds: Clouds;
  readonly post: Post;
  readonly particles: GpuParticles;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;
  readonly ground: GroundState = groundState();
  private ownSun: boolean;
  private ownHemi: boolean;
  private prevFog: THREE.Scene['fog'];
  private prevBg: THREE.Scene['background'];
  private prevEnv: THREE.Scene['environment'];
  private prevEnvI = 1;
  private follow: boolean;
  private sunDist: number;
  private wxParticles: boolean;
  private useParticles: boolean;
  private lastW = 0;
  private lastH = 0;
  private lastPr = 0;
  private lastScale = 0;
  private dt = 1 / 60;
  // mapa de ambiente
  private cubeRT: THREE.WebGLCubeRenderTarget | null = null;
  private cubeCam: THREE.CubeCamera | null = null;
  private capScene: THREE.Scene | null = null;
  private capMesh: THREE.Mesh | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private envClock = 1e3;
  private envSig = -1;
  private envCount = 0;
  private frameCalls = 0;
  private frameTris = 0;
  private disposed = false;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    o: EnvOptions,
  ) {
    const q = (this.quality = typeof o.quality === 'object' ? o.quality : gfxQ(o.quality));
    const P = PRESETS[o.preset ?? 'day'];
    this.sky = new Sky({ quality: q, hour: o.hour ?? P.hour, weather: o.weather ?? P.weather, ground: o.ground ?? P.ground, fogBase: o.fogBase ?? P.fogBase, ...o.sky });
    this.prevBg = scene.background;
    this.prevFog = scene.fog;
    this.prevEnv = scene.environment;
    scene.background = null;
    scene.add(this.sky.mesh);
    if (scene.fog && (scene.fog as THREE.FogExp2).isFogExp2) this.fog = scene.fog as THREE.FogExp2;
    else {
      this.fog = new THREE.FogExp2(0xcfe8ff, P.fogBase);
      scene.fog = this.fog;
    }
    this.ownSun = !o.sun;
    this.sun = o.sun ?? new THREE.DirectionalLight(0xffffff, 1.6);
    this.ownHemi = !o.hemi;
    this.hemi = o.hemi ?? new THREE.HemisphereLight(0xdff0ff, 0x6a5a40, 1);
    if (this.ownSun) scene.add(this.sun, this.sun.target);
    if (this.ownHemi) scene.add(this.hemi);
    this.follow = o.followCamera ?? true;
    this.sunDist = o.sunDistance ?? 60;
    const qClouds = o.clouds === false ? { ...q, clouds: 'flat' as const } : q;
    this.clouds = new Clouds(renderer, this.sky, qClouds);
    if (o.clouds === false) this.sky.setWeather({ cover: 0 }, 0);
    const qPost = o.post === false ? { ...q, post: false, softParticles: false } : q;
    this.post = new Post(renderer, qPost, typeof o.post === 'object' ? o.post : {});
    this.sky.fogToneMapped = !this.post.enabled;
    this.useParticles = o.particles !== false;
    this.wxParticles = o.weatherParticles ?? true;
    this.particles = new GpuParticles(q, { soft: this.post.softScene ? this.post.softUniforms : null });
    if (this.useParticles) {
      (this.post.softScene ?? scene).add(this.particles.object);
      scene.add(this.particles.weatherObject);
    }
    if (o.envMap !== false) {
      // Médio/Alto: cubo HDR → PMREM (reflexo e luz dos materiais Standard).
      // Mínimo/Baixo: cubo de 32 px direto (reflexo barato dos metais em Lambert; sem PMREM).
      const hdr = q.envSize > 0;
      this.cubeRT = new THREE.WebGLCubeRenderTarget(hdr ? q.envSize : 32, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: !hdr, minFilter: hdr ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter });
      this.cubeCam = new THREE.CubeCamera(0.1, 10, this.cubeRT);
      this.capScene = new THREE.Scene();
      this.capMesh = new THREE.Mesh(this.sky.mesh.geometry, this.sky.captureMaterial());
      this.capMesh.frustumCulled = false;
      this.capMesh.onBeforeRender = this.sky.mesh.onBeforeRender;
      this.capScene.add(this.capMesh);
      if (hdr) {
        this.pmrem = new THREE.PMREMGenerator(renderer);
        this.prevEnvI = scene.environmentIntensity;
        scene.environmentIntensity = o.envIntensity ?? 0.3;
      }
    }
    this.syncSize();
    this.update(0);
  }

  private syncSize(): void {
    const r = this.renderer;
    r.getSize(_size);
    const pr = r.getPixelRatio();
    if (_size.x !== this.lastW || _size.y !== this.lastH || pr !== this.lastPr || this.post.scale !== this.lastScale) {
      this.lastW = _size.x;
      this.lastH = _size.y;
      this.lastPr = pr;
      this.lastScale = this.post.scale;
      this.post.setSize(_size.x, _size.y, pr);
      this.post.sceneSize(_size);
      this.clouds.resize(_size.x, _size.y);
      this.particles.viewportHeight = _size.y;
    }
  }

  setTime(hour: number, seconds = 0): void {
    this.sky.setTime(hour, seconds);
    if (seconds <= 0) this.envClock = 1e3;
  }
  setWeather(w: WeatherName | Partial<WeatherState>, seconds = 6): void {
    this.sky.setWeather(w, seconds);
    if (seconds <= 0) this.envClock = 1e3;
  }
  setCamera(camera: THREE.PerspectiveCamera): void {
    this.camera = camera;
    this.post.resetMotion();
    this.clouds.invalidate();
  }

  update(dt: number): void {
    if (this.disposed) return;
    // relógio que anda para trás (aba que voltou, 1º quadro) estoura toda suavização exponencial: a névoa ia a −1e4 e o chão saía preto
    if (!(dt > 0)) dt = 0;
    else if (dt > 0.25) dt = 0.25;
    this.dt = dt;
    gfxTime.value += dt;
    const cam = this.camera;
    const sky = this.sky;
    sky.update(dt, cam);
    const L = sky.light;
    if (this.follow) {
      const e = cam.matrixWorld.elements;
      this.sun.target.position.set(e[12], 0, e[14]);
      this.sun.target.updateMatrixWorld();
    }
    sky.applyLights({ sun: this.sun, hemi: this.hemi, fog: this.fog, dist: this.sunDist });
    // partículas: luz, névoa, vento e clima do céu
    const fx = this.particles;
    const w = sky.weather;
    tickGround(this.ground, dt, w.rain);
    fx.light.copy(L.skyColor).multiplyScalar(L.hemiIntensity * 0.62).add(_c.copy(L.sunColor).multiplyScalar(L.sunIntensity * 0.3));
    fx.fogColor.copy(L.fogColor);
    fx.fogDensity = this.fog.density;
    if (this.wxParticles && this.useParticles) fx.setWeather({ rain: w.rain, snow: w.snow, dust: w.dust * 0.8, wind: { x: sky.windDir.x * w.wind * 0.45, z: sky.windDir.y * w.wind * 0.45 } });
    if (this.useParticles) fx.update(dt, cam);
    // brilho do sol na névoa (passe final)
    const post = this.post;
    post.sunDir.copy(L.sunDir);
    post.sunFog.copy(sky.uniforms.uSunGlow.value as THREE.Color).multiplyScalar(0.16);
    post.fogDensity = this.fog.density;
    // mapa de ambiente: recaptura quando o céu mudou de verdade, sem passar do ritmo do nível
    if (this.cubeCam) {
      this.envClock += dt;
      const sig = L.sunDir.y * 40 + w.cover * 9 + w.storm * 7 + w.haze + L.night * 5 + w.dust * 5;
      if ((Math.abs(sig - this.envSig) > 0.35 && this.envClock >= Math.max(this.quality.envEvery, this.pmrem ? 0 : 3)) || this.envClock >= 1e3) this.capture(sig);
    }
  }

  private capture(sig: number): void {
    const r = this.renderer;
    const prevRT = r.getRenderTarget();
    const xr = r.xr.enabled;
    r.xr.enabled = false;
    this.cubeCam!.update(r, this.capScene!);
    if (this.pmrem) {
      const rt = this.pmrem.fromCubemap(this.cubeRT!.texture);
      this.envRT?.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
      setGfxEnvMaps(rt.texture, null);
    } else setGfxEnvMaps(null, this.cubeRT!.texture);
    r.setRenderTarget(prevRT);
    r.xr.enabled = xr;
    this.envSig = sig;
    this.envClock = 0;
    this.envCount++;
  }

  render(): void {
    if (this.disposed) return;
    const r = this.renderer;
    this.syncSize();
    const info = r.info;
    const auto = info.autoReset;
    info.autoReset = false;
    info.reset();
    this.clouds.render(this.camera);
    this.post.render(this.scene, this.camera, this.dt);
    this.frameCalls = info.render.calls;
    this.frameTris = info.render.triangles;
    info.autoReset = auto;
  }

  stats(): EnvStats {
    const m = this.renderer.info.memory;
    return {
      tier: this.quality.tier,
      calls: this.frameCalls,
      triangles: this.frameTris,
      passes: this.post.stats().passes + this.clouds.stats.passes + (this.post.enabled ? 0 : 1),
      textures: m.textures,
      geometries: m.geometries,
      programs: this.renderer.info.programs?.length ?? 0,
      clouds: { mode: this.clouds.enabled ? 'volume' : 'flat', width: this.clouds.stats.width, height: this.clouds.stats.height },
      post: this.post.stats(),
      particles: { pool: this.particles.poolUsed, max: this.particles.max, drawCalls: this.particles.drawCalls },
      envMap: this.envCount,
      lutRebuilds: this.sky.atmo.rebuilds,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const s = this.scene;
    this.particles.dispose();
    this.clouds.dispose();
    this.post.dispose();
    this.sky.dispose();
    if (this.ownSun) {
      s.remove(this.sun, this.sun.target);
      this.sun.dispose();
    }
    if (this.ownHemi) {
      s.remove(this.hemi);
      this.hemi.dispose();
    }
    s.fog = this.prevFog;
    s.background = this.prevBg;
    if (this.cubeRT) setGfxEnvMaps(null, null);
    if (this.envRT) {
      if (s.environment === this.envRT.texture) s.environment = this.prevEnv;
      this.envRT.dispose();
    }
    if (this.pmrem) s.environmentIntensity = this.prevEnvI;
    this.cubeRT?.dispose();
    this.pmrem?.dispose();
    this.capMesh = null;
    this.capScene = null;
    void _v;
  }
}

/** Cria e liga o ambiente gráfico inteiro do jogo. Ver o cabeçalho deste arquivo e docs/GFX.md. */
export function createEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, o: EnvOptions): Environment {
  return new Env(renderer, scene, camera, o);
}
