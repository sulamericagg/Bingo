/* ============================================================
 *  GARIMPO — COMEÇO DO ZERO: modelos procedurais leves do primeiro acampamento
 *  (calha velha quebrada), andaimes/tábuas da obra, material "fantasma" e plaquinhas de ícone.
 *  Tudo com o Kit do jogo (geometria fundida, poucas chamadas de desenho).
 * ============================================================ */
import * as THREE from 'three';
import { iconDoc } from '../../../ui/hud3d/icons';
import { Kit } from '../kit';
import { C } from '../models';
import { buildSluice } from '../proc/models';

let flameTex: THREE.Texture | null = null;
export function glowTexture(): THREE.Texture {
  if (flameTex) return flameTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  flameTex = new THREE.CanvasTexture(c);
  return flameTex;
}
/** calha velha largada na beira: torta, perna quebrada, sem água, tábuas soltas */
export function buildBrokenSluice(): THREE.Group {
  const s = buildSluice();
  s.water.visible = false;
  s.heap.visible = false;
  s.conc.visible = false;
  s.tilt.rotation.set(0.12, 0, 0.32);
  s.tilt.position.y = 0.55;
  // perna da cauda quebrada (deitada no chão)
  const l = s.legs[0];
  l.rotation.z = 1.35;
  l.position.y = 0.12;
  for (const lg of s.legs) lg.scale.y = 0.6;
  const k = new Kit({ y: 0.3, k: 0.7 });
  k.box(0.9, 0.05, 0.22, C.woodL, 1.1, 0.04, 0.3, 0, 0.6, 0);
  k.box(0.7, 0.05, 0.2, C.wood, 1.3, 0.09, -0.4, 0, -0.3, 0.05);
  k.box(0.6, 0.05, 0.18, 0x6a4a30, -0.9, 0.04, -1.2, 0, 1.2, 0);
  s.root.add(k.build());
  // ferrugem: escurece tudo um pouco
  s.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material && !(m.material as THREE.Material).transparent) {
      const mm = (m.material as THREE.MeshLambertMaterial).clone();
      if ('color' in mm) mm.color.multiplyScalar(0.72).lerp(new THREE.Color(0x8a4a26), 0.25);
      m.material = mm;
    }
  });
  return s.root;
}

/* ---------------- obra: andaime, tábuas, fantasma ---------------- */
/** andaime de madeira em volta de uma caixa (meia-largura hx, meia-prof hz, altura h) */
export function buildScaffold(hx: number, hz: number, h: number): THREE.Group {
  const k = new Kit({ y: 0.4, k: 0.5 });
  const levels = Math.max(1, Math.round(h / 1.6));
  const nx = Math.max(1, Math.round((hx * 2) / 2.4));
  const nz = Math.max(1, Math.round((hz * 2) / 2.4));
  const poles: [number, number][] = [];
  for (let i = 0; i <= nx; i++) {
    poles.push([-hx + (i * hx * 2) / nx, -hz]);
    poles.push([-hx + (i * hx * 2) / nx, hz]);
  }
  for (let j = 1; j < nz; j++) {
    poles.push([-hx, -hz + (j * hz * 2) / nz]);
    poles.push([hx, -hz + (j * hz * 2) / nz]);
  }
  for (const [x, z] of poles) k.cyl(0.05, 0.06, h + 0.4, 0xb08a5a, x, (h + 0.4) / 2, z, 5);
  for (let l = 1; l <= levels; l++) {
    const y = (l / levels) * h;
    k.box(hx * 2 + 0.2, 0.06, 0.24, C.woodL, 0, y, -hz - 0.05);
    k.box(hx * 2 + 0.2, 0.06, 0.24, C.woodL, 0, y, hz + 0.05);
    k.box(0.24, 0.06, hz * 2 + 0.2, C.woodL, -hx - 0.05, y, 0);
    k.box(0.24, 0.06, hz * 2 + 0.2, C.woodL, hx + 0.05, y, 0);
    // diagonais
    if (l === 1)
      for (const s of [1, -1]) {
        const L = Math.hypot(hx * 2, y);
        k.add(new THREE.BoxGeometry(0.05, L, 0.05), 0x9a7448, 0, y / 2, s * (hz + 0.02), 0, 0, Math.atan2(hx * 2, y));
      }
  }
  const g = new THREE.Group();
  g.add(k.build());
  return g;
}
const plankGeo = new THREE.BoxGeometry(1.4, 0.08, 0.26);
const plankMat = new THREE.MeshLambertMaterial({ color: 0xb8875a });
export function buildPlank(): THREE.Mesh {
  const m = new THREE.Mesh(plankGeo, plankMat);
  m.castShadow = true;
  return m;
}

/** material "fantasma" (a PRÓXIMA construção, já dá para fazer): azul-claro translúcido, sem sombra */
export const ghostMat = new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.3, depthWrite: false });
/** silhueta "a liberar" (ainda trancada): contorno escuro bem apagado — só mostra o que vem depois */
export const lockMat = new THREE.MeshBasicMaterial({ color: 0x22303f, transparent: true, opacity: 0.3, depthWrite: false });
const GHOST_KEY = '__ghostOrig';
export function setGhost(root: THREE.Object3D, on: boolean, mat: THREE.Material = ghostMat): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const u = m.userData as Record<string, unknown>;
    if (on) {
      if (!u[GHOST_KEY]) u[GHOST_KEY] = { mat: m.material, cast: m.castShadow, ro: m.renderOrder };
      m.material = mat;
      m.castShadow = false;
      m.renderOrder = 3;
    } else if (u[GHOST_KEY]) {
      const o0 = u[GHOST_KEY] as { mat: THREE.Material; cast: boolean; ro: number };
      m.material = o0.mat;
      m.castShadow = o0.cast;
      m.renderOrder = o0.ro;
      delete u[GHOST_KEY];
    }
  });
}

/** plaquinha redonda com ícone SVG flutuando (sprite; sempre de frente) */
export function iconSprite(svg: string, ring = '#ffcf2e', size = 1.1): THREE.Sprite {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    const c = cv.getContext('2d')!;
    c.fillStyle = 'rgba(36,20,10,.8)';
    c.beginPath();
    c.arc(48, 48, 44, 0, 7);
    c.fill();
    c.strokeStyle = ring;
    c.lineWidth = 5;
    c.stroke();
    c.drawImage(img, 18, 18, 60, 60);
    tex.needsUpdate = true;
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconDoc(svg));
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sp.scale.setScalar(size);
  sp.renderOrder = 8;
  return sp;
}
