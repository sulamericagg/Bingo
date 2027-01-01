import sys,numpy as np
from PIL import Image,ImageFilter
from scipy.ndimage import gaussian_filter,label
W,O=sys.argv[1],sys.argv[2];Image.MAX_IMAGE_PIXELS=None
a=Image.open(W+'/art/fachada27.png').convert('RGB').resize((3344,1882),Image.LANCZOS).crop((0,0,3344,1520));A=np.asarray(a).astype(np.float32);r,g,b=A[...,0],A[...,1],A[...,2]
s=(b>r*1.03)&(b>105)&(b>=g*.98);s[720:]=0;l,n=label(s);z=np.bincount(l.ravel());z[0]=0;s=(z>900)[l];al=1-gaussian_filter(s.astype(np.float32),1.1);al=np.clip((al-.45)/.45,0,1)
Image.fromarray(np.dstack([A,al*255]).astype(np.uint8)).save(O+'/fachada.webp',quality=88);print('ceu',s.mean())
def t(src,n,w=1920,q=84,f=None):
    i=Image.open(src).convert('RGB');i=i.resize((w,round(i.height*w/i.width)),Image.LANCZOS);i.save(f'{O}/{n}.jpg',quality=q)
t(W+'/art/fachada27.png','menu27');t(W+'/art/01-Fachada-1967.png','menu30');t(W+'/art/02-Recepcao-2027.png','recepcao27');t(W+'/art/03-Peneira-2027.png','peneira27')
