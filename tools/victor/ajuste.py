import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from nucleo import *;from medidas import *;import json
from scipy.spatial import cKDTree
V=np.load(S+'w/V0.npy')*.1-[0,.56,0];VB,T,F=obj(D+'3dobjs/base.obj')
Fb=[f for f in F if f[0]=='body' and min(V[f[1]][:,1])>-.03];Q=np.array([f[1] for f in Fb])
mir=cKDTree(VB[:13380]).query(VB[:13380]*[-1,1,1])[1]
tri=np.r_[Q[:,[0,1,2]],Q[:,[0,2,3]]]
us=np.unique(Q)
# --- ancoras ---
P=[];A=[];Zc=[];L=[];nome=[]
def anc(p,a,lam=1e-5,z=True,n=''): P.append(p);A.append(a);Zc.append(z);L.append(lam);nome.append(n)
def raio(x,y):
    a,b,c=V[tri[:,0]],V[tri[:,1]],V[tri[:,2]];d=(b[:,1]-c[:,1])*(a[:,0]-c[:,0])+(c[:,0]-b[:,0])*(a[:,1]-c[:,1]);d=np.where(abs(d)<1e-14,1e-14,d)
    u=((b[:,1]-c[:,1])*(x-c[:,0])+(c[:,0]-b[:,0])*(y-c[:,1]))/d;v=((c[:,1]-a[:,1])*(x-c[:,0])+(a[:,0]-c[:,0])*(y-c[:,1]))/d;w=1-u-v
    k=np.where((u>=-1e-6)&(v>=-1e-6)&(w>=-1e-6))[0]
    if not len(k): return None
    z=u[k]*a[k,2]+v[k]*b[k,2]+w[k]*c[k,2];return np.array([x,y,z.max()])
raioi=lambda x,y:int(us[np.argmin(np.linalg.norm(V[us]-raio(x,y),axis=1))])
Lf=np.array(json.load(open(S+'w/foto.json')));Ln=np.array(json.load(open(S+'w/neutro.json')))
# profundidade de contorno no meio do rosto
MEIO={10:None,151:None,9:None,8:None,168:None,6:None,197:None,195:None,5:None,4:pz(168),1:pz(169.5),19:pz(178),94:pz(208),2:pz(233),164:pz(238.5),18:pz(264.5),200:pz(256),199:pz(252.5),175:pz(262),152:pz(292)}
olho=set([33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246,263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]+list(range(468,478))+[130,25,110,24,23,22,26,112,243,190,56,28,27,29,30,247,359,255,339,254,253,252,256,341,463,414,286,258,257,259,260,467,113,225,224,223,222,221,189,342,445,444,443,442,441,413])
boca=set([61,146,91,181,84,17,314,405,321,375,291,308,324,318,402,317,14,87,178,88,95,78,185,40,39,37,0,267,269,270,409,415,310,311,312,13,82,81,80,191,76,77,90,180,85,16,315,404,320,307,306,408,304,303,302,11,72,73,74,184,62,96,89,179,86,15,316,403,319,325,292,407,272,271,268,12,38,41,42,183])
fora=set([127,234,93,356,454,323,162,21,389,251,34,227,137,264,447,366])
perfz=lambda yy:np.interp(-yy,-py(PERFIL[:,1]),pz(PERFIL[:,0]))
for k in range(468):
    if k in olho or k in boca or k in fora: continue
    x,y=(Ln[k][0]-450)*.00036,.14-(Ln[k][1]-500)*.00036;p=raio(x,y)
    if p is None: continue
    yy=fy(Lf[k][1])
    if k in MEIO:
        z=MEIO[k] if MEIO[k] is not None else perfz(yy);yy={4:py(660),1:py(675),19:py(687),94:py(693.5),2:py(696)}.get(k,yy);anc(raio(0,y),[0. if k in(152,175,199,200) else 0.,yy,z],1e-6,True,f'm{k}')
    elif k in(109,338,108,337,67,297,69,299,103,332,104,333,54,284,68,298,71,301,63,293,105,334,66,296,107,336):
        z=.10;
        for _ in range(4): z=perfz(yy)-np.interp(abs(fx(Lf[k][0],z))*1000,[0,10,20,30,40,50,58,66],[0,.5,2,5,9.5,17,26,38])/1000
        anc(p,[fx(Lf[k][0],z),yy,z],1e-5,True,'tes')
    else: anc(p,[None,yy,0],1e-4,False,f'l{k}');A[-1][0]=Lf[k][0]
