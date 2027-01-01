"""Setor 5, caramelo (sala G). Tres ambientes, do mais baixo para o mais alto:
 R1 cozimento    x82.3..91.7  y26.5..39.5  patamar z0, piso -1 (escada e rampa), tacho de cobre na fornalha
 R2 resfriamento x92.1..100.1 y26.5..39.5  piso -1, piscina de caramelo de parede a parede, serpentina no teto
 R3 tanque geral estadio em (106.25, 28..36) raio 5.75, galeria z0, ponte em arco, plataforma z1 e passarela em S ate z3"""
import math,random,json,os
from geo import *
from vapor import volante,PL
from wafer import arco,vira,door,mesa
import kit as K
COL=[]
AMB=(1,.72,.42);MEL=(1,.42,.09);FOGO=(1,.33,.07);FRIA=(.62,.86,1.);VERDE=(.18,1,.45)
CX,CYS,CYN,RE,RT=106.25,28.,36.,5.75,3.35          # estadio: eixo, centros sul e norte, raio da parede, raio do tanque
TACHO=(88.7,35.4);RALOS=[(101.75,36.7),(106.25,40.55),(110.75,36.2),(110.75,30.6),(101.75,28.3)]
PASSA=[(107.2,24.1,1.0),(108.25,26.4,1.32),(108.25,29.0,1.9),(106.7,31.3,2.48),(105.0,33.5,2.93),(104.5,36.2,3.0),(105.3,39.0,3.0),(106.25,41.7,3.0)]
QUENTE=[(100.5,30.0,1,0),(CX+RE*math.cos(math.radians(128)),CYN+RE*math.sin(math.radians(128)),-math.cos(math.radians(128)),-math.sin(math.radians(128))),(CX+RE*math.cos(math.radians(42)),CYN+RE*math.sin(math.radians(42)),-math.cos(math.radians(42)),-math.sin(math.radians(42))),(112.,33.4,-1,0)]
PESOS=[(83.0,37.3,.82),(91.05,29.5,-.14),(85.62,30.35,-.45),(90.75,38.2,-.45),(83.05,28.95,.88)]
def est(r,nr=7,na=22,a0=0,a1=360):
    """contorno do estadio, sentido anti-horario, com a normal para fora. Fecha em si mesmo"""
    L=[(CX+r,CYS+(CYN-CYS)*k/nr,1,0) for k in range(nr)]+[(CX+r*math.cos(math.pi*k/na),CYN+r*math.sin(math.pi*k/na),math.cos(math.pi*k/na),math.sin(math.pi*k/na)) for k in range(na)]
    L+=[(CX-r,CYN-(CYN-CYS)*k/nr,-1,0) for k in range(nr)]+[(CX-r*math.cos(math.pi*k/na),CYS-r*math.sin(math.pi*k/na),-math.cos(math.pi*k/na),-math.sin(math.pi*k/na)) for k in range(na)];return L+L[:1]
def catmull(p,n):
    p=[Vector(v) for v in p];q=[p[0]*2-p[1]]+p+[p[-1]*2-p[-2]];r=[]
    for i in range(1,len(q)-2):
        for k in range(n):
            t=k/n;a,b,c,d=q[i-1:i+3];r.append(((b*2)+(c-a)*t+(a*2-b*5+c*4-d)*t*t+(b*3-a-c*3+d)*t**3)*.5)
    return r+[p[-1]]
def varre(P,mat,L,perfil,fecha=True):
    """perfil [(afastamento para fora, z)] anti-horario visto de tras, corrido pelo contorno L (x,y,nx,ny)"""
    e=ESC.get(mat,1.);s=[0.]
    for a,b in zip(L,L[1:]): s.append(s[-1]+math.dist(a[:2],b[:2]))
    m=len(perfil);V=[(x+nx*d,y+ny*d,z) for x,y,nx,ny in L for d,z in perfil];h=[0.]
    for a,b in zip(perfil,perfil[1:]+perfil[:1]): h.append(h[-1]+math.dist(a,b))
    F=[];U=[]
    for i in range(len(L)-1):
        for k in range(m if fecha else m-1): q=(k+1)%m;F.append((i*m+k,(i+1)*m+k,(i+1)*m+q,i*m+q));U.append([(s[i]/e,h[k]/e),(s[i+1]/e,h[k]/e),(s[i+1]/e,h[k+1]/e),(s[i]/e,h[k+1]/e)])
    P.add(V,F,U,mat)
def anelp(P,mat,a,b,z,L0=None):
    """piso entre dois estadios"""
    A,B=est(a),est(b)
    for i in range(len(A)-1): quad(P,mat,(A[i][0],A[i][1],z),(B[i][0],B[i][1],z),(B[i+1][0],B[i+1][1],z),(A[i+1][0],A[i+1][1],z))
def rail(P,pts,alt=1.02,passo=1.3,mat='latao',pe=True):
    """corrimao que segue qualquer caminho, com postes de pe"""
    an=P.solto;P.solto=1;pts=[Vector(p) for p in pts]
    for h,r in ((alt,.022),(alt*.56,.013),(.11,.013)): tubo(P,mat,[p+Vector((0,0,h)) for p in pts],r,8,curva=.05,seg=2)
    L=[0.];[L.append(L[-1]+(b-a).length) for a,b in zip(pts,pts[1:])];n=max(1,round(L[-1]/passo))
    for k in range(n+1):
        s=L[-1]*k/n;i=max(0,min(len(pts)-2,next((j for j in range(len(pts)-1) if L[j+1]>=s-1e-6),0)));p=pts[i].lerp(pts[i+1],(s-L[i])/max(1e-6,L[i+1]-L[i]))
        cil(P,mat,.019,p.z-.02,p.z+alt,8,T(p.x,p.y,0))
        if pe: torno(P,mat,[(.05,p.z-.004),(.05,p.z+.008),(.028,p.z+.02),(.019,p.z+.034)],12,T(p.x,p.y,0))
    P.solto=an
def ralo(Q,r=.36):
    """grade redonda de ralo com aro"""
    torno(Q,'ferro',[(r-.035,-.03),(r,-.03),(r,.012),(r-.008,.018),(r-.035,.018),(r-.035,-.03)],32)
    for k in range(-4,5):
        x=k*.072;h=math.sqrt(max(0,(r-.02)**2-x*x));caixa(Q,'ferro',x-.014,-h,-.012,x+.014,h,.012,.004)
    for s in (-1,1): caixa(Q,'ferro',-math.sqrt((r-.02)**2-.03),s*.17-.011,-.016,math.sqrt((r-.02)**2-.03),s*.17+.011,.007,.003)
def poco(P,x,y,z,r=.36):
    """buraco escuro embaixo da grade (encostado no piso, sem furo na malha)"""
    torno(P,'cacau',[(0,z+.002),(r-.03,z+.0025)],28,T(x,y,0));torno(P,'granito',[(r-.01,z),(r+.10,z),(r+.10,z+.006),(r+.07,z+.011),(r-.01,z+.011)],32,T(x,y,0))
def escorrido(P,x,y,z0,nx,ny,w,h,seed,mat='melado'):
    """caramelo velho escorrido na parede: placas finas de borda redonda"""
    rg=random.Random(seed);tx_,ty=-ny,nx;M=Matrix(((tx_,0,nx,x),(ty,0,ny,y),(0,1,0,z0),(0,0,0,1)))
    n=max(3,int(w/.13))
    for k in range(n):
        u=-w/2+w*(k+.5)/n;l=h*(.25+.75*rg.random());b=w/n*rg.uniform(.38,.62);q=7;v=[];F=[]
        for i in range(q+1):
            t=i/q;bb=b*(1.25-.7*t+(.28 if i==q-1 else 0))*(1 if i<q else .5);d=.012+.016*t;yy=-l*t
            v+=[(u-bb,yy,.0),(u-bb*.45,yy,d),(u+bb*.45,yy,d),(u+bb,yy,.0)]
        for i in range(q): F+=[(i*4+c,(i+1)*4+c,(i+1)*4+c+1,i*4+c+1) for c in range(3)]
        F.append((q*4,q*4+3,q*4+2,q*4+1));vw=[tuple(M@Vector(p)) for p in v];e=.8;P.add(vw,F,[[(v[i][0]/e+seed*.17,v[i][1]/e) for i in f] for f in F],mat)
def radiador(P,x,y,nx,ny,z=0,w=.86):
    """aquecedor de vapor: colunas de ferro, dois pes e dois canos que sobem pela parede"""
    M=Matrix(((-ny,0,nx,x),(nx,0,ny,y),(0,1,0,z),(0,0,0,1)));an=P.solto;P.solto=2   # local: x ao longo da parede, y altura, z para fora
    for k in range(8):
        u=-w/2+w*(k+.5)/8;caixa(P,'vermelho',u-.042,.12,.07,u+.042,1.02,.25,.032,2,M)
    for h in (.24,.90): cil(P,'vermelho',.03,-w/2-.05,w/2+.05,10,M@T(0,h,.16)@R('Y',90))
    for u in (-w/2+.05,w/2-.05): caixa(P,'ferro',u-.03,0,.09,u+.03,.14,.23,.01,1,M)
    for s in (-1,1): W=[M@Vector((s*(w/2+.10),.24 if s<0 else .90,.16)),M@Vector((s*(w/2+.17),.24 if s<0 else .90,.16)),M@Vector((s*(w/2+.17),2.5,.16))];tubo(P,'vinho',[M@Vector((s*(w/2+.04),.24 if s<0 else .90,.16))]+W[1:],.036,10,.06,3)
    P.solto=an
    for s in (-1,1):
        for h in (1.35,2.05): caixa(P,'ferro',s*(w/2+.17)-.05,h-.014,0,s*(w/2+.17)+.05,h+.014,.20,.004,1,M)
