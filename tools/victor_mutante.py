# -*- coding: utf-8 -*-
"""Mutação do Victor Blackwood: refaz tudo do zero, sem nenhum material de fora.

  python3 -m venv /tmp/v && /tmp/v/bin/pip install bpy numpy scipy scikit-image pillow
  /tmp/v/bin/python tools/victor_mutante.py tudo      (malha, texturas, GLBs)
  /tmp/v/bin/python tools/victor_mutante.py malha|assa|glb|render

Como funciona: cada cordão é uma curva com raio e fibras próprias; a união é um campo
de distância (SDF). Da malha fina do campo sai a malha leve, e as texturas são lidas
direto do campo, texel por texel (não precisa de alto poli nem de Cycles para assar).
Coordenadas do jogo: metros, y para cima, pés em 0, olhando para +z; o lado esquerdo
dele é +x. Trabalho guardado em VICTOR_TMP (fora do repositório).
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
T0 = time.time()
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
        braco = tubo(P, [(s*.16, 1.455, -.015), (s*.45, 1.45, -.017), (s*.80, 1.437, -.017)], [(.072, .066), (.056, .052), (.040, .040)])
        d = smin(d, braco, .03)
        mao = tubo(P, [(s*.80, 1.437, -.012), (s*.9, 1.435, -.005), (s*1.02, 1.43, 0)], [(.022, .03), (.017, .045), (.008, .035)])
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

def corpo_campo():
    lo, hi, h = np.array([-.35, -.03, -.28]), np.array([1.15, 1.92, .30]), .01
    ax = [np.arange(l, u, h) for l, u in zip(lo, hi)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    if os.path.exists(CORPO):
        import mathutils                                   # vem com o bpy
        from mathutils.bvhtree import BVHTree
        j, ac = le_glb_malhas(CORPO); Vs, Fs, o = [], [], 0
        for m in j['meshes']:
            for p in m['primitives']:
                v = ac(p['attributes']['POSITION']); f = ac(p['indices']).reshape(-1, 3).astype(int)
                Vs.append(v); Fs.append(f+o); o += len(v)
        V, F = np.concatenate(Vs).astype(float), np.concatenate(Fs)
        # casca em voxels + preenchimento de fora para dentro dá o sinal, mesmo com malha aberta
        a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
        W = _r.dirichlet((1, 1, 1), (40, len(F)))
        S = np.concatenate([w[:, :1]*a+w[:, 1:2]*b+w[:, 2:]*c for w in W]+[V])
        d = cKDTree(S).query(G, workers=-1)[0].reshape([len(x) for x in ax])
        casca = d < h*1.1
        fora = np.zeros_like(casca); lab, _ = ndi.label(~casca); fora = lab == lab[-1, -1, -1]
        d = np.where(fora, d, -d)
        diz('corpo real:', len(F), 'triângulos')
    else:
        d = corpo_provisorio(G).reshape([len(x) for x in ax]); diz('corpo provisório (prancha 30)')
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
    def __init__(s, pts, tipo=0, passo=.004):
        pts = np.asarray(pts, float)                       # (n,4): xyz e raio
        L = np.linalg.norm(np.diff(pts[:, :3], axis=0), axis=1).sum()
        c = catmull(pts, max(int(L/passo), 6))
        s.p, s.r, s.tipo = c[:, :3], np.maximum(c[:, 3], .0012), tipo
        s.t = nrm(np.gradient(s.p, axis=0))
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
    forca = np.clip(r/.022, .25, 1.15)
    u = np.c_[q, ss/7.0]+sem
    a = ruido(u, 62); h = -np.abs(a)*.0021*forca+.0013*forca           # sulcos entre feixes
    u2 = np.c_[q, ss/3.0]+sem*2
    h += ruido(u2, 26)*.0016*forca                                     # barrigas
    if det > 1:
        v = np.c_[q, ss/11.0]+sem*3
        b = ruido(v, 190); h += (.5-np.abs(b))*.00072*forca            # fibras
        h += ruido(np.c_[q, ss/5.]+sem, 420)*.00016                    # estrias finas
    return h

def avalia(P, cords, det=1, k=.0032, marg=.03, info=False):
    """campo unido. Com info devolve também a fenda (d2-d1) e o cordão da frente."""
    n = len(P); ac = np.zeros(n); d1 = np.full(n, 9.); d2 = np.full(n, 9.); qual = np.full(n, -1)
    for c in cords:
        m = np.flatnonzero(np.all((P > c.lo-marg) & (P < c.hi+marg), axis=1))
        if not len(m): continue
        d, i = c.kd.query(P[m], distance_upper_bound=c.rm+marg, workers=-1)
        ok = np.isfinite(d); m, i = m[ok], i[ok]
        if not len(m): continue
        v = P[m]-c.p[i]; t = np.clip((v*c.t[i]).sum(1), -c.pas, c.pas)
        w = v-t[:, None]*c.t[i]; dist = np.linalg.norm(w, axis=1); r = np.maximum(c.r[i]+t*c.dr[i], .001)
        if det and c.tipo < 5:
            q = np.c_[(w*c.n[i]).sum(1), (w*c.b[i]).sum(1)]*(r/np.maximum(dist, 1e-4))[:, None]
            dd = dist-r-fibras(c, q, r, c.s[i]+t, det)
        else: dd = dist-r
        ac[m] += np.exp(np.clip(-dd/k, -60, 60))
        novo = dd < d1[m]
        d2[m] = np.where(novo, d1[m], np.minimum(d2[m], dd)); qual[m] = np.where(novo, c.id, qual[m]); d1[m] = np.where(novo, dd, d1[m])
    F = np.where(ac > 0, -k*np.log(np.maximum(ac, 1e-30)), marg)
    F = np.minimum(F, marg)
    return (F, d2-d1, qual) if info else F

# eixo e meia altura do braço mutante, lidos da prancha 35 (e do punho da 28)
EX = np.array([.10, .19, .27, .38, .48, .60, .71, .79, .86])
ER = np.array([.088, .112, .120, .101, .104, .124, .112, .082, .072])
EY = np.array([1.452, 1.455, 1.457, 1.450, 1.440, 1.438, 1.436, 1.436, 1.438])
def eixo(x):
    return np.c_[x, np.interp(x, EX, EY), np.interp(x, EX, np.linspace(-.012, -.012, len(EX)))], np.interp(x, EX, ER)

def nucleo():
    x = np.linspace(.12, .83, 14); p, R = eixo(x)
    return Cordao(np.c_[p, R*.66], 6)

def cordoes(C):
    rg = np.random.default_rng(21); L = []
    def poe(reg, pts, tipo=0):
        c = Cordao(pts, tipo); c.reg = reg; c.id = len(L); L.append(c); return c
    c = nucleo(); c.reg = BRACO; c.id = 0; L.append(c)
    # ---- braço: feixes grossos torcidos em volta do osso, cada um com sua barriga
    NF = 7
    for i in range(NF):
        x = np.linspace(.13, .86, 15); p, R = eixo(x)
        f0 = 2*np.pi*i/NF+rg.uniform(-.15, .15); volta = rg.uniform(5.2, 6.4)
        f = f0+volta*(x-.13)+.22*np.sin(x*9+i*2.1)
        bar = 1+.24*np.sin(x*rg.uniform(13, 19)+rg.uniform(0, 6.3))
        ro = R*(.63+.05*np.sin(x*11+i)); r = R*.37*bar
        r[-1] *= .75
        poe(BRACO, np.c_[p[:, 0], p[:, 1]+ro*np.sin(f), p[:, 2]+ro*np.cos(f), r])
    for i in range(11):                                    # tendões finos por cima
        a = rg.uniform(.12, .45); b = min(a+rg.uniform(.3, .6), .88)
        x = np.linspace(a, b, 11); p, R = eixo(x)
        f = rg.uniform(0, 6.28)+rg.choice([7.5, 8.5, -3.5])*(x-a)+.2*np.sin(x*17+i)
        t = np.linspace(0, 1, 11); r = rg.uniform(.009, .016)*np.sin(np.pi*np.clip(t, .04, .96))**.45
        ro = R*(.93+.03*np.sin(x*21+i))-.004-.05*(1-np.sin(np.pi*t)**.35)
        poe(BRACO, np.c_[p[:, 0], p[:, 1]+ro*np.sin(f), p[:, 2]+ro*np.cos(f), r])
    # ---- mão fechada, palma para baixo, polegar na frente
    zs = [.066, .024, -.019, -.060]; esc = [1, 1.06, 1.0, .88]
    for z, e in zip(zs, esc):
        z0 = z*.8-.006; y = 1.438
        q = [(.80, y+.012, z0*.45, .020), (.875, y+.040, z0*.85, .025), (.945, y+.052, z0, .032), (.968, y+.050, z0, .0375),
             (1.005, y+.040, z0*1.03, .031), (1.035, y+.018, z0*1.05, .0345), (1.040, y-.018, z0*1.05, .0295),
             (1.028, y-.050, z0*1.03, .0315), (.992, y-.066, z0, .027), (.955, y-.055, z0*.95, .024)]
        q = np.array(q); q[:, 0] = .80+(q[:, 0]-.80)*(1+.10*(e-1)*5); q[:, 3] *= e*.97
        poe(BRACO, q, 1)
    y = 1.438
    poe(BRACO, [(.80, y-.01, .035, .030), (.855, y-.018, .062, .036), (.905, y-.030, .092, .034), (.955, y-.046, .098, .035),
                (.995, y-.066, .078, .029), (1.018, y-.078, .048, .028), (1.022, y-.084, .018, .021)], 1)
    poe(BRACO, [(.80, y, -.01, .052), (.88, y+.0, -.008, .058), (.95, y-.005, -.006, .056), (.99, y-.01, -.004, .04)], 6)
    # ---- ombro: leques que saem do braço e agarram peito, pescoço e costas
    alvos = [((.045, 1.60, .02), .016), ((.02, 1.575, -.05), .018), ((.075, 1.53, .05), .026), ((.055, 1.45, .12), .026), ((.05, 1.38, .14), .024),
             ((.06, 1.31, .14), .024), ((.10, 1.27, .13), .026), ((.02, 1.50, -.09), .026), ((-.01, 1.42, -.11), .026), ((.02, 1.34, -.11), .026),
             ((.07, 1.27, -.10), .026), ((.14, 1.25, -.06), .028), ((.15, 1.26, .06), .028)]
    for i, (a, r) in enumerate(alvos):
        a = np.array(a); x0 = rg.uniform(.30, .40); p0, R0 = eixo(np.array([x0, .24]))
        dy, dz = a[1]-1.452, a[2]+.012; f = np.arctan2(dy, dz) if abs(dy)+abs(dz) > .05 else 1.5
        f0 = f+rg.uniform(.2, .6)
        A = p0[0]+np.array([0, np.sin(f0), np.cos(f0)])*R0[0]*.72
        B = p0[1]+np.array([0, np.sin(f+.12), np.cos(f+.12)])*R0[1]*.90
        M = encosta(C, ((B+a)/2+np.array([.01, .0, 0]))[None], .020)[0]; E0 = encosta(C, a[None], .006)[0]
        E1 = encosta(C, (a+(a-M)*.35)[None], -.006)[0]
        poe(OMBRO, [(*A, r*1.15), (*B, r*1.5), (*M, r*1.35), (*E0, r*.75), (*E1, r*.2)])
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
            pts.append((*ponto(g+(1.1 if i % 2 else -1.0)*(u-.5), 1.36-.42*u-rg.uniform(0, .02), .030-.03*abs(2*u-1)**3), .0125*np.sin(np.pi*np.clip(u, .05, .95))**.5))
        poe(TRONCO, pts)
    # ---- perna
    def eixo_perna(y):
        t = np.interp(y, [.09, .5, .92], [0, 1, 2]); return np.c_[np.interp(t, [0, 1, 2], [.135, .105, .10]), y, np.interp(t, [0, 1, 2], [-.006, 0, .01])]
    for i in range(9):
        y = np.linspace(.98, .105, 13); e = eixo_perna(y); f = 2*np.pi*i/9+(.98-y)*(3.3+.5*np.sin(i))+.2*np.sin(y*13+i*2)
        P = e+np.c_[np.sin(f), 0*f, np.cos(f)]*.05; P = encosta(C, P, .010); P[0] = encosta(C, P[:1], .0)[0]
        r = np.interp(y, [.1, .25, .5, .7, .98], [.014, .021, .025, .030, .026])*(1+.2*np.sin(y*rg.uniform(14, 20)+i))
        r[0] *= .5; P[-1] = encosta(C, P[-1:], -.002)[0]; r[-1] *= .5
        poe(PERNA, np.c_[P, r])
    for i in range(8):
        a = rg.uniform(.55, .95); b = max(a-rg.uniform(.35, .6), .12); y = np.linspace(a, b, 9); u = np.linspace(0, 1, 9)
        f = rg.uniform(0, 6.28)-rg.choice([4., 5., -7.])*(a-y); e = eixo_perna(y)
        P = encosta(C, e+np.c_[np.sin(f), 0*f, np.cos(f)]*.05, .0, 14); P += C.grad(P)*(.031-.03*np.abs(2*u-1)**3)[:, None]
        poe(PERNA, np.c_[P, .011*np.sin(np.pi*np.clip(u, .05, .95))**.5])
    # ---- raízes: fios que se espalham pelo pano e somem dentro dele
    for i in range(26):
        g = np.radians(rg.choice([rg.uniform(-4, 22), rg.uniform(158, 190)])); y = rg.uniform(1.02, 1.46)
        if i > 19: g, y = np.radians(rg.uniform(0, 180)), rg.uniform(.86, .95)
        d = -1 if g < 1.5 else 1; pts = []; u0 = np.linspace(0, 1, 8); fase = rg.uniform(0, 6.3); alc = rg.uniform(.25, .7)
        for u in u0:
            gg = g+np.radians(28)*-d*(1-u)+d*alc*u*.8+.07*np.sin(u*8+fase)
            pts.append((*ponto(gg, y-.16*u**1.3-.015*np.sin(u*6+fase), .006-.008*u**3), rg.uniform(.007, .010)*(1-u)**.7+.0012))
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
    L = [((-.105, 1.615, -.155), (-.20, .96, -.18), .20, .040), ((-.215, 1.535, -.150), (-.34, .92, -.12), .21, .043),
         ((-.06, 1.42, -.285), (.18, .95, .2), .19, .038), ((.085, 1.50, -.300), (-.25, .94, .22), .18, .036)]
    return [(np.array(c), nrm(np.array(a)), l, r) for c, a, l, r in L]

def malha_capsulas(seg=14):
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

def lobos_corcova(C):
    """corcova: bolsões alongados que escorrem de cima para baixo, fundidos"""
    L = []
    def l(*p): c = Cordao(p, 6, .01); c.id = 0; L.append(c)
    l((.02, 1.76, -.13, .055), (.05, 1.68, -.17, .105), (.06, 1.55, -.19, .125), (.05, 1.42, -.17, .10), (.04, 1.30, -.13, .05))
    l((.10, 1.68, -.13, .07), (.20, 1.60, -.14, .105), (.24, 1.49, -.15, .105), (.20, 1.37, -.13, .07), (.17, 1.25, -.10, .03))
    l((-.06, 1.69, -.12, .07), (-.15, 1.61, -.15, .10), (-.20, 1.50, -.15, .105), (-.17, 1.38, -.14, .075), (-.14, 1.26, -.11, .03))
    l((-.24, 1.56, -.09, .05), (-.265, 1.47, -.10, .060), (-.24, 1.38, -.09, .035))
    for x, y1, r in [(-.10, 1.12, .018), (-.03, 1.03, .020), (.05, 1.08, .024), (.11, .98, .018), (.165, 1.10, .020), (-.16, 1.18, .014)]:
        y = np.linspace(1.36, y1, 6); P = encosta(C, np.c_[x+.008*np.sin(y*30), y, np.full(6, -.14)], .004)
        c = Cordao(np.c_[P, r*np.array([1.6, 1.2, .9, .75, .8, .45])], 6); c.id = 0; L.append(c)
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
    t = np.array([-.02/L if L > .04 else -.3, .0, .10, .28, .55, .78, .87, .94, 1.0]); r = np.array([3.0, 2.0, .95, .55, .38, .55, 1.05, 1.15, .1])*r0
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
def esqueleto():
    """nome, pai, posição. Com victor_corpo.glb na pasta, os ossos vêm de lá."""
    O = [('raiz', None, (0, 0, 0)), ('quadril', 'raiz', (0, .95, 0)), ('coluna1', 'quadril', (0, 1.06, 0)), ('coluna2', 'coluna1', (0, 1.19, 0)), ('peito', 'coluna2', (0, 1.33, 0)),
         ('pescoco', 'peito', (0, 1.53, -.015)), ('cabeca', 'pescoco', (0, 1.63, 0))]
    for s, k in (('E', 1), ('D', -1)):
        O += [('clavicula_'+s, 'peito', (k*.03, 1.47, 0)), ('braco_'+s, 'clavicula_'+s, (k*.18, 1.455, -.015)), ('antebraco_'+s, 'braco_'+s, (k*.48, 1.447, -.017)),
              ('mao_'+s, 'antebraco_'+s, (k*.80, 1.437, -.015)), ('coxa_'+s, 'quadril', (k*.095, .90, .01)), ('canela_'+s, 'coxa_'+s, (k*.105, .49, 0)), ('pe_'+s, 'canela_'+s, (k*.138, .09, -.01))]
    return [dict(nome=n, pai=p, pos=np.array(q, float), ori=None) for n, p, q in O]

# ---------------------------------------------------------------- etapas
def cordoes_prontos():
    C = corpo_campo(); L = cordoes(C); return C, L

def etapa_forma():
    """campos e malhas finas"""
    C, L = cordoes_prontos(); diz(len(L), 'cordões')
    h = VOX; caixas = [((.05, 1.10, -.19), (1.10, 1.68, .17)), ((-.12, .05, -.20), (.27, 1.68, .22))]
    lo, hi = np.min([c[0] for c in caixas], 0), np.max([c[1] for c in caixas], 0)
    def so_caixas(P):
        d = np.full(len(P), .03); m = np.zeros(len(P), bool)
        for a, b in caixas: m |= np.all((P >= np.array(a)-.02) & (P <= np.array(b)+.02), 1)
        i = np.flatnonzero(m)
        for q in np.array_split(i, max(1, len(i)//600000)): d[q] = avalia(P[q], L)
        return d
    f, lo = grade(so_caixas, lo, hi, h); diz('campo', f.shape)
    Vh, Fh = malha_campo(f, lo, h); m = C(Vh)[Fh].min(1) > -.011; Vh, Fh = limpa(Vh, Fh[m], 2000); diz('carne fina', len(Fh))
    np.savez(TMP+'/carne.npz', V=Vh, F=Fh)
    # gosma: película que enche as fendas, mais grossa em cima e atrás
    fb = ndi.gaussian_filter(f, .010/h)
    idx = np.argwhere(np.abs(fb) < .022); P = idx*h+lo
    bra = suave(.16, .30, P[:, 0]); alto = (P[:, 1]-1.44)/.11
    m = ruido(P*[.6, 1, 1], 7)*.55+ruido(P, 17)*.25
    m += bra*(.15+.45*alto-.25*suave(.05, .09, P[:, 2]))+(1-bra)*(-.75+1.5*suave(1.36, 1.52, P[:, 1])-.3*suave(.02, .1, P[:, 2]))-1.1*suave(.86, .90, P[:, 0])*(1-.8*suave(.2, .5, alto))
    esp = -.012+.021*suave(-.25, .75, m)+.0015*ruido(P, 30)
    g = np.full(f.shape, .03, np.float32); g[fb < -.02] = -.03; g[tuple(idx.T)] = (fb[tuple(idx.T)]-esp)
    Vg, Fg = malha_campo(g, lo, h); F0 = Campo(lo, h, f)
    k = (F0(Vg)[Fg].max(1) > -.0045) & (C(Vg)[Fg].min(1) > -.02); Vg, Fg = limpa(Vg, Fg[k], 1500); diz('película', len(Fg))
    np.savez(TMP+'/pelicula.npz', V=Vg, F=Fg)
    lob = lobos_corcova(C)
    def corc(P):
        d = avalia(P, lob, 0, .011, .06); return d-.006*ruido(P*[1, .28, 1], 16)-.003*ruido(P*[1, .4, 1], 34)
    fc, lc = grade(corc, (-.36, .93, -.37), (.37, 1.87, .04), .005, .035)
    Vc, Fc = malha_campo(fc, lc, .005); k = C(Vc)[Fc].min(1) > -.02; Vc, Fc = limpa(Vc, Fc[k], 1500); diz('corcova', len(Fc))
    np.savez(TMP+'/corcova.npz', V=Vc, F=Fc)
    Vp, Fp = malha_campo(grade(corpo_provisorio, (-1.15, -.03, -.3), (1.15, 1.92, .3), .008)[0], (-1.15, -.03, -.3), .008)
    np.savez(TMP+'/manequim.npz', V=Vp, F=Fp)
    print({n: len(np.load(TMP+'/%s.npz' % n)['F']) for n in ('carne', 'pelicula', 'corcova')})
if __name__ == '__main__' and sys.argv[1:] == ['forma']: etapa_forma()
