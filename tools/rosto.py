"""Semelhanca: puxa a malha ate os pontos medidos nas folhas do autor (frente e perfil), assa a cor da folha na pele e penteia fio a fio."""
import os,math,json,random,numpy as np,cv2
TR=os.environ.get('TRAB','.')+'/'
# pontos colhidos uma vez na malha do Oliver sem ajuste: x cm, y m, z cm (None = o mais a frente)
PEGA=dict(testa=(0,1.75,None),sob_i=(1.4,1.6925,None),sob_m=(3.75,1.6975,None),sob_o=(5.5,1.6925,None),olho_i=(1.75,1.680,None),olho_o=(4.85,1.684,None),pal_s=(3.1,1.688,None),pal_i=(3.1,1.677,None),nasio=(0,1.69,None),nariz=(0,1.6425,None),subn=(0,1.633,None),asa=(1.55,1.6385,None),boca=(2.35,1.611,None),lab_s=(0,1.6165,None),lab_i=(0,1.604,None),mento=(0,1.585,None),queixo=(0,1.5675,10.),garg=(0,1.556,5.5),jaw=(5.4,1.595,3.),maca=(6.3,1.66,7.),covinha=(4.3,1.63,9.),temp=(7.,1.73,6.),lado=(6.9,1.76,1.),topo=(0,1.7985,1.),tras=(0,1.73,-9.3),nuca=(0,1.63,-6.6),o_topo=(8.5,1.688,.5),o_fora=(9.2,1.675,-.3),o_lobo=(7.5,1.639,1.2),o_ps=(7.2,1.685,1.5),o_pi=(6.4,1.642,1.8))
# o mesmo ponto medido na folha (ja centrado); x cm, y m, z cm ou None
ALVO=dict(
victor=dict(testa=(0,1.87,11.),sob_i=(1.2,1.810,None),sob_m=(3.4,1.812,None),sob_o=(5.6,1.811,None),olho_i=(1.75,1.797,None),olho_o=(4.5,1.799,None),pal_s=(3.1,1.803,None),pal_i=(3.1,1.7925,None),nasio=(0,1.797,11.5),nariz=(0,1.760,13.4),subn=(0,1.7475,11.7),asa=(1.65,1.757,None),boca=(2.35,1.726,None),lab_s=(0,1.731,10.95),lab_i=(0,1.720,10.8),mento=(0,1.6975,10.4),queixo=(0,1.685,8.9),garg=(0,1.670,6.1),jaw=(4.8,1.706,2.6),maca=(5.7,1.775,7.0),covinha=(3.9,1.745,8.3),temp=(6.0,1.835,5.5),lado=(6.9,1.87,1.),topo=(0,1.912,1.5),tras=(0,1.83,-7.6),nuca=(0,1.74,-4.9),o_topo=(8.9,1.823,-.3),o_fora=(10.,1.805,-2.2),o_lobo=(6.7,1.7535,1.6),o_ps=(7.1,1.815,1.6),o_pi=(5.9,1.758,2.1)),
eleanor=dict(testa=(0,1.665,9.),sob_i=(1.45,1.6185,None),sob_m=(3.6,1.623,None),sob_o=(5.2,1.614,None),olho_i=(1.7,1.6015,None),olho_o=(4.6,1.6025,None),pal_s=(3.1,1.6095,None),pal_i=(3.1,1.596,None),nasio=(0,1.608,10.),nariz=(0,1.575,12.2),subn=(0,1.562,10.6),asa=(1.6,1.5665,None),boca=(2.6,1.535,None),lab_s=(0,1.542,10.7),lab_i=(0,1.530,10.6),mento=(0,1.509,10.2),queixo=(0,1.4965,9.2),garg=(0,1.496,5.2),jaw=(5.3,1.52,2.5),maca=(6.2,1.58,6.5),covinha=(4.6,1.55,8.6),temp=(6.5,1.63,5.5),lado=(7.,1.655,1.),topo=(0,1.69,1.),tras=(0,1.62,-8.2),nuca=(0,1.52,-5.3),o_topo=(7.3,1.594,-1.9),o_fora=(7.6,1.575,-2.4),o_lobo=(6.5,1.55,.0),o_ps=(6.7,1.59,.3),o_pi=(6.0,1.555,.8)),
oliver=dict(testa=(0,1.755,9.9),sob_i=(1.4,1.728,None),sob_m=(3.4,1.7315,None),sob_o=(5.8,1.724,None),olho_i=(1.75,1.710,None),olho_o=(4.35,1.709,None),pal_s=(3.05,1.718,None),pal_i=(3.05,1.705,None),nasio=(0,1.715,10.5),nariz=(0,1.684,12.9),subn=(0,1.672,11.2),asa=(1.7,1.676,None),boca=(2.45,1.6465,None),lab_s=(0,1.654,11.6),lab_i=(0,1.6425,11.2),mento=(0,1.622,10.9),queixo=(0,1.606,10.),garg=(0,1.602,6.4),jaw=(5.3,1.635,2.5),maca=(6.1,1.69,6.5),covinha=(4.5,1.665,8.8),temp=(6.4,1.745,5.5),lado=(7.,1.775,.8),topo=(0,1.808,.8),tras=(0,1.74,-8.6),nuca=(0,1.64,-5.6),o_topo=(8.75,1.715,-1.2),o_fora=(9.5,1.694,-2.2),o_lobo=(6.9,1.655,.7),o_ps=(7.,1.71,.5),o_pi=(6.2,1.665,1.3)))
FOLHA=dict(victor=(1.93,.4,2.2),eleanor=(1.74,.8,1.2),oliver=(1.83,.35,-.5)) # topo m, centro x cm, recuo z cm
HZ=[0.]  # z do osso da cabeca antes do ajuste: origem das medidas de perfil
ARQ=os.path.dirname(os.path.abspath(__file__))+'/rosto_pontos.json'
def colhe(V,hz):
    V=V-[0,0,hz];C=V[:13380];I={}
    for k,(x,y,z) in PEGA.items():
        for s in ((1,) if x==0 else (1,-1)):
            p=np.array([x*s/100,y])
            if z is None: d=np.hypot(C[:,0]-p[0],C[:,1]-p[1]);q=np.where(d<.006)[0];q=q if len(q) else [np.argmin(d)];i=max(q,key=lambda i:C[i,2]-3*d[i])
            else: i=np.argmin(np.linalg.norm(C-[p[0],p[1],z/100],axis=1))
            I[k+('' if x==0 else '_e' if s>0 else '_d')]=int(i)
    I['_orelha']=[int(i) for i in np.where((abs(C[:,0])>np.where(C[:,2]<-.008,.079,.0695))&(C[:,1]>1.632)&(C[:,1]<1.693)&(C[:,2]>-.03)&(C[:,2]<.03))[0]];json.dump(I,open(ARQ,'w'));return I
