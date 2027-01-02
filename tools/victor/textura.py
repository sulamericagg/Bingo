import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from monta import *;import time
from scipy.ndimage import gaussian_filter
T=int(sys.argv[1]) if len(sys.argv)>1 and sys.argv[1].isdigit() else 2048
Z=np.load(S+'w/uv.npz');UB=Z['U'].astype(float)
def uvsub(U):  # acompanha a ordem das faces da subdivisao: v, e(a,a+1), centro, e(a,a-1)
    c=U.mean(1);o=[]
    for a in range(4): o.append(np.stack([U[:,a],(U[:,a]+U[:,(a+1)%4])/2,c,(U[:,a]+U[:,(a-1)%4])/2],1))
    return np.stack(o,1).reshape(-1,4,2)
U1=uvsub(UB);cl1=np.repeat(Z['cl'],4)
# uv original do MakeHuman, para a pele CC0
TM=obj(D+'3dobjs/base.obj')[1];dic={tuple(f[1]):f[2] for f in Fm if f[0]=='body'};UMb=np.array([TM[dic[tuple(f)]] if tuple(f) in dic else np.full((4,2),np.nan) for f in F1]);UM=uvsub(UMb)
TRI=np.r_[F1q[:,[0,1,2]],F1q[:,[0,2,3]]];UT=np.r_[U1[:,[0,1,2]],U1[:,[0,2,3]]];UMT=np.r_[UM[:,[0,1,2]],UM[:,[0,2,3]]];CT=np.r_[cl1,cl1]
def raster(UT,T,mar=0.0):
    idx=-np.ones((T,T),int);B=np.zeros((T,T,3),'f')
    Q=UT*T-.5
    for k,(a,b,c) in enumerate(Q):
        d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(d)<1e-12: continue
        x0,x1=int(np.ceil(min(a[0],b[0],c[0])-.6)),int(max(a[0],b[0],c[0])+.6);y0,y1=int(np.ceil(min(a[1],b[1],c[1])-.6)),int(max(a[1],b[1],c[1])+.6)
        if x1<x0 or y1<y0: continue
        x=np.arange(max(x0,0),min(x1,T-1)+1);y=np.arange(max(y0,0),min(y1,T-1)+1)[:,None]
        u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/d;v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/d;w=1-u-v;e=-.02
        m=(u>=e)&(v>=e)&(w>=e)
        if m.any(): yy,xx=np.nonzero(m);Y=yy+y[0,0];X=xx+x[0];idx[Y,X]=k;B[Y,X]=np.stack([u[m],v[m],w[m]],1)
    return idx,B
def interp(A,idx,B): r=np.zeros(idx.shape+A.shape[2:],'f');m=idx>=0;r[m]=np.einsum('nk...,nk->n...',A[idx[m]],B[m]);return r
ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def poligono(P,shape): m=np.zeros(shape,'u1');cv2.fillPoly(m,[np.int32(P)],1);return m
# --- pele visivel na frente ---
LINHA=L20([(372,552),(392,520),(396,450),(388,380),(385,300),(396,240),(420,188),(450,152),(490,127),(530,122),(560,138),(590,160),(620,182),(643,200),(665,182),(695,162),(720,138),(745,121),(775,125),(805,148),(835,182),(856,235),(866,300),(865,380),(862,450),(866,510),(886,552)])
PELE=LINHA+L20([(872,600),(848,690),(842,740),(830,800),(812,842),(806,960),(803,1040),(830,1110),(800,1165),(740,1210),(660,1236),(590,1236),(510,1210),(450,1165),(420,1115),(447,1040),(445,960),(439,845),(420,800),(410,740),(402,690),(388,600)])
def prepara():
    f=cv2.imread(S+'ref/20-cabeca-frente.jpg').astype('f');k=1/K20;x0,y0=622.5-CX*k,1181-CY*k;w,h=1560,2000;f=cv2.warpAffine(f,np.float32([[k,0,x0],[0,k,y0]]),(w,h),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE).clip(0,255)
    m=poligono(PELE,(h,w));m=cv2.erode(m,np.ones((9,9)))
    for s in(-1,1):
        o=np.array(ORELHA[s],float);c=o.mean(0);m|=poligono(c+(o-c)*.97,(h,w))
    m&=1-poligono(L20([(250,440),(300,455),(345,505),(368,548),(374,575),(386,560),(396,520),(396,400)]),(h,w));m&=1-poligono(L20([(1000,430),(950,455),(905,500),(886,545),(880,575),(872,560),(862,520),(862,400)]),(h,w))
    olho=np.zeros((h,w),'u1')
    for s in OLHO: cv2.fillPoly(olho,[np.int32(OLHO[s]['sup']+OLHO[s]['inf'][::-1])],1)
    olho=cv2.dilate(olho,np.ones((5,5)));lab=poligono(BOCA['ex_s']+BOCA['ex_i'][::-1],(h,w))
    Y=f.max(2);g=cv2.medianBlur(Y.astype('u1'),61).astype('f');hi=cv2.dilate(((Y-g>34)).astype('u1'),np.ones((3,3)))
    bom=(m>0)&(olho==0);ok=bom&(hi==0);o=f*ok[...,None];out=f.copy();fal=~ok;wn=ok.astype('f');feito=ok.copy()
    for s in(3,6,12,24,40):
        a=cv2.GaussianBlur(o,(0,0),s);b=cv2.GaussianBlur(wn,(0,0),s);kk=fal&~feito&(b>.12 if s<40 else b>.01);out[kk]=a[kk]/b[kk][:,None];feito|=kk
    return f,out,bom.astype('f'),ok.astype('f'),lab
