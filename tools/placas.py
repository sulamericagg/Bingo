"""Placas, cartazes e papeis. A epoca antiga da fabrica e 1930."""
import sys,glob,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageOps
W,OUT=sys.argv[1],sys.argv[2];ANO='1930'
import os
def F(t,s):
    for p in ({'b':'DejaVuSans-Bold','s':'DejaVuSerif-Bold','r':'DejaVuSerif'}[t],):
        for q in glob.glob('/usr/share/fonts/**/'+p+'.ttf',recursive=True): return ImageFont.truetype(q,s)
    return ImageFont.load_default(s)
VIN=(92,24,30);CRE=(226,205,160);OUR=(184,128,56)
rng=np.random.default_rng(5)
def velho(im,f=1.):
    a=np.asarray(im.convert('RGB'),np.float32);h,w,_=a.shape;s=np.asarray(Image.open(OUT+'/../tex/sujeira.jpg').resize((w,h)),np.float32)/255
    m=(.86+.2*s[...,:1])*(1-.3*f*np.clip(s[...,1:2]-.62,0,1)*3);y,x=np.mgrid[0:h,0:w];b=np.minimum(np.minimum(x,w-x)/w,np.minimum(y,h-y)/h);m*=np.clip(.62+b*5,0,1)[...,None]
    a=a*m;r=np.clip((s[...,2]-.72)*2.2,0,1)[...,None]*.3*f;a=a*(1-r)+np.array([88,52,32])*r;return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
def leque(d,cx,cy,r,cor=OUR,n=9):
    import math
    for k in range(n):
        a=math.radians(12+156*k/(n-1));h=.062
        d.polygon([(cx+r*.22*math.cos(a-h),cy-r*.22*math.sin(a-h)),(cx+r*math.cos(a-h*1.4),cy-r*math.sin(a-h*1.4)),(cx+r*math.cos(a+h*1.4),cy-r*math.sin(a+h*1.4)),(cx+r*.22*math.cos(a+h),cy-r*.22*math.sin(a+h))],fill=cor)
    d.ellipse([cx-r*.12,cy-r*.12,cx+r*.12,cy+r*.12],fill=cor)
def tx(d,x,y,t,f,cor=VIN): d.text((x,y),t,font=f,fill=cor,anchor='mm')
logo=Image.open(W+'/src/ChoccoFun-03-HUD-Texturas-e-Logos/Logos/07-ChoccoFun-Logo.png').convert('RGBA')
a=np.asarray(logo).astype(np.float32);print('logo alpha',a[...,3].min(),a[...,3].mean())
bb=(0,190,1536,850);L=logo.crop(bb)
if a[...,3].min()<250:
    al=np.asarray(L)[...,3].astype(np.float32);al=np.clip((al-200)*5,0,255);Lc=L.copy();Lc.putalpha(Image.fromarray(al.astype(np.uint8)))
else: Lc=L
Lc=Lc.filter(ImageFilter.UnsharpMask(1,40));Lc.save(OUT+'/logo.webp',quality=90)
def placa(nome,t,s,w=1024,h=356):
    im=Image.new('RGB',(w,h),CRE);d=ImageDraw.Draw(im);d.rounded_rectangle([12,12,w-12,h-12],24,outline=VIN,width=12);d.rounded_rectangle([34,34,w-34,h-34],14,outline=OUR,width=3)
    leque(d,w/2,h*.3,50);f=96
    while d.textlength(t,font=F('b',f))>w-150: f-=4
    tx(d,w/2,h*.53,t,F('b',f));tx(d,w/2,h*.78,s,F('b',30));velho(im).save(f'{OUT}/{nome}.jpg',quality=88)
placa('placa_cacau','PENEIRA DE CACAU','SETOR 02  •  SIGA A FAIXA CREME');placa('placa_chiclete','CHICLETE','SETOR 03  •  NÃO ENCOSTE NOS FIOS')
im=Image.new('RGB',(512,196),CRE);d=ImageDraw.Draw(im);d.rectangle([6,6,506,190],outline=VIN,width=7);tx(d,256,72,'CAMPAINHA',F('b',58));tx(d,256,142,'CHAMA PARA O CÍRCULO',F('b',30));velho(im).save(OUT+'/placa_campainha.jpg',quality=88)
# cartaz de 1929
im=Image.new('RGB',(768,1060),(196,60,38));d=ImageDraw.Draw(im);import math
for k in range(24):
    a0=k*math.pi/12
    if k%2: d.polygon([(384,560),(384+1200*math.cos(a0),560+1200*math.sin(a0)),(384+1200*math.cos(a0+.262),560+1200*math.sin(a0+.262))],fill=(226,150,60))
d.ellipse([184,360,584,760],fill=(250,214,130));d.rounded_rectangle([234,470,534,650],14,fill=(74,34,22))
for i in range(4):
    for j in range(2): d.rounded_rectangle([248+i*71,482+j*80,310+i*71,554+j*80],6,fill=(104,50,32),outline=(54,22,14),width=3)
