"""Setor 06, menta: texturas (tijolo esmaltado, grade com gelo, gelo, geada, manta termica), placas, papeis e sons. Tudo desenhado por conta, nada de fora.
Uso: menta_arte.py <pasta assets>"""
import sys,os,math,subprocess,numpy as np,cv2
D=os.path.dirname(os.path.abspath(__file__));J=(sys.argv[1] if len(sys.argv)>1 else D+'/../jogo/assets').rstrip('/')+'/';so=sys.argv[2] if len(sys.argv)>2 else 'tas'
TX=J+'tex/';S=1024;rng=np.random.default_rng(61)
def ruido(esc,oct=4,s=S,se=None):
    g=np.random.default_rng(se) if se is not None else rng;o=np.zeros((s,s),np.float32);a=.5
    for k in range(oct):
        n=esc*2**k
        if n>s//2: break
        q=np.pad(g.random((n,n)).astype(np.float32),2,'wrap');e=s/n;M=np.float32([[e,0,-1.5*e+e*0],[0,e,-1.5*e]]);o+=a*cv2.warpAffine(q,M,(s,s),flags=cv2.INTER_CUBIC);a*=.5
    return (o-o.min())/(o.max()-o.min())
def bor(a,s):
    p=int(s*3)+1;q=np.pad(a,((p,p),(p,p))+((0,0),)*(a.ndim-2),'wrap');return cv2.GaussianBlur(q,(0,0),s)[p:-p,p:-p]
def celulas(n,se,s=S):
    """distancia ate a primeira e a segunda semente mais perto (repete), e o numero da semente"""
    g=np.random.default_rng(se);p=g.random((n,2));from scipy.spatial import cKDTree
    q=np.concatenate([p+[i,j] for i in (-1,0,1) for j in (-1,0,1)]);ix=np.tile(np.arange(n),9);y,x=np.mgrid[0:s,0:s];d,k=cKDTree(q).query(np.stack([(x.ravel()+.5)/s,(y.ravel()+.5)/s],1),k=2,workers=-1);return d[:,0].reshape(s,s),d[:,1].reshape(s,s),ix[k[:,0]].reshape(s,s)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def grava(n,c,h,r,f):
    """c: cor RGB 0..1; h: altura 0..1; r: rugosidade; f: forca do relevo em pixels"""
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*f;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*f;l=np.sqrt(gx*gx+gy*gy+1)
    cv2.imwrite(TX+n+'_c.jpg',(np.clip(c[...,::-1],0,1)*255).astype(np.uint8),[1,88]);cv2.imwrite(TX+n+'_n.jpg',(np.clip(np.dstack([r,gy/l*.5+.5,-gx/l*.5+.5]),0,1)*255).astype(np.uint8),[1,90]);cv2.imwrite(TX+n+'_h.jpg',(cv2.resize(np.clip(h,0,1).astype(np.float32),(512,512),interpolation=cv2.INTER_AREA)*255).astype(np.uint8),[1,88]);print(n,c.mean((0,1)).round(2))
