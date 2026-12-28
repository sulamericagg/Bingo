/* ============================================================
 *  BLOOP PINK — aberturas do MERCADINHO e da FÁBRICA (≈22 s, puláveis; tocam em todo save novo).
 *   Mercadinho: o Bloop vende fruta num carrinho de rua → sonha com o mercado cheio (câmera
 *     passeia pela banca, geladeira, açougue e padaria) → acorda na frente da garagem dele.
 *   Fábrica: chovem pedidos das lojas → caixas correm na esteira com o Bloop surfando em cima →
 *     o caminhão sai carregado → o galpão dele, vazinho, esperando.
 *  Mesmos prédios, móveis e produtos do jogo (o catálogo certo já vem escolhido por quem chama).
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { detectInitialTier } from '../../../core/quality';
import { Cine, clamp, ease, easeOut, lerp, registerTheme, seg, Track3 } from '../../../3d/cine';
import { mySpec, npcSpec, PaperChar } from '../../../3d/paper';
import { MODES } from '../../../audio/music/player';
import { brandCanvas } from '../brand';
import { CATS, PRODUCTS, type CatId, type Product } from '../catalog';
import type { FurnKind } from '../data';
import { buildFurniture, type FurnModel } from '../furniture';
import { ic } from '../icons';
import { Kit } from '../mats';
import { ProductField, productMesh, type PlacedItem } from '../products';
import { Builder, rbox } from '../shapes';
import { slotItems } from '../stack';
import { RENOV0, Store3D } from '../store3d';
import { setTexQuality } from '../tex';

registerTheme({
  id: 'pinkIntroG',
  name: 'Mercadinho — Abertura (feira)',
  bpm: 116,
  root: 67,
  mode: MODES.major,
  prog: [0, 3, 0, 4],
  seed: 4242,
  db: 0.8,
  parts: [
    { role: 'bass', inst: 'pluckBass', vol: 0.8, pat: 'x.....x.x.......', st: { calm: 1, victory: 1 } },
    { role: 'arp', inst: 'musicbox', vol: 0.6, pat: 'x..x..x.x..x..x.', order: [0, 2, 1, 2], st: { calm: 1, victory: 1 } },
    { role: 'lead', inst: 'vibes', vol: 0.75, oct: 1, dens: 0.5, st: { calm: 1, victory: 1 } },
    { role: 'perc', inst: 'shaker', vol: 0.5, pat: 'x.x.x.x.x.x.x.x.', st: { calm: 1, victory: 1 } },
    { role: 'perc', inst: 'snap', vol: 0.5, pat: '....x.......x...', st: { calm: 1, victory: 1 } },
    { role: 'pad', inst: 'padWarm', vol: 0.5, len: 16, st: { calm: 0.8, victory: 1 } },
  ],
});

/** cena-base: câmera, luz, kit e limpeza (igual nas duas) */
function setup(c: Cine, fov = 48) {
  const tier = detectInitialTier();
  setTexQuality(Math.min(tier, 2));
  const st = c.stage3d(tier, { fov, far: 160 });
  const { r, scene, cam } = st;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.95;
  r.outputColorSpace = THREE.SRGBColorSpace;
  const kit = new Kit(tier);
  kit.makeEnv(r);
  const hemi = new THREE.HemisphereLight('#fff8ee', '#8a8a78', 0.65);
  const sun = new THREE.DirectionalLight('#fff0dc', 1.8);
  sun.position.set(-8, 14, 12);
  scene.add(hemi, sun, new THREE.AmbientLight('#ffffff', 0.08));
  return { st, scene, cam, kit, hemi, sun };
}

/** monta um móvel cheio de produtos das categorias dadas */
function stocked(kit: Kit, par: THREE.Object3D, items: PlacedItem[], k: FurnKind, x: number, z: number, r: number, cats: CatId[], cnt: { n: number }): FurnModel {
  const m = buildFurniture(kit, k);
  m.group.position.set(x, 0, z);
  m.group.rotation.y = (r * Math.PI) / 2;
  par.add(m.group);
  m.group.updateMatrix();
  const ps = PRODUCTS.filter((p) => cats.includes(p.cat));
  if (ps.length) for (const sp of m.slots) items.push(...slotItems(k, sp, ps[cnt.n++ % ps.length], 99, m.group.matrix));
  return m;
}

