#!/usr/bin/env python3
"""GENTE: junta as peças CC0 do MakeHuman num pacote pequeno para o jogo (ver docs/PESSOAS.md).

  python3 -I scripts/people/pack.py <pasta-das-fontes> <pasta-de-saída>

A pasta das fontes tem `repo/` (malha base, ajustes, ossos) e `as/` (pacotes de roupa, pele e cabelo).
Só dados: nada do programa MakeHuman (AGPL) é usado nem copiado.
Saída: gente.bin (gzip: cabeçalho JSON + números) e as imagens .webp de cada peça.
"""
import sys, os, re, json, gzip, struct, subprocess, tempfile
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

SRC, OUT = sys.argv[1], sys.argv[2]
ONLY = set(sys.argv[3].split(',')) if len(sys.argv) > 3 else None  # refaz só estas imagens
HERE = os.path.dirname(os.path.abspath(__file__))
D = f'{SRC}/repo/makehuman/data'
A = f'{SRC}/as'
SYS = f'{A}/makehuman_system_assets'
NB = 13380  # vértices do corpo; o resto são ajudantes
os.makedirs(OUT, exist_ok=True)
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
from recipes import SKINS, PIECES, TARGETS, MORPHS, BONES  # noqa: E402


def obj(path):
    v, vt, f, ft, g, grp = [], [], [], [], [], ''
    for l in open(path, errors='ignore'):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '): grp = l[2:].strip()
        elif l.startswith('f '):
            p = [q.split('/') for q in l.split()[1:]]
            a = [int(q[0]) - 1 for q in p]
            b = [int(q[1]) - 1 if len(q) > 1 and q[1] else 0 for q in p]
            for i in range(1, len(a) - 1):
                f.append([a[0], a[i], a[i + 1]]); ft.append([b[0], b[i], b[i + 1]]); g.append(grp)
    vt = np.array(vt or [[0, 0]], float)
    vt[:, 1] = 1 - vt[:, 1]
    return np.array(v, float) * 0.1, vt, np.array(f), np.array(ft), np.array(g)


def mhclo(path):
    s = {'scale': {}, 'del': []}
    vs, mode = [], ''
    for l in open(path, errors='ignore'):
        l = l.split('#')[0].strip()
        if not l: continue
        w = l.split()
        if w[0] in ('x_scale', 'y_scale', 'z_scale'): s['scale'][w[0][0]] = (int(w[1]), int(w[2]), float(w[3]) * 0.1)
        elif w[0] == 'obj_file': s['obj'] = os.path.join(os.path.dirname(path), l.split(None, 1)[1])
        elif w[0] == 'verts': mode = 'v'
        elif w[0] == 'delete_verts': mode = 'd'
        elif re.match(r'^-?\d', w[0]):
            if mode == 'v':
                if len(w) == 1: vs.append([int(w[0])] * 3 + [1, 0, 0, 0, 0, 0])
                else: vs.append([int(x) for x in w[:3]] + [float(x) for x in w[3:9]])
            else:
                l2 = re.sub(r'(\d+) - (\d+)', lambda m: ' '.join(map(str, range(int(m[1]), int(m[2]) + 1))), l)
                s['del'] += [int(x) for x in l2.split()]
    a = np.array(vs, float)
    s['i'], s['w'], s['o'] = a[:, :3].astype(int), a[:, 3:6], a[:, 6:9] * 0.1
    return s


def target(path):
    ix, d = [], []
    for l in open(path):
        if l[0] in '#\n': continue
        w = l.split()
        ix.append(int(w[0])); d.append([float(x) for x in w[1:4]])
    r = np.zeros((19158, 3))
    if ix: r[ix] = np.array(d) * 0.1
    return r


print('malha base')
BV, BT, BF, BFT, BG = obj(f'{D}/3dobjs/base.obj')
used = np.zeros(19158, bool)
used[:NB] = True

# ------------------------------------------------------------- ossos
sk = json.load(open(f'{D}/rigs/default.mhskel'))
wj = json.load(open(f'{D}/rigs/default_weights.mhw'))['weights']
names = [b[0] for b in BONES]
owner = {}
def find(b):
    q = b
    while q:
        for i, (n, par, src, pat) in enumerate(BONES):
            if re.fullmatch(pat, q): return i
        q = sk['bones'][q]['parent']
    return 0
