/* ============================================================
 *  GARIMPO — prédios e placas da estrada: posto com cobertura e bombas, casa de parada com telha,
 *  varanda, porta e vitrine, e placa verde. Desenho próprio pelas ferramentas de src/3d/model.
 *  Origem no chão, no meio; frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { type Mb, part, type P3 } from '../../../3d/model/mb';
import { S } from '../../../3d/model/mats';

/** bomba de combustível: gabinete, visor, bico no suporte e mangueira */
function pump(b: Mb, x: number, z: number, col: number): void {
  b.at(x, 0.18, z, () => {
    b.use(S.paint, 0xf1efe8).box(0.72, 1.62, 0.46, 0, 0.86, 0, 0.05);
    b.use(S.paint, col).box(0.76, 0.26, 0.5, 0, 1.62, 0, 0.05).box(0.735, 0.32, 0.475, 0, 0.2, 0, 0.03);
    for (const s of [1, -1]) {
      b.use(S.plastic, 0x16181a).box(0.56, 0.42, 0.02, 0, 1.24, s * 0.232, 0.02);
      b.light(0xbfe8c8, 0.35).box(0.4, 0.12, 0.012, 0, 1.34, s * 0.243, 0.006).box(0.4, 0.09, 0.012, 0, 1.18, s * 0.243, 0.006);
      b.fine(() => {
        // bico, punho e mangueira
        b.use(S.plastic, 0x1a1b1d).box(0.13, 0.26, 0.07, s * 0.4, 0.98, s * 0.1, 0.02);
        b.use(S.steel, 0xb9bfc4).tube([[s * 0.43, 1.02, s * 0.1], [s * 0.45, 1.2, s * 0.12], [s * 0.45, 1.27, s * 0.2]], 0.016, 7, 3);
        b.use(S.rubber, 0x141416).tube([[s * 0.42, 0.88, s * 0.1], [s * 0.52, 0.35, s * 0.14], [s * 0.6, 0.3, s * 0.02], [s * 0.5, 1.0, -s * 0.06], [s * 0.34, 1.78, 0]], 0.017, 7, 5);
      });
    }
  });
}
/** posto: ilha, bombas, colunas e cobertura com testeira iluminada */
export function buildPump(): THREE.Group {
  return part((b) => {
    b.use(S.concrete, 0xb9b4a8).box(1.35, 0.2, 4.9, 0, 0.09, 0, 0.06);
    b.use(S.paint, 0xe8b21c);
    for (const z of [2.42, -2.42]) b.box(1.37, 0.12, 0.08, 0, 0.1, z, 0.02);
    pump(b, 0, 1.15, 0x1f8a48);
    pump(b, 0, -1.15, 0x1f8a48);
    // colunas com sapata e proteção listrada
    for (const z of [2.0, -2.0]) {
      b.use(S.paint, 0xf1efe8).lathe([[0.17, 0.15], [0.17, 4.9]], 'y', 0, 0, z, 18);
      b.use(S.paint, 0x1f8a48).lathe([[0.18, 0.2], [0.18, 1.1], [0.172, 1.12]], 'y', 0, 0, z, 18);
    }
    // cobertura: forro, testeira em duas cores, calha
    b.use(S.paintMatte, 0xf3f1ea).box(8.8, 0.12, 6.0, 0, 4.92, 0, 0.02);
    b.use(S.paint, 0xf3f1ea).box(9.1, 0.62, 6.3, 0, 5.22, 0, 0.07);
    b.use(S.paint, 0x1f8a48);
    for (const s of [1, -1]) {
      b.box(9.14, 0.2, 0.05, 0, 5.12, s * 3.14, 0.015).box(0.05, 0.2, 6.34, s * 4.54, 5.12, 0, 0.015);
    }
    b.use(S.paint, 0xf2b20f);
    for (const s of [1, -1]) b.box(9.15, 0.07, 0.055, 0, 5.28, s * 3.142, 0.012).box(0.055, 0.07, 6.35, s * 4.542, 5.28, 0, 0.012);
    for (const x of [-3, 0, 3]) for (const z of [-1.7, 1.7]) {
      b.use(S.steel, 0x9aa0a4).box(1.1, 0.05, 0.34, x, 4.85, z, 0.012);
      b.light(0xfff4d8, 0.55).box(0.98, 0.02, 0.24, x, 4.822, z, 0.004);
    }
    b.fine(() => {
      // balde, extintor e cesto
      b.use(S.paint, 0xc4231c).lathe([[0, 0.2], [0.07, 0.2], [0.07, 0.56], [0.03, 0.62], [0, 0.63]], 'y', 0.45, 0, 2.0, 12);
      b.use(S.plastic, 0x2a5f9e).lathe([[0, 0.2], [0.12, 0.2], [0.15, 0.46], [0.14, 0.46], [0.11, 0.24], [0, 0.24]], 'y', 0.42, 0, -0.1, 14);
    });
  }, 60, 0.12);
}

