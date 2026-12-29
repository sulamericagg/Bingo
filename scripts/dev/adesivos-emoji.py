# Tira os 64 emojis do pacote Fluent Emoji (MIT) e grava src/3d/vehicle/skin/emoji.ts só com cor + traçado.
#   npm pack @iconify-json/fluent-emoji-flat && python3 scripts/dev/adesivos-emoji.py <pasta>/package/icons.json
import json, re, sys
import xml.etree.ElementTree as ET
L = '''grinning-face|grinning-face-with-smiling-eyes|face-with-tears-of-joy|smiling-face-with-sunglasses|smiling-face-with-heart-eyes|winking-face|star-struck|cowboy-hat-face
partying-face|zany-face|sleeping-face|face-with-steam-from-nose|flexed-biceps|nerd-face|money-mouth-face|robot
delivery-truck|articulated-lorry|tractor|bus|fuel-pump|wrench|gear|wheel
motorway|vertical-traffic-light|stop-sign|construction|warning|nut-and-bolt|hammer-and-wrench|toolbox
fire|high-voltage|star|glowing-star|sparkles|rainbow|sun-with-face|crescent-moon
heart-with-arrow|growing-heart|hundred-points|crown|trophy|gem-stone|money-bag|coin
horse|cow-face|dog-face|cat-face|chicken|turtle|eagle|lion
hot-beverage|poultry-leg|cut-of-meat|watermelon|guitar|sunflower|cactus|palm-tree'''.replace('\n', '|').split('|')
assert len(L) == 64
ic = json.load(open(sys.argv[1]))['icons']
out = []
def num(s): return re.sub(r'(\d\.\d\d)\d+', r'\1', s)
for k in L:
    if k not in ic: print('NÃO TEM', k); continue
    b = ic[k]['body']
    parts = []
    def walk(e, inh):
        a = {**inh, **e.attrib}
        extra = set(e.attrib) - {'fill', 'd', 'opacity', 'fill-opacity', 'cx', 'cy', 'r', 'rx', 'ry', 'fill-rule', 'clip-rule'}
        if e.tag not in ('g', 'path', 'circle', 'ellipse') or extra: print('ATENÇÃO', k, e.tag, extra)
        if e.tag == 'g':
            for q in e: walk(q, {x: v for x, v in a.items() if x in ('fill', 'fill-rule', 'opacity')})
            return
        if e.tag == 'path': d = num(a['d'])
        else:
            cx, cy = float(a.get('cx', 0)), float(a.get('cy', 0)); rx = float(a.get('rx', a.get('r', 0))); ry = float(a.get('ry', a.get('r', 0)))
            d = f'M{cx-rx:g} {cy:g}a{rx:g} {ry:g} 0 1 0 {2*rx:g} 0a{rx:g} {ry:g} 0 1 0 {-2*rx:g} 0'
        o = a.get('opacity', a.get('fill-opacity', ''))
        c = a.get('fill', '#212121')
        if c == 'none': return
        parts.append(c + (f'/{o}' if o else '') + (' ' if a.get('fill-rule') != 'evenodd' else '!') + d)
    walk(ET.fromstring('<g>' + b + '</g>'), {})
    out.append((k, parts))
s = '/* 64 emojis: "cor[/opacidade] traçado" num quadro de 32. Fluent Emoji (Microsoft), licença MIT: ver ASSETS-LICENSES.md.\n * Desenhados por nós na textura, para serem iguais em todo celular. Gerado por scripts/dev/adesivos-emoji.py; só cresce no fim. */\nexport const EMOJI: string[][] = [\n'
for k, p in out: s += '  ' + json.dumps(p, ensure_ascii=False).replace('", "', "', '").replace('["', "['").replace('"]', "']") + f', // {k}\n'
s += '];\n'
open('src/3d/vehicle/skin/emoji.ts', 'w').write(s)
print(len(out), len(s))
