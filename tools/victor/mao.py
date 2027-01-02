"""mao esquerda do Victor (a direita e o espelho): malha, ossos e pesos da base CC0, afinada; textura propria de 1024"""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from nucleo import *;import json,collections,cv2
from scipy.ndimage import gaussian_filter
ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
V,T,F=corpo({'hands/*-hand-fingers-length-incr':.75,'hands/*-hand-fingers-diameter-decr':.55});
RG=json.load(open(D+'rigs/standard/rig.default.json'));RG=RG.get('bones',RG);WG=json.load(open(D+'rigs/standard/weights.default.json'))['weights']
cubo=collections.defaultdict(set)
for g,f,_ in F:
    if g.startswith('joint'): cubo[g]|=set(f)
def junta(e):
    q=e['strategy'];return V[sorted(cubo[e['cube_name']])].mean(0) if q=='CUBE' else V[e['vertex_indices']].mean(0) if q=='MEAN' else V[e['vertex_index']]
NO=['polegar','indicador','medio','anelar','minimo'];OSS=[('pulso',None)]+[(f'{n}_{k}',f'{n}_{k-1}' if k>1 else 'pulso') for n in NO for k in(1,2,3)]
HJ={'pulso':junta(RG['wrist.L']['head'])};TJ={}
for i,n in enumerate(NO,1):
    for k in(1,2,3): b=RG[f'finger{i}-{k}.L'];HJ[f'{n}_{k}']=junta(b['head']);TJ[f'{n}_{k}']=junta(b['tail'])
d=HJ['medio_1']-HJ['pulso'];d/=np.linalg.norm(d);ac=HJ['indicador_1']-HJ['minimo_1'];ac-=d*(ac@d);ac/=np.linalg.norm(ac)
R=np.stack([np.cross(-d,ac),-d,ac]) # linhas: x fora da palma?, y para cima, z para a frente (polegar)
W=np.zeros((13380,len(OSS)));nm=[o for o,_ in OSS];br=np.zeros(13380)
for b,l in WG.items():
    if not b.endswith('.L'): continue
    if b.startswith('finger'): a=f"{NO[int(b[6])-1]}_{b[8]}"
    elif b.startswith('metacarpal') or b=='wrist.L': a='pulso'
    elif b.startswith('lowerarm'): a=None
    else: continue
    for i,w in l:
        if i<13380:
            if a: W[i,nm.index(a)]+=w
            else: br[i]+=w