def puxa(V,q,hz):
    HZ[0]=hz;return puxa0(V-[0,0,hz],q)+[0,0,hz]
def puxa0(V,q):
    I=json.load(open(ARQ));A=ALVO[q];P=[];D=[];Zi=[]
    for k,i in I.items():
        if k[0]=='_': continue
        b=k[:-2] if k[-2:] in('_e','_d') else k;t=list(A[b]);t[1]+={'pal_s':-.0016,'pal_i':.0016}.get(b,0) if q!='victor' else 0;s=-1 if k.endswith('_d') else 1;p=V[i];P.append(p);D.append([t[0]*s/100-p[0],t[1]-p[1],0 if t[2] is None else t[2]/100-p[2]]);Zi.append(t[2] is not None)
    P,D,Zi=np.array(P),np.array(D),np.array(Zi);yq=V[I['queixo']][1];C=V[:13380]
    an=[]
    for dy,rr in ((-.10,.3),(-.16,.4),(-.3,.5)):
        ix=np.where(abs(C[:,1]-(yq+dy))<.012)[0]
        for a in np.linspace(0,2*math.pi,12,endpoint=False): an.append(C[max(ix,key=lambda i:C[i,0]*math.sin(a)+C[i,2]*math.cos(a))])
    an=np.array(an);P2=np.r_[P,an];out=V.copy();m=np.clip((V[:,1]-(yq-.16))/.06,0,1);m=(m*m*(3-2*m))[:,None]
    def rbf(X,Y):
        K=np.linalg.norm(X[:,None]-X[None],axis=2)+1e-4*np.eye(len(X));B=np.c_[X,np.ones(len(X))];M=np.block([[K,B],[B.T,np.zeros((4,4))]]);return np.linalg.lstsq(M,np.r_[Y,np.zeros((4,Y.shape[1]))],rcond=None)[0]
    def ap(w,X): r=np.zeros((len(V),w.shape[1]))
    def ev(w,X):
        r=[]
        for a in range(0,len(V),3000): Q=V[a:a+3000];r.append(np.c_[np.linalg.norm(Q[:,None]-X[None],axis=2),Q,np.ones(len(Q))]@w)
        return np.concatenate(r)
    z0=np.zeros((len(an),1));d=ev(rbf(P2,np.r_[D[:,:2],np.zeros((len(an),2))]),P2);Xz=np.r_[P[Zi],an];dz=ev(rbf(Xz,np.r_[D[Zi][:,2:],z0]),Xz)
    return out+np.c_[d,dz]*m
def careta(V,q,D):
    """exagera a expressao a partir do rosto pronto: D = quanto cada ponto anda (cm); o resto do rosto fica preso"""
    I=json.load(open(ARQ));P=[];Y=[]
    for k,i in I.items():
        if k[0]=='_': continue
        b=k[:-2] if k[-2:] in('_e','_d') else k;s=-1 if k.endswith('_d') else 1;d=D.get(b,(0,0,0));P.append(V[i]);Y.append([d[0]*s/100,d[1]/100,d[2]/100])
    P,Y=np.array(P),np.array(Y);K=np.linalg.norm(P[:,None]-P[None],axis=2);w=np.linalg.solve(K+1e-4*np.eye(len(P)),Y);y=V[I['queixo']][1];out=V.copy();ix=np.where(V[:,1]>y-.10)[0];m=np.clip((V[ix,1]-(y-.10))/.08,0,1)[:,None]
    for a in range(0,len(ix),3000): j=ix[a:a+3000];out[j]+=(np.linalg.norm(V[j][:,None]-P[None],axis=2)@w)*m[a:a+3000]
    return out
