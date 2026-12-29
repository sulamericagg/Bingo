/* ============================================================
 *  SOBREVIVA AOS DESASTRES — MODO 3D (three.js + cannon-es).
 *  Vila numa ilha (town.ts: ruas, lotes, praça, morro) com casas PRÉ-MOLDADAS destrutíveis (prefab.ts:
 *  peças com HP, apoio e física), torres que desabam em blocos, caixas; mesmas regras do 2D (scenarios.ts): terremoto, enchente,
 *  tsunami, tornado, chuva de meteoros, vulcão, nevasca (avalanche) e tempestade de raios.
 *
 *  Física do Bloop: controlador próprio contra caixas (AABB) estáticas e as caixas atuais dos corpos
 *  do cannon — eixo por eixo, subpassos de 1/120 s, chão com tolerância, degrau automático, coyote,
 *  buffer de pulo, altura variável, escadas, rampas e plataformas de mão única. Os escombros são
 *  corpos do cannon (com orçamento por nível de qualidade).
 * ============================================================ */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { prepLabel } from '../hud';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { t } from '../../../i18n';
import { save } from '../../../core/storage';
import { addCoins } from '../../../core/economy';
import { audio } from '../../../core/audio';
import { tap, success } from '../../../core/haptics';
import { QualityGovernor, type QualitySettings, type Tier } from '../../../core/quality';
import { reportRun, type MiniGameHandle } from '../../../hub/registry';
import { SKINS, type Skin } from '../../../game/skins';
// PAPER: Bloops 2D de papel (src/3d/paper; chave PAPER_GAMES.disaster)
import { mySpec, PaperChar, paperOn, specOf } from '../../../3d/paper';
import { bindButton, createJoystick, createLook, isSolo, type BoundButton, type Joystick, type LookDrag } from '../../../ui/touch';
import { bigMoment, clearNotify, resetNotifyTop, setNotifyTop } from '../../../ui/notify';
import { icon } from '../../../ui/icons';
import { DISASTERS, MAPS, mulberry, type DisasterId, type MapId, type Scenario } from '../scenarios';
import { buildScenario, drawNext, entries, entryByKey, HAZARDS, loadPedia, markSeen, starsFor, type DzEntry, type Tune } from '../catalog';
import { showRoulette, openPedia } from '../roulette';
import { criaFunil, type Funil } from './funil';
import { Extra3D, softSprite } from './extra3d';
import { lavaMaterial, volcanoGeometry, wetState, woodTex, type Emitter, type Environment, type WetState } from '../../../3d/gfx';
import { Env3D, boxUV, biomeOf, caixoteGeo, facadeTex } from './env3d';
import { clearModels, Kit, type KBox, type Rig } from '../../../3d/break';
import { buildCidade, type Cidade } from './cidade';
import { Fire } from '../../../3d/gfx/fire';
import { soloOf } from './solo';
import { buildVila } from './casas';
import type { Nav } from './nav';
import { Prefab } from './prefab';
import { planTown, type TownPlan } from './town';
import { dzEntryIcon, dzIcon, type DzIcon } from '../icons';
import { Abertura } from './abertura';
import { CamView } from '../../../3d/camview';
import { FpCamera, FpController, fpTuning } from '../../../3d/fpkit';
import { intensityOf, loadMode, isFluidD, type DzMode } from '../tuning';
import { FIT } from '../scenarios';

/* ------------------------------ constantes ------------------------------ */

export const ISLAND_R = 34;
export const GRAV = 24;
const JUMP_V = 8.4; // ~1,45 m de pulo
export const RUN = 5.6;
const CLIMB = 3.4;
const COYOTE = 0.1;
const JUMP_BUFFER = 0.12;
const MIN_HOLD = 0.09;
export const PR = 0.34; // meia-largura do Bloop (colisão)
export const PH = 1.1; // altura do Bloop (colisão)
const STEP = 1 / 120;
const MAX_FRAME = 0.1;
const MAX_SUB = 12;
const BODY_BUDGET = [26, 44, 70, 110];
const LS_KEY = 'bo-disaster3d';
const BOT_NAMES = ['Pipoca', 'Jujuba', 'Tico', 'Nina', 'Biscoito', 'Lulu', 'Zeca', 'Mimi', 'Tuca', 'Fofura'];

export type Phase = 'intro' | 'prepare' | 'warn' | 'disaster' | 'end';
export type FluidKind = 'water' | 'lava' | 'goo' | 'snow';
/**
 * Perfil da frente da onda, de trás para a frente: [x à frente da linha (m), altura, espuma/calor].
 * Altura ≥ 0: fração da crista acima do nível do fluido; < 0: −(fração da altura total a partir do chão).
 */
const FRONT_NP = 16;
/** x em metros para uma onda de ~4,5 m (a partir da crista o x escala com a altura da onda) */
const FRONT_WATER: [number, number, number][] = [
  [-9.0, 0.0, 0.0],
  [-7.0, 0.08, 0.0],
  [-3.6, 0.45, 0.05],
  [-1.8, 0.85, 0.25],
  [-0.5, 1.0, 0.7], // crista
  [0.7, 0.96, 1.0], // lábio saindo para a frente
  [1.7, -0.86, 1.0], // lábio curvando para baixo
  [2.15, -0.64, 1.0], // ponta do lábio: lâmina que cai
  [1.85, -0.6, 0.55], // por baixo do lábio
  [0.9, -0.72, 0.12], // teto do tubo
  [0.15, -0.48, 0.04], // fundo do tubo (face côncava)
  [0.5, -0.26, 0.1],
  [1.5, -0.1, 0.6], // pé da face
  [2.8, -0.15, 1.0], // rolo de espuma (ferve)
  [4.4, -0.05, 1.0], // espuma se espalhando
  [6.6, -0.001, 0.85], // lâmina que corre no chão
];
/** lava, neve, gosma: frente grossa que embarriga e rola, sem lábio */
const FRONT_THICK: [number, number, number][] = [
  [-8.0, 0.0, 0.0],
  [-5.0, 0.15, 0.0],
  [-3.0, 0.5, 0.05],
  [-1.6, 0.85, 0.12],
  [-0.6, 1.0, 0.0],
  [0.2, 0.9, 0.08],
  [0.6, -0.88, 0.1],
  [0.75, -0.72, 0.18],
  [1.05, -0.5, 0.3],
  [1.1, -0.4, 0.38],
  [1.1, -0.3, 0.45],
  [1.0, -0.14, 0.6], // pé incandescente
  [0.95, -0.09, 0.6],
  [0.9, -0.05, 0.6],
  [0.85, -0.01, 0.5],
  [0.8, -0.001, 0.3],
];

const FLOT_ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _fM = new THREE.Matrix4();
const _fQ = new THREE.Quaternion();
const _fE = new THREE.Euler();
const _fP = new THREE.Vector3();
const _fS = new THREE.Vector3();