O0=HJ['pulso'];L_=lambda X:((X-O0)@R.T)
P=L_(V[:13380]);J_={k:L_(v[None])[0] for k,v in HJ.items()};K_={k:L_(v[None])[0] for k,v in TJ.items()}
comp=-min(P[W[:,1:].sum(1)>.5][:,1]);ESCM=.198/comp;print('comprimento antes',comp*.1,'det',np.linalg.det(R))
P*=ESCM;J_={k:v*ESCM for k,v in J_.items()};K_={k:v*ESCM for k,v in K_.items()}
Fh=[(f,t) for g,f,t in F if g=='body' and (W[f].sum(1)+br[f]>.5).all() and V[f][:,0].min()>0 and P[f][:,1].max()<.040]
print('faces',len(Fh));ids=np.unique([f for f,_ in Fh]);iv={a:b for b,a in enumerate(ids)};Q=np.array([[iv[i] for i in f] for f,_ in Fh]);UQ=np.array([T[t] for _,t in Fh]);P=P[ids];W=W[ids];W[:,0]+=np.maximum(1-W.sum(1),0);W/=W.sum(1)[:,None]
# afina: mais magra na palma e no pulso
def normais(V,F):
    N=np.zeros_like(V);n=np.cross(V[F[:,2]]-V[F[:,0]],V[F[:,3]]-V[F[:,1]])
    for a in range(4): np.add.at(N,F[:,a],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
from malha import catmull
def seg(P,a,b):
    d=b-a;L=np.linalg.norm(d);d=d/L;t=((P-a)@d)/L;r=P-a-np.clip(t,0,1)[...,None]*(d*L);return t,r,np.linalg.norm(r,axis=-1)
DORSO={n:np.array([1.,0,0]) for n in NO};DORSO['polegar']=np.array([.42,0,.9])
def orto(v,d): d=d/np.linalg.norm(d);v=v-d*(v@d);return v/np.linalg.norm(v)
PONTA={n:K_[f'{n}_3'] for n in NO}
# ponta de verdade: extremo da malha na direcao do osso
for n in NO:
    i=nm.index(f'{n}_3');q=P[W[:,i]>.6];d=K_[f'{n}_3']-J_[f'{n}_3'];d/=np.linalg.norm(d);PONTA[n]=J_[f'{n}_3']+d*((q-J_[f'{n}_3'])@d).max()
LAR={}
def magra(P):
    """afina entre as juntas, como mao magra"""
    P=P.copy()
    for n in NO:
        for k in(1,2,3):
            i=nm.index(f'{n}_{k}');a=J_[f'{n}_{k}'];b=J_[f'{n}_{k+1}'] if k<3 else PONTA[n];t,r,_=seg(P,a,b);f=(.13 if k<3 else .05)*np.clip(4*t*(1-t),0,1)*W[:,i];P-=r*f[:,None]
    return P
P=magra(P)
VEIAS=[[(.012,-.006),(-.012,-.010),(-.036,-.004),(-.060,-.010),(-.082,-.014)],[(.010,.010),(-.018,.013),(-.040,.006),(-.062,.011),(-.084,.008)],[(-.036,-.004),(-.050,-.019),(-.068,-.026),(-.082,-.030)],[(-.040,.006),(-.052,.020),(-.066,.026)],[(-.012,-.010),(-.026,-.022),(-.046,-.029)],[(-.018,.013),(-.030,.028),(-.046,.036)],[(-.060,-.010),(-.066,.000),(-.062,.011)]]
def _ln(Q,L,w,rng=None):
    """perfil gaussiano em volta da linha (y,z)"""
    L=np.array(L);D_=np.full(Q.shape[:-1],9.)
    for a,b in zip(L[:-1],L[1:]): d=b-a;t=np.clip(((Q-a)@d)/(d@d),0,1);D_=np.minimum(D_,np.linalg.norm(Q-a-t[...,None]*d,axis=-1))
    return np.exp(-(D_/w)**2)
def relevo(P,N,fino=True):
    """altura em metros + mascaras"""
    h=np.zeros(P.shape[:-1]);dor=ss(N[...,0],.15,.6);yz=P[...,1:];rng=np.random.RandomState(4);ond=np.stack([np.sin(P[...,1]*210+P[...,2]*90),np.sin(P[...,1]*170-P[...,2]*130)],-1)*.0016
    yk={n:J_[f'{n}_1'] for n in NO};pw=np.array([0,0]);costa=ss(P[...,1],-.118,-.090)
    for n,zo in(('indicador',.006),('medio',.002),('anelar',-.003),('minimo',-.007)):
        a=yk[n][1:];h+=.0014*_ln(yz,[(.005,zo),(a[0]*.5,zo*.5+a[1]*.5),tuple(a)],.0030)*dor*ss(-P[...,1],-.002,.03)*costa
        h+=.0017*np.exp(-(np.linalg.norm((P-yk[n]-np.array([.006,0,0]))*[.5,1,1],axis=-1)/.0085)**2)*dor
    ns=['indicador','medio','anelar','minimo']
    for a,b in zip(ns,ns[1:]): m=(yk[a]+yk[b])[1:]/2;h-=.0013*_ln(yz,[(m[0]*.45,m[1]*.55),tuple(m+[.004,0])],.0048)*dor*costa
    vei=np.zeros_like(h)
    for L in VEIAS: vei=np.maximum(vei,_ln(yz+ond,L,.0017))
    vei=vei*dor*costa;h+=.0010*vei;unha=np.zeros_like(h);livre=np.zeros_like(h);ver=np.zeros_like(h);est=np.zeros_like(h);lun=np.zeros_like(h)
    for n in NO:
        a=J_[f'{n}_3'];b=PONTA[n];d=(b-a)/np.linalg.norm(b-a);L=np.linalg.norm(b-a);dv=orto(DORSO[n],d);sv=np.cross(d,dv);X=P-a;t=X@d;s_=X@sv;u_=X@dv;meia=.0066 if n=='polegar' else .0042 if n=='minimo' else .0051;comp=.0140 if n=='polegar' else .0098 if n=='minimo' else .0118
        tc=L-.0012-comp/2;e=(abs(s_/meia)**2.6+abs((t-tc)/(comp/2))**np.where(t<tc,2.3,4.0));ok=(u_>0)*(N@dv>.05)*(np.linalg.norm(X-d*t[...,None],axis=-1)<.016);U_=ss(-e,-1.06,-.90)*ok;borda=np.exp(-((e-1.12)/.16)**2)*ok
        unha=np.maximum(unha,U_);livre=np.maximum(livre,U_*ss(t,tc+comp/2-.0016,tc+comp/2-.0008));lun=np.maximum(lun,U_*ss(-(t-(tc-comp*.5)),-.0030,-.0014)*ss(-abs(s_),-meia*.7,-meia*.4));h+=.00030*U_-.00032*borda;est+=U_*np.sin(s_*5200)
        for k in(2,3):
            c=J_[f'{n}_{k}'];bx=J_[f'{n}_{k+1}'] if k<3 else b;dd=(bx-J_[f'{n}_{k-1}']);dd/=np.linalg.norm(dd);tt=(P-c)@dd;rr=np.linalg.norm(P-c-dd*tt[...,None],axis=-1);pr=ss(-rr,-.014,-.012);dl=ss(N@orto(DORSO[n],dd),.1,.6);h+=.0008*np.exp(-(tt/.0055)**2)*pr*dl;ver=np.maximum(ver,np.exp(-(tt/.0075)**2)*pr)
            if fino:
                for o in(-.0036,-.0019,-.0003,.0014,.0031): h-=.00022*np.exp(-((tt-o+.0007*np.sin(rr*900+o*9000+P[...,2]*700))/.00042)**2)*pr*dl
                h-=.0004*np.exp(-(tt/.0006)**2)*pr*ss(-(N@orto(DORSO[n],dd)),.1,.6)
        ver=np.maximum(ver,.8*ss(t,L*.35,L*.9)*(np.linalg.norm(X-d*t[...,None],axis=-1)<.016)*(W_(P,n)))
        ver=np.maximum(ver,.9*np.exp(-(np.linalg.norm(P-J_[f'{n}_1'],axis=-1)/.013)**2))
    return h,dict(veia=vei,unha=unha,livre=livre,lun=lun,verm=ver,dor=dor,est=est)
W_=lambda P,n:1.

def embala():
    """ilhas da mao repostas no quadrado de 1024"""
    U=UQ.copy();par=list(range(len(Q)))
    def fd(x):
        while par[x]!=x: par[x]=par[par[x]];x=par[x]
        return x
    vis={}
    for k,(f,t) in enumerate(Fh):
        for i in t:
            if i in vis: par[fd(k)]=fd(vis[i])
            else: vis[i]=k
    rt=np.array([fd(k) for k in range(len(Q))]);g=sorted([((rt==r).sum(),r) for r in np.unique(rt)])[::-1];print('ilhas',[int(a) for a,_ in g]);O=np.zeros_like(U);x=.004
    q=U[rt==g[0][1]];bst=None
    for a in np.linspace(0,np.pi,90):
        M=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]]);z=q@M.T;w,h=np.ptp(z.reshape(-1,2),axis=0);e=min(.99/w,.83/h)
        if bst is None or e>bst[0]: bst=(e,M)
    z=q@bst[1].T;O[rt==g[0][1]]=(z-z.reshape(-1,2).min(0))*bst[0]+[.004,.004]
    x=.004
    for c,r in g[1:]:
        z=U[rt==r]
        if np.ptp(z[...,1])>np.ptp(z[...,0]): z=z[...,::-1]*[1,-1]
        z=z-z.reshape(-1,2).min(0);w,h=np.ptp(z.reshape(-1,2),axis=0);f=min(.9/w,.15/h);O[rt==r]=z*f+[x,.842];x+=.09
    return O
