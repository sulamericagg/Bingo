"""Piso xadrez encerado, azulejo creme, marmore da escada, tapete, embalagens e placa da entrada.
 texturas2.py <pasta mármores ambientCG> <imagem das embalagens> <saida tex> <saida art>"""
import sys,glob,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
AC,EMB,TX,AR=sys.argv[1:5];rng=np.random.default_rng(5)
def ruido(s,esc,oct=4):
    o=np.zeros((s,s),np.float32);a=.5
    for k in range(oct):
        n=esc*2**k;g=rng.random((n,n)).astype(np.float32);g=np.pad(g,((0,3),(0,3)),'wrap');o+=a*cv2.resize(g,None,fx=s/n,fy=s/n,interpolation=cv2.INTER_CUBIC)[:s,:s];a*=.5
    return (o-o.min())/(o.max()-o.min())
def pbr(n,s):
    g=lambda k,f=1:cv2.resize(cv2.imread(glob.glob(f'{AC}/{n}/*_{k}.jpg')[0],f),(s,s),interpolation=cv2.INTER_AREA).astype(np.float32)
    return g('Color'),g('Roughness',0)
def normal(h,f):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*f;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*f;l=np.sqrt(dx*dx+dy*dy+1);return -dx/l,-dy/l
def grava(nome,c,nx,ny,r,q=90):
    cv2.imwrite(f'{TX}/{nome}_c.jpg',np.clip(c,0,255).astype(np.uint8),[1,q]);cv2.imwrite(f'{TX}/{nome}_n.jpg',np.clip(np.dstack([r*255,ny*127.5+127.5,nx*127.5+127.5]),0,255).astype(np.uint8),[1,92])
S=1024;N=4;c1,_=pbr('M020',S);c2,_=pbr('M016',S)
l2=c2.mean(2,keepdims=True)/255;creme=c1*np.array([.86,1.0,1.06]);verde=np.array([92,122,104.])*(.80+1.15*l2)       # BGR
y,x=np.mgrid[0:S,0:S];t=S//N;ix,iy=x//t,y//t;m=((ix+iy)%2)[...,None];cor=creme*(1-m)+verde*m
ton=rng.uniform(.88,1.06,(N,N))[iy,ix][...,None];cor*=ton
fx=np.minimum(x%t,t-1-x%t);fy=np.minimum(y%t,t-1-y%t);bd=np.minimum(fx,fy).astype(np.float32);w=ruido(S,40,3)*3
junta=np.clip((3.2-bd+(w-1.5)*.5)/2,0,1);lasca=((bd<16)&(ruido(S,26,3)>.70)&(ruido(S,7,2)>.5)).astype(np.float32);lasca=cv2.GaussianBlur(lasca,(0,0),1.1)
suj=ruido(S,3,6);pe=np.clip((ruido(S,9,5)-.56)*4,0,1);enc=np.exp(-bd/16.)
cor=cor*(1-.55*junta[...,None])*(1-.30*enc[...,None]*(.4+suj[...,None]));cor=cor*(1-lasca[...,None]*.8)+np.array([52,66,84.])*lasca[...,None]*.8
risco=np.zeros((S,S),np.float32)
for _ in range(90):
    a=rng.uniform(0,6.28);p=rng.uniform(0,S,2);L=rng.uniform(20,160);cv2.line(risco,tuple(int(v) for v in p),(int(p[0]+L*np.cos(a)),int(p[1]+L*np.sin(a))),float(rng.uniform(.2,.7)),1,cv2.LINE_AA)
po=np.array([96,120,138.]);k=(.05+.26*pe)[...,None];cor=cor*(1-k)+po*k;cor*=1-.10*risco[...,None]
r=.17+.06*ruido(S,20,3)+.30*pe+.45*junta+.45*lasca+.10*risco+.10*enc
h=-junta*1.0-lasca*1.3;nx,ny=normal(cv2.GaussianBlur(h,(0,0),.8),1.1);ti=rng.normal(0,.010,(2,N,N));ond=ruido(S,5,2);ox,oy=normal(ond,1.2);nx+=ti[0][iy,ix]+ox*.35;ny+=ti[1][iy,ix]+oy*.35
for n in ('pisoxadrez','pisoalto'): grava(n,cor,nx,ny,np.clip(r,.1,1))
# marmore claro da escada e tampo escuro do balcao
g=ruido(S,6,5);c,_=pbr('M020',S);grava('marmore',c*np.array([.80,.93,1.0])*(.72+.38*g[...,None]),nx*0,ny*0,.24+.25*pe)
c,_=pbr('M006',S);grava('tampo',c*np.array([.75,.85,1.15])*.9+np.array([10,12,22]),nx*0,ny*0,.14+.16*pe)
# terrazzo escuro encerado: lascas de pedra de varios tamanhos numa massa quase preta
base=np.zeros((S,S,3),np.float32)+np.array([19,21,27.]);base*=(.75+.5*ruido(S,8,5))[...,None]
def lascas(base,n,r0,r1,cores):
    for _ in range(n):
        p=rng.uniform(0,S,2);r_=rng.uniform(r0,r1);k=rng.integers(4,7);an=np.sort(rng.uniform(0,6.28,k));pt=np.stack([p[0]+r_*np.cos(an)*rng.uniform(.6,1.2,k),p[1]+r_*np.sin(an)*rng.uniform(.6,1.2,k)],1);co=np.array(cores[rng.integers(len(cores))])*rng.uniform(.7,1.15)
        for ox_ in (0,-S,S):
            for oy_ in (0,-S,S):
                q_=pt+[ox_,oy_]
                if q_.max(0).min()>-8 and q_.min(0).max()<S+8: cv2.fillPoly(base,[np.int32(q_*8)],co.tolist(),cv2.LINE_AA,3)
