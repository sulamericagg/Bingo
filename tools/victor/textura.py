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
LINHA=[(372,840),(373,760),(376,650),(378,560),(378,470),(382,400),(400,330),(430,285),(470,262),(510,240),(555,225),(600,238),(650,268),(690,295),(720,302),(735,318),(750,300),(790,285),(840,262),(880,235),(920,222),(960,245),(1000,285),(1030,340),(1055,420),(1066,520),(1066,640),(1068,740),(1070,830)]
PELE=LINHA+[(1050,1000),(1040,1130),(1012,1270),(982,1300),(982,1480),(980,1600),(925,1735),(840,1850),(785,1930),(765,2020),(750,2020),(705,1930),(600,1840),(505,1720),(445,1600),(430,1480),(428,1290),(418,1265),(395,1150),(380,1000)]
TIRAS=[([(612,440),(630,520),(645,600),(655,660)],16),([(812,430),(806,540),(803,640),(815,720)],14),([(470,400),(440,480),(430,560),(440,640),(420,720),(405,820),(400,900)],22),([(425,350),(412,430),(415,520)],18),([(965,340),(1000,420),(1000,540),(1010,640),(1035,740),(1050,850)],20),([(1015,350),(1020,450),(1015,540)],12),([(395,850),(410,960),(435,1060)],20),([(490,1060),(480,1150),(500,1260),(520,1350),(560,1410)],14),([(1035,880),(1020,1000),(1005,1080)],16),([(935,1050),(945,1200),(955,1300),(900,1400),(850,1450)],16),([(385,880),(400,1040),(410,1180),(440,1290)],20),([(1052,870),(1035,1040),(1025,1200),(985,1300)],16)]
def prepara():
    f=cv2.imread(S+'ref/02-cabeca-frente-ampliada.jpg').astype('f');h,w=f.shape[:2]
    m=poligono(PELE,(h,w))
    for s in(-1,1):
        o=np.array(ORELHA[s],float);c=o.mean(0);m|=poligono(c+(o-c)*.97,(h,w))
    # cabelo sobre a orelha, costeleta
    m&=1-poligono([(300,600),(300,760),(318,830),(340,900),(372,1080),(384,1080),(376,850),(378,600)],(h,w));m&=1-poligono([(1062,600),(1066,850),(1052,1060),(1064,1060),(1095,900),(1118,830),(1140,740),(1160,715),(1160,600)],(h,w));m&=1-poligono([(225,690),(262,728),(318,800),(325,690)],(h,w))
    me=cv2.erode(m,np.ones((23,23)));m[1290:]=me[1290:];m[:,:]=np.where(np.arange(h)[:,None]<1290,cv2.erode(m,np.ones((5,5))),m)
    olho=np.zeros((h,w),'u1')
    for s in OLHO: cv2.fillPoly(olho,[np.int32(OLHO[s]['sup']+OLHO[s]['inf'][::-1])],1)
    olho=cv2.dilate(olho,np.ones((5,5)));boc=poligono(BOCA['in_s']+BOCA['in_i'][::-1],(h,w));boc=cv2.dilate(boc,np.ones((5,5)))
    Y=f.max(2);g=cv2.medianBlur(Y.astype('u1'),45).astype('f');hi=(Y-g>15)
    sat=(f.max(2)-f.min(2))/np.maximum(f.max(2),1);gs=cv2.medianBlur((sat*255).astype('u1'),45)/255.;hi&=(sat<gs-.03)|(Y-g>32)
    lab=poligono(BOCA['ex_s']+BOCA['ex_i'][::-1],(h,w));hi=cv2.dilate(hi.astype('u1'),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))
    for P_,L_ in TIRAS: cv2.polylines(hi,[np.int32(P_)],False,1,L_)
    bom=(m>0)&(olho==0)&(boc==0);ok=bom&(hi==0)
    o=f*ok[...,None];out=f.copy();fal=~ok
    wn=ok.astype('f');feito=ok.copy()
    for s in(5,10,20,40): # de perto para longe
        a=cv2.GaussianBlur(o,(0,0),s);b=cv2.GaussianBlur(wn,(0,0),s);k=fal&~feito&(b>.12 if s<40 else b>.01);out[k]=a[k]/b[k][:,None];feito|=k
    bl=cv2.GaussianBlur((fal&bom).astype('f'),(0,0),2.0)[...,None];su=cv2.GaussianBlur(out,(0,0),2);out=np.where(fal[...,None],su,out*(1-bl*.0))
    return f,out,bom.astype('f'),ok.astype('f'),lab
