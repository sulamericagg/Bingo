"""Materiais do laboratorio das capsulas. Base Poly Haven CC0 (metal_plate_02, wood_textured_concrete, long_white_tiles,
green_metal_rust) + paineis de comando desenhados aqui: cor, normal e relevo saem do mesmo mapa de altura.
uso: lab_tex.py PASTA_BAIXADA jogo/assets/tex"""
import sys,os,re,glob,json,cv2,math,random,numpy as np
from PIL import Image,ImageDraw,ImageFont
FT=[f for f in glob.glob('/usr/share/fonts/**/*.ttf',recursive=True) if re.search('Bold.ttf',f)][0]
D,O=sys.argv[1:3];r=np.random.default_rng(7);random.seed(7)
def w(n,c,nn,h): cv2.imwrite(f'{O}/{n}_c.jpg',np.clip(c,0,255).astype(np.uint8),[1,88]);cv2.imwrite(f'{O}/{n}_n.jpg',nn,[1,86]);cv2.imwrite(f'{O}/{n}_h.jpg',np.clip(h,0,255).astype(np.uint8),[1,82])
def ruido(T,f,s=0):
    g=np.random.default_rng(s);o=np.zeros((T,T),np.float32);a=1.
    for k in range(5):
        n=f*2**k;q=g.random((n,n)).astype(np.float32);q=np.pad(q,((0,1),(0,1)),'wrap');o+=a*cv2.resize(q,(T+T//n,T+T//n),interpolation=cv2.INTER_CUBIC)[:T,:T];a*=.55
    return (o-o.min())/(o.max()-o.min())
def ph(nome,p,tinta=(1,1,1),claro=1.,suja=0.,escorre=0.):
    rd=lambda k,f=1:cv2.resize(cv2.imread(f'{D}/t_{p}_{k}.jpg',f),(1024,1024),interpolation=cv2.INTER_AREA)
    c=rd('diff').astype(np.float32)*claro*np.array(tinta[::-1],np.float32);n=rd('nor_gl');ro=rd('rough',0);h=rd('disp',0).astype(np.float32);lo,hi=np.percentile(h,(1,99));h=(h-lo)/max(1,hi-lo)*255
    if suja:
        m=np.clip((ruido(1024,3,len(nome))-.42)*2.4,0,1)[...,None]*suja;c=c*(1-m)+c*np.array([.34,.46,.52],np.float32)*m
        ju=np.clip((cv2.GaussianBlur(h,(0,0),9)-h)/60,0,1)[...,None];c*=1-.55*suja*ju
    if escorre:
        q=ruido(1024,46,5)[0:1].repeat(1024,0);v=cv2.GaussianBlur(ruido(1024,5,len(nome)+9),(0,0),sigmaX=1,sigmaY=40);m=np.clip((q-.60)*4,0,1)*np.clip((v-.46)*4.5,0,1)*(.5+.5*ruido(1024,60,3));m=cv2.GaussianBlur(m,(0,0),1.2)[...,None]*escorre;c=c*(1-m)+np.array([24,44,70],np.float32)*m
    w(nome,c,np.dstack([ro,n[...,1],n[...,2]]),h);print(nome,np.clip(c,0,255).reshape(-1,3).mean(0).round())
ph('chapateto','metal_plate_02',(.86,.98,.92),1.25,.5,.5);ph('concretoform','wood_textured_concrete',(.95,1.,.95),.95,.75,.75);ph('azulejolongo','long_white_tiles',(.93,.97,.86),.74,.95,.8);ph('chapaverde','green_metal_rust',(1.10,1.0,1.02),.92,.6,.35)
# ---------- paineis: 4 pecas de 1024 (lampadas e chaves; mostradores; tomadas e cabos; botoes). Altura em "pixels"
S=2;T=1024*S
class Pn:
    def __init__(s,base,sd): s.c=np.full((T,T,3),base,np.float32);s.h=np.full((T,T),100.,np.float32);s.ro=np.full((T,T),150.,np.float32);s.yy,s.xx=np.mgrid[0:T,0:T].astype(np.float32);s.sd=sd;s.L=[]
    def jan(s,x,y,R): x,y,R=x*S,y*S,R*S;a,b,c,d=max(0,int(y-R)),min(T,int(y+R)+1),max(0,int(x-R)),min(T,int(x+R)+1);return (slice(a,b),slice(c,d)),s.xx[a:b,c:d]-x,s.yy[a:b,c:d]-y
    def disco(s,x,y,R,h,cor=None,ro=90,chanfro=2.,dh=0):
        q,X,Y=s.jan(x,y,R+3);d=np.hypot(X,Y)/S;m=np.clip((R-d)/chanfro,0,1);s.h[q]=np.where(d<R,(s.h[q] if dh else 100)+h*m,s.h[q])
        if cor is not None: k=np.clip((R-d)*1.5,0,1)[...,None];s.c[q]=s.c[q]*(1-k)+np.array(cor[::-1],np.float32)*k
        s.ro[q]=np.where(d<R,ro,s.ro[q])
    def ret(s,x0,y0,x1,y1,h,cor=None,ro=120,ch=2.,raio=4.):
        cx,cy=(x0+x1)/2,(y0+y1)/2;q=(slice(max(0,int((y0-3)*S)),int((y1+3)*S)),slice(max(0,int((x0-3)*S)),int((x1+3)*S)));X=np.abs(s.xx[q]/S-cx)-(x1-x0)/2+raio;Y=np.abs(s.yy[q]/S-cy)-(y1-y0)/2+raio
        d=-(np.hypot(np.maximum(X,0),np.maximum(Y,0))+np.minimum(np.maximum(X,Y),0)-raio);m=np.clip(d/ch,0,1);s.h[q]=np.where(d>0,s.h[q]+h*m,s.h[q])
        if cor is not None: k=np.clip(d*1.5,0,1)[...,None];s.c[q]=s.c[q]*(1-k)+np.array(cor[::-1],np.float32)*k
        s.ro[q]=np.where(d>0,ro,s.ro[q])
    def paraf(s,x,y,R=7):
        s.disco(x,y,R,5,(150,120,66),70);a=random.random()*3.14;q,X,Y=s.jan(x,y,R);d=np.hypot(X,Y)/S;l=np.abs(X*math.sin(a)+Y*math.cos(a))/S;k=(l<1.1)&(d<R*.8);s.h[q]=np.where(k,s.h[q]-5,s.h[q]);s.c[q]=np.where(k[...,None],s.c[q]*.3,s.c[q])
    def chave(s,x,y,on):   # chave de alavanca
        s.disco(x,y,13,5,(112,112,106),60);s.disco(x,y,8,9,(150,150,144),45)
        d=-1 if on else 1
        for k in range(12): s.disco(x,y+d*k*1.7,4.2+k*.12,11+k*1.5,(196,194,182),35,2.5)
    def lamp(s,x,y,cor,R=10): s.L.append([round(x/1024,4),round(1-y/1024,4),{VM:0,AM:1,VE:2}.get(cor,3),R]); s.disco(x,y,R+4,6,(158,128,70),55);s.disco(x,y,R,12,cor,20,R*.8)
    def knob(s,x,y,R,a):
        for i in range(11): t=math.radians(-225+27*i);s.risco(x+math.cos(t)*(R+5),y+math.sin(t)*(R+5),x+math.cos(t)*(R+11),y+math.sin(t)*(R+11),(214,204,172),1.6)
        s.disco(x,y,R,7,(24,22,20),60);s.disco(x,y,R*.72,26,(34,31,28),45,4);t=math.radians(a);s.risco(x+math.cos(t)*R*.15,y+math.sin(t)*R*.15,x+math.cos(t)*R*.66,y+math.sin(t)*R*.66,(224,214,186),2.4)
    def tinta(s,x0,y0,x1,y1,cor,f):   # desenha numa janela de 8 bits e mistura
        a,b,c,d=max(0,int(y0)),min(T,int(y1)+1),max(0,int(x0)),min(T,int(x1)+1)
        if b<=a or d<=c: return
        m=np.zeros((b-a,d-c),np.uint8);f(m,c,a);k=(m/255.)[...,None].astype(np.float32);s.c[a:b,c:d]=s.c[a:b,c:d]*(1-k)+np.array(cor[::-1],np.float32)*k
    def risco(s,x0,y0,x1,y1,cor,l): x0,y0,x1,y1=x0*S,y0*S,x1*S,y1*S;e=l*S+3;s.tinta(min(x0,x1)-e,min(y0,y1)-e,max(x0,x1)+e,max(y0,y1)+e,cor,lambda m,a,b:cv2.line(m,(int(x0-a),int(y0-b)),(int(x1-a),int(y1-b)),255,max(1,int(l*S)),cv2.LINE_AA))
    def txt(s,x,y,t,e=.36,cor=(206,196,164)):
        f=ImageFont.truetype(FT,int(e*30*S));a,b,c,d=f.getbbox(t);w_,h_=c-a+4,d-b+4;im=Image.new('L',(w_,h_),0);ImageDraw.Draw(im).text((2-a,2-b),t,255,font=f);X,Y=int(x*S-w_/2),int(y*S-h_/2);m=np.array(im)
        if X<0 or Y<0 or X+w_>T or Y+h_>T: return
        k=(m/255.)[...,None].astype(np.float32);q=(slice(Y,Y+h_),slice(X,X+w_));s.c[q]=s.c[q]*(1-k)+np.array(cor[::-1],np.float32)*k
    def placa(s,x,y,t,l=None): l=l or len(t)*7+14;s.ret(x-l/2,y-8,x+l/2,y+8,3,(22,20,18),120,1.,2.);s.txt(x,y,t,.33)
    def relogio(s,x,y,R,a,u,zona=None):
        s.disco(x,y,R+7,10,(150,120,62),60,3);s.disco(x,y,R,-2,(214,204,172),30,2);s.h[s.jan(x,y,R)[0]]=np.where(np.hypot(*s.jan(x,y,R)[1:])/S<R-2,101,s.h[s.jan(x,y,R)[0]])
        if zona:
            s.tinta((x-R)*S,(y-R)*S,(x+R)*S,(y+R)*S,(150,30,34),lambda m,c,d:cv2.ellipse(m,(int(x*S-c),int(y*S-d)),(int(R*.8*S),)*2,0,zona[0],zona[1],255,int(4*S),cv2.LINE_AA))
        for i in range(21): t=math.radians(-225+13.5*i);k=.72 if i%5 else .60;s.risco(x+math.cos(t)*R*.86,y+math.sin(t)*R*.86,x+math.cos(t)*R*k,y+math.sin(t)*R*k,(30,26,22),1.1 if i%5 else 1.9)
        s.txt(x,y+R*.42,u,.34 if R>40 else .28,(30,26,22));t=math.radians(a);s.risco(x-math.cos(t)*R*.18,y-math.sin(t)*R*.18,x+math.cos(t)*R*.78,y+math.sin(t)*R*.78,(22,16,14),2.2);s.disco(x,y,R*.09,3,(30,24,20),60)
    def fim(s,nome):
        b=ruido(T,4,s.sd);f=ruido(T,60,s.sd+1);s.c*=(.80+.34*b+.10*(f-.5))[...,None];hb=cv2.GaussianBlur(s.h,(0,0),7*S);oc=np.clip((hb-s.h)/22,0,1);s.c*=(1-.62*oc)[...,None]   # sujeira nos cantos
        ar=np.clip((s.h-cv2.GaussianBlur(s.h,(0,0),1.6*S))/4-.25,0,1)*np.clip(ruido(T,30,s.sd+2)*2.2-.9,0,1);s.c=s.c*(1-.55*ar[...,None])+np.array([92,120,134],np.float32)*.55*ar[...,None]   # quina gasta
        fe=np.clip((ruido(T,7,s.sd+3)-.66)*6,0,1)[...,None]*.7;s.c=s.c*(1-fe)+np.array([22,44,82],np.float32)*(.6+.6*f[...,None])*fe;s.ro=np.clip(s.ro+70*fe[...,0]+40*(b-.5),0,255)
        h=cv2.GaussianBlur(s.h,(0,0),.7*S);gx=cv2.Sobel(h,5,1,0,ksize=3)/8/S*1.5;gy=cv2.Sobel(h,5,0,1,ksize=3)/8/S*1.5;l=1/np.sqrt(gx*gx*S*S+gy*gy*S*S+1);nn=np.dstack([s.ro,(gy*S*l*.5+.5)*255,(-gx*S*l*.5+.5)*255]);R_=lambda a:cv2.resize(a,(1024,1024),interpolation=cv2.INTER_AREA)
        LP[nome]=s.L;w(nome,R_(s.c),R_(nn.astype(np.float32)).astype(np.uint8),R_(np.clip(40+(s.h-100)*4.2+40,0,255)));print(nome)
VM,AM,VE,AP=(118,18,12),(150,92,14),(26,92,40),(34,30,28)
def grade(p,x0,y0,x1,y1): p.ret(x0,y0,x1,y1,3,None,110,2,6);[p.paraf(x,y) for x in (x0+13,x1-13) for y in (y0+13,y1-13)]
def painel_a():   # chaves e lampadas
    p=Pn((62,84,74),11);p.ret(6,6,1018,1018,0)
    for j,(y0,y1) in enumerate(((16,330),(346,660),(676,1008))):
        for i,(x0,x1) in enumerate(((16,500),(516,1008))):
            grade(p,x0,y0,x1,y1);p.placa((x0+x1)/2,y0+24,('CIRCULAÇÃO','TEMPERATURA','PRESSÃO','OXIGÊNIO','RESERVA','ALARMES')[(i+2*j)%6],150)
            n=10
            for k in range(n):
                x=x0+38+(x1-x0-76)*k/(n-1)
                for m in range(2): y=y0+84+m*118;p.lamp(x,y-16,random.choice((VM,AM,AM,VE,AP,AP)),8);p.chave(x,y+28,random.random()<.5);p.txt(x,y+58,str(random.randint(10,99)),.28)
    p.fim('paine_a')
def painel_b():   # mostradores
    p=Pn((34,32,30),21)
    for (x,y,R,a,u,z) in ((180,180,118,-60,'VOLTS',(-20,45)),(470,150,84,-160,'AMP',(0,45)),(690,150,84,-120,'AMP',None),(900,170,92,20,'ATM',(-10,45)),(130,460,80,-200,'C',None),(330,470,92,-90,'LITROS',(135,175)),(560,420,110,-30,'CICLOS',None),(840,430,128,-140,'ANOS',(0,45)),(140,700,92,-10,'KG',None),(370,720,104,-175,'TEMPO',(-30,45)),(620,690,92,-70,'OHMS',None)): p.relogio(x,y,R,a,u,z)
    for k in range(9): p.knob(60+113*k,930,26,random.uniform(-220,40))
    for k in range(6): p.lamp(772+44*k,646,random.choice((VM,AM,VE,AP)),11)
    for k in range(3): p.ret(752+88*k,710,828+88*k,850,-4,(18,16,14),90,2);p.ret(772+88*k,744,808+88*k,816,14,(58,52,46),60,5,8)
    for x in (16,1008):
        for y in (16,350,600,1008): p.paraf(x,y)
    p.fim('paine_b')
def painel_c():   # central de tomadas com cabos de pano
    p=Pn((70,46,30),31);p.ret(14,14,1010,1010,-3,(44,30,20))
    P_=[(64+56*i,84+78*j) for j in range(12) for i in range(17)]
    for x,y in P_: p.disco(x,y,15,4,(150,120,62),60);p.disco(x,y,8,-9,(8,7,6),120)
    for j in range(12): p.risco(30,84+78*j+30,994,84+78*j+30,(98,74,48),1.2)
    for k in range(20):
        a,b=random.sample(P_,2)
        if abs(a[0]-b[0])>520: continue
        cor=random.choice(((96,22,16),(30,28,26),(120,96,44),(28,58,54)));q=60+abs(a[0]-b[0])*.35+random.random()*60
        for e in (a,b): p.disco(e[0],e[1],11,24,(36,32,30),60,3)
        n=150
        for i in range(n+1): t=i/n;x=a[0]+(b[0]-a[0])*t;y=a[1]+(b[1]-a[1])*t+q*4*t*(1-t);(0<y<1020) and p.disco(x,y,6.2,26+8*math.sin(math.pi*t),tuple(v*(.82+.3*((i%4)<2)) for v in cor),190,6)
    p.fim('paine_c')
def painel_d():   # teclas e botoes
    p=Pn((66,82,92),41)
    for j in range(3):
        for i in range(3):
            x0,y0=16+334*i,16+334*j;grade(p,x0,y0,x0+324,y0+324);t=(i+2*j)%4;p.placa(x0+162,y0+24,('CÂMARA 1','CÂMARA 2','CÂMARA 3','GEL','RELÓGIO','BOMBAS','VÁLVULAS','LUZ','GERADOR')[i+3*j],110)
            if t==0:
                for a in range(5):
                    for b in range(4): x,y=x0+50+56*a,y0+80+60*b;p.disco(x,y,20,5,(150,120,62),60);p.disco(x,y,15,17,random.choice(((126,20,14),(206,196,164),(28,26,24),(28,26,24),(40,74,66))),40,4)
            elif t==1:
                for a in range(3):
                    for b in range(2): p.knob(x0+66+96*a,y0+110+124*b,32,random.uniform(-220,40))
            elif t==2:
                for a in range(6):
                    for b in range(3): x,y=x0+30+46*a,y0+60+86*b;p.ret(x,y,x+36,y+66,-5,(20,18,16),90,2);p.ret(x+5,y+(6 if random.random()<.5 else 28),x+31,y+(38 if 0 else 60) if 0 else y+60,13,random.choice(((206,196,164),(206,196,164),(126,20,14),(150,92,14))),45,5,4)
            else:
                p.relogio(x0+112,y0+136,72,random.uniform(-200,20),'RPM',(0,45));[p.lamp(x0+226+48*(k%2),y0+78+46*(k//2),random.choice((VM,AM,VE,AP)),12) for k in range(6)];[p.chave(x0+46+47*k,y0+270,random.random()<.5) for k in range(6)]
    p.fim('paine_d')
LP={};painel_a();painel_b();painel_c();painel_d()
json.dump(LP,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'arte/paineis.json'),'w'))
# ---------- ladrilho hexagonal miudo, com flor escura, trinca, falha e rejunte encardido
def hexa():
    T=2048;nx,ny=20,24;lx,ly=T/nx,T/ny;y,x=np.mgrid[0:T,0:T].astype(np.float32);melhor=np.full((T,T),1e9,np.float32);seg=melhor.copy();idv=np.zeros((T,T),np.int32);de=np.zeros((T,T,2),np.float32)
    for of in (0,1):
        for dj in (-1,0,1):
            for di in (-1,0,1):
                j=(np.round((y/ly-of)/2).astype(int)+dj)*2+of;i=np.round(x/lx-.5*of).astype(int)+di;cx=(i+.5*of)*lx;cy=j*ly;X,Y=x-cx,(y-cy)*(lx/ly*.866);d=np.maximum(np.abs(X),np.maximum(np.abs(X*.5+Y*.866),np.abs(X*.5-Y*.866)))
                k=d<melhor;seg=np.where(k,melhor,np.minimum(seg,d));idv=np.where(k,(i%nx)*100+(j%ny),idv);de[...,0]=np.where(k,X,de[...,0]);de[...,1]=np.where(k,Y,de[...,1]);melhor=np.where(k,d,melhor)
    R_=lx/2;b=np.clip((R_*.94-melhor)/6,0,1);g=np.random.default_rng(3);tab=g.random(4000);v=tab[idv];i,j=idv//100,idv%100
    flor=((i%5==0)&(j%6==0))|((i%5==0)&(j%6==0));viz=np.zeros((nx,ny),bool)
    for a in range(0,nx,5):
        for c in range(0,ny,6):
            a2=a+(3 if (c//6)%2 else 0)
            for da,dc in ((0,0),(1,0),(-1,0),(0,1),(-1,1),(0,-1),(-1,-1)): viz[(a2+da)%nx,(c+dc)%ny]=True
    esc=viz[i,j];c=np.where(esc[...,None],np.array([46,50,40],np.float32),np.array([132,152,156],np.float32))*(.84+.30*v)[...,None]
    fal=(tab[::-1][idv]<.035);h=100*b+14*(v-.5)*b;c=np.where(fal[...,None],np.array([58,70,78],np.float32),c);h=np.where(fal,18+10*ruido(T,40,8),h)
    a=tab[(idv*7)%4000]*6.28;tr=(np.abs(de[...,0]*np.cos(a)+de[...,1]*np.sin(a)+5*np.sin(melhor*.3))<1.1)&(tab[(idv*3)%4000]<.14);h=np.where(tr,h-22,h);c=np.where(tr[...,None],c*.35,c)
    rj=(1-b)[...,None];c=c*(1-rj)+np.array([30,38,42],np.float32)*rj;m=np.clip((ruido(T,3,12)-.40)*2.2,0,1);f=ruido(T,40,13);c*=(1-.62*m*(.6+.6*f))[...,None];fe=np.clip((ruido(T,5,14)-.68)*5,0,1)[...,None]*.6;c=c*(1-fe)+np.array([26,46,78],np.float32)*fe
    ro=np.clip(70+110*m+60*(1-b)+40*f*(1-m),0,255);hb=cv2.GaussianBlur(h.astype(np.float32),(0,0),1.1);gx=cv2.Sobel(hb,5,1,0,ksize=3)/8*.09;gy=cv2.Sobel(hb,5,0,1,ksize=3)/8*.09;l=1/np.sqrt(gx*gx+gy*gy+1);R2=lambda a:cv2.resize(a.astype(np.float32),(1024,1024),interpolation=cv2.INTER_AREA)
    w('hexa',R2(c),R2(np.dstack([ro,(gy*l*.5+.5)*255,(-gx*l*.5+.5)*255])).astype(np.uint8),R2(h*2.2));print('hexa')
hexa()

# ---------- folha de mostradores: 12 relogios diferentes sem ponteiro (o ponteiro e peca) e 16 etiquetas gravadas
def mostradores():
    from PIL import Image,ImageDraw,ImageFont
    S=2048;im=Image.new('RGB',(S,S),(30,30,28));d=ImageDraw.Draw(im);rg=np.random.default_rng(11)
    F=lambda t:ImageFont.truetype(FONTE,t)
    nomes=['PRESSÃO','VOLTS','AMPÈRES','NÍVEL','CICLOS','TEMP.','VÁCUO','OXIGÊNIO','PULSO','CARGA','VAZÃO','ANOS'];esc=[10,300,60,100,120,90,76,100,180,10,40,30]
    for k in range(12):
        cx,cy=(k%4)*512+256,(k//4)*512+256;base=(226,214,184) if k%5!=3 else (34,33,30);tin=(28,25,22) if k%5!=3 else (222,206,160);d.rectangle([cx-256,cy-256,cx+256,cy+256],fill=base);d.ellipse([cx-238,cy-238,cx+238,cy+238],outline=tin,width=3)
        a0,a1=-225,45;n=[5,6,6,5,6,9,4,5,6,5,4,3][k]*10
        for i in range(n+1):
            a=math.radians(a0+(a1-a0)*i/n);g=i%10==0;m=i%5==0;r0=178 if g else 196 if m else 207;d.line([cx+r0*math.cos(a),cy+r0*math.sin(a),cx+222*math.cos(a),cy+222*math.sin(a)],fill=tin,width=8 if g else 5 if m else 3)
            if g: s=str(round(esc[k]*i/n));d.text((cx+148*math.cos(a),cy+148*math.sin(a)),s,font=F(38),fill=tin,anchor='mm')
        b0=[.72,.8,.78,0,.85,.7,.8,0,.75,.8,.82,.9][k];b1=b0+.2 if b0 else .22;d.arc([cx-226,cy-226,cx+226,cy+226],a0+(a1-a0)*b0,a0+(a1-a0)*min(b1,1),fill=(168,34,26),width=14)
        d.text((cx,cy+78),nomes[k],font=F(40),fill=tin,anchor='mm');d.text((cx,cy+196),'BLACKWOOD',font=F(20),fill=tin,anchor='mm')
    for k,s in enumerate(['CÂMARA 1','CÂMARA 2','CÂMARA 3','SEL. GERAL','BOMBA A','BOMBA B','GEL','RETORNO','VENTILAÇÃO','ALARME','RESERVA','RELÓGIO','LUZ','PORTAS','DRENO','ABERTURA']):
        x,y=(k%4)*512,1536+(k//4)*128;d.rectangle([x,y,x+512,y+128],fill=(24,23,21));d.rectangle([x+8,y+8,x+504,y+120],outline=(196,176,120),width=4);d.text((x+256,y+64),s,font=F(62),fill=(222,206,160),anchor='mm')
    a=np.asarray(im)[...,::-1].astype(np.float32);m=np.clip((ruido(S,5,21)-.45)*2.2,0,1)[...,None];f=ruido(S,60,22)[...,None]
    y,x=np.mgrid[0:S,0:S];r=np.hypot((x%512)-256,(y%512)-256);bo=(np.clip((r-150)/95,0,1)**2*(y<1536))[...,None]
    a=a*(.90+.16*f);a=a*(1-.42*m)+np.array([38,70,104],np.float32)*.42*m*(a/255);a=a*(1-.45*bo)+np.array([30,54,80],np.float32)*.45*bo*(.4+.6*f)
    cv2.imwrite('jogo/assets/art/mostradores.jpg',cv2.resize(a.clip(0,255).astype(np.uint8),(1024,1024),interpolation=cv2.INTER_AREA),[1,90]);print('mostradores')

FONTE=FT
if __name__=='__main__': mostradores()
