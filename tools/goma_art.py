"""Setor 3: ladrilho, cartazes e papeis."""
import sys,runpy,numpy as np,cv2,math
from PIL import Image,ImageDraw
W,OUT=sys.argv[1],sys.argv[2];T=OUT+'/../tex/'
src=open('tools/placas.py').read().split("placa('placa_cacau'")[0];exec(src)
i=src.find('');pa=open('tools/placas.py').read();a=pa.index("def papel(");b=pa.index("papel('mapa'");exec(pa[a:b])
placa('placa_wafer','PRENSA DE WAFER','SETOR 04  •  CUIDADO COM AS MÃOS')
im=Image.new('RGB',(1024,180),(214,150,30));d=ImageDraw.Draw(im)
for k in range(-2,16): d.polygon([(k*80,180),(k*80+40,180),(k*80+100,0),(k*80+60,0)],fill=(30,24,20))
d.rectangle([150,24,874,156],fill=(226,205,160),outline=VIN,width=6);tx(d,512,90,'CORTADOR  •  NÃO PONHA A MÃO',F('b',38));velho(im,1.).save(OUT+'/placa_corte.jpg',quality=88)
# cartaz da goma
im=Image.new('RGB',(768,1050),(236,140,156));d=ImageDraw.Draw(im)
for k in range(24):
    a0=k*math.pi/12
    if k%2: d.polygon([(384,520),(384+1200*math.cos(a0),520+1200*math.sin(a0)),(384+1200*math.cos(a0+.262),520+1200*math.sin(a0+.262))],fill=(246,190,186))
l2=Lc.resize((600,258));im.paste(l2,(84,56),l2)
d.ellipse([214,350,554,690],fill=(222,70,112));d.ellipse([234,366,534,666],fill=(240,108,142));d.ellipse([290,400,370,460],fill=(255,214,222))
for s in (-1,1):
    for k in range(4): x=384+s*(60+k*56);d.line([(x,640),(x+s*40,760+k*12),(x+s*16,840)],fill=(222,70,112),width=14,joint='curve')
tx(d,384,880,'Estica, estica',F('s',66),VIN);tx(d,384,950,'e nunca acaba!',F('s',56),VIN);tx(d,384,1012,'Goma ChoccoFun  •  1930',F('b',26),VIN);velho(im,1.3).save(OUT+'/cartaz_goma.jpg',quality=88)
im=Image.new('RGB',(1024,592),(206,196,160));d=ImageDraw.Draw(im);l2=Lc.resize((940,404));im.paste(l2,(42,50),l2);tx(d,512,510,'SALA DA GOMA',F('b',64));velho(im,1.5).save(OUT+'/logo_goma.jpg',quality=86)
papel('doc_goma','CORTADOR DE GOMA','Instruções do operador',['1. Encaixe a manivela no cortador.','2. Espere a massa subir na esteira.','3. Só então aperte o botão verde.'],'Setor 03',mao='Ela não enxerga. Ela SENTE OS FIOS.')
papel('doc_carta','CARTA DE CLIENTE','Recebida em setembro de '+ANO,['Prezados senhores, meu menino adora a goma de vocês e masca o dia inteiro.','Ontem apaguei a luz do quarto e a boca dele continuou acesa.','Isso é normal?'],'Arquivar sem responder',mao='Não mostrar ao patrão.')
# ladrilho creme e verde, 4x4 por repeticao
S=1024;c=cv2.resize(cv2.imread(T+'terracreme_c.jpg'),(S,S)).astype(np.float32);n=cv2.resize(cv2.imread(T+'terracreme_n.jpg'),(S,S)).astype(np.float32);g=c.mean(2,keepdims=True);r=np.random.default_rng(4)
v=g/g.mean()*np.array([62,92,70],np.float32);cr=g/g.mean()*np.array([112,150,170],np.float32);o=np.zeros_like(c);q=S//4
for i in range(4):
    for j in range(4): o[i*q:i*q+q,j*q:j*q+q]=(v if (i+j)%2 else cr)[i*q:i*q+q,j*q:j*q+q]*r.uniform(.84,1.08)
y,x=np.mgrid[0:S,0:S];dd=np.minimum.reduce([x%q,q-1-x%q,y%q,q-1-y%q]).astype(np.float32);m=np.clip((dd-1.5)/2.5,0,1)[...,None];o=o*m+np.array([26,32,36])*(1-m);o*=(.86+.14*np.clip(dd/18,0,1))[...,None]
n[...,0]=n[...,0]*m[...,0]*.9+200*(1-m[...,0]);e=6.;bx=np.where(x%q<e,-1,np.where(x%q>q-e,1,0))*(1-np.clip(dd/e,0,1));by=np.where(y%q<e,-1,np.where(y%q>q-e,1,0))*(1-np.clip(dd/e,0,1));n[...,2]+=bx*46;n[...,1]-=by*46
cv2.imwrite(T+'ladrilho_c.jpg',np.clip(o,0,255),[1,88]);cv2.imwrite(T+'ladrilho_n.jpg',np.clip(n,0,255),[1,90])
