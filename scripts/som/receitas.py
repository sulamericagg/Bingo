"""O que vai em cada banco de som gravado (ver monta.py; autores e licença em docs/AUDIO.md)."""


def passos(m):
    """8 pisadas por piso, da mais leve para a mais forte (agachado usa as leves; correndo, as fortes)"""
    s = {}
    s['grass'] = m.batidas(127955, 8, 0.3, sep=0.12, alta=120, baixa=9000)
    s['dirt'] = m.batidas(278925, 8, 0.3, ini=1.0, limpar=8, baixa=7000)
    # areia: arrasto macio (saco de grãos) com o peso do pé por baixo
    peso = m.batidas(278930, 8, 0.16, ini=1.0, baixa=420)
    s['sand'] = [m.soma((a, 0, 0), (p, -5, 0.03)) for a, p in zip(m.batidas(411148, 8, 0.32, limpar=14, alta=150, baixa=6500, antes=0.05), peso)]
    s['mud'] = m.batidas(30934, 6, 0.42, baixa=6500)
    s['gravel'] = m.batidas(401346, 8, 0.32, ini=0.5, baixa=9000)
    s['stone'] = m.batidas(273115, 8, 0.28, ini=1.0, baixa=8000)
    s['tile'] = m.batidas(272547, 8, 0.25, ini=1.2, baixa=8000)
    s['wood'] = m.batidas(273406, 8, 0.32, ini=0.8, baixa=8000)
    # metal: o tinido do assoalho com o toque da sola por cima (o mesmo toque em 8 velocidades)
    s['metal'] = [
        m.soma((a, 0), (m.corte(421147 if i % 2 else 421134, 0, 0.3, pico=0.01, baixa=7000, vel=0.9 + 0.03 * i), -3))
        for i, a in enumerate(m.batidas(219303, 8, 0.45, fim=17, baixa=5000, pico=0.01))
    ]
    s['carpet'] = m.batidas(234855, 8, 0.22, limpar=8, baixa=5000)
    s['snow'] = m.batidas(187381, 8, 0.4, limpar=8, alta=90, baixa=8000)
    s['leaves'] = m.batidas(264470, 8, 0.3, baixa=9000)
    s['water'] = m.batidas(249930, 5, 0.42, sep=0.15, baixa=7500) + [m.corte(i, 0, 0.45, pico=0.03, baixa=7500) for i in (406757, 406771, 406774)]
    s['swim'] = [m.corte(i, 0, 1.2, fim=0.3, pico=0.15, baixa=6500) for i in (316584, 316597, 316598, 316577, 316571, 316589, 316579, 316582)]
    s['fall'] = [m.corte(i, 0, 0.4, fim=0.15, baixa=2500, pico=0.03) for i in (346692, 346693, 346694, 346695)]
    return s


