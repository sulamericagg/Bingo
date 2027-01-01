"""Setor 4, wafer (sala F). R1 fornos x64..73 y17..24; R2 deposito x74..81 y17..24 (piso -.6); R3 sala da prensa x58..82 y25..41 com poco redondo em (66,34) e cabine elevada."""
import math,random
from geo import *
from vapor import volante,PL
import kit as K,json,os
COL=[]   # o que barra o jogador e a cobra: [x,y,raio] ou [x0,y0,x1,y1]
ESC.update(wafer=1.0,camadas=.5,ladrilho=1.6)
AMB=(1,.72,.42);VER=(1,.07,.03);FOGO=(1,.33,.07)
C=(66,34)                                   # centro da prensa
FARELO=[(69.6,28.6,1.0),(62.2,29.6,1.1),(60.2,34.6,1.0),(64.2,39.4,1.0),(70.8,38.6,1.05),(73.6,33.6,1.2),(78.2,28.0,1.1),(79.8,36.2,1.0),(74.4,27.2,.9)]
MOLDES=[(59.3,31.2,.86),(61.4,40.2,.86),(79.2,30.3,.98),(81.2,26.6,.86),(77.3,40.3,2.06)]   # mesas onde um molde pode estar
PILHAS=[(61.3,27.2,4,.0),(59.4,38.6,5,.3),(71.9,36.6,4,-.2),(72.6,26.2,5,.15),(78.9,33.2,3,.4),(66.0,40.3,3,.1),(70.3,31.0,3,-.35),(59.0,26.2,3,.2)]
def arco(cx,cy,r,a0,a1,n=7): return [(cx+r*math.cos(math.radians(a0+(a1-a0)*k/n)),cy+r*math.sin(math.radians(a0+(a1-a0)*k/n))) for k in range(n+1)]
def vira(Q,M): N=Peca();N.une(Q,M);return N
def caixote(P,x,y,z,w,d,h,rz,rg,frente=True,so=None):
    m=so or rg.choice(['p','m','p']);M=T(x,y,z)@R('Z',rz);k=rg.randrange(9999)
    P.une(K.papelao(w,d,h,k,rotulo='art_caixa_wafer' if frente else None) if m=='p' else K.engradado(w,d,h,k),M)
def pilha(P,x,y,n,rz,rg,z=0):
    """pilha torta de caixas, igual a que o bicho imita"""
    for k in range(n): h=.44;caixote(P,x+rg.uniform(-.05,.05),y+rg.uniform(-.05,.05),z+k*h,.86-rg.random()*.1,.66-rg.random()*.08,h-.006,math.degrees(rz)+rg.uniform(-7,7),rg,k%2==0)
def relevow(P,l,z,M,cima=True,pa=.0625,fundo=.011):
    """face de wafer com relevo de verdade: nervura alta, parede inclinada e fundo do quadradinho, no mesmo passo da textura"""
    n=max(2,round(l/pa));p=l/n;s=1 if cima else -1;q=.13*p;w=.24*p;v=[];f=[];u=[]
    for i in range(n):
        for j in range(n):
            x0,y0=-l/2+i*p,-l/2+j*p;b=len(v)
            for d,h in ((0,0),(q,0),(w,-fundo)):
                for c,e in ((d,d),(p-d,d),(p-d,p-d),(d,p-d)): v.append((x0+c,y0+e,z+s*h))
            g=lambda a_:((v[a_][0]+l/2)/p*.125,(v[a_][1]+l/2)/p*.125)
            for o in (0,4):
                for e in range(4): r=(b+o+e,b+o+(e+1)%4,b+o+4+(e+1)%4,b+o+4+e);r=r if cima else r[::-1];f.append(r);u.append([g(a_) for a_ in r])
            r=(b+8,b+9,b+10,b+11);r=r if cima else r[::-1];f.append(r);u.append([g(a_) for a_ in r])
    P.add(v,f,u,'wafer',M)
def placaw(P,x,y,z,l,rz,rg,cam=2,rx=0):
    """placa de wafer: camadas com creme, quadradinhos fundos em cima e borda em degrau (folha, creme, folha)"""
    M=T(x,y,z)@R('Z',rz)@R('X',rx);e=.022;h=(cam-1)*e*1.7+e
    for k in range(cam):
        z0=k*e*1.7;u=k==cam-1;caixa(P,'wafer',-l/2,-l/2,z0,l/2,l/2,z0+e,0,1,M,sem=('z+',) if u else ())
    relevow(P,l,h,M)
    caixa(P,'camadas',-l/2+.012,-l/2+.012,.004,l/2-.012,l/2-.012,h-.016,0,1,M)
def farelo(P,x,y,r,z,seed):
    rg=random.Random(seed);monte(P,'wafer',x,y,r,.022,seed,26,5,z)
    for k in range(int(26*r)):
        a,d=rg.uniform(0,6.28),r*1.1*rg.random()**.6;pedra(P,'wafer' if k%3 else 'camadas',x+d*math.cos(a),y+d*math.sin(a),z+.022,rg.uniform(.06,.17),rg.uniform(.05,.14),.028,seed*50+k,8)
def mesa(P,x,y,w,d,h,z=0):
    caixa(P,'madeira',x-w/2,y-d/2,z+h-.05,x+w/2,y+d/2,z+h,.01)
    for sx in (-1,1):
        for sy in (-1,1): caixa(P,'madeira',x+sx*(w/2-.07)-.035,y+sy*(d/2-.07)-.035,z,x+sx*(w/2-.07)+.035,y+sy*(d/2-.07)+.035,z+h-.05,.006)
    caixa(P,'madeira',x-w/2+.06,y-d/2+.06,z+.22,x+w/2-.06,y+d/2-.06,z+.25,.004)
