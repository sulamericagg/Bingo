"""O que entra no pacote de GENTE: ossos, ajustes de corpo e rosto, expressões, peles e peças.
Só material CC0 (lista e origem em docs/PESSOAS.md). Nada com marca ou logotipo de alguém: o que tinha foi apagado ou ficou fora."""
import numpy as np
from PIL import Image, ImageFilter

# nome, pai, osso de origem (posição), quais ossos da origem entram nele
def _side(s):
    S = '.' + s
    r = [(f'clav{s}', 'chest', f'clavicle{S}', rf'(clavicle|shoulder01)\{S}'),
         (f'arm{s}', f'clav{s}', f'upperarm01{S}', rf'upperarm01\{S}'), (f'armT{s}', f'arm{s}', f'upperarm02{S}', rf'upperarm02\{S}'),
         (f'fore{s}', f'arm{s}', f'lowerarm01{S}', rf'lowerarm01\{S}'), (f'foreT{s}', f'fore{s}', f'lowerarm02{S}', rf'lowerarm02\{S}'),
         (f'hand{s}', f'fore{s}', f'wrist{S}', rf'(wrist|metacarpal\d)\{S}')]
    for d in range(1, 6):
        for k in range(1, 4):
            r.append((f'f{d}{k}{s}', f'hand{s}' if k == 1 else f'f{d}{k - 1}{s}', f'finger{d}-{k}{S}', rf'finger{d}-{k}\{S}'))
    return r
def _leg(s):
    S = '.' + s
    return [(f'leg{s}', 'hips', f'upperleg01{S}', rf'upperleg0[12]\{S}'), (f'calf{s}', f'leg{s}', f'lowerleg01{S}', rf'lowerleg0[12]\{S}'),
            (f'foot{s}', f'calf{s}', f'foot{S}', rf'foot\{S}'), (f'toe{s}', f'foot{s}', f'toe2-1{S}', rf'toe.*\{S}')]
BONES = [('hips', None, 'root', r'root|pelvis.*'), ('spine', 'hips', 'spine04', r'spine0[45]'), ('spine2', 'spine', 'spine03', r'spine03'),
         ('chest', 'spine2', 'spine02', r'spine0[12]|breast.*'), ('neck', 'chest', 'neck01', r'neck0[12]'), ('neck2', 'neck', 'neck03', r'neck03'),
         ('head', 'neck2', 'head', r'head'), ('eyeL', 'head', 'eye.L', r'eye\.L'), ('eyeR', 'head', 'eye.R', r'eye\.R')] + _side('L') + _side('R') + _leg('L') + _leg('R')

lr = lambda p: [p.replace('*', 'l'), p.replace('*', 'r')]
TARGETS = []
for g in ('female', 'male'):
    for a in ('young', 'old'):
        for r in ('caucasian', 'african', 'asian'): TARGETS.append((f'{r[:2]}-{g[0]}-{a[0]}', [f'macrodetails/{r}-{g}-{a}']))
        for m, w in (('average', 'average'), ('average', 'max'), ('average', 'min'), ('max', 'average'), ('max', 'max')):
            TARGETS.append((f'u-{g[0]}-{a[0]}-{m[1]}{w[1]}', [f'macrodetails/universal-{g}-{a}-{m}muscle-{w}weight']))
    # criança (10 anos): só peso médio, gordo e magro
    for r in ('caucasian', 'african', 'asian'): TARGETS.append((f'{r[:2]}-{g[0]}-c', [f'macrodetails/{r}-{g}-child']))
    for w in ('average', 'max', 'min'): TARGETS.append((f'u-{g[0]}-c-v{w[1]}', [f'macrodetails/universal-{g}-child-averagemuscle-{w}weight']))
    for h in ('min', 'max'): TARGETS.append((f'h-{g[0]}-{h}', [f'macrodetails/height/{g}-young-averagemuscle-averageweight-{h}height']))
def duo(name, path, a='decr', b='incr'):
    """ajuste de mão dupla: -1 usa um arquivo, +1 usa o outro"""
    for s, e in (('-', a), ('+', b)):
        p = f'{path}-{e}'
        TARGETS.append((name + s, lr(p) if '*' in p else [p]))
