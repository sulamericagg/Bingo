"""Pecas da cena final, modeladas pelas pranchas da Team Ross: cofre, maleta, nota, cano do gel e camara de criogenia.
Tudo em metros, frente = -y. ERA=1930 faz a versao nova e cheia; o padrao (2027) faz a gasta."""
import math,random,os
from geo import *
import geo,moveis as MV
ERA=int(os.environ.get('ERA','2027'));V30='30' if ERA==1930 else '';ESM='esmcofre'+V30;COU='couromala'+V30;DET=MV.DET
ESC.update(canogel=.72,canogel30=.72,esmcofre=.9,esmcofre30=.9,couromala=.40,couromala30=.34)
c_=lambda a:math.cos(math.radians(a));s_=lambda a:math.sin(math.radians(a));I4=T(0,0,0)
def laco(x0,y0,x1,y1,r,n=4):   # retangulo de canto redondo, anti-horario
    r=max(r,1e-4);p=[]
    for cx,cy,a in ((x1-r,y0+r,-90),(x1-r,y1-r,0),(x0+r,y1-r,90),(x0+r,y0+r,180)): p+=[(cx+r*c_(a+90*k/n),cy+r*s_(a+90*k/n)) for k in range(n+1)]
    return p
def aneis(P,mat,L,M=None,fora=1,ref=0,tampa0=False,tampa1=False):
    """liga aneis [(laco,z)]; fora=1: a face do trecho ref olha para longe do centro"""
    n=len(L[0][0]);g=[[(*l[i%n],z) for l,z in L] for i in range(n+1)];k=0;a,b,c=(Vector(g[0][ref]),Vector(g[1][ref]),Vector(g[0][ref+1]))
    for k in range(n):
        a,b,c=Vector(g[k][ref]),Vector(g[k+1][ref]),Vector(g[k][ref+1]);N=(b-a).cross(c-a)
        if N.length>1e-9: break
    cx=sum(p[0] for p in L[ref][0])/n;cy=sum(p[1] for p in L[ref][0])/n;rad=Vector((a.x-cx,a.y-cy,0));h=N.dot(rad)
    if abs(h)<1e-3*N.length*rad.length: h=N.z
    MV.grade(P,mat,g,M,inv=(h<0)==(fora>0))
    for t,i,s in ((tampa0,0,1),(tampa1,-1,-1)):
        if not t: continue
        l,z=L[i];v=[(*p,z) for p in l];f=tuple(range(n));up=(z>L[1 if i==0 else -2][1])==(fora>0);f=f if up else f[::-1];P.add(v,[f],[uvcaixa(v,f,mat)],mat,M)
def sextavado(P,mat,M,r=.012,h=.010): cil(P,mat,r,0,h,6,M,b=.0015)
def domo(P,mat,M,r=.014,n=12): torno(P,mat,[(r,-.002),(r*1.02,r*.14),(r*.86,r*.50),(r*.46,r*.76),(0,r*.84)],n,M)
def fita(P,mat,pts,w,M,z=.0015):   # friso plano seguindo um caminho fechado no plano xy
    n=len(pts);o=[]
    for i in range(n):
        a,b,c=(Vector(pts[i-1]),Vector(pts[i]),Vector(pts[(i+1)%n]));t=((b-a).normalized()+(c-b).normalized());t=t.normalized() if t.length>1e-6 else (c-b).normalized();N=Vector((t.y,-t.x));o.append((b+N*w/2,b-N*w/2))
    v=[(p.x,p.y,z) for q in o for p in q];f=[(2*i+1,2*i,2*((i+1)%n),2*((i+1)%n)+1) for i in range(n)];P.add(v,f,[uvcaixa(v,q,mat) for q in f],mat,M)
def chanfrado(x0,y0,x1,y1,r,n=6):   # friso do cofre: canto comido para dentro
    p=[]
    for cx,cy,a0 in ((x1,y0,180),(x1,y1,270),(x0,y1,0),(x0,y0,90)): p+=[(cx+r*c_(a0-90*k/n),cy+r*s_(a0-90*k/n)) for k in range(n+1)]
    return p
# ---------------------------------------------------------------- cofre
W_,D_,H0,H1=.46,.62,.13,1.27;AB=(-.365,.245,.345,1.155)   # meia largura, fundo, caixa de z a z, boca (x0,z0,x1,z1)
def cofre(P,M):
    """corpo oco, pes fundidos, prateleiras com cremalheira. Fundo em y=0, frente em y=-D_; x=0 no meio"""
    F=M@R('X',90);xa,za,xb,zb=AB;q=lambda d,r:laco(-W_+d,H0+d,W_-d,H1-d,r,5);b=lambda d,r=.012:laco(xa-d,za-d,xb+d,zb+d,r,5)
    aneis(P,ESM,[(q(.030,.035),0),(q(.009,.052),.009),(q(0,.06),.030),(q(0,.06),D_-.030),(q(.009,.052),D_-.009),(q(.030,.035),D_),(b(.030,.02),D_),(b(.026,.018),D_-.004),(b(.026,.018),D_-.016)],F,1,2,tampa0=True)
    aneis(P,'latao',[(b(.026,.018),D_-.016),(b(.012),D_-.014),(b(.006),D_-.022)],F,1,0);aneis(P,ESM,[(b(.006),D_-.022),(b(0),D_-.03),(b(0),.10)],F,-1,1)
    v=[(*p,.10) for p in b(0)];f=tuple(range(len(v)));P.add(v,[f],[uvcaixa(v,f,ESM)],ESM,F)
    for s in (-1,1):                                                    # almofada rebaixada dos lados
        L=M@T(s*W_,0,0)@R('Z',90*s)@R('X',90);o=lambda d,r:laco((-D_+.05+d if s>0 else .05+d),H0+.07+d,(-.05-d if s>0 else D_-.05-d),H1-.07-d,r,3)
        aneis(P,ESM,[(o(-.004,.02),-.001),(o(-.003,.02),.0025),(o(.003,.016),.0025),(o(.004,.015),-.001)],L,1,0)
    for z in (.545,.85): caixa(P,ESM,xa-.002,-D_+.06,z,xb+.002,-.10,z+.012,.002,1,M);caixa(P,'latao',xa+.001,-D_+.054,z-.001,xb-.001,-D_+.0605,z+.013,.002,1,M)
    for x,s in ((xa,1),(xb,-1)):
        for y in (-.16,-D_+.11):
            caixa(P,'aco',min(x,x+s*.004),y-.011,za+.02,max(x,x+s*.004),y+.011,zb-.02,0,1,M)
            for k in range(13): caixa(P,'borracha',min(x,x+s*.0048),y-.004,za+.06+.064*k,max(x,x+s*.0048),y+.004,za+.068+.064*k,0,1,M)
    for sx in (-1,1):                                                   # pes
        for y0,sy in ((-D_,-1),(0,1)):
            C=M@T(sx*W_,y0,0);pr=[(-.016,.145,0),(-.016,.145,.014),(-.010,.130,.022),(.006,.105,.040),(.012,.100,.066),(.012,.112,.094),(.010,.135,.118),(.008,.170,H0+.004)]
            aneis(P,ESM,[(laco(min(-sx*a,-sx*b_),min(-sy*a,-sy*b_*.86),max(-sx*a,-sx*b_),max(-sy*a,-sy*b_*.86),.008,2),z) for a,b_,z in pr],C,1,0,tampa0=True,tampa1=True)
    for x,z in ((-W_+.05,H0+.055),(W_-.05,H0+.055),(-W_+.05,H1-.055),(W_-.05,H1-.055),(-W_+.045,(H0+H1)/2)): domo(P,'latao',M@T(x,-D_,z)@R('X',90),.021)
    for z in (.46,.94): caixa(P,ESM,.405,-D_-.030,z-.065,.438,-D_+.01,z+.065,.006,2,M)