CAB_P=[(300,-80),(318,195),(350,182),(378,165),(420,135),(470,118),(512,115),(545,130),(562,165),(560,205),(545,235),(530,272),(510,305),(495,345),(480,385),(490,420),(510,450),(525,480),(535,510),(553,540),(572,545),(588,515),(615,500),(638,478),(655,452),(680,430),(708,423),(742,436),(770,465),(780,510),(772,570),(756,620),(740,660),(737,690),(760,722),(775,752),(800,772),(830,790),(866,812),(1100,800),(1100,-80)]   # px da 21
def sdf(P,esc,x0,y0,w,h):
    m=poligono((np.array(P,float)-[x0,y0])*esc,(h,w));return (cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(1-m,cv2.DIST_L2,5))/esc
SF=sdf(LINHA+L20([(950,552),(950,1500),(330,1500),(330,552)]),1,0,0,1560,2400)        # px da 02; >0 pele
SP=sdf(CAB_P,1,150,-80,1000,1000)                                           # px da 03; >0 cabelo
CAB24=[(392,560),(398,650),(415,720),(440,768),(490,782),(540,800),(590,842),(625,902),(660,842),(705,806),(752,786),(806,766),(836,718),(856,650),(862,560),(1100,500),(1100,-80),(150,-80),(150,500)]   # px da 24
SC=sdf(CAB24,1,100,-80,1050,1100)
def cabeludo(P,N):
    """distancia (mm) para dentro do cabelo; >0 e couro cabeludo"""
    a=foto(P);b=perf(P);da=-map_coordinates(SF,[a[...,1],a[...,0]],order=1,mode='nearest')*ESC*1000
    db=map_coordinates(SP,[b[...,1]+80,b[...,0]-150],order=1,mode='nearest')*PE*1000
    k=ss(P[...,2],.030,.058);k=np.maximum(k,ss(N[...,2],.45,.7)*(P[...,2]>.03));m=ss(abs(P[...,0]),.018,.034);r=(da*(1-m)+np.minimum(da,db)*m)*k+db*(1-k);kb=ss(-P[...,2],.018,.040)*ss(-P[...,1],-.175,-.15);dt_=map_coordinates(SC,[1181-P[...,1]/.000258+80,626-P[...,0]/.000258-100],order=1,mode='nearest')*.258;r=r*(1-kb)+dt_*kb;return np.where(P[...,1]<.055,np.minimum(r,-9.),r)
def altcab(P,dc):
    """volume do cabelo sobre o couro, em metros"""
    x,y,z=P[...,0],P[...,1],P[...,2];H=.0075+.0035*ss(abs(x),.035,.065)*ss(y,.16,.20)+.0015*ss(y,.262,.285)-.003*ss(-y,-.17,-.12)
    H=H*(1-.75*ss(z,.020,.040)*ss(-y,-.215,-.195));return H*ss(dc,2.5,22.)
CABF=L20([(360,545),(340,500),(310,465),(262,445),(255,400),(265,345),(275,290),(290,240),(314,190),(344,140),(380,100),(428,62),(500,28),(600,13),(700,17),(765,43),(838,90),(883,140),(918,200),(938,260),(955,320),(972,370),(984,430),(950,450),(912,490),(888,545)])+LINHA[::-1]
CAB5=[(322,195),(345,145),(385,90),(435,52),(510,27),(600,14),(700,17),(800,42),(880,84),(942,145),(985,205),(1012,265),(1029,330),(1037,400),(1030,470),(1010,540),(978,603),(938,662),(903,722),(880,772),(860,818),(800,772),(737,690),(772,570),(780,510),(742,436),(708,423),(655,452),(572,545),(535,510),(480,385),(530,272),(562,165),(512,115),(420,135)]
def raios():
    """quanto o volume do cabelo precisa crescer, por angulo, para a silhueta bater com a frente e com o perfil"""
    N_=normais(P1,F1q);N_/=np.maximum(np.linalg.norm(N_,axis=1)[:,None],1e-9);d_=cabeludo(P1,N_);o_=(M1@orv.astype(float))<.01;Q=(P1+N_*altcab(P1,d_)[:,None])[(d_>1)&o_];th=np.linspace(-1.75,1.75,71)
    def perfil_r(a,b,cont,ca_,cb_):
        t=np.arctan2(a-ca_,b-cb_);r=np.hypot(a-ca_,b-cb_);rs=np.array([max(r[abs(t-q)<.09].max() if (abs(t-q)<.09).any() else .02,.02) for q in th])
        m=np.zeros((1400,1400),'u1');cv2.fillPoly(m,[np.int32((cont-[ca_,cb_])*4000+700)],1);rt=[]
        for q in th: l=np.arange(0,690);v=m[(700+np.cos(q)*l).astype(int),(700+np.sin(q)*l).astype(int)];k=np.nonzero(v)[0];rt.append(k.max()/4000 if len(k) else 0)
        rt=np.array(rt);d=np.where(rt>.03,np.clip(rt-rs,-.003,.016),0);return gaussian_filter(rs,1.2),gaussian_filter(d,2.)
    f=np.array(CABF[:26],float);cf=np.stack([fx(f[:,0],0),fy(f[:,1])],1);c5=np.array(CAB5,float);c5=np.stack([pz(c5[:,0]),py(c5[:,1])],1)
    return th,perfil_r(Q[:,0],Q[:,1],cf,0.,.20),perfil_r(Q[:,2],Q[:,1],c5,0.,.20)
