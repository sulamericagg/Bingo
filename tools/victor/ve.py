"""barro cinza das pecas: python ve.py saida [alta|leve|longe] [y0,y1[,larg]] [vistas]"""
import bpy,pickle
from mostra import *
CORES={'camisa':(.62,.58,.50),'calca':(.10,.10,.105),'tira':(.20,.035,.05),'gravata':(.20,.03,.045),'couro':(.06,.055,.05),'couro_cinto':(.03,.03,.03),'ouro':(.75,.5,.15),'prata':(.6,.6,.58),'sapato':(.03,.03,.03),'sola':(.05,.045,.04),'cadarco':(.03,.03,.03),'botao':(.7,.62,.45),'meia':(.02,.02,.02)}
def grade(p,q='alta'):
    G=p['G'];k={'alta':(1,1),'leve':p['k'],'longe':p['k2']}[q];return G[::k[0],::k[1]]
def poe_tudo(q='alta',cor=True,so=None):
    M={};g=barro()
    for p in pickle.load(open(SAI+'pecas.pkl','rb')):
        if so and p['no'] not in so or q=='longe' and p.get('lod',True) is False: continue
        m=M.setdefault(p['mat'],barro(p['mat'],CORES[p['mat']],{'sapato':.25,'ouro':.3,'prata':.3}.get(p['mat'],.65),p['mat'] in('ouro','prata')) if cor else g);G=grade(p,q);R,C=G.shape[:2];I=np.arange(R*C).reshape(R,C)
        o=obj(p['nome'],G.reshape(-1,3),np.stack([I[:-1,:-1],I[1:,:-1],I[1:,1:],I[:-1,1:]],-1).reshape(-1,4),m)
if __name__=='__main__':
    q=sys.argv[2] if len(sys.argv)>2 else 'alta';f=[int(x) for x in sys.argv[3].split(',')] if len(sys.argv)>3 else [0,1206,300];v=[int(x) for x in sys.argv[4]] if len(sys.argv)>4 else [0,1,2]
    cena();poe_tudo(q,os.environ.get('COR','1')=='1');lado_a_lado(SAI+sys.argv[1],f[:2],float(os.environ.get('ZOOM','.6')),v,f[2] if len(f)>2 else 300)
