/* ============================================================
 *  NOITES DO ACAMPAMENTO — ABERTURA (≈43 s, "Pular" sempre visível; base: src/3d/cine).
 *  Toca na primeira partida nova (sozinho) e pode ser revista pelo menu (playIntro).
 *   1. Fim de tarde dourado: o ônibus amarelo da colônia de férias pela estrada entre
 *      morros e árvores; notinhas musicais saem das janelas (todo mundo cantando).
 *   2. Bem pertinho das janelas: o SEU Bloop de papel e os amigos pulando e cantando.
 *   3. Entardecer: o ônibus chega na clareira da floresta (barracas, troncos, fogueira apagada);
 *      a turma desce pulando. A monitora espera com uma tocha.
 *   4. A monitora acende a fogueira (labaredas, faíscas, luz quente): "Não deixe o fogo apagar!"
 *   5. Noite: estrelas, a turma em volta do fogo; a câmera vai devagar até as árvores
 *      escuras... olhinhos brilhando piscam (as Sombrinhas, fofas-assustadoras).
 *   6. O Bloop ergue a lanterna: os olhinhos se escondem (elas têm medo da luz!).
 *   7. Grua subindo da fogueira até o céu estrelado com a lua → título.
 *  Tudo procedural (árvores do módulo de natureza, modelos do jogo), qualidade por nível.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { detectInitialTier } from '../../../core/quality';
import { music } from '../../../audio';
import { MODES } from '../../../audio/music/player';
import { sfx } from '../../../3d/common/sfx';
import { Forest, GrassField, lerpSplat, naturalSplat, natureQ, natureTick, NL, setSplat, splatAttributes, terrainMaterial, TL } from '../../../3d/nature';
import { createEnvironment, Fire, type Environment } from '../../../3d/gfx';
import { deer, rabbit, type Creature } from '../../../3d/creature';
import { BUS, bus as busBody, chair, chest, tent } from '../../../3d/model/camp';
import { setLod } from '../../../3d/model/level';
import { part } from '../../../3d/model/mb';
import { wheelMesh } from '../../../3d/model/parts';
import type { Tier } from '../../../core/quality';
import { mySpec, npcSpec, PaperChar, specOf } from '../../../3d/paper';
import { introCrew } from '../../../3d/cine/together';
import { Cine, bump, clamp, ease, ease5, glowTex, lerp, registerTheme, seg, TAU, type Stage3D } from '../../../3d/cine';
import { Campfire } from '../../../3d/common/campfire';
import { shadowBodyGeo, treeSpec } from '../models';
import type { TK } from '../world';
import { ic as nIc } from '../icons';

registerTheme({
  id: 'noitesIntro',
  name: 'Noites — Abertura (a viagem)',
  bpm: 100,
  root: 62,
  mode: MODES.major,
  prog: [0, 4, 5, 3],
  seed: 7071,
  db: 0.4,
  parts: [
    { role: 'pad', inst: 'padWarm', vol: 0.7, len: 16, st: { calm: 1, tension: 0.4, victory: 1 } },
    { role: 'arp', inst: 'guitar', vol: 0.8, pat: 'x.x.x.x.x.x.x.x.', order: [0, 1, 2, 1], st: { calm: 1, victory: 1 } },
    { role: 'lead', inst: 'flute', vol: 0.75, oct: 1, dens: 0.45, st: { calm: 1, victory: 1 } },
    { role: 'bass', inst: 'roundBass', vol: 0.8, pat: 'x.......x.......', st: { calm: 1, tension: 0.6, victory: 1 } },
    { role: 'perc', inst: 'clap', vol: 0.5, pat: '....x.......x...', st: { calm: 1, victory: 1 } },
    { role: 'perc', inst: 'shaker', vol: 0.5, pat: '..x...x...x...x.', st: { calm: 0.8, victory: 1 } },
    { role: 'drone', inst: 'padDark', vol: 0.8, len: 32, st: { tension: 1 } },
    { role: 'arp', inst: 'kalimba', vol: 0.6, pat: 'x.....x.....x...', order: [0, 2, 1], st: { tension: 1 } },
    { role: 'perc', inst: 'lowTom', vol: 0.45, pat: 'x.......x.......', st: { tension: 1 } },
    { role: 'pad', inst: 'choir', vol: 0.55, len: 16, st: { victory: 1 } },
    { role: 'bell', inst: 'musicbox', vol: 0.5, oct: 2, len: 2, st: { victory: 1 } },
  ],
});

/* ------------------------------ roteiro (s) ------------------------------ */
const T_WIN = 6.5;
const T_ARRIVE = 12;
const T_LIGHT = 19;
const T_NIGHT = 25.5;
const T_LAMP = 31.5;
const T_UP = 35;
const T_TITLE = 37.2;
const T_END = 43;
/** ônibus: estrada em x, para em x = STOP */
const STOP = 44;
const CAMP = new THREE.Vector3(52, 0, -11);

