/* bancada de testes da comida (só em desenvolvimento): dev-comer.html; window.C controla */
import './posto.css';
import * as THREE from 'three';
import { DRIVERS } from '../../../3d/people/cast';
import * as comer from './comer';
import { Posto } from './parada';

const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
const wrap = document.createElement('div');
wrap.style.cssText = 'position:absolute;inset:0';
document.body.append(R.domElement, wrap);
const sons: string[] = [];
(window as unknown as { C: unknown }).C = {
  THREE, R, comer, sons, wrap,
  /** a parada de mentira, para conferir os botões */
  posto: (slot: object) => new Posto({ drive: {}, renderer: R, wrap, slot, stop: {}, tier: 1, sujo: () => 0, bomba: () => 0, enche: () => 0, guarda: () => 0, sai: () => 0 } as never),
  async abre(quem = 0, tier = 2) {
    R.setSize(innerWidth, innerHeight);
    return ((window as unknown as { c: unknown }).c = await comer.Comer.abre({ renderer: R, tier: tier as 2, look: DRIVERS[quem].look, wrap, som: (n) => sons.push(n), fim: (...a) => console.log('fim', a) }));
  },
};