def uno(name, *paths): TARGETS.append((name + '+', [q for p in paths for q in (lr(p) if '*' in p else [p])]))
duo('cheekBone', 'cheek/*-cheek-bones'); duo('cheek', 'cheek/*-cheek-volume'); duo('cheekIn', 'cheek/*-cheek-inner'); duo('cheekUp', 'cheek/*-cheek-trans', 'down', 'up')
duo('chinH', 'chin/chin-height'); duo('chinW', 'chin/chin-width'); duo('chinOut', 'chin/chin-prominent'); duo('jaw', 'chin/chin-bones'); duo('jawDrop', 'chin/chin-jaw-drop'); uno('cleft', 'chin/chin-cleft-incr')
duo('earSize', 'ears/*-ear-scale'); duo('earWing', 'ears/*-ear-wing'); duo('earLobe', 'ears/*-ear-lobe')
duo('browUp', 'eyebrows/eyebrows-trans', 'down', 'up'); duo('browAng', 'eyebrows/eyebrows-angle', 'down', 'up'); duo('browOut', 'eyebrows/eyebrows-trans', 'backward', 'forward')
duo('eyeBag', 'eyes/*-eye-bag'); duo('eyeFold', 'eyes/*-eye-eyefold', 'down', 'up'); duo('eyeSize', 'eyes/*-eye-scale'); duo('eyeGap', 'eyes/*-eye-trans', 'in', 'out'); duo('eyeH', 'eyes/*-eye-height2'); duo('eyeOut', 'eyes/*-eye-corner2', 'down', 'up')
duo('foreH', 'forehead/forehead-scale-vert'); duo('foreOut', 'forehead/forehead-trans', 'backward', 'forward'); duo('temple', 'forehead/forehead-temple')
duo('age', 'head/head-age'); duo('fat', 'head/head-fat'); duo('headW', 'head/head-scale-horiz'); duo('headH', 'head/head-scale-vert')
for q in ('oval', 'round', 'square', 'rectangular', 'triangular', 'invertedtriangular', 'diamond'): uno(q, f'head/head-{q}')
duo('mouthW', 'mouth/mouth-scale-horiz'); duo('mouthUp', 'mouth/mouth-trans', 'down', 'up'); duo('mouthAng', 'mouth/mouth-angles', 'down', 'up'); duo('lipUp', 'mouth/mouth-upperlip-volume'); duo('lipLow', 'mouth/mouth-lowerlip-volume'); duo('laugh', 'mouth/mouth-laugh-lines', 'out', 'in')
duo('neckFat', 'neck/neck-double'); duo('neckW', 'neck/neck-scale-horiz'); duo('neckD', 'neck/neck-scale-depth')
duo('noseW', 'nose/nose-scale-horiz'); duo('noseH', 'nose/nose-scale-vert'); duo('noseD', 'nose/nose-scale-depth'); duo('noseHump', 'nose/nose-hump'); duo('nosePoint', 'nose/nose-point', 'down', 'up'); duo('noseFlare', 'nose/nose-flaring'); duo('noseVol', 'nose/nose-volume'); duo('noseTip', 'nose/nose-point-width'); duo('noseCurve', 'nose/nose-curve', 'concave', 'convex')
duo('belly', 'stomach/stomach-pregnant'); duo('tone', 'stomach/stomach-tone'); duo('hipW', 'hip/hip-scale-horiz'); duo('chestW', 'torso/torso-scale-horiz'); duo('chestD', 'torso/torso-scale-depth'); duo('vshape', 'torso/torso-vshape')
duo('foreFat', 'armslegs/*-lowerarm-fat'); duo('handSize', 'armslegs/*-hand-scale'); duo('fingerW', 'armslegs/*-hand-fingers-diameter'); duo('shoulderW', 'measure/measure-shoulder-dist')
duo('bust', 'measure/measure-bust-circ'); duo('waist', 'measure/measure-waist-circ')
for q in ('brown-1', 'cheek-2', 'ear-2', 'eye-4', 'jaw-2', 'mouth-2', 'nose-4'): uno('as-' + q, f'asym/asym-{q}-l')

X = 'expression/units/caucasian/'
MORPHS = [('blinkL', [X + 'eye-left-closure']), ('blinkR', [X + 'eye-right-closure']), ('smile', [X + 'mouth-corner-puller']), ('open', [X + 'mouth-open']),
          ('round', [X + 'mouth-protusion']), ('browUp', [X + 'eyebrows-left-up', X + 'eyebrows-right-up', X + 'eyebrows-left-inner-up', X + 'eyebrows-right-inner-up']),
          ('browDown', [X + 'eyebrows-left-down', X + 'eyebrows-right-down']), ('squint', [X + 'eye-left-slit', X + 'eye-right-slit']), ('sad', [X + 'mouth-depression'])]