/** pátio do posto: segunda ilha, totem, loja de conveniência, borracharia, tambores, pneus e calota de óleo */
export function buildTotem(name: string): THREE.Group {
  const g = part((b) => {
    b.use(S.concrete, 0xa39d90).box(2.2, 0.4, 1.0, 0, 0.1, 0, 0.05);
    b.use(S.paint, 0xf1efe8).box(0.34, 9.2, 0.34, -0.75, 4.6, 0, 0.04).box(0.34, 9.2, 0.34, 0.75, 4.6, 0, 0.04);
    b.use(S.paint, 0x1f8a48).box(3.4, 1.5, 0.5, 0, 8.6, 0, 0.12).box(2.7, 0.18, 0.44, 0, 5.05, 0, 0.03);
    b.use(S.paint, 0xf2b20f).box(3.44, 0.14, 0.52, 0, 7.72, 0, 0.03);
    b.use(S.plastic, 0x16181a).box(2.5, 2.2, 0.4, 0, 6.4, 0, 0.05);
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
      b.light([0xffe08a, 0x9ff0b8, 0x9fd8ff][i], 0.7).box(0.9, 0.36, 0.02, 0.6, 7.1 - i * 0.68, s * 0.205, 0.006);
      b.use(S.paint, 0xf1efe8).box(0.95, 0.12, 0.02, -0.55, 7.1 - i * 0.68, s * 0.205, 0.006);
    }
  }, 70, 0.1);
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 220;
  const x = cv.getContext('2d')!;
  x.fillStyle = '#1f8a48';
  x.fillRect(0, 0, 512, 220);
  x.fillStyle = '#fff6dc';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '700 128px Fredoka, system-ui, sans-serif';
  x.fillText(name, 256, 116, 470);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 });
  for (const s of [1, -1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.29), mat);
    m.position.set(0, 8.62, s * 0.256);
    if (s < 0) m.rotation.y = Math.PI;
    m.userData.own = true;
    g.add(m);
  }
  return g;
}
/** borracharia e tralha do pátio: pilhas de pneus, tambores, compressor, engradados */
export function buildClutter(): THREE.Group {
  return part((b) => {
    const tyre = (x: number, y: number, z: number, r = 0.5) => b.use(S.rubber, 0x1b1b1c).lathe([[r * 0.56, 0], [r * 0.9, 0.0], [r, 0.06], [r, 0.2], [r * 0.9, 0.26], [r * 0.56, 0.26], [r * 0.52, 0.13], [r * 0.56, 0]], 'y', x, y, z, 22);
    for (let i = 0; i < 5; i++) tyre(Math.sin(i * 2) * 0.03, i * 0.265, Math.cos(i * 3) * 0.03);
    for (let i = 0; i < 3; i++) tyre(1.15 + Math.sin(i) * 0.03, i * 0.265, 0.1, 0.46);
    tyre(0.6, 0, 1.05, 0.48);
    const drum = (x: number, z: number, c: number) => b.use(S.paint, c).lathe([[0, 0], [0.29, 0], [0.3, 0.02], [0.29, 0.28], [0.305, 0.3], [0.29, 0.32], [0.29, 0.58], [0.305, 0.6], [0.29, 0.62], [0.29, 0.86], [0.3, 0.88], [0.27, 0.88], [0.27, 0.86], [0, 0.86]], 'y', x, 0, z, 20);
    drum(2.5, 0, 0x2a5f9e);
    drum(3.15, 0.1, 0xc4231c);
    drum(2.8, 0.62, 0x2a5f9e);
    b.use(S.paint, 0xe07a2a).lathe([[0, 0], [0.22, 0.03], [0.27, 0.12], [0.27, 1.0], [0.22, 1.09], [0, 1.12]], 'x', 4.0, 0.55, 0.1, 18);
    b.use(S.steel, 0x3a3d40).box(0.4, 0.34, 0.3, 4.5, 0.98, 0.1, 0.04);
    b.use(S.wood, 0x9a7446);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) b.box(0.8, 0.09, 0.03, -1.5 + k * 0.1, 0.08 + i * 0.13 + k * 0.56, 0.3, 0.006).box(0.8, 0.09, 0.03, -1.5 + k * 0.1, 0.08 + i * 0.13 + k * 0.56, -0.2, 0.006).box(0.03, 0.09, 0.5, -1.9 + k * 0.1, 0.08 + i * 0.13 + k * 0.56, 0.05, 0.006).box(0.03, 0.09, 0.5, -1.1 + k * 0.1, 0.08 + i * 0.13 + k * 0.56, 0.05, 0.006);
  }, 50, 0.12);
}