def engrenagem(r,n,esp=.12):
    """roda dentada fundida: dente em trapezio com chanfro, aro alto, alma rebaixada com cinco janelas, cubo com chaveta e parafusos. Passa em Y"""
    Q=Peca();M=R('X',90);e=esp/2;ps=[]
    pf=((-.50,.90),(-.27,.90),(-.13,1.095),(.13,1.095),(.27,.90))           # um dente: (fracao do passo, raio)
    for k in range(n):
        for a,q in pf[:-1]+((.27,.90),): ps.append((2*math.pi*(k+a)/n,q*r))
    N=len(ps);V=[];F=[];pa=lambda a,q,z:(q*math.cos(a),q*math.sin(a),z)
    def casca(L,mat='ferro',inv=False):                                     # L: [(funcao raio(i), z)] aneis ligados, de baixo para cima por fora
        v=[pa(ps[i%N][0],f(i%N),z) for f,z in L for i in range(N)];fs=[];us=[]
        for l in range(len(L)-1):
            for i in range(N):
                j=(i+1)%N;f=(l*N+i,l*N+j,(l+1)*N+j,(l+1)*N+i);f=f[::-1] if inv else f;fs.append(f);us.append([((v[c][0]+v[c][2]*.7)/.5,(v[c][1]+v[c][2]*.7)/.5) for c in f])
        Q.add(v,fs,us,mat,M)
    de=lambda s:(lambda i:ps[i][1]*s);ci=lambda q:(lambda i:q*r);c=.008
    casca([(ci(.80),-e*.45),(ci(.82),-e+c),(ci(.845),-e),(lambda i:ps[i][1]-c,-e),(lambda i:ps[i][1],-e+c),(lambda i:ps[i][1],e-c),(lambda i:ps[i][1]-c,e),(ci(.845),e),(ci(.82),e-c),(ci(.80),e*.45)])
    nj,a0,a1,q0,q1=5,15,57,.40,.72;K=60;qs=[.24,.32,q0,.56,q1,.80]          # alma com janelas
    den=lambda k:a0<=((k+.5)*360/K)%(360/nj)<a1
    for s in (-1,1):
        v=[];fs=[];us=[];z=s*e*.45
        for l in range(len(qs)):
            for k in range(K): v.append(pa(2*math.pi*k/K,qs[l]*r,z))
        for l in range(len(qs)-1):
            for k in range(K):
                if l in (2,3) and den(k): continue
                h=(k+1)%K;f=(l*K+k,(l+1)*K+k,(l+1)*K+h,l*K+h);f=f if s>0 else f[::-1];fs.append(f);us.append([(v[c_][0]/.5,v[c_][1]/.5) for c_ in f])
        Q.add(v,fs,us,'ferro',M)
    def mur(P0,P1,dentro):                                                  # parede da janela entre as duas almas
        v=[(*P0,-e*.45),(*P1,-e*.45),(*P1,e*.45),(*P0,e*.45)];n_=(Vector(v[1])-Vector(v[0])).cross(Vector(v[3])-Vector(v[0]));f=(0,1,2,3) if n_.dot(Vector((*dentro,0))-Vector(v[0]))>0 else (3,2,1,0);Q.add(v,[f],[[(.1*(x in(1,2)),.1*(x>1)) for x in f]],'ferro',M)
    for k in range(K):
        if not den(k): continue
        A,B=2*math.pi*k/K,2*math.pi*(k+1)/K;mid=pa((A+B)/2,.56*r,0)[:2];pt=lambda a,q:pa(a,q*r,0)[:2]
        mur(pt(A,q0),pt(B,q0),mid);mur(pt(A,q1),pt(B,q1),mid)
        if not den(k-1): mur(pt(A,q0),pt(A,q1),mid)
        if not den(k+1): mur(pt(B,q0),pt(B,q1),mid)
    for s in (-1,1):                                                        # nervura no meio de cada raio, cubo, parafusos e graxeira
        H=M if s>0 else M@R('X',180)
        for k in range(nj): caixa(Q,'ferro',.30*r,-.018*r,e*.40,.81*r,.018*r,e*.72,.004,1,H@R('Z',k*72))
        torno(Q,'ferro',[(.33*r,e*.44),(.31*r,e*.7),(.27*r,e*1.15),(.26*r,e*1.25),(.20*r,e*1.25)],28,H);torno(Q,'latao',[(.205*r,e*1.2),(.20*r,e*1.42),(.13*r,e*1.45),(.13*r,e*1.3),(0,e*1.3)],24,H)
        for k in range(6): cil(Q,'aco',.022*r+.004,e*1.24,e*1.36,6,H@T(.232*r*math.cos(k*math.pi/3),.232*r*math.sin(k*math.pi/3),0),b=.0015)
        caixa(Q,'aco',-.022*r,.10*r,e*1.3,.022*r,.16*r,e*1.47,.002,1,H)
    return Q
def door(l,mat='petroleo',n=10,M=None,leq=True):
    Q=Peca()
    for k in range(n): caixa(Q,mat,-l/2,-.04,k*.3,l/2,.04,k*.3+.29,.02,2)
    if leq:
        for s in (-1,1): leque(Q,'latao',1.3,(R('Z',0) if s<0 else R('Z',180))@T(0,-.045,1.25)@R('X',90),esp=.025)
    return vira(Q,M) if M else Q
