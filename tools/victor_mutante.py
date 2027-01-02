# -*- coding: utf-8 -*-
"""Mutação do Victor Blackwood: refaz tudo do zero, sem nenhum material de fora.

  python3 -m venv /tmp/v && /tmp/v/bin/pip install bpy numpy scipy scikit-image pillow
  /tmp/v/bin/python tools/victor_mutante.py tudo      (malha, texturas, GLBs)
  /tmp/v/bin/python tools/victor_mutante.py forma|malha|assa|glb   (uma etapa só)

Como funciona: cada cordão é uma curva com raio e fibras próprias; a união é um campo
de distância (SDF). Da malha fina do campo sai a malha leve, e as texturas são lidas
direto do campo, texel por texel (não precisa de alto poli nem de Cycles para assar).
Coordenadas do jogo: metros, y para cima, pés em 0, olhando para +z; o lado esquerdo
dele é +x. Trabalho guardado em VICTOR_TMP (fora do repositório).

A forma se ajusta ao victor_corpo.glb (branch claude/victor-corpo). Se ele não estiver em
jogo/assets/modelos, aponte VICTOR_CORPO para o arquivo; sem ele, sai sobre um manequim.
Ver no motor do jogo: dev/victor/ver_mutante.html (servidor local na raiz do repositório).
"""
import os, sys, json, struct, time
import numpy as np
from scipy.spatial import cKDTree
from scipy import ndimage as ndi

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, 'jogo/assets/modelos')
TMP = os.environ.get('VICTOR_TMP', '/tmp/victor_mutante')
CORPO = os.environ.get('VICTOR_CORPO', os.path.join(SAIDA, 'victor_corpo.glb'))
TEX = int(os.environ.get('VICTOR_TEX', 2048))
VOX = float(os.environ.get('VICTOR_VOX', 0.0035))
os.makedirs(TMP, exist_ok=True)
T0 = time.time(); FIOS = -1
def diz(*a): print('[%5.1fs]' % (time.time()-T0), *a, flush=True)

# ---------------------------------------------------------------- utilidades
def suave(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def nrm(v): return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

_r = np.random.default_rng(7)
NV = 96
_v = ndi.gaussian_filter(_r.standard_normal((NV,)*3), 2.6, mode='wrap')
RUIDO = (_v/_v.std()).astype(np.float32)
def ruido(P, f):
    """ruído suave em torno de [-2,2]; f = manchas por metro"""
    q = (P*f*9.0) % NV
    return ndi.map_coordinates(RUIDO, [q[..., 0], q[..., 1], q[..., 2]], order=1, mode='grid-wrap')

def catmull(pts, n):
    """curva suave que passa pelos pontos; última dimensão livre (serve para raio)"""
    from scipy.interpolate import PchipInterpolator, CubicSpline
    pts = np.asarray(pts, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts[:, :3], axis=0), axis=1)+1e-6)]
    u = np.linspace(0, t[-1], n)
    return np.c_[CubicSpline(t, pts[:, :3])(u), PchipInterpolator(t, pts[:, 3:])(u)] if pts.shape[1] > 3 else CubicSpline(t, pts)(u)

# ---------------------------------------------------------------- corpo (guia)
def tubo(P, c, r, k=None):
    """tubo de seção elíptica: c=(n,3) centros, r=(n,2) raios nos dois eixos da seção"""
    c, r = np.asarray(c, float), np.asarray(r, float)
    melhor = np.full(len(P), 9.0)
    for a, b, ra, rb in zip(c[:-1], c[1:], r[:-1], r[1:]):
        ab = b-a; t = np.clip(((P-a)@ab)/(ab@ab), 0, 1)[:, None]
        q = P-(a+t*ab); R = ra+t*(rb-ra)
        eixo = np.argmax(np.abs(ab))
        o = [i for i in range(3) if i != eixo]
        e = np.sqrt((q[:, o[0]]/R[:, 0])**2+(q[:, o[1]]/R[:, 1])**2+(q[:, eixo]/R.min(1))**2)
        melhor = np.minimum(melhor, (e-1)*R.min(1))
    return melhor
def smin(a, b, k):
    h = np.clip(.5+.5*(b-a)/k, 0, 1); return b+(a-b)*h-k*h*(1-h)

def corpo_provisorio(P):
    """medidas lidas das pranchas 30 a 32 (2,148 mm por pixel)"""
    ys = [.90, 1.0, 1.19, 1.36, 1.46, 1.52]
    d = tubo(P, [(0, y, z) for y, z in zip(ys, [.01, .01, -.005, .018, -.005, -.02])],
             [(.195, .122), (.18, .115), (.150, .10), (.178, .122), (.165, .10), (.085, .06)])
    for s in (1, -1):
        perna = tubo(P, [(s*.095, .92, .012), (s*.105, .5, .0), (s*.135, .09, -.006)], [(.092, .095), (.072, .078), (.053, .064)])
        d = smin(d, perna, .02)
        braco = tubo(P, [(s*.16, 1.478, -.018), (s*.43, 1.478, -.02), (s*.70, 1.478, -.02)], [(.072, .066), (.056, .052), (.040, .040)])
        d = smin(d, braco, .03)
        mao = tubo(P, [(s*.69, 1.478, -.018), (s*.79, 1.476, -.01), (s*.90, 1.472, -.005)], [(.022, .03), (.017, .045), (.008, .035)])
        d = np.minimum(d, mao)
        pe = tubo(P, [(s*.14, .05, -.05), (s*.15, .04, .15)], [(.045, .045), (.045, .03)])
        d = np.minimum(d, pe)
    d = smin(d, tubo(P, [(0, 1.50, -.02), (0, 1.66, .0)], [(.055, .058), (.052, .055)]), .02)
    return np.minimum(d, tubo(P, [(0, 1.67, .025), (0, 1.77, .0)], [(.065, .085), (.083, .095)]))

class Campo:
    """SDF em grade, lido por interpolação"""
    def __init__(s, lo, h, v): s.lo, s.h, s.v = np.asarray(lo, float), h, v
    def __call__(s, P, o=1):
        q = (P-s.lo)/s.h
        return ndi.map_coordinates(s.v, [q[:, 0], q[:, 1], q[:, 2]], order=o, mode='nearest')
    def grad(s, P, e=.006):
        g = np.stack([s(P+e*d)-s(P-e*d) for d in np.eye(3)], -1); return nrm(g)

def le_glb_malhas(cam):
    b = open(cam, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20+n]); bi = b[28+n:]
    tipos = {5126: 'f4', 5125: 'u4', 5123: 'u2', 5121: 'u1'}; num = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
    def ac(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = num[a['type']]; dt = np.dtype(tipos[a['componentType']])
        o = v.get('byteOffset', 0)+a.get('byteOffset', 0); st = v.get('byteStride') or c*dt.itemsize
        raw = np.lib.stride_tricks.as_strided(np.frombuffer(bi, 'u1', offset=o)[:], (a['count'], c*dt.itemsize), (st, 1))
        return np.ascontiguousarray(raw).reshape(-1).view(dt).reshape(a['count'], c)
    return j, ac

def corpo_em_T():
    """malha do victor_corpo.glb na pose de repouso dos nós (T), pelos próprios pesos"""
    j, ac = le_glb_malhas(CORPO); J = j['skins'][0]['joints']; IB = ac(j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); MM = matrizes(j)
    A = np.array([MM[n]@IB[k] for k, n in enumerate(J)]); Vs, Fs, o = [], [], 0
    for m in j['meshes']:
        for p in m['primitives']:
            a = p['attributes']; v = ac(a['POSITION']).astype(float); w = ac(a['WEIGHTS_0']).astype(float); w /= w.sum(1, keepdims=True); q = ac(a['JOINTS_0']).astype(int)
            M = (A[q]*w[..., None, None]).sum(1); v = (M[:, :3, :3]@v[..., None])[..., 0]+M[:, :3, 3]; Vs.append(v); Fs.append(ac(p['indices']).reshape(-1, 3).astype(int)+o); o += len(v)
    return np.concatenate(Vs), np.concatenate(Fs)

def recheio(P):
    """miolo simples para tampar gola, mangas e barras abertas; cabeça e mãos entram inteiras"""
    d = tubo(P, [(0, y, z) for y, z in zip([.95, 1.19, 1.36, 1.47], [.02, .01, .005, -.015])], [(.11, .05), (.10, .05), (.12, .06), (.10, .05)])
    for s in (1, -1):
        d = np.minimum(d, tubo(P, [(s*.09, .95, .01), (s*.108, .505, .01), (s*.136, .09, -.02)], [(.05, .05), (.04, .04), (.035, .035)]))
        d = np.minimum(d, tubo(P, [(s*.14, 1.49, -.02), (s*.45, 1.50, -.02), (s*.74, 1.50, -.02)], [(.045, .045), (.036, .036), (.026, .028)]))
        d = np.minimum(d, tubo(P, [(s*.73, 1.50, -.018), (s*.83, 1.495, -.01), (s*.94, 1.49, -.005)], [(.020, .028), (.015, .042), (.007, .032)]))
    d = smin(d, tubo(P, [(0, 1.50, -.025), (0, 1.66, .0)], [(.052, .055), (.050, .053)]), .02)
    return np.minimum(d, tubo(P, [(0, 1.67, .025), (0, 1.77, .0)], [(.062, .083), (.080, .092)]))

def corpo_campo():
    """campo do corpo, guardado em TMP enquanto o victor_corpo.glb não mudar"""
    arq = TMP+'/corpo_%s.npz' % (int(os.path.getmtime(CORPO)) if os.path.exists(CORPO) else 'provisorio')
    if not os.path.exists(arq): c = corpo_calcula(); np.savez(arq, lo=c.lo, h=c.h, v=c.v)
    z = np.load(arq); return Campo(z['lo'], float(z['h']), z['v'])

def corpo_calcula():
    lo, hi, h = np.array([-.35, -.03, -.28]), np.array([1.15, 1.92, .30]), .01
    ax = [np.arange(l, u, h) for l, u in zip(lo, hi)]; sh = [len(x) for x in ax]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    if os.path.exists(CORPO):
        V, F = corpo_em_T(); W = np.random.default_rng(1).dirichlet((1, 1, 1), (30, len(F))); S = np.concatenate([(V[F]*w[..., None]).sum(1) for w in W]+[V])
        S = S[np.unique(np.round(S/.004).astype(int), axis=0, return_index=True)[1]]
        I = np.round((S-lo)/h).astype(int); ok = np.all((I >= 0) & (I < sh), 1); cheio = np.zeros(sh, bool); cheio[tuple(I[ok].T)] = True
        cheio = ndi.binary_dilation(cheio) | (recheio(G).reshape(sh) < 0); k = np.ones((3, 3), bool)
        fecha = lambda f: ndi.binary_fill_holes(ndi.binary_closing(np.pad(f, 3), k, 2))[3:-3, 3:-3]
        meio = int(round(-lo[0]/h))
        for y in range(sh[1]):                             # fatia por fatia: tampa gola, barra e mangas abertas; pernas em separado
            if lo[1]+y*h < .84: cheio[:meio, y], cheio[meio+1:, y] = fecha(cheio[:meio, y]), fecha(cheio[meio+1:, y])
            else: cheio[:, y] = fecha(cheio[:, y])
        for x in range(int((.24-lo[0])/h), sh[0]): cheio[x] = ndi.binary_fill_holes(ndi.binary_closing(np.pad(cheio[x], 3), k, 2))[3:-3, 3:-3]
        cheio = ndi.binary_erosion(cheio); d = (ndi.distance_transform_edt(~cheio)-ndi.distance_transform_edt(cheio))*h; fora = d > 0
        m = np.abs(d.ravel()) < .035; dk = cKDTree(S).query(G[m], workers=-1, distance_upper_bound=.06)[0]; f = d.ravel(); f[m] = np.where(np.isfinite(dk), np.where(fora.ravel()[m], dk, -dk), f[m]); d = f.reshape(sh)
        d = ndi.gaussian_filter(d, .8); diz('corpo real em T:', len(F), 'triângulos')
    else:
        d = corpo_provisorio(G).reshape(sh); diz('corpo provisório (prancha 30)')
    return Campo(lo, h, d.astype(np.float32))

def encosta(C, P, alt, n=14):
    """leva os pontos até a distância alt da pele"""
    P = P.copy()
    for _ in range(n): P += C.grad(P)*np.clip(alt-C(P), -.03, .03)[:, None]
    return P

# ---------------------------------------------------------------- cordões
OMBRO, BRACO, TRONCO, PERNA, CORCOVA, GOSMA, CAPS = range(7)
NOMES = ['ombro', 'braco', 'tronco', 'perna', 'corcova', 'gosma', 'capsulas']

class Cordao:
    def __init__(s, pts, tipo=0, passo=.002):
        pts = np.asarray(pts, float)                       # (n,4): xyz e raio
        L = np.linalg.norm(np.diff(pts[:, :3], axis=0), axis=1).sum()
        c = catmull(pts, max(int(L/passo), 6))
        s.p, s.r, s.tipo = c[:, :3], np.maximum(c[:, 3], .0012), tipo
        s.t = nrm(np.gradient(s.p, axis=0))
        s.K = np.gradient(s.t, axis=0)/np.maximum(np.linalg.norm(np.gradient(s.p, axis=0), axis=1), 1e-6)[:, None]
        s.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.p, axis=0), axis=1))]
        s.dr = np.gradient(s.r)/np.maximum(np.gradient(s.s), 1e-6)
        n = np.cross(s.t[0], [.3, .8, .52]); N = []
        for t in s.t:                                       # referencial sem torção
            n = n-t*(n@t); n /= np.linalg.norm(n); N.append(n)
        s.n = np.array(N); s.b = np.cross(s.t, s.n)
        s.id = 0
        s.kd = cKDTree(s.p); s.rm = s.r.max()
        s.lo, s.hi = s.p.min(0)-s.rm, s.p.max(0)+s.rm
        s.pas = s.s[-1]/(len(s.p)-1)