def anelarco(P,mat,M,w,mola,y0,y1,e,n=9,pe=None):
    """pedras do arco, e os pes direitos ate pe. Quadro local: x direita, y para dentro da parede"""
    R_=w/2+e/2
    for k in range(n): a=math.pi*(k+.5)/n;L_=math.pi*(R_+e/2)/n/2*.985;caixa(P,mat,-L_,y0,-e/2,L_,y1,e/2,.012,1,M@T(R_*math.cos(a),0,mola+R_*math.sin(a))@R('Y',90-math.degrees(a)))
    if pe is not None: [caixa(P,mat,s*(w/2+e/2)-e/2,y0,pe,s*(w/2+e/2)+e/2,y1,mola,.012,1,M) for s in (-1,1)]
def tunel(P,M,w,z0,mola,prof,mat='tijolo',teto='concreto',piso=True,grade=11,pedra='granito',topo=None,cano=True,faixas=None):
    """abertura em arco com tunel atras: mais fabrica do outro lado. topo = altura do buraco na parede"""
    q=lambda m,*v:quad(P,m,*[tuple(M@Vector(c)) for c in v]);h=w/2;n=10;topo=topo or mola+h;ar=[(h*math.cos(math.pi*k/n),mola+h*math.sin(math.pi*k/n)) for k in range(n+1)];nd=max(2,round(prof/1.3))
    for i in range(nd):
        a,b=prof*i/nd,prof*(i+1)/nd;q(mat,(-h,a,z0),(-h,b,z0),(-h,b,mola),(-h,a,mola));q(mat,(h,b,z0),(h,a,z0),(h,a,mola),(h,b,mola))
        if piso: q('concreto',(-h,a,z0),(h,a,z0),(h,b,z0),(-h,b,z0))
        for (x0,u0),(x1,u1) in zip(ar,ar[1:]): q(teto,(x0,b,u0),(x0,a,u0),(x1,a,u1),(x1,b,u1))
        if i: anelarco(P,pedra,M,w-.16,mola,a-.07,a+.07,.10,9,z0)
    q(mat,(-h,prof,z0),(h,prof,z0),(h,prof,mola),(-h,prof,mola))
    for (x0,u0),(x1,u1) in zip(ar,ar[1:]):
        q(mat,(x1,prof,mola),(x0,prof,mola),(x0,prof,u0),(x1,prof,u1))
        for a_,b_,m_ in (faixas or [(-9,99,mat)]):   # o que sobra entre o arco e o buraco segue as faixas da parede
            tz=min(b_,topo);l0,l1=min(max(u0,a_),tz),min(max(u1,a_),tz)
            if min(l0,l1)<tz-1e-4: q(m_,(x1,0,l1),(x0,0,l0),(x0,0,tz),(x1,0,tz))
    anelarco(P,pedra,M,w,mola,-.05,.06,.15,11,z0)
    for k in range(grade): x=-h+w*(k+.5)/grade;cil(P,'ferro',.015,z0,mola+math.sqrt(max(0,h*h-x*x))+.01,8,M@T(x,.10,0))
    for z in (z0+.35*(mola-z0),mola): caixa(P,'ferro',-h-.02,.085,z-.02,h+.02,.115,z+.02,.005,1,M)
    if cano:
        an=P.solto;P.solto=2;tubo(P,'vinho',[M@Vector((h-.16,.14,mola-.05)),M@Vector((h-.16,prof+.02,mola-.05))],.06,10);tubo(P,'turquesa',[M@Vector((h-.14,.14,mola-.24)),M@Vector((h-.14,prof+.02,mola-.24))],.035,8);P.solto=an
        for k in range(nd): y=prof*(k+.5)/nd;caixa(P,'ferro',h-.25,y-.02,mola-.29,h+.01,y+.02,mola-.27,.004,1,M);caixa(P,'ferro',h-.25,y-.02,mola-.125,h+.01,y+.02,mola-.108,.004,1,M)
def pilar(P,mat,x,y,rz,z0,z1,w=.34,d=.14,misula=False):
    """pilastra encostada na parede (y local positivo entra nela). misula: nasce no alto, sobre tres degraus"""
    M=T(x,y,0)@R('Z',rz);h=w/2;caixa(P,mat,-h,-d,z0+(.30 if misula else .20),h,.03,z1-.13,.012,1,M);caixa(P,'granito',-h-.05,-d-.05,z1-.14,h+.05,.03,z1,.015,1,M)
    if misula: [caixa(P,'granito',-h-.03+.05*k,-d-.03+.055*k,z0+.20-.10*k,h+.03-.05*k,.03,z0+.305-.10*k,.012,1,M) for k in range(3)]
    else: caixa(P,'granito',-h-.04,-d-.04,z0,h+.04,.03,z0+.21,.015,1,M)
def duto(P,pts,r_,teto,passo=1.5,mat='zinco'):
    """duto redondo com flanges e tirantes ate o teto"""
    an=P.solto;P.solto=2;tubo(P,mat,pts,r_,16,curva=r_*1.6,seg=5);P.solto=an;V=[Vector(p) for p in pts]
    for a,b in zip(V,V[1:]):
        d=b-a;l=d.length;u=d/l;n=int(l/passo)
        for k in range(n+1 if l>2 else 0):
            p=a+u*(l*(k+.5)/(n+1));Mf=Matrix.Translation(p)@u.to_track_quat('Z','Y').to_matrix().to_4x4();torno(P,'ferro',[(r_-.005,-.03),(r_+.03,-.03),(r_+.03,.03),(r_-.005,.03),(r_-.005,-.03)],18,Mf);cil(P,'ferro',.012,p.z+r_+.02,teto,8,T(p.x,p.y,0));cil(P,'ferro',.04,teto-.012,teto,10,T(p.x,p.y,0))
def eletrocalha(P,a,b,z,teto,w=.30,cabos=4,seed=1):
    """escada de cabos pendurada: duas longarinas, travessas, tirantes e os fios deitados nela"""
    a,b=Vector((*a,0)),Vector((*b,0));d=b-a;l=d.length;M=T(a.x,a.y,0)@R('Z',math.degrees(math.atan2(d.y,d.x)));rg=random.Random(seed)
    for s in (-1,1): caixa(P,'zinco',0,s*w/2-.012,z,l,s*w/2+.012,z+.07,.004,1,M)
    for k in range(int(l/.32)+1): x=min(l-.02,.02+k*.32);caixa(P,'zinco',x-.015,-w/2,z+.005,x+.015,w/2,z+.02,.003,1,M)
    for k in range(max(2,round(l/1.9))): x=l*(k+.5)/max(2,round(l/1.9));[cil(P,'ferro',.008,z+.01,teto,6,M@T(x,s*(w/2+.018),0)) for s in (-1,1)]
    for k in range(cabos):
        y=-w/2+.05+(w-.10)*k/max(1,cabos-1);tubo(P,'borracha',[M@Vector((x_,y+(rg.uniform(-.018,.018) if 0<x_<l else 0),z+.036)) for x_ in [l*i/6 for i in range(7)]],.014,6)
def quadro(P,M,w,h,d=.42):
    """quadro de forca dentro de um nicho: chaves de faca, fusiveis, relogios e eletrodutos. Origem no meio da base, y entra"""
    q=lambda m,*v:quad(P,m,*[tuple(M@Vector(c)) for c in v]);a=w/2
    q('tijolo',(-a,0,0),(-a,d,0),(-a,d,h),(-a,0,h));q('tijolo',(a,d,0),(a,0,0),(a,0,h),(a,d,h));q('granito',(-a,0,0),(a,0,0),(a,d,0),(-a,d,0));q('tijolo',(-a,d,h),(a,d,h),(a,0,h),(-a,0,h));q('concreto',(-a,d,0),(a,d,0),(a,d,h),(-a,d,h))
    for x0,z0,x1,z1 in ((-a-.09,-.09,a+.09,0),(-a-.09,h,a+.09,h+.09),(-a-.09,0,-a,h),(a,0,a+.09,h)): caixa(P,'vinho',x0,-.045,z0,x1,.03,z1,.012,1,M)
    caixa(P,'petroleo',-a+.05,d-.13,.06,a-.05,d+.01,h-.10,.015,1,M);f=d-.13
    for k in range(5):   # chaves de faca
        x=-a+.17+(w-.34)*k/4;caixa(P,'marfim',x-.045,f-.02,.16,x+.045,f+.01,.60,.006,1,M);[caixa(P,'latao',x+s*.020-.005,f-.06,.50,x+s*.020+.005,f-.01,.56,.002,1,M) for s in (-1,1)];Mk=M@T(x,f-.025,.24)@R('X',28 if k in (1,3) else 4);[caixa(P,'latao',s*.020-.004,-.012,0,s*.020+.004,.006,.29,.002,1,Mk) for s in (-1,1)];cil(P,'vermelho',.016,-.04,.04,10,Mk@T(0,-.012,.30)@R('Y',90),b=.006);caixa(P,'latao',x-.03,f-.035,.20,x+.03,f-.01,.235,.003,1,M)
    for j in range(2):   # fusiveis de louca
        for k in range(8): x=-a+.14+(w-.62)*k/7;cil(P,'marfim',.024,0,.055,10,M@T(x,f,.74+j*.13)@R('X',90),b=.006);cil(P,'latao',.012,.055,.062,8,M@T(x,f,.74+j*.13)@R('X',90))
    for k in range(2): Mk=M@T(a-.19,f,.78+k*.25)@R('X',90);torno(P,'latao',[(0,0),(.10,0),(.10,.035),(.085,.045),(.085,.02),(0,.02)],24,Mk);cil(P,'marfim',.084,.018,.024,24,Mk);caixa(P,'ferro',-.004,-.01,.025,.004,.07,.030,.001,1,Mk@R('Z',35-60*k))
    for k in range(4): cil(P,'vermelho' if k%2 else 'amarelo',.018,0,.03,10,M@T(-a+.16+.10*k,f,1.05 if h>1.2 else .99)@R('X',90),b=.006)
    for k in range(4): x=-a+.15+.12*k;tubo(P,'borracha',[M@Vector((x,f+.02,h-.12)),M@Vector((x,f-.02,h-.05)),M@Vector((x,f-.02,h+.01))],.016,6)