# aneis
G={}
import collections
pp={}
def fd(x):
    while pp.setdefault(x,x)!=x: pp[x]=pp[pp[x]];x=pp[x]
    return x
for f in Fb:
    for k in f[2][1:]: pp[fd(k)]=fd(f[2][0])
ilha=collections.defaultdict(list)
for f in Fb: ilha[fd(f[2][0])].append(f[1])
pele=max(ilha.values(),key=len);Mv={i for a in pele for i in a}
def aneis(sem,faces,n):
    vis=set(sem);cur=set(sem);R=[sorted(sem)]
    for _ in range(n):
        nx=set()
        for f in faces:
            if set(f)&cur: nx|=set(f)
        nx-=vis;vis|=nx;cur=nx;R.append(sorted(nx))
    return R
IO={};IB=None
for g in ilha.values():
    c=V[[a[0] for a in g]].mean(0);I={i for a in g for i in a}
    if len(g)==293: IO[int(np.sign(c[0]))]=(aneis(I&Mv,pele,9),aneis(I&Mv,g,16),g)
    if len(g)==398: IB=(aneis(I&Mv,pele,10),aneis(I&Mv,g,40),g)
def ordem(ids,faces):
    """ciclo dos pontos do anel seguindo as arestas"""
    s=set(ids);N=collections.defaultdict(set)
    for f in faces:
        for a in range(4):
            i,j=f[a],f[(a+1)%4]
            if i in s and j in s: N[i].add(j);N[j].add(i)
    c=[ids[0]];
    while len(c)<len(ids):
        n=[j for j in N[c[-1]] if j not in c]
        if not n: break
        c.append(n[0])
    return c
RO=.0128
Mc=Mv|{i for g in ilha.values() if len(g)==624 for i in g for i in i} if False else Mv|{j for g in ilha.values() if len(g)==624 for f in g for j in f}
OC={};LID={}
for s,o in OLHO.items():
    zc=.0830;OC[s]=np.array([fx(o['c'][0],zc+RO),fy(o['c'][1]),zc])
    c=ordem(IO[s][0][3],pele);X=V[c];ex=int(np.argmax(X[:,0]*s));c=c[ex:]+c[:ex];X=V[c];inn=int(np.argmin(X[:,0]*s))
    a,b=c[:inn+1],[c[0]]+c[inn:][::-1]
    if V[a[len(a)//2]][1]<V[b[len(b)//2]][1]: a,b=b,a
    for ids,cc in((a,o['sup']),(b,o['inf'])):
        X=V[ids][:,:2];t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))];t/=t[-1];q=reamostra(cc,t=t)
        for i,(px,pyy) in zip(ids,q):
            y=fy(pyy);z=zc+RO
            for _ in range(5): x=fx(px,z);d=(RO+.0004)**2-(x-OC[s][0])**2-(y-OC[s][1])**2;z=zc+max(np.sqrt(max(d,0)),.0045)
            LID[i]=(x,y,z)
    for i,t in LID.items():
        if V[i][0]*s>0: anc(V[i],list(t),1e-7,True,'pal')
LAB={}
def labio(k,sup,inf,zf):
    c=ordem(IB[0][k],pele);X=V[c];e=int(np.argmin(X[:,0]));c=c[e:]+c[:e];X=V[c];d=int(np.argmax(X[:,0]));a,b=c[:d+1],[c[0]]+c[d:][::-1]
    if V[a[len(a)//2]][1]<V[b[len(b)//2]][1]: a,b=b,a
    for ids,cc,su in((a,sup,1),(b,inf,0)):
        X=V[ids][:,:2];t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))];t/=t[-1];q=reamostra(cc,t=t)
        for i,(px,pyy),tt in zip(ids,q,t): z=zf(su,abs(2*tt-1));LAB[i]=(fx(px,z),fy(pyy),z);anc(V[i],list(LAB[i]),3e-6,True,'lab')
