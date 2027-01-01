#!/usr/bin/env python3
"""Corpo vestido do Victor (jogo/assets/modelos/victor_corpo*.glb e .jpg), do zero.

  python3 -m venv /tmp/victor/venv && /tmp/victor/venv/bin/pip install bpy numpy scipy pillow
  TRAB=/tmp/victor /tmp/victor/venv/bin/python tools/victor_corpo.py          # tudo, uns 3 minutos
  TRAB=/tmp/victor /tmp/victor/venv/bin/python tools/victor_corpo.py assa glb  # so algumas etapas

Precisa de $TRAB/ref/03-corpo-tres-vistas.jpg (prancha particular, fica fora do repositorio): dela saem as manchas da camisa.
Etapas: baixa (MakeHuman, CC0), corpo, moldes, pano (simulacao no Blender), pecas, assa, anima, glb, confere (lado a lado com a prancha; pede node e playwright).
A malha de longe usa as mesmas texturas. Codigo das etapas em tools/victor/."""
import os,sys,subprocess,urllib.request
AQUI=os.path.dirname(os.path.abspath(__file__));V=os.path.join(AQUI,'victor');TRAB=os.environ.setdefault('TRAB','/tmp/victor');MOD=os.path.join(AQUI,'..','jogo','assets','modelos')
BASE='https://raw.githubusercontent.com/makehumancommunity/mpfb2/master/src/mpfb/data/'
ARQ=['3dobjs/base.obj','rigs/standard/rig.game_engine.json','rigs/standard/weights.game_engine.json']+[f'targets/macrodetails/{a}.target.gz' for a in ('caucasian-male-young','caucasian-male-old','universal-male-young-minmuscle-minweight','universal-male-old-minmuscle-minweight','universal-male-young-averagemuscle-minweight')]
def baixa():
    for a in ARQ:
        d=os.path.join(TRAB,'mh','data',a.replace('macrodetails/',''));
        if not os.path.exists(d): os.makedirs(os.path.dirname(d),exist_ok=True);urllib.request.urlretrieve(BASE+a,d)
def roda(*cs):
    """varios comandos ao mesmo tempo"""
    P=[subprocess.Popen([sys.executable,'-W','ignore',os.path.join(V,c[0]+'.py'),*c[1:]],cwd=V) for c in cs]
    if any([p.wait() for p in P]): sys.exit('parou em '+str(cs))
PASSO=dict(baixa=baixa,corpo=lambda:roda(['corpo']),moldes=lambda:roda(['moldes']),
 pano=lambda:roda(['pano','camisa','grav=.25','dobra=.5','niv=1','quadros=32','passos=5'],['pano','calca','grav=.2','dobra=5','niv=1','quadros=32','passos=5']),
 pecas=lambda:roda(['pecas']),assa=lambda:roda(['assa','0'],['assa','1']),
 glb=lambda:(roda(['glb',os.path.join(TRAB,'sai','glb')]),roda(['anima']),roda(['glb',os.path.join(TRAB,'sai','glb')],['glb',MOD])),
 confere=lambda:roda(['confere'],['tira','lado_a_lado.png','tres(900)']))
if __name__=='__main__':
    for e in sys.argv[1:] or list(PASSO): print('==',e,flush=True);PASSO[e]()
