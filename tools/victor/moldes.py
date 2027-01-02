"""Moldes da camisa e da calca: cada um e uma grade de quadrados por painel (frente/costas, lado e/d, manga), costurada nas bordas comuns.
Cada painel guarda as coordenadas do tecido em metros (u na trama, v no fio) para a textura cair certa."""
from comum import *
import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
def itp(x,t): t=np.array(t,float);o=np.argsort(t[:,0]);return np.interp(x,t[o,0],t[o,1])
def curva(pts,n,k=None):
    """n pontos igualmente espacados numa curva suave pelos pontos dados"""
    from scipy.interpolate import PchipInterpolator,CubicSpline
    p=np.array(pts,float);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))];c=(CubicSpline if len(p)>3 else PchipInterpolator)(d,p);f=c(np.linspace(0,d[-1],400));e=np.r_[0,np.cumsum(np.linalg.norm(np.diff(f,axis=0),axis=1))]
    t=np.linspace(0,e[-1],n) if k is None else np.asarray(k)*e[-1];return np.stack([np.interp(t,e,f[:,i]) for i in range(3)],1)
def selip(a,e=2.5): c,s=np.cos(a),np.sin(a);return np.sign(c)*np.abs(c)**(2/e),np.sign(s)*np.abs(s)**(2/e)
# silhuetas tiradas da prancha 03 (altura -> metros)
LC=[(1.06,.134),(1.132,.137),(1.156,.150),(1.18,.156),(1.205,.158),(1.25,.157),(1.30,.157),(1.35,.160),(1.40,.163),(1.6,.163)]
FC=[(1.06,.118),(1.132,.122),(1.156,.130),(1.20,.127),(1.30,.115),(1.40,.100),(1.48,.082),(1.55,.06)]
TC=[(1.06,-.060),(1.132,-.062),(1.156,-.074),(1.185,-.083),(1.25,-.096),(1.31,-.107),(1.37,-.108),(1.45,-.110),(1.50,-.104),(1.56,-.085),(1.6,-.06)]
def anel_tronco(h,a,lc=LC,fc=FC,tc=TC,e=2.5):
    """a=0 no lado esquerdo, pi/2 na frente"""
    w=itp(h,lc);f=itp(h,fc);b=itp(h,tc);c=(f+b)/2;x,z=selip(a,e);return np.stack([w*x,np.broadcast_to(h,np.shape(x)),c+(f-b)/2*z],-1)
class Malha:
    """junta paineis em grade; vertices iguais viram um so"""
    def __init__(s): s.V=[];s.F=[];s.ix={};s.P=[]
    def pt(s,p):
        k=tuple(np.round(p,5))
        if k not in s.ix: s.ix[k]=len(s.V);s.V.append(np.array(p,float))
        return s.ix[k]
    def painel(s,nome,G,inv=False,fecha=False):
        """G[lin,col,3]"""
        I=np.array([[s.pt(p) for p in l] for l in G]);r,c=I.shape;fs=len(s.F)
        for i in range(r-1):
            for j in range(c-1):
                q=[I[i,j],I[i,j+1],I[i+1,j+1],I[i+1,j]];s.F.append(q if inv else q[::-1])
        s.P.append(dict(nome=nome,I=I,inv=inv,f0=fs,f1=len(s.F)));return I
    def fim(s): return np.array(s.V),np.array(s.F)
def relaxa(V,F,fixo,bvh,folga,n=60,alvo=None,ka=0.):
    """suaviza a grade sem entrar no corpo"""
    E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,3]],F[:,[3,0]]]);E=np.unique(np.sort(E,1),axis=0);g=np.bincount(E.ravel(),minlength=len(V)).astype(float)
    V=V.copy();liv=~fixo
    for k in range(n):
        S=np.zeros_like(V)
        for a in range(3): S[:,a]=np.bincount(E[:,0],V[E[:,1],a],len(V))+np.bincount(E[:,1],V[E[:,0],a],len(V))
        V[liv]+=.5*(S[liv]/g[liv,None]-V[liv])
        if alvo is not None: V[liv]+=ka[liv,None]*(alvo[liv]-V[liv])
        if k%3==0 or k==n-1: fora(V,bvh,folga,liv)
    return V