DOB=(.395,-D_-.026)   # eixo da dobradica
def porta():
    """porta do cofre, origem no eixo da dobradica (z=0 no chao do cofre). Abre girando +z"""
    q=Peca();M=T(-DOB[0],-DOB[1],0);F=M@R('X',90);xa,za,xb,zb=AB;b=lambda d,r=.014:laco(xa-d,za-d,xb+d,zb+d,r,5);y=D_
    aneis(q,ESM,[(b(-.030,.01),y-.085),(b(-.024,.012),y-.080),(b(-.024,.012),y-.040),(b(-.008,.012),y-.038),(b(-.008,.012),y-.018),(b(.022,.016),y-.016),(b(.022,.016),y+.008),(b(.018,.014),y+.0125),(b(.012,.012),y+.0125),(b(.010,.011),y+.0105),(b(.006,.010),y+.0105),(b(.004,.009),y+.0125)],F,1,1,tampa0=True,tampa1=True)
    fr=F@T(0,0,y+.0125);fita(q,'latao',chanfrado(xa+.045,za+.045,xb-.045,zb-.045,.040),.0055,fr);tr=F@T(0,0,y-.085)@R('Y',180);fita(q,'latao',chanfrado(-xb+.06,za+.06,-xa-.06,zb-.06,.030),.005,tr)
    for x in (-xb+.045,-xa-.045):
        for z in (za+.045,zb-.045): domo(q,'latao',tr@T(x,z,0),.011,10)
    for z in (.38,.70,1.02): cil(q,'latao',.019,0,.030,16,M@T(xa+.0245,-y+.060,z)@R('Y',-90),b=.003)
    # segredo
    cx=-.010;S_=fr@T(cx,.985,0);torno(q,'latao',[(.074,0),(.076,.004),(.072,.012),(.066,.014),(.063,.010)],40,S_);n=40;v=[(.0632*c_(360*k/n),.0632*s_(360*k/n),.011) for k in range(n)];q.add(v,[tuple(range(n))],[[(.5+.5*a/.0632,.5+.5*c/.0632) for a,c,_ in v]],'art_segredo_disco',S_)
    torno(q,'borracha',[(.036,.011),(.036,.020),(.031,.024)],30,S_);torno(q,'latao',[(.031,.024),(.030,.040),(.027,.043),(.012,.043),(.010,.041),(0,.041)],30,S_);caixa(q,'latao',-.0016,.070,.012,.0016,.078,.018,.0005,1,S_)
    # puxador em gota
    G=fr@T(-.225,.775,0);torno(q,'latao',[(.030,0),(.031,.004),(.024,.010),(.014,.012),(.012,.030),(0,.030)],24,G);esf=[(.021*s_(a),-.021*c_(a)) for a in range(0,181,18)];torno(q,'latao',esf,20,G@T(0,0,.040));torno(q,'latao',[(.0,-.022),(.010,-.022),(.013,-.027),(.010,-.032),(.009,-.040),(.013,-.085),(.0185,-.150),(.019,-.166),(.014,-.172),(.016,-.177),(.011,-.184),(0,-.186)][::-1],20,G@T(0,0,.040)@R('X',-90))
    for z in (.46,.94):                                                  # dobradica
        caixa(q,ESM,-.085,-.014,z-.065,-.014,.020,z+.065,.006,2);cil(q,ESM,.018,z-.062,z+.062,14,b=.003)
        for s in (-1,1): torno(q,'latao',[(.018,0),(.021,.003),(.021,.012),(.017,.016),(.017,.036),(.021,.040),(.021,.050),(.014,.058),(0,.060)],16,T(0,0,z+s*.062)@(I4 if s>0 else R('X',180)))
        for d in (-.04,.04): domo(q,ESM,T(-.055,-.014,z+d)@R('X',90),.007,8)
    return q
def volante():
    """volante de seis raios; origem no eixo, sai para -y"""
    q=Peca();M=R('X',90);torno(q,'latao',[(.046,0),(.048,.004),(.040,.010),(.024,.012),(.022,.050),(.034,.054),(.036,.070),(.028,.078),(.016,.080),(.014,.083),(0,.084)],26,M)
    torno(q,'latao',[(.128+.0125*c_(a),.062+.0125*s_(a)) for a in range(0,361,36)],44,M)
    for k in range(6): a=60*k+30;MV.haste(q,'latao',[(.028*c_(a),.028*s_(a),.062),(.07*c_(a),.07*s_(a),.062),(.122*c_(a),.122*s_(a),.062)],[(.0095,.0095),(.0070,.0070),(.0088,.0088)],8,4,M,(0,0,1),1.,tampa=False)
    return q
