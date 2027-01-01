#!/usr/bin/env python3
"""Confere um .zip do ChoccoFun Estudio e transforma em cena que o jogo toca.
  python3 tools/cena_importa.py cena.zip                     so confere e mostra o resumo
  python3 tools/cena_importa.py cena.zip --saida PASTA       grava PASTA/<id>/cena.json e os audios
      --mp3    audios em mp3 (precisa do ffmpeg)      --guia   grava tambem videos do rosto, pontos e fotos em PASTA/<id>/guia
      --fps N  amostras de camera por segundo (30)    --por-cima   aceita uma pasta de saida que ja existe
O zip e tratado como arquivo de estranho: nada e extraido pelo nome que esta la dentro, tudo tem limite de tamanho.
Formato em estudio/FORMATO.md; quem toca o resultado e estudio/js/toca_cena.js."""
import argparse, json, math, os, re, shutil, struct, subprocess, sys, tempfile, zipfile, zlib
FORMATO, VERSAO = 'choccofun-estudio', 1
CAMINHO = re.compile(r'(cameras|audios|videos|rostos|fotos)/[a-z0-9]{4,24}\.(json|bin|webm|mp4|m4a|mp3|ogg|wav|jpg|png|webp)', re.A)
ID = re.compile(r'[a-z0-9]{4,24}', re.A); ALVO = re.compile(r'[a-z0-9_]{1,24}', re.A); MB = 1 << 20
MAX_ZIP, MAX_TOTAL, MAX_ITENS = 4096*MB, 4096*MB, 20000
MAX = {'projeto': 60*MB, 'cameras': 60*MB, 'audios': 300*MB, 'videos': 1500*MB, 'rostos': 1500*MB, 'fotos': 40*MB}
EXT = {'cameras': {'json'}, 'audios': {'webm', 'mp4', 'm4a', 'mp3', 'ogg', 'wav'}, 'videos': {'webm', 'mp4'}, 'rostos': {'json', 'bin'}, 'fotos': {'jpg', 'png', 'webp'}}
QUEM = {'protagonista', 'fundador', 'esposa', 'filho', 'guia', 'comprador', 'outro', 'cacau', 'chiclete', 'wafer'}
ACOES = {'texto', 'abre', 'fecha', 'apaga', 'acende', 'pisca', 'fumaca', 'treme', 'move'}; JEITOS = {'suave', 'andar', 'correr', 'seco'}; MAOS = {'solta', 'aberta', 'fechada', 'aponta'}
class Ruim(Exception): pass
def exige(c, m):
    if not c: raise Ruim(m)

# ---------------------------------------------------------------- zip
class Pacote:
    def __init__(s, caminho):
        exige(os.path.isfile(caminho), 'arquivo nao encontrado'); exige(os.path.getsize(caminho) <= MAX_ZIP, 'zip grande demais')
        try: s.z = zipfile.ZipFile(caminho)
        except (zipfile.BadZipFile, OSError, ValueError, struct.error, NotImplementedError) as e: raise Ruim('nao e um zip valido: %s' % e)
        l = s.z.infolist(); exige(len(l) <= MAX_ITENS, 'itens demais no zip'); s.i = {}; s.fora = []; total = 0
        for i in l:
            n = i.orig_filename  # o nome cru, antes de qualquer arrumacao do Python
            if n != i.filename or not (n == 'projeto.json' or CAMINHO.fullmatch(n)) or (n != 'projeto.json' and n.rsplit('.', 1)[1] not in EXT[n.split('/')[0]]): s.fora.append(n); continue
            exige(n not in s.i, 'item repetido: %s' % n); exige(not i.flag_bits & 1, 'zip com senha'); exige(i.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED), 'compressao nao aceita'); exige(i.file_size <= s.teto(n), 'item grande demais: %s' % n); total += i.file_size; exige(total <= MAX_TOTAL, 'conteudo grande demais'); s.i[n] = i
        exige('projeto.json' in s.i, 'falta projeto.json')
    @staticmethod
    def teto(n): return MAX['projeto' if n == 'projeto.json' else n.split('/')[0]]
    def copia(s, n, destino):
        """grava aos pedacos contando o que sai de verdade, sem confiar no tamanho escrito no zip"""
        exige(n in s.i, 'falta no zip: %s' % n); lido = 0
        try:
            with s.z.open(s.i[n]) as f:
                while True:
                    b = f.read(MB)
                    if not b: break
                    lido += len(b); exige(lido <= s.teto(n), 'item grande demais: %s' % n); destino.write(b)
        except (zipfile.BadZipFile, EOFError, OSError, ValueError, zlib.error, NotImplementedError, RuntimeError) as e: raise Ruim('%s esta quebrado: %s' % (n, e))
    def json(s, n):
        with tempfile.SpooledTemporaryFile(8*MB) as t:
            s.copia(n, t); t.seek(0)
            def nao(x): raise ValueError('numero invalido ' + x)
            try: return json.loads(t.read().decode('utf-8'), parse_constant=nao)
            except (ValueError, RecursionError) as e: raise Ruim('%s nao e um JSON valido: %s' % (n, str(e)[:120]))

