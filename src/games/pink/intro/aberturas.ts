/* ============================================================
 *  BLOOP PINK — abertura do MERCADINHO (≈22 s, pulável; toca em todo save novo).
 *   O Bloop vende fruta num carrinho de rua → sonha com o mercado cheio (câmera passeia pela
 *     banca, geladeira, açougue e padaria) → acorda na frente da garagem dele.
 *  Mesmos prédios, móveis e produtos do jogo (o catálogo certo já vem escolhido por quem chama).
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { detectInitialTier } from '../../../core/quality';
import { Cine, ease, lerp, registerTheme, seg, Track3 } from '../../../3d/cine';
import { mySpec, npcSpec, PaperChar } from '../../../3d/paper';
import { MODES } from '../../../audio/music/player';
import { PRODUCTS, type CatId } from '../catalog';
import type { FurnKind } from '../data';
import { buildFurniture, type FurnModel } from '../furniture';
import { ic } from '../icons';
import { Kit } from '../mats';
import { ProductField, type PlacedItem } from '../products';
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

/* A abertura da FÁBRICA está em fabrica.ts; aqui fica só o tema dela. */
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
