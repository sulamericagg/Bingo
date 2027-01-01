"""Sala do Victor: texturas (Poly Haven, CC0), quadro e tapete (Cleveland Museum of Art, CC0), lombadas de livro, numeros do segredo, foto da familia e papeis.
uso: escritorio_arte.py PASTA_BAIXADA PASTA_VISTAS"""
import os,sys,numpy as np,cv2
D=os.path.dirname(os.path.abspath(__file__));J=D+'/../jogo/assets/';E_,VI=sys.argv[1:3];rng=np.random.default_rng(8);N=1024
def lisa(s): a=np.pad(rng.random((N,N)).astype(np.float32),N//4,'wrap');a=cv2.GaussianBlur(a,(0,0),s)[N//4:-(N//4),N//4:-(N//4)];return (a-a.min())/(a.max()-a.min())
def tex(nome,ph,bgr,forca,rug=(1.,0.),luz=1.,mud=None):
    rd=lambda k,f=1:cv2.resize(cv2.imread(f'{E_}/{k}.jpg',f),(N,N),interpolation=cv2.INTER_AREA)
    c=rd('d_'+ph).astype(np.float32);l=c.mean(2,keepdims=True);t=l/l.mean()*np.array(bgr,np.float32);c=c*(np.array(bgr).mean()/c.mean())*(1-forca)+t*forca;c*=luz
    n=rd(ph+'_nor_gl');r=np.clip(rd(ph+'_rough',0)*rug[0]+rug[1],0,255);h=rd(ph+'_disp',0).astype(np.float32);a,b=np.percentile(h,(1,99));h=np.clip((h-a)/max(1,b-a)*255,0,255)
    if mud is not None: c,r=mud(c,r)
    w=lambda s,i,q:cv2.imwrite(f'{J}tex/{nome}_{s}.jpg',np.clip(i,0,255).astype(np.uint8),[1,q]);w('c',c,87);w('n',np.dstack([r,n[...,1],n[...,2]]),85);w('h',h,80)
tex('parquete','herringbone_parquet',(34,60,98),.45,(.75,-10))
tex('nobre','dark_wood',(20,32,64),.55,(.6,10))
tex('couro','leather_red_02',(22,22,74),.9,(.75,5))
def damasco(c,r):   # desenho de leque em verniz gasto por cima do papel
    m=np.zeros((N,N),np.float32);s=128
    for j in range(-1,9):
        for i in range(-1,9):
            x,y=int(i*s+(s/2 if j%2 else 0)),j*s+40
            for k in range(9): a=np.radians(-168+19.5*k);cv2.line(m,(int(x+11*np.cos(a)),int(y+11*np.sin(a))),(int(x+46*np.cos(a)),int(y+46*np.sin(a))),1,7,cv2.LINE_AA)
            cv2.circle(m,(x,y),6,1,-1,cv2.LINE_AA);cv2.ellipse(m,(x,y+20),(26,9),0,0,180,1,3,cv2.LINE_AA)
    g=lisa(14);m=m*np.clip(g*2.2-.55,0,1)
    return c*(1-.42*m[...,None])+np.array([40,86,120.])*.42*m[...,None],r*(1-.35*m)
tex('papelparede','decrepit_wallpaper',(42,62,78),.7,(1,0),1.,damasco)
tex('rocha','rock_face_03',(58,62,68),.8)
g=lambda n,i,q=89:cv2.imwrite(f'{J}art/{n}.jpg',np.clip(i,0,255).astype(np.uint8),[1,q])
# quadro_vale sai de tools/dedicatoria.py
t=cv2.imread(E_+'/cma_2015.61.jpg');H,L=t.shape[:2];P=np.float32([[.062*L,.030*H],[.958*L,.026*H],[.966*L,.968*H],[.064*L,.972*H]]);t=cv2.warpPerspective(t,cv2.getPerspectiveTransform(P,np.float32([[0,0],[900,0],[900,1440],[0,1440]])),(900,1440),flags=cv2.INTER_AREA)
t=cv2.rotate(t,cv2.ROTATE_90_CLOCKWISE).astype(np.float32);po=cv2.GaussianBlur(rng.random(t.shape[:2]).astype(np.float32),(0,0),40);po=(po-po.min())/(po.max()-po.min());t=t*(.55+.25*po[...,None])+np.array([38,48,58.])*.25*(1-po[...,None]);g('tapete_escr',t)
# lombadas: 16 x 2
K=np.zeros((1024,1024,3),np.float32);co=[(26,24,70),(30,46,34),(52,38,26),(28,40,62),(20,26,46),(44,60,78),(30,30,34),(24,34,86)]
for j in range(2):
    for i in range(16):
        b=np.array(co[rng.integers(8)],np.float32);x,y=i*64,j*512;u=np.linspace(-1,1,64);som=(.35+.75*np.sqrt(np.clip(1-(u*.93)**2,0,1)))[None,:,None];p=np.ones((512,64,3),np.float32)*b*(.85+.3*cv2.GaussianBlur(rng.random((512,64)).astype(np.float32),(0,0),3)[...,None]);ou=np.array([60,130,178.],np.float32)
        for z in (40,70,442,472): p[z:z+4,3:61]=p[z:z+4,3:61]*.35+ou*.65
        for z in (120,250,380): p[z:z+12]*=1.35;p[z+12:z+17]*=.5
        e=(rng.integers(0,3));
        if e==0: cv2.circle(p,(32,190),13,tuple(map(float,ou*.8)),2,cv2.LINE_AA)
        elif e==1: cv2.rectangle(p,(12,150),(52,236),tuple(map(float,np.array([24,28,60.]))),-1)
        for k in range(3): w=int(rng.integers(14,40));cv2.rectangle(p,(32-w//2,160+k*22),(32+w//2,163+k*22),tuple(map(float,ou*.8)),-1)
        ge=cv2.GaussianBlur(rng.random((512,64)).astype(np.float32),(0,0),1.5);p*=(1-np.clip((ge-.56)*6,0,.5))[...,None];p[:10]*=.5;p[-8:]*=.5;K[y:y+512,x:x+64]=p*som
g('lombadas',(K*.55+K.mean(2,keepdims=True)*.3))
# numeros do segredo (fita de 0 a 9 que da a volta no anel) e papeis
t=open(D+'/placas.py').read();OUT=J+'art';a=t.index("logo=Image.open");ini=t.index('import sys');b=t.index('def placa(');c=t.index("placa('placa_cacau'");d=t.index('def papel(');e=t.index("papel('mapa'")
sys.argv=['x','.',OUT];exec(t[ini:a]+t[b:c]+t[d:e])
im=Image.new('RGB',(1280,128),(30,24,20));d=ImageDraw.Draw(im)   # gira no anel: 0..9
for k in range(10): d.rectangle([k*128+3,3,k*128+125,125],fill=(36,29,25));d.text((k*128+64,66),str(k),font=F('s',92),fill=(226,196,128),anchor='mm');d.line([k*128,0,k*128,128],fill=(120,88,44),width=3)
velho(im,.5).save(OUT+'/segredo.jpg',quality=90)
placa('placa_capsulas','CONSERVAÇÃO','NÍVEL B3  •  NÃO INTERROMPER')
papel('doc_maquina','CARTA NÃO ENVIADA','Dezembro de '+ANO,['Doutor, as três câmaras estão prontas. Os frascos verdes chegaram ontem.','Vinte anos. Em 1950 ninguém mais vai lembrar das reclamações.','O relógio abre as portas sozinho. Não preciso da ajuda de ninguém.'],'Sala do fundador',mao='Não contei para eles que dói.')
papel('doc_terminal','APARELHO DE ONDAS','Uso exclusivo do senhor Blackwood',['O botão da esquerda estica a onda. O da direita muda a altura.','Ponha a onda clara em cima da onda apagada.','Quando as duas viram uma só, o aparelho mostra o número.'],'Sala do fundador',mao='Girar devagar. Ele escuta.')
papel('doc_ramais','CINCO RAMAIS','Nível B3  •  '+ANO,['Cada setor da fábrica sustenta uma parte das câmaras.','Não religar os cinco ramais ao mesmo tempo.','Conferir os símbolos antes da autorização.'],'Antecâmara',mao='Só a do meio tem circuito próprio.')
# foto da familia, 1930: as tres pranchas oficiais juntas, em sepia
def figura(p,alt):
    i=cv2.imread(p)[...,:3];h,w=i.shape[:2];b=np.median(np.concatenate([i[:40].reshape(-1,3),i[:,:40].reshape(-1,3),i[:,-40:].reshape(-1,3)]),0);d=np.linalg.norm(cv2.GaussianBlur(i,(0,0),1.5).astype(np.float32)-b,axis=2)
    m=np.full((h,w),cv2.GC_PR_BGD,np.uint8);m[d>28]=cv2.GC_PR_FGD;m[d>70]=cv2.GC_FGD;m[cv2.dilate((d>22).astype(np.uint8),np.ones((41,41)))==0]=cv2.GC_BGD;cv2.grabCut(i,m,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK);f=((m==1)|(m==3)).astype(np.uint8)
    n,l,s,_=cv2.connectedComponentsWithStats(f);f=(l==1+s[1:,4].argmax()).astype(np.uint8);ys,xs=np.where(f);a=cv2.GaussianBlur(f.astype(np.float32),(0,0),1.2);o=np.dstack([i.astype(np.float32),a])[ys.min():ys.max()+1,xs.min():xs.max()+1];return cv2.resize(o,(int(o.shape[1]*alt/o.shape[0]),alt),interpolation=cv2.INTER_AREA)
Hf,Lf=900,1180;v_,u_=np.mgrid[0:Hf,0:Lf];fu=(118-70*np.hypot((u_/Lf-.5)*1.1,(v_/Hf-.4)))[...,None]*np.ones(3);rn=cv2.GaussianBlur(rng.random((Hf,Lf)).astype(np.float32),(0,0),60);fu*=(.7+(rn-rn.min())/(rn.max()-rn.min())*.5)[...,None];fu[int(Hf*.93):]*=.7
for n,x,alt in (('2-eleanor',.31,1330),('3-oliver',.70,1420),('1-victor-1930',.50,1500)):
    o=figura(VI+'/'+n+'/frente.png',alt);h,w=o.shape[:2];x0=int(x*Lf-w/2);y0=1560-alt+10;a0,b0=max(0,x0),min(Lf,x0+w);h2=min(h,Hf-y0);q=o[:h2,a0-x0:b0-x0];al=q[...,3:];sm_=cv2.GaussianBlur(al[...,0],(0,0),18)[...,None]*.5;z=fu[y0:y0+h2,a0:b0];z=z*(1-sm_);fu[y0:y0+h2,a0:b0]=z*(1-al)+q[...,:3]*al
c=fu.mean(2);c=np.clip((c-22)*1.22,0,255);c=c*.9+12+rng.normal(0,5,c.shape);se=np.dstack([c*.62,c*.82,c*1.0]);vi=1-.55*np.clip(np.hypot((u_/Lf-.5)*1.5,(v_/Hf-.5)*1.5)-.45,0,1);se*=vi[...,None]
bo=np.full((Hf+120,Lf+120,3),(150,190,206),np.float32);bo[60:60+Hf,60:60+Lf]=se;velho(Image.fromarray(np.clip(bo,0,255).astype(np.uint8)[...,::-1]),1.).save(OUT+'/foto_familia.jpg',quality=88)
