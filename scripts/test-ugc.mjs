/**
 * Publicação do Bloop Studio: versões, revisão, anexos e quem pode ver o quê (docs/LOJA-TV.md) — chamado por
 * scripts/test-server.mjs (só esta parte: ONLY=ugc npm run -s test:server).
 * Faz o papel do autor, do ADM e de quem tenta ver o que não pode.
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { crc32, deflateSync } from 'node:zlib';
import { build } from 'esbuild';

const load = async (file) => {
  const out = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', platform: 'neutral' });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
};

/* ---------------- arquivos de teste ---------------- */

const chunk = (type, data) => {
  const b = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const o = Buffer.alloc(b.length + 8);
  o.writeUInt32BE(data.length, 0);
  b.copy(o, 4);
  o.writeUInt32BE(crc32(b), b.length + 4);
  return o;
};
const png = (w = 4, h = 4, extra = []) => {
  const hd = Buffer.alloc(13);
  hd.writeUInt32BE(w, 0), hd.writeUInt32BE(h, 4), (hd[8] = 8), (hd[9] = 2);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', hd), ...extra, chunk('IDAT', deflateSync(randomBytes((w * 3 + 1) * h))), chunk('IEND', Buffer.alloc(0))]);
};
const seg = (m, data) => Buffer.concat([Buffer.from([0xff, m, (data.length + 2) >> 8, (data.length + 2) & 255]), data]);
/** JPEG mínimo (estrutura válida) com EXIF girado e GPS, e um vídeo colado depois do fim */
const exif = Buffer.concat([Buffer.from('Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0', 'latin1'), Buffer.from('GPS-SEGREDO')]);
const jpeg = Buffer.concat([
  Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')), seg(0xe1, exif), seg(0xfe, Buffer.from('COMENTARIO')),
  seg(0xc0, Buffer.from([8, 0, 20, 0, 30, 1, 1, 0x11, 0])), seg(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd0, 4, 0xff, 0xd9]), Buffer.from('VIDEO-ESCONDIDO'),
]);
const box = (type, ...d) => {
  const b = Buffer.concat(d);
  const h = Buffer.alloc(8);
  h.writeUInt32BE(b.length + 8, 0), h.write(type, 4, 'latin1');
  return Buffer.concat([h, b]);
};
const mp4 = (brand = 'isom', handler = 'vide', pad = 64) =>
  Buffer.concat([
    box('ftyp', Buffer.from(brand + '\0\0\0\0isom', 'latin1')),
    box('moov', box('trak', box('mdia', box('hdlr', Buffer.from('\0\0\0\0\0\0\0\0' + handler + '\0\0\0\0\0\0\0\0\0\0\0\0\0', 'latin1')))), box('udta', Buffer.from('-23.55-46.63 LUGAR'))),
    box('mdat', Buffer.alloc(pad, 7)),
  ]);

/* ---------------- sem servidor: migração e leitura dos arquivos ---------------- */

const OLD_ITEMS = `CREATE TABLE items (id TEXT PRIMARY KEY, type TEXT NOT NULL, author TEXT NOT NULL, aid TEXT NOT NULL, aname TEXT NOT NULL, title TEXT NOT NULL, descr TEXT NOT NULL, category TEXT NOT NULL, kind TEXT NOT NULL, tags TEXT NOT NULL, meta TEXT NOT NULL, thumbs TEXT NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', flags TEXT NOT NULL DEFAULT '[]', created INTEGER NOT NULL, updated INTEGER NOT NULL, reviewed INTEGER, reviewer TEXT NOT NULL DEFAULT '', likes INTEGER NOT NULL DEFAULT 0, uses INTEGER NOT NULL DEFAULT 0, plays INTEGER NOT NULL DEFAULT 0, favs INTEGER NOT NULL DEFAULT 0, reports INTEGER NOT NULL DEFAULT 0)`;

