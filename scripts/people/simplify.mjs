// tira triângulos sem criar vértice novo (os níveis de longe usam os mesmos vértices). Só ferramenta: não vai para o jogo.
// MESHOPT = caminho do pacote meshoptimizer 1.x (npm i numa pasta à parte)
import { readFileSync, writeFileSync } from 'node:fs';
const { MeshoptSimplifier: M } = await import(process.env.MESHOPT || 'meshoptimizer');
const [, , t, tg, lock] = process.argv;
await M.ready;
const buf = (p) => { const b = readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const P = new Float32Array(buf(t + '/p')), U = new Float32Array(buf(t + '/u')), F = new Uint32Array(buf(t + '/f'));
JSON.parse(tg).forEach((n, i) => {
  let r = F;
  if (!n) r = new Uint32Array(0);
  else if (n * 3 < F.length) {
    const fl = lock === '1' ? ['LockBorder'] : [];
    r = M.simplifyWithAttributes(F, P, 3, U, 2, [0.3, 0.3], null, n * 3, 1, fl)[0];
    if (r.length > n * 3 * 1.15) r = M.simplifyWithAttributes(F, P, 3, U, 2, [0.5, 0.5], null, n * 3, 1, [...fl, 'Permissive'])[0];
  }
  writeFileSync(`${t}/o${i}`, Buffer.from(r.buffer, r.byteOffset, r.byteLength));
});
