"""MAPA DO BRASIL, passo 3 — altitude, relevo dos lados, bioma e arquivo compacto que vai dentro do aplicativo.
  Altitude: ladrilhos Terrain Tiles (formato terrarium, https://registry.opendata.aws/terrain-tiles/), guardados em <cache>.
  python 3-monta.py <legs.json> <rede.json> <biomas.json> <cache> <estados.geojson> <saida.json>"""
import base64, concurrent.futures as cf, functools, json, math, os, re, sys, urllib.request
import numpy as np
import shapely
from PIL import Image
from shapely.geometry import shape

LEGS, NET, BIO, CACHE, NE, OUT = sys.argv[1:7]
Z = 11
legs = json.load(open(LEGS)); net = json.load(open(NET)); bio = json.load(open(BIO)); bio.pop('nota')
os.makedirs(CACHE, exist_ok=True)
def tile(lon, lat):
    n = 2 ** Z; x = (lon + 180) / 360 * n; r = math.radians(lat)
    return x, (1 - math.asinh(math.tan(r)) / math.pi) / 2 * n
def dist(a, b):
    k = math.cos(math.radians((a[1] + b[1]) / 2)); return math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111194.93
def inside(x, y, p):
    c = False; j = len(p) - 1
    for i in range(len(p)):
        a, b = p[i], p[j]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]: c = not c
        j = i
    return c
def along(pts, step):
    """pontos a cada `step` m, com o rumo"""
    out = []; s = 0; nxt = 0
    for a, b in zip(pts, pts[1:]):
        d = dist(a, b)
        while nxt <= s + d and d > 0:
            f = (nxt - s) / d; k = math.cos(math.radians(a[1])); dx = (b[0] - a[0]) * k; dy = b[1] - a[1]; q = math.hypot(dx, dy) or 1
            out.append((a[0] + (b[0] - a[0]) * f, a[1] + dy * f, dx / q, dy / q)); nxt += step
        s += d
    return out
SIDE = [450, 1500]
def off(p, lat):  # + = esquerda
    k = math.cos(math.radians(p[1])); return p[0] - p[3] * lat / 111194.93 / k, p[1] + p[2] * lat / 111194.93
A = [along(l['pts'], 250) for l in legs]
need = set()
for a in A:
    for i, p in enumerate(a):
        for w in ([0] if i % 4 else [0, *SIDE, *[-q for q in SIDE]]):
            x, y = tile(*off(p, w)); need.add((int(x), int(y)))
print(len(need), 'ladrilhos', flush=True)
def get(t):
    f = f'{CACHE}/{t[0]}_{t[1]}.png'
    if not os.path.exists(f):
        for k in range(4):
            try:
                b = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{t[0]}/{t[1]}.png', timeout=30).read(); open(f + '.p', 'wb').write(b); os.replace(f + '.p', f); break
            except Exception:
                if k == 3: raise
# os ladrilhos ficam guardados: se cair no meio, rodar de novo continua de onde parou
with cf.ThreadPoolExecutor(12) as ex:
    for i, _ in enumerate(ex.map(get, sorted(need))):
        if i % 500 == 0: print('ladrilho', i, flush=True)
@functools.lru_cache(400)
def grade(x, y):
    q = np.asarray(Image.open(f'{CACHE}/{x}_{y}.png').convert('RGB')).astype(np.float32)
    return q[..., 0] * 256 + q[..., 1] + q[..., 2] / 256 - 32768
def h(lon, lat):
    x, y = tile(lon, lat); t = grade(int(x), int(y))
    u = max(0, min(255, (x % 1) * 256 - .5)); v = max(0, min(255, (y % 1) * 256 - .5)); i, j = int(u), int(v); i1, j1 = min(255, i + 1), min(255, j + 1); u -= i; v -= j
    return float((t[j, i] * (1 - u) + t[j, i1] * u) * (1 - v) + (t[j1, i] * (1 - u) + t[j1, i1] * u) * v)

