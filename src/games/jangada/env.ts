/* ============================================================
 *  JANGADA BLOOP — AMBIENTE num ponto só: céu, luz, névoa, água e
 *  fundo do mar são criados AQUI (e só aqui). É o lugar para ligar o
 *  módulo gráfico compartilhado (`src/3d/gfx`) quando ele chegar:
 *
 *    céu/nuvens ........ `Sky`      (ocean.ts)  → gfx: céu/atmosfera
 *    água .............. `Ocean`    (ocean.ts)  → gfx/water (cópia desta; mesma API pública)
 *    debaixo d'água .... `Underwater` (ocean.ts)
 *    fundo aberto ...... `Seabed`   (seabed.ts) + `patchSeabed` (cáusticas no chão das ilhas)
 *    luz ............... `hemi` + `sun` (cores de `skyAt(tod, storm)`, aplicadas em World.updateEnv)
 *    névoa ............. `scene.fog` (FogExp2; a água usa a mesma densidade)
 *    materiais ......... `MAT` (models.ts: madeira, cor por vértice, rede, pano, água) e
 *                        `groundMat` (island.ts: chão das ilhas com cáusticas)
 *
 *    plantas ........... `FLORA` (flora.ts: coqueiro e árvores das ilhas) → módulo comum de natureza
 *
 *  Tudo por nível de qualidade (`tier` 0..3). Quem troca o céu/água só
 *  precisa devolver objetos com os mesmos métodos usados em
 *  World.updateEnv (`update`, `setIsles`, `setWake`, `cloudTex`).
 * ============================================================ */
import * as THREE from 'three';
import { Ocean, Sky, Underwater } from './ocean';
import { Seabed } from './seabed';

export interface JgEnv {
  fog: THREE.FogExp2;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  sky: Sky;
  ocean: Ocean;
  uw: Underwater;
  seabed: Seabed;
}
/** cria e põe na cena o céu, as luzes, a névoa, a água e o fundo. `shelves` = ilhas (o fundo aberto não passa por baixo delas). */
export function createEnv(scene: THREE.Scene, tier: number, shelves: () => { x: number; z: number; r: number }[]): JgEnv {
  const fog = new THREE.FogExp2('#bfe8ff', 0.006);
  scene.fog = fog;
  const hemi = new THREE.HemisphereLight('#e0f4ff', '#2a6a8a', 1.2);
  const sun = new THREE.DirectionalLight('#fff4e0', 1.5);
  if (tier >= 3) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const s = sun.shadow.camera;
    s.left = s.bottom = -14;
    s.right = s.top = 14;
    s.near = 1;
    s.far = 80;
  }
  scene.add(hemi, sun, sun.target);
  const sky = new Sky(tier);
  scene.add(sky.group);
  const ocean = new Ocean(tier, sky.cloudTex);
  scene.add(ocean.mesh);
  const uw = new Underwater(tier);
  scene.add(uw.group);
  // fundo do mar (areia, pedras, algas): debaixo d'água nada de "vazio" embaixo das ilhas
  const seabed = new Seabed(tier, shelves);
  scene.add(seabed.mesh);
  return { fog, hemi, sun, sky, ocean, uw, seabed };
}
