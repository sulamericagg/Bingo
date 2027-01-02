import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from textura import *
T_=1024
def fios(w,h,n,rng,esp=(1.0,2.2),ponta=.45,reto=.06,raiz=.02):
    """mecha molhada: fios juntos que se fecham numa ponta; devolve alfa, altura e tom"""
    k=4;al=np.zeros((h*1,w*k),'f');ht=np.zeros_like(al);tom=np.zeros_like(al);t=np.linspace(0,1,64)
    for i in np.argsort(rng.rand(n)):
        x0=rng.uniform(.10,.90);x1=.5+(x0-.5)*rng.uniform(.10,.5);ph=rng.rand()*6.28;L=rng.uniform(1-ponta,1.0);r0=rng.uniform(0,raiz)
        x=x0+(x1-x0)*t**1.3+reto*np.sin(t*rng.uniform(3,9)+ph)*(.25+t);y=(r0+t*(L-r0))*h;e=rng.uniform(*esp);z=.35+.65*rng.rand();c=.55+.9*rng.rand()
        for a in range(63):
            g=e*k*(1-.75*t[a]**2.5)*min(1,.30+t[a]*9);p=(int(x[a]*w*k*16),int(y[a]*16));q=(int(x[a+1]*w*k*16),int(y[a+1]*16))
            cv2.line(al,p,q,1.,max(1,int(g)),cv2.LINE_AA,4);cv2.line(tom,p,q,float(c),max(1,int(g)),cv2.LINE_AA,4);cv2.line(ht,p,q,float(z),max(1,int(g)),cv2.LINE_AA,4)
            if g>3: cv2.line(ht,p,q,float(z+.35),max(1,int(g*.45)),cv2.LINE_AA,4)
    r=lambda a:cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA);return r(al),r(ht),r(tom)
def atlas():
    rng=np.random.RandomState(4);A_=np.zeros((T_,T_),'f');H=np.zeros((T_,T_),'f');K=np.zeros((T_,T_),'f')
    def p(x,y,w,h,r): A_[y:y+h,x:x+w],H[y:y+h,x:x+w],K[y:y+h,x:x+w]=r
    for i in range(6): p(i*128+3,2,122,1020,fios(122,1020,[120,92,110,70,26,12][i],rng,esp=[(1.2,2.8),(1.2,2.6),(1.1,2.3),(1.2,2.6),(1.5,3.2),(1.5,3.0)][i],ponta=.42,raiz=[.05,.07,.24,.26,.1,.1][i],reto=.05))
    for i in range(4): p(768+3,i*256+2,122,252,fios(122,252,[17,13,10,7][i],rng,esp=(1.0,1.9),ponta=.5,reto=.05,raiz=.3))
    # cilios: coluna 896..1023; u = comprimento (raiz em 896), v = ao longo da palpebra. cima 0..639 longos, baixo 640..1023 curtos
    al=np.zeros((T_*4,128*4),'f')
    for (y0,y1,n,L) in((6,634,120,112),(646,1018,40,92)):
        for i in range(n):
            y=rng.uniform(y0+8,y1-8);f=(y-y0)/(y1-y0);l=L*rng.uniform(.6,1)*(.55+.45*np.sin(np.pi*f));dy=rng.uniform(-9,9)+(f-.5)*-26;t=np.linspace(0,1,14)
            for a in range(13):
                X=lambda t:(l*t*4*16,(y+dy*t**2)*4*16);cv2.line(al,tuple(np.int32(X(t[a]))),tuple(np.int32(X(t[a+1]))),1.,max(1,int(9*(1-t[a])**.8+1)),cv2.LINE_AA,4)
    al=cv2.resize(al,(128,T_),interpolation=cv2.INTER_AREA);A_[:,896:]=al;K[:,896:]=.5;H[:,896:]=al
    base=np.array([.0100,.0105,.0130]);g=np.array([.060,.056,.056]);k=np.clip(K,0,1.6)[...,None];bri=gaussian_filter(np.random.RandomState(6).randn(T_,T_),(16,1.1));bri/=bri.std();zo=np.arange(T_)[None,:]<768;C=base*(.55+.9*k)+(g*np.clip(k-1.05,0,1)*.9+np.array([.50,.47,.45])*np.clip(bri-1.45,0,1.6)[...,None]**1.3*.55)*zo[...,None]
    m=A_>.15;C=sangra(C,m,24);C[:]=np.where(C.sum(2,keepdims=True)<1e-5,base,C)
    rgb=np.clip(C,0,1)**(1/2.2)*255;a=np.clip(A_*1.6,0,1)*255
    cv2.imwrite(S+'w/victor_cabelo_cor.png',np.dstack([rgb,a]).astype('u1'))
    h=cv2.GaussianBlur(H,(0,0),.8);gx=np.gradient(h,axis=1)*3.2;gy=np.gradient(h,axis=0)*.5;n=np.stack([-gx,gy,np.ones_like(gx)],-1);n/=np.linalg.norm(n,axis=2,keepdims=True);cv2.imwrite(S+'w/victor_cabelo_normal.jpg',((n[...,::-1]*.5+.5)*255).astype('u1'),[1,92])