const ic = (n: string, c = '') => nIc(n, 28, c);
const SUBS = [
  { t: 0.8, end: T_WIN - 0.2, icons: [ic('sun'), ic('car')], text: () => t('noites.i.s1', 'Férias! O ônibus da colônia vai pela estrada...') },
  { t: T_WIN + 0.3, end: T_ARRIVE - 0.2, icons: [ic('people'), ic('heart')], text: () => t('noites.i.s2', '...e a turma toda vai cantando: lá vem o acampamento!') },
  { t: T_ARRIVE + 1.2, end: T_LIGHT - 0.2, icons: [ic('tent'), ic('moon')], text: () => t('noites.i.s3', 'Chegamos! A floresta fica linda ao entardecer.') },
  { t: T_LIGHT + 1.4, end: T_NIGHT - 0.2, icons: [ic('fire'), ic('timer')], text: () => t('noites.i.s4', 'Monitora: "Esta é a nossa fogueira. Não deixe o fogo apagar!"') },
  { t: T_NIGHT + 1.6, end: T_LAMP - 0.1, icons: [ic('moon'), ic('shadow', '#5a3a9a')], text: () => t('noites.i.s5', 'Mas, à noite... tem olhinhos espiando entre as árvores!') },
  { t: T_LAMP + 0.2, end: T_TITLE + 1.2, icons: [ic('lantern'), ic('shadow', '#5a3a9a')], text: () => t('noites.i.s6', 'As Sombrinhas têm medo da luz! Fique pertinho do fogo.') },
];