def limpa(q,nome):
    """so pele: fundo, cabelo, roupa e globo do olho sao preenchidos com a pele vizinha"""
    i=cv2.imread(f'{TR}v/r_{q}_{nome}.png');h=cv2.cvtColor(i,cv2.COLOR_BGR2HSV).astype(int);b,g,r=[i[...,k].astype(int) for k in range(3)]
    m=((h[...,1]>62)&(h[...,2]>(104 if q!='eleanor' else 118))&(r>g+12)).astype('uint8');top,cx,dz=FOLHA[q];py=lambda y:int((top-y)*2000)
    A=ALVO[q];yq=A['queixo'][1];m[py(yq-.035):]=0
    if nome=='frente':
        X=lambda x:int((x+cx+14)*20);ro=np.zeros(m.shape,'uint8');tx=A['testa'];cv2.fillPoly(ro,[np.array([(X(s*a),py(y)) for s,a,y in [(-1,5.2,tx[1]-.01),(-1,2,tx[1]+.012),(1,2,tx[1]+.012),(1,5.2,tx[1]-.01),(1,6.3,A['maca'][1]),(1,5.6,A['jaw'][1]),(1,3,yq),(-1,3,yq),(-1,5.6,A['jaw'][1]),(-1,6.3,A['maca'][1])]])],1);yy,xx=np.mgrid[:m.shape[0],:m.shape[1]];zn=(yy>py(A['sob_m'][1]+.011))&(abs(xx-X(0))<A['sob_o'][0]*20+12);m=np.maximum(m,ro*((h[...,1]>40)&((h[...,2]>118)|zn)).astype('uint8'))
        for s in (-1,1): cv2.ellipse(m,(X(s*(A['olho_i'][0]+A['olho_o'][0])/2),py(A['olho_o'][1]-.0005)),(27,12),0,0,360,0,-1)
    else:
        X=lambda z:int((z-dz+18)*20);cv2.ellipse(m,(X(A['nasio'][2]-2.4),py(A['olho_o'][1])),(36,15),0,0,360,0,-1)
    n,l,st,_=cv2.connectedComponentsWithStats(m);big=[k for k in range(1,n) if st[k,4]>1500];m=np.isin(l,big).astype('uint8');m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((9,9)));m=cv2.erode(m,np.ones((7,7)))
    if nome=='frente':
        for s in (-1,1): cv2.ellipse(m,(X(s*(A['olho_i'][0]+A['olho_o'][0])/2),py(A['olho_o'][1]-.0005)),(25,10),0,0,360,0,-1)
    f=i.astype('f');w=m.astype('f');ac=f*w[...,None];o=ac.copy();ww=w.copy()
    for s in (3,7,15,30,60,120): # preenche de perto para longe
        a=cv2.GaussianBlur(ac,(0,0),s);c=cv2.GaussianBlur(w,(0,0),s);k=(ww<.5)&(c>.02);o[k]=a[k]/c[k][:,None];ww[k]=1
    o[ww<.5]=f[m>0].mean(0);s=cv2.GaussianBlur(o,(0,0),2.5);a=cv2.GaussianBlur(w,(0,0),2)[...,None];o=o*a+s*(1-a);cv2.imwrite(f'{TR}v/p_{q}_{nome}.png',o);return o,f[m>0].mean(0)