# --- superficie ---
Nv=normais(P1,F1q);ore1=(M1@orv.astype(float))>.5;fo=[f for f in F1q if not ore1[f].all() and not (M1@inte.astype(float))[f].any()]
bv=BVHTree.FromPolygons([Vector(p) for p in P1],[tuple(int(i) for i in f) for f in fo]);fo=np.array(fo)
def perto(p):
    c,n,i,d=bv.find_nearest(Vector(p));f=fo[i];w=1/(np.linalg.norm(P1[f]-np.array(c),axis=1)+1e-4);n=(Nv[f]*w[:,None]).sum(0);return np.array(c),n/np.linalg.norm(n)
campo=lambda p:campoV(np.asarray(p)[None])[0]
def traca(r,L,n,h0,h1,rng,cor=.0,onda=.0,cola=0):
    """segue o crescimento na pele; h0..h1 altura sobre o couro"""
    p,nn=perto(r);P_=[];N_=[];D_=[];st=L/n;ph=rng.rand()*6.28;dv=rng.normal(0,cor);dd=None
    yf=.097+rng.uniform(-.012,.008);yf=yf if p[2]<.028 else .158+rng.uniform(-.004,.008)
    for i in range(n+1):
        if i>2 and p[1]<yf: break
        t=i/n;d=campo(p);c_=np.cross(nn,d);d=d+c_*(dv+onda*np.sin(t*7+ph));d=d-nn*(d@nn);d/=np.linalg.norm(d)+1e-9;d=d if dd is None else d*.55+dd*.45;d/=np.linalg.norm(d)
        h=.0006+(h0-.0006)*ss(t,0,.28)+(h1-h0)*ss(t,.45,1)
        P_.append(p+nn*h);N_.append(nn);D_.append(d);dd=d;p,nn=perto(p+d*st)
    return np.array(P_),np.array(N_),np.array(D_)
Vc=[];Fc=[];Uc=[];Nc=[]
def tira(P_,N_,D_,w,col,rng,tor=0.,larg=None,v0=0.,v1=1.,sub=None,lst=None):
    V_,F_,U_,Q_=lst if lst else (Vc,Fc,Uc,Nc);n=len(P_);b=len(V_);u0,u1=col
    for i in range(n):
        t=i/(n-1);s=np.cross(D_[i],N_[i]);s/=np.linalg.norm(s);a=tor*(1 if np.isscalar(tor) else 1);s2=s*np.cos(a)+N_[i]*np.sin(a);ww=w*(.75+.25*np.sin(np.pi*min(t*1.4,1)))*(1-.45*t**2) if larg is None else w*larg[i]
        nr=np.cross(s2,D_[i]);nr*=np.sign(nr@N_[i]);nr=nr*.6+N_[i]*.4;nr/=np.linalg.norm(nr)
        for e in(-1,1): V_.append(P_[i]+s2*e*ww/2);Q_.append(nr+s2*e*.35);U_.append([u0 if e<0 else u1,1-(v0+(v1-v0)*t)])
    for i in range(n-1): a=b+2*i;F_.append([a,a+1,a+3]);F_.append([a,a+3,a+2])