_R=[None]
def cresce(Q):
    if _R[0] is None: _R[0]=raios()
    th,(rs,d),(rs2,d2)=_R[0];Q=np.array(Q,float).copy()
    for a_,rs_,d_ in((0,rs,d),(2,rs2,d2)):
        a=Q[...,a_];b=Q[...,1]-.20;t=np.arctan2(a,b);r=np.hypot(a,b);e=np.interp(t,th,d_)*ss(r/np.interp(t,th,rs_),.60,.98)*ss(Q[...,1],.165,.200);e=np.where(abs(t)>1.74,0,e);Q[...,a_]+=e*np.sin(t);Q[...,1]+=e*np.cos(t)
    return Q
def campoV(p):
    """sentido do penteado molhado: para tras em cima, para baixo na nuca, costeleta cai na frente da orelha"""
    x,y,z=p[...,0],p[...,1],p[...,2];t=ss(-z,-.015,.055)[...,None];s=np.sign(x);lat=ss(abs(x),.03,.062)
    a=np.stack([.22*s*(1-lat),.10*(1-lat)-.28*lat,-np.ones_like(x)],-1);b=np.stack([-.10*s,-np.ones_like(x),-.12*np.ones_like(x)],-1);d=a*(1-t)+b*t
    k=(ss(z,.022,.040)*ss(-y,-.222,-.196)*lat)[...,None];return d*(1-k)+np.array([0,-1,-.30])*k
def penteia(P,N,zo,T):
    """fios ao longo do penteado: ruido arrastado pelo fluxo na uv"""
    k=T/2048;d=campoV(P);nz_=gaussian_filter(np.random.RandomState(9).randn(T,T),60*k);nz_/=nz_.std();c=np.cross(N,d);d=d+c*(.28*nz_)[...,None];d-=N*(d*N).sum(-1,keepdims=True);d/=np.maximum(np.linalg.norm(d,axis=-1,keepdims=True),1e-6)
    gx=np.gradient(P,axis=1);gy=np.gradient(P,axis=0);E=(gx*gx).sum(-1);F=(gx*gy).sum(-1);G=(gy*gy).sum(-1);u=(d*gx).sum(-1);v=(d*gy).sum(-1);D_=np.maximum(E*G-F*F,1e-16);a=(G*u-F*v)/D_;b=(E*v-F*u)/D_;n=np.hypot(a,b);a=np.where(zo,a/np.maximum(n,1e-9),0).astype('f');b=np.where(zo,b/np.maximum(n,1e-9),0).astype('f')
    yy,xx=np.mgrid[:T,:T].astype('f');R=[]
    for semente,gr,L in((1,.9,60),(2,2.6,70),(3,6.,80)):
        r=gaussian_filter(np.random.RandomState(semente).randn(T,T),gr*k if gr*k>.5 else .5).astype('f');r/=r.std();ac=r.copy()
        for sg in(1,-1):
            x,y=xx.copy(),yy.copy();
            for i in range(int(L*k/2.5)):
                da=cv2.remap(a,x,y,cv2.INTER_LINEAR);db=cv2.remap(b,x,y,cv2.INTER_LINEAR);x=x+sg*2.5*da;y=y+sg*2.5*db;ac+=cv2.remap(r,x,y,cv2.INTER_LINEAR)
        q=ac[zo];R.append((ac-q.mean())/q.std())
    return R
# --- as tres vistas que completam a frente ---
_V=[None]
def _tps(A,B):
    from scipy.interpolate import RBFInterpolator
    return RBFInterpolator(np.array(A,float),np.array(B,float)-np.array(A,float),kernel='thin_plate_spline',smoothing=5.)