VOL=(-.010,-D_-.0125,.715)   # lugar do volante no corpo fechado
# ---------------------------------------------------------------- maleta
MW,MD,MT,ML=.47,.33,.078,.046   # largura, fundo, altura da bandeja e da tampa
def _costura(q,pts,M,mat='cordao',e=.0046,v=.0036,l=.0013):
    L=[Vector(p) for p in pts];o=0
    for a,b in zip(L,L[1:]):
        d=b-a;n=max(1,int(d.length/(e+v)));t=d.normalized();s=Vector((-t.y,t.x))*l/2
        for k in range(n): c=a+t*((k+.5)*d.length/n);p=[c-t*e/2-s,c+t*e/2-s,c+t*e/2+s,c-t*e/2+s];w=[(x.x,x.y,.0007) for x in p];q.add(w,[(0,1,2,3)],[uvcaixa(w,(0,1,2,3),mat)],mat,M)
def _casca(q,h,M,forro='juta'):   # caixa de couro aberta para +z, origem no centro do fundo
    w,d=MW/2,MD/2;o=lambda e,r:laco(-w+e,-d+e,w-e,d-e,r,4)
    aneis(q,COU,[(o(.016,.016),0),(o(.0045,.026),.0035),(o(0,.030),.013),(o(0,.030),h-.003),(o(.0015,.029),h),(o(.0055,.025),h)],M,1,2,tampa0=True)
    aneis(q,forro,[(o(.0055,.025),h),(o(.007,.024),h-.003),(o(.007,.024),.016),(o(.014,.018),.007)],M,-1,1);v=[(*p,.007) for p in o(.014,.018)];f=tuple(range(len(v)));q.add(v,[f],[uvcaixa(v,f,forro)],forro,M)
    for sx in (-1,1):                                                    # cantoneira de couro com tachas
        for sy in (-1,1):
            k=[p for p in o(-.0016,.0316) if p[0]*sx>w-.034 and p[1]*sy>d-.034];k=[((w-.042)*sx,k[0][1] if abs(k[0][1])>abs(k[-1][1]) else k[-1][1])]+(k if abs(k[0][1])>abs(k[-1][1]) else k[::-1])+[((w+.0016)*sx,(d-.042)*sy)]
            g=[[(x*(1-.0),y,z) if z>.012 else (x-sx*.012*(1-z/.012),y-sy*.012*(1-z/.012),z-.0006) for z in (0,.005,.012,.030,.044)] for x,y in k];MV.grade(q,COU,g,M,inv=sx*sy>0)
            domo(q,'latao',M@T((w-.030)*sx,(d+.0016)*sy,.026)@R('X',90*-sy),.0042,8);domo(q,'latao',M@T((w+.0016)*sx,(d-.030)*sy,.026)@R('Y',90*sx),.0042,8)
    f=M@T(0,-d,0)@R('X',90);_costura(q,[(-w+.046,h-.006),(w-.046,h-.006)],f);_costura(q,[(-w+.046,.010),(w-.046,.010)],f)
def _cinta(q,x,h,M,de,ate):   # correia que abraca a casca por fora
    w=.016;d=MD/2;e=.0036;c=[(-d-e,ate),(-d-e,.012),(-d+.010,-e),(d-.010,-e),(d+e,.012),(d+e,de)]
    k=[[(x-w,y,z),(x+w,y,z)] for y,z in c];MV.grade(q,COU,k,M,inv=False)
    for s in (-1,1): MV.grade(q,COU,[[(x+s*w,y,z),(x+s*w,y*(1-e*1.2/abs(y)) if abs(y)>=d else y,z+(e if z<0 else 0))] for y,z in c],M,inv=s<0)
def maleta(rg):
    """bandeja com o dinheiro; origem no centro do fundo, aberta para cima"""
    q=Peca();_casca(q,MT,I4);d=MD/2
    for x in (-.135,.135):
        _cinta(q,x,MT,I4,MT-.002,MT-.002);B=T(x,-d-.0045,MT-.030)@R('X',90);o=lambda e,r:laco(-.0225+e,-.0265+e,.0225-e,.0265-e,r,3);aneis(q,'latao',[(o(0,.005),0),(o(0,.005),.0035),(o(.0045,.003),.0035),(o(.0045,.003),0)],B,1,0);cil(q,'latao',.0016,-.020,.020,8,B@T(0,0,.0045)@R('Y',90));cil(q,'latao',.0014,-.004,.0235,6,B@T(0,0,.0055)@R('X',-90)@T(0,0,.0))
        g=[[(x-.0125*k,-d-.0055-.004*math.sin(z_*3),MT-.022-.052*z_),(x+.0125*k,-d-.0055-.004*math.sin(z_*3),MT-.022-.052*z_)] for z_,k in ((0,1),(.4,1),(.75,1),(.9,.72),(1,.1))];MV.grade(q,COU,g,I4,inv=False)
    L=T(0,-d-.001,MT-.034)@R('X',90);o=lambda e:laco(-.031+e,-.027+e,.031-e,.027-e,.003,2);aneis(q,'latao',[(o(0),0),(o(0),.0035),(o(.001),.0045)],L,1,0,tampa1=True);torno(q,'latao',[(.0125,.0045),(.0125,.0068),(.0110,.0076),(0,.0076)],22,L);cil(q,'borracha',.0026,.0074,.0080,10,L@T(0,.002,0));caixa(q,'borracha',-.0011,-.0065,.0074,.0011,.001,.0080,0,1,L)
    for x in (-.024,.024):
        for y in (-.020,.020): domo(q,'latao',L@T(x,y,.0045),.0026,8)
    (_cheia if ERA==1930 else _podre)(q,rg);return q
NW,NH=.206,.0515
def _uvn(x,y,v=0): return ((x/NW+.5),(.5 if v==0 else 0)+(y/NH+.5)*.5)
def _cheia(q,rg):
    for i in (-1,1):
        for j in range(5):
            if i>0 and j==2: h=.040
            else: h=.052+rg.uniform(-.004,.003)
            M=T(i*.1085+rg.uniform(-.002,.002),-.122+.061*j,.0075)@R('Z',rg.uniform(-1.3,1.3));caixa(q,'marfim',-NW/2,-NH/2,0,NW/2,NH/2,h,.0006,1,M);k=j%2;v=[(x,y,h+.0005) for x,y in ((-NW/2,-NH/2),(NW/2,-NH/2),(NW/2,NH/2),(-NW/2,NH/2))];q.add(v,[(0,1,2,3)],[[_uvn(a,b,k) for a,b,_ in v]],'art_nota',M);caixa(q,'papelao',-.016,-NH/2-.0006,-.0003,.016,NH/2+.0006,h+.0011,.0004,1,M)