def cartas():
    rng=np.random.RandomState(12);dc=cabeludo(P1,Nv);ore=ore1|((M1@inte.astype(float))>0)
    tr=TRI;a_=np.linalg.norm(np.cross(P1[tr[:,1]]-P1[tr[:,0]],P1[tr[:,2]]-P1[tr[:,0]]),axis=1)/2;dt=dc[tr].mean(1);ok=~ore[tr].any(1)
    def sorteia(n,pes,md=.0085):
        w=a_*pes*ok;k=rng.choice(len(tr),n*6,p=w/w.sum());u=rng.dirichlet([1,1,1],n*6);q=(P1[tr[k]]*u[...,None]).sum(1);R=[]
        for p in q:
            if all(np.linalg.norm(p-r)>md*rng.uniform(.45,1.1) for r in R): R.append(p)
            if len(R)>=n: break
        return R
    ct=P1[tr].mean(1);borda=sorteia(165,(dt>-1.2)*(dt<5)*(1-(ct[:,2]>.015)*(ct[:,1]<.216)*(abs(ct[:,0])>.045))*1.0,.0058);meio=sorteia(70,(dt>6)*1.0,.0090)
    lado=sorteia(50,(dt>1)*(abs(ct[:,0])>.040)*(ct[:,2]>-.022)*(ct[:,1]>.176)*(ct[:,1]<.275)*1.,.0065);cost_=sorteia(26,(dt>-.5)*(ct[:,2]>.018)*(ct[:,1]<.216)*(ct[:,1]>.172)*1.,.0028)
    def comp(p):
        x,y,z=p
        if z>.024 and y<.215 and abs(x)>.045: return max(.016,(y-.158))*rng.uniform(.85,1.1)       # costeleta
        L=.165 if y>.27 else .135 if y>.24 else .10
        fim=max(.0,(y-.092)) if z<-.03 else 9
        return max(.022,min(L,fim*1.12+.006))*rng.uniform(.85,1.1)
    bico=sorteia(34,(dt>-1.)*(dt<6)*(abs(ct[:,0])<.030)*(ct[:,2]>.06)*1.,.0030);lim=lambda p:float(altcab(p[None],np.array([30.]))[0])
    for R,h0,h1,cols,w in [(borda,1.0,1.10,(4,5,3),.0080),(bico,.9,1.05,(5,4,5),.0055),(meio,1.05,1.2,(3,4,4,1),.0100),(lado,1.05,1.25,(4,2,3,3),.0080),(cost_,.9,1.1,(2,3,4),.0060)]:
        for p in R:
            L=comp(p);n=max(3,int(L/.0165));c=rng.choice(cols);q=max(.25,min(1,L/.05));H_=lim(p)*q
            P_,N_,D_=traca(p,L,n,H_*h0*rng.uniform(.85,1.15),H_*h1*rng.uniform(.8,1.2),rng,.12,rng.uniform(.05,.25));tira(P_,N_,D_,w*rng.uniform(.7,1.2)*(q*.4+.6),(c*.125+.003,c*.125+.122),rng,rng.normal(0,.18))
    for p in sorteia(44,((dt>1)*(dt<45))*1.0,.005):   # mechas soltas
        L=comp(p)*1.05;n=max(4,int(L/.014));k=max(.25,min(1,L/.06))*lim(p)/.0078;P_,N_,D_=traca(p,L,n,.0092*k,rng.uniform(.0085,.0125)*k,rng,.30,.45);c=rng.choice([4,5,3,4]);tira(P_,N_,D_,rng.uniform(.005,.010),(c*.125+.003,c*.125+.122),rng,rng.normal(0,.6))
    global NCR;NCR=len(Vc)
    # pontas molhadas que enrolam para fora em cima das orelhas, como na prancha
    for s,G in((-1,[(330,300),(262,400),(222,500),(208,590),(176,632),(156,668),(170,700),(196,694)]),(1,[(1095,300),(1160,400),(1192,500),(1204,585),(1228,628),(1250,662),(1240,695),(1214,688)])):
        for i in range(8):
            z0=rng.uniform(-.012,.020);a=rng.randint(0,3);b=len(G)-rng.randint(0,4);g=np.array(G[a:b],float);g[:,0]+=s*rng.normal(-24,15);g[:,1]+=rng.normal(0,26);g=reamostra(g,10);g+=np.cumsum(rng.normal(0,2.2,(10,2)),0)
            for _ in range(2):
                pass
            Q_=np.stack([fx(g[:,0],z0),fy(g[:,1]),z0+.012-np.linspace(0,1,10)*rng.uniform(.020,.045)],1);N_=[]
            for j in range(10):
                c_,n_=perto(Q_[j]);N_.append(n_);dd=(Q_[j]-c_)@n_
                if dd<.0015*min(j,2): Q_[j]=c_+n_*.0015*min(j,2)
                if j==0: Q_[j]=c_+n_*.003
            D_=np.gradient(Q_,axis=0);D_/=np.linalg.norm(D_,axis=1)[:,None];N_=np.array(N_)*.6+np.array([0,0,.6]);N_=N_-D_*(N_*D_).sum(1)[:,None];N_/=np.linalg.norm(N_,axis=1)[:,None]
            c=rng.choice([1,3,4,4]);tira(Q_,N_,D_,rng.uniform(.005,.009),(c*.125+.003,c*.125+.122),rng,rng.normal(0,.4))
    return sorteia