S = 'makehuman_system_assets/'
_sk = lambda d: f'{S}skins/{d}'
SKINS = [('m-old', _sk('old_caucasian_male')), ('m-mid', _sk('middleage_caucasian_male')), ('m-young', _sk('young_caucasian_male')),
         ('m-old-d', _sk('old_african_male')), ('m-mid-d', _sk('middleage_african_male')),
         ('f-old', _sk('old_caucasian_female')), ('f-mid', _sk('middleage_caucasian_female')), ('f-young', _sk('young_caucasian_female')),
         ('f-old-d', _sk('old_african_female')), ('f-mid-d', _sk('middleage_african_female'))]


def _one(A, d):
    import glob
    return [p for p in glob.glob(f'{A}/{d}/*.png')][0]
def _arr(im): return np.asarray(im).astype(np.float32)
def _pil(a): return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def _re(T, retile, im, k=1.0, spread=True):
    return retile(im, T['isl'], T['pos'], T['w'], T['h'], T['pad'], T['f'], T['ft'], T['vt'], round(T['outw'] * k), round(T['outh'] * k), spread)


def skin(part, k=1.0, q=84, only=None):
    def f(T, retile, img, save, A, bleed):
        for n, d in SKINS:
            if only and n not in only: continue
            save(_re(T, retile, img(_one(A, d)).convert('RGB'), k), f'pele-{part}-{n}' if not only else f'{part}', 74 if part == 'head' else q)
        if part in ('head', 'hands', 'arms'):
            for n, d in SKINS[:2] + [SKINS[6]]:
                im = _re(T, retile, img(_one(A, d)).convert('RGB'))
                save(relief(im, 5.0 if part == 'head' else 4.0 if part == 'hands' else 3.0), f'rel-{part}-{n}', 52 if part == 'head' else 66)
    return f


def relief(im, k):
    """poro e ruga: relevo tirado do claro e escuro miúdo da pele"""
    l = im.convert('L').filter(ImageFilter.GaussianBlur(0.7)); a = _arr(l)
    h = (a - _arr(l.filter(ImageFilter.GaussianBlur(7)))) + 0.5 * (a - _arr(l.filter(ImageFilter.GaussianBlur(2.5))))
    h = np.tanh(h / 26) * 26 / 255 * k
    dx = np.roll(h, -1, 1) - np.roll(h, 1, 1); dy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return _pil((n * 0.5 + 0.5) * 255)


def botao(m):
    """só manchas pequenas e cheias: ponta de emenda clara não é botão"""
    out = np.zeros(m.shape, np.float32); seen = np.zeros(m.shape, bool); H, W = m.shape
    for y, x in zip(*np.nonzero(m)):
        if seen[y, x]: continue
        st, c = [(y, x)], []; seen[y, x] = True
        while st:
            a, b = st.pop(); c.append((a, b))
            for p, q in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                if 0 <= p < H and 0 <= q < W and m[p, q] and not seen[p, q]: seen[p, q] = True; st.append((p, q))
        c = np.array(c); h, w = np.ptp(c, axis=0) + 1
        m0 = c.min(0); e = ((c - m0 + 0.5) / (h, w) * 2 - 1) ** 2  # botão é redondo: quase tudo dentro da elipse
        if W * 0.003 < max(h, w) < W * 0.016 and min(h, w) > max(h, w) * 0.8 and len(c) > h * w * 0.66 and (e.sum(-1) < 1.08).mean() > 0.95: out[c[:, 0], c[:, 1]] = 1
    return out