PECAS=['G','portaH','pa','eng2','ganc1','ganc2','ganc3','peso1','peso2','peso3','alavM','aguG','rfogo','ragua','ciclo','alavR','vaz1','vaz2','vaz3','portao','manm','purga','ducha','frio1','frio2','frio3','portaM','rodaM','ralo']
def monta():
    random.seed(55);rg=random.Random(55);COL.clear();O={};L={'G':[],'Gr':[]};P=Peca();movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos));poe=lambda Q,x,y,rz=0,z=0:P.une(Q,T(x,y,z)@R('Z',rz))
    def chao(m,x0,y0,x1,y1,z,nx,ny,inv=False):
        for i in range(nx):
            for k in range(ny): a,b,c,d=x0+(x1-x0)*i/nx,y0+(y1-y0)*k/ny,x0+(x1-x0)*(i+1)/nx,y0+(y1-y0)*(k+1)/ny;quad(P,m,*(((a,b,z),(c,b,z),(c,d,z),(a,d,z)) if not inv else ((a,d,z),(c,d,z),(c,b,z),(a,b,z))))
    # ============================================================ R1: cozimento
    z0=-1.;H=4.2;r=2.;fx=[(-1.35,-.62,'vinho'),(-.62,1.15,'azulcreme'),(1.15,1.32,'vinho'),(1.32,H,'tijolo')];q1=math.pi*r/2*.9988
    parede(P,arco(89.7,28.5,r,270,360,9)+arco(89.7,37.5,r,0,90,9)+arco(84.3,37.5,r,90,180,9),fx,[(math.pi*r/2*.9988+(31.9-28.5),math.pi*r/2*.9988+(34.1-28.5),-1.,1.3),(2*q1+9+(89.7-89.62),2*q1+9+(89.7-88.42),.15,1.60)],passo=99)
    parede(P,[(82.3,37.5),(82.3,28.5)],fx,[(3.0,6.0,0,3.0)],passo=99);parede(P,arco(84.3,28.5,r,180,270,9)+[(89.7,26.5)],fx,[(q1+86.2-84.3,q1+88.4-84.3,.45,2.75)],passo=99);tunel(P,T(87.3,26.5,0)@R('Z',180),2.2,.45,1.62,5.2,topo=2.75)
    luminaria(P,P,86.21,23.0,1.35,(1,0),.9);L['Gr'].append(((86.55,23.0,1.3),4,.07,MEL));L['G'].append(((87.3,21.9,2.2),3.5,.12,FRIA))
    quadro(P,T(89.02,39.5,.15),1.20,1.45);[tubo(P,'zinco',[(x,39.46,1.66),(x,39.46,3.5),(x,39.30,3.66),(x,38.75,3.72)],.022,8) for x in (89.34,89.44,89.54)];[caixa(P,'ferro',89.29,39.43,z_,89.59,39.505,z_+.03,.004) for z_ in (2.1,2.9)]
    for y in (28.6,31.0,37.3): pilar(P,'tijolo',91.7,y,-90,z0 if y<38 else z0,H-.36)
    pilar(P,'tijolo',85.46,39.5,0,z0,H-.02,.30);pilar(P,'tijolo',89.35,26.5,180,-.90,H-.02,.34)
    for x in (83.4,84.8,88.0,89.4,90.7): caixa(P,'madeira',x-.06,26.5,H-.16,x+.06,39.5,H,.012,1,None,('z+',))
    duto(P,[(82.28,29.9,3.40),(91.72,29.9,3.40)],.19,H);eletrocalha(P,(83.0,38.6),(91.68,38.6),3.66,H,.30,4,2)
    chao('ladrilho',85,26.5,91.7,35.15,z0,3,4);chao('ladrilho',85,35.65,91.7,39.5,z0,3,2);chao('ladrilho',85,35.15,90.3,35.65,z0,3,1);chao('ladrilho',82.3,26.5,85,39.5,0,1,5);chao('concreto',82.3,26.5,91.7,39.5,H,4,5,True)
    for y in (28.6,31.0,33.4,37.3): caixa(P,'ferro',82.3,y-.1,H-.36,91.7,y+.1,H,.02,1,None,('z+',))
    caixa(P,'ferro',86.6,26.5,H-.5,86.9,39.5,H-.34,.02)
    # patamar, escada e rampa
    for a,b in ((28.1,31.7),(34.3,39.5)): quad(P,'tijolo',(85,a,z0),(85,b,z0),(85,b,-.10),(85,a,-.10));caixa(P,'granito',84.72,a,-.10,85.06,b,.018,.02,2)
    caixa(P,'granito',84.72,31.7,-.15,85.04,34.3,.010,.012,1);caixa(P,'granito',84.72,26.5,-.12,85.03,28.1,.010,.012,1)
    for k in range(1,5): caixa(P,'granito',85+.24*(k-1),31.72,z0-.01,85+.24*k+.03,34.28,-.2*k,.014,2)
    for y in (31.62,34.38): caixa(P,'tijolo',85,y-.09,z0,86.2,y+.09,-.55,.02);caixa(P,'granito',84.98,y-.115,-.55,86.24,y+.115,-.47,.02)
    e=ESC['xadrez'];n=8
    for k in range(n): a,b=85.03+(4.97)*k/n,85.03+4.97*(k+1)/n;za,zb=-(a-85.03)/4.97*.985,-(b-85.03)/4.97*.985;quad(P,'xadrez',(a,26.5,za+.008),(b,26.5,zb+.008),(b,28.1,zb+.008),(a,28.1,za+.008),[(a/e,0),(b/e,0),(b/e,1.6/e),(a/e,1.6/e)]);quad(P,'tijolo',(a,28.1,z0),(a,28.1,za-.05),(b,28.1,zb-.05),(b,28.1,z0)) if k<n-1 else None
    M=T(85.0,28.1,0)@R('Y',math.degrees(math.atan2(1,4.97)));caixa(P,'ferro',0,-.035,-.07,5.05,.035,.03,.01,1,M)
    rail(P,[(84.95,28.1,0),(84.95,31.55,0)]);rail(P,[(84.95,34.45,0),(84.95,39.42,0)]);rail(P,[(85.05,28.1,.02),(89.95,28.1,-.97)],.98)
    for y in (31.62,34.38): rail(P,[(84.95,y,.0),(86.15,y,-.47)],.95,1.2)
    # porta que ficou para tras
    for y in (31.5,34.5): caixa(P,'azulvinho',82.1,y-.14,0,82.46,y+.14,3.14,.04,2)
    caixa(P,'azulvinho',82.1,31.361,2.98,82.459,34.639,3.26,.04,2);P.une(door(2.98,'petroleo',10,T(82.2,33,0)@R('Z',90)))
    # tacho de cobre na fornalha de tijolo
    kx,ky=TACHO;M=T(kx,ky,0);torno(P,'tijolo',[(0,z0),(1.5,z0),(1.5,-.52),(1.44,-.45),(.9,-.45)],40,M);torno(P,'granito',[(1.5,z0),(1.58,z0),(1.58,z0+.12),(1.5,z0+.14)],40,M)
    torno(P,'latao',[(.55,-.80),(1.1,-.62),(1.40,-.32),(1.5,0),(1.5,.22),(1.56,.235),(1.575,.262),(1.56,.285),(1.45,.285),(1.44,.20),(1.40,-.18)],48,M)
    for z,a in ((-.30,1.43),(.10,1.52)): torno(P,'latao',[(a-.02,z-.03),(a+.03,z-.03),(a+.03,z+.03),(a-.02,z+.03),(a-.02,z-.03)],48,M)
    for k in range(28): a=2*math.pi*k/28;cil(P,'latao',.02,0,.03,6,M@T(1.535*math.cos(a),1.535*math.sin(a),.10)@Vector((math.cos(a),math.sin(a),0)).to_track_quat('Z','Y').to_matrix().to_4x4())
    escorrido(P,kx-1.06,ky-1.06,.26,-.707,-.707,.9,.55,3);escorrido(P,kx+.3,ky+1.50,.26,.2,.98,1.1,.6,4)
    # boca do fogo (oeste): portinhola de ferro em arco
    Mb=T(kx-1.50,ky,-.74)@R('Z',90)@R('X',90);torno(P,'ferro',[(.23,-.10),(.31,-.10),(.31,.05),(.23,.05),(.23,-.10)],28,Mb);torno(P,'cacau',[(0,-.06),(.235,-.06)],24,Mb)
    for k in range(5): caixa(P,'ferro',-.011+(k-2)*.085,-.21,.0,.011+(k-2)*.085,.21,.025,.004,1,Mb)
    # portico: quatro colunas, vigas, motor e engrenagens
    for x in (86.75,90.65):
        for y in (33.5,37.3):
            cil(P,'vinho',.10,z0,2.62,16,T(x,y,0));[cil(P,'ferro',.18,a,b,18,T(x,y,0),b=.02) for a,b in ((z0,z0+.07),(2.55,2.62))];torno(P,'ferro',[(.10,-.02),(.135,-.02),(.135,.06),(.10,.06),(.10,-.02)],18,T(x,y,0))
            for k in range(4): cil(P,'ferro',.016,z0+.07,z0+.095,6,T(x+.14*math.cos(.78+k*1.571),y+.14*math.sin(.78+k*1.571),0))
    for y in (33.5,37.3): caixa(P,'vinho',86.55,y-.11,2.62,90.85,y+.11,2.90,.02,2)
    for x in (86.75,90.65,88.35,89.05): caixa(P,'vinho',x-.09,33.61,2.64,x+.09,37.19,2.86,.02)
    caixa(P,'ferro',88.26,35.0,2.86,89.14,35.8,2.95,.015);cil(P,'ferro',.20,2.95,3.10,20,T(kx,ky,0),b=.02)
    caixa(P,'petroleo',88.35,36.15,2.86,89.05,37.15,3.42,.06,3);cil(P,'ferro',.05,2.9,3.44,12,T(kx,36.5-.03,0));[caixa(P,'latao',88.36+.1*k,37.14,2.95,88.40+.1*k,37.17,3.33,.006) for k in range(7)]
    Q=Peca();cil(Q,'ferro',.055,-.62,2.74,14)
    for a in (0,180):
        M_=R('Z',a);caixa(Q,'ferro',.05,-.03,.10,1.12,.03,.16,.01,1,M_);caixa(Q,'latao',.28,-.018,-.42,1.16,.018,-.02,.012,1,M_@T(0,0,0)@R('X',22));[caixa(Q,'ferro',x,-.03,-.16,x+.05,.07,.15,.006,1,M_) for x in (.34,1.0)]
    Q.une(K.dentada(.62,40,.09),T(0,0,2.70));movel('pa',(kx,ky,.35),Q)
    Q=Peca();Q.une(K.dentada(.43,28,.09));movel('eng2',(kx,ky+1.07,3.05),Q)
    # painel dos pesos: caixa de ferro na frente do tacho, com chapa gravada, e as tres roldanas na viga
    caixa(P,'petroleo',87.45,33.38,-.78,89.95,33.62,-.02,.04,3);caixa(P,'latao',87.52,33.365,-.70,89.88,33.385,-.10,.008);[caixa(P,'ferro',x,33.44,-.5,x+.9,33.56,-.36,.01) for x in (86.78,89.75)];[caixa(P,'ferro',x-.05,33.43,z0,x+.05,33.57,-.76,.01) for x in (87.8,89.6)]
    for i,x in enumerate((87.9,88.7,89.5)):
        caixa(P,'ferro',x-.07,33.30,2.40,x+.07,33.42,2.66,.012);cil(P,'latao',.11,-.05,.05,20,T(x,33.27,2.42)@R('X',90),b=.01);cil(P,'ferro',.02,33.20,33.46,10,T(x,0,2.42)@R('X',-90))
        Q=Peca();Q.une(K.corrente([(0,0,.13),(0,0,1.90)],.015,.125));tubo(Q,'ferro',[(0,0,.14),(0,0,.04),(.055,0,.0),(.075,0,-.06),(.03,0,-.125),(-.04,0,-.11),(-.06,0,-.055)],.013,8,.04,4);movel(f'ganc{i+1}',(x,33.16,.52),Q)
    for i,(rr,h) in enumerate(((.085,.13),(.115,.18),(.150,.235))):   # contrapesos de latao: leve, medio e pesado. A origem e a argola
        Q=Peca();tubo(Q,'ferro',[(-.033,0,-.10),(-.040,0,-.03),(0,0,.0),(.040,0,-.03),(.033,0,-.10)],.0095,8,.03,4);torno(Q,'latao',[(0,-.085),(rr*.42,-.085),(rr*.5,-.11),(rr*.94,-.13),(rr,-.15),(rr,-.13-h),(rr*.93,-.15-h),(0,-.15-h)],30)
        for k in range(i+1): torno(Q,'ferro',[(rr*.99,-.17-k*.045),(rr*1.045,-.178-k*.045),(rr*1.045,-.192-k*.045),(rr*.99,-.20-k*.045)],30)
        movel(f'peso{i+1}',(PESOS[i][0],PESOS[i][1],PESOS[i][2]+.15+h),Q)
    # chave da pa, na coluna da direita
    caixa(P,'vinho',90.47,33.18,-.30,90.83,33.42,.28,.03,2);caixa(P,'latao',90.50,33.165,-.26,90.80,33.185,.24,.006);Q=Peca();cil(Q,'latao',.05,-.05,.05,14,R('Y',90));caixa(Q,'latao',-.022,-.06,-.02,.022,-.02,.34,.008);cil(Q,'vermelho',.032,-.09,.09,14,T(0,-.04,.34)@R('Y',90),b=.016);movel('alavM',(90.65,33.14,-.04),Q)
    # painel de calor na parede norte
    caixa(P,'vinho',85.85,39.12,-.62,88.15,39.52,1.22,.05,3);caixa(P,'latao',85.95,39.105,-.50,88.05,39.125,1.12,.008);Mg=T(87.,39.11,.62)@R('X',90)
    torno(P,'latao',[(0,0),(.33,0),(.355,.03),(.355,.08),(.335,.10),(.315,.09),(.315,.04),(0,.04)],44,Mg);d=.31;g=lambda k:(math.cos(2*math.pi*k/36),math.sin(2*math.pi*k/36));P.add([(87+d*g(k)[0],39.066,.62+d*g(k)[1]) for k in range(36)],[tuple(range(36))],[[(.5+.5*g(k)[0],.5+.5*g(k)[1]) for k in range(36)]],'art_mostrador_calor')
    Q=Peca();caixa(Q,'ferro',-.008,-.005,-.05,.008,.005,.235,.002);cil(Q,'latao',.026,-.012,.012,14,R('X',90));movel('aguG',(87.,39.045,.62),Q)
    for s,a,b in ((1,.10,.9),(2,2.3,3.0),(3,4.4,4.9)):   # cacos do vidro presos no aro
        v=[(87+.318*math.cos(a+(b-a)*k/4),39.022,.62+.318*math.sin(a+(b-a)*k/4)) for k in range(5)]+[(87+.19*math.cos((a+b)/2+.1*s),39.022,.62+.19*math.sin((a+b)/2+.1*s))];P.add(v,[tuple(range(6))],[uvcaixa(v,tuple(range(6)),'vidro')],'vidro')
    for n_,x,m in (('rfogo',86.35,'vermelho'),('ragua',87.65,'turquesa')):
        cil(P,'latao',.04,-.02,.10,14,T(x,39.11,-.12)@R('X',90));Q=Peca();volante(Q,.17,.022,m);movel(n_,(x,39.0,-.12),Q)
    tubo(P,'amarelo',[(86.2,39.32,1.2),(86.2,39.32,3.2),(86.2,37.3,3.2),(86.42,37.3,3.2),(86.42,37.3,-.72),(86.42,36.6,-.72),(87.6,36.2,-.72)],.045,10);tubo(P,'turquesa',[(87.8,39.32,1.2),(87.8,39.32,3.5),(91.0,37.3,3.5),(91.0,37.3,-.06),(89.72,36.35,-.06)],.045,10)
    for z in (.5,1.9): caixa(P,'ferro',86.38,37.25,z-.02,86.76,37.35,z+.02,.004);caixa(P,'ferro',90.64,37.25,z-.02,91.05,37.35,z+.02,.004)
    # calha enterrada: sai do tacho, passa por baixo da parede e chega na piscina
    def calha(xa,xb):
        for y,s in ((35.15,1),(35.65,-1)): quad(P,'latao',*((xa,y,-1.28),(xb,y,-1.28),(xb,y,z0),(xa,y,z0))[::-s]);caixa(P,'ferro',xa,y-.03,z0-.02,xb,y+.03,z0+.012,.006)
        quad(P,'melado',(xa,35.15,-1.27),(xb,35.15,-1.27),(xb,35.65,-1.27),(xa,35.65,-1.27))
        k=0
        while xa+.06+k*.09<xb-.03: x=xa+.06+k*.09;caixa(P,'ferro',x-.012,35.15,z0-.03,x+.012,35.65,z0+.004,.004);k+=1
    calha(90.3,91.9);calha(91.9,94.9)
    tubo(P,'latao',[(89.95,35.4,-.34),(90.62,35.4,-.42),(90.62,35.4,-1.02)],.11,16,.2);caixa(P,'ferro',90.44,35.27,-.30,90.80,35.53,-.18,.02) if 0 else None
    # moveis
    mesa(P,83.0,37.3,.9,1.2,.82);poe(K.jarra(),82.85,37.75,30,.82);poe(K.bandeja(),83.05,36.95,82,.82);poe(K.bancada(1.5,.66),91.2,29.5,-90,z0);poe(K.funil(),91.25,30.0,0,z0+.86);poe(K.escova(),91.1,28.98,15,z0+.86);poe(K.engradado(.62,.55,.55,3),85.62,30.35,4,z0);poe(K.engradado(.62,.55,.55,6),90.75,38.2,-38,z0)
    poe(K.barril(),83.05,28.95,0);poe(K.sacos('pilha4',3),89.0,38.9,2,z0);poe(K.sacos('cheio',5,derrama=True),85.85,38.6,70,z0) if 0 else None;poe(K.lixeira(),82.72,30.7,0);poe(K.balde(),85.5,29.35,20,z0);P.une(K.pa(),T(85.3,37.0,z0)@R('Z',90)@R('X',-9)) if 0 else None
    poe(K.entulho(.55,1,3),90.6,27.2,0,z0);poe(K.carrinho(2),88.55,28.9,100,z0);poe(K.latatampa('zinco',.17,.32),91.42,34.62,0,z0);poe(K.latatampa('latao',.15,.26),91.38,35.02,0,z0);poe(K.ferragem(.3,4),86.7,31.0,0,z0) if 0 else None
    poe(K.armario(),82.56,35.35,90);P.une(K.vassoura(3),T(82.52,38.6,0)@R('Z',90)@R('X',-7)) if 0 else None
    PL(P,'art_cartaz_caramelo',(82.325,29.85,1.0),(82.325,30.95,1.0),(82.325,30.95,2.43),(82.325,29.85,2.43));PL(P,'art_placa_tacho',(87.72,33.38,2.64) if 0 else (87.9,33.385,2.63),(89.5,33.385,2.63),(89.5,33.385,3.18),(87.9,33.385,3.18))
    caixa(P,'madeira',87.86,33.39,2.60,89.54,33.43,3.21,.01);poe(K.placaesm('perigo',.62),88.72,39.5,0,1.95);P.une(K.corrente([(86.9+.19*k,31,H-.36-1.1*math.sin(math.pi*k/20)) for k in range(21)],.014,.1))
    escorrido(P,91.69,36.6,.9,-1,0,1.4,1.1,7);corneta(P,84.9,39.1,3.1,(.35,-.8,-.4),.9);tubo(P,'latao',[(84.9,39.5,3.18),(84.87,39.16,3.14)],.03,8)
    for x in (82.42,82.62): tubo(P,'latao' if x<82.5 else 'turquesa',[(82.3,28.75-(x-82.4),3.6),(x+.09,28.75-(x-82.4),3.6),(x+.09,37.2+(x-82.4),3.6),(82.3,37.2+(x-82.4),3.6)],.055,10)
    for x,y in ((86.3,32.3),(87.1,38.0),(90.2,31.2)): cone_ind(P,P,x,y,2.55,H,1.);L['G'].append(((x,y,2.42),15,.08,AMB))
    L['G'].append(((kx-1.75,ky,-.72),4.5,.1,FOGO));L['Gr']+=[((kx,ky,.55),9,.35,MEL),((90.62,35.4,-.8),1.5,.08,MEL)]
    luminaria(P,P,82.33,33,3.5,(1,0),1.);L['Gr'].append(((82.62,33,3.45),8,.07,MEL))
    Q=Peca();ralo(Q);P.une(Q,T(87.2,29.9,z0+.014));poco(P,87.2,29.9,z0)
    # ---- passagem R1 > R2
    for y in (31.9,34.1): caixa(P,'azulvinho',91.56,y-.12,z0,92.24,y+.12,1.42,.03,2)
    caixa(P,'azulvinho',91.561,31.781,1.28,92.239,34.219,1.54,.03,2);quad(P,'terrazzo',(91.6,31.9,z0+.002),(92.2,31.9,z0+.002),(92.2,34.1,z0+.002),(91.6,34.1,z0+.002));PL(P,'art_placa_serpentina',(91.68,33.75,1.66),(91.68,32.25,1.66),(91.68,32.25,2.18),(91.68,33.75,2.18))
    Q=Peca()
    for k in range(8): caixa(Q,'petroleo',-1.0,-.035,k*.285,1.0,.035,k*.285+.275,.02,2)
    for s in (-1,1): leque(Q,'latao',.95,(R('Z',0) if s<0 else R('Z',180))@T(0,-.04,.95)@R('X',90),esp=.022)
    movel('portaH',(91.9,33,z0),vira(Q,R('Z',90)))
    # ============================================================ R2: resfriamento
    X0,X1,HB,rc=92.1,100.1,3.0,1.0;f2=[(-1.7,.95,'azulverde'),(.95,1.1,'vinho'),(1.1,HB,'reboco')];PA,PB=94.9,97.7;q=math.pi*rc/2*.9988
    parede(P,arco(X1-rc,27.5,rc,270,360,7)+arco(X1-rc,38.5,rc,0,90,7)+arco(X0+rc,38.5,rc,90,180,7)+arco(X0+rc,27.5,rc,180,270,7)+[(X1-rc,26.5)],f2,[(q+4.1,q+5.9,0,2.4),(q*3+11+6+4.4,q*3+11+6+6.6,-1.,1.3),(2*q+11+1.4,2*q+11+4.2,-1.7,1.56),(4*q+28+1.8,4*q+28+4.6,-1.7,1.56)],passo=99);tunel(P,T(96.3,39.5,0),2.8,-1.7,.15,4.6,'azulverde',piso=False,grade=13,topo=1.56,faixas=f2);tunel(P,T(96.3,26.5,0)@R('Z',180),2.8,-1.7,.15,4.6,'azulverde',piso=False,grade=13,topo=1.56,faixas=f2)
    for y_,s_ in ((42.9,1),(23.1,-1)): luminaria(P,P,94.91,y_,.15,(1,0),.9);L['Gr'].append(((95.25,y_,.1),4.5,.07,MEL));L['G'].append(((96.3,y_+.7*s_,1.0),2.5,.1,FRIA))
    pilar(P,'azulvinho',X1,29.0,90+180,z0,2.72,.30,.12);pilar(P,'azulvinho',X1,34.1,-90,z0,HB-.02,.26,.12);pilar(P,'azulvinho',94.35,39.5,0,z0,HB-.02,.30,.12);pilar(P,'azulvinho',98.25,39.5,0,z0,HB-.02,.30,.12);pilar(P,'azulvinho',98.25,26.5,180,z0,HB-.02,.30,.12)
    for x in (92.95,94.3,98.35): caixa(P,'madeira',x-.05,26.5,HB-.13,x+.05,39.5,HB,.01,1,None,('z+',))
    eletrocalha(P,(99.55,26.65),(99.55,39.35),2.52,HB,.26,4,5)
    chao('concreto',X0,26.5,X1,39.5,HB,3,5,True);chao('terracreme',X0,26.5,PA,35.15,z0,2,5);chao('terracreme',X0,35.65,PA,39.5,z0,2,2);chao('terracreme',PB,26.5,X1,39.5,z0,1,6)
    quad(P,'melado',(PA,21.9,-1.69),(PB,21.9,-1.69),(PB,44.1,-1.69),(PA,44.1,-1.69));quad(P,'azulverde',(PA,26.5,-1.7),(PA,39.5,-1.7),(PA,39.5,-1.02),(PA,26.5,-1.02));quad(P,'azulverde',(PB,39.5,-1.7),(PB,26.5,-1.7),(PB,26.5,-1.02),(PB,39.5,-1.02))
    for a,b in ((26.5,35.1),(35.7,39.5)): caixa(P,'granito',PA-.20,a,-1.06,PA+.03,b,-.972,.02,2)
    caixa(P,'granito',PB-.03,26.5,-1.06,PB+.20,39.5,-.972,.02,2)
    for a,b in ((26.62,31.7),(34.3,39.4)): rail(P,[(PA-.09,a,-.972),(PA-.09,b,-.972)],.95)
    for a,b in ((26.62,31.4),(33.9,39.4)): rail(P,[(PB+.09,a,-.972),(PB+.09,b,-.972)],.95)
    for y in (29.,33.,37.): caixa(P,'ferro',X0,y-.09,2.72,X1,y+.09,HB,.02,1,None,('z+',))
    # serpentina pendurada: um cano so, ida e volta
    pts=[];n=25
    for k in range(n): y=27.6+k*.44;a,b=(95.25,97.35) if k%2==0 else (97.35,95.25);pts+=[(a,y,1.92),(b,y,1.92)]
    an=P.solto;P.solto=2;tubo(P,'zinco',pts,.055,8,curva=.16,seg=4);P.solto=an
    for x in (95.55,97.05):
        caixa(P,'ferro',x-.025,27.4,1.81,x+.025,38.4,1.865,.006)
        for y in (27.7,29.9,32.1,34.3,36.5,38.1): cil(P,'ferro',.012,1.83,HB,8,T(x,y+.22 if y!=38.1 else y,0));cil(P,'ferro',.045,HB-.012,HB,12,T(x,y+.22 if y!=38.1 else y,0))
    tubo(P,'zinco',[(95.25,38.16,1.92),(94.6,38.16,1.92),(93.6,38.35,1.92)],.055,10) if 0 else tubo(P,'turquesa',[(95.28,38.16,1.92),(93.15,38.16,1.92),(93.15,38.30,1.55)],.055,10,curva=.14)
    # serpentina da parede leste
    pts=[]
    for k in range(7): z=-.35+k*.26;a,b=(34.6,38.2) if k%2==0 else (38.2,34.6);pts+=[(99.96,a,z),(99.96,b,z)]
    tubo(P,'zinco',[(100.1,34.6,-.35)]+pts+[(100.1,38.2,1.21)],.045,8,curva=.11,seg=4);[caixa(P,'ferro',99.92,y-.02,-.45,100.1,y+.02,1.32,.006) for y in (35.2,36.4,37.6)]
    # tanque de frio com a tabela gravada
    tx_,ty=93.15,38.3;M=T(tx_,ty,0);torno(P,'petroleo',[(.74,z0+.10),(.74,1.20),(.70,1.34),(.55,1.47),(.25,1.55),(0,1.57)],40,M)
    for z in (-.72,.55,1.15): torno(P,'latao',[(.735,z-.03),(.765,z-.03),(.765,z+.03),(.735,z+.03),(.735,z-.03)],40,M)
    for k in range(3): a=.5+k*2.094;caixa(P,'ferro',.5,-.05,z0,.66,.05,z0+.14,.01,1,M@R('Z',math.degrees(a)))
    caixa(P,'latao',92.60,37.50,-.34,93.70,37.53,.42,.008);[caixa(P,'ferro',x-.03,37.52,z-.02,x+.03,37.66,z+.02,.004) for x in (92.95,93.35) for z in (-.2,.3)]
    # caixa do ciclo e a alavanca do frio
    caixa(P,'vinho',X0,35.95,-.45,X0+.30,37.15,.62,.04,3);caixa(P,'latao',X0+.295,36.02,-.38,X0+.315,37.08,.55,.006);My=T(X0+.315,36.33,.16)@R('Y',90);torno(P,'marfim',[(0,0),(.235,0),(.235,.012),(0,.012)],36,My);torno(P,'latao',[(.23,0),(.255,0),(.255,.025),(.23,.025),(.23,0)],36,My)
    Q=Peca();cil(Q,'ferro',.075,0,.05,20,R('Y',90),b=.012);caixa(Q,'vermelho',.04,-.028,-.07,.075,.028,.17,.012,2);movel('ciclo',(X0+.328,36.33,.16),Q)
    Q=Peca();cil(Q,'latao',.05,-.05,.05,14,R('X',90));caixa(Q,'latao',.02,-.022,-.02,.06,.022,.36,.008);cil(Q,'vermelho',.032,-.09,.09,14,T(.04,0,.36)@R('X',90),b=.016);movel('alavR',(X0+.36,36.85,-.08),Q)
    tubo(P,'turquesa',[(X0+.15,36.5,.6),(X0+.15,36.5,2.1),(X0+.15,38.35,2.1),(92.72,38.35,2.1),(92.72,38.35,1.40)],.04,10)
    # tres valvulas de vazao, com 1, 2 e 4 pinos de latao
    tubo(P,'turquesa',[(X0,27.75,-.30),(X0+.17,27.75,-.30),(X0+.17,31.3,-.30),(X0+.17,31.3,2.3),(X0+.17,35.0,2.3),(X0+.17,35.0,2.06) if 0 else (X0+.17,38.0,2.3),(92.9,38.15,2.3),(92.9,38.15,1.45)],.06,12)
    for i,(y,k) in enumerate(((28.3,1),(29.45,2),(30.6,4))):
        cil(P,'ferro',.10,y-.11,y+.11,16,T(X0+.17,0,-.30)@R('X',-90),b=.015);cil(P,'ferro',.045,-.30,.10,12,T(X0+.17,y,0));tubo(P,'turquesa',[(X0+.17,y,.0),(X0+.17,y,.12),(X0+.30,y,.12)],.045,10,curva=.06) if 0 else cil(P,'ferro',.055,.10,.20,14,T(X0+.17,y,0),b=.01);cil(P,'latao',.026,X0+.17,X0+.40,12,T(0,y,.15)@R('Y',90))
        Q=Peca();volante(Q,.165,.022,'turquesa');movel(f'vaz{i+1}',(X0+.40,y,.15),vira(Q,R('Z',90)))
        caixa(P,'latao',X0,y-.24,.47,X0+.02,y+.24,.67,.006)
        for c in range(k): cil(P,'vermelho',.032,X0+.018,X0+.045,14,T(0,y+(c-(k-1)/2)*.105,.57)@R('Y',90),b=.01)
    # degraus para a galeria
    for k in range(5): caixa(P,'granito',98.9+.24*k,31.6,z0-.01,98.9+.24*(k+1)+(.03 if k<4 else .02),33.4,z0+.2*(k+1),.014,2)
    for y in (31.55,33.45): caixa(P,'vinho',98.9,y-.06,z0,100.1,y+.06,-.30,.02);rail(P,[(98.95,y,-.55+.25),(99.95,y,.25)] if 0 else [(98.96,y,-.31),(100.0,y,-.31)],.95,1.1)
    for y in (31.6,33.4): caixa(P,'azulvinho',99.98,y-.12,0,100.62,y+.12,2.5,.03,2)
    caixa(P,'azulvinho',99.981,31.481,2.38,100.619,33.519,2.62,.03,2);quad(P,'terrazzo',(100.05,31.6,.004),(100.6,31.6,.004),(100.6,33.4,.004),(100.05,33.4,.004));PL(P,'art_placa_galeria',(100.08,33.1,2.66),(100.08,31.9,2.66),(100.08,31.9,2.99),(100.08,33.1,2.99)) if 0 else None
    poe(K.armario(),92.38,27.0+.55,90,z0) if 0 else None;poe(K.sacos('pilha2',7),93.9,27.15,4,z0);poe(K.barril(),99.45,27.35,0,z0);poe(K.latatampa('zinco',.18,.34),98.75,26.85,0,z0);poe(K.balde('zinco'),94.25,38.95,10,z0);poe(K.pano(.5,.4,.08,5),94.1,31.0,20,z0);poe(K.entulho(.45,4,9),98.9,38.75,0,z0);poe(K.placaesm('perigo',.6),X0,34.9,90,1.55);poe(K.mangueira(.26,3),93.6,35.0-.1,0,z0) if 0 else None
    escorrido(P,98.9,39.49,1.5,0,-1,.7,1.7,11);escorrido(P,94.2,26.51,1.3,0,1,.8,1.4,12);PL(P,'art_cartaz_caramelo',(93.2,26.515,.1),(92.9+1.2,26.515,.1),(94.1,26.515,1.27),(93.2,26.515,1.27)) if 0 else None
    for x,y in ((93.6,33.0),(98.8,33.0+2.2),(98.7,29.4)): cone_ind(P,P,x,y,1.95,HB,.85);L['G'].append(((x,y,1.84),9,.08,AMB if x<95 else FRIA))
    L['Gr']+=[((96.3,y,-.85),5,.35,MEL) for y in (28.3,31.4,34.5,37.6)];luminaria(P,P,100.09,30.6,1.9,(-1,0),.9);L['Gr'].append(((99.8,30.6,1.85),5,.07,MEL))
    # ============================================================ R3: tanque geral
    H3=6.3;f3=[(0,.35,'vinho'),(.35,1.95,'azulcreme'),(1.95,2.12,'vinho'),(2.12,H3,'reboco')];al=math.degrees(math.asin(.8/RE));yp=CYN+RE*math.cos(math.radians(al))
    q3=22*RE*math.sin(math.pi/44);parede(P,arco(CX,CYS,RE,270,360,11)+arco(CX,CYN,RE,0,90-al,11),f3,[(q3+1.2,q3+3.2,3.25,4.62)],passo=99);tunel(P,T(CX+RE,30.2,0)@R('Z',-90),2.,3.25,3.6,4.6,grade=9,topo=4.62,faixas=[(0,9,'reboco')]);tunel(P,T(CX-RE,33.5,0)@R('Z',90),2.,3.25,3.6,4.2,grade=9,topo=4.62,faixas=[(0,9,'reboco')]);parede(P,[(CX+.8,yp),(CX-.8,yp)],f3,[(.12,1.48,3.0,5.25)],passo=99);parede(P,arco(CX,CYN,RE,90+al,180,11),f3,passo=99);parede(P,[(CX-RE,CYN),(CX-RE,CYS)],f3,[(2.6,4.4,0,2.4),(1.5,3.5,3.25,4.62)],passo=99);parede(P,arco(CX,CYS,RE,180,270,11),f3,passo=99)
    anelp(P,'terrazzo',RT,RE,0);A=est(RE+.02)   # teto
    for i in range(len(A)-1):
        a,b=A[i],A[i+1];ya=min(max(a[1],CYS),CYN);yb=min(max(b[1],CYS),CYN);quad(P,'concreto',(CX,ya,H3),(CX,yb,H3),(b[0],b[1],H3),(a[0],a[1],H3)) if abs(ya-yb)>1e-6 else P.add([(CX,ya,H3),(b[0],b[1],H3),(a[0],a[1],H3)],[(0,1,2)],[[(CX/2.6,ya/2.6),(b[0]/2.6,b[1]/2.6),(a[0]/2.6,a[1]/2.6)]],'concreto')
    for y in (25.4,28.6,31.9,35.2,38.4): h=math.sqrt(max(0,RE**2-max(0,CYS-y,y-CYN)**2));caixa(P,'ferro',CX-h,y-.12,H3-.42,CX+h,y+.12,H3,.02,1,None,('z+',))
    caixa(P,'ferro',CX-.1,25.28,H3-.58,CX+.1,38.52,H3-.40,.02)
    for s in (-1,1):
        for y in (28.6,31.9,35.2): pilar(P,'vinho',CX+s*RE,y,-90*s,2.98,H3-.41,.30,.20,True)
        for y,cy in ((25.4,CYS),(38.4,CYN)): a_=math.degrees(math.asin((y-cy)/RE));x=CX+s*RE*math.cos(math.radians(a_));pilar(P,'vinho',x,y,(a_-90) if s>0 else (90-a_),2.98,H3-.41,.30,.20,True)
    duto(P,[(112.0,26.9,5.34),(111.15,26.9,5.34),(111.15,37.1,5.34),(112.0,37.1,5.34)],.22,H3,1.8);eletrocalha(P,(101.6,26.0),(101.6,38.0),5.62,H3,.30,4,8)
    for x_,y_,n_,e_ in ((115.4,29.21,1,AMB),(97.3,34.49,-1,AMB)): luminaria(P,P,x_,y_,3.95,(0,n_),.9);L['Gr'].append(((x_,y_+.34*n_,3.9),5,.07,MEL))
    L['G']+=[((116.3,30.2,4.2),3,.1,FRIA),((96.6,33.5,4.2),3,.1,FRIA)]
    # tanque
    I=est(RT);varre(P,'latao',I,[(0,-.02),(0,-.9),(0,-1.7)][::1],False);varre(P,'latao',I,[(-.03,-.52),(-.03,-.44),(0,-.44),(0,-.52)][::-1]);varre(P,'granito',I,[(-.03,-.06),(.26,-.06),(.26,.07),(.23,.10),(.0,.10),(-.03,.07)])
    # corrimao em volta, aberto nas duas pontas da ponte
    B=est(RT+.12);top=lambda l:[(x,y,.10) for x,y,_,_ in l];i0=next(i for i,b in enumerate(B) if b[1]>32.9 and b[0]>CX)
    ps=lambda a,b,r_=RT+.12:[(CX+r_*math.cos(math.radians(a+(b-a)*k/10)),CYS+r_*math.sin(math.radians(a+(b-a)*k/10))) for k in range(11)]
    rail(P,[(CX+RT+.12,32.95,.10)]+[p for p in top(B) if p[1]>33.5]+[(CX-RT-.12,32.95,.10)]);rail(P,[(CX-RT-.12,31.05,.10)]+[(x,y,.10) for x,y in ps(180,214)]);rail(P,[(CX+RT+.12,31.05,.10)]+[(x,y,.10) for x,y in ps(360,349)])
    # ponte em arco
    zb=lambda x:.06+.27*(1-((x-CX)/(RT+.2))**2);n=14;xs=[CX-RT-.2+(2*RT+.4)*k/n for k in range(n+1)]
    for a,b in zip(xs,xs[1:]):
        za,zb_=zb(a),zb(b);quad(P,'xadrez',(a,31.15,za),(b,31.15,zb_),(b,32.85,zb_),(a,32.85,za));quad(P,'ferro',(a,32.85,za-.05),(b,32.85,zb_-.05),(b,31.15,zb_-.05),(a,31.15,za-.05))
    for y in (31.13,32.87):
        v=[];F=[]
        for a in xs: z=zb(a);v+=[(a,y-.03,z-.20),(a,y+.03,z-.20),(a,y+.03,z+.03),(a,y-.03,z+.03)]
        for i in range(n): F+=[(i*4+k,i*4+(k+1)%4,i*4+4+(k+1)%4,i*4+4+k)[::-1] for k in range(4)]
        F+=[(0,1,2,3)[::-1],tuple(n*4+k for k in range(4))];P.add(v,F,[uvcaixa(v,f,'ferro') for f in F],'ferro');rail(P,[(a,y,zb(a)) for a in xs[::1]],1.0,1.2)
    for s in (-1,1): caixa(P,'granito',CX+s*(RT+.23)-.16,31.1,-.02,CX+s*(RT+.23)+.16,32.9,.075,.02,2)
    # porticos de passagem: a boca da ponte e os dois trechos da galeria. E neles que as teias se prendem
    for y in (31.13,32.87): cil(P,'vinho',.032,.02,2.06,14,T(CX-2.95,y,0));cil(P,'ferro',.055,zb(CX-2.95)-.02,zb(CX-2.95)+.05,14,T(CX-2.95,y,0),b=.01)
    caixa(P,'vinho',CX-3.0,31.06,2.02,CX-2.90,32.94,2.14,.015,2);[caixa(P,'ferro',CX-2.97,y_,1.86,CX-2.93,y_+.16,2.03,.004) for y_ in (31.16,32.68)]
    for g_,cy in ((112,CYN),(352,CYS)):
        M=T(CX,cy,0)@R('Z',g_);cil(P,'vinho',.032,0,2.06,14,M@T(RT+.12,0,0));cil(P,'ferro',.055,-.01,.06,14,M@T(RT+.12,0,0),b=.01);caixa(P,'vinho',RT+.05,-.05,2.02,RE+.03,.05,2.14,.015,2,M);caixa(P,'ferro',RE-.05,-.09,1.96,RE+.03,.09,2.20,.012,1,M)
    # plataforma de comando (z1) e a escada dela pelo lado leste
    pol=lambda r_,g:(CX+r_*math.cos(math.radians(g)),CYS+r_*math.sin(math.radians(g)));n=20
    for k in range(n):
        a,b=215+110*k/n,215+110*(k+1)/n;quad(P,'xadrez',(*pol(RT,a),1.),(*pol(RE,a),1.),(*pol(RE,b),1.),(*pol(RT,b),1.));quad(P,'vinho',(*pol(RT-.002,a),.08),(*pol(RT-.002,a),1.),(*pol(RT-.002,b),1.),(*pol(RT-.002,b),.08))
    g=215;quad(P,'vinho',(*pol(RT,g),0),(*pol(RT,g),1.),(*pol(RE,g),1.),(*pol(RE,g),0));bor=lambda a,b,m=14,r_=RT:[(*pol(r_,a+(b-a)*k/m),math.cos(math.radians(a+(b-a)*k/m)),math.sin(math.radians(a+(b-a)*k/m))) for k in range(m+1)]
    varre(P,'latao',bor(215,325),[(-.03,.93),(.09,.93),(.09,1.02),(-.03,1.02)]);[caixa(P,'latao',0,-.03,.93,RE-RT,.03,1.02,.006,1,T(*pol(RT,g),0)@R('Z',g))]
    rail(P,[(*pol(RT+.07,a),1.02) for a in [215+65*k/10 for k in range(11)]]);rail(P,[(*pol(RT+.07,a),1.02) for a in [306+19*k/4 for k in range(5)]]);rail(P,[(*pol(RT+.07+(RE-RT-.12)*k/4,215.8),1.02) for k in range(5)])
    for k in range(5):
        a,b=325+23*k/5,325+23*(k+1)/5;zt=1.-.2*(k)-.0;zt=.8-.2*k if k<4 else None
        if zt is None: continue
        b2=b+.4;quad(P,'granito',(*pol(RT,a),zt),(*pol(RE,a),zt),(*pol(RE,b2),zt),(*pol(RT,b2),zt));quad(P,'granito',(*pol(RT,b2),0),(*pol(RT,b2),zt),(*pol(RE,b2),zt),(*pol(RE,b2),0));quad(P,'vinho',(*pol(RT-.002,a),0),(*pol(RT-.002,a),zt),(*pol(RT-.002,b2),zt),(*pol(RT-.002,b2),0))
    quad(P,'granito',(*pol(RT,325),0),(*pol(RT,325),1.),(*pol(RE,325),1.),(*pol(RE,325),0));rail(P,[(*pol(RT+.07,325+23*k/4),1.-.2*k*1.1 if k else 1.) for k in range(5)],.98)
    # passarela em S: sai da plataforma, cruza por cima da ponte e chega na porta da menta
    S_=catmull(PASSA,9);hw=.56;Ld,Le=[],[]
    for i,p in enumerate(S_):
        t=(S_[min(i+1,len(S_)-1)]-S_[max(i-1,0)]);t.z=0;t.normalize();nn=Vector((-t.y,t.x,0));Le.append(p+nn*hw);Ld.append(p-nn*hw)
    for i in range(len(S_)-1): quad(P,'xadrez',Ld[i],Ld[i+1],Le[i+1],Le[i]);d_=Vector((0,0,-.06));quad(P,'ferro',Le[i]+d_,Le[i+1]+d_,Ld[i+1]+d_,Ld[i]+d_)
    for W_ in (Ld,Le):
        v=[];F=[];c_=sum(((a-b) for a,b in zip(W_,S_)),Vector((0,0,0)))
        for p,q_ in zip(W_,S_): o=(p-q_).normalized()*.022;v+=[tuple(p-o+Vector((0,0,-.17))),tuple(p+o+Vector((0,0,-.17))),tuple(p+o+Vector((0,0,.03))),tuple(p-o+Vector((0,0,.03)))]
        inv=W_ is Ld
        for i in range(len(W_)-1): F+=[((i*4+k,i*4+(k+1)%4,i*4+4+(k+1)%4,i*4+4+k) if inv else (i*4+k,i*4+4+k,i*4+4+(k+1)%4,i*4+(k+1)%4))[::-1] for k in range(4)]
        m=(len(W_)-1)*4;F+=[(3,2,1,0),(m,m+1,m+2,m+3)];P.add(v,F,[uvcaixa(v,f,'vinho') for f in F],'vinho');rail(P,[p+Vector((0,0,.03)) for p in W_[(5 if inv else 4):]],1.0,1.25,pe=False)
        for i in range(13,len(W_)-4,8): p=W_[i]+(W_[i]-S_[i]).normalized()*.03;cil(P,'ferro',.014,p.z-.15,H3,8,T(p.x,p.y,0));cil(P,'ferro',.05,H3-.014,H3,12,T(p.x,p.y,0));cil(P,'ferro',.03,p.z-.17,p.z-.11,8,T(p.x,p.y,0),b=.006)
    for i in range(3,len(S_)-2,4): a,b=Ld[i],Le[i];t=(b-a).normalized();M=T(a.x,a.y,a.z-.13)@R('Z',math.degrees(math.atan2(t.y,t.x)));caixa(P,'ferro',0,-.025,-.03,1.12,.025,.07,.006,1,M)
    # portao da passarela com a manivela da menta pendurada nele
    a,b=Ld[4],Le[4];t=(b-a).normalized();rz=math.degrees(math.atan2(t.y,t.x));[cil(P,'latao',.03,p.z-.05,p.z+1.1,12,T(p.x,p.y,0),b=.008) for p in (a,b)];Q=Peca()
    for h in (.12,.58,1.02): tubo(Q,'latao',[(.05,0,h),(1.08,0,h)],.016,8)
    for k in range(7): cil(Q,'latao',.010,.12,1.02,8,T(.06+k*.17,0,0))
    caixa(Q,'vinho',.70,-.018,.50,1.02,.018,.80,.01);movel('portao',tuple(a),vira(Q,R('Z',rz)))
    Q=Peca();cil(Q,'ferro',.026,-.01,.10,12,R('X',90));caixa(Q,'ferro',-.016,-.10,-.20,.016,-.07,.02,.008);cil(Q,'vermelho',.022,.09,.21,12,T(0,0,-.18)@R('X',90),b=.01);movel('manm',tuple(a+t*.86+Vector((0,0,.66))+Vector((t.y,-t.x,0))*.03),vira(Q,R('Z',rz)))
    # comando: purga quente e ducha fria
    for g_,n_ in ((246,'purga'),(262,'ducha')):
        x,y=pol(RE-.02,g_);M=T(x,y,1.)@R('Z',g_-90);caixa(P,'petroleo' if n_=='ducha' else 'vermelho',-.40,-.42,0,.40,.02,1.02,.04,3,M);caixa(P,'latao',-.33,-.435,.42,.33,-.415,.95,.006,1,M);PL(P,f'art_placa_{n_}',*[tuple(M@Vector(v)) for v in ((-.30,-.0,1.30),(.30,-.0,1.30),(.30,-.0,1.54),(-.30,-.0,1.54))]) if 0 else None
        c=M@Vector((0,-.44,.62));caixa(P,'madeira',-.34,-.05,1.24,.34,.02,1.56,.01,1,M);PL(P,f'art_placa_{n_}',*[tuple(M@Vector(v)) for v in ((-.31,-.053,1.27),(.31,-.053,1.27),(.31,-.053,1.53),(-.31,-.053,1.53))])
        if n_=='purga': cil(P,'latao',.085,0,.03,20,M@T(0,-.43,.68)@R('X',90),b=.008);Q=Peca();cil(Q,'vermelho',.062,0,.055,20,R('X',90),b=.015);movel('purga',tuple(M@Vector((0,-.455,.68))),vira(Q,R('Z',g_-90)))
        else: Q=Peca();cil(Q,'latao',.055,-.06,.06,14,R('Y',90));caixa(Q,'latao',-.024,-.07,-.02,.024,-.03,.42,.008);cil(Q,'turquesa',.036,-.11,.11,14,T(0,-.05,.42)@R('Y',90),b=.018);movel('ducha',tuple(M@Vector((0,-.45,.50))),vira(Q,R('Z',g_-90)))
    # ducha: dois canos atravessando a sala por cima da ponte
    for y in (30.7,33.3):
        tubo(P,'turquesa',[(CX-RE-.04,y,4.95),(CX+RE+.04,y,4.95)],.055,12)
        for k in range(5): x=CX-2.4+k*1.2;an=P.solto;P.solto=2;tubo(P,'turquesa',[(x,y,4.95),(x,y+(.16 if y<32 else -.16),4.82)],.02,8);P.solto=an;M=T(x,y+(.18 if y<32 else -.18),4.80)@R('X',30 if y<32 else -30);torno(P,'latao',[(.02,.05),(.03,.02),(.11,-.03),(.115,-.05),(0,-.045)],18,M)
    # canos em volta da sala (abaixo da soleira da porta da menta) e os aquecedores
    for dr,z,r_,m in ((.14,2.62,.07,'vinho'),(.12,2.82,.045,'latao')):
        W_=[(x-nx*dr,y-ny*dr,z) for x,y,nx,ny in est(RE)];tubo(P,m,W_,r_,10,curva=.05,seg=1)
    for x,y,nx,ny in QUENTE: radiador(P,x,y,nx,ny);L['G'].append(((x+nx*.55,y+ny*.55,.7),2.2,.12,FOGO))
    # valvulas de frio: volante na parede, e o cano que vai ate a passagem
    FR=[(100.5,34.6,1,0),(CX+RE*math.cos(math.radians(152)),CYN+RE*math.sin(math.radians(152)),-math.cos(math.radians(152)),-math.sin(math.radians(152))),(112.,29.2,-1,0)]
    for i,(x,y,nx,ny) in enumerate(FR):
        M=T(x,y,0)@R('Z',math.degrees(math.atan2(ny,nx))+90);caixa(P,'petroleo',-.22,-.14,.80,.22,.02,1.42,.03,2,M);cil(P,'latao',.03,.12,.26,12,M@T(0,0,1.1)@R('X',90));Q=Peca();volante(Q,.17,.022,'turquesa');movel(f'frio{i+1}',tuple(M@Vector((0,-.26,1.1))),vira(Q,R('Z',math.degrees(math.atan2(ny,nx))+90)))
        an=P.solto;P.solto=2;tubo(P,'turquesa',[M@Vector((0,-.07,1.40)),M@Vector((0,-.07,2.35))],.035,10);P.solto=an
    for g_,cy in ((112,CYN),(353,CYS)):   # bicos de frio em cima das passagens
        a=math.radians(g_);x,y=CX+(RE-.12)*math.cos(a),cy+(RE-.12)*math.sin(a);an=P.solto;P.solto=2;tubo(P,'turquesa',[(x,y,2.80),(x-.55*math.cos(a),y-.55*math.sin(a),2.74)],.025,8);P.solto=an;torno(P,'latao',[(.03,.05),(.035,.01),(.10,-.05),(.105,-.07),(0,-.06)],16,T(x-.57*math.cos(a),y-.57*math.sin(a),2.72))
    # porta da menta
    for s in (-1,1): caixa(P,'azulverde',CX+s*.72-.10,yp-.14,3.0,CX+s*.72+.10,yp+.3,5.3,.03,2)
    caixa(P,'azulverde',CX-.819,yp-.139,5.18,CX+.819,yp+.299,5.42,.03,2);Q=Peca()
    for k in range(7): caixa(Q,'turquesa',-.64,-.035,k*.31,.64,.035,k*.31+.30,.02,2)
    leque(Q,'latao',.9,T(0,-.04,1.35)@R('X',90),esp=.022);movel('portaM',(CX,yp+.16,3.0),Q);cil(P,'ferro',.045,0,.14,14,T(CX+.95,yp-.02,4.15)@R('X',90));Q=Peca();volante(Q,.17,.022,'turquesa');movel('rodaM',(CX+.95,yp-.20,4.15),Q)
    caixa(P,'petroleo',CX+.80,yp-.10,3.85,CX+1.10,yp+.05,4.45,.03,2)
    caixa(P,'madeira',CX-.78,yp-.03,5.50,CX+.78,yp+.02,6.02,.01);PL(P,'art_placa_menta',(CX-.75,yp-.034,5.52),(CX+.75,yp-.034,5.52),(CX+.75,yp-.034,6.0),(CX-.75,yp-.034,6.0));caixa(P,'vinho',CX-.95,yp-.55,2.82,CX+1.25,yp+.02,2.975,.02) if 0 else None
    for s in (-1,1): luminaria(P,P,CX+s*1.5,41.545,4.3,(0,-1),1.)
    L['Gr']+=[((CX+s*1.4,yp-.55,4.3),15,.07,VERDE) for s in (-1,1)]
    # ralos fixos (cinco)
    for x,y in RALOS: Q=Peca();ralo(Q);P.une(Q,T(x,y,.014));poco(P,x,y,0)
    Q=Peca();ralo(Q);movel('ralo',(98.85,29.3,z0+.02),Q);poco(P,98.85,29.3,z0)
    # moveis da galeria, sempre na parede
    poe(K.barril(),CX+RE*math.cos(math.radians(66))*.935,CYN+RE*math.sin(math.radians(66))*.935,0);poe(K.sacos('pilha1',9),CX+5.1*math.cos(math.radians(108)),CYN+5.1*math.sin(math.radians(108)),18) if 0 else None;poe(K.lixeira(),100.86,35.9,0);poe(K.balde(),111.6,31.6,40);P.une(K.esfregao(4),T(111.72,32.1,0)@R('Z',-90)@R('X',-7));poe(K.engradado(.6,.5,.5,8),100.92,27.0,-20);poe(K.latatampa('latao',.16,.28),111.62,35.3,0);poe(K.ferragem(.3,6),109.3,40.55,0)
    poe(K.cadeira(3),*pol(4.9,291),200,1.);poe(K.placaesm('saida',.6),CX-RE,34.15,90,1.9) if 0 else None;poe(K.placaesm('producao',.62),112.,32.56,-90,3.15)
    mesa(P,*pol(5.15,228),.6,.5,.78,1.)
    for g_,s in ((200,21),(160,22),(20,23)): a=math.radians(g_);cy=CYN if g_<180 else CYS;escorrido(P,CX+(RE-.01)*math.cos(a),cy+(RE-.01)*math.sin(a),5.2,-math.cos(a),-math.sin(a),1.5,2.0,s)
    PL(P,'art_cartaz_caramelo',(111.985,34.6,3.2),(111.985,35.9,3.2),(111.985,35.9,4.89),(111.985,34.6,4.89)) if 0 else PL(P,'art_cartaz_menta',(100.52,29.5,3.1),(100.52,30.9,3.1),(100.52,30.9,4.9),(100.52,29.5,4.9));PL(P,'art_cartaz_caramelo',(111.98,34.8,3.1),(111.98,33.4,3.1),(111.98,33.4,4.92),(111.98,34.8,4.92))
    for x,y in ((109.2,34.3),(103.4,29.2)): P.une(K.corrente([(x,y,H3-.02),(x,y,1.9 if x>CX else 2.3)],.016,.11));Q=Peca();tubo(Q,'ferro',[(0,0,.16),(0,0,.04),(.08,0,-.02),(.10,0,-.10),(.03,0,-.18),(-.06,0,-.15)],.018,8,.05,4);P.une(Q,T(x,y,1.75 if x>CX else 2.15))
    for x,y,z in ((101.9,32.9,4.3),(110.6,33.2,4.3),(104.2,25.0,4.3),(109.9,38.6,4.3)): cone_ind(P,P,x,y,z,H3,1.1);L['G'].append(((x,y,z-.13),22,.09,AMB))
    L['Gr']+=[((CX+a,y,-.75),13,.5,MEL) for a,y in ((-1.4,26.8),(1.3,29.4),(-1.2,32.),(1.3,34.6),(-1.4,37.2))];luminaria(P,P,100.53,33.95,2.95,(1,0),1.);luminaria(P,P,111.97,28.2,2.98,(-1,0),1.);L['Gr']+=[((100.8,33.95,2.9),9,.07,MEL),((111.7,28.2,2.9),9,.07,MEL)]
    # ---------- o que barra o jogador (o resto das paredes esta no cap4.js)
    COL[:]=[[kx,ky,1.66],[86.6,33.5,.20],[86.58,37.3,.27],[90.65,33.45,.26],[90.8,37.3,.30],[87.45,33.2,89.95,33.95],[85.8,38.95,88.2,39.5],[90.3,35.1,90.85,35.7],[82.4,36.6,83.5,38.0],[90.8,28.6,91.7,30.4],[85.3,30.05,85.95,30.65],[90.75,38.2,.42],[83.05,28.95,.35],[82.72,30.7,.27],[85.5,29.35,.18],[90.6,27.2,.45],[88.1,28.5,89.0,29.5],[91.42,34.8,.36],[82.3,34.85,82.85,35.85],[88.2,38.5,89.8,39.5],
     [tx_,ty,.80],[92.55,37.45,93.75,37.9],[92.1,35.9,92.5,37.2],[92.1,27.7,92.42,31.45],[93.2,26.5,94.6,27.6],[99.45,27.35,.34],[98.75,26.85,.22],[94.25,38.95,.18],[98.9,38.75,.38]]+[[x+nx*.16,y+ny*.16,.30] for x,y,nx,ny in QUENTE]+[[x+nx*.16-ny*s*.34,y+ny*.16+nx*s*.34,.22] for x,y,nx,ny in QUENTE for s in (-1,1)]+[[CX+RE*math.cos(math.radians(66))*.935,CYN+RE*math.sin(math.radians(66))*.935,.34],[100.86,35.9,.27],[111.6,31.75,.25],[100.92,27.0,.40],[111.62,35.3,.18],[109.3,40.55,.28]]+[[*pol(RE-.02,246),.50],[*pol(RE-.02,262),.50],[*pol(4.9,291),.28],[*pol(5.15,228),.42]]
    json.dump(dict(col=COL,ralos=RALOS,passa=[[round(c,3) for c in p] for p in S_],quente=QUENTE,pesos=PESOS,frio=FR),open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../jogo/assets/modelos/G_col.json'),'w'));O['G']=(P,(0,0,0));return O,L