W = np.zeros((19158, len(BONES)))
for b, l in wj.items():
    k = find(b)
    for i, w in l: W[i, k] += w
joints = []
for n, par, src, pat in BONES:
    b = sk['bones'][src]
    joints.append([sk['joints'][b['head']], sk['joints'][b['tail']]])
    for q in joints[-1]: used[q] = True

# ------------------------------------------------------------- imagens
def img(path, size=None):
    im = Image.open(path)
    im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
    return im if not size else im.resize((size, size), Image.LANCZOS)


def islands(f, ft, vt, extra=0.0):
    """ilhas do desenho: triângulos ligados pela costura do UV"""
    par = np.arange(len(vt))
    def root(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for t in ft:
        a, b, c = map(root, t); par[b] = a; par[root(c)] = a
    r = np.array([root(t[0]) for t in ft])
    out = []
    for k in np.unique(r):
        m = np.where(r == k)[0]; uv = vt[ft[m].ravel()]
        out.append([m, uv.min(0), uv.max(0)])
    # ilhas que se sobrepõem no desenho (lados espelhados) andam juntas
    ch = True
    while ch:
        ch = False
        for i in range(len(out)):
            for j in range(i + 1, len(out)):
                a, b = out[i], out[j]
                if (a[1] - extra < b[2]).all() and (b[1] - extra < a[2]).all():
                    ov = np.minimum(a[2], b[2]) - np.maximum(a[1], b[1])
                    if (ov > 0.35 * np.minimum(a[2] - a[1], b[2] - b[1])).all():
                        out[i] = [np.concatenate([a[0], b[0]]), np.minimum(a[1], b[1]), np.maximum(a[2], b[2])]
                        del out[j]; ch = True; break
            if ch: break
    return out


def pack_isl(isl, pad, ar=1.0):
    """arruma as ilhas em prateleiras; devolve posições e o tamanho, em unidades do desenho original"""
    sz = [(q[2] - q[1]) + 2 * pad for q in isl]
    order = sorted(range(len(isl)), key=lambda i: -sz[i][1])
    best = None
    tot = sum(s[0] * s[1] for s in sz)
    for k in np.linspace(0.9, 2.2, 40):
        w = max(max(s[0] for s in sz), np.sqrt(tot * ar) * k)
        x = y = h = 0; pos = [None] * len(isl); wm = 0
        shelves = []
        for i in order:
            for s in shelves:  # encaixa em prateleira aberta
                if s[1] + sz[i][0] <= w and sz[i][1] <= s[2]:
                    pos[i] = (s[1], s[0]); s[1] += sz[i][0]; wm = max(wm, s[1]); break
            else:
                pos[i] = (0, y); shelves.append([y, sz[i][0], sz[i][1]]); y += sz[i][1]; wm = max(wm, sz[i][0])
        a = max(wm / ar, y) ** 2
        if best is None or a < best[0]: best = (a, pos, wm, y)
    return best[1], best[2], best[3]


def bleed(im, mask, n=12):
    """espalha a cor da borda para fora da ilha: sem risco preto na emenda ao longe"""
    a = np.asarray(im).astype(np.float32); m = mask.astype(np.float32)
    for _ in range(n):
        s = np.zeros_like(a); c = np.zeros_like(m)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            q = np.roll(m, (dy, dx), (0, 1)); s += np.roll(a, (dy, dx), (0, 1)) * q[..., None]; c += q
        f = (m == 0) & (c > 0)
        a[f] = s[f] / c[f][:, None]; m[f] = 1
    if (m == 0).any(): a[m == 0] = a[mask > 0].mean(0) if mask.any() else 128
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), im.mode)