def _rasgada(q,rg,M,falta=.45,onda=.010,lado=None):
    """nota comida: grade com borda roida por ruido, enrolada"""
    n,m=12,5;f0=[rg.uniform(0,6.28) for _ in range(6)];cx,cy=rg.uniform(-.5,.5),rg.uniform(-.5,.5);k=rg.randrange(2) if lado is None else lado
    def p(i,j):
        u,v=i/n-.5,j/m-.5;x=u*NW+.003*math.sin(9*v+f0[0]);y=v*NH+.003*math.sin(17*u+f0[1]);z=onda*(math.sin(5*u+f0[2])+.6*math.sin(11*u+4*v+f0[3]))+onda*1.6*max(0,abs(u)-.28)*3*(1 if f0[4]>3 else .2);return (x,y,z)
    vive=lambda i,j:math.hypot((i+.5)/n-.5-cx*.9,((j+.5)/m-.5-cy)*.5)>falta*.55+.07*math.sin(i*2.1+j*1.7+f0[5])
    v=[];fs=[];uv=[];ix={}
    for i in range(n):
        for j in range(m):
            if not vive(i,j): continue
            c=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
            viz=[vive(a,b) if 0<=a<n and 0<=b<m else 1 for a,b in ((i-1,j),(i+1,j),(i,j-1),(i,j+1))];
            if (not viz[1] or not viz[3]) and rg.random()<.6: c=c[:2]+c[3:]
            elif (not viz[0] or not viz[2]) and rg.random()<.6: c=c[1:]
            for e in c:
                if e not in ix: ix[e]=len(v);v.append(p(*e))
            [(fs.append(tuple(ix[e] for e in z)),uv.append([_uvn(*v[ix[e]][:2],k) for e in z])) for z in ([c] if len(c)==3 else [c[:3],[c[0],c[2],c[3]]])]
    if fs: q.add(v,fs,uv,'art_nota',M);q.add([(a,b,z-.0006) for a,b,z in v],[f[::-1] for f in fs],[u[::-1] for u in uv],'art_nota',M)
def _podre(q,rg):
    al=lambda x,y:.020+.014*math.sin(7*x+1)*math.sin(11*y+2)+.016*math.exp(-((x-.08)**2+(y-.04)**2)/.010)+.020*math.exp(-((x+.10)**2+(y+.05)**2)/.012)
    MV.grade(q,'reboco',[[(-.222+.444*i/22,-.152+.304*j/16,.008+max(0,al(-.222+.444*i/22,-.152+.304*j/16)+rg.uniform(-.004,.004))*min(1,min(i,22-i,j,16-j)/2+.35)) for j in range(17)] for i in range(23)],I4)
    for i,j,h in ((-1,1,.036),(-1,3,.030),(1,0,.030),(1,3,.040)):       # o que sobrou dos macos
        M=T(i*.1085,-.122+.061*j,.010)@R('Z',rg.uniform(-5,5))@R('Y',rg.uniform(-4,4))
        for k in range(7): _rasgada(q,rg,M@T(rg.uniform(-.004,.004),rg.uniform(-.003,.003),h*k/7)@R('Z',rg.uniform(-3,3)),rg.uniform(.05,.45),.0022,k%2)
    for k in range(46 if DET>=1 else 34):
        x,y=rg.uniform(-.15,.15),rg.uniform(-.11,.11);_rasgada(q,rg,T(x,y,al(x,y)+.014+rg.uniform(0,.014))@R('Z',rg.uniform(0,360))@R('X',rg.uniform(-16,16))@R('Y',rg.uniform(-10,10)),rg.uniform(.45,.95),rg.uniform(.004,.010))
    for k in range(170):                                                 # farelo
        x,y=rg.uniform(-.20,.20),rg.uniform(-.135,.135);a=rg.uniform(.003,.011);M=T(x,y,al(x,y)+.012)@R('Z',rg.uniform(0,360))@R('X',rg.uniform(-30,30));v=[(-a,-a*.6,0),(a*.8,-a*.4,0),(a*.5,a*.7,0),(-a*.6,a*.5,0)];f=(0,1,2,3);q.add(v,[f,f[::-1]],[uvcaixa(v,f,'papelao')]*2,('papelao','marfim','art_nota')[k%3],M)
def maletat(rg):
    """tampa; origem no eixo da dobradica (fundo), fechada: vai para -y, z de 0 a ML"""
    q=Peca();C=T(0,-MD/2,ML)@R('X',180);d=MD/2;_casca(q,ML,C)
    for x in (-.135,.135):
        _cinta(q,x,ML,C,ML-.002,ML-.002)
    # alca com aneis de latao, na borda da frente
    A_=T(0,-MD,ML*.52)@R('X',90)
    for s in (-1,1): caixa(q,'latao',s*.078-.026,-.009,0,s*.078+.026,.009,.003,.001,1,A_);[domo(q,'latao',A_@T(s*.078+e,0,.003),.0028,8) for e in (-.020,.020)];MV.haste(q,'latao',[(s*.078-.012,0,.002),(s*.078-.012,0,.014),(s*.078,0,.019),(s*.078+.012,0,.014),(s*.078+.012,0,.002)],[(.0022,.0022)]*5,8,10,A_,(0,1,0),1.)
    MV.haste(q,COU,[(-.076,0,.014),(-.073,0,.034),(-.054,0,.049),(0,0,.054),(.054,0,.049),(.073,0,.034),(.076,0,.014)],[(.0065,.008),(.0085,.0095),(.0105,.0115),(.0110,.0125),(.0105,.0115),(.0085,.0095),(.0065,.008)],14,26,A_,(0,1,0),.85)
    # forro com bolso franzido: inteiro em 1930, rasgado em 2027
    N=44 if DET>=1 else 30;F=C;wl=MW/2-.022;rz=[rg.uniform(0,6.28) for _ in range(4)]
    for s in (-1,1):
        g=[]
        for i in range(N+1):
            u=i/N;x=s*(.006+(wl-.010)*u);co=0 if ERA==1930 else max(0,.075*math.sin(5*u+rz[s+1])+.045*math.sin(13*u+rz[2])+.02*math.sin(31*u)) ;alto=.145+.008*math.sin(math.pi*u)*-1-co;g.append([(x,MD/2-.028-alto*j/8,.010+(.011*math.sin(math.pi*min(1,j/8*.9))+.0035*math.sin(u*math.pi*22)*(.35+.65*j/8))*min(1,8*u,8*(1-u))) for j in range(9)])
        MV.grade(q,'juta',g,F,inv=s>0);MV.grade(q,'juta',[[(a,b,c-.0012) for a,b,c in l] for l in g],F,inv=s<0)
        if ERA==1930:
            for k in range(2): x=s*(.07+.07*k);a=5*(k-.5);M=F@T(x,.0+.012*k,.009-.001*k)@R('Z',a+90*0)@R('X',180);v=[(u,w,0) for u,w in ((-NW*.36,-NH/2),(NW*.36,-NH/2),(NW*.36,NH/2),(-NW*.36,NH/2))];q.add(v,[(0,1,2,3),(3,2,1,0)],[[_uvn(a_*1.38,b_,k) for a_,b_,_ in v],[_uvn(a_*1.38,b_,k) for a_,b_,_ in v][::-1]],'art_nota',M)
    return q