C=lambda *v:np.array(v,np.float32)/255
y,x=np.mgrid[0:S,0:S].astype(np.float32)
if 't' in so:
    # ---------- tijolo esmaltado verde-agua: 5 x 16 por 1,2 m, junta funda, vidrado trincado, lascas e geada na junta
    nc,nl=5,16;bw,bh=S/nc,S/nl;L=np.floor(y/bh);xx=(x+(L%2)*bw/2)%S;K=np.floor(xx/bw);wx=(ruido(24,3)-.5)*3.2;wy=(ruido(24,3)-.5)*3.2;u=(xx+wx)%bw;v=(y+wy)%bh;bd=np.minimum(np.minimum(u,bw-u),np.minimum(v,bh-v));id_=(L*nc+K%nc).astype(int);R1,R2,R3=(np.random.default_rng(k).random(nc*nl)[id_%(nc*nl)] for k in (1,2,3))
    fac=sm(3.2,9,bd);alma=np.clip(bd/(bh*.5),0,1)**.5;c1,c2,_=celulas(2600,3);trinca=sm(.0019,.0003,c2-c1)*(R3>.25);m1=ruido(5,5);m2=ruido(14,5);m3=ruido(60,3)
    lasca=sm(.66,.73,ruido(30,4)*.55+m2*.45+.16*sm(16,2,bd)+.05*(R1-.5))*fac
    cor=C(104,156,140)[None,None]*(.78+.34*R1[...,None])+(R2[...,None]-.5)*C(26,8,-20);cor=cor*(.84+.26*alma[...,None])*(1-.30*trinca[...,None]);cor*=(.80+.36*m3[...,None])
    barro=C(98,70,54)*(.7+.6*m3[...,None]);cor=cor*(1-lasca[...,None])+barro*lasca[...,None];junta=C(74,72,62)*(.6+.7*m2[...,None]);ge=sm(.50,.72,m1*.6+m3*.4)[...,None];junta=junta*(1-.6*ge)+C(190,208,208)*.6*ge;cor=junta*(1-fac[...,None])+cor*fac[...,None]
    esc=sm(.58,.80,bor(ruido(9,4),1)*.7+.3*m2)[...,None]*.42;cor=cor*(1-esc)+C(52,40,26)*esc;fr=(sm(.60,.84,m1*.55+m3*.45)*.42)[...,None];cor=cor*(1-fr)+C(196,214,214)*fr
    h=.12+.74*sm(0,15,bd)*(.90+.14*R2)-.20*lasca-.03*trinca+.05*m3;grava('tijolomenta',cor,bor(h,.7),.20+.50*(1-fac)+.5*lasca+.30*fr[...,0]+.25*esc[...,0]+.10*m3,26)
    # ---------- piso: grade metalica com gelo por baixo. 0,8 m: 20 barras e 8 travessas
    nb,nt=20,8;p=S/nb;q=S/nt;u=np.abs((x%p)-p/2);v=np.abs(((y+2)%q)-q/2);to=.5+.5*np.cos(x/S*2*np.pi*80);barra=sm(6.6,4.6,u);trav=sm(5.2,3.4,v-1.0*to);aco=np.maximum(barra,trav)
    c1,c2,ci=celulas(36,8);veio=sm(.0065,.0008,c2-c1);b1=ruido(4,5);b2=ruido(18,4);b3=ruido(90,2);bol=celulas(900,9)[0];bolha=sm(.0062,.004,bol)*sm(.45,.7,b1)
    gel=C(92,132,140)*(.55+.75*b1[...,None])+C(120,140,140)*(veio*.45+bolha*.35+.25*sm(.55,.9,b2))[...,None];so_=sm(.50,.78,b1*.5+b2*.5)[...,None];gel=gel*(1-.45*so_)+C(30,40,38)*.45*so_
    fer=sm(.55,.80,ruido(12,5))[...,None];met=C(112,118,114)*(.62+.6*b3[...,None]);met=met*(1-.7*fer)+C(104,62,36)*.7*fer;nev=sm(.42,.70,ruido(7,4)*.6+b3*.4)[...,None];met=met*(1-.62*nev)+C(206,220,222)*.62*nev;som=(1-.55*sm(13,6,u)*(1-aco))[...,None];cor=gel*som*(1-aco[...,None])+met*aco[...,None]
    tampa=sm(.74,.90,ruido(3,4)*.75+b2*.25);h=np.maximum(aco*(.93+.07*to*(trav>barra)),.06+.22*b2+.10*veio+.62*tampa);cheio=(tampa*(1-aco*.55))[...,None]*.45;cor=cor*(1-cheio)+C(182,202,206)*(.75+.35*b3[...,None])*cheio
    grava('gradegelo',cor,bor(h,.9),np.where(aco>.5,.42+.25*nev[...,0]+.2*fer[...,0],.16+.30*b2+.35*tampa),22)
    # ---------- gelo macico: leitoso, com veios, bolhas presas e trincas
    wa,wb=(ruido(5,5)-.5)*120,(ruido(5,5)-.5)*120;tor=lambda q:cv2.remap(np.pad(q.astype(np.float32),128,'wrap'),x+wa+128,y+wb+128,cv2.INTER_LINEAR)
    c1,c2,_=celulas(16,12);d1,d2,_=celulas(150,13);c1,c2,d1,d2=map(tor,(c1,c2,d1,d2));w=ruido(6,5);w2=ruido(26,4);tr=(sm(.0045,.0005,c2-c1)+.5*sm(.0016,.0002,d2-d1))*(.15+.95*sm(.35,.7,ruido(7,3)));bo=sm(.0042,.0022,celulas(1500,14)[0])*sm(.40,.7,w)
    cor=C(118,152,154)*(.62+.50*w[...,None])+C(140,150,150)*(tr*.38+bo*.45+.34*sm(.52,.92,w2))[...,None];h=.5*w+.28*w2+.12*ruido(70,2)-.22*tr;grava('gelo',cor,bor(np.clip(h,0,1),1.),.13+.26*w2+.30*tr+.16*w,34)
    # ---------- geada: agulhas e graos brancos em cima do que estava por baixo
    g=np.zeros((S,S),np.float32);r_=np.random.default_rng(15)
    for _ in range(9000):
        a=r_.uniform(0,6.28);l=r_.uniform(4,20);px,py=r_.uniform(0,S,2);q=r_.uniform(.35,1.)
        for ox in (0,-S if px>S/2 else S):
            for oy in (0,-S if py>S/2 else S): cv2.line(g,(int(px+ox),int(py+oy)),(int(px+ox+l*math.cos(a)),int(py+oy+l*math.sin(a))),float(q),1,cv2.LINE_AA)
    w=ruido(8,5);w3=ruido(120,2);gr=np.clip(bor(g,.6)*.7+.5*w3*w,0,1);cor=C(150,178,178)*(.62+.34*w[...,None])+C(96,92,90)*gr[...,None];bu=sm(.66,.86,ruido(5,5))[...,None]*.55;cor=cor*(1-bu)+C(74,96,92)*bu;grava('geada',cor,bor(np.clip(.30*w+.72*gr,0,1),.7),.62+.30*gr-.25*bu[...,0],30)
    # ---------- geada em folha no vidro: ramos que nascem da beirada e dividem. So um canal
    n=768;g=np.zeros((n,n),np.float32);r_=np.random.default_rng(31)
    def ramo(px,py,an,l,w,niv):
        k=max(3,int(l/7))
        for i in range(k):
            t=i/k;qx,qy=px+l/k*math.cos(an),py+l/k*math.sin(an);cv2.line(g,(int(px*8),int(py*8)),(int(qx*8),int(qy*8)),float(w*(1-.55*t)),1 if niv else 2,cv2.LINE_AA,3);an+=r_.uniform(-.05,.05)
            if niv<2:
                for s in (-1,1): ramo(qx,qy,an+s*(1.0-.12*niv),l*(.42 if niv==0 else .30)*(1-t*.85)*r_.uniform(.6,1.1),w*.78,niv+1)
            px,py=qx,qy
    for k in range(46):
        s=k%4;u=r_.uniform(0,n);px,py,an=((u,0,1.57),(u,n,-1.57),(0,u,0),(n,u,3.14))[s];ramo(px,py,an+r_.uniform(-.7,.7),r_.uniform(90,250),r_.uniform(.55,1.),0)
    g=np.clip(g*.85+bor(g,3)*1.1+bor(g,14)*.7,0,1);cv2.imwrite(TX+'geadafolha.jpg',(g*255).astype(np.uint8),[1,86])
    # ---------- cobre vivo: o latao da casa, avermelhado, com pouco azinhavre
    la=cv2.imread(TX+'latao_c.jpg').astype(np.float32);lu=la.mean(2,keepdims=True);lu/=lu.mean();cb=np.array([44,82,150.])*lu**.85;s_=cb.shape[0];az=sm(.66,.84,ruido(7,5,s_))[...,None]*.5;cb=cb*(1-az)+np.array([96,118,70.])*az
    cv2.imwrite(TX+'cobrevivo_c.jpg',np.clip(cb,0,255).astype(np.uint8),[1,88]);import shutil;[shutil.copy(TX+'latao_'+k+'.jpg',TX+'cobrevivo_'+k+'.jpg') for k in 'nh']
    # ---------- manta termica acolchoada: losangos costurados, lona verde encardida
    n=8;a=(x+y)/S*n;b=(x-y)/S*n;da=np.abs(a-np.round(a));db=np.abs(b-np.round(b));co=np.minimum(da,db);pt=(np.sin(np.where(da<db,b,a)*2*np.pi*7)>.0)*sm(.030,.014,co);al=np.sqrt(np.abs(np.sin(a*np.pi)*np.sin(b*np.pi)))**.8;w=ruido(5,5);w2=ruido(40,3);tec=.5+.5*np.sin(x*1.57)*np.sin(y*1.57)
    cor=C(96,118,106)*(.60+.40*al[...,None])*(.80+.34*w2[...,None])+C(160,160,140)*.35*pt[...,None];su=sm(.50,.84,w)[...,None]*.60;cor=cor*(1-su)+C(54,44,30)*su;ne=sm(.60,.85,ruido(9,4))[...,None]*.38;cor=cor*(1-ne)+C(198,212,212)*ne;grava('manta',cor,np.clip(.10+.78*al+.06*tec+.05*w2-.1*pt,0,1),.66+.24*w2,40)
