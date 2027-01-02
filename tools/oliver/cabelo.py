from base import *
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as R
a=np.load(Vv+'ajuste2.npz');V=a['V'];q=a['q'];im=np.asarray(Image.open(Vv+'ref/56-oliver-rosto.jpg').convert('RGB'),float);H,Wd=im.shape[:2]
def cam(k): return (R.from_rotvec(q[k:k+3]).as_matrix(),q[k+3],q[k+4:k+6])
CF,CT,CP=cam(100),cam(106),cam(112)
pr=lambda P,c:((P@c[0].T)[:,:2]*[1,-1]*c[1]+c[2])
# costas: prancha 51, terceira vista, na mesma escala
b=Image.open(Vv+'ref/51-oliver-vivo-1930.jpg').convert('RGB').crop((1160,0,1310,140));e51=(494-12)/(137-12.);b=b.resize((int(150*e51),int(140*e51)),Image.LANCZOS);Bi=np.asarray(b,float)
CB=(np.diag([-1.,1,-1]),q[103],np.array([(1233-1160)*e51,q[105]+30.]))
def mascara(I,x0=0,x1=None,y1=480):
    r,g,b_=I[...,0],I[...,1],I[...,2];l=I@[.3,.59,.11];m=(l<104)&(r>b_+4)&(r<146)&(r-b_<66);m[:,:x0]=0
    if x1: m[:,x1:]=0
    m[y1:]=0;m=nd.binary_closing(nd.binary_opening(m,iterations=2),iterations=4);L,n=nd.label(m);t=np.bincount(L.ravel());t[0]=0;m=L==t.argmax();return nd.binary_fill_holes(m) if x1 is None else m
MF=mascara(im,0,760);MP=mascara(im,790,1440);MT=mascara(im,1560,2172);MB=mascara(Bi)
# tira sobrancelha e olhos da mascara
import numpy as _n
mm=np.load(Vv+'marcos.npz')
def tira(M,L):
    from PIL import ImageDraw;i=Image.new('L',(Wd,H));ids=[70,63,105,66,107,9,336,296,334,293,300,383,372,346,280,411,291,17,61,187,50,117,143,156];ImageDraw.Draw(i).polygon([tuple(p) for p in L[ids]],fill=255);return M&~(nd.binary_dilation(np.asarray(i)>0,iterations=5))
MF=tira(MF,mm['frente'][:,:2]+[30,0]);MT=tira(MT,mm['tresq'][:,:2]+[1448,0]);i_=np.zeros_like(MP);i_[200:470,1135:]=1;MP&=~i_
def maior(m): L,n=nd.label(m);t=np.bincount(L.ravel());t[0]=0;return L==t.argmax()
MF,MT,MP=[nd.binary_closing(np.pad(maior(x),20),iterations=9)[20:-20,20:-20] for x in (MF,MT,MP)];zz=np.zeros_like(MP);zz[238:368,992:1100]=1;MP&=~zz;i2=np.zeros_like(MF);i2[258:]=1;i2[258:316,246:262]=0;i2[258:312,517:534]=0;MF&=~i2;MT[325:]=0;j=np.zeros_like(MB);j[290:425,:150]=1;j[290:425,415:]=1;j[472:]=1;MB&=~j
def orient(I,s1=1.2,s2=5):
    l=nd.gaussian_filter(I@[.3,.59,.11],s1);gy,gx=np.gradient(l);J=[nd.gaussian_filter(x,s2) for x in (gx*gx,gx*gy,gy*gy)];th=.5*np.arctan2(2*J[1],J[0]-J[2])+np.pi/2;co=np.sqrt((J[0]-J[2])**2+4*J[1]**2)/(J[0]+J[2]+1e-3);return np.cos(2*th)*co,np.sin(2*th)*co,l
OF=orient(im);OB=orient(Bi,2.5,9)
VW=dict(F=(CF,MF,OF,im),P=(CP,MP,OF,im),B=(CB,MB,OB,Bi))
# casco do cabelo: secoes horizontais (frente/costas dao a largura, perfil a profundidade), fechado em cima e alisado
topo=(q[105]-12)/CF[1];ys=np.r_[np.arange(-8.6,topo-2,.3),topo-2*(1-np.linspace(0,1,26)**.7)[:-1]];py=lambda y,c:c[2][1]-y*c[1]
def ext(M,c,y,x1=None):
    r=int(round(py(y,c)))
    if r<0 or r>=len(M): return None
    x=np.where(M[r,:x1])[0];return None if len(x)<4 else ((x.min()-c[2][0])/c[1],(x.max()-c[2][0])/c[1])
