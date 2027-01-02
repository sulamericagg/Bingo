"""Materiais da fachada conforme a foto do dono (2027). Poly Haven CC0: mossy_cobblestone, concrete_wall_008, rusty_metal_02, leafy_grass.
uso: entrada_foto.py PASTA_BAIXADA"""
import os,sys,numpy as np,cv2
J=os.path.dirname(os.path.abspath(__file__))+'/../jogo/assets/';E_=sys.argv[1];N=1024;rng=np.random.default_rng(67)
def lisa(s,n=N,sy=None):
    a=np.pad(rng.random((n,n)).astype(np.float32),n//2,'wrap');a=cv2.GaussianBlur(a,(0,0),s,sigmaY=sy or s)[n//2:-(n//2),n//2:-(n//2)];return (a-a.min())/(a.max()-a.min())
def nivel(a,p0,p1): x,y=np.percentile(a,(p0,p1));return np.clip((a-x)/(y-x),0,1)
def sal(n,rgb,alt,rug,f=3.,q=88):
    gx=(np.roll(alt,-1,1)-np.roll(alt,1,1))*f;gy=(np.roll(alt,1,0)-np.roll(alt,-1,0))*f;l=np.sqrt(gx*gx+gy*gy+1);nx,ny=(-gx/l*.5+.5)*255,(-gy/l*.5+.5)*255
    for s,i in (('c',np.clip(rgb,0,255)[...,::-1]),('n',np.dstack([np.clip(rug,0,255),ny,nx])),('h',np.clip(alt,0,1)*255)): cv2.imwrite(f'{J}tex/{n}_{s}.jpg',i.astype(np.uint8),[1,q])
rd=lambda k:cv2.resize(cv2.imread(f'{E_}/{k}.jpg'),(N,N),interpolation=cv2.INTER_AREA)[...,::-1].astype(np.float32)
C=lambda *c:np.array(c,np.float32)
mix=lambda a,b,k:a*(1-k[...,None])+b*k[...,None]
def azulejo(nome,cor,q,falta,lasca,suj,branco,tons=.20,rej=(158,130,116)):
    """pecas soltas: cada uma com tom, altura e inclinacao; junta fina; lascas, pecas que cairam e sujeira escorrida"""
    t=N/q;y,x=np.mgrid[0:N,0:N].astype(np.float32);jx=(lisa(70)-.5)*5;jy=(lisa(70)-.5)*5;X=(x+jx)%N;Y=(y+jy)%N;j=(Y/t).astype(int)%q
    des=(rng.random(q)*.0+np.where(rng.random(q)<.30,.5,0))[j]*t;I=(((X+des)%N)/t).astype(int)%q;u=((X+des)%N)%t;v=Y%t
    w=rng.uniform(.9,1.7,(q,q))[j,I];g=rng.uniform(-1,1,(q,q))[j,I]*.7;u2=u+g*(v/t-.5);d=np.minimum(np.minimum(u2,t-u2),np.minimum(v,t-v))-w+(lisa(2.2)-.5)*2.2
    peca=np.clip(d/1.6,0,1);bis=np.clip(d/5.,0,1)**.5;tom=rng.normal(1,tons,(q,q)).clip(.48,1.55);h=rng.uniform(-1,1,(q,q,3))*C(.05,.03,.04);base=C(*cor)*(tom[...,None]+h)[j,I]
    base=base*(.80+.40*lisa(9))[...,None]*(1-.20*(1-bis))[...,None];mancha=lisa(3);base*=(.90+.20*mancha)[...,None]
    fa=rng.random((q,q))<falta;k0=rng.random((q,q))<lasca;ca=rng.integers(0,4,(q,q));la=lambda a,b:np.hypot(a,b);cu=np.choose(ca[j,I],[la(u,v),la(t-u,v),la(u,t-v),la(t-u,t-v)]);lk=np.clip((rng.uniform(.10,.45,(q,q))[j,I]*t+(lisa(3)-.5)*12-cu)/1.5,0,1)*k0[j,I]
    arg=mix(C(150,138,120)*(.62+.5*lisa(4))[...,None],C(88,76,62)[None,None]*np.ones((N,N,1),np.float32),nivel(lisa(22),40,95)*.7)
    junta=C(*rej)*(.45+.62*lisa(5))[...,None];o=mix(junta,base,peca);ab=np.clip(np.maximum(fa[j,I]*np.clip((d+2)/2,0,1),lk),0,1);o=mix(o,arg,ab)
    es=lisa(3.2,sy=90)*.6+lisa(9,sy=130)*.4;es=nivel(es,62,99)*nivel(lisa(60),20,80);o=mix(o,o*C(.38,.34,.32),es*suj)   # escorrido escuro
    br=nivel(lisa(2.0,sy=60),90,99.7)*nivel(lisa(80),62,90);o=mix(o,C(196,186,178)[None,None]*np.ones((N,N,1),np.float32),br*branco)   # eflorescencia
    pt=nivel(lisa(1.2),98.9,99.8)*peca;o=mix(o,C(176,160,142)[None,None]*np.ones((N,N,1),np.float32),pt*.75)
    alt=(.30+.42*bis*peca+.10*(rng.random((q,q))[j,I]-.5))*(1-ab)+ab*(.16+.10*lisa(3));tilt=((u/t-.5)*rng.uniform(-1,1,(q,q))[j,I]+(v/t-.5)*rng.uniform(-1,1,(q,q))[j,I])*.16*peca*(1-ab)
    sal(nome,o,alt+tilt,mix(np.full((N,N,1),205,np.float32),(70+46*lisa(7)+60*es)[...,None],peca*(1-ab))[...,0],2.6)
azulejo('azvinho27',(60,22,23),14,.008,.06,.8,.6,.13);azulejo('azverde27',(84,106,70),8,.006,.07,.65,.10,.10,(64,62,48))
# ferro velho: marrom escuro com laranja so nas bordas das crostas
F=rd('rusty_metal_02_diff');l=F.mean(2)/255;a,b=lisa(18),lisa(4);k=nivel(a*.6+b*.4,45,97);ru=mix(C(66,38,26)*(.6+.7*b)[...,None],C(112,60,32)*(.7+.5*lisa(2.))[...,None],k*.75);k2=nivel(lisa(12)*.6+lisa(2.5)*.4,80,99.5);ru=mix(ru,C(150,142,132)*(.7+.4*b)[...,None],k2*.45)
sal('ferroesc',ru,.3+.4*b*k+.12*lisa(1.6),200-30*k2,3.2)
# chapa do portao: pintura cinza azulada que descasca da borda para dentro; uma imagem por painel (0..1)
y,x=np.mgrid[0:N,0:N].astype(np.float32)/N;b0=np.minimum(np.minimum(x,1-x)*2.0,np.minimum(y*3.2,(1-y)*1.15));fi=lisa(2.2,sy=40)*.55+lisa(7,sy=26)*.45;n1=lisa(26)*.5+lisa(6)*.3+lisa(2)*.2
campo=n1*.66+fi*.56+np.exp(-b0*6.5)*.50+np.exp(-(1-y)*4.2)*.26;campo+=np.clip((nivel(lisa(7,sy=16)*.55+lisa(2,sy=5)*.45,88,99.8)-.25),0,1)*.9;fu=np.clip((campo-.78)*9,0,1);halo=np.clip((campo-.69)*6,0,1)*(1-fu)
pin=C(80,86,91)*(.76+.34*lisa(40))[...,None]*(.94+.12*lisa(3))[...,None];pin=mix(pin,C(150,140,118)[None,None]*np.ones((N,N,1),np.float32),nivel(lisa(30)*.5+(y*.9),72,99)*.42);ferr=mix(C(70,40,27)*(.6+.75*lisa(4))[...,None],C(118,66,36)*(.7+.5*lisa(2))[...,None],nivel(lisa(10),45,95)*.7)
o=mix(pin,C(138,98,66)[None,None]*np.ones((N,N,1),np.float32),halo*.55);o=mix(o,ferr,fu);e2=nivel(lisa(2.2,sy=70),78,99)*.42;o=mix(o,C(84,50,34)[None,None]*np.ones((N,N,1),np.float32),e2*(1-fu))
sal('chapa27',o,.55-.28*fu+.10*fu*lisa(2)+.05*lisa(60),120+90*fu,3.4)
# porta pequena: verde palido com a mesma ferrugem
pv=C(122,134,96)*(.82+.32*lisa(40))[...,None]*(.94+.12*lisa(3))[...,None];fu2=np.clip((np.clip((nivel(lisa(6,sy=12)*.55+lisa(2)*.45,91,99.8)-.25),0,1)*.9+n1*.62+fi*.50+np.exp(-b0*9)*.38+np.exp(-(1-y)*5)*.34-.80)*9,0,1);o=mix(pv,C(128,98,62)[None,None]*np.ones((N,N,1),np.float32),np.clip((n1*.6+fi*.5-.62)*5,0,1)*.5*(1-fu2));o=mix(o,ferr,fu2);sal('porta27',o,.55-.25*fu2+.1*fu2*lisa(2),110+95*fu2,3.)
# cobre esverdeado com ferrugem em volta
k=nivel(lisa(22)*.55+lisa(5)*.45,56,84);o=mix(C(74,116,104)*(.72+.5*lisa(8))[...,None],C(112,62,38)*(.65+.6*lisa(3))[...,None],k);o=mix(o,C(150,178,158)[None,None]*np.ones((N,N,1),np.float32),nivel(lisa(3),90,99.5)*.5);sal('cobre27',o,.5-.18*k+.08*lisa(3),130+70*k,2.6)
# concreto das cimalhas: bege sujo, manchas pretas, liquen e quina comida
c=rd('concrete_wall_008_diff');c=c.mean(2,keepdims=True)*.5+c*.5;c=c*C(1.10,1.03,.94)*1.02;m=nivel(lisa(34)*.55+lisa(9)*.25+lisa(3,sy=60)*.30,40,99)**1.3;o=mix(c*C(.86,.89,.95)*(.72+.5*lisa(5))[...,None]*(.86+.28*lisa(1.3))[...,None],C(50,43,35)[None,None]*np.ones((N,N,1),np.float32),m*.72);o=mix(o,C(128,88,54)[None,None]*np.ones((N,N,1),np.float32),nivel(lisa(18)*.6+lisa(3)*.4,80,99.8)*.42);o=mix(o,C(98,102,54)[None,None]*np.ones((N,N,1),np.float32),nivel(lisa(20)*.6+lisa(2.4)*.4,80,99.8)*.5)
fe=np.abs(lisa(30)-.5+.16*(lisa(6)-.5));fe=np.clip(1-fe/.006,0,1)*nivel(lisa(50),40,75);o=mix(o,C(30,26,22)[None,None]*np.ones((N,N,1),np.float32),fe*.8);sal('concreto27',o,.5+.2*lisa(3)-.22*m-.35*fe,205+20*m,3.)
# paralelepipedo: pedra cinza rosada, junta estreita com terra e pouco musgo
c=rd('mossy_cobblestone_diff');g=c.mean(2);verde=np.clip((c[...,1]-np.maximum(c[...,0],c[...,2])-2)/22,0,1);o=(g[...,None]*.58+c*.42)*C(1.24,1.17,1.10);o=mix(o,mix(C(74,62,48)[None,None]*np.ones((N,N,1),np.float32),C(88,92,46)[None,None]*np.ones((N,N,1),np.float32),nivel(lisa(30),55,85)),verde);o*=(.84+.30*lisa(40))[...,None];fo=nivel(lisa(3.0),95.5,98.6);o=mix(o,C(146,92,48)*(.6+.7*lisa(2))[...,None],fo*.7)
for s,i in (('c',o[...,::-1]),('h',rd('mossy_cobblestone_disp')),): cv2.imwrite(f'{J}tex/paralelo_{s}.jpg',np.clip(i,0,255).astype(np.uint8),[1,88])
n=rd('mossy_cobblestone_nor_gl');r=rd('mossy_cobblestone_rough')[...,0];cv2.imwrite(f'{J}tex/paralelo_n.jpg',np.clip(np.dstack([r,n[...,1],n[...,0]]),0,255).astype(np.uint8),[1,86])
# terra com grama seca
c=rd('leafy_grass_diff');l=c.mean(2,keepdims=True);o=(l*.4+c*.6)*C(1.0,1.03,.72)*.98;o=mix(o,C(96,104,48)*(.5+.9*lisa(1.6))[...,None],nivel(lisa(26)*.6+lisa(4)*.4,35,85)*.55);n=rd('leafy_grass_nor_gl');r=rd('leafy_grass_rough')[...,0]
cv2.imwrite(f'{J}tex/grama27_c.jpg',np.clip(o,0,255).astype(np.uint8)[...,::-1],[1,87]);cv2.imwrite(f'{J}tex/grama27_n.jpg',np.clip(np.dstack([r,n[...,1],n[...,0]]),0,255).astype(np.uint8),[1,86]);cv2.imwrite(f'{J}tex/grama27_h.jpg',rd('leafy_grass_disp').astype(np.uint8),[1,80])
# vidro velho de dia: cinza azulado com po, trincas
v=lisa(3.2,sy=55)*.5+lisa(24)*.5;o=C(42,50,58)*(.50+.80*v)[...,None];o=mix(o,C(150,148,138)[None,None]*np.ones((N,N,1),np.float32),nivel(lisa(5)*.5+lisa(1.5)*.5,80,99.5)*.5);sal('vidro27',o,.5+.03*lisa(20),40+150*v,1.)
k=nivel(lisa(14)*.6+lisa(3)*.4,55,98);o=mix(C(150,104,42)*(.78+.4*lisa(24))[...,None],C(74,56,32)*(.7+.5*lisa(4))[...,None],k*.5);o=mix(o,C(96,128,96)[None,None]*np.ones((N,N,1),np.float32),nivel(lisa(18)*.6+lisa(3)*.4,88,99.7)*.5);sal('latao27',o,.4+.1*lisa(4),78+90*k,1.6)
# lata esmaltada creme, prata do carro, amarelo gasto
k=nivel(lisa(9)*.6+lisa(2)*.4,82,97);o=mix(C(206,196,170)*(.85+.25*lisa(20))[...,None],C(112,62,34)*(.7+.5*lisa(3))[...,None],k);sal('esmalte27',o,.5-.15*k,90+110*k,2.)
p=nivel(lisa(30)*.5+lisa(3,sy=40)*.5,45,98);o=mix(C(86,89,92)*(.92+.14*lisa(60))[...,None],C(92,80,66)[None,None]*np.ones((N,N,1),np.float32),p*.55);o=mix(o,C(214,212,206)[None,None]*np.ones((N,N,1),np.float32),nivel(lisa(1.4),99.2,99.9)*.6);sal('prata27',o,np.full((N,N),.5),84+110*p,1.)
k=nivel(lisa(2.2,sy=34)*.6+lisa(6)*.4,58,92);o=mix(C(196,146,30)*(.8+.3*lisa(16))[...,None],C(112,88,62)*(.6+.6*lisa(2,sy=40))[...,None],k);sal('amarelo27',o,.5-.15*k+.1*lisa(1.5,sy=40),170+40*k,2.4)
print('ok')
# madeira velha do poste e corda laranja
v=lisa(1.6,sy=70)*.55+lisa(5,sy=110)*.45;ra=nivel(lisa(1.3,sy=60),90,99.5);o=C(112,96,80)*(.45+.95*v)[...,None];o=mix(o,C(40,32,26)[None,None]*np.ones((N,N,1),np.float32),ra*.85);sal('poste27',o,.5+.3*v-.35*ra,205+20*v,3.)
o=C(206,92,34)*(.6+.6*lisa(2))[...,None];sal('corda27',o,lisa(2)*.4,np.full((N,N),190.),1.,70)
# letreiro: mesma arte com desgaste leve, trinca fina na tinta creme; aneis internos das letras para o relevo abaulado
import json
from PIL import Image
L=np.array(Image.open(J+'art/logo.webp').convert('RGBA'));h,w=L.shape[:2];bg=cv2.inpaint(L[...,:3],(L[...,3]<250).astype(np.uint8),5,cv2.INPAINT_TELEA).astype(np.float32);rs=lambda a:cv2.resize(a,(w,h),interpolation=cv2.INTER_CUBIC)[...,None]
cr=rs(np.clip(1-np.abs(lisa(16)-.5+.25*(lisa(4)-.5))/.007,0,1)*nivel(lisa(40),30,70));claro=np.clip((bg[...,1:2]-110)/60,0,1);o=bg*(.90+.16*rs(lisa(30)))*C(.98,.94,.88);o=o*(1-cr*.45*claro);po=rs(nivel(lisa(12)*.6+lisa(2)*.4,86,99.7));o=o*(1-po*.45)+C(112,84,60)*po*.45
vm=np.clip((o[...,0:1]-1.7*np.maximum(o[...,1:2],o[...,2:3]))/60,0,1);o=o*(1-vm*.46)*C(.76,.74,.80)
Image.fromarray(np.clip(o,0,255).astype(np.uint8)).resize((2048,880),Image.LANCZOS).save(J+'art/letreiro27.jpg',quality=88)
D=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/arte/letreiro.json'));W2,H2=2048,int(2048/D['r']);m=np.zeros((H2,W2),np.uint8);pt=lambda q:np.array([[p[0]*W2,(1-p[1])*H2] for p in q['p']],np.int32)
for q in D['letras']: cv2.fillPoly(m,[pt(q)],0 if q['furo'] else 255)
dt=cv2.GaussianBlur(cv2.distanceTransform(m,cv2.DIST_L2,5),(0,0),1.5);an=[]
for d in (5,13,24):
    for q in cv2.findContours((dt>d).astype(np.uint8),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)[0]:
        if len(q)>40: q=cv2.approxPolyDP(q,1.6,True)[:,0];an.append(dict(d=d,p=[[round(float(x/W2),5),round(float(1-y/H2),5)] for x,y in q]))
json.dump(an,open(os.path.dirname(os.path.abspath(__file__))+'/arte/letreiro_aneis.json','w'));print('aneis',len(an),sum(len(q['p']) for q in an))
