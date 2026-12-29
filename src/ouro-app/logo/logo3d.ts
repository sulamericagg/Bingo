/* ============================================================
 *  LOGO DO OURO TRUCK EM 3D — alfabeto desenhado aqui (largo, canto cortado, inclinado), ouro polido e aço,
 *  sobre esmalte escuro; a rodovia passa por baixo, sobe pela direita e acaba no Cruzeiro do Sul.
 *  Usada ao vivo na abertura e fotografada para menu, carregamento, ícone e Android (scripts/ouro-app/arte.*).
 *  Unidade: 1 = altura das letras de OURO. Centro em (0, 0), frente para +z.
 * ============================================================ */
import * as THREE from 'three';

type P = [number, number];
interface Letra { w: number; p: P[]; furo?: P[] }
/* contornos numa altura de 100; haste 31, travessa 25, canto cortado a 45 graus */
const LETRAS: Record<string, Letra> = {
  O: { w: 104, p: [[20, 0], [84, 0], [104, 20], [104, 80], [84, 100], [20, 100], [0, 80], [0, 20]], furo: [[39, 25], [65, 25], [73, 33], [73, 67], [65, 75], [39, 75], [31, 67], [31, 33]] },
  U: { w: 104, p: [[20, 0], [84, 0], [104, 20], [104, 100], [73, 100], [73, 33], [65, 25], [39, 25], [31, 33], [31, 100], [0, 100], [0, 20]] },
  R: { w: 104, p: [[0, 0], [31, 0], [31, 33], [50, 33], [69, 0], [105, 0], [84, 37], [102, 55], [102, 82], [84, 100], [0, 100]], furo: [[31, 57], [64, 57], [71, 64], [71, 69], [64, 76], [31, 76]] },
  T: { w: 98, p: [[33.500, 0], [64.500, 0], [64.500, 74], [98, 74], [98, 100], [0, 100], [0, 74], [33.500, 74]] },
  C: { w: 98, p: [[20, 0], [80, 0], [98, 18], [98, 38], [67, 38], [67, 32], [60, 25], [39, 25], [31, 33], [31, 67], [39, 75], [60, 75], [67, 68], [67, 62], [98, 62], [98, 82], [80, 100], [20, 100], [0, 80], [0, 20]] },
  K: { w: 108, p: [[0, 0], [31, 0], [31, 24], [40, 34], [69, 0], [109, 0], [63, 53], [105, 100], [66, 100], [31, 60], [31, 100], [0, 100]] },
};
const TOMBO = 0.17;
const N = 48;

