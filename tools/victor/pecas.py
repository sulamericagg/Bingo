"""Junta o pano simulado e modela as pecas duras e as costuradas: gola, punho, vista, suspensorio, gravata, cinto, broche, botoes, sapatos.
Tudo e remendo em grade (lin x col) em alta; a malha leve e a mesma grade com passo maior, entao alta e leve casam ponto a ponto na hora de assar."""
from comum import *
import moldes,bpy,pickle
from moldes import itp,curva,selip
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from scipy.interpolate import CubicSpline,PchipInterpolator
from scipy import ndimage as nd
GANHO=dict(camisa=1.25,calca=1.1);PC=[];SUF=os.environ.get('SUF','')   # remendos
def rem(nome,no,mat,G,kr,kc,kr2=None,kc2=None,peso='corpo',dens=1.,uv=None,frag=None,lado=1,**x):
    """kr,kc: passo da malha do jogo; kr2,kc2: passo da malha de longe; uv: nome do remendo cujo pedaco de textura reaproveita"""
    G=np.asarray(G,float);R,C=G.shape[:2];assert (R-1)%kr==0 and (C-1)%kc==0,(nome,G.shape,kr,kc);kr2=kr2 or kr;kc2=kc2 or kc;assert (R-1)%kr2==0 and (C-1)%kc2==0,(nome,G.shape,kr2,kc2)
    if mat not in('camisa','calca','meia') or nome in('vista','passador') or nome.startswith('punho'):   # lado de fora para fora
        a=G[:-1,:-1];n=np.cross(G[1:,:-1]-a,G[1:,1:]-a)+np.cross(G[1:,1:]-a,G[:-1,1:]-a);m=(a+G[1:,1:])/2;ar=np.linalg.norm(n,axis=2);c=(m*ar[...,None]).sum((0,1))/ar.sum()
        if mat=='tira' or nome in('vista','cinto','ponta_cinto') or nome.startswith('faixa'): c=L(0,c[1],0) if nome!='ponta_cinto' else c-L(0,0,.2)
        if nome.startswith('punho'): f=slice(12,23);v=((m-G[14].mean(0))*n)[f].sum()
        elif nome.startswith(('sola','salto')): v=((m-c)*n).sum()
        else: v=((m-c)*n).sum()
        if v<0: G=G[:,::-1]
    if x.get('inv'): G=G[:,::-1]
    if nome.startswith(('bainha','beira','meia','gola')):   # forro olha para dentro; meia e gola para fora
        i={'b':R-2,'m':1,'g':20}[nome[0]];a,d_=G[i],G[i+1];n=np.cross(d_[:-1]-a[:-1],d_[1:]-a[:-1]);c=G[i].mean(0) if nome[0]!='g' else L(0,a[:,1].mean(),0.);v=(((a[:-1]+d_[1:])/2-c)*n*[1,0,1]).sum()
        if (v>0)==(nome[0]=='b'): G=G[:,::-1]
    PC.append(dict(nome=nome,no=no,mat=mat,G=G,k=(kr,kc),k2=(kr2,kc2),peso=peso,dens=dens,uv=uv,**x));return PC[-1]
def esp(G,**k):
    """espelha para o lado direito; a ordem das colunas vira para o lado de fora continuar de fora"""
    H=G[:,::-1]*np.array([-1,1,1]);return H
def eixo1(A,n,t=None,tipo='c'):
    """reamostra A ao longo do eixo 0 em n pontos por spline de corda"""
    A=np.asarray(A,float);d=np.linalg.norm(np.diff(A,axis=0),axis=-1);d=d.reshape(len(A)-1,-1).mean(1);s=np.r_[0,np.cumsum(np.maximum(d,1e-6))];s/=s[-1]
    f=(CubicSpline if tipo=='c' else PchipInterpolator)(s,A,axis=0);x=np.linspace(0,1,n) if t is None else t;return f(x)
def nos(A,m):
    """como eixo1, mas passa exatamente pelos pontos de controle: m subdivisoes entre cada par (pchip, sem estouro)"""
    A=np.asarray(A,float);s=np.arange(len(A),dtype=float);return PchipInterpolator(s,A,axis=0)(np.linspace(0,len(A)-1,(len(A)-1)*m+1))
def bvh(V,F): return BVHTree.FromPolygons([Vector(p) for p in V],[list(map(int,f)) for f in F])
def raio(b,o,d):
    r=b.ray_cast(Vector(o),Vector(un(np.array(d,float))));return (None,None) if r[0] is None else (np.array(r[0]),np.array(r[1]))
def perto(b,p): r=b.find_nearest(Vector(p));return np.array(r[0]),np.array(r[1])
def lim(A,s,ax=0): return nd.gaussian_filter1d(A,s,axis=ax,mode='nearest')
# ------------------------------------------------------------ pano final
def suaviza(D,G,n):
    E=np.unique(np.sort(np.concatenate([G[:,[k,(k+1)%4]] for k in range(4)]),1),axis=0);g=np.bincount(E.ravel(),minlength=len(D))[:,None]
    from scipy.sparse import coo_matrix
    A=coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(len(D),)*2).tocsr()
    for _ in range(n): D=.5*D+.5*(A@D)/g
    return D