# ---------------------------------------------------------------- conferencia
def num(v, a=-1e4, b=1e4, d=0.0):
    if isinstance(v, bool) or not isinstance(v, (int, float)): return d
    try: v = float(v)
    except OverflowError: return d
    return min(b, max(a, v)) if math.isfinite(v) else d
def txt(v, n=200): return re.sub(r'[\x00-\x08\x0b-\x1f\x7f]', '', v)[:n] if isinstance(v, str) else ''
def um(v, c, d): return v if isinstance(v, str) and v in c else d
def ident(v, o): exige(isinstance(v, str) and ID.fullmatch(v), 'id invalido em %s' % o); return v
def lista(v, n, o): v = [] if v is None else v; exige(isinstance(v, list) and len(v) <= n and all(isinstance(x, dict) for x in v), 'lista invalida: %s' % o); return v
def obj(v): return v if isinstance(v, dict) else {}
def v3(v): return [num(x) for x in v] if isinstance(v, list) and len(v) == 3 else None
def T(v): return round(num(v, 0, 7200), 4)
def D(v): return round(num(v, .05, 7200, 1), 4)
def arq(v, pasta): return v if isinstance(v, str) and CAMINHO.fullmatch(v) and v.startswith(pasta + '/') and v.rsplit('.', 1)[1] in EXT[pasta] else None
def quat(v):
    if not (isinstance(v, list) and len(v) == 4): return None
    w = [num(x, -1, 1) for x in v]; n = math.sqrt(sum(x*x for x in w)); return [round(x/n, 5) for x in w] if n > .5 else None
def pose(p):
    p = obj(p); q = {}
    for k, v in list(obj(p.get('q')).items())[:40]:
        w = quat(v)
        if re.fullmatch(r'[a-zA-Z]{2,14}', k) and w: q[k] = w
    return {'q': q, 'qd': [min(2, max(-2, x)) for x in (v3(p.get('qd')) or [0, 0, 0])], 'mE': um(p.get('mE'), MAOS, 'solta'), 'mD': um(p.get('mD'), MAOS, 'solta')}

# ---------------------------------------------------------------- camera (mesma conta de suaviza() e amostra() em toca_cena.js)
def amostras(j, n):
    l = obj(j).get('amostras'); exige(isinstance(l, list) and 2 <= len(l) <= 400000, 'camera sem amostras: %s' % n); o = []; ult = -1.0
    for a in l:
        exige(isinstance(a, list) and len(a) == 9, 'amostra invalida em %s' % n); q = quat(a[4:8]); exige(q, 'giro invalido em %s' % n); t = num(a[0], 0, 7200)
        if t <= ult: continue
        ult = t; o.append([t] + [num(x) for x in a[1:4]] + q + [num(a[8], 5, 120, 46)])
    exige(len(o) >= 2, 'camera curta demais: %s' % n); return o