S_=[]
for y in ys:
    f=ext(MF,CF,y) if y>2.2 else None;b_=ext(MB,CB,y);f=f or ((-b_[1],-b_[0]) if b_ else None);p=ext(MP,CP,y,1035 if y<2.2 else None)
    if f and p: S_.append((y,f[0],f[1],p[0],p[1]))
S_=np.array(S_)
# altura em que frente/perfil terminam difere um pouco: fecha em zero no topo
for k in range(1,5): S_[:,k]=nd.gaussian_filter1d(S_[:,k],1.3,mode='nearest')
nt=128;t_=np.arange(nt)*2*np.pi/nt;e=2.3;Hv=[]
for y,xe,xd,zt,zf in S_:
    f=1. if y<topo-1.1 else np.sqrt(max(0,1-((y-topo+1.1)/1.1)**2));cx,cz=(xe+xd)/2,(zt+zf)/2;s,c=np.sin(t_),np.cos(t_);Hv.append(np.stack([cx+f*(xd-xe)/2*np.sign(s)*np.abs(s)**(2/e),np.full(nt,y),cz+f*(zf-zt)/2*np.sign(c)*np.abs(c)**(2/e)],-1))
Hv=np.array(Hv);nl=len(Hv);HV=np.r_[Hv.reshape(-1,3),[[S_[-1,1:3].mean(),topo,S_[-1,3:5].mean()]]];i,j=np.meshgrid(np.arange(nl-1),np.arange(nt),indexing='ij');q0=i*nt+j;q1=i*nt+(j+1)%nt;HF=np.concatenate([np.stack([q0,q1,q1+nt],-1).reshape(-1,3),np.stack([q0,q1+nt,q0+nt],-1).reshape(-1,3),np.stack([(nl-1)*nt+np.arange(nt),(nl-1)*nt+(np.arange(nt)+1)%nt,np.full(nt,nl*nt)],-1)])
import scipy.sparse as sp
ed=np.concatenate([HF[:,[0,1]],HF[:,[1,2]],HF[:,[2,0]]]);ed=np.r_[ed,ed[:,::-1]];AD=sp.coo_matrix((np.ones(len(ed)),(ed[:,0],ed[:,1])),(len(HV),)*2).tocsr();AD.data[:]=1;gr=np.asarray(AD.sum(1)).ravel()[:,None]
for _ in range(12): HV=HV+.5*(AD@HV/gr-HV);HV=HV-.5*(AD@HV/gr-HV)*1.03
HN=normais(HV,HF);HN=HN if (HN*(HV-HV.mean(0))).sum(1).mean()>0 else -HN
# pontos densos do casco
ar=np.linalg.norm(np.cross(HV[HF[:,1]]-HV[HF[:,0]],HV[HF[:,2]]-HV[HF[:,0]]),axis=1);rg=np.random.default_rng(12);fi=rg.choice(len(HF),60000,p=ar/ar.sum());bb=rg.dirichlet([1,1,1],60000);HP=(HV[HF[fi]]*bb[:,:,None]).sum(1);HPn=(HN[HF[fi]]*bb[:,:,None]).sum(1);HPn/=np.linalg.norm(HPn,axis=1,keepdims=True);HK=cKDTree(HP)
def noCasco(P):
    _,i=HK.query(P,k=6);n=HPn[i].mean(1);n/=np.linalg.norm(n,axis=1,keepdims=True);h=HP[i].mean(1);return P-((P-h)*n).sum(1)[:,None]*n,n
