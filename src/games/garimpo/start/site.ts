/* ============================================================
 *  GARIMPO — COMEÇO DO ZERO: o primeiro acampamento na beira do rio (lago).
 *  Calcula da semente (sempre igual) onde ficam: a barraca, a fogueira, a calha velha
 *  quebrada (com a cabeça na água), o píer do barco do comprador e o "cascalho bom"
 *  (bolsão raso de ouro para a primeira bateia). Monta os modelos na cena.
 *  Usado pelo jogo (start/camp.ts) e pela abertura (start/cinematic.ts).
 *  Não mexe no relevo (o save guarda só o que foi cavado): só soma teor em T.oreR.
 * ============================================================ */
import * as THREE from 'three';
import { npcSpec, PaperChar } from '../../../3d/paper';
import type { World } from '../world';
import { Fire } from '../../../3d/gfx/fire';
import { buildBuyerBoat, buildFirepit, buildPier, buildTent, PIER } from './build';
import { iconSprite } from './models';
import { levelPad } from '../pad';
import { SI } from './icons';
import { CELL, N, V } from '../terrain';

export interface P3 {
  x: number;
  z: number;
  yaw: number;
}
export interface SiteLayout {
  /** ponto da margem (a água começa logo "atrás", em −f) */
  shore: { x: number; z: number };
  /** frente = da água para o acampamento; lado */
  f: [number, number];
  s: [number, number];
  tent: P3;
  fire: P3;
  sluice: P3;
  /** entrada do cais (z local 0); o tampo segue `len` metros para dentro da água (−z local) */
  pier: P3 & { y: number; len: number; down: number };
  /** onde o Bloop nasce e onde se lava a bateia */
  spawn: P3;
  pan: { x: number; z: number };
  /** bolsão raso de ouro (primeiras pás) */
  placer: { x: number; z: number; r: number };
  /** bancada do carrinho de mão (constrói ali) */
  bench: P3;
  /** vendedor no píer (onde vende) */
  buyer: { x: number; z: number };
}

const yawOf = (dx: number, dz: number) => Math.atan2(dx, dz);

/** escolhe a margem do lago mais perto do acampamento que tenha chão firme e sem árvores */
export function siteLayout(w: World): SiteLayout {
  const m = w.map;
  const L = m.lake;
  const T = w.T;
  const a0 = Math.atan2(m.camp.x - L.x, m.camp.z - L.z);
  let best: SiteLayout | null = null;
  let bestScore = 1e9;
  for (let k = 0; k < 25; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.13;
    const fx = Math.sin(a);
    const fz = Math.cos(a);
    // margem: primeiro ponto seco saindo do lago
    let rs = L.r + 6;
    for (let r = L.r - 6; r < L.r + 10; r += 0.25) {
      const x = L.x + fx * r;
      const z = L.z + fz * r;
      if (w.waterY(x, z) < T.heightAt(x, z) + 0.05) {
        rs = r;
        break;
      }
    }
    const sx = fz;
    const sz = -fx;
    const sh = { x: L.x + fx * rs, z: L.z + fz * rs };
    const at = (f: number, s: number) => ({ x: sh.x + fx * f + sx * s, z: sh.z + fz * f + sz * s });
    // pontos importantes livres de árvore e dentro do mapa; chão razoável
    const pts = [at(7, 3.5), at(5, 0.5), at(1, -9), at(5, -7.5), at(8, -1.5), at(3, -4)];
    let bad = 0;
    for (const p of pts) {
      if (p.x < 14 || p.z < 14 || p.x > 178 || p.z > 178) bad += 10;
      w.near(p.x, p.z, (c) => {
        if (Math.hypot(c.x - p.x, c.z - p.z) < c.r + 2.2) bad++;
      });
    }
    const t0 = at(7, 3.5);
    const hs = [at(5, 0), at(7, 3.5), at(8, -1.5), at(5, -7.5)].map((p) => T.heightAt(p.x, p.z));
    const slope = Math.max(...hs) - Math.min(...hs);
    const score = bad * 10 + slope * 3 + Math.abs(k) * 0.3 + Math.max(0, T.heightAt(t0.x, t0.z) - L.level - 3) * 2;
    if (score < bestScore) {
      bestScore = score;
      const face = (p: { x: number; z: number }, tx: number, tz: number): P3 => ({ x: p.x, z: p.z, yaw: yawOf(tx - p.x, tz - p.z) });
      const tent = at(7.5, 4);
      const fire = at(4.6, 0.8);
      const sl = at(0.9, -4);
      // cais: começa onde a margem fica a ~40 cm da água e vai até ter fundo para o barco
      // (aponta para o meio do lago; das direções perto do acampamento fica a que chega antes no fundo)
      let pier = sh;
      let pd = [fx, fz];
      let plen = 9;
      let pbest = 1e9;
      for (let q = 0; q < 9; q++) {
        const a2 = a - (8.5 + q * 0.7) / rs;
        const dx = Math.sin(a2);
        const dz = Math.cos(a2);
        const hh = (r: number) => T.heightAt(L.x + dx * r, L.z + dz * r) - L.level;
        let r0 = L.r + 9;
        while (r0 > 3 && hh(r0) > 0.45) r0 -= 0.25;
        let r1 = r0 - 4;
        while (r1 > 1 && hh(r1) > -0.7) r1 -= 0.25;
        const sc = r0 - r1 + (hh(r1) > -0.7 ? 20 : 0) + q * 0.25;
        if (sc < pbest) {
          pbest = sc;
          pier = { x: L.x + dx * r0, z: L.z + dz * r0 };
          pd = [dx, dz];
          plen = r0 - r1 + 3.2;
        }
      }
      const pierY = Math.max(L.level + 0.4, T.heightAt(pier.x, pier.z) + 0.03);
      const spawn = at(6, -1.5);
      best = {
        shore: sh,
        f: [fx, fz],
        s: [sx, sz],
        tent: face(tent, sh.x, sh.z),
        fire: { ...fire, yaw: 0 },
        // cabeça da calha (lado +yaw) virada para a água
        sluice: { ...sl, yaw: yawOf(-fx, -fz) },
        // píer entra na água (−z local = para a água)
        pier: { ...pier, yaw: yawOf(pd[0], pd[1]), y: pierY, len: Math.max(8.2, Math.min(13, plen)), down: pierY - (L.level - 1.7) },
        spawn: face(spawn, sh.x + fx * 5 - sx * 7.5, sh.z + fz * 5 - sz * 7.5),
        pan: at(-0.4, -1.2),
        placer: { ...at(5, -7.5), r: 4.5 },
        bench: face(at(9.5, 0), sh.x, sh.z),
        buyer: { x: pier.x + pd[0] * 0.35 + pd[1] * 0.86, z: pier.z + pd[1] * 0.35 - pd[0] * 0.86 },
      };
      if (bad === 0 && slope < 1.4) break;
    }
  }
  return best!;
}