/** estúdio que o metal reflete: céu claro em cima, linha escura no horizonte, chão quente e duas luzes compridas */
export function estudio(r: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  const domo = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; void main(){ vec3 n = normalize(d); float y = n.y;
        vec3 alto = mix(vec3(1.5, 1.42, 1.3), vec3(0.2, 0.24, 0.32), smoothstep(0.1, 0.75, y));
        vec3 baixo = mix(vec3(0.05, 0.035, 0.025), vec3(0.62, 0.42, 0.24), smoothstep(-0.02, -0.55, y));
        vec3 c = mix(baixo, alto, smoothstep(-0.015, 0.035, y));
        c += vec3(7.0, 6.6, 5.8) * smoothstep(0.06, 0.0, abs(y - 0.52 - n.x * 0.12)) * smoothstep(0.95, 0.5, abs(n.x));
        c += vec3(3.4, 3.1, 2.6) * smoothstep(0.1, 0.02, abs(n.x + 0.72)) * smoothstep(0.8, 0.2, abs(y));
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  s.add(domo);
  const g = new THREE.PMREMGenerator(r);
  const t = g.fromScene(s, 0, 0.1, 40).texture;
  g.dispose();
  domo.geometry.dispose();
  domo.material.dispose();
  return t;
}

const forma = (l: Letra, x: number, y: number, k: number): THREE.Shape => {
  const v = ([a, b]: P) => new THREE.Vector2(x + (a * k + b * k * TOMBO) / 100, y + (b * k) / 100);
  const s = new THREE.Shape(l.p.map(v));
  if (l.furo) s.holes.push(new THREE.Path([...l.furo].reverse().map(v)));
  return s;
};
/** a face da frente ganha normal levemente abaulada: o metal pega o degradê do estúdio, e não uma cor só */
function abaula(g: THREE.BufferGeometry, y0: number, y1: number, k: number): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    if (n.getZ(i) < 0.98) continue;
    v.set(p.getX(i) * 0.1, ((p.getY(i) - (y0 + y1) / 2) / (y1 - y0)) * 2 * k + 0.04, 1).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

export interface Logo {
  root: THREE.Group;
  /** faixa de brilho: 0 = fora pela esquerda, 1 = fora pela direita */
  brilho: { value: number };
  /** quanto a rodovia já se estendeu (0..1) */
  estrada: { value: number };
  /** quanto a faixa do meio andou (metros de desenho) */
  anda: { value: number };
  estrelas: THREE.Mesh[];
  dispose(): void;
}

export function logo3d(env: THREE.Texture): Logo {
  const root = new THREE.Group();
  const brilho = { value: 0 };
  const estrada = { value: 1 };
  const anda = { value: 0 };
  const lixo: { dispose(): void }[] = [];
  const metal = (cor: number, rough: number, forca: number, brilha = 1): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ color: cor, metalness: 1, roughness: rough, envMap: env, envMapIntensity: forca });
    m.onBeforeCompile = (s) => {
      s.uniforms.uBr = brilho;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLg;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLg = position.xy;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLg; uniform float uBr;')
        .replace('#include <emissivemap_fragment>', `float fx = vLg.x - vLg.y * 0.45 - mix(-3.4, 3.4, uBr); totalEmissiveRadiance += diffuseColor.rgb * ${brilha.toFixed(2)} * (exp(-fx * fx * 26.0) * 1.5 + exp(-fx * fx * 420.0) * 2.4);`);
    };
    m.customProgramCacheKey = () => `logo-${brilha}`;
    lixo.push(m);
    return m;
  };
  const ouro = metal(0xffb22a, 0.16, 1.25);
  const quina = metal(0xe08a12, 0.24, 1.0, 0.6);
  const aco = metal(0xe9eef4, 0.17, 1.1);
  const quinaAco = metal(0x7f8a96, 0.28, 0.9, 0.6);
  const esmalte = metal(0x0b1a14, 0.3, 0.75, 0);
  esmalte.metalness = 0.55;
  const friso = metal(0xc77a14, 0.26, 1.0, 0.8);

  const linha = (txt: string, x: number, y: number, k: number, vao: number): { s: THREE.Shape[]; fim: number } => {
    const s: THREE.Shape[] = [];
    for (const ch of txt) {
      const l = LETRAS[ch];
      s.push(forma(l, x, y, k));
      x += ((l.w + vao) * k) / 100;
    }
    return { s, fim: x - (vao * k) / 100 };
  };
  const corpo = (s: THREE.Shape[], z: number, prof: number, quinaT: number, cresce: number, m: THREE.Material[], y0: number, y1: number, ab: number): THREE.Mesh => {
    const g = new THREE.ExtrudeGeometry(s, { depth: prof - quinaT, bevelEnabled: true, bevelThickness: quinaT, bevelSize: quinaT, bevelOffset: cresce - quinaT, bevelSegments: 2, curveSegments: 1 });
    abaula(g, y0, y1, ab);
    g.translate(0, 0, z);
    lixo.push(g);
    const o = new THREE.Mesh(g, m);
    root.add(o);
    return o;
  };
  // OURO em cima, TRUCK embaixo, as duas acabando na mesma vertical
  const a = linha('OURO', -2.27, 0.02, 1, 9);
  const kT = 0.7;
  const wT = 5.450 * kT;
  const b = linha('TRUCK', a.fim - wT - 0.16, -0.8, kT, 9);
  corpo(a.s, 0.05, 0.3, 0.042, 0, [ouro, quina], 0.02, 1.02, 0.5);
  corpo(b.s, 0.05, 0.24, 0.03, 0, [aco, quinaAco], -0.8, -0.1, 0.5);
  // placa: um contorno só, em degrau, com os mesmos cantos cortados e o mesmo tombo das letras
  const tb = (x: number, y: number) => new THREE.Vector2(x + y * TOMBO, y);
  const x0 = -2.27, x1 = a.fim, x2 = a.fim - wT - 0.16 + 0.136, c = 0.2;
  const placa = new THREE.Shape([tb(x2, -0.8), tb(x1 + 0.02, -0.8), tb(x1 + 0.02, 0.82), tb(x1 - c, 1.02), tb(x0 + c, 1.02), tb(x0, 0.82), tb(x0, 0.02 + c), tb(x0 + c, 0.02), tb(x2, 0.02)]);
  corpo([placa], -0.14, 0.19, 0.03, 0.1, [esmalte, esmalte], -0.8, 1.02, 0.4);
  corpo([placa], -0.2, 0.19, 0.035, 0.15, [friso, friso], -0.8, 1.02, 0.4);

  /* rodovia: larga embaixo à esquerda, fina no alto à direita */
  const eixo = new THREE.CatmullRomCurve3([[-2.4, -1.4, 0.34], [-1.0, -1.21, 0.24], [0.7, -1.14, 0.08], [1.75, -1.02, -0.06], [2.45, -0.62, -0.2], [2.62, -0.02, -0.32], [2.62, 0.55, -0.42], [2.86, 1.02, -0.52]].map((v) => new THREE.Vector3(...(v as [number, number, number]))), false, 'centripetal');
  const larg = (t: number) => 0.44 * Math.pow(1 - t, 0.9) + 0.03;
  const faixa = (folga: number, z: number, mat: THREE.Material): THREE.Mesh => {
    const p: number[] = [], uv: number[] = [], ix: number[] = [], nn: number[] = [];
    const c = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      eixo.getPoint(t, c);
      eixo.getTangent(t, d);
      const m = Math.hypot(d.x, d.y);
      const w = larg(t) / 2 + folga * (0.35 + 0.65 * (1 - t));
      for (const e of [-1, 1]) {
        p.push(c.x - (d.y / m) * w * e, c.y + (d.x / m) * w * e, c.z + z);
        uv.push(e, t);
        const v = new THREE.Vector3(c.x * 0.08, 0.02 + 0.1 * e - c.y * 0.06, 1).normalize();
        nn.push(v.x, v.y, v.z);
      }
      if (i) ix.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
    g.setIndex(ix);
    lixo.push(g);
    const o = new THREE.Mesh(g, mat);
    root.add(o);
    return o;
  };
  const pista = new THREE.ShaderMaterial({
    uniforms: { uE: estrada, uA: anda, uBr: brilho },
    vertexShader: 'varying vec2 u; varying vec3 q; void main(){ u = uv; q = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 u; varying vec3 q; uniform float uE; uniform float uA; uniform float uBr;
      float h(vec2 p){ return fract(sin(dot(floor(p), vec2(12.98, 78.23))) * 43758.5); }
      void main(){ if (u.y > uE || u.y < 0.05 + u.x * 0.03) discard; float a = abs(u.x); float aa = fwidth(u.x) * 0.8;
        // distância no chão: a pista afina para longe, então o tracejado aperta
        float d = -log(max(1.0 - u.y * 0.93, 0.02)) * 7.2 - uA;
        vec3 c = mix(vec3(0.036, 0.036, 0.04), vec3(0.075, 0.073, 0.074), h(q.xy * 95.0) * 0.55 + 0.45 * smoothstep(0.9, 0.2, abs(a - 0.45)));
        float borda = smoothstep(0.045 + aa, 0.045, abs(a - 0.84));
        float meio = smoothstep(0.065 + aa, 0.065, a) * smoothstep(0.0, fwidth(d) + 0.001, 0.3 - abs(fract(d) - 0.5));
        c = mix(c, vec3(0.86, 0.85, 0.8), borda); c = mix(c, vec3(1.0, 0.56, 0.03), meio);
        float fx = q.x - q.y * 0.45 - mix(-3.4, 3.4, uBr); c += vec3(1.0, 0.85, 0.55) * exp(-fx * fx * 26.0) * 0.16;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  lixo.push(pista);
  const some = (m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
    const f = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      f.call(m, s, r);
      s.uniforms.uE = estrada;
      s.vertexShader = s.vertexShader.replace('varying vec2 vLg;', 'varying vec2 vLg; varying float vT; varying float vLado;').replace('vLg = position.xy;', 'vLg = position.xy; vT = uv.y; vLado = uv.x;');
      s.fragmentShader = s.fragmentShader.replace('varying vec2 vLg;', 'varying vec2 vLg; varying float vT; varying float vLado; uniform float uE;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vT > uE || vT < 0.036 + vLado * 0.032) discard;');
    };
    m.customProgramCacheKey = () => 'logo-estrada';
    return m;
  };
  faixa(0.055, -0.03, some(metal(0xf0a020, 0.2, 1.1)));
  faixa(0, 0, pista);

  /* Cruzeiro do Sul: cinco estrelas, na posição do céu */
  const estrelas: THREE.Mesh[] = [];
  const estrela = (R: number): THREE.BufferGeometry => {
    // cinco pontas facetadas: cada ponta tem um lado claro e um escuro
    const p: number[] = [];
    const v = (i: number, r: number): P => [Math.sin((i * Math.PI) / 5) * r, Math.cos((i * Math.PI) / 5) * r];
    for (let i = 0; i < 10; i++) {
      const [x0, y0] = v(i, i % 2 ? R * 0.46 : R);
      const [x1, y1] = v(i + 1, i % 2 ? R : R * 0.46);
      p.push(0, 0, R * 0.42, x1, y1, 0, x0, y0, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    lixo.push(g);
    return g;
  };
  const luz = metal(0xffc23c, 0.2, 1.5, 1);
  luz.emissive.setHex(0x3a2404);
  for (const [x, y, R] of [[0.04, 0.5, 0.15], [0, -0.45, 0.19], [-0.27, 0.0, 0.16], [0.32, 0.12, 0.13], [0.17, -0.13, 0.08]]) {
    const o = new THREE.Mesh(estrela(R), luz);
    o.position.set(3.2 + x * 0.9 + y * TOMBO, 0.42 + y * 0.9, -0.1);
    estrelas.push(o);
    root.add(o);
  }
  return { root, brilho, estrada, anda, estrelas, dispose: () => lixo.forEach((x) => x.dispose()) };
}
