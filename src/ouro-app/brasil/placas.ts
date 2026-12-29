/* ============================================================
 *  PLACAS DE RODOVIA — padrão brasileiro: fundo verde, letra e tarja brancas, escudo da BR, seta e a
 *  distância de verdade; amarela de advertência com texto. Refletem o farol. Texturas poucas e reaproveitadas.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import { geom } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';
import { retro } from '../../3d/road/retro';

export interface Linha {
  t: string;
  /** à direita: "142 km" */
  km?: string;
  seta?: '↑' | '→' | '←';
}
export interface Placa {
  linhas: Linha[];
  br?: string;
  /** azul = serviço; marrom = atrativo; amarela = advertência */
  cor?: 'verde' | 'azul' | 'marrom' | 'amarela' | 'branca';
  /** aviso escrito: linhas no meio */
  meio?: boolean;
  /** tarja azul em cima, com este texto */
  topo?: string;
}
const COR = { verde: '#0c5a35', azul: '#24497f', marrom: '#5f3b22', amarela: '#d9a21c', branca: '#eceae3' };
const PX = 112;
const FONTE = '"Highway Gothic", Fredoka, system-ui, sans-serif';
interface Feita {
  mat: THREE.Material;
  tex: THREE.Texture;
  w: number;
  h: number;
  t: number;
}
const feitas = new Map<string, Feita>();
let vez = 0;
/** escudo de rodovia: borda preta, fundo branco */
function escudo(x: CanvasRenderingContext2D, cx: number, cy: number, br: string): void {
  x.save();
  x.translate(cx, cy);
  x.beginPath();
  x.moveTo(-46, -46);
  x.quadraticCurveTo(0, -60, 46, -46);
  x.quadraticCurveTo(58, 8, 0, 56);
  x.quadraticCurveTo(-58, 8, -46, -46);
  x.closePath();
  x.fillStyle = '#f2f1ec';
  x.fill();
  x.lineWidth = 6;
  x.strokeStyle = '#111';
  x.stroke();
  const [a, b] = br.split('-');
  x.fillStyle = '#111';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `700 25px ${FONTE}`;
  x.fillText(a, 0, -30);
  x.fillRect(-40, -15, 80, 4);
  x.font = `700 42px ${FONTE}`;
  x.fillText(b ?? '', 0, 11);
  x.restore();
}
function seta(x: CanvasRenderingContext2D, cx: number, cy: number, d: string): void {
  x.save();
  x.translate(cx, cy);
  x.rotate(d === '→' ? Math.PI / 2 : d === '←' ? -Math.PI / 2 : 0);
  x.beginPath();
  for (const [a, b] of [[0, -38], [30, -4], [10, -4], [10, 38], [-10, 38], [-10, -4], [-30, -4]]) x.lineTo(a, b);
  x.closePath();
  x.fill();
  x.restore();
}
export function pinta(p: Placa): Feita {
  const key = JSON.stringify(p);
  let f = feitas.get(key);
  if (f) {
    f.t = ++vez;
    return f;
  }
  const c = document.createElement('canvas');
  const x = c.getContext('2d')!;
  const fonte = `600 74px ${FONTE}`;
  x.font = fonte;
  const eb = p.br ? 128 : 0;
  let W = 0;
  for (const l of p.linhas) W = Math.max(W, x.measureText(l.t).width + (l.km ? x.measureText(l.km).width + 60 : 0) + (l.seta ? 90 : 0));
  if (p.topo) W = Math.max(W, x.measureText(p.topo).width);
  c.width = Math.ceil(W + eb + 90);
  const tarja = p.topo ? PX + 14 : 0;
  c.height = Math.max(p.br ? 176 : 0, p.linhas.length * PX + 44) + tarja;
  const tinta = p.cor === 'amarela' || p.cor === 'branca' ? '#17171a' : '#f2f1ec';
  x.fillStyle = COR[p.cor ?? 'verde'];
  x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = tinta;
  x.lineWidth = 7;
  x.beginPath();
  x.roundRect(13, 13, c.width - 26, c.height - 26, 24);
  x.stroke();
  if (p.br) escudo(x, 92, c.height / 2, p.br);
  x.textBaseline = 'middle';
  if (p.topo) {
    x.fillStyle = COR.azul;
    x.beginPath();
    x.roundRect(17, 17, c.width - 34, tarja - 8, [20, 20, 0, 0]);
    x.fill();
    x.fillStyle = '#f2f1ec';
    x.textAlign = 'center';
    x.font = fonte;
    x.fillText(p.topo, c.width / 2, tarja / 2 + 14);
  }
  p.linhas.forEach((l, i) => {
    const y = (c.height + tarja) / 2 + (i - (p.linhas.length - 1) / 2) * PX + 4;
    let x0 = eb + 44;
    x.font = fonte;
    x.fillStyle = tinta;
    if (p.meio) {
      x.textAlign = 'center';
      x.fillText(l.t, c.width / 2, y);
      return;
    }
    if (l.seta && l.seta !== '→') (seta(x, x0 + 30, y - 2, l.seta), (x0 += 84));
    x.textAlign = 'left';
    x.fillText(l.t, x0, y);
    x.textAlign = 'right';
    if (l.km) x.fillText(l.km, c.width - 44, y);
    if (l.seta === '→') seta(x, c.width - 80, y - 2, l.seta);
  });
  // poeira de beira de estrada, escorrida
  for (let i = 0; i < 26; i++) {
    const q = x.createLinearGradient(0, 0, 0, c.height);
    q.addColorStop(0, 'rgba(110,80,52,.13)');
    q.addColorStop(1, 'rgba(110,80,52,.02)');
    x.fillStyle = q;
    x.fillRect((((i * 137.5) % 100) / 100) * c.width, 0, 5 + (i % 5) * 7, c.height);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  f = { mat: retro(new THREE.MeshLambertMaterial({ map: tex })), tex, w: c.width / 176, h: c.height / 176, t: ++vez };
  feitas.set(key, f);
  // as mais velhas já ficaram para trás na estrada
  if (feitas.size > 40) {
    const [k, v] = [...feitas].reduce((a, b) => (b[1].t < a[1].t ? b : a));
    feitas.delete(k);
    v.tex.dispose();
    v.mat.dispose();
  }
  return f;
}
/** placa em pé: painel, costas de alumínio e dois postes. Frente em +z, pé no chão */
export function placa(p: Placa, escala = 1): THREE.Group {
  const f = pinta(p);
  const w = f.w * escala;
  const h = f.h * escala;
  const y = 2.1 + h / 2;
  const G = new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), f.mat);
  m.position.set(0, y, 0.03);
  const v = new THREE.Mesh(
    geom((b) => {
      b.use([0.5, 0.6, 0.12, 0.08], 0x8b9195).box(w + 0.02, h + 0.02, 0.03, 0, y, 0.005, 0.01);
      b.use(S.steel, 0x7f868a);
      for (const q of [0.28, -0.28]) b.box(w - 0.1, 0.08, 0.05, 0, y + q * h, -0.04, 0.01);
      const alto = y + h * 0.42;
      b.use(S.wood, 0x77716a);
      for (const s of [1, -1]) b.box(0.13, alto + 0.6, 0.13, s * Math.max(0.5, w * 0.32), (alto - 0.6) / 2, -0.12, 0.015);
    }),
    solidMat(),
  );
  m.userData.own = v.userData.own = true;
  G.add(m, v);
  return G;
}

