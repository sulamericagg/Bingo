/* ============================================================
 *  JANGADA BLOOP — AMBIENTE num ponto só. Céu, nuvens, luz, névoa e
 *  ÁGUA vêm do módulo gráfico comum (`src/3d/gfx`, guia em docs/GFX.md):
 *
 *    céu/nuvens/luz/névoa ... `createEnvironment` (gfx/env.ts) — hora e clima do jogo entram em `frame()`
 *    água .................. `Water.ocean` (gfx/water.ts) — a MESMA onda boia tudo: `heightAt()` (5 ondas em todo nível)
 *    raso e espuma na praia . mapa de profundidade assado da ilha mais perto (`setIsles`)
 *    espuma em volta ........ esteiras/anéis (`setFoam`: jangada, barcos, chefão)
 *    debaixo d'água ......... `Underwater` (ocean.ts: raios e partículas do mergulho; a névoa azul é do jogo)
 *    fundo aberto ........... `Seabed` (seabed.ts) + `patchSeabed` (cáusticas no chão das ilhas)
 *    plantas ................ `IsleWood` (wood.ts) → módulo comum de natureza
 *    desenho ................ `render()` (nuvens → cena → pós; nunca renderer.render direto)
 *
 *  A abertura (intro/cinematic.ts) ainda usa o céu e o mar antigos de ocean.ts.
 * ============================================================ */
import * as THREE from 'three';
import { createEnvironment, Water, type Environment } from '../../3d/gfx';
import { Underwater } from './ocean';
import { Seabed } from './seabed';

/** hora do jogo (0 = nascer do sol, ~0,77 = pôr do sol, 1 = nascer de novo) → relógio de 24 h do céu */
export function todHour(tod: number): number {
  const D = 0.77;
  return tod < D ? 6 + (tod / D) * 12.5 : (18.5 + ((tod - D) / (1 - D)) * 11.5) % 24;
}

