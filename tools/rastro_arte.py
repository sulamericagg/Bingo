"""Carimbos do rastro de chocolate (jogo/assets/tex/pincel.png, 1024x512), tirados da prancha de 6 pecas.
R altura, G caramelo, B opacidade, A lasca de wafer. Esquerda: fita 256x512 que repete em V; depois poca, respingo (256x256 cada, em cima) e ponta/curta (embaixo)."""
import os,numpy as np,cv2
D=os.path.dirname(os.path.abspath(__file__));I=cv2.imread(D+'/arte/rastro_pecas.png',cv2.IMREAD_UNCHANGED).astype(np.float32);print(I.shape)
b,g,r=I[...,0],I[...,1],I[...,2];al=(I[...,3]/255 if I.shape[2]==4 else np.ones_like(b));al=al*(I[...,:3].max(2)>14)
ruim=(r>150)&(g<r*.28)|((g>r*.8)&(b<r*.3)&(r<190));al[cv2.dilate(ruim.astype(np.uint8),np.ones((3,3)))>0]=0   # restos do recorte vermelho/verde
al=cv2.GaussianBlur(cv2.medianBlur((al*255).astype(np.uint8),5).astype(np.float32)/255,(0,0),1.2)
was=((b>70)&(r>165)&(g>105)&(r-b>45)).astype(np.float32);was=cv2.GaussianBlur(cv2.morphologyEx(was,cv2.MORPH_CLOSE,np.ones((9,9))),(0,0),1.0)
was*=cv2.morphologyEx((was>.5).astype(np.uint8),cv2.MORPH_OPEN,np.ones((7,7)))
car=np.clip((g-52)/55,0,1)*np.clip((g-b*1.5)/25,0,1)*(1-was);car=cv2.GaussianBlur(car,(0,0),2.2)
dt=cv2.distanceTransform((al>.5).astype(np.uint8),cv2.DIST_L2,5);borda=np.clip(dt/26,0,1);borda=np.sqrt(1-(1-borda)**2)   # liquido: borda redonda
lum=(.3*r+.55*g+.15*b);de=cv2.GaussianBlur(lum,(0,0),2.0)-cv2.GaussianBlur(lum,(0,0),14);alt=np.clip(borda*(.55+de/75*(1-was)+.10*car)+was*.42,0,1)*(al>.05)
M=np.dstack([car*al,alt,al,was]);M=M[...,[2,0,1,3]]   # BGRA: B opacidade, G caramelo, R altura, A lasca
def rec(x0,y0,x1,y1,w,h,rot=False):
    a=M[y0:y1,x0:x1];a=cv2.rotate(a,cv2.ROTATE_90_CLOCKWISE) if rot else a;s=min((w-12)/a.shape[1],(h-12)/a.shape[0]);a=cv2.resize(a,None,fx=s,fy=s,interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC);o=np.zeros((h,w,4),np.float32);y,x=(h-a.shape[0])//2,(w-a.shape[1])//2;o[y:y+a.shape[0],x:x+a.shape[1]]=a;return o
f=cv2.rotate(M[172:364,52:486],cv2.ROTATE_90_CLOCKWISE);k=64;f=cv2.resize(f,(232,512+k),interpolation=cv2.INTER_CUBIC);t=np.linspace(0,1,k)[:,None,None];t=t*t*(3-2*t);f[:k]=f[:k]*t+f[512:]*(1-t);f=f[:512]
S=np.zeros((512,1024,4),np.float32);S[:,12:244]=f;S[:256,256:512]=rec(25,585,500,975,256,256);S[:256,512:768]=rec(540,612,975,940,256,256);S[:256,768:]=rec(1022,705,1345,830,256,256,True);S[256:,256:512]=rec(545,100,995,448,256,256);S[256:,512:]=rec(1038,68,1508,458,512,256)
cv2.imwrite(D+'/../jogo/assets/tex/pincel.png',(np.clip(S,0,1)*255).astype(np.uint8));v=np.clip(S,0,1)*255
cv2.imwrite('/tmp/claude-0/s/046442074152/scratchpad/v/pi.png',np.hstack([np.repeat(v[...,i:i+1],3,2) for i in (2,1)]+[]).astype(np.uint8));cv2.imwrite('/tmp/claude-0/s/046442074152/scratchpad/v/pi2.png',np.hstack([np.repeat(v[...,i:i+1],3,2) for i in (0,3)]).astype(np.uint8))
