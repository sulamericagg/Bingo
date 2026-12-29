"""MAPA DO BRASIL, passo 2 — liga as cidades pelas rodovias e mede tudo o que a estrada do jogo precisa.
  Lê os .pkl do passo 1 e scripts/brasil/rede.json; grava legs.json (um registro por trecho cidade-cidade).
  O caminho é nosso (busca de menor custo na malha do OpenStreetMap só com vias brasileiras): nunca corta por outro país.
  python 2-rede.py <pasta dos pkl> <rede.json> <estados.geojson> <legs.json>"""
import collections, glob, heapq, json, math, pickle, re, sys, time

D, NET, UF, OUT = sys.argv[1:5]
net = json.load(open(NET))
t0 = time.time()
say = lambda *a: print(round(time.time() - t0), 's', *a, flush=True)
R = 6371000.0
def dist(a, b):
    k = math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * R * math.pi / 180

ways, pos, rivers, towns, tolls = {}, {}, {}, [], []
for f in sorted(glob.glob(D + '/*.pkl')):
    d = pickle.load(open(f, 'rb'))
    pos.update(d['pos'])
    for i, t, n in d['roads']: ways[i] = (t, n)
    for i, t, n in d['rivers']: rivers[i] = (t, n)
    towns += d['towns']; tolls += d['tolls']
say(len(ways), 'vias', len(pos), 'pontos')

# ---- estados (Natural Earth, domínio público) ----
polys = []
for ft in json.load(open(UF))['features']:
    if ft['properties'].get('iso_a2') != 'BR' or not ft['properties'].get('postal'): continue
    g = ft['geometry']
    for p in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]):
        r = p[0]; polys.append((ft['properties']['postal'], min(q[0] for q in r), max(q[0] for q in r), min(q[1] for q in r), max(q[1] for q in r), r))
def inside(x, y, p):
    c = False; j = len(p) - 1
    for i in range(len(p)):
        a, b = p[i], p[j]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]: c = not c
        j = i
    return c
def uf(x, y):
    for s, x0, x1, y0, y1, p in polys:
        if x0 <= x <= x1 and y0 <= y <= y1 and inside(x, y, p): return s
    return ''

# ---- grafo só com cruzamentos ----
COST = {'motorway': .82, 'trunk': 1, 'primary': 1.12, 'secondary': 1.35, 'tertiary': 1.7, 'motorway_link': 1, 'trunk_link': 1.1, 'primary_link': 1.25, 'unclassified': 2.2, 'residential': 2.6}
use = collections.Counter()
for t, n in ways.values():
    for q in n: use[q] += 1
    use[n[0]] += 1; use[n[-1]] += 1
adj = collections.defaultdict(list)
MUD = ('unpaved', 'dirt', 'ground', 'gravel', 'earth', 'compacted', 'sand', 'mud', 'fine_gravel', 'pebblestone')
def ferry(t): return t.get('route') == 'ferry'
for i, (t, n) in ways.items():
    if not ferry(t) and t.get('highway') not in COST: continue
    n = [q for q in n if q in pos]
    c = 6 if ferry(t) else COST[t['highway']] * (1.6 if t.get('surface') in MUD else 1)
    one = t.get('oneway') in ('yes', '1', 'true') or t.get('junction') == 'roundabout' or t.get('highway') == 'motorway' and t.get('oneway') != 'no'
    a = 0; L = 0
    for k in range(1, len(n)):
        L += dist(pos[n[k - 1]], pos[n[k]])
        if use[n[k]] > 1 or k == len(n) - 1:
            adj[n[a]].append((n[k], L * c, L, i, a, k))
            if not one: adj[n[k]].append((n[a], L * c, L, i, k, a))
            a = k; L = 0
nid = {i: [q for q in n if q in pos] for i, (t, n) in ways.items()}
# ilhas soltas não servem: guarda o maior pedaço ligado
comp = {}; big = (0, None); und = collections.defaultdict(list)
for a, l in adj.items():
    for e in l: und[a].append(e[0]); und[e[0]].append(a)
