/**
 * Painel → Moderação da Loja e da TV (/api/admin/ugc/*). Abre para o DONO e para MODERADORES.
 * Toda ação que muda algo cai no Registro (adminGate em index.ts) com o nome de quem fez ("mod:<nome>#…").
 */
import { UGC, type UgcStatus } from '../shared/ugc';
import { AGES } from '../src/studio/format';
import { requireAdmin } from './auth';
import { readMedia } from './media';
import { notifyReview } from './push';
import { tvChannel } from './tv';
import { cleanCode, openCreation, sendFile, verParam } from './ugc';
import { attKey, ugcHub } from './ugc-hub';
import { HttpError, json, PLAYER_ID_RE, randomId, readJson } from './util';

const text = (v: unknown, max: number) =>
  String(v ?? '')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);

/** Lê o arquivo parando assim que passa do limite (o content-length pode mentir ou faltar). */
async function readFile(req: Request, max: number): Promise<Uint8Array> {
  const big = new HttpError(413, 'too_big', `Arquivo grande demais: foto até ${UGC.review.maxImageBytes >> 20} MB, vídeo até ${UGC.review.maxVideoBytes >> 20} MB.`);
  if (Number(req.headers.get('content-length') ?? 0) > max) throw big;
  const parts: Uint8Array[] = [];
  let n = 0;
  const rd = req.body?.getReader();
  for (;;) {
    const x = await rd?.read();
    if (!x || x.done) break;
    n += x.value.length;
    if (n > max) {
      await rd?.cancel().catch(() => {});
      throw big;
    }
    parts.push(x.value);
  }
  const o = new Uint8Array(n);
  let i = 0;
  for (const p of parts) o.set(p, i), (i += p.length);
  return o;
}

const REVIEW_ERR = {
  not_found: [404, 'Item não encontrado'],
  need_v: [409, 'Recarregue o painel: agora é preciso dizer qual versão você revisou.'],
  not_live: [409, 'Essa versão não está no ar.'],
  bad_back: [400, 'Só dá para voltar para uma versão que já foi aprovada.'],
  bad_attach: [400, 'Anexo inválido. Envie a foto ou o vídeo de novo.'],
} as const;

/** Coloca/tira o filme do canal conforme o novo estado. */
async function syncTv(env: Env, id: string, status: UgcStatus): Promise<void> {
  const hub = ugcHub(env);
  const tv = tvChannel(env);
  if (status !== 'approved') return void (await tv.removeFilm(id));
  const a = await hub.access(id);
  if (a && a.type === 'filme') await tv.addFilm({ id, author: a.author, aname: a.aname, title: a.title, durSec: a.meta.dur ?? 10 });
}