def fibras(c, q, r, ss, det):
    """relevo ao longo do cordão: sulcos largos, fibras e estrias. q = posição na seção."""
    sem = np.array([c.id*1.731, c.id*.617, c.id*2.39])
    forca = np.clip(r/.022, .25, 1.15)*(.42 if c.tipo == 1 else 1.)
    u = np.c_[q, ss/7.0]+sem
    a = ruido(u, 48); h = -np.sqrt(a*a+.03)*.0024*forca+.0015*forca           # sulcos entre feixes
    u2 = np.c_[q, ss/3.0]+sem*2
    h += ruido(u2, 26)*.0016*forca                                     # barrigas
    if det > 1:
        v = np.c_[q, ss/9.0]+sem*3
        b = ruido(v, 130); h += (.5-np.sqrt(b*b+.05))*.00020*forca            # fibras finas, quase lisas: é chocolate, não casca
    return h

PELE = None                                                # campo do corpo, ligado em cordoes()
def base(P, det):
    """lâmina de carne sobre o pano: mergulha na roupa numa borda irregular, sem emenda"""
    x, y, z = P.T; b = ruido(P, 11)*.022+ruido(P, 30)*.006; b = b*np.interp(y, [.72, .88], [.12, 1])       # entre as pernas a borda fica lisa e só do lado esquerdo
    lim = np.where(y > .93, np.interp(y, [.93, 1.0, 1.2, 1.38, 1.47, 1.56], [.05, .045, .040, .028, .034, .032]), np.interp(y, [.72, .86], [.004, .05]))
    m = suave(-.009, .012, x-lim+b)*suave(.085, .14, y+b*.8)*suave(1.535, 1.475, y+b)
    a = -.011+.017*m+m*(ruido(P*[1, .2, 1], 42)*.0016-np.abs(ruido(P*[1, .16, 1], 70))*.0016)
    if det > 1: a += m*(.5-np.abs(ruido(P*[1, .1, 1], 130)))*.0002
    return PELE(P)-a

def avalia(P, cords, det=1, k=.0032, marg=.03, info=False, pele=False):
    """campo unido. Com info devolve também a fenda (d2-d1) e o cordão da frente."""
    n = len(P); ac = np.zeros(n); d1 = np.full(n, 9.); d2 = np.full(n, 9.); qual = np.full(n, -1)
    if info: n1, n2 = np.zeros((n, 3)), np.zeros((n, 3))
    def troca(m, novo, dd, nn):
        seg = ~novo & (dd < d2[m]); n2[m[novo]] = n1[m[novo]]; n1[m[novo]] = nn[novo]; n2[m[seg]] = nn[seg]
    for c in cords:
        m = np.flatnonzero(np.all((P > c.lo-marg) & (P < c.hi+marg), axis=1))
        if not len(m): continue
        d, i = c.kd.query(P[m], distance_upper_bound=c.rm+marg, workers=FIOS)
        ok = np.isfinite(d); m, i = m[ok], i[ok]
        if not len(m): continue
        # ponto mais próximo na curva: começa no segmento e corrige com a curvatura (contínuo e sem facetas)
        v = P[m]-c.p[i]; j = np.clip(np.where((v*c.t[i]).sum(1) >= 0, i, i-1), 0, len(c.p)-2); ab = c.p[j+1]-c.p[j]; h2 = (ab*ab).sum(1); hh = np.sqrt(h2)
        u = np.clip(((P[m]-c.p[j])*ab).sum(1)/h2, 0, 1); K = c.K[j]; ta, tb = c.t[j], c.t[j+1]
        for _ in range(0 if info else 2):                  # a fenda mede melhor no segmento puro
            U = u[:, None]; w = P[m]-(c.p[j]+U*ab-(.5*u*(1-u)*h2)[:, None]*(K*(1-U)+c.K[j+1]*U)); tt = ta*(1-U)+tb*U
            foco = 1-(K*w).sum(1); u = u+suave(.3, .7, foco)*np.clip((w*tt).sum(1)/(hh*np.clip(foco, .3, 3)), -.5, .5); u = np.where(j == 0, np.maximum(u, 0), u); u = np.where(j == len(c.p)-2, np.minimum(u, 1), u); u = np.clip(u, -.6, 1.6)
        U = u[:, None]; w = P[m]-(c.p[j]+U*ab-(.5*u*(1-u)*h2)[:, None]*(K*(1-U)+c.K[j+1]*U))
        dist = np.linalg.norm(w, axis=1); r = np.maximum(c.r[j]*(1-u)+c.r[j+1]*u, .0008); ss = c.s[j]*(1-u)+c.s[j+1]*u
        if det and c.tipo < 5 and c.tipo != 3:
            q = np.c_[(w*(c.n[j]*(1-U)+c.n[j+1]*U)).sum(1), (w*(c.b[j]*(1-U)+c.b[j+1]*U)).sum(1)]*(r/np.maximum(dist, 1e-4))[:, None]
            dd = dist-r-fibras(c, q, r, ss, det)
        else: dd = dist-r
        ac[m] += np.exp(np.clip(-dd/k, -60, 60))
        novo = dd < d1[m]
        if info: troca(m, novo, dd, w/np.maximum(dist, 1e-5)[:, None])
        d2[m] = np.where(novo, d1[m], np.minimum(d2[m], dd)); qual[m] = np.where(novo, c.id, qual[m]); d1[m] = np.where(novo, dd, d1[m])
    if pele:
        m = np.flatnonzero((P[:, 0] < .24) & (P[:, 0] > -.05)); dd = base(P[m], det); ac[m] += np.exp(np.clip(-dd/k, -60, 60)); novo = dd < d1[m]
        if info: troca(m, novo, dd, PELE.grad(P[m]))
        d2[m] = np.where(novo, d1[m], np.minimum(d2[m], dd)); qual[m] = np.where(novo, 999, qual[m]); d1[m] = np.where(novo, dd, d1[m])
    F = np.where(ac > 0, -k*np.log(np.maximum(ac, 1e-30)), marg)
    F = np.minimum(F, marg)
    return (F, d2-d1, qual, np.linalg.norm(n1-n2, axis=1)) if info else F

# eixo e meia altura do braço mutante, lidos da prancha 35 (e do punho da 28)
EX = np.array([.10, .19, .27, .38, .48, .60, .71, .79, .86])
ER = np.array([.088, .118, .128, .104, .104, .124, .112, .082, .072])
EY = np.array([1.452, 1.455, 1.457, 1.450, 1.440, 1.438, 1.436, 1.436, 1.438])+.040    # + ajuste ao osso do corpo
def eixo(x):
    return np.c_[x, np.interp(x, EX, EY), np.interp(x, EX, np.linspace(-.012, -.012, len(EX)))], np.interp(x, EX, ER)

def nucleo():
    x = np.linspace(.12, .83, 14); p, R = eixo(x)
    return Cordao(np.c_[p, R*.66], 6)