/** soma o "cascalho bom" (raso e rico) em volta do bolsão — chamado em toda carga do save */
export function addPlacer(w: World, p: { x: number; z: number; r: number }, g = 90): void {
  const T = w.T;
  const R = p.r * 2;
  const i0 = Math.max(0, Math.floor((p.x - R) / CELL));
  const i1 = Math.min(N, Math.ceil((p.x + R) / CELL));
  const j0 = Math.max(0, Math.floor((p.z - R) / CELL));
  const j1 = Math.min(N, Math.ceil((p.z + R) / CELL));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(i * CELL - p.x, j * CELL - p.z) / p.r;
      const k = j * V + i;
      const v = g * Math.exp(-d * d * 1.4) * (0.85 + 0.3 * Math.sin(i * 1.7 + j * 2.3) * Math.sin(i * 0.6 - j * 1.1));
      if (v > T.oreR[k]) {
        T.oreR[k] = v;
        T.oreD[k] = 0.35;
      }
    }
}

/** modelos do primeiro acampamento (na cena) */
export class Site {
  readonly lay: SiteLayout;
  readonly group = new THREE.Group();
  readonly tent: THREE.Group;
  readonly pit: THREE.Group;
  readonly pier: THREE.Group;
  readonly boat: THREE.Group;
  private fire: Fire | null = null;
  private fireQ: unknown = null;
  readonly buyer: PaperChar;
  private tags: THREE.Sprite[] = [];
  private t = 0;
  /** círculos de colisão */
  readonly circles: { x: number; z: number; r: number }[] = [];

