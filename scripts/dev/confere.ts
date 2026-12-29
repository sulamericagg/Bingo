// Conferência: nada entra no chão, no piso da prancha, na carreta ou na cabine.
//   PAGINA=confere EVAL='__br.confere()' /home/user/pesado.sh node scripts/dev/brasil-shots.mjs <pasta>
// Devolve { ruim: [...], medido: {...} }; ruim vazio = passou. Folga geral: 3 cm.
import * as THREE from 'three';
import { Places } from '../../src/3d/road/places';
import type { Road } from '../../src/3d/road/road';
import { Loader } from '../../src/3d/vehicle/loader';
import { buildExcavator, EXC } from '../../src/games/garimpo/models/excavator';
import { poseExcavator } from '../../src/3d/vehicle/loader';
import { STOCK } from '../../src/3d/vehicle/kit/spec';
import { buildKit } from '../../src/3d/vehicle/kit';
import { CHASSIS } from '../../src/3d/vehicle/kit/chassis';
import { CARGO } from '../../src/games/ouro/freight';
import { buildCart } from '../../src/games/ouro/loads';
import { CASAS, malhaCasa } from '../../src/ouro-app/brasil/casario';
import { viagem } from '../../src/ouro-app/brasil';

const FOLGA = 0.03;
/** o que PODE descer do chão, e quanto (m): alicerce, sapata, poste e estaca. O resto é erro */
const ENTERRA: Record<string, [number, string]> = {
  pump: [0.7, 'ilha com sapata: o pátio do posto acompanha a ladeira'],
  shop: [1.1, 'alicerce no pátio em ladeira'],
  diner: [1.1, 'alicerce no pátio em ladeira'],
  borracharia: [1.1, 'alicerce no pátio em ladeira'],
  pedagio: [0.75, 'ilha, mureta e poste cravados: o gramado cai do lado do asfalto'],
  totem: [0.7, 'poste e sapata'],
  lamp: [0.9, 'poste cravado'],
  signTo: [0.9, 'poste cravado'],
  signB: [0.9, 'poste cravado'],
  bay: [0.9, 'pórtico com sapata'],
  escritorio: [0.4, 'alicerce'],
  guarita: [0.4, 'ilha de concreto'],
  muroA: [0.6, 'alicerce do muro'],
  muroB: [0.6, 'alicerce do muro'],
  ...Object.fromEntries(['doca0', 'doca1', 'doca2', 'pontaP', 'pontaN', 'boxeP', 'boxeN', ...[0, 1, 2, 3, 4, 5, 6].map((i) => 'boxe' + i)].map((k) => [k, [0.45, 'alicerce da plataforma']])),
  casario: [1.6, 'alicerce, mourão e poste: a casa fica em morro'],
};
const V = new THREE.Vector3();
/** todo vértice da malha (nível de perto e de longe) no referencial de `base` */
function pontos(o: THREE.Object3D, base: THREE.Object3D, f: (v: THREE.Vector3, cor: number[]) => void): void {
  base.updateMatrixWorld(true);
  const inv = base.matrixWorld.clone().invert();
  const vai = (q: THREE.Object3D) => {
    if (!q.visible && !(q.parent as THREE.LOD | null)?.isLOD) return;
    const m = q as THREE.Mesh;
    if (m.isMesh && m.geometry?.attributes.position) {
      const p = m.geometry.attributes.position;
      const c = m.geometry.attributes.color;
      const M = inv.clone().multiply(m.matrixWorld);
      // vértice que nenhum triângulo usa não conta
      const ix = m.geometry.index;
      const n = ix ? ix.count : p.count;
      for (let i = 0; i < n; i++) {
        const k = ix ? ix.getX(i) : i;
        f(V.fromBufferAttribute(p, k).applyMatrix4(M), c ? [c.getX(k), c.getY(k), c.getZ(k)] : [1, 1, 1]);
      }
    }
    q.children.forEach(vai);
  };
  vai(o);
}
const r2 = (v: number) => Math.round(v * 1000) / 1000;

