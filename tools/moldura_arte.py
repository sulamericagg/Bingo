"""Do retrato da familia enviado pela Team Ross tira: a tela (art/quadro_familia) e a moldura (tex/moldura c,n,h), com relevo proprio.
Uso: python tools/moldura_arte.py retrato.png"""
import sys,os,cv2,numpy as np
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../jogo/assets');im=cv2.imread(sys.argv[1])[4:-4,4:-4];H,W=im.shape[:2]
X0,X1,Y0,Y1=[v for v in (106,1333,91,970)]   # janela da tela
cv2.imwrite(A+'/art/quadro_familia.jpg',cv2.resize(im[Y0:Y1,X0:X1],(1400,1004),interpolation=cv2.INTER_LANCZOS4),[1,92])
f=im.astype(np.float32)/255;hsv=cv2.cvtColor(f,cv2.COLOR_BGR2HSV);L=f.max(2);b=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
ouro=np.clip((L-.30)/.30,0,1)*np.clip((hsv[...,0]-20)/12,0,1);massa=np.clip(b(ouro,7)*1.9,0,1)**.8;det=b(L,1.0)-b(L,5)
yy,xx=np.mgrid[:H,:W].astype(np.float32);d=np.minimum(np.minimum(xx,W-1-xx),np.minimum(yy,H-1-yy));di=np.maximum(np.maximum(X0-xx,xx-X1),np.maximum(Y0-yy,yy-Y1))   # distancia ate a beira de fora e ate a tela
t=np.clip(d/np.maximum(1,d+di),0,1);perfil=np.interp(t,[0,.06,.16,.30,.55,.74,.80,.90,1],[.30,.62,.74,.60,.50,.58,.66,.60,.30]).astype(np.float32)
h=np.clip(perfil*.62+massa*.34*np.clip(d/10,0,1)+np.clip(det,-.12,.16)*.55,0,1);h=b(h,.9);dentro=di<0;h[dentro]=.15
h8=(h*255).astype(np.uint8);cv2.imwrite(A+'/tex/moldura_h.jpg',cv2.resize(h8,(1024,768),interpolation=cv2.INTER_AREA),[1,95])
gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8;k=34;n=np.dstack([np.ones_like(h),gy*k,-gx*k]);n/=np.linalg.norm(n,axis=2,keepdims=True)
cv2.imwrite(A+'/tex/moldura_n.jpg',cv2.resize(((n*.5+.5)*255).astype(np.uint8),(1024,768),interpolation=cv2.INTER_AREA),[1,94])
c=np.clip(f*(1.25+.15*massa[...,None]),0,1);cv2.imwrite(A+'/tex/moldura_c.jpg',cv2.resize((c*255).astype(np.uint8),(1024,768),interpolation=cv2.INTER_AREA),[1,92])
print(W,H,'tela',(X0/W,1-Y1/H,X1/W,1-Y0/H))
