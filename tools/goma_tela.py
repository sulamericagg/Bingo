"""Goma estourada na tela: campo de altura, luz de verdade, textura do chiclete, alfa. Gera assets/telas/goma.webp"""
import numpy as np,cv2
R='/home/user/Bingo/jogo/assets/';w,h=1280,720;rs=np.random.RandomState(11);Y,X=np.mgrid[0:h,0:w].astype(np.float32)
def ruido(e): return cv2.resize(rs.rand(int(h/e)+2,int(w/e)+2).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)
dx=(ruido(90)-.5)*70+(ruido(30)-.5)*18;dy=(ruido(90)-.5)*70+(ruido(30)-.5)*18;f=np.zeros((h,w),np.float32);Xn,Yn=X+dx,Y+dy
def bola(x,y,rx,ry,a=1.): 
    global f;q=((Xn-x)/rx)**2+((Yn-y)/ry)**2;f+=a*np.exp(-q*1.5)
c=[]
for i in range(26):
    a=rs.rand()*6.283;r=.62+.5*rs.rand();x,y=w/2+np.cos(a)*r*w*.52,h/2+np.sin(a)*r*h*.54;s=34+rs.rand()**2*120;bola(x,y,s*1.15,s);c.append((x,y,s))
    if rs.rand()<.75: # escorrido
        L=s*(.8+2.2*rs.rand());xx=x+(rs.rand()-.5)*s;
        for k in range(14): t=k/13;bola(xx+6*np.sin(k*.6),y+s*.5+L*t,s*(.20-.10*t)+5,s*.25,.55)
        bola(xx,y+s*.5+L,s*.17+7,s*.22+8,.8)
for i in range(24): # fios esticados entre os gomos
    a,b=c[rs.randint(len(c))],c[rs.randint(len(c))];d=np.hypot(a[0]-b[0],a[1]-b[1])
    if not 120<d<430: continue
    for k in range(40): t=k/39;bola(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+40*np.sin(t*3.14),12,12,.34*(.35+2.6*(t-.5)**2))
for i in range(90): bola(rs.rand()*w,rs.rand()*h,4+rs.rand()*12,4+rs.rand()*11,1.)
L0=.42;al=np.clip((f-L0)/.05,0,1);z=np.sqrt(np.clip(f-L0,0,1.5))*46;z=cv2.GaussianBlur(z,(0,0),2.2);z+=(ruido(14)-.5)*4*np.clip(z/20,0,1)+(ruido(5)-.5)*1.1
t=cv2.resize(cv2.imread(R+'tex/chiclete_c.jpg'),(640,640)).astype(np.float32)/255;t=np.tile(t,(2,2,1))[:h,:w]
gx,gy=cv2.Sobel(z,cv2.CV_32F,1,0,ksize=3)/8,cv2.Sobel(z,cv2.CV_32F,0,1,ksize=3)/8;n=np.dstack([-gx,-gy,np.full_like(z,.9)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
l=np.array([-.45,-.65,.62]);l/=np.linalg.norm(l);d=np.clip((n@l),0,1);hv=l+np.array([0,0,1]);hv/=np.linalg.norm(hv);sp=np.clip(n@hv,0,1);fr=(1-n[...,2])**2.2
fino=np.exp(-np.clip(f-L0,0,2)*3.5);base=t*np.array([.95,.86,1.06]);o=base*(.20+.95*d[...,None])+np.array([.30,.12,.55])*fino[...,None]*.30*(.4+d[...,None])
o*=(1-.55*np.clip(fr*1.6,0,1))[...,None];o+=(sp**70*.85+sp**14*.10)[...,None]*np.array([.95,.93,1.])
b=(np.clip(o,0,1)*255).astype(np.uint8);a=(al*(.96-.25*fino)*255).astype(np.uint8);cv2.imwrite(R+'telas/goma.webp',np.dstack([b,a]),[cv2.IMWRITE_WEBP_QUALITY,84]);p=np.dstack([b*al[...,None]+28*(1-al[...,None])]).astype(np.uint8);cv2.imwrite('/tmp/claude-0/s/046442074152/scratchpad/v/goma.png',cv2.resize(p,(960,540)))