def retile(im, isl, pos, w, h, pad, f, ft, vt, outw, outh, spread=True):
    """monta a imagem da peça só com as ilhas dela"""
    W0, H0 = im.size
    out = Image.new(im.mode, (outw, outh)); mk = Image.new('L', (outw, outh)); d = ImageDraw.Draw(mk)
    sx, sy = outw / w, outh / h
    for (m, lo, hi), p in zip(isl, pos):
        s = lo - pad; e = hi + pad
        x0, y0, x1, y1 = round(p[0] * sx), round(p[1] * sy), round((p[0] + e[0] - s[0]) * sx), round((p[1] + e[1] - s[1]) * sy)
        c = im.transform((max(1, x1 - x0), max(1, y1 - y0)), Image.EXTENT, (s[0] * W0, s[1] * H0, e[0] * W0, e[1] * H0), Image.BICUBIC) if (x1 - x0) >= (e[0] - s[0]) * W0 * 0.9 else \
            im.crop((max(0, round(s[0] * W0)), max(0, round(s[1] * H0)), min(W0, round(e[0] * W0)), min(H0, round(e[1] * H0)))).resize((max(1, x1 - x0), max(1, y1 - y0)), Image.LANCZOS)
        out.paste(c, (x0, y0))
        for t in ft[m]:
            q = (vt[t] - s + np.array(p)) * [sx, sy]
            d.polygon([tuple(z) for z in q], fill=255, outline=255)
    if spread and im.mode == 'RGB': out = bleed(out, np.asarray(mk) > 0)
    return out


def save(im, name, q=82):
    if ONLY is not None and name not in ONLY: return
    im.save(f'{OUT}/{name}.webp', quality=q, method=6)


# ------------------------------------------------------------- simplificação (meshoptimizer, só aqui)
def simplify(pos, uv, f, targets, lock):
    with tempfile.TemporaryDirectory() as t:
        np.asarray(pos, np.float32).tofile(t + '/p'); np.asarray(uv, np.float32).tofile(t + '/u'); np.asarray(f, np.uint32).tofile(t + '/f')
        subprocess.run(['node', f'{HERE}/simplify.mjs', t, json.dumps(targets), str(lock)], check=True)
        return [np.fromfile(f'{t}/o{i}', np.uint32).reshape(-1, 3) for i in range(len(targets))]


blob = bytearray(); head = {'pieces': [], 'targets': [], 'morphs': [], 'bones': [], 'skins': []}
def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, a.size]


# corpo médio de homem e mulher: forma em que se decide o que simplificar
AV = BV + 0.5 * target(f'{D}/targets/macrodetails/caucasian-male-young.target') + 0.5 * target(f'{D}/targets/macrodetails/caucasian-female-young.target') \
    + 0.5 * target(f'{D}/targets/macrodetails/universal-male-young-averagemuscle-averageweight.target') + 0.5 * target(f'{D}/targets/macrodetails/universal-female-young-averagemuscle-averageweight.target')
