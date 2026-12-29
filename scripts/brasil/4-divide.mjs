// Corta os trechos compridos da rede nas cidades do caminho, para cada uma poder ser saída e destino de frete.
//   node scripts/brasil/4-divide.mjs     lê e grava src/ouro-app/brasil/dados/rede.json (rodar de novo não muda nada)
// O traçado, a altitude e as pontes são os mesmos: só muda onde um trecho acaba e o outro começa (múltiplo de 1 km).
import { readFileSync, writeFileSync } from 'node:fs';
const F = 'src/ouro-app/brasil/dados/rede.json';
const D = JSON.parse(readFileSync(F, 'utf8'));
const CORTES = [
  ['rosario', 'poa', [['saogabriel', 'São Gabriel', 'RS']]],
  ['santamaria', 'poa', [['santacruz', 'Santa Cruz do Sul', 'RS']]],
  ['santamaria', 'passofundo', [['cruzalta', 'Cruz Alta', 'RS']]],
  ['passofundo', 'pontagrossa', [['erechim', 'Erechim', 'RS'], ['portouniao', 'Porto União', 'SC'], ['irati', 'Irati', 'PR']]],
  ['poa', 'floripa', [['osorio', 'Osório', 'RS'], ['tubarao', 'Tubarão', 'SC']]],
  ['floripa', 'curitiba', [['itajai', 'Itajaí', 'SC'], ['joinville', 'Joinville', 'SC']]],
  ['passofundo', 'cgrande', [['chapeco', 'Chapecó', 'SC'], ['beltrao', 'Francisco Beltrão', 'PR'], ['cascavel', 'Cascavel', 'PR']]],
  ['pontagrossa', 'ourinhos', [['platina', 'Santo Antônio da Platina', 'PR']]],
  ['maraba', 'altamira', [['novorep', 'Novo Repartimento', 'PA'], ['pacaja', 'Pacajá', 'PA']]],
  ['altamira', 'itaituba', [['medicilandia', 'Medicilândia', 'PA'], ['uruara', 'Uruará', 'PA'], ['ruropolis', 'Rurópolis', 'PA']]],
];
const le = (b, p, n) => {
  const o = [];
  let v = 0;
  for (let i = 0; i < n; i++) {
    let x = 0;
    let m = 1;
    for (;;) {
      const c = b[p++];
      x += (c & 127) * m;
      if (c < 128) break;
      m *= 128;
    }
    v += x % 2 ? -(x + 1) / 2 : x / 2;
    o.push(v);
  }
  return [o, p];
};
const grava = (...ls) => {
  const o = [];
  for (const l of ls) {
    let a = 0;
    for (const v of l) {
      const d = v - a;
      a = v;
      let x = d < 0 ? -2 * d - 1 : 2 * d;
      while (x > 127) (o.push((x % 128) + 128), (x = Math.floor(x / 128)));
      o.push(x);
    }
  }
  return Buffer.from(o).toString('base64');
};
for (const [a, b, novas] of CORTES) {
  const i = D.trechos.findIndex((t) => t.a === a && t.b === b);
  if (i < 0) { console.log(a, b, 'já cortado'); continue; }
  const t = D.trechos[i];
  const buf = Buffer.from(t.xy, 'base64');
  const [X, p] = le(buf, 0, t.n);
  const [Y] = le(buf, p, t.n);
  const zb = Buffer.from(t.z, 'base64');
  let nz = 0;
  for (const c of zb) if (c < 128) nz++;
  const [Z] = le(zb, 0, nz);
  const L = Buffer.from(t.lado, 'base64');
  const d = [0];
  for (let k = 1; k < t.n; k++) d.push(d[k - 1] + Math.hypot((X[k] - X[k - 1]) * Math.cos((Y[k] * 1e-5 * Math.PI) / 180), Y[k] - Y[k - 1]));
  const e = t.m / d[t.n - 1];
  const cortes = novas.map(([id, nome, uf]) => {
    const c = t.cid.filter((q) => q[1] === nome)[0];
    if (!c) throw new Error('sem ' + nome);
    return { id, nome, uf, m: Math.round(c[0] / 1000) * 1000 };
  });
  const pt = (m) => {
    let k = 1;
    while (k < t.n - 1 && d[k] * e < m) k++;
    const f = (m / e - d[k - 1]) / (d[k] - d[k - 1] || 1);
    return [k, Math.round(X[k - 1] + (X[k] - X[k - 1]) * f), Math.round(Y[k - 1] + (Y[k] - Y[k - 1]) * f)];
  };
  for (const c of cortes) {
    const [, x, y] = pt(c.m);
    if (!D.cidades.some((q) => q[0] === c.id)) D.cidades.push([c.id, c.nome, c.uf, +(x * 1e-5).toFixed(5), +(y * 1e-5).toFixed(5)]);
  }
  const nos = [{ id: a, m: 0 }, ...cortes, { id: b, m: t.m }];
  const out = nos.slice(1).map((fim, q) => {
    const ini = nos[q];
    const m0 = ini.m;
    const m1 = fim.m;
    const M = m1 - m0;
    const xs = [];
    const ys = [];
    if (m0) { const [, x, y] = pt(m0); xs.push(x); ys.push(y); }
    for (let k = 0; k < t.n; k++) if ((d[k] * e > m0 || !m0) && (d[k] * e < m1 || m1 === t.m)) (xs.push(X[k]), ys.push(Y[k]));
    if (m1 < t.m) { const [, x, y] = pt(m1); xs.push(x); ys.push(y); }
    const faixa = (l) => {
      const o = [];
      l.forEach((f, k) => {
        const x1 = l[k + 1]?.[0] ?? t.m;
        if (x1 <= m0 || f[0] >= m1) return;
        o.push([Math.max(0, f[0] - m0), ...f.slice(1)]);
      });
      return o;
    };
    // a cidade do corte aparece na ponta dos dois lados
    const cid = t.cid.filter((c) => c[0] > m0 - 700 && c[0] < m1 + 700).map((c) => [Math.max(0, Math.min(M, c[0] - m0)), ...c.slice(1)]);
    return {
      ...t, a: ini.id, b: fim.id, m: M, n: xs.length, xy: grava(xs, ys),
      z: grava(Z.slice(m0 / 250, Math.floor(m1 / 250) + 1)), lado: L.subarray((m0 / 1000) * 4, (Math.floor(m1 / 1000) + 2) * 4).toString('base64'),
      br: faixa(t.br), piso: faixa(t.piso), uf: faixa(t.uf), bio: faixa(t.bio), cid,
      pontes: t.pontes.filter((q) => (q[0] + q[1]) / 2 > m0 && (q[0] + q[1]) / 2 < m1).map((q) => [Math.max(0, q[0] - m0), Math.min(M, q[1] - m0), q[2]]),
      ped: t.ped.filter((x) => x > m0 && x < m1).map((x) => x - m0),
    };
  });
  D.trechos.splice(i, 1, ...out);
  console.log(out.map((q) => `${q.a}-${q.b} ${Math.round(q.m / 1000)} km ${q.uf.map((u) => u[1]).join('>')}`).join(' | '));
}
writeFileSync(F, JSON.stringify(D));
