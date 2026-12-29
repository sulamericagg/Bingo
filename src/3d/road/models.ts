/* ============================================================
 *  GARIMPO — prédios e placas da estrada: posto com cobertura e bombas, casa de parada com telha,
 *  varanda, porta e vitrine, e placa verde. Desenho próprio pelas ferramentas de src/3d/model.
 *  Origem no chão, no meio; frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { type Mb, part, type P3, rpoly } from '../model/mb';
import { S } from '../model/mats';

/** bomba de combustível virada para as duas pistas (±x): gabinete de quina redonda, visor, dois bicos e mangueira no braço */
function pump(b: Mb, z: number, col: number): void {
  b.at(0, 0.18, z, () => {
    const n = b.far ? 1 : b.lo ? 3 : 6;
    b.use(S.iron, 0x2b2f33).box(0.5, 0.1, 1.0, 0, 0.05, 0, 0);
    b.use(S.paint, 0xf1efe8).plate(rpoly([[-0.5, 0.08, 0.04], [0.5, 0.08, 0.04], [0.5, 1.98, 0.16], [-0.5, 1.98, 0.16]], 0.1, n), 0.5, 0, 0, 0, 0.04);
    b.use(S.paint, col).plate(rpoly([[-0.52, 1.66, 0.04], [0.52, 1.66, 0.04], [0.52, 2.0, 0.17], [-0.52, 2.0, 0.17]], 0.1, n), 0.54, 0, 0, 0, 0.04).plate(rpoly([[-0.51, 0.1], [0.51, 0.1], [0.51, 0.4], [-0.51, 0.4]], 0.02, 1), 0.52, 0, 0, 0, 0);
    b.both(() => {
      b.use(S.plastic, 0x16181a).box(0.03, 0.6, 0.74, 0.252, 1.29, 0, b.lo ? 0 : 0.012);
      if (b.far) return;
      // teclado, porta de serviço e tranca
      b.use(S.plastic, 0x2a2e31).box(0.02, 0.2, 0.3, 0.255, 0.82, 0, 0).use(S.rubber, 0x1b1d1f).box(0.006, 0.02, 0.9, 0.262, 0.66, 0, 0);
      for (const q of [1, -1]) {
        // coldre, bico com gatilho, mangueira que sobe até o braço
        b.use(S.plastic, 0x1a1c1e).box(0.12, 0.34, 0.12, 0.2, 1.0, q * 0.56, b.lo ? 0 : 0.02);
        b.use(S.plastic, q > 0 ? 0xe8a81c : 0xc4281c).box(0.07, 0.2, 0.07, 0.3, 1.12, q * 0.57, 0, 0, 0, 0.3);
        b.use(S.steel, 0xb9bfc4).tube([[0.29, 1.02, q * 0.57], [0.25, 0.88, q * 0.57], [0.2, 0.82, q * 0.57]], 0.016, b.lo ? 5 : 8, 2);
        b.use(S.rubber, 0x141416).tube([[0.33, 1.2, q * 0.57], [0.42, 0.95, q * 0.6], [0.44, 0.42, q * 0.6], [0.4, 0.3, q * 0.55], [0.33, 0.5, q * 0.52], [0.24, 1.9, q * 0.44]], 0.02, b.lo ? 5 : 8, b.lo ? 3 : 6);
      }
    });
  });
}
/** posto: ilha, bombas, colunas e cobertura com testeira iluminada */
export function buildPump(): THREE.Group {
  return part((b) => {
    b.use(S.concrete, 0xb9b4a8).plan(rpoly([[-0.68, -2.45], [0.68, -2.45], [0.68, 2.45], [-0.68, 2.45]], 0.5, b.lo ? 4 : 8), 0.2, 0, 0.09, 0, 0.02);
    b.use(S.paint, 0xe8b21c);
    for (const z of [2.3, -2.3]) for (const x of [0.42, -0.42]) b.cyl(0.05, 0.8, 'y', x, 0.55, z, b.lo ? 16 : 12, 0);
    pump(b, 1.15, 0x1f8a48);
    pump(b, -1.15, 0x1f8a48);
    // colunas com sapata e proteção listrada
    for (const z of [2.0, -2.0]) {
      b.use(S.paint, 0xf1efe8).lathe([[0.17, 0.15], [0.17, 4.9]], 'y', 0, 0, z, 18);
      b.use(S.paint, 0x1f8a48).lathe([[0.18, 0.2], [0.18, 1.1], [0.172, 1.12]], 'y', 0, 0, z, 18);
    }
    // cobertura: forro, testeira em duas cores, calha
    b.use(S.paintMatte, 0xf3f1ea).box(10.4, 0.12, 9.1, 0, 4.92, 0, 0.02);
    // testeira de quina redonda
    const T = (d: number) => rpoly([[-5.4 - d, -4.68 - d], [5.4 + d, -4.68 - d], [5.4 + d, 4.68 + d], [-5.4 - d, 4.68 + d]], 0.7, b.far ? 1 : b.lo ? 4 : 8);
    b.use(S.paint, 0xf3f1ea).plan(T(0), 0.78, 0, 5.3, 0, b.lo ? 0 : 0.04);
    b.use(S.paint, 0x1f8a48).plan(T(0.03), 0.44, 0, 5.42, 0, 0);
    b.use(S.paint, 0xf2b20f).plan(T(0.035), 0.09, 0, 5.12, 0, 0);
    for (const x of [-3.6, 0, 3.6]) for (const z of [-3, 0, 3]) {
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
/** totem do posto: lâmina de quina redonda com moldura; marca e preços entram por `placaPrecos` (posto.ts), na hora de montar */
export function buildTotem(): THREE.Group {
  return part((b) => {
    const n = b.far ? 1 : b.lo ? 4 : 9;
    b.use(S.concrete, 0xa39d90).plan(rpoly([[-1.5, -0.6], [1.5, -0.6], [1.5, 0.6], [-1.5, 0.6]], 0.3, n), 0.4, 0, 0.1, 0, 0.03);
    b.use(S.paint, 0xe9ebe6).face(rpoly([[-1.62, 0.3, 0.05], [1.62, 0.3, 0.05], [1.62, 9.3, 0.5], [-1.62, 9.3, 0.5]], 0.3, n), 0.5, 0, 0, 0, b.lo ? 0 : 0.05);
    b.use(S.paint, 0x1f7a44).face(rpoly([[-1.68, 7.86, 0.08], [1.68, 7.86, 0.08], [1.68, 9.36, 0.54], [-1.68, 9.36, 0.54]], 0.3, n), 0.515, 0, 0, 0, 0).face(rpoly([[-1.66, 0.3], [1.66, 0.3], [1.66, 1.5], [-1.66, 1.5]], 0.03, 2), 0.53, 0, 0, 0, 0);
    b.use(S.paint, 0xf2b20f).box(3.38, 0.1, 0.54, 0, 7.8, 0, 0).box(3.34, 0.08, 0.54, 0, 1.54, 0, 0);
    b.use(S.plastic, 0x111416).box(3.0, 3.04, 0.515, 0, 6.2, 0, 0);
    if (!b.far) for (const s of [1, -1]) {
      b.use(S.steel, 0xb4b9bc).box(3.06, 0.05, 0.03, 0, 7.72, s * 0.262, 0).box(3.06, 0.05, 0.03, 0, 4.68, s * 0.262, 0).box(0.05, 3.04, 0.03, 1.5, 6.2, s * 0.262, 0).box(0.05, 3.04, 0.03, -1.5, 6.2, s * 0.262, 0);
      // canteiro de luz no pé
      b.light(0xfff0cc, 0.6).box(0.3, 0.06, 0.1, 0.8, 0.36, s * 0.42, 0).box(0.3, 0.06, 0.1, -0.8, 0.36, s * 0.42, 0);
    }
  }, 70, 0.1);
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