CAB_P=[(1356,-60),(1352,-4),(1336,-2),(1322,-3),(1318,4),(1317,12),(1323,22),(1328,34),(1322,46),(1321,58),(1318,65),(1309,65),(1302,57),(1298,50),(1289,45),(1279,49),(1273,60),(1274,75),(1279,90),(1279,104),(1272,110),(1263,118),(1250,114),(1236,90),(1220,60),(1220,-60)]
def sdf(P,esc,x0,y0,w,h):
    m=poligono((np.array(P,float)-[x0,y0])*esc,(h,w));return (cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(1-m,cv2.DIST_L2,5))/esc
SF=sdf(LINHA+[(1150,830),(1150,2400),(300,2400),(300,840)],1,0,0,1560,2400)        # px da 02; >0 pele
SP=sdf(CAB_P,8,1210,-70,1300,1700)                                           # px da 03; >0 cabelo
def cabeludo(P,N):
    """distancia (mm) para dentro do cabelo; >0 e couro cabeludo"""
    a=foto(P);b=perf(P);da=-map_coordinates(SF,[a[...,1],a[...,0]],order=1,mode='nearest')*ESC*1000
    db=map_coordinates(SP,[(b[...,1]+70)*8,(b[...,0]-1210)*8],order=1,mode='nearest')*PE*1000
    k=ss(P[...,2],.030,.058);k=np.maximum(k,ss(N[...,2],.45,.7)*(P[...,2]>.03));m=ss(abs(P[...,0]),.018,.034);return (da*(1-m)+np.minimum(da,db)*m)*k+db*(1-k)
def altcab(P,dc):
    """volume do cabelo sobre o couro, em metros"""
    x,y,z=P[...,0],P[...,1],P[...,2];H=.0075+.0035*ss(abs(x),.035,.065)*ss(y,.16,.20)+.0015*ss(y,.262,.285)-.003*ss(-y,-.17,-.12)
    H=H*(1-.75*ss(z,.020,.040)*ss(-y,-.215,-.195));return H*ss(dc,2.5,22.)