def pano(nome,alfa):
    z=np.load(SAI+nome+SUF+'_pano.npz');X,W,G=z['V'],z['W'],z['G'];H=pickle.load(open(SAI+nome+SUF+'_paineis.pkl','rb'));D=X-W;fi=(H[0]['I'].shape[1]-1)//16==4;lo=suaviza(D,G,260 if fi else 70);P=W+(1. if fi else GANHO[nome])*(D-lo)+alfa*lo
    if nome=='calca': k=suave(.099,.19,moldes.barra(W))[:,None];P=W*(1-k)+P*k
    return suaviza(P,G,2 if fi else 0),G,H
# ------------------------------------------------------------ fita: caminho no tecido, com espessura
def fita(cam,nor,w,th,n,col=7,pula=0.,ponta=None,arred=.0006):
    """cam [m,3] centro; nor [m,3] para fora; w largura (numero ou vetor). devolve grade [n,5*?]: dobra a borda para dentro"""
    c=eixo1(cam,n);N=un(eixo1(nor,n));T=un(np.gradient(c,axis=0));S=un(np.cross(T,N));N=un(np.cross(S,T));w=np.broadcast_to(w,n) if np.ndim(w)==0 else np.interp(np.linspace(0,1,n),np.linspace(0,1,len(w)),w)
    u=np.linspace(-1,1,col);pr=[(-1,-th),(-1,-arred*1.5)]+[(x*(1-.0) if abs(x)<1 else x*(1-.03),0) for x in u]+[(1,-arred*1.5),(1,-th)]
    G=np.stack([c+S*(w/2*a)[:,None]+N*b for a,b in pr],1);return G,c,N,S
def sobre(b,pts,centro,folga,sm=3,it=5):
    """deita o caminho na roupa: cada ponto vai ao tecido na direcao que sai do centro do corpo; depois estica como cinta (nao entra nas covas)"""
    P=np.array(pts,float);N=np.zeros_like(P);x0=P[:,0].copy()
    for _ in range(it+3):
        P[:,0]=x0
        for i,p in enumerate(P):
            q,n=perto(b,p);P[i]=q+n*folga
            N[i]=n
        P[1:-1]=lim(P,sm)[1:-1]
    for i,p in enumerate(P):
        q,n=perto(b,p)
        if (p-q)@n<folga*.6: P[i]=q+n*folga*.6
    return P,un(lim(N,6))
