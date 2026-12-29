/* ============================================================
 *  CAMINHÃO COMPLETO E PERSONALIZÁVEL — carroceria da frota (semi.ts) com pintura especial, pneus e rodas
 *  de catálogo e interior costurado. `apply(look)` troca só o que mudou, ao vivo.
 *    const t = buildHauler(LOOK_GOLD);  cena.add(t.root);  t.apply({ ...look, stitch: '#f00' });
 * ============================================================ */
import * as THREE from 'three';
import { MARCA } from '../../model/marca';
import { Windshield } from '../../gfx/windshield';
import { Cockpit, Screen, drawMap } from '../../../games/garimpo/models/cockpit';
import { SCREEN, SEMI } from '../../../games/garimpo/models/semi';
import { hood } from '../../../games/garimpo/models/truck';
import { lod, setLod } from '../../model/level';
import { S, solidMat } from '../../model/mats';
import { buildKit, CHASSIS, type Kit, susPose } from '../kit';
import { type Mb, part } from '../../model/mb';
import { GaugeCluster } from './gauges';
import { dice, fob, glasses, mug, px, strip } from './bits';
import { Dents } from '../dent';
import { CLUSTER, console_, dashboard, interiorPart, NAV, navCase, navScreen, shell, trinket } from './interior';
import { Texts } from './plate';
import { type View, viewOf } from './view';
import { partsOf, susOf, type TruckLook } from './look';
import { FLIPS, PAINT, paintMat, type PaintMat } from './paint';
import { truckSeat } from './seat';
import { steerWheel } from './steer';
import { DoorGlass, Switches } from './switches';
import { Skins } from '../skin/apply';
import { bakeAO, trimMat, type TrimMat } from './trim';

