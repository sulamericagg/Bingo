"""MAPA DO BRASIL, passo 1 — tira do OpenStreetMap só o que o jogo usa (roda uma vez, fora do aplicativo).
  Entrada: extratos .osm.pbf das cinco regiões (https://download.openstreetmap.fr/extracts/south-america/brazil/)
  Saída:   <pasta>/<região>.pkl com rodovias, rios, cidades e balsas. Dados (c) colaboradores do OpenStreetMap, ODbL 1.0.
  python 1-extrai.py <pbf> <saida.pkl>"""
import pickle, sys, time
import osmium
from osmium import filter as F

src, out = sys.argv[1:3]
MAIN = {'motorway', 'trunk', 'primary', 'motorway_link', 'trunk_link', 'primary_link'}
MORE = {'secondary', 'tertiary', 'unclassified', 'residential'}
KEEP = ('highway', 'ref', 'name', 'oneway', 'bridge', 'bridge:name', 'lanes', 'surface', 'maxspeed', 'tunnel', 'junction', 'toll', 'route', 'waterway', 'layer', 'construction')
t = time.time()
roads, rivers, need = [], [], set()
fp = osmium.FileProcessor(src, osmium.osm.WAY).with_filter(F.KeyFilter('highway', 'waterway', 'route'))
for w in fp:
    tg = w.tags
    h = tg.get('highway')
    ferry = tg.get('route') == 'ferry'
    river = tg.get('waterway') == 'river' and tg.get('name')
    if not (ferry or river or h in MAIN or (h in MORE and 'BR-' in (tg.get('ref') or ''))):
        continue
    ids = [n.ref for n in w.nodes]
    if len(ids) < 2:
        continue
    need.update(ids)
    (rivers if river and not h else roads).append((w.id, {k: tg[k] for k in KEEP if k in tg}, ids))
print(len(roads), 'vias', len(rivers), 'rios', len(need), 'pontos', round(time.time() - t), 's', flush=True)
pos, towns, tolls = {}, [], []
for n in osmium.FileProcessor(src, osmium.osm.NODE).with_filter(F.IdFilter(need)):
    pos[n.id] = (n.location.lon, n.location.lat)
for n in osmium.FileProcessor(src, osmium.osm.NODE).with_filter(F.KeyFilter('place', 'barrier')):
    p = n.tags.get('place')
    if p in ('city', 'town', 'village') and 'name' in n.tags:
        towns.append((n.tags['name'], p, n.tags.get('population'), n.location.lon, n.location.lat))
    elif n.tags.get('barrier') == 'toll_booth':
        tolls.append((n.location.lon, n.location.lat))
pickle.dump({'roads': roads, 'rivers': rivers, 'pos': pos, 'towns': towns, 'tolls': tolls}, open(out, 'wb'), protocol=5)
print(len(towns), 'cidades', len(tolls), 'pedágios', round(time.time() - t), 's')