def blocos(m):
    """bater (cavando), quebrar e colocar, por material; 'usa' = madeira, pedra, vidro..."""
    s = {}
    # peso comum da quebra: baque curto e grave, por baixo do material
    baque = m.corte(207824, 0.25, 0.3, fim=0.15, pico=0.01, baixa=300)
    toras = [m.corte(i, 0, 0.35, pico=0.01, alta=110, baixa=6500) for i in (406270, 406271, 406272, 406273, 406274, 406275, 406276, 406277)]
    s['bate_wood'] = toras[:6]
    racha = m.batidas(386222, 5, 0.5, sep=0.5, alta=90, baixa=7500, pico=0.01)
    estala = m.batidas(264470, 5, 0.25, alta=200, baixa=6000)
    s['quebra_wood'] = [m.soma((r, 0), (toras[i], -4, 0.02), (estala[i], -9, 0.05)) for i, r in enumerate(racha)]
    s['poe_wood'] = m.batidas(104001, 6, 0.25, baixa=5000, pico=0.01)
    # pedra: o martelinho na pedra (sem a parte aguda) e pedra que cai
    pino = m.batidas(389692, 8, 0.12, sep=0.12, alta=200, baixa=4500, pico=0.008)
    queda = m.batidas(369981, 8, 0.4, sep=0.3, alta=70, baixa=5500, pico=0.01)
    s['bate_stone'] = [m.soma((queda[i], 0), (pino[i], -7)) for i in range(6)]
    casc = m.batidas(401346, 8, 0.32, ini=0.5, baixa=6500, pico=0.03)
    s['quebra_stone'] = [m.soma((queda[i + 2], 0), (casc[i], -3, 0.02), (queda[i], -6, 0.09), (baque, -5)) for i in range(5)]
    s['poe_stone'] = [m.soma((queda[i], 0), (baque, -9)) for i in range(5)]
    terra = m.batidas(278930, 8, 0.25, ini=1.0, limpar=8, baixa=4500, pico=0.03)
    s['bate_dirt'] = [m.soma((terra[i], 0), (casc[i], -9)) for i in range(6)]
    s['quebra_dirt'] = [m.soma((terra[i], 0), (terra[(i + 3) % 8], -3, 0.07), (casc[i], -6, 0.03), (baque, -5)) for i in range(5)]
    s['poe_dirt'] = [m.soma((terra[i + 3], 0), (baque, -6)) for i in range(5)]
    s['bate_gravel'] = casc[:6]
    s['quebra_gravel'] = [m.soma((casc[i], 0), (casc[(i + 4) % 8], -2, 0.08), (baque, -8)) for i in range(5)]
    areia = m.batidas(411148, 8, 0.32, limpar=14, alta=150, baixa=5500, antes=0.05)
    s['bate_sand'] = areia[:6]
    s['quebra_sand'] = [m.soma((areia[i], 0), (areia[(i + 3) % 8], -3, 0.09), (terra[i], -7)) for i in range(5)]
    neve = m.batidas(187381, 8, 0.4, limpar=8, alta=90, baixa=7000)
    s['bate_snow'] = neve[2:8]
    s['quebra_snow'] = [m.soma((neve[i + 2], 0), (neve[i], -3, 0.08), (baque, -10)) for i in range(5)]
    folha = m.batidas(207125, 5, 0.4, limpar=6, alta=200, baixa=7500, sep=0.4)
    s['bate_leaves'] = m.batidas(264470, 6, 0.22, alta=200, baixa=7500)
    s['quebra_leaves'] = [m.soma((f, 0), (estala[i], -6, 0.04)) for i, f in enumerate(folha)]
    s['bate_glass'] = [m.corte(i, 0, 0.35, pico=0.008, baixa=6500, vel=v) for i, v in ((427389, 0.8), (404477, 0.85), (427389, 0.9), (404477, 0.95))]
    s['quebra_glass'] = [m.corte(i, a, d, fim=0.4 * d, pico=0.01, baixa=6500) for i, a, d in ((389804, 0.2, 0.9), (389793, 0.1, 0.6), (389793, 0.7, 0.6), (245410, 0.0, 0.9), (430702, 0.4, 0.8))]
    s['bate_metal'] = m.batidas(392070, 6, 0.22, sep=0.18, alta=150, baixa=5500, pico=0.008)
    s['quebra_metal'] = [m.corte(i, 0, 0.6, fim=0.3, pico=0.008, alta=150, baixa=5000, vel=v) for i, v in ((386113, 0.8), (386114, 0.8), (386117, 0.7), (386113, 0.7))]
    pano = [m.corte(396429, a, 0.28, fim=0.12, baixa=3000) for a in (0.55, 0.8, 1.0, 1.15)]
    s['bate_cloth'] = pano
    s['quebra_cloth'] = [m.soma((x, 0), (m.corte(389805, t, 0.2, baixa=3500), -8), (baque, -10)) for x, t in zip(pano, (0.28, 0.4, 0.28, 1.55))]
    s['mergulho'] = [m.corte(404829, 0, 0.9, fim=0.3, pico=0.05, baixa=7000), m.corte(398038, 0, 1.0, fim=0.3, pico=0.06, baixa=7000), m.corte(398039, 0, 1.0, fim=0.3, pico=0.06, baixa=7000)]
    return s


