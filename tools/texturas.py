"""Prepara as texturas do jogo a partir do material do ChoccoFun.
Saida: <nome>_c.jpg (cor) e <nome>_n.jpg (normal XY em RG + rugosidade em B)."""
import sys,glob,os,numpy as np,cv2
W=sys.argv[1]; OUT=sys.argv[2]
P3=W+'/src/ChoccoFun-03-HUD-Texturas-e-Logos/Texturas/';P6=W+'/src/ChoccoFun-06-Texturas-PBR-Adicionais/PBR/'
rd=lambda p,f=1:cv2.imread(p,f)
def ler(d,s):
    c=rd(d+'/BaseColor.jpg');n=rd(d+'/Normal_GL.png');r=rd(d+'/Roughness.png',0)
    q=lambda a:cv2.resize(a,(s,s),interpolation=cv2.INTER_AREA if a.shape[0]>s else cv2.INTER_CUBIC)
    return q(c).astype(np.float32),q(n),q(r)
def acg(n,s):
    g=lambda k:glob.glob(f'{W}/acg/{n}/*_{k}.jpg')[0]
    q=lambda a:cv2.resize(a,(s,s),interpolation=cv2.INTER_AREA)
    return q(rd(g('Color'))).astype(np.float32),q(rd(g('NormalGL'))),q(rd(g('Roughness'),0))
def grava(nome,c,n,r,q=88):
    n=n.astype(np.float32);nn=np.dstack([np.clip(r,0,255),n[...,1],n[...,2]])  # BGR: B=rug G=ny R=nx
    cv2.imwrite(f'{OUT}/{nome}_c.jpg',np.clip(c,0,255).astype(np.uint8),[1,q]);cv2.imwrite(f'{OUT}/{nome}_n.jpg',nn.astype(np.uint8),[1,90])
def tinta(c,bgr,forca=1.,mask=None):
    l=c.mean(2,keepdims=True);t=l/ (l.mean()+1e-3)*np.array(bgr,np.float32)
    m=forca if mask is None else mask*forca
    return c*(1-m)+t*m
rng=np.random.default_rng(3)
def ruido(s,esc):
    o=np.zeros((s,s),np.float32)
    for k,a in enumerate((.5,.25,.15,.1)):
        n=esc*2**k;g=rng.random((n,n)).astype(np.float32);g=np.pad(g,((0,3),(0,3)),'wrap')
        o+=a*cv2.resize(g,None,fx=s/n,fy=s/n,interpolation=cv2.INTER_CUBIC)[:s,:s]
    return o
c,n,r=ler(P3+'Azulejo-2027',1024);grava('azulejo',c*.93,n,r*.55+18)
# azulejo vinho: so o esmalte muda de cor, rejunte e ferrugem ficam
hsv=cv2.cvtColor(c.astype(np.uint8),cv2.COLOR_BGR2HSV).astype(np.float32)
m=((hsv[...,0]>24)&(hsv[...,0]<105)&(hsv[...,2]>60)).astype(np.float32);m=cv2.GaussianBlur(m,(0,0),1.5)[...,None]
v=tinta(c,(38,24,92),1.,m);grava('azulvinho',v,n,r*.5+16)
c,n,r=ler(P3+'Piso-Terrazzo-2027',1024);l=c.mean(2,keepdims=True)
grava('terrazzo',np.where(l>95,c*1.45,c*np.array([.82,.72,.68]))*1.0,n*.25+np.array([255,128,128])*.75,r*.45+6)
creme=tinta(c,(118,158,186),.88);grava('terracreme',creme,n*.25+np.array([255,128,128])*.75,r*.45+14)
grava('granito',c*np.array([.5,.45,.42]),n*.15+np.array([255,128,128])*.85,r*.25)
for nome,d,s,k,rk in [('vinho',P6+'Maquina-Vinho-Corroida',1024,.95,(.7,0)),('concreto',P6+'Concreto-Umido',1024,.85,(1,0)),('reboco',P6+'Reboco-Descascado',1024,.62,(1,10)),
  ('latao',P6+'Bronze-Patinado',512,1.25,(.55,20)),('ferro',P3+'Metal-Vinho-Oxidado',512,.75,(1,0)),('xadrez',P6+'Piso-Antiderrapante-Aco',512,.9,(.9,0)),
  ('tijolo',P6+'Tijolo-Umido',1024,.8,(1,0)),('cacau',P3+'Cacau-em-po',512,1.25,(1,30)),('borracha',P6+'Borracha-Vedacao',512,1,(1,0)),('chiclete',P6+'Chiclete-Viscoso',512,1,(.5,0))]:
    c,n,r=ler(d,s);grava(nome,c*k,n,r*rk[0]+rk[1])