/* ============================================================ MERCADINHO ============================================================ */
const G_DREAM = 7.6;
const G_BACK = 15.6;
const G_END = 22.5;
export async function playMarketIntro(root: HTMLElement): Promise<void> {
  const c = new Cine({
    id: 'mercadinho',
    root,
    duration: G_END,
    music: 'pinkIntroG',
    vignette: 'rgba(20,60,20,.32)',
    grade: 'saturate(1.1)',
    iconBg: 'rgba(63,163,74,.9)',
    subs: [
      { t: 0.7, end: 4.6, icons: [ic('apple', 28), ic('carrot', 28)], text: () => t('pink.ig.s1', 'Frutinha fresquinha! O Bloop vende na rua...') },
      { t: 4.8, end: G_DREAM - 0.3, icons: [ic('think', 28)], text: () => t('pink.ig.s2', 'E se eu tivesse um mercadinho só meu?') },
      { t: G_DREAM + 0.4, end: G_BACK - 0.6, icons: [ic('milk', 28), ic('bread', 28), ic('fridge', 28)], text: () => t('pink.ig.s3', 'Com frutas, geladeira gelada, pão quentinho...') },
      { t: G_BACK + 0.4, end: G_END - 0.6, icons: [ic('paint', 28), ic('box', 28)], text: () => t('pink.ig.s4', 'Começa aqui: esta garagem é sua. Mãos à obra!') },
    ],
    title: { at: G_BACK + 1.6, text: () => t('pink.mode.grocery', 'Mercadinho').toUpperCase(), tagline: () => t('pink.taglineG', 'Frutas, pães e geladeiras: monte o seu mercado!'), colors: ['#fbfff0', '#ffe27a', '#4fae3a', '#1f5a24'], top: '30%' },
  });
  const { st, scene, cam, kit, sun } = setup(c);
  scene.background = new THREE.Color('#bfe9ff');
  scene.fog = new THREE.Fog('#dff2ff', 40, 140);
  const store = new Store3D(kit);
  store.apply({ ...RENOV0 });
  scene.add(store.root);

  // carrinho de fruta da rua: tabuleiro, rodas e toldo listrado
  const cart = new THREE.Group();
  const b = new Builder();
  const wood = kit.surf('icartW', 'wood', { color: '#d8a868', rough: 1 });
  b.add(rbox(1.3, 0.08, 0.75, 0.02, 2), wood, 0, 0.62, 0);
  for (const sz of [-1, 1]) b.add(rbox(1.3, 0.16, 0.04, 0.01, 1), wood, 0, 0.72, sz * 0.36);
  for (const sx of [-1, 1]) b.add(rbox(0.04, 0.16, 0.75, 0.01, 1), wood, sx * 0.64, 0.72, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(rbox(0.04, 1.2, 0.04, 0.01, 1), kit.plain('icartP', '#ffffff', 0.4), sx * 0.6, 1.2, sz * 0.32);
  for (let i = 0; i < 8; i++) b.add(rbox(0.19, 0.03, 0.95, 0.012, 1), kit.plain(i % 2 ? 'icartA' : 'icartB', i % 2 ? '#ffffff' : '#3fa34a', 0.7), -0.665 + i * 0.19, 1.84, 0, 0.12);
  for (const sx of [-1, 1]) b.add(rbox(0.05, 0.05, 0.5, 0.02, 1), wood, sx * 0.45, 0.7, -0.6);
  cart.add(b.build());
  const wheels: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const w = new Builder();
    w.add(new THREE.TorusGeometry(0.26, 0.035, 8, 24), kit.plain('icartT', '#3a3238', 0.7), 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) w.add(rbox(0.03, 0.5, 0.03, 0.01, 1), wood, 0, 0, 0, (i * Math.PI) / 4);
    const g = w.build();
    g.position.set(sx * 0.7, 0.29, 0.05);
    wheels.push(g);
    cart.add(g);
  }
  const fruits = PRODUCTS.filter((p) => p.cat === 'fruit');
  const cartF = new ProductField(kit, false);
  const cItems: PlacedItem[] = [];
  for (let i = 0; i < 26; i++) {
    const p = fruits[Math.floor(i / 5) % fruits.length];
    cItems.push({ p, m: new THREE.Matrix4().makeRotationY(i * 1.7).setPosition(-0.52 + (Math.floor(i / 5) % 6) * 0.21 + ((i * 7) % 3) * 0.02, 0.66 + (i % 5 > 2 ? 0.06 : 0), -0.24 + (i % 3) * 0.22) });
  }
  cartF.rebuild(cItems);
  cart.add(cartF.group);
  scene.add(cart);

  // o sonho: loja pronta e cheia (outra cópia do prédio, longe da câmera de rua)
  const dream = new THREE.Group();
  dream.position.set(120, 0, 0);
  dream.visible = false;
  scene.add(dream);
  const store2 = new Store3D(kit);
  store2.apply({ walls: true, paint: 'cream', window: true, door: true, floor: 'tile', sign: 'box', light: 2, sz: 4, op: 4, hits: 0, own: false });
  dream.add(store2.root);
  const items: PlacedItem[] = [];
  const cnt = { n: 0 };
  const models = [
    stocked(kit, dream, items, 'crate', -2.2, -3.2, 0, ['fruit'], cnt),
    stocked(kit, dream, items, 'crate', -0.5, -3.2, 0, ['veg'], cnt),
    stocked(kit, dream, items, 'crate', 1.2, -3.2, 0, ['fruit', 'veg'], cnt),
    stocked(kit, dream, items, 'fridge', -4.6, -4.2, 1, ['dairy', 'drinks'], cnt),
    stocked(kit, dream, items, 'fridge', -4.6, -5.6, 1, ['dairy', 'drinks'], cnt),
    stocked(kit, dream, items, 'fridge', -4.6, -7.0, 1, ['dairy', 'drinks'], cnt),
    stocked(kit, dream, items, 'gondola', -1.2, -6.4, 1, ['pantry', 'clean'], cnt),
    stocked(kit, dream, items, 'gondola', 1.6, -6.4, 1, ['pantry', 'bakery'], cnt),
    stocked(kit, dream, items, 'butcher', -1.2, -10.4, 0, ['meat'], cnt),
    stocked(kit, dream, items, 'butcher', 1.2, -10.4, 0, ['meat'], cnt),
    stocked(kit, dream, items, 'bakery', 4.55, -4.3, 3, ['bakery'], cnt),
    stocked(kit, dream, items, 'shelf', 4.72, -5.8, 3, ['pantry', 'drinks'], cnt),
  ];
  const field = new ProductField(kit, false);
  field.rebuild(items);
  dream.add(field.group);

  const bloop = new PaperChar(mySpec(), { radius: 0.42, cell: 128, shadow: true });
  scene.add(bloop.root);
  const extras: PaperChar[] = [];
  for (const [col, x, z] of [['#8fdcff', 2.9, -4.6], ['#c3a6ff', 0.2, -8.6], ['#ffd34a', -2.9, -5.4]] as [string, number, number][]) {
    const ch = new PaperChar(npcSpec(col, '#ffffff', { head: 'h_bow' as never }), { radius: 0.38, cell: 96, shadow: true });
    ch.root.position.set(x, 0, z);
    dream.add(ch.root);
    extras.push(ch);
  }
  const cam1 = new Track3([[0, -5.6, 1.1, 6.6], [4.2, -1.4, 1.3, 6.2], [G_DREAM, 1.2, 1.45, 5.2]]);
  const look1 = new Track3([[0, -4.4, 0.8, 2.6], [4.2, -0.6, 0.9, 2.4], [G_DREAM, -0.2, 1.1, 1.8]]);
  const cam2 = new Track3([[G_DREAM, -0.6, 1.5, 0.6], [G_DREAM + 2, -2.4, 1.55, -1.5], [G_DREAM + 4, -2.7, 1.5, -4.2], [G_DREAM + 6, 0.2, 1.5, -7.4], [G_BACK, 2.9, 1.5, -5.6]]);
  const look2 = new Track3([[G_DREAM, -0.6, 0.9, -3.4], [G_DREAM + 2, -1.6, 0.75, -3.6], [G_DREAM + 4, -4.6, 1.0, -5.4], [G_DREAM + 6, 0, 0.9, -10.6], [G_BACK, 4.7, 0.95, -5.0]]);
  const cam3 = new Track3([[G_BACK, 1.8, 1.2, 9.4], [G_END, 0.2, 1.6, 4.8]]);
  const v = new THREE.Vector3();
  const l = new THREE.Vector3();
  let phase = 0;
  c.onFrame = (tt, dt) => {
    if ((tt >= G_DREAM - 0.35 && tt < G_DREAM) || (tt >= G_BACK - 0.35 && tt < G_BACK)) c.fade(true);
    if (tt >= G_DREAM && phase === 0) {
      phase = 1;
      store.root.visible = false;
      cart.visible = false;
      bloop.setVisible(false);
      dream.visible = true;
      c.fade(false);
      c.flash(0.6, '#fffbe0');
    }
    if (tt >= G_BACK && phase === 1) {
      phase = 2;
      dream.visible = false;
      store.root.visible = true;
      cart.visible = true;
      bloop.setVisible(true);
      sun.color.set('#ffdcb8');
      c.fade(false);
    }
    if (tt < G_DREAM) {
      const k = ease(seg(tt, 0, 4));
      const x = lerp(-6.4, -0.6, k);
      cart.position.set(x + 0.3, 0, 2.6);
      cart.rotation.y = Math.PI / 2;
      for (const w of wheels) w.rotation.x = x / 0.29;
      const hop = tt < 4 ? Math.abs(Math.sin(tt * 6)) * 0.1 : tt > 4.8 ? Math.abs(Math.sin((tt - 4.8) * 6)) * 0.2 * (1 - seg(tt, 6.6, 7)) : 0;
      bloop.root.position.set(x - 0.95, hop, 2.6);
      bloop.update(dt, cam, { yaw: tt < 4.4 ? Math.PI / 2 : lerp(Math.PI / 2, Math.PI, ease(seg(tt, 4.4, 5))), speed: tt < 4 ? 1.8 : 0, act: -1, happy: tt > 4.8 });
      cam1.at(tt, v);
      look1.at(tt, l);
      store.update(dt, tt, false, 0);
    } else if (tt < G_BACK) {
      cam2.at(tt, v);
      look2.at(tt, l);
      v.x += 120;
      l.x += 120;
      for (const [i, ch] of extras.entries()) ch.update(dt, cam, { yaw: Math.PI + Math.sin(tt * 0.8 + i) * 0.7, speed: 0, act: Math.sin(tt * 1.4 + i * 2) > 0.6 ? 0.5 : -1, happy: true });
      store2.update(dt, tt, false, 0);
    } else {
      bloop.root.position.set(0.3, Math.abs(Math.sin(tt * 5)) * 0.12 * (1 - seg(tt, G_BACK + 2, G_BACK + 2.6)), 2.6);
      cart.position.set(-2.4, 0, 2.2);
      cart.rotation.y = 0.35;
      bloop.update(dt, cam, { yaw: Math.PI, speed: 0, act: -1, happy: true });
      cam3.at(tt, v);
      l.set(0, 2.1, -1);
      store.update(dt, tt, false, 0);
      if (tt > G_END - 0.9) c.fade(true);
    }
    cam.position.copy(v);
    cam.lookAt(l);
    cam.updateMatrixWorld();
    // a porta da geladeira abre quando a câmera chega perto
    if (phase === 1) models[4].open?.(ease(seg(tt, G_DREAM + 2.6, G_DREAM + 3.4)) * (1 - ease(seg(tt, G_DREAM + 5, G_DREAM + 5.8))));
    if (phase === 1) field.update(cam);
    else cartF.update(cam);
    st.render();
  };
  c.onDispose = () => {
    bloop.dispose();
    for (const ch of extras) ch.dispose();
    field.dispose();
    cartF.dispose();
    store.dispose();
    store2.dispose();
    kit.dispose();
  };
  try {
    dream.visible = true;
    st.r.compile(scene, cam);
  } catch {
    /* */
  }
  dream.visible = false;
  await c.play();
}