zca=pz(325);zl=lambda m:lambda su,u:zca+(m[0 if su else 1]-zca)*(1-u**2.2)
labio(1,BOCA['in_s'],BOCA['in_i'],zl((pz(249),pz(253.))));labio(7,BOCA['ex_s'],BOCA['ex_i'],zl((pz(240),pz(259.))))
# orelha
OR=[(12025,1124,758,12),(12024,1145,730,8),(12014,1190,704,2),(12012,1245,694,-4),(12037,1277,702,None),(12043,1292,725,None),(12038,1301,775,None),(12044,1301,815,None),(12040,1283,865,None),(12039,1262,900,None),(12073,1245,945,None),(12168,1230,975,None),(12074,1205,1002,None),(12052,1190,1015,None),(12075,1172,1033,None),(12053,1155,1048,None),(12050,1130,1065,None),(12027,1105,1079,None),(12329,1080,1085,None),(12358,1064,1072,17),(12349,1056,1050,19)]
ORI=[(12055,1126,885,16),(12270,1097,965,14),(12231,1142,840,2),(12117,1205,900,-9),(12181,1172,955,0)]
c1=np.array(ORELHA[1],float);c2=np.array(ORELHA[-1],float);arc=lambda C:np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]/np.linalg.norm(np.diff(C,axis=0),axis=1).sum()
d1=reamostra(c1,t=np.linspace(0,1,2000))
for v,x,y,z in OR+ORI:
    f=(y-694)/391;z=(np.interp(f,[0,.14,.36,.57,.77,.93,1],[-8,-21,-26,-23,-11,3,11]) if z is None else z-3)/1000
    X1,Y1=mv((x,y));X2,Y2=mv((1424-x,y+2))
    if v in [o[0] for o in OR]:
        t=np.argmin(np.hypot(*(reamostra(ORELHA_02[1],t=np.linspace(0,1,2000))-[x,y]).T))/1999;X1,Y1=reamostra(ORELHA[1],t=[t])[0];X2,Y2=reamostra(ORELHA[-1],t=[t])[0]
    anc(V[v],[fx(X1,z),fy(Y1),z],1e-6,True,'ore');anc(V[mir[v]],[fx(X2,z),fy(Y2),z],1e-6,True,'ore')
# cranio: contorno de perfil (z,y) da linha do cabelo ate a nuca e largura por altura
_h=np.array([(322,197),(345,145),(385,90),(435,52),(510,27),(600,14),(700,17),(800,42),(880,84),(942,145),(985,205),(1012,265),(1029,330),(1037,400),(1030,470),(1010,540),(978,603),(938,662),(903,722),(880,772),(862,815)],float);_hz=np.stack([pz(_h[:,0]),py(_h[:,1])],1);_t=np.gradient(_hz,axis=0);_t/=np.linalg.norm(_t,axis=1)[:,None];_ins=np.interp(np.arange(len(_h)),[0,2,4,12,17,20],[.0,.0070,.0095,.0095,.008,.003])
CR=np.r_[_hz+np.stack([_t[:,1],-_t[:,0]],1)*_ins[:,None],[(-.0385,.083),(-.0365,.065),(-.040,.02),(-.046,-.04),(-.05,-.09)]];NC=len(_h)-1
if CR[6,1]>_hz[6,1]: CR[:NC+1]=_hz-np.stack([_t[:,1],-_t[:,0]],1)*_ins[:,None]
sag=[i for i in us if abs(VB[i][0])<1e-6 and i in Mv];sag=np.array(sag)
yb=V[sag];top=sag[np.argmax(yb[:,1])]
p10=raio(0,.14-(Ln[10][1]-500)*.00036)
cad=[i for i in sag if (V[i][1]>p10[1]) or V[i][2]<0]
# ordena por angulo em volta do centro do cranio
cc=np.array([0,.24,.02]);ang=lambda p:(np.arctan2(p[2]-cc[2],p[1]-cc[1]))
cad=sorted(cad,key=lambda i:-ang(V[i]) if V[i][2]>-.0 or V[i][1]>.2 else 10-V[i][1])
X=V[cad];print('sagital',len(cad),X[0].round(3),X[-1].round(3))
# nuca: ponto mais fundo do pescoco do MakeHuman
t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]
kn=int(np.argmin(abs(X[:,1]-.135)+(X[:,2]>0)));tn=t[kn];ta=np.where(t<=tn,t/tn,1+(t-tn)/max(t[-1]-tn,1e-6))
cr1=reamostra(CR[:NC+1],t=np.clip(ta,0,1));cr2=reamostra([CR[NC],CR[NC+1],(-.0365,.063)],t=np.clip(ta-1,0,1));al=np.where((ta<=1)[:,None],cr1,cr2)
for i,(z,y) in zip(cad[1:-1],al[1:-1]): anc(V[i],[0,y,z],1e-5,True,'sag')
# largura: cabeca vista de cima em fatias; alvo = superelipse com a linha sagital
LW=np.array([(291,16),(285,35),(275,49),(258,62),(238,71),(215,76.5),(190,76.5),(165,71),(150,66)])/1000 # y -> meia largura maxima (z perto de -10)
def sagz(y):
    c=CR[CR[:,1]>=0];i=int(np.argmax(c[:,1]));f=np.interp(y,c[:i+1,1],c[:i+1,0]);b=np.interp(-y,-c[i:,1],c[i:,0]);return f,b