def fora(V,bvh,folga,quais=None):
    fo=np.broadcast_to(folga,len(V))
    for i in (range(len(V)) if quais is None else np.where(quais)[0]):
        p,nn,_,d=bvh.find_nearest(Vector(V[i]),.08)
        if p is None: continue
        dd=(Vector(V[i])-p).dot(nn)
        if d<fo[i] or dd<0:
            if dd>-.06: V[i]=np.array(p+nn*fo[i]) if dd<0 else np.array(p+(Vector(V[i])-p).normalized()*fo[i]) if d>1e-5 else np.array(p+nn*fo[i])
def bvh_corpo(junto=True):
    z=np.load(SAI+'corpo.npz');V,F,M=z['V'].copy(),z['F'],z['M'];tr=M[:,:5].sum(1)
    # o tronco cabe dentro da silhueta com 9 mm de folga
    for _ in range(2):
        h=V[:,1];q=suave(.3,.8,tr)*suave(.97,1.05,h)*(1-suave(1.42,1.56,h));f,b,w=itp(h,FC)-.009,itp(h,TC)+.009,itp(h,LC)-.009;c=(f+b)/2;r=(np.abs(V[:,0]/w)**2.5+np.abs((V[:,2]-c)/((f-b)/2))**2.5)**.4;k=1+(np.where(r>1,1/np.maximum(r,1e-6),1)-1)*q;V[:,0]*=k;V[:,2]=c+(V[:,2]-c)*k
    Ar=np.concatenate([F[:,[k,(k+1)%4]] for k in range(4)]);g=np.bincount(Ar.ravel(),minlength=len(V))
    for it in range(36):
        S=np.stack([np.bincount(Ar[:,0],V[Ar[:,1],a],len(V))+np.bincount(Ar[:,1],V[Ar[:,0],a],len(V)) for a in range(3)],1)/np.maximum(g,1)[:,None];V=V+(.5 if it%2==0 else -.515)*(S-V) if it<24 else V+.35*tr[:,None]*(S-V)
    return BVHTree.FromPolygons([Vector(p) for p in V],[list(map(int,f)) for f in F]),V,F,M
# ---------------------------------------------------------------- camisa
NC=16;NB=16;NA=12;NM=40      # colunas por quarto, linhas ate a axila, linhas da cava, linhas da manga
CAVA_F=[(.160,1.375,-.020),(.148,1.405,.022),(.146,1.455,.030),(.158,1.505,.006),(.170,1.530,-.030)]
CAVA_T=[(.160,1.375,-.020),(.152,1.405,-.062),(.150,1.455,-.076),(.160,1.505,-.062),(.170,1.530,-.030)]
GOLA_F=[(0,1.512,.060),(.030,1.527,.046),(.054,1.566,.010),(.061,1.598,-.026)]
GOLA_T=[(0,1.614,-.058),(.030,1.612,-.053),(.052,1.606,-.040),(.061,1.598,-.026)]
OMBRO=[(.061,1.598,-.026),(.110,1.567,-.030),(.170,1.530,-.030)]
def manga_eixo(t):
    o=L(.172,1.468,-.022);p=curva([o,(.198,1.363,-.031),(.228,1.193,-.026),(.252,1.051,-.003),(.2735,.9305,.0275)],200);e=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))];x=np.stack([np.interp(t*e[-1],e,p[:,i]) for i in range(3)],-1);return x,e[-1]
