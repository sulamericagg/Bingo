"""Icone do app a partir da arte em pe. Uso: icone.py ARTE PASTA
Grande: arte inteira. Pequeno (ate 64) e recorte do Android: so o rosto, para continuar legivel."""
import sys,numpy as np
from PIL import Image,ImageFilter
im=Image.open(sys.argv[1]).convert('RGB');O=sys.argv[2]
def cheio(s):
    L=1500;a=np.asarray(im.crop((0,0,1024,L))).astype(np.float32);x=np.arange(1024);f=np.clip(x/70,0,1)*np.clip((1023-x)/40,0,1);f=f*f*(3-2*f)
    y=np.arange(L);k=np.where(y[:,None]<1040,f[None],1.);a*=k[...,None];q=Image.new('RGB',(L,L));q.paste(Image.fromarray(a.astype(np.uint8)),((L-1024)//2,0));return q.resize((s,s),Image.LANCZOS)
def rosto(s,folga=0):
    c=(445,395);r=int(405*(1+folga));q=Image.new('RGB',(2*r,2*r));q.paste(im,(r-c[0],r-c[1]));return q.resize((s,s),Image.LANCZOS).filter(ImageFilter.UnsharpMask(.6,60,0) if s<100 else ImageFilter.UnsharpMask(.5,20,0))
cheio(512).save(O+'/app512.png');cheio(192).save(O+'/app192.png');cheio(180).save(O+'/app180.png')
rosto(512,.28).save(O+'/mascara512.png')
rosto(256).save(O+'/app.ico',sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)]);rosto(64).save(O+'/app64.png')
if len(sys.argv)>3:
    f=Image.new('RGB',(1260,540),(70,70,74));f.paste(cheio(512),(10,14));f.paste(rosto(256),(540,14));m=Image.new('L',(256,256),0);from PIL import ImageDraw;ImageDraw.Draw(m).ellipse([0,0,255,255],fill=255);f.paste(rosto(256,.28),(820,14),m);f.paste(cheio(256),(540,280));x=820
    for s in (128,96,64,48,32,16): f.paste((cheio if s>=96 else rosto)(s),(x,290));x+=s+12
    f.save(sys.argv[3])