def suit(path, name, stem=None, ao=0.5, gray=False, q=80, shade=False, buttons=False, tex='diffuse', nk=1.0, wipe=None):
    """roupa: cor (ou só o claro e escuro, para pintar no jogo) e relevo"""
    stem = stem or path.split('/')[-1]
    def f(T, retile, img, save, A, bleed):
        d = img(f'{A}/{path}/{stem}_{tex}.png').convert('RGB')
        try: o = _arr(img(f'{A}/{path}/{stem}_ao.png').convert('L').resize(d.size, Image.LANCZOS)) / 255
        except FileNotFoundError: o = np.ones(d.size[::-1], np.float32)
        o = np.where(o < 0.2, 0.82, o)  # punho e gola: pano dobrado que a fonte marcou como todo escuro
        o = _arr(_pil(o * 255).filter(ImageFilter.GaussianBlur(3))) / 255
        o = 1 - ao * (1 - o)
        a = _arr(d)
        if wipe: a = wipe(a)
        if shade:
            if shade == 'lum':  # dobra já pintada na cor da fonte: vira sombra
                l = a.mean(-1); mk = np.zeros(l.shape, bool); H, Wd = l.shape
                for t in T['vt'][T['ft']].mean(1): mk[min(H - 1, max(0, int(t[1] * H))), min(Wd - 1, max(0, int(t[0] * Wd)))] = True
                o = o * np.clip(0.35 + 0.65 * l / max(np.percentile(l[mk], 85), 1), 0.25, 1.05) / 1.05
            c = np.stack([o * 255] * 3, -1)
            if buttons:
                l = a.min(-1); sat = a.max(-1) - l
                m = (l > 105) & (a[..., 2] > a[..., 0] - 4); m = _arr(_pil(botao(m) * 255.0).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.2)))
                c[..., 1] = 255 - m; c[..., 2] = o * 255
        else: c = a * o[..., None]
        if gray: g = c.mean(-1); c = np.stack([g] * 3, -1)
        c = _re(T, retile, _pil(c))
        if isinstance(buttons, tuple):  # botão só na fileira da frente: retalho de emenda que cai em cima de um botão da fonte não conta
            c = _arr(c).copy(); g = c[..., 1].copy(); c[..., 1] = 255; h, w = g.shape; x0, y0, x1, y1 = [round(v * k) for v, k in zip(buttons, (w, h, w, h))]; c[y0:y1, x0:x1, 1] = g[y0:y1, x0:x1]; c = _pil(c)
        save(c, name, q)
        try: n = img(f'{A}/{path}/{stem}_normal.png').convert('RGB')
        except FileNotFoundError: return
        save(_re(T, retile, n, nk), name + '-n', q)
    return f


def alpha(path, file, name, q=80):
    """cabelo, sobrancelha, cílio: claro e escuro dos fios + transparência"""
    def f(T, retile, img, save, A, bleed):
        im = img(f'{A}/{path}/{file}').convert('RGBA'); a = _arr(im); al = a[..., 3]
        l = a[..., :3].max(-1); m = al > 128
        hi, lo = np.percentile(l[m], 97), np.percentile(l[m], 2)
        l = np.clip((l - lo) / max(hi - lo, 1) * 215 + 40, 0, 255); l[al < 8] = l[m].mean()
        L = _arr(bleed(_pil(np.stack([l] * 3, -1)), al > 90, 10))[..., 0]
        save(_re(T, retile, _pil(np.stack([L, L, L, al], -1)), spread=False), name, q)
    return f


def plain(name, size, file=None, gray=True):
    """peça sem sombra pronta: só o pano (a cor vem do jogo)"""
    def f(T, retile, img, save, A, bleed):
        import glob, os
        if not file: save(Image.new('RGB', (32, 32), (242, 242, 242)), name); return
        a = _arr(img(f"{A}/{T['dir']}/{file}").convert('RGB'))
        if gray: l = a.mean(-1); l = l / np.percentile(l, 90) * 242; a = np.stack([l] * 3, -1)
        save(_re(T, retile, _pil(a)), name, 60)
    return f


