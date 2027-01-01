# Prepara as imagens do site a partir das artes do jogo e de fotos tiradas dentro do jogo.
# uso: python3 ferramentas/imagens.py PASTA_DAS_FOTOS   (sem a pasta, refaz so as artes)
import os,sys,shutil
from PIL import Image
A=os.path.dirname(os.path.abspath(__file__)); S=os.path.join(A,'..'); R=os.path.join(S,'..'); J=os.path.join(R,'jogo','assets'); I=os.path.join(S,'img'); os.makedirs(I,exist_ok=True)
sys.path.insert(0,os.path.join(R,'pc','ferramentas')); sys.dont_write_bytecode=True
from arte import titulo
def sv(im,n,q=82): im.save(os.path.join(I,n+'.webp'),quality=q,method=6)
ab=lambda p:Image.open(os.path.join(J,p)).convert('RGB')
sv(ab('menu/homem.jpg'),'homem',88); titulo(1200).save(os.path.join(I,'titulo.webp'),quality=88,method=6); titulo(640).save(os.path.join(I,'titulo-p.webp'),quality=86,method=6)
for a,n in (('menu27','fachada-2027'),('menu30','fachada-camera')):
    im=ab('telas/'+a+'.jpg').crop((0,0,1920,1080)); sv(im,n,80); sv(im.resize((1100,619),Image.LANCZOS),n+'-p',80)
ab('art/esm_fechado.jpg').crop((0,0,768,384)).save(os.path.join(I,'fechado.webp'),quality=84)
t=ab('menu/titulo.jpg'); h=round(1672*630/1200); t.crop((0,941-h,1672,941)).resize((1200,630),Image.LANCZOS).save(os.path.join(I,'compartilhar.jpg'),quality=88)
for n in ('app.ico','app180.png','app192.png','app512.png'): shutil.copyfile(os.path.join(J,'icones',n),os.path.join(S,'favicon.ico') if n=='app.ico' else os.path.join(I,n))
for n in ('limelight','barlow400','barlow600'): shutil.copyfile(os.path.join(J,'fontes',n+'.woff2'),os.path.join(S,'fontes',n+'.woff2'))
if len(sys.argv)>1:
    F=sys.argv[1]
    for a,n in (('rec_luz','recepcao'),('cor1','torrefacao'),('pen2','registro'),('bicho','cacau'),('2b_1','goma'),('2b_2','esteira')):
        im=Image.open(f'{F}/{a}.png').convert('RGB'); sv(im,'cena-'+n,82); sv(im.resize((800,450),Image.LANCZOS),'cena-'+n+'-p',80)
    for a,n in (('d_c0','celular'),('d_c1','teclado'),('d_c2','xbox'),('d_c3','playstation')): sv(Image.open(f'{F}/{a}.png').convert('RGB'),'controle-'+n,86)