# ------------------------------------------------------------ pecas pequenas
def toro(c,N,S,T,a,b,r,nr=8,m=4,canto=.35):
    """aro retangular arredondado (fivela): centro c, eixos S (largura a) e T (altura b), normal N, raio do fio r"""
    k=[]
    for sx,sy,a0 in ((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
        q=canto*min(a,b)
        for g in np.linspace(0,90,m): k.append((sx*(a-q)+q*math.cos(math.radians(a0+g)),sy*(b-q)+q*math.sin(math.radians(a0+g)),math.radians(a0+g)))
    k.append(k[0]);G=[]
    for x,y,g in k:
        d=S*math.cos(g)+T*math.sin(g);p=c+S*x+T*y;G.append([p+d*(r*math.cos(t))+N*(r*.8*math.sin(t)) for t in np.linspace(0,2*np.pi,nr+1)])
    return np.array(G)
def disco(c,N,r,h,ns=12,perf=((0,1),(.55,.85),(.72,1.15),(.92,1.0),(1,.45),(1,-.3))):
    N=un(N);S=un(np.cross(N,L(0,1,.1)));T=np.cross(N,S);return np.array([[c+(S*math.cos(t)+T*math.sin(t))*(r*a)+N*(h*b) for t in np.linspace(0,2*np.pi,ns+1)] for a,b in perf])
def tubo(P,r,ns=6,up=None):
    P=np.asarray(P,float);T=un(np.gradient(P,axis=0));u=L(.1,1,.2) if up is None else up;A=un(np.cross(T,u));B=np.cross(T,A);r=np.broadcast_to(r,len(P));return np.stack([P+(A*math.cos(t)+B*math.sin(t))*r[:,None] for t in np.linspace(0,2*np.pi,ns+1)],1)
def pingo(secs,ns=12):
    """solido torneado livre: secs = [(centro, eixoA, eixoB)] em elipses; fecha nas pontas"""
    return np.array([[c+a*np.sign(math.cos(t))*abs(math.cos(t))**.75+b*np.sign(math.sin(t))*abs(math.sin(t))**.75 for t in np.linspace(0,2*np.pi,ns+1)] for c,a,b in secs])
def fino(G,mr,mc,tr='p',tc='c'):
    """grade de controle -> grade fina, passando pelos pontos"""
    A=nos(G,mr) if tr=='p' else CubicSpline(np.arange(len(G)),G,axis=0)(np.linspace(0,len(G)-1,(len(G)-1)*mr+1));B=np.swapaxes(A,0,1);fe=np.allclose(B[0],B[-1],atol=1e-7)
    if tc=='p': C=nos(B,mc)
    else:
        if fe: B=B.copy();B[-1]=B[0]
        C=CubicSpline(np.arange(len(B)),B,axis=0,bc_type='periodic' if fe else 'not-a-knot')(np.linspace(0,len(B)-1,(len(B)-1)*mc+1))
    return np.swapaxes(C,0,1)
# ------------------------------------------------------------ montagem
def camisa():
    V,F,H=pano('camisa',.35);N=normais(V,F);b=bvh(V,F);P={h['nome']:h for h in H}
    return V,F,P,b
def caminho_frente(s,b):
    p=curva([(-s*-.0975,1.190,.150),(s*.0965,1.25,.14),(s*.094,1.36,.125),(s*.089,1.46,.10),(s*.088,1.53,.055),(s*.092,1.585,-.010),(s*.088,1.585,-.045),(s*.070,1.54,-.09),(s*.041,1.478,-.115),(s*.012,1.436,-.125)],70);return p
def monta():
    VC,FC_,bc=calca();V,F,P,b=camisa()
    # suspensorio primeiro: o tecido cede por baixo dele
    tiras=[];LS=.0315
    for s in (1,-1):
        c,n=sobre(b,caminho_frente(s,b),0,.0032);tiras.append((c,n,s))
    c,n=sobre(b,curva([(0,1.415,-.13),(0,1.33,-.13),(0,1.27,-.12),(0,1.213,-.10)],30),0,.0036);tiras.append((c,n,0))
    fitas=[]
    for c,n,s in tiras:
        G,cc,N_,S_=fita(c,n,LS,.0022,121 if s else 61,col=7);fitas.append((G,cc,N_,S_,s))
    # prensa a camisa sob as fitas
    for G,cc,N_,S_,s in fitas:
        from scipy.spatial import cKDTree
        d,i=cKDTree(cc).query(V);q=V-cc[i];lat=np.abs((q*S_[i]).sum(1));alt=(q*N_[i]).sum(1);k=1-suave(LS/2,LS/2+.012,lat);k=np.where(d<.06,k,0);al=np.minimum(alt,-.0032);V=V+N_[i]*((al-alt)*k)[:,None]
    V=suaviza(V,F,1);b=bvh(V,F)
    for nm,h in P.items():
        I=h['I'];G=V[I]
        if nm.startswith('manga'): G=G if not h['inv'] else G
        k=(G.shape[1]-1)//(24 if nm.startswith('manga') else 16);rem(nm,'camisa','camisa',G,k,k,2*k,2*k,inv=h['inv'])
    # vista da camisa (aba dos botoes)
    fr=V[P['frente_e']['I'][:,0]];c=eixo1(fr[::112//(len(fr)-1)*0+2],49);
    _,nn=zip(*[perto(b,p) for p in c]);nn=un(lim(np.array(nn)*[0,1,1],5));c=lim(c,2)+nn*.0022;G,cc,N_,S_=fita(c,nn,.033,.0024,49,col=5);rem('vista','camisa','camisa',G,4,1,8,2)
    for h_ in (1.505,1.43,1.34,1.25,1.16):
        i=np.argmin(np.abs(cc[:,1]-h_));rem('botao',"camisa",'botao',fino(disco(cc[i],N_[i],.0052,.0016,8),1,1),1,1,1,2,uv='botao',peso=('ponto',cc[i]))
    gola(b);
    for s in (1,-1): punho(s)
    suspensorio(fitas,b,bc);gravata(b);cinto(bc,VC);broche(fitas)
    for s in (1,-1): sapato(s)
    return b
def gola(b):
    # meia gola: de tras (0) ate a ponta (4); base do pe, boca, borda da aba
    B=[(0,1.603,-.052),(.038,1.598,-.040),(.055,1.584,-.014),(.045,1.560,.030),(.014,1.532,.060)]
    T=[(0,1.653,-.036),(.034,1.643,-.026),(.0485,1.625,-.003),(.0435,1.599,.037),(.0195,1.571,.0650)]
    E=[(0,1.604,-.068),(.044,1.599,-.059),(.0765,1.584,-.022),(.0770,1.555,.036),(.0605,1.5225,.0865)]
    n=33;t=np.linspace(0,1,n);B,T,E=[PchipInterpolator(np.linspace(0,1,5),np.array(x),axis=0)(t) for x in (B,T,E)]
    M=np.concatenate([np.stack([B,T,E],1)[::-1]*[-1,1,1],np.stack([B,T,E],1)[1:]],0)   # col 0 = direita, ultima = esquerda
    for k in range(3): M[:,k]=lim(M[:,k],1.1) if k!=2 else M[:,k]
    m=len(M);L_=[]
    for j in range(m):
        B_,T_,E_=M[j];o=un((E_-B_)*[1,0,1]+1e-9);o=un(T_*[1,0,1]-L(0,0,.012)) if np.linalg.norm(o)<.1 else o
        bar=E_+o*.0014;meio=(T_+E_)/2+o*.0055+L(0,.003,0);im=(T_+B_)/2+o*.0012
        L_.append([B_-o*.0015,im,T_-L(0,.003,0)-o*.0006,T_+o*.0016,T_+o*.0044-L(0,.0035,0),meio,bar,E_-o*.0012-L(0,.0012,0),(T_+E_)/2+o*.0025])
    G=np.swapaxes(np.array(L_),0,1);G=fino(G,4,1)
    # a aba pousa na camisa
    for i in range(18,33):
        w=float(suave(18,25,i))
        for j in range(G.shape[1]):
            q,nn=perto(b,G[i,j]);d=(G[i,j]-q)@nn;f=.0032 if i<26 else .0014
            if q[1]>1.597 or np.linalg.norm(G[i,j]-q)>.03: continue
            if d<f: G[i,j]=G[i,j]+nn*(f-d)*w
            elif G[i,j,2]<.03: G[i,j]-=nn*max(0,d-f-.002)*w*.75*(1-suave(0,.03,G[i,j,2]))
    for i in range(20,33): G[i]=G[i]*.5+.5*lim(G[i],1.5)*np.r_[1,1,np.ones(len(G[i])-4),1,1][:,None]
    rem('gola','camisa','camisa',G[:,::-1],4,2,4,2,peso='gola',dens=1.15)
    p=np.array([.0185,1.556,.0700]);rem('botao_gola','camisa','botao',disco(p,L(.35,.25,.9),.0052,.0016,8),1,1,1,2,uv='botao',peso=('ponto',p))
def punho(s):
    t=np.array([.985,1.012,1.012,.985,.95,.905,.893,.893,.915]);dr=np.array([-.0030,-.0024,0,.0004,.0008,.0006,-.0004,-.0022,-.0058]);n=33;th0=-.62   # emenda atras, do lado de fora
    G=[]
    for k in range(len(t)):
        c,ln=moldes.manga_eixo(np.array(min(t[k],1.)));c2,_=moldes.manga_eixo(np.array(1.));c1,_=moldes.manga_eixo(np.array(.9));y=un(c2-c1);c=c+y*max(0,t[k]-1)*ln;x=un(L(1,0,0)-y*y[0]);z=np.cross(x,y);z=-z if z[2]<0 else z
        a=np.linspace(th0,th0+2*np.pi+.42,n);pr=(a-a[0])/(a[-1]-a[0]);ca,sa=selip(a,2.25);so=.0026*pr+.0018+dr[k];so[-1]-=.0016
        G.append(c+x*(ca*(.0333+so))[:,None]+z*(sa*(.0460+so))[:,None])
    G=np.array(G);G=fino(G,4,1);r=.0005*np.sin(np.linspace(0,9,n))[None,:,None];nm='punho_'+('e' if s>0 else 'd')
    c=G[14,-4];c0=G[14].mean(0);N=un(c-c0)
    if s<0: G=esp(G);c=c*[-1,1,1];N=N*[-1,1,1]
    rem(nm,'camisa','camisa',G if s>0 else G,4,1,8,2,peso=('osso','antebraco_'+('e' if s>0 else 'd')),dens=1.1);rem('botao_'+nm,'camisa','botao',disco(c+N*.0004,N,.0055,.0017,8),1,1,1,2,uv='botao',peso=('osso','antebraco_'+('e' if s>0 else 'd')))
def quad(c,S,T,N,forma,esp_,mr=1,mc=1):
    """chapa: forma = [(t, meia largura)] ao longo de T"""
    return np.array([[c+T*t+S*w*a+N*n_ for a,n_ in ((-1,-esp_),(-1,0),(-.5,esp_*.25),(0,esp_*.3),(.5,esp_*.25),(1,0),(1,-esp_))] for t,w in forma])
def suspensorio(fitas,b,bc):
    for G,c,N,S,s in fitas:
        nm={1:'tira_e',-1:'tira_d',0:'tira_c'}[s];rem(nm,'suspensorio','tira',G,2,1,4 if s else 4,2,peso='fita')
        T=un(np.gradient(c,axis=0))
        # ponta de couro e prendedor: do fim da tira ate o cinto
        if s: i=0;d=-T[1]
        else: i=-1;d=T[-2]
        o=c[i];nn=N[i];sd=un(np.cross(nn,d));z1=raio(bc,(.0985*s,1.143,.3 if s else -.3),(0,0,-1 if s else 1))[0]+L(0,0,.0085 if s else -.0115);d=un(z1-o);nn=un(nn-d*(nn@d));f_=max([0]+[.0035-(lambda r:(o+d*np.linalg.norm(z1-o)*t-r[0])@r[1])(perto(b,o+d*np.linalg.norm(z1-o)*t)) for t in(.2,.4,.6,.75)]);f_=min(f_,.012);o=o+nn*f_*.6;z1=z1+nn*f_;sd=np.cross(nn,d);ps=('ponto',o+d*.03);ln=np.linalg.norm(z1-o)
        k='' if s else ''
        rem('couro'+k,'suspensorio','couro',fino(quad(o-d*.004,sd,d,nn,[(0,.0125),(.003,.0135),(.012,.0120),(.020,.0085),(ln*.72,.0085)],.0028),1,2,'p','p'),1,2,1,4,uv='couro',peso=ps)
        rem('argola','suspensorio','ouro',toro(o+d*.0015+nn*.0002,nn,sd,d,.0185,.0042,.0014,6,2),1,1,1,2,uv='argola',peso=ps)
        rem('argola2','suspensorio','ouro',toro(o+d*ln*.70+nn*.0005,nn,sd,d,.0115,.0035,.0012,6,2),1,1,1,2,uv='argola',peso=ps)
        m=o+d*ln*.72;pr=[(0,.0062,.002),(.004,.0078,.0045),(.012,.0082,.0058),(.022,.0080,.0052),(.029,.0066,.0036),(.0315,.003,.0015)]
        rem('presilha','suspensorio','ouro',pingo([(m+d*t+nn*h*.6,sd*w,nn*h) for t,w,h in pr],8),1,1,1,2,uv='presilha',peso=ps)
        if s:  # regulador
            i=int(np.argmin(np.abs(c[:60,1]-(1.318 if s<0 else 1.308))));rem('regulador','suspensorio','ouro',toro(c[i]+N[i]*.0012,N[i],S[i],T[i],0.0195,.0122,.0017,6,3),1,1,1,2,uv='regulador',peso=('ponto',c[i]))
            A=[];
            for t in np.linspace(-.0115,.0115,7): A.append([c[i]+T[i]*t+S[i]*(LS_*a)+N[i]*(.0034*(1-(t/.0135)**4)+k_) for a,k_ in ((-1,-.003),(-1,0),(0,.0003),(1,0),(1,-.003))])
            rem('passante_s','suspensorio','tira',np.array(A),2,1,3,2,uv='passante_s',peso=('ponto',c[i]))
    # ipsilon de couro nas costas
    c0=L(0,1.432,-.12);q,nn=perto(b,c0);nn=un(nn*[0,1,1]);T=un(np.cross(L(1,0,0),nn));T=-T if T[1]>0 else T;S=np.cross(nn,T)
    f=[(-.034,.003),(-.026,.011),(-.012,.0245),(-.002,.0295),(.004,.0295),(.020,.0235),(.033,.0195),(.0345,.0185)];y=lim(np.zeros(1),1)
    rem('ipsilon','suspensorio','couro',fino(quad(q+nn*.0058,S,T,nn,f,.0030),2,2,'p','p'),2,2,2,4,peso=('ponto',q))
LS_=.0156
def gravata(b):
    c=L(0,1.5195,.0835);S=L(1,0,0);T=un(L(0,-.97,.26));N=np.cross(S,T);N=N if N[2]>0 else -N
    # no: sobe largo e fecha embaixo, com a volta do pano
    s=[(-.0235,.0165,.0060),(-.0225,.0200,.0090),(-.018,.0205,.0112),(-.006,.0178,.0124),(.008,.0150,.0120),(.018,.0135,.0105),(.0215,.0125,.0085),(.0225,.0095,.0050)]
    rem('no','gravata','gravata',fino(pingo([(c+T*t,-S*w,N*h) for t,w,h in s],16),3,1),3,1,7,2,peso=('osso','peito'),dens=1.1)
    for s_ in (1,-1):
        p=curva([(.008,1.5265,.0830),(.024,1.5440,.0800),(.0375,1.5640,.0610),(.0465,1.583,.034),(.0525,1.600,.004)],13);n=un(np.array([p[:,0]*1.0+.004,np.full(13,.012),p[:,2]+.03]).T);G,_,_,_=fita(p,n,.0215,.0016,13,col=5);G=G if s_>0 else esp(G);rem('faixa_'+('e' if s_>0 else 'd'),'gravata','gravata',G,2,1,4,2,peso=('osso','peito'),uv='faixa',vira=s_<0)
    # pa da frente: nasce franzida no no, abre e cai solta
    h=[1.5005,1.485,1.448,1.40,1.342,1.26,1.185];z=[.0885,.0960,.1085,.1195,.1300,.1435,.1520];w=[.0200,.0290,.0500,.0555,.0600,.0645,.0680]
    def pa(h,z,w,ponta,esp_,n,nm,dz=0):
        cm=curva([(0,a,b_+dz) for a,b_ in zip(h,z)],n);t=np.linspace(0,1,n);W=np.interp(cm[:,1][::-1],h[::-1],w[::-1])[::-1];TT=un(np.gradient(cm,axis=0));NN=np.cross(L(1,0,0),TT);NN=np.where(NN[:,2:]<0,-NN,NN)
        k=np.array([-.94,-1,-.98,-.72,-.36,0,.36,.72,.98,1,.94]);e=np.array([-1,-.5,0,.14,.27,.32,.27,.14,0,-.5,-1]);G=np.zeros((n+9,11,3));on=.0035*np.sin(t*9.5+.6)*t
        for i in range(n):
            fz=(1-suave(0,.24,t[i]));pr=.0028*fz*np.cos(k*7.5);G[i]=cm[i]+L(1,0,0)*(k*W[i]/2)[:,None]+NN[i]*(e*esp_+pr*(np.abs(k)<.97)+on[i]*k*.55)[:,None]
        for q in range(9):   # bico
            f=(q+1)/8 if q<8 else 1;G[n+q]=G[n-1]+TT[-1]*(ponta*f*(1-np.abs(k)*.0))[:,None];G[n+q,:,0]*=max(.004,1-f*.995) if f<1 else .004
            if q==8: G[n+q]-=NN[-1]*esp_
        nn=n+8+1;ks=8;rem(nm,'gravata','gravata',G,2 if nm=='pa' else 4,1,8 if nm=='pa' else 8,2,peso='gravata',dens=1.1)
    pa([1.5005,1.485,1.448,1.40,1.342,1.26,1.196],[.0790,.0845,.0985,.1120,.1235,.1375,.1455],[.018,.022,.034,.038,.040,.043,.045],.022,.0045,32,'pa2',-.0025);pa(h,z,w,.034,.0060,48,'pa')
def calca():
    V,F,H=pano('calca',.2);P={h['nome']:h for h in H};b=bvh(V,F);N=normais(V,F)
    D=np.zeros(len(V));K4=(H[0]['I'].shape[1]-1)//16
    for nm,h in P.items():   # vinco de ferro na frente e atras; na frente vira prega ate o cos
        I=h['I'];r,c=I.shape;y=V[I][:,c//2,1];j=np.arange(c);fr=nm.startswith('fre');lar=np.linalg.norm(np.diff(V[I],axis=1),axis=2).mean(1)[:,None];d=np.abs(j-c//2)[None]*lar
        A=.0052*suave(.14,.22,y)*(1-suave(.60,.84,y)*(.35 if fr else 1.))*(1-suave(1.07,1.11,y));A=np.where((y>.45)&(y<.56),A*.72,A);A=lim(A,4);D[I]=np.maximum(D[I],A[:,None]*np.exp(-(d/.0085)**1.25))
        if fr:
            e=np.abs(j-c*.72)[None]*lar;A2=.0030*suave(.90,1.0,y)*(1-suave(1.085,1.11,y));D[I]=np.maximum(D[I],A2[:,None]*np.exp(-(e/.008)**1.25))
    V=V+N*D[:,None]
    for nm,h in P.items(): rem('c_'+nm,'calca','calca',V[h['I']],K4,K4,2*K4,2*K4,inv=h['inv'])
    for s,x in ((1,'e'),(-1,'d')):   # bainha virada para dentro
        f=V[P['frente_'+x]['I'][-1]];t=V[P['costas_'+x]['I'][-1]];a=np.concatenate([f,t[::-1][1:]]);c=a.mean(0);o=un((a-c)*[1,0,1]);G=np.stack([a,a-o*.0012-L(0,.0016,0),a-o*.0034,a-o*.0075+L(0,.011,0)]);rem('bainha_'+x,'calca','calca',G if s>0 else G[:,::-1],1,K4,1,2*K4,dens=.5,peso='copia')
        f=V[P['frente_'+x]['I'][0]];t=V[P['costas_'+x]['I'][0]]
    # beirada de cima do cos
    a=np.concatenate([V[P['frente_e']['I'][0]],V[P['costas_e']['I'][0]][::-1][1:],V[P['costas_d']['I'][0]][1:],V[P['frente_d']['I'][0]][::-1][1:]]);c=a.mean(0);o=un((a-c)*[1,0,1]);G=np.stack([a,a-o*.0012+L(0,.0014,0),a-o*.0034,a-o*.0038-L(0,.024,0)]);rem('beira','calca','calca',G[:,::-1],1,K4,1,2*K4,dens=.5,peso='copia')
    return V,F,b
def cinto(bc,VC):
    n=97;a=np.linspace(np.pi/2,np.pi/2-2*np.pi,n);H0=1.127
    def anel(a,h,f):
        p=moldes.anel_tronco(h,a,moldes.LP,moldes.FP,moldes.TP,2.6);c=L(0,h,.031);o=un((p-c)*[1,0,1]);q=[]
        for i in range(len(p)):
            r,_=raio(bc,c+o[i]*.3,-o[i]);q.append(np.linalg.norm(((r if r is not None else p[i])-c)*[1,0,1]))
        q=np.array(q);return p,c,o,q,f
    p,c,o,q,_=anel(a,H0,0);q=nd.gaussian_filter1d(np.maximum(q,nd.maximum_filter1d(q,5,mode='wrap')),2.2,mode='wrap')+.0020;q[-1]=q[0];o[-1]=o[0]
    def faixa(o,q,alt,es,ex=0.): return np.stack([c*[1,0,1]+o*(q+ex+e)[:,None]+L(0,y,0) for y,e in ((H0+alt*.93,-.0015),(H0+alt,es*.45),(H0+alt*.90,es),(H0+alt*.33,es*1.1),(H0-alt*.33,es*1.1),(H0-alt*.90,es),(H0-alt,es*.45),(H0-alt*.93,-.0015))])
    G=faixa(o,q,.0205,.0036);rem('cinto','cinto','couro_cinto',G[:,::-1] if 0 else G,1,2,1,4,peso=('osso2','quadril','coluna1',.5))
    an=lambda x:np.argmin(np.abs(c[0]+o[:n//4,0]*q[:n//4]-x))
    i0,i1=0,10;G=faixa(o[i0:i1+1],q[i0:i1+1],.0196,.0032,.0036);k=np.r_[np.ones(9),.93,.55];G[:,:,1]=H0+(G[:,:,1]-H0)*k;rem('ponta_cinto','cinto','couro_cinto',G,1,1,1,2,peso=('osso2','quadril','coluna1',.5))
    f=c*[1,0,1]+L(0,H0,q[0]+.0062);f[0]=.004;rem('fivela','cinto','prata',toro(f,L(0,0,1),L(1,0,0),L(0,1,0),0.0235,.0218,.0021,8,3,.3),1,1,1,2,peso=('osso2','quadril','coluna1',.5))
    rem('pino','cinto','prata',tubo(np.array([f+L(-.0235,0,.0012),f+L(-.010,.0002,.0030),f+L(.008,0,.0030),f+L(.0240,0,.0026)]),.0016,6),1,1,1,2,peso=('osso2','quadril','coluna1',.5))
    for x in (-.078,.066,'e','d',0,'t1','t2'):
        if isinstance(x,str): ang={'e':-.10,'d':np.pi+.10,'t1':None,'t2':None}[x]
        else: ang=np.arccos(0) if 0 else None
        if x==0: ang=-np.pi/2
        if ang is None: tt=x in('t1','t2');xx={'t1':.082,'t2':-.082}.get(x,x);i=np.argmin(np.abs(c[0]+o[:,0]*q-xx)+((o[:,2]>0) if tt else (o[:,2]<0))*9)
        else: w=un(np.array([math.cos(ang),0,math.sin(ang)]));i=np.argmax(o@w)
        oo=un(o[i]*[1,0,1]);S=np.cross(L(0,1,0),oo);b0=c*[1,0,1]+oo*q[i];ex=.0036 if x==.066 else 0;G=[]
        for y,e in ((H0+.0250,-.0035),(H0+.0245,.0035),(H0+.0225,.0064+ex),(H0+.006,.0072+ex),(H0-.006,.0072+ex),(H0-.0225,.0064+ex),(H0-.0255,.0028),(H0-.0290,-.0010)):
            G.append([b0+S*(.0062*k)+oo*(e+z)+L(0,y,0) for k,z in ((-1,-.0022),(-1,0),(0,.0005),(1,0),(1,-.0022))])
        rem('passador','calca','calca',np.array(G),1,1,1,2,uv='passador',peso=('osso2','quadril','coluna1',.5))
def broche(fitas):
    G,c,N,S,s=[f for f in fitas if f[4]==-1][0];i=int(np.argmin(np.abs(c[:60,1]-1.478)));n=un(N[i]+L(0,0,.15));X=un(L(1,0,0)-n*n[0]);Y=np.cross(n,X);p=c[i]+n*.0028;ps=('ponto',c[i]);m=36;a=np.linspace(math.radians(193),math.radians(-13),m+1);t=np.linspace(0,9,m+1);rib=np.abs(np.sin(np.pi*t));G=[]
    for r,h,k in ((.10,.0020,0),(.30,.0031,.5),(.62,.0036,.8),(.90,.0029,1),(1,.0016,1),(1,-.0006,1)):
        R_=.0262*r*(1+.065*k*(rib-.6));G.append(p+np.outer(np.cos(a)*R_*.94,X)+np.outer(np.sin(a)*R_+.001,Y)+np.outer(h+.0013*k*(rib-.5)*(h>0),n))
    rem('broche','broche','ouro',np.array(G),1,1,1,2,peso=ps,dens=2.)
    rem('broche_pe','broche','ouro',pingo([(p+Y*y+n*.0013,X*w,n*h) for y,w,h in ((.005,.0045,.0028),(.000,.0060,.0034),(-.007,.0038,.0028),(-.0125,.0042,.0026),(-.0158,.0056,.0020),(-.0168,.0034,.0008))],8),1,1,1,2,peso=ps,dens=1.5)
# ------------------------------------------------------------ sapato (pe direito do desenho local, bico em +z)
K_=[[(0,.016,.186),(0,.031,.190),(0,.047,.180),(0,.058,.150),(0,.067,.107),(0,.081,.066),(0,.096,.041),(0,.108,.022)],
 [(.032,.015,.163),(.034,.030,.163),(.030,.0455,.155),(.0255,.0565,.132),(.0215,.0655,.098),(.018,.079,.062),(.0145,.0945,.037),(.010,.107,.019)],
 [(.045,.015,.105),(.0475,.030,.103),(.0435,.046,.095),(.037,.058,.080),(.031,.070,.060),(.027,.083,.040),(.024,.095,.024),(.020,.104,.010)],
 [(.031,.020,.020),(.035,.035,.018),(.0368,.052,.010),(.0365,.065,.002),(.0355,.075,-.005),(.034,.084,-.010),(.033,.091,-.015),(.031,.098,-.020)],
 [(.031,.029,-.045),(.034,.043,-.046),(.0358,.057,-.047),(.0358,.068,-.047),(.0355,.077,-.047),(.035,.085,-.046),(.0345,.091,-.046),(.034,.096,-.045)],
 [(.021,.030,-.086),(.024,.043,-.088),(.025,.055,-.087),(.0245,.066,-.085),(.0238,.075,-.083),(.023,.082,-.081),(.0225,.089,-.079),(.022,.095,-.078)],
 [(0,.030,-.097),(0,.044,-.1005),(0,.057,-.099),(0,.068,-.0955),(0,.077,-.093),(0,.084,-.0905),(0,.090,-.089),(0,.094,-.088)]]
def sapato(s):
    K=np.array(K_);M=np.concatenate([K,(K[1:-1][::-1]*[-1,1,1]),K[:1]])   # volta inteira
    M=np.swapaxes(M,0,1);G=fino(M,4,8,'c','c')[:, ::-1]                # 29 x 97
    G[...,0]+=.005*np.sin(np.clip((G[...,2]+.05)/.24,0,1)*np.pi)*-1+.004*suave(.10,.19,G[...,2])*-1
    yaw=rot([0,1,0],8*1.);base=L(.139,0,.0)
    def poe(Q,nm,mat,*k,**x):
        Q=np.asarray(Q,float)@yaw.T+base
        if s<0: Q=esp(Q)
        rem(nm+('_e' if s>0 else '_d') if not x.pop('dup',0) else nm,'sapatos',mat,Q,*k,peso=x.pop('peso','pe'),uv=x.pop('uv',nm+'_e'),pe=s,vira=s<0,**x)
    poe(G,'cabedal','sapato',2,4,4,8,dens=1.1)
    O=G[0].copy();ct=O.mean(0);ou=un((O-np.roll(O[:-1],0,0).mean(0)*[0,1,0]-np.stack([0*O[:,0],0*O[:,0],np.clip(O[:,2],-.06,.13)],1))*[1,0,1]);yt=O[:,1];z=O[:,2];yb=.0205*(1-suave(-.035,.055,z))+.0055*suave(.135,.19,z)**1.5+.0002
    lin=lambda off,y:np.stack([O[:,0]+ou[:,0]*off,y,O[:,2]+ou[:,2]*off],1);meio=np.stack([0*z-.004,yb+.0005,np.clip(z,-.07,.15)],1)
    R=[lin(-.0015,yt+.0015),lin(.0032,yt+.0005),lin(.0046,yt-.0012),lin(.0046,np.maximum(yt-.0052,yb+.003)),lin(.0032,np.maximum(yt-.0070,yb+.0022)),lin(.0030,yb+.0012),lin(.0018,yb)];R+=[R[-1]*.5+meio*.5,meio];poe(np.array(R),'sola','sola',1,4,2,8,dens=.9)
    Zc=-.028;yb=np.where(z>Zc,.0205*(1-suave(-.035,.055,Zc)),yb);Q=[lin(.0030,yb+.0015),lin(.0032,yb-.001),lin(.0026,0*yb+.004),lin(.0022,0*yb+.0006),lin(.0008,0*yb)];Q+=[Q[-1]*.45+np.stack([0*z-.002,0*z,np.clip(z,-.07,-.04)],1)*.55,np.stack([0*z-.002,0*z,np.clip(z,-.07,-.04)],1)];Q=np.array(Q);e=suave(Zc,Zc+.0001,Q[...,2]);f_=Q[...,2]>Zc;Q[...,2]=np.minimum(Q[...,2],Zc-.0003*np.arange(len(Q))[:,None]);Q[...,0]=np.where(f_,np.clip(Q[...,0],-.0335,.0300),Q[...,0]);poe(Q,'salto','sola',1,4,1,8,dens=.7)
    # cadarco: barras, laco
    b=bvh(G.reshape(-1,3),[[i*97+j,i*97+j+1,(i+1)*97+j+1,(i+1)*97+j] for i in range(28) for j in range(96)]);
    def em(x,zz,f):
        q,n=raio(b,(x,.16,zz),(0,-1,0))
        if q is None: q,n=perto(b,(x,.10,zz))
        n=n if n[1]>0 else -n;return q+n*f
    for i,zz in enumerate((.074,.061,.049,.038,.029)):
        w=.0125;A=[em(x,zz+.0035*(x/w)*(1 if i%2 else -1)+.0015,f) for x,f in ((-w*1.08,-.0015),(-w,.0010),(-w*.45,.0026),(w*.45,.0026),(w,.0010),(w*1.08,-.0015))];poe(tubo(np.array(A),.0015,5,L(0,0,1)),'cadarco','cadarco',1,1,1,1,dup=1,uv='cadarco',lod=i%2==0)
    k=em(0,.034,.0045)
    for d in (1,-1):
        A=curva([k,k+L(.012*d,.003,.006),k+L(.024*d,-.006,.014),k+L(.027*d,-.014,.011),k+L(.017*d,-.006,.003),k+L(.002*d,.0008,.0)],11);A=np.array([em(p[0],p[2],max(.0022,min(.0075,p[1]-em(p[0],p[2],0)[1]))) for p in A]);poe(tubo(A,.0015,5,L(0,1,.3)),'laco','cadarco',1,1,2,1,dup=1,uv='laco',lod=False)
        A=np.array([em(*q) for q in ((0,.034,.0045),(.007*d,.046,.0032),(.013*d,.060,.0022),(.016*d,.072,.0020))]);poe(tubo(A,.0014,5,L(1,0,0)),'perna_laco','cadarco',1,1,1,1,dup=1,uv='cadarco',lod=False)
    poe(pingo([(k+L(0,0,t),L(-w,0,0),L(0,h,0)) for t,w,h in ((-.0045,.0015,.001),(-.003,.0035,.0028),(0,.0042,.0036),(.003,.0035,.0028),(.0045,.0015,.001))],6),'no_laco','cadarco',1,1,2,2,dup=1,uv='no_laco')
    # meia: fecha a vista por dentro da barra
    o=G[-1][::8];c=o.mean(0);A=[o+L(0,-.006,0),c+(o-c)*.99+L(0,.004,0),c+(o-c)*[.85,1,.62]+L(0,.05,.014),c+(o-c)*[.80,1,.55]+L(0,.10,.022)];poe(np.array(A),'meia','meia',1,1,1,2,dens=.25,peso='meia')
if __name__=='__main__':
    monta();pickle.dump(PC,open(SAI+'pecas.pkl','wb'));from collections import Counter
    t=Counter();l=Counter()
    for p in PC:
        R,C=p['G'].shape[:2];t[p['no']]+=2*(R-1)//p['k'][0]*(C-1)//p['k'][1]
        if p.get('lod',True) is not False: l[p['no']]+=2*(R-1)//p['k2'][0]*(C-1)//p['k2'][1]
        if not np.isfinite(p['G']).all(): print('NaN',p['nome'])
    print(dict(t),sum(t.values()));print('longe',dict(l),sum(l.values()))
