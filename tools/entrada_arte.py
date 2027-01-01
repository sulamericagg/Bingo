"""Entrada da fabrica: texturas (Poly Haven, CC0), letreiro com contornos para virar 3D, capim, vidro sujo, carro e papeis.
uso: entrada_arte.py PASTA_BAIXADA PASTA_PREVIAS   (PREVIAS tem i_Image_0.001.png e i_Image_3.png, as folhas do mato.glb)"""
import os,sys,json,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
D=os.path.dirname(os.path.abspath(__file__));J=D+'/../jogo/assets/';E_,PV=sys.argv[1:3];rng=np.random.default_rng(30);N=1024
def lisa(s,n=N): a=np.pad(rng.random((n,n)).astype(np.float32),n//4,'wrap');a=cv2.GaussianBlur(a,(0,0),s)[n//4:-(n//4),n//4:-(n//4)];return (a-a.min())/(a.max()-a.min())
def sal(n,s,i,q): cv2.imwrite(f'{J}tex/{n}_{s}.jpg',np.clip(i,0,255).astype(np.uint8),[1,q])
def tex(nome,ph,luz=1.,sat=1.,rug=(1.,0.),mud=None,tinge=None):
    rd=lambda k,f=1:cv2.resize(cv2.imread(f'{E_}/{ph}_{k}.jpg',f),(N,N),interpolation=cv2.INTER_AREA)
    c=rd('diff').astype(np.float32);l=c.mean(2,keepdims=True);c=(l+(c-l)*sat)*luz
    if tinge: c=c*np.array(tinge,np.float32)
    n=rd('nor_gl');r=np.clip(rd('rough',0)*rug[0]+rug[1],0,255).astype(np.float32);h=rd('disp',0).astype(np.float32);a,b=np.percentile(h,(1,99));h=np.clip((h-a)/max(1,b-a)*255,0,255)
    if mud: c,r=mud(c,r)
    sal(nome,'c',c,87);sal(nome,'n',np.dstack([r,n[...,1],n[...,2]]),85);sal(nome,'h',h,80)
def fer(q,esc):   # ferrugem comendo a pintura, com escorrido
    F=cv2.resize(cv2.imread(f'{E_}/rusty_metal_02_diff.jpg'),(N,N)).astype(np.float32);l=F.mean(2,keepdims=True);F=(l*.35+(F-l)*.55+np.array([14,26,44]))*.95;e=cv2.resize(rng.random((5,128)).astype(np.float32),(N,N),interpolation=cv2.INTER_CUBIC);k=np.clip((lisa(34)*.75+lisa(5)*.35+e*.22-q)*5,0,1)[...,None]
    return lambda c,r:(c*esc*(1-k)+F*k,np.clip(r*(1-k[...,0])+215*k[...,0],0,255))
def velha(c,r): l=c.mean(2,keepdims=True);m=lisa(20)[...,None];return (l*.34+(c-l)*.30+np.array([9,19,34]))*(.55+.6*m),np.clip(r*.3+165,0,255)
tex('portaverde','green_metal_rust',1.1,.8,mud=fer(.74,1.));tex('chapazul','blue_metal_plate',1.,.42,(.5,105),mud=fer(.66,1.05));tex('ferrugem','rusty_metal_02',1.,1.,mud=velha);tex('gramado','leafy_grass',.62,.75);tex('asfalto','asphalt_02',.55,.5);tex('casca','pine_bark',.7,.8)
# vidro velho: quase preto, com escorrido e poeira; brilha onde esta limpo
a,b=lisa(40),lisa(7);esc=cv2.resize(rng.random((4,96)).astype(np.float32),(N,N),interpolation=cv2.INTER_CUBIC);su=np.clip(a*.55+b*.25+esc*.35-.22,0,1)[...,None];c=np.array([26,24,17],np.float32)*(1-su)+np.array([84,98,98],np.float32)*su
sal('vidraca','c',c,87);r=40+su[...,0]*190;sal('vidraca','n',np.dstack([r,np.full((N,N),128.),np.full((N,N),128.)]),88);sal('vidraca','h',np.full((N,N),128.),60)
# letreiro: arte envelhecida e dois contornos, o fundo vermelho e as letras creme
L=np.array(Image.open(J+'art/logo.webp').convert('RGBA'));al=L[...,3];rgb=L[...,:3].astype(np.float32);h,w=al.shape
cre=((rgb[...,0]>175)&(rgb[...,1]>135)&(rgb[...,2]>70)&(al>200)).astype(np.uint8)*255;cre=cv2.morphologyEx(cre,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8));cre=cv2.morphologyEx(cre,cv2.MORPH_OPEN,np.ones((9,9),np.uint8))
def cont(m,mi,eps):
    cs,hi=cv2.findContours(m,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE);r=[]
    for k,q in enumerate(cs):
        if cv2.contourArea(q)<mi: continue
        p=q[:,0,:].astype(np.float32);n=len(p);f=np.exp(-.5*(np.arange(-9,10)/3.2)**2);f/=f.sum();p=np.stack([np.convolve(np.r_[p[-9:,i],p[:,i],p[:9,i]],f,'valid') for i in (0,1)],1);p=cv2.approxPolyDP(p[:,None].astype(np.float32),eps,True)[:,0];r.append(dict(furo=int(hi[0][k][3]>=0),p=[[round(float(x/w),5),round(float(1-y/h),5)] for x,y in p]))
    return r