def suaviza(am, s):
    if not s > 0 or len(am) < 3: return am
    sg = .03+s*.32; R = sg*2.4; o = []; i0 = 0; t0, t1 = am[0][0], am[-1][0]
    for q0 in am:
        t = q0[0]; r = min(R, t-t0+1e-6, t1-t+1e-6)
        while am[i0][0] < t-R: i0 += 1
        w = 0.0; a = [0.0]*9; j = i0
        while j < len(am) and am[j][0] <= t+r:
            b = am[j]; j += 1; d = b[0]-t
            if d < -r: continue
            k = math.exp(-d*d/(2*sg*sg)); w += k; g = -k if sum(b[m]*q0[m] for m in range(4, 8)) < 0 else k
            for m in (1, 2, 3, 8): a[m] += b[m]*k
            for m in range(4, 8): a[m] += b[m]*g
        a = [x/w for x in a]; n = math.sqrt(sum(x*x for x in a[4:8])) or 1; a[4:8] = [x/n for x in a[4:8]]; a[0] = t; o.append(a)
    return o
def slerp(a, b, k):
    c = sum(x*y for x, y in zip(a, b)); s = 1
    if c < 0: c, s = -c, -1
    if c > .9995: p, q = 1-k, k
    else: o = math.acos(c); i = math.sin(o); p, q = math.sin((1-k)*o)/i, math.sin(k*o)/i
    r = [x*p+y*q*s for x, y in zip(a, b)]; n = math.sqrt(sum(x*x for x in r)) or 1; return [x/n for x in r]
def em(am, t, i=0):
    while i+1 < len(am) and am[i+1][0] <= t: i += 1
    a = am[i]
    if i+1 >= len(am) or t <= a[0]: return a[1:], i
    b = am[i+1]; k = (t-a[0])/max(1e-6, b[0]-a[0]); return [x+(y-x)*k for x, y in zip(a[1:4], b[1:4])]+slerp(a[4:8], b[4:8], k)+[a[8]+(b[8]-a[8])*k], i
def assa(am, entra, dur, fps):
    n = max(1, math.ceil(dur*fps)); exige(n <= 400000, 'plano comprido demais'); i = 0; o = []
    for k in range(n+1):
        t = min(dur, k/fps); s, i = em(am, entra+t, i); o.append([round(t, 4)]+[round(x, 4) for x in s[:3]]+[round(x, 5) for x in s[3:7]]+[round(s[7], 2)])
    return o
def rosto(j, n):
    j = obj(j); c, t, b, r, p = (j.get(k) for k in ('canais', 't', 'b', 'r', 'p')); exige(all(isinstance(x, list) for x in (c, t, b, r)) and len(c) <= 80 and len(t) <= 200000 and len(t) == len(b) == len(r), 'rosto invalido: %s' % n); exige(all(isinstance(x, str) and re.fullmatch(r'[a-zA-Z_]{1,40}', x) for x in c), 'canais invalidos: %s' % n); exige(all(isinstance(x, list) and len(x) == len(c) for x in b), 'medidas invalidas: %s' % n)
    o = {'canais': c, 't': [T(x) for x in t], 'b': [[round(num(x, 0, 1), 3) for x in l] for l in b], 'r': [quat(x) or [0, 0, 0, 1] for x in r]}; exige(all(x <= y for x, y in zip(o['t'], o['t'][1:])), 'tempos fora de ordem: %s' % n)
    if isinstance(p, list) and len(p) == len(t): o['p'] = [v3(x) or [0, 0, 0] for x in p]
    return o

