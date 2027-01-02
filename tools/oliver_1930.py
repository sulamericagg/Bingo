"""Oliver Blackwood em 1930, vivo: refaz oliver_1930.glb, oliver_1930_lod.glb e as texturas em jogo/assets/modelos.
Uso: TRAB=/pasta/de/trabalho python3 tools/oliver_1930.py
As pranchas do personagem NAO estao no repositorio. Ponha em $TRAB/rosto/ref: 51-oliver-vivo-1930.jpg, 55-oliver-tpose.jpg, 56-oliver-rosto.jpg, 57-oliver-expressoes.jpg
Precisa: numpy scipy numba pillow opencv-python-headless mediapipe xatlas meshoptimizer fast-simplification trimesh embreex. Creditos em tools/oliver_1930.LICENCAS.txt"""
import os,sys,subprocess,urllib.request,time
from concurrent.futures import ThreadPoolExecutor as TP
AQUI=os.path.dirname(os.path.abspath(__file__));P=os.path.join(AQUI,'oliver');TRAB=os.environ.setdefault('TRAB','/tmp/oliver_1930');os.environ.setdefault('SAIDA',os.path.join(AQUI,'..','jogo','assets','modelos'))
MH='https://raw.githubusercontent.com/makehumancommunity/mpfb2/master/src/mpfb/data/';ICT='https://raw.githubusercontent.com/USC-ICT/ICT-FaceKit/master/FaceXModel/'
EXPR=[a+s for a in ('browDown','browInnerUp','browOuterUp','cheekPuff','cheekSquint','eyeBlink','eyeLookDown','eyeLookIn','eyeLookOut','eyeLookUp','eyeSquint','eyeWide') for s in ('_L','_R')]+['jawForward','jawLeft','jawOpen','jawRight','mouthClose','mouthDimple_L','mouthDimple_R','mouthFrown_L','mouthFrown_R','mouthFunnel','mouthLeft','mouthLowerDown_L','mouthLowerDown_R','mouthPress_L','mouthPress_R','mouthPucker','mouthRight','mouthRollLower','mouthRollUpper','mouthShrugLower','mouthShrugUpper','mouthSmile_L','mouthSmile_R','mouthStretch_L','mouthStretch_R','mouthUpperUp_L','mouthUpperUp_R','noseSneer_L','noseSneer_R']
def baixa():
    L=[(MH+a,f'{TRAB}/mh/data/{os.path.basename(a)}') for a in ('3dobjs/base.obj','rigs/standard/rig.game_engine.json','rigs/standard/weights.game_engine.json','targets/macrodetails/caucasian-male-young.target.gz','targets/macrodetails/universal-male-young-averagemuscle-minweight.target.gz')]+[('https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',TRAB+'/ict/fl.task'),(ICT+'generic_neutral_mesh.obj',TRAB+'/ict/generic_neutral_mesh.obj')]
    if not os.path.exists(TRAB+'/ict/ict.npz'): L+=[(ICT+n+'.obj',f'{TRAB}/ict/obj/{n}.obj') for n in EXPR+[f'identity{i:03d}' for i in range(100)]]
    def um(a):
        if not os.path.exists(a[1]): os.makedirs(os.path.dirname(a[1]),exist_ok=True);urllib.request.urlretrieve(a[0],a[1]+'.p');os.replace(a[1]+'.p',a[1])
    with TP(12) as t: list(t.map(um,L))
def junta_ict():
    import numpy as np
    if os.path.exists(TRAB+'/ict/ict.npz'): return
    v=lambda f:np.array([l.split()[1:4] for l in open(f) if l.startswith('v ')],'f4');b=v(TRAB+'/ict/generic_neutral_mesh.obj');g=lambda n:v(f'{TRAB}/ict/obj/{n}.obj')-b
    with TP(4) as t: np.savez(TRAB+'/ict/ict.npz',base=b,ex=np.stack(list(t.map(g,EXPR))),idn=np.stack(list(t.map(g,[f'identity{i:03d}' for i in range(100)]))),nomes=np.array(EXPR))
def roda(*cs):
    """etapas que nao dependem uma da outra rodam juntas"""
    L=[(c,subprocess.Popen([sys.executable,os.path.join(P,c+'.py')],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)) for c in cs]
    for c,p in L:
        s=p.communicate()[0]
        if p.returncode: print(s);sys.exit('parou em '+c)
        print(c,'|',([x for x in s.strip().split('\n') if x] or ['ok'])[-1][:200],flush=True)
if __name__=='__main__':
    t=time.time();falta=[f for f in ('51-oliver-vivo-1930','55-oliver-tpose','56-oliver-rosto','57-oliver-expressoes') if not os.path.exists(f'{TRAB}/rosto/ref/{f}.jpg')]
    if falta: sys.exit('faltam pranchas em '+TRAB+'/rosto/ref: '+', '.join(falta))
    os.makedirs(os.environ['SAIDA'],exist_ok=True);baixa();junta_ict();roda('pontos_malha','pontos_prancha');roda('ajusta');roda('solto');roda('pele','olho','cilio','expressao','monta');roda('cabelo');roda('exporta');print(round(time.time()-t),'s')
