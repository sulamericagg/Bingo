"""Detalhe fino que so aparece de perto (jogo/assets/tex/perto.jpg): R,G relevo, B grao/risco. Repete sem emenda."""
import os,numpy as np,cv2
D=os.path.dirname(os.path.abspath(__file__));N=1024;rng=np.random.default_rng(9)
def bl(a,s): return cv2.GaussianBlur(np.tile(a.astype(np.float32),(3,3)),(0,0),s)[N:2*N,N:2*N]
nz=lambda s:(lambda a:(a-a.mean())/a.std())(bl(rng.random((N,N)),s))
h=nz(1.0)*.30+nz(2.2)*.35+nz(6)*.40+nz(16)*.35
po=bl((rng.random((N,N))>.9986),1.7);po=po/po.max();h-=np.clip(po*2.2,0,1)*2.4                       # poros
R=np.zeros((N*3,N*3),np.float32)
for k in range(150):                                                                                  # riscos finos, repetidos nos 9 quadros
    x,y=rng.integers(0,N,2);a=rng.normal(.5,.6) if k%3 else rng.uniform(0,6.28);l=rng.uniform(40,360);c=rng.uniform(-.0015,.0015);p=np.array([(x+math_*np.cos(a+c*math_),y+math_*np.sin(a+c*math_)) for math_ in np.linspace(0,l,14)]);f=float(rng.uniform(.25,1))
    for i in range(3):
        for j in range(3): cv2.polylines(R,[np.round((p+[i*N,j*N])*16).astype(np.int32)],False,f,1,cv2.LINE_AA,4)
R=cv2.GaussianBlur(R[N:2*N,N:2*N],(0,0),.7);h-=R*1.7
gx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5;e=.36
B=.5+.09*nz(1.1)+.07*nz(5)+.07*nz(20)-.28*np.clip(po*2,0,1)+.22*R
q=lambda a:np.clip(a,0,1)*255
cv2.imwrite(D+'/../jogo/assets/tex/perto.jpg',np.dstack([q(B),q(.5+gy*e),q(.5-gx*e)]).astype(np.uint8),[1,93])
