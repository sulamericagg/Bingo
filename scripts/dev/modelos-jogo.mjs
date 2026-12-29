// Prova dos modelos DENTRO do Garimpo (1ª e 3ª pessoa, cavando/rodando), numa folha só.
//   node scripts/dev/modelos-jogo.mjs <saida.png> [regex de cenas] [colunas]
//   NIVEL=0..3 (padrão 3) · PORTA=5441 · URL=... usa um servidor já no ar
// Passo a passo manual (sem depender da velocidade do navegador); imprime triângulos e desenhos.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , out, re = '.', cols = '3'] = process.argv;
const port = process.env.PORTA ?? '5441';
const tier = process.env.NIVEL ?? '3';
const base = process.env.URL ?? `http://127.0.0.1:${port}/scripts/dev/garimpo.html`;
const sv = process.env.URL ? null : spawn('npx', ['vite', '--port', port, '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore', detached: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const W = 844;
const H = 390;
try {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, locale: 'pt-BR' });
  await ctx.addInitScript((t) => { try { localStorage.setItem('bo-quality', t); } catch { /* ok */ } }, tier);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 300)));
  await ctx.addInitScript(() => { const e = console.error; console.error = (...a) => { e(a.join(' ') + (String(a[0]).includes('object not an instance') ? new Error().stack : '')); }; });
  p.on('console', (m) => (m.text().startsWith('clareira') ? console.log(m.text()) : 0) || m.type() === 'error' && !/Failed to load|net::|status of/.test(m.text()) && console.log('console', m.text().slice(0, 600)));
  for (let i = 0; i < 60; i++) { try { await p.goto(base + '?debug'); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  await p.waitForFunction(() => window.__garimpo, null, { timeout: 90000 });
  await p.waitForTimeout(800);
  await p.evaluate(async () => {
    const g = window.__garimpo;
    const mk = (kind, vol = 0) => ({ kind, x: 0, z: 0, yaw: 0, vol, gold: vol * 3 });
    const s = { v: 1, seed: 12345, diff: 1, created: Date.now(), played: 0, money: 50000, stock: 200, sold: 0, plantVol: 0, plantGold: 0, machines: ['pickup', 'truck', 'excavator', 'dozer', 'heli'].map((k) => mk(k)), worker: { x: -1, z: -1, yaw: 0, vol: 0, gold: 0 }, driving: -1, upg: { shovel: 1, barrow: 1, plant: 0 }, bots: { drivers: 0, miners: 0 }, expert: false, rain: false, exportT: 1e9, fireT: 1e9, terrain: '', tips: ['k-pickup', 'k-truck', 'k-excavator', 'k-dozer', 'k-heli'] };
    document.querySelectorAll('.sm-root,.stm,[data-ov]').forEach((e) => e.remove());
    await g.start(0, s);
    g.paused = true;
    // área plana do pátio
    const m = g.w.map;
    window.__T = (k) => g.ms.find((q) => q.kind === k);
    window.__put = (k, x, z, yaw) => { const q = window.__T(k); if (q.veh) { q.veh.place(x, z, yaw, g.w.T); q.sync(0); } else q.place(x, z, yaw, g.w); return q; };
    window.__run = (n, ctl) => { const rd = g.hud.read.bind(g.hud); if (ctl) g.hud.read = (dt) => Object.assign(rd(dt), ctl); g.paused = false; for (let i = 0; i < n; i++) g.step(1 / 30); g.paused = true; if (ctl) delete g.hud.read; };
    window.__view = (v) => { for (let i = 0; i < 3 && g.curView() !== v; i++) g.views.cycle(g.camCtx()); g.lookYaw = g.lookPitch = 0; g.camMode = 0; };
    window.__sit = (k) => { if (g.cur !== g.worker) g.exit(); if (k) g.enter(window.__T(k)); g.snapCam(); };
    window.__cam = (o) => { g.camOverride = o; g.camera(1, true); };
    // em volta de uma máquina: [guinada relativa, altura, distância, altura do alvo]
    window.__orb = (q, a, h, d, ty = 1) => { const P = q.pos; const y = q.yaw() + a; window.__cam([P.x + Math.sin(y) * d, P.y + h, P.z + Math.cos(y) * d, P.x, P.y + ty, P.z]); };
    window.__draw = () => { g.w.scene.updateMatrixWorld(); g.w.T.flush(); g.r.info.autoReset = true; g.render(); if (g.rp.hw) g.rp.hw.render(g.r, innerWidth, innerHeight); const i = g.r.info.render; return [i.triangles, i.calls]; };
    window.__m = m;
    const B = await import('/src/games/garimpo/models/camp.ts');
    // anda a pé na casa: sai de (x,z) olhando para ry (no referencial da casa) por n passos; anota altura e parada
    window.__anda = (nome, x, z, ry, n) => { const o = window.__casa; const wk = g.worker; if (g.cur !== wk) g.exit(); if (wk.held) wk.dropBarrow(); __view('fp'); const v = o.position.clone().set(x, 0, z); o.localToWorld(v); wk.place(v.x, v.z, o.rotation.y + ry, g.w); g.camOverride = null; g.snapCam(); let top = -9; let jump = 0; let py = wk.group.position.y; for (let i = 0; i < n; i++) { __run(1, { my: -1 }); const y = wk.group.position.y; top = Math.max(top, y); jump = Math.max(jump, Math.abs(y - py)); py = y; } const e = o.worldToLocal(wk.group.position.clone()); console.log('clareira piso ' + nome + ' fim x ' + e.x.toFixed(2) + ' z ' + e.z.toFixed(2) + ' y ' + e.y.toFixed(2) + ' topo ' + (top - o.position.y).toFixed(2) + ' maior degrau ' + jump.toFixed(2)); };
    window.__obra = (c, ry, a, h, d) => { __view('tp'); const b = g.w.T.heightAt(c.x, c.z); const y = ry + a; __cam([c.x + Math.sin(y) * d, b + h, c.z + Math.cos(y) * d, c.x, b + 1.6, c.z]); };
    // casa de tipo `t` no lugar da casa i (o mapa pode ter só duas)
    window.__cas = (t, a, h, d, i = 0) => { const c = m.houses[i]; const b = g.w.T.heightAt(c.x, c.z); const ob = g.w.scene.children.find((o) => Math.abs(o.position.x - c.x) + Math.abs(o.position.z - c.z) < 0.01 && Math.abs(o.position.y - b - 0.4) < 0.6 && o.visible); if (ob) { ob.clear(); for (const q of [...B.buildHouse(t).children]) ob.add(q); g.w.floors.clear(); g.w.floors.add('houses', ob, B.houseWalk(t)); window.__casa = ob; } else console.log('clareira sem objeto da casa'); __view('tp'); const y = c.rot + Math.PI + a; __cam([c.x + Math.sin(y) * d, b + h, c.z + Math.cos(y) * d, c.x, b + 1.6, c.z]); };
    // quem gasta: triângulos e desenhos por ramo da cena (dentro da vista)
    window.__cost = (n = 14) => { const cam = g.w.camera; cam.updateMatrixWorld(); const F = new cam.projectionMatrix.constructor().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const out = {}; const e = F.elements; const pl = [[3,0,1],[3,0,-1],[3,1,1],[3,1,-1],[3,2,1],[3,2,-1]].map(([a,b,s]) => { const v=[e[a]+s*e[b],e[a+4]+s*e[b+4],e[a+8]+s*e[b+8],e[a+12]+s*e[b+12]]; const l=Math.hypot(v[0],v[1],v[2]); return v.map((x)=>x/l); });
      const walk = (o, key, d) => { if (!o.visible) return; const k = d === 0 ? '' : d <= 1 ? (o.name || o.userData.kind || o.constructor.name) + '#' + o.id : key; if (o.isMesh && o.geometry) { let ok = true; if (o.frustumCulled) { const s = (o.boundingSphere || o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere)).clone().applyMatrix4(o.matrixWorld); ok = pl.every((p) => p[0]*s.center.x+p[1]*s.center.y+p[2]*s.center.z+p[3] > -s.radius); } if (ok) { const G = o.geometry; const c = Math.min(G.drawRange.count, G.index ? G.index.count : G.getAttribute('position').count) / 3 * (o.isInstancedMesh ? o.count : 1); const r = (out[k] ??= [0, 0]); r[0] += c; r[1] += Array.isArray(o.material) ? o.material.length : 1; } } if (o.isLOD) { o.update(cam); } for (const c of o.children) walk(c, k, d + 1); };
      walk(g.w.scene, '', 0); return Object.entries(out).sort((a, b) => b[1][0] - a[1][0]).slice(0, n).map(([k, v]) => k + ' ' + Math.round(v[0] / 1000) + 'k/' + v[1]).join(' | '); };
    // estrada: cria a viagem, anda à mão (n quadros com pedal/volante) e desenha
    window.__trip = (dest, combo, gold, s, coupled, job) => { g.rp.hw?.dispose(); g.rp.debug.haul(dest, combo, gold, s, coupled, true, job); g.rp.P.paused = true; g.rp.hud.el.style.display = ''; };
    window.__go = (n, c = {}) => { const h = g.rp.hw; h.held.gas = !!c.gas; h.held.brake = !!c.brake; for (let i = 0; i < n; i++) { if (c.v !== undefined) h.rig.v = c.v; h.frame(1 / 30, false); } h.held.gas = h.held.brake = false; };
    window.__act = (id) => { const h = g.rp.hw; const a = h.kit.acts(!!h.trip.yard).find((q) => q.id === id); if (!a) { console.log('clareira sem ação ' + id + ' tem ' + h.kit.acts(!!h.trip.yard).map((q) => q.id)); return false; } a.run(); return true; };
    window.__hcam = (x, y, z, a, b, c, i = -1) => { const h = g.rp.hw; const o = i < 0 ? h.kit.truck.root : h.kit.trailers[i].root; const f0 = h.cameraStep; h.cameraStep = function () { o.updateMatrixWorld(); const p = o.localToWorld(h.camera.position.clone().set(x, y, z)); const l = o.localToWorld(p.clone().set(a, b, c)); h.camera.position.copy(p); h.camPos.copy(p); h.camera.lookAt(l); }; h.__free = () => { h.cameraStep = f0; }; h.frame(1e-4, true); };
    // clareira plana no acampamento, longe de prédio e árvore
    let best = null;
    for (let a = 0; a < 64; a++) for (let r = 0; r < 26; r += 2) {
      const x = m.camp.x + Math.sin(a / 10.2) * r, z = m.camp.z + Math.cos(a / 10.2) * r;
      let d = 99, lo = 1e9, hi = -1e9;
      g.w.near(x, z, (c) => { d = Math.min(d, Math.hypot(c.x - x, c.z - z) - c.r); });
      for (const h of [m.stock, m.plant, m.garage, ...m.houses]) if (h) d = Math.min(d, Math.hypot(h.x - x, h.z - z) - 5);
      for (let q = 0; q < 8; q++) { const h = g.w.T.heightAt(x + Math.sin(q / 1.27) * 6, z + Math.cos(q / 1.27) * 6); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const sc = Math.min(d, 9) - (hi - lo) * 8;
      if (!best || sc > best.sc) best = { x, z, sc, d, v: hi - lo };
    }
    window.__P = best; console.log('clareira', JSON.stringify(best));
    const y0 = m.mine;
    // afasta as outras máquinas
    ['pickup', 'truck', 'excavator', 'dozer', 'heli'].forEach((k, i) => window.__put(k, y0.x - 9 + i * 5, y0.z - 6 + (i % 2) * 9, 0));
    window.__run(20);
  });
  const S = {
    'esc-cava': `const e=__T('excavator'); __put('excavator',__m.mine.x,__m.mine.z,0.6); __sit('excavator'); __view('tp'); __run(30); __run(115,{drive:false,act:true}); __orb(e,0.9,3.6,11,0.9);`,
    'esc-cheia': `const e=__T('excavator'); __run(75,{drive:false,act:true}); __orb(e,-0.75,3,10.5,1.4);`,
    'esc-3p': `const e=__T('excavator'); g.camOverride=null; __view('tp'); __run(6); g.snapCam();`,
    'esc-1p': `const e=__T('excavator'); for(const k of ['pickup','truck','dozer'])__put(k,__m.mine.x-34,__m.mine.z+20+Math.random()*9,0); g.camOverride=null; __view('fp'); __run(40,{drive:false,act:true}); g.snapCam();`,
    'esc-anda': `__view('tp'); __run(60,{drive:true,gas:1,my:-1}); __orb(__T('excavator'),1.2,1.4,7.5,0.4);`,
    'car-1p': `__sit(null); g.camOverride=null; g.worker.place(__P.x,__P.z,0.5,g.w); __view('fp'); g.worker.cargo.vol=0; __run(30); g.snapCam(); __run(10);`,
    'car-1p-meio': `g.worker.cargo.vol=g.worker.cargo.cap*.5; __run(12);`,
    'car-1p-cheio': `g.worker.cargo.vol=g.worker.cargo.cap; __run(25,{my:-1});`,
    'car-1p-despeja': `__run(9,{act2:true});`,
    'car-3p': `g.worker.cargo.vol=g.worker.cargo.cap*.9; __view('tp'); __run(20,{my:-1}); g.snapCam();`,
    'car-lado': `__view('tp'); __run(2); const w=g.worker,P=w.pos,y=w.group.rotation.y; __cam([P.x+Math.sin(y+1.2)*3.6,P.y+1.7,P.z+Math.cos(y+1.2)*3.6,P.x+Math.sin(y)*1.1,P.y+.6,P.z+Math.cos(y)*1.1]);`,
    'car-chao': `g.worker.dropBarrow(); __run(3); const w=g.worker; __cam([w.bx+2.6,w.pos.y+1.6,w.bz+1.4,w.bx,w.pos.y+.4,w.bz-.3]);`,
    'cam-3p': `if(!g.worker.held)g.worker.callBarrow(g.w); const t=__T('truck'); __put('truck',__P.x,__P.z,2.2); t.cargo.vol=7; __sit('truck'); g.camOverride=null; __view('tp'); __run(45,{gas:.8,mx:.3}); g.snapCam();`,
    'cam-lado': `__orb(__T('truck'),0.75,2.6,12,1.2);`,
    'cam-despeja': `__run(55,{act2:true}); __orb(__T('truck'),2.3,3.4,13,1.4);`,
    'cam-1p': `g.camOverride=null; const t=__T('truck'); t.raise=false; t.tilt=0; __view('fp'); __run(6); g.snapCam();`,
    'pic-3p': `const t=__T('pickup'); __put('pickup',__P.x,__P.z,2.2); __put('truck',__m.mine.x-30,__m.mine.z+10,2.2); t.cargo.vol=.6; __sit('pickup'); g.camOverride=null; __view('tp'); __run(40,{gas:.8,mx:.4}); g.snapCam();`,
    'pic-lado': `__orb(__T('pickup'),0.7,1.7,7.5,0.5);`,
    'pic-1p': `g.camOverride=null; __view('fp'); __run(4); g.snapCam();`,
    'tra-3p': `const t=__T('dozer'); __put('dozer',__m.mine.x+5,__m.mine.z-4,2.4); __sit('dozer'); g.camOverride=null; __view('tp'); t.lift=-.12; __run(100,{gas:1}); g.snapCam();`,
    'tra-1p': `__put('heli',__m.mine.x-40,__m.mine.z+30,0); __view('fp'); __run(12,{gas:1,down:true}); g.snapCam(); __run(4,{gas:1});`,
    'tra-lado': `__orb(__T('dozer'),0.8,2.4,9,0.7);`,
    'tra-1p': `g.camOverride=null; __view('fp'); __run(4); g.snapCam();`,
    'hel-chao': `const h=__T('heli'); __sit('heli'); __orb(h,0.7,1.6,11,1.2);`,
    'hel-voa': `const h=__T('heli'); g.camOverride=null; __run(110,{up:true}); __run(40,{my:-1}); __orb(h,0.8,-1.5,15,0);`,
    'hel-3p': `g.camOverride=null; __run(5); g.snapCam();`,
    'lav': `const P=g.w.plant.root.position; __sit(null); __cam([P.x+11,P.y+6,P.z+13,P.x,P.y+1,P.z]);`,
    'gar': `const q=__m.garage; const y=g.w.T.heightAt(q.x,q.z); __cam([q.x+9,y+3.6,q.z+14,q.x,y+1.8,q.z]);`,
    'casa': `const q=__m.houses[0]; const y=g.w.T.heightAt(q.x,q.z); __cam([q.x+Math.sin(q.rot+.6)*9.5,y+3,q.z+Math.cos(q.rot+.6)*9.5,q.x,y+1.8,q.z]);`,
    // --- estrada e carga (haul/) ---
    'pa-1p': `__sit(null); g.camOverride=null; __view('fp'); g.worker.dropBarrow(); g.worker.place(__P.x+3,__P.z+2,-0.6,g.w); __run(20); g.fpc.pitch=-.2; g.snapCam(); __run(10);`,
    'pa-crava': `__run(8,{act:true});`,
    'pa-ergue': `__run(6,{act:true});`,
    'pa-carro': `__run(12); g.worker.callBarrow(g.w); g.worker.cargo.vol=0; __run(20); g.fpc.pitch=-.33; g.snapCam(); __run(8,{act:true});`,
    'pa-carro2': `__run(6,{act:true});`,
    'acampo-casa0': `__sit(null); __cas(0,0.5,2.2,8);`,
    'acampo-casa1': `__cas(1,-0.3,2.0,7.5);`,
    'acampo-casa2': `__cas(2,0.5,2.2,8);`,
    'acampo-casa3': `__cas(3,-0.6,2.2,8);`,
    'acampo-barraca': `const q=g.rp.stallAt; const y=Math.atan2(__m.camp.x-q.x,__m.camp.z-q.z)+.5; const h=g.w.T.heightAt(q.x,q.z); __cam([q.x+Math.sin(y)*5.5,h+2,q.z+Math.cos(y)*5.5,q.x,h+1.2,q.z]);`,
    'acampo-patio': `__cas(0,0,2,8); const h=g.w.T.heightAt(__m.camp.x,__m.camp.z); const c=__m.houses[0]; const a=Math.atan2(c.x-__m.camp.x,c.z-__m.camp.z); __cam([__m.camp.x-Math.sin(a)*9,h+5,__m.camp.z-Math.cos(a)*9,c.x,h+1,c.z]);`,
    'acampo-patio2': `const h=g.w.T.heightAt(__m.camp.x,__m.camp.z); const c=__m.houses[1]; const a=Math.atan2(c.x-__m.camp.x,c.z-__m.camp.z)+.35; __cam([__m.camp.x-Math.sin(a)*12,h+7,__m.camp.z-Math.cos(a)*12,c.x,h+1,c.z]);`,
    'acampo-galpao': `__obra(__m.stock,0,0.45,2.6,9);`,
    'acampo-galpao1': `__obra(__m.stock,0,0.1,2.2,5.5);`,
    'acampo-garagem': `__obra(__m.garage,0,-0.5,2.8,12);`,
    'acampo-garagem1': `__obra(__m.garage,0,0.15,2.0,6.5);`,
    'acampo-diesel': `const q=g.rp.pumpAt; __obra({x:q.x,z:q.z},Math.atan2(__m.camp.x-q.x,__m.camp.z-q.z),0.5,1.9,5);`,
    'acampo-lavadora': `__obra(__m.plant,__m.plant.rot,0.6,4.5,13);`,
    'acampo-lavadora1': `__obra(__m.plant,__m.plant.rot,-1.4,2.4,8);`,
    'acampo-portal': `const q=g.w.portal; __obra(q,q.yaw,0.35,2.6,11);`,
    'acampo-portal1': `const q=g.w.portal; __obra(q,q.yaw,-0.1,1.8,5.5);`,
    'piso-tabua': `__cas(0,0,2,8); __anda('tabua escada',-1.0,4.6,Math.PI,60); __anda('tabua fora da escada',1.0,4.6,Math.PI,60); __anda('tabua ao longo',-1.6,2.0,Math.PI/2,60); __anda('tabua escada',-1.0,4.6,Math.PI,44); g.look && 0;`,
    'piso-oficina': `__cas(1,0,2,8); __anda('oficina entra',-0.4,4.6,Math.PI,80); __anda('oficina parede',-4.5,-0.5,Math.PI/2,60); __anda('oficina entra',-0.4,4.6,Math.PI,62);`,
    'piso-caiada': `__cas(2,0,2,8); __anda('caiada entra',0.03,4.6,Math.PI,90); __anda('caiada parede',1.45,4.6,Math.PI,60); __anda('caiada entra',0.03,4.6,Math.PI,70);`,
    'piso-barraco': `__cas(3,0,2,8); __anda('barraco escada',0.9,4.6,Math.PI,70); __anda('barraco sem escada',-1.1,4.6,Math.PI,60); __anda('barraco escada',0.9,4.6,Math.PI,46);`,
    'piso-galpao': `__view('fp'); g.worker.place(__m.stock.x,__m.stock.z+6,Math.PI,g.w); const y0=g.worker.group.position.y; __run(60,{my:-1}); console.log('clareira piso galpao sobe '+(g.worker.group.position.y-y0).toFixed(2)+' z '+(g.worker.group.position.z-__m.stock.z).toFixed(2));`,
    'est-engate': `__trip(1,0,1000,0,false); __go(20);`,
    'est-lona0': `__trip(1,0,1000,0,true); __go(10); g.rp.hw.setWork(true); __go(60);`,
    'est-lona1': `__act('tarp'); __go(38);`,
    'est-lona2': `__go(60);`,
    'est-lona3': `for(let i=0;i<4;i++)__act('hook'); __go(40);`,
    'est-lona4': `for(let i=0;i<9;i++)__act('hook'); __go(50); __hcam(5.5,3.2,2.5,0.8,2.2,6,0);`,
    'est-solta': `__trip(1,0,1000,900,true); g.rp.hw.setWork(true); __act('tarp'); __go(90); __act('hook'); __act('hook'); g.rp.hw.setWork(false); __go(45,{v:17}); __hcam(7,4.6,-3,0,2,5,0);`,
    'est-corre': `__trip(1,0,1000,900,true); g.rp.hw.kit.sv.tarp=1; g.rp.hw.kit.want=1; g.rp.hw.kit.tarps.forEach(q=>q.reset(1,true)); __go(60,{v:20}); g.rp.hw.snapCam(); __go(3,{v:20});`,
    'est-cai': `__trip(1,0,1000,900,true); __go(80,{v:27}); __hcam(6.5,3.4,-6,0,1.6,3,0); __go(10,{v:27});`,
    'est-tritrem': `__trip(3,2,2200,1200,true); __go(90,{v:19}); g.rp.hw.snapCam(); __go(3,{v:19});`,
    'est-tri-lado': `g.rp.hw.camSide=true; __go(3,{v:19});`,
    'est-cab': `__trip(1,0,1000,900,true); g.rp.hw.camMode=2; __go(30,{v:16});`,
    'est-cab-curva': `g.rp.hw.joy.read=()=>({x:-.8,y:0}); __go(16,{v:9});`,
    'est-cab-marcha': `delete g.rp.hw.joy.read; g.rp.hw.shift=.75; __go(12,{v:12}); g.rp.hw.shift=.4; __go(3,{v:12});`,
    'est-carro': `const c=g.rp.hw.cars[0]; c.s=g.rp.hw.rig.s+16; __go(1,{v:12}); g.rp.hw.camMode=2; g.rp.hw.snapCam();`,
    'est-bau0': `__trip(0,0,0,0,true,'box'); __go(10); g.rp.hw.setWork(true); __act('open'); __go(50); __act('ramp'); __go(60);`,
    'est-bau1': `for(let i=0;i<4;i++){__act('load'); __go(48);} __act('load'); __go(24);`,
    'est-bau2': `__go(30); for(let i=0;i<6;i++){__act('load'); __go(48);} for(let i=0;i<3;i++)__act('strap'); __go(10); __hcam(1.2,3.4,-7.5,0,2.1,1);`,
    'est-bau3': `g.rp.hw.__free(); __act('rampup'); __go(55); __act('shut'); __go(45);`,
    'est-pipa': `__trip(0,0,0,0,true,'water'); __go(10); g.rp.hw.setWork(true); __act('lid'); __go(25); __act('fill'); __go(50);`,
    'est-pipa2': `__go(160); __act('shut'); __go(30); __act('jet'); __go(30); __hcam(5,2.6,-7,0,1.4,-2);`,
    'est-prancha0': `__trip(0,0,0,0,true,'machine'); __go(10); g.rp.hw.setWork(true); __act('ramp'); __go(55); __act('drive'); __go(70);`,
    'est-prancha1': `__go(100); for(let i=0;i<4;i++)__act('chain'); __act('rampup'); __go(60);`,
    'est-prancha2': `__hcam(5.2,2.6,0.2,0.4,1.4,3.4,0);`,
  };
  const im = [];
  for (const [id, js] of Object.entries(S)) {
    if (!new RegExp(re).test(id)) continue;
    const r = await p.evaluate((js) => { try { const g = window.__garimpo; new Function('g', js)(g); const i = window.__draw(); return { i, c: window.__cost() }; } catch (e) { return { err: String(e.stack || e).slice(0, 500) }; } }, js);
    if (r.err) { console.log(id, r.err); continue; }
    console.log(id, 'tris', r.i[0], 'desenhos', r.i[1]);
    await p.evaluate(() => { const g = window.__garimpo; window.__raf = window.__raf || g.r; if (g.rp.hw) g.rp.hw.render(g.r, innerWidth, innerHeight); else g.render(); });
    if (process.env.CUSTO) console.log('  ', r.c);
    im.push([`${id} · N${tier} · ${Math.round(r.i[0] / 1000)}k · ${r.i[1]}`, (await p.screenshot({ type: 'jpeg', quality: 90 })).toString('base64')]);
  }
  const q = await b.newPage({ viewport: { width: 640 * +cols, height: 300 } });
  // semRecarga: editar o código durante as fotos não reinicia a página
  await q.addInitScript(() => { window.WebSocket = class extends EventTarget { send() {} close() {} }; });
  await q.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);font:600 16px sans-serif;color:#fff}div{position:relative}img{width:100%;display:block}b{position:absolute;left:8px;bottom:6px;text-shadow:0 1px 3px #000}</style>` + im.map(([n, u]) => `<div><img src="data:image/jpeg;base64,${u}"><b>${n}</b></div>`).join(''));
  await q.waitForTimeout(500);
  await q.screenshot({ path: out, fullPage: true });
} finally {
  await b.close();
  if (sv) try { process.kill(-sv.pid); } catch { /* já saiu */ }
}
