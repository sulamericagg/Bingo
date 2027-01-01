# Monta as artes do instalador com as imagens que ja existem no jogo. So precisa rodar de novo se a arte do jogo mudar.
# uso: python3 ferramentas/arte.py
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import os
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); J=os.path.join(P,'..','jogo','assets'); S=os.path.join(P,'instalador','arte')
L,A=680,1080; FUNDO=(26,8,10); OURO=(198,146,78)
def titulo(larg):
    "nome do jogo com a mao por cima, recortado das camadas do menu"
    t=Image.new('RGBA',(1400,700),(0,0,0,0)); lo=Image.open(J+'/menu/logo.webp').convert('RGBA')
    d=ImageDraw.Draw(a:=lo.getchannel('A')); d.polygon([(985,460),(985,395),(1120,372),(1215,335),(1236,300),(1236,230),(1260,230),(1260,460)],fill=0); lo.putalpha(a)
    t.alpha_composite(lo,(0,200)); m=Image.open(J+'/menu/mao.webp').convert('RGBA'); w=round(.4785*1672); m=m.resize((w,round(w*m.height/m.width)),Image.LANCZOS); t.alpha_composite(m,(round(.0897*1672),round(.304*941)-240))
    t=t.crop(t.getbbox()); return t.resize((larg,round(larg*t.height/t.width)),Image.LANCZOS)
def moldura(im,esc=True):
    im=im.convert('RGB')
    if esc:
        g=Image.linear_gradient('L').resize((L,A)).point(lambda v:int(max(0,v-120)/135*225)); im=Image.composite(Image.new('RGB',(L,A),(8,2,3)),im,g)
    d=ImageDraw.Draw(im); d.rectangle((L-4,0,L-1,A),fill=(12,3,4)); d.rectangle((L-3,0,L-2,A),fill=OURO); return im
def corta(arq,cx,alt=1.,cy=.5):
    im=Image.open(arq).convert('RGB'); h=im.height*alt; w=h*L/A; x=min(max(0,im.width*cx-w/2),im.width-w); y=min(max(0,im.height*cy-h/2),im.height-h); return im.resize((L,A),Image.LANCZOS,box=(x,y,x+w,y+h))
def noite(im):
    r,g,b=im.split(); f=lambda c,k,y:c.point(lambda v:int(255*k*(v/255)**y)); return Image.merge('RGB',(f(r,.72,1.35),f(g,.6,1.5),f(b,.5,1.7)))
def homem():
    im=Image.new('RGB',(L,A),(0,0,0)); h=Image.open(J+'/menu/homem.jpg').convert('RGB'); k=1000/h.height; h=h.resize((round(h.width*k),1000),Image.LANCZOS); im.paste(h,(L-h.width+70,0))
    g=Image.linear_gradient('L').resize((L,A)).point(lambda v:int(min(1,max(0,v-150)/75)*255)); im=Image.composite(Image.new('RGB',(L,A),(0,0,0)),im,g); im=im.convert('RGBA'); t=titulo(640); im.alpha_composite(t,(16,A-t.height-26)); return moldura(im,False)
if __name__=='__main__':
    os.makedirs(S,exist_ok=True); sv=lambda im,n:im.save(f'{S}/{n}.jpg',quality=90,subsampling=0)
    sv(homem(),'inicio'); sv(moldura(corta(J+'/telas/recepcao27.jpg',.5)),'recepcao'); sv(moldura(corta(J+'/telas/peneira27.jpg',.13)),'peneira'); sv(moldura(noite(corta(J+'/telas/menu27.jpg',.5))),'fachada'); sv(moldura(corta(J+'/telas/menu30.jpg',.5)),'fachada30')
    t=titulo(1200); t.save(os.path.join(P,'app','abertura','titulo.webp'),quality=90)
