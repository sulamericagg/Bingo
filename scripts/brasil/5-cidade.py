#!/usr/bin/env python3
"""CIDADE DE VERDADE — do OpenStreetMap (ODbL) para o arquivo compacto que o jogo desenha.
   python3 scripts/brasil/5-cidade.py <id> <osm.json> [osm2.json ...]     (pip install shapely)
 Entra: vias, prédios, trilho e água em volta da cidade (Overpass, `out geom`).
 Sai: src/ouro-app/brasil/dados/cidades/<id>.json — tudo em metros a partir da cidade (x leste, y norte):
   eixos  = o caminho que o caminhão faz, um por sentido (a mão única certa em cada trevo), a cada 10 m
   vias   = as outras pistas e ruas: classe, largura, mão, onde a borda some (boca de rua) e onde se para
   ilhas  = canteiros cercados de pista (o vão entre as vias, achado por geometria)
   predios = retângulo de cada contorno: lugar, rumo, frente, fundo, andares/tipo"""
import sys, json, math, heapq, base64, gzip, os, collections
from shapely.geometry import LineString, Polygon, Point, MultiLineString
from shapely.ops import unary_union
from shapely.strtree import STRtree
AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.join(AQUI, '..', '..')
REDE = json.load(open(os.path.join(RAIZ, 'src/ouro-app/brasil/dados/rede.json')))
ID, ARQ = sys.argv[1], sys.argv[2:]
DENTRO, LONGE, FILA = 76, 118, 95   # só a frente da cidade: ruas até aqui, e a primeira fila de casas
# até onde cada braço vai (m a partir do ponto da cidade na rede), e o rio que o mapa não mostra debaixo da ponte (x de, x até)
CONF = {'rosario': dict(braco={'livramento': 4020, '*': 1850}, rio=[[125, 260]]), 'livramento': dict(braco={'*': 2600})}.get(ID, {})
LARG = dict(trunk=(9.4, 9.4), motorway=(9.4, 9.4), primary=(9.4, 9), secondary=(8.4, 7.4), tertiary=(8, 7), trunk_link=(6.6, 6.6), motorway_link=(6.6, 6.6), primary_link=(6.4, 6.4), secondary_link=(6.4, 6.4), tertiary_link=(6, 6), residential=(7.4, 6.6), living_street=(6, 6), unclassified=(6.6, 6), service=(5, 4.6), track=(3.6, 3.6))
PESO = dict(trunk=1, motorway=1, primary=1.05, trunk_link=1.1, motorway_link=1.1, primary_link=1.2, secondary=1.25, secondary_link=1.3, tertiary=1.6, tertiary_link=1.7)
cid = next(c for c in REDE['cidades'] if c[0] == ID)

def varint(q):
    def soma(b, p, n):
        o = []; v = 0
        for _ in range(n):
            x = 0; m = 1
            while True:
                c = b[p]; p += 1; x += (c & 127) * m
                if c < 128: break
                m *= 128
            v += -(x + 1) // 2 if x % 2 else x // 2
            o.append(v * 1e-5)
        return p, o
    b = base64.b64decode(q['xy']); p, lo = soma(b, 0, q['n']); _, la = soma(b, p, q['n'])
    return list(zip(lo, la))
bracos = []
for q in REDE['trechos']:
    if ID in (q['a'], q['b']):
        l = varint(q)
        bracos.append((q['b'], l) if q['a'] == ID else (q['a'], l[::-1]))
lo0, la0 = bracos[0][1][0]
KX = math.cos(math.radians(la0)) * 111320; KY = 110850
xy = lambda lo, la: ((lo - lo0) * KX, (la - la0) * KY)
def anda(l, d):
    s = 0
    for a, b in zip(l, l[1:]):
        w = math.dist(a, b)
        if s + w >= d: t = (d - s) / w; return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), math.atan2(b[1] - a[1], b[0] - a[0])
        s += w
    return l[-1], 0
# ---------------------------------------------------------------- mapa
E = {}
for f in ARQ:
    for e in json.load(open(f))['elements']: E[(e['type'], e['id'])] = e
W = []
for e in E.values():
    if e['type'] == 'way' and 'geometry' in e: W.append((e.get('tags', {}), [xy(p['lon'], p['lat']) for p in e['geometry'] if p]))
AGUA = []
for e in E.values():
    if e['type'] == 'relation' and e.get('tags', {}).get('natural') == 'water':
        for m in e.get('members', []):
            if m.get('geometry'): AGUA.append(LineString([xy(p['lon'], p['lat']) for p in m['geometry'] if p])) if len([p for p in m['geometry'] if p]) > 1 else None
