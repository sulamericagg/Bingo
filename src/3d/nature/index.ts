/* ============================================================
 *  NATUREZA 3D compartilhada (mundo aberto, Lenhadores 3D, Noites):
 *  árvores estilizadas, decoração instanciada, grama de lâminas na GPU,
 *  vento no shader, chão com detalhe, céu em degradê, sombras de contato.
 * ============================================================ */
export { natureTree, trunkCollider, type TreeKind, type TreeSpec } from './trees';
export { classicTree } from './trees-classic';
export { natureAtlas } from './atlas';
export { setNatureTier, natureTier } from './tier';
export { PlantMesh } from './plant';
export { natureBanana, natureBerryBush, natureBoulder, natureBush, natureFern, natureFlowers, natureLog, natureRock, natureTuft, natureVine, type BerryKind, type BerryO } from './deco';
export { GrassField, type GrassQ, type GrassSource } from './grass';
export { groundDetail, groundDetailTexture, natureAnisotropy, SkyDome, BlobShadows } from './ground';
export { natureWind, natureMat, windTime, windDir, naturePush, setNaturePush, setNatureSoil, natureSoil, natureMoss, type WindOpts } from './wind';
export { natureQ, type NatureQ } from './quality';
export { Mesher, blob, canopy, trunk, branch } from './mesher';
export { fbm2, vnoise2, vnoise3, hash2, hash3, rng } from './noise';
export { natureLeafCards, leafCardMat, leafAtlas } from './leaves';
export { TERRAIN_LAYERS, TL, NL, natureTexture, natureTexCanvas, natureTextureArray, natureTexMeans, terrainMaterial, splatAttributes, setSplat, copySplat, lerpSplat, naturalSplat, type GroundInfo, markSplat, type TerrainLayer, type TerrainOpts } from './textures';
export { LeafBurst, hitTreeShake, natureHit, natureTick } from './fx';
export { Forest, type ForestO, type PlantO } from './forest';
export { Felling, type FellingO, type LogRest } from './felling';
export { ChopTree, bendMat, fallAngle, groundPlane, treeStump, trunkAxis, trunkLog, type BendMat, type Bite } from './chop';