/** casa de parada/cidade: parede rebocada com barra, telhado de barro em duas águas, varanda e letreiro */
export function buildShop(col: number, sign: number): THREE.Group {
  return part((b) => {
    const W = 4;
    const D = 3;
    const H = 3.1;
    // baldrame, paredes, barra pintada
    b.use(S.concrete, 0x9c968a).box(W * 2 + 0.5, 0.26, D * 2 + 0.4, 0, 0.05, 0, 0.03);
    b.use(S.concrete, 0xa7a194).box(W * 2 + 0.3, 0.16, 1.9, 0, 0.08, D + 0.95, 0.03);
    b.use(S.concrete, col).box(W * 2, H, D * 2, 0, H / 2 + 0.1, 0, 0.03);
    b.use(S.concrete, sign).box(W * 2 + 0.03, 0.75, D * 2 + 0.03, 0, 0.5, 0, 0.02);
    // oitões
    b.use(S.concrete, col);
    for (const s of [1, -1]) b.loft([[[s * (W - 0.1), H, D], [s * (W - 0.1), H + 1.45, 0], [s * (W - 0.1), H, -D]], [[s * W, H, D], [s * W, H + 1.45, 0], [s * W, H, -D]]] as P3[][], 20);
    // telhado: duas águas de telha capa-canal (onda de verdade), cumeeira e beiral
    const wave = (u: number, n: number) => 0.045 * Math.abs(Math.cos(u * n * Math.PI));
    const nW = b.lo ? 10 : 88;
    b.use(S.wood, 0xa9502f);
    for (const s of [1, -1])
      b.surf(
        (u, v) => {
          const x = (u * 2 - 1) * (W + 0.45);
          const z = v * (D + 0.75);
          // carreiras de telha em degrau
          const st = b.lo ? 0 : 0.03 * (1 - ((v * 11) % 1));
          return [x, H + 1.62 - z * 0.475 + wave(u, 22) + st, s * z];
        },
        nW, b.lo ? 1 : 22, { two: 0.03, crease: 40, flip: s > 0 },
      );
    b.use(S.wood, 0x96452a).tube([[-W - 0.5, H + 1.66, 0], [W + 0.5, H + 1.66, 0]], 0.11, 10, 1);
    // varanda: telha de zinco inclinada em esteios de madeira
    b.use([0.5, 0.65, 0.2, 0.15], 0x9ba2a6);
    b.surf((u, v) => [(u * 2 - 1) * (W + 0.1), 2.78 - v * 0.42 + (b.lo ? 0 : 0.022 * Math.cos(u * 60 * Math.PI)), D + v * 1.95], b.lo ? 2 : 120, 1, { two: 0.012, crease: 60 });
    b.use(S.wood, 0x5e432c);
    for (const x of [-W + 0.15, -1.25, 1.35, W - 0.15]) b.box(0.13, 2.45, 0.13, x, 1.25, D + 1.75, 0.02);
    b.box(W * 2 + 0.1, 0.13, 0.1, 0, 2.38, D + 1.75, 0.015);
    // porta de enrolar aberta com o escuro de dentro, balcão, prateleira
    b.use(S.concrete, 0x2a221c).box(2.0, 2.3, 0.04, -1.9, 1.28, D + 0.0, 0.0);
    b.use(S.steel, 0x8f979c).box(2.12, 0.34, 0.2, -1.9, 2.42, D + 0.06, 0.05);
    b.use(S.wood, 0x8a6238).box(1.9, 0.08, 0.4, -1.9, 1.02, D + 0.1, 0.015).box(1.8, 0.86, 0.06, -1.9, 0.6, D + 0.18, 0.012);
    b.fine(() => {
      const c = [0xc4231c, 0xf2b20f, 0x2a7fc4, 0x3f9a4a, 0xe07a2a, 0xf1efe8];
      for (let r = 0; r < 2; r++) {
        b.use(S.wood, 0x6d4b2c).box(1.86, 0.03, 0.03, -1.9, 1.52 + r * 0.38, D + 0.035, 0.004);
        for (let i = 0; i < 13; i++) b.use(S.paint, c[(i * 5 + r) % 6]).lathe([[0, 0], [0.045, 0], [0.045, 0.13], [0.02, 0.2], [0, 0.21]], 'y', -2.72 + i * 0.137, 1.535 + r * 0.38, D + 0.04, 8);
      }
    });
    // vitrine com moldura e grade
    b.use(S.wood, 0xf1ece0).box(2.7, 1.3, 0.08, 1.75, 1.62, D + 0.02, 0.02);
    b.use([0.08, 0.9, 0, 0], 0x38505c).box(2.5, 1.1, 0.03, 1.75, 1.62, D + 0.052, 0.004);
    b.use(S.wood, 0xf1ece0);
    for (const x of [0.92, 1.75, 2.58]) b.box(0.05, 1.12, 0.05, x, 1.62, D + 0.06, 0.008);
    b.box(2.6, 0.05, 0.05, 1.75, 1.72, D + 0.06, 0.008).box(2.9, 0.07, 0.24, 1.75, 0.94, D + 0.1, 0.015);
    // janelas do lado e porta dos fundos
    for (const s of [1, -1]) {
      b.use(S.wood, 0xf1ece0).box(0.08, 1.1, 1.3, s * (W + 0.01), 1.6, 0.3, 0.02);
      b.use([0.08, 0.9, 0, 0], 0x38505c).box(0.03, 0.92, 1.12, s * (W + 0.045), 1.6, 0.3, 0.004);
      b.use(S.wood, 0xf1ece0).box(0.04, 0.95, 0.05, s * (W + 0.055), 1.6, 0.3, 0.006);
    }
    b.use(S.wood, 0x4f6f8a).box(0.95, 2.1, 0.07, -1.4, 1.2, -D - 0.02, 0.02);
    // letreiro na testa da varanda
    b.use(S.paint, sign).box(4.4, 0.62, 0.08, 0, 2.86, D + 1.9, 0.03, -0.06);
    b.decal('logoWideW', 3.6, 0.58, 0, 2.86, D + 1.946, 0, -0.06);
    // bancos, mesa, botijão, caixa d'água
    b.use(S.wood, 0x7a5634);
    b.box(1.5, 0.06, 0.32, 1.9, 0.62, D + 0.75, 0.012);
    for (const x of [1.3, 2.5]) b.box(0.07, 0.46, 0.28, x, 0.38, D + 0.75, 0.01);
    b.use(S.paint, 0x2f6fbf).lathe([[0, 0.2], [0.17, 0.2], [0.19, 0.28], [0.19, 0.62], [0.13, 0.74], [0.05, 0.76], [0.05, 0.84], [0, 0.84]], 'y', 3.55, 0, D + 0.4, 16);
    b.use(S.plastic, 0x2f6fbf).lathe([[0, 0], [0.62, 0], [0.7, 0.72], [0.74, 0.74], [0.7, 0.82], [0, 0.95]], 'y', -W - 1.2, 2.6, -1.6, 22);
    b.use(S.wood, 0x5e432c);
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) b.box(0.13, 2.6, 0.13, -W - 1.2 + x, 1.3, -1.6 + z, 0.015);
    b.box(1.4, 0.08, 1.4, -W - 1.2, 2.56, -1.6, 0.012);
    // lâmpada da varanda
    b.light(0xffe0a0, 0.6).lathe([[0, -0.05], [0.05, 0], [0.03, 0.06], [0, 0.07]], 'y', 0, 2.3, D + 1.0, 10);
  }, 60, 0.12);
}

