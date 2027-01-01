# dedicatoria a lapis no canto do quadro do vale. uso: dedicatoria.py cma_1917.1335.jpg  (Thomas Cole, 1838, CC0)
import sys,os,io,cv2,numpy as np
from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../jogo/assets/');f=TTFont(R+'fontes/aurore.woff2');f.flavor=None;b=io.BytesIO();f.save(b)
q=cv2.imread(sys.argv[1])[20:-20,20:-20];q=(cv2.resize(q,(1536,942),interpolation=cv2.INTER_AREA)*.9).astype(np.float32);e=3
m=Image.new('L',(620*e,170*e));d=ImageDraw.Draw(m)
for t,y,s in (('Para a família Blackwood,',18,46),('com estima. Natal de 1929',78,38)): b.seek(0);d.text((30*e,y*e),t,font=ImageFont.truetype(b,s*e),fill=255,stroke_width=2)
m=m.rotate(2.2,Image.BICUBIC);m=cv2.resize(np.asarray(m),(620,170),interpolation=cv2.INTER_AREA)/255.
r=np.random.default_rng(3);g=cv2.resize(r.random((170,620)).astype(np.float32),(620,170));g=cv2.GaussianBlur(g,(0,0),.7);g=np.clip((g-.28)*3.4,0,1);p=cv2.resize(r.random((6,20)).astype(np.float32),(620,170),interpolation=cv2.INTER_CUBIC)
a=(np.clip(m*1.5,0,1)*(.45+.55*g)*(.60+.35*p))[...,None];x,y=34,762;k=q[y:y+170,x:x+620];q[y:y+170,x:x+620]=k*(1-a)+np.array([150,172,182.])*a   # lapis claro, falhado nas pinceladas
cv2.imwrite(R+'art/quadro_vale.jpg',np.clip(q,0,255),[1,90])