def cordoes(C):
    global PELE
    PELE = C; rg = np.random.default_rng(21); L = []
    def poe(reg, pts, tipo=0):
        c = Cordao(pts, tipo); c.reg = reg; c.id = len(L); L.append(c); return c
    c = nucleo(); c.reg = BRACO; c.id = 0; L.append(c)
    # ---- braço: feixes grossos torcidos em volta do osso, cada um com sua barriga
    NF = 6
    for i in range(NF):
        x = np.linspace(.13, .86, 15); p, R = eixo(x)
        f0 = 2*np.pi*i/NF+rg.uniform(-.15, .15); volta = rg.uniform(5.2, 6.4)
        f = f0+volta*(x-.13)+.22*np.sin(x*9+i*2.1)
        bar = 1+.36*np.sin(x*rg.uniform(12, 17)+i*2.4)
        ro = R*(.60+.06*np.sin(x*11+i)); r = R*.40*bar
        r[-1] *= .75
        poe(BRACO, np.c_[p[:, 0], p[:, 1]+ro*np.sin(f), p[:, 2]+ro*np.cos(f), r])
    for i in range(9):                                     # tendões finos por cima
        a = rg.uniform(.12, .45); b = min(a+rg.uniform(.3, .6), .88)
        x = np.linspace(a, b, 11); p, R = eixo(x)
        f = rg.uniform(0, 6.28)+rg.choice([7.5, 8.5, -3.5])*(x-a)+.2*np.sin(x*17+i)
        t = np.linspace(0, 1, 11); r = rg.uniform(.009, .016)*np.sin(np.pi*np.clip(t, .04, .96))**.45
        ro = R*(.93+.03*np.sin(x*21+i))-.004-.05*(1-np.sin(np.pi*t)**.35)
        poe(BRACO, np.c_[p[:, 0], p[:, 1]+ro*np.sin(f), p[:, 2]+ro*np.cos(f), r])
    # ---- mão fechada, palma para baixo, polegar na frente
    zs = [.066, .022, -.022, -.062]; esc = [1, 1.07, 1.0, .88]; y = 1.478
    def mao(p):                                            # punho 24% maior, a partir do pulso
        p = np.array(p, float); o = np.array([.80, y, 0]); p[:, :3] = o+(p[:, :3]-o)*[1.16, 1.24, 1.20]; p[:, 3] *= 1.22; return p
    def garra(a, b, c, r):                                 # unha curva, saindo de dentro da ponta do dedo
        poe(BRACO, mao([(*a, r), (*((np.array(a)+b)/2), r*.92), (*b, r*.66), (*((np.array(b)+c)/2+[.002, -.001, 0]), r*.36), (*c, r*.07)]), 3)
    for z, e, ab in zip(zs, esc, [.010, .003, -.004, -.012]):
        c = lambda x: .86+(x-.86)*(.82+.18*e)              # dedo: base, nó, falanges curvadas, pontas soltas da palma
        q = [(.82, y+.010, z*.50, .019), (.875, y+.028, z*.80, .021), (.926, y+.044, z*.97, .027), (.954, y+.047, z, .0335), (c(.995), y+.044, z+ab*.4, .0255),
             (c(1.034), y+.026, z+ab*.8, .0315), (c(1.056), y-.010, z+ab, .0240), (c(1.056), y-.040, z+ab*1.1, .0270), (c(1.040), y-.066, z+ab*1.2, .0215), (c(1.022), y-.080, z+ab*1.2, .0150)]
        q = np.array(q); ab2 = dict(zip(zs, [.040, .020, .002, -.016]))[z]; q[5:, 0] += ab2*np.linspace(.3, 1, 5); q[5:, 1] += ab2*.55*np.linspace(.3, 1, 5); q[:, 3] *= e*.86; poe(BRACO, mao(q), 1)
        garra((c(1.046)+ab2, y-.064+ab2*.55, z+ab*1.2), (c(1.018)+ab2*1.15, y-.096+ab2*.5, z+ab*1.25), (c(.968)+ab2*1.5, y-.118+ab2*.3, z+ab*1.3), .0150*e)
    poe(BRACO, mao([(.80, y-.012, .030, .030), (.85, y-.020, .060, .035), (.884, y-.034, .096, .031), (.910, y-.046, .124, .0325), (.932, y-.064, .142, .0245), (.948, y-.084, .146, .0260), (.956, y-.100, .140, .0170)]), 1)
    garra((.946, y-.080, .147), (.962, y-.112, .134), (.978, y-.138, .108), .0155)
    poe(BRACO, mao([(.79, y, -.01, .050), (.87, y-.002, -.004, .054), (.930, y+.000, -.002, .052), (.962, y+.002, 0, .040)]), 6)
    poe(BRACO, mao([(.86, y+.004, .03, .030), (.91, y+.006, .052, .032), (.945, y+.012, .060, .028)]), 6)
    for z in (.036, -.034): poe(BRACO, mao([(.78, y+.008, z*.45, .040), (.85, y+.016, z*.8, .043), (.91, y+.020, z*1.05, .040), (.945, y+.014, z*1.05, .027)]), 1)
    for i, z in enumerate([.045, .0, -.042]):              # tendões do dorso
        poe(BRACO, mao([(.74, y+.055, z*.5, .008), (.82, y+.055, z*.6, .011), (.88, y+.061, z*.9, .010), (.925, y+.062, z*1.02, .008), (.95, y+.050, z*1.0, .003)]))
    # ---- ombro: leques que saem do braço e agarram peito, pescoço e costas
    alvos = [((.045, 1.60, .02), .016), ((.02, 1.575, -.05), .018), ((.075, 1.53, .05), .026), ((.055, 1.45, .12), .026), ((.05, 1.38, .14), .024),
             ((.06, 1.31, .14), .024), ((.10, 1.27, .13), .026), ((.02, 1.50, -.09), .026), ((-.01, 1.42, -.11), .026), ((.02, 1.34, -.11), .026),
             ((.07, 1.27, -.10), .026), ((.14, 1.25, -.06), .028), ((.15, 1.26, .06), .028)]
    for i, (a, r) in enumerate(alvos):
        a = np.array(a); x0 = rg.uniform(.30, .40); p0, R0 = eixo(np.array([x0, .24]))
        dy, dz = a[1]-1.492, a[2]+.012; f = np.arctan2(dy, dz) if abs(dy)+abs(dz) > .05 else 1.5
        f0 = f+rg.uniform(.2, .6)
        A = p0[0]+np.array([0, np.sin(f0), np.cos(f0)])*R0[0]*.72
        B = p0[1]+np.array([0, np.sin(f+.12), np.cos(f+.12)])*R0[1]*.90
        q = lambda p, al: encosta(C, np.array(p)[None], al)[0]
        M = q(B*.55+a*.45, .018); M2 = q(B*.2+a*.8-[0, .018 if a[1] < 1.52 else 0, 0], .010); cai = a[1] < 1.52; g = rg.uniform(.6, 1.5)
        v = a-M; v = v/np.linalg.norm(v); pt = q(a, .005); P = [(*A, r*1.15), (*B, r*1.5), (*M, r*1.35), (*M2, r*1.0), (*pt, r*.62)]
        for k in range(4):                                  # escorre: a direção vai virando para baixo
            v = nrm(v+np.array([rg.uniform(-.25, .25), -1.15 if cai else .1, 0])); pt = q(pt+v*.030*g, [.002, .0, -.003, -.007][k]); P.append((*pt, r*[.40, .27, .17, .08][k]))
        poe(OMBRO, P)
    for a in ([(.20, 1.50, .03, .020), (.19, 1.60, -.05, .018), (.17, 1.67, -.13, .015), (.12, 1.67, -.21, .012), (.07, 1.62, -.265, .006)],
              [(.27, 1.48, -.06, .022), (.27, 1.54, -.15, .019), (.235, 1.57, -.215, .015), (.17, 1.56, -.265, .011), (.10, 1.50, -.285, .005)],
              [(.25, 1.42, -.08, .022), (.25, 1.42, -.165, .018), (.205, 1.42, -.205, .014), (.14, 1.37, -.215, .010), (.08, 1.33, -.19, .004)]): poe(OMBRO, a)
    # ---- tronco: feixes que descem do sovaco, colados na roupa
    def ponto(g, y, alt):
        return encosta(C, np.array([[.03+.16*np.sin(g), y, .0+.16*np.cos(g)]]), alt)[0]
    for i, g in enumerate(np.radians([14, 27, 41, 56, 72, 88, 104, 120, 135, 150, 163])):
        y0 = 1.40-.05*abs(np.cos(g)); borda = min(i, 10-i); y1 = [1.02, .96, .90, .86][min(borda, 3)]+rg.uniform(-.03, .03)
        t = np.linspace(0, 1, 9); pts = []
        for u in t:
            gg = g+.20*np.sin(u*7+i*1.9)+.28*(u-.3)*(1 if i < 6 else -1)*(.4 if 2 < i < 8 else 1)
            al = .010 if 0 < u < .85 else .002
            r = (.027 if 1 < i < 9 else .020)*(1+.22*np.sin(u*9+i*2.7))*(1 if borda > 1 else 1-.75*u**2)
            if u == 1: al, r = -.004, r*.45
            pts.append((*ponto(gg, y0+(y1-y0)*u, al), r))
        poe(TRONCO, pts)
    for i in range(7):                                     # tendões cruzados do tronco
        g = np.radians(rg.uniform(25, 150)); pts = []
        for u in np.linspace(0, 1, 8):
            pts.append((*ponto(g+(.9 if i % 3 else .5)*(u-.5), 1.36-.42*u-rg.uniform(0, .02), .030-.03*abs(2*u-1)**3), .0125*np.sin(np.pi*np.clip(u, .05, .95))**.5))
        poe(TRONCO, pts)
    # ---- perna
    def eixo_perna(y):
        t = np.interp(y, [.09, .5, .92], [0, 1, 2]); return np.c_[np.interp(t, [0, 1, 2], [.135, .105, .10]), y, np.interp(t, [0, 1, 2], [-.006, 0, .01])]
    def na_pele(e, f, alt):                                # do osso para fora até a pele: não embola nem pula de perna
        d = np.c_[np.sin(f), 0*f, np.cos(f)]; R = np.linspace(.025, .135, 111); D = np.stack([C(e+d*q) for q in R]); D[:, :] = np.maximum.accumulate(D, 0)
        k = np.argmax(D > alt, 0); k = np.where(D[-1] > alt, k, 62); q = np.minimum(R[k], np.interp(e[:, 1], [.72, .9], [.098, .135])); q = np.convolve(np.pad(q, 1, mode='edge'), [.25, .5, .25], 'valid'); return e+d*q[:, None]
    for i in range(11):
        y = np.linspace(1.09, .105, 16); e = eixo_perna(y); f = 2*np.pi*i/11+(1.09-y)*(3.1+.25*np.sin(i*2))+.16*np.sin(y*12+i*2)
        P = na_pele(e, f, .013)
        r = np.interp(y, [.1, .25, .5, .7, .98], [.015, .023, .029, .034, .030])*(1+.24*np.sin(y*rg.uniform(14, 20)+i))
        r[0] *= .5; P[0] -= (P[0]-e[0])*.3; P[-1] -= (P[-1]-e[-1])*.12; r[-1] *= .5
        poe(PERNA, np.c_[P, r])
    for i in range(8):
        a = rg.uniform(.55, .95); b = max(a-rg.uniform(.35, .6), .12); y = np.linspace(a, b, 9); u = np.linspace(0, 1, 9)
        f = rg.uniform(0, 6.28)-rg.choice([-4., -5., -2.6])*(a-y); e = eixo_perna(y)
        P = na_pele(e, f, .0); P += nrm((P-e)*[1, 0, 1])*(.033-.03*np.abs(2*u-1)**3)[:, None]
        poe(PERNA, np.c_[P, .011*np.sin(np.pi*np.clip(u, .05, .95))**.5])
    # ---- raízes: fios que se espalham pelo pano e somem dentro dele
    for i in range(22):
        g = np.radians(rg.choice([rg.uniform(-4, 22), rg.uniform(158, 190)])); y = rg.uniform(1.02, 1.50)
        if i > 18: g, y = np.radians(rg.uniform(0, 180)), rg.uniform(.86, .95)
        d = -1 if g < 1.5 else 1; pts = []; u0 = np.linspace(0, 1, 8); fase = rg.uniform(0, 6.3); alc = rg.uniform(.15, .75); desce = rg.choice([.17, .10, .03, -.06])
        for u in u0:
            gg = g+np.radians(28)*-d*(1-u)+d*alc*u*.8+.07*np.sin(u*8+fase)
            pts.append((*ponto(gg, y-desce*u**1.3-.015*np.sin(u*6+fase), .006-.008*u**3), rg.uniform(.009, .015)*(1-u)**.8+.0015))
        poe(TRONCO, pts, 2)
    return L

def grade(fun, lo, hi, h, faixa=.02):
    """campo fino só perto da superfície; o resto vem da grade grossa"""
    H = h*4; lo = np.asarray(lo, float); n = np.ceil((np.asarray(hi)-lo)/H).astype(int)+1
    def pts(nn, hh): return np.stack(np.meshgrid(*[np.arange(k)*hh for k in nn], indexing='ij'), -1).reshape(-1, 3)+lo
    g = fun(pts(n, H)).reshape(n); nf = (n-1)*4+1
    co = np.stack(np.meshgrid(*[np.arange(k)/4 for k in nf], indexing='ij'), 0)
    f = ndi.map_coordinates(g.astype(np.float32), co.reshape(3, -1), order=1).reshape(nf); del co
    idx = np.argwhere(np.abs(f) < faixa)
    f[tuple(idx.T)] = fun(idx*h+lo)
    return f, lo

