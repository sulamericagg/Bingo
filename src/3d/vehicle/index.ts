/** Veículo comum: corpo com rodas, chão vivo, composição, guincho (guia: docs/VEICULO.md) */
export { Vehicle, type DriveGround, type DriveInput, type VehSpec, type WheelDef, type WheelHit } from './body';
export { LiveDrive, DeckPlatform, type Platform } from './live';
export { Train, solvePoint, type Link } from './train';
export * from './winch';
export * from './logbridge';
export * from './digger';
export * from './crane';
