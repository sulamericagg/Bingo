"""teste de dobra na malha do jogo: fita, gola, gravata e cinto contra a camisa e a calca, com o corpo dobrado (mm; negativo = atravessa)"""
from pecas import *
from anima import *
import anima
S=pickle.load(open(SAI+'malha_leve.pkl','rb'));A=pickle.load(open(SAI+'anim_bruta.pkl','rb'));nomes=list(S)
def reune(P,a,bs):
    V=[P[a]];T=[S[a]['T']];n=len(P[a])
    for b in bs: V.append(P[b]);T.append(S[b]['T']+n);n+=len(P[b])
    return BVHTree.FromPolygons([Vector(v) for v in np.concatenate(V)],np.concatenate(T).tolist())
def olha(rot,G,X):
    P=dict(zip(nomes,pele(S,np.array(G),X)));T=dict(camisa=reune(P,'camisa',('manga_e','ombro_e')),calca=reune(P,'calca',('perna_e',)));r=[]
    for a,b in(('suspensorio','camisa'),('gravata','camisa'),('cinto','calca')):
        d=[]
        for v in P[a]:
            q,n,_,ds=T[b].find_nearest(Vector(v),.05)
            if q is not None: d.append((Vector(v)-q).dot(n)*1000)
        d=np.array(d) if d else np.zeros(1);r.append('%s min %.1f (%.1f%% < -2)'%(a,d.min(),100*(d<-2).mean()))
    print('%-22s chao %5.1f %-11s '%(rot,min(p[:,1].min() for p in P.values())*1000,min(P,key=lambda k:P[k][:,1].min())),' | '.join(r),flush=True)
def pose(**k):
    C={c:np.atleast_2d(np.array(v,float)) if np.ndim(v) else np.array([[float(v)]]) for c,v in {**PAR,**k}.items()};G,X,_=quadro(C,0);gravata([G],0) if 0 else anima.gravata([G],False);return G,X
if __name__=='__main__':
    olha('repouso',[np.eye(3)]*B,POS);olha('cotovelo 110',*pose(ane=(-110,0,0),and_=(-110,0,0)));olha('ombro 120',*pose(bre=(0,0,105),cle=(0,0,15),brd=(-120,0,0)));olha('joelho e quadril',*pose(ike=0.,ikd=0.,cxe=(-90,0,0),cne=(110,0,0),cxd=(-90,0,0),cnd=(90,0,0)));olha('curvado 60',*pose(c1=(20,0,0),c2=(20,0,0),pt=(20,0,0)));olha('para tras 35',*pose(c1=(-12,0,0),c2=(-12,0,0),pt=(-11,0,0)))
    for n,a in A.items():
        mn=[min(p[:,1].min() for p in pele(S,a['G'][f],a['X'][f])) for f in range(0,len(a['G']),2)];f=2*int(np.argmin(mn));olha(f'{n} q{f}',a['G'][f],a['X'][f])