def vistas():
    if _V[0] is None:
        q=json.load(open(S+'w/aux.json'));V=np.load(S+'w/V1.npy');ig=lambda x,y:(x,y)
        # orelha: contorno do modelo no perfil -> contorno desenhado (as alturas de frente e perfil nao batem)
        ids=[12012,12037,12043,12038,12044,12040,12039,12073,12168,12074,12052,12075,12053,12050,12027,12329,12358,12349];m=perf(V[ids]);c=np.array(ORELHA_21,float);cf=reamostra(c,400);k0=int(np.argmin(np.hypot(*(cf-[708,427]).T)));t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(m,axis=0),axis=1))];t/=t[-1];alvo=cf[(k0+t*(385-k0)).astype(int)]
        fixo=[tuple(p) for p in PERFIL[::2]]+[(560,170),(600,790),(470,870),(900,722),(1000,540),(1035,380),(940,145),(700,17),(560,540),(560,1000),(800,1000)]
        # o mesmo traco visto de frente e de perfil: (px da 20) -> (px da 21)
        def sup(a,b):
            z=.09
            for _ in range(5):
                x,y=fx(*n20((a,b))[:1],z),fy(n20((a,b))[1]);t=P1[TRI];d=(t[:,1,1]-t[:,2,1])*(t[:,0,0]-t[:,2,0])+(t[:,2,0]-t[:,1,0])*(t[:,0,1]-t[:,2,1]);d=np.where(abs(d)<1e-14,1e-14,d);u=((t[:,1,1]-t[:,2,1])*(x-t[:,2,0])+(t[:,2,0]-t[:,1,0])*(y-t[:,2,1]))/d;v=((t[:,2,1]-t[:,0,1])*(x-t[:,2,0])+(t[:,0,0]-t[:,2,0])*(y-t[:,2,1]))/d;w=1-u-v;k=(u>=0)&(v>=0)&(w>=0);z=float((u*t[:,0,2]+v*t[:,1,2]+w*t[:,2,2])[k].max())
            return np.array([x,y,z])
        PAR=[((847,482),(408,486)),((828,455),(372,448)),((800,525),(364,526)),((735,793),(325,762)),((704,697),(290,655)),((690,700),(262,672)),((800,600),(400,575))]
        m=np.r_[m,perf(np.array([sup(*a) for a,_ in PAR]))];alvo=np.r_[alvo,np.array([b for _,b in PAR],float)]
        _V[0]=_tps(list(map(tuple,m))+fixo,list(map(tuple,alvo))+fixo)
    return _V[0]
def olha(Ph,lado):
    """px em cada prancha para um ponto do modelo"""
    if lado=='costas': return np.stack([626-Ph[...,0]/.000258,1181-Ph[...,1]/.000258],-1)
    p=perf(Ph);sh=p.shape[:-1];g=p.reshape(-1,2);f=vistas();gx=np.linspace(60,1180,57);gy=np.linspace(-60,1420,75);X,Y=np.meshgrid(gx,gy);D_=f(np.stack([X.ravel(),Y.ravel()],1)).reshape(75,57,2).astype('f')
    u=((g[:,0]-60)/20).astype('f').reshape(sh);v=((g[:,1]+60)/20).astype('f').reshape(sh);p=p+cv2.remap(D_,u,v,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
    return p if lado=='esq' else np.stack([1214-p[...,0],np.interp(p[...,1],[10,427,508,692,763,912,1240],[10,437,515,702,767,920,1238])],-1)
def fundo(g):
    """mascara do que nao e fundo cinza"""
    h=cv2.cvtColor(g.astype('u1'),cv2.COLOR_BGR2LAB).astype(int);d=np.sqrt(((h-np.median(h[2:60,2:60].reshape(-1,3),0))**2).sum(2));m=(d>9).astype('u1');m=cv2.morphologyEx(cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((15,15))),cv2.MORPH_OPEN,np.ones((7,7)));return m
ARQV=dict(esq='21-cabeca-perfil-esq',dir='22-cabeca-perfil-dir',costas='24-cabeca-costas')
def lados(Ph,N,cub=True,cabelo=False):
    """cor (linear) e peso das vistas de lado e de costas"""
    C=np.zeros(Ph.shape,'f');W=np.zeros(Ph.shape[:-1],'f');L=lambda I:np.clip(I/255.,0,1)**2.2
    for v,pes in(('esq',ss(N[...,0],.22,.62)),('dir',ss(-N[...,0],.22,.62)),('costas',ss(-N[...,2],.12,.55))):
        g=cv2.imread(S+'ref/'+ARQV[v]+'.jpg').astype('f');m=cv2.erode(fundo(g),np.ones((9,9)));m[1190:]=0
        if cabelo:
            pc=np.array(CAB5,float) if v!='costas' else np.array(CAB24,float);pc=np.stack([1214-pc[:,0],np.interp(pc[:,1],[10,427,508,692,763,912,1240],[10,437,515,702,767,920,1238])],1) if v=='dir' else pc;m=m*cv2.erode(poligono(pc,m.shape),np.ones((11,11)))
        m=cv2.GaussianBlur(m.astype('f'),(0,0),4);q=olha(Ph,v).astype('f');a=cv2.remap(m,q[...,0],q[...,1],cv2.INTER_LINEAR)*pes
        if v=='costas': a=a*(1-.0*W)
        C+=L(cv2.remap(g,q[...,0],q[...,1],cv2.INTER_CUBIC if cub else cv2.INTER_LINEAR).clip(0,255))*(a**2)[...,None];W+=a**2
    return C/np.maximum(W,1e-4)[...,None],np.sqrt(np.clip(W,0,1))
