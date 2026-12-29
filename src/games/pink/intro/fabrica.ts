/* ============================================================
 *  BLOOP PINK — abertura da FÁBRICA (≈24 s, pulável; toca em todo save novo).
 *   Filmada dentro da fábrica do jogo (a mesma classe, sem cenário copiado): estantes cheias e gente
 *   separando → a caixa na mesa recebe os produtos, fecha as abas e ganha a fita → esteira até a doca →
 *   o caminhão sai carregado → o galpão pequeno do jogador, igual ao que ele vai pisar em seguida.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { sfx } from '../../../audio';
import { detectInitialTier } from '../../../core/quality';
import { Cine, clamp, ease, easeIn, seg, Track3 } from '../../../3d/cine';
import { mySpec, npcSpec, PaperChar } from '../../../3d/paper';
import type { AbreCaixa } from '../abrir';
import { FACTORY_UPS, SHAPE_DIM } from '../data';
import { Factory } from '../factory';
import { ic } from '../icons';
import type { Walker } from '../npc';
import { productMesh } from '../products';
import { newFactory, type FactorySave } from '../save';

const MESA = 5;
const BELT = 11.2;
const DOCA = 15.8;
const CASA = 20;
const FIM = 25.4;
const CORTES = [MESA, BELT, DOCA, CASA];

export async function playFactoryIntro(root: HTMLElement): Promise<void> {
  const c = new Cine({
    id: 'fabricapink',
    root,
    duration: FIM,
    music: 'pinkIntro2',
    vignette: 'rgba(30,24,50,.3)',
    iconBg: 'rgba(138,92,255,.9)',
    subs: [
      { t: 0.6, end: MESA - 0.4, icons: [ic('store', 28), ic('heart', 28)], text: () => t('pink.if.s1', 'As lojas não param de pedir produtos!') },
      { t: MESA + 0.4, end: BELT + 2.6, icons: [ic('box', 28)], text: () => t('pink.if.s2', 'Separa, embala, passa a fita e... esteira!') },
      { t: DOCA + 0.3, end: CASA - 0.4, icons: [ic('truck', 28)], text: () => t('pink.if.s3', 'O caminhão leva tudo bem na hora.') },
      { t: CASA + 0.4, end: FIM - 0.7, icons: [ic('factory', 28)], text: () => t('pink.if.s4', 'Seu galpão é pequeno... por enquanto!') },
    ],
    title: { at: CASA + 1.1, text: () => t('pink.mode.factory', 'Fábrica').toUpperCase(), tagline: () => t('pink.if.tag', 'Embale os pedidos e encha o caminhão!'), colors: ['#fffaff', '#e3d6ff', '#8a5cff', '#2a1450'], top: '24%' },
  });
  const tier = detectInitialTier();
  const monta = (over: Partial<FactorySave>): Factory => new Factory({ root: c.layer, tier, save: { ...newFactory(), ...over }, onPause() {}, onSave() {}, onCoins() {}, film: true });
  let f = monta({ fsz: 2, fbuy: 2, lvl: 14, truck: 1, ups: FACTORY_UPS.map((u) => u.id).filter((u) => u !== 'picker') });
  let p = f.palco();
  let hero = new PaperChar(mySpec(), { radius: 0.4, cell: 128, shadow: true });
  f.e.scene.add(hero.root);

  // gente separando: da estante para a mesa, sem parar
  const gente: { w: Walker; t: number; ida: boolean }[] = [];
  const cores: [string, string][] = [['#ffb24a', '#e07a1a'], ['#7ad0ff', '#2f8ad0'], ['#8ee08a', '#3a9a4a']];
  for (const [i, [a, b]] of cores.entries()) {
    const w = p.worker(npcSpec(a, b), [-4.5, -1.2, -7.6][i], [-6.4, -5.6, -9][i]);
    gente.push({ w, t: i * 0.4, ida: i > 0 });
  }
  let nx = 0;
  const trabalha = (dt: number) => {
    for (const q of gente) {
      if (!q.w.arrived) continue;
      q.t -= dt;
      q.w.happy = true;
      if (q.t > 0) continue;
      q.t = 0.9;
      q.ida = !q.ida;
      const k = p.racks[(nx += 5) % p.racks.length];
      const yaw = (k.r * Math.PI) / 2;
      if (q.ida) p.go(q.w, k.x + Math.sin(yaw) * 0.85, k.z + Math.cos(yaw) * 0.85);
      else p.go(q.w, p.table.x - 1.5 - (nx % 3) * 0.5, p.table.z + 1.2);
    }
  };
  p.load(9);
  for (const k of [2.6, 4]) p.belt(k);

  // a caixa da mesa e o que cai dentro dela
  const box = f.e.boxMesh(null, true, 0);
  const BX = new THREE.Vector3(p.table.x + 0.15, 0.93 + 0.17, p.table.z);
  box.position.copy(BX);
  f.e.scene.add(box);
  const cai = [0, 3, 6, 9, 12].map((i, k) => {
    const pr = p.racks[i % p.racks.length].p;
    const m = productMesh(f.e.kit, pr);
    const s = Math.min(1, 0.3 / SHAPE_DIM[pr.shape][1]);
    m.scale.setScalar(s);
    const x = -0.15 + (k % 3) * 0.15;
    const z = -0.08 + Math.floor(k / 3) * 0.16;
    m.position.set(x, 1.5, z);
    m.visible = false;
    box.add(m);
    return { m, x, z, at: MESA + 0.7 + k * 0.42, som: false };
  });
  let lacre: AbreCaixa | null = null;
  let naEsteira = false;
  let saiu = false;

  const v = new THREE.Vector3();
  const l = new THREE.Vector3();
  const cam1 = new Track3([[0, -7.6, 1.25, -5.6], [2.4, -4.2, 1.4, -5.1], [MESA, -0.6, 1.75, -2.2]]);
  const olha1 = new Track3([[0, -5.2, 1.05, -7.6], [2.4, -1.8, 1.05, -7.2], [MESA, 2.4, 1.05, -4.2]]);
  const corta = (fov: number) => {
    // corte seco: a câmera de trabalho do motor desliza sozinha, então ela nasce de novo
    f.e.cutView({ p: v.clone(), look: l.clone(), fov });
  };
  let fase = -1;
  const heroi = (dt: number, x: number, y: number, z: number, yaw: number, speed: number, act = -1) => {
    hero.root.position.set(x, y, z);
    hero.update(dt, f.e.camera, { yaw, speed, act, happy: true });
  };
  const alto = (tt: number, n = 6, h = 0.12) => Math.abs(Math.sin(tt * n)) * h;
  c.onFrame = (tt, dt) => {
    if (CORTES.some((x) => tt >= x - 0.25 && tt < x)) c.fade(true);
    const ph = tt < MESA ? 0 : tt < BELT ? 1 : tt < DOCA ? 2 : tt < CASA ? 3 : 4;
    const novo = ph !== fase;
    if (novo) {
      fase = ph;
      c.fade(false);
      if (ph === 4) {
        // o galpão de verdade do jogador
        hero.dispose();
        f.dispose();
        f = monta({});
        p = f.palco();
        hero = new PaperChar(mySpec(), { radius: 0.4, cell: 128, shadow: true });
        f.e.scene.add(hero.root);
      }
    }
    const retrato = c.el.clientHeight > c.el.clientWidth;
    let fov = retrato ? 72 : 50;
    if (ph < 4) trabalha(dt);
    if (ph === 0) {
      cam1.at(tt, v);
      olha1.at(tt, l);
      heroi(dt, BX.x - 0.8, 0, p.table.z - 0.95, 0.2, 0);
    } else if (ph === 1) {
      const k = ease(seg(tt, MESA, BELT));
      fov = retrato ? 62 : 44;
      v.set(BX.x + 0.55 - k * 0.5, 2.3 - k * 0.3, -2.3 - k * 0.1);
      l.set(BX.x - 0.22, 1.14, BX.z);
      for (const q of cai) {
        const u = clamp((tt - q.at) / 0.42);
        q.m.visible = u > 0;
        q.m.position.set(q.x, 1.05 - easeIn(u) * 1.21, q.z);
        q.m.rotation.y = (1 - u) * 2;
        if (u >= 1 && !q.som) {
          q.som = true;
          sfx.play('place');
        }
      }
      if (!lacre && tt > MESA + 3.4) lacre = f.e.animBox(box, 'close');
      const festa = tt > MESA + 4.9;
      // (em cima de um caixote atrás da mesa: o rosto aparece por cima do tampo)
      heroi(dt, BX.x - 0.8, 0.52 + (festa ? alto(tt, 7, 0.16) : 0), p.table.z - 0.95, festa ? 0.15 : 0.5 + Math.sin(tt * 1.7) * 0.2, 0, festa ? -1 : (tt * 1.2) % 1);
    } else if (ph === 2) {
      if (!naEsteira) {
        naEsteira = true;
        box.removeFromParent();
        p.belt(0);
      }
      const x = p.beltX + (tt - BELT) * 0.9;
      v.set(x - 0.2 + (tt - BELT) * 0.12, 1.55, -1.95);
      l.set(x + 0.75, 0.95, -4.1);
      // de carona na esteira, na frente da caixa
      heroi(dt, x + 0.85, 0.89, -4, 0.45 + Math.sin(tt * 2) * 0.2, 0);
    } else if (ph === 3) {
      if (!saiu && tt > DOCA + 1) {
        saiu = true;
        p.depart();
      }
      const k = ease(seg(tt, DOCA, CASA));
      v.set(6.6 - k * 0.5, 1.75 + k * 0.1, -2.5);
      l.set(12.5, 1.35, -4.1);
      heroi(dt, 9, alto(tt, 6, 0.2), -5.9, -Math.PI / 2 + 0.75, 0, (tt * 1.4) % 1);
    } else {
      const k = ease(seg(tt, CASA, FIM));
      v.set(8.7 - k * 1.6, 2.5 - k * 0.6, -0.7 - k * 0.7);
      l.set(1.6, 1.25, -6.4);
      heroi(dt, 4.4, alto(tt, 5, 0.12) * (1 - seg(tt, CASA + 2, CASA + 2.6)), -4.9 + 0.9, 0.95, 0);
      if (tt > FIM - 0.8) c.fade(true);
    }
    if (novo) corta(fov);
    else {
      f.e.view!.p.copy(v);
      f.e.view!.look.copy(l);
      f.e.view!.fov = fov;
    }
  };
  c.onDispose = () => {
    hero.dispose();
    f.dispose();
  };
  await c.play();
}
