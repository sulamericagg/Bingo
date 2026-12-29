/* ============================================================
 *  NATUREZA — vento no vertex shader (nada na CPU por quadro além
 *  de um uniform de tempo compartilhado), luz de folha (sol atravessando,
 *  brilho leve), recorte que não some ao longe e tingimento seletivo.
 *
 *  O vento é UM campo no mundo: a rajada caminha pelo terreno e empurra
 *  tronco → galho → folha → capim no mesmo sentido, cada um no seu tempo.
 *  Pesos por vértice em aWind (Uint8): x folha treme, y fase do galho,
 *  z galho balança, w = 1 NÃO é folha (ausente = 0,0,0,1 = parado e sem luz atravessando).
 * ============================================================ */
import * as THREE from 'three';
import { natureHit } from './fx';
import { natureAtlas } from './atlas';
import { natureTexture } from './textures';
import { natureTier } from './tier';

/** tempo do vento (s) — um só objeto para todos os materiais; o jogo escreve .value por quadro */
export const windTime = { value: 0 };
/** direção do vento no chão (x, z; norma 1) e força geral (z: 1 = brisa) */
export const windDir = { value: new THREE.Vector3(0.86, 0.51, 1) };

/** quem passa e amassa o mato: até 4 (x, z, raio, altura do pé). raio 0 = livre */
export const naturePush = { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) };
/** marca o corpo i (jogador, bicho, veículo) — capim, samambaia e moita abrem em volta dele */
export function setNaturePush(i: number, x: number, y: number, z: number, r: number): void {
  naturePush.value[i & 3].set(x, z, r, y);
}

/** terra que sobe no pé das pedras (cor linear, w = força): a do chão do jogo. Musgo: cor geral. */
export const natureSoil = { value: new THREE.Vector4(0.15, 0.1, 0.05, 0.8) };
export const natureMoss = { value: new THREE.Color('#5f7a2c') };
/** cor do chão em volta das pedras (areia, barro, relva…) e, se quiser, do musgo */
export function setNatureSoil(soil: THREE.ColorRepresentation, k = 0.8, moss: THREE.ColorRepresentation = '#5f7a2c'): void {
  const c = new THREE.Color(soil);
  natureSoil.value.set(c.r, c.g, c.b, k);
  natureMoss.value.set(moss);
}

export interface WindOpts {
  /** desenha também as pedras (natureBoulder): grão, relevo, musgo e pé que se mistura ao chão */
  rock?: boolean;
  /** balanço do topo: deslocamento = amp · max(0, y - y0)² */
  amp?: number;
  /** altura (local) abaixo da qual nada mexe */
  y0?: number;
  /** tremidinha das folhas (m) acima de y0 + 2 */
  rustle?: number;
  /** multiplica a cor da instância só nos vértices sem saturação (cinza/branco) */
  tintGray?: boolean;
  /** luz "envolvente" (half-Lambert): 0 = Lambert, 0.5 = sombra próprio bem suave */
  wrap?: number;
  /** dois lados sem inverter a normal no verso (cartões de folhas) */
  noFlip?: boolean;
  /** abre caminho para quem passa (ligado sozinho nas plantas baixas tingidas) */
  push?: boolean;
  /** false = não pendura o atlas da natureza no material */
  atlas?: boolean;
  /** vento forte do jogo (opcional): x,z = inclinação na direção do vento (m por m² de altura), y = ganho do balanço */
  gust?: { value: THREE.Vector3 };
}

/** vento em GLSL (compartilhado com o capim): deslocamento horizontal do mundo para um ponto */
export const WIND_GLSL = `
uniform float uWindT;
uniform vec3 uWindD;
/** rajada: frente larga que caminha + turbulência; ~0..1.4 */
float windGust(vec2 p) {
  float a = dot(p, uWindD.xy);
  float b = dot(p, vec2(-uWindD.y, uWindD.x));
  float f = 0.5 + 0.5 * sin(uWindT * 0.9 - a * 0.075 + sin(b * 0.05 + uWindT * 0.21) * 1.4);
  return (0.35 + 0.75 * f * f + 0.2 * sin(uWindT * 2.3 - a * 0.31 + b * 0.17)) * uWindD.z;
}`;