E_=np.array([-1.,1,1])
def olha(I,x,y): h,w=I.shape[:2];return I[np.clip(y.astype(int),0,h-1),np.clip(x.astype(int),0,w-1)]
def vistas(P,n):
    """lista (peso, camera, imagem, mascara, orientacao, espelho)"""
    yield np.clip(n[:,2],0,1)**2,CF,im,MF,OF,0
    yield np.clip(-n[:,0],0,1)**2,CP,im,MP,OF,0          # perfil direito visto de verdade
    yield np.clip(n[:,0],0,1)**2,CP,im,MP,OF,1           # lado esquerdo: perfil espelhado
    yield np.clip(-n[:,2],0,1)**2*.8,CB,Bi,MB,OB,0
def dentro(P,n):
    ok=np.ones(len(P),bool)
    for k,(w,c,I,M,O_,e) in enumerate(vistas(P,n)):
        xy=pr(P*E_ if e else P,c);v=olha(M,xy[:,0],xy[:,1]);ok&=v|(w<(.14 if k!=3 else .3))
    return ok
def guia(P,n):
    """direcao geral do penteado: risca no lado esquerdo dele; topo varre para a direita, lados e nuca descem para tras"""
    x,y,z=P.T;g=np.zeros_like(P);lado=x>5.2-.12*(z-2);alto=np.clip((y-7)/5,0,1)
    dir_=np.stack([-1.*np.ones_like(x),-.15-.9*np.clip((-x-5)/4,0,1),.25*np.clip((z-2)/5,-1,1)-.8*np.clip((-x-4)/5,0,1)],-1);esq=np.stack([.35*np.ones_like(x),-1.*np.ones_like(x),-.55*np.ones_like(x)],-1);tras=np.stack([-.25*np.ones_like(x),-1.*np.ones_like(x),-.35*np.ones_like(x)],-1)
    g=np.where(lado[:,None],esq,dir_*alto[:,None]+np.stack([0*x-.1,-1+0*x,-.75+0*x],-1)*(1-alto)[:,None]);t=np.clip((-z-3)/3,0,1)[:,None]*(1-alto[:,None]*.5);g=g*(1-t)+tras*t;g=g-(g*n).sum(1)[:,None]*n;return g/np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-6)
def campo(P,n):
    T_=np.zeros((len(P),3,3));g=guia(P,n);T_+=.10*g[:,:,None]*g[:,None,:];lu=np.zeros(len(P));ws=np.zeros(len(P))
    for w,c,I,M,(C2,S2,L),e in vistas(P,n):
        xy=pr(P*E_ if e else P,c);ok=olha(M,*xy.T)&(w>.03);c2,s2=olha(C2,*xy.T),olha(S2,*xy.T);co=np.hypot(c2,s2);th=.5*np.arctan2(s2,c2);r,u,f=c[0];d2=np.cos(th)[:,None]*r-np.sin(th)[:,None]*u    # y da imagem desce
        ne=n*E_ if e else n;nv=(ne@f);d3=d2-((d2*ne).sum(1)/np.where(np.abs(nv)<.15,.15,nv))[:,None]*f;d3/=np.linalg.norm(d3,axis=1,keepdims=True)+1e-9;d3=d3*E_ if e else d3;k=w*ok*(.25+co);T_+=k[:,None,None]*d3[:,:,None]*d3[:,None,:];l=olha(L,*xy.T);lu+=l*w*ok;ws+=w*ok
    va,ve=np.linalg.eigh(T_);d=ve[:,:,2];d=d-(d*n).sum(1)[:,None]*n;d/=np.linalg.norm(d,axis=1,keepdims=True)+1e-9;s=np.sign((d*g).sum(1));s[s==0]=1;return d*s[:,None],np.where(ws>.05,lu/np.maximum(ws,1e-6),60.),g
COURO=V[np.r_[0:9409,9409:11248]];KC=cKDTree(COURO);NC=normais(V,tri(*le()[:2])[0])[:11248]
def fora(P,folga):
    d,i=KC.query(P,k=3);h=((P-COURO[i[:,0]])*NC[i[:,0]]).sum(1);return P+NC[i[:,0]]*np.maximum(0,folga-h)[:,None]
