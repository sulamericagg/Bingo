"""Placa ENTRADA (2027 e 1930) e materiais limpos da fachada de 1930. uso: entrada_1930.py"""
import os,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
J=os.path.dirname(os.path.abspath(__file__))+'/../jogo/assets/';N=1024;rng=np.random.default_rng(1930)
def lisa(s,n=N): a=np.pad(rng.random((n,n)).astype(np.float32),n//4,'wrap');a=cv2.GaussianBlur(a,(0,0),s)[n//4:-(n//4),n//4:-(n//4)];return (a-a.min())/(a.max()-a.min())
def sal(n,rgb,alt,rug,f=3.):   # alt: relevo 0..1
    gx=(np.roll(alt,-1,1)-np.roll(alt,1,1))*f;gy=(np.roll(alt,1,0)-np.roll(alt,-1,0))*f;l=np.sqrt(gx*gx+gy*gy+1);nx,ny=(-gx/l*.5+.5)*255,(-gy/l*.5+.5)*255
    for s,i in (('c',np.clip(rgb,0,255)[...,::-1]),('n',np.dstack([np.clip(rug,0,255),ny,nx])),('h',np.clip(alt,0,1)*255)): cv2.imwrite(f'{J}tex/{n}_{s}.jpg',i.astype(np.uint8),[1,86])
v=lisa(60)[...,None]*.6+lisa(14)[...,None]*.4
g=lisa(3)*.05;sal('esmaltenovo',np.array([34,86,72])*(.86+.28*v),g,70+30*lisa(20))
sal('vidronovo',np.array([58,74,76])*(.8+.4*v),lisa(40)*.02,26+14*lisa(30))
p=lisa(1.3)*.5+lisa(6)*.5;sal('pedranova',np.array([206,192,162])*(.86+.24*v)*(.93+.14*p[...,None]),p*.25,175+30*p)
sal('latao30',np.array([214,164,66])*(.86+.24*v),g,60+30*lisa(20));sal('verde30',np.array([108,138,84])*(.86+.28*v),g,80+30*lisa(20))
for n,c,q in (('azverdenovo',(118,142,92),8),('azvinhonovo',(104,18,24),16)):   # azulejo inteiro, com esmalte e rejunte claro
    t=N//q;y,x=np.mgrid[0:N,0:N];d=np.minimum(np.minimum(x%t,t-1-x%t),np.minimum(y%t,t-1-y%t)).astype(np.float32);e=1 if q>8 else 2;k=np.clip((d-e)/1.5,0,1);b=np.clip((d-e-1)/8,0,1);to=rng.uniform(.88,1.10,(q,q)).astype(np.float32).repeat(t,0).repeat(t,1)
    sal(n,np.array(c)*(to*(.94+.10*lisa(9)))[...,None]*k[...,None]+np.array([196,184,158])*(1-k[...,None]),.35*k+.25*np.sqrt(b)+.02*lisa(8),48*k+190*(1-k)+14*lisa(12),2.2)
# placa verde com letras de latao em relevo
def placa(nome,suja):
    W,H=1376,240;F=next(f for f in ('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf') if os.path.exists(f));m=Image.new('L',(W,H));d=ImageDraw.Draw(m);f=ImageFont.truetype(F,138);tx='ENTRADA';e=34;w=sum(d.textlength(c,font=f) for c in tx)+e*(len(tx)-1);x=(W-w)/2
    for c in tx: d.text((x,H/2),c,font=f,fill=255,anchor='lm');x+=d.textlength(c,font=f)+e
    d.rounded_rectangle((18,18,W-19,H-19),16,outline=255,width=7);m=np.asarray(m).astype(np.float32)/255;s=cv2.GaussianBlur(m,(0,0),2.2);gy,gx=np.gradient(s);lu=np.clip(.5-(gx+gy)*4.5,0,1)[...,None];r=lambda q:cv2.resize(lisa(q),(W,H))[...,None]
    fu=np.array([26,74,60])*(.82+.36*r(50));so=np.roll(cv2.GaussianBlur(m,(0,0),5),(5,4),(0,1))[...,None];fu=fu*(1-.55*so);la=np.array([196,150,70])*(.45+1.0*lu);o=fu*(1-m[...,None])+la*m[...,None]
    if suja:
        es=cv2.resize(rng.random((5,180)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)[...,None];k=np.clip((r(28)*.7+r(5)*.4+es*.25-.66)*4,0,1)*.9;o=(o*.72+22)*(1-k)+np.array([104,58,30])*(.6+.6*r(4))*k
    Image.fromarray(np.clip(o,0,255).astype(np.uint8)).resize((1024,178),Image.LANCZOS).save(J+f'art/{nome}.jpg',quality=88)
placa('entrada',1);placa('entrada30',0)
L=Image.open(J+'art/logo.webp').convert('RGBA');a=np.array(L);al=a[...,3];bg=cv2.inpaint(a[...,:3],(al<250).astype(np.uint8),5,cv2.INPAINT_TELEA);Image.fromarray(bg).resize((1024,440),Image.LANCZOS).save(J+'art/letreiro30.jpg',quality=90);print('ok')