def textura(V,q,BF,BT,pele,T=2048,velho=None):
    global NOME_PELE
    V=V-[0,0,HZ[0]];fr,med=limpa(q,'frente');la,_=limpa(q,'perfil');top,cx,dz=FOLHA[q];S=cv2.resize(cv2.imread(pele)[...,:3],(T,T),interpolation=cv2.INTER_AREA).astype('f');bl=cv2.GaussianBlur(S,(0,0),T/90);det=np.clip(S/np.maximum(bl,8),.55,1.5)
    N=np.zeros_like(V);tr=[]
    for n,f,t in BF:
        if n!='body': continue
        N[f]+=np.cross(V[f[2]]-V[f[0]],V[f[3]]-V[f[1]])
        for a,b,c in ((0,1,2),(0,2,3)): tr.append((f[a],f[b],f[c],t[a],t[b],t[c]))
    N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9);yq=ALVO[q]['queixo'][1];tr=[t for t in tr if V[t[0]][1]>yq-.12];ore=np.zeros(len(V));ore[json.load(open(ARQ))['_orelha']]=1;O_=np.zeros((T,T),'f');P=np.zeros((T,T,3),'f');M=np.zeros((T,T,3),'f');K=np.zeros((T,T),bool)
    for a,b,c,x,y,z in tr:
        u=BT[[x,y,z]]*[T,-T]+[0,T];lo=np.floor(u.min(0)-1.5).astype(int);hi=np.ceil(u.max(0)+1.5).astype(int);X,Y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1));d=(u[1]-u[0])[0]*(u[2]-u[0])[1]-(u[1]-u[0])[1]*(u[2]-u[0])[0]
        if abs(d)<1e-6: continue
        dx,dy=X+.5-u[0][0],Y+.5-u[0][1];s=(dx*(u[2]-u[0])[1]-dy*(u[2]-u[0])[0])/d;t=(dy*(u[1]-u[0])[0]-dx*(u[1]-u[0])[1])/d;k=(s>-.12)&(t>-.12)&(s+t<1.12)&(X>=0)&(Y>=0)&(X<T)&(Y<T);s,t=s[k][:,None],t[k][:,None];yy,xx=Y[k],X[k];P[yy,xx]=V[a]*(1-s-t)+V[b]*s+V[c]*t;M[yy,xx]=N[a]*(1-s-t)+N[b]*s+N[c]*t;K[yy,xx]=True;O_[yy,xx]=max(ore[a],ore[b],ore[c])
    M/=np.maximum(np.linalg.norm(M,axis=2,keepdims=True),1e-6)
    sf=cv2.remap(fr,((P[...,0]*100+cx+14)*20).astype('f'),((top-P[...,1])*2000).astype('f'),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE);sl=cv2.remap(la,((P[...,2]*100-dz+18)*20).astype('f'),((top-P[...,1])*2000).astype('f'),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
    w=np.clip((M[...,2]-.22)/.42,0,1);w=w*w*(3-2*w);cor=sf*w[...,None]+sl*(1-w[...,None]);g=np.clip((P[...,1]-(yq-.07))/.04,0,1)*K;g=cv2.GaussianBlur(g.astype('f'),(0,0),3)[...,None]
    fa=K&(M[...,2]>.6)&(P[...,1]>yq);ga=med/np.maximum(S[fa].mean(0),1);out=S*ga*(1-g)+cor*det*g;hb=linha(P,q);hb=np.clip((hb+.001)/.009,0,1);hb=(hb*hb*(3-2*hb)*K*(1-cv2.GaussianBlur(O_,(0,0),3)))[...,None]*.88;esc=np.array(CABELO[q])*255;out=out*(1-hb)+esc*det*hb;p=f'{TR}v/pele_{q}.png';cv2.imwrite(p,np.clip(out,0,255).astype('uint8'));return p
# ---------- cabelo
LINHA=dict(victor=([0,.16,.34,.62,.80,.92,1.04,1.24,1.36,1.75,1.9,2.2,3.15],[1.891,1.898,1.905,1.902,1.870,1.840,1.803,1.800,1.829,1.822,1.77,1.745,1.735]),
 eleanor=([0,.3,.6,.85,1.0,1.2,1.35,1.8,2.0,3.15],[1.679,1.674,1.657,1.632,1.602,1.588,1.597,1.592,1.53,1.515]),
 oliver=([0,.3,.55,.8,.95,1.15,1.3,1.7,1.9,2.2,3.15],[1.768,1.764,1.758,1.742,1.705,1.690,1.720,1.712,1.66,1.637,1.627]))
CABELO=dict(victor=(.13,.14,.16),eleanor=(.10,.13,.22),oliver=(.11,.15,.23)) # bgr do couro sob o cabelo
def linha(p,q): # p relativo ao osso; a risca deixa um lado mais baixo que o outro
    a_,l_=LINHA[q];a=abs(np.arctan2(p[...,0],p[...,2]-.01));return p[...,1]-np.interp(a,a_,l_)-{'victor':0,'eleanor':.20,'oliver':.24}[q]*np.clip(p[...,0],-.05,.05)*np.clip((1.05-a)/.3,0,1)-.0012*np.sin(p[...,0]*900)*np.sin(p[...,1]*700+p[...,2]*500)
def vista(q,nome):
    """foto do cabelo: cor por pixel e sentido dos fios (tensor de estrutura)"""
    i=cv2.imread(f'{TR}v/r_{q}_{nome}.png').astype('f');bg=np.median(i[40:400,-60:].reshape(-1,3),0);m=(bg.mean()-i.mean(2))>42;g=cv2.GaussianBlur(i.mean(2),(0,0),1.6);gx,gy=cv2.Sobel(g,5,1,0),cv2.Sobel(g,5,0,1);b=lambda x:cv2.GaussianBlur(x,(0,0),5);xx,yy,xy=b(gx*gx),b(gy*gy),b(gx*gy);a=.5*np.arctan2(2*xy,xx-yy)+math.pi/2
    return i,m,np.dstack([np.cos(a),-np.sin(a)]),np.sqrt((xx-yy)**2+4*xy**2)/(xx+yy+1e-3)
def cabelo(G,V,q,r):
    """casca esculpida pela silhueta da folha (frente e perfil) e fios que seguem o desenho da foto"""
    import bpy;from mathutils.bvhtree import BVHTree;from mathutils import Vector
    hz=HZ[0];R=G.REST[0]-[0,0,hz];top,cx,dz=FOLHA[q];A=ALVO[q];rg=random.Random(4);y0=A['topo'][1];OR=set(json.load(open(ARQ))['_orelha']);bd=lambda p:linha(p,q)
    Fi,Fm,Fo,Fc=vista(q,'frente');Si,Sm,So,Sc=vista(q,'perfil');ys=np.arange(720);yy=top-ys/2000
    # casco visual: meia largura e profundidade por altura
    hw=np.array([ (np.where(Fm[k])[0][[0,-1]] if Fm[k].sum()>6 else [0,0]) for k in ys]);hw=(hw[:,1]-hw[:,0])/2/2000;zz=np.array([(np.where(Sm[k])[0][[0,-1]] if Sm[k].sum()>6 else [360,360]) for k in ys])/2000-.18+dz/100
    et,el=A['o_topo'][1]+.006,A['o_lobo'][1]-.01;k0,k1=int((top-et)*2000),int((top-l_min(q))*2000);hw[k0:]=np.interp(ys[k0:],[k0,k1],[hw[k0],.058]);zf=A['testa'][2]/100+.004
    zz[int((top-A['testa'][1])*2000):,1]=zf;hw,z0,z1=[cv2.GaussianBlur(x.astype('f')[:,None],(1,0),7)[:,0] if 0 else np.convolve(np.pad(x,8,'edge'),np.ones(17)/17,'valid') for x in (hw,zz[:,0],zz[:,1])]
    def fora(P): k=np.clip((top-P[:,1])*2000,0,719);H,a,b=[np.interp(k,ys,x) for x in (hw,z0,z1)];zc,az=(a+b)/2,np.maximum((b-a)/2,1e-3);return (abs(P[:,0])/np.maximum(H,1e-3))**2.3+(abs(P[:,2]-zc)/az)**2.3+(P[:,1]>top-.003)*9
    F=[f for f in G.BF if f[0]=='body' and not any(i in OR for i in f[1]) and bd(R[f[1]].mean(0))>-.016 and R[f[1]].mean(0)[1]>l_min(q)-.03]
    o=G.malha('tmp',R,G.BT,F,None,2);o.modifiers[0].subdivision_type='CATMULL_CLARK';dg=bpy.context.evaluated_depsgraph_get();dg.update();me=o.evaluated_get(dg).data;I3=lambda v:np.array([v[0],v[2],-v[1]]);vv=np.array([I3(x.co) for x in me.vertices]);nn=np.array([I3(x.vector) for x in me.vertex_normals]);pf=[list(x.vertices) for x in me.polygons];bpy.data.objects.remove(o)
    E=np.array([e for f in pf for e in zip(f,f[1:]+f[:1])]);E=np.r_[E,E[:,::-1]];gr=np.bincount(E[:,0],minlength=len(vv))
    sv=lambda x,n:[x:=(x+np.bincount(E[:,0],x[E[:,1]],minlength=len(vv))/gr)/2 for _ in range(n)][-1]
    nn=np.stack([sv(nn[:,c],30) for c in range(3)],1);nn/=np.linalg.norm(nn,axis=1,keepdims=True);h=np.zeros(len(vv));viv=np.ones(len(vv),bool)
    for s in range(1,46): d=s*.0015;viv&=fora(vv+nn*d)<1;h[viv]=d
    from scipy.spatial import cKDTree as KD
    h=np.minimum(h,{'victor':.019,'eleanor':.058,'oliver':.036}[q]);h=np.minimum(sv(h,26),h+.004);h=sv(h,22);dor=KD(R[sorted(OR)]).query(vv)[0];h=np.minimum(h,np.maximum(0,dor-.003)*(.55+2.6*(vv[:,2]<-.012)));h=sv(h,4);b=np.clip((bd(vv)+.0005)/{'victor':.030,'eleanor':.022,'oliver':.024}[q],0,1);b=b*b*(3-2*b) if q=='victor' else 1-(1-b)**2;h=sv(h*b,2)+np.where(bd(vv)>0,.0006,-.002);P=vv+nn*h[:,None]
    fa=abs(nn[:,0])
    def amostra(p,n,I,J): # foto da frente ou do perfil, conforme a normal
        w=np.clip((n[...,2]-.25)/.35,0,1)[...,None];m1=[((p[...,0]*100+cx+14)*20),((top-p[...,1])*2000)];m2=[((p[...,2]*100-dz+18)*20),((top-p[...,1])*2000)];g=lambda X,m:bil(X,m[0],m[1]);return g(I,m1),g(J,m2),w
        return g(I,m1),g(J,m2),w
    def enche(i,m): # so cabelo: fora dele puxa a cor do cabelo vizinho
        k=(m&(i.max(2)<(118 if q!='eleanor' else 130))&((i.max(2)-i.min(2)<34) if q=='victor' else True)).astype('uint8');k=cv2.erode(k,np.ones((3,3)));w=k.astype('f');o=i*w[...,None];ac=o.copy();ww=w.copy()
        for s in (3,8,20,50,120): a=cv2.GaussianBlur(ac,(0,0),s);c=cv2.GaussianBlur(w,(0,0),s);z=(ww<.5)&(c>.02);o[z]=a[z]/c[z][:,None];ww[z]=1
        o[ww<.5]=ac[k>0].mean(0);return o
    CF,CS=enche(Fi,Fm),enche(Si,Sm);med=CF[Fm].mean(0)
    def cor(p,n,fz=1.):
        a,b_,w=amostra(p,n,CF,CS);c=a*w+b_*(1-w);l=c.mean(1,keepdims=True)/med.mean();c=c*np.clip(l,.2,3)**-.15*fz;esc_=r.get('escuro',1);c=np.clip(c[:,::-1]/255,0,1);c=np.where(c<.04045,c/12.92,((c+.055)/1.055)**2.4);k=r.get('gris',0);return (c*(1-k)+k*(c.mean(1,keepdims=True)*4.2+.02)*np.array([1,.98,.94]))*esc_*(1 if esc_==1 else np.array([.92,1.,1.08]))
    # casca
    k=[f for f in pf if bd(vv[f].mean(0))>(.0075 if q=='victor' else .0015)]
    def leva(X):
        if V is G.REST[0]: return X+[0,0,hz]
        B0=G.REST[0];i=np.where((B0[:13380,1]>y0-.12)&(abs(B0[:13380,0])<.06))[0];M0,M1=B0[i],V[i];ma,mb=M0.mean(0),M1.mean(0);U,_,Wt=np.linalg.svd((M0-ma).T@(M1-mb));M=U@np.diag([1,1,np.sign(np.linalg.det(U@Wt))])@Wt*np.sqrt(((M1-mb)**2).sum()/((M0-ma)**2).sum());return (X+[0,0,hz]-ma)@M+mb
    def faz(nome,X,f,C,rug,esp):
        m=bpy.data.materials.new(nome);m.use_nodes=True;N,L,bb=G.no(m);a=N('ShaderNodeAttribute');a.attribute_name='cor';L(a.outputs[0],bb.inputs['Base Color']);bb.inputs['Roughness'].default_value=rug;bb.inputs['Specular IOR Level'].default_value=esp;me=bpy.data.meshes.new(nome);me.from_pydata([tuple(x) for x in G.P3(leva(X))],[],f);o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o);me.materials.append(m);x=me.attributes.new('cor','FLOAT_COLOR','POINT');x.data.foreach_set('color',np.c_[C,np.ones(len(C))].astype('f').ravel());me.polygons.foreach_set('use_smooth',[True]*len(f));return o
    ob=[faz('casca_cab',P,k,cor(P,nn,.95),.62,.15)]
    T=BVHTree.FromPolygons([tuple(x) for x in P],pf);area=np.array([np.linalg.norm(np.cross(P[f[2]]-P[f[0]],P[f[3]]-P[f[1]]))/2 if bd(vv[f].mean(0))>.0015 else 0 for f in pf]);borda_=[i for i,f in enumerate(pf) if (-.0035 if q=='victor' else -.0015)<bd(vv[f].mean(0))<(.013 if q=='victor' else .005)];pente=np.array([0,A['tras'][1]+.02,-.13])
    def guia(p,n): # sentido geral; a foto corrige o angulo
        a=math.atan2(p[0],p[2]-.01);s=1 if p[0]>0 else -1;aa=abs(a);h_=(p[1]-(y0-.07))/.07
        if q=='victor': return np.array([s*.12*max(0,1-aa),.3*max(0,1-aa*1.6)-.25*max(0,aa-1.)-.3*max(0,aa-2.2),-1.])
        if q=='eleanor':
            if p[1]<A['o_fora'][1]: return np.array([-s*.25,.9,-.25])
            d=pente-p;d/=np.linalg.norm(d);u=max(0,(1-aa)*1.3);return d*(1-min(u,.8))+np.array([.6 if p[0]>-.02 else -.7,.8,-.4])*u
        if p[0]>.030 and h_>-.2: return np.array([.8,-.5,-.35])
        return np.array([-.9,0,.5 if p[2]>.02 else -.7]) if h_>.15 else np.array([0,-.8,-.7 if aa>1. else .2])
    def dire(p,n):
        g=guia(p,n);g=g-n*g.dot(n);g/=np.linalg.norm(g)+1e-9;fr=n[2]>.45
        if (abs(n[2]) if fr else abs(n[0]))<.35: return g
        im,co=(Fo,Fc) if fr else (So,Sc);u=(p[0]*100+cx+14)*20 if fr else (p[2]*100-dz+18)*20;v=(top-p[1])*2000;y,x=int(np.clip(v,0,719)),int(np.clip(u,0,im.shape[1]-1));c=min(1,co[y,x]*1.5)
        if not(Fm if fr else Sm)[y,x]: return g
        e=im[y,x];d=np.array([e[0],e[1],-(e[0]*n[0]+e[1]*n[1])/n[2]]) if fr else np.array([-(e[0]*n[2]+e[1]*n[1])/n[0],e[1],e[0]]);d/=np.linalg.norm(d)+1e-9;k_=d.dot(g);d=d*(1 if k_>0 else -1);return g*(1-c*abs(k_)**.5)+d*c*abs(k_)**.5
    MX=[];MU=[];MF=[];MC=[];MN=[]
    nm,nf,seg=({'victor':1500,'eleanor':1700,'oliver':1500}[q],13,9);Lg={'victor':.060,'eleanor':.060,'oliver':.042}[q];sol={'victor':.0010,'eleanor':.0014,'oliver':.0035}[q];X=[];fs=[];Ns=[];tz=[]
    idx=np.array([[2*i,2*i+1,2*i+3,2*i+2] for i in range(seg)])
    for ic,c0 in enumerate(rg.choices(range(len(pf)),area,k=nm)+rg.choices(borda_,k=1700 if q=='victor' else 650)):
        nasce=ic>=nm
        p=P[pf[c0]].mean(0);lin=[];Ln=Lg*rg.uniform(.6,1.25)*(.45 if nasce else 1);d0=None
        for s in range(seg+1):
            h=T.find_nearest(Vector(p));p,n=np.array(h[0]),np.array(h[1]);n=n*(1 if n.dot(p-[0,y0-.08,0])>0 else -1);lin.append((p,n));d=dire(p,n)
            if d0 is not None: d=d*.55+d0*.6*(1 if d.dot(d0)>0 else -1) if d.dot(d0)<0 else d*.55+d0*.45
            d-=n*d.dot(n);d/=np.linalg.norm(d)+1e-9;d0=d;p2=p+d*Ln/seg
            if bd(p2)<(.001 if q=='eleanor' else -.004 if q=='victor' else -.012): p2=p+(p-lin[max(0,s-1)][0])*.05
            p=p2
        Q0=np.array([x[0] for x in lin]);N0=np.array([x[1] for x in lin]);D=np.gradient(Q0,axis=0);D/=np.linalg.norm(D,axis=1,keepdims=True)+1e-9;W0=np.cross(N0,D);t=np.linspace(0,1,seg+1);e=np.random.RandomState(c0).uniform(-1,1,nf);lar=rg.uniform(.0025,.0055)*(1.5 if nasce else 1);alt=rg.uniform(0,sol);to=rg.uniform(.75,1.2)
        if not nasce: # mecha: cartao curvo com a textura RGBA de fios, em camadas
            cam=ic%3;lr=rg.uniform(*((.0085,.014),(.006,.010),(.0035,.0065))[cam]);al0=(.0006,.0016,.0027)[cam]*rg.uniform(.7,1.3)*(1 if q!='oliver' else 1.7);fx=rg.randrange(8);esp_=rg.random()<.5;b0=len(MX)*4*(seg+1)
            bo=np.clip(bd(Q0)/.014,0,1);tor=rg.uniform(-.35,.35);z=np.empty((4*(seg+1),3));uv=np.empty((4*(seg+1),2))
            for c_ in range(4):
                s_=c_/1.5-1;arco=(1-s_*s_)*lr*.20;z[c_::4]=Q0+W0*(s_*lr*(1-.45*t**2))[:,None]+N0*((al0*np.sin(t*math.pi*.80+.35)+arco*(1-.5*t)+tor*s_*lr*.3*t)*(.35+.65*bo)+.0003-.0016*t**5)[:,None];g_=(1-s_)/2 if esp_ else (1+s_)/2;uv[c_::4]=np.c_[np.full(seg+1,(fx+.02+g_*.96)/8),.985-.95*t]
            MX.append(z);MU.append(uv);MN.append(np.repeat(N0,4,0));MC.append(np.full(4*(seg+1),to)*np.repeat((.72,.95,1.2)[cam]*(.9+.2*t),4));MF+=[[b0+s*4+c_,b0+s*4+c_+1,b0+s*4+c_+5,b0+s*4+c_+4] for s in range(seg) for c_ in range(3)];continue
        bdl=np.clip(bd(Q0)/.012,0,1)*(.3 if nasce else 1);nj=7 if nasce else nf
        for j in range(nj):
            la=e[j]*lar*(1-.6*t**1.6);al=(alt*np.sin(t*math.pi*.9+.1)+.0011*(1-e[j]**2)*np.sin(t*math.pi*.85+.2)*rg.uniform(.4,1.1))*bdl+.0002-.0012*t**6-.0008*(t<.01);w=(.00010 if nasce else .00024)*np.sqrt(np.clip(1-t**3,.03,1))*rg.uniform(.7,1.5);q_=Q0+W0*la[:,None]+N0*al[:,None];b0=len(X)*2*(seg+1);z=np.empty((2*(seg+1),3));z[0::2]=q_-W0*w[:,None];z[1::2]=q_+W0*w[:,None];X.append(z);Ns.append(np.repeat(N0,2,0));tz.append(np.repeat((to*rg.uniform(.85,1.6))*(.8+.35*t),2));fs+= (idx+b0).tolist()
    X=np.concatenate(X);ob.append(faz('fios',X,fs,cor(X,np.concatenate(Ns))*np.concatenate(tz)[:,None],r.get('brilho',.42),.3))
    MX=np.concatenate(MX);ob.append(mechas(G,leva(MX),MF,np.concatenate(MU),cor(MX,np.concatenate(MN))*np.concatenate(MC)[:,None],r.get('brilho',.42)))
    if q=='eleanor': h=T.ray_cast(Vector((0,A['tras'][1]+.035,-.4)),Vector((0,0,1)));c,n=np.array(h[0]),np.array([0,.2,-1.]);e=leva(np.array([c+n*.003,c+n]));ob.append(G.leque3(e[0],e[1]-e[0],(0,1,0),.034,G.LATAO(),'pente',11))
    return ob