raw = []
for P in PIECES:
    n = P['id']; print('peça', n)
    if P.get('body'):
        f, ft, vt = BF[BG == 'body'], BFT[BG == 'body'], BT
        if 'BI' not in globals():
            BI = islands(f, ft, vt)
            for q in BI: print('   ilha', len(q[0]), np.round(q[1], 3), np.round(q[2], 3))
        k = np.zeros(len(f), bool)
        for m, lo, hi in BI:
            if P['body'](*((lo + hi) / 2), len(m)): k[m] = True
        if P.get('bones'):  # só o pedaço preso a estes ossos
            w1 = W[:, [i for i, q in enumerate(names) if re.fullmatch(P['bones'], q)]].sum(1)
            k &= w1[f].min(1) > 0.5
        f, ft = f[k], ft[k]
        ids = np.unique(f); mp = np.full(19158, -1); mp[ids] = np.arange(len(ids)); f = mp[f]
        cl = {'i': np.stack([ids] * 3, 1), 'w': np.tile([1., 0, 0], (len(ids), 1)), 'o': np.zeros((len(ids), 3)), 'scale': {'x': (0, 1, 1), 'y': (0, 1, 1), 'z': (0, 1, 1)}, 'del': []}
    else:
        cl = mhclo(f"{A}/{P['src']}")
        ov, vt, f, ft, _ = obj(cl['obj'])
        if P.get('part'):  # separa camisa e calça pelo pedaço solto da malha
            par = np.arange(len(cl['i']))
            # solda pontos no mesmo lugar para achar os pedaços
            key = {}
            for i, p in enumerate(np.round(ov, 5)): par[i] = key.setdefault(tuple(p), i)
            def root(a):
                while par[a] != a: par[a] = par[par[a]]; a = par[a]
                return a
            for t in f:
                a = root(t[0]); par[root(t[1])] = a; par[root(t[2])] = a
            r = np.array([root(t[0]) for t in f]); keep = np.zeros(len(f), bool)
            for k in np.unique(r):
                m = r == k; q = ov[f[m].ravel()]
                info = dict(y0=q[:, 1].min(), y1=q[:, 1].max(), n=int(m.sum()), x=abs(q[:, 0]).max(), u=vt[ft[m].ravel()].mean(0))
                if P.get('dbg'): print('   pedaço', {a: (np.round(b, 3).tolist() if hasattr(b, 'tolist') else round(float(b), 3)) for a, b in info.items()})
                keep[m] = P['part'](info)
            f, ft = f[keep], ft[keep]
        ids = np.unique(f); mp = np.full(len(cl['i']), -1); mp[ids] = np.arange(len(ids)); f = mp[f]
        for q in 'iwo': cl[q] = cl[q][ids]
    for ax in 'xyz':
        s = cl['scale'][ax]; used[list(s[:2])] = True
    used[cl['i'].ravel()] = True
    # desenho da peça
    isl = islands(f, ft, vt)
    if P.get('isl'):  # peça única na malha, separada pelas ilhas do desenho
        isl = [q for q in isl if P['isl'](*((q[1] + q[2]) / 2))]
        m = np.sort(np.concatenate([q[0] for q in isl])); f, ft = f[m], ft[m]
        ids = np.unique(f); mp = np.full(len(cl['i']), -1); mp[ids] = np.arange(len(ids)); f = mp[f]
        for q in 'iwo': cl[q] = cl[q][ids]
        isl = islands(f, ft, vt)
    pad = P.get('pad', 0.006)
    if P.get('whole'): isl = [[np.arange(len(f)), np.array([0., 0.]) + pad, np.array([1., 1.]) - pad]]
    pos, w, h = pack_isl(isl, pad, P.get('ar', 1.0))
    nvt = vt.copy(); 
    uvt = np.zeros((len(ft), 3, 2))
    for (m, lo, hi), p in zip(isl, pos): uvt[m] = (vt[ft[m]] - lo + pad + np.array(p)) / [w, h]
    mx = P.get('tex', 1024)
    ow, oh = (mx, max(8, round(mx * h / w / 8) * 8)) if w >= h else (max(8, round(mx * w / h / 8) * 8), mx)
    T = dict(isl=isl, pos=pos, w=w, h=h, pad=pad, f=f, ft=ft, vt=vt, outw=ow, outh=oh, dir=os.path.dirname(P.get('src', '')))
    if P.get('images'): P['images'](T, retile, img, save, A, bleed)
    # vértices de desenho = posição + ponto do UV
    key = np.concatenate([f.reshape(-1, 1), np.round(uvt.reshape(-1, 2) * 65535)], 1).astype(np.int64)
    uq, inv = np.unique(key, axis=0, return_inverse=True)
    fr = inv.reshape(-1, 3)
    AVP = np.einsum('ij,ijk->ik', cl['w'], AV[cl['i']])
    for a, ax in enumerate('xyz'):
        i, j, dd = cl['scale'][ax]; AVP[:, a] += cl['o'][:, a] * abs(AV[i, a] - AV[j, a]) / dd
    lo = simplify(AVP[uq[:, 0]], uq[:, 1:] / 65535, fr, P['tri'], P.get('lock', 0))
    # ossos: os do corpo embaixo
    wt = np.einsum('ij,ijk->ik', cl['w'], W[cl['i']])
    if P.get('bone'): wt[:] = 0; wt[:, names.index(P['bone'])] = 1
    if P.get('eye'):
        wt[:] = 0; wt[AVP[:, 0] > 0, names.index('eyeL')] = 1; wt[AVP[:, 0] <= 0, names.index('eyeR')] = 1
    if P.get('ease'):  # roupa solta: peso amaciado pela malha
        nb = [set() for _ in range(len(wt))]
        for a, b, c in f: nb[a] |= {b, c}; nb[b] |= {a, c}; nb[c] |= {a, b}
        for _ in range(P['ease']): wt = np.array([0.5 * wt[i] + 0.5 * wt[list(s)].mean(0) if s else wt[i] for i, s in enumerate(nb)])
    wt = np.clip(wt, 0, None); o4 = np.argsort(-wt, 1)[:, :4]; w4 = np.take_along_axis(wt, o4, 1); w4 /= np.maximum(w4.sum(1, keepdims=True), 1e-9)
    w4 = np.round(w4 * 255); w4[:, 0] += 255 - w4.sum(1)
    raw.append((P, cl, uq, lo, o4, w4, ow, oh))
    print('   ', len(cl['i']), 'pontos', len(uq), 'vértices', [len(q) for q in lo], 'triângulos; desenho', ow, oh)