# ---------------------------------------------------------------- converte
def converte(pk, fps=30):
    """devolve (cena, [(item do zip, nome de saida, tipo)], avisos)"""
    b = pk.json('projeto.json'); exige(isinstance(b, dict) and b.get('formato') == FORMATO, 'nao e um projeto do Estudio'); v = b.get('versao'); exige(isinstance(v, int) and not isinstance(v, bool) and 1 <= v <= VERSAO, 'versao %r nao aceita por esta ferramenta' % (v,)); av = []; copia = []
    if pk.fora: av.append('%d itens com nome fora do padrao foram ignorados' % len(pk.fora))
    pa = obj(b.get('palco')); c = {'formato': 'choccofun-cena', 'versao': 1, 'id': ident(b.get('id'), 'projeto'), 'titulo': txt(b.get('titulo'), 80), 'momento': txt(b.get('momento'), 80), 'obs': txt(b.get('obs'), 20000)}
    c['palco'] = {'id': pa['id'] if isinstance(pa.get('id'), str) and re.fullmatch(r'[a-zA-Z]{1,20}', pa['id']) else 'vazio', 'lampadas': num(pa.get('lampadas'), 0, 1.5, 1), 'ceu': num(pa.get('ceu'), 0, 1.5, 1), 'lanterna': pa.get('lanterna') is True, 'claridade': num(pa.get('claridade'), .3, 3, 1)}
    tem = lambda n: n if n in pk.i else None
    def guia(n):
        if n and n in pk.i: copia.append((n, 'guia/' + n.replace('/', '_'), 'guia')); return 'guia/' + n.replace('/', '_')
    c['objetos'] = [{'id': ident(o.get('id'), 'objetos'), 'tipo': um(o.get('tipo'), {'caixa', 'foto'}, 'caixa'), 'nome': txt(o.get('nome'), 60), **{k: num(o.get(k)) for k in 'xyz'}, **{k: num(o.get(k), .02, 60, 1) for k in 'lch'}, 'a': num(o.get('a'), -50, 50), 'cor': o['cor'] if isinstance(o.get('cor'), str) and re.fullmatch(r'#[0-9a-fA-F]{6}', o['cor']) else '#8a7f70', 'foto': guia(arq(o.get('arquivo'), 'fotos'))} for o in lista(b.get('objetos'), 200, 'objetos')]
    c['elenco'] = []
    for a in lista(b.get('elenco'), 40, 'elenco'):
        ch = sorted(({'t': T(k.get('t')), **{x: num(k.get(x)) for x in 'xyz'}, 'a': num(k.get('a'), -100, 100), 'jeito': um(k.get('jeito'), JEITOS, 'suave'), 'pose': pose(k.get('pose')), 'olhar': v3(k.get('olhar'))} for k in lista(a.get('chaves'), 5000, 'quadros')), key=lambda k: k['t'])
        if ch: c['elenco'].append({'id': ident(a.get('id'), 'elenco'), 'quem': um(a.get('quem'), QUEM, 'outro'), 'rosto': um(a.get('rosto'), {'video', 'boneco'}, 'video'), 'chaves': ch})
    at = {a['id'] for a in c['elenco']}; c['planos'] = []
    for p in lista(b.get('planos'), 500, 'planos'):
        tm = lista(p.get('tomadas'), 60, 'tomadas')
        if not tm: continue
        t = next((t for t in tm if t.get('id') == p.get('tomada')), tm[0]); n = arq(t.get('arquivo'), 'cameras')
        if not n or not tem(n): av.append('plano "%s" ficou de fora: falta a camera' % txt(p.get('nome'), 60)); continue
        am = suaviza(amostras(pk.json(n), n), num(t.get('suave'), 0, 1, .3)); ent, d = T(p.get('entra')), D(p.get('dur'))
        c['planos'].append({'id': ident(p.get('id'), 'planos'), 'nome': txt(p.get('nome'), 60), 'ini': T(p.get('ini')), 'dur': d, 'modo': txt(t.get('modo'), 20), 'camera': assa(am, ent, d, fps)})
    c['planos'].sort(key=lambda p: p['ini'])
    for p, q in zip(c['planos'], c['planos'][1:]):
        if q['ini'] < p['ini']+p['dur']-.02: av.append('os planos "%s" e "%s" se cruzam; vale o primeiro' % (p['nome'], q['nome']))
    caps = {ident(x.get('id'), 'capturas'): x for x in lista(b.get('capturas'), 2000, 'capturas')}; c['falas'] = []; c['capturas'] = {}
    for f in lista(b.get('falas'), 2000, 'falas'):
        g = {'id': ident(f.get('id'), 'falas'), 'quem': um(f.get('quem'), QUEM, 'outro'), 'ator': f['ator'] if isinstance(f.get('ator'), str) and f['ator'] in at else None, 'texto': txt(f.get('texto'), 1000), 'ini': T(f.get('ini')), 'dur': D(f.get('dur')), 'entra': T(f.get('entra')), 'porcima': f.get('porcima') is True, 'captura': None}; k = f.get('captura')
        if isinstance(k, str) and k in caps:
            g['captura'] = k
            if k not in c['capturas']:
                x = caps[k]; vo = obj(x.get('volume')); s = {'uso': um(x.get('uso'), {'guia', 'final'}, 'guia'), 'dur': D(x.get('dur')), 'ajuste': num(x.get('ajuste'), -500, 500), 'audio': None, 'rosto': None, 'volume': {'fps': num(vo.get('fps'), 1, 120, 30), 'v': [round(num(y, 0, 1), 3) for y in vo['v'][:250000]]} if isinstance(vo.get('v'), list) else None}
                n = arq(x.get('audio'), 'audios')
                if n and tem(n): s['audio'] = k + '.' + n.rsplit('.', 1)[1]; copia.append((n, s['audio'], 'audio'))
                else: av.append('falta o audio da fala "%s"' % g['texto'][:40])
                n = arq(x.get('rosto'), 'rostos')
                if n and tem(n) and n.endswith('.json'): s['rosto'] = rosto(pk.json(n), n)
                for z, pasta in (('video', 'videos'), ('pontos', 'rostos'), ('quadros', 'rostos')): s['guia_'+z] = guia(arq(x.get(z), pasta))
                c['capturas'][k] = s
        else: av.append('fala sem voz: "%s"' % g['texto'][:40])
        c['falas'].append(g)
    c['falas'].sort(key=lambda f: f['ini']); so = [f for f in c['falas'] if not f['porcima']]
    for f, g in zip(so, so[1:]):
        if g['ini'] < f['ini']+f['dur']-.02: av.append('duas vozes ao mesmo tempo aos %.1f s' % g['ini'])
    c['legendas'] = sorted(({'id': ident(l.get('id'), 'legendas'), 'quem': um(l.get('quem'), QUEM, 'outro'), 'texto': txt(l.get('texto'), 300), 'ini': T(l.get('ini')), 'dur': D(l.get('dur'))} for l in lista(b.get('legendas'), 4000, 'legendas')), key=lambda l: l['ini'])
    c['eventos'] = sorted(({'id': ident(e.get('id'), 'eventos'), 't': T(e.get('t')), 'dur': D(e.get('dur')), 'acao': um(e.get('acao'), ACOES, 'texto'), 'texto': txt(e.get('texto'), 200), 'pos': v3(e.get('pos')), 'alvo': e['alvo'] if isinstance(e.get('alvo'), str) and ALVO.fullmatch(e['alvo']) else None, 'para': v3(e.get('para')), 'som': e['som'] if isinstance(e.get('som'), str) and re.fullmatch(r'[a-z0-9_]{0,24}', e['som']) else '', 'forca': num(e.get('forca'), 0, 1, .5)} for e in lista(b.get('eventos'), 2000, 'eventos')), key=lambda e: e['t'])
    c['notas'] = sorted(({'t': T(n.get('t')), 'texto': txt(n.get('texto'), 2000)} for n in lista(b.get('notas'), 2000, 'notas')), key=lambda n: n['t'])
    c['dur'] = round(max([0.0]+[x['ini']+x['dur'] for l in ('planos', 'falas', 'legendas') for x in c[l]]+[e['t']+e['dur'] for e in c['eventos']]+[k['t'] for a in c['elenco'] for k in a['chaves']]), 4); return c, copia, av