def uvsub(U):
    c=U.mean(1);return np.stack([np.stack([U[:,a],(U[:,a]+U[:,(a+1)%4])/2,c,(U[:,a]+U[:,(a-1)%4])/2],1) for a in range(4)],1).reshape(-1,4,2)
def misto(FB,F1q,U,U1,marca,P1):
    ed={};CV=[];CU=[]
    for k,f in enumerate(FB):
        for a in range(4): ed.setdefault(tuple(sorted((int(f[a]),int(f[(a+1)%4])))),[]).append(k)
    for k,f in enumerate(FB):
        sub=F1q[4*k:4*k+4];su=U1[4*k:4*k+4]
        if marca[k]:
            for q,u in zip(sub,su):
                for t in((0,1,2),(0,2,3)): CV.append(q[list(t)]);CU.append(u[list(t)])
            continue
        pv=[];pu=[];mid=False
        for a in range(4):
            pv.append(f[a]);pu.append(su[a][0])
            if any(marca[x] for x in ed[tuple(sorted((int(f[a]),int(f[(a+1)%4]))))]): pv.append(sub[a][1]);pu.append(su[a][1]);mid=True
        if not mid:
            for t in((0,1,2),(0,2,3)): CV.append(f[list(t)]);CU.append(np.array(pu)[list(t)])
        else:
            for i in range(len(pv)): CV.append([sub[0][2],pv[i],pv[(i+1)%len(pv)]]);CU.append([su[0][2],pu[i],pu[(i+1)%len(pv)]])
    return np.array(CV),np.array(CU)