uid = np.where(used)[0]; um = np.full(19158, -1); um[uid] = np.arange(len(uid))
print('pontos da base usados', len(uid))
for P, cl, uq, lo, o4, w4, ow, oh in raw:
    e = {'id': P['id'], 'kind': P['kind'], 'n': len(cl['i']), 'nv': len(uq), 'tex': [ow, oh], 'body': bool(P.get('body'))}
    e['bi'] = put(um[cl['i']].astype(np.uint16))
    if not P.get('body'):
        e['bw'] = put(np.clip(np.round(cl['w'] * 8192), -32767, 32767).astype(np.int16)); e['bo'] = put(np.clip(np.round(cl['o'] * 50000), -32767, 32767).astype(np.int16))
        e['sc'] = [[int(um[cl['scale'][a][0]]), int(um[cl['scale'][a][1]]), cl['scale'][a][2]] for a in 'xyz']
        dl = [i for i in cl['del'] if i < NB]
        b = np.zeros(NB, np.uint8); b[dl] = 1; e['del'] = put(np.packbits(b))
    e['p'] = put(uq[:, 0].astype(np.uint16)); e['uv'] = put(uq[:, 1:].astype(np.uint16))
    e['si'] = put(o4.astype(np.uint8)); e['sw'] = put(w4.astype(np.uint8))
    e['ix'] = [put(q.astype(np.uint16)) for q in lo]
    head['pieces'].append(e)
head['nu'] = len(uid); head['nb'] = NB
head['base'] = put(np.round(BV[uid] * 20000).astype(np.int16))  # 0,05 mm
for (n, par, src, pat), (a, b) in zip(BONES, joints):
    head['bones'].append({'n': n, 'p': names.index(par) if par else -1, 'h': [int(um[i]) for i in a], 't': [int(um[i]) for i in b]})
def tput(n, files, dst):
    d = np.zeros((19158, 3))
    for q in files: d += target(f'{D}/targets/{q}.target')
    d = d[uid]; m = np.abs(d).max()
    keep = np.where(np.abs(d).max(1) > 2.5e-5)[0]
    q = np.round(d[keep] / max(m, 1e-9) * 32767).astype(np.int16)
    e = {'n': n, 'k': float(m / 32767)}
    if len(keep) < len(uid) * 0.75: e['i'] = put(np.diff(keep, prepend=0).astype(np.uint16))
    else:
        q = np.round(d / max(m, 1e-9) * 32767).astype(np.int16)
    dq = np.diff(q.astype(np.int32), axis=0, prepend=np.zeros((1, 3), np.int32)).astype(np.int16)  # vizinhos parecidos: comprime melhor
    e['d'] = put(dq.T.copy()); dst.append(e)
for n, fs in TARGETS: tput(n, fs, head['targets'])
for n, fs in MORPHS: tput(n, fs, head['morphs'])
for n, p in SKINS: head['skins'].append(n)
h = json.dumps(head, separators=(',', ':')).encode()
h += b' ' * ((4 - (len(h) + 4) % 4) % 4)
raw_b = struct.pack('<I', len(h)) + h + bytes(blob)
z = gzip.compress(raw_b, 9, mtime=0)
open(f'{OUT}/gente.bin', 'wb').write(z)
print('gente.bin', len(raw_b), '→', len(z))
