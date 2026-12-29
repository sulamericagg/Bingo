/* GENTE REALISTA: ver person.ts (uso), look.ts (quem é), docs/PESSOAS.md (origem e licença). */
export { makePerson, Person, type PersonO } from './person';
export { TIOZAO, type Look } from './look';
export { dropPics, loadPack } from './data';
export { Actor, sitAt, standAt, type Act, type ActO } from './motion';
export { mix, Rig, type HandP, type Metrics, type Pose, type V3 } from './pose';
export { makeArms } from './person';
export { CabArms, type CabSocket } from './cab';
export { DRIVERS, driverById, driverOf, hireable, type Driver } from './cast';
export { portrait } from './portrait';
export { face, myDriver, pickDriver, realCast, walker, type Walker } from './host';