M1,F1,_=catmull(Q,len(P));U_B=embala();UE=uvsub(U_B);P1=M1@P;N1=normais(P1,F1);h1,_m=relevo(P1,N1,False);P1=P1+N1*(h1*.85)[:,None];W1=np.asarray(M1@W);N1=normais(P1,F1)
SINAL=1
POSE=dict(polegar=[(0,-8),(0,-10),(0,-12)],indicador=[(-10,-3),(-20,0),(-14,0)],medio=[(-14,0),(-24,0),(-16,0)],anelar=[(-20,3),(-28,0),(-18,0)],minimo=[(-24,6),(-30,0),(-18,0)])
# prancha 27, mao esquerda: ponta, DIP, PIP, base do dedo (px) e meia largura em cada um
F27=dict(dorso=dict(medio=[(947,20),(948,90),(946,158),(938,280)],indicador=[(1030,50),(1026,112),(1018,173),(995,280)],anelar=[(866,50),(870,115),(880,186),(890,283)],minimo=[(797,135),(805,175),(823,232),(842,310)],polegar=[(1172,255),(1118,305),(1062,375),(1010,455)],extra=[((.5,0),(853,478)),((-.5,0),(1005,478)),((.5,.035),(853,600)),((-.5,.035),(1003,600))]),
 palma=dict(medio=[(336,25),(328,98),(325,158),(324,290)],indicador=[(238,55),(240,125),(247,180),(266,300)],anelar=[(416,57),(402,130),(388,187),(378,300)],minimo=[(506,150),(480,205),(455,245),(412,335)],polegar=[(80,275),(140,335),(190,400),(238,460)],extra=[((.5,0),(385,500)),((-.5,0),(240,490)),((.5,.035),(377,605)),((-.5,.035),(230,605))]))
LAR27=dict(medio=(20,23,27),indicador=(20,22,25),anelar=(20,21,24),minimo=(15,17,20),polegar=(19,25,28))
def mapa27(v):
    """(z,y) da mao -> px da prancha 27, por dedo e por junta"""
    from scipy.interpolate import RBFInterpolator
    A=[];B=[];q=F27[v]
    for n in NO:
        c=[PONTA[n],J_[f'{n}_3'],J_[f'{n}_2'],J_[f'{n}_1']];f=[np.array(x,float) for x in q[n]]
        for i in range(4): A.append(c[i][[2,1]]);B.append(f[i])
        for i,w in((0,LAR27[n][0]),(1,LAR27[n][1]),(2,LAR27[n][2])):
            d=(c[0]-c[3])[[2,1]];d/=np.linalg.norm(d);s_=np.array([-d[1],d[0]]);pc=c[i][[2,1]]-(d*.011 if i==0 else 0);X=P1[:,[2,1]]-pc;dd=abs(X@d)<.003;lat=X[dd]@s_;lat=lat[abs(lat)<.0125]
            g=f[0]-f[3];g/=np.linalg.norm(g);t_=np.array([-g[1],g[0]]);fc=f[i]-(g*22*(1 if n!='minimo' else .8) if i==0 else 0);sg=1 if (np.array([d[0],-d[1]])@np.array([1,0]))*0+1>0 else 1
            # mesmo lado: compara o sentido do polegar
            pol=np.sign((J_['polegar_3']-J_['minimo_1'])[[2,1]]@s_);pf=np.sign((np.array(q['polegar'][1],float)-np.array(q['minimo'][3],float))@t_)
            for e in(-1,1): A.append(pc+s_*(lat.max() if e>0 else lat.min()));B.append(fc+t_*w*e*pol*pf)
    y0=P1[abs(P1[:,1])<.004][:,2];y1=P1[abs(P1[:,1]-.030)<.005][:,2]
    for (s_,y),b in q['extra']: z=(y0 if y==0 else y1);A.append([z.min() if s_>0 else z.max(),y if y==0 else .030]);B.append(b)
    return RBFInterpolator(np.array(A)*1000,np.array(B,float),kernel='thin_plate_spline',smoothing=2.)