def corcabelo(P,N,dc,T):
    k=ss(dc,2.5,22)[...,None];Ph=P+N*altcab(P,dc)[...,None];Ph=np.where((dc>0)[...,None],cresce(Ph)*k+Ph*(1-k),Ph)
    f=prepara()[0];m=cv2.GaussianBlur(cv2.erode(poligono(CABF,f.shape[:2]),np.ones((13,13))).astype('f'),(0,0),5);q=foto(Ph).astype('f');a=cv2.remap(m,q[...,0],q[...,1],cv2.INTER_LINEAR)*ss(N[...,2],.22,.55)
    C=np.clip(cv2.remap(f,q[...,0],q[...,1],cv2.INTER_CUBIC)/255.,0,1)**2.2*a[...,None];Cl,Wl=lados(Ph,N,True,True);Wl=np.minimum(Wl*1.6,1)*(1-a);return C+Cl*Wl[...,None],a+Wl,a+Wl
def puxa(C,w,val):
    """preenche buracos do atlas de perto para longe"""
    O=C.copy();ok=w>.5;feito=ok.copy();A=(C*ok[...,None]).astype('f');W=ok.astype('f')
    for q in(0,1,2,3,4,5,6,7):
        a=cv2.resize(A,None,fx=.5**q,fy=.5**q,interpolation=cv2.INTER_AREA);b=cv2.resize(W,None,fx=.5**q,fy=.5**q,interpolation=cv2.INTER_AREA)
        a=cv2.GaussianBlur(a,(0,0),2);b=cv2.GaussianBlur(b,(0,0),2);a=cv2.resize(a,(C.shape[1],C.shape[0]),interpolation=cv2.INTER_LINEAR);b=cv2.resize(b,(C.shape[1],C.shape[0]))
        k=~feito&(b>.06);O[k]=a[k]/b[k][:,None];feito|=k
    return O
