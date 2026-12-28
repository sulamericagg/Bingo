/* Pouso Forçado: avião sobre um mar de nuvens no pôr do sol, luz de alarme piscando na cabine, mergulho e recuperação. */
import * as THREE from 'three';
import { PT } from '../../3d/common/particles';
import { LIVERIES } from '../../games/voo/data';
import { buildPlane, ENG, FUSE_Y, gearPose } from '../../games/voo/plane3d';
import { setInst, type Kit, type Shot } from '../kit';

/** escala do jato (36,5 m → ~11 unidades da cena) */
const SC = 0.3;

export function voo(k: Kit): Shot {
  k.sky('#6a3fb8', '#ffb36b', '#ff7a8a', 300, 0.8);
  k.fog('#ffc89a', 30, 110);
  k.lights('#ffe0c8', '#8a5cc8', '#ffd0a0', [-12, 6, 4], 1.0, 2.6);
  k.glow('#ffe0a0', 90, 0.7).position.set(-140, 8, -60);
  k.glow('#ff9a6a', 160, 0.35).position.set(-140, 0, -60);
  // mar de nuvens (instanciado, rola para trás): cada nuvem é um cacho de bolas lisas, base reta e topo fofo
  const CN = k.hi ? 46 : 28;
  const PUFF: [number, number, number, number][] = [[0, 0.25, 0, 1], [-0.95, 0, 0.15, 0.72], [0.95, 0.05, -0.1, 0.78], [-0.45, 0.62, -0.2, 0.62], [0.5, 0.55, 0.2, 0.66], [-1.6, -0.12, 0, 0.45], [1.65, -0.1, 0.1, 0.48], [0.1, 0, 0.75, 0.66]];
  const PN = PUFF.length;
  const clouds = new THREE.InstancedMesh(k.ownGeo(new THREE.SphereGeometry(1, k.hi ? 18 : 12, k.hi ? 12 : 8)), k.solid('#fff4f0', { rough: 1, emissive: '#ff9a9a', ei: 0.42 }), CN * PN);
  clouds.frustumCulled = false;
  k.scene.add(clouds);
  const cd = Array.from({ length: CN }, (_, i) => ({ x: ((i * 37) % 120) - 60, z: ((i * 53) % 70) - 48, y: -8 - (i % 5) * 0.8 + (i % 4 ? 0 : 4), s: 2.0 + (i % 4) * 0.8 }));
  // o MESMO jato do jogo (Bloop Air), em escala: nariz para -x, trem recolhido
  const plane = new THREE.Group();
  const ext = buildPlane(LIVERIES[0], { standard: k.hi, tier: k.hi ? 2 : 1 });
  for (const m of ext.engFire) m.visible = false;
  for (const m of ext.landing) m.visible = false;
  gearPose(ext, 0, 0);
  const jet = ext.group;
  jet.scale.setScalar(SC);
  jet.rotation.y = Math.PI / 2;
  jet.position.set(6.95 * SC, -FUSE_Y * SC, 0);
  plane.add(jet);
  k.onDispose(() => ext.dispose());
  // alarme piscando atrás do para-brisa
  const alarm = k.glow('#ff2a3a', 1.5, 0, plane);
  alarm.position.set(0.6, 0.34, 0.3);
  const alarmL = new THREE.PointLight('#ff2a3a', 0, 5, 1.4);
  alarmL.position.set(0.3, 0.8, 0.9);
  plane.add(alarmL);
  k.scene.add(plane);
  // motor do lado da câmera (local do jato)
  const engR = new THREE.Vector3(-ENG.x, ENG.y, ENG.z1);
  const W = new THREE.Vector3();
  const path = k.path([
    { t: 0, p: [-6.5, 1.6, 6.5], l: [3.4, 0.2, 0], fov: 48 },
    { t: 1.5, p: [-1, 0.9, 9.5], l: [4, -0.6, 0] },
    { t: 3.0, p: [-5.6, 1.5, 5.6], l: [2.6, 0.0, 0], fov: 50 },
    { t: 5.0, p: [-6.2, 1.7, 6.0], l: [2.6, 0.3, 0], fov: 46 },
  ]);
  let blink = -1;
  return {
    dur: 3.3,
    update(t, dt) {
      // voo: balanço, mergulho em 1.2–2.2, recuperação
      const dive = t > 1.2 && t < 2.6 ? Math.sin(((t - 1.2) / 1.4) * Math.PI) : 0;
      plane.position.set(0, Math.sin(t * 1.7) * 0.25 - dive * 1.4, 0);
      plane.rotation.set(Math.sin(t * 2.3) * 0.25 + dive * 0.35, 0, -dive * 0.28 + Math.sin(t * 1.3) * 0.05);
      // alarme pisca 3x/s
      const on = (t * 3) % 1 < 0.5 ? 1 : 0;
      (alarm.material as THREE.SpriteMaterial).opacity = on * 0.95;
      alarmL.intensity = on * 9;
      const bc = Math.floor(t * 3);
      if (on && bc !== blink && t > 0.6) {
        blink = bc;
        if (t < 2.7) k.flash(0.12, '#ff3050');
      }
      for (const f of ext.fans) f.rotation.z = t * 26;
      // nuvens passam (velocidade aumenta no mergulho)
      for (let i = 0; i < CN; i++) {
        const c = cd[i];
        const x = ((c.x - t * (14 + dive * 10)) % 120 + 180) % 120 - 60;
        for (let n = 0; n < PN; n++) {
          const [px, py, pz, ps] = PUFF[n];
          const f = i % 2 ? -1 : 1;
          setInst(clouds, i * PN + n, -x + px * f * c.s, c.y + py * c.s * 0.8, c.z + pz * c.s, 0, 0, 0, ps * c.s, ps * c.s * 0.72, ps * c.s);
        }
      }
      clouds.instanceMatrix.needsUpdate = true;
      // fumaça do motor e vento
      W.copy(engR).applyMatrix4(jet.matrixWorld);
      k.fx.emit(W.x + 0.2, W.y, W.z, 9, 0.2, 0, { tile: PT.Smoke, color: '#5a5060', life: 1.0, size: 0.5, grow: 1.6 });
      if (Math.random() < 0.5) k.fxAdd.emit(W.x, W.y, W.z, 6, 0.4, 0, { tile: PT.Smoke, color: '#ff8a3a', life: 0.25, size: 0.45, grow: -1 });
      for (let i = 0; i < 2; i++) k.fxAdd.emit(-8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8, 30, 0, 0, { tile: PT.Spark, color: '#ffffff', life: 0.5, size: 0.06 });
      if (t > 2.4 && t - dt <= 2.4) {
        k.fxAdd.burst(1, 1, 0, 30, 'spark', '#ffd34a', 3);
        k.shake(0.15);
      }
      k.follow(path, t);
    },
    sting(s) {
      s.noise(0, 3.3, 0.06, 500, { q: 0.5, attack: 0.5, type: 'lowpass' });
      for (let i = 0; i < 8; i++) s.tone(0.6 + i / 3, i % 2 ? 660 : 880, 0.16, 'square', 0.035);
      s.whoosh(1.2, 1.2, 0.2, 400, 3);
      s.chord(2.4, [392, 494, 587], 0.8, 'triangle', 0.05);
    },
  };
}