export async function handleUgcAdmin(req: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const s = await requireAdmin(req, env, { allowMod: true });
  const path = url.pathname.replace(/^\/api\/admin\/ugc/, '') || '/';
  const sp = url.searchParams;
  const hub = ugcHub(env);
  let m: RegExpExecArray | null;

  if (req.method === 'GET' && path === '/stats') {
    const [counts, films] = await Promise.all([hub.counts(), tvChannel(env).list()]);
    return json({ counts, tv: films.length });
  }

  if (req.method === 'GET' && path === '/queue') {
    const status = ['review', 'pending', 'hidden', 'approved', 'rejected', 'all'].includes(sp.get('status') ?? '') ? sp.get('status')! : 'review';
    const type = sp.get('type') === 'filme' ? 'filme' : sp.get('type') === 'criacao' ? 'criacao' : '';
    return json({ items: await hub.queue(status, type, Number(sp.get('limit')) || 40, Number(sp.get('before')) || 0) });
  }

  if (req.method === 'GET' && (m = /^\/item\/([A-Za-z0-9_-]{1,64})$/.exec(path))) {
    const v = verParam(sp);
    const got = v < 0 ? null : await hub.modItem(m[1], v);
    if (!got) throw new HttpError(404, 'not_found', 'Item não encontrado');
    const { kv, ...it } = got;
    // conteúdo para a revisão: textos/peças (criação) ou falas + vozes (filme)
    const raw = await env.DATA.get(kv, 'json').catch(() => null);
    let content: unknown = null;
    if (it.type === 'filme' && raw) {
      const f = raw as { project: any; clips: Record<string, { mime: string; b64: string; dur: number }> };
      const lines: { t: string; who: string; audio?: string }[] = [];
      const cast = new Map<string, string>((f.project?.cast ?? []).map((c: any) => [String(c.id), String(c.name)]));
      for (const sc of f.project?.scenes ?? []) for (const sh of sc.shots ?? []) for (const l of sh.lines ?? []) lines.push({ t: String(l.text ?? ''), who: cast.get(String(l.cast)) ?? '', ...(l.audio ? { audio: String(l.audio) } : {}) });
      // relatório da IA (transcrições + trechos achados) — server/voice-mod.ts
      const ai = await env.DATA.get('ugc:fm:' + it.id, 'json').catch(() => null);
      content = { cast: [...cast.values()], lines: lines.slice(0, 400), clips: Object.fromEntries(Object.entries(f.clips ?? {}).map(([k, c]) => [k, `data:${c.mime};base64,${c.b64}`])), ai };
    } else if (raw) {
      const c = raw as { name: string; kind: string; parts: { name?: string }[]; scripts?: unknown; game?: unknown; mission?: unknown };
      content = { name: c.name, kind: c.kind, parts: c.parts?.length ?? 0, partNames: [...new Set((c.parts ?? []).map((p) => p.name).filter(Boolean))].slice(0, 60), game: c.game ?? null, mission: c.mission ?? null };
    }
    return json({ item: it, content });
  }

  // abrir e JOGAR qualquer versão, no ar ou não: por código (`K7QM2PXA-V2`) ou por id + v
  if (req.method === 'GET' && path === '/open') {
    const id = sp.get('id');
    const q = id === null ? { code: cleanCode(sp.get('code')) } : { id: id.slice(0, 64), v: verParam(sp) };
    return json(await openCreation(env, q, { pid: '', proven: false, mod: true }));
  }

  // anexo da resposta: corpo = o arquivo puro. Fica solto até a decisão (review.attach) e some sozinho se não for usado
  if (req.method === 'POST' && (m = /^\/item\/([A-Za-z0-9_-]{1,64})\/file$/.exec(path))) {
    const v = verParam(sp);
    if (v < 0 || !(await hub.modHas(m[1], v))) throw new HttpError(404, 'not_found', 'Item não encontrado');
    const f = readMedia(await readFile(req, UGC.review.maxVideoBytes));
    if (!f) throw new HttpError(415, 'bad_file', 'Só foto JPG, PNG ou WebP e vídeo MP4 ou WebM.');
    if (f.kind === 'image' && f.data.length > UGC.review.maxImageBytes) throw new HttpError(413, 'too_big', `A foto passa de ${UGC.review.maxImageBytes >> 20} MB.`);
    const info = { id: randomId(20), kind: f.kind, mime: f.mime, bytes: f.data.length, w: f.w, h: f.h };
    await env.DATA.put(attKey(info.id), f.data);
    const r = await hub.addFile({ ...info, item: m[1], v, by: s.who });
    await Promise.all((r.ok ? r.drop : [...r.drop, attKey(info.id)]).map((k) => env.DATA.delete(k)));
    if (!r.ok) throw new HttpError(404, 'not_found', 'Item não encontrado');
    return json({ file: info });
  }

  if (req.method === 'GET' && (m = /^\/file\/([a-z0-9]{8,40})$/.exec(path))) return sendFile(env, await hub.fileInfo(m[1], { pid: '', proven: false, mod: true }));

  if (req.method === 'POST' && (m = /^\/item\/([A-Za-z0-9_-]{1,64})\/review$/.exec(path))) {
    const body = await readJson(req);
    const status = (['approved', 'rejected', 'pending', 'hidden'] as const).find((x) => x === body.status);
    if (!status) throw new HttpError(400, 'bad_status', 'Escolha aprovar ou recusar.');
    const reason = text(body.reason, UGC.review.maxReason);
    if (status === 'rejected' && !reason) throw new HttpError(400, 'no_reason', 'Diga o motivo da recusa (o autor vê).');
    const whole = (x: unknown) => (x === undefined || x === null ? 0 : Number.isInteger(x) && (x as number) > 0 ? (x as number) : -1);
    const r = await hub.review({
      id: m[1],
      v: whole(body.v),
      status,
      reason,
      reviewer: s.who + (s.role === 'mod' ? ' (moderador)' : ''),
      attach: Array.isArray(body.attach) ? body.attach.slice(0, 20).map(String) : [],
      back: whole(body.back),
      age: AGES.find((x) => x === body.age),
    });
    if (!r.ok) throw new HttpError(REVIEW_ERR[r.error][0], r.error, REVIEW_ERR[r.error][1]);
    if (r.type === 'filme') await syncTv(env, m[1], status);
    if (r.rid) ctx.waitUntil(notifyReview(env, r.author, m[1]));
    return json({ ok: true, prev: r.prev, live: r.live, rid: r.rid });
  }

  if (req.method === 'POST' && path === '/ban') {
    const body = await readJson(req);
    const pid = String(body.pid ?? '');
    if (!PLAYER_ID_RE.test(pid)) throw new HttpError(400, 'bad_id', 'Autor inválido');
    const reason = text(body.reason, 120) || 'conteúdo impróprio';
    const items = await hub.banAuthor(pid, reason, s.who);
    for (const it of items) if (it.type === 'filme') await tvChannel(env).removeFilm(it.id);
    return json({ ok: true, removed: items.length });
  }

  if (req.method === 'POST' && path === '/unban') {
    const body = await readJson(req);
    return json({ ok: await hub.unbanAuthor(String(body.pid ?? '')) });
  }

  if (req.method === 'GET' && path === '/bans') return json({ items: await hub.bans() });

  if (req.method === 'GET' && path === '/tv') return json({ films: await tvChannel(env).list(), now: await tvChannel(env).now() });

  throw new HttpError(404, 'not_found', 'Rota não encontrada');
}
