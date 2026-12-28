/**
 * Conta, recuperação, saves na nuvem e avisos (docs/CONTA.md) — chamado por scripts/test-server.mjs.
 * Faz o papel do app E o de quem tenta roubar a conta de outra criança.
 */
import { createDecipheriv, createECDH, createPublicKey, generateKeyPairSync, hkdfSync, randomBytes, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { gunzipSync, gzipSync } from 'node:zlib';

const vk = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
const vpub = Buffer.concat([Buffer.from([4]), Buffer.from(vk.x, 'base64url'), Buffer.from(vk.y, 'base64url')]).toString('base64url');
const PUSH_PORT = 20000 + Math.floor(Math.random() * 20000);
/** só para o wrangler de teste: chaves descartáveis e um "serviço de push" local */
export const accountVars = () => ['--var', `VAPID_PUBLIC_KEY:${vpub}`, '--var', `VAPID_PRIVATE_KEY:${vk.d}`, '--var', `PUSH_TEST_ORIGIN:http://127.0.0.1:${PUSH_PORT}`];

const MAIN = 'bloop-orbit-save-v1';
const did = () => [...randomBytes(20)].map((b) => 'abcdefghijklmnopqrstuvwxyz012345'[b % 32]).join('');
const dev = (plat = 'web') => ({ did: did(), secret: randomBytes(32).toString('base64url'), plat });
const gz = (o) => gzipSync(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64');
const un = (it) => JSON.parse(it.z ? gunzipSync(Buffer.from(it.d, 'base64url')).toString() : Buffer.from(it.d, 'base64url').toString());

export async function testAccount({ BASE, call, check, T }) {
  const A = (m, p, b, tok, ip = '10.0.0.1', h = {}) => call(m, '/api/account' + p, b, undefined, { 'cf-connecting-ip': ip, ...(tok ? { 'x-bloop-auth': tok } : {}), ...h });
  const as = (tok) => (tok ? { 'x-bloop-auth': tok } : {});
  let r;

  console.log('\nConta: criar e migrar');
  const pid = crypto.randomUUID();
  await call('POST', '/api/player/register', { id: pid, name: 'Lia', platform: 'web', version: '2' });
  const d1 = dev();
  r = await A('POST', '/bind', { pid, ...d1, first: Date.now() - 2000 });
  check('jogador cria a conta e recebe um passe', r.status === 200 && r.data.pid === pid && r.data.devices === 1 && r.data.code === false && !!r.data.token, r.data);
  const t1 = r.data.token;
  r = await A('POST', '/bind', { pid, ...d1, first: 0 });
  check('repetir (resposta perdida) não duplica', r.status === 200 && r.data.devices === 1, r.data);
  r = await call('POST', '/api/player/sync', { id: pid, best: 5, runs: 1, coins: 10, gems: 0 });
  check('saber só o id não basta mais → 401', r.status === 401 && r.data.error === 'auth', r.data);
  for (const [n, b] of [['id em lista', { id: [pid] }], ['id repetido no JSON', `{"id":"x","id":"${pid}"}`]]) {
    const x = await fetch(BASE + '/api/player/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof b === 'string' ? b : JSON.stringify(b) });
    check(`truque: ${n} → 401`, x.status === 401, x.status);
  }
  r = await call('POST', '/api/player/sync/', { id: pid });
  check('truque: barra no fim → 401', r.status === 401, r.status);
  r = await call('POST', '/api/player/sync', { id: pid, best: 5, runs: 1, coins: 10, gems: 0 }, undefined, as(t1));
  check('com o passe funciona', r.status === 200, r.data);
  const old = crypto.randomUUID();
  r = await call('POST', '/api/player/sync', { id: old, best: 1, runs: 1, coins: 1, gems: 0, name: 'Antigo' });
  check('jogador antigo (só apelido) continua entrando', r.status === 200, r.data);
  r = await call('POST', '/api/player/sync', { id: old, best: 1 }, undefined, as(t1));
  check('passe de um não atrapalha id antigo', r.status === 200, r.data);

  console.log('\nConta: ninguém toma a dos outros');
  r = await A('POST', '/bind', { pid, ...dev(), first: Date.now() }, undefined, '10.0.0.2');
  check('outro aparelho com o mesmo id → recusado', r.status === 409 && r.data.error === 'taken', r.data);
  r = await call('POST', '/api/handle/claim', { id: pid, handle: 'lia_teste' }, undefined, as(t1));
  check('dona pega o @', r.data?.ok === true, r.data);
  r = await call('POST', '/api/handle/claim', { id: pid, handle: 'roubado1' });
  check('estranho não troca o @ dela', r.status === 401, r.data);
  r = await call('POST', '/api/handle/claim', { id: old, handle: 'lia_teste' });
  check('estranho não pega o @ dela', r.data?.ok === false && r.data.reason === 'taken', r.data);
  r = await call('GET', '/api/friends?id=' + pid);
  check('amigos dela não vazam', r.status === 401, r.status);
  r = await call('GET', '/api/friends?id=' + pid, undefined, undefined, as(t1));
  check('ela vê os amigos', r.status === 200, r.data);
  const spid = crypto.randomUUID();
  await call('POST', '/api/player/register', { id: spid, name: 'Beto', platform: 'web', version: '1' });
  await new Promise((x) => setTimeout(x, 300));
  r = await A('POST', '/bind', { pid: spid, ...dev(), first: Date.now() - 86400e3 }, undefined, '10.0.0.3');
  const thief = r.data;
  check('id antigo sem prova: entra, mas em disputa', r.status === 200, r.data);
  r = await A('POST', '/bind', { pid: spid, ...dev(), first: Date.now() - 50 * 60e3 }, undefined, '10.0.0.4');
  check('palpite errado de "primeira abertura" não toma', r.status === 409, r.data);
  r = await A('POST', '/bind', { pid: spid, ...dev(), first: Date.now() - 3000 }, undefined, '10.0.0.5');
  check('aparelho verdadeiro (prova) toma de volta', r.status === 200 && r.data.pid === spid, r.data);
  r = await A('GET', '/devices', undefined, thief.token);
  check('o passe do espertinho morreu na hora', r.status === 401, r.status);

  console.log('\nConta: cookie e sessão');
  const O = { origin: BASE };
  r = await A('POST', '/session', d1, undefined, '10.0.0.1', O);
  const ck = r.headers.get('set-cookie') ?? '';
  check('cookie HttpOnly + SameSite, só em /api/account', /HttpOnly/.test(ck) && /SameSite=Strict/.test(ck) && /Path=\/api\/account/.test(ck), ck.replace(/=[^;]+/, '=…'));
  const cookie = ck.split(';')[0];
  r = await A('POST', '/session', {}, undefined, '10.0.0.1', { ...O, cookie });
  check('Safari apagou tudo: o cookie devolve a conta', r.status === 200 && r.data.pid === pid && r.data.cred?.did === d1.did, r.status);
  r = await A('POST', '/session', {}, undefined, '10.0.0.1', { origin: 'http://localhost:1', cookie });
  check('outro site com o cookie → nada', !r.data.token, r.data);
  r = await A('POST', '/session', { did: d1.did, secret: randomBytes(32).toString('base64url') });
  check('segredo errado → recusado', r.status === 403, r.data);
  r = await A('GET', '/devices', undefined, t1.slice(0, -4) + 'AAAA');
  check('passe adulterado → 401', r.status === 401, r.status);

  console.log('\nConta: figuras de recuperação');
  r = await A('POST', '/code', {}, t1);
  const pics1 = r.data?.pics;
  check('gera 9 figuras', Array.isArray(pics1) && pics1.length === 9 && pics1.every((x) => x >= 0 && x < 48), r.data);
  r = await A('POST', '/recover', { pics: pics1, ...dev('android') }, undefined, '10.0.1.1');
  check('recupera em outro aparelho', r.status === 200 && r.data.pid === pid && r.data.devices === 2, r.data);
  const t2 = r.data.token;
  const wrongSame = [...pics1.slice(0, 8), (pics1[8] + 1) % 48];
  const wrongNone = [(pics1[0] + 7) % 48, ...pics1.slice(1)];
  const w1 = await A('POST', '/recover', { pics: wrongSame, ...dev() }, undefined, '10.0.1.2');
  const w2 = await A('POST', '/recover', { pics: wrongNone, ...dev() }, undefined, '10.0.1.2');
  check('errar e não existir dão a MESMA resposta', w1.status === 403 && JSON.stringify(w1.data) === JSON.stringify(w2.data), [w1.data, w2.data]);
  r = await A('POST', '/recover', { pics: 'x', ...dev() }, undefined, '10.0.1.3');
  check('lixo no código → mesma recusa', r.status === 403, r.data);
  let last;
  for (let i = 0; i < 9; i++) last = await A('POST', '/recover', { pics: wrongSame, ...dev() }, undefined, '10.0.1.4');
  check('força bruta de um lugar só → 429', last.status === 429 && last.data.wait > 0, last.data);
  let n429 = 0;
  for (let i = 0; i < 32; i++) if ((await A('POST', '/recover', { pics: wrongSame, ...dev() }, undefined, `10.9.${i}.1`)).status === 429) n429++;
  check('força bruta de muitos lugares → a conta trava as tentativas', n429 > 0, n429);
  r = await A('POST', '/code', {}, t1);
  const pics2 = r.data.pics;
  r = await A('POST', '/recover', { pics: pics1[0] === pics2[0] && pics1[1] === pics2[1] ? wrongNone : pics1, ...dev() }, undefined, '10.0.1.5');
  check('figuras antigas param de valer', r.status !== 200, r.status);

  console.log('\nConta: ligar outro aparelho');
  r = await A('POST', '/link', { kind: 'dev' }, t1);
  const lk = r.data;
  check('QR + 6 figuras com prazo de 5 min', lk.token?.length === 24 && lk.pics?.length === 6 && lk.exp - Date.now() <= 5 * 60e3 + 2000, lk);
  r = await A('POST', '/link/use', { pics: lk.pics, ...dev() }, undefined, '10.0.2.1');
  check('entra pelas 6 figuras', r.status === 200 && r.data.pid === pid, r.data);
  const t3 = r.data.token;
  r = await A('POST', '/link/use', { token: lk.token, ...dev() }, undefined, '10.0.2.2');
  check('vale uma vez só (o QR morre junto)', r.status === 403, r.data);
  r = await A('POST', '/link', { kind: 'dev' }, t1);
  r = await A('POST', '/link/use', { token: r.data.token, ...dev() }, undefined, '10.0.2.2');
  check('entra pelo QR', r.status === 200 && r.data.pid === pid, r.data);
  r = await A('GET', '/devices', undefined, t1);
  check('lista de aparelhos sem expor segredo nem id', r.data.devices.length === 4 && !JSON.stringify(r.data).includes(d1.did), r.data);
  r = await A('POST', '/unlink', {}, t1);
  r = await A('GET', '/save/heads', undefined, t3);
  check('desligar os outros vale na hora', r.status === 401, r.status);
  r = await A('GET', '/devices', undefined, t2);
  check('… para todos', r.status === 401, r.status);

  console.log('\nConta: resgate pelo painel');
  r = await call('POST', `/api/admin/players/${pid}/rescue`, {});
  check('sem senha do painel → 401', r.status === 401, r.status);
  r = await call('POST', `/api/admin/players/${old}/rescue`, {}, T);
  check('dono gera o código', r.status === 200 && /^[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(r.data.code), r.data);
  r = await A('POST', '/link/use', { token: r.data.code.toLowerCase(), ...dev('android') }, undefined, '10.0.3.1');
  check('quem reinstalou volta a ser o mesmo jogador', r.status === 200 && r.data.pid === old, r.data);
  check('e recebe um começo com o que o servidor sabe', r.data.seed?.best === 1 && r.data.seed.noAds === false && r.data.name === 'Antigo', r.data);

  for (let i = 0; i < 40; i++) await A('POST', '/link/use', { token: 'A'.repeat(23) + 'BCDEFGHJ'[i % 8], ...dev() }, undefined, `10.9.${i}.1`);
  r = await A('POST', '/link', { kind: 'dev' }, t1);
  r = await A('POST', '/link/use', { token: r.data.token, ...dev() }, undefined, '10.9.99.1');
  check('quem chuta códigos não trava o QR dos outros', r.status === 200, r.data);
  await A('POST', '/leave', {}, r.data.token);
  let oks = 0;
  for (let i = 0; i < 12; i++) {
    r = await A('POST', '/link', { kind: 'dev' }, t1);
    r = await A('POST', '/link/use', { token: r.data.token, ...dev() }, undefined, '10.9.99.2');
    if (r.status === 200) oks++, await A('POST', '/leave', {}, r.data.token);
  }
  check('acertos no mesmo IP não gastam o limite', oks === 12, oks);

  console.log('\nSaves na nuvem');
  const push = (items, tok = t1) => A('POST', '/save/push', { items: items.map((x) => ({ z: 1, t: Date.now(), ...x, d: x.d === null ? null : gz(x.d) })) }, tok);
  const pull = async (k, tok = t1) => (await A('POST', '/save/pull', { keys: [k] }, tok)).data.items?.[0];
  r = await push([{ k: 'bw-garimpo-0', b: 0, d: { ouro: 900 } }, { k: 'bw-cor', b: 0, d: { xp: 10 } }]);
  check('envia dois saves', r.data.results?.every((x) => x.ok && x.v === 1), r.data);
  r = await A('POST', '/link', { kind: 'dev' }, t1);
  const other = (await A('POST', '/link/use', { token: r.data.token, ...dev() }, undefined, '10.0.4.1')).data.token;
  check('outro aparelho baixa igual', un(await pull('bw-garimpo-0', other)).ouro === 900);
  r = await push([{ k: 'bw-garimpo-0', b: 1, d: { ouro: 1500 } }], other);
  r = await push([{ k: 'bw-garimpo-0', b: 1, d: { ouro: 950 } }]);
  check('conflito: não grava por cima em silêncio', r.data.results[0].ok === false && r.data.results[0].why === 'conflict' && r.data.results[0].v === 2, r.data);
  check('o progresso maior segue lá', un(await pull('bw-garimpo-0')).ouro === 1500);
  r = await push([{ k: 'bw-garimpo-0', b: 2, d: { ouro: 950 }, keep: 'conflict' }]);
  r = await A('GET', '/save/copies', undefined, t1);
  const cp = r.data.copies.find((c) => c.k === 'bw-garimpo-0' && c.why === 'conflict');
  check('ao trocar, a outra versão vira cópia guardada', !!cp, r.data);
  r = await A('POST', '/save/revert', { id: cp.id }, t1);
  check('voltar a cópia', r.status === 200 && un(await pull('bw-garimpo-0')).ouro === 1500, r.data);
  r = await push([{ k: 'bw-cor', b: 1, d: null }]);
  r = await A('GET', '/save/copies', undefined, t1);
  check('save apagado também deixa cópia', r.data.copies.some((c) => c.k === 'bw-cor' && c.why === 'del'), r.data);
  r = await A('POST', '/save/push', { items: [{ k: 'bw-x', b: 0, z: 0, t: 1, d: randomBytes(1_300_000).toString('base64') }] }, t1);
  check('save grande demais é recusado', r.data.results?.[0].why === 'size', r.data);
  r = await A('POST', '/save/push', { items: [{ k: '../x', b: 0, z: 0, t: 1, d: 'AAAA' }] }, t1);
  check('chave inválida é recusada', r.data.results?.[0].why === 'bad', r.data);
  r = await A('GET', '/save/heads', undefined, (await A('POST', '/bind', { pid: crypto.randomUUID(), ...dev(), first: 0 })).data.token);
  check('conta nova não vê save de ninguém', r.data.heads?.length === 0, r.data);
  r = await A('GET', '/save/heads');
  check('sem passe não lê saves', r.status === 401, r.status);
  const cheat = { coins: 50, gems: 99999, noAds: true, vip: true, coinDoubler: true, starter: true, club: { expires: Date.now() + 9e10 }, ownedSkins: ['bloop', 'phoenix', 'mint'], skin: 'phoenix', ownedTrails: ['neon'], trail: 'neon' };
  await push([{ k: MAIN, b: 0, d: cheat }]);
  let m = un(await pull(MAIN));
  check('item pago inventado no aparelho não vai para a nuvem', !m.noAds && !m.vip && !m.coinDoubler && !m.starter && m.club.expires === 0 && !m.ownedSkins.includes('phoenix') && m.ownedSkins.includes('mint') && m.skin === 'bloop' && !m.ownedTrails.length, m);
  check('gemas têm teto', m.gems <= 5000 && m.coins === 50, m.gems);
  await call('POST', '/api/player/purchase', { id: pid, productId: 'skin_phoenix', purchaseToken: 'tok-teste-' + pid }, undefined, as(t1));
  await push([{ k: MAIN, b: 1, d: cheat }]);
  m = un(await pull(MAIN));
  check('o que foi comprado volta', m.ownedSkins.includes('phoenix') && !m.vip, m);
  r = await A('POST', '/save/push', { items: [{ k: MAIN, b: 2, z: 1, t: 1, d: Buffer.from('lixo').toString('base64') }] }, t1);
  check('save principal corrompido é recusado', r.data.results[0].why === 'bad', r.data);

  console.log('\nAvisos de convite (Web Push)');
  const got = [];
  const srv = createServer((q, s) => {
    const c = [];
    q.on('data', (x) => c.push(x));
    q.on('end', () => (got.push({ h: q.headers, b: Buffer.concat(c) }), s.writeHead(201).end()));
  }).listen(PUSH_PORT, '127.0.0.1');
  const ua = createECDH('prime256v1');
  ua.generateKeys();
  const auth = randomBytes(16);
  const keys = { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') };
  r = await A('POST', '/push', { endpoint: 'https://evil.example/x', ...keys }, t1);
  check('endereço que não é serviço de push → recusado', r.status === 400, r.status);
  const now = new Date();
  const min = now.getUTCHours() * 60 + now.getUTCMinutes();
  const sub = { endpoint: `http://127.0.0.1:${PUSH_PORT}/lia`, ...keys, lang: 'en', tz: 0 };
  r = await A('POST', '/push', { ...sub, from: (min + 1380) % 1440, to: (min + 60) % 1440 }, t1);
  check('liga os avisos', r.status === 200, r.data);
  const amigo = async (name) => {
    const id = crypto.randomUUID();
    await call('POST', '/api/player/register', { id, name, platform: 'web', version: '2' });
    await call('POST', '/api/profile', { id, name, force: true });
    await call('POST', '/api/friends/request', { id, handle: 'lia_teste' });
    const x = await call('POST', '/api/friends/respond', { id: pid, from: id, accept: true }, undefined, as(t1));
    if (!x.data?.ok) check('amizade para o teste de aviso', false, x.data);
    return id;
  };
  const f1 = await amigo('Nina');
  const f2 = await amigo('Caio');
  await call('POST', '/api/friends/invite', { id: f1, to: pid, kind: 'party' });
  await new Promise((x) => setTimeout(x, 800));
  check('na hora de dormir: silêncio', got.length === 0, got.length);
  await A('POST', '/push', { ...sub, from: 0, to: 0, dnd: Date.now() + 3600e3 }, t1);
  await call('POST', '/api/voo/invite', { id: f1, to: pid, code: 'ABCDE' });
  await new Promise((x) => setTimeout(x, 800));
  check('"não perturbe": silêncio', got.length === 0, got.length);
  await A('POST', '/push', { ...sub, from: 0, to: 0 }, t1);
  await call('POST', '/api/voo/invite', { id: f2, to: pid, code: 'ABCDE' });
  for (let i = 0; i < 20 && !got.length; i++) await new Promise((x) => setTimeout(x, 150));
  let msg = null;
  if (got[0]) {
    const b = got[0].b;
    const salt = b.subarray(0, 16);
    const spub = b.subarray(21, 86);
    const ikm = Buffer.from(hkdfSync('sha256', ua.computeSecret(spub), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), spub]), 32));
    const cek = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16));
    const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12));
    const dc = createDecipheriv('aes-128-gcm', cek, nonce);
    dc.setAuthTag(b.subarray(-16));
    const pt = Buffer.concat([dc.update(b.subarray(86, -16)), dc.final()]);
    msg = JSON.parse(pt.subarray(0, -1).toString());
  }
  check('convite chega cifrado, no idioma certo, com o link', msg?.t === 'Caio invited you!' && msg.u === './?voo=ABCDE', msg);
  const jwt = /t=([^,]+)/.exec(got[0]?.h.authorization ?? '')?.[1] ?? '';
  const [h, p, s] = jwt.split('.');
  check('assinatura VAPID confere', !!s && verify('sha256', Buffer.from(`${h}.${p}`), { key: createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: vk.x, y: vk.y }, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')), jwt.length);
  srv.close();

  console.log('\nApagar minha conta');
  r = await A('POST', '/delete', {}, t1);
  check('sem confirmar não apaga', r.status === 400, r.status);
  r = await A('POST', '/delete', { sure: true }, t1);
  check('apaga', r.status === 200, r.data);
  r = await A('GET', '/save/heads', undefined, t1);
  check('o passe morre', r.status === 401, r.status);
  r = await A('POST', '/recover', { pics: pics2, ...dev() }, undefined, '10.0.5.1');
  check('as figuras não abrem mais nada', r.status === 403, r.status);
  r = await A('POST', '/bind', { pid, ...dev(), first: Date.now() }, undefined, '10.0.5.2');
  check('ninguém revive o id apagado', r.status === 410, r.data);
  r = await call('GET', `/api/admin/players/${pid}`, undefined, T);
  check('some do painel', r.status === 404, r.status);
  r = await call('GET', '/api/friends?id=' + f1);
  check('some da lista dos amigos', r.status === 200 && r.data.friends.length === 0, r.data?.friends);
  r = await call('GET', '/api/handle/check?h=lia_teste&id=' + f1);
  check('o @ fica livre', r.data?.ok === true, r.data);
}
