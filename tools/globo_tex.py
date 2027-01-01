# mapa do globo: pacote da Team Ross + circulo a lapis vermelho na cidade da fabrica. uso: globo_tex.py pasta_texturas
import sys,os,cv2,numpy as np
LIM=.525
S=sys.argv[1]+'/';T=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../jogo/assets/tex/globo_');r=cv2.imread
c=r(S+'Globo_1930_CorBase.png').astype(np.float32);n=r(S+'Papel_Normal_OpenGL.png');ro=r(S+'Papel_Roughness.png',0);h=r(S+'Papel_Height.png',0);H,W=c.shape[:2]
# terra um pouco mais quente e costa com linha escura, para ler de longe; bordas e polos gastos
b=cv2.GaussianBlur(c,(0,0),1.6);q=b[...,0]/b[...,2];print('razao',np.percentile(q,(5,25,50,75,95)).round(3));ter=(q<LIM).astype(np.uint8)
for v in (0,1):   # some com ilhas e furos de ruido
    k,lb,st,_=cv2.connectedComponentsWithStats((ter==v).astype(np.uint8));ter[np.isin(lb,[a for a in range(1,k) if st[a,4]<70])]=1-v
ter=cv2.GaussianBlur(ter.astype(np.float32),(0,0),1.1);co=np.abs(cv2.Sobel(ter,-1,1,0))+np.abs(cv2.Sobel(ter,-1,0,1));c*=1-.55*np.clip(co*.9,0,1)[...,None]
rg=np.random.default_rng(4);p=cv2.resize(rg.random((9,18)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC);c*=(.86+.24*p)[...,None]
def uv(lo,la): return (lo+180)/360*W,(90-la)/180*H
k=np.zeros((H*2,W*2),np.uint8);x,y=uv(-81.3,37.9);x*=2;y*=2
for i,(a,b,q) in enumerate(((23,19,-12),(25,18,4))): cv2.ellipse(k,(int(x),int(y)),(a,b),q,20+i*40,350+i*50,255,3,cv2.LINE_AA)
cv2.line(k,(int(x-7),int(y-6)),(int(x+7),int(y+6)),255,3,cv2.LINE_AA);cv2.line(k,(int(x+7),int(y-7)),(int(x-6),int(y+7)),255,3,cv2.LINE_AA)
k=cv2.resize(k,(W,H),interpolation=cv2.INTER_AREA).astype(np.float32)/255*(.72+.28*rg.random((H,W)));c=c*(1-k[...,None])+np.array([30,28,150.])*k[...,None]
cv2.imwrite(T+'c.jpg',np.clip(c,0,255).astype(np.uint8),[1,90]);n=n.copy();n[...,0]=ro;s=(1024,512);cv2.imwrite(T+'n.jpg',cv2.resize(n,s,interpolation=cv2.INTER_AREA),[1,90]);cv2.imwrite(T+'h.jpg',cv2.resize(h,(512,256)),[1,85])