export interface Hauler {
  root: THREE.Group;
  /** tudo o que vai em cima das molas (as rodas ficam no root) e a cabine, com suspensão própria */
  body: THREE.Group;
  /** quadro na altura regulada: o que prende na lataria vai aqui */
  stance: THREE.Group;
  cab: THREE.Group;
  /** para-brisa com chuva e embaçado */
  glass: Windshield;
  /** rodas da física: suporte que gira/esterça */
  wheels: { o: THREE.Object3D; steer: boolean }[];
  cockpit: Cockpit;
  cluster: GaugeCluster;
  nav: Screen;
  /** comandos que se mexem e vidros das portas */
  sw: Switches;
  doors: DoorGlass;
  wipers: THREE.Object3D[];
  paint: PaintMat;
  trim: TrimMat;
  look: TruckLook;
  /** partes de dentro (não sujam, não aparecem no reflexo) */
  inside: THREE.Object3D[];
  /** partes com nome: 'volante', 'bancos', 'grade', 'enfeite'… */
  nodes: Record<string, THREE.Object3D>;
  apply(l: TruckLook): void;
  /** para onde a câmera da oficina olha ao mexer neste campo (referencial do caminhão) */
  where(k: keyof TruckLook): View;
  /** peças da carroceria (luzes, encaixes) */
  kit(): Kit;
  /** adesivos e texturas */
  skins: Skins;
  dispose(): void;
}
const dress = (o: THREE.Object3D, m: THREE.Material): THREE.Object3D => {
  o.traverse((q) => {
    const k = q as THREE.Mesh;
    if (k.isMesh && k.material === solidMat()) k.material = m;
  });
  return o;
};
const meshes = (o: THREE.Object3D, m: THREE.Material): THREE.Mesh[] => {
  const l: THREE.Mesh[] = [];
  o.traverse((q) => {
    const k = q as THREE.Mesh;
    if (k.isMesh && k.material === m) l.push(k);
  });
  return l;
};
/** `rich` = interior no detalhe completo mesmo quando o resto do caminhão é o simples (quem dirige olha de perto) */
export function buildHauler(look: TruckLook, rich = false): Hauler {
  const fine = <T>(f: () => T): T => {
    const l = lod();
    if (rich) setLod(0);
    try {
      return f();
    } finally {
      setLod(l);
    }
  };
  const root = new THREE.Group();
  const paint = paintMat();
  const trim = trimMat();
  const nodes: Record<string, THREE.Object3D> = {};
  const wheels: { o: THREE.Object3D; steer: boolean }[] = [];
  const put = (k: string, o: THREE.Object3D) => {
    if (nodes[k]) nodes[k].parent?.remove(nodes[k]);
    nodes[k] = o;
    o.name = k;
    return o;
  };
  const body = new THREE.Group();
  const cabG = new THREE.Group();
  // quadro na altura da suspensão regulada; `body` é de quem dirige (balanço, batida)
  const stance = new THREE.Group();
  stance.name = 'stance';
  root.add(body);
  body.add(stance);
  stance.add(cabG);
  // banco do motorista: painel, volante, para-brisa e olho; muda de lugar conforme a carroceria
  const seatG = new THREE.Group();
  cabG.add(seatG);
  const inside = new THREE.Group();
  seatG.add(inside);
  /** nos bicudos, de dentro só se vê o capô; a cabine de fora some */
  const nose = new THREE.Group();
  nose.visible = false;
  cabG.add(nose);
  let kit: Kit;
  const skins = new Skins(0, paint.mat);
  // a mesma sujeira da lataria
  const grime = paint.grime.bind(paint);
  paint.grime = (d, w, m) => {
    grime(d, w, m);
    skins.grime(d);
  };
  const setKit = (l: TruckLook) => {
    skins.dispose();
    kit?.dispose();
    kit?.root.removeFromParent();
    kit?.cab.removeFromParent();
    kit?.axle.removeFromParent();
    for (const w of wheels) w.o.removeFromParent();
    kit = buildKit({ chassis: l.chassis, parts: partsOf(l) }, { mat: paint.mat, body: PAINT.corpo, trim: PAINT.detalhe, inside: l.chassis !== 'avancado', held: true });
    for (const w of kit.wheels) w.o.userData.s = Math.sign(w.o.position.x);
    wheels.splice(0, wheels.length, ...kit.wheels);
    for (const w of wheels) root.add(w.o);
    stance.add(kit.root);
    root.add(kit.axle);
    cabG.add(kit.cab);
    nodes.chassi = kit.chassis;
    nodes.lataria = kit.cab;
    const e = CHASSIS[l.chassis].eye;
    const own = l.chassis === 'avancado';
    seatG.position.set(own ? 0 : e[0] - SEMI.eye[0], own ? 0 : e[1] - SEMI.eye[1], own ? 0 : e[2] - SEMI.eye[2]);
    nose.clear();
    const front = CHASSIS[l.chassis].nose;
    if (front) nose.add(dress(part((b) => front(b, { body: PAINT.corpo }), 40), paint.mat));
    shown(false);
  };
  const shown = (fp: boolean) => {
    const own = kit.def === CHASSIS.avancado;
    seatG.visible = own || fp;
    kit.cab.visible = own || !fp;
    nose.visible = !own && fp;
  };
  const fixed = fine(() => [dashboard, console_, shell].map((f) => interiorPart(f, trim.mat)));
  inside.add(...fixed);
  put('painel', fixed[0]);

  const cluster = fine(() => new GaugeCluster(120, trim.mat));
  cluster.group.position.set(...CLUSTER.at);
  cluster.group.rotation.set(CLUSTER.rx, Math.PI, 0, 'YXZ');
  inside.add(cluster.group);
  const nav = new Screen(NAV.w, NAV.h, 1024, undefined, 10);
  nav.mesh.position.set(...NAV.at);
  nav.mesh.rotation.set(NAV.rx, NAV.ry, 0, 'YXZ');
  inside.add(nav.mesh);
  navScreen(nav.mesh, NAV.w, NAV.h);
  nav.draw(9, (x, w, h) => drawMap(x, w, h, [[0, 0, 0], [4, 0, 120], [-20, 0, 300]], MARCA.nome.toUpperCase(), ''));

  const sw = fine(() => new Switches(trim.mat, SEMI.steer));
  inside.add(sw.root);
  const doors = new DoorGlass();
  inside.add(doors.root);
  const mirror = (s: number) => ({ at: [s * 1.465, 2.8, 5.703] as [number, number, number], w: 0.225, h: 0.545, ry: Math.PI + s * 0.05, from: [s * 1.78, 2.95, 5.6] as [number, number, number], out: s * -0.1, fov: 46 });
  const lever = interiorPart((b: Mb) => {
    if (b.far) return;
    b.edge = 0;
    b.use([0.13, 1, 0, 0], 0xd5dade).cyl(0.0075, 0.2, 'y', 0, 0.1, 0, 14, 0);
    b.use([0.35, 0, 1 / 16, 10 / 16], 0xffffff).lathe([[0, 0], [0.017, 0.002], [0.024, 0.022], [0.0265, 0.045], [0.022, 0.064], [0, 0.071]], 'y', 0, 0.17, 0, 30);
    b.use([0.13, 1, 0, 0], 0xd5dade).lathe([[0.0245, 0.02], [0.0255, 0.022], [0.0248, 0.0245]], 'y', 0, 0.17, 0, 30);
  }, trim.mat);
  const texts = new Texts();
  const cockpit = new Cockpit(seatG, {
    // mais atrás e na altura em que aparecem o volante, os instrumentos e o navegador inteiros
    eye: [SEMI.eye[0], 2.68, 4.29],
    pitch: 0.175,
    yaw: -0.02,
    fov: 62,
    mirror: mirror(1),
    mirror2: mirror(-1),
    wheel: { at: SEMI.steer, r: 0.225, rx: 0.62, turn: 6, node: fine(() => steerWheel(look.steer, 0.225, 0.62, trim.mat)) },
    // os braços voltam pelo corpo de src/3d/people, no encaixe cockpit.socket()
    bare: true,
    mirrorMin: 0,
    lever: { at: [0.03, 1.82, 4.78], h: 0.21, color: 0x101112, node: lever },
  });
  const wipers = SCREEN.arms.map((a) => {
    const g = part((b) => {
      if (b.far) return;
      b.use(S.rubber, 0x141517).cyl(0.026, 0.05, 'z', 0, 0, 0.01, 16, 0.006);
      b.use(S.plastic, 0x141517).bar([0, 0, 0.035], [-a.r0 - 0.25, 0, 0.04], 0.011, 8).bar([-a.r0 - 0.2, 0.012, 0.04], [-(a.r0 + a.r1) / 2, 0, 0.032], 0.007, 8);
      b.use(S.rubber, 0x0c0c0d).box(a.r1 - a.r0, 0.022, 0.02, -(a.r0 + a.r1) / 2, 0, 0.016, 0.004);
    }, 12, 0.02);
    const pv = new THREE.Group();
    pv.position.set(a.x, a.y, SCREEN.z(a.x, a.y));
    pv.rotation.x = -0.21;
    g.rotation.z = -a.a0;
    pv.add(g);
    seatG.add(pv);
    return g;
  });

  const glass = new Windshield(SCREEN, wipers);
  seatG.add(glass.mesh);
  const show = cockpit.show.bind(cockpit);
  cockpit.show = (on, c) => {
    show(on, c);
    shown(on);
  };

  let cur: TruckLook | null = null;
  // o que faz sombra lá dentro: a lataria (nível de perto) e as peças grandes do interior
  const skin = () => {
    const l: THREE.Mesh[] = [];
    if (kit.def === CHASSIS.avancado) for (const g of [kit.chassis, kit.cab]) g.traverse((q) => (q as THREE.LOD).isLOD && l.push(...meshes((q as THREE.LOD).levels[0].object, paint.mat)));
    return l;
  };
  const bake = (o: THREE.Object3D[]) => bakeAO(root, o.flatMap((q) => meshes(q, trim.mat)), [...skin(), ...meshes(inside, trim.mat).filter((m) => m.geometry.index!.count > 3000)]);
  /** caminhão velho: pintura gasta e a lataria com pancadas antigas, sempre nos mesmos lugares */
  let dents: Dents | null = null;
  const old = (k: number, fresh: boolean) => {
    paint.age(k);
    if (fresh) dents = null;
    if (k < 0.5) {
      dents?.reset();
      dents = null;
      return;
    }
    if (dents) return;
    dents = new Dents(kit.cab);
    const { w, floor, back, dash } = kit.def.inner;
    kit.cab.updateWorldMatrix(true, true);
    for (const [s, y, t, q, r] of [[1, 0.42, 0.3, 0.12, 0.6], [-1, 0.5, 0.75, 0.16, 0.5], [1, 0.25, 0.85, 0.08, 0.35], [-1, 0.9, 0.2, 0.1, 0.7]])
      dents.hit(kit.cab.localToWorld(new THREE.Vector3(s * (w + 0.07), floor + y, back + (dash - back) * t)), new THREE.Vector3(-s, 0, 0).transformDirection(kit.cab.matrixWorld), q * k, r);
  };
  const apply = (l: TruckLook) => {
    const ch = (...k: (keyof TruckLook)[]) => !cur || k.some((q) => cur![q] !== l[q]);
    const fresh: THREE.Object3D[] = cur ? [] : [...fixed, cluster.group, lever, ...sw.parts];
    paint.body.set(l.body);
    paint.trim.set(l.trim);
    paint.rim.set(l.rimColor);
    paint.set({ finish: l.finish, livery: l.livery, rimFinish: l.rimFinish, trimFinish: l.trimFinish, flip: l.flip, flipK: FLIPS[l.flipK] });
    const redo = ch('chassis');
    let cabNew = redo;
    if (redo) setKit(l);
    else cabNew = !!kit.apply(partsOf(l))?.includes('cab');
    old(+l.age / 100 || 0, cabNew);
    kit.sus(susOf(l));
    susPose(stance, kit.def, susOf(l));
    skins.set(l.skin, kit.skins, { cab: kit.cab, chassis: kit.chassis });
    const P = trim.pal;
    P.banco.set(l.seat);
    P.miolo.set(l.core);
    P.costura.set(l.stitch);
    P.vivo.set(l.piping);
    P.painel.set(l.dash);
    P.painel2.set(l.dash2);
    P.friso.set(l.woodColor);
    P.forro.set(l.roof);
    P.piso.set(l.floor);
    P.volante.set(l.steerColor);
    P.led.set(l.led);
    P.cortina.set(l.curtain);
    P.porta.set(l.door);
    P.raio.set(l.spoke);
    P.tapete.set(l.mat);
    const k2 = FLIPS[l.inFlipK];
    for (const [q, f] of [['volante', l.steerFin], ['raio', l.spokeFin], ['costura', l.stitchFin], ['banco', l.seatFin], ['miolo', l.coreFin], ['painel', l.dashFin], ['painel2', l.dash2Fin], ['porta', l.doorFin], ['forro', l.roofFin], ['friso', l.woodFin]] as const)
      // a segunda cor só entra onde há brilho para refletir
      trim.fin(q, f, l.inFlip, f === 'natural' || f === 'fosca' ? 0 : k2);
    trim.lay('friso', l.wood);
    cluster.look(l.nums, l.needle);
    if (ch('quilt', 'seatMat')) {
      const g = interiorPart((b) => {
        const o = { quilt: l.quilt, mat: l.seatMat, core: l.seatMat === 'couro' ? ('couro' as const) : l.seatMat };
        truckSeat(b, 0.56, 1.318, 4.52, o, -1, true);
        truckSeat(b, -0.56, 1.318, 4.52, o, 1);
      }, trim.mat);
      inside.add(put('bancos', g));
      fresh.push(g);
    }
    if (ch('steer')) {
      if (cur) cockpit.setWheel(fine(() => steerWheel(l.steer, 0.225, 0.62, trim.mat)));
      const w = cockpit.root.children.find((q) => q.userData.spin)!;
      nodes.volante = w;
      fresh.push(w);
    }
    if (ch('trinket')) {
      const g = fine(() => interiorPart((b) => trinket(b, l.trinket), trim.mat));
      inside.add(put('enfeite', g));
      fresh.push(g);
    }
    if (ch('gps')) {
      const g = interiorPart((b) => navCase(b, l.gps), trim.mat);
      nav.mesh.add(put('gps', g));
      fresh.push(g);
    }
    if (ch('fob')) {
      const g = interiorPart((b) => fob(b, l.fob), trim.mat);
      if (l.fob === 'nada') g.clear();
      sw.hang(put('chaveiro', g));
    }
    for (const [k, fn] of [['mug', mug], ['glasses', glasses], ['dice', dice], ['px', px], ['strip', strip]] as const)
      if (ch(k)) {
        const g = l[k] === 'nada' ? new THREE.Group() : interiorPart((b) => fn(b, l[k]), trim.mat);
        inside.add(put(k, g));
        if (l[k] !== 'nada' && k !== 'strip') fresh.push(g);
      }
    texts.set(kit, l.plate, l.sign, l.led);
    // a sombra de contato é assada com o corpo no lugar de repouso
    const keep = [body, stance, cabG, seatG].map((g) => [g.position.clone(), g.quaternion.clone()] as const);
    for (const g of [body, stance, cabG, seatG]) {
      g.position.set(0, 0, 0);
      g.quaternion.identity();
    }
    root.updateMatrixWorld(true);
    if (fresh.length) bake(fresh);
    [body, stance, cabG, seatG].forEach((g, i) => {
      g.position.copy(keep[i][0]);
      g.quaternion.copy(keep[i][1]);
    });
    cur = l;
    out.look = l;
  };
  const out: Hauler = {
    kit: () => kit, skins, root, body, stance, cab: cabG, glass, wheels, cockpit, cluster, nav, sw, doors, wipers, paint, trim, look, nodes, apply,
    inside: [inside, cockpit.root],
    where: (k) => viewOf(k, kit, susOf(out.look), seatG),
    dispose() {
      texts.dispose();
      skins.dispose();
      kit.dispose();
      cluster.dispose();
      sw.dispose();
      doors.dispose();
      glass.dispose();
      trim.dispose();
      paint.mat.dispose();
    },
  };
  apply(look);
  return out;
}
