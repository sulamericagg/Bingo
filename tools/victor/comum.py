"""Base comum do corpo do Victor. Tudo em metros, y para cima, frente em +z, lado esquerdo do personagem em +x (igual ao glTF).
TRAB = pasta de trabalho fora do repositorio, com mh/data (MakeHuman, CC0) e ref/ (pranchas particulares)."""
import os,sys,math,numpy as np
TRAB=os.environ.get('TRAB','/tmp/victor');MH=TRAB+'/mh/data/';REF=TRAB+'/ref/';SAI=TRAB+'/sai/';os.makedirs(SAI,exist_ok=True)
AQUI=os.path.dirname(os.path.abspath(__file__));MOD=os.path.join(AQUI,'..','..','jogo','assets','modelos')
ESC=617.;CHAO=1151.;CX=(757.,1278.,1863.)   # prancha 03: pixels por metro, chao, centro de cada vista
L=lambda *a:np.array(a,float)
# juntas medidas na prancha (lado esquerdo)
J={'quadril':L(0,.965,.012),'coluna1':L(0,1.07,.012),'coluna2':L(0,1.19,-.008),'peito':L(0,1.33,-.030),'pescoco':L(0,1.545,-.030),'cabeca':L(0,1.645,.004),
 'clavicula':L(.022,1.495,.0),'braco':L(.152,1.480,-.020),'antebraco':L(.2294,1.1919,-.0222),'mao':L(.2746,.9103,.0338),'mao_fim':L(.294,.760,.049),
 'coxa':L(.086,.925,.008),'canela':L(.108,.505,.010),'pe':L(.136,.092,-.022),'dedos':L(.150,.030,.100),'dedos_fim':L(.158,.022,.175)}
OSSOS=[('quadril',None),('coluna1','quadril'),('coluna2','coluna1'),('peito','coluna2'),('pescoco','peito'),('cabeca','pescoco')]
for s in 'ed': OSSOS+=[('clavicula_'+s,'peito'),('braco_'+s,'clavicula_'+s),('antebraco_'+s,'braco_'+s),('mao_'+s,'antebraco_'+s)]
for s in 'ed': OSSOS+=[('coxa_'+s,'quadril'),('canela_'+s,'coxa_'+s),('pe_'+s,'canela_'+s),('dedos_'+s,'pe_'+s)]
OSSOS+=[('gravata1','peito'),('gravata2','gravata1')]
J['gravata1']=L(0,1.478,.085);J['gravata2']=L(0,1.30,.112)
def pose_t():
    """rotacoes globais da pose em T (bracos na horizontal): e como o esqueleto abre no glb; a malha foi presa na pose A"""
    G=[np.eye(3)]*len(NO)
    for s,m in (('e',1),('d',-1)):
        c,b,a,h=(NO.index(x+s) for x in('clavicula_','braco_','antebraco_','mao_'));G[c]=rot([0,0,1],9*m);G[b]=mira(POS[a]-POS[b],L(m,0,0));G[a]=mira(POS[h]-POS[a],L(m,0,0));G[h]=G[a]
    return np.array(G)
def junta(n):
    if n.endswith('_e'): return J[n[:-2]].copy()
    if n.endswith('_d'): return J[n[:-2]]*[-1,1,1]
    return J[n].copy()
NO=[o for o,_ in OSSOS];PAI=[NO.index(p) if p else -1 for _,p in OSSOS];POS=np.array([junta(n) for n in NO])
P3=lambda V:np.stack([V[...,0],-V[...,2],V[...,1]],-1)      # para o Blender
D3=lambda V:np.stack([V[...,0],V[...,2],-V[...,1]],-1)      # de volta
def un(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-12)
def suave(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1);return t*t*(3-2*t)
def normais(V,F):
    N=np.zeros_like(V);F=np.asarray(F)
    T=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]) if F.shape[1]==4 else F
    c=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])
    for k in range(3): np.add.at(N,T[:,k],c)
    return un(N)
def rot(e,g):
    e=un(np.array(e,float));g=math.radians(g);K=np.array([[0,-e[2],e[1]],[e[2],0,-e[0]],[-e[1],e[0],0]]);return np.eye(3)+math.sin(g)*K+(1-math.cos(g))*K@K
def mira(a,b):
    a,b=un(a),un(b);x=np.cross(a,b);K=np.array([[0,-x[2],x[1]],[x[2],0,-x[0]],[-x[1],x[0],0]]);return np.eye(3)+K+K@K/(1+a@b)