const ROCK_PARS = `
varying vec4 vRp;
varying vec4 vRn;
uniform sampler2D tRock;
uniform vec4 uSoil;
uniform vec3 uMoss;
float rockHt( vec3 q, vec3 bw ) {
  return dot( texture2D( tRock, q.zy ).rgb * bw.x + texture2D( tRock, q.xz + 0.37 ).rgb * bw.y + texture2D( tRock, q.xy + 0.71 ).rgb * bw.z, vec3( 0.333 ) );
}`;
/** grão em três planos (sem emenda nem esticado), musgo por cima com beirada irregular, terra subindo no pé, contorno desfeito no chão */
const ROCK_COLOR = `
if ( vRp.w > 0.5 ) {
  vec3 bw = pow( abs( normalize( vRn.xyz ) ), vec3( 5.0 ) );
  bw /= bw.x + bw.y + bw.z;
  vec3 q = vRp.xyz * 0.62;
  vec3 g1 = texture2D( tRock, q.zy ).rgb * bw.x + texture2D( tRock, q.xz + 0.37 ).rgb * bw.y + texture2D( tRock, q.xy + 0.71 ).rgb * bw.z;
  float g2 = texture2D( tRock, vRp.xz * 0.17 + vRp.y * 0.11 ).g;
  float lum = dot( g1, vec3( 0.333 ) );
  diffuseColor.rgb *= ( 0.42 + 2.1 * lum ) * ( 0.72 + 1.1 * g2 ) * mix( vec3( 1.0 ), g1 / max( lum, 0.02 ), 0.5 );
  float nz = ( lum - 0.22 ) * 2.2 + ( g2 - 0.22 ) * 2.4;
  float ms = smoothstep( 0.42, 0.72, vRn.w + nz * 0.55 );
  diffuseColor.rgb = mix( diffuseColor.rgb, uMoss * ( 0.45 + 2.2 * lum ), ms * 0.9 );
  float hb = vRp.y + nz * 0.13;
  float so = 1.0 - smoothstep( 0.02, 0.42, hb );
  diffuseColor.rgb = mix( diffuseColor.rgb, uSoil.rgb * ( 0.55 + 1.7 * lum ), so * so * uSoil.w );
  if ( hb < 0.035 ) discard;
}`;
const ROCK_BUMP = `
if ( vRp.w > 0.5 ) { // relevo lido ao lado na textura (derivada da cor dá quadradinhos)
  vec3 bw = pow( abs( normalize( vRn.xyz ) ), vec3( 5.0 ) );
  bw /= bw.x + bw.y + bw.z;
  vec3 q = vRp.xyz * 0.62;
  vec3 dqx = dFdx( q );
  vec3 dqy = dFdy( q );
  float h0 = rockHt( q, bw );
  float hx = rockHt( q + dqx, bw ) - h0;
  float hy = rockHt( q + dqy, bw ) - h0;
  vec3 sX = dFdx( - vViewPosition );
  vec3 sY = dFdy( - vViewPosition );
  vec3 r1 = cross( sY, normal );
  vec3 r2 = cross( normal, sX );
  float dt = dot( sX, r1 );
  normal = normalize( abs( dt ) * normal - sign( dt ) * ( hx * r1 + hy * r2 ) * 0.3 );
}`;

/**
 * Aplica vento, luz de folha e (opcionalmente) o tingimento seletivo num material Lambert/Standard/Phong.
 * Sem mapa próprio, o material recebe o atlas da natureza: geometria sem uv cai no branco e fica como era.
 */