export async function testUgcUnits({ check }) {
  console.log('\nEstúdio: criações antigas viram V1');
  const { setupUgc } = await load('server/ugc-schema.ts');
  const db = new DatabaseSync(':memory:');
  const sql = {
    exec(q, ...a) {
      const rows = /^\s*SELECT/i.test(q) ? db.prepare(q).all(...a) : (a.length ? db.prepare(q).run(...a) : db.exec(q), []);
      return { toArray: () => rows };
    },
  };
  db.exec(OLD_ITEMS);
  const ins = db.prepare(`INSERT INTO items (id, type, author, aid, aname, title, descr, category, kind, tags, meta, thumbs, status, reason, flags, created, updated, reviewed, reviewer, likes, plays, reports) VALUES (?, ?, 'autor-0001', 'u1', 'Lia', ?, 'd', 'maps', 'map', '["corrida"]', '{"parts":3}', '["data:x"]', ?, ?, '["f"]', 100, 200, 300, 'dono', 7, 9, 2)`);
  for (const [id, type, st, why] of [['a', 'criacao', 'approved', ''], ['b', 'criacao', 'pending', ''], ['c', 'criacao', 'rejected', 'feio'], ['d', 'criacao', 'hidden', 'denúncias'], ['tv_e', 'filme', 'approved', '']]) ins.run(id, type, 'T' + id, st, why);
  const before = db.prepare('SELECT * FROM items ORDER BY id').all();
  let n = 0;
  const code = () => ['AAAAAAAA', 'AAAAAAAA', 'BBBBBBBB', 'CCCCCCCC', 'DDDDDDDD', 'EEEEEEEE'][n++];
  setupUgc(sql, code);
  const items = db.prepare('SELECT * FROM items ORDER BY id').all();
  const vers = db.prepare('SELECT * FROM versions ORDER BY id').all();
  check('nenhuma coluna antiga mudou', before.every((r, i) => Object.entries(r).every(([k, v]) => items[i][k] === v)));
  check('cada criação tem a V1 apontando para o conteúdo antigo', vers.length === 4 && vers.every((x) => x.v === 1 && x.kv === 'ugc:c:' + x.id && x.title === 'T' + x.id), vers);
  check('no ar / na fila conforme o estado antigo', JSON.stringify(items.map((x) => [x.id, x.live, x.pend, x.lastv])) === '[["a",1,0,1],["b",0,1,1],["c",0,0,1],["d",1,0,1],["tv_e",0,0,0]]', items.map((x) => [x.id, x.live, x.pend, x.lastv]));
  check('códigos sem repetir; filme não tem', new Set(items.map((x) => x.code)).size === 5 && items[4].code === '' && items.slice(0, 4).every((x) => x.code.length === 8), items.map((x) => x.code));
  check('recusa antiga guarda o motivo; ocultada segue aprovada por dentro', vers[2].status === 'rejected' && vers[2].reason === 'feio' && vers[3].status === 'approved');
  setupUgc(sql, code);
  check('rodar de novo não muda nada', JSON.stringify(db.prepare('SELECT * FROM items ORDER BY id').all()) === JSON.stringify(items) && db.prepare('SELECT COUNT(*) AS c FROM versions').get().c === 4);
  let fixed = '';
  try {
    db.exec(`UPDATE versions SET kv = 'outro' WHERE id = 'a'`);
  } catch (e) {
    fixed = e.message;
  }
  check('o banco recusa mudar o conteúdo de uma versão', /imutavel/.test(fixed), fixed);

  console.log('\nEstúdio: fotos e vídeos conferidos pelos bytes');
  const { readMedia } = await load('server/media.ts');
  const txt = (m) => Buffer.from(m.data).toString('latin1');
  let m = readMedia(png(40, 30, [chunk('tEXt', Buffer.from('GPS\0-23.55')), chunk('eXIf', Buffer.from('LUGAR'))]));
  check('PNG: tamanho certo e sem metadados', m?.mime === 'image/png' && m.w === 40 && m.h === 30 && !/GPS|LUGAR/.test(txt(m)));
  m = readMedia(jpeg);
  check('JPEG: sem GPS, comentário nem vídeo escondido; mantém a rotação', m?.mime === 'image/jpeg' && m.w === 30 && m.h === 20 && !/SEGREDO|COMENTARIO|ESCONDIDO/.test(txt(m)) && m.data[31] === 6 && !!readMedia(m.data), m && txt(m));
  const vp8 = Buffer.from([0, 0, 0, 0x9d, 1, 0x2a, 16, 0, 9, 0, 1, 2]);
  const x8 = Buffer.from([0x0c, 0, 0, 0, 15, 0, 0, 8, 0, 0]);
  const riff = (...c) => {
    const b = Buffer.concat([Buffer.from('WEBP'), ...c.map(([t, d]) => Buffer.concat([Buffer.from(t), Buffer.from([d.length, 0, 0, 0]), d, Buffer.alloc(d.length & 1)]))]);
    return Buffer.concat([Buffer.from('RIFF'), Buffer.from([b.length & 255, b.length >> 8, 0, 0]), b]);
  };
  m = readMedia(riff(['VP8X', x8], ['VP8 ', vp8], ['EXIF', Buffer.from('LUGAR!')]));
  check('WebP: sem EXIF', m?.mime === 'image/webp' && m.w === 16 && m.h === 9 && !/LUGAR/.test(txt(m)) && m.data[20] === 0);
  m = readMedia(mp4());
  check('MP4: vídeo aceito, sem o lugar da gravação', m?.mime === 'video/mp4' && !/LUGAR/.test(txt(m)));
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from('....webm........V_VP9' + 'x'.repeat(40))]);
  check('WebM: vídeo aceito', readMedia(webm)?.mime === 'video/webm');
  const bad = { html: Buffer.from('<html><script>alert(1)</script></html>        '), svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="x"></svg>'), gif: Buffer.from('GIF89a' + 'x'.repeat(60)), 'png cortado': png(40, 30).subarray(0, 60), 'jpeg cortado': jpeg.subarray(0, 90), 'png gigante': png(4, 4).fill(0x7f, 16, 20), 'heic (ftyp)': mp4('heic'), 'mp4 só com som': mp4('isom', 'soun'), 'mp4 cortado': mp4().subarray(0, 140), vazio: Buffer.alloc(0) };
  check('recusa disfarces, cortados e gigantes', Object.values(bad).every((b) => readMedia(b) === null), Object.entries(bad).filter(([, b]) => readMedia(b)).map(([k]) => k));
}

/* ---------------- com servidor ---------------- */