fu=cont((al>127).astype(np.uint8)*255,900,1.1);le=cont(cre,700,.9);print('letreiro',len(fu),len(le),sum(len(q['p']) for q in fu),sum(len(q['p']) for q in le));json.dump(dict(r=w/h,fundo=fu,letras=le),open(D+'/arte/letreiro.json','w'))
bg=cv2.inpaint(L[...,:3],(al<250).astype(np.uint8),5,cv2.INPAINT_TELEA).astype(np.float32);mx=cv2.resize(lisa(26),(w,h));mf=cv2.resize(lisa(5),(w,h));es=cv2.resize(cv2.GaussianBlur(rng.random((18,300)).astype(np.float32),(0,0),1),(w,h),interpolation=cv2.INTER_CUBIC)
d=np.clip((mx*.9+mf*.5-.72)*3.2,0,1)[...,None]*.55+np.clip((es-.52)*2.6,0,1)[...,None]*.35;g=bg.mean(2,keepdims=True);o=(g+(bg-g)*.74)*.80;o=o*(1-d)+np.array([74,52,38],np.float32)*d;fer=np.clip((mf*mx-.40)*9,0,1)[...,None];o=o*(1-fer)+np.array([92,50,26],np.float32)*fer
Image.fromarray(np.clip(o,0,255).astype(np.uint8)).resize((1024,440),Image.LANCZOS).save(J+'art/letreiro.jpg',quality=88)
# capim: 4 touceiras em pe, com a cor puxada para fora da borda
def cel(f,cols,lins,i,j):
    a=np.array(Image.open(f'{PV}/{f}').convert('RGBA'));H_,W_=a.shape[:2];q=a[int(H_*j/lins):int(H_*(j+1)/lins),int(W_*i/cols):int(W_*(i+1)/cols)];q=q[::-1];ys,xs=np.where(q[...,3]>40);return q[ys.min():ys.max()+1,xs.min():xs.max()+1]
at=np.zeros((512,1024,4),np.uint8)
for k,q in enumerate((cel('i_Image_3.png',2,2,0,0),cel('i_Image_3.png',2,2,1,1),cel('i_Image_0.001.png',3,4,0,0),cel('i_Image_0.001.png',3,4,1,0))):
    s=min(250/q.shape[1],508/q.shape[0]);z=np.array(Image.fromarray(q).resize((max(2,int(q.shape[1]*s)),max(2,int(q.shape[0]*s))),Image.LANCZOS));y=512-z.shape[0];x=256*k+(256-z.shape[1])//2;at[y:,x:x+z.shape[1]]=z
m=at[...,3];cor=cv2.inpaint(at[...,:3],(m<90).astype(np.uint8),4,cv2.INPAINT_TELEA).astype(np.float32);l=cor.mean(2,keepdims=True);cor=(l+(cor-l)*.7)*np.array([1.05,.98,.72]);at[...,:3]=np.clip(cor,0,255);at[...,3]=np.clip(cv2.GaussianBlur(m,(0,0),.8).astype(np.float32)*1.7,0,255);Image.fromarray(at).save(J+'tex/capim.webp',quality=86)
# papeis e placas
fo=lambda t,b='Georgia':ImageFont.truetype(next(p for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf','/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf') if os.path.exists(p)),t)
def papel(n,tam,fundo,des,suj=.35):
    i=Image.new('RGB',tam,fundo);des(ImageDraw.Draw(i),*tam);a=np.asarray(i).astype(np.float32);m=cv2.resize(lisa(30),tam);f=cv2.resize(lisa(4),tam);k=np.clip((m*.8+f*.4-.5)*2.2,0,1)[...,None]*suj;a=a*(1-k)+np.array([70,52,34],np.float32)*k;Image.fromarray(np.clip(a,0,255).astype(np.uint8)).save(f'{J}art/{n}.jpg',quality=87)
def cen(d,w,y,t,s,c): f=fo(s);b=d.textbbox((0,0),t,font=f);d.text(((w-b[2]+b[0])/2,y),t,font=f,fill=c)
def perigo(d,w,h): d.rectangle((10,10,w-10,h-10),outline=(150,24,18),width=10);cen(d,w,40,'PERIGO',118,(150,24,18));cen(d,w,200,'PISO CONDENADO',54,(34,28,24));cen(d,w,280,'NÃO ENTRE',54,(34,28,24));cen(d,w,370,'Prefeitura Municipal',30,(60,52,44))
def vende(d,w,h): d.rectangle((0,0,w,92),fill=(24,54,92));cen(d,w,14,'LEILÃO',62,(236,228,208));cen(d,w,112,'LOTE 1  ENTRADA',46,(28,30,34));cen(d,w,182,'VENDIDO',92,(160,28,20));cen(d,w,300,'DEMOLIÇÃO EM 2027',40,(28,30,34))
papel('placa_perigo',(640,440),(222,212,188),perigo);papel('placa_leilao',(640,380),(226,220,204),vende,.28)
def aviso(d,w,h):
    cen(d,w,46,'AVISO AOS VIGIAS',50,(36,28,22));d.line((60,118,w-60,118),fill=(36,28,22),width=3);f=fo(25)
    for k,t in enumerate(['O assoalho do vestíbulo cedeu no canto','do interruptor. Não pisar nas tábuas','escuras.','','A porta do portão foi pregada por fora.','A alavanca de ferro fica guardada em um','destes três lugares:','','  •  caixa de ferramentas, na guarita','  •  engradado, junto ao poste','  •  atrás das tábuas, do lado direito','','Quem usar, devolva.']): d.text((62,150+k*47),t,font=f,fill=(46,38,32))
papel('doc_vigia',(700,960),(214,200,168),aviso)
print('ok')