# ---------------------------------------------------------------- cano do gel
CR,CE=.112,.010;CANO='canogel'+V30   # raio e parede
_dz=lambda a:.052*math.sin(math.radians(a*2+40))+.030*math.sin(math.radians(a*5+10))+.020*abs(((a*11/360)%1)*2-1)-.018+.012*abs(((a*27/360)%1)*2-1)
def cano_rasgado(P,x0,x1,M=I4,rasga=(0,0),mat='canogel',abre=.0):
    """cano com parede de verdade entre x0 e x1; rasga=(1,0) deixa a boca da esquerda roida, na mesma linha do pedaco vizinho"""
    N=54;g=[];h=[]
    for i in range(N+1):
        a=360*i/N;xs=[];e0=x0+(_dz(a%360) if rasga[0] else 0);e1=x1+(_dz(a%360) if rasga[1] else 0);K=7
        for j in range(K+1):
            t=j/K;x=e0+(e1-e0)*t;b=0
            if rasga[0]: b+=abre*max(0,1-(x-e0)/.11)**2*(.5+.5*math.sin(math.radians(a*5)))
            if rasga[1]: b+=abre*max(0,1-(e1-x)/.11)**2*(.5+.5*math.sin(math.radians(a*5)))
            xs.append((x,(CR+b)*c_(a),(CR+b)*s_(a)))
        g.append(xs);h.append([(x,y*(1-CE/CR),z*(1-CE/CR)) for x,y,z in xs])
    MV.grade(P,mat,g,M,inv=False);MV.grade(P,'ferrugem',h,M,inv=True)
    for k,i0 in ((0,True),(-1,False)): MV.grade(P,'ferrugem',[[a[k],b[k]] for a,b in zip(g,h)],M,inv=i0)
def flange2(P,x,M=I4,lados=(-1,1),mat='ferro',n=12):
    """par de flanges com folga no meio e parafuso sextavado"""
    for s in lados:
        F=M@T(x+s*.003,0,0)@R('Y',90*s);torno(P,mat,[(CR-.002,0),(.168,0),(.172,.003),(.172,.021),(.168,.025),(CR+.018,.025),(CR+.006,.034),(CR-.002,.036)],36,F)
        for k in range(n): a=360*(k+.5)/n;sextavado(P,mat,F@T(.146*c_(a),.146*s_(a),.025)@R('Z',a),.0135,.011);cil(P,mat,.006,.034,.044,8,F@T(.146*c_(a),.146*s_(a),0))
def suporte(P,x,zt,M=I4,mat='ferro'):
    """abracadeira, coluna com maos-francesas e chapa no teto; zt = altura do teto acima do eixo"""
    B_=M@T(x,0,0);r=CR+.002;aro=[(r,-.030),(r+.008,-.030),(r+.008,.030),(r,.030)];torno(P,mat,aro,36,B_@R('Y',90));caixa(P,mat,-.045,-.052,r+.002,.045,.052,r+.085,.005,1,B_);h0,h1=r+.07,zt-.016
    for s in (-1,1): caixa(P,mat,-.030,s*.030-.005,h0,.030,s*.030+.005,h1,.002,1,B_)
    caixa(P,mat,-.006,-.030,h0,.006,.030,h1,.0,1,B_);caixa(P,mat,-.055,-.045,zt-.085,.055,.045,zt-.012,.006,1,B_);caixa(P,mat,-.145,-.115,zt-.018,.145,.115,zt+.01,.004,1,B_)
    for s in (-1,1):
        for y in (-.035,.035): v=[(s*.045,y-.005,r+.006),(s*.135,y-.005,r-.030),(s*.135,y-.005,r-.018),(s*.050,y-.005,r+.085)];w=v+[(a,b+.010,c) for a,b,c in v];f=[(0,1,2,3),(7,6,5,4),(3,2,6,7),(0,3,7,4),(1,0,4,5),(2,1,5,6)];f=f if s>0 else [z[::-1] for z in f];P.add(w,f,[uvcaixa(w,z,mat) for z in f],mat,B_)
        for y in (-.085,.085): sextavado(P,mat,B_@T(s*.115,y,zt-.018)@R('X',180),.013,.012)
        sextavado(P,mat,B_@T(0,s*.052,r+.030)@R('X',-90*s),.010,.009);sextavado(P,mat,B_@T(0,s*.052,r+.060)@R('X',-90*s),.010,.009);sextavado(P,mat,B_@T(0,s*(r+.008),0)@R('X',-90*s),.012,.010)