def mechas(G,X,f,uv,C,rug):
    """cartoes de cabelo com o atlas do pacote Rig-Facial-Cabelo (cor, alfa, normal e rugosidade)"""
    import bpy;d=os.environ['TRAB']+'/zip_r/texturas/cabelo/';m=bpy.data.materials.new('mechas');m.use_nodes=True;N,L,b=G.no(m)
    def tx(n,lin=True):
        i=N('ShaderNodeTexImage');i.image=bpy.data.images.load(d+n,check_existing=True)
        if lin: i.image.colorspace_settings.name='Non-Color'
        return i
    a=N('ShaderNodeAttribute');a.attribute_name='cor';k=tx('BaseColor_RGBA.png',False);dv=N('ShaderNodeMixRGB');dv.blend_type='DIVIDE';dv.inputs[0].default_value=1;L(k.outputs[0],dv.inputs[1]);dv.inputs[2].default_value=(.040,.029,.022,1);ml=N('ShaderNodeMixRGB');ml.blend_type='MULTIPLY';ml.inputs[0].default_value=.8;L(a.outputs[0],ml.inputs[1]);L(dv.outputs[0],ml.inputs[2]);L(ml.outputs[0],b.inputs['Base Color']);al=tx('Alpha.png');g=N('ShaderNodeMath');g.operation='MULTIPLY';g.use_clamp=True;g.inputs[1].default_value=1.5;L(al.outputs[0],g.inputs[0]);L(g.outputs[0],b.inputs['Alpha'])
    nm=N('ShaderNodeNormalMap');nm.inputs[0].default_value=.8;L(tx('Normal_GL.png').outputs[0],nm.inputs[1]);L(nm.outputs[0],b.inputs['Normal']);b.inputs['Roughness'].default_value=rug;b.inputs['Specular IOR Level'].default_value=.45;b.inputs['Anisotropic'].default_value=.55
    me=bpy.data.meshes.new('mechas');me.from_pydata([tuple(x) for x in G.P3(X)],[],f);o=bpy.data.objects.new('mechas',me);bpy.context.scene.collection.objects.link(o);me.materials.append(m);x=me.attributes.new('cor','FLOAT_COLOR','POINT');x.data.foreach_set('color',np.c_[C,np.ones(len(C))].astype('f').ravel());l=me.uv_layers.new(name='uv');lv=np.empty(len(me.loops),int);me.loops.foreach_get('vertex_index',lv);l.data.foreach_set('uv',uv[lv].astype('f').ravel());me.polygons.foreach_set('use_smooth',[True]*len(f));return o