for a in und:
    if a in comp: continue
    st = [a]; comp[a] = a; c = 0
    while st:
        q = st.pop(); c += 1
        for r in und[q]:
            if r not in comp: comp[r] = a; st.append(r)
    if c > big[0]: big = (c, a)
say('grafo', len(adj), 'cruzamentos; maior pedaço', big[0], 'de', len(comp))

grid = collections.defaultdict(list)
kind = {}
for i, (t, n) in ways.items():
    if t.get('highway') in ('motorway', 'trunk', 'primary'):
        for q in (nid[i][0], nid[i][-1]) if nid[i] else ():
            if q in adj and q not in kind: kind[q] = t['highway']; grid[int(pos[q][0] * 10), int(pos[q][1] * 10)].append(q)
sizes = collections.Counter(comp.values())
def snap(p, need=None, r=3):
    """cruzamento de rodovia mais perto da cidade (trunk e motorway valem mais: a viagem passa na frente, não no centro)"""
    best = (1e18, None)
    x, y = int(p[0] * 10), int(p[1] * 10)
    for dx in range(-r, r + 1):
        for dy in range(-r, r + 1):
            for q in grid.get((x + dx, y + dy), ()):
                if need is not None and comp[q] != need: continue
                if need is None and sizes[comp[q]] < 2000: continue
                d = dist(p, pos[q]) + (0 if kind[q] != 'primary' else 9000)
                if d < best[0]: best = (d, q)
    return best[1]

def route(a, b):
    goal = pos[b]
    H = lambda q: dist(pos[q], goal) * .8
    g = {a: 0}; back = {}; h = [(H(a), a)]; done = set()
    while h:
        _, q = heapq.heappop(h)
        if q == b: break
        if q in done: continue
        done.add(q)
        for e in adj[q]:
            c = g[q] + e[1]
            if c < g.get(e[0], 1e18): g[e[0]] = c; back[e[0]] = (q, e); heapq.heappush(h, (c + H(e[0]), e[0]))
    if b not in back: return None
    out = []; q = b
    while q != a: q, e = back[q]; out.append(e)
    return out[::-1]

C = {c[0]: c for c in net['cidades']}
S = {}
for k, c in C.items():
    S[k] = snap((c[3], c[4])); 
    say(c[1], 'entra na rodovia a', round(dist((c[3], c[4]), pos[S[k]]) / 1000, 1), 'km', 'pedaço', sizes[comp[S[k]]])

# rios perto (para dar nome às pontes)
rg = collections.defaultdict(list)
for i, (t, n) in rivers.items():
    for q in n:
        if q in pos: rg[int(pos[q][0] * 50), int(pos[q][1] * 50)].append((q, t['name']))
def river(p):
    b = (700, None); x, y = int(p[0] * 50), int(p[1] * 50)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for q, n in rg.get((x + dx, y + dy), ()):
                d = dist(p, pos[q])
                if d < b[0]: b = (d, n)
    return b[1]