MAGIA = {'webm': (0, b'\x1aE\xdf\xa3'), 'ogg': (0, b'OggS'), 'wav': (0, b'RIFF'), 'mp4': (4, b'ftyp'), 'm4a': (4, b'ftyp')}; DEMUX = {'webm': 'matroska', 'ogg': 'ogg', 'wav': 'wav', 'mp4': 'mov', 'm4a': 'mov', 'mp3': 'mp3'}
def mp3(de, para, ext):
    """o formato vem forcado e o ffmpeg so pode ler arquivo: um audio malicioso nao consegue abrir rede nem lista"""
    try: r = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-protocol_whitelist', 'file', '-f', DEMUX[ext], '-i', 'file:' + de, '-map', '0:a:0', '-vn', '-map_metadata', '-1', '-ac', '1', '-ar', '48000', '-b:a', '128k', '-f', 'mp3', 'file:' + para], capture_output=True, timeout=300)
    except FileNotFoundError: raise Ruim('--mp3 precisa do ffmpeg instalado')
    except subprocess.TimeoutExpired: raise Ruim('o audio demorou demais para converter')
    exige(r.returncode == 0, 'audio nao converteu: %s' % r.stderr.decode('utf-8', 'replace')[:200])
def grava(pk, cena, copia, saida, em_mp3=False, com_guia=False, por_cima=False):
    alvo = os.path.join(os.path.abspath(saida), cena['id']); exige(not os.path.islink(alvo), 'a pasta de saida e um atalho'); exige(por_cima or not os.path.exists(alvo), 'ja existe: %s (use --por-cima)' % alvo); os.makedirs(saida, exist_ok=True); tmp = tempfile.mkdtemp(prefix='.cena_', dir=saida)
    try:
        for n, nome, tipo in copia:
            if tipo == 'guia' and not com_guia: continue
            d = os.path.join(tmp, *nome.split('/')); os.makedirs(os.path.dirname(d), exist_ok=True)
            with open(d, 'wb') as f: pk.copia(n, f)
            if tipo == 'audio':
                ext = nome.rsplit('.', 1)[1]
                with open(d, 'rb') as f: h = f.read(16)
                exige(h[MAGIA[ext][0]:].startswith(MAGIA[ext][1]) if ext in MAGIA else h[:3] == b'ID3' or h[:1] == b'\xff', 'audio com conteudo diferente do nome: %s' % n)
                if em_mp3 and ext != 'mp3':
                    novo = nome.rsplit('.', 1)[0] + '.mp3'; mp3(d, os.path.join(tmp, novo), ext); os.remove(d)
                    for x in cena['capturas'].values():
                        if x['audio'] == nome: x['audio'] = novo
        if not com_guia:
            for x in cena['capturas'].values():
                for k in ('guia_video', 'guia_pontos', 'guia_quadros'): x.pop(k, None)
            for o in cena['objetos']: o['foto'] = None
        with open(os.path.join(tmp, 'cena.json'), 'w', encoding='utf-8') as f: json.dump(cena, f, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
        os.chmod(tmp, 0o755)
        if os.path.exists(alvo): exige(os.path.isfile(os.path.join(alvo, 'cena.json')), 'a pasta que existe nao e de uma cena: %s' % alvo); shutil.rmtree(alvo)
        os.rename(tmp, alvo)
    except BaseException: shutil.rmtree(tmp, ignore_errors=True); raise
    return alvo
def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('zip'); a.add_argument('--saida'); a.add_argument('--mp3', action='store_true'); a.add_argument('--guia', action='store_true'); a.add_argument('--fps', type=int, default=30); a.add_argument('--por-cima', action='store_true'); o = a.parse_args()
    try:
        exige(5 <= o.fps <= 120, 'fps entre 5 e 120'); pk = Pacote(o.zip); c, copia, av = converte(pk, o.fps)
        print('"%s" (%s), %s, %.1f s' % (c['titulo'], c['id'], c['momento'], c['dur'])); print('lugar %s | %d planos, %d personagens, %d falas (%d com voz, %d com rosto), %d legendas, %d acontecimentos, %d notas' % (c['palco']['id'], len(c['planos']), len(c['elenco']), len(c['falas']), sum(1 for f in c['falas'] if f['captura']), sum(1 for x in c['capturas'].values() if x['rosto']), len(c['legendas']), len(c['eventos']), len(c['notas'])))
        if c['obs']: print('observacoes:', c['obs'])
        for x in av: print('aviso:', x)
        if o.saida: print('pronto:', grava(pk, c, copia, o.saida, o.mp3, o.guia, o.por_cima))
    except Ruim as e: print('erro:', e, file=sys.stderr); return 1
    return 0
if __name__ == '__main__': sys.exit(main())