pf=PERFIL.copy()
def frente(y): return np.interp(-y,np.r_[-CR[6:0:-1,1],-py(PERFIL[:,1])],np.r_[CR[6:0:-1,0],pz(PERFIL[:,0])])
LWi=lambda y:np.interp(y,LW[::-1,0],LW[::-1,1])
sc=[i for i in us if i in Mv and V[i][1]>.255 and abs(VB[i][0])>1e-6]
skullz=V[sc]
# do MakeHuman: mesma fracao de altura -> mesma fracao de largura
ys=np.array([p[1] for p in V[cad[:kn]]]);ymax=V[top][1];W=lambda y:max(abs(V[us][abs(V[us][:,1]-y)<.006][:,0]).max(),.01)
def ymap(y): # altura no MakeHuman -> altura no Victor, pelo olho e topo
    e0=V[IO[1][0][3]][:,1].mean();yo=fy(OLHO[1]['c'][1]);return yo+(y-e0)/(ymax-e0)*(CR[:,1].max()-yo)
rng=np.random.RandomState(3);esc=[i for i in sc if V[i][2]<.055]
ini=[esc[0]];Xs=V[esc];d=np.linalg.norm(Xs-V[esc[0]],axis=1)
while len(ini)<70: k=int(np.argmax(d));ini.append(esc[k]);d=np.minimum(d,np.linalg.norm(Xs-Xs[k],axis=1))
Wt={}
for i in ini:
    y=V[i][1];yy=min(ymap(y),CR[:,1].max()-.0005);fat=V[us][(abs(V[us][:,1]-y)<.006)];zf0,zb0=fat[:,2].max(),fat[:,2].min();u=(V[i][2]-zb0)/(zf0-zb0);b=sagz(yy)[1];f=frente(yy);x=V[i][0]/abs(fat[:,0]).max()
    anc(V[i],[x*LWi(yy),yy,b+u*(f-b)],2e-5,True,'cra')
# pescoco: aneis -> elipse
yq=V[[i for i in us if abs(V[i][0])<.01 and V[i][2]>.05]][:,1].min()
cnt=collections.Counter(tuple(sorted((f[a],f[(a+1)%4]))) for f in pele for a in range(4));be=[e for e,n in cnt.items() if n==1]
# laco aberto da gola: componente da borda com menor y
ad=collections.defaultdict(list)
for i,j in be: ad[i].append(j);ad[j].append(i)
st=min(ad,key=lambda i:V[i][1]);laco=[st]
while True:
    n=[j for j in ad[laco[-1]] if j not in laco]
    if not n: break
    laco.append(n[0])
X=V[laco];print('laco',len(laco),X.min(0).round(3),X.max(0).round(3),'frente',V[st].round(3),'nuca',V[min(laco,key=lambda i:V[i][2])].round(3))
def elip(a,yt,tilt):
    y=yt
    for _ in range(6): fr,tr=np.interp(-y,[-.06,-.035,-.015,.02,.09],[.0615,.0585,.0485,.0455,.042]),np.interp(-y,[-.085,-.063,-.045,0,.06,.09],[-.0385,-.0365,-.0375,-.044,-.050,-.052]);z=(fr+tr)/2+(fr-tr)/2*np.cos(a);y=yt+tilt*z
    return np.array([.0458*np.sin(a),y,z])