/* ------------------------------ modelos ------------------------------ */
/** ônibus da colônia (src/3d/model/camp), com a frente em +x; assentos do lado da câmera (+z) */
function busModel(): { g: THREE.Group; wheels: THREE.Object3D[]; seats: THREE.Vector3[] } {
  const g = new THREE.Group();
  const q = part((b) => busBody(b), 60);
  // a porta fica do lado do acampamento (−z do mundo)
  q.rotation.y = Math.PI / 2;
  g.add(q);
  const wheels: THREE.Object3D[] = [];
  for (const z of [BUS.front, BUS.back])
    for (const s of [1, -1]) {
      const hub = new THREE.Group();
      const w = wheelMesh(BUS.wheelR, BUS.wheelW, 0xd8dade, 'truck');
      w.rotation.y = s > 0 ? 0 : Math.PI;
      hub.position.set(s * BUS.track, BUS.wheelR, z);
      hub.add(w);
      q.add(hub);
      wheels.push(hub);
    }
  const seats = [-3.16, -2.3, -1.44, -0.58, 0.28].map((x) => new THREE.Vector3(x + 0.14, 1.27, 0.66));
  return { g, wheels, seats };
}
/* ------------------------------ terreno ------------------------------ */
const sm = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** 0 na estrada e na clareira … 1 no mato */
const wild = (x: number, z: number) => Math.min(sm(5, 17, x < STOP + 8 ? Math.abs(z) : Math.hypot(x - STOP - 8, z)), sm(11, 24, Math.hypot(x - CAMP.x, z - CAMP.z)));
function height(x: number, z: number): number {
  const k = wild(x, z);
  const far = Math.max(0, Math.hypot(x * 0.55, z) - 34);
  const n = Math.sin(x * 0.052 + 1.1) * Math.sin(z * 0.047 - 0.6) + 0.45 * Math.sin(x * 0.13 + z * 0.09);
  // vala rasa na beira da estrada e trilhos das rodas
  const rut = x < STOP + 8 ? -0.05 * Math.exp(-((Math.abs(z) - 1) ** 2) * 9) - 0.22 * Math.exp(-((Math.abs(z) - 4.6) ** 2) * 1.6) : 0;
  return k * (0.9 + n * 1.5 + far * 0.24 * (0.75 + 0.5 * Math.sin(x * 0.021 + 2) * Math.cos(z * 0.017))) + rut;
}
const _w = new Float32Array(NL);
const _g = new THREE.Color();
const _g2 = new THREE.Color();
/** pesos das camadas do chão + cor da grama; devolve quanto de capim nasce ali */
function groundAt(x: number, z: number): number {
  const jag = 0.45 * Math.sin(x * 0.9 + Math.sin(z * 1.7)) + 0.3 * Math.sin(x * 2.3 - z * 1.1);
  const road = x < STOP + 9 ? 1 - sm(2.5, 3.7, Math.abs(z) + jag * 0.6) : 0;
  const camp = 1 - sm(6.2, 9.4, Math.hypot(x - CAMP.x, z - CAMP.z) + jag);
  // passagem do ônibus até a clareira
  const way = (1 - sm(1.2, 2.4, Math.abs(x - 47.5 + z * 0.35) + jag * 0.5)) * (z < 0 && z > -10 ? 1 : 0);
  const path = Math.max(road, camp, way);
  naturalSplat(_w, x, z, { slope: 0.04, wet: 0.35, shade: sm(14, 40, Math.abs(z)) * 0.6 });
  lerpSplat(_w, TL.dirt, path);
  // capim ralo no meio da estrada
  lerpSplat(_w, TL.dryGrass, road * 0.5 * Math.exp(-z * z * 7));
  const n = 0.5 + 0.5 * Math.sin(x * 0.13) * Math.sin(z * 0.11);
  _g.set('#5aa64a').lerp(_g2.set('#3f8a40'), n).lerp(_g2.set('#a88a5a'), path * 0.6);
  return clamp(1 - path * 1.25);
}
function groundMesh(tier: Tier): THREE.Mesh {
  const N = [96, 128, 176, 210][tier];
  const M = Math.round(N * 0.8);
  // malha fechada perto da estrada, larga no horizonte
  const st = (u: number, near: number, far: number) => Math.sign(u) * (Math.abs(u) * near + Math.pow(Math.abs(u), 5) * far);
  const g = new THREE.PlaneGeometry(2, 2, N, M).rotateX(-Math.PI / 2);
  const pa = g.getAttribute('position');
  const col = new Float32Array(pa.count * 3);
  const SP = splatAttributes(g, pa.count);
  for (let i = 0; i < pa.count; i++) {
    const x = 10 + st(pa.getX(i), 92, 330);
    const z = -4 + st(pa.getZ(i), 46, 360);
    pa.setXYZ(i, x, height(x, z), z);
    groundAt(x, z);
    setSplat(SP, i, _w);
    col.set([_g.r, _g.g, _g.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, terrainMaterial({ tier }));
  m.receiveShadow = true;
  return m;
}
function noteTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff';
  x.strokeStyle = '#2a0b5c';
  x.lineWidth = 4;
  x.font = '900 52px sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.strokeText('♪', 32, 34);
  x.fillText('♪', 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** hora do céu ao longo do filme: fim de tarde, poente, noite */
const hourAt = (tt: number) => (tt < T_ARRIVE - 1 ? 16.9 : tt < T_LIGHT + 1 ? lerp(16.9, 17.85, ease(seg(tt, T_ARRIVE - 1, T_LIGHT + 1))) : lerp(17.85, 20.6, ease(seg(tt, T_LIGHT + 1, T_NIGHT + 1.2))));

class NoitesIntro {
  private c: Cine;
  private tier: Tier;
  private env: Environment;
  private forest: Forest;
  private grass: GrassField;
  private fire: Fire;
  private herd: { c: Creature; x: number; z: number; yaw: number; run: number; seen: number }[] = [];
  private st: Stage3D;
  private fireL = new THREE.PointLight('#ff9a40', 0, 26, 1.3);
  private lampL = new THREE.PointLight('#fff2c0', 0, 9, 1.4);
  private bus: ReturnType<typeof busModel>;
  private kids: PaperChar[] = [];
  private hero: PaperChar;
  private boss: PaperChar;
  private notes: THREE.Sprite[] = [];
  private glowT: THREE.CanvasTexture;
  private noteT: THREE.CanvasTexture;
  private shadows: { g: THREE.Group; eyes: THREE.Mesh[]; p: THREE.Vector3; ph: number }[] = [];
  private fireflies: THREE.Points | null = null;
  private beam: THREE.Mesh;
  private cues = new Set<string>();

  constructor(root: HTMLElement) {
    this.tier = detectInitialTier();
    this.c = new Cine({
      id: 'noites',
      root,
      duration: T_END,
      music: 'noitesIntro',
      subs: SUBS,
      vignette: 'rgba(30,10,40,.5)',
      grade: 'saturate(1.06)',
      iconBg: '#fff1d6',
      title: {
        at: T_TITLE,
        text: () => t('noites.name', 'Noites do Acampamento').toUpperCase(),
        tagline: () => t('noites.i.tag', 'Junte lenha, cuide da turma e mantenha o fogo aceso!'),
        colors: ['#fff6c0', '#ffc84a', '#ff7a1a', '#3a1250'],
        top: '14%',
      },
    });
    const tier = this.tier;
    setLod(tier <= 1 ? 1 : 0);
    const st = this.c.stage3d(tier, { fov: 46, far: 900, near: 0.15, shadows: true });
    this.st = st;
    const S = st.scene;
    this.env = createEnvironment(st.r, S, st.cam, { quality: tier, hour: 16.9, weather: 'fair', ground: '#5c6b45', fogBase: 0.0028, weatherParticles: false, sky: { ambientScale: 1.25 } });
    const sun = this.env.sun;
    if (tier >= 2) {
      sun.castShadow = true;
      sun.shadow.mapSize.setScalar(tier >= 3 ? 2048 : 1024);
      sun.shadow.normalBias = 0.04;
      const c = sun.shadow.camera;
      c.left = c.bottom = -24;
      c.right = c.top = 24;
      c.far = 140;
    }
    S.add(this.fireL, this.lampL);
    S.add(groundMesh(tier));
    // mata: a mesma floresta do jogo (perto em malha, longe em cartaz)
    this.forest = new Forest(S, st.r, tier, { models: 8, far: 260, wind: { amp: 0.004, y0: 1, rustle: 0.03, wrap: 0.45 } }).auto(S);
    const sp = [0, 1, 2, 3].map((k) => this.forest.species(treeSpec(k as TK), tier >= 2 ? 2 : 1));
    let s = 11;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const NT = [230, 380, 620, 800][tier];
    const feet: [number, number, number][] = [];
    for (let i = 0, n = 0; i < NT * 4 && n < NT; i++) {
      const x = -110 + r() * 230;
      const z = (r() < 0.5 ? -1 : 1) * (7 + Math.pow(r(), 1.5) * 92) - 4;
      if (Math.abs(z) < 7.5 && x < STOP + 10) continue;
      const dc = Math.hypot(x - CAMP.x, z - CAMP.z);
      if (dc < 13 || Math.hypot(x - STOP, z) < 10) continue;
      // janela para a câmera ver o vale dos dois lados da estrada
      if (z > 0 && z < 24 && x < 36 && r() < 0.75) continue;
      if (feet.some((f) => Math.hypot(f[0] - x, f[1] - z) < 2.4)) continue;
      const near = dc < 34;
      const k = near ? (r() < 0.55 ? 1 : r() < 0.4 ? 2 : 0) : r() < 0.45 ? 0 : r() < 0.55 ? 1 : 3;
      const sc = 1 + r() * 0.75;
      this.forest.plant(sp[k], x, height(x, z) - 0.15, z, { s: sc, rot: r() * TAU, lean: 0 });
      feet.push([x, z, 0.35 * sc]);
      n++;
    }
    this.forest.ready();
    this.grass = new GrassField(S, {
      height,
      cell: (x, z, out) => {
        const k = groundAt(x, z);
        out[0] = _g.r;
        out[1] = _g.g;
        out[2] = _g.b;
        out[3] = 0.9 + 0.25 * Math.sin(x * 0.21 + z * 0.17);
        return k;
      },
    }, natureQ(tier).grass, { width: 1.1, height: 0.95 });
    this.grass.setAnchors(feet);
    // acampamento
    const put = (o: THREE.Object3D, x: number, z: number, ry: number) => {
      o.position.set(CAMP.x + x, height(CAMP.x + x, CAMP.z + z), CAMP.z + z);
      o.rotation.y = ry;
      o.traverse((m) => (m.castShadow = m.receiveShadow = true));
      S.add(o);
    };
    const pit = new Campfire({ level: 2, ring: true, seats: 4, seatR: 2.7, detail: tier > 0 ? 2 : 1 }).group;
    put(pit, 0, 0, 0);
    this.fire = new Fire(this.env.quality, { scale: 1.15, size: 0, particles: this.env.particles, post: this.env.post, seed: 3 });
    this.fire.object.position.copy(CAMP).y += 0.12;
    S.add(this.fire.object);
    this.glowT = glowTex();
    const tents: [number, number, number, number, number][] = [
      [-7.4, -3.2, 0.25, 0xc8553d, 0xf0d9a0],
      [-3.1, -7.6, 0.1, 0x3f7d8c, 0xf2c14e],
      [4.3, -7.2, -0.15, 0xd99a2b, 0x7a3a1c],
      [8.0, -1.0, -0.2, 0x5f8a45, 0xf0e2b8],
    ];
    for (const [x, z, ry, a, b] of tents) put(part((q) => tent(q, a, b)), x, z, ry + Math.atan2(-x, -z));
    put(part((q) => chair(q, 0x3f7d8c)), 3.9, 2.2, -2.3);
    put(part((q) => chair(q, 0xc8553d)), 4.6, 0.9, -1.9);
    put(part((q) => chest(q, { wood: 0x8a5a32, iron: 0x4a4e54, open: 1, full: true })), -4.6, 1.3, 1.9);
    // bichos do mato, olhando o ônibus passar
    const wildlife: [(t: Tier) => Creature, number, number, number][] = [
      [deer, -38, -7.8, 0.9],
      [deer, -33.5, -10.5, 0.2],
      [deer, 2, -8.6, 0.5],
      [rabbit, -24, 5.4, 2.6],
      [rabbit, -20.5, -4.9, 0.3],
      [rabbit, 38, -6.4, 0.8],
    ];
    wildlife.slice(0, tier === 0 ? 3 : 6).forEach(([mk, x, z, yaw]) => {
      const c = mk(tier);
      S.add(c.root);
      this.herd.push({ c, x, z, yaw, run: 0, seen: 0 });
    });
    // ônibus
    this.bus = busModel();
    this.bus.g.traverse((o) => (o.castShadow = o.receiveShadow = true));
    S.add(this.bus.g);
    // turma (o SEU Bloop + amigos) e a monitora
    this.hero = new PaperChar(mySpec(), { radius: 0.42, cell: 128, shadow: true });
    S.add(this.hero.root);
    const friends: [string, string, Record<string, string>][] = [
      ['#8ad8ff', '#3a8aff', { head: 'h_beanie', eyes: 'e_big' }],
      ['#ffb0d8', '#ff5aa8', { head: 'h_bow', face: 'f_freckles' }],
      ['#ffd34a', '#ff8a3a', { head: 'h_cap', eyes: 'e_star' }],
      ['#9ae07a', '#3aa84a', { head: 'h_cat', mouth: 'mo_cat' }],
    ];
    // em grupo, os outros jogadores são a turma do ônibus
    const crew = introCrew();
    for (const [i, [a, b, p]] of friends.entries()) {
      const ch = new PaperChar(crew[i] ? specOf(crew[i].skin, crew[i].avatar) : npcSpec(a, b, p), { radius: 0.38, cell: 96, shadow: true });
      S.add(ch.root);
      this.kids.push(ch);
    }
    this.boss = new PaperChar(npcSpec('#3fae5a', '#ffd34a', { head: 'h_cap', mouth: 'mo_grin', back: 'k_backpack', face: 'f_glasses' }), { radius: 0.55, cell: 128, shadow: true });
    this.boss.setTool('torch', '#ffb040');
    S.add(this.boss.root);
    // notinhas
    this.noteT = noteTex();
    const NN = [6, 8, 12, 14][this.tier] ?? 8;
    for (let i = 0; i < NN; i++) {
      const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.noteT, color: ['#ffffff', '#ffe066', '#ff9ad8', '#9ae8ff'][i % 4], transparent: true, opacity: 0, depthWrite: false }));
      n.userData = { ph: i / NN, seat: i % 5 };
      S.add(n);
      this.notes.push(n);
    }
    // Sombrinhas: corpo escuro + olhos que brilham, atrás das árvores
    const body = shadowBodyGeo(false);
    const bm = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.85 });
    const em = new THREE.MeshBasicMaterial({ color: '#fff27a', fog: false });
    const pm = new THREE.MeshBasicMaterial({ color: '#1a0a2a', fog: false });
    const eyeG = new THREE.SphereGeometry(0.14, 10, 8);
    const spots: [number, number, number][] = [
      [-0.35, 14.5, 0.35],
      [0.15, 15.5, 0.6],
      [0.55, 14, 0.15],
    ];
    for (const [ang, R, hy] of spots) {
      const g = new THREE.Group();
      const bmesh = new THREE.Mesh(body, bm);
      bmesh.scale.setScalar(0.9);
      g.add(bmesh);
      const eyes: THREE.Mesh[] = [];
      for (const sx of [-1, 1]) {
        const e = new THREE.Mesh(eyeG, em);
        e.position.set(sx * 0.17, 0.62, 0.42);
        e.scale.set(1, 1.25, 0.6);
        const p = new THREE.Mesh(eyeG, pm);
        p.scale.setScalar(0.45);
        p.position.set(0, -0.02, 0.09);
        e.add(p);
        g.add(e);
        eyes.push(e);
      }
      const base = Math.atan2(CAMP.z - 30, CAMP.x - 30);
      const a = base + ang;
      const p = new THREE.Vector3(CAMP.x + Math.cos(a) * R, hy, CAMP.z + Math.sin(a) * R);
      g.position.copy(p);
      g.lookAt(CAMP.x, hy, CAMP.z);
      g.visible = false;
      S.add(g);
      this.shadows.push({ g, eyes, p, ph: ang * 3 });
    }
    // vaga-lumes (noite)
    if (this.tier >= 1) {
      const n = [0, 30, 50, 70][this.tier];
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const an = Math.random() * TAU;
        const rr = 6 + Math.random() * 14;
        a.set([CAMP.x + Math.cos(an) * rr, 0.6 + Math.random() * 2.5, CAMP.z + Math.sin(an) * rr], i * 3);
      }
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.BufferAttribute(a, 3));
      this.fireflies = new THREE.Points(fg, new THREE.PointsMaterial({ color: '#d8ff7a', size: 3, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
      S.add(this.fireflies);
    }
    this.beam = new THREE.Mesh(
      new THREE.ConeGeometry(1, 1, 18, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#fff6c0', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    this.beam.visible = false;
    S.add(this.beam);
    this.c.onFrame = (tt, dt) => this.frame(tt, dt);
    this.c.onDispose = () => this.dispose();
    if (location.search.includes('debug')) (window as unknown as { __intro: unknown }).__intro = this;
  }

  play(): Promise<void> {
    return this.c.play();
  }
  private cue(id: string, fn: () => void): void {
    if (this.cues.has(id)) return;
    this.cues.add(id);
    fn();
  }
  /** x do ônibus no tempo tt (freia até parar em STOP) */
  private busX(tt: number): number {
    const v = 7.5;
    const tb = T_ARRIVE + 1.6;
    if (tt < tb - 2) return STOP - v * (tb - 1 - tt);
    const k = clamp((tt - (tb - 2)) / 2);
    return STOP - v * 1 + v * (k - (k * k) / 2) * 2;
  }

  private frame(tt: number, dt: number): void {
    const st = this.st;
    const cam = st.cam;
    natureTick(dt);
    // ---------------- luz / céu ----------------
    const kNight = ease(seg(tt, T_LIGHT + 2, T_NIGHT + 1.5));
    this.env.setTime(hourAt(tt));
    // ---------------- ônibus ----------------
    const bx = this.busX(tt);
    const moving = tt < T_ARRIVE + 1.5;
    const bounce = moving ? Math.abs(Math.sin(tt * 7)) * 0.04 : 0;
    this.bus.g.position.set(bx, bounce, 0);
    this.bus.g.rotation.z = moving ? Math.sin(tt * 3.3) * 0.012 : 0;
    const spd = moving ? 7.5 * (1 - seg(tt, T_ARRIVE - 0.4, T_ARRIVE + 1.6)) : 0;
    for (const w of this.bus.wheels) w.rotation.x += (spd * dt) / BUS.wheelR;
    this.bus.g.updateMatrixWorld();
    // ---------------- bichos ----------------
    for (const h of this.herd) {
      const near = Math.hypot(bx - h.x, h.z) < 11 && tt < T_ARRIVE + 1;
      if (near) h.seen += dt;
      // levanta a cabeça; se o ônibus chega perto, corre para o mato
      h.run += ((near && h.seen > 0.5 ? 1 : 0) - h.run) * Math.min(1, dt * 3);
      const away = h.z < 0 ? Math.PI : 0;
      if (h.run > 0.05) {
        h.yaw += Math.atan2(Math.sin(away - h.yaw), Math.cos(away - h.yaw)) * Math.min(1, dt * 3);
        const v = h.run * 4.2 * dt;
        h.x += Math.sin(h.yaw) * v;
        h.z += Math.cos(h.yaw) * v;
      }
      h.c.act = h.run > 0.1 || Math.hypot(bx - h.x, h.z) < 20 ? 'live' : 'eat';
      h.c.place(h.x, height(h.x, h.z), h.z, h.yaw, dt);
    }
    // ---------------- turma ----------------
    const out = tt >= T_ARRIVE + 2;
    const kids = [this.hero, ...this.kids];
    // lugares em volta do fogo (na noite: de frente para o fogo)
    const ring = (i: number, R = 3.0) => {
      const a = Math.PI + 0.35 + i * 0.6;
      return new THREE.Vector3(CAMP.x + Math.cos(a) * R, 0, CAMP.z + Math.sin(a) * R);
    };
    const door = new THREE.Vector3(1.6, 0, -1.75).applyMatrix4(this.bus.g.matrixWorld).setY(0);
    kids.forEach((ch, i) => {
      const p = new THREE.Vector3();
      let yaw = Math.PI / 2;
      let speed = 0;
      let happy = false;
      let act = -1;
      if (!out) {
        // na janela: pulando e cantando
        p.copy(this.bus.seats[i]).applyMatrix4(this.bus.g.matrixWorld);
        p.y += Math.abs(Math.sin(tt * 6 + i * 1.7)) * 0.16;
        yaw = 0.25 * Math.sin(tt * 2 + i);
        happy = true;
      } else {
        // descem um atrás do outro e correm até os troncos
        const t0 = T_ARRIVE + 2 + i * 0.55;
        const k = seg(tt, t0, t0 + 3.2);
        const goal = ring(i);
        if (tt < t0) p.copy(this.bus.seats[i]).applyMatrix4(this.bus.g.matrixWorld);
        else {
          p.copy(door).lerp(goal, ease(k));
          if (k < 0.15) p.y += bump(k / 0.15) * 0.5;
          speed = k < 1 ? 3 : 0;
          yaw = Math.atan2(goal.x - door.x, goal.z - door.z);
        }
        if (k >= 1) {
          yaw = Math.atan2(CAMP.x - p.x, CAMP.z - p.z);
          happy = tt > T_LIGHT + 0.6 && tt < T_NIGHT;
          if (happy) p.y += Math.abs(Math.sin(tt * 5 + i)) * 0.12;
        }
        // o herói pega a lanterna e mostra para as árvores
        if (i === 0 && tt >= T_LAMP - 1.4) {
          // dá uns passos para as árvores e ergue a lanterna
          const s1 = this.shadows[1].p;
          const d = new THREE.Vector3(s1.x - p.x, 0, s1.z - p.z).normalize();
          const kw = seg(tt, T_LAMP - 1.4, T_LAMP - 0.2);
          p.addScaledVector(d, ease(kw) * 3.4);
          speed = kw < 1 ? 2 : 0;
          yaw = Math.atan2(d.x, d.z);
          act = -1;
          happy = tt > T_LAMP + 1.6;
        }
      }
      ch.root.position.copy(p);
      ch.update(dt, cam, { yaw, speed, act, happy });
    });
    this.hero.setTool(tt >= T_LAMP - 0.4 ? 'lamp' : null, '#ffe680');
    // monitora: espera na clareira com a tocha; acende o fogo
    const bp = new THREE.Vector3(CAMP.x - 1.3, 0, CAMP.z + 1.7);
    let bAct = -1;
    if (tt >= T_LIGHT && tt < T_LIGHT + 0.7) bAct = (tt - T_LIGHT) / 0.7;
    this.boss.root.position.copy(bp);
    this.boss.update(dt, cam, { yaw: tt < T_LIGHT + 0.8 ? Math.atan2(CAMP.x - bp.x, CAMP.z - bp.z) : Math.atan2(cam.position.x - bp.x, cam.position.z - bp.z), speed: 0, act: bAct, happy: tt > T_LIGHT + 1 && tt < T_NIGHT });
    // ---------------- fogo ----------------
    const lit = ease(seg(tt, T_LIGHT + 0.5, T_LIGHT + 1.6));
    const fs = lit * (1 + bump(seg(tt, T_LIGHT + 0.5, T_LIGHT + 1.4)) * 0.6);
    const flick = 1 + Math.sin(tt * 13) * 0.08 + Math.sin(tt * 7.3) * 0.06;
    this.fire.object.visible = lit > 0.01;
    this.fire.size = Math.min(1, fs * 0.62);
    this.fire.dim = 0.5 + kNight * 0.5;
    this.fire.wind.set(0.35, 0.2);
    this.fire.update(dt, cam);
    // rebatida quente nas barracas e na turma (existe em todos os níveis)
    this.fireL.position.copy(CAMP).setY(1.7);
    this.fireL.intensity = lit * (4 + kNight * 9) * flick;
    if (tt >= T_LIGHT + 0.5) this.cue('whoosh', () => {
      sfx.ignite();
      sfx.fire();
      this.c.flash(0.25, '#ffb060');
    });
    // ---------------- lanterna e Sombrinhas ----------------
    const lampOn = tt >= T_LAMP;
    this.lampL.intensity = lampOn ? 2.4 : 0;
    // feixe da lanterna (cone aditivo) apontando para as árvores
    this.beam.visible = lampOn && tt < T_UP;
    if (this.beam.visible) {
      const from = this.hero.root.position.clone().add(new THREE.Vector3(0, 0.75, 0));
      const to = this.shadows[1].p.clone().setY(0.6);
      this.beam.position.copy(from);
      this.beam.lookAt(to);
      const len = Math.min(9, from.distanceTo(to));
      const k = ease(seg(tt, T_LAMP, T_LAMP + 0.3));
      this.beam.scale.set(1.5 * k, 1.5 * k, len);
      (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.16 * k * (0.9 + Math.sin(tt * 20) * 0.1);
    }
    this.lampL.position.copy(this.hero.root.position).add(new THREE.Vector3(0, 1, 0)).lerp(this.shadows[1].p, 0.25);
    this.shadows.forEach((sh, i) => {
      const t0 = T_NIGHT + 2.6 + i * 0.7;
      sh.g.visible = tt >= t0 - 0.3 && tt < T_LAMP + 2.4;
      if (!sh.g.visible) return;
      // espiam de trás da árvore (um passo de lado) e piscam
      const peek = ease(seg(tt, t0, t0 + 0.8)) * (1 - ease(seg(tt, T_LAMP + 0.2 + i * 0.15, T_LAMP + 0.9 + i * 0.15)));
      const side = new THREE.Vector3(Math.sin(sh.ph), 0, Math.cos(sh.ph)).multiplyScalar((1 - peek) * 0.9);
      sh.g.position.copy(sh.p).add(side);
      sh.g.position.y = sh.p.y + Math.sin(tt * 2 + i) * 0.08 - (1 - peek) * 0.4;
      const blink = (tt * 0.9 + i * 0.37) % 1 > 0.94 ? 0.15 : 1;
      const surprised = tt >= T_LAMP ? 1.35 : 1;
      for (const e of sh.eyes) e.scale.set(surprised, 1.25 * blink * peek * surprised + 0.001, 0.6);
    });
    if (tt >= T_NIGHT + 2.6) this.cue('eyes', () => music.setState('tension'));
    if (tt >= T_LAMP) this.cue('lamp', () => sfx.click());
    if (tt >= T_LAMP + 0.6) this.cue('poof', () => {
      music.setState('calm');
      sfx.poof();
    });
    if (tt >= T_TITLE - 0.4) this.cue('vic', () => music.setState('victory'));
    // vaga-lumes
    if (this.fireflies) {
      (this.fireflies.material as THREE.PointsMaterial).opacity = kNight * (0.6 + Math.sin(tt * 3) * 0.3);
      this.fireflies.rotation.y = Math.sin(tt * 0.1) * 0.05;
    }
    // notinhas saindo das janelas
    this.notes.forEach((n, i) => {
      const on = tt < T_ARRIVE + 1.5;
      const u = (n.userData.ph + tt * 0.5) % 1;
      const seat = this.bus.seats[n.userData.seat].clone().applyMatrix4(this.bus.g.matrixWorld);
      n.position.set(seat.x - u * 1.6 + Math.sin(tt * 4 + i) * 0.15, seat.y + 1.0 + u * 1.3, seat.z + 1.0 + u * 0.5);
      n.scale.setScalar(0.5 + bump(u) * 0.2);
      (n.material as THREE.SpriteMaterial).opacity = on ? bump(u) : 0;
    });
    // ---------------- câmera (planos) ----------------
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    if (tt < T_WIN) {
      // 1. travelling lateral do ônibus na estrada, câmera alta descendo
      const k = ease5(seg(tt, 0, T_WIN));
      pos.set(bx + lerp(14, 3, k), lerp(9, 2.6, k), lerp(20, 10.5, k));
      look.set(bx + lerp(-4, 0.5, k), lerp(0, 1.6, k), 0);
    } else if (tt < T_ARRIVE) {
      // 2. pertinho das janelas (a turma cantando)
      const k = ease(seg(tt, T_WIN, T_ARRIVE));
      pos.set(bx + lerp(-3.4, 0.6, k), 2.25, 3.7);
      look.set(bx + lerp(-2.5, -0.5, k), 1.92, 0.4);
    } else if (tt < T_LIGHT) {
      // 3. chegada: plano aberto da clareira, a turma descendo
      const k = ease(seg(tt, T_ARRIVE, T_LIGHT));
      pos.set(lerp(35, 41, k), lerp(7, 3.2, k), lerp(-17, -17.5, k));
      look.set(lerp(46, 51, k), lerp(1.2, 1, k), lerp(-3, -9.5, k));
    } else if (tt < T_NIGHT) {
      // 4. a monitora acende o fogo (meio plano baixo)
      const k = ease(seg(tt, T_LIGHT, T_NIGHT));
      const bpp = this.boss.root.position;
      pos.set(CAMP.x + lerp(2.4, 3.2, k), lerp(1.4, 1.9, k), CAMP.z + lerp(5.4, 6.6, k));
      look.set(lerp(bpp.x + 0.3, CAMP.x, k), lerp(1.1, 1.0, k), lerp(bpp.z - 0.3, CAMP.z - 0.6, k));
    } else if (tt < T_LAMP) {
      // 5. noite: por trás da turma, avançando devagar para as árvores escuras
      const k = ease(seg(tt, T_NIGHT, T_LAMP));
      const s1 = this.shadows[1].p;
      const dir = new THREE.Vector3(s1.x - CAMP.x, 0, s1.z - CAMP.z).normalize();
      pos.copy(CAMP).addScaledVector(dir, lerp(-6, 4.5, k)).add(new THREE.Vector3(-dir.z * 2.6, 0, dir.x * 2.6));
      pos.y = lerp(2.6, 1.4, k);
      look.copy(CAMP).addScaledVector(dir, lerp(6, 14, k));
      look.y = lerp(0.8, 0.9, k);
    } else if (tt < T_UP) {
      // 6. o Bloop com a lanterna, de frente; as Sombrinhas fogem lá atrás
      const k = ease(seg(tt, T_LAMP, T_UP));
      const hp = this.hero.root.position;
      const s1 = this.shadows[1].p;
      const dir = new THREE.Vector3(s1.x - hp.x, 0, s1.z - hp.z).normalize();
      const side = new THREE.Vector3(dir.z, 0, -dir.x);
      pos.copy(hp).addScaledVector(dir, -lerp(2.3, 2.7, k)).addScaledVector(side, 0.7);
      pos.y = lerp(1.75, 1.9, k);
      look.copy(hp).addScaledVector(dir, 7);
      look.y = 0.1;
    } else {
      // 7. grua: da fogueira até o céu estrelado
      const k = ease5(seg(tt, T_UP, T_END - 0.4));
      pos.set(CAMP.x - lerp(5, 14, k), lerp(2, 7.5, k), CAMP.z + lerp(5, 14, k));
      look.set(CAMP.x + lerp(0, 2, k), lerp(1, 5.5, k), CAMP.z + lerp(0, -2, k));
    }
    cam.position.copy(pos);
    cam.lookAt(look);
    cam.rotation.z += Math.sin(tt * 0.8) * 0.004;
    this.forestTick(dt);
    this.env.update(dt);
    this.env.render();
  }

  private forestTick(_dt: number): void {
    const c = this.st.cam.position;
    this.grass.update(c.x, c.y, c.z);
  }

  private dispose(): void {
    this.fire.dispose();
    for (const h of this.herd) h.c.dispose();
    this.grass.dispose();
    this.forest.dispose();
    this.env.dispose();
    this.hero.dispose();
    this.boss.dispose();
    for (const k of this.kids) k.dispose();
    this.glowT.dispose();
    this.noteT.dispose();
  }
}

/** toca a abertura por cima de `root` (resolve no fim, ao Pular ou no voltar) */
export function playIntro(root: HTMLElement): Promise<void> {
  return new NoitesIntro(root).play();
}