export function natureWind(mat: THREE.Material, o: WindOpts = {}): THREE.Material {
  const amp = o.amp ?? 0.0022;
  const y0 = o.y0 ?? 1;
  const rus = o.rustle ?? 0.03;
  const tint = !!o.tintGray;
  const wrap = o.wrap ?? 0;
  const gust = o.gust;
  const rock = !!o.rock;
  const mm = mat as THREE.MeshLambertMaterial;
  const atl = !mm.map && o.atlas !== false;
  if (atl) {
    const A = natureAtlas();
    mm.map = A.map;
    mm.alphaTest = 0.5;
    mm.side = THREE.DoubleSide;
    mm.shadowSide = THREE.DoubleSide;
    if (natureTier() >= 2 && A.normal) {
      mm.normalMap = A.normal;
      mm.normalScale.set(1, 1);
    }
  }
  const noFlip = !!o.noFlip || atl;
  const gloss = natureTier() >= 2;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWindT = windTime;
    sh.uniforms.uWindD = windDir;
    sh.uniforms.uHit = natureHit;
    sh.uniforms.uPush = naturePush;
    if (gust) sh.uniforms.uGust = gust;
    if (rock) {
      sh.uniforms.tRock = { value: natureTexture('stone') };
      sh.uniforms.uSoil = natureSoil;
      sh.uniforms.uMoss = natureMoss;
    }
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeafK;' + (rock ? ROCK_PARS : ''));
    fs = fs.replace(
      '#include <lights_lambert_pars_fragment>',
      THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
        'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
        `float nl = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( ( nl + ${wrap.toFixed(3)} ) / ${(1 + wrap).toFixed(3)} );
	if ( vLeafK > 0.5 ) {
		// sol atravessando a folha: mais forte olhando contra a luz, puxando para o amarelo-verde
		float vb = saturate( dot( geometryViewDir, - directLight.direction ) );
		float tr = 0.22 * saturate( 0.35 - nl ) + 0.85 * vb * vb * vb;
		reflectedLight.directDiffuse += directLight.color * tr * BRDF_Lambert( material.diffuseColor * vec3( 1.25, 1.2, 0.5 ) + material.diffuseColor.g * vec3( 0.16, 0.2, 0.0 ) );
		${gloss ? 'float hs = saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) );\n		reflectedLight.directDiffuse += directLight.color * ( pow( hs, 20.0 ) * ( 0.012 + 0.12 * material.diffuseColor ) );' : ''}
	}`,
      ),
    );
    if (atl)
      fs = fs.replace(
        '#include <map_fragment>',
        `vec4 atl = texture2D( map, vMapUv );
{ // recorte com cobertura constante: a folhagem não "emagrece" nos mipmaps
  vec2 ts = vMapUv * vec2( textureSize( map, 0 ) );
  vec2 tdx = dFdx( ts ); vec2 tdy = dFdy( ts );
  float lv = 0.25 * log2( max( dot( tdx, tdx ) * dot( tdy, tdy ), 1e-6 ) );
  atl.a *= 1.0 + clamp( lv, 0.0, 2.5 ) * 0.25;
  if ( vLeafK > 0.5 ) { // cartão visto de quina some (senão vira um risco)
    vec3 fN = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
    atl.a *= smoothstep( 0.08, 0.42, abs( dot( fN, normalize( vViewPosition ) ) ) );
  }
}
diffuseColor *= atl;`,
      );
    if (rock) fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\n' + ROCK_COLOR).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (gloss ? ROCK_BUMP : ''));
    if (noFlip) fs = fs.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace('tbn[0] *= faceDirection;', '').replace('tbn[1] *= faceDirection;', ''));
    sh.fragmentShader = fs;
    let vs = sh.vertexShader.replace('#include <common>', '#include <common>\n' + WIND_GLSL + '\nuniform vec4 uHit;\nuniform vec4 uPush[4];\nattribute vec4 aWind;\nvarying float vLeafK;' + (rock ? '\nvarying vec4 vRp;\nvarying vec4 vRn;' : '') + (gust ? '\nuniform vec3 uGust;' : ''));
    vs = vs.replace(
      '#include <color_vertex>',
      tint
        ? `#if defined( USE_COLOR )
  vColor = vec3( 1.0 );
  vColor *= color;
  #ifdef USE_INSTANCING_COLOR
  {
    float sat = max(color.r, max(color.g, color.b)) - min(color.r, min(color.g, color.b));
    vColor *= mix(instanceColor.rgb, vec3(1.0), smoothstep(0.03, 0.14, sat));
  }
  #endif
#else
  #include <color_vertex>
#endif`
        : `#if defined( USE_COLOR ) && defined( USE_INSTANCING_COLOR ) && !defined( USE_COLOR_ALPHA )
  // a cor da instância pinta a folha; a casca só clareia/escurece junto
  vColor = color * mix( vec3( dot( instanceColor.rgb, vec3( 0.333 ) ) ), instanceColor.rgb, 1.0 - aWind.w );
#else
  #include <color_vertex>
#endif`,
    );
    sh.vertexShader = vs.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vLeafK = 1.0 - aWind.w;
{
  float still = 1.0;
#ifdef USE_INSTANCING
  mat4 wM = modelMatrix * instanceMatrix;
#else
  mat4 wM = modelMatrix;
#endif
  vec3 ip = wM[3].xyz;
  ${
    rock
      ? `{ // pedra: w = 0,5 (nem folha nem casca), x = musgo; não balança
    float rk = step(0.3, aWind.w) * step(aWind.w, 0.7);
    float sc = length(wM[0].xyz);
    vRp = vec4(transformed * sc, rk);
    // rochedo moldado no terreno (z > 0): y guarda quanto o chão ali está acima/abaixo da origem (−4..4 m)
    if (aWind.z > 0.5) vRp.y -= (aWind.y * 8.0 - 4.0) * sc;
    vRn = vec4(normal, aWind.x * (mat3(wM) * normal).y / max(length(wM[1].xyz), 1e-4));
    vLeafK *= 1.0 - rk;
    still = 1.0 - rk;
  }`
      : ''
  }
  float ph = ip.x * 0.37 + ip.z * 0.29;
  float gu = windGust(ip.xz);
  float h = max(0.0, transformed.y - ${y0.toFixed(3)});
  float w = h * h * ${amp.toFixed(5)};
  float side = sin(uWindT * 1.7 + ph) + 0.35 * sin(uWindT * 4.3 + ph * 2.1);
  // tronco: cede para o lado do vento e volta; galho: atrasa e balança; folha: treme
  vec2 wd = uWindD.xy * (gu * 1.6 + side * 0.45) * w + vec2(-uWindD.y, uWindD.x) * side * w * 0.35;
  ${gust ? 'wd *= 1.0 + uGust.y; wd += uGust.xz * h * h * (0.85 + 0.15 * sin(uWindT * 3.1 + ph));' : ''}
  float bp = aWind.y * 6.2831853 + ph;
  float bs = aWind.z * (0.35 + gu);
  wd += uWindD.xy * bs * (0.05 + 0.055 * sin(uWindT * 2.1 + bp)) ;
  // golpe de machado: a copa da árvore atingida chacoalha
  float hk = uHit.z * (1.0 - smoothstep(0.4, 1.2, length(ip.xz - uHit.xy)));
  wd += vec2(sin(uWindT * 47.0), cos(uWindT * 39.0)) * hk * h * 0.045;
  float r = ${rus.toFixed(4)} * aWind.x * (0.4 + gu);
  vec3 dw = vec3(wd.x, bs * 0.045 * sin(uWindT * 2.6 + bp * 1.7) - dot(wd, wd) * 0.12 / max(h, 0.5), wd.y);
  dw += r * vec3(sin(uWindT * 6.3 + dot(position, vec3(3.1, 1.7, 2.3)) + bp),
                 0.7 * sin(uWindT * 5.1 + dot(position, vec3(1.3, 2.9, 1.1)) + bp),
                 cos(uWindT * 5.7 + dot(position, vec3(2.3, 1.1, 3.7)) + bp));
  ${
    tint || o.push
      ? `for (int i = 0; i < 4; i++) {
    vec4 P = uPush[i];
    if (P.z > 0.0) {
      vec3 wp = (wM * vec4(transformed, 1.0)).xyz;
      vec2 d = wp.xz - P.xy;
      float l = length(d) + 1e-4;
      float k = (1.0 - smoothstep(P.z * 0.35, P.z, l)) * smoothstep(3.0, 1.2, abs(wp.y - P.w)) * min(transformed.y * 1.4, 0.8);
      k = max(k, 0.0);
      dw += vec3(d.x / l * k, -0.45 * k, d.y / l * k);
    }
  }`
      : ''
  }
  // do mundo para o espaço da instância (o vento é o mesmo em árvores giradas)
  mat3 m3 = mat3(wM);
  transformed += still * transpose(m3) * dw / max(dot(m3[0], m3[0]), 1e-6);
}`,
    );
  };
  mat.customProgramCacheKey = () => `nwind6_${amp}_${y0}_${rus}_${tint ? 1 : 0}_${wrap}_${noFlip ? 1 : 0}_${gust ? 1 : 0}_${atl ? 1 : 0}_${gloss ? 1 : 0}_${o.push ? 1 : 0}_${rock ? 1 : 0}`;
  return mat;
}

/** material padrão da vegetação: Lambert com cor por vértice + atlas + vento */
export function natureMat(o: WindOpts = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  natureWind(m, o);
  return m;
}