cz=(X[:,2].max()+X[:,2].min())/2;hz=(X[:,2].max()-X[:,2].min())/2;hx=abs(X[:,0]).max();TL=-.40
ANL={}
for i in laco: a=np.arctan2(V[i][0]/hx,(V[i][2]-cz)/hz);ANL[i]=a;anc(V[i],elip(a,.046,TL),2e-5,True,'pes')
# garganta
gs=[i for i in sag if V[i][1]<V[raioi(0,.14-(Ln[152][1]-500)*.00036)][1] and V[i][2]>.0];gs=sorted(gs,key=lambda i:-V[i][2]-0*V[i][1]);gs=sorted(gs,key=lambda i:-V[i][1]+.0*V[i][2])
X=V[gs];t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))];t/=t[-1];fe=elip(0,.046,TL);tg=reamostra([(pz(300),py(914)),(pz(395),py(909)),(pz(430),py(922)),(pz(443),py(965)),(fe[2],fe[1])],t=t)
print('garganta',len(gs),X[0],X[-1])
for i,(z,y) in zip(gs[1:-1],tg[1:-1]): anc(V[i],[0,y,z],2e-5,True,'gar')
P=np.array(P);L=np.array(L);Zc=np.array(Zc);nome=np.array(nome)
# 1: profundidade so com quem tem z; 2: x,y com todos (x das fotos depende de z)
def rbf(X,Y,l):
    K=np.linalg.norm(X[:,None]-X[None],axis=2)+np.diag(l*10);B=np.c_[X,np.ones(len(X))];M=np.block([[K,B],[B.T,np.zeros((4,4))]]);return np.linalg.lstsq(M,np.r_[Y,np.zeros((4,Y.shape[1]))],rcond=1e-12)[0]
def ev(w,X,Qp):
    r=[]
    for a in range(0,len(Qp),3000): q=Qp[a:a+3000];r.append(np.c_[np.linalg.norm(q[:,None]-X[None],axis=2),q,np.ones(len(q))]@w)
    return np.concatenate(r)
At=[list(a) for a in A];az=np.array([a[2] for a in At],float)
wz=rbf(P[Zc],(az-P[:,2])[Zc][:,None],L[Zc]);zz=ev(wz,P[Zc],P)[:,0]+P[:,2]
for i,a in enumerate(At):
    if not Zc[i]: a[0]=fx(a[0],zz[i])
Axy=np.array([[a[0],a[1]] for a in At],float)
wx=rbf(P,Axy-P[:,:2],L);dxy=ev(wx,P,V);dz=ev(wz,P[Zc],V)
V1=V+np.c_[dxy,dz]
np.savez(S+'w/rbf.npz',wx=wx,wz=wz,P=P,Pz=P[Zc])
# alisa o couro cabeludo (fica sob o cabelo)
viz=collections.defaultdict(set)
for f in pele:
    for a in range(4): viz[f[a]]|={f[(a+1)%4],f[(a-1)%4]}
ORE=set(range(12012,12368));ORE|={int(mir[i]) for i in ORE}
al=[i for i in Mv if i not in ORE and i not in set(laco)];wl=np.array([np.clip((V1[i,1]-.262+.9*max(.085-V1[i,2],0))/.05,0,1)*np.clip((V1[i,1]-.12)/.05,0,1) for i in al])
c0=V1[al].copy()
for _ in range(25):
    m=np.array([V1[list(viz[i])].mean(0) for i in al]);V1[al]+=(wl*.6)[:,None]*(m-V1[al])
    m=np.array([V1[list(viz[i])].mean(0) for i in al]);V1[al]-=(wl*.55)[:,None]*(m-V1[al])
res=np.linalg.norm(ev(wx,P,P)+P[:,:2]-Axy,axis=1)*1000
for n in sorted({x[0] if x[0] in 'ml' and x[1:].isdigit() else x for x in nome}): q=np.array([(x[0] if x[0] in 'ml' and x[1:].isdigit() else x)==n for x in nome]);print(n,q.sum(),'erro mm medio',res[q].mean().round(2),'max',res[q].max().round(2))
np.save(S+'w/V1.npy',V1);json.dump(dict(OC={str(k):v.tolist() for k,v in OC.items()},RO=RO,LID={str(k):[float(x) for x in v] for k,v in LID.items()},LAB={str(k):[float(x) for x in v] for k,v in LAB.items()},AO={str(s):[IO[s][0],IO[s][1]] for s in IO},AB=[IB[0],IB[1]],laco=laco,pele=sorted(int(i) for i in Mv|{j for g in ilha.values() if len(g) in(293,398) for f in g for j in f}),ANL={str(k):float(v) for k,v in ANL.items()}),open(S+'w/aux.json','w'))
c=V1[sag];c=c[(c[:,1]>.03)&(c[:,2]>0.02)];
for p in c[np.argsort(-c[:,1])]:
    if p[1]>.185: print('meio y',p[1].round(4),'z',p[2].round(4),'alvo',float(perfz(p[1]).round(4)))
