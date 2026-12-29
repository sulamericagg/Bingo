// Uma rodada inteira do Desastres 3D em tela, passo a passo (o navegador de teste é lento demais para o relógio real):
// do aviso ao cartão, à troca de mapa e à rodada seguinte. Confere que nunca fica tela preta nem dois avisos empilhados.
//   PORT=5423 node scripts/qa/rodada3d.mjs [tier] [pasta]
import { mkdirSync } from 'node:fs';
import { chromium } from './lib.mjs';

const [tier, out] = [process.argv[2] || '0', process.argv[3] || 'shots-qa/rodada3d'];
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 915, height: 412 } });
await ctx.addInitScript((q) => {
  localStorage.setItem('bo-quality', q);
  localStorage.setItem('bo-disaster3d', JSON.stringify({ next: 1, best: 0, played: 99 }));
}, tier);
const p = await ctx.newPage();
let ruim = 0;
p.on('pageerror', (e) => (ruim++, console.log('ERRO', e.message)));
await p.goto(`http://127.0.0.1:${process.env.PORT || 5423}/scripts/dev/disaster.html?d3=1`);
await p.waitForFunction(() => document.title === 'ready' && !!window.dz3, null, { timeout: 120000 });
await p.evaluate(() => {
  const g = window.dz3;
  g.paused = true;
  g.forceRound('vila', ['terremoto'], 21, 2);
  window.passo = (s, ate) => {
    const g2 = window.dz3;
    for (let t = 0; t < s; t += 1 / 30) {
      g2.update(1 / 30);
      g2.fx(1 / 30);
      if (ate && g2.phase === ate) break;
    }
    g2.render(1 / 30);
    g2.render(1 / 30);
  };
});
let n = 0;
/** brilho médio da tela: tela preta (ou quase) reprova */
const foto = async (nome) => {
  await p.waitForTimeout(350);
  const file = `${out}/${String(++n).padStart(2, '0')}-${nome}.png`;
  const buf = await p.screenshot({ path: file });
  const r = await p.evaluate(async (src) => {
    const im = new Image();
    im.src = 'data:image/png;base64,' + src;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = 92;
    c.height = 41;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0, 92, 41);
    const d = x.getImageData(0, 0, 92, 41).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
    const g = window.dz3;
    const F = g.root.querySelector('.d3-fade');
    // avisos visíveis que se cobrem
    const v = [...g.root.querySelectorAll('.d3-hint.on,.d3-warn.on,.d3-panel')].map((e) => e.getBoundingClientRect()).filter((q) => q.width && q.height);
    let cobre = 0;
    for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (v[i].left < v[j].right && v[j].left < v[i].right && v[i].top < v[j].bottom && v[j].top < v[i].bottom) cobre++;
    return { fase: g.phase, luz: Math.round(s / (d.length / 4) / 3), cartao: !!F?.classList.contains('on'), vivos: g.players.filter((q) => q.alive).length, moles: g.players.filter((q) => q.mole > 0).length, cobre, mapa: g.sc.map.id, des: g.sc.disasters.join() };
  }, buf.toString('base64'));
  const mal = r.luz < 18 || r.cobre;
  if (mal) ruim++;
  console.log(mal ? 'FALHOU' : 'ok', nome, JSON.stringify(r));
};
const passo = (s, ate) => p.evaluate(([s, ate]) => window.passo(s, ate), [s, ate ?? null]);
await passo(0.6);
await foto('aviso');
await passo(20, 'prepare');
await passo(1.5);
await foto('prepara');
await passo(30, 'disaster');
await passo(3);
await foto('desastre');
await passo(10);
await foto('meio');
// boneco mole: alguém é acertado na frente da câmera
await p.evaluate(() => {
  const g = window.dz3;
  const q = g.players.find((x) => !x.self && x.alive) ?? g.players[1];
  const f = new g.camera.position.constructor();
  g.camera.getWorldDirection(f);
  q.alive = true;
  q.pos.set(g.camera.position.x + f.x * 3.5, g.me.pos.y, g.camera.position.z + f.z * 3.5);
  q.vel.set(1.5, 3, 0);
  g.knockOut(q, 'esmagado');
});
for (const k of [0.15, 0.35, 0.7]) {
  await passo(k);
  await foto('mole');
}
await passo(200, 'end');
await foto('fim');
await passo(2.6);
await foto('resultado');
await passo(1.2);
await foto('troca');
await passo(1.5);
await foto('proxima');
await passo(4);
await foto('proxima-aviso');
await b.close();
console.log(ruim ? `REPROVADO: ${ruim}` : 'APROVADO: rodada inteira');
process.exit(ruim ? 1 : 0);