CABF=[(345,840),(325,800),(300,752),(230,705),(178,688),(165,655),(205,600),(200,500),(222,400),(258,295),(325,208),(412,128),(500,68),(600,36),(690,28),(780,50),(855,78),(900,118),(980,152),(1072,216),(1132,305),(1178,420),(1198,540),(1208,610),(1240,660),(1225,690),(1160,712),(1118,800),(1085,820)]+LINHA[::-1]
CABC=[(222,492),(210,430),(198,380),(166,300),(162,220),(186,155),(243,106),(330,79),(417,100),(474,155),(503,220),(494,300),(464,380),(444,465),(425,490),(340,492)]
CAB5=[(508,140),(480,105),(430,84),(380,74),(320,80),(270,100),(222,135),(190,185),(174,240),(170,290),(168,320),(183,370),(212,420),(233,480),(250,492),(292,455),(302,400),(296,350),(284,320),(294,288),(320,273),(352,274),(388,302),(425,325),(442,310),(447,270),(457,240),(442,200),(432,160),(427,130),(452,117),(492,126)]
def raios():
    """quanto o volume do cabelo precisa crescer, por angulo, para a silhueta bater com a frente e com o perfil"""
    N_=normais(P1,F1q);N_/=np.maximum(np.linalg.norm(N_,axis=1)[:,None],1e-9);d_=cabeludo(P1,N_);o_=(M1@orv.astype(float))<.01;Q=(P1+N_*altcab(P1,d_)[:,None])[(d_>1)&o_];th=np.linspace(-1.75,1.75,71)
    def perfil_r(a,b,cont,ca_,cb_):
        t=np.arctan2(a-ca_,b-cb_);r=np.hypot(a-ca_,b-cb_);rs=np.array([max(r[abs(t-q)<.09].max() if (abs(t-q)<.09).any() else .02,.02) for q in th])
        m=np.zeros((1400,1400),'u1');cv2.fillPoly(m,[np.int32((cont-[ca_,cb_])*4000+700)],1);rt=[]
        for q in th: l=np.arange(0,690);v=m[(700+np.cos(q)*l).astype(int),(700+np.sin(q)*l).astype(int)];k=np.nonzero(v)[0];rt.append(k.max()/4000 if len(k) else 0)
        rt=np.array(rt);d=np.where(rt>.03,np.clip(rt-rs,-.003,.016),0);return gaussian_filter(rs,1.2),gaussian_filter(d,2.)
    f=np.array(CABF[:-len(LINHA)],float);cf=np.stack([fx(f[:,0],0),fy(f[:,1])],1);c5=np.array(CAB5,float);c5=np.stack([.133-(612-c5[:,0])*.000506,fy(791+(c5[:,1]-322)*2.90)],1)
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
def corcabelo(P,N,dc,T):
    Ph=P+N*altcab(P,dc)[...,None];Ph=np.where((dc>0)[...,None],cresce(Ph)*ss(dc,2.5,22)[...,None]+Ph*(1-ss(dc,2.5,22)[...,None]),Ph);L=lambda I:np.clip(I/255.,0,1)**2.2;Wt=np.zeros(P.shape[:2],'f');C=np.zeros(P.shape,'f')
    f=cv2.imread(S+'ref/02-cabeca-frente-ampliada.jpg').astype('f');m=cv2.GaussianBlur(cv2.erode(poligono(CABF,f.shape[:2]),np.ones((27,27))).astype('f'),(0,0),6);q=foto(Ph).astype('f')
    a=cv2.remap(m,q[...,0],q[...,1],cv2.INTER_LINEAR)*ss(N[...,2],.13,.36);C+=L(cv2.remap(f,q[...,0],q[...,1],cv2.INTER_CUBIC))*a[...,None];Wt+=a;nit=a.copy()
    g=cv2.imread(S+'ref/03-corpo-tres-vistas.jpg').astype('f')[0:200,1200:1420];g=cv2.resize(g,None,fx=6,fy=6,interpolation=cv2.INTER_CUBIC).clip(0,255);m=cv2.GaussianBlur(cv2.erode(poligono((np.array(CAB_P,float)-[1200,0])*6,g.shape[:2]),np.ones((15,15)),borderValue=0).astype('f'),(0,0),4);m[:14]=0;q=perf(Ph).astype('f')
    u,v=(q[...,0]-1200)*6,q[...,1]*6;a=cv2.remap(m,u,v,cv2.INTER_LINEAR)*ss(abs(N[...,0]),.25,.6)*(1-Wt)*(v>14);C+=L(cv2.remap(g,u,v,cv2.INTER_LINEAR))*a[...,None]*.85;Wt+=a
    g=cv2.imread(S+'ref/05-perfil-cabeca.jpg').astype('f');m=cv2.GaussianBlur(cv2.erode(poligono(CAB5,g.shape[:2]),np.ones((15,15))).astype('f'),(0,0),4);u=(612-(.133-Ph[...,2])/.000506).astype('f');v=(322+((CY-Ph[...,1]/ESC)-791)/2.90).astype('f')
    a=cv2.remap(m,u,v,cv2.INTER_LINEAR)*ss(abs(N[...,0]),.18,.5)*(1-Wt);C+=L(cv2.remap(g,u,v,cv2.INTER_LINEAR))*a[...,None]*.85;Wt+=a
    g=cv2.imread(S+'ref/06-costas-cabeca.jpg').astype('f');m=cv2.GaussianBlur(cv2.erode(poligono(CABC,g.shape[:2]),np.ones((13,13))).astype('f'),(0,0),4);u=(336-Ph[...,0]/.000505).astype('f');v=(72+(.309-Ph[...,1])/.000505).astype('f')
    a=cv2.remap(m,u,v,cv2.INTER_LINEAR)*ss(-N[...,2],.1,.5)*(1-Wt);C+=L(cv2.remap(g,u,v,cv2.INTER_LINEAR))*a[...,None]*.8;Wt+=a
    return C,Wt,nit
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
    cr=Cf/np.maximum(Cf@np.array([.07,.72,.21],'f'),1e-4)[...,None];kf=(wf>.8)&(cls==0)&(P[...,1]>.12);mc=np.median(cr[kf],0);qx=p[...,0];qy=p[...,1];viv=np.exp(-((qx-738)/150)**2-((qy-1000)/110)**2)+np.exp(-((qx-738)/170)**2-((qy-1228)/60)**2)+np.exp(-((qx-553)/110)**2-((qy-820)/75)**2)+np.exp(-((qx-899)/110)**2-((qy-815)/75)**2);tp=np.maximum(.65*pesc,.5*(1-np.clip(viv,0,1))*(cls==0))[...,None];Cf=Cf*((1-tp)+tp*mc/np.maximum(cr,.05))
    ko=(wf>.8)&(cls==3);mo=np.median(cr[ko],0);q3=cls==3;Cf[q3]=Cf[q3]*np.array([1.16,1.02,1.0],'f')*(.45+.55*mo/np.maximum(cr[q3],.05))
    # --- lateral pelo perfil (so cor larga, sem brilho) ---
    pr=cv2.imread(S+'ref/03-corpo-tres-vistas.jpg').astype('f');pr=cv2.resize(pr[0:200,1220:1400],None,fx=6,fy=6,interpolation=cv2.INTER_CUBIC).clip(0,255);g=cv2.medianBlur(pr.astype('u1'),61).astype('f');pr=cv2.GaussianBlur(np.where((pr.max(2)-g.max(2)>6)[...,None],g,pr),(0,0),11)
    pp=perf(P);u=(pp[...,0]-1220)*6;v=pp[...,1]*6;Cp=LIN(cv2.remap(pr,u.astype('f'),v.astype('f'),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE))
    face=poligono((np.array([(1331,40),(1342,60),(1338,80),(1345,100),(1338,126),(1318,126),(1322,150),(1316,158),(1300,146),(1284,134),(1268,128),(1268,116),(1282,108),(1284,92),(1300,96),(1305,88),(1304,70),(1322,70)],float)-[1220,0])*6,pr.shape[:2]).astype('f');face=cv2.GaussianBlur(face,(0,0),9)
    wp=cv2.remap(face,u.astype('f'),v.astype('f'),cv2.INTER_LINEAR)*ss(abs(N[...,0]),.35,.8)*(cls==0);k=(wf>.5)&(wp>.5)
    ga=np.median(Cf[k],0)/np.median(Cp[k],0) if k.sum()>200 else np.ones(3);print('ganho perfil',ga,k.sum());Cp=Cp*ga
    Cpl=np.exp(-np.clip(np.log(np.maximum(Cp@np.array([.07,.72,.21],'f'),1e-3))-md,-.9,.5)*.45)[...,None]*Cp
    wp=wp*.75;W=wf+wp*(1-wf);C=(Cf*wf[...,None]+Cpl*(wp*(1-wf))[...,None])/np.maximum(W,1e-4)[...,None]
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
    pouco=1-cv2.GaussianBlur(am(ok.astype('f')*bom)*wf,(0,0),2);pouco=np.clip(pouco,0,1);poro[(cls==1)|(cls==2)]=0
    # couro cabeludo
    dc=cabeludo(P,N);dc[(cls!=0)]=-9
    rng=np.random.RandomState(7);ru=gaussian_filter(rng.randn(T,T),2.2);ru/=ru.std();ca=ss(dc+ru*.5,-1.5,5.)*(.92)
    poro=poro*(1-ca)
    C=C*np.exp(poro*(.30+.55*pouco))[...,None]
    k_=T/2048;fio=gaussian_filter(rng.randn(T,T),(26*k_,1.3*k_))[...,None];fio/=fio.std();Ch,Wh,nit=corcabelo(P,N,dc,T);zo=(dc>1.5)&(cls==0)
    Ch=Ch/np.maximum(Wh,1e-3)[...,None];fu=puxa(Ch*zo[...,None],Wh*zo,None);fu=cv2.GaussianBlur(fu,(0,0),14*k_);L1,L2,L3=penteia(P,N,(dc>-3)&(cls==0),T);fb=cv2.GaussianBlur((Ch*ss(Wh,.05,.8)[...,None]+fu*(1-ss(Wh,.05,.8)[...,None])).astype('f'),(0,0),9*k_);fb=np.minimum(fb,.05)+.008;me_=np.clip(.62+.42*L1+.36*L2+.34*L3,.06,2.6)[...,None];gl=(np.clip(L1*.6+L2*.8-1.25,0,1.6)**1.25*ss(L3,-.3,1.2))[...,None]
    sint=fb*me_+np.array([.30,.27,.255])*gl*.55;a_=(nit*ss(Wh,.05,.8))[...,None]*.92;cab=Ch*a_+sint*(1-a_)*1.9;lu_=(cab@np.array([.07,.72,.21],'f'))[...,None];lu_=(cab@np.array([.07,.72,.21],'f'))[...,None];cab=np.maximum((lu_+(cab-lu_)*.55)*(.40+.55*ss(lu_,.05,.3)),.0012);Hc=L1*.30+L2*.5+L3*.8
    C=C*(1-ca[...,None])+cab*ca[...,None]
    cil=np.zeros((h,w),'f')
    for s_ in OLHO: cv2.polylines(cil,[np.int32(np.array(OLHO[s_]['sup'])*16)],False,.8,5,cv2.LINE_AA,4);cv2.polylines(cil,[np.int32((np.array(OLHO[s_]['inf'])[1:-1]+[0,3])*16)],False,.35,4,cv2.LINE_AA,4)
    cil=am(cv2.GaussianBlur(cil,(0,0),1.6))*(P[...,2]>.05)*(cls!=1);C=C*(1-cil[...,None])+np.array([.008,.009,.016])*cil[...,None]
    # --- relevo ---
    Lh=cv2.GaussianBlur(np.log(np.maximum((lim/255.)**2.2@np.array([.07,.72,.21]),2e-3)).astype('f'),(0,0),1.0)
    d1=Lh-cv2.GaussianBlur(Lh,(0,0),5);d2=cv2.GaussianBlur(Lh,(0,0),3)-cv2.GaussianBlur(Lh,(0,0),14);bm=cv2.erode(bom,np.ones((9,9)));sob=np.zeros((h,w),'f')
    for q in([(430,750),(480,705),(560,712),(640,730),(690,752),(680,775),(600,755),(500,748)],[(1035,742),(985,700),(900,712),(830,730),(780,755),(790,775),(870,755),(960,745)]): cv2.fillPoly(sob,[np.int32(q)],1)
    sob=cv2.GaussianBlur(cv2.dilate(sob,np.ones((15,15))),(0,0),5);hd=(np.clip(d1,-.3,.3)*.22+np.clip(d2,-.35,.35)*.30*(1-.6*(np.arange(h)[:,None]<690)))*bm*(1-.8*sob)*cv2.GaussianBlur(ok.astype('f'),(0,0),3)
    hmm=am(hd.astype('f'))*wf*ss(N[...,2],.3,.7)+poro*(.05+.16*pouco)
    lc=np.log(np.maximum(C@np.array([.07,.72,.21],'f'),2e-3)).astype('f');hmm=hmm*(1-ca)+ca*np.clip(lc-cv2.GaussianBlur(lc,(0,0),7*k_),-.8,.8)*.10+ca*Hc*.13*(1-nit*.6)
    hmm=hmm*m
    return dict(idx=idx,B=B,P=P,N=N,cls=cls,C=C,h=hmm,ca=ca,dc=dc,wf=wf,m=m,sob=am(sob),lab=am(cv2.GaussianBlur(lab.astype('f'),(0,0),3))*(cls==0)*(wf>.2))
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
    kf=(R['wf']>.8)&(R['cls']==0)&(R['P'][...,1]>.07)&(R['ca']<.05);md=np.median((C@np.array([.07,.72,.21]))[kf]);print('albedo mediano',md);C=C*(1-R['ca'][...,None])*(.255/md)+C*R['ca'][...,None]
    G=(C@np.array([.07,.72,.21]))[...,None];ca=R['ca'][...,None]
    seco=np.clip(G+(C-G)*.86,0,1)*1.20;seco=seco*(1-ca)+C*ca;molh=np.clip(G+(C-G)*.95,0,1)*1.06;molh=molh*(1-ca)+C*ca
    sv=lambda n,I,q=92:cv2.imwrite(S+'w/'+n,sangra(I,m)[::-1].clip(0,255).astype('u1'),[1,q])
    sv('victor_rosto_cor_seco.jpg',SR(seco));sv('victor_rosto_cor_molhado.jpg',SR(molh))
    n=normal(R,T);sv('victor_rosto_normal.jpg',(n[...,::-1]*.5+.5)*255)
    rng=np.random.RandomState(1);ru=sum(gaussian_filter(rng.randn(T,T),s_)*s_ for s_ in(2,9,40));ru/=ru.std()
    nx=ss(R['N'][...,2],.5,.95);rs=.60+.035*ru-.06*nx-R['lab']*.16;rs=rs*(1-R['ca'])+.5*R['ca'];rm=.41+.055*ru+.05*gaussian_filter(rng.randn(T,T),1.2)*4-.05*nx-R['lab']*.08;rm=rm*(1-R['ca'])+.34*R['ca'];rs[R['cls']==1]=.3;rm[R['cls']==1]=.2;rs[R['cls']==2]=.5;rm[R['cls']==2]=.45
    sv('victor_rosto_rug_seco.jpg',np.repeat((rs*255)[...,None],3,2));sv('victor_rosto_rug_molhado.jpg',np.repeat((rm*255)[...,None],3,2))
    print(time.time()-t0)
