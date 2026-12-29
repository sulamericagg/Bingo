"""MAPA DO BRASIL, passo 4 — refaz só a lista de biomas do arquivo pronto (sem baixar altitude de novo).
  python 4-bioma.py <biomas.json> <rede.json do jogo>"""
import base64, json, sys
BIO, REDE = sys.argv[1:3]
bio = json.load(open(BIO)); bio.pop('nota')
rede = json.load(open(REDE))
def inside(x, y, p):
    c = False
    for i in range(len(p)):
        (x0, y0), (x1, y1) = p[i - 1], p[i]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0: c = not c
    return c
def le(b, i, n):
    o = []; v = 0
    for _ in range(n):
        k = 0; r = 0
        while True:
            c = b[i]; i += 1; k |= (c & 127) << r; r += 7
            if c < 128: break
        v += (k >> 1) ^ -(k & 1); o.append(v * 1e-5)
    return o, i
for t in rede['trechos']:
    b = base64.b64decode(t['xy']); lon, i = le(b, 0, t['n']); lat, i = le(b, i, t['n'])
    import math
    d = [0.0]
    for k in range(1, len(lon)): d.append(d[-1] + math.hypot((lon[k] - lon[k - 1]) * math.cos(math.radians(lat[k])), lat[k] - lat[k - 1]) * 111194.93)
    e = t['m'] / d[-1]; C = []; k = 1
    for m in range(0, t['m'], 1000):
        while k < len(d) - 1 and d[k] * e < m: k += 1
        f = min(1, max(0, (m / e - d[k - 1]) / max(1e-6, d[k] - d[k - 1])))
        x = lon[k - 1] + (lon[k] - lon[k - 1]) * f; y = lat[k - 1] + (lat[k] - lat[k - 1]) * f
        b = next(q for q, v in bio.items() if inside(x, y, v)).split(':')[0]
        if not C or C[-1][1] != b: C.append([m, b])
    # bioma que dura menos de 6 km é risco do contorno, não paisagem
    i = 0
    while i < len(C) and len(C) > 1:
        fim = C[i + 1][0] if i + 1 < len(C) else t['m']
        if fim - C[i][0] < 6000: C.pop(i); i = 0
        else: i += 1
    if C[0][0]: C[0][0] = 0
    C = [c for j, c in enumerate(C) if j == 0 or C[j - 1][1] != c[1]]
    if C != t['bio']: print(t['a'], t['b'], t['bio'], '->', C)
    t['bio'] = C
json.dump(rede, open(REDE, 'w'), ensure_ascii=False, separators=(',', ':'))