def foto27(PP,NN,m,X):
    g=cv2.imread(S+'ref/27-maos-palma-dorso.jpg').astype('f');C=np.zeros(PP.shape,'f');W=np.zeros(m.shape,'f');hsv=cv2.cvtColor(g.astype('u1'),cv2.COLOR_BGR2HSV);pel=cv2.erode(((hsv[...,1]>45)|(hsv[...,2]>138)).astype('u1'),np.ones((7,7)));pel=cv2.GaussianBlur(pel.astype('f'),(0,0),2)
    gz,gy_=np.meshgrid(np.linspace(-90,110,101),np.linspace(-215,55,136))
    for v,nx in(('dorso',NN[...,0]),('palma',-NN[...,0])):
        G=mapa27(v)(np.stack([gz.ravel(),gy_.ravel()],1)).reshape(136,101,2).astype('f');u=((PP[...,2]*1000+90)/2).astype('f');w=((PP[...,1]*1000+215)/2).astype('f');q=cv2.remap(G,u,w,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
        if v=='dorso' : nx=nx+.35*np.clip(NN[...,2],0,1)*(PP[...,2]>.03)
        a=cv2.remap(pel,q[...,0],q[...,1],cv2.INTER_LINEAR)*ss(nx,.02,.45)*m;C+=(np.clip(cv2.remap(g,q[...,0],q[...,1],cv2.INTER_CUBIC)/255.,0,1)**2.2)*a[...,None];W+=a
    return C/np.maximum(W,1e-4)[...,None],np.clip(W,0,1)
def grava(DEST):
    import textura as X;from exporta import GLB,solda
    T_=1024;tri=np.r_[F1[:,[0,1,2]],F1[:,[0,2,3]]];ut=np.r_[UE[:,[0,1,2]],UE[:,[0,2,3]]];um=uvsub(UQ);um=np.r_[um[:,[0,1,2]],um[:,[0,2,3]]];idx,B=X.raster(ut,T_);m=idx>=0;PP=X.interp(P1[tri],idx,B).astype(float);NN=X.interp(N1[tri],idx,B).astype(float);NN/=np.maximum(np.linalg.norm(NN,axis=2,keepdims=True),1e-9)
    PP[~m]=[0,.1,0];h,K=relevo(PP,NN);h*=m;sk=cv2.imread(A+'skins/old_caucasian_male/old_lightskinned_male_diffuse.png').astype('f');H_=sk.shape[0];q=X.interp(um,idx,B);S_=cv2.remap(sk,(q[...,0]*H_).astype('f'),((1-q[...,1])*H_).astype('f'),cv2.INTER_CUBIC)
    L=np.log(np.maximum(((np.clip(S_,1,255)/255)**2.2)@np.array([.07,.72,.21]),1e-3)).astype('f');mk=m.astype('f');gb=lambda A_,s:cv2.GaussianBlur((A_*mk).astype('f'),(0,0),s)/np.maximum(cv2.GaussianBlur(mk,(0,0),s),1e-3);Ld=(L-gb(L,26))*m;Ld=np.where(K['unha']>.02,0,Ld)*ss(-PP[...,1],.006,.034);rng=np.random.RandomState(3)
    hp=rng.randn(T_,T_);poro=gaussian_filter(hp,.9)-gaussian_filter(hp,2.4);poro/=poro.std();man=gaussian_filter(rng.randn(T_,T_),14);man/=man.std();vf=gaussian_filter(rng.randn(T_,T_),40);vf/=vf.std()
    base=np.array([.180,.265,.500]);verm=np.array([.155,.205,.490]);palma=np.array([.205,.280,.530]);C=base*(1-K['dor'][...,None])*0+np.where(True,palma*(1-K['dor'][...,None])+base*K['dor'][...,None],0);vv=np.clip(K['verm']*.65,0,1)[...,None];C=C*(1-vv)+verm*vv
    C=C*np.exp(np.clip(Ld,-.5,.4)*.85+(.035*man+.05*vf)*ss(-PP[...,1],.0,.03)+poro*.045)[...,None];ve=(K['veia']*.42)[...,None];C=C*(1-ve)+np.array([.205,.235,.330])*ve
    # manchas da idade
    r2=np.random.RandomState(12)
    for _ in range(26):
        c_=np.array([0,r2.uniform(-.10,.03),r2.uniform(-.035,.035)]);e=np.exp(-((np.linalg.norm(PP[...,1:]-c_[1:],axis=-1)+.0005*man)/r2.uniform(.0009,.0026))**4)*K['dor']*r2.uniform(.15,.45);C=C*(1-e[...,None]*np.array([.62,.48,.28]))
    # pelos finos e esparsos no dorso
    fi=np.zeros((T_,T_),'f');yy,xx=np.nonzero((K['dor']>.7)&m&(PP[...,1]>-.085)&(PP[...,2]<.012));
    gx=np.gradient(PP,axis=1);gy=np.gradient(PP,axis=0)
    for i in r2.choice(len(yy),170):
        y,x=yy[i],xx[i];d=np.array([0,-1,-.7+r2.normal(0,.3)]);a=np.array([gx[y,x]@d/(gx[y,x]@gx[y,x]+1e-12),gy[y,x]@d/(gy[y,x]@gy[y,x]+1e-12)]);a/=np.linalg.norm(a);l=r2.uniform(9,22);cv2.line(fi,(int(x*16),int(y*16)),(int((x+a[0]*l)*16),int((y+a[1]*l)*16)),float(r2.uniform(.3,.7)),1,cv2.LINE_AA,4)
    C=C*(1-.42*cv2.GaussianBlur(fi,(0,0),.5)*m)[...,None]
    u=K['unha'][...,None];un=np.array([.275,.325,.560])*(1+.025*K['est'])[...,None];un=un*(1-K['lun'][...,None]*.45)+np.array([.42,.45,.58])*K['lun'][...,None]*.45;un=un*(1-K['livre'][...,None])+np.array([.34,.43,.50])*K['livre'][...,None];C=C*(1-u)+un*u
    Cf_,Wf_=foto27(PP,NN,m,X);lf=np.maximum(Cf_@np.array([.07,.72,.21]),1e-3).astype('f');lg=np.log(lf);mw=(Wf_>.4).astype('f');bl=cv2.GaussianBlur((lg*mw).astype('f'),(0,0),45)/np.maximum(cv2.GaussianBlur(mw,(0,0),45),1e-3);med=np.median(lg[Wf_>.6]);Cf_=Cf_*np.exp(-np.clip(bl-med,-.8,.8)*.55)[...,None]*(.37/np.exp(med))
    Cx=X.puxa((Cf_*m[...,None]).astype('f'),Wf_*m,None);a_=ss(Wf_,.05,.7)[...,None];C=Cf_*a_+Cx*np.exp(poro*.05)[...,None]*(1-a_);hf_=np.clip(lg-cv2.GaussianBlur(lg.astype('f'),(0,0),5),-.4,.4)*ss(Wf_,.3,.9)*cv2.erode(mk,np.ones((7,7)))
    h2=(h-gb(h,22)*0)*1000;h_=(relevo(PP,NN,False)[0]*1000*m);hf=(.018*poro+hf_*.17+.16*K['veia']*ss(-PP[...,1],.0,.02));n=X.normal(dict(h=hf.astype('f')*1.0,P=PP.astype('f'),m=m),T_)
    ro=.50+.05*man-.03*K['verm']+.05*poro*.5;ro=ro*(1-.25*K['unha']);sv=lambda nome,I,ql=92:cv2.imwrite(DEST+nome,X.sangra(I,m,12)[::-1].clip(0,255).astype('u1'),[1,ql]);SR=lambda A_:np.clip(A_,0,1)**(1/2.2)*255
    sv('victor_mao_cor.jpg',SR(C));sv('victor_mao_normal.jpg',(n[...,::-1]*.5+.5)*255);sv('victor_mao_rug.jpg',np.repeat((np.clip(ro,0,1)*255)[...,None],3,2))
    c=P[Q].mean(1);nn=normais(P,Q)[Q].mean(1);mc=(nn[:,0]>.55)&(c[:,1]<-.022)&(c[:,1]>-.104)&(abs(c[:,2])<.034);pd=np.zeros(len(Q),bool)
    for n in NO: a=J_[f'{n}_3'];d=PONTA[n]-a;t=((c-a)@d)/(d@d);pd|=(W[Q][:,:,nm.index(f'{n}_3')].mean(1)>.6)&(t>.60)
    mc|=pd;print('subdividas',mc.sum(),pd.sum())
    for lado,sx,nome in((1,1,'victor_mao_e.glb'),(0,-1,'victor_mao_d.glb')):
        CV,CU=misto(Q,F1,U_B,UE,mc,P1);iv,uu,ff=solda(CU,CV);E=np.array([sx,1,1]);p=P1[iv]*E;n_=N1[iv]*E;ff=ff if sx>0 else ff[:,[0,2,1]];w=W1[iv];o=np.argsort(-w,axis=1)[:,:4];ww=np.take_along_axis(w,o,1);ww/=ww.sum(1)[:,None];g=GLB();mt=g.mat('pele_mao','victor_mao_cor.jpg','victor_mao_normal.jpg','victor_mao_rug.jpg')
        pr=g.prim(p,n_,uu,ff,mt,extra=dict(JOINTS_0=(o.astype('u1'),'VEC4'),WEIGHTS_0=(ww.astype('f4'),'VEC4')));suf='_e' if sx>0 else '_d';ma=g.no('mao'+suf,[pr],skin=0);b0=len(g.j['nodes']);ix={k:b0+i for i,(k,_) in enumerate(OSS)};ibm=[]
        for k,pai in OSS:
            pos=(J_[k]-(J_[pai] if pai else 0))*E;nd=dict(name=k+suf,translation=[float(x) for x in pos])
            if k!='pulso':
                from scipy.spatial.transform import Rotation as Ro
                # pose de repouso: cada osso gira o bastante para o dedo ficar reto, junto dos outros (prancha 40)
                fn,i=k.split('_');i=int(i);seg_=lambda q:(J_[f'{fn}_{q+1}'] if q<3 else PONTA[fn])-J_[f'{fn}_{q}'];alv=dict(polegar=[(-.30,-.80,.52),(-.28,-.90,.33),(-.28,-.93,.24)],indicador=[(-.02,-1,.035),(-.05,-1,.02),(-.07,-1,.0)],medio=[(-.02,-1,.008),(-.05,-1,.006),(-.07,-1,.0)],anelar=[(-.02,-1,-.02),(-.05,-1,-.01),(-.07,-1,.0)],minimo=[(-.02,-1,-.06),(-.05,-1,-.03),(-.07,-1,.0)])[fn]
                def mundo(q):
                    if q==0: return Ro.identity()
                    u_=seg_(q)/np.linalg.norm(seg_(q));v_=np.array(alv[q-1],float);v_/=np.linalg.norm(v_);e_=np.cross(u_,v_);n_=np.linalg.norm(e_);return Ro.from_rotvec(e_/max(n_,1e-9)*np.arctan2(n_,u_@v_))
                qn=(mundo(i-1).inv()*mundo(i)).as_quat()
                if sx<0: qn=qn*[1,-1,-1,1]
                nd['rotation']=[float(x) for x in qn]
            ch=[ix[a] for a,b in OSS if b==k]
            if ch: nd['children']=ch
            g.j['nodes'].append(nd);M=np.eye(4,dtype='f4');M[3,:3]=-J_[k]*E;ibm.append(M.ravel())
        g.j['skins']=[dict(joints=[ix[k] for k,_ in OSS],skeleton=ix['pulso'],inverseBindMatrices=g.ac(np.array(ibm,'f4'),'MAT4',None))];g.j['scenes'][0]['nodes']=[ma,ix['pulso']];print(nome,len(ff),'tri',g.grava(DEST+nome))
if __name__=='__main__': grava(os.environ['VICTOR_SAIDA']+'/')