for t, g in W:
    if (t.get('natural') == 'water' or t.get('waterway') in ('river', 'riverbank')) and len(g) > 1: AGUA.append(LineString(g))
NOS = [(e.get('tags', {}), xy(e['lon'], e['lat'])) for e in E.values() if e['type'] == 'node' and 'lat' in e]
hw = [(t, g) for t, g in W if t.get('highway') in LARG and len(g) > 1]
key = lambda p: (round(p[0], 1), round(p[1], 1))
def mao(t): return -1 if t.get('oneway') == '-1' else 1 if t.get('oneway') in ('yes', '1', 'true') or t.get('junction') in ('roundabout', 'circular') or t['highway'].startswith('motorway') and t.get('oneway') != 'no' else 0
G = collections.defaultdict(list); pos = {}
for t, g in hw:
    if t['highway'] not in PESO: continue
    m = mao(t); k = PESO[t['highway']]
    for a, b in zip(g, g[1:]):
        ka, kb = key(a), key(b); pos[ka] = a; pos[kb] = b; w = math.dist(a, b)
        # quem vai pela contramão paga caro: só onde o mapa está incompleto
        G[ka].append((kb, w * k * (30 if m < 0 else 1))); G[kb].append((ka, w * k * (30 if m > 0 else 1)))
def rota(a, b, ra=75, rb=75):
    """do lugar a ao lugar b pela mão certa"""
    D = {}; de = {}; H = []
    for k, p in pos.items():
        d = math.dist(p, a)
        if d < ra: D[k] = d * 4; heapq.heappush(H, (d * 4, k))
    fim = {k: math.dist(p, b) * 4 for k, p in pos.items() if math.dist(p, b) < rb}
    best = (1e18, None); feito = set()
    while H:
        d, u = heapq.heappop(H)
        if u in feito: continue
        feito.add(u)
        if d >= best[0]: break
        if u in fim and d + fim[u] < best[0]: best = (d + fim[u], u)
        for v, w in G[u]:
            if d + w < D.get(v, 1e18): D[v] = d + w; de[v] = u; heapq.heappush(H, (d + w, v))
    if best[1] is None: return None
    l = [best[1]]
    while l[-1] in de: l.append(de[l[-1]])
    return [pos[k] for k in l[::-1]] if len(l) > 1 else None
