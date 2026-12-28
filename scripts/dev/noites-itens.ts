// Vitrine: todas as figurinhas de item (?) e a fogueira/garagem de perto (?cena=fogo|garagem)
import * as THREE from 'three';
import { Campfire } from '../../src/3d/common/campfire';
import { grainMat } from '../../src/3d/common/grain';
import { ITEMS, RES } from '../../src/games/noites/data';
import { itemIcon } from '../../src/games/noites/hud';
import { glowMat, structModel } from '../../src/games/noites/models';
import { paintThumbs } from '../../src/ui/itemthumb';

const cena = new URLSearchParams(location.search).get('cena');
const R = new THREE.WebGLRenderer({ antialias: true });
if (!cena) {
  document.getElementById('g')!.innerHTML = [...RES, ...ITEMS.map((d) => d.id)].map((id) => `<div>${itemIcon(id, 72)}${id}</div>`).join('');
  R.setSize(8, 8);
  const go = () => (paintThumbs(R, 4) ? requestAnimationFrame(go) : (document.title = 'pronto'));
  go();
} else {
  document.body.append(R.domElement);
  R.setSize(innerWidth, innerHeight);
  const S = new THREE.Scene();
  S.background = new THREE.Color('#8fbde8');
  const h = new THREE.HemisphereLight('#dfeeff', '#7a6a50', 1.6);
  const s = new THREE.DirectionalLight('#fff2d8', 2);
  s.position.set(4, 7, 5);
  const gd = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8a6a48' }));
  S.add(h, s, gd);
  const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
  if (cena === 'fogo') {
    const a = new Campfire({ level: 1 });
    const b = new Campfire({ level: 4, ring: true, big: true, seats: 0 });
    b.group.position.x = 5;
    a.update(1, 1);
    b.update(1, 0);
    S.add(a.group, b.group);
    cam.position.set(1.6, 1.7, 4.2);
    cam.lookAt(1.8, 0.1, 0);
  } else {
    const m = structModel('garage');
    S.add(new THREE.Mesh(m.geo, grainMat('wood')), new THREE.Mesh(m.glow!, glowMat('#ffe39a')));
    cam.position.set(1.6, 1.7, 5.2);
    cam.lookAt(0, 1.3, 0);
  }
  R.render(S, cam);
  document.title = 'pronto ' + R.info.render.calls + ' ' + R.info.render.triangles;
}