const boards = new Map<string, THREE.Material>();
/** placa verde de rodovia: chapa de canto redondo, filete branco, setas e dois postes */
export function buildSign(lines: string[]): THREE.Group {
  const key = lines.join('|');
  let mat = boards.get(key);
  if (!mat) {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 512;
    const x = cv.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#1c6b3c');
    g.addColorStop(1, '#175c33');
    x.fillStyle = g;
    x.fillRect(0, 0, 1024, 512);
    x.strokeStyle = '#eef2ee';
    x.lineWidth = 14;
    x.beginPath();
    x.roundRect(24, 24, 976, 464, 44);
    x.stroke();
    // poeira e escorrido
    for (let i = 0; i < 70; i++) {
      const px = Math.random() * 1024;
      const w = 4 + Math.random() * 26;
      const q = x.createLinearGradient(0, 0, 0, 200 + Math.random() * 300);
      q.addColorStop(0, 'rgba(90,62,40,.09)');
      q.addColorStop(1, 'rgba(90,62,40,0)');
      x.fillStyle = q;
      x.fillRect(px, 0, w, 512);
    }
    x.fillStyle = '#f3f6f3';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    lines.forEach((l, i) => {
      x.font = `700 ${i === 0 ? 118 : 96}px Fredoka, system-ui, sans-serif`;
      x.fillText(l, 512, (512 / (lines.length + 1)) * (i + 1) + (i === 0 ? -14 : 18), 900);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    mat = new THREE.MeshLambertMaterial({ map: tex });
    boards.set(key, mat);
  }
  const g = part((b) => {
    b.use([0.5, 0.6, 0.12, 0.05], 0x9aa0a4).box(5.1, 2.55, 0.05, 0, 4.3, -0.035, 0.02);
    for (const y of [3.5, 5.1]) b.box(4.9, 0.09, 0.07, 0, y, -0.09, 0.012);
    for (const x of [-1.7, 1.7]) {
      b.use([0.5, 0.6, 0.18, 0.15], 0x868c90).lathe([[0.075, -0.8], [0.075, 5.62], [0.05, 5.66], [0, 5.67]], 'y', x, 0, -0.18, 14);
      b.use(S.concrete, 0xa39d90).lathe([[0.24, -0.5], [0.24, 0.03], [0.1, 0.07]], 'y', x, 0, -0.18, 14);
    }
  }, 70, 0.1);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 2.45), mat);
  board.position.set(0, 4.3, 0.0);
  g.add(board);
  return g;
}
