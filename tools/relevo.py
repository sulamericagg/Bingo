"""Relevo: gera assets/tex/<nome>_h.jpg (altura, 512) e refaz o normal dos materiais de parede a partir da altura.
  python tools/relevo.py   -> todos"""
import cv2,numpy as np,sys,os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','jogo','assets','tex')+'/'
def bor(a,s):   # desfoque que da a volta (textura repete)
    if s<=0: return a
    p=int(s*3)+1;q=np.pad(a,((p,p),(p,p))+((0,0),)*(a.ndim-2),'wrap');return cv2.GaussianBlur(q,(0,0),s)[p:-p,p:-p]
def integra(nx,ny):   # altura por Poisson (periodico) a partir da inclinacao
    h,w=nx.shape;u=np.fft.fftfreq(w)[None]*2*np.pi;v=np.fft.fftfreq(h)[:,None]*2*np.pi;k=u*u+v*v;k[0,0]=1
    H=(-1j*u*np.fft.fft2(-nx)-1j*v*np.fft.fft2(-ny))/k;H[0,0]=0;return np.real(np.fft.ifft2(H)).astype(np.float32)
def norma(h,a=.5,b=99.5): x,y=np.percentile(h,[a,b]);return np.clip((h-x)/(y-x+1e-9),0,1)
def le(n): c=cv2.imread(D+n+'_c.jpg').astype(np.float32)/255;m=cv2.imread(D+n+'_n.jpg').astype(np.float32)/255;return c,m
def lab(c): return cv2.cvtColor(c,cv2.COLOR_BGR2Lab)
def descascado(c):   # tinta velha: placa alta, buraco baixo, labio levantado na borda
    L=lab(c);b=bor(L,5);z=b.reshape(-1,3);_,l,ce=cv2.kmeans(z,2,None,(3,30,.1),3,cv2.KMEANS_PP_CENTERS);l=l.reshape(c.shape[:2]);alto=int(np.bincount(l.ravel()).argmax())
    m=(l==alto).astype(np.uint8);m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5)));m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,5)))
    n,cc,st,_=cv2.connectedComponentsWithStats(1-m);m[np.isin(cc,[i for i in range(1,n) if st[i,4]<260])]=1
    m=m.astype(np.float32);p=bor(m,2.2);d=cv2.distanceTransform(m.astype(np.uint8),cv2.DIST_L2,3);labio=np.exp(-d/9)*m*.22
    L0=L[...,0]/100;r=L0-bor(L0,7);return .62*p+labio+.10*norma(bor(L0,14))+1.1*np.clip(r,-.12,.07)
def tijolo(c): L0=lab(c)[...,0]/100;s=lab(c)[...,1];k=norma(bor(s,2.5));r=L0-bor(L0,6);return .7*np.clip(k*1.5-.15,0,1)+np.clip(r,-.15,.12)+.12*bor(np.random.default_rng(3).random(k.shape).astype(np.float32),9)
def concreto(c): L0=lab(c)[...,0]/100;return .55*norma(L0-bor(L0,22))+.45*norma(bor(L0,10))
def normal(h,f): gx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*f;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*f;l=np.sqrt(gx*gx+gy*gy+1);return -gx/l,-gy/l
FEITO={'reboco':(descascado,34),'tijolo':(tijolo,20),'concreto':(concreto,13)}
# o jogo le o verde no padrao OpenGL (y para cima); quem estava no outro sentido e virado aqui, senao a luz vem de baixo
def main():
    for f in sorted(os.listdir(D)):
        if not f.endswith('_n.jpg'): continue
        n=f[:-6];c,m=le(n);virou=''
        if n in FEITO:
            fn,fo=FEITO[n];h=norma(bor(fn(c),.8));nx,ny=normal(h,fo*c.shape[0]/1024);m[...,2]=nx*.5+.5;m[...,1]=-ny*.5+.5;virou='refeito'
        else:
            nx=m[...,2]*2-1;ny=m[...,1]*2-1;nx=nx-nx.mean();ny=ny-ny.mean();a,b=integra(nx,-ny),integra(nx,ny);q=a.std()/b.std()
            if q<.9: m[...,1]=1-m[...,1];a=b;virou='virado'
            virou+=' %.2f'%q;h=norma(a-bor(a,70*c.shape[0]/1024),.3,99.7)
        if virou[:1] in 'rv': cv2.imwrite(D+n+'_n.jpg',np.clip(m*255,0,255).round().astype(np.uint8),[1,91])
        cv2.imwrite(D+n+'_h.jpg',(cv2.resize(h.astype(np.float32),(512,512),interpolation=cv2.INTER_AREA)*255).round().astype(np.uint8),[1,86]);print(n,virou,end=' | ')
if __name__=='__main__': main()
