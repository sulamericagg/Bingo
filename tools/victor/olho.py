import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import os
import numpy as np,cv2
from scipy.ndimage import gaussian_filter,map_coordinates
S=os.environ['VICTOR_TRAB']+'/'
RO=.0128;RI=.0058
def malha_olho(nseg=26,an=(0,5,10,15,20,24,27.5,32,40,52,68,90,125,180)):
    """globo de polo em +z; cornea saliente; uv azimutal equidistante"""
    V=[];U=[];F=[];lim=np.degrees(np.arcsin(RI/RO))
    for i,a in enumerate(an):
        t=np.radians(a);r=RO+(.0011*(1-(a/(lim+2))**2)**1.0 if a<lim+2 else 0)
        for s in range(nseg+1):
            p=2*np.pi*s/nseg;V.append([r*np.sin(t)*np.cos(p),r*np.sin(t)*np.sin(p),r*np.cos(t)]);q=min(a/130.,1)*.5;U.append([.5+q*np.cos(p),.5+q*np.sin(p)])
    n=nseg+1
    for i in range(len(an)-1):
        for s in range(nseg):
            a,b,c,d=i*n+s,i*n+s+1,(i+1)*n+s+1,(i+1)*n+s
            if i>0: F.append([a,c,b] if 0 else [a,d,c]);F.append([a,c,b])
            else: F.append([a,d,c])
    return np.array(V),np.array(U),np.array(F)[:, [0,1,2]]
def textura_olho(T=1024):
    yy,xx=np.mgrid[:T,:T];x=(xx+.5)/T-.5;y=(yy+.5)/T-.5;r=np.hypot(x,y);a=np.arctan2(y,x);ang=r/.5*130;rng=np.random.RandomState(5)
    lim=np.degrees(np.arcsin(RI/RO));u=ang/lim
    # iris castanha funda, como na prancha: quase preta em cima, mel embaixo
    N=720;f1=gaussian_filter(rng.randn(40,N),(5,.9),mode='wrap');f2=gaussian_filter(rng.randn(40,N),(9,2.5),mode='wrap');f1/=f1.std();f2/=f2.std()
    ai=(a+np.pi)/(2*np.pi)*N;s=lambda f:map_coordinates(f,[np.clip(u,0,1)*39,ai],order=1,mode='wrap');fib=s(f1)*.5+s(f2)*.6
    cor=np.array([.030,.0135,.0055])*(1+.34*fib[...,None]);mel=np.exp(-((u-.50)/.16)**2)[...,None];cor=cor*(1+.9*mel*np.array([1,.85,.45]));cor*=(1-.72*np.clip((u-.70)/.28,0,1)**1.5)[...,None]
    cor*= (1-.35*np.clip(y*9+.1,0,1))[...,None] if 0 else 1
    pup=1/(1+np.exp((u-.36-.008*s(f2))*70));cor=cor*(1-pup[...,None])+.0015*pup[...,None]
    esc=np.array([.235,.195,.165])*(1+.05*gaussian_filter(rng.randn(T,T),18)[...,None]*18)
    esc=esc*(1-.33*np.clip((ang-34)/45,0,1))[...,None]*(1-np.array([.0,.13,.17])*np.clip((ang-38)/32,0,1)[...,None])
    vei=np.zeros((T,T),'f')
    for k in range(70):
        b=rng.choice([0,np.pi])+rng.randn()*.55;q=.44;X=[]
        for _ in range(46): X.append([(.5+q*np.cos(b))*T,(.5+q*np.sin(b))*T]);q-=.006;b+=rng.randn()*.045
        t=np.zeros((T,T),'f');n=int(20+rng.rand()*18);cv2.polylines(t,[np.int32(np.array(X[:n])*16)],False,1,int(rng.choice([1,1,1,2])),cv2.LINE_AA,4);vei=np.maximum(vei,t*(.25+.5*rng.rand()))
    vei=cv2.GaussianBlur(vei,(0,0),.9);esc=esc*(1-vei[...,None]*np.array([.20,.68,.70]))
    k=1/(1+np.exp((u-1.0)*26));C=cor*k[...,None]+esc*(1-k[...,None]);C=C*(1-.78*np.clip((y*260-1)/17,0,1)**1.1)[...,None];return np.clip(C,0,1)**(1/2.2)*255
if __name__=='__main__':
    cv2.imwrite(S+'w/victor_olho_cor.jpg',textura_olho()[::-1,:,::-1].astype('u1'),[1,93]);V,U,F=malha_olho();print(len(V),len(F));n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);print('fora',(np.einsum('ij,ij->i',n,V[F].mean(1))>0).mean())