if 'a' in so:
    a0=sys.argv;t=open(D+'/placas.py').read();OUT=J+'art';a=t.index("logo=Image.open");ini=t.index('import sys');b=t.index('def placa(');c=t.index("placa('placa_cacau'");d_=t.index('def papel(');e=t.index("papel('mapa'")
    sys.argv=['x','.',OUT];exec(t[ini:a]+t[b:c]+t[d_:e]);sys.argv=a0
    placa('placa_camarafria','CÂMARA FRIA','SETOR 06  •  FECHE A CORTINA');placa('placa_ventilacao','VENTILAÇÃO','SETOR 06  •  AR QUENTE E AR GELADO');placa('placa_isolamento','ISOLAMENTO','SETOR 06  •  APAGUE A LUZ AO SAIR');placa('placa_cafe','TORRA DE CAFÉ','SETOR 07')
    papel('doc_vento','PARTIDA DOS VENTILADORES','Câmara fria  •  '+ANO,['São quatro ventiladores. Cada um tem um desenho, e o mapa da entrada diz qual é qual.','A ordem de partida está riscada no vidro da câmara, debaixo do gelo. Siga as setas.','Dê corda com a manivela. Fora de ordem, o quadro derruba os quatro.'],'Setor 06',mao='O vidro embaçou inteiro.')
    papel('doc_ar','MESA DE AR','Ventilação  •  '+ANO,['A mesa manda o ar quente e o ar gelado para três bocas.','Cada boca tem um desenho embaixo da geada. Ponha o mesmo desenho na roda e puxe a alavanca.','Ar quente derrete a parede de gelo. Ar gelado endurece a água do fosso.'],'Setor 06',mao='Não troque as rodas. A parede cresce.')
    papel('doc_isola','CÂMARA DE ISOLAMENTO','Ordem de serviço  •  '+ANO,['Três refletores de dez minutos, hoje com menos. Um deles fica dentro da cela.','Só baixe a manta com a cela ocupada.','Lanterna apagada dentro do anel. Ela vai para onde estiver mais claro.'],'Setor 06',mao='Hoje contei uma figura a mais.')
    # numeros dos ventiladores: quatro chapas numa folha so
    im=Image.new('RGB',(512,512),(228,208,166));d=ImageDraw.Draw(im)
    for k,n_ in enumerate(('I','II','III','IV')): X,Y=(k%2)*256,(k//2)*256;d.rectangle([X+10,Y+10,X+245,Y+245],outline=(38,92,84),width=9);tx(d,X+128,Y+128,n_,F('s',118),(30,74,68))
    velho(im,1.3).save(OUT+'/num_menta.jpg',quality=88)
    # rotulo da caixa ChoccoFresh: lateral larga
    im=Image.new('RGB',(768,512),(30,92,82));d=ImageDraw.Draw(im);d.rectangle([0,0,768,512],fill=(34,104,92))
    for k in range(16): d.polygon([(384,330),(384+900*math.cos(k*math.pi/8),330+900*math.sin(k*math.pi/8)),(384+900*math.cos(k*math.pi/8+.2),330+900*math.sin(k*math.pi/8+.2))],fill=(44,122,106))
    d.rectangle([0,356,768,512],fill=(232,216,178));d.rectangle([0,350,768,358],fill=(196,150,80));tx(d,384,150,'ChoccoFresh',F('s',92),(240,226,188));tx(d,384,246,'menta e chocolate',F('s',46),(214,226,196));tx(d,384,412,'24 BARRAS  •  CONSERVE NO FRIO',F('b',38),(92,30,28));tx(d,384,466,'FÁBRICA CHOCCOFUN',F('r',28),(92,60,40));velho(im,1.5).save(OUT+'/caixa_fresh.jpg',quality=88)
if 's' in so:
    from scipy.signal import butter,sosfilt
    SR=44100;R=np.random.default_rng(66);O=J+'som/';T=lambda s:np.arange(int(s*SR))/SR;N=lambda s:R.standard_normal(int(s*SR))
    bp=lambda x,a,b:sosfilt(butter(2,[a,b],'band',fs=SR,output='sos'),x);lp=lambda x,f:sosfilt(butter(2,f,'low',fs=SR,output='sos'),x)
    def lento(s,f): n=int(s*f)+3;return np.interp(np.arange(int(s*SR))/SR*f,np.arange(n),R.random(n))
    def put(x,y,t,g=1): i=int(t*SR);m=min(len(y),len(x)-i);x[i:i+m]+=y[:m]*g
    def gr(n,x,p,volta=False):
        x=x/np.abs(x).max()*p
        if volta: k=int(.25*SR);f=np.linspace(0,1,k);ini=x[:k]*f+x[-k:]*(1-f);x=np.concatenate([ini,x[k:-k]])
        else: x[-900:]*=np.linspace(1,0,900)
        subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(SR),'-ac','1','-i','-','-b:a','96k',O+n+'.mp3'],input=(x*32767).astype('<i2').tobytes(),check=True)
    estalo=lambda f,d:np.sin(2*np.pi*f*T(.09))*np.exp(-T(.09)/d)
    for i in range(3):   # passo dela: peso seco, cristal batendo e lasca caindo
        s=.62;x=np.zeros(int(s*SR));put(x,lp(N(.16),170)*np.exp(-T(.16)/.035),0,7.);put(x,bp(N(.05),900,5200)*np.exp(-T(.05)/.007),.004,1.8)
        for _ in range(26): put(x,estalo(R.uniform(1500,6400),R.uniform(.003,.022)),min(.5,.01+R.exponential(.06)),R.uniform(.12,.7))
        gr(f'cristal{i}',x,.85)
    s=6.25;t=T(s);f=1180+60*lento(s,2)+22*np.sin(2*np.pi*4.3*t);ph=2*np.pi*np.cumsum(f)/SR;x=np.sin(ph)*(.35+.4*lento(s,3))+.22*np.sin(2.01*ph)*lento(s,5)+.20*bp(N(s),900,1700)*lento(s,6);gr('assobio',x,.40,True)   # assobio fino, sempre presente quando ela esta acordada
    s=1.5;t=T(s);f=900+1900*(t/s)**1.7;ph=2*np.pi*np.cumsum(f)/SR;x=(np.sin(ph)+.4*np.sin(1.5*ph))*(t/s)**.7*.6+bp(N(s),1500,7000)*.35*(t/s)
    for _ in range(70): put(x,estalo(R.uniform(1200,6000),R.uniform(.003,.016)),s*.95*R.random()**.6,R.uniform(.2,.9))
    gr('assobio_sobe',x,.85)                                                                                                                                       # aviso: vai investir
    s=1.3;x=np.zeros(int(s*SR));put(x,lp(N(.5),130)*np.exp(-T(.5)/.12),0,8.);put(x,bp(N(.3),300,2600)*np.exp(-T(.3)/.05),0,2.4)
    for _ in range(140): put(x,estalo(R.uniform(900,7600),R.uniform(.004,.03)),min(1.1,R.exponential(.16)),R.uniform(.15,1.))
    gr('estilhaco',x,.95)
    s=6.25;x=lp(N(s),150)*(1+.25*np.sin(2*np.pi*3.2*T(s)))*1.6+bp(N(s),240,900)*.30*(.8+.4*np.sin(2*np.pi*3.2*T(s)))+.10*np.sin(2*np.pi*50*T(s));gr('ventilador',x,.6,True)
    s=2.2;x=np.zeros(int(s*SR))
    for k in range(9): put(x,bp(N(.05),500,3200)*np.exp(-T(.05)/.008),.06+k*.22+.02*R.random(),1.);put(x,estalo(640+40*(k%2),.012),.07+k*.22,.5)
    gr('corda_mola',x+.05*lp(N(s),300),.75)
    s=2.6;x=lp(N(s),420)*np.clip(lento(s,9),.2,1)*np.exp(-((T(s)-1.1)/.9)**2)*1.5;put(x,lp(N(.7),90)*np.exp(-T(.7)/.16),1.75,9.);put(x,bp(N(.4),200,1400)*np.exp(-T(.4)/.06),1.75,2.2);gr('manta_cai',x,.95)
    s=3.;x=np.zeros(int(s*SR))
    for k,f_ in enumerate((171,263,402,655,1020)): put(x,np.sin(2*np.pi*f_*T(2.8))*np.exp(-T(2.8)/(1.1/(1+k*.55))),.01,1/(1+k*.6))
    put(x,lp(N(.2),300)*np.exp(-T(.2)/.03),0,3.);gr('batida_metal',x,.9)
print('ok')