def alisa(l, passo=10, sig=13):
    L = LineString(l); n = max(2, round(L.length / 2)); P = [L.interpolate(i / n, normalized=True).coords[0] for i in range(n + 1)]
    r = int(3 * sig / 2); w = [math.exp(-((i * 2) ** 2) / (2 * sig * sig)) for i in range(-r, r + 1)]; sw = sum(w)
    def at(i):
        if i < 0: return (2 * P[0][0] - P[min(n, -i)][0], 2 * P[0][1] - P[min(n, -i)][1])
        if i > n: return (2 * P[n][0] - P[max(0, 2 * n - i)][0], 2 * P[n][1] - P[max(0, 2 * n - i)][1])
        return P[i]
    Q = [tuple(sum(w[j + r] * at(i + j)[c] for j in range(-r, r + 1)) / sw for c in (0, 1)) for i in range(n + 1)]
    L = LineString(Q); m = int(L.length // passo)
    return [L.interpolate(i * passo).coords[0] for i in range(m + 1)]
def raio(P):
    r = 1e9
    for a, b, c in zip(P, P[2:], P[4:]):
        h = lambda p, q: math.atan2(q[1] - p[1], q[0] - p[0]); d = abs((h(b, c) - h(a, b) + math.pi) % (2 * math.pi) - math.pi); r = min(r, 20 / max(d, 1e-6))
    return round(r)
def suave(l):
    # curva mais fechada que 48 m não é de carreta: alisa mais, até caber
    for sig in (13, 18, 25, 34, 45):
        P = alisa(l, sig=sig)
        if raio(P) >= 48: break
    return P
braco = {}
for viz, l in bracos:
    c = CONF.get('braco', {}); d = c.get(viz, c.get('*', 1700))
    p, _ = anda([xy(*q) for q in l], d); 
    igual = next((k for k, v in braco.items() if math.dist(v[0], p) < 180), None)
    if igual: braco[igual][2].append(viz)
    else: braco[viz] = (p, d, [viz])
eixos = []
pares = [(a, b) for a in braco for b in braco if a != b] or [(a, None) for a in braco] + [(None, a) for a in braco]
no = (0.0, 0.0)
if CONF.get('fim'): no = tuple(CONF['fim'])
for a, b in pares:
    pa = braco[a][0] if a else no; pb = braco[b][0] if b else no
    r = rota(pa, pb)
    if not r: print('sem caminho', a, b, 'nó mais perto', [round(min(math.dist(q, p) for q in pos.values())) for p in (pa, pb)]); continue
    P = suave(r)
    eixos.append(dict(de=braco[a][2] if a else [], para=braco[b][2] if b else [], P=P, d0=braco[a][1] if a else 0, d1=braco[b][1] if b else 0))
if not eixos: sys.exit(f'{ID}: o mapa não dá um caminho')
EL = [LineString(e['P']) for e in eixos]; TODOS = unary_union(EL)
def larga(d): return unary_union([L.simplify(0.15).buffer(d, quad_segs=6) for L in EL])
# ---------------------------------------------------------------- vias
PISO = dict(asphalt=0, paved=0, concrete=0, chipseal=0, cobblestone=1, sett=1, paving_stones=1, unhewn_cobblestone=1, unpaved=2, compacted=2, dirt=2, gravel=2, ground=2, earth=2, sand=2, fine_gravel=2, grass=2)
vias = []; sobre = []; brB = []
for t, g in hw:
    if t.get('bridge') not in (None, 'no'):
        l = LineString(g)
        if max(Point(c).distance(TODOS) for c in g) < 5: brB.append(l)
        elif l.intersects(TODOS) and t['highway'] != 'track':
            x = l.intersection(TODOS).centroid; k = l.project(x); a, b = l.interpolate(max(0, k - 9)), l.interpolate(k + 9); d = max(0.1, a.distance(b)); u = ((b.x - a.x) / d, (b.y - a.y) / d)
            if any(q[0].distance(x) < 26 for q in sobre): continue
            sobre.append((x, u, LARG[t['highway']][0]))
brB = unary_union(brB).buffer(9) if brB else None
sobL = [(LineString([(x.x - u[0] * 72, x.y - u[1] * 72), (x.x + u[0] * 72, x.y + u[1] * 72)]).buffer(6), u) for x, u, _ in sobre]
pontas = unary_union([Point(e['P'][k]).buffer(70) for e in eixos for k in (0, -1)])
perto = larga(DENTRO); perto0 = larga(LONGE)
eixoB = larga(1.6)
for t, g in hw:
    h = t['highway']; m = mao(t)
    if h in ('track', 'service'): continue
    if brB is not None and LineString(g).intersects(TODOS) and LineString(g).intersection(TODOS).centroid.within(brB): continue
    w = LARG[h][1 if m else 0]
    if t.get('lanes', '').isdigit() and int(t['lanes']) > 2 and h in PESO: w = min(16, int(t['lanes']) * 3.4 + 1.6)
    piso = PISO.get(t.get('surface'), 0 if h in PESO else 2 if h in ('track', 'unclassified') else 1)
    cl = 4 if piso == 2 else 3 if piso == 1 else 0 if h in ('trunk', 'motorway', 'primary') else 1 if h.endswith('_link') else 2
    if m < 0: g = g[::-1]
    l = LineString(g).intersection(perto0 if cl == 0 or h in ('secondary', 'tertiary') else perto)
    # o que é o próprio caminho sai: quem desenha é o chão da estrada; e parte a rua onde ela o encontra
    l = l.difference(eixoB)
    # nas duas pontas do trecho a rodovia segue: ali não nasce rua
    l = l.difference(pontas)
    for B, u in sobL:
        a, b = g[0], g[-1]; d = math.dist(a, b) or 1
        if abs((b[0] - a[0]) / d * u[0] + (b[1] - a[1]) / d * u[1]) > 0.8: l = l.difference(B)
    for q in getattr(l, 'geoms', [l]):
        if q.length > 7 and q.geom_type == 'LineString' and (cl < 2 or q.distance(TODOS) < 30): vias.append(dict(cl=cl, w=w, m=1 if m else 0, g=q, h=h))
# pedaços em fila viram um só (menos emenda, menos conta)
def junta(vs):
    pend = list(vs); out = []
    while pend:
        v = pend.pop(); c = list(v['g'].coords); mudou = True
        while mudou:
            mudou = False
            for u in pend:
                if (u['cl'], u['w'], u['m']) != (v['cl'], v['w'], v['m']): continue
                d = list(u['g'].coords)
                if key(c[-1]) == key(d[0]): c = c + d[1:]
                elif key(c[0]) == key(d[-1]): c = d + c[1:]
                elif not v['m'] and key(c[-1]) == key(d[-1]): c = c + d[::-1][1:]
                elif not v['m'] and key(c[0]) == key(d[0]): c = d[::-1] + c[1:]
                else: continue
                pend.remove(u); mudou = True; break
        v['g'] = LineString(c); out.append(v)
    return out
cruz = collections.Counter(key(p) for v in vias for p in (v['g'].coords[0], v['g'].coords[-1]))
vias = junta(vias)
def amostra(v):
    g = v['g'].simplify(0.25); c = list(g.coords); passo = 5 if v['cl'] == 1 else 11
    if v['cl'] == 1 and len(c) > 2:
        # alça: a quina do mapa vira curva
        for _ in range(2):
            c = [c[0]] + [q for a, b in zip(c, c[1:]) for q in ((a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25), (a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75))] + [c[-1]]
    o = [c[0]]
    for a, b in zip(c, c[1:]):
        d = math.dist(a, b); n = max(1, math.ceil(d / passo)); o += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(1, n + 1)]
    q = [o[0]]
    for p in o[1:-1]:
        if math.dist(p, q[-1]) > 2.2: q.append(p)
    return q + [o[-1]]