def assa(T):
    f,lim,bom,ok,lab=prepara();h,w=bom.shape
    idx,B=raster(UT,T);m=idx>=0;P=interp(P1[TRI],idx,B);NV1=normais(P1,F1q);N=interp(NV1[TRI],idx,B);N/=np.maximum(np.linalg.norm(N,axis=2,keepdims=True),1e-9)
    cls=np.where(m,CT[np.maximum(idx,0)],-1)
    # oclusao: mapa de profundidade na camera da foto
    q=foto(P1)/2;K=np.c_[q[:,0]/1200,q[:,1]/1200][TRI];zi,zb=raster(K,1200);zm=interp(P1[:,2][TRI][...,None],zi,zb)[...,0];
    # correcao: raster so guarda o ultimo; refaz com teste de profundidade grosseiro
    Zb=np.full((1200,1200),-9.,'f');pq=q[TRI];cz=P1[:,2][TRI]
    ordem=np.argsort(cz.mean(1));
    for k in ordem: cv2.fillConvexPoly(Zb,np.int32(pq[k]*16),float(cz[k].mean()),shift=4)
    Zb=cv2.dilate(cv2.erode(Zb,np.ones((3,3))),np.ones((1,1)))
    p=foto(P);am=lambda I,o=1:cv2.remap(I,p[...,0].astype('f'),p[...,1].astype('f'),cv2.INTER_LINEAR if o==1 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT)
    zv=cv2.remap(Zb,(p[...,0]/2).astype('f'),(p[...,1]/2).astype('f'),cv2.INTER_NEAREST);vis=P[...,2]>zv-.0055
    wf=ss(N[...,2],.10,.38)*am(np.where(np.arange(h)[:,None]>1480,cv2.GaussianBlur(cv2.erode(bom,np.ones((45,45))),(0,0),13),cv2.GaussianBlur(cv2.erode(bom,np.ones((3,3))),(0,0),1.5)).astype('f'))*vis*m*(cls!=1)*(cls!=2)
    wf[cls==3]*=ss(N[...,2],-.1,.12)[cls==3]*0+1
    LIN=lambda I:np.clip(I/255.,0,1)**2.2
    Cf=LIN(am(lim,3))
    # --- luz da foto: harmonicos esfericos no log da luminancia da pele ---
    Lf=np.log(np.maximum(Cf@np.array([.07,.72,.21],'f'),1e-3));n=N;b=np.stack([np.ones_like(n[...,0]),n[...,0],n[...,1],n[...,2],n[...,0]*n[...,1],n[...,1]*n[...,2],n[...,0]**2-n[...,1]**2,n[...,1]**2],-1)
    k=(wf>.8)&(cls==0);X=b[k][::7];y=Lf[k][::7];wgt=np.ones(len(y))
    for _ in range(12): c=np.linalg.lstsq(X*wgt[:,None],y*wgt,rcond=None)[0];r=y-X@c;wgt=1/np.sqrt(1+(r/.18)**2)
    sh=b@c;ref=np.median(sh[k]);des=np.exp(-np.clip(sh-ref,-1.1,.5)*.62);print('luz',c.round(2))
    Cf=Cf*des[...,None]
    # sombra larga que sobrou (queixo no pescoco, orbita): metade
    L=Cf@np.array([.07,.72,.21],'f');mk=(wf>.3).astype('f');s=T/2048*55;bx=cv2.GaussianBlur(np.log(np.maximum(L,1e-3))*mk,(0,0),s)/np.maximum(cv2.GaussianBlur(mk,(0,0),s),1e-3);md=np.median(np.log(np.maximum(L,1e-3))[mk>0]);pesc=ss(-P[...,1],-.085,-.04)
    Cf=Cf*np.exp(-np.clip(bx-md,-1.0,.35)*(.30+.45*pesc))[...,None]
    cr=Cf/np.maximum(Cf@np.array([.07,.72,.21],'f'),1e-4)[...,None];kf=(wf>.8)&(cls==0)&(P[...,1]>.12);mc=np.median(cr[kf],0);tp=(.30*pesc)[...,None];Cf=Cf*((1-tp)+tp*mc/np.maximum(cr,.05))
    ko=(wf>.8)&(cls==3);mo=np.median(cr[ko],0);q3=cls==3;0
    # --- lados, nuca e orelha pelas outras vistas, igualados a frente ---
    Cp,Wp=lados(P,N);lum=lambda A_:np.maximum(A_@np.array([.07,.72,.21],'f'),1e-3);wp=Wp*(cls!=1)*(cls!=2)*m;k=(wf>.35)&(wp>.35)&(cls==0);ga=np.median(Cf[k]/np.maximum(Cp[k],1e-3),0) if k.sum()>200 else np.ones(3);print('ganho dos lados',ga,k.sum());Cp=Cp*ga
    mk2=(wp>.2).astype('f');b2=cv2.GaussianBlur(np.log(lum(Cp))*mk2,(0,0),s)/np.maximum(cv2.GaussianBlur(mk2,(0,0),s),1e-3);Cpl=Cp*np.exp(-np.clip(b2-md,-1.,.5)*(.55-.20*(cls==3)))[...,None]
    fr=ss(N[...,2],.36,.60)*(wf>.2);fr=np.where(cls==3,ss(N[...,2]-.55*abs(N[...,0]),-.1,.35)*(wf>.2),fr);wf2=wf*np.where(wp>.15,fr,1);wl=wp*(1-wf2);W=np.clip(wf2+wl,0,1);C=(Cf*wf2[...,None]+Cpl*wl[...,None])/np.maximum(wf2+wl,1e-4)[...,None]
    # orelha: nada de cabelo pintado nela
    le=lum(C);or_=cls==3;md3=np.median(le[or_&(W>.5)]);sat=1-C.min(-1)/np.maximum(C.max(-1),1e-4);ruim=or_&(wf2>wl)&((le<.26*md3)|((sat<.52)&(le<.75*md3)));ruim=cv2.dilate(ruim.astype('u1'),np.ones((9,9)))>0;W=np.where(ruim&or_,0,W)
    # completa o que nao se ve, ilha por ilha
    out=np.zeros_like(C)
    for g_ in((0,),(3,)):
        kk=np.isin(cls,g_);out[kk]=puxa(C*kk[...,None],W*kk,None)[kk]
    a=ss(W,.0,.75)[...,None];C=C*a+out*(1-a)
    # borda dos labios para dentro: mucosa; palpebra por dentro
    fm=ss(P[...,2],.045,.095)[...,None];C=np.where((cls==1)[...,None],np.array([.030,.032,.13])*(.10+.90*fm),C);C[cls==2]=np.array([.085,.09,.24])
    # poros e ruguinhas da pele CC0
    sk=cv2.imread(A+'skins/old_caucasian_male/old_lightskinned_male_diffuse.png')[...,:3].astype('f');sk=np.log(np.maximum(LIN(sk)@np.array([.07,.72,.21],'f'),1e-3));hp=sk-cv2.GaussianBlur(sk,(0,0),9);hp=np.clip(hp,-.35,.35)
    um=interp(np.nan_to_num(UMT,nan=.5),idx,B);H_=hp.shape[0];sm=lambda u,v:cv2.remap(hp,((u%1)*H_).astype('f'),((1-v%1)*H_).astype('f'),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
    poro=sm(um[...,0],um[...,1]);xx,yy=np.meshgrid(np.arange(T),np.arange(T))
    rg=np.random.RandomState(11);W_=lambda a,b:(lambda q:q/q.std())(gaussian_filter(rg.randn(600,600),a,mode='wrap')-gaussian_filter(rg.randn(600,600)*0+1,b,mode='wrap'));b1=W_(1.1,3);b2=W_((1.0,3.4),5)+W_((3.4,1.0),5);tile=.045*b1+.03*b2-.10*np.clip(W_(1.5,4)-1.5,0,1.5);tile=tile-tile.mean()
    fun=cv2.remap(np.pad(tile,((0,0),(0,0))),((xx*.9*2048/T)%599).astype('f'),((yy*.9*2048/T)%599).astype('f'),cv2.INTER_LINEAR)
    sem=np.maximum(ss(-P[...,1],-.085,-.07),1-ss(P[...,2],.02,.045));sem[cls==3]=1;poro=poro*(1-sem)+fun*sem
    pouco=1-cv2.GaussianBlur(np.maximum(am(ok.astype('f')*bom)*wf,wp).astype('f'),(0,0),2);pouco=np.clip(pouco,0,1);poro[(cls==1)|(cls==2)]=0
    # couro cabeludo
    dc=cabeludo(P,N);dc[(cls!=0)]=-9
    rng=np.random.RandomState(7);ru=gaussian_filter(rng.randn(T,T),2.2);ru/=ru.std();ca=ss(dc+ru*.5,-1.5,5.)*(.92)
    poro=poro*(1-ca)
    C=C*np.exp(poro*(.30+.55*pouco))[...,None]
    k_=T/2048;fio=gaussian_filter(rng.randn(T,T),(26*k_,1.3*k_))[...,None];fio/=fio.std();Ch,Wh,nit=corcabelo(P,N,dc,T);zo=(dc>1.5)&(cls==0)
    Ch=Ch/np.maximum(Wh,1e-3)[...,None];fu=puxa(Ch*zo[...,None],Wh*zo,None);fu=cv2.GaussianBlur(fu,(0,0),14*k_);L1,L2,L3=penteia(P,N,(dc>-3)&(cls==0),T);fb=cv2.GaussianBlur((Ch*ss(Wh,.05,.8)[...,None]+fu*(1-ss(Wh,.05,.8)[...,None])).astype('f'),(0,0),9*k_);fb=np.minimum(fb,.05)+.008;me_=np.clip(.62+.42*L1+.36*L2+.34*L3,.06,2.6)[...,None];gl=(np.clip(L1*.6+L2*.8-1.25,0,1.6)**1.25*ss(L3,-.3,1.2))[...,None]
    sint=fb*me_;a_=ss(Wh,.10,.75)[...,None];seco_=np.maximum((Ch*a_+sint*(1-a_)*1.6)*1.45,.0015);lu_=lum(seco_)[...,None];cab=seco_;gl2=np.clip(L2*.7+L3*.5-.55,0,1.4)[...,None]*ss(L1,-.6,.9)[...,None];bx_=cv2.GaussianBlur(lu_[...,0].astype('f'),(0,0),7*k_)[...,None];ctr=np.clip(lu_/np.maximum(bx_,1e-3),.25,4.);molh_=np.maximum((lu_+(seco_-lu_)*.75)*.34*ctr**.75+np.array([.20,.19,.185])*np.clip(ctr-1.35,0,1.6)**1.3*ss(L3,-.8,1.)[...,None]*.55,.0012);Hc=L1*.30+L2*.5+L3*.8
    Cm=C*(1-ca[...,None])+molh_*ca[...,None];C=C*(1-ca[...,None])+cab*ca[...,None]
    tam=np.zeros((h,w),'f')                    # pele da palpebra de cima: clareia, porque estica ao piscar
    for s_ in OLHO: u_=np.array(OLHO[s_]['sup'][1:-1]);cv2.fillPoly(tam,[np.int32(np.r_[u_-[0,3],(u_-[0,15])[::-1]])],1.)
    tam=am(cv2.GaussianBlur(tam,(0,0),2.5))*(P[...,2]>.05)*(cls==0);C=C*(1-.6*tam[...,None])+.6*tam[...,None]*np.exp(md)*np.array([.34,.50,.98])*.62
    cil=np.zeros((h,w),'f')
    for s_ in OLHO: cv2.polylines(cil,[np.int32(np.array(OLHO[s_]['sup'])*16)],False,.55,4,cv2.LINE_AA,4);cv2.polylines(cil,[np.int32((np.array(OLHO[s_]['inf'])[1:-1]+[0,3])*16)],False,.35,4,cv2.LINE_AA,4)
    cil=am(cv2.GaussianBlur(cil,(0,0),1.6))*(P[...,2]>.05)*(cls!=1);C=C*(1-cil[...,None])+np.array([.008,.009,.016])*cil[...,None];Cm=np.where(ca[...,None]>0,Cm,C)
    # --- relevo ---
    Lh=cv2.GaussianBlur(np.log(np.maximum((lim/255.)**2.2@np.array([.07,.72,.21]),2e-3)).astype('f'),(0,0),1.0)
    d1=Lh-cv2.GaussianBlur(Lh,(0,0),5);d2=cv2.GaussianBlur(Lh,(0,0),3)-cv2.GaussianBlur(Lh,(0,0),14);bm=cv2.erode(bom,np.ones((9,9)));sob=np.zeros((h,w),'f')
    for q in map(mv,([(430,750),(480,705),(560,712),(640,730),(690,752),(680,775),(600,755),(500,748)],[(1035,742),(985,700),(900,712),(830,730),(780,755),(790,775),(870,755),(960,745)])): cv2.fillPoly(sob,[np.int32(q)],1)
    sob=cv2.GaussianBlur(cv2.dilate(sob,np.ones((15,15))),(0,0),5);hd=(np.clip(d1,-.3,.3)*.22+np.clip(d2,-.35,.35)*.30*(1-.6*(np.arange(h)[:,None]<560)))*bm*(1-.8*sob)*cv2.GaussianBlur(ok.astype('f'),(0,0),3)
    hmm=am(hd.astype('f'))*wf*ss(N[...,2],.3,.7)+poro*(.05+.16*pouco)
    lc=np.log(np.maximum(C@np.array([.07,.72,.21],'f'),2e-3)).astype('f');hmm=hmm*(1-ca)+ca*np.clip(lc-cv2.GaussianBlur(lc,(0,0),9*k_),-.9,.9)*.20+ca*Hc*.05
    hmm=hmm*m
    return dict(Cm=Cm,idx=idx,B=B,P=P,N=N,cls=cls,C=C,h=hmm,ca=ca,dc=dc,wf=wf,m=m,sob=am(sob),lab=am(cv2.GaussianBlur(lab.astype('f'),(0,0),3))*(cls==0)*(wf>.2))
def sangra(I,m,n=16):
    O=I.astype('f').copy();k=m.copy()
    for _ in range(n):
        a=cv2.blur(O*k[...,None].astype('f'),(3,3));b=cv2.blur(k.astype('f'),(3,3));q=~k&(b>1e-4);O[q]=a[q]/b[q][:,None];k|=q
    return O
def normal(R,T,forca=1.0):
    """mapa de normal (tangente, OpenGL) a partir da altura em mm"""
    h=R['h']/1000*forca;P=R['P'];m=R['m'];gx=lambda A:np.gradient(A,axis=1);gy=lambda A:np.gradient(A,axis=0)
    mi=cv2.erode(m.astype('u1'),np.ones((3,3)))>0;Pu=gx(P);Pv=gy(P);lu=np.linalg.norm(Pu,axis=2);lv=np.linalg.norm(Pv,axis=2);mu=np.median(lu[mi])
    hu=gx(h)/np.clip(lu,mu*.25,None);hv=gy(h)/np.clip(lv,mu*.25,None);hu[~mi]=0;hv[~mi]=0;cl=1.2
    hu=np.clip(hu,-cl,cl);hv=np.clip(hv,-cl,cl);n=np.stack([-hu,-hv,np.ones_like(hu)],-1);return n/np.linalg.norm(n,axis=2,keepdims=True)
if __name__=='__main__':
    t0=time.time();R=assa(T);print('assado',time.time()-t0)
    C=R['C'];m=R['m'];SR=lambda X:np.clip(X,0,1)**(1/2.2)*255
    kf=(R['wf']>.8)&(R['cls']==0)&(R['P'][...,1]>.07)&(R['ca']<.05);md=np.median((C@np.array([.07,.72,.21]))[kf]);print('albedo mediano',md);hm=R['Cm'];g_=(.33/md);C=C*(1-R['ca'][...,None])*g_+C*R['ca'][...,None];hm=hm*(1-R['ca'][...,None])*g_+hm*R['ca'][...,None]
    G=(C@np.array([.07,.72,.21]))[...,None];ca=R['ca'][...,None]
    seco=np.clip(G+(C-G)*.97,0,1)*1.20;seco=seco*(1-ca)+C*ca;C0=C;C=hm;G=(C@np.array([.07,.72,.21]))[...,None];molh=np.clip(G+(C-G)*1.04,0,1)*1.06;molh=molh*(1-ca)+C*ca
    sv=lambda n,I,q=92:cv2.imwrite(S+'w/'+n,sangra(I,m)[::-1].clip(0,255).astype('u1'),[1,q])
    sv('victor_rosto_cor_seco.jpg',SR(seco));sv('victor_rosto_cor_molhado.jpg',SR(molh))
    n=normal(R,T);sv('victor_rosto_normal.jpg',(n[...,::-1]*.5+.5)*255)
    rng=np.random.RandomState(1);ru=sum(gaussian_filter(rng.randn(T,T),s_)*s_ for s_ in(2,9,40));ru/=ru.std()
    nx=ss(R['N'][...,2],.5,.95);rs=.60+.035*ru-.06*nx-R['lab']*.16;rs=rs*(1-R['ca'])+.66*R['ca'];rm=.53+.05*ru+.05*gaussian_filter(rng.randn(T,T),1.2)*4-.05*nx-R['lab']*.08;rm=rm*(1-R['ca'])+.60*R['ca'];rs[R['cls']==1]=.3;rm[R['cls']==1]=.2;rs[R['cls']==2]=.5;rm[R['cls']==2]=.45
    sv('victor_rosto_rug_seco.jpg',np.repeat((rs*255)[...,None],3,2));sv('victor_rosto_rug_molhado.jpg',np.repeat((rm*255)[...,None],3,2))
    print(time.time()-t0)