/* ---- advertência (losango amarelo) e regulamentação (disco branco de aro vermelho) ---- */
export type Aviso = 'esq' | 'dir' | 'desce' | 'sobe' | 'boi' | 'bicho' | 'obra' | 'ponte' | 'ladeira' | 'gente' | 'chevronE' | 'chevronD' | 'naoPassa' | 'passa' | 'pare' | 'pref' | 'vel' | 'altura';
const DESENHO: Record<Exclude<Aviso, 'chevronE' | 'chevronD' | 'naoPassa' | 'passa' | 'pare' | 'pref' | 'vel' | 'altura'>, (x: CanvasRenderingContext2D) => void> = {
  esq: (x) => curva(x, -1),
  dir: (x) => curva(x, 1),
  desce: (x) => ladeira(x, 1),
  sobe: (x) => ladeira(x, -1),
  ladeira: (x) => ladeira(x, 1),
  boi: (x) => bicho(x, 1),
  bicho: (x) => bicho(x, 0),
  obra(x) {
    // homem com pá no monte
    x.beginPath();
    x.arc(-8, -44, 11, 0, 7);
    x.fill();
    traco(x, [[-8, -30], [-2, 4], [-22, 46]], 15);
    traco(x, [[-2, 4], [14, 44]], 13);
    traco(x, [[-6, -24], [22, -4], [38, 18]], 8);
    x.beginPath();
    x.moveTo(24, 48);
    x.quadraticCurveTo(44, 12, 64, 48);
    x.fill();
  },
  ponte(x) {
    traco(x, [[-26, -52], [-14, -30], [-14, 30], [-26, 52]], 11);
    traco(x, [[26, -52], [14, -30], [14, 30], [26, 52]], 11);
  },
  gente(x) {
    x.beginPath();
    x.arc(0, -44, 11, 0, 7);
    x.fill();
    traco(x, [[0, -30], [2, 4], [-16, 48]], 15);
    traco(x, [[2, 4], [20, 46]], 13);
    traco(x, [[-22, 0], [0, -22], [22, 2]], 8);
  },
};
function traco(x: CanvasRenderingContext2D, p: [number, number][], w: number): void {
  x.lineWidth = w;
  x.lineCap = x.lineJoin = 'round';
  x.beginPath();
  for (const [a, b] of p) x.lineTo(a, b);
  x.stroke();
}
function curva(x: CanvasRenderingContext2D, k: number): void {
  x.lineWidth = 17;
  x.beginPath();
  x.moveTo(-k * 18, 54);
  x.lineTo(-k * 18, 6);
  x.quadraticCurveTo(-k * 16, -28, k * 14, -32);
  x.stroke();
  x.beginPath();
  x.moveTo(k * 50, -34);
  x.lineTo(k * 10, -60);
  x.lineTo(k * 12, -6);
  x.fill();
}
function ladeira(x: CanvasRenderingContext2D, k: number): void {
  x.beginPath();
  x.moveTo(-60, k > 0 ? -6 : 44);
  x.lineTo(60, 44);
  x.lineTo(k > 0 ? -60 : 60, k > 0 ? 44 : -6);
  x.fill();
  x.save();
  x.translate(0, k > 0 ? -2 : -2);
  x.rotate(0.4 * k);
  x.fillRect(-34, -30, 44, 24);
  x.fillRect(13, -24, 20, 18);
  for (const q of [-24, -6, 22]) (x.beginPath(), x.arc(q, -2, 7, 0, 7), x.fill());
  x.restore();
}
function bicho(x: CanvasRenderingContext2D, boi: number): void {
  x.beginPath();
  x.ellipse(-4, -8, 38, boi ? 20 : 15, 0, 0, 7);
  x.fill();
  for (const q of [-32, -20, 14, 25]) x.fillRect(q, 0, 8, boi ? 38 : 34);
  traco(x, [[28, -16], [boi ? 50 : 42, boi ? -14 : -38]], boi ? 20 : 12);
  if (boi) traco(x, [[44, -26], [58, -34]], 5);
  traco(x, [[-40, -14], [-48, 14]], 5);
}
/** bastão de pare e siga na mão do sinaleiro da obra */
export function bastao(pare: boolean): THREE.Group {
  const G = new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), pintura(pare ? 'pare' : 'siga', (x) => {
    x.fillStyle = pare ? '#a8302a' : '#2f6b41';
    x.beginPath();
    for (let i = 0; i < 8; i++) x.lineTo(Math.cos((i + 0.5) * Math.PI / 4) * 78, Math.sin((i + 0.5) * Math.PI / 4) * 78);
    x.fill();
    x.fillStyle = '#efede6';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `700 46px ${FONTE}`;
    x.fillText(pare ? t('otapp.pare', 'PARE') : t('otapp.siga', 'SIGA'), 0, 4, 136);
  }));
  m.position.set(0, 2.05, 0.035);
  m.userData.own = true;
  const p = new THREE.Mesh(geom((b) => b.use(S.wood, 0x8a8074).cyl(0.018, 2.3, 'y', 0, 1.15, 0, 6, 0.005)), solidMat());
  p.userData.own = true;
  G.add(m, p);
  return G;
}
/** proibido ultrapassar: disco branco de aro vermelho, dois carros de traseira lado a lado e a tarja; sem tarja, liberado */
function regra(x: CanvasRenderingContext2D, nao: boolean): void {
  x.fillStyle = '#efede6';
  x.beginPath();
  x.arc(0, 0, 77, 0, 7);
  x.fill();
  for (const [q, c] of [[-26, nao ? '#a8302a' : '#17171a'], [26, '#17171a']] as const) {
    x.fillStyle = c;
    x.beginPath();
    x.roundRect(q - 20, -4, 40, 22, 5);
    x.fill();
    x.beginPath();
    x.moveTo(q - 16, -3);
    x.lineTo(q - 11, -20);
    x.lineTo(q + 11, -20);
    x.lineTo(q + 16, -3);
    x.fill();
    x.fillRect(q - 18, 16, 9, 10);
    x.fillRect(q + 9, 16, 9, 10);
  }
  x.strokeStyle = nao ? '#a8302a' : '#17171a';
  x.lineWidth = nao ? 15 : 8;
  x.beginPath();
  x.arc(0, 0, 67, 0, 7);
  x.stroke();
  if (nao) (x.beginPath(), x.moveTo(-47, -47), x.lineTo(47, 47), x.stroke());
}
const avisos = new Map<string, { tex: THREE.Texture; mat: THREE.Material }>();
/** desenho num quadrado de 160 px, recortado na forma da placa */
function pintura(chave: string, faz: (x: CanvasRenderingContext2D) => void): THREE.Material {
  let q = avisos.get(chave);
  if (!q) {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const x = c.getContext('2d')!;
    x.translate(80, 80);
    faz(x);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    avisos.set(chave, (q = { tex, mat: retro(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5 })) }));
  }
  return q.mat;
}
/** placa pequena num poste de madeira tratada; `v` = limite embaixo do losango. Frente em +z */
export function aviso(tipo: Aviso, v = 0): THREE.Group {
  const G = new THREE.Group();
  const chapa = (chave: string, faz: (x: CanvasRenderingContext2D) => void, lado: number, y: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(lado, lado), pintura(chave, faz));
    m.position.set(0, y, 0.04);
    m.userData.own = true;
    G.add(m);
  };
  if (tipo === 'pare' || tipo === 'pref' || tipo === 'vel' || tipo === 'altura') {
    const oct = Array.from({ length: 8 }, (_, i) => [Math.cos(((i + 0.5) * Math.PI) / 4) * 80, Math.sin(((i + 0.5) * Math.PI) / 4) * 80]);
    const forma = (x: CanvasRenderingContext2D, k: number) => {
      x.beginPath();
      if (tipo === 'pare') for (const [a, c] of oct) x.lineTo(a * k, c * k);
      else if (tipo === 'pref') for (const [a, c] of [[-80, -62], [80, -62], [0, 76]]) x.lineTo(a * k, -8 * (1 - k) + c * k);
      else x.arc(0, 0, 78 * k, 0, 7);
      x.closePath();
      x.fill();
    };
    chapa(`${tipo}${v}`, (x) => {
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = tipo === 'pare' ? '#efede6' : '#a8302a';
      forma(x, 1);
      x.fillStyle = tipo === 'pare' ? '#a8302a' : '#efede6';
      forma(x, tipo === 'pare' ? 0.93 : tipo === 'pref' ? 0.68 : 0.78);
      x.fillStyle = tipo === 'pare' ? '#efede6' : '#17171a';
      if (tipo === 'pare') (x.font = `800 50px ${FONTE}`), x.fillText('PARE', 0, 4);
      if (tipo === 'vel') (x.font = `700 78px ${FONTE}`), x.fillText(String(v), 0, 6);
      if (tipo === 'altura') {
        x.font = `700 42px ${FONTE}`;
        x.fillText(`${(v / 10).toFixed(1).replace('.', ',')} m`, 0, 3);
        for (const k of [1, -1]) {
          x.beginPath();
          for (const [a, c] of [[-13, 50], [13, 50], [0, 27]]) x.lineTo(a, c * k);
          x.fill();
        }
      }
    }, 1.15, 2.6);
    const p = new THREE.Mesh(geom((b) => {
      b.use(S.wood, 0x8a8074).box(0.09, 3.4, 0.09, 0, 1.3, -0.06, 0.01);
      b.use([0.5, 0.6, 0.12, 0.08], 0x8b9195).box(0.5, 0.5, 0.02, 0, 2.6, 0.012, 0.004);
    }, 1), solidMat());
    p.userData.own = true;
    G.add(p);
    return G;
  }
  const ch = tipo === 'chevronE' || tipo === 'chevronD';
  const reg = tipo === 'naoPassa' || tipo === 'passa';
  if (reg) chapa(tipo, (x) => regra(x, tipo === 'naoPassa'), 1.2, 2.6);
  else if (ch)
    chapa(tipo, (x) => {
      x.fillStyle = '#d9a21c';
      x.fillRect(-56, -78, 112, 156);
      x.fillStyle = '#17171a';
      const k = tipo === 'chevronE' ? -1 : 1;
      x.beginPath();
      for (const [a, b] of [[-34, -70], [6, -70], [44, 0], [6, 70], [-34, 70], [4, 0]]) x.lineTo(a * k, b);
      x.fill();
    }, 1.05, 1.25);
  else
    chapa(tipo, (x) => {
      x.save();
      x.rotate(Math.PI / 4);
      x.fillStyle = '#d9a21c';
      x.beginPath();
      x.roundRect(-55, -55, 110, 110, 9);
      x.fill();
      x.strokeStyle = '#17171a';
      x.lineWidth = 4;
      x.beginPath();
      x.roundRect(-49, -49, 98, 98, 6);
      x.stroke();
      x.restore();
      x.fillStyle = x.strokeStyle = '#17171a';
      x.scale(0.62, 0.62);
      DESENHO[tipo](x);
    }, 1.75, 2.75);
  if (v)
    chapa(`v${v}`, (x) => {
      x.fillStyle = '#efede6';
      x.beginPath();
      x.arc(0, 0, 77, 0, 7);
      x.fill();
      x.strokeStyle = '#a8302a';
      x.lineWidth = 17;
      x.beginPath();
      x.arc(0, 0, 66, 0, 7);
      x.stroke();
      x.fillStyle = '#17171a';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = `700 72px ${FONTE}`;
      x.fillText(String(v), 0, 5);
    }, 0.95, 1.55);
  const alto = ch ? 1.75 : reg ? 3.05 : 3.35;
  const p = new THREE.Mesh(geom((b) => {
    b.use(S.wood, 0x8a8074).box(0.1, alto + 0.6, 0.1, 0, (alto - 0.6) / 2, -0.06, 0.012);
    b.use([0.5, 0.6, 0.12, 0.08], 0x8b9195);
    if (reg) b.cyl(0.58, 0.02, 'z', 0, 2.6, 0.015, b.lo ? 14 : 26, 0.004);
    else if (!ch) b.at(0, 2.75, 0.015, () => b.box(1.18, 1.18, 0.02, 0, 0, 0, 0.004), 0, 0, Math.PI / 4);
  }), solidMat());
  p.userData.own = true;
  G.add(p);
  return G;
}