  constructor(
    private w: World,
    _tier: number,
    collide = true,
  ) {
    const lay = siteLayout(w);
    this.lay = lay;
    const T = w.T;
    const put = (o: THREE.Object3D, p: P3, dy = 0) => {
      o.position.set(p.x, T.heightAt(p.x, p.z) + dy, p.z);
      o.rotation.y = p.yaw;
      this.group.add(o);
    };
    // BASE DAS CONSTRUÇÕES: barraca, fogueira e bancada do carrinho assentam em chão nivelado
    // (a margem é inclinada: antes a barraca ficava torta/enterrada de um lado e voando do outro)
    const minY = w.map.lake.level + 0.35;
    levelPad(T, lay.tent.x, lay.tent.z, lay.tent.yaw, 1.7, 2.2, { skirt: 2.2, minY, floor: false });
    levelPad(T, lay.fire.x, lay.fire.z, 0, 0.9, 0.9, { skirt: 1.6, minY, floor: false });
    levelPad(T, lay.bench.x, lay.bench.z, lay.bench.yaw, 0.9, 1.3, { skirt: 1.6, minY, floor: false });
    this.tent = buildTent();
    put(this.tent, lay.tent, -0.01);
    this.pit = buildFirepit();
    put(this.pit, lay.fire, -0.02);
    // (a "calha velha quebrada" saiu: parecia uma máquina flutuando e torta. Antes de consertar/comprar
    //  a calha é só uma SILHUETA "a liberar", assentada no lugar — start/camp.ts)
    const L = lay.pier;
    this.pier = buildPier(L.len, L.down);
    this.pier.position.set(L.x, L.y, L.z);
    this.pier.rotation.y = L.yaw;
    this.group.add(this.pier);
    // barco do comprador encostado na passarela, de proa para a terra, boiando na linha d'água
    this.boat = buildBuyerBoat();
    const at = new THREE.Vector3(PIER.walkX + PIER.walkW / 2 + 1.22, 0, -L.len + 2.9);
    this.pier.updateMatrixWorld(true);
    this.pier.localToWorld(at);
    this.boat.position.set(at.x, w.map.lake.level, at.z);
    this.boat.rotation.y = L.yaw;
    this.group.add(this.boat);
    // comprador de ouro atrás da mesa, na sombra do toldo
    this.buyer = new PaperChar(npcSpec('#3a6a8a', '#e8c27a', { head: 'h_cap' }), { radius: 0.48, cell: 128, shadow: true });
    const bp = new THREE.Vector3(0.86, 0, -1.72);
    this.pier.localToWorld(bp);
    this.buyer.root.position.copy(bp);
    this.group.add(this.buyer.root);
    // plaquinhas: comprador (moeda), barraca (cama), bolsão (pá)
    const tag = (svg: string, x: number, z: number, y: number, ring?: string) => {
      const sp = iconSprite(svg, ring);
      sp.position.set(x, T.heightAt(x, z) + y, z);
      this.group.add(sp);
      this.tags.push(sp);
      return sp;
    };
    tag(SI.sell, bp.x, bp.z, L.y - T.heightAt(bp.x, bp.z) + 2.75);
    tag(SI.tent, lay.tent.x, lay.tent.z, 2.9, '#9fd0ff');
    w.scene.add(this.group);
    if (collide) {
      const c = (x: number, z: number, r: number) => {
        const cc = { x, z, r };
        w.addCircle(cc);
        this.circles.push(cc);
      };
      c(lay.tent.x, lay.tent.z, 1.5);
      c(lay.fire.x, lay.fire.z, 0.7);
      // cais: tampo é chão (anda-se por cima e sobe-se nele saindo da água), mesa é parede, barco é sólido
      const { wide, deep, walkX, walkW } = PIER;
      w.floors.add('pier', this.pier, {
        floors: [
          [-wide / 2, -deep, wide / 2, 0.06, 0, 0, 0.45],
          [walkX - walkW / 2, -L.len, walkX + walkW / 2, -deep + 0.1, 0, 0],
        ],
        walls: [[0.21, -1.28, 1.51, -0.62]],
      });
      const s = Math.sin(L.yaw);
      const k = Math.cos(L.yaw);
      for (const o of [-1.8, -0.6, 0.6, 1.7]) c(at.x + s * o, at.z + k * o, o > 1 ? 0.6 : 0.9);
    }
  }
  /** testes/abertura: esconde as plaquinhas */
  showTags(on: boolean): void {
    for (const t of this.tags) t.visible = on;
  }
  update(dt: number, cam: THREE.Camera, night: number): void {
    this.t += dt;
    // placa só orienta de longe: perto ela ficaria enorme e cortada na borda da tela
    for (const s of this.tags) s.material.opacity = Math.max(0, Math.min(1, (s.position.distanceTo(cam.position) - 8) / 4));
    const w = this.w;
    const env = w.atmos?.env;
    // o fogo é do gfx: nasce (e renasce) com o ambiente do nível de qualidade
    if (env && this.fireQ !== env.quality) {
      this.fire?.dispose();
      this.fireQ = env.quality;
      this.fire = new Fire(env.quality, { scale: 0.8, size: 0.5, particles: env.particles, post: env.post, seed: 5 });
      this.fire.object.position.copy(this.pit.position).y += 0.1;
      this.group.add(this.fire.object);
    }
    if (this.fire) {
      this.fire.size = 0.42 + night * 0.25;
      this.fire.dim = 0.25 + night * 0.75;
      this.fire.rain = w.rainK;
      this.fire.wind.set(0.5, 0.25);
      this.fire.update(dt, cam);
    }
    // barco sobe e desce com a água de verdade (enchente, seca) e balança de leve
    const B = this.boat.position;
    const wy = w.waterY(B.x, B.z);
    if (wy > -1e8) B.y += (wy + Math.sin(this.t * 1.1) * 0.018 - B.y) * Math.min(1, dt * 3);
    this.boat.rotation.z = Math.sin(this.t * 0.9) * 0.016;
    this.boat.rotation.x = Math.sin(this.t * 0.7 + 1) * 0.008;
    const p = this.buyer.root.position;
    this.buyer.update(dt, cam, { yaw: Math.atan2(cam.position.x - p.x, cam.position.z - p.z), speed: 0, act: -1, happy: Math.sin(this.t * 0.7) > 0.6 });
  }
  dispose(): void {
    this.fire?.dispose();
    this.buyer.dispose();
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      if ((o as THREE.Sprite).isSprite) ((o as THREE.Sprite).material.map as THREE.Texture | null)?.dispose();
    });
    for (const c of this.circles) (c as { off?: boolean }).off = true;
  }
}