legs = []
for L in net['trechos']:
    a, b = L[0], L[1]; via = L[2] if len(L) > 2 else []
    stops = [S[a]] + [snap(tuple(v)) for v in via] + [S[b]]
    path = []
    for p, q in zip(stops, stops[1:]):
        r = route(p, q)
        if r is None: say('SEM CAMINHO', a, b); break
        path += r
    else:
        pts, refs, br, s = [pos[stops[0]]], [], [], 0
        tn = []; piso = []
        for e in path:
            t = ways[e[3]][0]; n = nid[e[3]]; st = 1 if e[5] > e[4] else -1
            seg = [pos[n[k]] for k in range(e[4] + st, e[5] + st, st)] if e[5] != 0 or st > 0 else [pos[n[k]] for k in range(e[4] - 1, -1, -1)]
            ref = t.get('ref', '').split(';')[0].strip() if t.get('ref') else ''
            two = t.get('oneway') == 'yes' or t.get('highway') == 'motorway'
            chao = 2 if ferry(t) else 1 if t.get('surface') in MUD else 0
            if not piso or piso[-1][1] != chao: piso.append([round(s), chao])
            if not refs or refs[-1][1] != ref or refs[-1][2] != two: refs.append([round(s), ref, two])
            if t.get('bridge') and t['bridge'] != 'no': br.append([round(s), round(s + e[2]), t.get('bridge:name') or t.get('name') or ''])
            if t.get('tunnel') and t['tunnel'] != 'no': tn.append([round(s), round(s + e[2])])
            pts += seg; s += e[2]
        # pontes coladas (várias vias) viram uma; nome do rio mais perto do meio
        cum = [0]
        for p, q in zip(pts, pts[1:]): cum.append(cum[-1] + dist(p, q))
        def at(x):
            lo, hi = 0, len(cum) - 1
            while hi - lo > 1:
                m = (lo + hi) // 2
                if cum[m] <= x: lo = m
                else: hi = m
            f = (x - cum[lo]) / max(1e-6, cum[hi] - cum[lo]); return (pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f)
        B = []
        for q in br:
            if B and q[0] - B[-1][1] < 40: B[-1][1] = q[1]; B[-1][2] = B[-1][2] or q[2]
            else: B.append(list(q))
        B = [[q[0], q[1], q[2], river(at((q[0] + q[1]) / 2)) or ''] for q in B if q[1] - q[0] >= 40]
        B = [q for q in B if q[3] or q[1] - q[0] > 150]
        # cidades na frente das quais a rodovia passa
        fine = {}
        for i, p in enumerate(pts): fine.setdefault((int(p[0] * 20), int(p[1] * 20)), []).append(i)
        T = []
        for nm, pl, pop, x, y in towns:
            if pl == 'village': continue
            bst = (6500, 0)
            for dx in (-1, 0, 1, 2, -2):
                for dy in (-1, 0, 1, 2, -2):
                    for i in fine.get((int(x * 20) + dx, int(y * 20) + dy), ()):
                        d = dist((x, y), pts[i])
                        if d < bst[0]: bst = (d, i)
            if bst[0] >= 6500: continue
            i = bst[1]; p, q = pts[max(0, i - 3)], pts[min(len(pts) - 1, i + 3)]
            side = 1 if (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) > 0 else -1
            try: pop = int(re.sub(r'\D', '', pop or '') or 0)
            except ValueError: pop = 0
            T.append([round(cum[i]), nm, side, round(bst[0]), pop, pl])
        T.sort()
        P = []
        for x, y in tolls:
            for i in fine.get((int(x * 20), int(y * 20)), ()):
                if dist((x, y), pts[i]) < 60 and (not P or all(abs(cum[i] - w) > 1500 for w in P)): P.append(round(cum[i]))
        U = []
        for x in range(0, int(s) + 1, 1000):
            u = uf(*at(min(x, s - 1)))
            if u and (not U or U[-1][1] != u): U.append([x, u])
        legs.append({'a': a, 'b': b, 'm': round(s), 'pts': [[round(p[0], 6), round(p[1], 6)] for p in pts], 'refs': refs, 'pontes': B, 'tuneis': tn, 'piso': piso, 'cidades': T, 'pedagios': sorted(P), 'uf': U})
        say(a, b, round(s / 1000), 'km', len(pts), 'pts', len(B), 'pontes', len(T), 'cidades', ' '.join(u[1] for u in U), '| barro', round(sum((piso[i + 1][0] if i + 1 < len(piso) else s) - q[0] for i, q in enumerate(piso) if q[1] == 1) / 1000), 'balsa', [round(((piso[i + 1][0] if i + 1 < len(piso) else s) - q[0]) / 1000, 1) for i, q in enumerate(piso) if q[1] == 2], '|', ' '.join(dict.fromkeys(r[1] for r in refs if r[1]))[:110])
json.dump(legs, open(OUT, 'w'))
say('total', round(sum(l['m'] for l in legs) / 1000), 'km')
