/* folha de conferência da gente leve (só em desenvolvimento) */
import * as THREE from 'three';
import { solidMat } from '../../3d/model/mats';
import { geom } from '../../3d/model/mb';
import { Bandeira } from './bandeira';
import { type Gente, pessoa } from './gente';
import { moldes } from './molde';
const c = { camisa: 0x8a3b34, calca: 0x34425a };
const L: Gente[] = [
  { ...c }, { ...c, chapeu: 'bone', passo: 0, camisa: 0x4f7a52 }, { ...c, passo: 0.25, mulher: true, camisa: 0xc9b458 }, { ...c, passo: 0.5, chapeu: 'palha', camisa: 0xd8d2c0 }, { ...c, passo: 0.75, mulher: true, saia: true },
  { ...c, chapeu: 'capacete', colete: true, maoE: [0.3, 1.2, 0.35], maoD: [-0.25, 1.75, 0.2] }, { ...c, colete: true }, { ...c, sentado: true, leve: true, maoE: [0.2, 0.98, 0.35], maoD: [-0.2, 0.98, 0.35] }, { ...c, montado: true, chapeu: 'palha', maoE: [0.08, 1.12, 0.4], maoD: [-0.08, 1.12, 0.4] }, { ...c, curva: 0.6, maoE: [0.15, 0.7, 0.5], maoD: [-0.15, 0.7, 0.5], camisa: 0x5b7ea6 },
];
(window as unknown as { FT: unknown }).FT = async (ry: number, w = 3000, h = 640) => {
  await moldes;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), s = new THREE.Scene();
  r.setSize(w, h);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  s.background = new THREE.Color(0x9fb0bb);
  const k = new THREE.DirectionalLight(0xfff0dc, 3);
  k.position.set(-3, 5, 5);
  s.add(k, new THREE.HemisphereLight(0xe2ebf5, 0x7d6a58, 1.6));
  const T: number[] = [];
  L.forEach((g, i) => {
    const m = new THREE.Mesh(geom((b) => pessoa(b, g), 0), solidMat());
    T.push(m.geometry.index!.count / 3);
    m.position.x = (i - 5.5) * 0.95;
    m.rotation.y = ry;
    s.add(m);
  });
  for (const [i, md] of (['para', 'vai'] as const).entries()) {
    const q = new Bandeira({ camisa: 0x2c3848, calca: 0x4a4f58, colete: true, chapeu: "capacete" }, i === 0);
    for (let t = 0; t < 70; t++) q.passo(1 / 60, md, 40);
    q.g.position.x = (4.6 + i) * 0.95 + (i ? 0.35 : 0);
    q.g.rotation.y = ry;
    s.add(q.g);
  }
  const W = 6.4, H = (W * h) / w, cam = new THREE.OrthographicCamera(-W, W, H, -H, 0.1, 30);
  cam.position.set(0.3, 1.1, 12);
  r.render(s, cam);
  return [r.domElement.toDataURL(), T.join(' ')];
};
