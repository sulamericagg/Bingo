"""Logo animada: surge do escuro, brilho corre, calda escorre, brasas; 5 s, 24 q/s."""
import sys,numpy as np,subprocess
from PIL import Image,ImageFilter
from scipy.ndimage import gaussian_filter
import cv2
LG,OUT=sys.argv[1],sys.argv[2];Wd,Hd=1280,720;L=Image.open(LG);L=L.resize((900,int(900*L.height/L.width)),Image.LANCZOS)
lx,ly=(Wd-L.width)//2,(Hd-L.height)//2-14;C=np.zeros((Hd,Wd,4),np.float32);C[ly:ly+L.height,lx:lx+L.width]=np.asarray(L)/255.;col=C[...,:3]**2.2;al=C[...,3]
h=gaussian_filter(al,5)*2.2+gaussian_filter(col.mean(2),1.6)*.9;nx=-np.gradient(h,axis=1)*16;ny=-np.gradient(h,axis=0)*16;nz=np.ones_like(nx);l=np.sqrt(nx*nx+ny*ny+1);nx/=l;ny/=l;nz/=l
yy,xx=np.mgrid[0:Hd,0:Wd].astype(np.float32);r=np.random.default_rng(4);br=[(r.uniform(0,Wd),r.uniform(0,Hd*1.3),r.uniform(25,90),r.uniform(0,6),r.uniform(1,2.6)) for _ in range(70)]
nev=[gaussian_filter(r.standard_normal((Hd+200,Wd+600)).astype(np.float32),s) for s in (60,24)];nev=[n/n.std() for n in nev]
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{Wd}x{Hd}','-r','24','-i','-','-c:v','libx264','-crf','17','-preset','medium','-pix_fmt','yuv420p',OUT],stdin=subprocess.PIPE)
sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
N=120
for f in range(N):
    t=f/24;z=1.16-.16*sm(0,3.6,t)+.012*t;M=np.float32([[z,0,Wd/2*(1-z)],[0,z,Hd/2*(1-z)]])
    bruxa=1. if t>1.25 else (0. if t<.35 else [0,.7,.1,0,.9,.2,1,0,.5,1,.15,.8,.3,1,.4,.9,0,.6,1,1,.7,1][min(int((t-.35)*24),21)]);bruxa*=(1-sm(4.35,4.95,t))
    lxp=-300+1900*sm(1.3,3.5,t);d=np.stack([(lxp-xx)/420,(250-yy)/420,np.full_like(xx,.55)],2);d/=np.linalg.norm(d,axis=2,keepdims=True);nd=np.clip(nx*d[...,0]+ny*d[...,1]+nz*d[...,2],0,1);hx,hy,hz=d[...,0],d[...,1],d[...,2]+1;q=np.sqrt(hx*hx+hy*hy+hz*hz);sp=np.clip((nx*hx+ny*hy+nz*hz)/q,0,1)**70
    I=col*(.32+.95*nd[...,None])*np.array([1.05,.93,.8])+sp[...,None]*np.array([1.,.85,.6])*1.5*(col.mean(2)[...,None]*.8+.25)
    x=cv2.warpAffine((I*al[...,None]).astype(np.float32),M,(Wd,Hd),flags=cv2.INTER_CUBIC);a=cv2.warpAffine(al,M,(Wd,Hd))[...,None]
    o=int(f*2.2);nv=(nev[0][90:90+Hd,o:o+Wd]*.6+nev[1][60:60+Hd,o//2:o//2+Wd]*.4)*.22+.7;vg=np.clip(1-((xx-Wd/2)/820)**2-((yy-Hd/2)/470)**2,0,1);bg=(np.clip(nv,0,2)*vg)[...,None]*np.array([.03,.011,.007])*(.3+bruxa)
    I=bg*(1-a)+np.clip(x,0,None)*bruxa
    e=np.zeros((Hd,Wd),np.float32)
    for bx,by,v,ph,s in br:
        Y=(by-v*t)%(Hd*1.3);X=bx+18*np.sin(t*1.3+ph)
        if 3<X<Wd-4 and 3<Y<Hd-4: cv2.circle(e,(int(X*16),int(Y*16)),int(s*16),.35+.35*float(np.sin(t*7+ph)),-1,cv2.LINE_AA,4)
    I+=gaussian_filter(e,1.1)[...,None]*np.array([1.,.42,.12])*.55*sm(.4,1.5,t)*(1-sm(4.3,4.95,t))
    sm4=cv2.resize(I.astype(np.float32),(320,180),interpolation=cv2.INTER_AREA);I+=cv2.resize(cv2.GaussianBlur(np.maximum(sm4-.45,0),(0,0),7),(Wd,Hd))*.55
    I=1-np.exp(-I*1.55);I=I**(1/2.2)+r.standard_normal((Hd,Wd,1))*.012;p.stdin.write((np.clip(I,0,1)*255).astype(np.uint8).tobytes())
    if f==72: Image.fromarray((np.clip(I,0,1)*255).astype(np.uint8)).save(sys.argv[3])
p.stdin.close();p.wait()