/* ============================================================ FÁBRICA ============================================================ */
const F_BELT = 5.2;
const F_TRUCK = 11.4;
const F_HOME = 16;
const F_END = 22;
/** caminhão de entrega (o mesmo desenho da doca, visto por fora) */
export function deliveryTruck(kit: Kit): { g: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  const b = new Builder();
  const pink = kit.plain('dtPink', '#ff5fa2', 0.28, 0.1, { envK: 1.2 });
  const white = kit.plain('dtWhite', '#fbf7f8', 0.3, 0.1, { envK: 1.1 });
  const dark = kit.plain('dtDark', '#26222a', 0.65);
  const chr = kit.plain('chrome', '#e9e9ef', 0.12, 1, { envK: 1.4 });
  // baú com cantoneiras e portas
  b.add(rbox(3.4, 1.9, 1.9, 0.06, 3), white, -0.6, 1.65, 0);
  for (const sy of [0.72, 2.58]) for (const sz of [-1, 1]) b.add(rbox(3.44, 0.07, 0.05, 0.015, 1), pink, -0.6, sy, sz * 0.94);
  for (const sx of [-2.28, 1.08]) for (const sz of [-1, 1]) b.add(rbox(0.06, 1.9, 0.05, 0.015, 1), pink, sx, 1.65, sz * 0.94);
  for (const sz of [-1, 1]) b.add(rbox(0.03, 1.7, 0.86, 0.01, 1), white, -2.32, 1.65, sz * 0.45);
  for (const sz of [-0.12, 0.12]) b.add(new THREE.CylinderGeometry(0.018, 0.018, 1.6, 8), chr, -2.36, 1.65, sz);
  const lm = kit.canvasMat('dtLogo', brandCanvas(800, 200), { rough: 0.4 });
  b.add(new THREE.PlaneGeometry(2.5, 0.63), lm, -0.6, 1.7, 0.956);
  b.add(new THREE.PlaneGeometry(2.5, 0.63), lm, -0.6, 1.7, -0.956, 0, Math.PI);
  // chassi, cabine com para-brisa inclinado, grade, faróis, retrovisores
  b.add(rbox(4.9, 0.18, 1.1, 0.03, 1), dark, 0, 0.55, 0);
  b.add(rbox(1.25, 0.85, 1.8, 0.12, 4), pink, 1.85, 0.98, 0);
  b.add(rbox(1.0, 0.85, 1.72, 0.16, 4), pink, 1.72, 1.72, 0);
  b.add(rbox(0.05, 0.6, 1.46, 0.02, 2), kit.glass('dtGlass', '#2a3c4c', 0.86), 2.215, 1.72, 0);
  for (const sz of [-1, 1]) {
    b.add(rbox(0.62, 0.5, 0.04, 0.02, 2), kit.glass('dtGlass', '#2a3c4c', 0.86), 1.76, 1.74, sz * 0.85);
    b.add(rbox(0.08, 0.2, 0.32, 0.05, 2), kit.plain('dtLamp', '#fffbe8', 0.2, 0, { emissive: '#fff2c8', ei: 1.1 }), 2.46, 0.95, sz * 0.62);
    b.add(rbox(0.1, 0.26, 0.05, 0.02, 1), dark, 2.12, 1.6, sz * 1.02);
    b.add(rbox(0.14, 0.03, 0.05, 0.008, 1), chr, 1.9, 1.16, sz * 0.915);
    b.add(rbox(0.05, 0.12, 0.22, 0.02, 1), kit.plain('dtTail', '#e8283a', 0.3, 0, { emissive: '#ff2030', ei: 0.7 }), -2.34, 0.66, sz * 0.78);
  }
  for (let i = 0; i < 4; i++) b.add(rbox(0.04, 0.035, 0.7, 0.01, 1), chr, 2.485, 0.8 + i * 0.075, 0);
  b.add(rbox(0.16, 0.2, 1.84, 0.05, 2), white, 2.48, 0.55, 0);
  g.add(b.build({ shadow: kit.tier >= 3 }));
  const wheels: THREE.Object3D[] = [];
  for (const wx of [-1.7, -0.85, 1.75])
    for (const sz of [-1, 1]) {
      const w = new Builder();
      w.add(new THREE.TorusGeometry(0.3, 0.13, 10, 24), dark, 0, 0, 0);
      w.add(new THREE.CylinderGeometry(0.22, 0.24, 0.16, 20).rotateX(Math.PI / 2), chr, 0, 0, 0);
      for (let i = 0; i < 5; i++) w.add(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6).rotateX(Math.PI / 2), dark, Math.cos((i * Math.PI * 2) / 5) * 0.12, Math.sin((i * Math.PI * 2) / 5) * 0.12, 0);
      const wg = w.build();
      wg.position.set(wx, 0.43, sz * 0.8);
      wheels.push(wg);
      g.add(wg);
    }
  return { g, wheels };
}