for v in vias: v['p'] = amostra(v); v['g'] = LineString(v['p'])
eixoL = 4.9
asf = [v['g'].buffer(v['w'] / 2, cap_style=2 if v['cl'] < 0 else 1) for v in vias]
eB = larga(eixoL)
arv = STRtree(asf)
def lados(v, i, d):
    P = v['p']; a = P[max(0, i - 1)]; b = P[min(len(P) - 1, i + 1)]; l = math.dist(a, b) or 1
    n = (-(b[1] - a[1]) / l, (b[0] - a[0]) / l)
    return [Point(P[i][0] + n[0] * s * d, P[i][1] + n[1] * s * d) for s in (1, -1)]
# ---------------------------------------------------------------- canteiros
boas = [v for v in vias if v['cl'] <= 2 or v['h'] in PESO]
U = unary_union([eB] + [v['g'].buffer(v['w'] / 2) for v in boas] )
furos = [Polygon(r) for p in getattr(U, 'geoms', [U]) for r in p.interiors]
MB = unary_union([larga(eixoL + 1.2)] + [v['g'].buffer(v['w'] / 2 + 1.2) for v in vias if v['cl'] <= 1])
ilhas = []
for f in furos:
    if not 30 < f.area < 16000 or f.distance(TODOS) > 20: continue
    if f.exterior.intersection(MB).length < 0.62 * f.exterior.length: continue
    f = f.buffer(-1.4).buffer(1.1).simplify(0.18)
    for g in getattr(f, 'geoms', [f]):
        if g.area > 14: ilhas.append(g)
IB = unary_union(ilhas).buffer(1.6) if ilhas else None
for i, v in enumerate(vias):
    F = []
    for k in range(len(v['p'])):
        b = 0
        for s, q in enumerate(lados(v, k, v['w'] / 2 + 0.1)):
            if eB.contains(q) or any(j != i and asf[j].contains(q) for j in arv.query(q)): b |= 1 << s
            elif IB is None or not IB.contains(q): b |= 4 << s
        F.append(b)
    v['f'] = F
    # chega na rodovia: linha de retenção, Dê a preferência (alça) ou PARE (rua)
    fim = [0, 0]
    for e, k in ((0, 0), (1, -1)):
        if v['m'] and e == 0: continue
        if Point(v['p'][k]).distance(TODOS) < 3 and v['g'].length > 11: fim[e] = 1 if v['cl'] == 1 or v['g'].length < 60 else 2
    v['fim'] = fim
# ---------------------------------------------------------------- prédios
pr = []; ocupa = unary_union([larga(9)] + [v['g'].buffer(v['w'] / 2 + 0.4) for v in vias if v['cl'] != 4])
faixa = larga(FILA)
cent = [Point(sum(p[0] for p in g) / len(g), sum(p[1] for p in g) / len(g)) for t, g in W if 'building' in t]
from shapely.prepared import prep
pf, po = prep(faixa), prep(ocupa)
for t, g in W:
    if 'building' not in t or len(g) < 4: continue
    p = Polygon(g)
    if not p.is_valid or p.area < 22 or not pf.contains(p.centroid): continue
    r = p.minimum_rotated_rectangle
    if r.geom_type != 'Polygon' or po.intersects(p.buffer(-1.2)): continue
    c = list(r.exterior.coords); a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2])
    cx, cy = p.centroid.coords[0]; k = math.sqrt(p.area / (a * b))
    ang = math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0])
    if a < b: a, b, ang = b, a, ang + math.pi / 2
    red = 4 * math.pi * p.area / p.length ** 2 > 0.93 and len(g) > 8
    tipo = 1 if t.get('building') in ('church', 'chapel', 'cathedral') or t.get('amenity') == 'place_of_worship' else 2 if t.get('man_made') == 'silo' or t['building'] == 'silo' or red and 40 < p.area < 900 else 3 if t.get('amenity') == 'fuel' or t['building'] == 'roof' else 4 if t.get('tourism') in ('hotel', 'motel') else 0
    lv = int(float(t['building:levels'])) if t.get('building:levels', '').replace('.', '').isdigit() else 0
    pr.append((cx, cy, ang % math.pi, a * k, b * k, tipo, min(31, lv)))