# ---------------------------------------------------------------- camara de criogenia
def camara(P,M,teto,movel_,k,LU,fundo=True):
    """casco verde rebitado com domo, porta de vidro com dobradica a direita, estofado capitone por dentro e, a esquerda, a caixa de comando
    com relogio, lampada de gaiola e tres chaves. Por dentro: piso z .47, teto 2.52, raio livre .56, encosto em y=+.36"""
    from laboratorio import rebites,relog,etiq
    G='chapaverde';C=lambda r,a,z_:(r*s_(a),-r*c_(a),z_);ai,z0,z1=42,.66,2.36;G2=180/math.pi;fi=DET>=1 or fundo
    tr=lambda mat,pf,n=36:torno(P,mat,pf,n,M)
    # base com quatro orelhas aparafusadas
    tr(G,[(0,0),(.82,0),(.835,.015),(.835,.085),(.815,.105),(.775,.115),(.755,.135),(.745,.40),(.765,.425),(.765,.455),(.735,.47),(0,.47)],44);tr('latao',[(.766,.428),(.772,.432),(.772,.448),(.766,.452)],44)
    for a in (40,140,220,320):
        B_=M@T(*C(.80,a,0))@R('Z',a);caixa(P,G,-.075,-.085,0,.075,.06,.105,.016,2,B_);caixa(P,G,-.045,-.040,.105,.045,.06,.43,.016,2,B_);torno(P,'latao',[(.026,0),(.027,.008),(.022,.012),(0,.012)],12,B_@T(0,-.040,.345)@R('X',90))
        for s in (-1,1): sextavado(P,'latao',B_@T(s*.045,-.055,.105),.014,.012)
    # casco
    cas=lambda a0,a1,h0,h1,n:MV.grade(P,G,[[C(.705,a0+(a1-a0)*i/n,h) for h in (h0,(h0+h1)/2,h1)] for i in range(n+1)],M,inv=False)
    cas(ai+4,360-ai-4,.46,2.50,20);cas(-ai-4,ai+4,.46,z0-.04,6);cas(-ai-4,ai+4,z1+.04,2.50,6)
    for s in (-1,1): MV.grade(P,G,[[C(r,s*d,h) for h in (.47,1.5,2.50)] for r,d in ((.7045,ai+4),(.66,ai+6),(.60,ai+13))],M,inv=s>0)   # batente por dentro, do casco ate o estofado
    for h0,h1 in ((.46,z0-.04),(z1+.04,2.50)): MV.grade(P,G,[[C(.692,-ai-4+(2*ai+8)*i/8,h) for h in (h0,h1)] for i in range(9)],M,inv=True)
    for a in (ai+12,360-ai-12,128,232):                                 # tiras verticais rebitadas
        MV.grade(P,G,[[C(r,a+d,h) for h in (.47,1.5,2.50)] for r,d in ((.704,-2.9),(.712,-2.6),(.712,2.6),(.704,2.9))],M,inv=False);rebites(P,M,[],.01)
        for j in range(9): rebites(P,M@T(*C(.712,a,.56+.235*j))@R('Z',a),[(0,0,0)],.011,'latao')
    for a,w_,h0,h1 in ((96,.17,1.20,1.95),(180,.24,1.05,2.15),(180,.13,.62,.86)):   # tampas de inspecao
        aw=w_/.705*G2;o=lambda e,r:laco(a/G2*.705-w_+e,h0+e,a/G2*.705+w_-e,h1-e,r,3);enr=lambda l,d:[C(.705+d,x/.705*G2,z) for x,z in l];L=[enr(o(0,.03),.0),enr(o(0,.03),.006),enr(o(.006,.026),.008)];n=len(L[0]);MV.grade(P,G,[[l[i%n] for l in L] for i in range(n+1)],M,inv=False)
        zs=[h0+.006+(h1-h0-.012)*j/2 for j in range(3)];MV.grade(P,G,[[C(.7128,a-aw+.5+(2*aw-1)*i/4,z) for z in (h0+.026,h1-.026)] for i in range(5)],M,inv=False)
        for s in (-1,1):
            for j in range(3): aa=a+s*(aw-2.2);rebites(P,M@T(*C(.7128,aa,h0+.04+(h1-h0-.08)*j/2))@R('Z',aa),[(0,0,0)],.009,'latao')
    # domo em gomos, aro rebitado e chamine de latao
    tr(G,[(.705,2.50),(.735,2.505),(.742,2.515),(.742,2.555),(.735,2.565),(.716,2.575),(.700,2.64),(.655,2.725),(.575,2.80),(.45,2.855),(.30,2.885),(.16,2.895)],44)
    for j in range(22): a=360*j/22;rebites(P,M@T(*C(.742,a,2.535))@R('Z',a),[(0,0,0)],.011,'latao')
    for a in range(20,380,60): MV.haste(P,G,[C(.712,a,2.58),C(.664,a,2.725),C(.58,a,2.805),C(.44,a,2.866),C(.19,a,2.897)],[(.012,.006)]*5,6,9,M,(0,0,1),.8,tampa=False)
    tr('latao',[(.20,2.885),(.205,2.90),(.20,2.915),(.15,2.92),(.135,2.935),(.135,2.985),(.150,2.99),(.150,3.015),(.118,3.03),(.112,3.14),(.124,3.15),(.124,3.20),(.105,3.215),(.105,3.30),(0,3.30)],30)
    for j in range(8): sextavado(P,'latao',M@T(.178*c_(45*j+20),.178*s_(45*j+20),2.915),.012,.010)
    if teto: q_=M@Vector((0,0,0));P.solto=1;tubo(P,'latao',[tuple(M@Vector((0,0,3.28))),tuple(M@Vector((0,0,teto(q_))))],.060,14);P.solto=0
    # dentro: chapa no fundo, estofado capitone, travesseiro, correias soltas e luz no teto
    tr('latao',[(.50,2.5195),(.50,2.505),(.47,2.500),(.455,2.5195)],30);tr('lampada',[(.455,2.515),(.30,2.508),(0,2.508)],20);tr('ferro',[(.60,.4705),(.60,.474),(0,.474)],24);torno(P,'aco',[(.62,2.52),(0,2.52)],24,M)
    import escritorio as E
    ps=[];bx,by=.285,.372;aq=math.degrees(math.atan2(bx,by))            # planta do estofado: reto no encosto, acompanha o casco dos lados
    for i in range(9): ps.append(((-bx+2*bx*i/8),by,0,-1))
    a1=180-ai-10;a0=aq+8;ld=[]
    for i in range(1,8): a=a0+(a1-a0)*i/7;r=.64;t=min(1,i/2);x=bx+(r*s_(a)-bx)*t if t<1 else r*s_(a);y=by+(r*c_(a)-by)*t if t<1 else r*c_(a);ld.append((x,y,-s_(a),-c_(a)))
    ps=[(-x,y,-nx,ny) for x,y,nx,ny in ld[::-1]]+ps+ld;s_l=[0]
    for a,b in zip(ps,ps[1:]): s_l.append(s_l[-1]+math.dist(a[:2],b[:2]))
    Lt=s_l[-1];n,m=(56,60) if fi else (26,20);px,pz=.150,.185;g=[];bots=[]
    def em(s):
        i=next((i for i in range(1,len(ps)) if s_l[i]>=s),len(ps)-1);u=(s-s_l[i-1])/(s_l[i]-s_l[i-1]);a,b=ps[i-1],ps[i];return [a[j]+(b[j]-a[j])*u for j in range(4)]
    def relevo(s,z):
        u=(s-Lt/2)/px;v=(z-.62)/pz;a,b=u+v/1.0,u-v/1.0;f=lambda q:abs((q%1)-.5)*2;k=1-max(f(a),f(b))**7;bt=min((a%1),1-(a%1))**2+min((b%1),1-(b%1))**2;return .034*k**.55-.016*math.exp(-bt/.012)
    for i in range(n+1):
        s=Lt*i/n;x,y,nx,ny=em(s);l=math.hypot(nx,ny) or 1;bo=min(1,min(i,n-i)/2);g.append([(x+nx/l*relevo(s,z)*bo,y+ny/l*relevo(s,z)*bo,z) for z in [.474+2.03*j/m for j in range(m+1)]])
    e0=ESC[COU];ESC[COU]=.95;E.sup(P,COU,g,M);ESC[COU]=e0              # uv corrido: o couro nao quebra em cada gomo
    if fi:
        for iv in range(-1,12):
            for iu in range(-9,10):
                if (iu+iv)%2: continue
                s=Lt/2+iu*px/2;z=.62+iv*pz/2
                if .05<s<Lt-.05 and .5<z<2.48: x,y,nx,ny=em(s);l=math.hypot(nx,ny) or 1;h=relevo(s,z);torno(P,'latao',[(.011,-.002),(.010,.004),(0,.007)],8,M@T(x+nx/l*h,y+ny/l*h,z)@R('Z',math.degrees(math.atan2(nx,-ny)))@R('X',90))
    E.almofada(P,COU,.40,.20,.11,M@T(0,.325,2.17)@R('X',90),.34,[(x_,0) for x_ in (-.1,.1)],26,12,.012)
    if fi:
        for s in (-1,1):                                                # suspensorios abertos, caidos dos lados do encosto
            for (x0_,zt,zb) in ((.215,2.02,1.28),(.235,1.02,.70)):
                l=zt-zb;cm=[(s*x0_,.335,zt),(s*(x0_+.03),.318,zt-.10*l),(s*(x0_+.075),.300,zt-.45*l),(s*(x0_+.088),.285,zt-.8*l),(s*(x0_+.080),.270,zb)];MV.haste(P,COU,cm,[(.021,.0035)]*5,8,14,M,(0,1,0),.35);B_=M@T(s*(x0_+.083),.276,zb+.05)@R('X',82)
                oo=lambda e,r:laco(-.029+e,-.022+e,.029-e,.022-e,r,2);aneis(P,'latao',[(oo(0,.005),0),(oo(0,.005),.005),(oo(.007,.003),.005),(oo(.007,.003),0)],B_,1,0);caixa(P,'latao',-.030,-.014,-.003,.030,.014,.010,.003,1,M@T(s*x0_,.326,zt)@R('X',86))
            MV.haste(P,COU,[(s*.285,.345,1.20),(s*.335,.27,1.185),(s*.37,.17,1.12),(s*.375,.12,1.0),(s*.37,.11,.93)],[(.0035,.024)]*5,8,12,M,(0,0,1),.35);caixa(P,'latao',-.006,-.034,-.030,.006,.034,.030,.004,1,M@T(s*.37,.11,.92))
    # torneira do fundo, com chapa
    B_=M@T(0,-.748,.255);caixa(P,'latao',-.125,-.012,-.085,.125,.02,.085,.008,2,B_);[domo(P,'latao',B_@T(x,-.012,z)@R('X',90),.011,8) for x in (-.10,.10) for z in (-.06,.06)];torno(P,'latao',[(.046,.010),(.046,.022),(.034,.028),(.030,.05),(0,.05)],18,B_@R('X',90));tubo(P,'latao',[tuple(B_@Vector(p)) for p in ((0,-.03,0),(0,-.095,0),(0,-.095,-.085))],.021,12,curva=.03);torno(P,'latao',[(.021,0),(.027,.002),(.027,.018),(.021,.02)],14,B_@T(0,-.095,-.090))
    # caixa de comando a esquerda
    X,Y=-.90,-.06;B_=M@T(X,Y,0);yf=-.115;caixa(P,G,-.13,yf,1.02,.13,.11,1.92,.018,2,B_);caixa(P,G,-.145,yf-.012,1.885,.145,.12,1.935,.008,1,B_);caixa(P,G,-.145,yf-.012,1.00,.145,.12,1.05,.008,1,B_);caixa(P,G,.10,-.05,1.15,.28,.05,1.25,.01,1,B_);caixa(P,G,.10,-.05,1.70,.28,.05,1.80,.01,1,B_)
    for z in (1.10,1.84): rebites(P,B_,[(s*.108,yf,z) for s in (-1,1)],.011,'latao')
    relog(P,B_@T(0,yf,1.715),.078,3+k,-40 if k else 15);b=B_@T(0,yf,1.475)
    torno(P,'latao',[(.040,.0),(.050,.004),(.050,.016),(.036,.020),(.034,.045),(0,.045)],18,b@T(0,-.045,.075)@R('X',0)@T(0,0,-.03));caixa(P,'latao',-.05,-.012,-.085,.05,.0,.115,.006,1,b);torno(P,'lampada',[(.004,-.070),(.026,-.060),(.032,-.03),(.032,.02),(.026,.046)],14,b@T(0,-.050,0))
    for g_ in range(0,360,60): tubo(P,'latao',[tuple(b@T(0,-.05,0)@Vector(p)) for p in ((.040*c_(g_),.040*s_(g_),.048),(.041*c_(g_),.041*s_(g_),-.05),(.012*c_(g_),.012*s_(g_),-.084))],.003,5,curva=.02)
    for z in (-.040,.005): torno(P,'latao',[(.0395,-.0032),(.0435,0),(.0395,.0032),(.0365,0),(.0395,-.0032)],16,b@T(0,-.05,z))
    c=B_@T(0,yf,1.225);caixa(P,'latao',-.095,-.006,-.095,.095,.0,.095,.006,1,c);[domo(P,'latao',c@T(x,-.006,z)@R('X',90),.007,8) for x in (-.08,.08) for z in (-.08,.08)]
    for i,x in enumerate((-.052,0,.052)):
        caixa(P,'borracha',x-.018,-.016,-.032,x+.018,-.005,.036,.003,1,c);caixa(P,'borracha',-.011,-.014,-.020,.011,.004,.020,.003,1,c@T(x,-.018,.002)@R('X',16 if (i+k)%2 else -16));etiq(P,c@T(x,-.0065,.060),i+k,.036);torno(P,'vermelho',[(.008,0),(.009,.004),(.006,.009),(0,.010)],10,c@T(x,-.006,-.058)@R('X',90))
    p=M@Vector((X,Y-.28,1.47));LU['I'].append((tuple(p),1.1,.03,(1,.52,.16)))
    torno(P,'latao',[(.095,1.935),(.10,1.945),(.10,1.965),(.086,1.975),(.086,2.16),(.098,2.17),(.098,2.20),(.070,2.215),(.045,2.235),(.045,2.28),(0,2.28)],26,B_)   # cilindro em cima da caixa
    cn=lambda pts,r,cv,lu=():([tubo(P,'latao',[tuple(M@Vector(p)) for p in pts],r,12,curva=cv),[torno(P,'latao',[(r,-.018),(r+.010,-.016),(r+.010,.016),(r,.018)],14,M@T(*p)@R(e,g_)) for p,e,g_ in lu]])
    cn([(X,Y,2.26),(X,Y,2.72),(X+.28,Y,2.72),(X+.28,Y,3.07),(-.20,Y*.4,3.07),(-.10,0,3.07)],.030,.06,[((X,Y,2.34),'X',0),((X,Y,2.60),'X',0),((X+.14,Y,2.72),'Y',90),((X+.28,Y,2.90),'X',0),((-.40,-.045,3.07),'Y',90)])
    cn([(X+.02,Y,1.03),(X+.02,Y,.80),(X+.02,Y,.62),(X+.14,Y-.02,.34),(-.68,Y-.02,.30)],.052,.09,[((X+.02,Y,.94),'X',0),((X+.02,Y,.72),'X',0)])
    cn([(X+.02,Y,1.90),(X-.19,Y,1.90),(X-.19,Y,.17),(X+.05,Y+.02,.17),(-.72,Y+.02,.17)],.022,.05,[((X-.19,Y,1.72),'X',0),((X-.19,Y,1.0),'X',0),((X-.19,Y,.40),'X',0)])
    for z in (1.0,1.72): caixa(P,'latao',X-.20,Y-.014,z-.012,X-.11,Y+.014,z+.012,.003,1,M)
    # porta: moldura enrolada no cilindro; dobradica a direita, presilha a esquerda
    def volta(e,rc,n=5):
        w=.705*math.radians(ai)+e;a,b=z0-e,z1+e;pt=[]
        for cx,cz,g_ in ((w-rc,b-rc,0),(-w+rc,b-rc,90),(-w+rc,a+rc,180),(w-rc,a+rc,270)): pt+=[(cx+rc*c_(g_+90*i/n),cz+rc*s_(g_+90*i/n)) for i in range(n+1)]
        rt=[]                                                             # os trechos retos tambem acompanham a curva do casco
        for k,p in enumerate(pt):
            rt.append(p);q=pt[(k+1)%len(pt)]
            if k%(n+1)==n: m=9 if abs(p[1]-q[1])<1e-6 else 3;rt+=[(p[0]+(q[0]-p[0])*i/m,p[1]+(q[1]-p[1])*i/m) for i in range(1,m)]
        return rt
    q=Peca();H=Vector(C(.772,ai+12,0));pr=[(.00,.15,.655),(.00,.15,.752),(.010,.155,.764),(.022,.16,.766),(.060,.18,.766),(.072,.185,.758),(.078,.19,.738),(.098,.20,.736),(.104,.205,.700)];an_=[volta(e,rc) for e,rc,_ in pr];n=len(an_[0])
    MV.grade(q,'latao',[[tuple(Vector(C(pr[j][2],an_[j][i%n][0]/.705*G2,an_[j][i%n][1]))-H) for j in range(len(pr))] for i in range(n+1)],None,inv=True)
    for mt_,pv in (('borracha',((.104,.205,.700),(.080,.19,.690),(.060,.18,.684),(.040,.17,.684),(.020,.16,.672))),('latao',((.020,.16,.672),(.00,.15,.655)))):   # costas da porta: junta de borracha e aba
        vt=[volta(e,rc) for e,rc,_ in pv];MV.grade(q,mt_,[[tuple(Vector(C(pv[j][2],vt[j][i%n][0]/.705*G2,vt[j][i%n][1]))-H) for j in range(len(pv))] for i in range(n+1)],None,inv=True)
    meio=volta(.041,.17);L=[0]
    for i in range(1,n+1): L.append(L[-1]+math.dist(meio[i%n],meio[i-1]))
    for j in range(30):
        s_r=L[-1]*(j+.5)/30;i=next(i for i in range(1,n+1) if L[i]>=s_r);u=(s_r-L[i-1])/(L[i]-L[i-1]);a,b=meio[i-1],meio[i%n];cc=(a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u);aa=cc[0]/.705*G2;rebites(q,T(*(Vector(C(.766,aa,cc[1]))-H))@R('Z',aa),[(0,0,0)],.012,'latao')
    mo=volta(.118,.215);mi=volta(.098,.20);MV.grade(P,G,[[C(r,l[i%n][0]/.705*G2,l[i%n][1]) for l,r in ((mi,.700),(mi,.724),(mo,.724),(volta(.126,.22),.704))] for i in range(n+1)],M,inv=True)   # batente fixo
    for h in (.98,1.51,2.04):
        a=ai+12;cil(q,'latao',.021,h-.075,h+.075,12,b=.004);caixa(q,'latao',-.085,-.010,h-.042,.0,.012,h+.042,.004,1,T(0,-.004,0)@R('Z',a+4));[domo(q,'latao',T(0,-.004,0)@R('Z',a+4)@T(-.060,-.010,h+d)@R('X',90),.008,8) for d in (-.022,.022)];Q=M@T(*C(.735,a+9,0))@R('Z',a+9);caixa(P,'latao',-.045,-.030,h-.048,.045,.03,h+.048,.005,1,Q);[domo(P,'latao',Q@T(.018,-.030,h+d)@R('X',90),.008,8) for d in (-.026,.026)]
        a=-ai-9;t_=T(*(Vector(C(.760,a,h))-H))@R('Z',a);caixa(q,'latao',-.045,-.022,-.040,.045,.010,.040,.006,1,t_);caixa(q,'latao',-.028,-.034,-.018,.040,-.020,.018,.005,1,t_);cil(q,'latao',.010,-.044,.044,10,t_@T(-.040,-.018,0),b=.002);caixa(P,'latao',-.035,-.022,h-.045,.030,.03,h+.045,.006,1,M@T(*C(.735,-ai-16,0))@R('Z',-ai-16))
    movel_('tampa%d'%k,M@H,q)