CV_=[];CF_=[];CU_=[];CN_=[]
def base_cabelo():
    """volume do cabelo: nasce do zero na linha da testa; usa a uv e a textura do rosto, onde a cor vem das tres vistas"""
    dc=cabeludo(P1,Nv);rng=np.random.RandomState(3);h=altcab(P1,dc);P2=P1+Nv*h[:,None];k_=ss(dc,2.5,22)[:,None];P2=cresce(P2)*k_+P2*(1-k_);im=inte.astype(float);im=(M1@im)>0
    # gomos das mechas: ondula de leve no sentido de lado
    th=np.arctan2(P1[:,0],P1[:,1]-.16);P2=P2+Nv*(.0011*np.sin(th*19+P1[:,2]*55)*ss(dc,8,24)*ss(h,.003,.007))[:,None];N2=normais(P2,F1q);N2=N2/np.linalg.norm(N2,axis=1)[:,None]
    qn=ss(h,.0008,.0055)[:,None];N2=N2*qn+Nv*(1-qn);N2/=np.linalg.norm(N2,axis=1)[:,None]
    ks=[k for k,f in enumerate(F1q) if (dc[f]>1.2).any() and (dc[f]>-7).all() and not ore1[f].all() and not im[f].any()]
    from exporta import solda
    q=np.array(ks);fv=F1q[q];fu=U1[q];C_v=np.r_[fv[:,[0,1,2]],fv[:,[0,2,3]]];C_u=np.r_[fu[:,[0,1,2]],fu[:,[0,2,3]]];iv,uu,ff=solda(C_u,C_v)
    return P2[iv]+N2[iv]*(.0001+.0002*ss(dc[iv],2,6))[:,None],ff,uu,N2[iv]
