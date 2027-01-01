"""Massa de chocolate com caramelo e lascas de wafer, tirada da prancha do monstro (cor, relevo e rugosidade do usuario), fechada para repetir."""
import os,numpy as np,cv2
D=os.path.dirname(os.path.abspath(__file__));J=D+'/../jogo/assets/tex/';I=cv2.imread(D+'/arte/prancha_boca.jpg').astype(np.float32);N=768
def tile(a):  # mistura com a copia deslocada, para nao ter emenda
    a=cv2.resize(a,(N,N),interpolation=cv2.INTER_CUBIC);b=np.roll(a,(N//2,N//2),(0,1));y,x=np.mgrid[0:N,0:N]/N;w=np.minimum(np.minimum(x,1-x),np.minimum(y,1-y));w=np.clip((w-.02)/.13,0,1);w=(w*w*(3-2*w))[...,None];return a*w+b*(1-w)
k=lambda x0,x1:I[764:968,x0:x1]
c,n,r=tile(k(28,319)),tile(k(338,623)),tile(k(643,913));b=cv2.GaussianBlur(c,(0,0),2.5);c=np.clip(c*1.5-b*.5,0,255)
nx,ny=n[...,2]/127.5-1,n[...,1]/127.5-1;g=cv2.cvtColor((c/255).astype(np.float32),cv2.COLOR_BGR2GRAY);g=g-cv2.GaussianBlur(g,(0,0),6);nx=np.clip(nx-nx.mean()-(np.roll(g,-1,1)-np.roll(g,1,1))*2,-1,1);ny=np.clip(ny-ny.mean()-(np.roll(g,-1,0)-np.roll(g,1,0))*-2,-1,1)
ru=np.clip(.10+r.mean(2)/255*.55,0,1);cv2.imwrite(J+'melado_c.jpg',c.astype(np.uint8),[1,92]);cv2.imwrite(J+'melado_n.jpg',np.dstack([ru*255,(ny*.5+.5)*255,(nx*.5+.5)*255]).astype(np.uint8),[1,93])