def bil(I,x,y):
    x=np.clip(x,0,I.shape[1]-1.001);y=np.clip(y,0,I.shape[0]-1.001);i,j=x.astype(int),y.astype(int);u,v=(x-i)[:,None],(y-j)[:,None];return I[j,i]*(1-u)*(1-v)+I[j,i+1]*u*(1-v)+I[j+1,i]*(1-u)*v+I[j+1,i+1]*u*v
def l_min(q): return LINHA[q][1][-1]
def sobrancelha(G,V,q,r,n=420):
    import bpy;from mathutils.bvhtree import BVHTree;from mathutils import Vector
    R=G.REST[0];hz=HZ[0];top,cx,dz=FOLHA[q];A=ALVO[q];i=cv2.imread(f'{TR}v/r_{q}_frente.png').astype('f').mean(2);i=cv2.GaussianBlur(i,(0,0),2);rg=random.Random(3);v=[];f=[];cs=[]
    F=[g[1] for g in G.BF if g[0]=='body' and abs(R[g[1][0]][0])<.075 and abs(R[g[1][0]][1]-A['sob_m'][1])<.03 and R[g[1][0]][2]>hz+.03];ix=sorted({k for g in F for k in g});mp={k:j for j,k in enumerate(ix)};T=BVHTree.FromPolygons([tuple(V[k]) for k in ix],[[mp[k] for k in g] for g in F]);TR_=BVHTree.FromPolygons([tuple(R[k]) for k in ix],[[mp[k] for k in g] for g in F]);VV=np.array([V[k] for k in ix]);RR=np.array([R[k] for k in ix]);FM=[[mp[k] for k in g] for g in F]
    for s in (-1,1):
        x0,x1=A['sob_i'][0]-.9,A['sob_o'][0]+.7;k=0;ym=lambda x:np.interp(x,[A['sob_i'][0],A['sob_m'][0],A['sob_o'][0]],[A['sob_i'][1],A['sob_m'][1],A['sob_o'][1]])
        cand=[]
        for _ in range(9000):
            x=rg.uniform(x0,x1);y=ym(x)+rg.uniform(-.008,.009);px=i[min(719,int((top-y)*2000)),int((s*x+cx+14)*20)];cand.append((px,x,y))
        lim=np.percentile([c[0] for c in cand],8);claro=np.percentile([c[0] for c in cand],80)
        for px,x,y in cand:
            if rg.random()>((claro-px)/(claro-lim+1e-6)-.35)*.9 or k>=n: continue
            h=TR_.ray_cast(Vector((s*x/100,y,hz+.3)),Vector((0,0,-1)))
            if h[0] is None: continue
            # mesma face na malha posada
            g=FM[h[2]];P=RR[g];w=1/(np.linalg.norm(P-np.array(h[0]),axis=1)+1e-5);w/=w.sum();c=(VV[g]*w[:,None]).sum(0);nn=np.cross(VV[g[2]]-VV[g[0]],VV[g[3]]-VV[g[1]]);nn/=np.linalg.norm(nn);u=(x-x0)/(x1-x0);d=np.array([s*(.35+.9*u),(.95-1.25*u)+(.35 if y<ym(x) else -.35)*u+rg.uniform(-.25,.25),0]);d-=nn*d.dot(nn);d/=np.linalg.norm(d);la=np.cross(nn,d);L=rg.uniform(.0055,.0095)*(1-.25*u);b=len(v);k+=1;wd=.00013*rg.uniform(.8,1.4);z=rg.random()*.35
            for e in range(5): a=e/4;c2=c+d*L*a+nn*(.0012*math.sin(a*2.2))+np.array([s*.3,-.45,0])*.0022*a*a;v+=[c2-la*wd*(1-a*.8),c2+la*wd*(1-a*.8)];cs+=[z,z]
            f+=[(b+2*e,b+2*e+1,b+2*e+3,b+2*e+2) for e in range(4)]
    o=G.fios('sobrancelha',np.array(v),f,cs,tuple(tuple(c*.7 for c in k) for k in r['cor']),.5);return [o]
