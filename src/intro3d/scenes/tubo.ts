/* Queda Giratória: o Bloop na boia desce o tubo que gira, desvia da parede vermelha e passa pelo arco verde.
 * Usa as MESMAS peças do jogo (malha sem emenda, janelas, parede, arco): a abertura já ensina a regra. */
import * as THREE from 'three';
import { Caminho, novoQuadro } from '../../games/tubo/caminho';
import { Esteira } from '../../games/tubo/malha';
import { materialDoTubo, PERIODO } from '../../games/tubo/material';
import { Descedor, geoArco, geoParede } from '../../games/tubo/pecas';
import { ARCOS, PAREDES, RAIO, volta } from '../../games/tubo/regras';
import { ZONES } from '../../games/tubo/zones';
import type { Kit, Shot } from '../kit';

const DUR = 3.4;
const V = 22;
const S0 = 120;

export function tubo(k: Kit): Shot {
  const z = ZONES[0];
  const tier = Math.max(0, Math.min(3, k.tier)) as 0 | 1 | 2 | 3;
  const det = tier >= 2 ? 1 : 0.6;
  k.scene.background = new THREE.Color(z.luz);
  k.fog(z.luz, 56, 100);
  k.lights('#fff4e2', '#d8923a', '#fff0cf', [6, 12, -6], tier >= 2 ? 1.5 : 1.9, 1.5);
  const via = new Caminho();
  const ca = new THREE.Color(z.a);
  const cb = new THREE.Color(z.b);
  const est = new Esteira(via, tier >= 2 ? 72 : 48, 112, (_s, a, b) => {
    a.copy(ca);
    b.copy(cb);
  });
  k.ownGeo(est.geo);
  const { mat, u } = materialDoTubo(tier);
  k.own(mat);
  k.ownTex(u.uN.value);
  u.uAlto.value.set(z.alto);
  u.uHor.value.set(z.hor);
  u.uMar.value.set(z.mar);
  u.uSolC.value.set(z.sol).multiplyScalar(2.7);
  u.uRef.value.set(z.b).lerp(new THREE.Color('#fff'), 0.55).multiplyScalar(0.3);
  k.mesh(est.geo, mat).frustumCulled = false;
  const q = novoQuadro();
  // três anéis: esquerda, direita, meio
  const aneis = [
    { s: S0 + 24, c: 0.9, w: 2 },
    { s: S0 + 46, c: -0.8, w: 3 },
    { s: S0 + 68, c: 0.35, w: 4 },
  ];
  const mP = k.std({ rough: 0.28 });
  const mA = k.std({ rough: 0.3, emissive: '#0b7a30', ei: 0.55 });
  const arcoG = k.ownGeo(geoArco(ARCOS[1], det));
  const _x = new THREE.Vector3();
  const _y = new THREE.Vector3();
  const _z = new THREE.Vector3();
  for (const g of aneis) {
    via.em(g.s, q);
    const gr = new THREE.Group();
    gr.matrixAutoUpdate = false;
    gr.matrix.makeBasis(_x.set(q.rx, q.ry, q.rz), _y.set(q.ux, q.uy, q.uz), _z.set(-q.tx, -q.ty, -q.tz)).setPosition(q.x, q.y, q.z);
    k.scene.add(gr);
    k.mesh(k.ownGeo(geoParede(PAREDES[g.w], det)), mP, gr).rotation.z = g.c + Math.PI;
    k.mesh(arcoG, mA, gr).rotation.z = g.c;
  }
  const h = new Descedor((o) => k.solid(o.cor ?? '#ffffff', { rough: o.liso, emissive: o.brilho, ei: o.forca }) as THREE.MeshStandardMaterial, det);
  h.raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    k.ownGeo(m.geometry);
    if (m.geometry.getAttribute('color')) m.material = mP; // boia e tronco têm cor por vértice
  });
  k.own(h.bolha.material as THREE.Material);
  const raiz = new THREE.Group();
  raiz.matrixAutoUpdate = false;
  raiz.add(h.raiz);
  k.scene.add(raiz);
  const poe = (s: number, a: number, r: number, m: THREE.Matrix4) => {
    via.em(s, q);
    const sa = Math.sin(a);
    const co = Math.cos(a);
    _y.set(-(q.rx * sa - q.ux * co), -(q.ry * sa - q.uy * co), -(q.rz * sa - q.uz * co));
    _x.set(q.rx * co + q.ux * sa, q.ry * co + q.uy * sa, q.rz * co + q.uz * sa);
    m.makeBasis(_x, _y, _z.set(-q.tx, -q.ty, -q.tz)).setPosition(q.x - _y.x * r, q.y - _y.y * r, q.z - _y.z * r);
  };
  const angulo = (s: number) => {
    let a = 0;
    let de = S0;
    for (const g of aneis) {
      const f = Math.min(1, Math.max(0, (s - de) / (g.s - de - 3)));
      a += (g.c - a) * f * f * (3 - 2 * f);
      de = g.s;
    }
    return a;
  };
  const m = new THREE.Matrix4();
  const up = new THREE.Vector3();
  const alvo = new THREE.Vector3();
  let rola = 0;
  return {
    dur: DUR,
    update(t, dt) {
      const s = S0 + V * t;
      est.leva(s - 9);
      const s0 = Math.floor((s - 9) / PERIODO) * PERIODO;
      u.uS0.value = s0;
      u.uT.value = t;
      const a = angulo(s);
      const om = (angulo(s + 0.4) - a) * 1.1;
      rola = dt === 0 ? a : rola + volta(a - rola) * Math.min(1, dt * 6);
      let n = 0;
      for (const g of aneis) if (g.s > s - 1.6) u.uG.value[n++].set(g.s - s0, g.c, ARCOS[1], 1);
      for (; n < 3; n++) u.uG.value[n].w = 0;
      u.uH.value.set(a, s - s0, 0.7, 0);
      poe(s, a, RAIO - 0.02, raiz.matrix);
      raiz.matrixWorldNeedsUpdate = true;
      h.anima(dt, t, om, t < 0.5 ? Math.PI * (1 - t * 2) * 0.8 : 0, 0, 0);
      h.raiz.rotation.z = -om * 0.2;
      poe(s - 6.6, rola, 0.75, m);
      k.cam.position.setFromMatrixPosition(m);
      up.setFromMatrixColumn(m, 1);
      k.cam.up.copy(up);
      poe(s + 10, rola, 1.55, m);
      const w = u.uSolW.value;
      via.em(s, q);
      u.uSolL.value.set(w.x * q.rx + w.y * q.ry + w.z * q.rz, w.x * q.ux + w.y * q.uy + w.z * q.uz, w.x * q.tx + w.y * q.ty + w.z * q.tz);
      k.cam.lookAt(alvo.setFromMatrixPosition(m));
      k.setFov(62);
    },
    sting(s) {
      s.whoosh(0, DUR, 0.2, 300, 5);
      aneis.forEach((g, i) => s.tone((g.s - S0) / V, 620 + i * 140, 0.14, 'triangle', 0.1));
      s.sparkle((aneis[2].s - S0) / V + 0.05, 1568);
    },
  };
}
