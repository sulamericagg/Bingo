/* bancada do acampamento (só em desenvolvimento): a estrada e o posto de verdade, o caminhão já parado. window.A controla */
import * as THREE from 'three';
import { LOOK_GOLD } from '../../../3d/vehicle/custom/look';
import { Drive } from '../drive';
import type { Job } from '../freight';
import { Posto } from './parada';

(window as unknown as { A: unknown }).A = {
  async abre(cargo = 'graos', hora = 16, tier = 1, off = 11) {
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0';
    document.body.append(r.domElement, wrap);
    const d = new Drive(r, { ...LOOK_GOLD, body: '#1c5fb8' }, tier as 1);
    const job = { id: 1, seed: 7, km: 14, from: 0, to: 2, cargo, hour: hora, sky: 'clear', pay: 1 } as unknown as Job;
    // primeira volta só para saber onde fica o posto
    await d.open(job, 400, async () => {});
    const st = d.road.stops.find((q) => q.kind === 'station')!;
    await d.open(job, st.s, async () => {});
    d.rig.placeAt(st.s + 4, st.side * off);
    d.ctl.brake = 1;
    for (let i = 0; i < 40; i++) d.step(1 / 60);
    d.pose(1 / 60, true);
    const slot = { money: 5000, corpo: { e: 0.4, s: 0.4 } };
    const posto = new Posto({ drive: d, renderer: r, wrap, slot, stop: st, tier: tier as 1, sujo: () => 0, bomba: () => 0, enche: () => 0, guarda: () => 0, sai: () => 0 } as never);
    const passo = (s: number, n = 30): void => {
      for (let i = 0; i < s * n; i++) (d.step(1 / n), posto.passo(1 / n), d.pose(1 / n));
    };
    const pinta = (): void => {
      for (let i = 0; i < 3; i++) if (!posto.pinta(1e-4, innerWidth, innerHeight)) (d.pose(1e-4), d.render(innerWidth, innerHeight, 1e-4));
    };
    return { d, st, posto, slot, passo, pinta, THREE, lat: d.rig.lat, side: st.side };
  },
};