async function confere(): Promise<unknown> {
  const ruim: string[] = [];
  const medido: Record<string, unknown> = {};
  // 1. cada carga na sua carreta: piso, largura, pescoço, traseira e cabine em curva fechada
  // caminhão mais comprido atrás da cabine: tudo o que passa de 1,45 m de altura, no referencial do pino
  let cab = 9;
  let qualCab = '';
  for (const ch of Object.keys(CHASSIS)) {
    try {
      const k = buildKit({ chassis: ch as never, parts: STOCK } as never, { body: 0xffffff, trim: 0x222222 } as never) as unknown as { root: THREE.Object3D; def: { king?: number[] } };
      // toco e baú não puxam carreta
      if (!CHASSIS[ch as keyof typeof CHASSIS].king) continue;
      const z0 = CHASSIS[ch as keyof typeof CHASSIS].king![2];
      let z = 9;
      pontos(k.root, k.root, (v) => { if (v.y > 1.5 && Math.abs(v.x) < 1.3) z = Math.min(z, v.z - z0); });
      if (z < cab) (cab = z), (qualCab = ch);
    } catch { /* chassi com outro nome */ }
  }
  medido.cabine = [r2(cab), qualCab];
  for (const c of Object.keys(CARGO) as (keyof typeof CARGO)[]) {
    for (const tier of [0, 2]) {
      const { cart, boat, haul } = buildCart(c, tier);
      if (!boat) continue;
      const { floor, hw, z0, z1 } = cart.bay;
      // exceção escrita: a corrente desce até a argola da longarina, nos 16 cm da beira
      let min = 9, apoio = 9, larg = 0, tras = 9, fren = -9, pesc = 0, giro = 0;
      pontos(boat, cart.root, (v) => {
        if (Math.abs(v.x) < hw - 0.16 && v.z > z0 && v.z < z1) min = Math.min(min, v.y - floor);
        if (v.y > floor - 0.02) apoio = Math.min(apoio, v.y - floor);
        larg = Math.max(larg, Math.abs(v.x));
        tras = Math.min(tras, v.z - z0);
        fren = Math.max(fren, v.z - haul.len);
        // pescoço de ganso: sobe de z1 até 1,34 m em 0,9 m
        if (v.z > z1 && !haul.grain) pesc = Math.max(pesc, Math.min(1.34, floor + (v.z - z1) * 0.7) - v.y);
        if (v.z > haul.len) giro = Math.max(giro, Math.hypot(v.x, v.z - haul.len));
      });
      const n = `${c} n${tier}`;
      medido[n] = { piso: r2(min), larg: r2(larg), w: haul.w, tras: r2(tras), frente: r2(fren), pesc: r2(pesc), giro: r2(giro) };
      if (apoio > 0.05) ruim.push(`${n}: flutua ${r2(apoio)} m`);
      if (min < -FOLGA) ruim.push(`${n}: ${r2(min)} m abaixo do piso da carreta`);
      if (larg > Math.max(haul.w / 2, hw) + 0.12) ruim.push(`${n}: largura ${r2(larg * 2)} passa de ${haul.w}`);
      if (pesc > FOLGA) ruim.push(`${n}: entra ${r2(pesc)} m no pescoço`);
      if (giro > cab - 0.05) ruim.push(`${n}: em curva fechada bate na cabine (raio ${r2(giro)}, folga ${r2(cab)})`);
    }
  }
  // 2. escavadeira carregando: cada quadro, a malha da concha contra o piso do pátio
  {
    const { cart } = buildCart('graos', 2);
    const cena = new THREE.Scene();
    cena.add(cart.root);
    const l = new Loader(cena, { way: 'granel', trailer: cart, cargo: null, color: 0xc8a050, ground: () => 0 });
    const p = (l as unknown as { dig: { p: { bucket: THREE.Object3D; body: THREE.Object3D } } }).dig.p;
    let pior = 9;
    let n = 0;
    // a máquina inteira, não só a concha: a esteira pousa no chão e nada desce dele
    let esteira = 9;
    pontos(p.body, l.root, (v) => (esteira = Math.min(esteira, v.y)));
    if (esteira < -FOLGA) ruim.push(`escavadeira do pátio: máquina ${r2(-esteira)} m enterrada`);
    if (esteira > 0.05) ruim.push(`escavadeira do pátio: flutua ${r2(esteira)} m`);
    for (; n < 60 * 90 && l.done < 1; n++) {
      l.step(1 / 60);
      if (n % 6 === 0) pontos(p.bucket, l.root, (v) => (pior = Math.min(pior, v.y)));
    }
    medido.escavadeira = { esteira: r2(esteira), pior: r2(pior), s: r2(n / 60), cheio: r2(l.done), fundo: r2(l.fundo) };
    if (pior < -FOLGA) ruim.push(`escavadeira do pátio: concha ${r2(pior)} m no chão`);
    if (l.done < 1) ruim.push('escavadeira do pátio: não encheu a carreta em 90 s');
  }
  // 3. peças de pátio e beira de estrada, com a origem no chão
  for (const [ids, carga] of [['livramento,rosario,santamaria', 'racao'], ['curitiba,sp', 'fruta']] as const) {
    const { road } = viagem(ids.split(','), 20 as never, 0);
    const pl = new Places(road as Road, { from: 'A', to: 'B', glow: new THREE.Texture(), carga, firma: 'Teste' } as never);
    await pl.stock(async () => undefined);
    for (const [k, o] of (pl as unknown as { made: Map<string, THREE.Object3D> }).made) {
      let y = 9;
      pontos(o, o, (v) => (y = Math.min(y, v.y)));
      medido[k] = r2(y);
      if (y > 0.05 && !/^placas|^ceasa/.test(k)) ruim.push(`${k}: flutua ${r2(y)} m`);
      if (y < -Math.max(FOLGA, ENTERRA[k]?.[0] ?? 0) - 0.001) ruim.push(`${k}: ${r2(y)} m abaixo do chão`);
    }
  }
  for (let i = 0; i < CASAS.length; i++) {
    const g = malhaCasa(i, 1);
    g.computeBoundingBox();
    const y = g.boundingBox!.min.y;
    medido['casa ' + CASAS[i].id] = r2(y);
    if (y < -ENTERRA.casario[0]) ruim.push(`casa ${CASAS[i].id}: ${r2(y)}`);
  }
  return { ruim, medido };
}
/** procura a pose de transporte: concha no piso, lança baixa, tudo curto */
function pose(): unknown {
  const p = buildExcavator();
  const g = new THREE.Group();
  g.add(p.body);
  p.heap.visible = false;
  const res: number[][] = [];
  for (let a = -0.5; a <= 0.5; a += 0.05) for (let b = 1.6; b <= 2.75; b += 0.05) for (const c of [0.6, 1, 1.4, 1.8, 2.2]) {
    poseExcavator(g, p, 0, a, b, c, 0);
    let y0 = 9, y1 = -9, z1 = -9, bz0 = 9;
    pontos(p.bucket, g, (v) => { y0 = Math.min(y0, v.y); z1 = Math.max(z1, v.z); bz0 = Math.min(bz0, v.z); });
    if (Math.abs(y0 + 0.95) > 0.05) continue;
    pontos(p.boom, g, (v) => { y1 = Math.max(y1, v.y); z1 = Math.max(z1, v.z); });
    pontos(p.arm, g, (v) => { y0 = Math.min(y0, v.y); });
    if (y0 < -1.0) continue;
    res.push([a, b, c, y0, y1 + 1.04, z1 - 1.3, bz0 - 1.3].map(r2));
  }
  return { L: EXC, res: res.sort((x, y) => x[4] + x[5] * 0.5 - y[4] - y[5] * 0.5).slice(0, 12) };
}
/** foto de uma carga na carreta (ou da escavadeira do pátio aos `t` s): cam = [x, y, z, alvo x, y, z] */
function foto(c: keyof typeof CARGO | 'patio', cam: number[], t = 0): string {
  document.querySelectorAll('canvas').forEach((q) => q.remove());
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(innerWidth, innerHeight);
  document.body.appendChild(r.domElement).style.cssText = 'position:fixed;inset:0';
  const cena = new THREE.Scene();
  cena.background = new THREE.Color(0xa8c4d8);
  const sol = new THREE.DirectionalLight(0xfff0d0, 3);
  sol.position.set(6, 12, 9);
  cena.add(new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 2), sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ color: 0x8a8780 }));
  chao.rotation.x = -Math.PI / 2;
  cena.add(chao);
  const { cart } = buildCart(c === 'patio' ? 'graos' : c, 2);
  cena.add(cart.root);
  if (c === 'patio') {
    const l = new Loader(cena, { way: 'granel', trailer: cart, cargo: null, color: 0xc8a050, pedra: false, ground: () => 0 });
    for (let i = 0; i < t * 60; i++) l.step(1 / 60);
  }
  const k = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
  k.position.set(cam[0], cam[1], cam[2]);
  k.lookAt(cam[3], cam[4], cam[5]);
  r.render(cena, k);
  return c;
}
Object.assign(window, { __ms: 0, __br: { tRota: 0, confere, pose, foto } });