c,n,r=ler(P6+'Maquina-Vinho-Corroida',1024);h=cv2.cvtColor(c.astype(np.uint8),cv2.COLOR_BGR2HSV)
m=((h[...,0]>160)|(h[...,0]<4)).astype(np.float32);m=cv2.GaussianBlur(m,(0,0),1.2)[...,None]
grava('turquesa',tinta(c,(128,118,28),1.,m),n,r*.7);grava('petroleo',tinta(c,(78,72,34),1.,m),n,r*.8)
grava('vermelho',tinta(c,(22,20,140),1.,m),n,r*.6);grava('amarelo',tinta(c,(20,120,190),1.,m),n,r*.8)
c2,n2,r2=ler(P3+'Embalagem-Papel',512);g=ruido(512,6)[...,None]
grava('marfim',tinta(c2,(150,186,205),1.)*(.72+.45*g),n2,r2*.3+40)
c,n,r=acg('WoodSiding009' if os.path.isdir(W+'/acg/WoodSiding009') and glob.glob(W+'/acg/WoodSiding009/*_Color.jpg') else 'Wood092',512);grava('madeira',tinta(c,(40,66,98),.9),n,r)
c,n,r=acg('Fabric036',512);grava('tecido',c,n,r)
c,n,r=acg('Fabric036',512);grava('juta',tinta(c,(62,104,140),1.)*(.6+.55*ruido(512,5)[...,None]),n,r)
# ruido de sujeira (usado no shader)
s=512;R=np.dstack([ruido(s,4),ruido(s,16),ruido(s,48)]);R=(R-R.min((0,1)))/(R.max((0,1))-R.min((0,1)))
cv2.imwrite(OUT+'/sujeira.jpg',(R*255).astype(np.uint8),[1,88])
# artes
def quad(img,pts,w,h):
    M=cv2.getPerspectiveTransform(np.float32(pts)*4,np.float32([[0,0],[w,0],[w,h],[0,h]]));return cv2.warpPerspective(img,M,(w,h),flags=cv2.INTER_AREA)
A=OUT+'/../art/'
r27=cv2.imread(W+'/art/02-Recepcao-2027.png');r67=cv2.imread(W+'/art/02-Recepcao-1967.png')
mc=quad(r27,[(346,192),(609,253),(609,409),(346,409)],1024,768).astype(np.float32)
lo=cv2.GaussianBlur(mc,(0,0),130);mc=mc*(88/(lo.mean(2,keepdims=True)+12))*np.array([.72,.98,1.12]);cv2.imwrite(A+'mural_cacau.jpg',np.clip(mc,0,255),[1,88])
mh=quad(r27,[(1027,268),(1217,254),(1217,457),(1027,457)],768,768).astype(np.float32);lo=cv2.GaussianBlur(mh,(0,0),130);cv2.imwrite(A+'mural_choco.jpg',np.clip(mh*(88/(lo.mean(2,keepdims=True)+10)),0,255),[1,88])
sol=quad(r67,[(726,198),(935,198),(935,431),(726,431)],1024,1024);cv2.imwrite(A+'sol.jpg',np.clip(sol*np.array([.78,.8,.82]),0,255),[1,90])
le=quad(r67,[(116,254),(220,261),(220,325),(116,322)],512,288);cv2.imwrite(A+'leque.jpg',le,[1,90])