def traca(P0,nf,nt_,passo,rg):
    """anda para frente e para tras no campo a partir da semente"""
    P,n=noCasco(P0);L=[P];Nn=[n];vivo=np.ones(len(P),bool);d,lu,_=campo(P,n);D0=d.copy();Fr=[];Tr=[]
    for sg,nn,lst in ((1,nf,Fr),(-1,nt_,Tr)):
        X,N_=P.copy(),n.copy();d=D0*sg;vivo=np.ones(len(P),bool);ex=np.zeros(len(P))
        for k in range(nn):
            e1,_,g=campo(X,N_);e1=e1*np.sign((e1*d).sum(1))[:,None];d=.55*d+.45*e1;d-=(d*N_).sum(1)[:,None]*N_;d/=np.linalg.norm(d,axis=1,keepdims=True);Y,N2=noCasco(X+d*passo);ok=dentro(Y,N2);ex=np.where(ok,0,ex+1);vivo&=ex<3
            X=np.where(vivo[:,None],Y,X);N_=np.where(vivo[:,None],N2,N_);lst.append((X.copy(),N_.copy(),vivo.copy()))
    Z=[t for t in Tr[::-1]]+[(P,n,np.ones(len(P),bool))]+Fr;return np.stack([z[0] for z in Z],1),np.stack([z[1] for z in Z],1),np.stack([z[2] for z in Z],1),lu
def reamostra(X,N,v,m):
    """tira os passos parados e espalha m+1 pontos iguais"""
    R_=[];Q_=[];C_=[]
    for x,n,k in zip(X,N,v):
        x,n=x[k],n[k]
        if len(x)<5: R_.append(None);Q_.append(None);C_.append(0);continue
        s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(x,axis=0),axis=1))];t=np.linspace(0,s[-1],m+1);R_.append(np.stack([np.interp(t,s,x[:,i]) for i in range(3)],1));Q_.append(np.stack([np.interp(t,s,n[:,i]) for i in range(3)],1));C_.append(s[-1])
    return R_,Q_,np.array(C_)
MFd,MPd=nd.binary_dilation(MF,iterations=5),nd.binary_dilation(MP,iterations=5)
def rente(rg):
    """fios curtos colados no couro: costeleta, temporas, atras da orelha e nuca"""
    Q_,T_,UV_,M_=le();F_,G_,_=tri(Q_,T_);bm=np.load(Vv+'o/cabelo_uv.npy').astype(float);uvv=np.zeros((len(V),2));uvv[F_.ravel()]=UV_[G_.ravel()];i=np.arange(11248);cf=olha(bm,uvv[:,0]*2048,(1-uvv[:,1])*2048)[:9409]>.55
    h=np.zeros(11248,bool);h[:9409]=cf;h[9409:]=V[9409:11248,1]>-7.4;h&=(V[:11248,1]<8.5)&(V[:11248,2]<7.5);P=V[:11248][h];n=NC[h];c=rg.permutation(len(P));P,n=P[c],n[c];k=cKDTree(P);viv=np.ones(len(P),bool);se=[]
    for a in range(len(P)):
        if viv[a]: se.append(a);viv[k.query_ball_point(P[a],.74)]=False
    return P[se],n[se]