pr.sort(key=lambda q: Point(q[0], q[1]).distance(TODOS))
frente = []; B0 = []
for q in pr:
    p = Point(q[0], q[1]); d = p.distance(TODOS); a = TODOS.interpolate(TODOS.project(p)) if TODOS.geom_type == 'LineString' else min((L.interpolate(L.project(p)) for L in EL), key=lambda z: z.distance(p))
    v = LineString([(p.x, p.y), (a.x, a.y)])
    if d > 34 and sum(v.distance(b) < r for b, r in B0) > (1 if q[5] else 0) and q[5] not in (1, 2): continue
    frente.append(q); B0.append((p, q[4] / 2 + 1))
pr = sorted(frente, key=lambda q: (round(q[0] / 40), q[1]))
# ---------------------------------------------------------------- ponte, trilho, lombada, sinal
def noEixo(L, p): return L.project(Point(p))
aguaP = [Polygon(g) for t, g in W if t.get('natural') == 'water' and len(g) > 3]
def naPista(e, L):
    P = []
    lin = [LineString(g) for t, g in hw if t.get('bridge') == 'yes' and LineString(g).length > 30]
    for q in lin:
        if max(Point(c).distance(L) for c in q.coords) > 4: continue
        a, b = sorted((noEixo(L, q.coords[0]), noEixo(L, q.coords[-1])))
        if a < 40 or b > L.length - 25: a = max(a, 45); b = min(b, L.length - 45)
        if b - a < 30: continue
        rio = None
        for w in aguaP:
            if w.is_valid and w.intersects(L):
                z = w.intersection(L)
                for z in getattr(z, 'geoms', [z]):
                    m = sorted((noEixo(L, z.coords[0]), noEixo(L, z.coords[-1])))
                    if m[0] > a - 20 and m[1] < b + 20 and m[1] - m[0] > 8: rio = m
        if not rio:
            m = [noEixo(L, z) for w in AGUA for z in [w.intersection(L)] if not z.is_empty for z in [z.centroid] if a < noEixo(L, z) < b]
            if m: c = sum(m) / len(m); h = max(12, min(0.3 * (b - a), 90, max(m) / 2 - min(m) / 2 + 12)); rio = [c - h, c + h]
        for x0, x1 in CONF.get('rio', []):
            u = sorted(L.project(L.intersection(LineString([(x, -9e3), (x, 9e3)])).centroid) for x in (x0, x1)); rio = u
        if rio: P.append([round(a), round(b), round(rio[0]), round(rio[1])])
    P.sort(); J = []
    for p in P:
        if J and p[0] - J[-1][1] < 25: J[-1][1] = max(p[1], J[-1][1]); J[-1][2:] = J[-1][2:] if J[-1][3] else p[2:]
        else: J.append(p)
    e['pontes'] = J
    T = []
    for t, g in W:
        if 'railway' not in t or t['railway'] in ('platform', 'station'): continue
        q = LineString(g)
        if not q.intersects(L): continue
        x = q.intersection(L).centroid; i = q.project(x); a = q.interpolate(max(0, i - 8)); b = q.interpolate(i + 8); s = noEixo(L, x)
        u, v = L.interpolate(max(0, s - 6)), L.interpolate(s + 6)
        g1 = math.degrees(math.atan2(b.y - a.y, b.x - a.x) - math.atan2(v.y - u.y, v.x - u.x)) % 180
        T.append([round(s), round(g1), 1 if t.get('bridge') == 'yes' else 0])
    for x, u, w in sobre:
        s = noEixo(L, x)
        if x.distance(L) > 3 or s < 90 or s > L.length - 90: continue
        a, b = L.interpolate(max(0, s - 6)), L.interpolate(s + 6)
        T.append([round(s), round(math.degrees(math.atan2(u[1], u[0]) - math.atan2(b.y - a.y, b.x - a.x)) % 180), 2, round(w * 10)])
    e['trilho'] = [q for i, q in enumerate(sorted(T)) if q[2] or not any(abs(q[0] - z[0]) < 25 for z in sorted(T)[:i])]
    e['lombada'] = sorted(round(noEixo(L, p)) for t, p in NOS if t.get('traffic_calming') and Point(p).distance(L) < 8)
    e['sinal'] = sorted(round(noEixo(L, p)) for t, p in NOS if t.get('highway') == 'traffic_signals' and Point(p).distance(L) < 9)