RMX=[(0,.050),(.2,.050),(.4,.049),(.52,.047),(.7,.041),(.9,.037),(1,.0335)]
RMZ=[(0,.074),(.15,.071),(.3,.064),(.5,.056),(.7,.053),(.9,.050),(1,.0465)]
def camisa():
    m=Malha();tv=np.r_[np.linspace(0,1,NB+1)];H=1.085+(1.375-1.085)*tv;ang=np.linspace(np.pi/2,0,NC+1);paineis={}
    for lado,nome in ((1,'frente'),(-1,'costas')):
        cava=curva(CAVA_F if lado>0 else CAVA_T,NA+1);gola=curva(GOLA_F if lado>0 else GOLA_T,NC//2+1);om=curva(OMBRO,NC//2+1);topo=np.concatenate([gola,om[1:]])
        cz=topo[0];hc=np.r_[1.085+(1.375-1.085)*tv*1.0,[1.375+(cz[1]-1.375)*k/NA for k in range(1,NA+1)]]
        G=np.zeros((NB+NA+1,NC+1,3))
        for i,h in enumerate(H): G[i]=anel_tronco(h,lado*ang)
        esq=np.array([anel_tronco(h,np.array([lado*np.pi/2]))[0] for h in hc]);esq[-1]=cz;esq[:,0]=0
        G[NB,-1]=cava[0];C=G[NB].copy();lin=np.linspace(0,1,NC+1)[:,None]
        for k in range(1,NA+1):
            s=k/NA;a,b=esq[NB+k],cava[k]
            base=(1-s)*C+s*topo;G[NB+k]=base+(1-lin)*(a-((1-s)*C[0]+s*topo[0]))+lin*(b-((1-s)*C[-1]+s*topo[-1]))
        paineis[nome]=G
    nr=2*NA;loop=np.concatenate([paineis['frente'][NB:,-1],paineis['costas'][NB:,-1][::-1][1:]])  # axila, frente, ombro, costas, axila
    th=np.zeros(nr+1);th[:NA+1]=np.linspace(np.pi,0,NA+1);th[NA:]=np.linspace(0,-np.pi,NA+1)
    G=np.zeros((NM+1,nr+1,3));ts=np.linspace(0,1,NM+1)
    for i,t in enumerate(ts):
        c,_=manga_eixo(np.array(t));c2,_=manga_eixo(np.array(min(1,t+.02)));c1,_=manga_eixo(np.array(max(0,t-.02)));y=un(c2-c1)
        # no alto o anel acompanha a inclinacao da cava
        k=1-suave(0,.30,t);y=un(y*(1-.55*k)+L(.8,-.35,0)*.55*k);x=un(L(1,0,0)-y*y[0]);z=np.cross(x,y);z=-z if z[2]<0 else z
        a,b=selip(th,2.2);tubo=c+x*(a*itp(t,RMX))[:,None]+z*(b*itp(t,RMZ))[:,None];q=suave(0,.17,t);G[i]=(1-q)*(loop+(c-manga_eixo(np.array(0.))[0])*.9)+q*tubo
    G[0]=loop;G[:,-1]=G[:,0];paineis['manga']=G
    for s,suf in ((1,'e'),(-1,'d')):
        e=np.array([s,1,1]);m.painel('frente_'+suf,paineis['frente']*e,inv=s>0);m.painel('costas_'+suf,paineis['costas']*e,inv=s<0);m.painel('manga_'+suf,paineis['manga']*e,inv=s<0)
    V,F=m.fim();return V,F,m.P
# ---------------------------------------------------------------- calca
PC=16;PA=16;PB=44
LP=[(.828,.1775),(.91,.177),(.966,.173),(1.02,.167),(1.08,.151),(1.105,.1430),(1.152,.1405)]
FP=[(.828,.131),(.91,.133),(.966,.136),(1.02,.138),(1.08,.135),(1.105,.130),(1.152,.1265)]
TP=[(.828,-.076),(.91,-.083),(.966,-.087),(1.02,-.085),(1.08,-.076),(1.105,-.070),(1.152,-.0655)]
yh=lambda y:(CHAO-y)/ESC
LE=[(yh(y),v) for y,v in ((640,.1775),(660,.178),(695,.177),(730,.1755),(765,.174),(800,.176),(835,.179),(870,.183),(905,.1864),(940,.189),(975,.190),(1010,.189),(1045,.187),(1090,.184))]
LI=[(yh(y),v) for y,v in ((640,.006),(660,.013),(695,.018),(730,.0275),(765,.0356),(800,.0445),(835,.052),(870,.057),(905,.060),(940,.0620),(975,.064),(1010,.069),(1045,.0735),(1090,.077))]
LF=[(yh(y),v) for y,v in ((640,.130),(660,.126),(695,.121),(730,.115),(765,.108),(800,.101),(835,.093),(870,.085),(905,.077),(940,.070),(975,.065),(1010,.063),(1045,.066),(1090,.073))]
LT=[(yh(y),v) for y,v in ((640,-.074),(660,-.071),(695,-.066),(730,-.068),(765,-.069),(800,-.073),(835,-.077),(870,-.080),(905,-.081),(940,-.080),(975,-.080),(1010,-.081),(1045,-.079),(1090,-.077))]
CROTCH=L(0,.828,.016);BARRA=.0975
def barra(V):
    """altura sem a inclinacao da barra (a barra desce atras)"""
    return V[...,1]-.215*(V[...,2]+.002)*(1-suave(.10,.40,V[...,1]))
def calca():
    m=Malha();pn={}
    hc=np.linspace(1.146,.828,PA+1);hl=.828-(.828-BARRA)*np.linspace(0,1,PB+1)
    for lado,nome in ((1,'frente'),(-1,'costas')):
        cen=curva([(0,1.146,itp(1.146,FP)),(0,1.0,itp(1.0,FP)-.002),(0,.90,.108),(0,.848,.062),tuple(CROTCH)] if lado>0 else [(0,1.146,itp(1.146,TP)),(0,1.0,itp(1.0,TP)+.008),(0,.91,-.066),(0,.852,-.034),tuple(CROTCH)],PA+1)
        G=np.zeros((PA+PB+1,PC+1,3));a=np.linspace(np.pi/2,0,PC+1)*lado;b=np.linspace(np.pi,0,PC+1)*lado;lin=np.linspace(0,1,PC+1)[:,None]
        for i,h in enumerate(hc):
            q=suave(.35,1,i/PA);r=anel_tronco(h,a,LP,FP,TP,2.6);c=perna(h,b);g=(1-q)*r+q*c;G[i]=g+(1-lin)**1.5*(cen[i]-g[0])
        for i,h in enumerate(hl):
            g=perna(h,b);q=1-suave(0,.10,(.828-h));G[PA+i]=g+q*(1-lin)**1.5*(L(0 if i==0 else .003,h,CROTCH[2])-g[0])
        G[PA,0]=CROTCH;pn[nome]=G
    for G in pn.values(): w=1-suave(.10,.40,G[...,1]);G[...,1]+=.215*(G[...,2]+.002)*w
    # costura lateral e de dentro iguais nos dois paineis
    for j,i0 in ((-1,0),(0,PA)):
        md=(pn['frente'][i0:,j]+pn['costas'][i0:,j])/2;pn['frente'][i0:,j]=md;pn['costas'][i0:,j]=md
    for s,suf in ((1,'e'),(-1,'d')):
        e=np.array([s,1,1]);m.painel('frente_'+suf,pn['frente']*e,inv=s<0);m.painel('costas_'+suf,pn['costas']*e,inv=s>0)
    V,F=m.fim();return V,F,m.P
def perna(h,b):
    o,i,f,t=itp(h,LE),itp(h,LI),itp(h,LF),itp(h,LT);x,z=selip(b,2.15);return np.stack([(o+i)/2+(o-i)/2*x,np.broadcast_to(h,np.shape(x)),(f+t)/2+(f-t)/2*z],-1)
def monta(nome):
    b,_,_,_=bvh_corpo();V,F,P=camisa() if nome=='camisa' else calca();viz=np.zeros(len(V),int);E=np.concatenate([F[:,[k,(k+1)%4]] for k in range(4)]);Eu,c=np.unique(np.sort(E,1),axis=0,return_counts=True);fixo=np.zeros(len(V),bool);fixo[Eu[c==1].ravel()]=True
    if nome=='camisa':
        ka=np.where(V[:,1]<1.36,.25,.03);ka=np.where(np.abs(V[:,0])>.185,.18,ka);V=relaxa(V,F,fixo,b,.007,40,V.copy(),ka)
    else: V=relaxa(V,F,fixo,b,.006,16,V.copy(),np.full(len(V),.3))
    return V,F,P
if __name__=='__main__':
    for n in sys.argv[1:] or ['camisa','calca']:
        V,F,P=monta(n);print(n,V.shape,F.shape,[(p['nome'],p['I'].shape) for p in P]);import pickle;pickle.dump((V,F,P),open(SAI+n+'_molde.pkl','wb'))
        E=np.concatenate([F[:,[k,(k+1)%4]] for k in range(4)]);_,c=np.unique(np.sort(E,1),axis=0,return_counts=True);N=normais(V,F);print(' bordas',(c==1).sum(),'nao-manifold',(c>2).sum(),'sentido',np.mean((N*(V-V.mean(0)))[:,[0,2]].sum(1)>0))