export interface Box {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  /** só colide caindo por cima */
  oneWay?: boolean;
  /** chão da ilha (some em cima de um buraco aberto) */
  ground?: boolean;
}
/** marca do golpe: malha fina que se dobra no relevo; sombra que cresce + borda tracejada */
function strikeMark(): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  const [A, B] = [30, 6];
  const uv: number[] = [0, 0];
  const ix: number[] = [];
  for (let j = 1; j <= B; j++)
    for (let i = 0; i < A; i++) {
      uv.push((Math.cos((i / A) * Math.PI * 2) * j) / B, (Math.sin((i / A) * Math.PI * 2) * j) / B);
      const n = (i + 1) % A;
      if (j === 1) ix.push(0, 1 + n, 1 + i);
      else {
        const [a, b] = [1 + (j - 2) * A, 1 + (j - 1) * A];
        ix.push(a + i, a + n, b + i, a + n, b + n, b + i);
      }
    }
  g.setIndex(ix);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((uv.length / 2) * 3), 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { uC: { value: new THREE.Color(0xff3355) }, uK: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uK; uniform float uT;
void main(){
  float r = length(vU);
  float sh = mix(0.2, 0.86, uK * uK);
  float s = (1.0 - smoothstep(sh * 0.55, sh, r)) * mix(0.35, 0.72, uK);
  float a = atan(vU.y, vU.x) / 6.2831853;
  float d = smoothstep(0.42, 0.5, abs(fract(a * 14.0 + uT * 0.12) - 0.5) + 0.12);
  float g = smoothstep(0.86, 0.885, r) * (1.0 - smoothstep(0.955, 0.985, r)) * (1.0 - d) * (0.55 + 0.45 * uK * abs(sin(uT * 9.0)));
  float al = max(s, g);
  if (al < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.015), uC, g / max(al, 0.001) * step(0.05, g)), al);
}`,
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = 1;
  return o;
}
/** pedra lascada */
function boulder(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.7, 3);
  const P = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const cut = Array.from({ length: 11 }, (_, i) => new THREE.Vector3(Math.sin(i * 2.4) * Math.cos(i * 1.1), Math.sin(i * 1.7 + 1), Math.cos(i * 2.4 + i)).normalize());
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    for (const c of cut) {
      const d = v.dot(c) - 0.54;
      if (d > 0) v.addScaledVector(c, -d * 0.92);
    }
    v.multiplyScalar(1 + 0.05 * Math.sin(v.x * 17 + v.y * 9) * Math.sin(v.z * 13));
    P.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
export interface Ramp {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** altura no começo e no fim do eixo (x por padrão) */
  h0: number;
  h1: number;
  axis?: 'x' | 'z';
  off?: boolean;
  part?: number;
}
/** escada de mão: os degraus ficam FORA do beiral, com o vão livre até em cima */
export interface Ladder {
  /** pé da escada (plano dos degraus) */
  x: number;
  z: number;
  /** para onde quem sobe fica (normal, unitária) */
  nx: number;
  nz: number;
  /** meia-largura */
  hw: number;
  y0: number;
  /** piso de chegada */
  y1: number;
}
/** uma subida do mapa (escada, rampa, degraus): o robô de prova percorre todas (scripts/qa/subidas3d.mjs) */
export interface Climb {
  name: string;
  /** pontos do caminho, do pé até a chegada (y do piso) */
  path: { x: number; y: number; z: number }[];
}
export interface House {
  /** telhado (malha própria + caixas de colisão): o tornado arranca */
  roof: THREE.Mesh | null;
  roofBoxes: Box[];
  ripped: boolean;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** interior (abrigo do tornado) */
  inner: Box;
  ladder: Ladder | null;
  /** de que lado (x) fica a escada: -1 / 1 */
  side: number;
}
export interface Ctl {
  mx: number;
  mz: number;
  /** apertou pular (borda) */
  tap: boolean;
  /** segurando pular */
  j: boolean;
}
export interface Bot {
  tx: number;
  tz: number;
  /** alvo exige subir (telhado/morro) */
  high: boolean;
  house: number;
  think: number;
  lazy: number;
  skill: number;
  stuckT: number;
  /** altura do alvo e rota (mapas com caminhos) */
  ty?: number;
  path?: number[];
  navK?: string;
  navT?: number;
  /** segundos até poder trocar de lugar de novo por causa de prédio rangendo */
  fuga?: number;
  stuck: number;
  sx: number;
  sz: number;
}
export interface P3 {
  /** bloco caindo/plataforma em que está pisando */
  rig?: Rig | null;
  rigged?: boolean;
  /** nadando (água): fôlego 0..1 */
  swim: boolean;
  air: number;
  /** tempo parado (golpes miram mais em quem não se mexe) */
  idle: number;
  burn: number;
  hit: number;
  /** corpo mole: tempo restante, giro no plano da tela e velocidade do giro */
  mole: number;
  roll: number;
  om: number;
  name: string;
  self: boolean;
  bot: Bot | null;
  pos: THREE.Vector3; // pés
  vel: THREE.Vector3;
  onGround: boolean;
  wasGround: boolean;
  coyote: number;
  jbuf: number;
  jhold: number;
  jumpHeld: boolean;
  climbing: boolean;
  /** passando da escada para o piso de cima (s) e a direção */
  mount?: number;
  mdx?: number;
  mdz?: number;
  alive: boolean;
  outT: number;
  /** o que eliminou */
  why?: string;
  sq: number;
  face: number;
  ctl: Ctl;
  mesh: THREE.Group;
  bodyMesh: THREE.Mesh;
  bonk: number;
  /** atingido por pedaço de casa (s) */
  chunk?: number;
  /** PAPER: personagem 2D (null = esfera 3D) */
  paper: PaperChar | null;
  /** medidor de calor/frio (0..1) */
  meter: number;
}
export interface Strike {
  moved?: boolean;
  on: boolean;
  kind: 'meteor' | 'bolt' | 'bomb' | 'drop' | 'debris' | 'rock';
  x: number;
  z: number;
  y: number;
  t: number;
  T: number;
  r: number;
  ring: THREE.Mesh;
  rock: THREE.Mesh;
  sx: number;
  sy: number;
  sz: number;
}
export interface Dyn {
  body: CANNON.Body;
  mesh: THREE.Mesh;
  heavy: boolean;
}

interface Progress {
  next: number;
  best: number;
  played: number;
}
function loadProgress(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
    return { next: p.next | 0 || 1, best: p.best | 0, played: p.played | 0 };
  } catch {
    return { next: 1, best: 0, played: 0 };
  }
}
function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(p));
  } catch {
    /* */
  }
}

const CSS = `
.d3-root{position:fixed;inset:0;overflow:hidden;background:#0e1a33;touch-action:none;user-select:none;-webkit-user-select:none;font-family:'Fredoka',system-ui,sans-serif;color:#fff}
.d3-hint{position:absolute;left:50%;top:calc(max(8px,env(safe-area-inset-top)) + 58px);transform:translate(-50%,-4px);max-width:min(62vw,460px);padding:4px 11px;border-radius:9px;background:rgba(14,18,30,.62);font-weight:500;font-size:13px;line-height:1.2;text-align:center;pointer-events:none;opacity:0;transition:opacity .18s,transform .18s;z-index:4}
.d3-hint.on{opacity:1;transform:translate(-50%,0)}
.d3-hint.low{top:calc(max(8px,env(safe-area-inset-top)) + 166px)}
.d3-hint.alert{background:rgba(150,30,36,.82);font-weight:600}
.d3-hint.good{background:rgba(24,104,64,.82)}
.d3-air.heat i{background:linear-gradient(90deg,#ffd23f,#ff6a1e)}
.d3-air.cold i{background:linear-gradient(90deg,#d8f4ff,#5ac8ff)}
.d3-root canvas.d3-cv{position:absolute;left:0;top:0;right:0;bottom:0;display:block;width:100%!important;height:100%!important;max-width:none!important}
.d3-cine{position:absolute;left:0;right:0;height:0;background:#05040c;pointer-events:none;transition:height .7s ease}
.d3-cine.t{top:0}.d3-cine.b{bottom:0}
.d3-root.cine .d3-cine{height:7.5vh}
.d3-vig{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .9s;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 52%,rgba(40,0,16,.5) 100%)}
.d3-root.cine .d3-vig{opacity:1}
.d3-fade{position:absolute;inset:0;pointer-events:none;background:#24314a;opacity:0;transition:opacity .16s linear;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#fff}
.d3-fade .ico{width:64px;height:64px}
.d3-fade b{font-weight:600;font-size:20px}
.d3-fade span{font-size:13px;opacity:.9;max-width:70vw;text-align:center}
.d3-fade.on{opacity:1}
.d3-hud{position:absolute;inset:0;pointer-events:none}
.d3-top{position:absolute;left:0;right:0;top:0;padding:max(8px,env(safe-area-inset-top)) var(--edge-r,10px) 0 var(--edge-l,10px);display:flex;align-items:flex-start;gap:8px}
.d3-btn{pointer-events:auto;border:0;cursor:pointer;font:inherit;color:#fff;background:rgba(14,18,30,.5);border-radius:11px;display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;touch-action:none}
.d3-mid{flex:0 1 auto;display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0;max-width:calc(50% - 82px)}
.d3-sp{flex:1}
.d3-scn{background:rgba(14,18,30,.5);border-radius:7px;padding:2px 8px;font-size:11.5px;font-weight:500;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d3-phase{display:flex;align-items:center;gap:6px;background:rgba(150,52,28,.78);border-radius:8px;padding:2px 9px;font-weight:500;font-size:13px}
.d3-phase.calm{background:rgba(14,18,30,.62)}
.d3-phase .ico{width:22px;height:22px}
.d3-phase .pl:empty{display:none}
.d3-phase .pl{white-space:nowrap}
.d3-phase b{font-size:15px;font-weight:600;min-width:1.4em;text-align:right}
.d3-right{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.d3-chip[hidden]{display:none}
.d3-chip{background:rgba(14,18,30,.5);border-radius:7px;padding:2px 7px;font-weight:600;font-size:12.5px;display:flex;align-items:center;gap:4px}
.d3-jump{position:absolute;right:calc(var(--edge-r,14px) + 6px);bottom:calc(max(var(--edge-b,14px),var(--safe-bot,0px)) + 14px);width:86px;height:86px;border-radius:50%;background:rgba(14,18,30,.32);border:1.5px solid rgba(255,255,255,.55);display:flex;align-items:center;justify-content:center;pointer-events:auto;touch-action:none}
.d3-jump.tc-pressed{background:rgba(255,176,58,.6);transform:scale(.94)}
.d3-jump .ico{width:40px;height:40px}
.d3-root.lefty .d3-jump{right:auto;left:calc(var(--edge-l,14px) + 6px)}
.d3-warn{position:absolute;left:50%;top:calc(max(8px,env(safe-area-inset-top)) + 96px);transform:translate(-50%,-6px) scale(.9);display:flex;align-items:center;gap:10px;padding:4px 13px 4px 8px;border-radius:11px;background:rgba(128,26,32,.8);opacity:0;transition:opacity .15s,transform .15s}
.d3-warn.on{opacity:1;transform:translate(-50%,0) scale(1)}
.d3-warn .di .ico{width:40px;height:40px}
.d3-warn b{font-size:30px;font-weight:600;line-height:1;color:#ffe28a;min-width:.7em;text-align:center}
.d3-warn .safe .ico{width:32px;height:32px}
.d3-dir{display:none;width:40px;height:40px;align-items:center;justify-content:center;border-radius:50%;background:rgba(255,255,255,.18)}
.d3-dir.on{display:flex}
.d3-dir .ar{display:flex;filter:hue-rotate(-125deg) saturate(1.6)}
.d3-dir .ar .ico{width:32px;height:32px}
.d3-out{position:absolute;left:50%;bottom:calc(max(var(--edge-b,14px),var(--safe-bot,0px)) + 120px);transform:translateX(-50%);opacity:0;transition:opacity .2s}
.d3-out.on{opacity:.9}.d3-out .ico{width:54px;height:54px}
.d3-cam{pointer-events:auto;width:44px;height:44px}
.d3-air{position:absolute;left:50%;top:58%;width:84px;height:7px;margin-left:-42px;border-radius:4px;background:rgba(14,18,30,.6);display:none;overflow:hidden}
.d3-air.on{display:block}.d3-air i{display:block;height:100%;background:#5ac8ff;border-radius:6px}
.d3-air.low i{background:#ff3355;animation:d3blink .3s steps(2) infinite}
@keyframes d3blink{50%{opacity:.4}}
.d3-edge{position:absolute;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;display:none;pointer-events:none}
.d3-edge.on{display:block}
.d3-edge .ar{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.d3-edge .ic{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;background:rgba(128,26,32,.8);border:1.5px solid rgba(255,255,255,.8);display:flex;align-items:center;justify-content:center}
.d3-edge .ic .ico{width:30px;height:30px}


.d3-modal{position:absolute;inset:0;background:rgba(10,8,30,.6);display:flex;align-items:center;justify-content:center;pointer-events:auto}
.d3-panel{background:rgba(22,29,46,.96);border-radius:16px;padding:16px;width:min(88vw,340px);text-align:center;display:flex;flex-direction:column;gap:8px}
.d3-big{font:inherit;font-weight:600;font-size:15px;border:0;border-radius:10px;padding:10px;cursor:pointer;color:#241a08;background:#f5c04e;display:flex;align-items:center;justify-content:center;gap:6px}
.d3-big.alt{color:#fff;background:rgba(255,255,255,.14)}
@media (orientation:landscape) and (max-height:500px){.d3-jump{width:72px;height:72px}.d3-hint{top:calc(max(6px,env(safe-area-inset-top)) + 52px);font-size:13px}.d3-hint.low{top:calc(max(6px,env(safe-area-inset-top)) + 140px)}.d3-warn{top:calc(max(6px,env(safe-area-inset-top)) + 84px);padding:3px 12px 3px 8px}.d3-warn .di .ico{width:34px;height:34px}.d3-warn b{font-size:26px}}
`;
let cssDone = false;

/* ------------------------------ jogo ------------------------------ */

export class Disaster3D implements MiniGameHandle {
  root: HTMLElement;
  exitCb: () => void;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1400);
  env!: Env3D;
  /** casas pré-moldadas destrutíveis (prefab.ts) e a planta da vila (town.ts) */
  prefab!: Prefab;
  town: TownPlan | null = null;
  sun: THREE.DirectionalLight;
  world = new CANNON.World({ gravity: new CANNON.Vec3(0, -GRAV, 0) });
  gov: QualityGovernor;
  q: QualitySettings;
  tier: Tier;
  level = new THREE.Group();
  /** mapas novos: estruturas com apoio de verdade (src/3d/break) no lugar das casas pré-moldadas */
  kit: Kit | null = null;
  nav: Nav | null = null;
  get obra(): Pick<Kit, 'blowRoof' | 'blast' | 'wave' | 'quake' | 'wind' | 'vortex' | 'wallsLeft' | 'hitsAt'> {
    return this.kit ?? this.prefab;
  }
  private nearA: KBox[] = [];
  private nearB: KBox[] = [];
  private nearC: KBox[] = [];
  /** caixas que podem tocar (x,z) ± r */
  near(x: number, z: number, r: number, buf: KBox[]): readonly Box[] {
    return this.kit ? this.kit.grid.near(x, z, r, buf) : this.statics;
  }
  statics: Box[] = [];
  ramps: Ramp[] = [];
  ladders: Ladder[] = [];
  climbs: Climb[] = [];
  houses: House[] = [];
  dyn: Dyn[] = [];
  dynBoxes: Box[] = [];
  openSpots: { x: number; z: number }[] = [];
  highSpots: { x: number; z: number; y: number; house: number }[] = [];
  players: P3[] = [];
  me!: P3;
  sc!: Scenario;
  phase: Phase = 'intro';
  phaseT = 0;
  phaseDur = 2;
  dIndex = 0;
  roundT = 0;
  time = 0;
  progress = loadProgress();
  /** desastre do catálogo (Desastrepédia) e próximo forçado (dev/banco/screenshots) */
  entry!: DzEntry;
  isNew = false;
  forced: Scenario | null = null;
  rouletteClose: (() => void) | null = null;
  ex!: Extra3D;
  /** direção para o sol (sombra do calor) */
  sunDir = new THREE.Vector3(0.45, 0.8, 0.32).normalize();
  hintEl!: HTMLElement;
  hintT = 0;
  hintPri = 0;
  streak = 0;
  sessionRounds = 0;
  sessionCoins = 0;
  rng = mulberry(1);
  // desastres
  active = new Set<DisasterId>();
  fluid: { kind: FluidKind; level: number; target: number; rate: number; front: number; dir: number; speed: number; base: number } | null = null;
  fluidMesh: THREE.Mesh;
  fluidMat: THREE.MeshStandardMaterial;
  baseMesh: THREE.Mesh;
  sea: THREE.Mesh;
  quake = 0;
  wind = 0;
  windDir = 1;
  tornado = { on: false, x: 0, z: 0, vx: 0, vz: 0, r: 2.6, side: 0 };
  tornadoMesh: THREE.Group;
  private funil!: Funil;
  /** funil de partículas do tornado */
  tnPts!: THREE.Points;
  tnH!: Float32Array;
  tnA!: Float32Array;
  tnDebris: THREE.Mesh[] = [];
  /** superfície do fluido: malha com ondas e espuma (cores por vértice) */
  fluidTop!: THREE.Mesh;
  fluidSeg = 32;
  frontNZ = 40;
  private sprayT = 0;
  fluidCol = new THREE.Color();
  sea2!: THREE.Mesh;
  hemi!: THREE.HemisphereLight;
  sky!: THREE.Mesh;
  storm = 0;
  /** clima suavizado (céu, chuva, neve, brasas, neblina, vento visual, rajada) */
  wx = { storm: 0, rain: 0, snow: 0, embers: 0, fog: 0, wind: 0, gust: 0, sand: 0 };
  fogCalm = new THREE.Color();
  fogStorm = new THREE.Color(0x4a5068);
  strikes: Strike[] = [];
  craters: THREE.Mesh[] = [];
  craterHead = 0;
  puffs: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  puffHead = 0;
  snow: THREE.Points | null = null;
  bolt: THREE.Line;
  boltT = 0;
  shake = 0;
  volcano: THREE.Mesh;
  volcGlow!: THREE.Sprite;
  lavaLight: THREE.PointLight | null = null;
  /** a superfície do jogo saiu de cena: o mar do gfx é a água (enchente parada / depois da onda) */
  topOff = false;
  /** marca de molhado/lama que a água deixa: aplique nos materiais com `wetMark(mat, jogo.wet)` */
  readonly wet: WetState = wetState();
  /** destroços boiando na água que entrou (tábua, caixote, tronco, porta) */
  private flot!: THREE.InstancedMesh;
  private flotIt: { x: number; y: number; z: number; vx: number; vz: number; rot: number; spin: number; tilt: number; sx: number; sy: number; sz: number; ph: number; at: number; on: boolean }[] = [];
  private flotKey = '';
  volcTop = new THREE.Vector3();
  volcGfx: Environment | null = null;
  volcSmoke: Emitter | null = null;
  volcPlume: Emitter | null = null;
  volcEmber: Emitter | null = null;
  // câmera: 1ª pessoa por padrão; botão no topo alterna 1ª → 3ª atrás → 3ª de frente (src/3d/camview.ts)
  yaw = Math.PI;
  pitch = 0.32;
  cv = new CamView('disaster3d', 'fp');
  camPos = new THREE.Vector3(0, 6, -10);
  /** andar/olhar de 1ª pessoa do kit compartilhado (docs/FPKIT.md): aceleração/frenagem, balanço, tremor */
  fpc = new FpController(fpTuning('survival', { speed: RUN, accel: 10, decel: 13, eye: 0.92, bobAmp: 0.03, shakeAmp: 0.25 }));
  fpcam = new FpCamera(fpTuning('survival', { eye: 0.92, bobAmp: 0.03, shakeAmp: 0.25, eyeSmooth: 14 }));
  get fp(): boolean {
    return this.cv.mode === 'fp';
  }
  // dificuldade (docs/DISASTER-DESIGN.md): mesma régua do 2D
  mode: DzMode = loadMode();
  I = 1;
  tele = 1;
  heat = 0;
  training = false;
  /** ondas do tsunami/avalanche: total, atual, tempo até a próxima, o nível que fica */
  wave: { n: number; k: number; next: number; warned: boolean; base: number; fim?: number } = { n: 0, k: 0, next: 0, warned: false, base: 0 };
  /** pulsos (enchente/gosma/lava) e tremores (terremoto) */
  stage = { k: 0, next: 0, warned: false };
  pulse = { t: 0, k: -1, warned: false };
  /** desastre duplo: o 2º entra no meio do 1º */
  comboAt = -1;
  timers: Record<string, number> = {};
  /** telhados arrancados pelo tornado (índice da casa) */
  ripCD: number[] = [];
  tornado2 = { on: false, x: 0, z: 0, vx: 0, vz: 0, tgt: -1, tgtT: 0 };
  tornado2Mesh: THREE.Group | null = null;
  /** sumidouro / rachaduras: buracos no chão (aviso piscando → buraco) */
  holes: { on: boolean; x: number; z: number; r: number; warn: number; grow: number; life: number; mesh: THREE.Mesh }[] = [];
  /** areia: rajada (direção no mundo), aviso, duração */
  gust = { a: 0, t: 0, next: 0, warned: false };
  /** fogo no chão (meteoros/bombas) */
  fires: { f?: Fire; on: boolean; x: number; y: number; z: number; r: number; t: number; mesh: THREE.Mesh }[] = [];
  /** moedas no meio do desastre (risco × recompensa) */
  coins: { on: boolean; x: number; y: number; z: number; t: number; mesh: THREE.Mesh }[] = [];
  held = 0;
  /** setas na borda da tela para ameaças fora da vista */
  edge: HTMLElement[] = [];
  edgeKey: string[] = [];
  airEl!: HTMLElement;
  airFill!: HTMLElement;
  heldEl!: HTMLElement;
  // entrada
  joy: Joystick;
  look: LookDrag;
  jumpBtn: BoundButton;
  jumpTap = false;
  jumpHeld = false;
  keys = new Set<string>();
  // laço
  raf = 0;
  last = 0;
  acc = 0;
  beat = 0;
  paused = false;
  destroyed = false;
  loopErrors = 0;
  errBurst = 0;
  errBurstT = 0;
  offs: (() => void)[] = [];
  // HUD
  hud: HTMLElement;
  phaseEl: HTMLElement;
  phaseNum: HTMLElement;
  aliveEl: HTMLElement;
  warnEl: HTMLElement;
  warnNum: HTMLElement;
  dirEl: HTMLElement;
  outEl: HTMLElement;
  lastN = -1;
  warnKey = '';
  lastAlive = '';
  tmpV = new THREE.Vector3();
  sharedGeo = {
    crate: caixoteGeo(),
    box: new THREE.BoxGeometry(1, 1, 1),
    sphere: new THREE.SphereGeometry(1, 14, 10),
    puff: new THREE.IcosahedronGeometry(1, 0),
  };

  private cena: Abertura | null = null;
  fimAbertura(): void {
    this.cena = null;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.startRound();
  }
  constructor(root: HTMLElement, exit: () => void, abre = false) {
    this.root = root;
    this.exitCb = exit;
    if (!cssDone) {
      cssDone = true;
      const st = document.createElement('style');
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    root.classList.add('d3-root');
    this.gov = new QualityGovernor({ persist: false, emit: false, onChange: (tier, s) => this.applyQuality(tier, s) });
    this.tier = this.gov.tier;
    this.q = this.gov.settings;
    this.renderer = new THREE.WebGLRenderer({ antialias: this.tier >= 2, powerPreference: 'high-performance' });
    this.renderer.domElement.className = 'd3-cv';
    this.renderer.shadowMap.enabled = this.tier >= 2;
    this.renderer.shadowMap.type = this.tier >= 3 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    root.appendChild(this.renderer.domElement);
    // faixas de cinema (aviso), vinheta e cortina entre rodadas: por baixo do HUD
    for (const c of ['d3-cine t', 'd3-cine b', 'd3-vig', 'd3-fade']) {
      const el = document.createElement('div');
      el.className = c;
      el.setAttribute('aria-hidden', 'true');
      root.appendChild(el);
      if (c === 'd3-fade') this.fadeEl = el;
    }
    const lost = (e: Event) => e.preventDefault();
    this.renderer.domElement.addEventListener('webglcontextlost', lost);

    // luz e céu
    this.hemi = new THREE.HemisphereLight(0xdff0ff, 0x6a5a40, 1.15);
    this.scene.add(this.hemi);
    // céu em degradê (cúpula com cor por vértice, fora da neblina)
    const skyG = new THREE.SphereGeometry(320, 16, 10);
    skyG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(skyG.getAttribute('position').count * 3), 3));
    this.sky = new THREE.Mesh(skyG, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -1;
    this.sky.visible = false;
    this.scene.add(this.sky);
    this.scene.fog = new THREE.FogExp2(0xcfe8ff, 0.006);
    this.env = new Env3D(this.scene, this.renderer, this.tier);
    {
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      const g = this;
      this.prefab = new Prefab(
        this.scene,
        {
          world: this.world,
          get statics() {
            return g.statics;
          },
          tier: this.tier,
          puff: (x, y, z, n, sp) => g.puff(g.tmpV.set(x, y, z), n, sp),
          crack: (x, z, big) => {
            const d = Math.hypot(x - (g.me?.pos.x ?? 0), z - (g.me?.pos.z ?? 0));
            if (d > 26) return;
            const now = performance.now();
            if (now - g.crackT < (big ? 90 : 160)) return;
            g.crackT = now;
            // lascas voando de onde a parede/janela quebrou
            g.env.gfx?.particles.burst('debris', g.tmpV.set(x, 1.3, z), { count: big ? 10 : 4, speed: big ? 0.9 : 0.6, color: 0xb8a890 });
            if (big) audio.crack();
            else audio.hit();
            if (big && d < 10) g.fpcam.addShake(0.12);
          },
          roofLost: (i) => g.ripRoof(i),
        },
        this.env.glassMat,
      );
    }
    this.sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
    this.sun.position.set(20, 40, 14);
    this.sun.castShadow = this.tier >= 2;
    this.sun.shadow.mapSize.set(this.tier >= 3 ? 2048 : 1024, this.tier >= 3 ? 2048 : 1024);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -28;
    sc.right = sc.top = 28;
    sc.far = 160;
    this.scene.add(this.sun, this.sun.target);
    // céu, nuvens, névoa, pós e partículas do gfx passam a comandar estas luzes
    this.env.initGfx(this.camera, this.sun, this.hemi);
    this.scene.add(this.level);

    // fluido / mar
    this.fluidMat = new THREE.MeshStandardMaterial({ color: 0x3aa0ff, transparent: true, opacity: 0.78, roughness: 0.3 });
    {
      // frente da onda (tsunami/lava que avança): um perfil de onda quebrando (dorso, crista, lábio, face
      // côncava, espuma no pé) varrido ao longo da praia; os vértices são refeitos por quadro em fx()
      const NZ = (this.frontNZ = [40, 56, 80, 96][this.tier]);
      const NP = FRONT_NP;
      const fg = new THREE.BufferGeometry();
      const nv = NP * (NZ + 1);
      fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      fg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      const ix: number[] = [];
      for (let z = 0; z < NZ; z++)
        for (let k = 0; k < NP - 1; k++) {
          const a = z * NP + k;
          ix.push(a, a + NP, a + 1, a + 1, a + NP, a + NP + 1);
        }
      fg.setIndex(ix);
      this.fluidMesh = new THREE.Mesh(fg, this.env.fluidMat);
      this.fluidMesh.frustumCulled = false;
      this.fluidMesh.renderOrder = 2;
    }
    this.fluidMesh.visible = false;
    this.scene.add(this.fluidMesh);
    this.fluidSeg = [28, 36, 48, 60][this.tier];
    {
      // lâmina d'água que fica entre as ondas: plano largo com a borda sumindo (sem caixa aparecendo pelo chão)
      const bg = new THREE.PlaneGeometry(1, 1, 12, 12);
      bg.rotateX(-Math.PI / 2);
      const pa = bg.getAttribute('position') as THREE.BufferAttribute;
      const cb = new Float32Array(pa.count * 3);
      for (let i = 0; i < pa.count; i++) cb[i * 3 + 1] = Math.min(1, Math.max(0, (Math.max(Math.abs(pa.getX(i)), Math.abs(pa.getZ(i))) - 0.36) / 0.14));
      bg.setAttribute('color', new THREE.BufferAttribute(cb, 3));
      this.baseMesh = new THREE.Mesh(bg, this.env.fluidMat);
      this.baseMesh.renderOrder = 2;
      this.baseMesh.visible = false;
      this.scene.add(this.baseMesh);
    }
    const ftG = new THREE.PlaneGeometry(1, 1, this.fluidSeg, this.fluidSeg);
    ftG.rotateX(-Math.PI / 2);
    ftG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ftG.getAttribute('position').count * 3), 3));
    this.fluidTop = new THREE.Mesh(ftG, this.env.fluidTopMat);
    this.fluidTop.frustumCulled = false;
    this.fluidTop.renderOrder = 2;
    this.fluidTop.visible = false;
    this.scene.add(this.fluidTop);
    {
      const n = [14, 20, 28, 34][this.tier];
      const fm = new THREE.MeshStandardMaterial({ map: woodTex(128, 2).map, roughness: 0.82 });
      this.flot = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), fm, n);
      this.flot.frustumCulled = false;
      this.flot.castShadow = this.tier >= 2;
      this.flot.visible = false;
      const cols = [0x8a6a44, 0x6e5234, 0xa98a5c, 0x5c4630, 0x9a7a52, 0x3f6f9a, 0xa8483a, 0xc9b78a];
      const shapes: [number, number, number][] = [[2.3, 0.07, 0.24], [0.62, 0.6, 0.62], [1.7, 0.2, 0.2], [0.95, 0.08, 1.95], [1.4, 0.06, 0.2], [0.5, 0.72, 0.5], [2.8, 0.26, 0.26], [0.9, 0.45, 0.6]];
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const sh = shapes[i % shapes.length];
        const k = 0.8 + ((i * 7) % 5) * 0.1;
        this.flotIt.push({ x: 0, y: -50, z: 0, vx: 0, vz: 0, rot: i * 1.7, spin: 0, tilt: 0, sx: sh[0] * k, sy: sh[1], sz: sh[2] * k, ph: i * 2.4, at: 0, on: false });
        this.flot.setColorAt(i, c.setHex(i % shapes.length === 1 && i % 3 === 0 ? cols[5 + (i % 3)] : cols[i % 5]));
        this.flot.setMatrixAt(i, FLOT_ZERO);
      }
      this.scene.add(this.flot);
    }
    this.sea = new THREE.Mesh(new THREE.CircleGeometry(320, 40), new THREE.MeshStandardMaterial({ color: 0x1f6fb8, roughness: 0.5 }));
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = -0.9;
    this.sea.visible = false;
    this.scene.add(this.sea);
    // faixa de mar perto da ilha com ondas (malha baixa, facetada)
    const sg = new THREE.PlaneGeometry(130, 130, 26, 26);
    sg.rotateX(-Math.PI / 2);
    this.sea2 = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x2a8ad8, flatShading: true, roughness: 0.3, transparent: true, opacity: 0.92 }));
    this.sea2.position.y = -0.55;
    this.sea2.visible = false;
    this.scene.add(this.sea2);
    // vulcão (visual)
    // encosta com barrancos, cratera, lago e rios de lava (procgeo do gfx); brilho e fumaça em volcFx()
    const vp = volcanoGeometry({ radius: 17, height: 22, spill: Math.PI, seed: 5, detail: [0.5, 0.75, 1, 1.4][this.tier] });
    this.volcano = new THREE.Mesh(vp.rock, this.tier >= 2 ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }) : new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.volcano.position.set(ISLAND_R + 17, -0.3, 0);
    this.volcano.add(new THREE.Mesh(vp.lava, lavaMaterial({ scale: 0.3, edge: 0.25, heat: 1.25, flow: [-1, 0.15], side: THREE.DoubleSide })));
    this.volcGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softSprite(), color: 0xff6a1a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
    this.volcGlow.position.set(0, vp.craterY + 2.2, 0);
    this.volcGlow.scale.set(18, 12, 1);
    this.volcano.add(this.volcGlow);
    this.volcTop.set(ISLAND_R + 17, vp.craterY + 0.6, 0);
    // a lava ilumina o que está perto (Médio/Alto): uma luz que acompanha a frente junto do jogador
    if (this.tier >= 2) {
      this.lavaLight = new THREE.PointLight(0xff5a1a, 0, 18, 1.6);
      this.scene.add(this.lavaLight);
    }
    this.scene.add(this.volcano);
    // tornado
    this.tornadoMesh = new THREE.Group();
    this.funil = criaFunil(this.tier);
    this.tornadoMesh.add(this.funil.group);
    const nP = [120, 200, 320, 460][this.tier];
    this.tnH = new Float32Array(nP);
    this.tnA = new Float32Array(nP);
    const tpos = new Float32Array(nP * 3);
    const tcol = new Float32Array(nP * 3);
    for (let i = 0; i < nP; i++) {
      this.tnH[i] = Math.random();
      this.tnA[i] = Math.random() * Math.PI * 2;
      const c = 0.45 + Math.random() * 0.35;
      tcol[i * 3] = c * 0.62;
      tcol[i * 3 + 1] = c * 0.52;
      tcol[i * 3 + 2] = c * 0.4;
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(tpos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
    // partícula redonda e macia (textura gerada: nada de quadrados)
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const dx = dot.getContext('2d')!;
    const grd = dx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,.6)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    dx.fillStyle = grd;
    dx.fillRect(0, 0, 32, 32);
    const dotTex = new THREE.CanvasTexture(dot);
    this.tnPts = new THREE.Points(tg, new THREE.PointsMaterial({ size: 0.2, map: dotTex, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
    this.tnPts.frustumCulled = false;
    this.tornadoMesh.add(this.tnPts);
    const dm = new THREE.MeshStandardMaterial({ color: 0x8a5a33, flatShading: true });
    for (let i = 0; i < 10; i++) {
      const d = new THREE.Mesh(this.sharedGeo.box, dm);
      d.scale.set(0.2 + Math.random() * 0.4, 0.1 + Math.random() * 0.2, 0.2 + Math.random() * 0.5);
      d.userData = { h: Math.random(), a: Math.random() * Math.PI * 2, s: 1.5 + Math.random() * 2 };
      this.tornadoMesh.add(d);
      this.tnDebris.push(d);
    }
    this.tornadoMesh.visible = false;
    this.scene.add(this.tornadoMesh);
    // raio
    this.bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 9 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: 0xfff6a0 }));
    this.bolt.visible = false;
    this.scene.add(this.bolt);
    // golpes (meteoros/raios/bombas): marcador no chão + pedra
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xff7a2e, emissive: 0xff4a10, emissiveIntensity: 0.8, roughness: 0.95 });
    const rockG = boulder();
    for (let i = 0; i < 18; i++) {
      const ring = strikeMark();
      ring.visible = false;
      const rock = new THREE.Mesh(rockG, rockMat.clone());
      rock.visible = false;
      this.scene.add(ring, rock);
      this.strikes.push({ on: false, kind: 'meteor', x: 0, z: 0, y: 0, t: 0, T: 1, r: 2, ring, rock, sx: 0, sy: 0, sz: 0 });
    }
    const crMat = new THREE.MeshBasicMaterial({ color: 0x2a2018, transparent: true, opacity: 0.55, depthWrite: false });
    for (let i = 0; i < 20; i++) {
      const c = new THREE.Mesh(new THREE.CircleGeometry(1, 16), crMat);
      c.rotation.x = -Math.PI / 2;
      c.visible = false;
      this.scene.add(c);
      this.craters.push(c);
    }
    // buracos (sumidouro/rachaduras), fogo no chão e moedas: pools fixos (nada alocado na rodada)
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x140c1c, transparent: true, opacity: 1, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.renderOrder = 1;
      this.scene.add(m);
      this.holes.push({ on: false, x: 0, z: 0, r: 1, warn: 0, grow: 0, life: 0, mesh: m });
    }
    for (let i = 0; i < 10; i++) {
      // fogo do módulo comum (src/3d/gfx/fire), criado quando acende
      const m = new THREE.Group() as unknown as THREE.Mesh;
      m.visible = false;
      this.scene.add(m);
      this.fires.push({ on: false, x: 0, y: 0, z: 0, r: 1, t: 0, mesh: m });
    }
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffd34a, emissive: 0x8a5a00, emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.3 });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16), coinMat);
      m.rotation.x = Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      this.coins.push({ on: false, x: 0, y: 0, z: 0, t: 0, mesh: m });
    }
    for (let i = 0; i < 60; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softSprite(), color: 0xe8e0d0, transparent: true, opacity: 0.8, depthWrite: false })) as unknown as THREE.Mesh;
      m.visible = false;
      this.scene.add(m);
      this.puffs.push({ m, v: new THREE.Vector3(), life: 0 });
    }

    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    (this.world.solver as CANNON.GSSolver).iterations = 8;
    this.world.defaultContactMaterial.friction = 0.5;
    this.world.defaultContactMaterial.restitution = 0.05;

    // HUD + controles compartilhados (src/ui/touch)
    this.hud = document.createElement('div');
    this.hud.className = 'd3-hud';
    this.hud.innerHTML = `
      <div class="d3-top">
        <button class="d3-btn home" aria-label="${t('dz.exit', 'Sair')}">${icon('home', { size: 26 })}</button>
        <div class="d3-mid"><div class="d3-scn"></div><div class="d3-phase"><span class="pi"></span><span class="pl"></span><b></b></div></div><div class="d3-sp"></div>
        <div class="d3-right"><div class="d3-chip">${icon('user', { size: 18 })}<span class="al"></span></div><div class="d3-chip hd" hidden>${icon('coin', { size: 16 })}<span></span></div></div>
      </div>
      <div class="d3-warn" aria-hidden="true"><span class="di"></span><b></b><span class="d3-dir"><span class="ar">${icon('arrow-up')}</span></span><span class="safe"></span></div>
      <div class="d3-out" aria-hidden="true">${dzIcon('ghost', 54)}</div>
      <div class="d3-air" aria-hidden="true"><i></i></div>
      ${'<div class="d3-edge" aria-hidden="true"><span class="ar"><svg viewBox="0 0 56 56" width="56" height="56"><path d="M28 0L44 18H12Z" fill="#ff3355" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg></span><span class="ic"></span></div>'.repeat(4)}
      <div class="d3-jump" data-touch-ignore>${icon('arrow-up')}</div>`;
    root.appendChild(this.hud);
    this.phaseEl = this.hud.querySelector('.d3-phase')!;
    this.phaseNum = this.hud.querySelector('.d3-phase b')!;
    this.aliveEl = this.hud.querySelector('.al')!;
    this.warnEl = this.hud.querySelector('.d3-warn')!;
    this.warnNum = this.hud.querySelector('.d3-warn b')!;
    this.dirEl = this.hud.querySelector('.d3-dir')!;
    this.outEl = this.hud.querySelector('.d3-out')!;
    this.joy = createJoystick(root, { zoneTop: 0.2, deadZone: 0.15, mouse: false });
    this.look = createLook(root, { mouse: true });
    const jb = this.hud.querySelector('.d3-jump') as HTMLElement;
    this.jumpBtn = bindButton(jb, {
      onPress: () => {
        audio.unlock();
        this.jumpTap = true;
        this.jumpHeld = true;
      },
      onRelease: () => {
        this.jumpHeld = false;
      },
    });
    const home = this.hud.querySelector('.home') as HTMLElement;
    home.addEventListener('click', () => {
      audio.click();
      this.summary();
    });
    // botão de câmera compartilhado (1ª → 3ª atrás → 3ª de frente), lembrado por jogo
    const camBtn = this.cv.mountButton(this.hud.querySelector('.d3-right') as HTMLElement, { cls: 'd3-cam', label: t('dz3.view', 'Trocar câmera'), onPress: () => audio.click() });
    this.hud.querySelector('.d3-right')!.insertBefore(camBtn, this.hud.querySelector('.d3-right')!.firstChild);
    this.edge = Array.from(this.hud.querySelectorAll('.d3-edge')) as HTMLElement[];
    this.edgeKey = this.edge.map(() => '');
    this.airEl = this.hud.querySelector('.d3-air') as HTMLElement;
    this.airFill = this.airEl.firstElementChild as HTMLElement;
    this.heldEl = this.hud.querySelector('.d3-chip.hd') as HTMLElement;
    const kd = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) this.jumpTap = true;
      this.keys.add(e.code);
    };
    const ku = (e: KeyboardEvent) => this.keys.delete(e.code);
    const rel = () => this.releaseInput();
    const vis = () => document.hidden && rel();
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', rel);
    document.addEventListener('visibilitychange', vis);
    // tela cheia sempre: girar o aparelho, barra do navegador, janela dividida — mede de novo no próximo quadro
    let rsQ = 0;
    const rs = () => {
      cancelAnimationFrame(rsQ);
      rsQ = requestAnimationFrame(() => this.resize());
    };
    window.addEventListener('resize', rs);
    window.addEventListener('orientationchange', rs);
    window.visualViewport?.addEventListener('resize', rs);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(rs) : null;
    ro?.observe(root);
    this.offs.push(() => {
      window.removeEventListener('orientationchange', rs);
      window.visualViewport?.removeEventListener('resize', rs);
      ro?.disconnect();
      cancelAnimationFrame(rsQ);
    });
    this.offs.push(() => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', rel);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('resize', rs);
      this.renderer.domElement.removeEventListener('webglcontextlost', lost);
    });
    requestAnimationFrame(() => {
      const top = this.hud.querySelector('.d3-top') as HTMLElement | null;
      if (top?.isConnected) setNotifyTop(top.getBoundingClientRect().bottom + 6);
    });
    this.hintEl = document.createElement('div');
    this.hintEl.className = 'd3-hint';
    this.hud.appendChild(this.hintEl);
    this.ex = new Extra3D(this);
    // 1ª pessoa ao abrir (pedido do dono/QA); o botão de câmera troca durante a sessão
    this.cv.mode = 'fp';
    this.resize();
    if (abre) this.cena = new Abertura(this);
    else this.startRound();
    this.last = performance.now();
    this.beat = this.last;
    this.raf = requestAnimationFrame(this.loop);
    const wd = window.setInterval(this.watchdog, 1000);
    this.offs.push(() => clearInterval(wd));
    if (/[?&]debug/.test(location.search)) (window as unknown as { __dz3?: Disaster3D }).__dz3 = this;
  }

  /* ------------------------------ qualidade ------------------------------ */

  /** ambiente gráfico (QA: window.__dz3.gfx.stats()) */
  get gfx(): Env3D['gfx'] {
    return this.env.gfx;
  }

  applyQuality(tier: Tier, s: QualitySettings): void {
    // nível gráfico mudou no meio da partida: refaz céu/pós/partículas no orçamento novo
    if (tier !== this.tier && this.env?.gfx) {
      this.env.initGfx(this.camera, this.sun, this.hemi, tier);
      if (this.fluidMesh) this.fluidMesh.material = this.env.fluidMat;
      if (this.fluidTop) this.fluidTop.material = this.env.fluidTopMat;
      if (this.baseMesh) this.baseMesh.material = this.env.fluidMat;
    }
    this.tier = tier;
    this.q = s;
    this.renderer.shadowMap.enabled = tier >= 2;
    this.sun.castShadow = tier >= 2;
    this.resize();
  }

  /** retângulo do botão de pular (relativo à raiz) — as setas de borda desviam dele */
  jumpRect: { l: number; t: number; r: number; b: number } | null = null;
  fadeEl: HTMLElement | null = null;
  baseFov = 60;
  cineK = 0;
  sizeW = 0;
  sizeH = 0;
  sizeCheck = 0;
  resize(): void {
    const rc = this.root.getBoundingClientRect();
    const w = Math.round(rc.width) || this.root.clientWidth || window.innerWidth;
    const h = Math.round(rc.height) || this.root.clientHeight || window.innerHeight;
    this.sizeW = w;
    this.sizeH = h;
    requestAnimationFrame(() => {
      const jb = this.hud?.querySelector('.d3-jump') as HTMLElement | null;
      if (!jb) return;
      const r = jb.getBoundingClientRect();
      const rr = this.root.getBoundingClientRect();
      this.jumpRect = { l: r.left - rr.left, t: r.top - rr.top, r: r.right - rr.left, b: r.bottom - rr.top };
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.dprCap));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.baseFov = w < h ? 74 : 60;
    this.camera.fov = this.baseFov - 6 * this.cineK;
    this.camera.updateProjectionMatrix();
  }

  releaseInput(): void {
    this.keys.clear();
    this.jumpTap = false;
    this.jumpHeld = false;
    this.jumpBtn.release();
    this.joy.reset();
  }

  /* ------------------------------ cenário ------------------------------ */

  clearLevel(): void {
    this.kit?.dispose();
    this.kit = null;
    this.nav = null;
    for (const d of this.dyn) this.world.removeBody(d.body);
    for (const b of [...this.world.bodies]) this.world.removeBody(b);
    this.dyn = [];
    this.level.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.geometry !== this.sharedGeo.box && m.geometry !== this.sharedGeo.sphere && m.geometry !== this.sharedGeo.crate) m.geometry.dispose();
      if (m.material !== this.env.wallMat && m.material !== this.env.glassMat && m.material !== this.env.stoneMat && m.material !== this.env.grassMat) (m.material as THREE.Material).dispose();
    });
    this.level.clear();
    this.statics = [];
    this.ramps = [];
    this.ladders = [];
    this.climbs = [];
    this.houses = [];
    this.openSpots = [];
    this.highSpots = [];
  }

  /** peças estáticas a fundir num só desenho (1 draw call para casas, escadas, morro, troncos) */
  batch: THREE.BufferGeometry[] = [];
  batchBox(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, color: string | number, rotZ = 0): void {
    const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
    if (rotZ) g.rotateZ(rotZ);
    g.translate(cx, cy, cz);
    const col = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g.computeVertexNormals();
    this.batch.push(g);
  }
  /** qualquer geometria (cone, pedra...) no lote, com cor */
  batchGeo(src: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY: number, color: string | number | THREE.Color): void {
    const g = (src.index ? src.toNonIndexed() : src.clone()) as THREE.BufferGeometry;
    g.scale(sx, sy, sz);
    if (rotY) g.rotateY(rotY);
    g.translate(x, y, z);
    const col = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    if (g.getAttribute('normal')) g.deleteAttribute('normal');
    g.computeVertexNormals();
    this.batch.push(g);
  }
  /** paredes texturizadas (fachada do mapa) e vidros (acendem de noite) */
  wallBatch: THREE.BufferGeometry[] = [];
  stoneBatch: THREE.BufferGeometry[] = [];
  glassBatch: THREE.BufferGeometry[] = [];
  glassBox(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): void {
    const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
    g.translate(cx, cy, cz);
    g.deleteAttribute('uv');
    this.glassBatch.push(g);
  }
  flushBatch(): void {
    if (this.wallBatch.length) {
      const mg = mergeGeometries(this.wallBatch, false);
      for (const g of this.wallBatch) g.dispose();
      this.wallBatch = [];
      if (mg) {
        const wm = new THREE.Mesh(mg, this.env.wallMat);
        wm.castShadow = wm.receiveShadow = true;
        this.level.add(wm);
      }
    }
    if (this.stoneBatch.length) {
      const mg = mergeGeometries(this.stoneBatch, false);
      for (const g of this.stoneBatch) g.dispose();
      this.stoneBatch = [];
      if (mg) {
        const sm = new THREE.Mesh(mg, this.env.stoneMat);
        sm.castShadow = sm.receiveShadow = true;
        this.level.add(sm);
      }
    }
    if (this.glassBatch.length) {
      const mg = mergeGeometries(this.glassBatch, false);
      for (const g of this.glassBatch) g.dispose();
      this.glassBatch = [];
      if (mg) this.level.add(new THREE.Mesh(mg, this.env.glassMat));
    }
    if (!this.batch.length) return;
    const merged = mergeGeometries(this.batch, false);
    for (const g of this.batch) g.dispose();
    this.batch = [];
    if (!merged) return;
    const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }));
    m.castShadow = m.receiveShadow = true;
    this.level.add(m);
  }

  mat(c: string | number, flat = true): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color: c, flatShading: flat, roughness: 0.85 });
  }

  /** caixa estática: visual + colisão do Bloop + corpo estático do cannon */
  solid(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string | number, oneWay = false, visible = true, style: '' | 'wall' | 'stone' = ''): Box {
    const nb: Box = { x0, y0, z0, x1, y1, z1, oneWay };
    this.statics.push(nb);
    this.kit?.grid.add(nb);
    if (visible && style === 'wall') this.wallBatch.push(boxUV((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, new THREE.Color(color), 2));
    else if (visible && style === 'stone') this.stoneBatch.push(boxUV((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, new THREE.Color(color), 2.5));
    else if (visible) this.batchBox((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color);
    if (!oneWay) {
      const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)) });
      b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      this.world.addBody(b);
    }
    return nb;
  }

  addDyn(x: number, y: number, z: number, hx: number, hy: number, hz: number, heavy: boolean): Dyn | null {
    if (this.dyn.length >= BODY_BUDGET[this.tier]) return null;
    const body = new CANNON.Body({ mass: heavy ? 6 * hx * hy * hz * 8 : 1.2, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)) });
    body.position.set(x, y, z);
    body.allowSleep = true;
    body.sleepSpeedLimit = 0.3;
    body.sleepTimeLimit = 0.6;
    body.linearDamping = 0.05;
    body.angularDamping = 0.2;
    this.world.addBody(body);
    body.sleep();
    const mesh = new THREE.Mesh(this.sharedGeo.crate, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
    mesh.scale.set(hx * 2, hy * 2, hz * 2);
    mesh.castShadow = this.tier >= 2;
    mesh.receiveShadow = true;
    this.level.add(mesh);
    const d = { body, mesh, heavy };
    this.dyn.push(d);
    return d;
  }

  /** escada de mão com corrimão que passa do piso de chegada; `wallX` = parede em que ela se prende */
  addLadder(x: number, z: number, nx: number, nz: number, y0: number, y1: number, wallX: number | null): Ladder {
    const hw = 0.42;
    const L: Ladder = { x, z, nx, nz, hw, y0, y1 };
    const top = y1 + 0.95;
    const len = top - y0;
    const alongX = Math.abs(nz) > 0.5;
    for (const s of [-1, 1]) {
      const px = x + (alongX ? s * hw : 0);
      const pz = z + (alongX ? 0 : s * hw);
      this.batchBox(px, y0 + len / 2, pz, alongX ? 0.08 : 0.11, len, alongX ? 0.11 : 0.08, '#c98a4a');
      // o corrimão dobra para dentro do piso
      this.batchBox(px - nx * 0.24, top - 0.04, pz - nz * 0.24, alongX ? 0.08 : 0.56, 0.08, alongX ? 0.56 : 0.08, '#c98a4a');
      this.batchBox(px - nx * 0.48, y1 + 0.46, pz - nz * 0.48, 0.08, 0.92, 0.08, '#c98a4a');
      // presilhas na parede
      if (wallX !== null) for (const k of [0.25, 0.75]) this.batchBox((x + wallX) / 2, y0 + (y1 - y0) * k, pz, Math.abs(wallX - x), 0.06, 0.06, '#7d7a80');
    }
    const n = Math.floor((y1 - y0 - 0.1) / 0.36);
    for (let k = 0; k <= n; k++) this.batchBox(x, y0 + 0.28 + k * ((y1 - y0 - 0.3) / n), z, alongX ? hw * 2 : 0.07, 0.07, alongX ? 0.07 : hw * 2, '#8a5a2a');
    this.ladders.push(L);
    this.climbs.push({ name: `escada ${this.ladders.length}`, path: [{ x: x + nx * 1.6, y: y0, z: z + nz * 1.6 }, { x: x - nx * 1.1, y: y1, z: z - nz * 1.1 }] });
    return L;
  }

  build(): void {
    this.clearLevel();
    const sc = this.sc;
    const m = sc.map;
    const r = mulberry(sc.seed * 7 + 3);
    this.scene.background = null;
    this.fogCalm.set(m.sky[2]);
    // chão da ilha (colisão: caixa grande; visual: terreno do env3d)
    this.statics.push({ x0: -ISLAND_R, y0: -6, z0: -ISLAND_R, x1: ISLAND_R, y1: 0, z1: ISLAND_R, ground: true });
    const gp = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    gp.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(gp);
    if (m.id === 'cidade') return this.buildCity(r);
    // planta da vila: ruas, lotes, praça, morro (town.ts)
    const nH = 5 + Math.min(2, Math.floor(sc.difficulty / 2));
    const biome = biomeOf(m.id);
    const plan = planTown(r, ISLAND_R, nH, m.wall, m.roof, biome.paths === 'road' || biome.paths === 'metal');
    this.town = plan;
    // casas, mirante e carros com apoio de verdade (casas.ts)
    this.prefab.begin(facadeTex(biome.facade));
    this.prefab.finish();
    const kit = this.makeKit();
    const c = buildVila(kit, plan, biome.facade === 'wood' || biome.facade === 'brick' || biome.facade === 'metal' ? biome.facade : 'plaster', biome.facade === 'adobe' || biome.facade === 'metal', biome.facade === 'candy' || m.id === 'parque');
    kit.finish();
    this.addPlan(c);
    const [hx, hz] = [plan.hill.x, plan.hill.z];
    // caixotes leves soltos (o vento leva)
    for (let i = 0; i < 3; i++) {
      const a = 0.6 + i * 0.5;
      this.addDyn(plan.plaza.x + Math.cos(a) * (plan.plaza.r + 0.8), 0.45, plan.plaza.z - Math.sin(a) * (plan.plaza.r + 0.8), 0.45, 0.45, 0.45, false);
    }
    // lugares abertos (longe de casas e torres)
    for (const s of plan.open) {
      if (this.houses.some((h) => Math.abs(h.x - s.x) < h.w / 2 + 1.5 && Math.abs(h.z - s.z) < h.d / 2 + 1.5)) continue;
      if (this.dyn.some((d) => Math.hypot(d.body.position.x - s.x, d.body.position.z - s.z) < 3)) continue;
      if (Math.hypot(s.x - hx, s.z - hz) < 7) continue;
      this.openSpots.push({ x: s.x, z: s.z });
    }
    if (!this.openSpots.length) this.openSpots.push({ x: 0, z: -8 });
    this.flushBatch();
    this.env.build(sc, r, this, ISLAND_R);
    // caminhos: malha pelos lugares livres da ilha + portas e escadas das casas
    for (let x = -27; x <= 27; x += 5.4)
      for (let z = -27; z <= 27; z += 5.4) if (Math.hypot(x, z) < ISLAND_R - 4 && !this.statics.some((q) => !q.ground && q.y1 > 0.3 && q.y0 < 1 && x > q.x0 - 0.6 && x < q.x1 + 0.6 && z > q.z0 - 0.6 && z < q.z1 + 0.6)) c.nav.add(x, 0, z);
    c.nav.auto(this.statics);
    this.nav = c.nav;
    this.volcano.visible = m.id === 'ilha' || sc.disasters.includes('vulcao');
  }

  /** Cidade: quarteirões, arranha-céus com passarela, garagem (cidade.ts) */
  private buildCity(r: () => number): void {
    this.town = null;
    this.prefab.begin(facadeTex('plaster'));
    this.prefab.finish();
    const kit = this.makeKit((x, z) => {
      const u = Math.abs(((((x + 11.7) % 23.4) + 23.4) % 23.4) - 11.7);
      const w = Math.abs(((((z + 11.7) % 23.4) + 23.4) % 23.4) - 11.7);
      return u < 8.5 && w < 8.5 ? 0.14 : 0;
    });
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const q: Box = { x0: i * 23.4 - 8.5, y0: -1, z0: j * 23.4 - 8.5, x1: i * 23.4 + 8.5, y1: 0.14, z1: j * 23.4 + 8.5, ground: true };
      this.statics.push(q);
      kit.grid.add(q);
    }
    const c = buildCidade(kit, this.level, this.tier, r);
    kit.finish();
    for (const w of c.muros) this.solid(w.x0, w.y0, w.z0, w.x1, w.y1, w.z1, 0, false, false);
    this.addPlan(c);
    this.openSpots.push(...c.open);
    this.env.buildCity(this.sc, r, this, c);
    c.nav.auto(this.statics);
    this.nav = c.nav;
    this.volcano.visible = this.sc.disasters.includes('vulcao');
  }
  /** chão furável (o material do piso sabe recortar o buraco) */
  digs = false;
  private addPlan(c: Cidade): void {
    c.houses.forEach((h) => this.houses.push({ ...h, ladder: null, side: 1, roof: null, roofBoxes: [], ripped: false }));
    for (const h of c.high) this.highSpots.push({ ...h, house: -1 });
    this.climbs.push(...c.climbs);
  }
  private makeKit(ground?: (x: number, z: number) => number): Kit {
    const g = this;
    this.digs = true;
    const kit = (this.kit = new Kit(
      {
        scene: this.scene,
        tier: this.tier,
        statics: this.statics as KBox[],
        ramps: this.ramps,
        rng: () => g.rng(),
        puff: (x, y, z, n, sp) => g.puff(new THREE.Vector3(x, y, z), n, sp),
        sound: (k, x, _y, z) => g.kitSound(k, x, z),
        waterAt: (x) => {
          const f = g.fluid;
          if (!f) return -99;
          return !f.dir || (f.dir > 0 ? x < f.front : x > f.front) ? f.level : f.base > 0.05 ? f.base : -99;
        },
        roofLost: (i) => g.ripRoof(i),
        ground: ground ?? (() => 0),
        thump: (x, z, k) => {
          const d = Math.hypot(x - (g.me?.pos.x ?? 0), z - (g.me?.pos.z ?? 0));
          g.fpcam.addShake(k * Math.max(0, 1 - d / 60));
          g.shake = Math.max(g.shake, 0.6 * k * Math.max(0, 1 - d / 60));
        },
      },
      ISLAND_R + 10,
    ));
    kit.tele = this.tele;
    kit.holes.solo = ground ? null : soloOf(biomeOf(this.sc.map.id));
    for (const b of this.statics) kit.grid.add(b as KBox);
    return kit;
  }
  /** lava: árvore pega fogo, escurece e tomba; madeira (casa, móvel, cerca) queima e cede */
  private lavaQueima(dt: number, f: { dir: number; front: number; level: number; base: number }): void {
    const cobre = (x: number, z: number) => (!f.dir || (f.dir > 0 ? x < f.front + 0.5 : x > f.front - 0.5)) && !this.seco(x, 0, z);
    if (f.level > 0.15)
      for (const a of this.env.arvores)
        if (a.st === 0 && cobre(a.x, a.z)) {
          this.env.queima(a);
          this.fogoEm(a.x, a.y + Math.min(2.2, a.h * 0.3), a.z, 2.6, 6.5);
        }
    this.kit?.soak(dt, f.level, 9 * this.I, cobre, (x, y, z) => this.fogoEm(x, Math.max(y, f.level), z, 1.4, 4));
  }
  private fogoEm(x: number, y: number, z: number, r: number, t: number): void {
    const fi = this.fires.find((o) => !o.on);
    if (!fi) return;
    Object.assign(fi, { on: true, x, y, z, r, t });
    fi.mesh.visible = true;
  }
  private flames: Fire[] = [];
  /** fogo do módulo comum preso a um grupo da cena */
  makeFire(g: THREE.Object3D, scale: number, width = 1): Fire {
    const e = this.env.gfx;
    const f = new Fire(e.quality, { scale, width, size: 0.7, light: false, particles: e.particles, post: e.post });
    f.dim = 0.45;
    g.add(f.object);
    this.flames.push(f);
    return f;
  }
  private kitT = 0;
  private kitSound(k: 'crack' | 'break' | 'creak' | 'crash' | 'glass', x: number, z: number): void {
    const d = Math.hypot(x - (this.me?.pos.x ?? 0), z - (this.me?.pos.z ?? 0));
    if (d > (k === 'crash' ? 70 : 30)) return;
    const now = performance.now();
    if (now - this.kitT < (k === 'crash' ? 60 : 110)) return;
    this.kitT = now;
    if (k === 'glass' || k === 'crack') audio.hit();
    else audio.crack();
    if (k !== 'creak' && d < 9) this.fpcam.addShake(0.1);
  }

  /** blocos caindo e plataformas: carrega quem está em cima, escorrega na inclinação, esmaga quem fica embaixo */
  private rigStep(p: P3, dt: number): void {
    const kit = this.kit;
    if (!kit || !kit.rigs.length) {
      p.rig = null;
      return;
    }
    const v = this.rigV;
    if (p.rig && (!p.rig.on || !kit.rigs.includes(p.rig))) p.rig = null;
    if (p.rig) {
      // vai junto com o piso
      if (!p.rigged) p.rig = null;
      else p.pos.copy(v.copy(p.pos).applyMatrix4(p.rig.prevInv).applyMatrix4(p.rig.m));
    }
    let on: Rig | null = null;
    for (const r of kit.rigs) {
      v.copy(p.pos).applyMatrix4(r.inv);
      if (v.distanceToSquared(r.c) > (r.r + 1) * (r.r + 1)) continue;
      let top = -99;
      let push: [number, number] | null = null;
      for (const b of r.boxes) {
        if (v.x + PR <= b.x0 || v.x - PR >= b.x1 || v.z + PR <= b.z0 || v.z - PR >= b.z1) continue;
        if (b.y1 <= v.y + 0.42 && b.y1 > v.y - 0.32) top = Math.max(top, b.y1);
        else if (!b.oneWay && b.y1 > v.y + 0.42 && b.y0 < v.y + PH * 0.9) {
          if (r.vy < -5 && b.y0 > v.y + PH * 0.35) {
            this.knockOut(p, 'esmagado');
            return;
          }
          // sai pelo lado de menor penetração
          const d = [b.x1 - v.x + PR, v.x - b.x0 + PR, b.z1 - v.z + PR, v.z - b.z0 + PR];
          const k = d.indexOf(Math.min(...d));
          // peça larga que já está por cima: não cospe a pessoa metros adiante, esmaga (se cai) ou empurra aos poucos
          if (d[k] > 0.8 && r.vy < -2.5) {
            this.knockOut(p, 'esmagado');
            return;
          }
          const e = Math.min(d[k], 0.3);
          push = k < 2 ? [k ? -e : e, 0] : [0, k === 3 ? -e : e];
        } else if (b.oneWay && r.vy < -7 && b.y0 > v.y + PH * 0.35 && b.y0 < v.y + PH) {
          this.knockOut(p, 'esmagado');
          return;
        }
      }
      for (const q of r.ramps) {
        if (v.x < q.x0 || v.x > q.x1 || v.z < q.z0 || v.z > q.z1) continue;
        const h = q.axis === 'z' ? q.h0 + ((v.z - q.z0) / (q.z1 - q.z0)) * (q.h1 - q.h0) : q.h0 + ((v.x - q.x0) / (q.x1 - q.x0)) * (q.h1 - q.h0);
        if (h <= v.y + 0.45 && h > v.y - 0.32) top = Math.max(top, h);
      }
      if (push) {
        v.x += push[0];
        v.z += push[1];
      }
      const jump = p.vel.y > 3;
      if (top > -99 && !jump && r.tilt < 0.62) {
        v.y = top;
        on = r;
      }
      if (push || on === r) p.pos.copy(v.applyMatrix4(r.m));
      if (on === r) {
        p.vel.y = Math.min(0, r.vy * 0.5);
        p.onGround = true;
        if (r.tilt > 0.1) {
          const a = Math.sin(r.tilt) * 30 * dt;
          p.vel.x += r.dx * a;
          p.vel.z += r.dz * a;
        }
      }
    }
    p.rig = on;
    p.rigged = !!on;
  }
  private rigV = new THREE.Vector3();

  /* ------------------------------ jogadores ------------------------------ */

  makeBloop(skin: Skin, self: boolean): { g: THREE.Group; body: THREE.Mesh; paper: PaperChar | null } {
    const color = skin.light;
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.sharedGeo.sphere, new THREE.MeshStandardMaterial({ color, roughness: 0.5, transparent: true }));
    body.scale.set(0.5, 0.55, 0.5);
    body.position.y = 0.55;
    body.castShadow = true;
    g.add(body);
    const eyeM = new THREE.MeshBasicMaterial({ color: 0x1a1030 });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(this.sharedGeo.sphere, eyeM);
      e.scale.set(0.07, 0.11, 0.05);
      e.position.set(s * 0.17, 0.08, 0.46);
      body.add(e);
    }
    if (self) {
      const mark = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4), new THREE.MeshBasicMaterial({ color: 0xffe14d }));
      mark.rotation.x = Math.PI;
      mark.position.y = 1.55;
      g.add(mark);
    }
    // PAPER: billboard 2D no lugar da esfera (a esfera fica só para o código antigo, invisível)
    let paper: PaperChar | null = null;
    if (paperOn('disaster')) {
      paper = new PaperChar(self ? mySpec() : specOf(skin.id), { radius: 0.5, cell: self ? 128 : 80, shadow: true });
      body.visible = false;
      g.add(paper.root);
    }
    this.scene.add(g);
    return { g, body, paper };
  }

  spawnPlayers(): void {
    for (const p of this.players) {
      this.scene.remove(p.mesh);
      p.paper?.dispose(); // PAPER
    }
    this.players = [];
    const n = isSolo('disaster') ? 1 : 6;
    const meSkin = SKINS.find((s) => s.id === save.skin) ?? SKINS[0];
    // largada: o lugar aberto mais longe de paredes (antes nascia colado no morro e a câmera via só parede)
    let sp = this.openSpots[0];
    let bestD = -1;
    // fora do treino cada um acorda num canto diferente, virado para qualquer lado, longe do refúgio: tem que se achar e correr
    const soltos = this.training
      ? []
      : this.openSpots
          .filter((o) => Math.hypot(o.x, o.z) < ISLAND_R - 6 && !this.statics.some((b) => b.y1 > 0.3 && !b.ground && b.y0 < 1.5 && o.x > b.x0 - 0.9 && o.x < b.x1 + 0.9 && o.z > b.z0 - 0.9 && o.z < b.z1 + 0.9))
          .map((o) => ({ o, k: this.rng() + 0.02 * Math.min(30, ...this.highSpots.map((h) => Math.hypot(h.x - o.x, h.z - o.z))) * this.sc.difficulty }))
          .sort((p, q) => q.k - p.k)
          .map((q) => q.o);
    for (const o of this.openSpots) {
      let d = 99;
      for (const b of this.statics) {
        if (b.y1 <= 0.01 || b.ground) continue;
        const dx = Math.max(b.x0 - o.x, 0, o.x - b.x1);
        const dz = Math.max(b.z0 - o.z, 0, o.z - b.z1);
        d = Math.min(d, Math.hypot(dx, dz));
      }
      if (d > bestD && Math.hypot(o.x, o.z) < ISLAND_R - 6) {
        bestD = d;
        sp = o;
      }
    }
    for (let i = 0; i < n; i++) {
      const self = i === 0;
      const skin = self ? meSkin : SKINS[(i * 5 + this.sessionRounds) % SKINS.length];
      const { g, body, paper } = this.makeBloop(skin, self);
      const a = (i / n) * Math.PI * 2;
      const lugar = soltos.length > 1 ? soltos[i % soltos.length] : null;
      const pos = lugar ? new THREE.Vector3(lugar.x + (i >= soltos.length ? 0.9 : 0), 0, lugar.z) : new THREE.Vector3(sp.x + Math.cos(a) * 2.2, 0, sp.z + Math.sin(a) * 2.2);
      const p: P3 = {
        name: self ? t('dz.you', 'Você') : BOT_NAMES[(i + this.sessionRounds) % BOT_NAMES.length],
        self,
        bot: self ? null : { tx: pos.x, tz: pos.z, high: false, house: -1, think: Math.random(), lazy: Math.random(), skill: 0.4 + Math.random() * 0.55, stuckT: 0, stuck: 0, sx: 0, sz: 0 },
        pos,
        vel: new THREE.Vector3(),
        onGround: true,
        wasGround: true,
        coyote: 0,
        jbuf: 0,
        jhold: 0,
        jumpHeld: false,
        climbing: false,
        alive: true,
        outT: 0,
        sq: 0,
        face: 0,
        ctl: { mx: 0, mz: 0, tap: false, j: false },
        mesh: g,
        bodyMesh: body,
        bonk: 0,
        paper,
        swim: false,
        air: 1,
        idle: 0,
        burn: 0,
        mole: 0,
        roll: 0,
        om: 0,
        hit: 0,
        meter: 0,
      };
      this.players.push(p);
    }
    this.me = this.players[0];
    // de costas para a borda, olhando para o centro da ilha; câmera já no lugar (sem "voar" até lá)
    this.yaw = Math.atan2(-this.me.pos.x, -this.me.pos.z);
    if (soltos.length > 1) {
      // desorientado: vira para um lado qualquer que não seja uma parede no nariz
      for (let k = 0; k < 8; k++) {
        this.yaw = this.rng() * Math.PI * 2;
        const [x, z] = [this.me.pos.x + Math.sin(this.yaw) * 3, this.me.pos.z + Math.cos(this.yaw) * 3];
        if (!this.statics.some((b) => b.y1 > 1 && b.y0 < 1.5 && !b.ground && x > b.x0 - 0.5 && x < b.x1 + 0.5 && z > b.z0 - 0.5 && z < b.z1 + 0.5)) break;
      }
    }
    this.camPos.set(this.me.pos.x - Math.sin(this.yaw) * 7, this.me.pos.y + 3.5, this.me.pos.z - Math.cos(this.yaw) * 7);
  }

  /* ------------------------------ rodada ------------------------------ */

  /** mapas do modo 3D (robôs de prova) */
  mapIds(): MapId[] {
    return MAPS.map((m) => m.id);
  }
  /** rodada com mapa, desastres e semente escolhidos (robôs, prints) */
  forceRound(map: MapId, dis: DisasterId[], seed = 4242, difficulty = 2): void {
    this.forced = { n: 0, seed, map: MAPS.find((m) => m.id === map) ?? MAPS[0], disasters: dis, mod: 'none', difficulty };
    this.startRound();
  }

  private proxima: { entry: DzEntry; base: Scenario } | null = null;
  /** sorteia a próxima rodada antes do corte: o cartão já mostra onde e o quê, em vez de tela escura */
  private sorteia(): void {
    const entry = drawNext();
    const base = buildScenario(entry, (Math.random() * 1e6) | 0, starsFor(loadPedia().rounds, entry));
    this.proxima = { entry, base };
    const el = this.fadeEl;
    if (!el) return;
    el.style.background = `linear-gradient(180deg, ${base.map.sky[0]}, ${base.map.mid})`;
    el.innerHTML = `${dzEntryIcon(entry.hz, entry.mods, 64)}<b></b><span></span>`;
    (el.children[1] as HTMLElement).textContent = base.map.name();
    (el.children[2] as HTMLElement).textContent = entry.name();
  }
  startRound(): void {
    let base: Scenario;
    const forcedNow = !!this.forced;
    if (this.forced) {
      base = this.forced;
      this.forced = null;
      this.entry = (base.key && entryByKey(base.key)) || entries()[0];
    } else {
      if (!this.proxima) this.sorteia();
      this.entry = this.proxima!.entry;
      base = this.proxima!.base;
      this.proxima = null;
    }
    this.isNew = !loadPedia().seen[this.entry.key];
    // cópia: o desastre duplo dinâmico mexe na lista desta rodada sem mudar o cenário salvo
    this.sc = { ...base, disasters: [...base.disasters] };
    if (!this.sc.tune) this.sc.tune = { rate: 1, size: 1, speed: 1, grav: 1, slip: 1, night: false, wind: false, rain: false, fog: false, mini: false, giant: false, turbo: false, cal: 1 };
    this.rng = mulberry(this.sc.seed + this.sessionRounds * 13);
    this.training = this.progress.played < 2 || /[?&]train=1/.test(location.search);
    this.mode = loadMode();
    this.I = intensityOf(this.mode, this.sc.difficulty, this.streak, this.training);
    if (this.sc.key && this.sc.disasters.length > 1) this.I *= 0.86;
    this.I *= this.sc.tune?.cal ?? 1;
    // no 3D a estrela pesa mais: há prédio para se esconder (medido com scripts/qa/robos3d.mjs)
    this.I *= [0.9, 1.05, 1.25][this.est];
    // a vila é pequena: o mesmo tremor derrubava tudo de uma vez; meteoro no difícil estava fácil
    if (this.sc.disasters[0] === 'terremoto' && this.sc.map.id !== 'cidade') this.I *= 0.78;
    if (this.sc.disasters[0] === 'meteoros' && this.est === 2) this.I *= 1.2;
    this.tele = Math.max(0.75, Math.min(1.15, 1.25 - 0.25 * this.I));
    {
      const cr = mulberry(this.sc.seed * 3 + this.sessionRounds * 7 + this.streak);
      const d1 = this.sc.disasters[0];
      const chance = this.mode === 'facil' ? 0 : Math.min(0.6, 0.15 * (this.streak - 3) + (this.mode === 'dificil' ? 0.15 : 0));
      if (d1 !== 'meteoro' && this.sc.disasters.length === 1 && !this.training && cr() < chance) {
        const pool = (FIT[this.sc.map.id] || []).filter((d) => d !== d1 && isFluidD(d) !== isFluidD(d1) && !(isFluidD(d) && (d1 === 'calor' || d1 === 'nevasca' || d1 === 'incendio' || d1 === 'geiser')));
        if (pool.length) this.sc.disasters.push(pool[Math.floor(cr() * pool.length)]);
      }
    }
    this.active.clear();
    this.fluid = null;
    this.topOff = false;
    this.fluidMesh.visible = false;
    this.baseMesh.visible = false;
    this.env.floodY = -99;
    this.flotKey = '';
    for (const it of this.flotIt) it.on = false;
    this.flot.visible = false;
    this.wet.reset();
    this.quake = 0;
    this.wind = 0;
    this.tornado.on = false;
    this.tornado.side = 0;
    this.tornadoMesh.visible = false;
    this.tornado2.on = false;
    if (this.tornado2Mesh) this.tornado2Mesh.visible = false;
    this.dIndex = 0;
    this.roundT = 0;
    this.heat = 0;
    this.comboAt = -1;
    this.timers = {};
    this.wave.n = 0;
    this.wave.fim = 0;
    this.sandK = 0;
    this.secoT = 0;
    this.stage.k = 0;
    this.pulse.k = -1;
    this.gust.t = 0;
    this.held = 0;
    this.swimTold = false;
    this.ripCD = [];
    for (const h of this.holes) {
      h.on = false;
      h.mesh.visible = false;
    }
    for (const f of this.fires) {
      f.on = false;
      f.mesh.visible = false;
    }
    for (const c of this.coins) {
      c.on = false;
      c.mesh.visible = false;
    }
    for (const s of this.strikes) this.endStrike(s);
    for (const c of this.craters) c.visible = false;
    this.setSnow(false);
    this.build();
    this.spawnPlayers();
    this.ex.reset();
    (this.hud.querySelector('.d3-scn') as HTMLElement).textContent = (this.training ? t('dz.train', 'Treino') + ' · ' : '') + `#${this.sc.n} · ${this.entry.name()} · ${this.sc.map.name()} ` + '★'.repeat(this.sc.difficulty);
    const quiet = this.bench || forcedNow;
    this.rouletteClose?.();
    this.rouletteClose = quiet ? null : showRoulette(this.root, this.entry, { isNew: this.isNew, tele: HAZARDS[this.entry.hz[0]].tele() });
    this.setPhase('intro', quiet ? 2 : 3.6);
  }

  setPhase(p: Phase, dur: number): void {
    this.phase = p;
    this.phaseT = 0;
    this.phaseDur = dur;
    this.lastN = -1;
    this.phaseEl.classList.toggle('calm', p === 'intro' || p === 'prepare' || p === 'end');
    const d = this.sc.disasters[Math.min(this.dIndex, this.sc.disasters.length - 1)];
    (this.phaseEl.querySelector('.pi') as HTMLElement).innerHTML = p === 'end' ? icon('trophy', { size: 22 }) : p === 'intro' || p === 'prepare' ? icon('clock', { size: 22 }) : dzIcon(this.hzOf(d).icon, 22);
    // o que fazer ANTES deste desastre fica escrito até ele começar (igual ao 2D)
    (this.phaseEl.querySelector('.pl') as HTMLElement).textContent = p === 'intro' || p === 'prepare' || p === 'warn' ? prepLabel(d) : '';
    if (p === 'prepare') {
      this.hint(this.hzOf(d).tele());
      for (const pl of this.players) if (pl.bot) this.plan(pl, d);
    }
  }

  nextPhase(): void {
    switch (this.phase) {
      case 'intro':
        this.setPhase('prepare', this.training ? 20 : [14, 14, 11, 8.5, 7][this.sc.difficulty] ?? 7);
        break;
      case 'prepare':
        this.setPhase('warn', 3 * Math.max(0.85, this.tele));
        this.warnStart();
        break;
      case 'warn':
        this.setPhase('disaster', (this.sc.disasters.length > 1 ? 50 : 44) + this.sc.difficulty * 2);
        this.beginDisaster(this.sc.disasters[this.dIndex]);
        // desastre duplo: o 2º começa no meio do 1º (os dois juntos)
        this.comboAt = this.sc.disasters.length > 1 ? this.phaseDur * 0.45 : -1;
        break;
      case 'disaster':
        this.endRound();
        break;
      case 'end':
        this.progress.next = (this.progress.next % 100) + 1;
        saveProgress(this.progress);
        this.startRound();
        break;
    }
  }

  warnStart(): void {
    // o aviso visual é o cartão único (hudTick): ícone + contagem + seta
    audio.siren(2.5);
    tap('heavy');
  }

  endDisasters(all: boolean): void {
    // entre desastres de um cenário duplo: o fluido baixa, golpes param
    if (all || (this.fluid && this.fluid.dir === 0)) {
      if (this.fluid) this.fluid.target = all ? 0 : Math.min(this.fluid.level, 0.5);
    }
    this.quake = 0;
    this.tornado.on = false;
    this.tornadoMesh.visible = false;
    this.tornado2.on = false;
    if (this.tornado2Mesh) this.tornado2Mesh.visible = false;
    this.wind = 0;
    this.gust.t = 0;
    this.wave.n = 0;
    if (this.fluid) this.fluid.base = 0;
    this.active.clear();
  }

  endRound(): void {
    const me = this.me;
    const survived = me.alive;
    const alive = this.players.filter((p) => p.alive).length;
    this.sessionRounds++;
    this.progress.played++;
    let coins: number;
    if (survived) {
      this.streak++;
      if (this.streak > this.progress.best) this.progress.best = this.streak;
      coins = 70 + this.sc.difficulty * 15 + Math.min(10, this.streak - 1) * 6 + this.held * 6;
      audio.cash();
      success();
      bigMoment(t('dz.survived', 'Sobreviveu!'), { icon: 'trophy', sub: '+' + coins, ms: 1300 });
    } else {
      this.streak = 0;
      coins = 8 + Math.round(Math.min(60, me.outT) * 0.6) + Math.floor((this.held * 6) / 2);
      bigMoment(t('dz.lost', 'Quase!'), { color: 'linear-gradient(90deg,#5b6bb0,#2c3f7a)', ms: 1100 });
    }
    addCoins(coins);
    this.sessionCoins += coins;
    saveProgress(this.progress);
    if (!this.bench) markSeen(this.entry.key, survived);
    reportRun({ game: 'disaster', score: this.streak, coins, durationSec: Math.round(this.roundT), won: survived, place: survived ? 1 : alive + 1, stats: { scenario: this.sc.n, streak: this.streak, difficulty: this.sc.difficulty, mode: 3 } });
    this.endDisasters(true);
    this.setPhase('end', 3.2);
  }

  /* ------------------------------ desastres ------------------------------ */

  hazardFrom(d: DisasterId): number {
    // ângulo (rad, no mundo) de onde o desastre vem; NaN = de cima/de todo lado
    if (d === 'tsunami') return Math.PI; // vem de -x
    if (d === 'avalanche') return NaN;
    if (d === 'vulcao') return 0; // vulcão em +x
    if (d === 'tornado') {
      if (!this.tornado.side) this.tornado.side = this.rng() < 0.5 ? -1 : 1;
      return this.tornado.side < 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    return NaN;
  }

  beginDisaster(d: DisasterId): void {
    this.active.add(d);
    const I = this.I;
    const duo = this.sc.disasters.length > 1 ? 0.85 : 1;
    const dur = this.phaseDur;
    const fl = (kind: FluidKind, target: number, rate: number, dir = 0, speed = 0) => {
      const level = this.fluid && this.fluid.kind === kind && !this.fluid.dir ? this.fluid.level : 0;
      const front = dir > 0 ? -ISLAND_R - 8 : dir < 0 ? ISLAND_R + 8 : 0;
      this.fluid = { kind, level, target: target * duo, rate, front, dir, speed, base: 0 };
      const fs = this.tn.fluid;
      const c = fs === 'jelly' ? 0xff6ec8 : fs === 'choco' ? 0x7a4a2a : fs === 'bubble' ? 0xe8f6ff : fs === 'mud' ? 0x7a5233 : kind === 'water' ? 0x3aa0ff : kind === 'lava' ? 0xff6a1e : kind === 'goo' ? 0x7be04a : 0xf4f8ff;
      this.fluidMat.color.setHex(c);
      this.fluidMat.emissive.setHex(kind === 'lava' ? 0xff3a00 : 0x000000);
      this.fluidMat.emissiveIntensity = kind === 'lava' ? 0.6 : 0;
      this.fluidMat.opacity = kind === 'snow' || kind === 'lava' ? 1 : 0.78;
      this.fluidMesh.visible = true;
      this.env.setFluid(fs ?? kind);
    };
    switch (d) {
      case 'enchente':
        fl('water', this.peak3('enchente') / 3, 0.12 + 0.05 * I);
        this.stage.k = 0;
        this.stage.next = dur * 0.28;
        this.stage.warned = false;
        this.timers.stormbolt = 6;
        break;
      case 'acido':
        fl('goo', this.peak3('acido') / 3, 0.07 + 0.04 * I);
        this.stage.k = 0;
        this.stage.next = dur * 0.28;
        this.stage.warned = false;
        this.timers.acido = 2;
        break;
      case 'tsunami':
        // várias ondas, cada uma maior; a água que fica sobe a cada onda
        fl('water', 0, 0.9, 1, 7.5 + 2 * I);
        this.wave.n = Math.max(2, Math.min(4, Math.round(1.5 + 1.2 * I)));
        this.wave.k = 0;
        this.wave.next = (dur - 4) / this.wave.n;
        this.wave.warned = false;
        this.startWave();
        break;
      case 'vulcao':
        // a lava desce do vulcão (+x) numa frente lenta e sobe em pulsos; bombas miradas deixam fogo.
        // "O chão é lava": sobe por igual (sem bombas)
        if (this.tn.lavaFloor) fl('lava', (this.peak3('vulcao') * 1.15) / 3, 0.045 + 0.015 * I);
        else fl('lava', this.peak3('vulcao') / 3, 0.05, -1, 1.0 + 0.45 * I);
        this.stage.k = 0;
        this.stage.next = dur * 0.28;
        this.timers.vulcao = 2;
        break;
      case 'avalanche':
        fl('snow', this.peak3('avalanche') / 3, 0.08 + 0.04 * I);
        this.stage.k = 0;
        this.stage.next = dur * 0.28;
        this.stage.warned = false;
        this.setSnow(true);
        this.windDir = this.rng() < 0.5 ? -1 : 1;
        this.timers.avalanche = 2;
        break;
      case 'terremoto':
        this.quake = 0.05;
        this.pulse.t = 0;
        this.pulse.k = -1;
        this.pulse.warned = false;
        this.timers.terremoto = 1.5;
        break;
      case 'tornado': {
        const side = this.tornado.side || (this.rng() < 0.5 ? -1 : 1);
        this.tornado.on = true;
        this.tornado.x = (this.rng() - 0.5) * 20;
        this.tornado.z = side * (ISLAND_R + 6);
        this.tornado.vx = 0;
        this.tornado.vz = -side * 2;
        this.tornado.r = (2.4 + 0.25 * I) * this.tn.size;
        this.tornadoMesh.visible = true;
        this.tornadoMesh.scale.setScalar(this.tn.size);
        if (this.tn.hurricane) {
          this.windDir = this.rng() < 0.5 ? -1 : 1;
          this.wind = this.windDir * (1.8 + 0.4 * I);
          if (!this.fluid) fl('water', 0.6 + 0.3 * I, 0.02);
        }
        this.ripCD = this.houses.map(() => 0);
        this.timers.tornado = 3;
        this.tgt1 = -1;
        this.tgt1T = 0;
        break;
      }
      case 'sumidouro':
        this.timers.sumidouro = 1;
        break;
      case 'areia':
        this.gust.a = this.rng() * Math.PI * 2;
        this.gust.next = 2;
        this.gust.t = 0;
        this.gust.warned = false;
        break;
      case 'meteoros':
      case 'meteoro':
      case 'raios':
        this.timers[d] = 1.2;
        if (d === 'raios' && !this.fluid) fl('water', 0.35 + 0.2 * I, 0.012);
        break;
      default:
        this.ex.begin(d);
        break;
    }
    if (this.tn.rain && !this.fluid) fl('water', 0.45 + 0.2 * I, 0.02);
  }

  /** nível final de cada fluido no 3D (m) */
  peak3(d: DisasterId): number {
    const I = this.I;
    if (d === 'enchente') return 1.8 + 1.2 * I;
    if (d === 'acido') return 1.0 + 0.6 * I;
    if (d === 'vulcao') return 0.9 + 0.5 * I;
    if (d === 'avalanche') return 1.2 + 0.8 * I;
    return 0;
  }

  startWave(): void {
    const f = this.fluid;
    if (!f) return;
    const k = this.wave.k;
    f.front = -ISLAND_R - 10;
    f.level = Math.max(f.base, 0.05);
    f.target = (2.6 + 1.2 * this.I) * (0.75 + 0.3 * k) * (this.sc.disasters.length > 1 ? 0.85 : 1);
    this.wave.warned = false;
    this.shake = Math.max(this.shake, 0.3);
  }

  /** aviso no meio do desastre (onda, tremor, rajada, desastre duplo): faixa + sirene */
  alert3(ic: DzIcon, msg: string, secs = 0): void {
    audio.siren(Math.min(1.6, secs || 1.6));
    tap('medium');
    if (secs > 0) {
      this.alertK = ic;
      this.alertT = secs;
    }
    this.hint(msg, 'alert');
  }

  /** UMA dica por vez no topo (nada de toasts empilhados); alertas passam na frente */
  hint(msg: string, kind: '' | 'alert' | 'good' = ''): void {
    if (!msg || this.bench) return;
    const pri = kind === 'alert' ? 3 : kind === 'good' ? 2 : 1;
    if (this.hintT > 0 && pri < this.hintPri && this.hintT > 1.2) return;
    if (this.hintEl.textContent !== msg) this.hintEl.textContent = msg;
    this.hintEl.className = 'd3-hint on' + (kind ? ' ' + kind : '') + (this.warnEl.classList.contains('on') ? ' low' : '');
    this.hintT = kind === 'alert' ? 2.6 : 3.2;
    this.hintPri = pri;
  }
  /** perigo do catálogo que roda neste motor (nome/aviso/ícone certos) */
  hzOf(d: DisasterId): { name: () => string; tele: () => string; icon: string } {
    const e = this.entry;
    if (e) for (const h of e.hz) if (HAZARDS[h].engine === d) return HAZARDS[h];
    const D = DISASTERS[d];
    return { name: D.name, tele: D.hint, icon: d };
  }
  get tn(): Tune {
    return this.sc.tune!;
  }
  /** para onde olhar (screenshots): a ameaça principal agora */
  threatPos(): { x: number; z: number; y?: number } | null {
    const e = this.ex.threatPos();
    if (e) return e;
    if (this.tornado.on) return { x: this.tornado.x, z: this.tornado.z, y: 5 };
    if (this.fluid && this.fluid.dir) return { x: this.fluid.front, z: this.me.pos.z };
    const s = this.strikes.find((o) => o.on);
    if (s) return { x: s.x, z: s.z };
    return null;
  }
  /** banco de testes (sem DOM extra, sem Desastrepédia) */
  bench = false;

  /** relógio de golpes por chave: chama fn quando zera e recarrega com base·(0,7..1,3) */
  tick(key: string, dt: number, fn: () => void, base: number): void {
    const v = (this.timers[key] ?? 1) - dt;
    if (v > 0) {
      this.timers[key] = v;
      return;
    }
    fn();
    this.timers[key] = Math.max(0.3, base) * (0.7 + this.rng() * 0.6);
  }

  /** alvo dos golpes: sorteio com peso para quem está parado */
  pickTarget(): P3 | null {
    let tot = 0;
    for (const p of this.players) if (p.alive) tot += 1 + Math.min(5, p.idle * 0.8);
    let r = this.rng() * tot;
    for (const p of this.players) {
      if (!p.alive) continue;
      r -= 1 + Math.min(5, p.idle * 0.8);
      if (r <= 0) return p;
    }
    return null;
  }

  tgt1 = -1;
  tgt1T = 0;

  holeAt(x: number, z: number, r: number, warn: number, life: number, grow: number): void {
    const h = this.holes.find((o) => !o.on);
    if (!h) return;
    const d = Math.hypot(x, z);
    if (d > ISLAND_R - 3) {
      x *= (ISLAND_R - 3) / d;
      z *= (ISLAND_R - 3) / d;
    }
    h.on = true;
    h.x = x;
    h.z = z;
    h.r = r;
    h.warn = warn;
    h.life = life;
    h.grow = grow;
    h.mesh.visible = true;
  }

  inHole(x: number, z: number, margin = 0): boolean {
    for (const h of this.holes) if (h.on && h.warn <= 0 && Math.hypot(x - h.x, z - h.z) < h.r - margin) return true;
    return false;
  }

  /** o tornado arranca o telhado: some a malha e a colisão, voam pedaços; a casa deixa de ser abrigo */
  ripRoof(i: number): void {
    const h = this.houses[i];
    if (!h || h.ripped) return;
    if (this.kit && !this.kit.shelters[i]?.roof.length) return;
    h.ripped = true;
    // as placas do telhado (prefab) voam na direção do vento/do funil
    let dx = this.wind ? Math.sign(this.wind) : 0;
    let dz = 0;
    if (this.tornado.on) {
      const l = Math.hypot(h.x - this.tornado.x, h.z - this.tornado.z) || 1;
      dx = -(h.z - this.tornado.z) / l;
      dz = (h.x - this.tornado.x) / l;
    } else if (this.gust.t > 0 || this.active.has('areia')) {
      dx = Math.cos(this.gust.a);
      dz = Math.sin(this.gust.a);
    }
    if (!dx && !dz) {
      const a = this.rng() * Math.PI * 2;
      dx = Math.cos(a);
      dz = Math.sin(a);
    }
    this.obra.blowRoof(i, dx, dz);
    this.puff(new THREE.Vector3(h.x, h.h + 0.5, h.z), 10, 6);
    audio.crack();
    this.ripGrace = 1.6;
    this.ripHouse = i;
    if (this.insideHouseIdx(this.me) === i) this.hint(this.active.has('tornado') ? t('dz.al.roof', 'O tornado arrancou o telhado! Corra!') : t('dz.al.roofGone', 'O telhado voou! Procure outro abrigo!'), 'alert');
  }
  ripGrace = 0;
  ripHouse = -1;
  crackT = 0;

  insideHouseIdx(p: P3): number {
    for (let i = 0; i < this.houses.length; i++) {
      const b = this.houses[i].inner;
      if (p.pos.x > b.x0 && p.pos.x < b.x1 && p.pos.z > b.z0 && p.pos.z < b.z1 && p.pos.y < b.y1 - 0.5) return i;
    }
    return -1;
  }

  setSnow(on: boolean): void {
    // a neve agora é do clima do ambiente (env3d); aqui só a velha nuvem de pontos fica desligada
    if (on || !on) return;
    if (!on) {
      if (this.snow) this.snow.visible = false;
      return;
    }
    if (!this.snow) {
      const n = [200, 400, 700, 1000][this.tier];
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 60;
        pos[i * 3 + 1] = Math.random() * 20;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 60;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18 }));
      this.scene.add(this.snow);
    }
    this.snow.visible = true;
  }

  /** golpe num ponto exato (brasa no alto, pisão…) */
  spawnStrikeAt(kind: Strike['kind'], x: number, z: number): void {
    const s = this.spawnStrike(kind);
    if (!s) return;
    s.x = x;
    s.z = z;
    s.y = this.topAt(x, z);
    this.drape(s);
  }

  spawnStrike(kind: Strike['kind'], onlyHigh = false): Strike | null {
    const s = this.strikes.find((x) => !x.on);
    if (!s) return null;
    const I = this.I;
    let x: number;
    let z: number;
    let T = 1.5 * this.tele;
    let r = 2.3 + 0.3 * I;
    // mira onde o jogador VAI estar (posição + velocidade)
    const aimAt = (p: P3, lead: number) => {
      x = p.pos.x + p.vel.x * T * lead + (this.rng() - 0.5) * 1.6;
      z = p.pos.z + p.vel.z * T * lead + (this.rng() - 0.5) * 1.6;
    };
    const a0 = this.rng() * Math.PI * 2;
    const r0 = Math.sqrt(this.rng()) * (ISLAND_R - 2);
    x = Math.cos(a0) * r0;
    z = Math.sin(a0) * r0;
    if (kind === 'bolt') {
      // raio prefere o mais ALTO (lição: o alto atrai raio)
      T = 1.3 * this.tele;
      r = 2.1;
      let hi: P3 | null = null;
      for (const p of this.players) if (p.alive && p.pos.y > 1.2 && (!hi || p.pos.y > hi.pos.y)) hi = p;
      if (hi && (onlyHigh || this.rng() < 0.45)) aimAt(hi, 0.5);
      else if (onlyHigh) return null;
      else if (this.rng() < 0.55) {
        const p = this.pickTarget();
        if (p) aimAt(p, 0.6);
      }
    } else if (kind === 'debris') {
      // destroço arremessado (tornado / rajada de areia) até quem está perto; pule ou abrigue-se
      T = 1.25 * this.tele;
      r = 2.0;
      const p = this.pickTarget();
      if (!p) return null;
      aimAt(p, 0.6);
    } else {
      if (kind === 'drop') {
        T = 1.2 * this.tele;
        r = 0.9;
      } else if (kind === 'bomb') {
        T = 1.6 * this.tele;
        r = 1.8;
      } else if (kind === 'rock') {
        T = 1.4 * this.tele;
        r = 1.8;
      }
      const p = this.rng() < (kind === 'meteor' ? 0.45 : 0.55) ? this.pickTarget() : null;
      if (p) aimAt(p, 0.75);
    }
    s.on = true;
    s.moved = false;
    s.kind = kind;
    s.x = x!;
    s.z = z!;
    s.y = this.topAt(s.x, s.z);
    s.r = r;
    s.T = s.t = T;
    if (kind === 'bomb') {
      s.sx = ISLAND_R + 10;
      s.sy = 14;
      s.sz = 0;
    } else if (kind === 'debris') {
      const tn = this.tornado.on ? this.tornado : null;
      const ga = this.gust.a;
      s.sx = tn ? tn.x : s.x - Math.cos(ga) * 22;
      s.sy = tn ? 3 : s.y + 1.2;
      s.sz = tn ? tn.z : s.z - Math.sin(ga) * 22;
    } else if (kind === 'drop') {
      s.sx = s.x;
      s.sy = 26;
      s.sz = s.z;
    } else {
      s.sx = s.x - 14;
      s.sy = 30;
      s.sz = s.z - 6;
    }
    const ringM = s.ring.material as THREE.ShaderMaterial;
    (ringM.uniforms.uC.value as THREE.Color).setHex(kind === 'bolt' ? 0xffe14d : kind === 'drop' ? 0x8af04a : kind === 'debris' ? 0xffb03a : 0xff3355);
    s.ring.visible = true;
    s.rock.visible = kind !== 'bolt';
    const rm = s.rock.material as THREE.MeshStandardMaterial;
    rm.color.setHex(kind === 'drop' ? 0x8af04a : kind === 'debris' || kind === 'rock' ? 0x8a6a4a : 0xff7a2e);
    rm.emissive.setHex(kind === 'meteor' || kind === 'bomb' ? 0xff4a10 : 0x000000);
    s.rock.scale.setScalar(kind === 'drop' ? 0.45 : kind === 'debris' ? 0.6 : 1);
    // pele do catálogo: granizo, doces, melancias, pianos, estrelas
    const sk = kind === 'meteor' ? this.tn.strike : undefined;
    if (sk) {
      s.r *= this.tn.size;
      const col = sk === 'hail' ? 0xeaf6ff : sk === 'candy' ? 0xff3d8b : sk === 'melon' ? 0x3fbf5a : sk === 'piano' ? 0x1b1b2c : sk === 'star' ? 0xffe14d : 0xff7a2e;
      rm.color.setHex(col);
      rm.emissive.setHex(sk === 'star' ? 0xffb000 : sk === 'meteor' ? 0xff4a10 : 0x000000);
      s.rock.scale.setScalar(sk === 'hail' ? 0.45 : sk === 'piano' ? 1.6 : sk === 'melon' ? 1.15 : 1);
      if (sk === 'piano') s.rock.scale.set(2.2, 1.3, 1.2);
    } else if (kind === 'meteor') s.r *= this.tn.size;
    if (kind !== 'debris') this.firstHit(s, s.sx, s.sy, s.sz);
    this.drape(s);
    return s;
  }
  /** o golpe para na primeira estrutura do caminho: a marca e o estrago ficam nela, nunca atrás dela */
  private firstHit(s: Strike, x: number, y: number, z: number): boolean {
    if (!this.kit) return false;
    const [dx, dy, dz] = [s.x - x, s.y - y, s.z - z];
    const h = this.kit.cast(x, y, z, dx, dy, dz);
    if (h.t >= 0.995) return false;
    s.x = x + dx * h.t;
    s.z = z + dz * h.t;
    s.y = y + dy * h.t;
    return true;
  }

  /** assenta a marca no relevo: calçada, meio-fio, telhado e buraco, ponto por ponto */
  private drape(s: Strike): void {
    const P = s.ring.geometry.getAttribute('position') as THREE.BufferAttribute;
    const U = s.ring.geometry.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      const x = s.x + U.getX(i) * s.r;
      const z = s.z + U.getY(i) * s.r;
      P.setXYZ(i, x, Math.max(-1.5, this.topAt(x, z, s.y + 0.7)) + 0.035, z);
    }
    P.needsUpdate = true;
  }

  endStrike(s: Strike): void {
    s.on = false;
    s.ring.visible = false;
    s.rock.visible = false;
  }

  /** há uma estrutura entre o golpe e a pessoa? */
  private shielded(s: Strike, p: P3): boolean {
    if (!this.kit) return false;
    const y = p.pos.y + PH * 0.6;
    // sai um pouco da superfície atingida, na direção de onde o golpe veio
    const l = Math.hypot(s.sx - s.x, s.sy - s.y, s.sz - s.z) || 1;
    const [ox, oy, oz] = s.kind === 'bolt' ? [s.x, s.y + 0.15, s.z] : [s.x + ((s.sx - s.x) / l) * 0.3, s.y + 0.15 + (Math.max(0, s.sy - s.y) / l) * 0.3, s.z + ((s.sz - s.z) / l) * 0.3];
    return this.kit.cast(ox, oy, oz, p.pos.x - ox, y - oy, p.pos.z - oz).t < 0.98;
  }
  impact(s: Strike): void {
    this.endStrike(s);
    // o que estava no caminho pode ter caído (ou aparecido) desde a mira
    if (s.kind === 'bolt') {
      s.y = this.topAt(s.x, s.z);
      this.firstHit(s, s.x, s.y + 32, s.z);
    }
    const p = new THREE.Vector3(s.x, s.y, s.z);
    if (s.kind === 'bolt') {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 9; i++) pts.push(new THREE.Vector3(s.x + (i && i < 8 ? (Math.random() - 0.5) * 1.6 : 0), s.y + 30 - i * (30 / 8), s.z + (i && i < 8 ? (Math.random() - 0.5) * 1.6 : 0)));
      this.bolt.geometry.setFromPoints(pts);
      this.bolt.visible = true;
      this.boltT = 0.18;
      audio.crack();
    } else {
      if (s.kind !== 'drop') {
        const c = this.craters[this.craterHead++ % this.craters.length];
        c.visible = false;
        // cidade: pedra que chega ao chão fura de verdade
        const lig = s.kind === 'debris' || (s.kind === 'meteor' && (this.tn.strike === 'hail' || this.tn.strike === 'candy' || this.tn.strike === 'melon'));
        if (this.digs && this.kit && s.y < 0.3 && !lig) this.kit.dig(s.x, s.z, Math.min(2.4, Math.max(0.75, s.r * (s.kind === 'rock' ? 0.5 : 0.72))), Math.min(1.25, 0.45 + s.r * 0.3));
        c.scale.setScalar(s.r * 0.8);
        c.position.set(s.x, s.y + 0.03, s.z);
      }
      this.puff(p, s.kind === 'drop' ? 4 : 8, 5);
      if (Math.hypot(s.x - this.me.pos.x, s.z - this.me.pos.z) < 18) {
        audio.hit();
        this.shake = Math.max(this.shake, s.kind === 'drop' ? 0.1 : 0.35);
        this.fpcam.addShake(s.kind === 'drop' ? 0.15 : 0.5);
      }
      // meteoros e bombas deixam fogo no chão (seco) por alguns segundos (granizo/doces/pianos não)
      const skin = s.kind === 'meteor' ? this.tn.strike : undefined;
      if (((s.kind === 'meteor' && (!skin || skin === 'meteor')) || s.kind === 'bomb') && s.y < 0.3 && !(this.fluid && this.fluid.level > 0.1)) {
        const fi = this.fires.find((o) => !o.on) ?? this.fires[0];
        fi.on = true;
        fi.x = s.x;
        fi.z = s.z;
        fi.r = s.r * 0.6;
        fi.y = 0;
        fi.t = 2 + 1.2 * this.I;
        fi.mesh.visible = true;
      }
    }
    // casas: o impacto arrebenta as peças em volta (perto explode em lascas, longe solta e voa)
    {
      const sk = s.kind === 'meteor' ? this.tn.strike : undefined;
      const pw = s.kind === 'bomb' ? 240 : s.kind === 'meteor' ? (sk === 'hail' ? 14 : sk === 'melon' || sk === 'candy' ? 110 : 230) : s.kind === 'rock' ? 95 : s.kind === 'debris' ? 9 : s.kind === 'bolt' ? 120 : 8;
      this.obra.blast(s.x, s.y + 0.4, s.z, s.r, pw * Math.min(1.3, 0.75 + 0.25 * this.I));
    }
    // escombros voam
    for (const d of this.dyn) {
      const b = d.body;
      const dx = b.position.x - s.x;
      const dz = b.position.z - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist < s.r * 2.2) {
        b.wakeUp();
        const k = (1 - dist / (s.r * 2.2)) * (d.heavy ? 40 : 8);
        b.applyImpulse(new CANNON.Vec3((dx / (dist || 1)) * k, k * 1.2, (dz / (dist || 1)) * k));
      }
    }
    // hitbox generosa: só cai quem está bem dentro do círculo (70% do raio desenhado)
    for (const pl of this.players) {
      if (!pl.alive) continue;
      const d = Math.hypot(pl.pos.x - s.x, pl.pos.z - s.z);
      // areia: a casa só protege se a porta não estiver virada para o vento (a porta fica no lado −z)
      const sheltered = this.insideHouse(pl) && !(s.kind === 'debris' && this.active.has('areia') && Math.sin(this.gust.a) > 0.2);
      if (d < s.r * 0.7 && Math.abs(pl.pos.y - s.y) < 2.2 && !sheltered && !this.shielded(s, pl)) this.knockOut(pl, s.kind);
      // raio na água: quem está nadando perto leva choque
      else if (s.kind === 'bolt' && pl.swim && d < 4 && !this.shielded(s, pl)) this.knockOut(pl, 'choque');
      else if (d < s.r * 1.6) {
        pl.vel.x += ((pl.pos.x - s.x) / (d || 1)) * 4;
        pl.vel.z += ((pl.pos.z - s.z) / (d || 1)) * 4;
      }
    }
  }

  /** cor da poeira (areia, neve, fumaça) */
  puffCol = 0xe8e0d0;
  puff(at: THREE.Vector3, n: number, sp: number): void {
    // poeira/fumaça pelas partículas de GPU do gfx (uma chamada de desenho para todas; o orçamento por nível é de lá)
    const fxp = this.env.gfx?.particles;
    if (fxp) {
      fxp.burst('dust', at, { count: Math.max(2, Math.round(n * 0.9)), speed: Math.max(0.5, sp * 0.4), size: 1.5, color: this.puffCol });
      return;
    }
    n = Math.max(1, Math.round(n * this.q.particleBudget));
    for (let i = 0; i < n; i++) {
      const p = this.puffs[this.puffHead++ % this.puffs.length];
      p.m.visible = true;
      p.m.position.copy(at);
      p.m.scale.setScalar(0.7 + Math.random() * 0.6);
      p.v.set((Math.random() - 0.5) * sp, Math.random() * sp * 0.8, (Math.random() - 0.5) * sp);
      p.life = 0.6 + Math.random() * 0.4;
      ((p.m.material as unknown) as THREE.SpriteMaterial).color.setHex(this.puffCol);
    }
  }

  updateDisasters(dt: number): void {
    const I = this.I;
    const f = this.fluid;
    const dis = this.phase === 'disaster';
    if (dis) this.heat = Math.min(1, this.phaseT / Math.max(1, this.phaseDur));
    const k = I * (1 + 0.55 * this.heat) * (this.training ? 0.7 : 1) * (this.sc.disasters.length > 1 ? 0.72 : 1);
    if (this.ripGrace > 0) this.ripGrace -= dt;
    // desastre duplo: o 2º começa no meio do 1º (os dois juntos)
    if (dis && this.comboAt >= 0 && this.phaseT >= this.comboAt) {
      this.comboAt = -1;
      this.dIndex = Math.min(1, this.sc.disasters.length - 1);
      const d2 = this.sc.disasters[this.dIndex];
      this.alert3('combo', t('dz.combo', 'Desastre duplo!') + ' ' + this.hzOf(d2).name() + '!');
      this.beginDisaster(d2);
      for (const pl of this.players) if (pl.bot && pl.alive) this.plan(pl, d2);
    }
    if (f) {
      if (f.dir) {
        f.front += f.speed * f.dir * dt;
        const past = f.dir > 0 ? f.front > ISLAND_R + 10 : f.front < -ISLAND_R - 10;
        if (past && this.wave.n > 0) {
          // a onda passou: recua até o que FICA (sobe a cada onda)
          const keep = f.target * (this.wave.k + 1 >= this.wave.n ? 0.9 : 0.7);
          // depois da última onda a água escoa de volta para o mar (não fica parada até o fim)
          if (this.wave.k + 1 >= this.wave.n) {
            this.wave.fim = (this.wave.fim ?? 0) + dt;
            if (this.wave.fim > 5) f.base = Math.max(0, f.base - dt * 0.42);
            else if (f.base < keep) f.base = Math.min(keep, f.base + dt * 0.4);
          } else if (f.base < keep) f.base = Math.min(keep, f.base + dt * 0.4);
          f.level = Math.max(f.base, f.level - dt * 0.35);
        }
        if (!past || this.wave.n === 0) f.level += Math.max(-0.4 * dt, Math.min(f.rate * dt * 4, f.target - f.level));
      } else f.level += Math.max(-0.4 * dt, Math.min(f.rate * dt, f.target - f.level));
      if (!Number.isFinite(f.level)) f.level = 0;
      const lv = Math.max(0.02, f.level);
      // água que ficou das ondas anteriores: lâmina na ilha toda
      const bm = this.baseMesh;
      const SPAN = ISLAND_R * 2 + 90;
      // mapa com mar: UMA água por lugar. O mar do gfx sobe e vira a água que fica (base) e a enchente
      // parada; a superfície do jogo só cobre a onda enquanto ela está mais alta que o mar. Antes eram três
      // superfícies quase na mesma altura (mar, base e superfície) brigando: o "remendo ciano de borda reta".
      const seaWater = !!this.env.ocean && f.kind === 'water';
      const gonePast = f.dir > 0 ? f.front > ISLAND_R + 10 : f.front < -ISLAND_R - 10;
      this.topOff = seaWater && (!f.dir || (gonePast && f.level - f.base < 0.12));
      if (f.dir && f.base > 0.05 && !seaWater) {
        bm.visible = true;
        bm.scale.set(SPAN, 1, SPAN);
        bm.position.set(0, f.base, 0);
      } else bm.visible = false;
      // mapas de ilha: o mar sobe junto com a enchente (a borda da água emenda no mar)
      this.env.floodY = f.kind === 'water' ? (f.dir ? (f.base < 0.05 ? -99 : this.topOff ? f.base : Math.min(f.base, lv - 0.3)) : lv) : -99;
      if (f.dir) {
        // região coberta: atrás da frente (tsunami vem de −x; lava vem de +x) + o nível que ficou no resto
        const x0 = f.dir > 0 ? -SPAN / 2 : f.front;
        const x1 = f.dir > 0 ? f.front : SPAN / 2;
        const w = Math.max(0.1, x1 - x0);
        // caixa só para a "parede" da frente da onda (fundo enterrado, laterais bem longe)
        this.fluidMesh.scale.set(1, 1, 1);
        this.fluidMesh.position.set(f.front, 0, 0);
        this.fluidTop.scale.set(w, 1, SPAN);
        this.fluidTop.position.set(x0 + w / 2, lv, 0);
        for (const d of this.dyn) {
          const b = d.body;
          const near = f.dir > 0 ? b.position.x < f.front && b.position.x > f.front - 6 : b.position.x > f.front && b.position.x < f.front + 6;
          if (near && b.position.y < lv + 0.5) {
            b.wakeUp();
            b.applyForce(new CANNON.Vec3(f.dir * b.mass * 14, b.mass * 4, 0));
          }
        }
        if (dis && f.kind === 'lava') this.lavaQueima(dt, f);
        // a frente da onda arrebenta paredes/janelas baixas
        if (dis) this.obra.wave(dt, f.front, f.dir, lv, (f.kind === 'lava' ? 35 : 75) * I, f.kind === 'lava' ? 1 : (this.sc.map.id === 'cidade' ? [1, 6, 11] : [7, 12, 16])[this.est]);
        // caldo: a frente da onda pega quem está embaixo (perde fôlego e é arrastado)
        if (dis && f.kind === 'water')
          for (const p of this.players) {
            if (!p.alive || p.hit > 0) continue;
            const u = (f.front - p.pos.x) * f.dir;
            // a parede que se VÊ vai até a crista (acima do nível que fica): quem está nessa faixa é empurrado;
            // só quem está abaixo do nível toma o caldo inteiro (perde fôlego). Casa fechada fica seca
            const crestY = lv + Math.min(3.4, 1.0 + 0.8 * lv) * 0.8;
            if (u < 0 || u > 1.6 || p.pos.y > crestY || this.seco(p.pos.x, p.pos.y, p.pos.z)) continue;
            const deep = p.pos.y <= lv - 0.2;
            p.hit = deep ? 1.2 : 0.7;
            p.om = f.dir * 7;
            if (deep) p.air -= 0.6 * I;
            p.vel.x += f.dir * (deep ? 6 : 8);
            p.vel.y = Math.max(p.vel.y, 3);
            if (p.self) {
              tap('heavy');
              this.fpcam.addShake(0.6);
            }
          }
      } else {
        if (dis && f.kind === 'lava') this.lavaQueima(dt, f);
        // enchente parada: só a superfície (o chão/barranco esconde a borda; no mar ela some no mar que subiu)
        this.fluidMesh.scale.set(1, 1, 1);
        this.fluidMesh.position.set(0, -50, 0);
        this.fluidTop.scale.set(SPAN, 1, SPAN);
        this.fluidTop.position.set(0, lv, 0);
      }
      if (f.level <= 0.01 && f.target <= 0 && f.base <= 0 && !this.wave.n) {
        this.fluid = null;
        this.topOff = false;
        this.fluidMesh.visible = false;
        this.baseMesh.visible = false;
        this.env.floodY = -99;
      }
    }
    if (dis) {
      // ondas do tsunami
      if (this.wave.n > 0 && f && f.dir > 0 && this.wave.k + 1 < this.wave.n) {
        this.wave.next -= dt;
        if (!this.wave.warned && this.wave.next <= 2.8 * this.tele) {
          this.wave.warned = true;
          this.alertK = 'wave';
          this.alertT = 2.8 * this.tele;
          this.alert3('wave', t('dz.al.wave', 'Onda {n}!', { n: this.wave.k + 2 }));
        }
        if (this.wave.next <= 0) {
          this.wave.k++;
          this.wave.next = (this.phaseDur - 4) / this.wave.n;
          this.startWave();
        }
      }
      // pulsos: sobe, pausa, sobe mais (com aviso)
      const fd = (['enchente', 'acido', 'vulcao', 'avalanche'] as DisasterId[]).find((d) => this.active.has(d));
      if (f && fd && this.stage.k < 2) {
        this.stage.next -= dt;
        if (!this.stage.warned && this.stage.next <= 2.2 * this.tele) {
          this.stage.warned = true;
          this.alertK = fd;
          this.alertT = 2.2 * this.tele;
          this.alert3(fd, fd === 'vulcao' ? t('dz.al.lava', 'Mais lava!') : t('dz.al.rise', 'Vai subir mais!'));
        }
        if (this.stage.next <= 0) {
          this.stage.k++;
          this.stage.next = this.phaseDur * 0.28;
          this.stage.warned = false;
          f.target += this.peak3(fd) / 3;
          f.rate *= 1.2;
        }
      }
      // terremoto: tremor + 2 réplicas; cada um derruba torres e abre rachaduras
      if (this.active.has('terremoto')) {
        const P = this.pulse;
        P.t += dt;
        const period = 15;
        const plen = 5 + 1.6 * I;
        const kk = Math.floor(P.t / period);
        const inP = kk < 3 && P.t - kk * period < plen;
        if (kk !== P.k && kk < 3) {
          P.k = kk;
          P.warned = false;
          for (const d of this.dyn) {
            if (!d.heavy || this.rng() > 0.35 + 0.15 * I) continue;
            d.body.wakeUp();
            d.body.applyImpulse(new CANNON.Vec3((this.rng() - 0.5) * 60, 4, (this.rng() - 0.5) * 60));
          }
          for (let i = 0; i < 1 + Math.round(1.4 * I) + kk; i++) {
            const p = this.rng() < (this.sc.map.id === 'cidade' ? 0.6 : 0.4) ? this.pickTarget() : null;
            const a = this.rng() * Math.PI * 2;
            const rr = Math.sqrt(this.rng()) * (ISLAND_R - 4);
            this.holeAt(p ? p.pos.x + (this.rng() - 0.5) * 2 : Math.cos(a) * rr, p ? p.pos.z + (this.rng() - 0.5) * 2 : Math.sin(a) * rr, 1.5 + this.rng() * 0.8 * I, 1.7 * this.tele, 4.5 + 2 * I, 0);
          }
        }
        if (!inP && kk < 2 && P.t - kk * period > period - 1.8 * this.tele && !P.warned) {
          P.warned = true;
          this.alertK = 'terremoto';
          this.alertT = 1.8 * this.tele;
          this.alert3('terremoto', t('dz.al.quake', 'Tremor!'));
        }
        const qt = inP ? (kk === 0 ? 1 : 0.85) : 0.05;
        this.quake += (qt - this.quake) * Math.min(1, dt * 3);
        // tremor quebra as casas peça por peça (as altas e soltinhas primeiro)
        if (inP) this.obra.quake(dt, this.quake * I);
        this.shake = Math.max(this.shake, inP ? this.quake * 0.25 : 0);
        if (inP) {
          for (const d of this.dyn) {
            if (Math.random() < dt * (1.5 + I * 0.6)) {
              d.body.wakeUp();
              const kq = this.quake * (d.heavy ? 18 : 3);
              d.body.applyImpulse(new CANNON.Vec3((Math.random() - 0.5) * kq, Math.random() * kq * 0.3, (Math.random() - 0.5) * kq));
            }
          }
          // pedaços caem dos telhados, mirados em quem está perto das casas
          // (peça de verdade, do prédio ao lado; longe de prédio não cai nada do céu)
          this.tick(
            'terremoto',
            dt * k,
            () => {
              const p = this.rng() < 0.7 ? this.pickTarget() : null;
              const s = p ? p.pos : this.openSpots[Math.floor(this.rng() * this.openSpots.length)];
              if (this.kit && s) this.kit.shed(s.x + (this.rng() - 0.5) * 2.4, s.z + (this.rng() - 0.5) * 2.4);
            },
            0.9,
          );
        }
      }
      if (this.active.has('sumidouro')) {
        this.tick(
          'sumidouro',
          dt * k,
          () => {
            let cov = 0;
            for (const h of this.holes) if (h.on) cov += h.r * h.r;
            if (cov > ISLAND_R * ISLAND_R * 0.3) return;
            const p = this.pickTarget();
            const a = this.rng() * Math.PI * 2;
            const rr = Math.sqrt(this.rng()) * (ISLAND_R - 5);
            if (this.tn.ice) this.holeAt(p ? p.pos.x : Math.cos(a) * rr, p ? p.pos.z : Math.sin(a) * rr, 1.4 + this.rng() * 0.5, 1.9 * this.tele, 4 + 1.5 * I, 0);
            else this.holeAt(p ? p.pos.x : Math.cos(a) * rr, p ? p.pos.z : Math.sin(a) * rr, 1.1, 2.8 * this.tele, 0, 0.08 + 0.06 * I);
          },
          (this.tn.ice ? 4.2 : 8) - (this.tn.ice ? 1.5 : 2) * this.heat,
        );
      }
      if (this.active.has('areia')) {
        const g = this.gust;
        if (g.t > 0) {
          g.t -= dt;
          // a rajada bate nas casas: vidros estouram, mureta/toldo/placas do telhado do lado do vento soltam
          this.obra.wind(dt, Math.cos(g.a), Math.sin(g.a), Math.min(1, 0.55 + 0.3 * I) * (this.tn.gust === 'wind' ? 1.15 : 0.9));
          this.tick('areia', dt * k * this.tn.rate * (this.tn.gust === 'wind' ? 1.3 : 1), () => this.spawnStrike('debris'), 0.32 - 0.08 * this.heat);
          if (g.t <= 0) {
            g.a += Math.PI * (0.6 + this.rng() * 0.8);
            g.next = Math.max(3, 7 - 1.4 * I) + this.rng() * 2;
            g.warned = false;
          }
        } else {
          g.next -= dt;
          if (!g.warned && g.next <= 1.8 * this.tele) {
            g.warned = true;
            this.alertK = 'areia';
            this.alertT = 1.8 * this.tele;
            this.alert3('areia', t('dz.al.gust', 'Rajada!'));
          }
          if (g.next <= 0) {
            g.t = 3 + 1.2 * I;
            // a rajada forte arranca um telhado (abrigo também é temporário)
            if (this.rng() < 0.45 + 0.15 * I) {
              const ok = this.houses.map((h, i) => (h.ripped ? -1 : i)).filter((i) => i >= 0);
              if (ok.length) this.ripRoof(ok[Math.floor(this.rng() * ok.length)]);
            }
          }
        }
      }
      if (this.active.has('meteoros') || this.active.has('meteoro')) this.tick('meteoros', dt * k * this.tn.rate, () => this.spawnStrike('meteor'), 1.15 - 0.3 * this.heat);
      if (this.active.has('raios')) this.tick('raios', dt * k, () => this.spawnStrike('bolt'), 1.5 - 0.35 * this.heat);
      if (this.active.has('enchente')) this.tick('stormbolt', dt * k, () => this.spawnStrike('bolt', true), 9 - 2 * this.heat);
      if (this.active.has('vulcao') && !this.tn.lavaFloor) this.tick('vulcao', dt * k, () => this.spawnStrike('bomb'), 4.2 - 1 * this.heat);
      if (this.active.has('acido')) this.tick('acido', dt * k, () => this.spawnStrike('drop'), 3.2 - 0.8 * this.heat);
      if (this.active.has('avalanche')) this.tick('avalanche', dt * k, () => this.spawnStrike('rock'), 4.6 - 1.2 * this.heat);
      if (this.active.has('avalanche')) this.wind = Math.sin(this.time * 0.7) > 0.3 ? this.windDir * (1.6 + 0.3 * I) : 0;
      // moedas no meio do desastre
      this.tick('coin', dt, () => this.spawnCoin(), 3.2);
    }
    if (this.active.has('areia')) this.sandK = Math.min(1, this.sandK + dt / 26);
    this.stepSecas(dt);
    this.env.stepArvores(dt);
    this.ex.update(dt, k);
    // buracos
    for (const h of this.holes) {
      if (!h.on) continue;
      const m = h.mesh.material as THREE.MeshBasicMaterial;
      if (h.warn > 0) {
        h.warn -= dt;
        m.color.setHex(0xff3355);
        m.opacity = 0.18 + 0.14 * Math.sin(this.time * 14);
        if (h.warn <= 0) {
          this.puff(this.tmpV.set(h.x, 0.2, h.z), 8, 4);
          audio.crack();
          this.shake = Math.max(this.shake, 0.3);
          // o que está em cima afunda junto
          for (const d of this.dyn) if (Math.hypot(d.body.position.x - h.x, d.body.position.z - h.z) < h.r + 0.6) d.body.wakeUp();
          if (this.digs && this.kit) {
            // tremor abre fenda pela rua; sumidouro engole o chão (fundo de verdade)
            if (this.active.has('sumidouro')) this.kit.dig(h.x, h.z, h.r * 1.5, 3.6);
            else {
              const ns = this.town ? this.rng() < 0.5 : Math.abs(Math.abs(h.x) - 11.7) < Math.abs(Math.abs(h.z) - 11.7);
              // funda: cair dentro elimina; uma em cada três mostra lava lá embaixo
              const lava = this.rng() < 0.34 || this.active.has('vulcao');
              this.kit.split(h.x, h.z, (ns ? Math.PI / 2 : 0) + (this.rng() - 0.5) * 0.7, 11 + this.rng() * 8, 0.5 + 0.2 * this.I, lava ? 2.2 : 3.4, lava);
            }
            h.on = false;
            h.mesh.visible = false;
            continue;
          }
        }
      } else {
        m.color.setHex(0x140c1c);
        m.opacity = 1;
        if (h.grow > 0 && h.r < 3.5) h.r += h.grow * dt;
        h.life -= h.life > 0 ? dt : 0;
        if (h.life < 0) {
          h.on = false;
          h.mesh.visible = false;
        }
      }
      h.mesh.scale.setScalar(h.r);
      h.mesh.position.set(h.x, 0.04, h.z);
    }
    // fogo no chão
    for (const fi of this.fires) {
      if (!fi.on) continue;
      fi.t -= dt;
      if (fi.t <= 0) {
        fi.on = false;
        fi.mesh.visible = false;
        continue;
      }
      const f = (fi.f ??= this.makeFire(fi.mesh, 1.15, 1.7));
      f.size = Math.min(1, fi.t * 0.8) * Math.min(1, 0.45 + fi.r * 0.3);
      fi.mesh.position.set(fi.x, fi.y, fi.z);
      f.update(dt, this.camera);
    }
    for (const c of this.coins) {
      if (!c.on) continue;
      c.t -= dt;
      c.mesh.rotation.z += dt * 3;
      c.mesh.position.y = c.y + Math.sin(this.time * 3 + c.x) * 0.15;
      if (c.t <= 0) {
        c.on = false;
        c.mesh.visible = false;
      }
    }
    if (this.alertT > 0) this.alertT -= dt;
    // tornado(s)
    if (this.active.has('tornado') && dis && !this.tornado2.on && I >= 1.12 && this.phaseT > this.phaseDur * 0.4 && !this.training) {
      const t2 = this.tornado2;
      t2.on = true;
      t2.x = -this.tornado.x;
      t2.z = -Math.sign(this.tornado.z || 1) * (ISLAND_R + 6);
      t2.tgt = -1;
      t2.tgtT = 0;
      if (!this.tornado2Mesh) {
        this.tornado2Mesh = this.tornadoMesh.clone();
        this.scene.add(this.tornado2Mesh);
      }
      this.tornado2Mesh.visible = true;
      this.alert3('tornado', t('dz.al.tornado2', 'Outro tornado!'));
    }
    const tn = this.tornado;
    if (tn.on && dis) this.obra.vortex(dt, tn.x, tn.z, tn.r * this.tn.size, I);
    if (this.tornado2.on && dis) this.obra.vortex(dt, this.tornado2.x, this.tornado2.z, tn.r * this.tn.size, I);
    // vento lateral (furacão, avalanche, nevasca): empurra as soltas e castiga as fachadas
    if (this.wind && dis) this.obra.wind(dt, Math.sign(this.wind), 0, Math.min(1, Math.abs(this.wind) / 3.2));
    if (tn.on) {
      this.twister3(tn, dt, false);
      this.tornadoMesh.position.set(tn.x, 0, tn.z);
      if (dis) this.tick('tornado', dt * k, () => this.spawnStrike('debris'), 4.6 - 1.2 * this.heat);
    }
    if (this.tornado2.on && this.tornado2Mesh) {
      this.twister3(this.tornado2, dt, true);
      this.tornado2Mesh.position.set(this.tornado2.x, 0, this.tornado2.z);
    }
    // golpes
    for (const s of this.strikes) {
      if (!s.on) continue;
      s.t -= dt;
      const kk = 1 - Math.max(0, s.t) / s.T;
      // a sombra da pedra cresce até a hora do impacto (dá para ler quanto falta)
      const m = s.ring.material as THREE.ShaderMaterial;
      m.uniforms.uK.value = kk;
      m.uniforms.uT.value = this.time;
      if (s.kind !== 'bolt') {
        const arc = s.kind === 'bomb' ? Math.sin(kk * Math.PI) * 10 : s.kind === 'debris' ? Math.sin(kk * Math.PI) * 1.5 : 0;
        const q = s.rock.position;
        const [ax, ay, az] = kk > 0.03 && s.moved ? [q.x, q.y, q.z] : [s.sx, s.sy, s.sz];
        q.set(s.sx + (s.x - s.sx) * kk, s.sy + (s.y - s.sy) * kk + arc, s.sz + (s.z - s.sz) * kk);
        s.moved = true;
        const c = kk < 0.97 && this.kit ? this.kit.cast(ax, ay, az, q.x - ax, q.y - ay, q.z - az) : null;
        if (c && c.t < 1) {
          s.x = ax + (q.x - ax) * c.t;
          s.y = ay + (q.y - ay) * c.t;
          s.z = az + (q.z - az) * c.t;
          s.t = 0;
        }
        s.rock.rotation.x += dt * 5;
      }
      if (s.t <= 0) this.impact(s);
    }
    if (this.boltT > 0) {
      this.boltT -= dt;
      if (this.boltT <= 0) this.bolt.visible = false;
    }
  }
  alertK: DzIcon = 'wave';
  swimTold = false;
  alertT = 0;

  /** um tornado: persegue um jogador (com inércia), arranca telhados, puxa escombros */
  twister3(tn: { x: number; z: number; vx: number; vz: number }, dt: number, second: boolean): void {
    const I = this.I;
    let tgt = second ? this.tornado2.tgt : this.tgt1;
    let tT = (second ? this.tornado2.tgtT : this.tgt1T) - dt;
    if (tT <= 0 || tgt < 0 || !this.players[tgt]?.alive) {
      tT = 3 + this.rng() * 3;
      const p = this.pickTarget();
      tgt = p ? this.players.indexOf(p) : -1;
    }
    if (second) {
      this.tornado2.tgt = tgt;
      this.tornado2.tgtT = tT;
    } else {
      this.tgt1 = tgt;
      this.tgt1T = tT;
    }
    const tp = tgt >= 0 ? this.players[tgt] : null;
    const max = (1.9 + 1.1 * I) * (1 + 0.25 * this.heat) * (this.training ? 0.75 : 1);
    const dx = (tp ? tp.pos.x : 0) - tn.x;
    const dz = (tp ? tp.pos.z : 0) - tn.z;
    const d = Math.hypot(dx, dz) || 1;
    tn.vx += ((dx / d) * max - tn.vx) * Math.min(1, dt * 0.9);
    tn.vz += ((dz / d) * max - tn.vz) * Math.min(1, dt * 0.9);
    tn.x += tn.vx * dt;
    tn.z += tn.vz * dt;
    const r = Math.hypot(tn.x, tn.z);
    if (r > ISLAND_R + 8) {
      tn.x *= (ISLAND_R + 8) / r;
      tn.z *= (ISLAND_R + 8) / r;
    }
    if (this.phase === 'disaster')
      for (let i = 0; i < this.houses.length; i++) {
        const h = this.houses[i];
        if (h.ripped || Math.abs(tn.x - h.x) > h.w / 2 + 1 || Math.abs(tn.z - h.z) > h.d / 2 + 1) continue;
        this.ripCD[i] = (this.ripCD[i] || 0) + dt * I;
        if (this.ripCD[i] > 2.2) this.ripRoof(i);
      }
    for (const dd of this.dyn) {
      const b = dd.body;
      const ex = tn.x - b.position.x;
      const ez = tn.z - b.position.z;
      const dist = Math.hypot(ex, ez);
      if (dist < 10) {
        b.wakeUp();
        const kf = b.mass * (1 - dist / 10) * (dd.heavy ? 14 : 30);
        b.applyForce(new CANNON.Vec3((ex / (dist || 1)) * kf - (ez / (dist || 1)) * kf, kf * (b.position.y < 8 ? 0.9 : -0.2), (ez / (dist || 1)) * kf + (ex / (dist || 1)) * kf));
      }
    }
  }

  spawnCoin(): void {
    const c = this.coins.find((o) => !o.on);
    if (!c) return;
    let x: number;
    let z: number;
    const s = this.strikes.find((o) => o.on);
    if (s && this.rng() < 0.5) {
      x = s.x + (this.rng() - 0.5) * s.r;
      z = s.z + (this.rng() - 0.5) * s.r;
    } else if (this.highSpots.length && this.rng() < 0.5) {
      const h = this.highSpots[Math.floor(this.rng() * this.highSpots.length)];
      x = h.x + (this.rng() - 0.5) * 2;
      z = h.z + (this.rng() - 0.5) * 2;
    } else {
      const a = this.rng() * Math.PI * 2;
      const rr = Math.sqrt(this.rng()) * (ISLAND_R - 4);
      x = Math.cos(a) * rr;
      z = Math.sin(a) * rr;
    }
    c.on = true;
    c.x = x;
    c.z = z;
    c.y = Math.max(this.topAt(x, z), this.fluid ? this.fluid.level : 0) + 0.7;
    c.t = 7;
    c.mesh.visible = true;
    c.mesh.position.set(x, c.y, z);
  }

  /* ------------------------------ física do Bloop ------------------------------ */

  /** chão mais alto em (x,z) abaixo de fromY (estáticos, rampas, corpos) */
  topAt(x: number, z: number, fromY = 1e9): number {
    const dig = this.kit?.holes.at(x, z) ?? null;
    const hole = dig !== null || this.inHole(x, z);
    let best = dig !== null ? dig : !hole && Math.abs(x) < ISLAND_R && Math.abs(z) < ISLAND_R && Math.hypot(x, z) < ISLAND_R ? 0 : -6;
    const all = [this.near(x, z, 0.01, this.nearC), this.dynBoxes];
    for (const arr of all)
      for (const b of arr) {
        if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
        if (hole && b.ground) continue;
        if (b.y1 <= fromY + 0.01 && b.y1 > best) best = b.y1;
      }
    for (const r of this.ramps) {
      if (r.off || x < Math.min(r.x0, r.x1) || x > Math.max(r.x0, r.x1) || z < r.z0 || z > r.z1) continue;
      const h = r.axis === 'z' ? r.h0 + ((z - r.z0) / (r.z1 - r.z0)) * (r.h1 - r.h0) : r.h0 + ((x - r.x0) / (r.x1 - r.x0)) * (r.h1 - r.h0);
      if (h <= fromY + 0.01 && h > best) best = h;
    }
    if (this.kit) best = Math.max(best, this.kit.rubble.at(x, z) <= fromY + 0.01 && !hole ? this.kit.rubble.at(x, z) : -6);
    return best;
  }

  /** fração (0..1) do segmento até a primeira caixa estática (1 = livre) */
  rayBoxes(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
    let best = 1;
    for (const b of this.near(ox + dx / 2, oz + dz / 2, Math.hypot(dx, dz) / 2 + 0.4, this.nearC)) {
      if (b.oneWay || b.y1 <= 0.01) continue;
      let t0 = 0;
      let t1 = best;
      const o = [ox, oy, oz];
      const d = [dx, dy, dz];
      const lo = [b.x0 - 0.35, b.y0, b.z0 - 0.35];
      const hi = [b.x1 + 0.35, b.y1 + 0.3, b.z1 + 0.35];
      let ok = true;
      for (let a = 0; a < 3 && ok; a++) {
        if (Math.abs(d[a]) < 1e-6) {
          if (o[a] < lo[a] || o[a] > hi[a]) ok = false;
          continue;
        }
        let ta = (lo[a] - o[a]) / d[a];
        let tb = (hi[a] - o[a]) / d[a];
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta);
        t1 = Math.min(t1, tb);
        if (t0 > t1) ok = false;
      }
      if (ok && t0 > 0 && t0 < best) best = t0;
    }
    return best;
  }

  /** casas ainda fechadas: a água (e a lava) contorna e não entra enquanto as paredes seguram */
  private secas: { x0: number; z0: number; x1: number; z1: number }[] = [];
  private secoT = 0;
  private stepSecas(dt: number): void {
    const f = this.fluid;
    if (!this.kit || !f) {
      if (this.secas.length) this.env.casasSecas((this.secas = []));
      return;
    }
    if ((this.secoT -= dt) > 0) return;
    this.secoT = 0.35;
    this.secas = this.houses.map((h) => ({ x0: h.x - h.w / 2, z0: h.z - h.d / 2, x1: h.x + h.w / 2, z1: h.z + h.d / 2 })).filter((q) => this.kit!.sealed(q.x0, q.z0, q.x1, q.z1));
    this.env.casasSecas(this.secas);
  }
  seco(x: number, y: number, z: number): boolean {
    if (y > 7) return false;
    for (const q of this.secas) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return true;
    return false;
  }
  private sandK = 0;
  insideHouse(p: P3): boolean {
    for (let i = 0; i < this.houses.length; i++) {
      const h = this.houses[i];
      // sem telhado ou com as paredes no chão a casa não abriga mais
      if (h.ripped || this.obra.wallsLeft(i) < 0.5) continue;
      const b = h.inner;
      if (p.pos.x > b.x0 && p.pos.x < b.x1 && p.pos.z > b.z0 && p.pos.z < b.z1 && p.pos.y < b.y1 - 0.5) return true;
    }
    return false;
  }

  onLadder(p: P3): Ladder | null {
    for (const L of this.ladders) {
      if (p.pos.y < L.y0 - 0.1 || p.pos.y > L.y1 + 0.02) continue;
      const dx = p.pos.x - L.x;
      const dz = p.pos.z - L.z;
      const out = dx * L.nx + dz * L.nz;
      if (out < -0.1 || out > PR + 0.6) continue;
      if (Math.abs(dz * L.nx - dx * L.nz) > L.hw + 0.3) continue;
      return L;
    }
    return null;
  }

  overlap(p: THREE.Vector3, b: Box): boolean {
    return p.x + PR > b.x0 && p.x - PR < b.x1 && p.z + PR > b.z0 && p.z - PR < b.z1 && p.y + PH > b.y0 && p.y < b.y1;
  }

  /** parede do buraco: quem está lá dentro só passa para onde o chão não é alto demais */
  private digWall(p: P3): boolean {
    const h = this.kit!.holes.at(p.pos.x, p.pos.z) ?? this.kit!.host.ground!(p.pos.x, p.pos.z);
    return h > p.pos.y + 0.46;
  }

  movePlayer(p: P3, dt: number): void {
    const c = p.ctl;
    const frozen = this.phase === 'intro' && this.phaseT < 0.5;
    // pulo: borda (toque) ou borda do nível; coyote e buffer
    const pressed = !frozen && (c.tap || (c.j && !p.jumpHeld));
    c.tap = false;
    p.jumpHeld = c.j;
    p.wasGround = p.onGround;
    if (p.onGround) p.coyote = COYOTE;
    else p.coyote -= dt;
    if (pressed) p.jbuf = JUMP_BUFFER;
    else if (p.jbuf > 0) p.jbuf -= dt;
    if (p.jhold > 0) p.jhold -= dt;
    // horizontal: aceleração alta no chão, controle bom no ar
    const mx = frozen ? 0 : c.mx;
    const mz = frozen ? 0 : c.mz;
    const slip = (this.active.has('avalanche') ? 0.45 : 1) * this.ex.slipK();
    // água: nada devagar, boia, fôlego (src: docs/DISASTER-DESIGN.md §4)
    const f = this.fluid;
    const enxuto = !!f && this.seco(p.pos.x, p.pos.y, p.pos.z);
    const wl = f && !enxuto && f.kind === 'water' && (!f.dir || (f.dir > 0 ? p.pos.x < f.front : p.pos.x > f.front) || f.base > 0.05) ? (f.dir && (f.dir > 0 ? p.pos.x >= f.front : p.pos.x <= f.front) ? f.base : f.level) : -99;
    const depth = wl - p.pos.y;
    if (!p.swim && depth > 0.75 && !p.climbing) {
      p.swim = true;
      if (p.self && !this.swimTold) {
        this.swimTold = true;
        this.hint(t('dz.swim', 'Nade! Pule para sair da água.'));
      }
    } else if (p.swim && (depth < 0.15 || p.climbing)) p.swim = false;
    // areia fofa funda segura o pé
    const fofa = p.swim ? 0 : (this.env.areia?.em(p.pos.x, p.pos.z) ?? 0) - p.pos.y;
    const runK = p.swim ? 0.55 : fofa > 0.15 ? 1 - 0.5 * Math.min(1, fofa / 0.6) : 1;
    if (p.self && !frozen) {
      // você: o andar do kit compartilhado (aceleração/frenagem exponencial da Cozinha) — docs/FPKIT.md
      const fpc = this.fpc;
      fpc.vx = p.vel.x;
      fpc.vz = p.vel.z;
      fpc.grounded = p.onGround || p.swim;
      fpc.tune.speed = RUN * runK;
      fpc.tune.accel = 10 * slip;
      fpc.tune.decel = 13 * slip;
      // mx/mz já estão no mundo: converte para o referencial do kit (frente = −sin(yaw'), −cos(yaw'))
      const ky = this.yaw + Math.PI;
      const fx = -Math.sin(ky);
      const fz = -Math.cos(ky);
      const rx = Math.cos(ky);
      const rz = -Math.sin(ky);
      fpc.steer(dt, mx * rx + mz * rz, mx * fx + mz * fz, ky);
      p.vel.x = fpc.vx;
      p.vel.z = fpc.vz;
      fpc.speedK = Math.min(1, Math.hypot(fpc.vx, fpc.vz) / RUN) * (p.onGround ? 1 : 0.3);
    } else {
      const acc = (p.onGround ? 40 : 22) * slip;
      const tx = mx * RUN * runK;
      const tz = mz * RUN * runK;
      const dvx = tx - p.vel.x;
      const dvz = tz - p.vel.z;
      const dl = Math.hypot(dvx, dvz);
      const mxv = acc * dt;
      if (dl > mxv) {
        p.vel.x += (dvx / dl) * mxv;
        p.vel.z += (dvz / dl) * mxv;
      } else {
        p.vel.x = tx;
        p.vel.z = tz;
      }
    }
    if (Math.hypot(p.vel.x, p.vel.z) < 0.6 && (p.onGround || p.swim)) p.idle += dt;
    else p.idle = Math.max(0, p.idle - dt * 2);
    // rajada de areia (fora de casa)
    if (this.gust.t > 0 && !this.insideHouse(p)) {
      p.vel.x += Math.cos(this.gust.a) * (3 + 1.5 * this.I) * dt * (p.onGround ? 1 : 1.5);
      p.vel.z += Math.sin(this.gust.a) * (3 + 1.5 * this.I) * dt * (p.onGround ? 1 : 1.5);
    }
    if (Math.hypot(mx, mz) > 0.1) p.face = Math.atan2(mx, mz);
    if (this.wind) p.vel.x += this.wind * dt * (p.onGround ? 0.8 : 1.4);
    this.ex.force(p, dt);
    if (this.quake > 0 && p.onGround) {
      p.vel.x += (Math.random() - 0.5) * 30 * this.quake * dt;
      p.vel.z += (Math.random() - 0.5) * 30 * this.quake * dt;
    }
    for (const tn of [this.tornado, this.tornado2]) {
      if (!tn.on || this.insideHouse(p)) continue;
      const dx = tn.x - p.pos.x;
      const dz = tn.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 12) {
        const k = (1 - d / 12) * (8 + 4 * this.I) * dt;
        p.vel.x += (dx / (d || 1)) * k;
        p.vel.z += (dz / (d || 1)) * k;
      }
    }
    // escada: empurrar contra ela (ou segurar o pulo) sobe, puxar desce; quem cai do piso em cima dela se segura
    const lad = frozen || (p.mount ?? 0) > 0 ? null : this.onLadder(p);
    if (lad) {
      const into = -(mx * lad.nx + mz * lad.nz);
      const ml = Math.hypot(mx, mz);
      const away = into < -0.35 * ml && ml > 0.3;
      if (!p.climbing) {
        const falls = !p.onGround && p.vel.y <= 0 && p.pos.y > lad.y0 + 0.6;
        if ((into > 0.2 && into > 0.35 * ml && !pressed) || falls || (c.j && !p.onGround)) p.climbing = true;
      } else if (pressed && away) p.climbing = false;
      else if (away && !c.j && p.pos.y <= lad.y0 + 0.05) p.climbing = false;
      if (p.climbing) {
        const up = c.j || (ml > 0.3 && !away);
        p.vel.y = up ? CLIMB : away ? -CLIMB : 0;
        // corpo preso na frente dos degraus, com a cabeça fora do beiral
        const dx = p.pos.x - lad.x;
        const dz = p.pos.z - lad.z;
        const out = dx * lad.nx + dz * lad.nz;
        const lat = dz * lad.nx - dx * lad.nz;
        const vo = Math.max(-4, Math.min(4, (PR + 0.07 - out) * 14));
        const vl = Math.max(-3, Math.min(3, -lat * 8));
        p.vel.x = lad.nx * vo - lad.nz * vl;
        p.vel.z = lad.nz * vo + lad.nx * vl;
        if (up && p.pos.y > lad.y1 - 0.02) {
          // topo: passa para o piso
          p.climbing = false;
          p.mount = 0.34;
          p.mdx = -lad.nx;
          p.mdz = -lad.nz;
          p.vel.y = 2.2;
        }
      }
    } else p.climbing = false;
    if (p.mount && p.mount > 0) {
      p.mount -= dt;
      p.vel.x = p.mdx! * 3.6;
      p.vel.z = p.mdz! * 3.6;
    }
    if (p.swim && pressed && depth < 1.1) {
      // pulo para fora d'água
      p.vel.y = JUMP_V * 0.85;
      p.swim = false;
      p.jhold = MIN_HOLD;
      if (p.self) audio.jump();
    } else if ((pressed || (p.jbuf > 0 && p.coyote > 0)) && !frozen && (p.coyote > 0 || p.climbing)) {
      p.vel.y = JUMP_V;
      p.coyote = 0;
      p.jbuf = 0;
      p.jhold = MIN_HOLD;
      p.climbing = false;
      p.onGround = false;
      p.sq = -0.35;
      if (p.self) audio.jump();
    }
    if (p.swim) p.vel.y += (-(p.pos.y - (wl - 0.55)) * 14 - p.vel.y * 3) * dt;
    else if (!p.climbing) {
      const held = c.j || p.jhold > 0;
      const gk = this.ex.gravK(p);
      p.vel.y -= GRAV * gk * dt * (gk < 0 ? 1 : p.vel.y > 0 && !held ? 1.8 : p.vel.y < 0 ? 1.15 : 1);
    }
    if (p.vel.y < -22) p.vel.y = -22;
    // integra eixo por eixo contra as caixas
    const prevY = p.pos.y;
    const [ox, oz] = [p.pos.x, p.pos.z];
    // correnteza: a frente da onda carrega; atrás dela a água ainda puxa
    let leva = 0;
    if (f && f.dir && depth > 0.2) {
      const u = (f.front - p.pos.x) * f.dir;
      leva = f.dir * Math.min(1, depth / 1.1) * (u < 0 ? 0 : u < 5 ? f.speed * 0.85 : Math.max(1.3, f.speed * 0.85 * Math.exp(-(u - 5) / 9)));
    }
    p.pos.x += (p.vel.x + leva) * dt;
    this.resolveH(p, 'x', ox);
    if (this.underRamp(p.pos.x, p.pos.y, p.pos.z, p.onGround) && !this.underRamp(ox, p.pos.y, oz, p.onGround)) p.pos.x = ox;
    if (this.digs && p.pos.y < 0.1 && this.digWall(p)) p.pos.x = ox;
    p.pos.z += p.vel.z * dt;
    this.resolveH(p, 'z', oz);
    if (this.underRamp(p.pos.x, p.pos.y, p.pos.z, p.onGround) && !this.underRamp(p.pos.x, p.pos.y, oz, p.onGround)) p.pos.z = oz;
    if (this.digs && p.pos.y < 0.1 && this.digWall(p)) p.pos.z = oz;
    p.pos.y += p.vel.y * dt;
    // escada e rampa são maciças: por baixo é teto
    if (p.vel.y > 0 && this.underRamp(p.pos.x, p.pos.y, p.pos.z, false) && !this.underRamp(p.pos.x, prevY, p.pos.z, false)) {
      p.pos.y = prevY;
      p.vel.y = 0;
    }
    p.onGround = false;
    const lists = [this.near(p.pos.x, p.pos.z, PR, this.nearA), this.dynBoxes];
    const hole = this.inHole(p.pos.x, p.pos.z, 0.25) || (this.kit?.holes.at(p.pos.x, p.pos.z) ?? null) !== null;
    for (const arr of lists)
      for (const b of arr) {
        if (!this.overlap(p.pos, b)) continue;
        if (hole && b.ground) continue;
        if (b.oneWay) {
          if (p.vel.y <= 0 && prevY >= b.y1 - 0.06) {
            p.pos.y = b.y1;
            p.vel.y = 0;
            p.onGround = true;
          }
          continue;
        }
        if (p.vel.y <= 0 && prevY >= b.y1 - 0.25) {
          p.pos.y = b.y1;
          p.vel.y = 0;
          p.onGround = true;
        } else if (p.vel.y > 0 && prevY + PH <= b.y0 + 0.25) {
          // bateu a cabeça: para de subir, nunca é empurrado para baixo do piso em que está
          p.pos.y = Math.min(p.pos.y, Math.max(prevY, b.y0 - PH));
          p.vel.y = 0;
        }
      }
    // rampas e chão da ilha
    // no ar só alcança o que está no pé (sem ser puxado para cima de escada ou laje)
    const ground = this.topAt(p.pos.x, p.pos.z, p.pos.y + (p.wasGround ? 0.45 : 0.3));
    if (p.pos.y <= ground + 0.001 && p.vel.y <= 0) {
      p.pos.y = ground;
      p.vel.y = 0;
      p.onGround = true;
    } else if (!p.onGround && p.wasGround && p.vel.y <= 0 && p.pos.y - ground < 0.3) {
      // tolerância: descendo degrau/rampa o pé "gruda" (sem perder o pulo)
      p.pos.y = ground;
      p.vel.y = 0;
      p.onGround = true;
    }
    this.keepAbove(p, prevY, hole);
    const antes = p.pos.y;
    this.rigStep(p, dt);
    if (!p.alive) return;
    if (p.pos.y < antes) this.keepAbove(p, antes, hole);
    if (p.climbing) p.onGround = false;
    if (p.onGround && !p.wasGround && prevY - p.pos.y >= 0) {
      p.sq = 0.3;
      if (p.self) audio.land();
    }
    // atrito
    if (p.onGround && Math.hypot(mx, mz) < 0.1) {
      p.vel.x *= Math.max(0, 1 - 14 * dt * slip);
      p.vel.z *= Math.max(0, 1 - 14 * dt * slip);
    }
    // borda: caiu no mar
    if (p.pos.y < -3) this.knockOut(p, 'mar');
    p.sq += (0 - p.sq) * Math.min(1, dt * 10);
  }

  /** nenhum piso é atravessado de cima para baixo, seja qual for o empurrão (teto, veículo, andar que cai) */
  private keepAbove(p: P3, y0: number, hole: boolean): void {
    if (p.pos.y >= y0) return;
    for (const b of this.near(p.pos.x, p.pos.z, 0.01, this.nearA)) {
      if ((hole && b.ground) || y0 < b.y1 - 0.02 || p.pos.y >= b.y1) continue;
      if (p.pos.x < b.x0 || p.pos.x > b.x1 || p.pos.z < b.z0 || p.pos.z > b.z1) continue;
      p.pos.y = b.y1;
      p.vel.y = Math.max(0, p.vel.y);
      p.onGround = true;
    }
  }
  /** corpo dentro do maciço de uma escada ou rampa, vindo de baixo ou de lado */
  private underRamp(x: number, y: number, z: number, chao: boolean): boolean {
    for (const r of this.ramps) {
      if (r.off || x < Math.min(r.x0, r.x1) || x > Math.max(r.x0, r.x1) || z < r.z0 || z > r.z1) continue;
      const h = r.axis === 'z' ? r.h0 + ((z - r.z0) / (r.z1 - r.z0)) * (r.h1 - r.h0) : r.h0 + ((x - r.x0) / (r.x1 - r.x0)) * (r.h1 - r.h0);
      if (h > y + (chao ? 0.46 : 0.31) && h - 0.22 < y + PH) return true;
    }
    return false;
  }

  /** separa no eixo; sobe degraus baixos automaticamente; empurra caixas leves */
  resolveH(p: P3, ax: 'x' | 'z', old: number): void {
    const lists = [this.near(p.pos.x, p.pos.z, PR, this.nearA), this.dynBoxes];
    for (let li = 0; li < 2; li++)
      for (let bi = 0; bi < lists[li].length; bi++) {
        const b = lists[li][bi];
        if (b.oneWay || b.ground || !this.overlap(p.pos, b)) continue;
        // degrau baixo: sobe
        if (b.y1 - p.pos.y <= 0.4 && (p.onGround || p.wasGround) && !this.blockedAt(p.pos.x, b.y1, p.pos.z)) {
          p.pos.y = b.y1;
          continue;
        }
        // preso no meio de uma laje ou parede: não é jogado para a outra ponta dela
        if (li === 0) {
          const v = ax === 'x' ? p.pos.x : p.pos.z;
          const [a, c] = ax === 'x' ? [b.x0, b.x1] : [b.z0, b.z1];
          if (Math.min(v - a, c - v) + PR > 0.55) {
            const now = v;
            if (ax === 'x') p.pos.x = old;
            else p.pos.z = old;
            if (!this.overlap(p.pos, b)) {
              if (ax === 'x') p.vel.x = 0;
              else p.vel.z = 0;
            } else if (ax === 'x') p.pos.x = now;
            else p.pos.z = now;
            continue;
          }
        }
        if (ax === 'x') {
          p.pos.x = p.pos.x - b.x0 < b.x1 - p.pos.x ? b.x0 - PR - 0.001 : b.x1 + PR + 0.001;
          if (li === 1) this.pushDyn(bi, p.vel.x, 0);
          p.vel.x = 0;
        } else {
          p.pos.z = p.pos.z - b.z0 < b.z1 - p.pos.z ? b.z0 - PR - 0.001 : b.z1 + PR + 0.001;
          if (li === 1) this.pushDyn(bi, 0, p.vel.z);
          p.vel.z = 0;
        }
      }
  }

  blockedAt(x: number, y: number, z: number): boolean {
    const v = this.tmpV.set(x, y + 0.02, z);
    for (const b of this.near(x, z, PR, this.nearB)) if (!b.oneWay && !b.ground && this.overlap(v, b)) return true;
    return false;
  }

  pushDyn(i: number, vx: number, vz: number): void {
    const d = this.dyn[this.dynIdx[i]];
    if (!d || d.heavy) return;
    d.body.wakeUp();
    d.body.applyImpulse(new CANNON.Vec3(vx * 0.15, 0, vz * 0.15));
  }
  dynIdx: number[] = [];

  refreshDynBoxes(): void {
    this.dynBoxes.length = 0;
    this.dynIdx.length = 0;
    for (let i = 0; i < this.dyn.length; i++) {
      const b = this.dyn[i].body;
      if (b.aabbNeedsUpdate) b.updateAABB();
      const a = b.aabb;
      // encolhe um pouco (caixa girada fica menor que a AABB)
      const s = b.sleepState === CANNON.Body.SLEEPING ? 0 : 0.08;
      this.dynBoxes.push({ x0: a.lowerBound.x + s, y0: a.lowerBound.y, z0: a.lowerBound.z + s, x1: a.upperBound.x - s, y1: a.upperBound.y, z1: a.upperBound.z - s });
      this.dynIdx.push(i);
    }
  }

  checkHazards(p: P3, dt: number): void {
    if (!p.alive || this.phase === 'end' || this.phase === 'intro') return;
    const f = this.fluid;
    // pedaço de casa voando/caindo em cima: 1º golpe derruba e empurra; outro logo em seguida elimina
    if (this.phase === 'disaster' && this.obra.hitsAt(p.pos.x, p.pos.y, p.pos.z, PH)) {
      const ck = p.chunk ?? 0;
      if (ck > 0 && ck < 1.3) this.knockOut(p, 'esmagado');
      else if (ck <= 0) {
        p.chunk = 1.6;
        p.vel.x += (Math.random() - 0.5) * 7;
        p.vel.z += (Math.random() - 0.5) * 7;
        p.vel.y = Math.max(p.vel.y, 3.5);
        p.sq = 0.6;
        if (p.self) {
          audio.hit();
          tap('heavy');
          this.fpcam.addShake(0.7);
          this.hint(t('dz3.bonk', 'Cuidado com os pedaços da casa!'), 'alert');
        }
      }
    }
    if (this.kit?.crushes(p.pos.x, p.pos.y, p.pos.z, PH)) {
      this.knockOut(p, 'esmagado');
      return;
    }
    if (p.chunk) p.chunk = Math.max(0, p.chunk - dt);
    if (p.hit > 0) p.hit -= dt;
    // levou um tranco: vai rolando mole até se firmar
    if (p.hit > 0.35) p.roll += (p.om || 5) * dt;
    else if (p.roll) p.roll = Math.abs(p.roll) < 0.05 ? 0 : (p.roll - Math.round(p.roll / (Math.PI * 2)) * Math.PI * 2) * Math.exp(-9 * dt);
    // nadando: fôlego acaba = eliminado
    if (p.swim) {
      p.air -= dt / ((6 * [1.7, 1.35, 1.2][this.est]) / this.I + (this.training ? 4 : 0));
      if (p.air <= 0) {
        this.knockOut(p, 'agua');
        return;
      }
    } else if (p.air < 1 && (p.onGround || p.climbing)) p.air = Math.min(1, p.air + dt * 0.45);
    // caiu num buraco
    if (p.pos.y < -0.6 && (this.digs ? p.pos.y < -2.4 || (p.pos.y < -1.2 && !!this.kit?.holes.lavaAt(p.pos.x, p.pos.z)) : this.inHole(p.pos.x, p.pos.z))) {
      this.knockOut(p, 'buraco');
      return;
    }
    // fogo no chão
    let burn = false;
    for (const fi of this.fires) if (fi.on && Math.hypot(p.pos.x - fi.x, p.pos.z - fi.z) < fi.r && Math.abs(p.pos.y - fi.y) < 0.4) burn = true;
    p.burn = burn ? p.burn + dt : 0;
    if (p.burn > 0.45) {
      this.knockOut(p, 'fogo');
      return;
    }
    // moedas
    if (p.self)
      for (const c of this.coins) {
        if (!c.on || Math.hypot(p.pos.x - c.x, p.pos.z - c.z) > 0.9 || Math.abs(p.pos.y + 0.5 - c.y) > 1.2) continue;
        c.on = false;
        c.mesh.visible = false;
        this.held++;
        audio.coin(1);
      }
    if (f && f.level > 0.25 && f.kind !== 'water' && !this.seco(p.pos.x, p.pos.y, p.pos.z)) {
      const covered = f.dir ? (f.dir > 0 ? p.pos.x < f.front : p.pos.x > f.front) : true;
      // hitbox generosa: só cai com o fluido acima da metade do corpo
      if (covered && p.pos.y + 0.45 < f.level) {
        this.puff(p.pos, 6, 3);
        this.knockOut(p, 'fluido');
        return;
      }
    }
    if (p.bonk > 0) p.bonk -= dt;
    // escombro pesado e rápido caindo na cabeça
    for (const d of this.dyn) {
      const b = d.body;
      if (b.velocity.y > -5 || b.sleepState === CANNON.Body.SLEEPING) continue;
      const a = b.aabb;
      if (p.pos.x + PR * 0.7 < a.lowerBound.x || p.pos.x - PR * 0.7 > a.upperBound.x || p.pos.z + PR * 0.7 < a.lowerBound.z || p.pos.z - PR * 0.7 > a.upperBound.z) continue;
      if (a.lowerBound.y > p.pos.y + PH * 0.5 && a.lowerBound.y < p.pos.y + PH + 0.2) {
        if (d.heavy && b.velocity.y < -7) {
          this.knockOut(p, 'esmagado');
          return;
        }
        if (p.bonk <= 0) {
          p.bonk = 0.5;
          p.vel.y = 3;
          p.vel.x += (Math.random() - 0.5) * 5;
          p.sq = 0.4;
          if (p.self) {
            audio.crack();
            tap('medium');
          }
        }
      }
    }
    if (this.ripGrace > 0 && this.insideHouseIdx(p) === this.ripHouse) return;
    const tn = this.tornado;
    if (tn.on && Math.hypot(p.pos.x - tn.x, p.pos.z - tn.z) < tn.r * 0.6 && !this.insideHouse(p)) this.knockOut(p, 'tornado');
    const t2 = this.tornado2;
    if (t2.on && Math.hypot(p.pos.x - t2.x, p.pos.z - t2.z) < tn.r * 0.6 && !this.insideHouse(p)) this.knockOut(p, 'tornado');
  }

  /** `why`: o que eliminou (prova e aviso) */
  knockOut(p: P3, why = ''): void {
    if (!p.alive) return;
    p.why = why;
    p.alive = false;
    p.swim = false;
    p.outT = this.phase === 'disaster' ? this.phaseT : 0;
    // cai mole no chão e só depois vira fantasminha
    if (why === 'esmagado') p.vel.set(0, 0.5, 0);
    else p.vel.set(p.vel.x * 0.8, Math.max(2.6, p.vel.y * 0.5 + 2), p.vel.z * 0.8);
    p.mole = why === 'mar' || why === 'agua' || why === 'buraco' ? 0.5 : 1.9;
    p.om = (p.vel.x + p.vel.z > 0 ? 1 : -1) * (3 + Math.hypot(p.vel.x, p.vel.z) * 0.9);
    p.climbing = false;
    this.puff(p.pos, 10, 4);
    if (p.self) {
      audio.hit();
      tap('heavy');
      this.hint(t('dz.ghost', 'Você virou fantasminha! Assista e voe por aí.'));
    }
  }

  /** corpo mole: cai, quica pouco, rola e para deitado */
  private moleStep(p: P3, dt: number): void {
    p.mole -= dt;
    p.vel.y -= 20 * dt;
    const ox = p.pos.x;
    const oz = p.pos.z;
    p.pos.addScaledVector(p.vel, dt);
    // não entra em parede
    if (this.topAt(p.pos.x, p.pos.z, p.pos.y + 0.5) > p.pos.y + 0.45) {
      p.pos.x = ox;
      p.pos.z = oz;
      p.vel.x *= -0.3;
      p.vel.z *= -0.3;
    }
    const y = this.topAt(p.pos.x, p.pos.z, p.pos.y + 0.6);
    if (p.pos.y < y && p.pos.y > y - 1.2) {
      p.pos.y = y;
      if (p.vel.y < -3) p.sq = Math.min(0.8, -p.vel.y * 0.07);
      p.vel.y = p.vel.y < -3 ? -p.vel.y * 0.28 : 0;
      const k = Math.exp(-3.4 * dt);
      p.vel.x *= k;
      p.vel.z *= k;
      // assenta deitado para o lado em que estava virando
      const alvo = Math.round((p.roll - Math.sign(p.om || 1) * (Math.PI / 2)) / Math.PI) * Math.PI + Math.sign(p.om || 1) * (Math.PI / 2);
      p.om += ((alvo - p.roll) * 60 - p.om * 9) * dt;
    }
    p.roll += p.om * dt;
    if (p.mole <= 0) {
      p.mole = 0;
      p.roll = p.om = 0;
      (p.bodyMesh.material as THREE.MeshStandardMaterial).opacity = 0.45;
      p.vel.set(0, 2, 0);
    }
  }

  ghostStep(p: P3, dt: number): void {
    if (p.mole > 0) return this.moleStep(p, dt);
    const c = p.ctl;
    p.vel.x += (c.mx * 7 - p.vel.x) * Math.min(1, dt * 3);
    p.vel.z += (c.mz * 7 - p.vel.z) * Math.min(1, dt * 3);
    p.vel.y += ((c.j ? 4 : p.pos.y < 3 ? 1.5 : -0.5) - p.vel.y) * Math.min(1, dt * 2);
    p.pos.addScaledVector(p.vel, dt);
    p.pos.y = Math.max(0.5, Math.min(18, p.pos.y));
    const r = Math.hypot(p.pos.x, p.pos.z);
    if (r > ISLAND_R + 8) p.pos.multiplyScalar((ISLAND_R + 8) / r);
    c.tap = false;
  }

  /* ------------------------------ bots ------------------------------ */

  /** estrela da rodada: 0, 1 ou 2 */
  get est(): number {
    return Math.max(0, Math.min(2, this.sc.difficulty - 1));
  }
  plan(p: P3, d: DisasterId): void {
    const b = p.bot!;
    const r = this.rng;
    b.ty = undefined;
    if (this.ex.handles(d) && this.ex.plan(p, d)) {
      b.think = b.lazy * 3 * (1 - b.skill);
      return;
    }
    const water = d === 'enchente' || d === 'acido' || d === 'tsunami' || d === 'vulcao' || d === 'avalanche';
    const hs = this.highSpots.filter((s) => s.house < 0 || !this.houses[s.house].ripped);
    if (water && hs.length) {
      const s = hs[Math.floor(r() * hs.length)];
      b.tx = s.x + (r() - 0.5) * 2;
      b.tz = s.z + (r() - 0.5) * 2;
      b.ty = s.y;
      b.high = true;
      b.house = s.house;
    } else if ((d === 'tornado' || d === 'areia') && this.houses.some((h) => !h.ripped)) {
      const ok = this.houses.map((h, i) => (h.ripped ? -1 : i)).filter((i) => i >= 0);
      const i = ok[Math.floor(r() * ok.length)];
      const h = this.houses[i];
      b.tx = h.x + (r() - 0.5) * 1.5;
      b.tz = h.z + (r() - 0.5) * 1.2;
      b.high = false;
      b.house = -2 - i;
    } else {
      // aberto e longe de buracos
      let s = this.openSpots[Math.floor(r() * this.openSpots.length)];
      for (let k = 0; k < 4 && this.holes.some((h) => h.on && Math.hypot(h.x - s.x, h.z - s.z) < h.r + 2.5); k++) s = this.openSpots[Math.floor(r() * this.openSpots.length)];
      b.tx = s.x;
      b.tz = s.z;
      b.high = false;
      b.house = -1;
    }
    b.think = b.lazy * 3 * (1 - b.skill);
  }

  /** robô nos mapas com caminhos: anda de ponto em ponto; refaz a rota se o alvo mudou ou o piso caiu */
  private follow(p: P3, dt: number): { x: number; z: number } {
    const b = p.bot!;
    const ty = b.ty ?? 0;
    b.navT = (b.navT ?? 0) - dt;
    const key = `${b.tx.toFixed(1)},${ty},${b.tz.toFixed(1)}`;
    const nav = this.nav!;
    const lost = b.path?.length && Math.abs(nav.n[b.path[0]].y - p.pos.y) > 2.2;
    if (key !== b.navK || b.navT <= 0 || lost) {
      b.navK = key;
      b.navT = 4 + b.lazy * 3;
      b.path = nav.path(p.pos.x, p.pos.y, p.pos.z, b.tx, ty, b.tz);
      // o primeiro ponto pode estar atrás: pula se o segundo está mais perto
      const [a, c] = b.path;
      if (c !== undefined && Math.abs(nav.n[c].y - p.pos.y) < 0.4 && Math.hypot(nav.n[c].x - p.pos.x, nav.n[c].z - p.pos.z) < Math.hypot(nav.n[c].x - nav.n[a].x, nav.n[c].z - nav.n[a].z)) b.path.shift();
    }
    while (b.path?.length) {
      const n = nav.n[b.path[0]];
      if (Math.hypot(n.x - p.pos.x, n.z - p.pos.z) > 0.42 || Math.abs(n.y - p.pos.y) > 1.2) return n;
      b.path.shift();
    }
    // reta final só no mesmo piso
    return Math.abs(ty - p.pos.y) < 1.3 && Math.hypot(b.tx - p.pos.x, b.tz - p.pos.z) < 9 ? { x: b.tx, z: b.tz } : p.pos;
  }

  think(p: P3, dt: number): void {
    const b = p.bot!;
    const c = p.ctl;
    c.mx = c.mz = 0;
    c.j = false;
    if (this.phase === 'intro' || this.phase === 'end') return;
    b.think -= dt;
    // pulo de reflexo (onda de choque, laser, bola) mesmo "pensando"
    if (this.phase === 'disaster' && b.think > 0) {
      const rx = this.ex.react(p);
      if (rx.jump && p.onGround) {
        c.tap = true;
        c.j = true;
      }
      if (rx.flee) {
        const fx = rx.tx - p.pos.x;
        const fz = rx.tz - p.pos.z;
        const fl = Math.hypot(fx, fz) || 1;
        c.mx = fx / fl;
        c.mz = fz / fl;
      }
    }
    if (b.think > 0) return;
    // motores novos: replaneja de tempos em tempos (fogueira nova, casa assombrada/abafada, buraco andando)
    const dNow = this.sc.disasters[Math.min(this.dIndex, this.sc.disasters.length - 1)];
    if (this.phase === 'disaster' && this.ex.handles(dNow) && Math.random() < dt * (0.35 + 0.4 * b.skill)) this.plan(p, dNow);
    let tx = b.tx;
    let tz = b.tz;
    // telhado: primeiro a escada
    if (b.high && b.house >= 0) {
      const h = this.houses[b.house];
      const L = h.ladder;
      if (L && p.pos.y < h.h - 0.1) {
        tx = L.x + L.nx * 0.3;
        tz = L.z + L.nz * 0.3;
        if (this.onLadder(p)) c.j = true;
        else {
          // a escada fica na lateral: quem está dentro sai pela porta; quem está na frente/atrás contorna pela quina
          const hw = h.w / 2;
          const hd = h.d / 2;
          const inside = Math.abs(p.pos.x - h.x) < hw && Math.abs(p.pos.z - h.z) < hd;
          const sideOk = (p.pos.x - h.x) * h.side > hw + 0.45;
          if (inside) {
            tx = h.x;
            tz = h.z - hd - 1.4;
          } else if (!sideOk) {
            tx = h.x + h.side * (hw + 1.2);
            tz = p.pos.z < h.z ? h.z - hd - 0.9 : h.z + hd + 0.9;
          }
        }
      }
    } else if (b.house <= -2) {
      // abrigo: vai até a frente da porta (lado z0) e depois entra
      const h = this.houses[-2 - b.house];
      if (!this.insideHouse(p)) {
        const doorZ = h.z - h.d / 2 - 1.3;
        const inFront = p.pos.z < h.z - h.d / 2 + 0.2;
        if (!inFront || Math.abs(p.pos.x - h.x) > 0.45) {
          tx = h.x;
          tz = doorZ;
          // atrás/ao lado da casa: contorna pela lateral mais próxima
          if (!inFront && Math.abs(p.pos.x - h.x) < h.w / 2 + 0.8) {
            tx = h.x + (p.pos.x < h.x ? -1 : 1) * (h.w / 2 + 1.4);
            tz = p.pos.z;
          }
        }
      }
    }
    if (this.nav) {
      const w = this.follow(p, dt);
      tx = w.x;
      tz = w.z;
    }
    // preso numa parede: desvia de lado por um instante
    const moving = Math.hypot(p.vel.x, p.vel.z);
    if (b.stuck > 0) {
      b.stuck -= dt;
      tx = p.pos.x + b.sx;
      tz = p.pos.z + b.sz;
    } else if (moving < 0.4 && Math.hypot(tx - p.pos.x, tz - p.pos.z) > 1 && !p.climbing) {
      b.stuckT += dt;
      if (b.stuckT > 0.6) {
        b.stuckT = 0;
        b.stuck = 0.8;
        const a = Math.random() * Math.PI * 2;
        b.sx = Math.cos(a) * 3;
        b.sz = Math.sin(a) * 3;
        if (p.onGround) c.tap = true;
      }
    } else b.stuckT = 0;
    // foge de marcadores
    for (const s of this.strikes) {
      if (!s.on) continue;
      const dx = p.pos.x - s.x;
      const dz = p.pos.z - s.z;
      const d = Math.hypot(dx, dz);
      // reage com atraso (menos habilidade = mais tarde)
      // e às vezes nem vê (decidido uma vez por golpe: criança distraída)
      const seen = Math.abs(Math.sin(s.x * 12.9898 + s.z * 78.233 + b.lazy * 37.7) * 43758.5453) % 1 < 0.75 + 0.2 * b.skill;
      if (seen && d < s.r + 1.2 && s.T - s.t > (1 - b.skill) * s.T * 0.85) {
        tx = p.pos.x + (dx / (d || 1)) * 4;
        tz = p.pos.z + (dz / (d || 1)) * 4;
      }
    }
    // buraco avisando/aberto ou fogo perto: sai de lado
    for (const h of this.holes) {
      if (!h.on) continue;
      const hx = p.pos.x - h.x;
      const hz = p.pos.z - h.z;
      const hd = Math.hypot(hx, hz);
      if (hd < h.r + 1.4 && Math.random() < b.skill + 0.3) {
        tx = p.pos.x + (hx / (hd || 1)) * 4;
        tz = p.pos.z + (hz / (hd || 1)) * 4;
      }
    }
    for (const fi of this.fires) {
      if (!fi.on) continue;
      const fd = Math.hypot(p.pos.x - fi.x, p.pos.z - fi.z);
      if (fd < fi.r + 1) {
        tx = p.pos.x + ((p.pos.x - fi.x) / (fd || 1)) * 3;
        tz = p.pos.z + ((p.pos.z - fi.z) / (fd || 1)) * 3;
      }
    }
    if (this.kit && this.phase === 'disaster') {
      // pedaço soltando em cima: quem viu sai de baixo
      const q = this.kit.menace(p.pos.x, p.pos.y, p.pos.z, 1.8);
      if (q && Math.abs(Math.sin(q.x * 9.7 + b.lazy * 53)) < 0.35 + 0.6 * b.skill) {
        const l = Math.hypot(p.pos.x - q.x, p.pos.z - q.z) || 1;
        tx = p.pos.x + ((p.pos.x - q.x) / l) * 4;
        tz = p.pos.z + ((p.pos.z - q.z) / l) * 4;
      }
      // prédio rangendo: troca de lugar (com água, outro alto; sem água, o aberto mais perto fora do alcance)
      b.fuga = (b.fuga ?? 0) - dt;
      const B = b.fuga <= 0 ? this.kit.creakAt(p.pos.x, p.pos.y, p.pos.z) : null;
      if (B && Math.random() < dt * (1 + 5 * b.skill)) {
        b.fuga = 4;
        const agua = !!this.fluid && b.high;
        let best = 1e9;
        for (const s of agua ? this.highSpots : this.openSpots) {
          const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
          if (Math.hypot(s.x - B.mx, s.z - B.mz) < 6 || d > best) continue;
          best = d;
          b.tx = s.x;
          b.tz = s.z;
          b.ty = agua ? (s as { y?: number }).y : undefined;
        }
        if (!agua) {
          b.high = false;
          b.house = -1;
        }
      }
    }
    // a casa perdeu o telhado: replaneja
    if (b.house <= -2 && this.houses[-2 - b.house]?.ripped) this.plan(p, this.sc.disasters[this.dIndex]);
    if (this.tornado2.on && !this.insideHouse(p)) {
      const ex = p.pos.x - this.tornado2.x;
      const ez = p.pos.z - this.tornado2.z;
      const ed = Math.hypot(ex, ez);
      if (ed < 9) {
        tx = p.pos.x + (ex / (ed || 1)) * 6;
        tz = p.pos.z + (ez / (ed || 1)) * 6;
      }
    }
    // tornado perto: corre para longe (se não estiver abrigado)
    const tn = this.tornado;
    if (tn.on && !this.insideHouse(p)) {
      const dx = p.pos.x - tn.x;
      const dz = p.pos.z - tn.z;
      const d = Math.hypot(dx, dz);
      if (d < 9 && b.house > -2) {
        tx = p.pos.x + (dx / (d || 1)) * 6;
        tz = p.pos.z + (dz / (d || 1)) * 6;
      }
    }
    if (this.phase === 'disaster') {
      const rx = this.ex.react(p);
      if (rx.flee) {
        tx = rx.tx;
        tz = rx.tz;
      }
      if (rx.jump && p.onGround) {
        c.tap = true;
        c.j = true;
      }
    }
    const dx = tx - p.pos.x;
    const dz = tz - p.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.35) {
      const sp = Math.min(1, d / 1.5) * (0.75 + b.skill * 0.25);
      c.mx = (dx / d) * sp;
      c.mz = (dz / d) * sp;
      // buraco no caminho: contorna (gira 90°)
      if (this.inHole(p.pos.x + c.mx * 1.4, p.pos.z + c.mz * 1.4, -0.7) || (p.pos.y > -0.1 && (this.kit?.holes.at(p.pos.x + c.mx * 1.1, p.pos.z + c.mz * 1.1) ?? 0) < 0)) {
        const mx0 = c.mx;
        c.mx = -c.mz;
        c.mz = mx0;
      }
    }
    // não encosta na cara de ninguém: abre espaço de quem está a menos de 1,6 m
    for (const q of this.players) {
      if (q === p || !q.alive || Math.abs(q.pos.y - p.pos.y) > 1) continue;
      const ex = p.pos.x - q.pos.x;
      const ez = p.pos.z - q.pos.z;
      const el = Math.hypot(ex, ez);
      if (el > 1.6 || el < 0.01) continue;
      const k = (q.self ? 0.9 : 0.4) * (1 - el / 1.6);
      c.mx += (ex / el) * k;
      c.mz += (ez / el) * k;
    }
    // obstáculo à frente (degrau alto/caixa): pula
    if (p.onGround && d > 0.6) {
      const ax = p.pos.x + (dx / d) * 0.6;
      const az = p.pos.z + (dz / d) * 0.6;
      const top = this.topAt(ax, az, p.pos.y + 1.6);
      if (top - p.pos.y > 0.35 && top - p.pos.y < 1.4) c.tap = true;
    }
    if (p.swim && Math.random() < 0.15 + b.skill * 0.3) c.tap = true;
    // água chegando no pé: pulinho
    const f = this.fluid;
    if (f && p.onGround && f.level > p.pos.y - 0.1 && (!f.dir || p.pos.x < f.front + 2) && Math.random() < 0.3) c.tap = true;
  }

  /* ------------------------------ laço ------------------------------ */

  loop = (now: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    this.beat = performance.now();
    if (this.paused) {
      this.last = now;
      this.acc = 0;
      return;
    }
    const frame = (now - this.last) / 1000;
    this.last = now;
    if (!(frame > 0)) return;
    this.acc += Math.min(frame, MAX_FRAME);
    const minFrame = this.q.fpsCap === 30 ? 1 / 30 - 0.004 : 0;
    if (this.acc < minFrame) return;
    const dt = Math.min(this.acc, MAX_FRAME);
    this.acc = 0;
    // a raiz mudou de tamanho sem evento (WebView girando, teclado, barra): confere 2× por segundo
    if (++this.sizeCheck >= 30) {
      this.sizeCheck = 0;
      const cw = this.root.clientWidth;
      const ch = this.root.clientHeight;
      if (cw && ch && (Math.abs(cw - this.sizeW) > 1 || Math.abs(ch - this.sizeH) > 1)) this.resize();
    }
    const t0 = performance.now();
    try {
      this.update(dt);
    } catch (e) {
      this.onErr('update', e);
    }
    try {
      this.render(dt);
    } catch (e) {
      this.onErr('render', e);
    }
    this.gov.sample(dt * 1000, performance.now() - t0);
  };

  onErr(where: string, e: unknown): void {
    this.loopErrors++;
    if (this.loopErrors < 5) console.warn('[disaster3d] erro no laço (recuperado)', where, e);
    const now = performance.now();
    if (now - this.errBurstT > 3000) {
      this.errBurstT = now;
      this.errBurst = 0;
    }
    if (++this.errBurst >= 20) {
      this.errBurst = 0;
      try {
        this.startRound();
      } catch {
        /* */
      }
    }
  }

  watchdog = (): void => {
    if (this.destroyed || document.hidden) return;
    const now = performance.now();
    if (now - this.beat > 1500) {
      cancelAnimationFrame(this.raf);
      this.last = now;
      this.acc = 0;
      this.beat = now;
      this.raf = requestAnimationFrame(this.loop);
    }
  };

  update(rdt: number): void {
    const dt = rdt * (this.tn?.turbo && this.phase === 'disaster' ? 1.12 : 1);
    this.time += dt;
    this.phaseT += dt;
    if (this.phase !== 'intro' && this.phase !== 'end') this.roundT += dt;
    if (this.phaseT >= this.phaseDur) this.nextPhase();
    // entrada do jogador: joystick relativo à câmera
    const js = this.joy.read();
    let ix = js.x;
    let iy = -js.y;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) iy = 1;
    if (k.has('KeyS') || k.has('ArrowDown')) iy = -1;
    if (k.has('KeyA') || k.has('ArrowLeft')) ix = -1;
    if (k.has('KeyD') || k.has('ArrowRight')) ix = 1;
    const l = Math.hypot(ix, iy);
    if (l > 1) {
      ix /= l;
      iy /= l;
    }
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const mc = this.me.ctl;
    mc.mx = fx * iy - fz * ix;
    mc.mz = fz * iy + fx * ix;
    if (this.jumpTap) mc.tap = true;
    this.jumpTap = false;
    mc.j = this.jumpHeld || k.has('Space');
    const [dy, dp] = this.look.consume(dt);
    if (Number.isFinite(dy)) this.yaw -= dy;
    if (Number.isFinite(dp)) this.pitch = Math.max(-0.6, Math.min(1.1, this.pitch + dp));

    this.cena?.step(dt);
    this.updateDisasters(dt);
    // física dos escombros (cannon: passo fixo com no máx. 3 subpassos)
    this.world.step(1 / 60, dt, 3);
    for (let i = this.dyn.length - 1; i >= 0; i--) {
      const d = this.dyn[i];
      const b = d.body;
      const bad = !Number.isFinite(b.position.x + b.position.y + b.position.z + b.velocity.x + b.velocity.y + b.velocity.z);
      if (bad || b.position.y < -12) {
        this.world.removeBody(b);
        this.level.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.dyn.splice(i, 1);
        continue;
      }
      d.mesh.position.set(b.position.x, b.position.y, b.position.z);
      d.mesh.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    }
    this.refreshDynBoxes();
    this.prefab.update(dt);
    if (this.kit) {
      this.kit.eye.copy(this.camera.position);
      this.kit.update(dt);
    }
    // Bloops em subpassos de 1/120 s (sem atravessar lajes)
    const n = Math.min(MAX_SUB, Math.max(1, Math.ceil(dt / STEP - 1e-6)));
    const h = dt / n;
    for (const p of this.players) if (p.bot && p.alive) this.think(p, dt);
    for (let s = 0; s < n; s++) {
      for (const p of this.players) {
        if (p.alive) {
          this.movePlayer(p, h);
          this.checkHazards(p, h);
          this.ex.post(p, h);
        } else this.ghostStep(p, h);
        if (!Number.isFinite(p.pos.x + p.pos.y + p.pos.z + p.vel.x + p.vel.y + p.vel.z)) {
          p.pos.set(0, this.topAt(0, -12), -12);
          p.vel.set(0, 0, 0);
        }
      }
    }
    if (this.phase === 'disaster' && !this.players.some((p) => p.alive) && this.phaseDur - this.phaseT > 2.5) this.phaseT = this.phaseDur - 2.5;
    // partículas
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.v.y -= 6 * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.scale.multiplyScalar(1 + dt * 0.9);
      ((p.m.material as unknown) as THREE.SpriteMaterial).opacity = Math.min(0.85, p.life * 1.4);
      if (p.life <= 0) p.m.visible = false;
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.5);
    this.hudTick();
  }

  render(dt: number): void {
    // Bloops
    for (const p of this.players) {
      p.mesh.position.copy(p.pos);
      // vira suave para onde anda
      const da = ((p.face - p.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      p.mesh.rotation.y += da * Math.min(1, dt * 12);
      const s = p.sq;
      p.bodyMesh.scale.set(0.5 * (1 + s * 0.5), 0.55 * (1 - s * 0.5), 0.5 * (1 + s * 0.5));
      if (!p.alive && !(p.mole > 0)) p.mesh.position.y += Math.sin(this.time * 3) * 0.15;
      // em 1ª pessoa o seu Bloop de papel some (você é a câmera); em 3ª ele aparece
      p.mesh.visible = !(p.self && ((this.fp && p.alive) || this.cena));
      // colado na câmera o desenho cobria a tela inteira, todo quadriculado
      if (!p.self && this.fp && Math.hypot(p.pos.x - this.camera.position.x, p.pos.z - this.camera.position.z) < 1.1) p.mesh.visible = false;
      // PAPER
      if (p.paper && p.mesh.visible) p.paper.update(dt, this.camera, { yaw: p.mesh.rotation.y, speed: p.onGround ? Math.hypot(p.vel.x, p.vel.z) : 0, act: -1, hurt: !p.alive || p.sq > 0.5 || p.hit > 0.35, happy: !p.onGround && p.alive && p.hit <= 0 });
      // corpo mole: gira em volta do meio e bambeia como gelatina
      const cb = p.paper ? p.paper.body : p.bodyMesh;
      if (p.roll || p.mole > 0 || cb.userData.mole) {
        cb.userData.mole = p.roll || p.mole > 0;
        const c = p.paper ? 0.5 : 0;
        const w = p.mole > 0 || p.hit > 0 ? 0.09 * Math.sin(this.time * 19) * Math.min(1, Math.max(p.mole, p.hit)) : 0;
        cb.rotation.z = p.roll;
        cb.position.x = c * Math.sin(p.roll);
        if (p.paper) {
          cb.position.y = c - c * Math.cos(p.roll);
          cb.scale.x *= (1 + w) * (1 + p.sq * 0.35);
          cb.scale.y *= (1 - w) * (1 - p.sq * 0.35);
        }
      }
    }
    // câmera: 1ª pessoa (padrão, com o balanço/tremor do kit) → 3ª atrás → 3ª de frente (botão no topo)
    const m = this.me;
    const cam = this.camera;
    const look = 0.35 - this.pitch;
    if (this.fp && m.alive) {
      const fc = this.fpcam;
      fc.yaw = this.yaw + Math.PI;
      fc.pitch = Math.max(-1.2, Math.min(1.2, look));
      fc.addShake(this.shake * 0.8);
      fc.apply(cam, dt, { x: m.pos.x, z: m.pos.z, y: m.pos.y, speedK: this.fpc.speedK, grounded: m.onGround });
    } else {
      // morto (fantasminha) em 1ª pessoa: vê de 3ª pessoa para assistir
      const mode = this.cv.mode;
      if (mode === 'fp') this.cv.mode = 'tp';
      this.cv.pose(
        {
          x: m.pos.x,
          y: m.pos.y,
          z: m.pos.z,
          yaw: this.yaw,
          pitch: look,
          eye: 1.0,
          dist: 7.5,
          smooth: 0.12,
          dt,
          block: (x0, y0, z0, x1, y1, z1) => {
            // para um pouco ANTES da parede (sem ver por dentro do morro/casa)
            const h = this.rayBoxes(x0, y0, z0, x1 - x0, y1 - y0, z1 - z0);
            return h < 1 ? Math.max(0, h - 0.12) : 1;
          },
        },
        cam,
      );
      this.cv.mode = mode;
      if (this.shake > 0 && this.q.shake) {
        cam.position.x += (Math.random() - 0.5) * this.shake;
        cam.position.y += (Math.random() - 0.5) * this.shake;
      }
    }
    {
      const want = this.root.classList.contains('cine') ? 1 : 0;
      const k = this.cineK + (want - this.cineK) * Math.min(1, dt * 1.6);
      if (Math.abs(k - this.cineK) > 1e-4) {
        this.cineK = k;
        cam.fov = this.baseFov - 6 * k;
        cam.updateProjectionMatrix();
      }
    }
    this.cena?.camera(cam);
    const foco = this.cena ? cam.position : m.pos;
    this.sun.position.set(foco.x + 20, 40, foco.z + 14);
    this.sun.target.position.copy(foco);
    if (this.snow?.visible) {
      const a = this.snow.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = a.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += this.wind * dt * 2;
        arr[i + 1] -= dt * 3;
        if (arr[i + 1] < 0) {
          arr[i + 1] = 20;
          arr[i] = m.pos.x + (Math.random() - 0.5) * 60;
          arr[i + 2] = m.pos.z + (Math.random() - 0.5) * 60;
        }
      }
      a.needsUpdate = true;
    }
    this.fx(dt);
    void cam;
    this.env.render();
  }

  /**
   * Frente da onda que avança (tsunami, lava): refaz o perfil varrido ao longo da praia e solta
   * borrifo/espuma (água) ou fumaça/faíscas (lava) pelas partículas de GPU. Só visual: a física usa f.front/f.level.
   */
  waveFront(dt: number, f: NonNullable<Disaster3D['fluid']>): void {
    const t = this.time;
    const g = this.fluidMesh.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const col = g.getAttribute('color') as THREE.BufferAttribute;
    const pa = pos.array as Float32Array;
    const ca = col.array as Float32Array;
    const NP = FRONT_NP;
    const NZ = this.frontNZ;
    const LZ = ISLAND_R * 2 + 36;
    const lava = f.kind === 'lava';
    const thick = lava || f.kind === 'snow' || f.kind === 'goo';
    const P = thick ? FRONT_THICK : FRONT_WATER;
    const lv = Math.max(0.05, f.level);
    const gy = Math.max(0, f.base);
    // altura da crista acima do nível: a parede d'água cresce com a onda; lava/neve só "embarrigam"
    const crest = thick ? 0.3 + 0.22 * lv : Math.min(3.4, 1.0 + 0.8 * lv);
    const sp = thick ? 0.3 : 1;
    const d = f.dir;
    // a frente já cruzou a ilha: some (senão fica um remendo mais claro parado em cima da água)
    const gone = Math.min(1, Math.max(0, (f.front * d - (ISLAND_R + 3)) / 7));
    for (let z = 0; z <= NZ; z++) {
      const wz = (z / NZ - 0.5) * LZ;
      const n1 = 0.5 * Math.sin(wz * 0.21 + t * 1.3 * sp) + 0.3 * Math.sin(wz * 0.57 - t * 0.9 * sp + 1.7) + 0.2 * Math.sin(wz * 1.31 + t * 2.1 * sp);
      // lava/neve: línguas que avançam e embarrigam (frente e borda de cima irregulares, nunca uma régua)
      const lobe = thick ? Math.max(0, Math.sin(wz * 0.29 + 1.1 + 0.6 * Math.sin(wz * 0.071 + t * 0.12))) * (0.6 + 0.4 * Math.sin(wz * 0.83 + t * 0.35)) : 0;
      const cH = crest * (1 + (thick ? 0.3 : 0.24) * n1) + lobe * (0.35 + lv * 0.5);
      const xo = (0.6 * Math.sin(wz * 0.13 + t * 0.6 * sp) + 0.3 * Math.sin(wz * 0.41 - t * 1.1 * sp)) * (thick ? 1.6 : 1) + lobe * 2.4;
      const top = lv + cH;
      const fade = Math.max(gone, Math.min(1, Math.max(0, (Math.abs(wz) / LZ - 0.36) / 0.13)));
      // água: a onda quebra por trechos (lábio mais adiantado aqui, mais atrasado ali) e o x do perfil
      // acompanha a altura; o rolo de espuma ferve e a lâmina do chão avança em línguas
      const S = thick ? 1 : Math.min(1.5, Math.max(0.5, (top - gy) / 4.5));
      const brk = thick ? 1 : 0.8 + 0.3 * Math.sin(wz * 0.12 + t * 0.45) + 0.16 * Math.sin(wz * 0.37 - t * 0.8 + 2.0);
      const boil = 0.5 + 0.3 * Math.sin(wz * 1.9 + t * 6.1) + 0.2 * Math.sin(wz * 3.3 - t * 4.2);
      const run = 0.55 + 0.45 * Math.abs(Math.sin(wz * 0.33 + 0.7 * Math.sin(wz * 0.11 + t * 0.3) + t * 0.5)) + 0.25 * Math.sin(wz * 1.1 - t * 1.4);
      for (let k = 0; k < NP; k++) {
        const o = (z * NP + k) * 3;
        const q = P[k];
        // q = [x à frente, fração da crista acima do nível (ou −fração da altura total até o chão), espuma]
        let qx = q[0];
        let qy = q[1];
        if (!thick && k >= 4) {
          qx *= S;
          if (k >= 5 && k <= 9) qx *= brk;
          // lábio mais lançado cai mais
          if (k === 7 || k === 8) qy = Math.min(-0.3, qy + 0.22 * (brk - 0.8));
          if (k === 13) qy *= 0.55 + 0.9 * boil;
          if (k === 14) qy *= 0.5 + boil;
          if (k >= 14) qx += (k === 15 ? 3.2 : 1.4) * S * (run - 0.55);
        }
        const y = qy >= 0 ? lv + qy * cH : gy + -qy * (top - gy);
        pa[o] = d * (qx + xo * (k > 1 ? 1 : k * 0.5));
        pa[o + 1] = k === NP - 1 ? gy - 0.08 : y;
        pa[o + 2] = wz;
        // espuma (água) / calor (lava) com estrias que correm pela face
        const streak = 0.75 + 0.25 * Math.sin(wz * 2.3 + k * 1.7 - t * 5 * sp);
        ca[o] = Math.min(1, q[2] * (!thick && k >= 12 ? 1 : streak));
        // o dorso de trás é ÁGUA DE VERDADE (com cor, onda e espuma) da crista até o pé; só a primeira faixa some,
        // e é ali que a superfície de trás termina (em fx): as duas se cruzam em degradê e nunca ficam empilhadas
        // (empilhadas, uma brigava com a outra na profundidade e a parte de trás piscava e ficava vazia)
        ca[o + 1] = Math.max(fade, k === 0 ? 0.999 : k === NP - 1 ? 1 : !thick && k === NP - 2 ? 0.2 : 0);
        // azul = altura na face (o shader do gfx pinta a parede d'água: fundo escuro, crista translúcida)
        ca[o + 2] = thick || k < 4 ? 0 : Math.min(1, Math.max(0.03, (pa[o + 1] - gy) / Math.max(0.2, top - gy)));
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    g.computeVertexNormals();
    // borrifo: só perto do jogador (o resto da frente está longe demais para ver gota)
    const fxp = this.env.gfx.particles;
    this.sprayT += dt * (thick ? (lava ? 13 : 5) : 34) * (1 - gone) * this.q.particleBudget;
    const me = this.me;
    const V = this.tmpV;
    while (this.sprayT >= 1) {
      this.sprayT -= 1;
      const wz = Math.max(-LZ * 0.36, Math.min(LZ * 0.36, (me?.pos.z ?? 0) + (Math.random() - 0.5) * 44));
      const x = f.front + d * (0.2 + Math.random() * 0.6);
      if (lava) {
        const r = Math.random();
        V.set(x + d * 0.5, gy + (lv + crest) * Math.random() * 0.8, wz);
        if (r < 0.35) fxp.burst('smoke', V, { count: 2, size: 1.3, color: 0x3a3230 });
        else if (r < 0.6) fxp.burst('sparks', V, { count: 4, speed: 0.6, dir: { x: d, y: 1, z: 0 }, dirK: 0.4 });
        else if (r < 0.92) fxp.burst('ember', V, { count: 5, size: 2.2, speed: 1.6, radius: 1.2 });
        else fxp.burst('fire', V, { count: 2, size: 0.8 });
      } else if (f.kind === 'water') {
        const r = Math.random();
        const S = Math.min(1.5, Math.max(0.5, (lv + crest - gy) / 4.5));
        if (r < 0.3) {
          // crista: gotas lançadas para a frente e para cima
          V.set(x, lv + crest * (0.85 + Math.random() * 0.2), wz);
          fxp.burst('splash', V, { count: 4, speed: 1.1 + lv * 0.15, size: 1.4, dir: { x: d * 0.8, y: 0.6, z: 0 }, dirK: 0.6, vel: { x: d * f.speed, y: 0, z: 0 } });
        } else if (r < 0.62) {
          // onde o lábio bate: explosão de respingo e névoa branca
          V.set(f.front + d * (2.2 + Math.random() * 1.2) * S, gy + 0.35 + Math.random() * 0.5, wz);
          fxp.burst('splash', V, { count: 6, speed: 1.3 + lv * 0.2, size: 1.7, radius: 0.5, dir: { x: d * 0.5, y: 1, z: 0 }, dirK: 0.55, vel: { x: d * f.speed, y: 1.2, z: 0 } });
          fxp.burst('steam', V, { count: 2, size: 2.2, life: 1.1, vel: { x: d * f.speed * 0.85, y: 0.8, z: 0 } });
        } else {
          // pé da onda: nuvem de espuma rolando
          V.set(f.front + d * (2.4 + Math.random() * 2.6) * S, gy + 0.3, wz);
          fxp.burst('foam', V, { count: 4, size: 1.9, speed: 1.0, life: 1.0, radius: 0.5, vel: { x: d * f.speed * 0.95, y: 0.5, z: 0 } });
          // sujeira que a onda arranca do chão (galho, terra)
          if (Math.random() < 0.25) fxp.burst('debris', V, { count: 2, speed: 0.5, color: 0x5a4632, vel: { x: d * f.speed * 0.8, y: 2.2, z: 0 } });
        }
      } else {
        V.set(x + d, gy + lv * 0.5, wz);
        fxp.burst(f.kind === 'snow' ? 'snowpuff' : 'steam', V, { count: 3, size: 1.6, vel: { x: d * f.speed * 0.6, y: 0.3, z: 0 } });
      }
    }
  }

  /** altura da água em x (onda, lâmina que ficou, enchente, mar que subiu); −99 = seco */
  waterSurfAt(x: number): number {
    const f = this.fluid;
    let surf = this.env.floodY > -50 ? this.env.floodY : -99;
    if (f && f.kind === 'water' && this.fluidMesh.visible) {
      const lv = Math.max(0.02, f.level);
      if (f.dir) {
        const df = (f.front - x) * f.dir;
        if (df > 1.2) surf = Math.max(surf, lv + Math.min(3.4, 1 + 0.8 * lv) * Math.exp(-(df - 1.2) / 2.6) * 0.9);
        else if (df > -2.4) surf = Math.max(surf, lv * 0.8);
        else if (f.base > 0.05) surf = Math.max(surf, f.base);
      } else surf = Math.max(surf, lv);
    }
    return surf;
  }

  /** o que a água faz além da superfície: vista de dentro, lodo e correnteza, destroços, marca de molhado */
  waterLife(dt: number): void {
    const fl = this.fluid;
    // só água de verdade (lava, neve e gosma têm o próprio visual)
    const f = fl && fl.kind === 'water' && this.fluidMesh.visible ? fl : null;
    const cam = this.camera.position;
    const env = this.env;
    // lodo e correnteza na superfície: onda = barrenta e corrida; enchente parada = turva e lenta
    env.turbid += ((f ? (f.dir ? 0.85 : 0.5) : 0) - env.turbid) * Math.min(1, dt * 1.5);
    if (f) env.drift.set(f.dir || 0.7, f.dir ? 0 : 0.7, f.dir ? 1 : 0.3);
    // de dentro d'água: volume turvo, bolhas e sujeira (não um borrão branco)
    const depth = this.seco(cam.x, cam.y, cam.z) ? -9 : this.waterSurfAt(cam.x) - cam.y;
    const wave = !!f && !!f.dir;
    env.under?.setLook(wave ? '#171d10' : '#10241c', wave ? '#8a8e58' : '#5f9a84');
    env.under?.update(dt, this.camera, depth, { flowX: f ? f.dir * f.speed : 0.4, flowZ: 0 });
    // marca de molhado nas paredes: sobe com a água, fica quando ela baixa, seca devagar
    if (f) {
      const lv = Math.max(0.02, f.level);
      if (f.dir) this.wet.front(lv + 0.35, f.front, f.dir);
      else this.wet.level(lv + 0.12);
    } else this.wet.dry(dt);
    // destroços: a onda solta um por vez conforme avança; boiam, correm, encalham quando a água baixa
    const it = this.flotIt;
    const key = f ? `${f.dir}` : '';
    if (f && key !== this.flotKey) {
      this.flotKey = key;
      for (let i = 0; i < it.length; i++) {
        const q = it[i];
        if (q.on) continue;
        q.at = f.dir ? (-ISLAND_R + 4 + ((i * 37) % 100) * 0.01 * (ISLAND_R * 2 - 8)) * f.dir : 0;
        q.z = (((i * 53) % 100) * 0.01 - 0.5) * ISLAND_R * 1.7;
        q.x = f.dir ? 0 : (((i * 29) % 100) * 0.01 - 0.5) * ISLAND_R * 1.7;
        q.y = -50;
      }
    }
    let any = false;
    for (let i = 0; i < it.length; i++) {
      const q = it[i];
      if (f && !q.on && this.flotKey) {
        if (f.dir ? (f.front - q.at) * f.dir > 3 : f.level > 0.35) {
          q.on = true;
          if (f.dir) {
            q.x = f.front - f.dir * 3;
            q.vx = f.dir * f.speed * 0.8;
          }
          q.vz = Math.sin(i * 3.3) * 0.5;
          q.spin = Math.sin(i * 1.9) * 0.9;
        }
      }
      if (!q.on) {
        this.flot.setMatrixAt(i, FLOT_ZERO);
        continue;
      }
      any = true;
      const surf = this.waterSurfAt(q.x);
      const gy = env.hAt(q.x, q.z);
      const afloat = surf > gy + 0.1;
      if (afloat) {
        // corre com a água e vai perdendo embalo até a deriva lenta
        const want = f && f.dir ? f.dir * 0.7 : 0.15;
        q.vx += (want - q.vx) * Math.min(1, dt * 0.35);
        q.x += q.vx * dt;
        q.z += q.vz * dt;
        q.rot += q.spin * dt * Math.min(1, Math.abs(q.vx) * 0.25 + 0.15);
        // não atravessa casa: escorrega pelo lado mais perto
        for (const b of this.statics) {
          if (b.ground || b.oneWay || b.y1 < surf - 0.2 || b.y0 > surf + 0.4) continue;
          if (q.x > b.x0 - 0.5 && q.x < b.x1 + 0.5 && q.z > b.z0 - 0.5 && q.z < b.z1 + 0.5) {
            if (q.z - b.z0 < b.z1 - q.z) q.z = b.z0 - 0.5;
            else q.z = b.z1 + 0.5;
            q.vx *= 0.6;
          }
        }
        const bob = Math.sin(this.time * 1.7 + q.ph) * 0.06;
        const want_y = surf - q.sy * 0.22 + bob;
        q.y = q.y < gy - 1 ? want_y : q.y + (want_y - q.y) * Math.min(1, dt * 6);
        q.tilt = Math.sin(this.time * 1.3 + q.ph) * 0.12;
      } else {
        // encalhado no chão, torto
        q.vx = 0;
        q.y += (gy + q.sy * 0.5 - q.y) * Math.min(1, dt * 4);
        q.tilt += (0.05 * Math.sin(q.ph * 3) - q.tilt) * Math.min(1, dt * 3);
      }
      _fE.set(q.tilt, q.rot, q.tilt * 0.6);
      _fQ.setFromEuler(_fE);
      _fP.set(q.x, q.y, q.z);
      _fS.set(q.sx, q.sy, q.sz);
      _fM.compose(_fP, _fQ, _fS);
      this.flot.setMatrixAt(i, _fM);
    }
    this.flot.visible = any;
    if (any) this.flot.instanceMatrix.needsUpdate = true;
  }

  /** fumaça, brasas e brilho da cratera (os emissores são do gfx atual: refeitos quando o nível muda) */
  volcFx(): void {
    const g = this.env.gfx;
    if (!g) return;
    if (this.volcGfx !== g) {
      this.volcGfx = g;
      // coluna que sobe rápido da cratera + pluma larga e lenta lá em cima (a coluna tem de passar da nuvem baixa)
      this.volcSmoke = g.particles.emitter('smoke', { rate: 4, size: 7, life: 3.4, speed: 3.4, radius: 2.4, color: 0x5a5050, dir: { x: 0, y: 1, z: 0 }, dirK: 0.8 });
      this.volcPlume = g.particles.emitter('smoke', { rate: 0, size: 15, life: 5.5, speed: 1.3, radius: 4.5, color: 0x6a6262, dir: { x: 0.35, y: 1, z: 0.1 }, dirK: 0.5 });
      this.volcEmber = g.particles.emitter('ember', { rate: 0, size: 3.2, speed: 3.2, life: 1.2, radius: 1.8, dir: { x: 0, y: 1, z: 0 }, dirK: 0.7 });
    }
    const on = this.volcano.visible;
    const act = on && (this.active.has('vulcao') || this.fluid?.kind === 'lava');
    const sm = this.volcSmoke!;
    const em = this.volcEmber!;
    sm.on = on;
    sm.rate = act ? 11 : 3.5;
    sm.pos.copy(this.volcTop);
    const pl = this.volcPlume!;
    pl.on = on;
    pl.rate = act ? 3.2 : 1;
    pl.pos.copy(this.volcTop);
    pl.pos.y += 11;
    em.on = act;
    em.rate = act ? 14 : 0;
    em.pos.copy(this.volcTop);
    const k = act ? 1 : 0.45;
    this.volcGlow.material.opacity = k * (0.42 + 0.12 * Math.sin(this.time * 2.3) + 0.06 * Math.sin(this.time * 7.1));
    const ll = this.lavaLight;
    if (ll) {
      const f = this.fluid;
      const lava = !!f && f.kind === 'lava' && this.fluidMesh.visible;
      const want = lava ? 26 * (0.85 + 0.15 * Math.sin(this.time * 3.1) + 0.08 * Math.sin(this.time * 8.3)) : 0;
      ll.intensity += (want - ll.intensity) * 0.08;
      if (lava && f) {
        const mz = this.me?.pos.z ?? 0;
        if (f.dir) ll.position.set(f.front - f.dir * 1.2, Math.max(0, f.base) + f.level + 1.3, mz);
        else ll.position.set(this.me?.pos.x ?? 0, f.level + 1.6, mz);
        // ar tremendo em cima da frente de lava (o pós só aplica no Alto)
        this.env.gfx.post.heat(f.dir ? f.front : (this.me?.pos.x ?? 0), Math.max(0, f.base) + f.level + 0.6, mz, 7, 0.75);
      }
    }
  }

  /** água com ondas e espuma, mar, funil do tornado e luz de tempestade (só visual) */
  fx(dt: number): void {
    const t = this.time;
    this.volcFx();
    const f = this.fluid;
    this.fluidTop.visible = !!f && this.fluidMesh.visible && !this.topOff;
    if (f && this.fluidTop.visible) {
      const g = this.fluidTop.geometry;
      const pos = g.getAttribute('position') as THREE.BufferAttribute;
      const col = g.getAttribute('color') as THREE.BufferAttribute;
      const pa = pos.array as Float32Array;
      const ca = col.array as Float32Array;
      const sx = this.fluidTop.scale.x;
      const sz = this.fluidTop.scale.z;
      const cx = this.fluidTop.position.x;
      const cz = this.fluidTop.position.z;
      const kind = f.kind;
      const lava = kind === 'lava';
      const lvl = Math.max(0.05, f.level);
      const backX = -(lava || kind === 'snow' || kind === 'goo' ? FRONT_THICK : FRONT_WATER)[1][0];
      // as ondas da superfície são do shader (gfx); aqui só o dorso que sobe atrás da frente, a espuma e a borda
      for (let i = 0, n = pos.count; i < n; i++) {
        const wx = cx + pa[i * 3] * sx;
        const wz = cz + pa[i * 3 + 2] * sz;
        let y = 0;
        let foam = 0;
        let cut = 0;
        if (f.dir) {
          const df = (f.front - wx) * f.dir;
          // a superfície termina onde começa o dorso da frente (FRONT_*[1]): some em degradê por baixo dele
          cut = Math.min(1, Math.max(0, 1 - (df - backX + 0.5) / 2.5));
          if (df >= 0 && df < 14) {
            const k = Math.exp(-df / 3.2);
            y += Math.min(1.0, lvl * 0.35 + 0.2) * k * (lava ? 0.4 : 1);
            // rastro de espuma (água) / lava mais quente (lava) atrás da frente
            foam += k * (lava ? 0.18 : 0.9) * (0.7 + 0.3 * Math.sin(wz * 0.9 + t * 2.0 + wx * 0.6));
          }
        }
        pa[i * 3 + 1] = y;
        // espuma no canal vermelho (o shader do fluido mistura a cor da pele); borda some no verde
        ca[i * 3] = Math.min(1, Math.max(0, foam));
        // onda: some logo depois da praia nas laterais (não vira uma "laje" sobre o mar)
        const ed = f.dir ? Math.max((Math.abs(wz) - ISLAND_R - 4) / 14, ((f.dir > 0 ? -wx : wx) - ISLAND_R - 16) / 26) : (Math.max(Math.abs(wx), Math.abs(wz)) - ISLAND_R - 16) / 26;
        ca[i * 3 + 1] = Math.min(1, Math.max(cut, ed));
        ca[i * 3 + 2] = 0;
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
    }
    if (f && f.dir && this.fluidMesh.visible) this.waveFront(dt, f);
    this.waterLife(dt);
    // mar perto da ilha (antigo: agora o mar da Jangada)
    if (this.sea2.visible) {
      const pos = this.sea2.geometry.getAttribute('position') as THREE.BufferAttribute;
      const pa = pos.array as Float32Array;
      for (let i = 0, n = pos.count; i < n; i++) {
        const x = pa[i * 3];
        const z = pa[i * 3 + 2];
        pa[i * 3 + 1] = 0.2 * Math.sin(0.25 * x + t * 0.9) + 0.14 * Math.sin(0.33 * z - t * 0.7 + x * 0.05);
      }
      pos.needsUpdate = true;
    }
    // tornado: cascas girando + partículas sobem num funil + escombros orbitando
    if (this.tornadoMesh.visible) this.funil.set(t, this.sc.map.id === 'deserto' ? 0xcfa873 : this.sc.map.id === 'cidade' ? 0x9b938a : 0xa08a6a, 1.15 - 0.75 * this.env.night, this.sunDir);
    if (this.tornadoMesh.visible) {
      const pos = this.tnPts.geometry.getAttribute('position') as THREE.BufferAttribute;
      const pa = pos.array as Float32Array;
      for (let i = 0; i < this.tnH.length; i++) {
        let h = this.tnH[i] + dt * (0.16 + (i % 3) * 0.07);
        if (h > 1) h -= 1;
        this.tnH[i] = h;
        const a = (this.tnA[i] += dt * (7.5 - h * 4));
        const dust = i % 6 === 0;
        const rad = dust ? 1.8 + h * 3 : 0.7 + h * 1.6 + h * h * h * 5 + Math.sin(i * 1.7 + t * 3) * 0.3;
        pa[i * 3] = Math.cos(a) * rad;
        pa[i * 3 + 1] = dust ? h * 1.6 : h * 17;
        pa[i * 3 + 2] = Math.sin(a) * rad;
      }
      pos.needsUpdate = true;
      for (const d of this.tnDebris) {
        const u = d.userData as { h: number; a: number; s: number };
        u.a += dt * u.s * 2;
        u.h += dt * 0.06;
        if (u.h > 1) u.h -= 1;
        const rr = 1 + u.h * 4.5;
        d.position.set(Math.cos(u.a) * rr, 0.8 + u.h * 13, Math.sin(u.a) * rr);
        d.rotation.x += dt * 4;
        d.rotation.y += dt * 3;
      }
    }
    // luz de tempestade: escurece no alerta/desastre; nevasca fecha a neblina; raio clareia
    // ---- clima com transição suave (nada liga/desliga de uma vez) ----
    // o aviso já puxa o céu para o desastre que vem; no fim tudo volta devagar ao céu calmo
    const flash = this.boltT > 0 ? 1 : 0;
    const A = this.active;
    const tn = this.sc.tune;
    const warn = this.phase === 'warn';
    const dis = this.phase === 'disaster' || warn;
    const C = new Set<DisasterId>(A);
    if (warn) C.add(this.sc.disasters[Math.min(this.dIndex, this.sc.disasters.length - 1)]);
    // no aviso a intensidade sobe em rampa (0,35 → 1) junto com a contagem
    const pre = warn ? 0.35 + 0.65 * Math.min(1, this.phaseT / Math.max(0.5, this.phaseDur)) : 1;
    const stormy = C.has('raios') || C.has('enchente') || C.has('tornado') || C.has('acido') || C.has('vulcao') || C.has('areia') || C.has('avalanche') || C.has('nevasca') || C.has('meteoros') || C.has('tsunami') || C.has('fantasma');
    const kStorm = stormy ? (C.has('meteoros') && !C.has('raios') ? 0.45 : tn?.gust === 'wind' && !C.has('raios') ? 0.55 : 0.9) : 0.15;
    const W = this.wx;
    const ease = (cur: number, to: number, tauUp: number, tauDown: number) => cur + (to - cur) * (1 - Math.exp(-dt / (to > cur ? tauUp : tauDown)));
    const sT = dis ? kStorm * pre * (this.sc.map.id === 'doces' ? 0.35 : 1) : 0;
    W.storm = ease(W.storm, sT, 2.6, 4.5);
    this.storm = ease(this.storm, dis ? 1 : 0, 2.2, 4);
    const rainOn = C.has('raios') || C.has('enchente') || (C.has('tornado') && !!tn?.hurricane) || !!tn?.rain;
    W.rain = ease(W.rain, dis && rainOn ? pre : 0, 2.2, 3.2);
    W.snow = ease(W.snow, dis && (C.has('avalanche') || C.has('nevasca')) ? pre : this.sc.map.id === 'polo' ? 0.3 : 0, 2.2, 3.2);
    W.embers = ease(W.embers, dis && (C.has('vulcao') || C.has('incendio')) ? pre : 0, 1.6, 3);
    W.fog = ease(W.fog, tn?.fog || C.has('fantasma') ? 1 : C.has('areia') ? (this.insideHouse(this.me) ? 0.25 : this.gust.t > 0 ? 1.15 : 0.6) : 0, 1.8, 3);
    W.sand = ease(W.sand, C.has('areia') ? (this.gust.t > 0 ? 1 : 0.45) * pre : 0, 1.2, 2.5);
    // a areia vai cobrindo o chão durante a tempestade e fica até o fim da rodada
    this.env.areia?.set(this.sandK);
    W.wind = ease(W.wind, this.wind + (C.has('tornado') && this.tornado.on ? 2 : 0), 0.9, 2.2);
    // rajada (areia/ventania) e vento: árvores inclinam e balançam mais (src/3d/nature/wind.ts uGust)
    const g = this.gust;
    const gk = C.has('areia') ? (g.t > 0 ? 1 : 0.35) : A.has('tornado') ? 0.3 : 0;
    W.gust = ease(W.gust, gk, 0.5, 1.6);
    const gv = this.env.gust.value;
    gv.set(Math.cos(g.a) * 0.012 * W.gust + W.wind * 0.0035, Math.min(4, Math.abs(W.wind) * 0.9 + W.gust * 2.5 + (A.has('tornado') ? 1.5 : 0)), Math.sin(g.a) * 0.012 * W.gust);
    const me = this.me;
    this.env.update(
      dt,
      this.time,
      this.camera,
      {
        storm: W.storm,
        flash,
        wind: W.wind + W.gust * 3 * Math.cos(g.a),
        rain: W.rain,
        snow: W.snow,
        embers: W.embers,
        heat: A.has('calor') ? this.ex.sun.k : 0,
        fog: W.fog,
        sand: W.sand,
        pushX: me.pos.x,
        pushZ: me.pos.z,
      },
      this.sun,
      this.hemi,
      this.scene.fog as THREE.FogExp2,
    );
    this.sunDir.copy(this.sun.position).sub(this.camera.position).normalize();
    // deserto: miragem de calor de dia (o gfx só aplica no Médio e no Alto), some com chuva/nevasca
    this.env.gfx.post.mirage = (this.sc.map.id === 'deserto' || A.has('calor')) && !A.has('nevasca') && !A.has('enchente') ? (this.sandK > 0 ? 0.35 : 0.9) * Math.max(0, Math.min(1, this.env.gfx.sky.light.sunIntensity)) * (1 - this.env.gfx.sky.light.night) : 0;
    this.puffCol = A.has('avalanche') || A.has('nevasca') || this.sc.map.id === 'polo' ? 0xf4f8ff : A.has('areia') || this.sc.map.id === 'deserto' ? 0xe8c890 : A.has('vulcao') || A.has('incendio') ? 0x6a6060 : 0xe8e0d0;
    // maré: o mar recua antes de cada onda do tsunami
    this.env.seaLift = A.has('tsunami') && this.fluid ? -0.6 * Math.min(1, this.alertT) : 0;
  }

  /* ------------------------------ HUD ------------------------------ */

  hudTick(): void {
    // aviso = cena de cinema (faixas, vinheta, câmera fecha um pouco); fim da rodada = cortina
    const cine = this.phase === 'warn' || (this.phase === 'disaster' && this.phaseT < 1.4);
    if (cine !== this.root.classList.contains('cine')) this.root.classList.toggle('cine', cine);
    const fade = this.phase === 'end' && this.phaseT > this.phaseDur - 0.25;
    if (fade && !this.proxima) this.sorteia();
    if (this.fadeEl && fade !== this.fadeEl.classList.contains('on')) this.fadeEl.classList.toggle('on', fade);
    const n = Math.max(0, Math.ceil(this.phaseDur - this.phaseT));
    if (n !== this.lastN) {
      this.lastN = n;
      this.phaseNum.textContent = String(n);
      if (n <= 3 && n > 0 && (this.phase === 'prepare' || this.phase === 'disaster')) audio.click();
    }
    let a = 0;
    for (const p of this.players) if (p.alive) a++;
    const al = a + '/' + this.players.length;
    if (al !== this.lastAlive) {
      this.lastAlive = al;
      this.aliveEl.textContent = al;
    }
    this.outEl.classList.toggle('on', !this.me.alive && this.phase !== 'end');
    // alerta: ícone + contagem até começar + seta de onde vem (relativa à câmera)
    const mid = this.phase === 'disaster' && this.alertT > 0;
    const left = mid ? this.alertT : this.phase === 'warn' ? this.phaseDur - this.phaseT : this.phase === 'prepare' ? this.phaseDur - this.phaseT + 3 : 99;
    const show = left <= 6 && left > 0;
    const d = this.sc.disasters[Math.min(this.dIndex, this.sc.disasters.length - 1)];
    const ic: DzIcon = mid ? this.alertK : d;
    const key = show ? ic : '';
    if (key !== this.warnKey) {
      this.warnKey = key;
      this.warnEl.classList.toggle('on', show);
      this.hintEl.classList.toggle('low', show);
      this.phaseEl.style.visibility = show ? 'hidden' : '';
      if (show) {
        (this.warnEl.querySelector('.di') as HTMLElement).innerHTML = dzIcon(ic === d ? this.hzOf(d).icon : ic, 50);
        const water = ic === 'enchente' || ic === 'acido' || ic === 'tsunami' || ic === 'vulcao' || ic === 'avalanche' || ic === 'wave';
        (this.warnEl.querySelector('.safe') as HTMLElement).innerHTML = ic === 'tornado' || ic === 'areia' ? dzIcon('house', 32) : water ? icon('arrow-up', { size: 32 }) : '';
      }
    }
    if (show) this.warnNum.textContent = String(Math.ceil(left));
    const from = show ? (mid ? (this.alertK === 'wave' ? Math.PI : this.alertK === 'areia' ? this.gust.a + Math.PI : NaN) : this.hazardFrom(d)) : NaN;
    this.dirEl.classList.toggle('on', Number.isFinite(from));
    if (Number.isFinite(from)) {
      // ângulo da origem no mundo → relativo à câmera
      const wx = Math.cos(from);
      const wz = Math.sin(from);
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const fwd = wx * fx + wz * fz;
      const right = wx * -fz + wz * fx;
      const ang = Math.atan2(right, fwd);
      // dentro do cartão: a seta aponta para o lado de onde o desastre vem (para cima = em frente)
      const ar = this.dirEl.firstElementChild as HTMLElement;
      ar.style.transform = `rotate(${ang}rad)`;
    }
    // fôlego (nadando) / calor / frio e moedas na mão
    const me = this.me;
    const meterOn = me.alive && me.meter > 0.04 && (this.active.has('calor') || this.active.has('nevasca'));
    this.airEl.classList.toggle('on', me.alive && (me.swim || meterOn));
    this.airEl.classList.toggle('heat', meterOn && !me.swim && this.active.has('calor'));
    this.airEl.classList.toggle('cold', meterOn && !me.swim && this.active.has('nevasca'));
    if (me.swim) {
      this.airFill.style.width = Math.max(0, me.air * 100).toFixed(0) + '%';
      this.airEl.classList.toggle('low', me.air < 0.35);
    } else if (meterOn) {
      this.airFill.style.width = Math.min(100, me.meter * 100).toFixed(0) + '%';
      this.airEl.classList.toggle('low', me.meter > 0.7);
    }
    if (this.hintT > 0) {
      this.hintT -= 1 / 60;
      if (this.hintT <= 0) this.hintEl.classList.remove('on');
    }
    if (this.heldEl.hidden !== this.held <= 0) this.heldEl.hidden = this.held <= 0;
    const hs = String(this.held);
    if (this.held > 0 && this.heldEl.lastElementChild!.textContent !== hs) this.heldEl.lastElementChild!.textContent = hs;
    this.edgeTick();
  }

  /** setas na borda da tela apontando para ameaças FORA da vista (1ª pessoa principalmente) */
  edgeV = new THREE.Vector3();
  edgeTick(): void {
    const els = this.edge;
    let n = 0;
    const me = this.me;
    const cam = this.camera;
    const W = this.root.clientWidth || window.innerWidth;
    const H = this.root.clientHeight || window.innerHeight;
    const add = (x: number, y: number, z: number, ic: DzIcon, urg: number) => {
      if (n >= els.length) return;
      const v = this.edgeV.set(x, y, z);
      // dentro da tela (e na frente): o marcador no chão já basta
      v.project(cam);
      const behind = v.z > 1;
      if (!behind && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.9) return;
      // direção na tela (atrás = espelha)
      let sx = behind ? -v.x : v.x;
      let sy = behind ? -v.y : v.y;
      if (behind && Math.abs(sx) < 0.2 && Math.abs(sy) < 0.2) sy = -1;
      const a = Math.atan2(-sy, sx);
      const rx = W / 2 - 40;
      const ry = H / 2 - 46;
      const k = Math.min(rx / Math.max(1e-3, Math.abs(Math.cos(a)) * rx), ry / Math.max(1e-3, Math.abs(Math.sin(a)) * ry));
      let px = W / 2 + Math.cos(a) * rx * Math.min(1, k);
      let py = H / 2 + Math.sin(a) * ry * Math.min(1, k);
      // nunca em cima do botão de pular nem da barra do topo (home, câmera, chips)
      const jr = this.jumpRect;
      if (jr && px > jr.l - 36 && px < jr.r + 36 && py > jr.t - 36) py = jr.t - 40;
      if (py < 104 && (px < 120 || px > W - 170)) py = 104;
      px = Math.max(34, Math.min(W - 34, px));
      const el = els[n];
      const key = ic + (urg > 0.66 ? '!' : '');
      if (this.edgeKey[n] !== key) {
        this.edgeKey[n] = key;
        (el.lastElementChild as HTMLElement).innerHTML = dzIcon(ic, 30);
      }
      el.classList.add('on');
      // pulsa mais rápido quanto mais perto do impacto (sem animação CSS: barato e confiável)
      const pulse = 1 + (0.08 + 0.12 * urg) * Math.sin(this.time * (8 + 10 * urg));
      el.style.transform = `translate(${px.toFixed(0)}px,${py.toFixed(0)}px) scale(${pulse.toFixed(3)})`;
      (el.firstElementChild as HTMLElement).style.transform = `rotate(${(a + Math.PI / 2).toFixed(3)}rad) translateY(-12px)`;
      el.style.opacity = String(0.8 + 0.2 * urg);
      n++;
    };
    if (me.alive && (this.phase === 'disaster' || this.phase === 'warn')) {
      // golpes mais perto do fim primeiro
      for (const s of this.strikes) {
        if (!s.on || Math.hypot(s.x - me.pos.x, s.z - me.pos.z) > 16) continue;
        const ic: DzIcon = s.kind === 'bolt' ? 'raios' : s.kind === 'bomb' ? 'vulcao' : s.kind === 'drop' ? 'acido' : s.kind === 'debris' ? (this.active.has('areia') ? 'areia' : 'tornado') : s.kind === 'rock' ? 'terremoto' : 'meteoros';
        add(s.x, s.y + 0.5, s.z, ic, 1 - s.t / s.T);
      }
      for (const tn of [this.tornado, this.tornado2]) if (tn.on && Math.hypot(tn.x - me.pos.x, tn.z - me.pos.z) < 22) add(tn.x, 2, tn.z, 'tornado', 0.9);
      const f = this.fluid;
      if (f && f.dir) {
        const ahead = (f.front - me.pos.x) * -f.dir;
        if (ahead > 0 && ahead < 26) add(f.front, 1, me.pos.z, f.kind === 'lava' ? 'vulcao' : 'wave', 1 - ahead / 26);
      }
      for (const h of this.holes) if (h.on && h.warn > 0 && Math.hypot(h.x - me.pos.x, h.z - me.pos.z) < 10) add(h.x, 0, h.z, this.active.has('sumidouro') ? 'sumidouro' : 'terremoto', 0.8);
      if (this.gust.t > 0 || (this.gust.warned && this.active.has('areia'))) add(me.pos.x - Math.cos(this.gust.a) * 20, 1, me.pos.z - Math.sin(this.gust.a) * 20, 'areia', 0.7);
      this.ex.threats((x, y, z, ic, u) => add(x, y, z, ic as DzIcon, u));
    }
    for (let i = n; i < els.length; i++) els[i].classList.remove('on');
  }

  summary(): void {
    if (this.hud.querySelector('.d3-modal')) return;
    this.paused = true;
    this.releaseInput();
    const m = document.createElement('div');
    m.className = 'd3-modal';
    m.dataset.touchIgnore = '';
    m.innerHTML = `<div class="d3-panel">${icon('trophy', { size: 56 })}
      <div>${icon('fire', { size: 18 })} ${this.progress.best} · ${icon('coin', { size: 18 })} ${this.sessionCoins}</div>
      <button class="d3-big cont">${icon('play', { size: 20 })}${t('dz.sum.continue', 'Continuar jogando')}</button>
      <button class="d3-big alt ped">${dzIcon('book', 22)}${t('dz.pedia', 'Desastrepédia')}</button>
      <button class="d3-big alt out">${icon('home', { size: 20 })}${t('dz.sum.exit', 'Voltar ao menu')}</button></div>`;
    this.hud.appendChild(m);
    m.querySelector('.cont')!.addEventListener('click', () => {
      audio.click();
      m.remove();
      this.resume();
    });
    m.querySelector('.ped')!.addEventListener('click', () => {
      audio.click();
      openPedia(this.root);
    });
    m.querySelector('.out')!.addEventListener('click', () => {
      audio.click();
      this.destroy();
      this.exitCb();
    });
  }

  /* ------------------------------ handle ------------------------------ */

  pause(): void {
    this.paused = true;
    this.releaseInput();
  }
  resume(): void {
    if (this.hud.querySelector('.d3-modal')) return;
    this.paused = false;
    this.last = performance.now();
    this.acc = 0;
    this.releaseInput();
  }
  inMatch(): boolean {
    return this.phase === 'disaster' || this.phase === 'warn';
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    for (const f of this.offs) f();
    this.jumpBtn.destroy();
    this.joy.destroy();
    this.look.destroy();
    clearNotify();
    resetNotifyTop();
    this.rouletteClose?.();
    this.hud.remove();
    this.root.querySelectorAll('.d3-cine,.d3-vig,.d3-fade').forEach((e) => e.remove());
    this.root.classList.remove('cine');
    this.clearLevel();
    this.prefab.dispose();
    clearModels();
    this.kit?.dispose();
    for (const f of this.flames) f.dispose();
    this.env.dispose();
    this.scene.traverse((o) => {
      const mm = o as THREE.Mesh;
      if (mm.isMesh) {
        mm.geometry?.dispose();
        const mt = mm.material as THREE.Material | THREE.Material[];
        if (Array.isArray(mt)) mt.forEach((x) => x.dispose());
        else mt?.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.root.classList.remove('d3-root');
  }
}
