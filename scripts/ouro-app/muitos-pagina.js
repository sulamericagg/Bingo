/* Entra na página do jogo (muitos.mjs): sala de mentira com N amigos, rede ruim e medidor. Só usa o que o ?debug já mostra. */
window.__muitos = (elenco) => {
  const o = window.__ouro, d = o.drive, eu = { id: 'eu', name: 'Eu', skin: '' };
  const net = { looks: new Map(), peers: [eu], lead: true, offer: null, ping: 60, tx: 0, name: (id) => elenco.find((e) => e.id === id)?.name ?? '', pos(dt, job, a) { a(); }, say() {}, hello() {}, close() {}, net: { peers: [] } };
  o.net = net; o.liga(net);
  const M = { on: [], net, q: [], rnd: (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), corte: 0 };
  const now = () => performance.now() / 1000;
  /** verdade: cada um anda na sua velocidade, troca de faixa e balança o rumo */
  const real = (a, t) => { const u = t - a.t0, w = 0.35 + a.i * 0.013; return [a.s0 + a.v * u + (a.dv / w) * Math.sin(w * u), a.v + a.dv * Math.cos(w * u), a.lat + 0.25 * Math.sin(u * 0.3 + a.i), 0.01 * Math.sin(u * 0.4 + a.i), 0.02 * Math.sin(u * 0.5), 0]; };
  M.real = real;
  M.poe = (n, meio, vao, v = 0, dv = 0) => {
    for (const a of M.on.splice(0)) { net.onGone(a.id); net.looks.delete(a.id); }
    M.q.length = 0; net.peers.length = 1;
    for (let i = 0; i < n; i++) {
      const e = elenco[i], k = n > 1 ? i / (n - 1) - 0.5 : 0.1;
      M.on.push({ ...e, i, t0: now(), s0: meio + k * vao, v, dv, lat: i % 2 ? 1.9 : -1.9, prox: now() + i * 0.013 });
      net.peers.push(e); net.looks.set(e.id, e.look);
    }
  };
  /** 10 pacotes por segundo, atraso de 40 a 220 ms, 5% perdidos, e corte de 2 s quando pedirem */
  M.rede = setInterval(() => {
    const t = now();
    for (const a of M.on) while (a.prox <= t) {
      const k = a.prox; a.prox += 0.1;
      if (M.rnd() < 0.05 || t < M.corte) continue;
      M.q.push([t + 0.04 + M.rnd() ** 3 * 0.18, a, [k, ...real(a, k)]]);
    }
    M.q = M.q.filter(([q, a, p]) => { if (q > t) return true; if (M.on.includes(a)) net.onPos(a.id, p, 1 + 32 + 128 + (a.i % 4 === 1 ? 2 : 0) + (a.i % 5 === 2 ? 4 : 0), d.jobKey); return false; });
  }, 15);
  /* medidor: soma todas as passadas de um quadro */
  const inf = o.r.info; inf.autoReset = false;
  const P = o.paint, S = o.step; let ts = 0, tm = 0;
  M.f = [];
  o.step = (dt) => { const a = performance.now(); S.call(o, dt); ts = performance.now() - a; };
  o.paint = (dt) => { inf.reset(); const a = performance.now(); P.call(o, dt); M.f.push([inf.render.calls, inf.render.triangles, ts, performance.now() - a, inf.memory.textures, inf.memory.geometries, tm, dt]); tm = 0; if (M.f.length > 400) M.f.shift(); };
  const olha = (k) => { const m = d.mates, f = m[k]; m[k] = (...a) => { const t = performance.now(); f.apply(m, a); tm += performance.now() - t; }; };
  olha('step'); olha('pose');
  /** memória de textura de verdade: soma o que o placa de vídeo recebeu */
  M.lê = () => { const L = M.f.splice(0); if (!L.length) return null; const med = (i) => { const q = L.map((r) => r[i]).sort((a, b) => a - b); return q[q.length >> 1]; }; return { quadros: L.length, chamadas: med(0), tri: med(1), passo: med(2), desenho: med(3), texturas: med(4), geos: med(5), amigos: med(6), pior: Math.max(...L.map((r) => r[6])) }; };
  M.tex = () => { const g = o.r.getContext(); return (window.__texMB?.(g)) ?? 0; };
  window.__m = M;
};
/* conta os bytes de textura vivos no contexto (o three só conta quantas são) */
{
  const W = WebGL2RenderingContext.prototype, viva = new Map(), lig = new Map(); let un = 0, atual = {};
  const BPP = (f) => ({ 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x8229: 1, 0x822b: 2, 0x8c3a: 4, 0x1908: 4 })[f] ?? 4;
  const w = (n, f) => { const v = W[n]; W[n] = function (...a) { f.call(this, a); return v.apply(this, a); }; };
  w('activeTexture', ([u]) => (un = u));
  w('bindTexture', ([alvo, t]) => lig.set(un + ':' + alvo, t));
  const de = (alvo) => { const c = alvo >= 0x8515 && alvo <= 0x851a ? 0x8513 : alvo; return lig.get(un + ':' + c); };
  w('texStorage2D', ([a, n, f, x, y]) => { const t = de(a); if (t) viva.set(t, x * y * BPP(f) * (n > 1 ? 1.333 : 1) * (a === 0x8513 ? 6 : 1)); });
  w('texStorage3D', ([a, n, f, x, y, z]) => { const t = de(a); if (t) viva.set(t, x * y * z * BPP(f) * (n > 1 ? 1.333 : 1)); });
  w('texImage2D', (a) => { const t = de(a[0]); if (!t || a[1]) return; const im = a.length > 6 ? { width: a[3], height: a[4] } : a[5]; viva.set(t, (im?.width ?? 0) * (im?.height ?? 0) * BPP(a[2])); });
  w('deleteTexture', ([t]) => viva.delete(t));
  window.__texMB = () => { let b = 0; for (const v of viva.values()) b += v; return b / 1048576; };
}
