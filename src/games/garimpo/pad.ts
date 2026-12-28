/* ============================================================
 *  GARIMPO BRUTO — BASE DAS CONSTRUÇÕES (terreno que se adapta).
 *  Toda construção/máquina fixa assenta numa plataforma: o retângulo da base (girado) fica
 *  PLANO na altura dela e em volta nasce um talude suave (corta o morro de um lado, aterra
 *  do outro) — sem buraco embaixo, sem prédio flutuando nem enterrado.
 *  A base fica TRANCADA (Terrain.lock): pá, caçamba, lâmina e o escorregamento da terra
 *  solta não mexem ali; cavar ao lado deixa um barranco, mas o prédio não fica no ar.
 *  Só altera `h` (obra de verdade: entra no delta do save como qualquer escavação).
 * ============================================================ */
import { CELL, MAT_DIRT, MAT_GRASS, MAT_ROAD, MAT_SAND, N, V, type Terrain } from './terrain';

export interface PadOpts {
  /** altura da plataforma (padrão: média do terreno ORIGINAL embaixo da base) */
  y?: number;
  /** largura do talude em volta (m) */
  skirt?: number;
  /** tranca a base (ninguém cava embaixo) */
  lock?: boolean;
  /** piso batido (cascalho) na base; false = mantém o material */
  floor?: boolean;
  /** nunca abaixo desta altura (beira d'água) */
  minY?: number;
}

const sm = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

/** média do terreno original (h0) embaixo do retângulo girado */
export function padHeight(T: Terrain, x: number, z: number, yaw: number, hx: number, hz: number): number {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  let sum = 0;
  let n = 0;
  for (let a = -2; a <= 2; a++)
    for (let b = -2; b <= 2; b++) {
      const lx = (a / 2) * hx;
      const lz = (b / 2) * hz;
      const k = T.idx(x + c * lx + s * lz, z - s * lx + c * lz);
      sum += T.h0[k];
      n++;
    }
  return sum / n;
}

/**
 * Nivela a base: retângulo de meia-largura hx (lado) × hz (frente), centro (x,z), girado em `yaw`
 * (mesma convenção dos modelos: frente local +z = (sin yaw, cos yaw)). Devolve a altura da plataforma.
 */
export function levelPad(T: Terrain, x: number, z: number, yaw: number, hx: number, hz: number, o: PadOpts = {}): number {
  let y = o.y ?? padHeight(T, x, z, yaw, hx, hz);
  if (o.minY !== undefined && y < o.minY) y = o.minY;
  const skirt = o.skirt ?? 2.5;
  const R = Math.hypot(hx, hz) + skirt + CELL;
  const i0 = Math.max(1, Math.floor((x - R) / CELL));
  const i1 = Math.min(N - 1, Math.ceil((x + R) / CELL));
  const j0 = Math.max(1, Math.floor((z - R) / CELL));
  const j1 = Math.min(N - 1, Math.ceil((z + R) / CELL));
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  let changed = false;
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const dx = i * CELL - x;
      const dz = j * CELL - z;
      // mundo → local (inverso da rotação em y)
      const lx = Math.abs(c * dx - s * dz) - hx;
      const lz = Math.abs(s * dx + c * dz) - hz;
      const d = lx <= 0 && lz <= 0 ? 0 : Math.hypot(Math.max(lx, 0), Math.max(lz, 0));
      if (d >= skirt && d > 0) continue;
      const k = j * V + i;
      const inside = d <= 0;
      // já trancada por outra base: não mexe (duas bases encostadas não brigam)
      if (!inside && T.lock[k]) continue;
      const w = inside ? 1 : sm(1 - d / skirt);
      const nh = T.h[k] + (y - T.h[k]) * w;
      if (Math.abs(nh - T.h[k]) > 0.004) {
        T.h[k] = nh;
        changed = true;
        if (!inside && (T.mat[k] === MAT_GRASS || T.mat[k] === MAT_SAND) && Math.abs(nh - T.h0[k]) > 0.12) T.mat[k] = MAT_DIRT;
      }
      if (inside) {
        if (o.floor !== false && T.mat[k] !== MAT_ROAD) {
          T.mat[k] = MAT_ROAD;
          changed = true;
        }
        if (o.lock !== false) T.lock[k] = 1;
        T.rut[k] = 0;
      }
    }
  if (changed) T.markRect(i0, j0, i1, j1);
  return y;
}

/** destranca uma base (construção removida) */
export function unlockPad(T: Terrain, x: number, z: number, yaw: number, hx: number, hz: number): void {
  const R = Math.hypot(hx, hz) + CELL;
  const i0 = Math.max(0, Math.floor((x - R) / CELL));
  const i1 = Math.min(N, Math.ceil((x + R) / CELL));
  const j0 = Math.max(0, Math.floor((z - R) / CELL));
  const j1 = Math.min(N, Math.ceil((z + R) / CELL));
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const dx = i * CELL - x;
      const dz = j * CELL - z;
      if (Math.abs(c * dx - s * dz) <= hx && Math.abs(s * dx + c * dz) <= hz) T.lock[j * V + i] = 0;
    }
}