def dp(p, tol):
    """Douglas-Peucker em metros"""
    kx = 111194.93 * math.cos(math.radians(p[0][1])); q = np.array([[a[0] * kx, a[1] * 111194.93] for a in p])
    keep = np.zeros(len(p), bool); keep[0] = keep[-1] = True; st = [(0, len(p) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        v = q[b] - q[a]; L = np.hypot(*v); w = q[a + 1:b] - q[a]
        d = np.abs(v[0] * w[:, 1] - v[1] * w[:, 0]) / L if L > 1 else np.hypot(w[:, 0], w[:, 1])
        i = int(np.argmax(d))
        if d[i] > tol: keep[a + 1 + i] = True; st += [(a, a + 1 + i), (a + 1 + i, b)]
    return [p[i] for i in range(len(p)) if keep[i]]
def var(v):
    o = bytearray()
    for x in v:
        x = (x << 1) ^ (x >> 63)
        while x > 127: o.append(x & 127 | 128); x >>= 7
        o.append(x)
    return base64.b64encode(bytes(o)).decode()
def delta(v): return [v[0]] + [b - a for a, b in zip(v, v[1:])]

out = []; npt = 0
for l, a in zip(legs, A):
    p = l['pts']; s = [p[0]]
    # em blocos: a projeção local não entorta
    for i in range(0, len(p) - 1, 1500): s += dp(p[i:i + 1501], 3.5)[1:]
    npt += len(s)
    z = np.array([h(q[0], q[1]) for q in a])
    # copa de árvore e corte de estrada: mediana curta e depois média
    m = np.array([np.median(z[max(0, i - 2):i + 3]) for i in range(len(z))]); z = np.convolve(np.pad(m, 2, 'edge'), [.1, .2, .4, .2, .1], 'valid')
    # rampa máxima de rodovia: 7%
    for _ in range(60):
        d = np.diff(z); e = np.clip(np.abs(d) - 17.5, 0, None) * np.sign(d) / 2
        if not len(e) or np.abs(e).max() < .05: break
        z[:-1] += e; z[1:] -= e
    lado = []
    for i in range(0, len(a), 4):
        for w in (SIDE[1], SIDE[0], -SIDE[0], -SIDE[1]): lado.append(int(max(-127, min(127, round((h(*off(a[i], w)) - z[i]) / 3)))))
    B = []
    for i in range(0, len(a), 4):
        b = next(k for k, v in bio.items() if inside(a[i][0], a[i][1], v)).split(':')[0]
        if not B or B[-1][1] != b: B.append([i * 250, b])
    # bioma que dura menos de 6 km é risco do contorno, não paisagem
    C = []
    for i, q in enumerate(B):
        e = B[i + 1][0] if i + 1 < len(B) else l['m']
        if C and (e - q[0] < 6000 or C[-1][1] == q[1]): continue
        C.append(q)
    # divisa que vai e volta em poucos km (rodovia colada na linha do mapa) não é divisa
    U = []
    for i, q in enumerate(l['uf']):
        e = l['uf'][i + 1][0] if i + 1 < len(l['uf']) else l['m']
        if U and (e - q[0] < 25000 and i + 1 < len(l['uf']) or U[-1][1] == q[1]): continue
        U.append(q)
    r = []
    for i, q in enumerate(l['refs']):
        e = l['refs'][i + 1][0] if i + 1 < len(l['refs']) else l['m']; m = re.search(r'\b(BR)\W?(\d{3})', q[1]) or re.search(r'\b([A-Z]{2,3})\W(\d{2,3})', q[1]); q = [q[0], f'{m[1]}-{m[2]}' if m else '', int(q[2])]
        if r and (not q[1] or e - q[0] < 1500): q = [q[0], r[-1][1], r[-1][2]]
        if not r or r[-1][1:] != q[1:]: r.append(q)
    out.append({'a': l['a'], 'b': l['b'], 'm': l['m'], 'n': len(s), 'xy': var(delta([round(q[0] * 1e5) for q in s]) + delta([round(q[1] * 1e5) for q in s])), 'z': var(delta([round(float(v) * 2) for v in z])), 'lado': base64.b64encode(np.array(lado, np.int8).tobytes()).decode(),
        'br': r, 'pontes': [[q[0], q[1], q[3] or q[2]] for q in l['pontes']], 'piso': l['piso'], 'cid': [t[:5] for t in l['cidades'] if t[5] == 'city' or t[3] < 4500], 'ped': l['pedagios'], 'uf': U, 'bio': C})
    print(l['a'], l['b'], round(l['m'] / 1000), 'km', len(s), 'pts alt', round(float(z.min())), round(float(z.max())), ' '.join(q[1] for q in C), flush=True)
# desenho do Brasil: contorno e divisas (Natural Earth, domínio público)
S = {f['properties']['postal']: shape(f['geometry']) for f in json.load(open(NE))['features'] if f['properties'].get('iso_a2') == 'BR' and f['properties'].get('postal')}
def ring(g):
    r = []
    for p in (g.geoms if g.geom_type == 'MultiPolygon' else [g]):
        if p.area < .03: continue
        c = list(p.exterior.coords); r.append(var(delta([round(q[0] * 100) for q in c]) + delta([round(q[1] * 100) for q in c])))
    return r
uf = {k: ring(g) for k, g in zip(S, shapely.coverage_simplify(list(S.values()), .06))}
json.dump({'v': 1, 'fonte': 'Rodovias (c) colaboradores do OpenStreetMap, ODbL 1.0', 'cidades': net['cidades'], 'balsas': net['balsas'], 'trechos': out, 'uf': uf}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print(npt, 'pontos', os.path.getsize(OUT) // 1024, 'KB')