def mechas():
    rg=np.random.default_rng(5);VV=[];FF=[];UU=[];NN=[];n0=0;tot=0
    Pc,nc=rente(rg);seg=3;KP=cKDTree(COURO)
    for p,n in zip(Pc,nc):
        fr=p[2]>0;d=np.array([-.15*np.sign(p[0]),-1.,-.30 if fr else -.12])+rg.normal(0,.16,3);X=[p+n*.05];L=rg.uniform(1.5,2.5)*(.8 if p[1]<-5 else .5 if fr else 1.);m=n
        for k in range(seg):
            _,i=KP.query(X[-1]);m=NC[i];d=d-m*(d@m);d/=np.linalg.norm(d);X.append(X[-1]+d*L/seg);_,i=KP.query(X[-1]);h_=(X[-1]-COURO[i])@NC[i];X[-1]=X[-1]+NC[i]*(.10+.16*np.sin((k+1)/seg*2.6)-h_)
        X=np.array(X);dd=np.gradient(X,axis=0);dd/=np.linalg.norm(dd,axis=1,keepdims=True);b_=np.cross(n,dd);w=rg.uniform(.9,1.35)*np.interp(np.linspace(0,1,seg+1),[0,.25,.5,.75,1],[.8,1,1,.95,.7]);col=rg.integers(0,2);u0,u1=(col+.03)/8,(col+.97)/8;t=np.linspace(0,1,seg+1)
        VV.append(np.stack([X-b_*w[:,None]/2,X+b_*w[:,None]/2],1).reshape(-1,3));NN.append(np.repeat(n[None],2*(seg+1),0));UU.append(np.stack([np.tile([u0,u1],seg+1),np.repeat(.12+.87*t,2)],-1));i=np.arange(seg)*2+n0;FF.append(np.concatenate([np.stack([i,i+3,i+1],-1),np.stack([i,i+2,i+3],-1)]));n0+=2*(seg+1)
    print('rente',len(Pc))
    for nome,qt,prof,larg,nf,ntr,seg,esc in (('fundo',110,-1.25,2.2,13,9,5,0),('meio',150,-.55,1.6,13,11,6,1),('fora',285,0.,1.08,14,12,7,2),('fina',110,.16,.42,13,11,5,3)):
        c=rg.permutation(len(HP));P,n=HP[c],HPn[c];ok=dentro(P,n);P=P[ok]
        sel=[];k=cKDTree(P);viv=np.ones(len(P),bool);ra=np.sqrt(len(P)/len(HP)*ar.sum()/2/qt)*.80
        for i in range(len(P)):
            if viv[i]: sel.append(i);viv[k.query_ball_point(P[i],ra)]=False
        if nome=='fina': nfi=len(VV)
        if nome=='fora': nme=len(VV)
        sel=np.array(sel)[:qt];X,N_,v,lu=traca(P[sel],nf,ntr,.42,rg);X,N_,L=reamostra(X,N_,v,seg)
        for x,nn,l,lm in zip(X,N_,L,lu):
            if x is None or l<2.2: continue
            t=np.linspace(0,1,seg+1);nn=nn/np.linalg.norm(nn,axis=1,keepdims=True);dd=np.gradient(x,axis=0);dd/=np.linalg.norm(dd,axis=1,keepdims=True)+1e-9;b_=np.cross(nn,dd);ro=rg.normal(0,.20 if esc<3 else .5);bt=b_*np.cos(ro)+nn*np.sin(ro)
            rel=prof+rg.normal(0,.14)+np.clip((lm-62)/60,-.4,.5)*.55-1.15*np.exp(-(t/.16)**2)-.30*np.clip((t-.8)/.2,0,1)**2+.10*np.sin(t*9+rg.uniform(0,6));w=larg*rg.uniform(.75,1.2)*np.minimum(1,.55+t*2.2)*(1-.72*np.clip((t-.55)/.45,0,1)**1.5)
            c_=fora(x+nn*rel[:,None],.10+.08*esc);xy=pr(c_,CF);ruim=(c_[:,2]>1.5)&~olha(MFd,xy[:,0],xy[:,1])&(nn[:,2]>-.2);xy=pr(c_*(E_ if c_[seg//2,0]>0 else 1),CP);ruim|=(c_[:,2]>-6)&~olha(MPd,xy[:,0],xy[:,1])&(np.abs(c_[:,0])>5)&(c_[:,1]<6)
            if ruim.any():                                            # a mecha acaba onde comecaria a pele
                bo=np.where(~ruim)[0]
                if len(bo)<4: continue
                co=np.split(bo,np.where(np.diff(bo)>1)[0]+1);co=max(co,key=len)
                if len(co)<4: continue
                ti=np.linspace(co[0],co[-1],seg+1);ix=np.arange(seg+1);I3=lambda A:np.stack([np.interp(ti,ix,A[:,q]) for q in range(3)],1);c_,nn,bt=I3(c_),I3(nn),I3(bt);w=w*min(1,len(co)/(seg*.8));
            A=c_-bt*w[:,None]/2-nn*.05*w[:,None];B=c_+bt*w[:,None]/2-nn*.05*w[:,None];tom=int(np.clip((lm-38)/15+rg.normal(0,.38)+(-1.2 if esc==0 else 0),0,3.99));col=tom*2+rg.integers(2);u0,u1=(col+.03)/8,(col+.97)/8
            if rg.random()<.5: u0,u1=u1,u0
            VV.append(np.stack([A,B],1).reshape(-1,3));NN.append(np.repeat(nn,2,0)+np.stack([-bt*.35,bt*.35],1).reshape(-1,3));v0_=.01;UU.append(np.stack([np.tile([u0,u1],seg+1),np.repeat(v0_+(1-2*v0_)*t,2)],-1));i=np.arange(seg)*2+n0;FF.append(np.concatenate([np.stack([i,i+3,i+1],-1),np.stack([i,i+2,i+3],-1)]));n0+=2*(seg+1)
        print(nome,len(sel),'cartas',len(VV),'tri',sum(map(len,FF)))
    V_,F_,U_,N_=map(np.concatenate,(VV,FF,UU,NN));N_/=np.linalg.norm(N_,axis=1,keepdims=True);C_=np.repeat(np.arange(len(VV)),[len(v) for v in VV]);r2=np.random.default_rng(3);ar_=np.array([np.linalg.norm(v[1]-v[0])+np.linalg.norm(v[-1]-v[0])*.3 for v in VV]);LD=np.zeros(len(VV),bool);ar_[:len(Pc)]=0;ar_[nme:]*=.55;LD[np.argsort(-ar_)[:315]]=1;LD[:len(Pc)]=r2.random(len(Pc))<.12;np.savez(Vv+'cabelo.npz',V=V_,F=F_,U=U_,N=N_,C=C_,LOD=LD,FI=(np.arange(len(VV))<len(Pc))|(np.arange(len(VV))>=nfi))
def textura():
    from PIL import Image as Im,ImageDraw
    K=2;W,Hh=2048*K,1024*K;rg=np.random.default_rng(21);al=np.zeros((Hh,W));cor=np.zeros((Hh,W,3));tons=np.array([[60,40,27],[76,51,35],[92,63,43],[106,74,50.]])*1.30
    for c in range(8):
        x0=c*W/8;lw=W/8;t=tons[c//2];lay=np.zeros((Hh,int(lw)));cl=np.zeros((Hh,int(lw),3));yy=np.arange(Hh);n=150 if c%2==0 else 105
        for i in range(n):
            u=.5+.45*np.clip(rg.normal(0,.46),-1,1);fim=rg.uniform(.66,1.) ;ini=rg.uniform(0,.05);am=rg.uniform(.004,.03);fa=rg.uniform(0,6.28);fr=rg.uniform(.6,1.8);conv=(.5-u)*rg.uniform(.0,.5);s=yy/Hh;xc=(u+am*np.sin(s*fr*6.28+fa)+conv*s**2+.03*np.sin(s*5+c))*lw;ra=rg.uniform(1.2,2.6)*np.clip((fim-s)/.22,0,1)**.6*np.clip((s-ini)/.02,0,1);b=np.clip(rg.normal(1,.30),.45,1.75)
            for dx in range(-4,5):
                xi=np.round(xc).astype(int)+dx;ok=(xi>=0)&(xi<int(lw));a_=np.clip(ra+.5-np.abs(xi-xc),0,1)*ok;yk=yy[ok];xk=xi[ok];a_=a_[ok];sh=b*(1-.25*(np.abs(xk-xc[ok])/np.maximum(ra[ok],.5))**2);lay[yk,xk]=lay[yk,xk]*(1-a_)+a_;cl[yk,xk]=cl[yk,xk]*(1-a_[:,None])+t*sh[:,None]*(.72+.28*np.clip(s[ok]/.25,0,1))[:,None]*a_[:,None]
        m=lay>.02;cl[m]/=np.maximum(lay[m],.3)[:,None] if 0 else 1;x=int(x0);al[:,x:x+int(lw)]=lay;cc=np.where(lay[...,None]>.05,cl/np.maximum(lay[...,None],.05),0);j=nd.distance_transform_edt(lay<=.3,return_indices=True)[1];cor[:,x:x+int(lw)]=cc[j[0],j[1]]
    A=Im.fromarray(np.clip(np.dstack([cor,al*255]),0,255).astype('u1'),'RGBA').resize((2048,1024),Im.LANCZOS);A.save(Vv+'o/cabelo.png')
if __name__=='__main__':
    import time;t0=time.time();print('casco',HV.min(0).round(1),HV.max(0).round(1));mechas();textura();print(round(time.time()-t0,1),'s')