l2=Lc.resize((620,266));im.paste(l2,(74,90),l2);tx(d,384,830,'A deliciosa energia',F('s',56),(255,240,205));tx(d,384,900,'do amanhã!',F('s',62),(255,240,205));tx(d,384,1000,'1929',F('b',34),(74,26,18));velho(im,1.2).save(OUT+'/cartaz29.jpg',quality=88)
# quadro do corredor: foto da fabrica. NAO mostrar a guia nem ligar ninguem a voz do passeio (segredo da historia)
r=ImageOps.colorize(ImageOps.grayscale(Image.open('jogo/assets/telas/menu30.jpg').convert('RGB')),(34,24,16),(226,204,160));w_,h_=r.size;k=h_*768/950;r=r.crop((int(w_*.52-k/2),0,int(w_*.52+k/2),h_)).resize((768,950));q=Image.new('RGB',(768,1060),(196,170,124));q.paste(r,(0,0));d=ImageDraw.Draw(q);tx(d,384,1005,'VISITAS TODOS OS DIAS  •  '+ANO,F('s',34),(60,30,20));velho(q,1.2).save(OUT+'/retrato.jpg',quality=86)
def papel(nome,tit,sub,linhas,rod='',w=720,h=1000,mao=None):
    im=Image.new('RGB',(w,h),(228,208,166));d=ImageDraw.Draw(im);d.rectangle([22,22,w-22,h-22],outline=VIN,width=3);leque(d,w/2,120,56);tx(d,w/2,160,'CHOCCOFUN',F('s',34));d.line([70,190,w-70,190],fill=OUR,width=3)
    tx(d,w/2,240,tit,F('s',36),(50,28,20));tx(d,w/2,284,sub,F('r',21),(110,70,50));y=350
    for l in linhas:
        cur=''
        for p in l.split():
            if d.textlength(cur+' '+p,font=F('r',27))>w-150: d.text((75,y),cur,font=F('r',27),fill=(48,32,24));y+=40;cur=p
            else: cur=(cur+' '+p).strip()
        d.text((75,y),cur,font=F('r',27),fill=(48,32,24));y+=62
    if mao: 
        t=Image.new('RGBA',(w,140),(0,0,0,0));ImageDraw.Draw(t).text((w/2,70),mao,font=F('r',30),fill=(30,40,110,230),anchor='mm');t=t.rotate(4,resample=3);im.paste(t,(0,h-235),t)
    tx(d,w/2,h-62,rod,F('r',18),(120,84,60));velho(im,.8).save(f'{OUT}/{nome}.jpg',quality=86)
papel('mapa','PASSEIO CHOCCOFUN','Folheto de visitação',['Recepção','Peneira de cacau','Chiclete','Prensa de wafer','Cozinha de caramelo','Câmara de menta','Tambor de café'],'Siga sempre a faixa creme',768,1060)
papel('doc_manutencao','ORDEM DE MANUTENÇÃO','17 de julho de '+ANO,['Verificar catraca e luz da entrada.','O painel demora dois segundos para responder. É normal.','Não desligar os circuitos durante a visita.'],'Circuito turístico',mao='Duas batidas depois do motor parar.')
papel('doc_banho','CHUVA DE CHOCOLATE','Instruções da demonstração',['1. Siga o tubo azul até a passarela e abra o abastecimento.','2. Toque a campainha. Todos se juntam no círculo amarelo.','3. Abra o registro debaixo.'],'Setor 02',mao='O pó endurece se molhar. NÃO molhar o pó.')
papel('doc_leilao','TERMO DE VISTORIA','Lote da entrada  •  2027',['Imóvel: antiga fábrica ChoccoFun.','Comprador responsável: dono do lote da entrada.','Tirar fotos do portão e da fachada antes da demolição.'],'Sem autorização para obras',mao='Ver se o portão serve pra garagem!')
# bilhete 0/1 furo
for f in (0,1):
    im=Image.new('RGB',(760,430),(226,204,158));d=ImageDraw.Draw(im);d.rectangle([20,20,740,410],outline=VIN,width=4);d.rectangle([20,20,740,92],fill=VIN);tx(d,380,57,'VISITA GUIADA',F('b',40),(236,214,166));tx(d,380,140,'CHOCCOFUN',F('s',46));leque(d,380,372,96)
    tx(d,380,398,'Guarde até a saída',F('r',18),(90,50,40))
    for i,x in ((1,170),(2,590)):
        d.ellipse([x-46,206,x+46,298],outline=VIN,width=5)
        if i==1 and f: d.ellipse([x-38,214,x+38,290],fill=(8,6,5))
        else: tx(d,x,252,str(i),F('b',40))
    velho(im,.7).save(f'{OUT}/bilhete{f}.jpg',quality=88)
im=Image.new('RGB',(256,256),(222,208,176));d=ImageDraw.Draw(im)
for k in range(11): a=math.radians(210-24*k);d.line([128+96*math.cos(a),128-96*math.sin(a),128+112*math.cos(a),128-112*math.sin(a)],fill=(30,20,16),width=5)
d.arc([24,24,232,232],-54,20,fill=(40,130,80),width=10);tx(d,128,176,'PRESSÃO',F('b',22),(40,24,18));velho(im,.6).save(OUT+'/manometro.jpg',quality=88)
