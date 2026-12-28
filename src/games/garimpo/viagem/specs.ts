/* ============================================================
 *  A GRANDE VIAGEM — números dos veículos (medidas dos modelos em ../models).
 *  Origem do corpo = centro de massa; `off` leva para a origem do modelo (chão, eixo de trás).
 * ============================================================ */
import type { VehSpec, WheelDef } from '../../../3d/vehicle';

const axle = (x: number, y: number, z: number, r: number, steer: number, n: number): WheelDef[] => [
  { x, y, z, r, steer, axle: n, side: 1 },
  { x: -x, y, z, r, steer, axle: n, side: -1 },
];

/** cavalo 6x4 (models/semi.ts): eixos em z 4,3 / 0,65 / −0,65 a partir da origem do modelo */
export const SEMI_COM = { y: 1.08, z: 2.35 };
export const SEMI_SPEC: VehSpec = {
  mass: 9600,
  springMass: 21000,
  dims: [2.5, 2.4, 7],
  wheels: [...axle(1.02, -0.2, 4.3 - SEMI_COM.z, 0.52, 1, 0), ...axle(0.95, -0.2, 0.65 - SEMI_COM.z, 0.52, 0, 1), ...axle(0.95, -0.2, -0.65 - SEMI_COM.z, 0.52, 0, 2)],
  rest: 0.46,
  travel: 0.3,
  sag: 0.1,
  tracked: false,
  steerMax: 0.58,
  force: 118000,
  power: 300000,
  tops: [3.4, 3, 5, 8, 12, 17, 23],
  drive2: [1, 2],
  drive4: [1, 2],
  grip: 1.02,
  belly: [[0.9, -0.55, 3.1], [-0.9, -0.55, 3.1], [0.45, -0.42, -0.4], [-0.45, -0.42, -0.4], [0.45, -0.4, -3.6], [-0.45, -0.4, -3.6], [1.2, 1.9, 2.4], [-1.2, 1.9, 2.4], [1.2, 1.9, 0.4], [-1.2, 1.9, 0.4]],
  rad: 1.4,
  circles: [-2.6, -0.6, 1.4, 2.9],
  tyre: 0.27,
};
/** 5ª roda e altura do pino, a partir da origem do modelo */
export const FIFTH = { y: 1.14, z: 0.35 };

/** prancha de 3 eixos (models/trailers.ts buildLowboy): eixos em z 1 / 0 / −1; pino em z = LOW_LEN */
export const LOW_LEN = 10.2;
export const LOW_COM = { y: 1.0, z: 3.0 };
export const LOW_SPEC: VehSpec = {
  mass: 8200,
  springMass: 26000,
  dims: [2.7, 1.4, 11],
  wheels: [...axle(0.98, -0.12, 1 - LOW_COM.z, 0.4, 0, 1), ...axle(0.98, -0.12, -LOW_COM.z, 0.4, 0, 2), ...axle(0.98, -0.12, -1 - LOW_COM.z, 0.4, 0, 3)],
  rest: 0.5,
  travel: 0.26,
  sag: 0.1,
  tracked: false,
  steerMax: 0,
  force: 0,
  tops: [1, 1, 1, 1, 1, 1, 1],
  drive2: [],
  drive4: [],
  grip: 1,
  belly: [[1.2, -0.5, 1], [-1.2, -0.5, 1], [1.2, -0.5, 4], [-1.2, -0.5, 4], [1.2, -0.45, -4.8], [-1.2, -0.45, -4.8], [1.3, 0, 5], [-1.3, 0, 5], [1.2, 2.2, -2], [-1.2, 2.2, -2]],
  rad: 1.45,
  circles: [-4, -2, 0, 2, 4],
  tyre: 0.27,
};

/** picape 4x4 de apoio (models/pickup.ts, mesma do pátio) */
export const PICK_SPEC: VehSpec = {
  mass: 2100,
  dims: [1.9, 1.5, 5],
  wheels: [...axle(0.86, -0.3, 1.52, 0.44, 1, 0), ...axle(0.86, -0.3, -1.45, 0.44, 0, 1)],
  rest: 0.36,
  travel: 0.3,
  sag: 0.13,
  tracked: false,
  steerMax: 0.55,
  force: 11500,
  power: 95000,
  tops: [5, 5, 9, 13, 18, 23, 28],
  drive2: [1],
  drive4: [0, 1],
  grip: 1,
  belly: [[0.8, -0.35, 2.3], [-0.8, -0.35, 2.3], [0.8, -0.35, -2.3], [-0.8, -0.35, -2.3], [0.7, 0.95, 0.6], [-0.7, 0.95, 0.6], [0.7, 0.95, -0.6], [-0.7, 0.95, -0.6]],
  rad: 1.1,
  circles: [-1.5, 0, 1.5],
  tyre: 0.15,
};

/** basculante 6x4 do pátio (referência dos testes de atoleiro) */
export const TIPPER_SPEC: VehSpec = {
  mass: 9500,
  springMass: 16000,
  dims: [2.5, 3, 8],
  wheels: [...axle(1.08, -0.4, 2.6, 0.56, 1, 0), ...axle(1.08, -0.4, -1.35, 0.56, 0, 1), ...axle(1.08, -0.4, -2.75, 0.56, 0, 2)],
  rest: 0.42,
  travel: 0.32,
  sag: 0.11,
  tracked: false,
  steerMax: 0.5,
  force: 78000,
  power: 210000,
  tops: [4, 4, 7, 10, 14, 18, 22],
  drive2: [1],
  drive4: [1, 2],
  grip: 1,
  belly: [[1, -0.4, 3.7], [-1, -0.4, 3.7], [1, -0.35, -3.9], [-1, -0.35, -3.9], [1.1, 1.8, 2.8], [-1.1, 1.8, 2.8], [1.1, 1.5, -2], [-1.1, 1.5, -2]],
  rad: 1.35,
  circles: [-2.6, -0.6, 1.5, 3.0],
  tyre: 0.26,
};

/** escavadeira de 20 t (models/excavator.ts): roletes em 3 pontos por lado */
export const EXC_SPEC: VehSpec = {
  mass: 19000,
  dims: [2.9, 2.8, 4.4],
  wheels: ([1, -1] as const).flatMap((s) => [0, 1, 2].map((i) => ({ x: s * 1.15, y: -0.5, z: -1.55 + i * 1.55, r: 0.4, steer: 0, axle: i, side: s }) as WheelDef)),
  rest: 0.17,
  travel: 0.15,
  sag: 0.05,
  tracked: true,
  steerMax: 0,
  force: 0,
  tops: [1.7, 1.7],
  drive2: [],
  drive4: [],
  grip: 1,
  belly: [[0.7, -0.55, 1.6], [-0.7, -0.55, 1.6], [0.7, -0.55, -1.6], [-0.7, -0.55, -1.6], [1.2, 1.6, 0.8], [-1.2, 1.6, 0.8], [1.2, 1.4, -1.6], [-1.2, 1.4, -1.6]],
  rad: 1.6,
  circles: [-1, 1],
  tyre: 0.3,
  shoe: 0.78,
};