for e, L in zip(eixos, EL): naPista(e, L)
# ---------------------------------------------------------------- grava
def pack(l):
    o = bytearray()
    for v in l:
        v = int(v); x = -2 * v - 1 if v < 0 else 2 * v
        while x > 127: o.append(x & 127 | 128); x >>= 7
        o.append(x)
    return base64.b64encode(bytes(o)).decode()
def traco(P, k=10):
    o = []; a = (0, 0)
    for p in P: q = (round(p[0] * k), round(p[1] * k)); o += [q[0] - a[0], q[1] - a[1]]; a = q
    return o
V = [len(vias)]
for v in vias: V += [v['cl'], round(v['w'] * 10), v['m'], v['fim'][0], v['fim'][1], len(v['p'])] + traco(v['p']) + v['f']
I = [len(ilhas)]
for g in ilhas: c = list(g.exterior.coords)[:-1]; I += [len(c)] + traco(c)
B = [len(pr)]; a = (0, 0)
for x, y, g, l, w, t, n in pr: q = (round(x * 4), round(y * 4)); B += [q[0] - a[0], q[1] - a[1], round(g / math.pi * 90) % 90, round(l * 2), round(w * 2), t * 32 + n]; a = q
# ---------------------------------------------------------------- pátio de carga e posto, encostados na entrada de verdade
ruaB = unary_union([v['g'].buffer(v['w'] / 2) for v in vias] + ilhas) if vias else Point(9e9, 9e9)
casaB = STRtree([Point(q[0], q[1]).buffer(6) for q in pr]) if pr else None
def ret(P, i, sd, m, a0, a1):
    """retângulo ao lado da pista: ±m ao longo de i, de a0 a a1 m do eixo (sd +1 = esquerda)"""
    l = []; r = []
    for k in range(max(0, i - m // 10), min(len(P) - 1, i + m // 10) + 1):
        a, b = P[max(0, k - 1)], P[min(len(P) - 1, k + 1)]; w = math.dist(a, b); n = (-(b[1] - a[1]) / w * sd, (b[0] - a[0]) / w * sd)
        l.append((P[k][0] + n[0] * a0, P[k][1] + n[1] * a0)); r.append((P[k][0] + n[0] * a1, P[k][1] + n[1] * a1))
    return Polygon(l + r[::-1]).buffer(0)
def giro(P, i, m):
    k = max(1, i - m // 10); q = min(len(P) - 2, i + m // 10); h = lambda a: math.atan2(P[a + 1][1] - P[a - 1][1], P[a + 1][0] - P[a - 1][0])
    return max(abs((h(x) - h(k) + math.pi) % (2 * math.pi) - math.pi) for x in range(k, q + 1))
def abertura(e, i):
    """quanto as duas mãos estão separadas ali"""
    v = [L.distance(Point(e['P'][i])) for f, L in zip(eixos, EL) if f['de'] == e['para'] and f['para'] == e['de']]
    return v[0] if v else 0
fuel = []
for e in E.values():
    if e.get('tags', {}).get('amenity') == 'fuel':
        g = e.get('geometry'); p = (e['lon'], e['lat']) if 'lat' in e else (sum(q['lon'] for q in g) / len(g), sum(q['lat'] for q in g) / len(g)) if g else None
        if p: fuel.append(Point(xy(*p)))
def custo(e, i, sd, m, a1):
    v = 250 if m == 100 else m + 60
    P = e['P']; R = ret(P, i, sd, m, 7, a1)
    if any(b[0] - m - 60 < i * 10 < b[1] + m + 60 for b in e['pontes']) or any(abs(t[0] - i * 10) < v and t[2] for t in e['trilho']): return 1e9
    a = max(abertura(e, k) for k in range(max(0, i - m // 10), min(len(P) - 1, i + m // 10) + 1))
    return R.intersection(ruaB).area + len(casaB.query(R)) * 12 * (casaB is not None) + max(0, min(a, 30) - 1) * 12 + max(0, giro(P, i, m) - 0.1) * 6000
melhor = (1e9,)
for e in eixos:
    for i in range(27, len(e['P']) - 14, 2):
        p = Point(e['P'][i])
        falta = 0 if len(braco) < 2 else sum((not any(b[2][0] in f['de'] and L.distance(p) < 42 and L.project(p) > 340 and L.length - L.project(p) > 130 for f, L in zip(eixos, EL))) + (not any(b[2][0] in f['para'] and L.distance(p) < 42 and L.length - L.project(p) > 300 and L.project(p) > 280 for f, L in zip(eixos, EL))) for b in braco.values())
        base = math.dist(e['P'][i], (0, 0)) * 0.12 + falta * 900
        if base >= melhor[0]: continue
        for sd in (1, -1):
            c = custo(e, i, sd, 100, 50) + base
            if c < melhor[0]: melhor = (c, p, i, sd, e)
def aponta(e, L, p, a, b, sd):
    s = L.project(p); k = min(len(e['P']) - 2, max(1, round(s / 10))); c, d = e['P'][k - 1], e['P'][k + 1]
    mesmo = (b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) > 0
    e['patio'] = [round(s), sd if mesmo else -sd, 0 if mesmo else 1]
if len(melhor) < 2: print('SEM PÁTIO', ID)
else:
    _, p, i, sd, e0 = melhor
    a, b = e0['P'][i - 1], e0['P'][i + 1]
    print('patio custo', round(melhor[0]), 'a', round(p.distance(Point(0, 0))), 'm do ponto da cidade; lado', sd)
    for e, L in zip(eixos, EL):
        # na pista dupla a outra mão passa a uns metros dali: é o mesmo pátio, visto do lado de lá
        s = L.project(p); c, d = L.interpolate(max(0, s - 5)), L.interpolate(s + 5)
        if L.distance(p) < 42 and abs((d.x - c.x) * (b[0] - a[0]) + (d.y - c.y) * (b[1] - a[1])) > 0.9 * 10 * math.dist(a, b): aponta(e, L, p, a, b, sd)
    u = ((b[0] - a[0]) / math.dist(a, b), (b[1] - a[1]) / math.dist(a, b))
    fora = lambda d: tuple(e0['P'][max(0, min(len(e0['P']) - 1, i + d // 10))])
    for nome, bb in list(braco.items()):
        for sai in (0, 1):
            tem = [e for e in eixos if e.get('patio') and nome in e['para' if sai else 'de'] and (e['patio'][0] >= 270 if sai else e['patio'][0] > 330 and len(e['P']) * 10 - e['patio'][0] > 120)]
            if tem: continue
            op = []
            for d in (1, -1):
                r = rota(fora(-d * 280), bb[0], ra=7) if sai else rota(bb[0], fora(d * 140), rb=7)
                if r and LineString(r).distance(p) < 6 and LineString(r).length > 520:
                    q = suave(r)
                    if raio(q) >= 36: op.append((LineString(r).length, q))
            if not op:
                # o mapa não dá a volta por perto: vai pela própria mão, com o pátio à frente do mesmo ponto
                op2 = []
                for f, L in zip(eixos, EL):
                    if nome in f['para' if sai else 'de']:
                        s = L.project(p); c, d = L.interpolate(max(0, s - 5)), L.interpolate(s + 5)
                        if L.distance(p) < 120 and s > 330 and L.length - s > 300 and abs((d.x - c.x) * (b[0] - a[0]) + (d.y - c.y) * (b[1] - a[1])) > 0.85 * 10 * math.dist(a, b): op2.append((L.distance(p), id(f), f, L))
                if op2:
                    f, L = min(op2)[2:]
                    if not f.get('patio'): aponta(f, L, p, a, b, sd)
                    print('pátio de lá do canteiro', nome, round(min(op2)[0]), 'm'); continue
                print('PÁTIO SEM', 'SAÍDA PARA' if sai else 'CHEGADA DE', nome, ID, [(f['de'], f['para'], round(L.distance(p)), round(L.project(p)), round(L.length)) for f, L in zip(eixos, EL)]); continue
            e = dict(de=[] if sai else bb[2], para=bb[2] if sai else [], P=min(op)[1], d0=0 if sai else bb[1], d1=bb[1] if sai else 0); L = LineString(e['P'])
            eixos.append(e); EL.append(L); aponta(e, L, p, a, b, sd); naPista(e, L)
for e, L in zip(eixos, EL):
    m = (1e9,)
    for i in range(12, len(e['P']) - 12):
        if 'patio' in e and abs(e['patio'][0] - i * 10) < 270: continue
        d = min([f.distance(ret(e['P'], i, -1, 20, 6, 60)) for f in fuel] or [400])
        c = min(d, 400) * 2 + math.dist(e['P'][i], (0, 0)) * 0.1
        if c < m[0]: c += custo(e, i, -1, 75, 44)
        if c < m[0]: m = (c, i, d)
    if len(m) > 1 and m[0] < 1700: e['posto'] = m[1] * 10
    # o resto da cidade, ao longe: quanta casa há de cada lado (0 a 9), a cada 100 m
    P = e['P']; F = ''
    for k in range(0, len(P), 10):
        a, b = P[max(0, k - 1)], P[min(len(P) - 1, k + 1)]; w = math.dist(a, b); n = [0, 0]
        for q in cent:
            x, y = q.x - P[k][0], q.y - P[k][1]; f = (x * (b[0] - a[0]) + y * (b[1] - a[1])) / w; l = (y * (b[0] - a[0]) - x * (b[1] - a[1])) / w
            if abs(f) < 130 and 40 < abs(l) < 600: n[l < 0] += 1
        F += str(min(9, math.ceil(n[0] / 12))) + str(min(9, math.ceil(n[1] / 12)))
    e['fundo'] = F
out = dict(id=ID, eixos=[dict(de=e['de'], para=e['para'], d0=round(e['d0']), d1=round(e['d1']), n=len(e['P']), xy=pack(traco(e['P'])), pontes=e['pontes'], trilho=e['trilho'], lombada=e['lombada'], sinal=e['sinal'], patio=e.get('patio'), posto=e.get('posto'), fundo=e['fundo']) for e in eixos], vias=pack(V), ilhas=pack(I), predios=pack(B))
dst = os.path.join(RAIZ, 'src/ouro-app/brasil/dados/cidades'); os.makedirs(dst, exist_ok=True)
s = json.dumps(out, separators=(',', ':')); open(f'{dst}/{ID}.json', 'w').write(s)
ids = sorted(f[:-5] for f in os.listdir(dst) if f.endswith('.json'))
open(f'{dst}/index.ts', 'w').write("/* feito por scripts/brasil/5-cidade.py — vias e prédios: © colaboradores do OpenStreetMap, ODbL 1.0 */\nimport type { Cru } from '../../cidade';\n" + ''.join(f"import {i} from './{i}.json';\n" for i in ids) + "export const CIDADES_REAIS: Record<string, Cru> = { " + ', '.join(ids) + " } as unknown as Record<string, Cru>;\n")
print(ID, 'eixos', [(e['de'], e['para'], len(e['P']) * 10, 'raio', raio(e['P']), e['pontes'], e['trilho']) for e in eixos], 'vias', len(vias), 'pontos', sum(len(v['p']) for v in vias), 'ilhas', len(ilhas), [round(g.area) for g in ilhas], 'predios', len(pr), 'KB', round(len(s) / 1024, 1), 'gz', round(len(gzip.compress(s.encode(), 9)) / 1024, 1))
if os.environ.get('VE'):
    from PIL import Image, ImageDraw
    for n, (cx, cy, r) in enumerate(json.loads(os.environ['VE'])):
        N = 1000; im = Image.new('RGB', (N, N), '#5f7a48'); q = ImageDraw.Draw(im); T = lambda p: ((p[0] - cx + r) / (2 * r) * N, (cy + r - p[1]) / (2 * r) * N); k = N / 2 / r
        C = ['#777', '#999', '#8a8a8a', '#b9b0a0', '#c79c6a']
        for v in sorted(vias, key=lambda v: -v['cl']): q.line([T(p) for p in v['p']], fill=C[v['cl']], width=int(v['w'] * k), joint='curve')
        for e in eixos: q.line([T(p) for p in e['P']], fill='#555', width=int(9.4 * k), joint='curve')
        for g in ilhas: q.polygon([T(p) for p in g.exterior.coords], fill='#4fae3c', outline='white')
        for x, y, g, l, w, t, _ in pr: c, s2 = math.cos(g), math.sin(g); q.polygon([T((x + c * a * l / 2 - s2 * b * w / 2, y + s2 * a * l / 2 + c * b * w / 2)) for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))], fill='#b9a48c')
        for v in vias:
            for e, f in enumerate(v['fim']):
                if f: x, y = T(v['p'][-e]); q.ellipse([x - 6, y - 6, x + 6, y + 6], fill='red' if f == 2 else 'yellow')
        for e, c in zip(eixos, ('#fff', '#ff0', '#0ff', '#f0f')): q.line([T(p) for p in e['P']], fill=c, width=2)
        im.save(f'{os.environ.get("SAI", "/tmp")}/{ID}{n}.png')