export class JgEnv {
  readonly gfx: Environment;
  readonly water: Water;
  readonly fog: THREE.FogExp2;
  readonly hemi: THREE.HemisphereLight;
  readonly sun: THREE.DirectionalLight;
  readonly uw: Underwater;
  readonly seabed: Seabed;
  private wx = '';
  private isleKey = '';
  constructor(
    renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    cam: THREE.PerspectiveCamera,
    private tier: number,
    shelves: () => { x: number; z: number; r: number }[],
    /** metros de água em (x, z); ≤ 0 = terra (para o raso e a espuma da praia) */
    private depthAt: (x: number, z: number) => number,
  ) {
    this.fog = new THREE.FogExp2('#bfe8ff', 0.0036);
    scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight('#e0f4ff', '#2a6a8a', 1.2);
    this.sun = new THREE.DirectionalLight('#fff4e0', 1.5);
    if (tier >= 3) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(1024, 1024);
      const s = this.sun.shadow.camera;
      s.left = s.bottom = -14;
      s.right = s.top = 14;
      s.near = 1;
      s.far = 90;
    }
    scene.add(this.hemi, this.sun, this.sun.target);
    // chuva/respingo do jogo continuam sendo os da Jangada: as partículas do gfx ficam desligadas aqui
    this.gfx = createEnvironment(renderer, scene, cam, { quality: tier, preset: 'ocean', sun: this.sun, hemi: this.hemi, sunDistance: 60, particles: false, weatherParticles: false, fogBase: 0.0034 });
    // 5 ondas em todo nível: a física (boiar) é igual no tablet fraco e no forte
    this.water = Water.ocean(this.gfx.quality, this.gfx.sky, { look: 'sea', waves: Math.max(5, this.gfx.quality.waterWaves), depth: 11, shore: 0.7 });
    scene.add(this.water.mesh);
    this.uw = new Underwater(tier);
    scene.add(this.uw.group);
    // fundo do mar (areia, pedras, algas): debaixo d'água nada de "vazio" embaixo das ilhas
    this.seabed = new Seabed(tier, shelves);
    scene.add(this.seabed.mesh);
  }
  /** altura do mar em (x, z): a mesma conta do desenho */
  heightAt(x: number, z: number): number {
    return this.water.heightAt(x, z);
  }
  /** altura do mar como ESTA tela desenha (todas as ondas): só para efeito de câmera, nunca para física */
  surfaceAt = (x: number, z: number): number => this.water.sampleAt(x, z, this._ws, true).y;
  private _ws = { y: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0, foam: 0 };
  /**
   * Jangada assentada na água: até 4 retângulos de piso viram máscaras de casco — dentro deles o mar não é desenhado
   * (por baixo se vê o fundo da jangada, não a superfície passando por dentro; onda alta não "invade" o convés por desenho)
   * e na beirada de fora fica um filete de espuma. `rects` = [x0, z0, x1, z1, recuo −x, +x, −z, +z] em metros da jangada.
   */
  private deck: ReturnType<Water['addDeckMask']> | null = null;
  /** planta da jangada (grade de células de `cell` m, `n`×`n`, a célula (0,0) da jangada no meio): `on` diz onde há piso.
   *  A água comum não é desenhada dentro da planta e DESCE em volta até logo abaixo do convés: onda nenhuma lava o piso. */
  raftDeck(matrix: THREE.Matrix4, cell: number, n: number, sinkY: number, on: ((cx: number, cz: number) => boolean) | null): void {
    const h = (n - 1) / 2;
    this.deck ??= this.water.addDeckMask({ cols: n, rows: n, cell, origin: [-(h + 0.5) * cell, -(h + 0.5) * cell], bottom: -0.7, top: 1.6, sink: sinkY, reach: 1.6, foam: 0.5 });
    if (on) this.deck.setCells((c, r) => on(c - h, r - h));
    this.deck.sink = sinkY;
    this.deck.matrix.copy(matrix);
  }
  /** casco de barco (até 2 ao mesmo tempo): sem mar por dentro. `half` = [meia largura, meio comprimento, bico da proa 0–1, bico da popa 0–1] */
  private boatMasks: (ReturnType<Water['addHullMask']> | undefined)[] = [];
  boatHull(i: number, obj: THREE.Object3D | null, half: [number, number, number, number] | null): void {
    let m = this.boatMasks[i];
    if (!obj || !half) {
      if (m) m.enabled = false;
      return;
    }
    m ??= this.boatMasks[i] = this.water.addHullMask({ half: [1, 0.6, 1], power: 3, offset: [0, -0.15, 0], taper: [0.85, 0.25], sink: -0.06, reach: 0.9 });
    m.enabled = true;
    obj.updateMatrixWorld();
    m.matrix.copy(obj.matrixWorld);
    // do fundo do casco até acima da borda: onda nenhuma é desenhada dentro do barco, e a água em volta não passa da borda
    m.half.set(half[0], 0.6, half[1]);
    m.offset.set(0, -0.15, 0);
    m.taper.set(half[2], half[3]);
  }
  /** relógio das ondas (antes da física do quadro) */
  waves(time: number, amp: number, offX: number, offZ: number): void {
    this.water.time = time;
    this.water.amplitude = amp;
    this.water.offset.set(offX, offZ);
  }
  /** hora e clima do jogo → céu, luzes e névoa (o jogo ainda pode escurecer caverna / azular o mergulho depois) */
  frame(dt: number, tod: number, storm: number, flash: number): void {
    const sky = this.gfx.sky;
    sky.hour = todHour(tod);
    const wx = storm < 0.08 ? 'fair' : storm < 0.4 ? 'cloudy' : storm < 0.75 ? 'rain' : 'storm';
    if (wx !== this.wx) {
      // sem chuva de partículas do gfx: a da Jangada já cai
      this.gfx.setWeather(wx, this.wx ? 9 : 0);
      this.wx = wx;
    }
    if (flash > 0.9) sky.flash(1);
    this.gfx.update(dt);
  }
  /** céu some debaixo d'água (lá embaixo é a névoa azul do jogo) */
  set skyVisible(v: boolean) {
    this.gfx.sky.mesh.visible = v;
  }
  /** água do quadro; `under` = câmera mergulhada (o lado de baixo usa a névoa do mergulho) */
  waterFrame(cam: THREE.Camera, under: boolean): void {
    this.water.update(0, cam, this.fog.density);
    const u0 = this.water.material.uniforms;
    // de noite o mar não pode brilhar mais que o céu: luz do mar um pouco abaixo da do módulo
    const n = this.gfx.sky.light.night;
    if (n > 0) {
      (u0.uAmbCol.value as THREE.Color).multiplyScalar(1 - 0.5 * n);
      (u0.uSunCol.value as THREE.Color).multiplyScalar(1 - 0.3 * n);
    }
    if (under) {
      const u = this.water.material.uniforms;
      (u.uFog.value as THREE.Color).copy(this.fog.color);
      u.uFogD.value = this.fog.density;
    }
  }
  /** ilhas por perto (a 1ª é a mais próxima): assa o raso/espuma da praia quando ela muda */
  setIsles(list: { x: number; z: number; r: number }[], cx: number, cz: number): void {
    const i = list[0];
    if (!i || Math.hypot(i.x - cx, i.z - cz) - i.r > 320) return;
    const key = `${Math.round(i.x)}|${Math.round(i.z)}|${Math.round(i.r)}`;
    if (key === this.isleKey) return;
    this.isleKey = key;
    const h = i.r * 1.25 + 78;
    this.water.setDepth(this.depthAt, { x0: i.x - h, z0: i.z - h, x1: i.x + h, z1: i.z + h }, this.tier <= 0 ? 96 : 160);
    // praia: mar manso perto da ilha e a onda que sobe na areia, molha e volta (água comum; a areia reage com `beachWet`)
    this.water.setCalm(i.x, i.z, i.r * 0.9, i.r + 26);
    this.water.setBeach(0.22, 7);
  }
  /** espuma em volta do que toca a água: [x, z, raio, força] (até 8) */
  setFoam(list: [number, number, number, number][]): void {
    this.water.setWakes(list.slice(0, 8));
  }
  /** cor de dentro d'água — a MESMA para onde o lado de baixo do mar some (sem risca no horizonte do mergulho) */
  underColor(out: THREE.Color): THREE.Color {
    const u = this.water.material.uniforms;
    const a = u.uAmbCol.value as THREE.Color;
    const s = u.uSunCol.value as THREE.Color;
    const d = u.uDeep.value as THREE.Color;
    return out.setRGB(d.r * (a.r * 0.5 + s.r * 0.2), d.g * (a.g * 0.5 + s.g * 0.2), d.b * (a.b * 0.5 + s.b * 0.2));
  }
  /** cor do brilho na água (sol de dia, lua de noite), para o menisco e as gotas na lente */
  get glint(): THREE.Color {
    const L = this.gfx.sky.light;
    return this._glint.setRGB(1, 1, 1).lerp(L.sunColor, 0.35).multiplyScalar(0.95 - 0.5 * L.night);
  }
  private _glint = new THREE.Color();
  render(): void {
    this.gfx.render();
  }
  stats(): { calls: number; triangles: number; passes: number } {
    const s = this.gfx.stats();
    return { calls: s.calls, triangles: s.triangles, passes: s.passes };
  }
  dispose(): void {
    this.water.dispose();
    this.uw.dispose();
    this.seabed.dispose();
    this.gfx.dispose();
    this.scene.remove(this.hemi, this.sun, this.sun.target);
  }
}