def monta():
    random.seed(44);rg=random.Random(44);COL.clear();O={};L={'F':[],'Fr':[]};P=Peca();movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos));poe=lambda Q,x,y,rz=0,z=0:P.une(Q,T(x,y,z)@R('Z',rz))
    chao=lambda m,x0,y0,x1,y1,z,nx,ny,inv=False:[quad(P,m,*(lambda a,b,c,d:((a,b,z),(c,b,z),(c,d,z),(a,d,z)) if not inv else ((a,d,z),(c,d,z),(c,b,z),(a,b,z)))(x0+(x1-x0)*i/nx,y0+(y1-y0)*k/ny,x0+(x1-x0)*(i+1)/nx,y0+(y1-y0)*(k+1)/ny)) for i in range(nx) for k in range(ny)]
    # ================= R1: fornos
    fx=[(0,.35,'vinho'),(.35,1.75,'azulcreme'),(1.75,1.95,'vinho'),(1.95,3.6,'tijolo')]
    parede(P,[(65.4,17),(73,17)],fx,[(1.1,4.1,0,3.0)]);parede(P,[(73,17),(73,24)],fx,[(2.6,4.0,0,2.3)]);parede(P,[(73,24),(65.4,24)],fx,[(3.6,6.4,0,2.9)])
    parede(P,arco(65.4,22.6,1.4,90,180)+[(64,18.4)]+arco(65.4,18.4,1.4,180,270)[1:],fx,passo=99)
    chao('ladrilho',64,17,73,24,0,4,3);chao('concreto',64,17,73,24,3.6,4,3,True)
    for y in (18.7,20.5,22.3): caixa(P,'madeira',64,y-.11,3.34,73,y+.11,3.6,.02,1,None,('z+',))
    for x in (66.5,69.5):
        caixa(P,'azulvinho',x-.14,16.8,0,x+.14,17.16,3.1,.04,2);caixa(P,'azulvinho',x-.12 if x<68 else x-.02,23.84,0,x+.02 if x<68 else x+.12,25.16,3.04,.04,2)
    caixa(P,'azulvinho',66.361,16.801,2.98,69.639,17.159,3.24,.04,2);caixa(P,'azulvinho',66.381,23.841,2.88,69.619,25.159,3.14,.04,2)
    P.une(door(2.96,leq=False),T(68,16.9,0));leque(P,'latao',1.4,T(68,16.945,1.25)@R('Z',180)@R('X',90),esp=.025);quad(P,'terrazzo',(66.5,23.9,.002),(69.5,23.9,.002),(69.5,25.1,.002),(66.5,25.1,.002))
    PL(P,'art_placa_prensa',(67.1,23.975,3.06),(68.9,23.975,3.06),(68.9,23.975,3.52),(67.1,23.975,3.52)) if 0 else None
    movel('portaF',(68,24.5,0),door(2.74))
    PL(P,'art_cartaz_wafer',(65.45,23.992,1.0),(66.33,23.992,1.0),(66.33,23.992,2.25),(65.45,23.992,2.25))
    # forno: corpo redondo que sai da parede oeste
    fy,fz=20.5,1.35;M=T(0,fy,fz)@R('Y',90)
    torno(P,'petroleo',[(1.2,63.9),(1.2,65.35),(1.14,65.46),(.98,65.52)],44,M)
    torno(P,'ferro',[(.50,65.50),(1.0,65.50),(1.03,65.53),(1.03,65.57),(.98,65.60),(.56,65.60),(.50,65.56),(.50,65.50)],44,M);torno(P,'ferro',[(.50,64.3),(.52,64.3),(.52,65.58),(.50,65.58),(.50,64.3)],32,M)
    quad(P,'cacau',(64.35,fy-.5,fz-.5),(64.35,fy+.5,fz-.5),(64.35,fy+.5,fz+.5),(64.35,fy-.5,fz+.5))
    for x in (64.15,64.75,65.32): torno(P,'latao',[(1.2,x-.03),(1.235,x-.03),(1.235,x+.03),(1.2,x+.03),(1.2,x-.03)],44,M)
    for k in range(16): cil(P,'latao',.022,65.59,65.63,6,M@T(.78*math.cos(k*math.pi/8),.78*math.sin(k*math.pi/8),0))
    for y in (-.26,.26): caixa(P,'ferro',64.3,fy+y-.02,fz-.24,66.02,fy+y+.02,fz-.20,.004)
    caixa(P,'ferro',65.98,fy-.3,fz-.25,66.03,fy+.3,fz-.19,.006)
    for x in (64.5,65.3): caixa(P,'tijolo',x-.25,fy-.95,0,x+.25,fy+.95,.34,.02)
    tubo(P,'ferro',[(64.7,fy,2.5),(64.7,fy,3.62)],.2,18);flange(P,'ferro',(64.7,fy,3.5),(0,0,1),.3)
    # relogio do forno
    tubo(P,'latao',[(65.3,fy,2.5),(65.3,fy,2.72),(65.62,fy,2.72)],.03,8)
    Mg=T(65.62,fy,2.72)@R('Y',90);torno(P,'latao',[(0,0),(.27,0),(.29,.025),(.29,.09),(.27,.11),(.25,.10),(.25,.06),(0,.06)],36,Mg)
    d=.247;g=lambda k:(math.cos(2*math.pi*k/28),math.sin(2*math.pi*k/28));P.add([(65.685,fy+d*g(k)[0],2.72+d*g(k)[1]) for k in range(28)],[tuple(range(28))],[[(.5+.5*g(k)[0],.5+.5*g(k)[1]) for k in range(28)]],'art_relogio')
    Q=Peca();caixa(Q,'ferro',-.006,-.005,-.045,.006,.005,.16,.002);cil(Q,'latao',.02,-.01,.01,12,R('X',90));movel('aguF',(65.70,fy,2.72),vira(Q,R('Z',90)))
    # gas (esquerda) e acendedor (direita)
    for y in (18.95,22.05): caixa(P,'vinho',64.0,y-.36,0,65.5,y+.36,1.72,.05,3);caixa(P,'latao',65.49,y-.27,1.34,65.51,y+.27,1.60,.006)
    Q=Peca();volante(Q,.2,.026);movel('vgas',(65.66,18.95,1.02),vira(Q,R('Z',90)));cil(P,'latao',.03,65.45,65.66,12,T(0,18.95,1.02)@R('Y',90))
    tubo(P,'amarelo',[(64.6,18.95,1.7),(64.6,18.95,2.5),(64.05,18.95,2.5)],.05,10);tubo(P,'amarelo',[(65.1,19.2,.5),(65.1,19.5,.5)],.05,10)
    cil(P,'latao',.085,65.49,65.53,20,T(0,22.05,1.06)@R('Y',90),b=.01);Q=Peca();cil(Q,'vermelho',.062,0,.055,20,R('Y',90),b=.015);movel('acend',(65.52,22.05,1.06),Q)
    tubo(P,'ferro',[(65.0,21.7,.9),(65.0,21.4,.9)],.03,8)
    # painel dos tres discos
    caixa(P,'vinho',70.15,23.72,.92,71.65,24.02,1.86,.04,3);caixa(P,'latao',70.24,23.705,1.0,71.56,23.725,1.78,.008)
    for x in (70.5,70.9,71.3): caixa(P,'ferro',x-.155,23.698,1.16,x+.155,23.71,1.62,.004)
    for i,x in enumerate((70.5,70.9,71.3)):
        Q=Peca();n=30;r=.185;q=lambda g:(r*math.cos(math.radians(g)),r*math.sin(math.radians(g)))   # tambor liso com os cinco desenhos: o da frente fica em 180 graus
        for k in range(n):
            a,b=180-360*k/n,180-360*(k+1)/n;v0,v1=k/n+.1,(k+1)/n+.1;Q.add([(-.13,*q(a)),(.13,*q(a)),(.13,*q(b)),(-.13,*q(b))],[(0,1,2,3)],[[(0,v0),(1,v0),(1,v1),(0,v1)]],'art_rolo')
        for s in (-1,1): torno(Q,'latao',[(0,.130),(.178,.130),(.196,.134),(.196,.146),(.186,.150),(.05,.150),(.05,.156),(0,.156)],30,R('Y',90*s))
        for s in (-1,1):   # setas de latao que marcam a linha do meio
            X=x+s*.172;caixa(P,'latao',X-.010,23.50,1.384,X+.010,23.70,1.396,.002);v=[(X-s*.010,23.498,1.372),(X-s*.010,23.498,1.408),(X-s*.046,23.498,1.390)];v+=[(a,b+.010,c) for a,b,c in v];P.add(v,[(0,1,2)[::s],(3,5,4)[::s],(0,3,4,1)[::s],(1,4,5,2)[::s],(2,5,3,0)[::s]],[uvcaixa(v,g,'latao') for g in ((0,1,2),(3,5,4),(0,3,4,1),(1,4,5,2),(2,5,3,0))],'latao')
        movel(f'disco{i+1}',(x,23.70,1.39),Q)
    poe(K.placaesm('ordem',.9),70.9,24.0,0,2.16)
    # carrinho de bandejas, bancada, sacos
    for x in (70.6,72.2):
        for y in (17.3,17.95): caixa(P,'ferro',x-.02,y-.02,.1,x+.02,y+.02,1.7,.004)
    for x in (70.6,72.2):
        for y in (17.3,17.95): cil(P,'borracha',.055,-.018,.018,16,T(x,y,.055)@R('X',90),b=.008);caixa(P,'ferro',x-.03,y-.028,.05,x+.03,y+.028,.12,.004)
    for z in (.3,.62,.94,1.26,1.58):
        caixa(P,'ferro',70.58,17.28,z,72.22,17.97,z+.02,.004)
        if z<1.5:
            for k in range(3):
                if rg.random()<.8: placaw(P,70.9+k*.5,17.62,z+.02,.42,rg.uniform(-8,8),rg,rg.choice([1,2,3]))
    poe(K.sacos('pilha1',1),72.42,22.9,90);poe(K.sacos('meio',4,derrama=True),71.55,23.4,200);poe(K.sacos('vazio',5),71.5,22.1,40)
    poe(K.bancada(1.3,.66),72.62,18.72,-90);poe(K.jarra(),72.72,19.05,40,.86);poe(K.funil(),72.45,19.2,0,.86);poe(K.bandeja(),72.6,18.55,95,.86);poe(K.escova(),72.5,18.2,20,.86)
    poe(K.balde(),70.05,17.5,30);P.une(K.vassoura(3),T(69.98,17.30,0)@R('X',8));poe(K.lixeira(),66.35,23.5,10);poe(K.pano(.45,.35,.07,4),69.6,21.9,20);poe(K.placaesm('perigo',.6),65.95,17.0,180,1.85);poe(K.placaesm('fechado',.5),73.0,21.6,-90,1.75);poe(K.entulho(.34,5,2),72.5,21.3,0)
    for k in range(3): placaw(P,67.0+k*.06,23.0,0.002,.4,20*k,rg,1) if 0 else None
    farelo(P,67.3,19.4,.55,0,7)
    corneta(P,72.8,23.75,3.0,(-.7,-.6,-.35),.8)
    for x,y in ((68.3,19.6),(70.6,22.4)): cone_ind(P,P,x,y,2.62,3.6,1.);L['F'].append(((x,y,2.5),24,.08,AMB))
    L['F'].append(((66.0,fy,1.4),5,.12,FOGO));luminaria(P,P,68,23.98,3.3,(0,-1),.9);L['Fr'].append(((68,23.7,3.25),9,.06,VER))
    # ================= R2: deposito rebaixado
    z0=-.6;f2=[(z0,0,'concreto'),(0,1.1,'vinho'),(1.1,2.8,'tijolo')]
    parede(P,[(74,17),(81,17)],f2);parede(P,[(81,17),(81,24)],f2);parede(P,[(81,24),(74,24)],f2);parede(P,[(74,24),(74,17)],f2,[(3.0,4.4,0,2.3)])
    chao('concreto',74,17,81,24,z0,3,3);chao('madeira',74,17,81,24,2.8,3,3,True)
    for x in (75.4,77.4,79.4): caixa(P,'madeira',x-.1,17,2.55,x+.1,24,2.8,.02,1,None,('z+',))
    quad(P,'terrazzo',(72.9,19.6,.002),(74.02,19.6,.002),(74.02,21,.002),(72.9,21,.002));
    for y in (19.6,21.0): caixa(P,'azulvinho',72.88,y-.10,0,74.12,y+.02 if y<20 else y+.10,2.4,.03,2)
    caixa(P,'azulvinho',72.881,19.501,2.28,74.119,21.099,2.5,.03,2);caixa(P,'madeira',72.872,19.6,2.5,73.02,21.0,2.99,.01);PL(P,'art_placa_deposito',(72.865,20.95,2.52),(72.865,19.65,2.52),(72.865,19.65,2.97),(72.865,20.95,2.97))
    for k in range(2): caixa(P,'granito',73.98,19.55,z0,74.0+.32*(k+1),21.05,-.2*(k+1),.012,2)
    # estantes encostadas
    def estante(x0,x1,y0,y1,z,h=2.1):
        for x in (x0,x1):
            for y in (y0,y1): caixa(P,'ferro',x-.025,y-.025,z,x+.025,y+.025,z+h,.005)
        for k in range(4):
            zz=z+.14+k*.55;caixa(P,'madeira',x0-.03,y0-.03,zz,x1+.03,y1+.03,zz+.03,.005);lx,ly=x1-x0,y1-y0;a=.24
            while a<max(lx,ly)-.15:
                w=rg.uniform(.28,.46);h_=rg.uniform(.2,.4)
                if rg.random()<.75:
                    if lx>ly: caixote(P,x0+a,(y0+y1)/2,zz+.03,w,min(.44,ly*.9),h_,rg.uniform(-6,6),rg,rg.random()<.6,'p')
                    else: caixote(P,(x0+x1)/2,y0+a,zz+.03,w,min(.44,lx*.9),h_,90+rg.uniform(-6,6),rg,rg.random()<.6,'p')
                a+=w+rg.uniform(.04,.12)
    estante(75.0,78.6,23.35,23.88,z0);estante(80.35,80.88,19.6,22.9,z0);estante(75.2,78.4,17.12,17.6,z0)
    mesa(P,80.1,17.75,1.3,.8,.85,z0);pilha(P,79.0,23.45,4,.1,rg,z0);pilha(P,74.55,22.6,3,-.2,rg,z0);pilha(P,74.6,17.7,4,.2,rg,z0)
    Q=Peca();caixa(Q,'ferro',-.2,-.2,-.03,.2,.2,.0,.006)
    for k in range(5): caixa(Q,'ferro',-.17,-.17+k*.085-.009,0,.17,-.17+k*.085+.009,.014,.003);caixa(Q,'ferro',-.17+k*.085-.009,-.17,0,-.17+k*.085+.009,.17,.0135,.003)
    tubo(Q,'ferro',[(.19,-.05,-.014),(.40,-.05,-.014),(.40,.05,-.014),(.19,.05,-.014)],.013,8);movel('formaF',(80.05,17.75,.285),Q)
    poe(K.pallet(1.2,.9,3),78.6,21.7,12,z0);poe(K.sacos('pilha2',2),78.6,21.7,12,z0+.138);poe(K.sacos('cheio',6,derrama=True),77.35,22.15,65,z0);poe(K.sacoempe(.58,.8,1),76.75,22.95,12,z0);poe(K.sacoempe(.5,.55,4),77.35,23.0,-20,z0);poe(K.barril(),80.45,23.5,0,z0);poe(K.papelao(.5,.4,.3,5,aberta=True),76.1,22.5,25,z0);poe(K.fios_(.26,2),75.6,21.6,0,z0);poe(K.latatampa('zinco',.16,.3),79.2,18.1,0,z0)
    farelo(P,77.3,20.6,.8,z0,8);farelo(P,79.3,19.0,.5,z0,9)
    cone_ind(P,P,77.5,20.4,2.05,2.8,.85);L['F'].append(((77.5,20.4,1.94),8,.08,AMB));luminaria(P,P,77.5,23.98,2.3,(0,-1));L['Fr'].append(((77.5,23.7,2.3),7,.06,VER))
    # ================= R3: sala da prensa
    H=6.5;f3=[(0,.4,'vinho'),(.4,2.1,'azulcreme'),(2.1,2.4,'vinho'),(2.4,H,'reboco')]
    parede(P,[(60.5,25),(82,25)],f3,[(6.1,8.9,0,2.9)]);parede(P,[(82,25),(82,38.5)],f3,[(6.5,9.5,0,3.0)]);parede(P,arco(79.5,38.5,2.5,0,90)+[(60.5,41)]+arco(60.5,38.5,2.5,90,180)[1:]+[(58,27.5)]+arco(60.5,27.5,2.5,180,270)[1:],f3,passo=99)
    chao('concreto',58,25,82,41,H,6,4,True)
    for x in (61.5,70.5,74.5,78.5): caixa(P,'ferro',x-.12,25,6.0,x+.12,41,H,.02,1,None,('z+',))
    for y in (29,39): caixa(P,'ferro',58,y-.1,5.8,82,y+.1,6.1,.02)
    X=[58,61,71,73.75,76.5,79.25,82];Y=[25,27,29,31.5,34,36.5,39,41]
    for i in range(len(X)-1):
        for k in range(len(Y)-1):
            if X[i]==61 and 29<=Y[k]<39: continue
            n=5 if X[i]==61 else 1
            for q in range(n): a=X[i]+(X[i+1]-X[i])*q/n;b=X[i]+(X[i+1]-X[i])*(q+1)/n;quad(P,'terrazzo',(a,Y[k],0),(b,Y[k],0),(b,Y[k+1],0),(a,Y[k+1],0))
    n=56;r0=4.4;sq=lambda a:(lambda c,s:(C[0]+5*c/max(abs(c),abs(s)),C[1]+5*s/max(abs(c),abs(s)),0))(math.cos(a),math.sin(a));ci=lambda a:(C[0]+r0*math.cos(a),C[1]+r0*math.sin(a),0)
    for k in range(n): a,b=2*math.pi*k/n,2*math.pi*(k+1)/n;quad(P,'terrazzo',ci(a),sq(a),sq(b),ci(b))
    Mc=T(C[0],C[1],0);anel=lambda m,a,b,z,w:torno(P,m,[(a,z),(b,z),(b,w),(a,w),(a,z)],n,Mc);anel('latao',4.38,4.5,-.5,.008);anel('granito',3.98,4.42,-.6,-.225)
    e=ESC['concreto'];V=[(C[0]+4*math.cos(2*math.pi*k/n),C[1]+4*math.sin(2*math.pi*k/n),-.45) for k in range(n)]
    for k in range(n): f=[(C[0],C[1],-.45),V[k],V[(k+1)%n]];P.add(f,[(0,1,2)],[[(p[0]/e,p[1]/e) for p in f]],'concreto')
    # faixa creme do passeio
    for a,b,c,d in ((67.6,25.1,68.4,27.0),(68.4,27.0,80.6,27.0)): pass
    # prensa
    anel('ferro',0.001,1.95,-.45,-.30);
    for k in range(9): caixa(P,'ferro',C[0]-1.55,C[1]-1.52+k*.38-.03,-.30,C[0]+1.55,C[1]-1.52+k*.38+.03,-.262,.006);caixa(P,'ferro',C[0]-1.52+k*.38-.03,C[1]-1.55,-.30,C[0]-1.52+k*.38+.03,C[1]+1.55,-.264,.006)
    for sx in (-1,1):
        for sy in (-1,1):
            x,y=C[0]+sx*2.35,C[1]+sy*2.35;cil(P,'latao',.15,-.45,4.6,20,T(x,y,0))
            for z in (-.45,4.3): cil(P,'ferro',.3,z,z+.3,20,T(x,y,0),b=.04)
            for z in (1.0,2.4): cil(P,'ferro',.19,z,z+.12,18,T(x,y,0),b=.02)
    caixa(P,'vinho',C[0]-2.75,C[1]-2.75,4.6,C[0]+2.75,C[1]+2.75,5.5,.12,3);caixa(P,'vinho',C[0]-1.5,C[1]-1.5,5.5,C[0]+1.5,C[1]+1.5,6.1,.1,2);caixa(P,'ferro',C[0]-.55,C[1]-.55,4.35,C[0]+.55,C[1]+.55,4.62,.03)
    for s,rz in ((-1,0),(1,180)): leque(P,'latao',1.9,T(C[0],C[1]+s*2.76,4.72)@R('Z',rz)@R('X',90),esp=.03)
    leque(P,'latao',1.9,T(C[0]+2.76,C[1],4.72)@R('Z',90)@R('X',90),esp=.03)
    Q=Peca();caixa(Q,'ferro',-1.55,-1.55,0,1.55,1.55,.34,.05,2);caixa(Q,'amarelo',-1.57,-1.57,.1,1.57,1.57,.2,.004)
    for i in range(8):
        for k in range(8): caixa(Q,'ferro',-1.4+i*.4-.13,-1.4+k*.4-.13,-.07,-1.4+i*.4+.13,-1.4+k*.4+.13,.01,.03,1,None,('z+',))
    for sx in (-1,1):
        for sy in (-1,1): tubo(Q,'ferro',[(sx*1.4,sy*1.4,.2),(sx*2.1,sy*2.1,.2)],.1,10);torno(Q,'ferro',[(.16,.05),(.27,.05),(.27,.36),(.16,.36),(.16,.05)],20,T(sx*2.35,sy*2.35,0))
    movel('prato',(C[0],C[1],3.3),Q);Q=Peca();cil(Q,'latao',.3,-1,0,28);movel('haste',(C[0],C[1],4.5),Q)
    movel('engre1',(C[0]+3.0,C[1]-.6,5.0),vira(K.dentada(.74,32,.12)and vira(K.dentada(.74,32,.12),R('X',90)),R('Z',90)));movel('engre2',(C[0]+3.0,C[1]+.62,5.2),vira(vira(K.dentada(.575,25,.12),R('X',90)),R('Z',90)))
    for y,z in ((-.6,5.0),(.62,5.2)): cil(P,'ferro',.06,C[0]+2.7,C[0]+3.1,12,T(0,C[1]+y,z)@R('Y',90))
    # sineta pendurada na quina da prensa
    tubo(P,'latao',[(C[0]-2.6,C[1]-2.6,4.72),(C[0]-2.6,C[1]-3.1,4.72),(C[0]-2.6,C[1]-3.1,4.34)],.03,8);Q=Peca();torno(Q,'latao',[(0,0),(.06,0),(.12,-.06),(.15,-.2),(.22,-.3),(.235,-.34),(.21,-.34),(.13,-.2),(.10,-.07),(0,-.03)],26);cil(Q,'ferro',.03,-.36,-.05,10,b=.012);movel('sineta',(C[0]-2.6,C[1]-3.1,4.36),Q)
    # bancada dos moldes (sul do poco) com pedal
    caixa(P,'vinho',64.2,28.3,0,67.8,28.95,.82,.05,3);caixa(P,'latao',64.25,28.34,.82,67.75,28.91,.85,.01);caixa(P,'petroleo',64.2,28.9,.8,67.8,29.0,1.55,.03,2);leque(P,'latao',1.1,T(66,28.895,1.0)@R('X',90),esp=.02)
    for x in (65,66,67):
        caixa(P,'ferro',x-.24,28.39,.85,x+.24,28.87,.872,.006)
        for a,b in ((-.24,-.21),(.21,.24)): caixa(P,'latao',x+a,28.39,.87,x+b,28.87,.91,.004)
        caixa(P,'latao',x-.24,28.84,.87,x+.24,28.87,.91,.004)
        for z in (1.38,): torno(P,'latao',[(.045,0),(.065,0),(.065,.03),(.045,.03),(.045,0)],20,T(x,28.9,z)@R('X',90))
    caixa(P,'ferro',65.72,28.04,0,66.28,28.32,.05,.01);Q=Peca();caixa(Q,'vermelho',-.2,-.28,-.015,.2,0,.02,.01,2);[caixa(Q,'ferro',-.17,-.25+k*.05,.018,.17,-.235+k*.05,.027,.002) for k in range(5)];movel('pedal',(66,28.31,.17),Q)
    # esteira
    for y in (29.55,31.05): caixa(P,'vinho',73.0,y-.06,.62,80.2,y+.06,.98,.02)
    for x in (73.3,75.5,77.7,79.9):
        for y in (29.6,31.0): caixa(P,'vinho',x-.06,y-.06,0,x+.06,y+.06,.65,.012)
        caixa(P,'ferro',x-.03,29.6,.2,x+.03,31.0,.27,.008)
    for k in range(18): cil(P,'ferro',.045,29.6,31.0,8,T(73.2+k*.4,0,.85)@R('X',-90))
    for k in range(4): quad(P,'borracha',(73.0+k*1.8,29.62,.9),(74.8+k*1.8,29.62,.9),(74.8+k*1.8,30.98,.9),(73.0+k*1.8,30.98,.9))
    for k in range(7): placaw(P,73.6+k*.72,30.3+rg.uniform(-.25,.25),.905,rg.uniform(.38,.5),rg.uniform(0,90),rg,rg.choice([2,3,3]))
    torno(P,'vinho',[(.0,0),(.35,0),(.4,.05),(.4,.7),(.35,.76),(0,.76)],22,T(72.5,30.3,0));
    # cabine elevada
    cx0,cx1,cy0=73.5,78.0,37.5;caixa(P,'tijolo',cx0,cy0,0,cx1,41,1.12,.02,1,None,('y+','z-'));caixa(P,'xadrez',cx0-.06,cy0-.06,1.12,cx1+.04,41,1.2,.015)
    for a,b,c,d in ((cx0,cy0,cx0+.08,41),(cx0,cy0,cx1,cy0+.08)): caixa(P,'vinho',a,b,1.2,c,d,2.1,.02)
    for x,y in ((cx0+.04,cy0+.04),(cx1-.04,cy0+.04),(cx0+.04,39.3),(75.75,cy0+.04)): caixa(P,'vinho',x-.05,y-.05,1.2,x+.05,y+.05,3.7,.01)
    caixa(P,'vinho',cx0-.15,cy0-.15,3.7,cx1+.15,41,3.86,.04,2);PL(P,'art_placa_prensa',(73.67,cy0-.006,1.38),(75.63,cy0-.006,1.38),(75.63,cy0-.006,1.94),(73.67,cy0-.006,1.94))
    for k in range(6): caixa(P,'xadrez',78.0+k*.3,38.5,1.2-(k+1)*.2+.15,78.3+k*.3+.02,39.9,1.2-(k+1)*.2+.2,.006) if k<5 else None
    for y in (38.5,39.9):
        caixa(P,'ferro',0,-.02,-.12,2.16,.02,.04,.006,1,T(78.0,y,1.12)@R('Y',33.69));tubo(P,'latao',[(78.0,y,2.15),(79.75,y,.98),(79.75,y,0)],.022,8);[cil(P,'latao',.016,1.2-.667*q,2.15-.667*q,8,T(78.0+q,y,0)) for q in (0.02,.85)]
    for a,b in ((cy0+.05,38.5),(39.9,40.95)): grade(P,'latao',cx1-.03,a,cx1-.03,b,1.2,.95)
    caixa(P,'petroleo',73.6,37.85,1.2,74.02,40.3,2.12,.04,2);caixa(P,'latao',73.62,37.9,2.12,74.0,40.25,2.135,.004)
    Q=Peca();cil(Q,'latao',.06,0,.08,14,R('Y',90));caixa(Q,'latao',.045,-.026,-.02,.08,.026,.42,.008);cil(Q,'vermelho',.036,-.13,.13,14,T(.085,0,.42)@R('X',90),b=.018);movel('alavP',(74.02,39.3,1.86),Q)
    cil(P,'latao',.08,74.0,74.04,18,T(0,38.3,1.85)@R('Y',90),b=.01);Q=Peca();cil(Q,'turquesa',.058,0,.05,18,R('Y',90),b=.014);movel('botsin',(74.03,38.3,1.85),Q)
    CAB=len(P.tb);tubo(P,'ferro',[(73.625,39.265,2.1),(73.625,39.265,5.9),(63.65,39.265,5.9),(63.65,36.35,5.9),(63.65,36.35,4.58)],.022,8,curva=.15);tubo(P,'latao',[(73.655,39.355,2.1),(73.655,39.355,5.7),(68.35,39.355,5.7),(68.35,36.35,5.7),(68.35,36.35,4.58)],.05,10,curva=.2)
    for x,y,m,q in ((63.65,36.35,'ferro',.022),(68.35,36.35,'latao',.05)): torno(P,m,[(0,4.56),(.19,4.56),(.19,4.60),(q*2,4.66),(q*1.02,4.70)],20,T(x,y,0))
    for z in (2.5,3.3): caixa(P,'ferro',73.58,39.232,z-.018,73.715,39.415,z+.018,.005)
    mesa(P,77.3,40.35,.9,.7,.82,1.2)
    # mesas dos moldes, pilhas, estantes, apito
    for x,y,z in MOLDES:
        if y in (30.3,40.3): continue
        mesa(P,x,y,.8 if x<80 else .7,1.0 if x<80 else 1.1,.82)
    for x,y,q,rz in PILHAS: pilha(P,x,y,q,rz,rg)
    estante(62.4,64.9,40.35,40.85,0,2.2);estante(81.45,81.88,27.9,30.9,0,2.2);estante(74.4,78.2,25.12,25.6,0,2.2)
    caixa(P,'vinho',81.85,36.1,1.0,82.0,36.5,1.6,.02,2);cil(P,'latao',.08,-.02,.0,18,T(81.85,36.3,1.3)@R('Y',-90),b=.006);Q=Peca();cil(Q,'amarelo',.058,0,.05,18,R('Y',-90),b=.014);movel('apito',(81.85,36.3,1.3),Q)
    corneta(P,58.35,33.0,3.1,(1,0,-.25),1.25);tubo(P,'latao',[(58.05,33.0,3.1),(58.05,33,5.6)],.03,8)
    PL(P,'art_cartaz_wafer',(70.6,25.03,2.6),(72.2,25.03,2.6),(72.2,25.03,4.86),(70.6,25.03,4.86)) if 0 else PL(P,'art_cartaz_wafer',(72.2,25.01,2.6),(70.6,25.01,2.6),(70.6,25.01,4.86),(72.2,25.01,4.86))
    PL(P,'art_cartaz_wafer',(68.6,40.99,2.7),(70.3,40.99,2.7),(70.3,40.99,5.1),(68.6,40.99,5.1)) if 1 else None
    # saida
    for y in (31.5,34.5): caixa(P,'azulvinho',81.84,y-.14,0,82.3,y+.14,3.14,.04,2)
    caixa(P,'azulvinho',81.841,31.361,2.98,82.299,34.639,3.26,.04,2);PL(P,'art_placa_caramelo',(81.97,33.85,3.36),(81.97,32.15,3.36),(81.97,32.15,3.95),(81.97,33.85,3.95))
    movel('portaG',(82.08,33,0),door(2.96,'petroleo',10,R('Z',90)))
    for i,(x,y,r) in enumerate(FARELO): farelo(P,x,y,r,0,20+i)
    for k in range(16):
        x,y=rg.uniform(59,81),rg.uniform(26,40.5)
        if math.hypot(x-C[0],y-C[1])>4.8 and not(73<x<80.5 and 29<y<31.6) and not(x>73 and y>37): placaw(P,x,y,.002,rg.uniform(.2,.42),rg.uniform(0,90),rg,1)
    for x in (59.5,64,70,76,80.5): caixa(P,'ferro',x-.03,25.0,5.12,x+.03,26.3,5.18,.004);[caixa(P,'ferro',x-.03,y-.01,5.15,x+.03,y+.01,5.3,.003) for y in (25.36,25.66,26.22)]
    for k,(r,m) in enumerate(((.11,'turquesa'),(.07,'latao'),(.09,'vinho'))): tubo(P,m,[(60.5-math.sqrt(2.5**2-(27.5-25.5-k*.3)**2)-.02,25.5+k*.3,5.3),(81.9,25.5+k*.3,5.3)],r,12)
    tubo(P,'petroleo',[(81.78,25.02,5.0),(81.78,38.4,5.0),(82.05,38.4,5.0)],.1,12)
    for y in (26.5,29.7,32.9,36.1): caixa(P,'ferro',81.66,y-.03,4.86,82.0,y+.03,4.9,.004);caixa(P,'ferro',81.66,y-.03,5.1,82.0,y+.03,5.14,.004);caixa(P,'ferro',81.64,y-.03,4.86,81.68,y+.03,5.14,.004)
    for x,y in ((60.3,30.4),(70.0,27.6),(76.6,30.3),(77.0,35.4),(63.2,38.6)): cone_ind(P,P,x,y,4.0,6.5,1.15);L['F'].append(((x,y,3.88),24,.09,AMB))
    L['F'].append(((75.8,39.2,3.3),8,.06,AMB));cone_ind(P,P,75.8,39.2,3.38,3.7,.6)
    for x,y,nx,ny in ((68,25.03,0,1),(81.97,33,-1,0),(58.03,34.5,1,0),(71.5,40.97,0,-1)): z=3.2 if y<26 else 4.2 if x>80 else 2.8;luminaria(P,P,x,y,z,(nx,ny),1.1);L['Fr'].append(((x+nx*.25,y+ny*.25,z),22,.07,VER))
    # ---- objetos das pranchas, sempre encostados, fora do caminho
    for y in (36.15,37.15): poe(K.armario(),58.26,y,90)
    P.une(K.vassoura(8),T(58.25,35.35,0)@R('Z',90)@R('X',-7));poe(K.balde('zinco'),58.75,35.2,15);P.une(K.esfregao(2),T(58.3,34.75,0)@R('Z',90)@R('X',-7));poe(K.lixeira(),58.5,29.9,0);poe(K.lixeira(tampa=False),59.05,29.35,40);pass
    poe(K.bobina(),69.3,40.25,15);poe(K.bobina(.27,.36),70.35,40.45,70);poe(K.entulho(.85,1,1),71.9,40.0,0);poe(K.entulho(.7,0,4),58.9,28.5,0);poe(K.entulho(.6,2,5),81.25,38.3,0);poe(K.entulho(.5,4,7),65.0,25.6,0)
    poe(K.sacos('pilha3',8),69.6,25.45,2);poe(K.sacos('vazio',9),68.55,25.6,70);poe(K.carrinho(1),71.05,25.75,8);poe(K.ferragem(.36,1),61.0,37.3,0);poe(K.mangueira(),63.1,28.4,0);poe(K.banqueta(),68.5,28.45,0);poe(K.cadeira(2),76.4,39.75,205,1.2);poe(K.pano(.55,.42,.09,9),72.2,28.6,40)
    for x,y in ((73.72,25.42),(64.0,25.42),(63.32,25.5)): poe(K.barril(),x,y,x*40)
    poe(K.pallet(1.2,.9,5),79.9,35.4,80);poe(K.engradado(.7,.55,.5,3),79.95,35.15,84,.138);poe(K.papelao(.42,.36,.3,8,rotulo='art_caixa_wafer'),79.85,35.75,70,.138)
    P.une(K.corrente([(70.5,31.2,5.95),(70.5,31.2,2.7)],.016,.11));P.une(K.corrente([(74.5,33+.1*k,5.95-1.5*math.sin(math.pi*k/24)) for k in range(25)],.016,.11));poe(K.placaesm('producao',.95),65.55,25.0,180,2.15);poe(K.placaesm('saida',.62),82.0,35.2,-90,2.05)
    COL[:]=[[68.9,25,70.3,25.75]]+[[x,y,.58] for x,y,_,_ in PILHAS]+[[58,35.65,58.55,37.65],[58.25,34.7,.3],[58.75,35.2,.2],[58.5,29.9,.28],[59.05,29.35,.28],[69.3,40.25,.45],[70.35,40.45,.35],[71.9,40.0,.7],[58.9,28.5,.5],[81.25,38.3,.45],[65.0,25.6,.35],[70.55,25.4,71.55,26.1],[61,37.3,.3],[68.5,28.45,.22],[73.72,25.42,.33],[64,25.42,.33],[63.32,25.5,.33],[79.4,34.75,80.4,36.05],[62.3,40.3,65,41],[81.4,27.8,82,31],[74.3,25,78.3,25.7],[64.15,28,67.85,29.05],[72.9,29.4,80.3,31.2],[73.4,37.4,79.9,41],[72.5,30.3,.42]]+[[x-.45,y-.55,x+.45,y+.55] for x,y,_ in MOLDES if y not in(30.3,40.3)]+[[C[0]+a*2.35,C[1]+b*2.35,.32] for a in(-1,1) for b in(-1,1)]
    COL.extend([[76.45,22.7,77.7,23.25],[71.1,21.85,71.9,23.75],[76.9,21.7,77.8,22.6],[64,18.55,65.55,22.45],[70.55,17.2,72.25,18.05],[72.27,18,73,19.4],[72.1,22,73,23.8],[70.05,17.5,.18],[66.35,23.5,.27],[75,23.3,78.7,24],[80.3,19.5,81,23],[75.1,17,78.5,17.65],[79.4,17.3,80.8,18.2],[79,23.45,.55],[74.55,22.6,.55],[74.6,17.7,.55],[77.95,21.2,79.25,22.25],[80.45,23.5,.33]])
    json.dump(COL,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../jogo/assets/modelos/F_col.json'),'w'));O['F']=(P,(0,0,0));return O,L