export async function playFactoryIntro(root: HTMLElement): Promise<void> {
  const c = new Cine({
    id: 'fabricapink',
    root,
    duration: F_END,
    music: 'pinkIntro2',
    vignette: 'rgba(50,30,90,.35)',
    grade: 'saturate(1.08)',
    iconBg: 'rgba(138,92,255,.9)',
    subs: [
      { t: 0.6, end: F_BELT - 0.3, icons: [ic('store', 28), ic('heart', 28)], text: () => t('pink.if.s1', 'As lojas não param de pedir produtos!') },
      { t: F_BELT + 0.3, end: F_TRUCK - 0.3, icons: [ic('box', 28)], text: () => t('pink.if.s2', 'Separa, embala, passa a fita e... esteira!') },
      { t: F_TRUCK + 0.2, end: F_HOME - 0.3, icons: [ic('truck', 28)], text: () => t('pink.if.s3', 'O caminhão leva tudo bem na hora.') },
      { t: F_HOME + 0.3, end: F_END - 0.6, icons: [ic('factory', 28)], text: () => t('pink.if.s4', 'Seu galpão é pequeno... por enquanto!') },
    ],
    title: { at: F_HOME + 1.2, text: () => t('pink.mode.factory', 'Fábrica').toUpperCase(), tagline: () => t('pink.if.tag', 'Embale os pedidos e encha o caminhão!'), colors: ['#fffaff', '#e3d6ff', '#8a5cff', '#2a1450'], top: '28%' },
  });
  const { st, scene, cam, kit } = setup(c, 50);
  scene.background = new THREE.Color('#d9d2ee');
  scene.fog = new THREE.Fog('#d9d2ee', 26, 60);
  const hall = new THREE.Group();
  scene.add(hall);
  // galpão: piso de cimento com faixas, paredes de chapa, pilares e lâmpadas
  const b = new Builder();
  b.addW(new THREE.PlaneGeometry(60, 24).rotateX(-Math.PI / 2), kit.surf('ifFloor', 'concrete', { rough: 0.8, envK: 0.6 }), 0, 0, -4);
  b.addW(new THREE.BoxGeometry(34, 6, 0.2), kit.surf('ifWall', 'plaster', { color: '#e6dcf8', rough: 1 }), 0, 3, -9);
  const yel = kit.plain('ifYel', '#ffc83a', 0.6);
  for (const z of [-1.1, 1.3]) b.add(new THREE.PlaneGeometry(26, 0.1).rotateX(-Math.PI / 2), yel, 0, 0.006, z);
  const steel = kit.plain('ifSteel', '#7a5ad8', 0.45, 0.4);
  for (let x = -12; x <= 12; x += 6) {
    b.add(rbox(0.28, 6, 0.28, 0.03, 1), steel, x, 3, -8.7);
    b.add(rbox(0.22, 0.3, 14, 0.03, 1), steel, x, 5.6, -3);
    b.add(rbox(1.6, 0.06, 0.24, 0.02, 1), kit.plain('ifLamp', '#ffffff', 0.4, 0, { emissive: '#fff6e8', ei: 1.5 }), x + 3, 5.0, -3);
  }
  // esteira: estrutura, rolos e borracha
  const belt = { x0: -8, x1: 8, y: 0.86, z: 0.2 };
  b.add(rbox(belt.x1 - belt.x0, 0.05, 0.7, 0.02, 1), kit.plain('ifBelt', '#34303c', 0.8), 0, belt.y, belt.z);
  for (const sz of [-1, 1]) b.add(rbox(belt.x1 - belt.x0, 0.16, 0.05, 0.015, 1), steel, 0, belt.y, belt.z + sz * 0.39);
  for (let x = -7.6; x <= 7.7; x += 1.9) for (const sz of [-1, 1]) b.add(rbox(0.07, belt.y, 0.07, 0.01, 1), kit.plain('ifLeg', '#b8bcc8', 0.35, 0.8), x, belt.y / 2, belt.z + sz * 0.33);
  hall.add(b.build());
  // estantes cheias no fundo
  const items: PlacedItem[] = [];
  const cnt = { n: 0 };
  const cats = CATS.map((k) => k.id);
  for (let i = 0; i < 9; i++) stocked(kit, hall, items, 'shelf', -9.6 + i * 2.4, -5.4, 0, [cats[i % cats.length]], cnt);
  const field = new ProductField(kit, false);
  field.rebuild(items);
  hall.add(field.group);
  // caixas na esteira (algumas abertas, com produto à vista)
  const card = kit.surf('cardboard', 'cardboard', { rough: 1, envK: 0.2, uvMeters: false });
  const tape = kit.plain('ifTape', '#ff8cc0', 0.35);
  const boxes: THREE.Group[] = [];
  const show: Product[] = PRODUCTS.filter((p) => p.tier > 1);
  for (let i = 0; i < 8; i++) {
    const bb = new Builder();
    const open = i % 3 === 1;
    if (open) {
      for (const s of [-1, 1]) {
        bb.add(rbox(0.5, 0.34, 0.015, 0.004, 1), card, 0, 0.17, s * 0.19);
        bb.add(rbox(0.015, 0.34, 0.4, 0.004, 1), card, s * 0.25, 0.17, 0);
        bb.add(rbox(0.5, 0.012, 0.18, 0.004, 1), card, 0, 0.36, s * 0.27, s * 0.5);
      }
      bb.add(rbox(0.5, 0.015, 0.4, 0.004, 1), card, 0, 0.01, 0);
    } else {
      bb.add(rbox(0.5, 0.36, 0.4, 0.012, 2), card, 0, 0.18, 0);
      bb.add(rbox(0.504, 0.364, 0.07, 0.01, 1), tape, 0, 0.18, 0);
    }
    const g = bb.build();
    if (open)
      for (let k = 0; k < 4; k++) {
        const m = productMesh(kit, show[(i * 5 + k * 7) % show.length]);
        m.position.set(-0.13 + (k % 2) * 0.26, 0.16, -0.08 + Math.floor(k / 2) * 0.16);
        g.add(m);
      }
    boxes.push(g);
    hall.add(g);
  }
  const { g: truck, wheels } = deliveryTruck(kit);
  truck.position.set(30, 0, 3.4);
  hall.add(truck);
  const bloop = new PaperChar(mySpec(), { radius: 0.4, cell: 128, shadow: true });
  scene.add(bloop.root);
  // chuva de pedidos (papéis)
  const paper = document.createElement('canvas');
  paper.width = 96;
  paper.height = 128;
  const px = paper.getContext('2d')!;
  px.fillStyle = '#fffdf6';
  px.fillRect(0, 0, 96, 128);
  px.fillStyle = '#8a5cff';
  px.fillRect(0, 0, 96, 22);
  for (let i = 0; i < 4; i++) {
    px.fillStyle = ['#ff5fa2', '#ffc83a', '#5ec8ff', '#5ee08a'][i];
    px.fillRect(10, 34 + i * 22, 14, 14);
    px.fillStyle = '#cfc6d8';
    px.fillRect(32, 38 + i * 22, 52 - (i % 2) * 14, 7);
  }
  const pm = kit.canvasMat('ifPaper', paper, { rough: 0.9 }) as THREE.MeshStandardMaterial;
  pm.side = THREE.DoubleSide;
  const sheets = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.28, 0.37), pm, 46);
  sheets.frustumCulled = false;
  scene.add(sheets);
  const M = new THREE.Matrix4();
  const E = new THREE.Euler();
  const Q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const v = new THREE.Vector3();
  const l = new THREE.Vector3();
  const cam2 = new Track3([[F_BELT, -4.6, 1.5, 3.4], [F_BELT + 3, -0.4, 1.35, 2.7], [F_TRUCK, 3.6, 1.9, 4.4]]);
  let phase = 0;
  c.onFrame = (tt, dt) => {
    if ((tt >= F_BELT - 0.3 && tt < F_BELT) || (tt >= F_TRUCK - 0.3 && tt < F_TRUCK) || (tt >= F_HOME - 0.3 && tt < F_HOME)) c.fade(true);
    const ph = tt < F_BELT ? 0 : tt < F_TRUCK ? 1 : tt < F_HOME ? 2 : 3;
    if (ph !== phase) {
      phase = ph;
      sheets.visible = false;
      c.fade(false);
      if (ph === 3) {
        for (const o of hall.children) if (o.userData.kind || boxes.includes(o as THREE.Group)) o.visible = false;
        field.group.visible = false;
        truck.position.set(5.4, 0, -1.6);
        truck.rotation.y = -0.5;
      }
    }
    for (const [i, g] of boxes.entries()) {
      const f = ((i / boxes.length + tt * 0.075) % 1) * (belt.x1 - belt.x0);
      g.position.set(belt.x0 + f, belt.y + 0.03, belt.z);
    }
    if (ph === 0) {
      bloop.root.position.set(0, tt > 3 ? Math.abs(Math.sin(tt * 7)) * 0.16 : 0, 2.4);
      bloop.update(dt, cam, { yaw: Math.sin(tt * 2.2) * 0.8, speed: 0, act: -1, happy: tt > 2.6 });
      for (let i = 0; i < 46; i++) {
        const fall = clamp((tt - 0.4 - (i % 23) * 0.13) / 2.4);
        const y = lerp(5.5, 0.03 + (i % 5) * 0.012, easeOut(fall));
        const sway = (1 - fall) * Math.sin(tt * 3 + i);
        E.set(-Math.PI / 2 * fall + sway * 0.6, sway, i * 1.3);
        M.compose(v.set(Math.sin(i * 12.9) * 2.9 + sway * 0.4, y, 2.2 + Math.cos(i * 7.7) * 1.7), Q.setFromEuler(E), one);
        sheets.setMatrixAt(i, M);
      }
      sheets.instanceMatrix.needsUpdate = true;
      cam.position.set(lerp(1.6, 0.4, ease(seg(tt, 0, F_BELT))), 1.5, lerp(6.4, 5.4, ease(seg(tt, 0, F_BELT))));
      cam.lookAt(0, 1.0, 1.6);
    } else if (ph === 1) {
      const top = boxes[3].position;
      bloop.root.position.set(top.x, top.y + 0.38 + Math.abs(Math.sin(tt * 4)) * 0.05, top.z);
      bloop.update(dt, cam, { yaw: 0.5 + Math.sin(tt * 1.6) * 0.5, speed: 0, act: -1, happy: true });
      cam2.at(tt, v);
      cam.position.copy(v);
      cam.lookAt(l.set(lerp(v.x, top.x, 0.45) + 0.4, 1.0, 0));
    } else if (ph === 2) {
      const k = ease(seg(tt, F_TRUCK + 0.6, F_HOME));
      truck.position.set(lerp(-1.5, 15, k * k), Math.sin(tt * 22) * 0.008, 3.4);
      for (const w of wheels) w.rotation.z = -truck.position.x / 0.43;
      bloop.root.position.set(-4.6, Math.abs(Math.sin(tt * 6)) * 0.22, 3.6);
      bloop.update(dt, cam, { yaw: 0.9, speed: 0, act: (tt * 1.5) % 1, happy: true });
      cam.position.set(lerp(-5.8, -4.6, k), 1.7, 9.4);
      cam.lookAt(lerp(-1.4, 2.4, k), 1.3, 3);
    } else {
      bloop.root.position.set(0.2, 0, 1.9);
      bloop.update(dt, cam, { yaw: Math.sin(tt) * 0.3, speed: 0, act: -1, happy: true });
      cam.position.set(0, lerp(2.2, 1.5, ease(seg(tt, F_HOME, F_END))), lerp(9.5, 6.4, ease(seg(tt, F_HOME, F_END))));
      cam.lookAt(0.6, 1.7, 0);
      if (tt > F_END - 0.9) c.fade(true);
    }
    cam.updateMatrixWorld();
    field.update(cam);
    st.render();
  };
  c.onDispose = () => {
    bloop.dispose();
    field.dispose();
    sheets.geometry.dispose();
    sheets.dispose();
    kit.dispose();
  };
  try {
    st.r.compile(scene, cam);
  } catch {
    /* */
  }
  await c.play();
}
registerTheme({
  id: 'pinkIntro2',
  name: 'Fábrica Pink — Abertura (linha de montagem)',
  bpm: 124,
  root: 64,
  mode: MODES.major,
  prog: [0, 5, 3, 4],
  seed: 5151,
  db: 0.8,
  parts: [
    { role: 'bass', inst: 'pluckBass', vol: 0.8, pat: 'x..x..x.x..x..x.', st: { calm: 1, victory: 1 } },
    { role: 'arp', inst: 'musicbox', vol: 0.6, pat: 'x.x.x.x.x.x.x.x.', order: [0, 1, 2, 1], st: { calm: 1, victory: 1 } },
    { role: 'lead', inst: 'vibes', vol: 0.7, oct: 1, dens: 0.4, st: { calm: 1, victory: 1 } },
    { role: 'perc', inst: 'snap', vol: 0.55, pat: '....x.......x..x', st: { calm: 1, victory: 1 } },
    { role: 'perc', inst: 'shaker', vol: 0.45, pat: 'x.xxx.xxx.xxx.xx', st: { calm: 1, victory: 1 } },
  ],
});
