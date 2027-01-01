"""Materiais da cena final, desenhados aqui nas cores das pranchas da Team Ross: esmalte verde do cofre, couro da maleta e a nota Blackwood.
Cada um tem a versao de 1930 (nova) e a de 2027 (gasta). Cor, normal e altura saem do mesmo mapa de altura.
uso: final_tex.py prancha_da_nota.jpg jogo/assets"""
import sys,cv2,numpy as np
from scipy.spatial import cKDTree
NO,A=sys.argv[1:3];T=1024;yy,xx=np.mgrid[0:T,0:T].astype(np.float32)
def ruido(f,s=0,n=5,k=.55):
    g=np.random.default_rng(s);o=np.zeros((T,T),np.float32);a=1.
    for i in range(n):
        m=min(T,f*2**i);q=np.pad(g.random((m,m)).astype(np.float32),((0,1),(0,1)),'wrap');o+=a*cv2.resize(q,(T+T//m,T+T//m),interpolation=cv2.INTER_CUBIC)[:T,:T];a*=k
    return (o-o.min())/(o.max()-o.min())
def celulas(n,s,torto=0.):   # distancia ate a divisa da celula, em pixels; repete sem emenda
    g=np.random.default_rng(s);p=g.random((n,2))*T;p=np.concatenate([p+[i*T,j*T] for i in (-1,0,1) for j in (-1,0,1)]);X=xx+torto*(ruido(9,s+1)-.5);Y=yy+torto*(ruido(9,s+2)-.5)
    d,_=cKDTree(p).query(np.stack([X,Y],-1).reshape(-1,2),2,workers=2);return ((d[:,1]-d[:,0])/2).reshape(T,T).astype(np.float32)
def grava(nome,c,h,ro,f=1.):
    hb=np.pad(h,8,'wrap');gx=cv2.Sobel(hb,5,1,0,ksize=3)[8:-8,8:-8]/8*f;gy=cv2.Sobel(hb,5,0,1,ksize=3)[8:-8,8:-8]/8*f;l=1/np.sqrt(gx*gx+gy*gy+1)
    w=lambda k,a,q:cv2.imwrite(f'{A}/tex/{nome}_{k}.jpg',np.clip(a,0,255).astype(np.uint8),[1,q]);w('c',c,90);w('n',np.dstack([ro,(gy*l*.5+.5)*255,(-gx*l*.5+.5)*255]),88);h=(h-h.min())/(h.max()-h.min())*255;w('h',h,84);print(nome,c.reshape(-1,3).mean(0).round())
mix=lambda a,b,m:a*(1-m[...,None])+b*m[...,None]
cor=lambda r,g,b:np.array([b,g,r],np.float32)
gr=np.clip(celulas(9000,3)/4.2,0,1);gr=cv2.GaussianBlur(gr,(0,0),.8);ma=ruido(4,11);mb=ruido(7,12);fi=ruido(90,13,3)
# couro novo: marrom avermelhado com manchas de polimento
c=mix(np.ones((T,T,3),np.float32)*cor(66,31,22),cor(112,58,30)*np.ones((T,T,3),np.float32),np.clip((ma-.42)*2.2,0,1)*.75);c*=(.74+.30*gr+.14*(fi-.5))[...,None]
grava('couromala30',c,gr*3+mb*6,92+46*(1-gr)+24*mb,.9)
# couro velho: trinca, po e quina comida
tr=celulas(26,5,90.);tf=celulas(110,6,70.);lar=.7+2.4*np.clip(ruido(5,21)-.42,0,1)*2;tk=np.clip(1-tr/lar,0,1)*(ruido(6,22)>.40);t2=np.clip(1-tf/.9,0,1)*np.clip((ruido(5,23)-.55)*6,0,1);tk=np.maximum(cv2.GaussianBlur(tk.astype(np.float32),(0,0),.8),.7*t2)
c=mix(np.ones((T,T,3),np.float32)*cor(38,27,23),cor(98,44,28)*np.ones((T,T,3),np.float32),np.clip((ma-.50)*3,0,1)*.9);c*=(.72+.32*gr+.2*(fi-.5))[...,None]
po=np.clip((ruido(3,31)-.50)*3.2,0,1)*np.clip((fi-.28)*2.2,0,1)*(1-.45*gr);c=mix(c,cor(128,112,90)*np.ones_like(c),np.clip(po*.9,0,.85));c=mix(c,cor(150,104,76)*np.ones_like(c),np.clip(tk*1.2,0,.8));es=(ruido(130,35,2)>.80)*np.clip((mb-.45)*4,0,1);c=mix(c,cor(146,130,108)*np.ones_like(c),es*.55)
grava('couromala',c,gr*3.2+mb*8-tk*9,150+50*po+30*(1-gr)+40*tk,1.)
# esmalte do cofre
cs=ruido(240,41,2);c=np.ones((T,T,3),np.float32)*cor(17,38,28)*(.92+.16*ma+.05*(cs-.5))[...,None];grava('esmcofre30',c,ruido(70,42,2)*1.1,34+16*mb,.8)
e_=ruido(15,51)+.22*(ruido(46,52)-.5)+.16*(ruido(3,54)-.5);ch=np.clip((e_-.735)*20,0,1);bo=np.clip(1-np.abs(e_-.735)*60,0,1);ri=cv2.GaussianBlur(ruido(200,53,1),(0,0),sigmaX=.9,sigmaY=26);ri=np.clip(((ri-ri.min())/(ri.max()-ri.min())-.60)*4.5,0,1)*np.clip((ma-.35)*2,0,1)
c=np.ones((T,T,3),np.float32)*cor(24,46,38)*(.78+.42*ma+.12*(cs-.5))[...,None];c=mix(c,cor(84,92,80)*np.ones_like(c),ri*.34);c=mix(c,cor(92,54,30)*np.ones_like(c)*(.5+.8*fi)[...,None],ch);c=mix(c,cor(16,22,18)*np.ones_like(c),bo*.5);pt=(cs>.83)*np.clip((mb-.42)*3,0,1);c=mix(c,cor(118,84,52)*np.ones_like(c),pt*.6)
grava('esmcofre',c,-ch*5+fi*ch*4+mb*3,96+50*ma+90*ch,1.)
# nota: frente e verso numa folha so, sem o fundo cinza
a=cv2.imread(NO);f=a[13:437,101:1674];b=a[457:877,101:1674];f,b=[cv2.resize(x,(1024,256),interpolation=cv2.INTER_AREA) for x in (f,b)]
cv2.imwrite(A+'/art/nota.jpg',np.vstack([f,b]),[1,90]);print('nota')
# mostrador do segredo do cofre: preto, riscos de 0 a 100
import math
S=1024;d=np.full((S,S,3),22,np.uint8);P=lambda r,a:(int((S/2+r*math.sin(a))*16),int((S/2-r*math.cos(a))*16))
for i in range(100):
    a=2*math.pi*i/100;g=i%10==0;cv2.line(d,P(492,a),P(412 if g else (440 if i%5==0 else 458),a),(206,222,228),7 if g else 3,cv2.LINE_AA,4)
    if g:
        t=np.zeros((120,160),np.uint8);s=str(i);(w_,h_),_=cv2.getTextSize(s,cv2.FONT_HERSHEY_DUPLEX,1.9,4);cv2.putText(t,s,((160-w_)//2,(120+h_)//2),cv2.FONT_HERSHEY_DUPLEX,1.9,255,4,cv2.LINE_AA);M=cv2.getRotationMatrix2D((80,60),-math.degrees(a),1);M[:,2]+=[S/2+356*math.sin(a)-80,S/2-356*math.cos(a)-60];k=cv2.warpAffine(t,M,(S,S))[...,None]/255.;d=(d*(1-k)+np.array([206,222,228])*k).astype(np.uint8)
cv2.imwrite(A+'/art/segredo_disco.jpg',cv2.resize(d,(512,512),interpolation=cv2.INTER_AREA),[1,90]);print('disco')
# cano do gel: galvanizado novo e, em 2027, tinta cinza craquelada soltando com ferrugem por baixo
fl=celulas(520,61,60.);fb=celulas(70,62,80.);c=np.ones((T,T,3),np.float32)*cor(112,117,116)*(.86+.2*ma+.12*(cs-.5))[...,None];grava('canogel30',c,fl*.12+mb*3,92+40*ma,.8)
e_=ruido(7,63)+.20*(ruido(40,64)-.5);nu=np.clip((e_-.60)*14,0,1);lim=.8+5.0*np.clip(e_-.44,0,1)*2;tk=np.clip(1-fl/lim,0,1)*np.clip((ruido(5,65)-.30)*5,0,1);tk=np.maximum(tk,np.clip(1-fb/1.6,0,1)*.9);tk=cv2.GaussianBlur(tk,(0,0),.7)
c=np.ones((T,T,3),np.float32)*cor(88,93,90)*(.66+.50*ma+.20*(fi-.5))[...,None];c=mix(c,cor(150,148,132)*np.ones_like(c),np.clip((ruido(44,66)-.60)*5,0,1)*.45);fr_=np.ones((T,T,3),np.float32)*cor(104,58,32)*(.45+.95*fi)[...,None];c=mix(c,fr_,nu);c=mix(c,cor(40,30,24)*np.ones_like(c),np.clip(tk*1.1,0,1)*.9);hl=cv2.GaussianBlur(tk,(0,0),5)*(1-tk);c=mix(c,fr_,np.clip(hl*1.5,0,.6))
grava('canogel',c,(1-nu)*6+fl.clip(0,5)*.5-tk*4+nu*fi*3,120+70*nu+30*ma,1.)