def menu(m):
    """interface, porta, câmera, gaveta"""
    s = {}
    clique = m.corte(414763, 0, 0.12, pico=0.004, alta=150, baixa=6000)
    s['toque'] = [m.corte(414763, 0, 0.12, pico=0.004, alta=150, baixa=6000, vel=v) for v in (0.92, 1.0, 1.08)]
    # abrir e voltar: dois toques de madeira, subindo ou descendo
    a, b = (m.corte(406274, 0, 0.16, pico=0.004, alta=180, baixa=5000, vel=v) for v in (1.25, 1.6))
    s['abre'] = [m.soma((a, -2), (b, 0, 0.06))]
    s['volta'] = [m.soma((b, -2), (a, 0, 0.06))]
    s['liga'] = m.batidas(260951, 2, 0.12, sep=0.06, alta=150, baixa=5000, limpar=10, pico=0.004)
    s['confirma'] = [m.soma((clique, -6), (m.corte(427389, 0, 0.3, fim=0.15, pico=0.004, baixa=6500, vel=0.9), -3, 0.02), (m.corte(427389, 0, 0.4, fim=0.2, pico=0.004, baixa=6500, vel=1.2), 0, 0.1))]
    s['rolha'] = m.batidas(434143, 5, 0.28, sep=0.4, baixa=4000, pico=0.006)
    s['foto'] = m.batidas(425245, 4, 0.42, sep=0.5, fim=8, baixa=6000, pico=0.03)
    s['foto_velha'] = [m.corte(404844, 1.85, 0.25, pico=0.01, baixa=6000)]
    s['porta_abre'] = [m.soma((m.corte(50697, 0, 0.3, baixa=5000), -2), (m.corte(104095, 0.3, 0.55, fim=0.25, entra=0.05, alta=200, baixa=3000), -13, 0.12)), m.soma((m.corte(50697, 0, 0.3, baixa=5000, vel=0.93), -2), (m.corte(104097, 0.7, 0.45, fim=0.2, entra=0.05, alta=200, baixa=3000), -13, 0.12))]
    s['porta_fecha'] = [m.corte(413272, 0.4, 0.6, fim=0.25, pico=0.12, baixa=5000), m.corte(413274, 0.4, 0.6, fim=0.25, pico=0.06, baixa=4500)]
    s['gaveta'] = [m.corte(50733, 0, 0.35, fim=0.15, pico=0.03, baixa=5000), m.corte(50734, 0, 0.45, fim=0.2, pico=0.03, baixa=5000)]
    return s


def estrada(m):
    """veículos e pista"""
    s = {}
    # carro passando: subida, passagem e queda (o app ainda soma a distância)
    s['passa'] = [
        m.corte(237339, 5.0, 6.0, fim=2.0, entra=1.6, alta=50, baixa=7000),
        m.corte(237338, 6.4, 5.4, fim=1.8, entra=1.6, alta=50, baixa=7000),
        m.corte(411841, 1.6, 6.0, fim=2.0, entra=1.6, alta=50, baixa=7000),
        m.corte(280204, 5.2, 5.4, fim=1.8, entra=1.4, alta=50, baixa=7000),
    ]
    s['freada'] = [m.corte(426021, 0.12, 1.15, fim=0.35, entra=0.03, alta=150, baixa=4500), m.corte(104026, 0.1, 1.2, fim=0.5, entra=0.03, alta=150, baixa=4000)]
    s['derrapa'] = ([m.laco(426021, 0.35, 0.6, 0.4, alta=150, baixa=4500)], 0.4)
    s['arfreio'] = [m.corte(393663, 0.45, 1.3, fim=0.6, alta=120, baixa=6000), m.corte(388565, 0.05, 0.9, fim=0.5, limpar=10, alta=250, baixa=6000)]
    s['buzina'] = [m.corte(164626, 0.8, 0.5, fim=0.06, alta=120, baixa=3500), m.corte(431841, 3.4, 0.7, fim=0.06, alta=120, baixa=3500)]
    # seta: o relé (tique e taque) feito do mesmo clique gravado, em duas alturas
    s['seta_liga'] = [m.corte(414763, 0, 0.09, pico=0.003, alta=250, baixa=5000, vel=0.8)]
    s['seta_desliga'] = [m.corte(414763, 0, 0.09, pico=0.003, alta=250, baixa=4500, vel=0.66)]
    s['limpador'] = [m.corte(50903, 0.75, 0.5, fim=0.15, entra=0.05, alta=120, baixa=3500)]  # sem o rangido da borracha
    s['vidro'] = [m.corte(50890, 0.35, 1.6, fim=0.15, entra=0.05, alta=150, baixa=4000)]
    s['porta_abre'] = [m.corte(387983, 0.35, 0.7, fim=0.25, pico=0.1, alta=60, baixa=5000, limpar=8)]
    s['porta_fecha'] = [m.corte(387983, 2.85, 0.45, fim=0.2, pico=0.02, alta=50, baixa=5000, limpar=8), m.corte(411526, 1.7, 0.45, fim=0.2, pico=0.02, alta=50, baixa=5000)]
    s['chave'] = [m.corte(50899, 0.1, 0.3, fim=0.1, alta=150, baixa=5000)]
    s['partida'] = [m.corte(401554, 0.05, 2.2, fim=0.8, alta=45, baixa=5000)]
    return s