PED=[(58,78,98),(40,50,62),(92,112,128),(30,38,70),(62,66,70),(34,44,50)]
esc=base.copy();lascas(esc,5200,1.2,3.2,PED);lascas(esc,520,3,6.5,PED);cla=np.zeros((S,S,3),np.float32)+np.array([104,142,168.]);cla*=(.85+.25*ruido(S,8,5))[...,None];lascas(cla,5200,1.2,3.4,[(82,116,140),(122,160,184),(60,82,104),(70,100,130)]);lascas(cla,420,3,7,[(82,116,140),(122,160,184),(56,76,98)])
pz=np.clip((ruido(S,4,6)-.55)*3.4,0,1);rt=.13+.05*ruido(S,18,3)+.34*pz+.08*risco
for nm,cc in (('terrazzo',esc),('terrazzoalto',esc),('terracreme',cla)):
    k=(.02+.16*pz)[...,None];grava(nm,cc*(1-k)+np.array([70,84,96.])*k,ox*.30,oy*.30,np.clip(rt+(.05 if nm=='terracreme' else 0),.08,1))
for nm,co in (('folha',(44,104,66)),('folhaseca',(40,84,128))): g=ruido(256,6,4)[...,None];cv2.imwrite(f'{TX}/{nm}_c.jpg',np.clip(np.array(co)*(.5+.8*g),0,255).astype(np.uint8));cv2.imwrite(f'{TX}/{nm}_n.jpg',np.full((256,256,3),(120,128,128),np.uint8))
# azulejo creme: mesmo relevo do verde, esmalte trocado
a=cv2.imread(TX+'/azulejo_c.jpg').astype(np.float32);hsv=cv2.cvtColor(a.astype(np.uint8),cv2.COLOR_BGR2HSV);M=((hsv[...,0]>22)&(hsv[...,0]<105)&(hsv[...,2]>55)).astype(np.float32);M=cv2.GaussianBlur(M,(0,0),1.5)[...,None]
lu=a.mean(2,keepdims=True);med=(lu*M).sum()/M.sum();cr=(lu/med)**.75*np.array([150,182,198.]);an=cv2.imread(TX+'/azulejo_n.jpg');cv2.imwrite(TX+'/azulcreme_c.jpg',np.clip(a*(1-M)+cr*M,0,255).astype(np.uint8),[1,90]);cv2.imwrite(TX+'/azulcreme_n.jpg',an,[1,92])
# azulejo verde mais sobrio
ve=(lu/med)**.8*np.array([84,112,88.]);cv2.imwrite(TX+'/azulverde_c.jpg',np.clip(a*(1-M)+ve*M,0,255).astype(np.uint8),[1,90]);cv2.imwrite(TX+'/azulverde_n.jpg',an,[1,92])
# tapete
f=cv2.imread(TX+'/tecido_c.jpg').astype(np.float32);f=cv2.resize(f,(512,512));lf=f.mean(2,keepdims=True);lf/=lf.mean();u=np.abs(np.linspace(-1,1,512))[None,:,None];tap=lf*np.array([22,20,92.]);ou=((u>.80)&(u<.86)|(u>.90)&(u<.92)).astype(np.float32);tap=tap*(1-ou)+lf*np.array([52,104,142.])*ou;g=ruido(512,5,5)[...,None];tap=tap*(.6+.5*g)+np.array([70,86,98])*.22*g
cv2.imwrite(TX+'/tapete_c.jpg',np.clip(tap,0,255).astype(np.uint8),[1,90]);fn=cv2.resize(cv2.imread(TX+'/tecido_n.jpg'),(512,512));fn[...,0]=225;cv2.imwrite(TX+'/tapete_n.jpg',fn,[1,92])
# embalagens enviadas: frentes num atlas 2x2 + goma
e=Image.open(EMB).convert('RGB');A=Image.new('RGB',(1024,1024))
for (x0,y0,x1,y1),(cx,cy,cw,ch) in [((88,48,424,300),(0,0,512,384)),((851,56,1163,298),(512,0,512,384)),((772,353,1153,568),(0,384,512,288)),((1018,624,1262,980),(512,384,352,512)),((40,384,364,562),(0,672,512,288))]: A.paste(e.crop((x0,y0,x1,y1)).resize((cw,ch),Image.LANCZOS),(cx,cy))
A.save(AR+'/caixas.jpg',quality=90)
# placa da entrada
import io
from fontTools.ttLib import TTFont
b=io.BytesIO();ft=TTFont(TX+'/../fontes/limelight.woff2');ft.flavor=None;ft.save(b);F=lambda s:(b.seek(0),ImageFont.truetype(b,s))[1]
p=Image.new('RGB',(1024,256),(70,18,22));d=ImageDraw.Draw(p);d.rectangle((14,14,1009,241),outline=(206,158,88),width=6);d.rectangle((28,28,995,227),outline=(206,158,88),width=2)
d.text((512,104),'Entrada de visitantes',font=F(82),fill=(240,214,160),anchor='mm');d.text((512,186),'Retire seu bilhete no balcão',font=F(38),fill=(214,178,116),anchor='mm')
q=np.asarray(p).astype(np.float32);g=cv2.resize(ruido(1024,6,6),(1024,256))[...,None];q=q*(.62+.5*g)+np.array([60,48,36])*.18*(1-g);Image.fromarray(np.clip(q,0,255).astype(np.uint8)).save(AR+'/placa_entrada.jpg',quality=90)