def malha_campo(f, lo, h):
    from skimage.measure import marching_cubes
    f = f.copy(); f[0], f[-1], f[:, 0], f[:, -1], f[:, :, 0], f[:, :, -1] = (.01,)*6
    V, F, _, _ = marching_cubes(f, 0, spacing=(h,)*3); return V+lo, F.astype(int)

def limpa(V, F, minimo=300):
    """tira pedacinhos soltos e vértices sem uso"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.r_[F[:, :2], F[:, 1:]]; _, lb = connected_components(coo_matrix((np.ones(len(e)), e.T), (len(V),)*2), directed=False)
    ct = np.bincount(lb[F[:, 0]], minlength=lb.max()+1); F = F[ct[lb[F[:, 0]]] >= minimo]
    u, inv = np.unique(F, return_inverse=True); return V[u], inv.reshape(-1, 3)

# ---------------------------------------------------------------- blender
def pra_b(V): return np.c_[V[:, 0], -V[:, 2], V[:, 1]]
def de_b(V): return np.c_[V[:, 0], V[:, 2], -V[:, 1]]
def obj_b(nome, V, F):
    import bpy
    m = bpy.data.meshes.new(nome); m.from_pydata(pra_b(V).tolist(), [], F.tolist()); m.update()
    o = bpy.data.objects.new(nome, m); bpy.context.scene.collection.objects.link(o); return o
def so(o):
    import bpy
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def tira_b(o):
    m = o.data; V = np.empty(len(m.vertices)*3); m.vertices.foreach_get('co', V); m.calc_loop_triangles()
    F = np.empty(len(m.loop_triangles)*3, int); m.loop_triangles.foreach_get('vertices', F); return de_b(V.reshape(-1, 3)), F.reshape(-1, 3)
def reduz(V, F, alvo):
    import bpy
    o = obj_b('r', V, F); so(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, alvo/len(F)); d.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='d'); V, F = tira_b(o); bpy.data.objects.remove(o); return V, F
def normais(V, F):
    n = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]); N = np.zeros_like(V)
    for i in range(3): np.add.at(N, F[:, i], n)
    return nrm(N)

# ---------------------------------------------------------------- gosma, corcova, cápsulas
def capsulas():
    """centro, eixo, comprimento, raio: vidro com tampas de latão, no ombro direito e costas"""
    L = [((-.130, 1.605, -.170), (-.22, .96, -.15), .20, .040), ((-.215, 1.535, -.150), (-.34, .92, -.12), .21, .043),
         ((-.06, 1.42, -.285), (.18, .95, .2), .19, .038), ((.085, 1.50, -.300), (-.25, .94, .22), .18, .036)]
    return [(np.array(c), nrm(np.array(a)), l, r) for c, a, l, r in L]

def malha_capsulas(seg=16):
    V, F, M, inv = [], [], [], []; o = 0
    for c, a, L, r in capsulas():
        u = nrm(np.cross(a, [0, 0, 1.])); w = np.cross(a, u)
        def gira(perfil, mat):
            nonlocal o
            P = np.array(perfil); th = np.arange(seg)*2*np.pi/seg
            R = np.concatenate([c+a*h+(np.cos(th)[:, None]*u+np.sin(th)[:, None]*w)*max(rr, 1e-4) for h, rr in P])
            f = []
            for i in range(len(P)-1):
                for k in range(seg):
                    A, B = i*seg+k, i*seg+(k+1) % seg
                    if P[i][1] > 1e-3: f.append((A, B, B+seg))
                    if P[i+1][1] > 1e-3: f.append((A, B+seg, A+seg))
            f = np.array(f); ng = np.cross(R[f[:, 1]]-R[f[:, 0]], R[f[:, 2]]-R[f[:, 0]]); ce = R[f].mean(1)
            V.append(R); F.append(f+o); M.extend([mat]*len(f)); o += len(R)
        h = L/2
        gira([(-h*.72, r*.97), (-h*.2, r), (h*.3, r), (h*.72, r*.97)], 2)                        # vidro
        for s in (-1, 1):                                                                         # tampas
            p = [(s*h*.66, r*.9), (s*h*.66, r*1.13), (s*h*.76, r*1.13), (s*h*.78, r*1.03), (s*h*.90, r*.98), (s*h*.96, r*.72), (s*h*1.0, r*.34), (s*h*1.07, r*.30), (s*h*1.08, 0)]
            gira(p if s < 0 else p, 3)
    V, F, M = np.concatenate(V), np.concatenate(F), np.array(M)
    # vira tudo para fora
    cs = capsulas(); ce = V[F].mean(1); n = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]])
    k = np.argmin([np.linalg.norm(ce-c[0], axis=1) for c in cs], 0); ax = np.array([c[1] for c in cs])[k]; cc = np.array([c[0] for c in cs])[k]
    rel = ce-cc; alt = (rel*ax).sum(1); ref = rel-ax*(alt*.55)[:, None]; F[(n*ref).sum(1) < 0] = F[(n*ref).sum(1) < 0][:, ::-1]
    return V, F, M

def bolsoes():
    """bolsões de gosma entre os feixes: x do centro, ângulo, comprimento, raio, giro"""
    L = []
    for x, f, l, r, g in [(.225, 1.45, .11, .050, .5), (.245, .15, .12, .046, .9), (.31, 1.9, .15, .046, .6), (.335, -1.15, .13, .040, .7), (.40, .55, .10, .032, 1.),
                          (.555, 1.35, .19, .054, .5), (.585, -.55, .17, .056, .55), (.60, 2.9, .18, .054, .5), (.50, -1.9, .13, .040, .8), (.36, 3.1, .15, .046, .6), (.715, .9, .12, .030, .7), (.70, 4.0, .12, .032, .6)]:
        xs = np.linspace(x-l*.62, x+l*.62, 9); u = np.linspace(-1, 1, 9); p, R = eixo(xs); ff = f+g*(xs-x)*9
        ro = R*.80-.012*u**2; rr = 1.08*r*np.maximum(1-np.abs(u)**2.2, .02)**.62
        c = Cordao(np.c_[p[:, 0], p[:, 1]+ro*np.sin(ff), p[:, 2]+ro*np.cos(ff), rr], 6); c.id = 0; L.append(c)
    return L

def escorridos(F0):
    """gosma que desce colada na carne do tronco e da perna, com pingo na ponta"""
    rg = np.random.default_rng(5); L = []
    for i in range(20):
        g = np.radians(rg.uniform(15, 165)); y0 = rg.uniform(.35, 1.33) if i > 7 else rg.uniform(1.15, 1.36); l = rg.uniform(.12, .32); y = np.linspace(y0, y0-l, 9)
        cx = np.interp(y, [.1, .5, .92, 1.2], [.135, .105, .09, .03]); P = np.c_[cx+.17*np.sin(g)+.006*np.sin(y*25+i), y, .17*np.cos(g)+.004*np.sin(y*31)]
        for _ in range(10): P += F0.grad(P, .01)*np.clip(.002-F0(P), -.02, .02)[:, None]
        for _ in range(2): P[1:-1] = (P[:-2]+P[1:-1]*2+P[2:])/4
        r = rg.uniform(.0075, .0115)*np.array([.5, 1.3, 1.1, .8, .62, .55, .6, 1.0, .75]); c = Cordao(np.c_[P, r], 6); c.id = 0; L.append(c)
    return L

def lobos_corcova(C):
    """corcova: bolsões alongados que escorrem de cima para baixo, fundidos"""
    L = []
    def l(*p): c = Cordao(p, 6, .01); c.id = 0; L.append(c)
    l((.06, 1.72, -.185, .045), (.065, 1.67, -.20, .085), (.07, 1.57, -.215, .115), (.06, 1.44, -.19, .095), (.05, 1.31, -.14, .045))
    l((.12, 1.69, -.15, .050), (.20, 1.62, -.15, .092), (.255, 1.53, -.16, .088), (.23, 1.42, -.15, .066), (.19, 1.27, -.11, .030))
    l((-.05, 1.67, -.16, .055), (-.13, 1.61, -.17, .085), (-.19, 1.52, -.16, .092), (-.17, 1.40, -.15, .068), (-.14, 1.27, -.11, .026))
    l((-.22, 1.57, -.09, .040), (-.255, 1.49, -.10, .052), (-.235, 1.39, -.09, .030))
    l((.00, 1.60, -.24, .050), (-.03, 1.50, -.265, .062), (-.02, 1.40, -.225, .048), (-.04, 1.31, -.16, .022)); l((.14, 1.55, -.26, .040), (.17, 1.46, -.255, .056), (.14, 1.36, -.21, .042), (.15, 1.25, -.13, .018))
    l((.10, 1.72, -.20, .030), (.15, 1.66, -.235, .044), (.19, 1.58, -.245, .034)); l((-.10, 1.68, -.20, .026), (-.14, 1.60, -.235, .042), (-.11, 1.50, -.25, .030))
    rg = np.random.default_rng(12)                         # línguas que escorrem e entram na camisa
    for x in [-.17, -.135, -.10, -.065, -.03, .0, .03, .06, .09, .12, .15, .175]:
        y1 = rg.uniform(.98, 1.24); y = np.linspace(1.38, y1, 8); u = np.linspace(0, 1, 8)
        P = encosta(C, np.c_[x+.012*np.sin(y*22+x*60), y, np.full(8, -.15)], .003); P = P+C.grad(P)*(-.006*(u > .97))[:, None]
        r = rg.uniform(.011, .021)*np.array([2.0, 1.5, 1.05, .8, .66, .62, .85, .55]); c = Cordao(np.c_[P, r], 6); c.id = 0; L.append(c)
    for x, z in [(-.150, .01), (-.165, -.03)]:      # escorre por cima dos ombros para a frente
        q = encosta(C, np.array([[x, 1.60, -.09], [x*1.02, 1.56, -.02], [x*1.03, 1.52, z+.03], [x*1.0, 1.46, z+.07], [x*.98, 1.46-rg.uniform(.05, .11), z+.09]]), .004)
        c = Cordao(np.c_[q, np.array([.030, .022, .015, .009, .010])], 6); c.id = 0; L.append(c)
    return L

def fios():
    """(ponto de saída, comprimento, raio, dono). Os do braço têm osso próprio para pender sempre na vertical."""
    L = []
    for x, l, f in [(.225, .035, 0), (.27, .115, .2), (.345, .05, -.3), (.455, .055, .2), (.53, .135, 0), (.60, .04, .5), (.655, .07, -.2), (.74, .05, .1),
                    (.845, .05, .5), (.905, .085, .6), (.96, .045, -.3), (1.01, .10, .2), (1.03, .055, -.7)]:
        L.append((x, l, f, 'braco'))
    return L

def malha_fio(a, L, r0=.0042, seg=6, curva=0.):
    """gota pendurada: base larga, fio fino, pingo na ponta"""
    t = np.array([-.02/L if L > .04 else -.3, .0, .10, .28, .55, .76, .85, .93, .98, 1.0]); r = np.array([.5, 1.9, .95, .55, .38, .52, 1.0, 1.2, .8, .15])*r0
    V = []; th = np.arange(seg)*2*np.pi/seg
    for u, q in zip(t, r): V.append(np.c_[a[0]+curva*u*u+np.cos(th)*q, np.full(seg, a[1]-L*u), a[2]+np.sin(th)*q])
    V = np.concatenate(V); F = []
    for i in range(len(t)-1):
        for k in range(seg):
            A, B = i*seg+k, i*seg+(k+1) % seg; F += [(A, A+seg, B), (B, A+seg, B+seg)]
    k = (len(t)-1)*seg; F += [(k+i+1, k+i, k) for i in range(1, seg-1)]
    F = np.array(F); n = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]); ce = V[F].mean(1)-np.array([a[0], 0, a[2]]); ce[:, 1] = 0
    if (n*ce).sum() < 0: F = F[:, ::-1]
    return V, F

# ---------------------------------------------------------------- esqueleto
OSSOS = [('quadril', None, (0, .965, .012)), ('coluna1', 'quadril', (0, 1.07, .012)), ('coluna2', 'coluna1', (0, 1.19, -.008)), ('peito', 'coluna2', (0, 1.33, -.03)),
         ('pescoco', 'peito', (0, 1.545, -.03)), ('cabeca', 'pescoco', (0, 1.645, .004))]+[q for s, k in (('e', 1), ('d', -1)) for q in (
         ('clavicula_'+s, 'peito', (k*.022, 1.495, 0)), ('braco_'+s, 'clavicula_'+s, (k*.152, 1.48, -.02)), ('antebraco_'+s, 'braco_'+s, (k*.224, 1.212, -.022)), ('mao_'+s, 'antebraco_'+s, (k*.266, .95, .03)),
         ('coxa_'+s, 'quadril', (k*.086, .925, .008)), ('canela_'+s, 'coxa_'+s, (k*.108, .505, .01)), ('pe_'+s, 'canela_'+s, (k*.136, .092, -.022)), ('dedos_'+s, 'pe_'+s, (k*.15, .03, .10)))]
def ponta_a_ponta(a, b):
    """menor rotação que leva a direção a na direção b"""
    a, b = nrm(np.array(a, float)), nrm(np.array(b, float)); v = np.cross(a, b); c = a@b; X = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3)+X+X@X/(1+c)
def matrizes(j):
    """matriz de mundo de cada nó do GLB"""
    N = j['nodes']; pai = {c: i for i, n in enumerate(N) for c in n.get('children', [])}
    def loc(n):
        x, y, z, w = n.get('rotation', [0, 0, 0, 1]); M = np.eye(4)
        M[:3, :3] = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])*np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
    def mundo(i): return mundo(pai[i])@loc(N[i]) if i in pai else loc(N[i])
    return [mundo(i) for i in range(len(N))]
def esqueleto():
    """ossos do victor_corpo na pose em T, que é o repouso dele: RT e pT são rotação e posição no mundo"""
    O = [dict(nome=n, pai=p, pos=np.array(q, float)) for n, p, q in OSSOS]; I = {o['nome']: o for o in O}
    if os.path.exists(CORPO):
        j, _ = le_glb_malhas(CORPO)
        for n, M in zip(j['nodes'], matrizes(j)):
            if n.get('name') in I: I[n['name']].update(RT=M[:3, :3], pT=M[:3, 3])
        return O
    for o in O: o['RT'] = np.eye(3)                        # sem o arquivo: medidas guardadas, braços levados ao T
    for s, k in (('e', 1), ('d', -1)):
        b, f, m = [I[n+'_'+s] for n in ('braco', 'antebraco', 'mao')]
        b['RT'] = ponta_a_ponta(f['pos']-b['pos'], (k, 0, 0)); f['RT'] = ponta_a_ponta(m['pos']-f['pos'], (k, 0, 0)); m['RT'] = f['RT']
    for o in O: o['pT'] = o['pos'] if not o['pai'] else I[o['pai']]['pT']+I[o['pai']]['RT']@(o['pos']-I[o['pai']]['pos'])
    return O
def quat(R):
    """rotação 3x3 para quaternion x, y, z, w"""
    from scipy.spatial.transform import Rotation
    return np.round(Rotation.from_matrix(R).as_quat(), 6).tolist()

# ---------------------------------------------------------------- etapas
def cordoes_prontos():
    C = corpo_campo(); L = cordoes(C); return C, L

def etapa_forma():
    """campos e malhas finas"""
    C, L = cordoes_prontos(); diz(len(L), 'cordões')
    h = VOX; caixas = [((.05, 1.10, -.19), (1.10, 1.68, .17)), ((-.12, .05, -.20), (.27, 1.68, .22)), ((-.02, 1.28, -.37), (.36, 1.77, -.10))]
    lo, hi = np.min([c[0] for c in caixas], 0), np.max([c[1] for c in caixas], 0)
    def so_caixas(P):
        d = np.full(len(P), .03); m = np.zeros(len(P), bool)
        for a, b in caixas: m |= np.all((P >= np.array(a)-.02) & (P <= np.array(b)+.02), 1)
        i = np.flatnonzero(m)
        for q in np.array_split(i, max(1, len(i)//600000)): d[q] = avalia(P[q], L, pele=True)
        return d
    f, lo = grade(so_caixas, lo, hi, h); diz('campo', f.shape)
    Vh, Fh = malha_campo(f, lo, h); m = C(Vh)[Fh].min(1) > -.0075; Vh, Fh = limpa(Vh, Fh[m], 2000); diz('carne fina', len(Fh))
    np.savez(TMP+'/carne.npz', V=Vh, F=Fh)
    # gosma: película que enche as fendas, mais grossa em cima e atrás
    fb = ndi.gaussian_filter(f, .010/h)
    idx = np.argwhere(np.abs(fb) < .022); P = idx*h+lo
    bra = suave(.16, .30, P[:, 0]); alto = (P[:, 1]-1.44)/.11
    m = ruido(P*[.6, 1, 1], 7)*.55+ruido(P, 17)*.25
    m += bra*(.15+.45*alto-.25*suave(.05, .09, P[:, 2]))+(1-bra)*(-.75+1.5*suave(1.36, 1.52, P[:, 1])-.3*suave(.02, .1, P[:, 2]))-2.5*suave(.80, .87, P[:, 0])
    esp = -.012+.021*suave(-.25, .75, m)+.0015*ruido(P, 30)
    g = np.full(f.shape, .03, np.float32); g[fb < -.02] = -.03; g[tuple(idx.T)] = (fb[tuple(idx.T)]-esp)
    i2 = np.argwhere(np.abs(f) < .075); P = i2*h+lo; i2 = i2[P[:, 0] > .1]; P = i2*h+lo
    b = avalia(P, bolsoes(), 0, .006, .03)-.0012*ruido(P, 24); g[tuple(i2.T)] = smin(g[tuple(i2.T)], b, .014)
    F0 = Campo(lo, h, f); i3 = np.argwhere(np.abs(f) < .02); P = i3*h+lo; i3 = i3[P[:, 0] < .30]; P = i3*h+lo
    g[tuple(i3.T)] = smin(g[tuple(i3.T)], avalia(P, escorridos(F0), 0, .004, .03), .008)
    i4 = np.abs(g) < .028; g = np.where(i4, ndi.gaussian_filter(g, 1.0), g)
    Vg, Fg = malha_campo(g, lo, h)
    k = (F0(Vg)[Fg].max(1) > -.0045) & (C(Vg)[Fg].min(1) > -.02); Vg, Fg = limpa(Vg, Fg[k], 1500); diz('película', len(Fg))
    np.savez(TMP+'/pelicula.npz', V=Vg, F=Fg)
    lob = lobos_corcova(C)
    def corc(P):
        d = avalia(P, lob, 0, .008, .06); g = suave(1.18, 1.40, P[:, 1]); a = ruido(P*[1, .22, 1]+.02*ruido(P, 6)[:, None], 15); return d+g*(.013*np.sqrt(a*a+.02)-.006)-.003*ruido(P*[1, .35, 1], 36)-g*.005*ruido(P, 9)     # dobras que escorrem
    fc, lc = grade(corc, (-.37, .93, -.38), (.39, 1.87, .17), .005, .035)
    Vc, Fc = malha_campo(fc, lc, .005); ce = Vc[Fc].mean(1); k = (C(Vc)[Fc].min(1) > -.02) | (np.abs(ce[:, 0]) > .15) | (ce[:, 1] > 1.50); Vc, Fc = limpa(Vc, Fc[k], 1500); diz('corcova', len(Fc))
    np.savez(TMP+'/corcova.npz', V=Vc, F=Fc)
    Vp, Fp = malha_campo(grade(corpo_provisorio, (-1.15, -.03, -.3), (1.15, 1.92, .3), .008)[0], (-1.15, -.03, -.3), .008)
    np.savez(TMP+'/manequim.npz', V=Vp, F=Fp)
    np.savez(TMP+'/campos.npz', f=f, g=g, lo=lo, h=h, fb=ndi.gaussian_filter(f, .014/h), fc=fc, lc=lc)
    print({n: len(np.load(TMP+'/%s.npz' % n)['F']) for n in ('carne', 'pelicula', 'corcova')})

# quantos triângulos para cada peça: modelo principal e versão leve
ALVO = dict(carne=20600, pelicula=5300, corcova=4700); ALVO_LOD = dict(carne=6900, pelicula=1400, corcova=900, caps=1000, fios=1000, pano=520)
CARNE, GEL, VIDRO, LATAO, PANO = range(5)

def fios_prontos(seg=6):
    """gera os fios a partir da malha leve: o ponto de saída é sempre a beirada de baixo da massa"""
    c, p, k = [np.load(TMP+'/%s.npz' % n)['V'] for n in ('carne', 'pelicula', 'corcova')]; br = np.concatenate([c, p]); L = []
    def baixo(V, x, z, d=.014):
        m = (np.abs(V[:, 0]-x) < d) & (np.abs(V[:, 2]-z) < d); return V[m][V[m][:, 1].argmin()] if m.any() else None
    for i, (x, l, f, _) in enumerate(fios()):
        a = baixo(br[br[:, 1] > 1.25], x, .055*f-.01)
        if a is not None: L.append((a+[0, .006, 0]+(eixo(a[:1])[0][0]-a)*[0, .05, .05], l+.006, 'mut_fio_%d' % (len(L)+1), .0040+.012*l))
    n = len(L); rg = np.random.default_rng(3)
    for x, z, l in [(-.26, -.09, .10), (-.215, -.17, .07), (-.16, -.13, .05), (.24, -.16, .09), (.20, -.20, .06), (.12, -.20, .08), (-.08, -.19, .11), (.03, -.20, .06), (-.245, -.06, .05), (-.19, -.21, .12), (-.12, -.25, .07), (-.02, -.27, .13), (.05, -.27, .08), (.15, -.25, .14), (.19, -.16, .05), (.27, -.13, .11)]:
        a = baixo(k[k[:, 1] > 1.20], x, z, .02)
        if a is not None: L.append((a+[0, .003, 0], l, 'mut_corcova', .0045+.01*l))
    V, F, D, A, o = [], [], [], [], 0
    for a, l, osso, r in L:
        v, f = malha_fio(a, l, r, seg); V.append(v); F.append(f+o); o += len(v); D += [osso]*len(v); A += [a]*len(v)
    return np.concatenate(V), np.concatenate(F), np.array(D), np.array(A), [(d, a) for a, _, d, _ in L[:n]]

CREME, GRAFITE, VINHO = range(3)
def retalhos(C):
    """pano rasgado: tiras em ponta que levantam da camisa e da calça, sobras presas na carne e o suspensório esquerdo arrebentado"""
    K = np.load(TMP+'/campos.npz'); F0 = Campo(K['lo'], float(K['h']), K['f'])
    class Dois(Campo):
        def __init__(s): pass
        def __call__(s, P, o=1): return np.minimum(C(P), F0(P))
    D = Dois(); rg = np.random.default_rng(31); V, F, T, n0 = [], [], [], 0
    def tira(p, d, comp, larg, cor, alto, modo='ponta', nu=8, curva=0.):
        nonlocal n0
        p = np.array(p, float); d = nrm(np.array(d, float)); u = np.linspace(0, 1, nu); M, N, S = [], [], []
        for k in range(nu):
            al = {'ponta': -.004+.009*min(u[k]*4, 1)+alto*u[k]**1.6, 'sobra': -.003+.009*np.sin(np.pi*u[k])**.5+alto*max(0, u[k]-.6)*2, 'fita': .004+alto*u[k]**2}[modo]
            b = encosta(D, p[None], .004, 8)[0]; g = D.grad(b[None])[0]; d = nrm(d-g*(d@g)+np.array([0, -curva/nu, 0])); M.append(b+g*(al-.004)); N.append(g); S.append(nrm(np.cross(g, d))); p = b+d*comp/(nu-1)
        M, N, S = map(np.array, (M, N, S)); r1, r2 = ndi.gaussian_filter1d(rg.uniform(.45, 1.5, (2, nu)), .6, axis=1)
        w = {'ponta': (1-u**1.4)*.5+.02, 'sobra': np.sin(np.pi*np.clip(u, .03, .97))**.6*.5, 'fita': np.full(nu, .5)}[modo]*larg
        if modo == 'fita': r1[:], r2[:] = 1, 1; r1[-1] = .4
        q = np.stack([M-S*(w*r1)[:, None], M-N*.0015, M+S*(w*r2)[:, None]], 1)
        if modo != 'fita': q[:, 0] += N*(rg.uniform(-.002, .006)*u)[:, None]; q[:, 2] += N*(rg.uniform(-.002, .006)*u)[:, None]
        f = []
        for k in range(nu-1):
            for m in range(2): a = n0+k*3+m; f += [(a, a+1, a+4), (a, a+4, a+3)]
        V.append(q.reshape(-1, 3)); F.extend(f); T.extend([cor]*len(f)); n0 += nu*3
    for y, x, c, l, dy, al in [(1.505, .045, .10, .070, -.25, .030), (1.455, .020, .15, .085, -.75, .026), (1.40, .038, .09, .060, .10, .040), (1.345, .012, .165, .095, -1.1, .022), (1.27, .030, .11, .070, -.35, .036), (1.215, .010, .14, .085, -1.3, .020), (1.165, .035, .08, .060, -.2, .030)]:
        tira((x, y, .16), (1, dy, 0), c, l, CREME, al, curva=.9)
    for y, x, c, l, dy, al in [(1.30, .0, .14, .085, -.8, .022), (1.23, .02, .10, .065, -.2, .030), (1.17, .0, .13, .080, -1.1, .018)]: tira((x, y, -.14), (1, dy, 0), c, l, CREME, al, curva=.9)
    for y, x, c, l, dy, al in [(1.07, .020, .14, .085, -1.2, .020), (1.00, .045, .10, .065, -.4, .028), (.94, .020, .15, .085, -1.5, .018), (.87, .035, .12, .070, -1.0, .024)]:
        tira((x, y, .16), (1, dy, 0), c, l, GRAFITE, al, curva=.9); tira((x-.005, y+.02, -.13), (1, dy*.9, 0), c*.9, l, GRAFITE, al*.8, curva=.9)
    for y, g in [(.80, 20), (.74, 75), (.70, 150), (.62, 40), (.56, 110), (.50, -10), (.44, 65), (.40, 170), (.32, 25), (.27, 100), (.22, -30)]:
        g = np.radians(g); tira((.11+.13*np.sin(g), y, .13*np.cos(g)), (rg.uniform(-.5, .5), -1, rg.uniform(-.5, .5)), rg.uniform(.11, .19), rg.uniform(.045, .075), GRAFITE, rg.uniform(.004, .018), 'sobra')
    for x, f in [(.20, .1), (.25, 1.9), (.30, -1.0), (.35, .7), (.42, 2.9), (.47, -.4), (.16, -1.2)]:
        e, R = eixo(np.array([x])); q = e[0]+np.array([0, np.sin(f), np.cos(f)])*(R[0]+.03); tira(q, (rg.uniform(.3, 1), -np.cos(f), np.sin(f)), rg.uniform(.09, .16), rg.uniform(.04, .065), CREME, rg.uniform(.006, .022), 'sobra')
    tira((.070, 1.545, .05), (.10, -1, .3), .30, .030, VINHO, .050, 'fita', 11); tira((.078, 1.135, .16), (.35, 1, 0), .10, .030, VINHO, .034, 'fita', 7); tira((.03, 1.33, -.16), (1, .2, 0), .13, .030, VINHO, .040, 'fita', 7)
    return np.concatenate(V), np.array(F), np.array(T)

def regiao(ce):
    x, y, z = ce.T; r = np.full(len(ce), TRONCO)
    r[(y > 1.345-.35*np.clip(x-.10, 0, .1)) | (x > .2)] = OMBRO; r[(x > .245) & (y > 1.2)] = BRACO; r[(y < .93)] = PERNA; return r

def etapa_malha():
    """malha leve única, UV e divisão em peças"""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obs = []
    for n in ('carne', 'pelicula', 'corcova'):
        z = np.load(TMP+'/%s.npz' % n); V, F = reduz(z['V'], z['F'], ALVO[n]); o = obj_b(n, V, F); obs.append((o, n)); diz(n, len(F))
    V, F, M = malha_capsulas(); o = obj_b('caps', V, F); o.data.polygons.foreach_set('material_index', M.astype(np.int32)); obs.append((o, 'caps')); diz('cápsulas', len(F))
    V, F, D, A, _ = fios_prontos(); o = obj_b('fios', V, F); obs.append((o, 'fios')); diz('fios', len(F))
    Vp, Fp, Tp = retalhos(corpo_campo()); o = obj_b('pano', Vp, Fp); obs.append((o, 'pano')); diz('retalhos', len(Fp))
    for o, n in obs:
        so(o); o.data.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=np.radians(72 if n not in ('fios', 'pano') else 89), island_margin=.0, correct_aspect=False); bpy.ops.object.mode_set(mode='OBJECT')
        # mesma densidade por metro, menos para o que é liso
        uv = np.empty(len(o.data.loops)*2); o.data.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        V, _ = tira_b(o); lv = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', lv); P = V[lv].reshape(-1, 3, 3); U = uv.reshape(-1, 3, 2)
        a3 = np.linalg.norm(np.cross(P[:, 1]-P[:, 0], P[:, 2]-P[:, 0]), axis=1).sum(); d1, d2 = U[:, 1]-U[:, 0], U[:, 2]-U[:, 0]; a2 = np.abs(d1[:, 0]*d2[:, 1]-d1[:, 1]*d2[:, 0]).sum()
        uv *= np.sqrt(a3/a2)*dict(carne=1, pelicula=.55, corcova=.5, caps=.6, fios=.3, pano=.8)[n]; o.data.uv_layers[0].data.foreach_set('uv', uv.ravel())
    so(obs[0][0])
    for o, _ in obs: o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0016, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    def guarda(arq, lod):
        sai = {}
        for o, n in obs:
            q = o
            if lod and n in ALVO_LOD:
                q = o.copy(); q.data = o.data.copy(); bpy.context.scene.collection.objects.link(q); so(q); d = q.modifiers.new('d', 'DECIMATE'); d.ratio = ALVO_LOD[n]/len(o.data.polygons); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
            m = q.data; V, F = tira_b(q); lt = np.empty(len(m.loop_triangles)*3, int); m.loop_triangles.foreach_get('loops', lt)
            uv = np.empty(len(m.loops)*2); m.uv_layers[0].data.foreach_get('uv', uv); sai[n+'_V'], sai[n+'_F'], sai[n+'_U'] = V, F, uv.reshape(-1, 2)[lt].reshape(-1, 3, 2)
        i = cKDTree(tira_b(obs[4][0])[0]).query(sai['fios_V'])[1]; sai['fios_D'] = D[i]; sai['fios_A'] = A[i]
        Vc, Fc = tira_b(obs[3][0]); sai['caps_M'] = M[cKDTree(Vc[Fc].mean(1)).query(sai['caps_V'][sai['caps_F']].mean(1))[1]]; sai['pano_T'] = Tp[cKDTree(Vp[Fp].mean(1)).query(sai['pano_V'][sai['pano_F']].mean(1))[1]]; np.savez(arq, **sai)
    guarda(TMP+'/leve.npz', False); guarda(TMP+'/lod.npz', True); diz('malhas e UV prontas')

def rasteriza(U, n):
    """para cada texel: triângulo e coordenadas baricêntricas (v para cima, como no Blender)"""
    T = np.full((n, n), -1, np.int32); B = np.zeros((n, n, 3), np.float32); Q = U*n
    for i, (a, b, c) in enumerate(Q):
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)-1), 0).astype(int); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)+1), n).astype(int)
        D = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(D) < 1e-9 or x1 <= x0 or y1 <= y0: continue
        X = np.arange(x0, x1)+.5-a[0]; Y = (np.arange(y0, y1)+.5-a[1])[:, None]
        v = (X*(c[1]-a[1])-Y*(c[0]-a[0]))/D; w = (Y*(b[0]-a[0])-X*(b[1]-a[1]))/D; u = 1-v-w
        e = -.9/np.sqrt(abs(D)); m = (u >= e) & (v >= e) & (w >= e)
        d = np.minimum(np.minimum(u, v), w); ja = T[y0:y1, x0:x1]; dentro = (d >= 0) | (ja < 0); m &= dentro
        ja[m] = i; B[y0:y1, x0:x1][m] = np.stack([u, v, w], -1)[m]
    return T, B

def srgb(c): return np.array(c, float)/255.

def carne_texel(a):
    """normal, cor, fissura e rugosidade de um lote de texels, direto do campo"""
    global FIOS
    FIOS = 1; Pq, Nq, L, Fb = a
    p = Pq.copy(); ng = Nq
    for _ in range(4): p -= np.clip(avalia(p, L, 1, pele=True), -.006, .006)[:, None]*ng*.9
    p = np.where(np.linalg.norm(p-Pq, axis=1)[:, None] < .016, p, Pq)
    _, fen, qual, gf = avalia(p, L, 2, info=True, pele=True); f0 = avalia(p, L, 2, pele=True); e = .0006
    g = np.stack([avalia(p+e*d, L, 2, pele=True)-f0 for d in np.eye(3)], -1); fdist = fen/np.maximum(gf, .3)+.004*suave(.75, .35, gf); nd = nrm(nrm(g)+ng*.12); ruim = (nd*ng).sum(1) < .12; nd[ruim] = nrm(nd[ruim]+ng[ruim]*1.0); pass
    ao = suave(-.0115, .0015, Fb(p))*.75+.25; fund = suave(.0, .0045, fen); fino = ruido(p*[1, .4, 1], 60)
    raiz = np.array([c.tipo == 2 for c in L]+[False]*(1001-len(L)))[qual]
    cor = srgb([62, 38, 29])*(1+.14*ruido(p, 9)[:, None])+srgb([15, 6, 3])*np.clip(ruido(p*[1, .5, 1], 20), -1, 1)[:, None]*.5
    cris = np.clip((nd*ng).sum(1), 0, 1); cor = cor*(.82+.30*fund*ao)[:, None]
    cor = cor*(.20+.80*fund)[:, None]*(.35+.65*ao)[:, None]
    veu = suave(.55, 1.5, ruido(p*[1, .35, 1], 11)+.55*ruido(p*[1, .3, 1], 38)+.5*ng[:, 1]); cor = cor*(1-.45*veu[:, None])+srgb([84, 82, 22])*(.45*veu*(.4+.6*ao))[:, None]
    unha = np.array([c.tipo == 3 for c in L]+[False]*(1001-len(L)))[qual]
    cor = np.where(unha[:, None], srgb([38, 27, 17])*(1+.35*ruido(p*[1, .3, 1], 60)[:, None]*.5)*(.35+.65*fund)[:, None], cor)
    # fissuras: só no fundo da fenda e em trechos
    tr = suave(.35, 1.1, ruido(p, 6.5)+.35*ruido(p, 19)+.05)*(~raiz)*(~unha)*suave(1.52, 1.47, p[:, 1]-.2*suave(.1, .2, p[:, 0]))
    larg = .0007+.0014*suave(.2, 1.8, ruido(p, 15)+.6)*tr; em = np.exp(-(fdist/larg)**2)*tr*suave(.0, -.005, Fb(p)); halo = np.exp(-(fdist/(larg*3.))**2)*tr*suave(.0, -.005, Fb(p))
    cor = cor*(1-.55*halo[:, None])+srgb([92, 108, 10])*(.55*halo)[:, None]; cor = cor*(1-em[:, None])+srgb([190, 215, 40])*em[:, None]
    ru = np.clip(.20+.035*fino+.25*(1-fund)-.09*veu, .10, .7); ru = np.where(unha, .16, ru)
    return nd, cor, em, ru

def etapa_assa():
    from PIL import Image
    z = np.load(TMP+'/leve.npz'); K = np.load(TMP+'/campos.npz'); C, L = cordoes_prontos(); lo, h = K['lo'], float(K['h'])
    Fb, G, Fc = Campo(lo, h, K['fb']), Campo(lo, h, K['g']), Campo(K['lc'], .005, K['fc'])
    N = TEX; im = {k: np.zeros((N, N, 3), np.float32) for k in 'cnre'}; cheio = np.zeros((N, N), bool)
    for n in ('carne', 'pelicula', 'corcova', 'caps', 'fios', 'pano'):
        V, F, U = z[n+'_V'], z[n+'_F'], z[n+'_U']; T, B = rasteriza(U, N); ys, xs = np.nonzero(T >= 0); t = T[ys, xs]; b = np.clip(B[ys, xs], 0, 1); b /= b.sum(1, keepdims=True)
        VN = normais(V, F); P = (V[F[t]]*b[..., None]).sum(1); Ng = nrm((VN[F[t]]*b[..., None]).sum(1))
        e1, e2 = V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]; u1, u2 = U[:, 1]-U[:, 0], U[:, 2]-U[:, 0]; det = u1[:, 0]*u2[:, 1]-u1[:, 1]*u2[:, 0]; sg = np.where(det < 0, -1., 1.)
        Tg = (e1*u2[:, 1:]-e2*u1[:, 1:])*sg[:, None]; Tx = Tg[t]-Ng*(Tg[t]*Ng).sum(1, keepdims=True); Tx = nrm(Tx); By = np.cross(Ng, Tx)*sg[t][:, None]
        R = np.zeros((len(P), 3)); E = np.zeros(len(P)); Ru = np.zeros(len(P)); Nd = Ng.copy()
        if n == 'carne':
            from multiprocessing import get_context
            lotes = np.array_split(np.arange(len(P)), max(1, len(P)//120000))
            with get_context('fork').Pool(4) as pool: res = pool.map(carne_texel, [(P[q], Ng[q], L, Fb) for q in lotes], 1)
            for q, (a1, a2, a3, a4) in zip(lotes, res): Nd[q], R[q], E[q], Ru[q] = a1, a2, a3, a4
        elif n in ('pelicula', 'corcova'):
            A = G if n == 'pelicula' else Fc; p = P; nd = A.grad(p, .0045); nd = nrm(np.where(((nd*Ng).sum(1) > .3)[:, None], nd, Ng)+Ng*.25)
            f = lambda q: ruido(q*[1, .35, 1], 30)*.0011+ruido(q, 75)*.00022; e = .0012; f0 = f(p); g = np.stack([(f(p+e*d)-f0)/e for d in np.eye(3)], -1); g -= nd*(g*nd).sum(1, keepdims=True); Nd = nrm(nd-g)
            den = ruido(p*[1, .6, 1], 14); cor = srgb([108, 109, 22])*(1+.12*den[:, None])+srgb([30, 22, -6])*np.clip(ruido(p, 33), -1, 1)[:, None]*.6
            bolha = suave(2.05, 2.5, ruido(p, 105)); cor = cor*(1-.6*bolha[:, None])+srgb([222, 205, 84])*(.6*bolha)[:, None]; R = cor; Ru = np.clip(.10+.03*den+.1*bolha, .06, .3)
        elif n == 'caps':
            lat = z['caps_M'][t] == 3; a = ruido(P, 40); R = np.where(lat[:, None], srgb([196, 142, 58])*(1+.10*a+.12*np.clip(ruido(P*[1, .1, 1], 160), -1, 1)*.6)[:, None], srgb([150, 176, 26])*np.ones((len(P), 1))); Ru = np.where(lat, .27+.07*a, .06)
            suj = suave(.5, 1.5, ruido(P, 55))*lat; R = R*(1-.5*suj[:, None])+srgb([44, 30, 12])*(.5*suj)[:, None]; Ru = Ru+.25*suj
        elif n == 'pano':
            i = z['pano_T'][t]; cor = np.stack([srgb([164, 143, 110]), srgb([38, 37, 39]), srgb([84, 26, 36])])[i]; tr = np.sin(P[:, 1]*5200+P[:, 0]*900)*np.sin(P[:, 0]*5200-P[:, 1]*900+P[:, 2]*3000)
            molha = suave(-.3, 1.2, ruido(P, 16)); suja = suave(.3, 1.3, ruido(P, 24)+.4*ruido(P, 60)); R = cor*(1+.05*tr-.28*molha+.05*ruido(P, 90))[:, None]; R = R*(1-.5*suja[:, None])+srgb([66, 54, 20])*(.5*suja)[:, None]; Ru = .62-.34*molha
            Nd = nrm(Ng+Tx*(.10*ruido(P, 70)+.05*tr)[:, None]+By*(.10*ruido(P+3, 70)-.05*tr)[:, None])
        else: R[:] = srgb([128, 130, 24]); Ru[:] = .07
        NT = np.stack([(Nd*Tx).sum(1), (Nd*By).sum(1), (Nd*Ng).sum(1)], -1); NT[:, 2] = np.maximum(NT[:, 2], .08); NT = nrm(NT)
        im['c'][ys, xs] = R; im['n'][ys, xs] = NT*.5+.5; im['r'][ys, xs] = Ru[:, None]; im['e'][ys, xs] = E[:, None]; cheio[ys, xs] = True; diz('assado', n, len(P))
    i = ndi.distance_transform_edt(~cheio, return_distances=False, return_indices=True)
    im['e'] = ndi.gaussian_filter(np.where(cheio[..., None], im['e'], 0), (TEX/2600, TEX/2600, 0))
    for k in im:
        a = im[k][i[0], i[1]][::-1]; I = Image.fromarray((np.clip(a, 0, 1)*255+.5).astype(np.uint8))
        if k in 're': I = I.convert('L')
        I.save(SAIDA+'/victor_mutante_%s.jpg' % k, quality=dict(c=90, n=92, r=86, e=88)[k], subsampling=0, optimize=True)
    diz('texturas; uso do atlas %.0f%%' % (cheio.mean()*100))

# ---------------------------------------------------------------- ossos, pesos e morphs
MUT = [.20, .32, .44, .56, .69, .82]
def ossos_todos(pontos_fio):
    O = esqueleto(); I = {o['nome']: o for o in O}; pai = ['braco_e']*2+['antebraco_e']*3+['mao_e']
    def poe(nome, dono, pT, gira=True):                    # gira: acompanha o osso; senão fica na vertical (fios)
        d = I[dono]; pT = np.array(pT, float); o = dict(nome=nome, pai=dono, pT=pT, RT=d['RT'] if gira else np.eye(3)); O.append(o); I[nome] = o
    for i, x in enumerate(MUT): poe('mut_%d' % (i+1), pai[i], eixo(np.array([x]))[0][0])
    poe('mut_corcova', 'peito', (0, 1.48, -.10))
    for n, a in pontos_fio: poe(n, 'mut_%d' % (1+np.searchsorted([.26, .38, .50, .625, .755], a[0])), a, False)
    return O

def nas_costas(P):
    """1 no que está agarrado à corcova, 0 no braço e no corpo"""
    x, y, z = P.T; return suave(-.165, -.215, z)*suave(1.27, 1.36, y)*suave(.34, .28, x)

def pesos(P, peca, nomes, dono=None):
    """pesos por posição: cadeia do braço em x, cadeia do tronco e da perna em y"""
    W = np.zeros((len(P), len(nomes))); I = {n: i for i, n in enumerate(nomes)}; x, y, z = P.T
    def cadeia(u, cen, ns, m, sgn=1):
        cen = np.array(cen, float)*sgn; u = u*sgn; k = np.clip(np.searchsorted(cen, u)-1, 0, len(cen)-2); t = suave(0, 1, np.clip((u-cen[k])/(cen[k+1]-cen[k]), 0, 1))
        for i, n in enumerate(ns): W[:, I[n]] += m*(np.where(k == i, 1-t, 0)+np.where(k+1 == i, t, 0))
    if peca == 'corcova':
        b = suave(1.20, 1.38, y); W[:, I['mut_corcova']] = b*.9; W[:, I['peito']] = b*.1; cadeia(y, [1.0, 1.12, 1.26], ['coluna1', 'coluna2', 'peito'], 1-b); return W
    if peca == 'capsulas': W[:, I['mut_corcova']] = 1; return W
    cz = nas_costas(P); br = (1-cz)*suave(.135, .265, x+.25*np.clip(y-1.45, -.2, .05))*np.maximum(suave(1.22, 1.36, y), suave(.32, .48, x))
    cadeia(x, [.14, .26, .38, .50, .625, .755, .90], ['clavicula_e', 'mut_1', 'mut_2', 'mut_3', 'mut_4', 'mut_5', 'mut_6'], br)
    pes = suave(1.50, 1.60, y)*suave(.11, .06, x)*(1-br); W[:, I['pescoco']] += pes; cl = suave(.06, .14, x)*suave(1.30, 1.42, y)*(1-br-pes)*.6; W[:, I['clavicula_e']] += cl
    W[:, I['mut_corcova']] += cz*(1-br-pes-cl); tr = (1-br-pes-cl)*(1-cz); pn = suave(.97, .84, y)*tr; cadeia(y, [1.0, 1.12, 1.26, 1.40], ['quadril', 'coluna1', 'coluna2', 'peito'], tr-pn)
    cadeia(y, [.12, .05], ['canela_e', 'pe_e'], pn*suave(.56, .42, y), -1); W[:, I['coxa_e']] += pn*(1-suave(.56, .42, y))
    if dono is not None:
        for n in set(dono):
            if n: m = dono == n; W[m] = 0; W[m, I[n]] = 1
    return W

def encolhe(C, P, peca):
    """forma quase sumida: colada no corpo, um pouco para dentro da roupa"""
    if peca == 'corcova' or peca == 'caps':                # corcova recolhe para dentro das costas
        q = P.copy(); q[:, 1] = np.where(P[:, 1] > 1.28, 1.28+(P[:, 1]-1.28)*.30, P[:, 1]); q[:, 0] = P[:, 0]*.50; f = (P[:, 2] > -.13)*.6
        zs = np.linspace(-.30, .02, 65); D = C(np.concatenate([np.c_[q[:, 0], q[:, 1], np.full(len(q), zz)] for zz in zs])).reshape(65, -1)
        q[:, 2] = zs[np.argmax(D < -.010, 0)]+.02*(f > 0)*np.clip(P[:, 2]+.13, 0, .1)*3; return q
    y = P[:, 1]; A0 = P.copy(); A0[:, 1] = np.where(y > 1.52, 1.52+(y-1.52)*.08, y); S = encosta(C, A0, -.018, 22); cz = nas_costas(P)[:, None]
    ep = np.c_[np.interp(y, [.09, .5, .92], [.135, .105, .10]), y, np.interp(y, [.09, .5, .92], [-.006, 0, .01])]; v = P-ep; v[:, 1] = 0      # perna: em volta do osso, nunca na outra
    pe = ep+nrm(v)*np.interp(y, [.09, .5, .9], [.034, .046, .058])[:, None]; m = suave(1.02, .90, y)[:, None]; S = S*(1-m)+pe*m
    x = P[:, 0]; b = suave(.17, .27, x)*(P[:, 1] > 1.2)
    e, R = eixo(x); v = P-e; dist = np.linalg.norm(v[:, 1:], axis=1); alvo = np.interp(x, [.15, .45, .80, .84, .95, 1.10], [.040, .030, .018, .014, .012, .004])
    xs = np.where(x > .80, .700+(x-.80)*.05, .17+(x-.17)*.53/.63); q = np.c_[xs, np.interp(x, [.15, .8, 1.1], [1.50, 1.50, 1.498])+v[:, 1]*alvo/np.maximum(dist, .03), -.018+v[:, 2]*alvo*1.1/np.maximum(dist, .03)]
    S = S*(1-b[:, None])+q*b[:, None]; return S*(1-cz)+encolhe(C, P, 'corcova')*cz if cz.any() else S

def pulso(P, N, peca):
    """onda de inchaço que anda do tronco para a mão"""
    a = dict(carne=.007, pelicula=.010, corcova=.016, caps=.0, fios=.0, pano=.008)[peca]; f = .55+.45*np.sin(P[:, 0]*15-P[:, 1]*9)+.18*ruido(P, 9)
    return N*(a*np.clip(f, 0, 1.3))[:, None]

def espessura(Fc, C, P, peca):
    """1 onde a gosma é grossa, 0 onde ela encosta na carne ou no pano: vira transparência no jogo"""
    if peca == 'fios': return np.ones(len(P))
    d = np.minimum(Fc(P), C(P)); a = suave(-.001, .010 if peca == 'pelicula' else .022, d); return a if peca == 'pelicula' else .7+.3*a

def solda(V, F, U, N, extras):
    """um vértice por par posição/UV"""
    k = np.c_[F.ravel(), np.round(U.reshape(-1, 2)*65536)].astype(np.int64); _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
    vi = F.ravel()[i]; return vi, U.reshape(-1, 2)[i], inv.reshape(-1, 3)

def escreve_glb(arq, pecas, O):
    bi = bytearray(); acc, bv = [], []; J = dict(asset=dict(version='2.0', generator='tools/victor_mutante.py'), scene=0)
    def ac(a, tipo, comp, alvo=None, mm=False, norm=False):
        a = np.ascontiguousarray(a); b = a.tobytes(); bi.extend(b'\0'*(-len(bi) % 4)); v = dict(buffer=0, byteOffset=len(bi), byteLength=len(b))
        if alvo: v['target'] = alvo
        bv.append(v); bi.extend(b); d = dict(bufferView=len(bv)-1, componentType=comp, count=len(a), type=tipo)
        if mm: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        if norm: d['normalized'] = True
        acc.append(d); return len(acc)-1
    nomes = [o['nome'] for o in O]; nos = []
    for o in O:
        q = O[nomes.index(o['pai'])] if o['pai'] else dict(RT=np.eye(3), pT=np.zeros(3)); nos.append(dict(name=o['nome'], translation=np.round(q['RT'].T@(o['pT']-q['pT']), 6).tolist(), rotation=quat(q['RT'].T@o['RT'])))
        if 'raiz' in o: nos[-1]['extras'] = dict(encolhido=np.round(o['raiz'], 5).tolist())
        fi = [i for i, q in enumerate(O) if q['pai'] == o['nome']]
        if fi: nos[-1]['children'] = fi
    IB = np.tile(np.eye(4), (len(O), 1, 1))                 # por coluna, da pose em T para o osso
    for k, o in enumerate(O): IB[k, :3, :3] = o['RT']; IB[k, 3, :3] = -o['RT'].T@o['pT']
    J['skins'] = [dict(name='victor', joints=list(range(len(O))), skeleton=0, inverseBindMatrices=ac(IB.astype('f4').reshape(-1, 16), 'MAT4', 5126))]
    J['materials'] = [dict(name='mut_carne', pbrMetallicRoughness=dict(baseColorFactor=[.07, .025, .016, 1], metallicFactor=0, roughnessFactor=.25)),
                      dict(name='mut_gosma', alphaMode='BLEND', pbrMetallicRoughness=dict(baseColorFactor=[.18, .19, .02, .6], metallicFactor=0, roughnessFactor=.1)),
                      dict(name='mut_vidro', alphaMode='BLEND', pbrMetallicRoughness=dict(baseColorFactor=[.38, .5, .03, .55], metallicFactor=0, roughnessFactor=.05)),
                      dict(name='mut_latao', pbrMetallicRoughness=dict(baseColorFactor=[.55, .27, .05, 1], metallicFactor=1, roughnessFactor=.3)),
                      dict(name='mut_pano', doubleSided=True, pbrMetallicRoughness=dict(baseColorFactor=[.4, .32, .2, 1], metallicFactor=0, roughnessFactor=.5))]
    J['meshes'] = []; tot = 0
    for nome in NOMES_SAIDA:
        ps = []
        for q in pecas[nome]:
            n = len(q['P']); o = np.argsort(-q['W'], 1)[:, :4]; w = np.take_along_axis(q['W'], o, 1); w /= w.sum(1, keepdims=True); w8 = np.round(w*255).astype(int); w8[:, 0] += 255-w8.sum(1); o[w8 == 0] = 0
            at = dict(POSITION=ac(q['S'].astype('f4'), 'VEC3', 5126, 34962, True), NORMAL=ac(q['N'].astype('f4'), 'VEC3', 5126, 34962), TEXCOORD_0=ac(np.c_[q['U'][:, 0], 1-q['U'][:, 1]].astype('f4'), 'VEC2', 5126, 34962),
                      JOINTS_0=ac(o.astype('u1'), 'VEC4', 5121, 34962), WEIGHTS_0=ac(w8.astype('u1'), 'VEC4', 5121, 34962, norm=True))
            al = [dict(POSITION=ac((q['P']-q['S']).astype('f4'), 'VEC3', 5126, None, True)), dict(POSITION=ac(q['D'].astype('f4'), 'VEC3', 5126, None, True))]
            if q.get('E') is not None: at['COLOR_0'] = ac((np.c_[np.ones((n, 3)), q['E']]*255).round().astype('u1'), 'VEC4', 5121, 34962, norm=True)
            ps.append(dict(attributes=at, indices=ac(q['F'].astype('u2').reshape(-1, 1), 'SCALAR', 5123, 34963), material=q['M'], targets=al)); tot += len(q['F'])
        J['meshes'].append(dict(name=nome, primitives=ps, weights=[1, 0], extras=dict(targetNames=['cresce', 'pulsa'])))
        nos.append(dict(name=nome, mesh=len(J['meshes'])-1, skin=0))
    J['nodes'] = nos+[dict(name='victor_mutante', children=[0]+list(range(len(O), len(nos))))]; J['scenes'] = [dict(nodes=[len(nos)])]
    bi.extend(b'\0'*(-len(bi) % 4)); J['accessors'], J['bufferViews'], J['buffers'] = acc, bv, [dict(byteLength=len(bi))]
    j = json.dumps(J, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4)
    open(arq, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28+len(j)+len(bi))+struct.pack('<II', len(j), 0x4E4F534A)+j+struct.pack('<II', len(bi), 0x4E4942)+bytes(bi)); diz(os.path.basename(arq), tot, 'triângulos', os.path.getsize(arq)//1024, 'KB')
NOMES_SAIDA = ['braco', 'ombro', 'tronco', 'perna', 'corcova', 'capsulas', 'gosma']

def etapa_glb():
    C = corpo_campo(); K = np.load(TMP+'/campos.npz'); CF = Campo(K['lo'], float(K['h']), K['f'])
    for arq, sai in (('leve', 'victor_mutante'), ('lod', 'victor_mutante_lod')):
        z = np.load(TMP+'/%s.npz' % arq); D, A = z['fios_D'], z['fios_A']; pf = []
        for d, a in zip(D, A):
            if d.startswith('mut_fio') and d not in [q[0] for q in pf]: pf.append((d, a))
        O = ossos_todos(pf); nomes = [o['nome'] for o in O]; pc = {n: [] for n in NOMES_SAIDA}
        for n in ('carne', 'pelicula', 'corcova', 'caps', 'fios', 'pano'):
            V, F, U = z[n+'_V'], z[n+'_F'], z[n+'_U']; N = normais(V, F); wn = {'caps': 'capsulas', 'corcova': 'corcova'}.get(n, n)
            if n == 'caps':
                cc = capsulas(); k = np.argmin([np.linalg.norm(V-c[0], axis=1) for c in cc], 0); ce = np.array([c[0] for c in cc])[k]; ce2 = ce*[.5, .0, 1]+[0, 1.34, 0]; ce2 = encolhe(C, ce2, 'caps')+[0, 0, .03]; S = ce2+(V-ce)*.12
            elif n == 'fios': B = np.where((D == 'mut_corcova')[:, None], encolhe(C, A, 'corcova'), encolhe(C, A, n)); S = A+(V-A)*1e-4; RZ = {d: b-a for d, a, b in zip(D, A, B)}
            else: S = encolhe(C, V, n)
            W = pesos(V, wn, nomes, D if n == 'fios' else None); Dp = pulso(V, N, n)
            if n == 'fios': Dp = np.c_[0*V[:, 0], (V[:, 1]-A[:, 1])*.18, 0*V[:, 0]]
            Es = espessura(CF, C, V, n) if n in ('pelicula', 'corcova', 'fios') else None
            def junta(nome, m, mat):
                if not m.any(): return
                vi, u, f = solda(V, F[m], U[m], N, None); pc[nome].append(dict(P=V[vi], S=S[vi], N=N[vi], U=u, F=f, W=W[vi], D=Dp[vi], M=mat, E=Es[vi] if mat == GEL else None))
            if n in ('carne', 'pano'):
                r = regiao(V[F].mean(1))
                for k, nm in enumerate(('ombro', 'braco', 'tronco', 'perna')): junta(nm, r == k, CARNE if n == 'carne' else PANO)
            elif n == 'caps':
                for mt in (VIDRO, LATAO): junta('capsulas', z['caps_M'] == mt, mt)
            else: junta('corcova' if n == 'corcova' else 'gosma', np.ones(len(F), bool), GEL)
        for o in O:
            if o['nome'].startswith('mut_fio'): o['raiz'] = [q for q in O if q['nome'] == o['pai']][0]['RT'].T@RZ[o['nome']]
        escreve_glb(SAIDA+'/'+sai+'.glb', pc, O)

if __name__ == '__main__':
    E = dict(forma=etapa_forma, malha=etapa_malha, assa=etapa_assa, glb=etapa_glb); q = sys.argv[1:] or ['tudo']
    for n in (list(E) if q == ['tudo'] else q): E[n]()
