/* ============================================================
 *  BLOCOS — materiais three (Lambert + atlas procedural via onBeforeCompile).
 *  3 materiais compartilhados por todos os pedaços: opaco, recorte, vidro.
 *  Textura em camadas (DataArrayTexture, uma por ladrilho, com repetição).
 *  UV: projeção planar pelo eixo dominante da normal em coordenadas de mundo
 *  (1 ladrilho = 1 bloco, emenda sem costura entre blocos/pedaços), ou UV
 *  explícito (plantas). textureGrad evita a costura do mipmap no fract().
 * ============================================================ */
import * as THREE from 'three';
import { buildAtlas, TILE } from './atlas';
import { ATLAS_COLS } from './registry';

export interface BlockMaterials {
  opaque: THREE.MeshLambertMaterial;
  cutout: THREE.MeshLambertMaterial;
  glass: THREE.MeshLambertMaterial;
  /** por índice de Group */
  list: THREE.MeshLambertMaterial[];
  texture: THREE.DataArrayTexture;
  dispose(): void;
}

const VERT_HEAD = /* glsl */ `
attribute vec2 bmat;
attribute vec2 buv;
flat varying float vBTile;
flat varying float vBEmit;
flat varying float vBDetail;
flat varying float vBSoft;
flat varying float vBUvMode;
varying vec2 vBUv;
varying vec3 vBPos;
varying vec3 vBNrm;
`;
const VERT_BODY = /* glsl */ `
#include <project_vertex>
vBTile = bmat.x;
float bfl = bmat.y;
vBEmit = mod(bfl, 32.0) / 31.0;
vBDetail = mod(floor(bfl / 32.0), 2.0);
vBSoft = mod(floor(bfl / 64.0), 2.0);
vBUvMode = floor(bfl / 128.0);
vBUv = buv;
vBPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vBNrm = normal;
`;
const FRAG_HEAD = /* glsl */ `
uniform mediump sampler2DArray uAtlas;
flat varying float vBTile;
flat varying float vBEmit;
flat varying float vBDetail;
flat varying float vBSoft;
flat varying float vBUvMode;
varying vec2 vBUv;
varying vec3 vBPos;
varying vec3 vBNrm;
`;
const FRAG_BODY = /* glsl */ `
#include <color_fragment>
{
  vec2 bp;
  if (vBUvMode > 0.5) bp = vBUv;
  else {
    vec3 an = abs(vBNrm);
    if (an.x >= an.y && an.x >= an.z) bp = vBPos.zy;
    else if (an.y >= an.z) bp = vBPos.xz;
    else bp = vBPos.xy;
  }
  // uma camada por ladrilho, repetindo sozinha: nada do vizinho entra na borda, em nenhum nível de mipmap
  float blay = floor(vBTile + 0.5);
  vec2 bdx = dFdx(bp), bdy = dFdy(bp);
  if (vBUvMode > 0.5) bp = clamp(bp, ${(0.5 / TILE).toFixed(5)}, ${(1 - 0.5 / TILE).toFixed(5)});
  vec4 btx;
#ifdef BLOCK_HQ
  vec2 bzx = dFdx(vBPos.zy), bzy = dFdy(vBPos.zy);
  vec2 bxx = dFdx(vBPos.xz), bxy = dFdy(vBPos.xz);
  vec2 byx = dFdx(vBPos.xy), byy = dFdy(vBPos.xy);
  if (vBSoft > 0.5) {
    // macios: triplanar (3 amostras misturadas pela normal) — sem costura na troca de eixo
    vec3 bw = pow(abs(normalize(vBNrm)), vec3(4.0));
    bw /= bw.x + bw.y + bw.z;
    btx = textureGrad(uAtlas, vec3(vBPos.zy, blay), bzx, bzy) * bw.x
        + textureGrad(uAtlas, vec3(vBPos.xz, blay), bxx, bxy) * bw.y
        + textureGrad(uAtlas, vec3(vBPos.xy, blay), byx, byy) * bw.z;
  } else
#endif
  btx = textureGrad(uAtlas, vec3(bp, blay), bdx, bdy);
  btx.rgb *= vBDetail > 0.5 ? 2.0 : 1.0;
  diffuseColor *= btx;
  if (vBSoft < 0.5) {
    vec3 bcid = floor(vBPos - vBNrm * 0.02);
    float bh = fract(sin(dot(bcid, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    diffuseColor.rgb *= 0.985 + 0.03 * bh; // variação quase invisível: não pode desenhar a junção dos blocos
  }
}
`;

function patch(m: THREE.MeshLambertMaterial, tex: THREE.Texture, hq: boolean): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAtlas = { value: tex };
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    sh.fragmentShader = (hq ? '#define BLOCK_HQ\n' : '') + FRAG_HEAD + sh.fragmentShader.replace('#include <color_fragment>', FRAG_BODY).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vBUvMode > 0.5) normal = normalize(vNormal); // plantas: luz de cima dos dois lados')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vBEmit * 1.6;');
  };
  m.customProgramCacheKey = () => 'bloop-blocks-' + (hq ? 'hq' : 'lq') + m.alphaTest;
}

/** recorta o atlas (linhas de baixo para cima) em uma camada por ladrilho */
function tileArray(data: Uint8Array<ArrayBuffer>): THREE.DataArrayTexture {
  const n = ATLAS_COLS * ATLAS_COLS;
  const row = TILE * 4;
  const wide = ATLAS_COLS * row;
  const out = new Uint8Array(n * TILE * row);
  for (let t = 0; t < n; t++) {
    const x0 = (t % ATLAS_COLS) * row;
    const y0 = (ATLAS_COLS - 1 - Math.floor(t / ATLAS_COLS)) * TILE;
    for (let y = 0; y < TILE; y++) {
      const from = (y0 + y) * wide + x0;
      out.set(data.subarray(from, from + row), (t * TILE + y) * row);
    }
  }
  const tex = new THREE.DataArrayTexture(out, TILE, TILE, n);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  return tex;
}

/** hq: textura completa (Médio/Alto); senão amostra reduzida sem derivadas (Mínimo/Baixo) */
export function createBlockMaterials(hq = true): BlockMaterials {
  const atlas = buildAtlas();
  const texture = tileArray(atlas.data as Uint8Array<ArrayBuffer>);
  texture.needsUpdate = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = hq ? 4 : 1;
  const opaque = new THREE.MeshLambertMaterial({ vertexColors: true });
  const cutout = new THREE.MeshLambertMaterial({ vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const glass = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  // a saia macia encosta no chão do motor: puxa um tico para a frente
  opaque.polygonOffset = true;
  opaque.polygonOffsetFactor = -1;
  opaque.polygonOffsetUnits = -1;
  for (const m of [opaque, cutout, glass]) patch(m, texture, hq);
  const list = [opaque, cutout, glass];
  return {
    opaque,
    cutout,
    glass,
    list,
    texture,
    dispose() {
      texture.dispose();
      for (const m of list) m.dispose();
    },
  };
}