export async function testUgc({ BASE, call, check, T }) {
  await testUgcUnits({ check });
  const auth = (tok) => (tok ? { 'x-bloop-auth': tok } : {});
  const player = async (name) => {
    const pid = crypto.randomUUID();
    await call('POST', '/api/player/register', { id: pid, name, platform: 'web', version: '2' });
    const did = [...randomBytes(20)].map((b) => 'abcdefghijklmnopqrstuvwxyz012345'[b % 32]).join('');
    const r = await call('POST', '/api/account/bind', { pid, did, secret: randomBytes(32).toString('base64url'), plat: 'web', first: Date.now() - 2000 }, undefined, { 'cf-connecting-ip': '10.7.0.' + ((Math.random() * 250) | 0) });
    if (!r.data?.token) check('conta para o teste', false, r.data);
    return { pid, tok: r.data.token };
  };
  const ana = await player('Ana');
  const beto = await player('Beto');
  const id = 'c' + randomBytes(8).toString('hex');
  const thumb = () => 'data:image/png;base64,' + png(12, 8).toString('base64');
  const make = (name, colour = '#ff0000', cid = id, more = {}) => ({ v: 4, id: cid, kind: 'map', name, author: 'x', parts: [{ id: 1, t: 'box', p: [0, 0, 0], s: [1, 1, 1], m: 0 }], joints: [], logic: [], materials: [{ c: colour, k: 'plastic' }], worldKind: 'flat', ...more });
  const publish = (who, creation, more = {}) => call('POST', '/api/ugc/publish', { id: who.pid, creation, category: 'maps', thumbs: [thumb()], dailyLimit: 20, ...more }, undefined, auth(who.tok));
  const get = (path, who, tok = who?.tok) => call('GET', path + (who ? (path.includes('?') ? '&' : '?') + 'pid=' + who.pid : ''), undefined, undefined, auth(tok));
  const adm = (m, p, b, tok = T) => call(m, '/api/admin/ugc' + p, b, tok);
  const review = (v, status, more = {}, cid = id) => adm('POST', `/item/${cid}/review`, { v, status, reason: 'motivo do teste', ...more });
  const colour = (r) => r.data?.creation?.materials?.[0]?.c;
  const inStore = async (cid = id) => (await call('GET', '/api/ugc/browse?sort=new&limit=60')).data.items.find((x) => x.id === cid);
  const upload = (buf, v = 1, tok = T, cid = id, h = {}) => fetch(`${BASE}/api/admin/ugc/item/${cid}/file?v=${v}`, { method: 'POST', headers: { ...(tok ? { authorization: 'Bearer ' + tok } : {}), 'content-type': 'application/octet-stream', ...h }, body: buf }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));
  let r;

  console.log('\nEstúdio: publicar e versões');
  r = await publish(ana, make('Pista', '#ff0000'));
  check('V1 entra na fila com código', r.data?.ok === true && r.data.listing.review === 'pending' && r.data.listing.v === 1 && r.data.listing.live === 0 && /^[A-Z0-9]{8}$/.test(r.data.listing.code), r.data);
  const code = r.data.listing.code;
  check('sem aprovação não aparece na loja', !(await inStore()));
  const body = { id: ana.pid, creation: make('Pista', '#00ff00'), category: 'maps', thumbs: [thumb()], dailyLimit: 20 };
  r = await call('POST', '/api/ugc/publish', body, undefined, auth(ana.tok));
  const again = await call('POST', '/api/ugc/publish', body, undefined, auth(ana.tok));
  check('novo envio = V2; repetir o mesmo envio não cria V3', r.data.listing.v === 2 && again.data?.ok && again.data.listing.v === 2, [r.data, again.data]);
  r = await get('/api/ugc/versions?id=' + id, ana);
  check('autor vê a lista de versões', JSON.stringify(r.data?.items?.map((x) => [x.v, x.status])) === '[[2,"pending"],[1,"replaced"]]' && r.data.code === code, r.data);
  const twin = 'c' + randomBytes(8).toString('hex');
  const tb = { ...body, creation: make('Dupla', '#00ff00', twin) };
  const pair = await Promise.all([1, 2].map(() => call('POST', '/api/ugc/publish', tb, undefined, auth(ana.tok))));
  r = await get('/api/ugc/versions?id=' + twin, ana);
  check('dois envios iguais ao mesmo tempo = uma versão só', pair.every((x) => x.data?.ok) && r.data?.items?.length === 1 && (await get('/api/ugc/get?id=' + twin, ana)).status === 200, r.data);
  r = await publish(beto, make('Roubada'));
  check('outro jogador não publica por cima da criação', r.data?.ok === false && r.data.error === 'invalid', r.data);

  console.log('\nEstúdio: quem não pode ver não sabe que existe');
  const none = await call('GET', '/api/ugc/open?code=ZZZZZZZZ');
  check('código inexistente → 404 "Não encontrado ou expirado"', none.status === 404 && none.data.message === 'Não encontrado ou expirado', none.data);
  const same = (x) => x.status === 404 && JSON.stringify(x.data) === JSON.stringify(none.data);
  const tries = {
    'estranho, por código': () => get('/api/ugc/open?code=' + code),
    'estranho, por código e versão': () => get(`/api/ugc/open?code=${code}-V1`),
    'versão que não existe': () => get(`/api/ugc/open?code=${code}-V9`),
    'outro jogador com o passe dele': () => get('/api/ugc/open?code=' + code, beto),
    'id da autora sem o passe': () => get('/api/ugc/open?code=' + code, ana, ''),
    'id da autora com o passe de outro': () => get('/api/ugc/open?code=' + code, ana, beto.tok),
    'passe inventado': () => get('/api/ugc/open?code=' + code, ana, ana.tok.slice(0, -4) + 'AAAA'),
    'pelo id': () => get('/api/ugc/get?id=' + id),
    'pelo id e versão': () => get(`/api/ugc/get?id=${id}&v=1`, beto),
    'id que não existe': () => get('/api/ugc/get?id=cnaoexiste'),
    'versão com lixo': () => get(`/api/ugc/get?id=${id}&v=1%20OR%201`),
    'código com lixo': () => get("/api/ugc/open?code=' OR 1=1--"),
    'sem código': () => get('/api/ugc/open'),
    'lista de versões (outro jogador)': () => get('/api/ugc/versions?id=' + id, beto),
    'lista de versões (sem passe)': () => get('/api/ugc/versions?id=' + id, ana, ''),
    'senha de ADM na rota comum': () => call('GET', '/api/ugc/open?code=' + code, undefined, T),
  };
  for (const [n, f] of Object.entries(tries)) {
    const x = await f();
    check(n + ' → a mesma resposta', same(x), [x.status, x.data]);
  }
  r = await fetch(`${BASE}/api/ugc/thumb?id=${id}&n=0&pid=${ana.pid}`);
  check('miniatura pendente não abre só com o id da autora', r.status === 404, r.status);
  r = await get(`/api/ugc/open?code=${code.toLowerCase()}%20v1`, ana);
  check('a autora abre qualquer versão sua (código minúsculo e com espaço)', r.status === 200 && r.data.v === 1 && colour(r) === '#ff0000', r.data);
  r = await get('/api/ugc/open?code=' + code, ana);
  check('sem dizer a versão: a última', r.data?.v === 2 && colour(r) === '#00ff00', r.data?.v);

  console.log('\nEstúdio: rotas do ADM');
  for (const [m, p, b] of [['GET', '/open?code=' + code], ['GET', `/open?id=${id}&v=1`], ['GET', '/item/' + id], ['GET', '/queue'], ['GET', '/file/abcdefghij'], ['POST', `/item/${id}/review`, { v: 1, status: 'approved' }]]) {
    for (const [n, tok] of [['sem sessão', ''], ['com o passe da autora', ana.tok], ['sessão adulterada', T.slice(0, -2) + (T.endsWith('AA') ? 'BB' : 'AA')]]) {
      r = await adm(m, p, b, tok);
      check(`${m} ${p.split(/[/?]/)[1]} ${n} → 401`, r.status === 401 && !r.data.creation, r.status);
    }
  }
  r = await upload(png(), 1, '');
  check('anexar sem sessão → 401', r.status === 401, r.status);
  check('nada mudou com as tentativas', !(await inStore()));
  r = await adm('GET', '/open?code=' + code);
  check('ADM abre o código pendente e joga (a que espera revisão)', r.data?.v === 2 && colour(r) === '#00ff00', r.data);
  r = await adm('GET', `/open?code=${code}-V1`);
  check('ADM abre a V1', r.data?.v === 1 && colour(r) === '#ff0000', r.data?.v);
  r = await adm('GET', '/open?code=ZZZZZZZZ');
  check('ADM: código que não existe → 404', r.status === 404, r.data);
  r = await adm('GET', '/queue?status=review&type=criacao&limit=100');
  const q = r.data?.items?.find((x) => x.id === id);
  check('fila mostra a versão, o código e o que está no ar', q?.v === 2 && q.code === code && q.live === 0 && q.status === 'pending', q && { ...q, thumbs: 0 });

  console.log('\nEstúdio: aprovar, atualizar e voltar');
  r = await adm('POST', `/item/${id}/review`, { status: 'approved' });
  check('aprovar sem dizer a versão → recusado', r.status === 409, r.data);
  r = await review(9, 'approved');
  check('aprovar versão que não existe → 404', r.status === 404, r.data);
  r = await review(1, 'approved');
  check('aprovar a V1 (trocada pela V2) põe a V1 no ar', r.status === 200 && r.data.live === 1, r.data);
  r = await get('/api/ugc/open?code=' + code);
  check('todo mundo abre a V1', r.status === 200 && r.data.v === 1 && colour(r) === '#ff0000' && r.data.listing.review === undefined && r.data.live === undefined, r.data);
  check('… e nada diz que há outra versão', !JSON.stringify(r.data).includes('"pend"') && r.data.listing.v === undefined, r.data?.listing);
  check('a V2 na fila continua fechada', same(await get(`/api/ugc/open?code=${code}-V2`)) && same(await get(`/api/ugc/get?id=${id}&v=2`, beto)));
  check('na loja com o título da V1', (await inStore())?.name === 'Pista');
  const oldThumb = (await inStore()).thumb;
  r = await review(2, 'approved');
  check('aprovar a V2 troca a do ar', r.data?.live === 2 && colour(await get('/api/ugc/get?id=' + id)) === '#00ff00', r.data);
  check('o endereço da miniatura muda junto (cache)', (await inStore()).thumb !== oldThumb);
  await call('POST', '/api/ugc/like', { id: beto.pid, item: id, on: true }, undefined, auth(beto.tok));
  r = await publish(ana, make('Pista nova', '#0000ff'));
  check('V3 enviada: a V2 segue no ar, com o nome e as curtidas dela', r.data.listing.v === 3 && r.data.listing.live === 2 && r.data.listing.review === 'pending' && (await inStore())?.name === 'Pista' && (await inStore()).likes === 1 && colour(await get('/api/ugc/get?id=' + id)) === '#00ff00', r.data);
  r = await adm('GET', '/queue?status=review&type=criacao&limit=100');
  check('a atualização aparece na fila', r.data.items.some((x) => x.id === id && x.v === 3 && x.live === 2), r.data.items.length);

  console.log('\nEstúdio: recusar com motivo, foto e vídeo');
  r = await adm('POST', `/item/${id}/review`, { v: 3, status: 'rejected' });
  check('recusar sem motivo → 400', r.status === 400, r.data);
  const ph = await upload(jpeg, 3);
  const vd = await upload(mp4(), 3);
  check('foto e vídeo aceitos; o tipo vem dos bytes', ph.data?.file?.mime === 'image/jpeg' && vd.data?.file?.mime === 'video/mp4', [ph.data, vd.data]);
  r = await upload(Buffer.from('<html><script>alert(1)</script></html>'), 3, T, id, { 'content-type': 'image/png' });
  check('página disfarçada de foto → 415', r.status === 415, r.data);
  r = await upload(png(1100, 1000), 3);
  check('foto de mais de 3 MB → 413', r.status === 413, r.data);
  r = await upload(mp4('isom', 'vide', 20 * 1024 * 1024), 3).catch(() => ({ status: 413 }));
  check('vídeo de mais de 20 MB → 413', r.status === 413, r.data);
  r = await upload(png(), 9);
  check('anexo para versão que não existe → 404', r.status === 404, r.data);
  const other = await upload(png(), 1);
  r = await review(3, 'rejected', { attach: [other.data.file.id] });
  check('anexo feito para outra versão não vale', r.status === 400 && r.data.error === 'bad_attach', r.data);
  r = await review(3, 'rejected', { attach: ['abcdefghijklmnop'] });
  check('anexo inventado não vale', r.status === 400, r.data);
  const file = (f, who, tok = who?.tok) => fetch(`${BASE}/api/ugc/review/file?f=${f}${who ? '&pid=' + who.pid : ''}`, { headers: auth(tok) });
  check('a autora não vê o anexo antes de a resposta ser enviada', (await file(ph.data.file.id, ana)).status === 404);
  r = await review(3, 'rejected', { reason: 'Tem uma placa com telefone.', attach: [ph.data.file.id, vd.data.file.id] });
  check('V3 recusada; a V2 segue no ar', r.status === 200 && r.data.live === 2 && (await inStore())?.name === 'Pista', r.data);
  r = await review(3, 'rejected', { attach: [ph.data.file.id] });
  check('o mesmo anexo não serve duas vezes', r.status === 400, r.data);

  console.log('\nEstúdio: a resposta chega para a autora');
  r = await get('/api/ugc/reviews', ana);
  const note = r.data?.items?.[0];
  check('motivo, versão e anexos no sino', note?.status === 'rejected' && note.v === 3 && note.live === 2 && note.reason === 'Tem uma placa com telefone.' && note.files.length === 2 && note.seen === false && note.name === 'Pista nova' && note.code === code, note);
  check('sem dizer quem revisou', !/admin|dono|"by"|reviewer/.test(JSON.stringify(r.data)), r.data);
  const f1 = await file(ph.data.file.id, ana);
  const bytes = Buffer.from(await f1.arrayBuffer()).toString('latin1');
  check('ela abre a foto, já sem GPS e com cabeçalhos seguros', f1.status === 200 && f1.headers.get('content-type') === 'image/jpeg' && f1.headers.get('x-content-type-options') === 'nosniff' && /no-store/.test(f1.headers.get('cache-control')) && !/SEGREDO/.test(bytes), f1.status);
  check('e o vídeo', (await file(vd.data.file.id, ana)).headers.get('content-type') === 'video/mp4');
  for (const [n, who, tok] of [['ninguém', null, ''], ['outro jogador', beto, beto.tok], ['id da autora sem passe', ana, ''], ['id da autora com passe de outro', ana, beto.tok]]) {
    const x = await file(ph.data.file.id, who, tok);
    check(`anexo fechado para: ${n}`, x.status === 404 && (await x.json()).message === 'Não encontrado ou expirado', x.status);
  }
  r = await get('/api/ugc/reviews', ana, '');
  check('respostas dela não abrem sem o passe', r.status === 401, r.status);
  r = await get('/api/ugc/reviews', beto);
  check('outro jogador não recebe nada', r.data?.items?.length === 0, r.data);
  r = await call('POST', '/api/ugc/reviews/ok', { id: beto.pid, rid: note.rid }, undefined, auth(beto.tok));
  check('outro jogador não marca como vista', same(r), r.data);
  r = await call('POST', '/api/ugc/reviews/ok', { id: ana.pid, rid: note.rid }, undefined, auth(ana.tok));
  check('ela toca OK', r.data?.ok === true && (await get('/api/ugc/reviews', ana)).data.items[0].seen === true, r.data);
  r = await get('/api/ugc/mine?type=criacao', ana);
  const mine = r.data?.items?.find((x) => x.id === id);
  check('em "minhas publicações": a última recusada, com motivo, e a V2 no ar', mine?.review === 'rejected' && mine.reviewReason === 'Tem uma placa com telefone.' && mine.v === 3 && mine.live === 2, mine && { ...mine, thumb: 0 });
  r = await get(`/api/ugc/open?code=${code}-V3`, ana);
  check('ela ainda abre a versão recusada para corrigir', r.status === 200 && colour(r) === '#0000ff', r.status);
  check('ninguém mais abre', same(await get(`/api/ugc/open?code=${code}-V3`, beto)));
  r = await adm('GET', `/open?code=${code}-V3`);
  check('o ADM joga a recusada', r.status === 200 && r.data.v === 3, r.status);

  console.log('\nEstúdio: a V1 segue, a V2 não');
  r = await review(2, 'rejected', { back: 3 });
  check('voltar para uma versão recusada → 400', r.status === 400 && r.data.error === 'bad_back', r.data);
  r = await review(2, 'rejected', { back: 9 });
  check('voltar para uma versão que não existe → 400', r.status === 400, r.data);
  check('… e a V2 continua no ar', colour(await get('/api/ugc/get?id=' + id)) === '#00ff00');
  r = await review(2, 'rejected', { back: 1 });
  check('recusar a V2 voltando para a V1', r.data?.live === 1 && colour(await get('/api/ugc/open?code=' + code)) === '#ff0000', r.data);
  check('a V2 fechou para todos', same(await get(`/api/ugc/open?code=${code}-V2`)));
  r = await adm('GET', `/item/${id}?v=2`);
  check('ADM vê versões e histórico', r.data?.item?.v === 2 && r.data.item.versions.length === 3 && r.data.item.history.length === 4 && r.data.item.history.some((h) => h.files.length === 2) && r.data.content?.parts === 1 && !('kv' in r.data.item), r.data?.item && { v: r.data.item.versions.length, h: r.data.item.history });
  r = await review(2, 'hidden');
  check('tirar do ar uma versão que não está no ar → 409', r.status === 409, r.data);
  r = await review(1, 'hidden');
  check('tirar do ar: some da loja e do código', !(await inStore()) && same(await get('/api/ugc/open?code=' + code)), r.data);
  await publish(ana, make('Pista 4', '#ffffff'));
  check('mandar versão nova não desfaz a retirada', !(await inStore()) && same(await get('/api/ugc/open?code=' + code)));
  r = await review(1, 'approved');
  check('o ADM devolve a V1 ao ar; a V4 segue na fila', colour(await get('/api/ugc/open?code=' + code)) === '#ff0000' && (await adm('GET', '/queue?status=review&limit=100')).data.items.some((x) => x.id === id && x.v === 4), r.data);

  console.log('\nEstúdio: "minhas publicações" sem o passe');
  r = await get('/api/ugc/mine?type=criacao', ana);
  check('com o passe: vê tudo, com o estado', r.data?.proven === true && r.data.items.some((x) => x.id === twin && x.review === 'pending'), r.data);
  r = await get('/api/ugc/mine?type=criacao', ana, '');
  check('conta protegida: só o id é recusado', r.status === 401, r.status);
  const solto = { pid: crypto.randomUUID(), tok: '' };
  await call('POST', '/api/player/register', { id: solto.pid, name: 'Solto', platform: 'web', version: '2' });
  const sid = 'c' + randomBytes(8).toString('hex');
  r = await publish(solto, make('Segredo', '#123456', sid));
  check('sem conta também publica', r.data?.ok === true && r.data.listing.review === 'pending', r.data);
  await review(1, 'rejected', { reason: 'MOTIVO SECRETO' }, sid);
  const spy = await get('/api/ugc/mine?type=criacao', solto);
  check('quem só sabe o id não vê item, motivo nem miniatura', spy.status === 200 && spy.data.proven === false && spy.data.items.length === 0 && !/MOTIVO|Segredo|data:image/.test(JSON.stringify(spy.data)), spy.data);
  r = await get('/api/ugc/reviews', solto);
  check('… nem a resposta da revisão', !JSON.stringify(r.data).includes('MOTIVO'), r.data);
  r = await publish(solto, make('Segredo 2', '#654321', sid));
  check('sem conta reenvia a própria criação (V2)', r.data?.ok === true && r.data.listing.v === 2, r.data);
  await review(2, 'approved', {}, sid);
  await publish(solto, make('Segredo 3', '#999999', sid));
  r = await get('/api/ugc/mine?type=criacao', solto);
  check('sem passe: só a aprovada, sem estado da que espera', r.data.items.length === 1 && r.data.items[0].name === 'Segredo 2' && !('review' in r.data.items[0]) && !('reviewReason' in r.data.items[0]) && !('live' in r.data.items[0]) && !/Segredo 3|data:image/.test(JSON.stringify(r.data)), r.data.items);
  await call('POST', '/api/ugc/unpublish', { id: solto.pid, item: sid });

  console.log('\nEstúdio: ADM de dentro do app (CORS)');
  const cors = (path, origin, method = 'OPTIONS', tok = '') => fetch(BASE + path, { method, headers: { origin, ...(method === 'OPTIONS' ? { 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) } });
  const acao = (x) => x.headers.get('access-control-allow-origin');
  let c = await cors('/api/admin/ugc/queue', 'https://localhost');
  check('app: preflight aceita só a origem do app e o cabeçalho da sessão', c.status === 204 && acao(c) === 'https://localhost' && /authorization/.test(c.headers.get('access-control-allow-headers')) && !c.headers.get('access-control-allow-credentials'), [c.status, acao(c)]);
  c = await cors('/api/admin/ugc/queue', 'https://localhost', 'GET');
  check('app sem sessão → 401 (que ele consegue ler)', c.status === 401 && acao(c) === 'https://localhost', c.status);
  c = await cors('/api/admin/ugc/queue', 'https://localhost', 'GET', T);
  check('app com sessão → abre a fila', c.status === 200 && acao(c) === 'https://localhost', c.status);
  c = await cors('/api/admin/ugc/queue', 'https://localhost', 'GET', ana.tok);
  check('passe de jogador não é sessão de ADM', c.status === 401, c.status);
  const open2 = [];
  for (const o of ['https://evil.example', 'null', 'https://localhost.evil.example', 'http://localhost:5427', 'https://localhost:444']) for (const m of ['OPTIONS', 'GET']) if (acao(await cors('/api/admin/ugc/queue', o, m, T))) open2.push(m + ' ' + o);
  check('outras origens não leem nada', !open2.length, open2);
  const leak = [];
  for (const p of ['/api/admin/players', '/api/admin/feedback', '/api/admin/social/x', '/api/admin/stats', '/api/admin/ugcx', '/api/admin/login/x']) if (acao(await cors(p, 'https://localhost'))) leak.push(p);
  check('o resto do painel continua fechado para o app', !leak.length, leak);

  console.log('\nEstúdio: particular, denúncia, banimento e apagar');
  r = await call('POST', '/api/ugc/visibility', { id: beto.pid, item: id, vis: 'private' }, undefined, auth(beto.tok));
  check('outro jogador não muda para particular', same(r), r.data);
  r = await call('POST', '/api/ugc/visibility', { id: ana.pid, item: id, vis: 'private' });
  check('nem com o id da autora sem o passe', r.status === 401, r.status);
  r = await call('POST', '/api/ugc/visibility', { id: ana.pid, item: id, vis: 'private' }, undefined, auth(ana.tok));
  check('particular: some da loja e do código mesmo aprovada', r.data?.ok && !(await inStore()) && same(await get('/api/ugc/open?code=' + code)) && same(await get('/api/ugc/get?id=' + id, beto)));
  check('particular: miniatura e placar fechados', (await fetch(`${BASE}/api/ugc/thumb?id=${id}&n=0`)).status === 404 && (await call('GET', '/api/ugc/board?item=' + id)).data.items.length === 0);
  check('particular: autora e ADM abrem', (await get('/api/ugc/open?code=' + code, ana)).status === 200 && (await adm('GET', '/open?code=' + code)).status === 200);
  r = await call('POST', '/api/servers/publish', { id: ana.pid, item: id, max: 4 }, undefined, auth(ana.tok));
  const room = r.data?.code;
  r = await call('GET', '/api/servers/list?id=' + beto.pid, undefined, undefined, auth(beto.tok));
  check('particular: servidor do mapa não aparece para os outros', !!room && !JSON.stringify(r.data).includes(room), room);
  await call('POST', '/api/ugc/visibility', { id: ana.pid, item: id, vis: 'public' }, undefined, auth(ana.tok));
  check('pública de novo: volta só a aprovada', colour(await get('/api/ugc/open?code=' + code)) === '#ff0000');
  const never = 'c' + randomBytes(8).toString('hex');
  await publish(ana, make('Nunca vista', '#111111', never), { vis: 'private' });
  await call('POST', '/api/ugc/visibility', { id: ana.pid, item: never, vis: 'public' }, undefined, auth(ana.tok));
  check('"pública" não pula a revisão', !(await inStore(never)) && same(await get('/api/ugc/get?id=' + never)));
  for (const n of ['Um', 'Dois', 'Tres']) {
    const p = await player(n);
    await call('POST', '/api/ugc/report', { id: p.pid, item: id, reason: 'offensive' }, undefined, auth(p.tok));
  }
  check('3 denúncias tiram do ar', !(await inStore()) && same(await get('/api/ugc/open?code=' + code)));
  await review(1, 'approved');
  check('aprovada de novo volta', !!(await inStore()));
  r = await adm('POST', '/ban', { pid: ana.pid, reason: 'teste' });
  check('banir tira tudo do ar, inclusive o que esperava', !(await inStore()) && same(await get('/api/ugc/open?code=' + code)) && !(await adm('GET', '/queue?status=review&limit=100')).data.items.some((x) => x.id === id || x.id === never), r.data);
  r = await publish(ana, make('Pista 5'));
  check('banida não publica versão nova', r.data?.ok === false && r.data.error === 'banned', r.data);
  await adm('POST', '/unban', { pid: ana.pid });
  r = await call('POST', '/api/ugc/unpublish', { id: beto.pid, item: id }, undefined, auth(beto.tok));
  check('outro jogador não apaga', r.data?.ok === false, r.data);
  r = await call('POST', '/api/ugc/unpublish', { id: ana.pid, item: id }, undefined, auth(ana.tok));
  check('apagada: código, versões e anexos somem até para a autora', r.data?.ok && same(await get(`/api/ugc/open?code=${code}-V1`, ana)) && same(await get('/api/ugc/versions?id=' + id, ana)) && (await file(ph.data.file.id, ana)).status === 404 && (await adm('GET', '/open?code=' + code)).status === 404, r.data);

  console.log('\nEstúdio: idade indicada, mais jogados e Team Ross');
  const gid = 'c' + randomBytes(8).toString('hex');
  const game = (rate, more = {}) => make('Casa', '#ff0000', gid, { game: { title: 'Casa Escura', desc: 'Ache a chave', tags: ['terror', 'inventada'], maxPlayers: 1, ...(rate ? { rate } : {}) }, ...more });
  r = await publish(beto, game({ scare: 1, fight: 0, chat: 1 }, { look: 'anime' }));
  const gc = r.data.listing.code;
  check('idade sai das respostas (a maior vale); estilo e gênero conhecidos', r.data.listing.age === 10 && r.data.listing.look === 'anime' && r.data.listing.game.tags.join() === 'terror', r.data.listing);
  const seen = async (ate, sort = 'new') => (await call('GET', `/api/ugc/browse?section=games&limit=60&sort=${sort}${ate === undefined ? '' : '&ate=' + ate}`)).data.items.some((x) => x.id === gid);
  const opens = async (ate, who) => (await get(`/api/ugc/open?code=${gc}${ate === undefined ? '' : '&ate=' + ate}`, who)).status === 200 && (await get(`/api/ugc/get?id=${gid}${ate === undefined ? '' : '&ate=' + ate}`, who)).status === 200;
  await review(1, 'approved', { age: 13 }, gid);
  r = await get(`/api/ugc/open?code=${gc}&ate=13`);
  check('o ADM confirma outra idade e é ela que vale', r.data?.listing?.age === 13 && (await seen(13)) && !(await seen(10)), r.data?.listing);
  check('criança (e quem não disse a idade) não vê na loja', !(await seen(7)) && !(await seen(0)) && !(await seen(undefined)));
  check('idade inventada no pedido não abre', !(await seen(99)) && !(await seen('13%20OR%201')) && !(await seen(-1)));
  check('nem por código, nem por id: a mesma resposta', same(await get('/api/ugc/open?code=' + gc)) && same(await get(`/api/ugc/open?code=${gc}&ate=10`, ana)) && same(await get(`/api/ugc/get?id=${gid}&ate=7`)) && same(await get(`/api/ugc/get?id=${gid}&ate=99`)));
  check('quem tem a idade abre; quem fez abre sempre', (await opens(13)) && (await opens(undefined, beto)));
  await review(1, 'approved', { age: 55 }, gid);
  check('idade que não existe na etiqueta é ignorada', (await get(`/api/ugc/open?code=${gc}&ate=13`)).data?.listing?.age === 13);
  check('mais jogados: sem jogada não entra', !(await seen(13, 'plays')));
  await call('POST', '/api/ugc/use', { id: ana.pid, item: gid, kind: 'play' }, undefined, auth(ana.tok));
  await call('POST', '/api/ugc/use', { id: ana.pid, item: gid, kind: 'play' }, undefined, auth(ana.tok));
  await call('POST', '/api/ugc/use', { id: beto.pid, item: gid, kind: 'play' }, undefined, auth(beto.tok));
  r = (await call('GET', '/api/ugc/browse?section=games&limit=10&sort=plays&ate=13')).data.items.find((x) => x.id === gid);
  check('jogou: entra com 1 (repetir no dia e jogar o próprio não contam)', r?.plays === 1, r?.plays);
  await publish(beto, game(null));
  r = (await adm('GET', '/queue?status=review&limit=100')).data.items.find((x) => x.id === gid);
  check('sem respostas: o ADM é avisado', r?.flags.some((x) => x.includes('não respondeu')), r?.flags);
  check('a versão nova na fila não muda a idade da que está no ar', (await seen(13)) && !(await seen(10)));

  const { TEAM_ITEMS, teamByCode, teamCode } = await load('shared/ugc.ts');
  const src = readFileSync('src/studio/starters.ts', 'utf8');
  const ids = [...src.matchAll(/new B\('(st_[a-z]+)'/g)].map((x) => x[1]);
  check('todo item da equipe está na lista do servidor', ids.length > 20 && ids.every((x) => TEAM_ITEMS.includes(x)), ids.filter((x) => !TEAM_ITEMS.includes(x)));
  check('código da equipe vai e volta', TEAM_ITEMS.every((x) => teamByCode(teamCode(x)) === x) && teamByCode('ROSS9999') === '' && teamCode('nada') === '');
  const team = async (who) => (await get('/api/ugc/team', who)).data.items;
  const t0 = (await team()).st_coins ?? { likes: 0, plays: 0, favs: 0 };
  for (let i = 0; i < 2; i++) for (const [p, b] of [['use', { kind: 'play' }], ['like', { on: true }], ['fav', { on: true }]]) await call('POST', '/api/ugc/' + p, { id: ana.pid, item: 'st_coins', ...b }, undefined, auth(ana.tok));
  let t1 = (await team(ana)).st_coins;
  check('Team Ross: jogar, curtir e favoritar contam uma vez', t1.plays === t0.plays + 1 && t1.likes === t0.likes + 1 && t1.favs === t0.favs + 1 && t1.liked && t1.fav && !(await team(beto)).st_coins.liked, t1);
  await call('POST', '/api/ugc/like', { id: ana.pid, item: 'st_coins', on: false }, undefined, auth(ana.tok));
  await call('POST', '/api/ugc/like', { id: ana.pid, item: 'st_coins', on: false }, undefined, auth(ana.tok));
  await call('POST', '/api/ugc/use', { id: ana.pid, item: 'st_inventado', kind: 'play' }, undefined, auth(ana.tok));
  t1 = await team(ana);
  check('descurtir tira uma vez; item inventado não entra', t1.st_coins.likes === t0.likes && !t1.st_coins.liked && !t1.st_inventado, t1);

  console.log('\nEstúdio: filtro antes da fila');
  r = await publish(beto, make('Me liga 11 98765-4321', '#ff0000', 'c' + randomBytes(8).toString('hex')));
  check('telefone no nome → recusado na hora', r.data?.ok === false && r.data.error === 'name', r.data);
  r = await publish(beto, make('Foto falsa', '#ff0000', 'c' + randomBytes(8).toString('hex')), { thumbs: ['data:image/png;base64,' + Buffer.from('<html>' + 'x'.repeat(90)).toString('base64')] });
  check('miniatura que não é imagem é descartada', r.data?.ok === true && !r.data.listing.thumb, r.data?.listing?.thumb);
}