def tempo(m):
    """chuva, vento e trovão"""
    s = {}
    s['chuva'] = ([m.laco(398741, 2.0, 12.0, 1.5, alta=120, baixa=8000)], 1.5)
    s['chuva_teto'] = ([m.laco(415236, 0.2, 8.0, 1.5, alta=100, baixa=6000)], 1.5)
    s['vento'] = ([m.laco(411846, 0.3, 8.0, 1.5, alta=80, baixa=3000)], 1.5)
    s['trovao'] = [m.corte(399326, 5.0, 6.5, fim=2.5, entra=0.4, alta=35, baixa=900), m.corte(399327, 1.8, 5.5, fim=2.5, entra=0.3, alta=35, baixa=900)]
    return s


def agua(m):
    """rio, riacho, mar e gotas"""
    s = {}
    s['rio'] = ([m.laco(420556, 0.2, 6.0, 1.4, alta=100, baixa=7000)], 1.4)
    s['riacho'] = ([m.laco(403048, 0.2, 7.5, 1.5, alta=150, baixa=7000)], 1.5)
    s['mar'] = ([m.laco(392647, 2.0, 16.0, 2.0, alta=70, baixa=6500)], 2.0)
    s['gotas'] = ([m.laco(405137, 2.0, 9.0, 1.5, limpar=8, alta=400, baixa=6500)], 1.5)
    return s


def bichos(m):
    """passarada, grilos e pio solto"""
    s = {}
    s['passaros'] = ([m.laco(398736, 1.0, 14.0, 1.5, limpar=14, alta=700, baixa=8500)], 1.5)
    s['grilos'] = ([m.laco(429181, 2.0, 9.0, 1.5, alta=500, baixa=6000)], 1.5)
    s['pio'] = m.batidas(431746, 6, 0.8, sep=0.7, alta=1200, baixa=8000)
    return s


def cidade(m):
    """trânsito ao longe e gente conversando"""
    s = {}
    s['transito'] = ([m.laco(387991, 0.5, 16.0, 2.0, alta=60, baixa=3500)], 2.0)
    # conversa: multidão de longe por cima dela mesma, atrasada e TOCADA AO CONTRÁRIO, sem os agudos das
    # consoantes: sobra o burburinho; não dá para entender palavra nem reconhecer alguém
    n, c = 9.0, 1.5
    longe = m.laco(360702, 0.3, n, c, alta=150, baixa=2600)
    perto = m.laco(399070, 1.0, n, c, alta=180, baixa=2200)
    s['conversa'] = ([m.soma((longe, 0), (perto[::-1].copy(), -2), (perto, -7), (longe[::-1].copy(), -3))], c)
    return s


BANCOS = {
    'passos': {'sons': passos, 'taxa': '80k'},
    'blocos': {'sons': blocos, 'taxa': '80k'},
    'menu': {'sons': menu, 'taxa': '80k'},
    'estrada': {'sons': estrada, 'taxa': '64k'},
    'tempo': {'sons': tempo, 'taxa': '64k'},
    'agua': {'sons': agua, 'taxa': '64k'},
    'bichos': {'sons': bichos, 'taxa': '64k'},
    'cidade': {'sons': cidade, 'taxa': '56k'},
}