LONGOS = ('ponytail', 'long01')
# ilhas do corpo no desenho da fonte, pelo centro (x, y) e número de triângulos
_head = lambda x, y, n: x > 0.78 and y < 0.8
_hands = lambda x, y, n: 0.36 < x < 0.77 and y > 0.85
_mouth = lambda x, y, n: (0.24 < x < 0.44 and 0.62 < y < 0.84) or (x > 0.78 and y > 0.85)
_trunk = lambda x, y, n: 0.3 < x < 0.5 and y < 0.6 and n > 1000
PIECES = [
    dict(id='head', kind='skin', body=_head, tex=1392, tri=[99999, 2500, 760], images=skin('head')),
    dict(id='hands', kind='skin', body=_hands, tex=840, tri=[4200, 1300, 300], images=skin('hands')),
    dict(id='trunk', kind='skin', body=_trunk, tex=640, tri=[99999, 2600, 700], images=skin('trunk')),
    dict(id='arms', kind='skin', body=_trunk, bones=r'(armT|fore|foreT|hand|f\d\d)[LR]', tex=640, tri=[99999, 500, 200], images=skin('arms')),  # braço à mostra em primeira pessoa
    dict(id='mouth', kind='mouth', body=_mouth, tex=192, tri=[300, 100, 40], images=skin('boca', only=['m-mid'])),
    dict(id='eyes', kind='eye', src=S + 'eyes/high-poly/high-poly.mhclo', eye=True, whole=True, tex=512, tri=[700, 160, 0],
         part=lambda q: q['u'][0] < 0.86, images=lambda T, retile, img, save, A, bleed: [save(img(f'{A}/{S}eyes/materials/{e}_eye.png', 512).convert('RGB'), f'olho-{n}', 86) for e, n in (('brown', 'castanho'), ('brownlight', 'mel'), ('green', 'verde'), ('lightblue', 'azul'))]),
    dict(id='teeth', kind='teeth', src=S + 'teeth/teeth_base/teeth_base.mhclo', bone='head', tex=256, tri=[640, 0, 0],
         images=lambda T, retile, img, save, A, bleed: save(_re(T, retile, img(f'{A}/{S}teeth/teeth_base/teeth.png').convert('RGB')), 'dentes', 82)),
    dict(id='lashes', kind='hair', src=S + 'eyelashes/eyelashes01/eyelashes01.mhclo', bone='head', tex=256, tri=[999, 0, 0], images=alpha(S + 'eyelashes/eyelashes01', 'eyelashes01.png', 'cilios')),
    *[dict(id=f'brow{i}', kind='hair', src=S + f'eyebrows/eyebrow{n}/eyebrow{n}.mhclo', bone='head', tex=256, tri=[999, 64, 0], images=alpha(S + f'eyebrows/eyebrow{n}', f'eyebrow{n}.png', f'sobr{i}')) for i, n in enumerate(('009', '012', '001', '010'))],
    dict(id='shirt', kind='cloth', src=S + 'clothes/male_casualsuit03/male_casualsuit03.mhclo', part=lambda q: q['y1'] > 0.35, ease=2, tex=1024, tri=[99999, 1100, 420],
         images=suit(S + 'clothes/male_casualsuit03', 'camisa', shade=True, buttons=(0.155, 0.13, 0.21, 0.37))),
    dict(id='jeans', kind='cloth', src=S + 'clothes/male_casualsuit03/male_casualsuit03.mhclo', part=lambda q: q['y1'] < 0.35, tex=1024, tri=[99999, 700, 260],
         images=suit(S + 'clothes/male_casualsuit03', 'jeans')),
    dict(id='shoes', kind='cloth', src=S + 'clothes/shoes01/shoes01.mhclo', tex=512, tri=[1700, 560, 180], images=suit(S + 'clothes/shoes01', 'sapato', ao=0)),
    # ---- elenco
    dict(id='polo', kind='cloth', src='shirts01/clothes/namuhekam_male_polo_shirt/namuhekam_male_polo_shirt.mhclo', ease=2, tex=512, tri=[2300, 900, 340], images=plain('polo', 512)),
    dict(id='tee', kind='cloth', src=S + 'clothes/male_casualsuit04/male_casualsuit04.mhclo', part=lambda q: q['y1'] > 0.35, ease=2, tex=512, tri=[99999, 760, 320], images=suit(S + 'clothes/male_casualsuit04', 'camiseta', shade=True)),
    dict(id='work', kind='cloth', src=S + 'clothes/male_casualsuit01/male_casualsuit01.mhclo', isl=lambda x, y: not (0.36 < x < 0.72) and y > 0.18 and not (x > 0.7 and y < 0.19), ease=2, tex=1024, tri=[3300, 1000, 380], images=suit(S + 'clothes/male_casualsuit01', 'trabalho', shade='lum')),
    dict(id='jaqueta', kind='cloth', src=S + 'clothes/male_casualsuit05/male_casualsuit05.mhclo', part=lambda q: q['n'] > 3000, ease=2, tex=768, tri=[99999, 1000, 380], images=suit(S + 'clothes/male_casualsuit05', 'jaqueta', shade='lum')),
    dict(id='macacao', kind='cloth', src=S + 'clothes/male_worksuit01/male_worksuit01.mhclo', part=lambda q: q['n'] < 200 or q['n'] > 3000, ease=2, tex=1024, tri=[4200, 1300, 480], images=suit(S + 'clothes/male_worksuit01', 'macacao', shade='lum')),
    dict(id='camisetam', kind='cloth', src=S + 'clothes/male_worksuit01/male_worksuit01.mhclo', part=lambda q: 1000 < q['n'] < 3000, ease=2, tex=512, tri=[1500, 600, 240], images=suit(S + 'clothes/male_worksuit01', 'camisetam', shade=True)),
    dict(id='paleto', kind='cloth', src=S + 'clothes/male_elegantsuit01/male_elegantsuit01.mhclo', part=lambda q: q['y1'] > 0.35, ease=2, tex=1024, tri=[4000, 1200, 420], images=suit(S + 'clothes/male_elegantsuit01', 'paleto')),
    dict(id='calca', kind='cloth', src=S + 'clothes/male_elegantsuit01/male_elegantsuit01.mhclo', part=lambda q: q['y1'] < 0.35, tex=512, tri=[1800, 700, 260], images=suit(S + 'clothes/male_elegantsuit01', 'calca', shade='lum')),
    dict(id='blusa', kind='cloth', src=S + 'clothes/female_elegantsuit01/female_elegantsuit01.mhclo', part=lambda q: q['y1'] > 0.3, ease=2, tex=1024, tri=[99999, 1100, 420], images=suit(S + 'clothes/female_elegantsuit01', 'blusa', shade=True, buttons=True)),
    dict(id='saia', kind='cloth', src=S + 'clothes/female_elegantsuit01/female_elegantsuit01.mhclo', part=lambda q: q['y1'] < 0.3, ease=2, tex=512, tri=[99999, 400, 160], images=suit(S + 'clothes/female_elegantsuit01', 'saia', shade='lum')),
    dict(id='teef', kind='cloth', src=S + 'clothes/female_casualsuit01/female_casualsuit01.mhclo', part=lambda q: q['y1'] > 0.3, ease=2, tex=512, tri=[99999, 800, 320], images=suit(S + 'clothes/female_casualsuit01', 'camisetaf', shade=True)),
    dict(id='jeansf', kind='cloth', src=S + 'clothes/female_casualsuit01/female_casualsuit01.mhclo', part=lambda q: q['y1'] < 0.3, tex=1024, tri=[99999, 700, 260], images=lambda *a: None),  # usa a imagem da calça `jeans`
    dict(id='sueter', kind='cloth', src='shirts01/clothes/toigo_fisherman_sweater/toigo_fisherman_sweater.mhclo', ease=2, tex=768, tri=[2800, 1000, 380], images=plain('sueter', 768, 'shirt-knit.png')),
    dict(id='bota', kind='cloth', src='shoes01/clothes/toigo_ankle_boots_male/toigo_ankle_boots_male.mhclo', tex=384, tri=[1700, 560, 180], images=plain('bota', 384, 'BootsAnkleM.png', False)),
    dict(id='botaf', kind='cloth', src='shoes01/clothes/toigo_ankle_boots_female/toigo_ankle_boots_female.mhclo', tex=384, tri=[1700, 560, 180], images=plain('botaf', 384, 'BootsAnkle.png', False)),
    dict(id='oculos', kind='cloth', src='glasses01/clothes/spamrakuen_tbm_glasses_frames_01/spamrakuen_tbm_glasses_frames_01.mhclo', bone='head', tex=32, tri=[99999, 300, 0], images=lambda *a: None),
    *[dict(id=i, kind='hair', src=f'{d}/{f}.mhclo', bone=None if i in LONGOS else 'head', tex=640, tri=[n, 800, 280], images=alpha(d, g, 'cab-' + i, 58)) for i, d, f, g, n in (
        ('short01', S + 'hair/short01', 'short01', 'short01_diffuse.png', 2600), ('short03', S + 'hair/short03', 'short03', 'short03_diffuse.png', 99999), ('bob01', S + 'hair/bob01', 'bob01', 'bob01_diffuse.png', 3600), ('bob02', S + 'hair/bob02', 'bob02', 'bob02_diffuse.png', 99999),
        ('ponytail', S + 'hair/ponytail01', 'ponytail01', 'ponytail01_diffuse.png', 3200), ('afro', S + 'hair/afro01', 'afro01', 'afro_diffuse.png', 99999), ('long01', S + 'hair/long01', 'long01', 'long01_diffuse.png', 3200), ('coque', 'hair01/hair/rehmanpolanski_hair_bun_brown', 'rehmanpolanski_hair_bun_brown', 'Hair_bun_brown.png', 3000))],
    dict(id='short04', kind='hair', src=S + 'hair/short04/short04.mhclo', bone='head', tex=896, tri=[99999, 600, 260], images=alpha(S + 'hair/short04', 'short04_diffuse.png', 'cab-curto', 66)),
    dict(id='short02', kind='hair', src=S + 'hair/short02/short02.mhclo', bone='head', tex=768, tri=[99999, 700, 260], images=alpha(S + 'hair/short02', 'short02_diffuse.png', 'cab-macio', 58)),
]