PV=[];PF=[];PU=[];PN=[]
def pelos():
    """sobrancelhas e cilios: seguem as formas de expressao do rosto"""
    rng=np.random.RandomState(8);lst=(PV,PF,PU,PN);Zc=BVHTree.FromPolygons([Vector(p) for p in P1],[tuple(int(i) for i in f) for f in F1q])
    def sup(px,pyy):
        z=.11
        for _ in range(4):
            x,y=fx(px,z),fy(pyy);h=Zc.ray_cast(Vector((x,y,.2)),Vector((0,0,-1)));
            if h[0] is None: break
            z=h[0][2]
        return np.array([x,y,z]),(lambda f:Nv[F1q[f]].mean(0))(h[2])
    eixo={-1:[(692,762),(655,750),(600,742),(545,733),(490,724),(445,735),(425,752)],1:[(790,758),(825,748),(880,736),(935,724),(980,716),(1020,730),(1040,748)]}
    for s in ():   # sobrancelha: a textura da prancha ja tem os fios; tiras so sujavam
        E=reamostra(eixo[s],200)
        for i in range(13):
            t=(i+rng.uniform(.1,.9))/13;k=int(t*185);c=E[k];tg=E[min(k+8,199)]-E[k];tg/=np.linalg.norm(tg);nr=np.array([tg[1],-tg[0]]);nr*=-np.sign(nr[1]);fa=np.interp(t,[0,.25,.7,1],[15,19,17,6]);o=rng.uniform(-1,1)
            dr=tg*np.cos(.95-t*1.05)+nr*np.sin(.95-t*1.05)*np.sign(-o+.35);L=rng.uniform(42,66)*np.interp(t,[0,.5,1],[.85,1.1,.8]);r0=c+nr*o*fa-dr*L*.35;P_=[];N_=[]
            for j in range(3):
                q,n=sup(*(r0+dr*L*j/2));P_.append(q+n*[.0003,.0011,.0006][j]);N_.append(n)
            P_=np.array(P_);D_=np.gradient(P_,axis=0);D_/=np.linalg.norm(D_,axis=1)[:,None];v=rng.randint(4);N_=np.array(N_);N_=N_-D_*(N_*D_).sum(1)[:,None];N_/=np.linalg.norm(N_,axis=1)[:,None]
            tira(P_,N_,D_,rng.uniform(.0042,.0060),(.753,.872),rng,rng.normal(0,.15),larg=[1,1,.8],v0=v*.25+.004,v1=v*.25+.246,lst=lst)
    for s in J['OC']:
        c=np.array(J['OC'][s])
        for par,y0,y1,L,sb in(('sup',.006,.62,.0082,1),('inf',.632,.995,.0050,-1)):
            C=reamostra(OLHO[int(s)][par],11)[1:-1];b=len(PV)
            for i,(px,pyy) in enumerate(C):
                z=c[2]+RO_
                for _ in range(5): x=fx(px,z);y=fy(pyy);d=RO_**2-(x-c[0])**2-(y-c[1])**2;z=c[2]+np.sqrt(max(d,2e-5))
                r=np.array([x,y,z+.0008])+np.array([0,sb*.0002,0]);o=np.array([(x-c[0])*16,sb*.28 if sb>0 else -.55,1.]);o/=np.linalg.norm(o);v=1-(y0+(y1-y0)*i/(len(C)-1))
                f=np.sin(np.pi*(i+1.2)/(len(C)+1.4))*.35+.65
                m=r+o*L*f*.5+[0,-.0006*sb,0];e=r+o*L*f+[0,sb*.0016*f,0]
                for q,u in((r,.877),(m,.936),(e,.997)): PV.append(q);PU.append([u,v]);PN.append([0,sb*.3,1])
            for i in range(len(C)-1):
                for j in(0,1): a=b+3*i+j;PF.append([a,a+1,a+4]);PF.append([a,a+4,a+3])
RO_=J['RO']
if __name__=='__main__':
    t=time.time();atlas();BS=base_cabelo();nb=0;cartas();pelos();un=lambda N:np.array(N)/np.linalg.norm(N,axis=1)[:,None]
    # lado certo das faces
    def vira(V,F,N): V,F,N=map(np.array,(V,F,N));n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);k=(n*N[F].mean(1)).sum(1)<0;F[k]=F[k][:,[0,2,1]];return F
    rl=np.random.RandomState(2);ko=np.concatenate([np.full(6 if 0 else 1,0)]);FC=np.array(Fc);tz=[];
    # tira a que cada triangulo pertence: metade das tiras fica na versao leve
    Vc[:NCR]=list(cresce(np.array(Vc[:NCR])))
    b=nb;ld=np.ones(len(FC),bool)
    lig=np.r_[True,np.array([len(set(FC[i])&set(FC[i-1]))<1 for i in range(1,len(FC))])];tid=np.cumsum(lig);ld=(rl.rand(tid.max()+1)<.33)[tid]
    np.savez(S+'w/cabelo.npz',nbase=nb,lod=ld,base_V=BS[0],base_F=BS[1],base_U=BS[2],base_N=BS[3],cab_V=np.array(Vc),cab_F=vira(Vc,Fc,un(Nc)),cab_U=np.array(Uc),cab_N=un(Nc),pelo_V=np.array(PV),pelo_F=vira(PV,PF,un(PN)),pelo_U=np.array(PU),pelo_N=un(PN));print('tri base',len(BS[1]),'cabelo',len(Fc),'pelos',len(PF),time.time()-t)
