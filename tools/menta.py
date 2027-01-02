"""Setor 6, menta (sala M). Quatro ambientes, com curva e desnivel:
 A antecamara   x120.4..128.6  y29.4..38.6  z0      cantos redondos, cortina de tiras, mapa de ventilacao, vidro que da para a camara
 B camara fria  x121..130      y13.6..28.6  z-1.2   abobada, serpentinas cobertas de gelo, quatro ventiladores, trilho de ganchos
 V ventilacao   caminho em S de (130.6,18.6) ate a camara redonda, com parede de gelo, fosso alagado e escada ate z.6
 D isolamento   redonda em (141.6,31.2) raio 5.4, z.6, com tanque no meio, anel escuro e a cela ao norte. Saida para o cafe a leste"""
import math,random,json,os
from geo import *
from vapor import volante,PL
from wafer import arco,vira,mesa
from caramelo import rail,pilar,tunel,eletrocalha,catmull,duto,radiador
import kit as K
ESC.update(tijolomenta=1.2,gradegelo=.8,gelo=1.3,geada=.6,manta=1.1,cobrevivo=.9)
AMB=(1,.74,.46);FRIA=(.60,.86,1.);VERDE=(.25,1,.58);CAFE=(1,.56,.24);AZ=(.42,.74,.95);LUA=(.55,.78,1.)
ZB=-1.2;BX=125.5;BM=4.5;MOLA=1.;CR=2.9                       # camara fria: eixo, meia largura, mola e subida do arco
CDX,CDY,RD,ZD=141.6,31.2,5.4,.6                               # isolamento
ENT=235;_e=lambda r:(CDX+r*math.cos(math.radians(ENT)),CDY+r*math.sin(math.radians(ENT)))
CAM=[(130.6,18.6),(133.0,18.3),(135.4,18.1),(137.4,19.0),(138.0,21.0),(137.3,23.1),_e(7.3),_e(5.9)]
MV=1.6;MH=2.0;MC=3.0                                          # ventilacao: meia largura, parede reta, coroa
FOSSO=(5.6,9.2);ESCADA=(10.2,12.9);GELOS=4.3
VENTS=[(121.,23.2,90),(130.,24.6,-90),(121.,16.4,90),(130.,15.5,-90)]   # I II III IV
vz=lambda x:MOLA+CR*math.sqrt(max(0,1-((x-BX)/BM)**2))
pol=lambda r,g:(CDX+r*math.cos(math.radians(g)),CDY+r*math.sin(math.radians(g)))
# ---------- caminho da ventilacao
def caminho():
    P=[Vector((x,y,0)) for x,y in CAM];C=catmull([(x,y,0) for x,y in CAM],9);s=[0.]
    for a,b in zip(C,C[1:]): s.append(s[-1]+(b-a).length)
    R_=[]
    for i,p in enumerate(C): t=(C[min(i+1,len(C)-1)]-C[max(i-1,0)]).normalized();R_.append((p.x,p.y,s[i],-t.y,t.x))
    return R_
CV=caminho();LV=CV[-1][2]
def noS(s,off=0.):
    i=max(0,min(len(CV)-2,next((k for k in range(len(CV)-1) if CV[k+1][2]>=s),len(CV)-2)));a,b=CV[i],CV[i+1];t=(s-a[2])/(b[2]-a[2]);x,y,_,nx,ny=[u+(v-u)*t for u,v in zip(a,b)];l=math.hypot(nx,ny);return x+nx/l*off,y+ny/l*off,nx/l,ny/l
def rampa(s,a,b): t=max(0,min(1,(s-a)/(b-a)));return t*t*(3-2*t)
teto=lambda s:ZB+(ZD-ZB)*rampa(s,ESCADA[0]-1.3,ESCADA[1]-.2)
def piso(s): return ZB if s<ESCADA[0] else ZB+(ZD-ZB)*min(1,(s-ESCADA[0])/(ESCADA[1]-ESCADA[0]))
# ---------- gelo
def pingente(P,x,y,z,l,r,rg):
    a0=rg.uniform(0,6.28);dx,dy=rg.uniform(-.06,.06)*l,rg.uniform(-.06,.06)*l;v=[];n=6;N=[(0,1.25),(.10,.86),(.45,.55),(.78,.25)]
    for t,q in N:
        w=1+.18*math.sin(t*19+a0);v+=[(x+dx*t*t+r*q*w*math.cos(a0+2*math.pi*k/n),y+dy*t*t+r*q*w*math.sin(a0+2*math.pi*k/n),z-l*t) for k in range(n)]
    v.append((x+dx,y+dy,z-l));m=len(N);F=[((i+1)*n+k,(i+1)*n+(k+1)%n,i*n+(k+1)%n,i*n+k) for i in range(m-1) for k in range(n)]+[(m*n,(m-1)*n+(k+1)%n,(m-1)*n+k) for k in range(n)];P.add(v,F,[uvcaixa(v,f,'gelo') for f in F],'gelo')
def cristal(P,p,d,l,r,rg,mat='gelo'):
    M=T(*p)@Vector(d).normalized().to_track_quat('Z','Y').to_matrix().to_4x4()@R('Z',rg.uniform(0,60));n=5;e=rg.uniform(.55,.85);v=[(r*.72*math.cos(2*math.pi*k/n),r*.72*math.sin(2*math.pi*k/n),-.03) for k in range(n)]+[(r*rg.uniform(.85,1.1)*math.cos(2*math.pi*k/n),r*math.sin(2*math.pi*k/n),l*(e+rg.uniform(-.07,.07))) for k in range(n)]+[(r*rg.uniform(-.3,.3),r*rg.uniform(-.3,.3),l)]
    F=[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)]+[(n+k,n+(k+1)%n,2*n) for k in range(n)];w=[tuple(M@Vector(q)) for q in v];P.add(w,F,[uvcaixa(w,f,mat) for f in F],mat)
def tufo(P,x,y,z,nx,ny,nz,n,t,rg):
    """cristais que brotam de uma quina, abertos em leque"""
    N=Vector((nx,ny,nz)).normalized()
    for k in range(n):
        d=N+Vector((rg.uniform(-.8,.8),rg.uniform(-.8,.8),rg.uniform(-.25,.8)));q=rg.random()**1.6;cristal(P,(x+rg.uniform(-t,t)*.55*abs(1-abs(nx)*.7),y+rg.uniform(-t,t)*.55*abs(1-abs(ny)*.7),z+rg.uniform(0,.02)),d,t*(.28+.95*q),t*(.07+.09*rg.random()),rg)
def borda(P,pts,w,h,seed,mat='geada',passo=.17,corta=.34,z=None):
    """neve empurrada no pe da parede: some e volta, nunca uma faixa reta. pts: caminho com o interior a esquerda"""
    rg=random.Random(seed);f=[rg.uniform(0,6.28) for _ in range(4)];Q=[];V=[Vector((p[0],p[1],p[2] if len(p)>2 else 0)) for p in pts];s=0
    for a,b in zip(V,V[1:]):
        l=(b-a).length;n=max(1,round(l/passo))
        for k in range(n): Q.append((a.lerp(b,k/n),s+l*k/n,(b-a).normalized()))
        s+=l
    Q.append((V[-1],s,(V[-1]-V[-2]).normalized()));v=[];F=[];m=5
    for p,u,t in Q:
        k=.5+.28*math.sin(u*1.7+f[0])+.17*math.sin(u*3.3+f[1])+.07*math.sin(u*7.3+f[2]);k=max(0,(k-corta)/(1-corta))*min(1,u/.55,(s-u)/.55)**.7;n_=Vector((-t.y,t.x,0));a=w*(.10+k)*(1+.25*math.sin(u*6+f[3]));e=h*.72*k
        for c,d in ((-.02,1.),(.18,.80),(.45,.42),(.76,.13),(1.,0.)): q=p+n_*(a*c);v.append((q.x,q.y,q.z+e*d*(1+.15*math.sin(u*13+c*9))-(.012 if c==1. else 0)))
    for i in range(len(Q)-1): F+=[(i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k) for k in range(m-1)][::1]
    F=[f[::-1] for f in F];P.add(v,F,[uvcaixa(v,f,mat) for f in F],mat)
def canogelo(P,pts,r,seed,mat='geada',n=8,passo=.17,curva=.12):
    """cano com a grossura da geada: a cada palmo o raio muda"""
    V=[Vector(p) for p in pts];W=[V[0]]
    for a,b,c in zip(V,V[1:],V[2:]):
        u=(a-b);w=(c-b);q=min(curva,u.length*.49,w.length*.49);u=u.normalized()*q;w=w.normalized()*q;W+=[(b+u)*(1-t)**2+b*2*t*(1-t)+(b+w)*t*t for t in (0,.33,.67,1)]
    W.append(V[-1]);D=[W[0]]
    for a,b in zip(W,W[1:]): k=max(1,round((b-a).length/passo));D+=[a.lerp(b,j/k) for j in range(1,k+1)]
    rg=random.Random(seed);f=[rg.uniform(0,6.28) for _ in range(5)];t0=(D[1]-D[0]).normalized();up=Vector((0,0,1)) if abs(t0.z)<.9 else Vector((1,0,0));nx=t0.cross(up).normalized();v=[];F=[];U_=[];L=0;e=ESC[mat]
    for i,p in enumerate(D):
        t=(D[min(i+1,len(D)-1)]-D[max(i-1,0)]).normalized();nx=(nx-t*nx.dot(t)).normalized();ny=t.cross(nx);L+=(p-D[i-1]).length if i else 0;U_.append(L)
        for k in range(n): a=2*math.pi*k/n;q=r*(1+.20*math.sin(L*5.1+f[0]+a)+.16*math.sin(L*11.7+f[1]+2*a)+.10*math.sin(L*23+f[2]-a*3));o=p+nx*(q*math.cos(a))+ny*(q*math.sin(a));v.append((o.x,o.y,o.z-(.20*r if math.sin(L*7+f[3])>.3 else 0)))
    uv=[]
    for i in range(len(D)-1):
        for k in range(n): q=(k+1)%n;F.append((i*n+k,i*n+q,(i+1)*n+q,(i+1)*n+k));uv.append([(k/n,U_[i]/e),((k+1)/n,U_[i]/e),((k+1)/n,U_[i+1]/e),(k/n,U_[i+1]/e)])
    P.add(v,F,uv,mat);return D
def railgelo(P,pts,rg,alt=1.02,mat='ferro',passo=1.2):
    """corrimao com neve velha por cima e sincelos pendurados nas duas barras"""
    rail(P,pts,alt,passo,mat);V=[Vector(p) for p in pts];canogelo(P,[p+Vector((0,0,alt+.016)) for p in V],.032,rg.randrange(999),n=7,passo=.12,curva=.05)
    for a,b in zip(V,V[1:]):
        for h,d in ((alt-.012,.075),(alt*.56-.008,.16)):
            for k in range(int((b-a).length/d)): p=a.lerp(b,(k+rg.random())*d/(b-a).length);pingente(P,p.x,p.y,p.z+h,rg.choice((.04,.07,.11,.18,.30 if h>alt*.8 else .12))*rg.uniform(.8,1.2),rg.uniform(.008,.017),rg)
def marcas(P,M,r,z):
    """riscos do mostrador, peca por peca"""
    for k in range(9): caixa(P,'ferro',-.0018,r*.70,z,.0018,r*.90,z+.002,0,1,M@R('Z',-130+32.5*k))
def cobre(P,M,w=1.15,n=6):
    """serpentina de cobre em pe: ida e volta, dois montantes de ferro aparafusados e registro de latao"""
    an=P.solto;P.solto=2;pts=[]
    for k in range(n): z=.34+k*.13;s=1 if k%2==0 else -1;pts+=[M@Vector((-s*w/2,-.20,z)),M@Vector((s*w/2,-.20,z))]
    tubo(P,'cobrevivo',[M@Vector((-w/2-.14,-.20,.02)),M@Vector((-w/2-.14,-.20,.34))]+pts+[M@Vector((-w/2-.14,-.20,.34+(n-1)*.13)),M@Vector((-w/2-.14,-.20,1.9)),M@Vector((-w/2-.14,.03,1.9))],.028,10,curva=.062,seg=4);P.solto=an
    for s in (-1,1):
        caixa(P,'ferro',s*w*.36-.035,-.25,0,s*w*.36+.035,-.235,1.16,.004,1,M);caixa(P,'ferro',s*w*.36-.035,-.165,0,s*w*.36+.035,-.15,1.16,.004,1,M);caixa(P,'ferro',s*w*.36-.10,-.30,0,s*w*.36+.10,-.10,.025,.005,1,M);[cil(P,'latao',.012,.25,.262,6,M@T(s*w*.36,0,.40+.26*k)@R('X',90)) for k in range(3)]
    torno(P,'latao',[(.026,1.30),(.045,1.30),(.045,1.44),(.026,1.44)],12,M@T(-w/2-.14,-.20,0));cil(P,'latao',.010,.0,.10,8,M@T(-w/2-.14,-.24,1.37)@R('X',90));volante_=Peca();volante(volante_,.07,.010,'latao');P.une(volante_,M@T(-w/2-.14,-.34,1.37))
def capa(P,x,y,z,rx,ry,h,seed,n=18,m=5,mat='geada'):
    """calota de neve velha em cima de maquina, caixa ou degrau"""
    rg=random.Random(seed);f=[rg.uniform(0,6.28) for _ in range(4)];v=[(x,y,z+h)];F=[]
    for i in range(1,m+1):
        t=i/m
        for k in range(n): a=2*math.pi*k/n;w=1+.16*math.sin(2*a+f[0])+.10*math.sin(5*a+f[1]);v.append((x+rx*t*w*math.cos(a),y+ry*t*w*math.sin(a),z+h*(1-t**2.4)*(1+.16*math.sin(4*a+f[2]+t*5))-(.008 if i==m else 0)))
    F+=[(0,1+k,1+(k+1)%n) for k in range(n)]+[(1+i*n+k,1+(i+1)*n+k,1+(i+1)*n+(k+1)%n,1+i*n+(k+1)%n) for i in range(m-1) for k in range(n)];P.add(v,F,[uvcaixa(v,q,mat) for q in F],mat)
# ---------- alvenaria
def corre(P,mat,rows,prof,e=None):
    """tunel corrido: rows [(x,y,nx,ny,s,z)], prof [(afastamento, altura, material)] da base direita, por cima, ate a base esquerda. Olha para dentro"""
    h=[0.]
    for a,b in zip(prof,prof[1:]): h.append(h[-1]+math.dist(a[:2],b[:2]))
    for A,B in zip(rows,rows[1:]):
        for k in range(len(prof)-1):
            a,b=prof[k],prof[k+1];m=a[2] or mat;e=ESC.get(m,1.);p=lambda R_,q:(R_[0]+R_[2]*q[0],R_[1]+R_[3]*q[0],(R_[5](q[1]) if callable(R_[5]) else R_[5]+q[1]));v=[p(B,a),p(A,a),p(A,b),p(B,b)];P.add(v,[(0,1,2,3)],[[(B[4]/e,h[k]/e),(A[4]/e,h[k]/e),(A[4]/e,h[k+1]/e),(B[4]/e,h[k+1]/e)]],m)
def arcoP(w,mola,sobe,n=12,mp=None,mt=None):
    """perfil: parede reta e arco abatido"""
    return [(-w,0,mp),(-w,mola*.5,mp)]+[(-w*math.cos(math.pi*k/n),mola+sobe*math.sin(math.pi*k/n),mt) for k in range(n+1)][:n]+[(w,mola,mp),(w,mola*.5,mp),(w,0,mp)]
def septo(P,mat,R_,prof,wo,ho,frente=True):
    """fecha a boca do tunel deixando um vao reto"""
    p=lambda o,h:(R_[0]+R_[2]*o,R_[1]+R_[3]*o,R_[5]+h);I=[(max(-wo,min(wo,o)),min(h,ho)) for o,h,_ in prof];e=ESC.get(mat,1.)
    for (a,b,_),(c,d,_),(i,j_),(k,l) in zip(prof,prof[1:],I,I[1:]):
        v=[(a,b),(i,j_),(k,l),(c,d)];v=v if frente else v[::-1]
        if abs(a-i)+abs(b-j_)+abs(c-k)+abs(d-l)<1e-6: continue
        P.add([p(*q) for q in v],[(0,1,2,3)],[[(q[0]/e,q[1]/e) for q in v]],mat)
def vao(P,M,w,h,d,mat='granito',chao='gradegelo'):
    """miolo da parede num vao reto. Local: x direita, y entra na parede"""
    q=lambda m,*v:quad(P,m,*[tuple(M@Vector(c)) for c in v]);a=w/2;q(mat,(-a,0,0),(-a,d,0),(-a,d,h),(-a,0,h));q(mat,(a,d,0),(a,0,0),(a,0,h),(a,d,h));q(mat,(-a,d,h),(a,d,h),(a,0,h),(-a,0,h))
    if chao: q(chao,(-a,0,.003),(a,0,.003),(a,d,.003),(-a,d,.003))
def furado(P,mat,M,w,h,r,n=32):
    """placa reta com furo redondo no centro; olha para -y local"""
    A=sorted([2*math.pi*k/n for k in range(n)]+[math.atan2(s*h,t*w)%(2*math.pi) for s in (-1,1) for t in (-1,1)]);C=[(r*math.cos(a),r*math.sin(a)) for a in A];B=[]
    for a in A: c,s=math.cos(a),math.sin(a);k=min(w/2/abs(c) if abs(c)>1e-6 else 99,h/2/abs(s) if abs(s)>1e-6 else 99);B.append((c*k,s*k))
    for i in range(len(A)): j=(i+1)%len(A);quad(P,mat,*[tuple(M@Vector((x,0,z))) for x,z in (C[i],B[i],B[j],C[j])])
def tambor(P,M,r,d,fundo='petroleo',mat='zinco',grade=True):
    """cano redondo atras do furo, com grade de protecao, fundo de tela e luz la atras"""
    Mr=M@R('X',-90);torno(P,mat,[(r,d),(r,d*.5),(r,0)],32,Mr);torno(P,fundo,[(r,d),(0,d)][::1],32,Mr)
    torno(P,'ferro',[(r-.005,-.05),(r+.10,-.05),(r+.10,.012),(r-.005,.012),(r-.005,-.05)],36,Mr)
    for k in range(10): a=2*math.pi*k/10;cil(P,'latao',.018,-.066,-.045,6,Mr@T((r+.05)*math.cos(a),(r+.05)*math.sin(a),0),b=.004)
    if grade:
        for q in (.30,.58,.84): torno(P,'ferro',[(r*q-.007,-.052),(r*q+.007,-.052),(r*q+.007,-.038),(r*q-.007,-.038),(r*q-.007,-.052)],32,Mr)
        for k in range(4): a=math.pi*k/4+.2;caixa(P,'ferro',-r,-.008,-.060,r,.008,-.044,.003,1,Mr@R('Z',math.degrees(a)))
def helice(r,n=5,mat='ferro'):
    """pas torcidas e cubo. Eixo = y local"""
    Q=Peca();M=R('X',90);torno(Q,'latao',[(0,-.05),(r*.16,-.04),(r*.20,0),(r*.20,.10),(0,.10)],20,M)
    for k in range(n):
        v=[];F=[];m=6
        for i in range(m+1):
            t=i/m;q=r*(.16+.80*t);a=math.radians(42-22*t);w=r*(.17+.22*math.sin(math.pi*min(1,t*.72+.12)));c=.22*t*t*r*.5
            for s in (-1,1):
                for e in (-.006,.006): v.append((q,c+s*w*math.cos(a),.05+s*w*math.sin(a)+e))
        for i in range(m): o=i*4;F+=[(o+1,o+5,o+7,o+3),(o,o+2,o+6,o+4),(o,o+4,o+5,o+1),(o+2,o+3,o+7,o+6)]
        F+=[(m*4,m*4+2,m*4+3,m*4+1)];w_=[tuple(M@R('Z',360*k/n)@Vector(p)) for p in v];Q.add(w_,F,[uvcaixa(w_,f,mat) for f in F],mat)
    return Q
# ---------- maquinas
def fresh(P,x,y,z,rz,w=.40,d=.28,h=.24):
    """caixa de papelao ChoccoFresh com rotulo nos dois lados"""
    M=T(x,y,z)@R('Z',rz);caixa(P,'papelao',-w/2,-d/2,0,w/2,d/2,h,.006,1,M);p=lambda *v:tuple(M@Vector(v));e=.0015
    PL(P,'art_caixa_fresh',p(-w/2+.01,-d/2-e,.01),p(w/2-.01,-d/2-e,.01),p(w/2-.01,-d/2-e,h-.01),p(-w/2+.01,-d/2-e,h-.01));PL(P,'art_caixa_fresh',p(w/2-.01,d/2+e,.01),p(-w/2+.01,d/2+e,.01),p(-w/2+.01,d/2+e,h-.01),p(w/2-.01,d/2+e,h-.01))
def embaladora():
    """maquina de embalar ChoccoFresh: torre com rolo de papel, esteira de roletes, prensa de selar, relogios e motor. Frente em -y"""
    Q=Peca();rg=random.Random(6)
    for x in (-1.0,-.1,1.0):
        for y in (-.34,.34): caixa(Q,'ferro',x-.045,y-.045,0,x+.045,y+.045,.62,.008);cil(Q,'ferro',.085,0,.025,12,T(x,y,0),b=.006)
    for y in (-.36,.36): caixa(Q,'petroleo',-1.12,y-.035,.60,1.12,y+.035,.80,.012,2)
    for y in (-.34,.34): caixa(Q,'ferro',-1.0,y-.02,.20,1.0,y+.02,.25,.005)
    for k in range(13): x=-1.03+k*.172;cil(Q,'latao',.036,-.33,.33,12,T(x,0,.765)@R('X',90));cil(Q,'ferro',.014,-.40,.40,8,T(x,0,.765)@R('X',90))
    # torre: corpo arredondado com janela, parafusos e chapa
    caixa(Q,'petroleo',-.46,-.30,1.02,.46,.40,1.78,.07,4);caixa(Q,'petroleo',-.46,.10,.78,.46,.40,1.06,.03,2);caixa(Q,'latao',-.36,-.315,1.40,.14,-.295,1.70,.006);PL(Q,'art_caixa_fresh',(-.34,-.317,1.415),(.12,-.317,1.415),(.12,-.317,1.685),(-.34,-.317,1.685))
    for x in (-.40,.40):
        for z in (1.08,1.36,1.72): cil(Q,'ferro',.016,0,.012,6,T(x,-.30,z)@R('X',90))
    for k in range(6): caixa(Q,'ferro',.18+.04*k,-.308,1.12,.20+.04*k,-.296,1.30,.002)
    for i,(x,z) in enumerate(((.24,1.58),(.36,1.58))): Mk=T(x,-.30,z)@R('X',90);torno(Q,'latao',[(0,0),(.058,0),(.058,.026),(.050,.032),(.050,.014),(0,.014)],20,Mk);cil(Q,'marfim',.049,.010,.016,18,Mk);caixa(Q,'ferro',-.003,-.006,.018,.003,.040,.021,.001,1,Mk@R('Z',50-80*i));marcas(Q,Mk,.049,.0155)
    for k,m in enumerate(('vermelho','turquesa','amarelo')): cil(Q,m,.020,0,.026,12,T(-.30+.10*k,-.30,1.25)@R('X',90),b=.006)
    # mordente que sela a embalagem, com guias e mola
    for s in (-1,1): cil(Q,'latao',.018,.80,1.06,10,T(s*.30,-.16,0))
    caixa(Q,'ferro',-.38,-.26,.94,.38,-.06,1.00,.010,2);caixa(Q,'latao',-.34,-.24,.905,.34,-.08,.945,.006)
    # rolo de papel em cima, com braco tensor
    for s in (-1,1): caixa(Q,'ferro',s*.34-.018,-.05,1.74,s*.34+.018,.05,2.08,.006)
    cil(Q,'ferro',.022,-.40,.40,10,T(0,0,2.04)@R('Y',90));torno(Q,'juta',[(.05,-.29),(.19,-.29),(.19,.29),(.05,.29)],28,T(0,0,2.04)@R('Y',90));torno(Q,'turquesa',[(.19,-.10),(.192,-.10),(.192,.10),(.19,.10)],28,T(0,0,2.04)@R('Y',90))
    grupo_=[(-.28,-.19,2.04),(.28,-.19,2.04),(.28,-.335,1.80),(-.28,-.335,1.80)];quad(Q,'juta',*grupo_);cil(Q,'latao',.016,-.32,.32,10,T(0,-.335,1.80)@R('Y',90))
    # motor com aletas, correia e caixa de ligacao
    Mm=T(.74,.10,.38)@R('Y',90);cil(Q,'ferro',.13,-.17,.17,20,Mm,b=.02)
    for k in range(7): torno(Q,'ferro',[(.13,-.13+k*.043),(.152,-.13+k*.043),(.152,-.118+k*.043),(.13,-.118+k*.043),(.13,-.13+k*.043)],20,Mm)
    caixa(Q,'ferro',.56,-.04,.20,.92,.24,.255,.008);torno(Q,'ferro',[(0,-.02),(.09,-.02),(.07,0),(.09,.02),(0,.02)],20,T(.50,.10,.38)@R('Y',90));torno(Q,'ferro',[(0,-.02),(.14,-.02),(.12,0),(.14,.02),(0,.02)],24,T(.50,.24,.90)@R('Y',90))
    for s in (-1,1): a=Vector((.50,.10+s*.078,.38-s*.03));b=Vector((.50,.24+s*.128,.90-s*.03));tubo(Q,'borracha',[a,b],.011,6)
    caixa(Q,'vinho',-.86,-.415,.36,-.56,-.36,.60,.015,2);tubo(Q,'borracha',[(-.71,-.39,.37),(-.71,-.39,.14),(-.4,.1,.06),(.55,.1,.10),(.72,.1,.24)],.013,6)
    # funil de bombons atras da torre e duas caixas paradas na esteira
    torno(Q,'zinco',[(.06,1.78),(.07,1.88),(.24,2.16),(.25,2.17),(.23,2.17),(.05,1.90)],4,T(0,.24,0)@R('Z',45));fresh(Q,-.80,.0,.80,4);fresh(Q,.72,-.02,.80,-7)
    return Q
def torreV(P,Q,x,y,rz,num):
    """armario do ventilador: corpo, boca redonda com grade, caixa de corda com o encaixe da manivela, chapa com numero. Frente em -y"""
    M=T(x,y,ZB)@R('Z',rz);caixa(P,'petroleo',-.74,-.62,.12,.74,.02,2.34,.07,4,M);caixa(P,'ferro',-.70,-.58,0,.70,.02,.14,.01,1,M)
    furado(P,'petroleo',M@T(0,-.624,1.72),1.12,1.10,.44);Mf=M@T(0,-.625,1.72);tambor(P,Mf,.44,.10,'cacau')
    for s in (-1,1):
        for z in (.24,1.10,2.24): cil(P,'latao',.018,0,.014,6,M@T(s*.66,-.62,z)@R('X',90))
    caixa(P,'vinho',-.30,-.76,.78,.30,-.60,1.10,.03,3,M);caixa(P,'latao',-.24,-.775,.82,.24,-.755,1.06,.006,1,M);cil(P,'latao',.045,0,.05,16,M@T(0,-.77,.94)@R('X',90),b=.008);cil(P,'ferro',.016,0,.075,4,M@T(0,-.77,.94)@R('X',90))
    for k in range(5): caixa(P,'ferro',-.62,-.632,.24+k*.085,.62,-.612,.275+k*.085,.004,1,M)
    cil(P,'ferro',.030,0,.014,12,M@T(.44,-.625,.94)@R('X',90));u,v=(num%2)*.5,(1-num//2)*.5
    caixa(P,'latao',-.60,-.645,.80,-.36,-.618,1.08,.006,1,M);p=lambda *q:tuple(M@Vector(q));quad(P,'art_num_menta',p(-.585,-.648,.82),p(-.375,-.648,.82),p(-.375,-.648,1.06),p(-.585,-.648,1.06),[(u+.02,v+.02),(u+.48,v+.02),(u+.48,v+.48),(u+.02,v+.48)])
    return M
PECAS=['M','vent1','vent2','vent3','vent4','hel0','hel1','hel2','mani','portaV','rodQ','rodF','alavA','mantaC','alavC','chL1','chL2','chL3','portaC','premio']
CORPOS=[]   # o que barra o jogador
def monta():
    random.seed(66);rg=random.Random(66);O={};L={'M':[],'Mr':[]};P=Peca();COL=CORPOS;COL.clear();movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos));poe=lambda Q,x,y,rz=0,z=0:P.une(Q,T(x,y,z)@R('Z',rz));D={}
    def chao(m,x0,y0,x1,y1,z,nx,ny,inv=False):
        for i in range(nx):
            for k in range(ny): a,b,c,d=x0+(x1-x0)*i/nx,y0+(y1-y0)*k/ny,x0+(x1-x0)*(i+1)/nx,y0+(y1-y0)*(k+1)/ny;quad(P,m,*(((a,b,z),(c,b,z),(c,d,z),(a,d,z)) if not inv else ((a,d,z),(c,d,z),(c,b,z),(a,b,z))))
    def moldura(M,w,h,mat='azulverde',e=.15,f=.09):
        """batente em volta de um vao"""
        for s in (-1,1): caixa(P,mat,s*(w/2+e/2)-e/2,-f,0,s*(w/2+e/2)+e/2,.10,h+e-.001,.025,2,M)
        caixa(P,mat,-w/2-e-.001,-f-.001,h,w/2+e+.001,.101,h+e+.02,.025,2,M)
    # ============================================================ A: antecamara
    H=3.5;r=1.6;q=math.pi*r/2*.9988;fa=[(0,.28,'vinho'),(.28,1.72,'tijolomenta'),(1.72,1.84,'vinho'),(1.84,H,'reboco')]
    parede(P,arco(127,31,r,270,360,9)+arco(127,37,r,0,90,9)+arco(122,37,r,90,180,9)+arco(122,31,r,180,270,9)+[(127,29.4)],fa,[(3*q+11+1.9,3*q+11+4.1,0,2.5),(4*q+17+.9,4*q+17+2.9,0,2.5),(4*q+17+3.3,4*q+17+4.9,.85,2.35)],passo=99)
    chao('gradegelo',120.4,29.4,128.6,38.6,0,4,4);chao('concreto',120.4,29.4,128.6,38.6,H,3,3,True)
    for y in (31.2,34,36.8): caixa(P,'ferro',120.4,y-.09,H-.30,128.6,y+.09,H,.02,1,None,('z+',))
    for x in (122.6,126.2): caixa(P,'madeira',x-.06,29.4,H-.14,x+.06,38.6,H,.01,1,None,('z+',))
    Mo=T(120.4,34,0)@R('Z',90);vao(P,Mo,2.2,2.5,.5);moldura(Mo,2.2,2.5);quad(P,'cacau',(119.9,35.1,0),(119.9,32.9,0),(119.9,32.9,2.5),(119.9,35.1,2.5))   # porta do caramelo, fechada atras
    for k in range(8): caixa(P,'turquesa',119.96,32.92,k*.31+.005,120.03,35.08,k*.31+.30,.02,2)
    leque(P,'latao',1.0,T(120.04,34,1.25)@R('Z',90)@R('X',90),esp=.022);[caixa(P,'ferro',119.94,y-.03,.9,120.07,y+.03,1.3,.006) for y in (33.1,34.9)]
    Mc=T(123.9,29.4,0)@R('Z',180);vao(P,Mc,2.,2.5,.8);moldura(Mc,2.,2.5);Mj=T(126.1,29.4,.85)@R('Z',180);vao(P,Mj,1.6,1.5,.8,'granito',None);q_=lambda *v:quad(P,'granito',*[tuple(Mj@Vector(c)) for c in v]);q_((-.8,0,0),(.8,0,0),(.8,.8,0),(-.8,.8,0))
    for s in (-1,1): caixa(P,'latao',126.1+s*.80-.05,29.33,.80,126.1+s*.80+.05,29.46,2.40,.012,2)
    for z in (.85,2.35): caixa(P,'latao',125.251,29.331,z-.05,126.949,29.459,z+.05,.012,2)
    caixa(P,'latao',126.085,29.36,.88,126.115,29.43,2.32,.006);P.une(K.corrente([(122.75+.0*k,29.25,2.46-.0*k) for k in range(1)]+[(122.75,29.25,2.46),(122.75,29.25,1.7)],.008,.05)) if 0 else None
    caixa(P,'ferro',122.86,29.25,2.38,124.94,29.33,2.47,.008);[cil(P,'latao',.012,29.20,29.38,6,T(122.95+.19*k,0,2.425)@R('X',-90)) for k in range(11)]   # trilho da cortina de tiras
    # quadro do mapa de ventilacao, na parede leste (o desenho entra no jogo)
    Mm=T(128.6,33.6,1.0)@R('Z',-90);caixa(P,'madeira',-.92,-.07,-.06,.92,.02,1.26,.02,2,Mm);caixa(P,'latao',-.86,-.085,0,.86,-.06,1.20,.006,1,Mm);[cil(P,'ferro',.016,.06,.10,6,Mm@T(x,0,z)@R('X',90)) for x in (-.89,.89) for z in (-.03,.6,1.23)];luminaria(P,P,128.58,33.6,2.55,(-1,0),.9);D['mapa']=[128.6-.088,33.6,1.6]
    L['M'].append(((128.25,33.6,2.5),7,.06,AMB))
    # cabideiro com casacos termicos, banco, armario, mesa com papeis
    caixa(P,'madeira',121.1,38.52,1.78,123.5,38.60,1.96,.01) if 0 else None
    def casaco(x,y,z,rz,m,seed):
        g=random.Random(seed);M=T(x,y,z)@R('Z',rz);v=[];n=14;N=[(0,.05,.04),(-.06,.13,.07),(-.14,.23,.10),(-.34,.24,.12),(-.62,.25,.11),(-.92,.29,.12),(-1.02,.28,.11)]
        for zz,a,b in N: v+=[tuple(M@Vector(((a*(1+.07*math.sin(5*t+zz*9+seed))*math.cos(t)),-.12+b*(1+.10*math.sin(4*t+zz*6))*math.sin(t),zz))) for t in [2*math.pi*k/n for k in range(n)]]
        F=[((i+1)*n+k,(i+1)*n+(k+1)%n,i*n+(k+1)%n,i*n+k) for i in range(len(N)-1) for k in range(n)]+[tuple((len(N)-1)*n+k for k in range(n))[::-1]];P.add(v,F,[uvcaixa(v,f,m) for f in F],m)
        for s in (-1,1): tubo(P,m,[M@Vector((s*.19,-.12,-.14)),M@Vector((s*.27,-.13,-.42)),M@Vector((s*.28,-.17,-.72))],.058,9,curva=.1);cil(P,'borracha',.05,-.80,-.70,9,M@T(s*.28,-.17,0),b=.01)
        cil(P,'latao',.012,-.17,.0,8,M@T(0,0,.03)@R('X',90))
    caixa(P,'madeira',125.0,38.53,1.66,127.2,38.61,1.84,.012,2)
    for x,m,s in ((125.45,'trapo',1),(126.1,'couroverde',2),(126.75,'trapo',4)): casaco(x,38.53,1.72,0,m,s)
    Q=Peca()   # banco comprido virado para a sala
    for k in range(3): caixa(Q,'tabua',-.95,-.20+k*.14,.44,.95,-.08+k*.14,.475,.006)
    for x in (-.78,.78): caixa(Q,'ferro',x-.03,-.20,0,x+.03,-.14,.44,.006);caixa(Q,'ferro',x-.03,.14,0,x+.03,.20,.44,.006);caixa(Q,'ferro',x-.03,-.20,.38,x+.03,.20,.43,.006)
    caixa(Q,'ferro',-.78,-.02,.12,.78,.02,.16,.005);poe(Q,126.1,38.0);COL.append([125.1,37.72,127.1,38.6]);poe(K.balde('zinco'),124.55,38.25,30);capa(P,124.55,38.25,.02,.11,.11,.20,3)
    poe(embaladora(),122.25,37.55,40) if 0 else poe(embaladora(),121.45,31.6,90);COL.append([120.4,30.4,121.95,32.8]);capa(P,121.25,31.25,1.76,.20,.16,.08,5)
    mesa(P,121.0,36.4,.7,1.1,.80);COL.append([120.4,35.8,121.45,37.0]);poe(K.jarra(),120.85,36.75,20,.80);D['docV']=[121.1,36.25,.80];poe(K.armario(),128.28,36.3,-90);COL.append([127.95,35.8,128.6,36.8]);capa(P,128.3,36.3,1.74,.18,.36,.10,6)
    for k,(x,y,z,a) in enumerate(((127.9,31.0,.13,8),(127.92,31.0,.37,-4),(127.5,30.55,.13,40))): fresh(P,x,y,z,a)
    poe(K.pallet(1.05,.9,3),127.72,30.9,10);COL.append([127.72,30.9,.58]);cobre(P,T(123.0,38.6,0));COL.append([122.2,38.2,123.8,38.6]);capa(P,123.0,38.40,1.13,.46,.07,.05,7)
    for x,y,s in ((124.2,35.2,1.),(122.6,32.4,1.)): cone_ind(P,P,x,y,2.55,H,.95);L['M'].append(((x,y,2.43),13,.08,AMB if x<124 else FRIA))
    luminaria(P,P,120.43,35.75,2.2,(1,0),.9);L['Mr'].append(((120.8,35.75,2.15),10,.07,VERDE));luminaria(P,P,120.43,32.25,2.2,(1,0),.9);L['Mr'].append(((120.8,32.25,2.15),10,.07,VERDE))
    caixa(P,'madeira',122.95,29.43,2.80,124.85,29.48,3.36,.01);PL(P,'art_placa_camarafria',(124.80,29.484,2.83),(123.0,29.484,2.83),(123.0,29.484,3.33),(124.80,29.484,3.33))
    tubo(P,'turquesa',[(128.62,31.0,3.05),(128.42,31.0,3.05),(128.42,37.0,3.05),(127.0,38.42,3.05),(122.2,38.42,3.05),(122.2,38.62,3.05)],.055,10,curva=.14);canogelo(P,[(128.62,30.75,2.82),(128.36,30.75,2.82),(128.36,37.0,2.82),(127.0,38.36,2.82),(122.0,38.36,2.82),(121.95,38.62,2.82)],.05,3,curva=.14)
    for x,y in ((128.5,32.2),(128.5,35.2)): caixa(P,'ferro',128.28,y-.02,2.74,128.6,y+.02,2.77,.004);caixa(P,'ferro',128.33,y-.02,2.97,128.6,y+.02,2.995,.004)
    for x in (124.4,127.0): caixa(P,'ferro',x-.02,38.28,2.74,x+.02,38.6,2.77,.004);caixa(P,'ferro',x-.02,38.33,2.97,x+.02,38.6,2.995,.004)
    borda(P,[(127,29.4)]+arco(127,31,r,270,360,9)+arco(127,37,r,0,90,9)+arco(122,37,r,90,180,9)+[(120.4,35.3)],.42,.26,11);borda(P,[(120.4,32.7)]+arco(122,31,r,180,270,9)+[(122.7,29.4)],.5,.3,12);borda(P,[(125.1,29.4),(127,29.4)],.34,.34,13)
    for x,y,a,b in ((128.3,30.0,-1,.4),(128.4,37.9,-1,-.6),(120.7,38.2,.8,-.8),(125.2,29.5,.1,1),(122.6,29.5,-.2,1),(120.6,30.1,1,.6)): tufo(P,x,y,0,a,b,.5,9,.26,rg)
    for k in range(20): y=30.9+k*.31;pingente(P,128.36,y,2.80,rg.uniform(.06,.34),rg.uniform(.010,.024),rg)
    for k in range(16): pingente(P,122.3+k*.29,38.36,2.80,rg.uniform(.05,.30),rg.uniform(.010,.022),rg)
    for k in range(13): pingente(P,122.92+k*.165,29.31,2.38,rg.uniform(.03,.13),.011,rg)
    # ============================================================ B: camara fria em abobada
    fb=[(ZB,ZB+.22,'vinho'),(ZB+.22,MOLA,'tijolomenta')]
    parede(P,[(130,13.6),(130,28.6)],fb,[(3.9,6.1,ZB,1.)],passo=99);parede(P,[(121,28.6),(121,13.6)],fb,passo=99)
    ys=[13.6+15*k/10 for k in range(11)];n=20;ar=[(-(BM)*math.cos(math.pi*k/n),CR*math.sin(math.pi*k/n),None) for k in range(n+1)]
    corre(P,'tijolomenta',[(BX,y,-1,0,y-13.6,MOLA) for y in ys],ar);chao('gradegelo',121,13.6,130,28.6,ZB,4,6)
    PV=[(BX-BM*math.cos(math.pi*k/20),MOLA+CR*math.sin(math.pi*k/20)) for k in range(21)]
    def vz(x):
        i=min(19,max(0,sum(1 for q in PV if q[0]<=x+1e-6)-1));(a,b),(c,d)=PV[i],PV[i+1];return b+(d-b)*(x-a)/(c-a)
    def frontao(y,dirn,furos):
        """parede de ponta, com o topo acompanhando a abobada"""
        xs=sorted({round(BX-BM*math.cos(math.pi*k/20),4) for k in range(21)}|{121.+k for k in range(10)}|{x for a,b,_,_ in furos for x in (a,b)})
        for a,b in zip(xs,xs[1:]):
            if b-a<1e-4: continue
            m=(a+b)/2;cz=[(ZB,None)];F_=[(c,d) for x0,x1,c,d in furos if x0<m<x1];z0=ZB;faixas=[]
            for c,d in F_: faixas.append((z0,c));z0=d
            faixas.append((z0,None))
            for c,d in faixas:
                if d is not None and d-c<1e-3: continue
                for z_a,z_b,mt in ((ZB,ZB+.22,'vinho'),(ZB+.22,9,'tijolomenta')):
                    lo=max(c,z_a);ta,tb=(min(vz(a),z_b),min(vz(b),z_b)) if d is None else (min(d,z_b),)*2
                    if max(ta,tb)-lo<1e-3: continue
                    v=[(b,y,lo),(a,y,lo),(a,y,max(lo,ta)),(b,y,max(lo,tb))];v=v if dirn>0 else v[::-1];e=ESC[mt];P.add(v,[(0,1,2,3)],[[(p[0]/e,p[2]/e) for p in v]],mt)
    frontao(28.6,-1,[(122.9,124.9,0,2.5),(125.3,126.9,.85,2.35)]);zc=1.25;rf=1.22;frontao(13.6,1,[(BX-1.4,BX+1.4,zc-1.4,zc+1.4)])
    Mf=T(BX,13.6,zc)@R('Z',180);furado(P,'tijolomenta',Mf,2.8,2.8,rf);tambor(P,Mf,rf,1.5,'petroleo');torno(P,'granito',[(rf+.02,-.05),(rf+.24,-.05),(rf+.24,.01),(rf+.02,.01),(rf+.02,-.05)],36,Mf@R('X',-90));movel('hel0',(BX,13.6-.40,zc),helice(rf-.07,5))
    L['Mr'].append(((BX,12.35,zc+.1),26,.25,AZ));luminaria(P,P,BX-.9,12.5,zc+.2,(1,0),.6) if 0 else None
    for y in (16.35,20.1,23.85,27.6):   # nervuras de pedra
        for A in ([(BX-BM,ZB),(BX-BM,MOLA)],[(BX+BM,MOLA),(BX+BM,ZB)]): x=A[0][0];s=1 if x<BX else -1;caixa(P,'granito',min(x,x+s*.11),y-.16,ZB,max(x,x+s*.11),y+.16,MOLA+.02,.012,1)
        R_=[(y-.16,y+.16)];m=16;e=1.2;F=[]
        for k in range(m):
            a,b=math.pi*k/m,math.pi*(k+1)/m;p=lambda t,d,yy:(BX+(BM-d)*math.cos(t),yy,MOLA+(CR-d)*math.sin(t))
            quad(P,'granito',p(a,.11,y-.16),p(a,.11,y+.16),p(b,.11,y+.16),p(b,.11,y-.16));quad(P,'granito',p(a,0,y-.16),p(a,.11,y-.16),p(b,.11,y-.16),p(b,0,y-.16));quad(P,'granito',p(a,.11,y+.16),p(a,0,y+.16),p(b,0,y+.16),p(b,.11,y+.16))
    # serpentinas: cano so, ida e volta, coberto de gelo, preso na abobada
    for s in (-1,1):
        pts=[]
        for k,g in enumerate((7,15,23,31,39)):
            a=math.radians(g);x=BX+s*(BM-.24)*math.cos(a);z=MOLA+(CR-.24)*math.sin(a);ya,yb=(14.3,27.9) if k%2==0 else (27.9,14.3);pts+=[(x,ya,z),(x,yb,z)]
            for y in (15.2,18.2,21.9,25.7):
                b=Vector((math.cos(a)*s,0,math.sin(a)));p0=Vector((x,y,z))-b*.06;p1=Vector((BX+s*BM*math.cos(a),y,MOLA+CR*math.sin(a)))+b*.02;tt=(p1-p0);cil(P,'ferro',.014,0,tt.length,6,T(*p0)@tt.to_track_quat('Z','Y').to_matrix().to_4x4());torno(P,'ferro',[(.055,-.02),(.085,-.02),(.085,.02),(.055,.02),(.055,-.02)],12,T(x,y,z)@R('X',90))
            for _ in range(20 if k<3 else 30): pingente(P,x+rg.uniform(-.02,.02),rg.uniform(14.4,27.8),z-.045,rg.choice((.05,.08,.12,.18,.30,.46))*rg.uniform(.8,1.2),rg.uniform(.010,.028),rg)
        canogelo(P,pts,.052,20+s,passo=.21,curva=.16);a=math.radians(39);canogelo(P,[pts[-1],(pts[-1][0],13.95,pts[-1][2]),(pts[-1][0],13.58,pts[-1][2])],.05,40+s);a=pts[0];canogelo(P,[a,(a[0],14.02,a[2]),(a[0],14.02,ZB+.02)],.05,44+s)
    # patamar e escada
    caixa(P,'tijolomenta',122.66,27.4,ZB,125.14,28.62,-.10,.015,1,None,('z-',));caixa(P,'granito',122.60,27.34,-.10,125.2,28.64,-.004,.02,2);quad(P,'gradegelo',(122.9,27.5,.002),(124.9,27.5,.002),(124.9,28.64,.002),(122.9,28.64,.002))
    for k in range(5): caixa(P,'granito',122.9,27.4-.30*(k+1)-.03,ZB-.01,124.9,27.4-.30*k,-.2*(k+1),.014,2)
    for x in (122.78,125.02): caixa(P,'tijolomenta',x-.11,25.85,ZB,x+.11,27.4,-.62,.02);caixa(P,'granito',x-.14,25.82,-.62,x+.14,27.44,-.54,.02);railgelo(P,[(x,28.5,-.0),(x,27.42,-.0),(x,25.95,-.98)],rg,.98)
    for s in (-1,1): tufo(P,123.9+s*1.3,25.8,ZB,s*.6,-.6,.5,8,.24,rg)
    # trilho de ganchos
    caixa(P,'ferro',BX-.07,14.0,3.40,BX+.07,28.58,3.43,.006);caixa(P,'ferro',BX-.012,14.0,3.43,BX+.012,28.58,3.55,.003);caixa(P,'ferro',BX-.06,14.0,3.55,BX+.06,28.58,3.58,.006);caixa(P,'ferro',BX-.05,13.58,3.36,BX+.05,14.02,3.60,.01)
    for y in (14.8,18.2,21.9,25.7): cil(P,'ferro',.016,3.56,3.92,8,T(BX,y,0));cil(P,'ferro',.06,3.86,3.89,12,T(BX,y,0))
    for i,(y,l) in enumerate(((14.9,1.0),(16.9,.7),(18.6,1.15),(21.1,.85),(22.6,1.1),(24.4,.6))):
        for s in (-1,1): cil(P,'ferro',.045,-.012,.012,14,T(BX+s*.055,y,3.475)@R('Y',90));caixa(P,'ferro',BX+s*.075-.008,y-.03,3.24,BX+s*.075+.008,y+.03,3.50,.003)
        cil(P,'ferro',.012,-.09,.09,8,T(BX,y,3.25)@R('Y',90));P.une(K.corrente([(BX,y,3.25),(BX,y,3.25-l)],.012,.085));z=3.25-l
        tubo(P,'ferro',[(BX,y,z+.03),(BX,y,z-.05),(BX+.07,y,z-.12),(BX+.085,y,z-.22),(BX+.02,y,z-.29),(BX-.06,y,z-.25),(BX-.075,y,z-.18)],.015,8,curva=.05);[pingente(P,BX+.03+.02*k,y,z-.28,rg.uniform(.05,.16),.011,rg) for k in range(2)]
        if i in (1,3,4):   # fardo esquecido no gancho, virou bloco de gelo
            zt=z-.24;v=[];n=12;N=[(0,.03),(-.07,.12),(-.18,.19),(-.42,.23),(-.66,.20),(-.80,.11),(-.84,.02)]
            for zz,a in N: v+=[(BX-.03+a*(1+.10*math.sin(3*t+i))*math.cos(t),y+a*.85*(1+.10*math.cos(4*t+zz*8))*math.sin(t),zt+zz) for t in [2*math.pi*k/n for k in range(n)]]
            F=[((a+1)*n+k,(a+1)*n+(k+1)%n,a*n+(k+1)%n,a*n+k) for a in range(len(N)-1) for k in range(n)];P.add(v,F,[uvcaixa(v,f,'geada') for f in F],'geada');tubo(P,'cordao',[(BX-.03,y,zt+.05),(BX-.02,y+.005,zt-.05)],.02,6);[pingente(P,BX-.03+rg.uniform(-.09,.09),y+rg.uniform(-.07,.07),zt-.78,rg.uniform(.06,.22),.014,rg) for k in range(5)]
    # os quatro ventiladores
    for i,(x,y,rz) in enumerate(VENTS):
        M=torreV(P,None,x,y,rz,i);p=M@Vector((0,-.60,1.72));movel(f'vent{i+1}',tuple(p),vira(helice(.385,5,'ferro'),R('Z',rz)));c=M@Vector((0,-.845,.94));D.setdefault('enc',[]).append([round(v,3) for v in c]+[rz]);a=M@Vector((-.80,-.78,0));b=M@Vector((.80,0,0));COL.append([min(a.x,b.x),min(a.y,b.y),max(a.x,b.x),max(a.y,b.y)])
        c=M@Vector((0,-.28,2.33));capa(P,c.x,c.y,c.z,.26 if 1 else .6,.60,.13,50+i);[pingente(P,*(M@Vector((-.66+.11*k,-.60,2.26))),rg.uniform(.04,.22),.014,rg) for k in range(13)];cano=M@Vector((.5,-.25,2.3));s=-1 if x<BX else 1
        canogelo(P,[tuple(cano),(cano.x,cano.y,vz(cano.x)+.02)],.045,60+i);[tufo(P,*(M@Vector((u,-.64,0))),*((M.to_3x3()@Vector((u*.5,-1,.4)))),7,.22,rg) for u in (-.74,.74)]
    # embaladora, carrinhos, caixas no estrado
    poe(embaladora(),128.95,21.75,-90,ZB);COL.append([128.4,20.55,130,22.95]);capa(P,129.05,21.5,ZB+1.77,.18,.20,.09,70);P.une(K.carrinho(4),T(123.1,20.6,ZB)@R('Z',74));COL.append([122.5,20.0,123.7,21.2]);poe(K.carrinho(7),127.6,16.6,ZB and 160,ZB);COL.append([127.05,16.1,128.15,17.1])
    poe(K.pallet(1.15,.95,5),122.15,19.0+.0,4,ZB) if 0 else None;poe(K.pallet(1.2,.95,8),126.55,26.9,3,ZB);COL.append([125.85,26.35,127.25,27.5])
    for k,(a,b,c,d) in enumerate(((-.38,-.16,0,2),(.04,-.18,0,-3),(.42,-.15,0,6),(-.36,.18,0,-4),(.06,.17,0,1),(-.20,-.12,1,-8),(.22,-.10,1,5),(-.02,-.14,2,14))): fresh(P,126.55+a,26.9+b,ZB+.135+c*.242,d)
    capa(P,126.5,26.85,ZB+.135+.725,.14,.10,.035,71);poe(K.engradado(.7,.55,.5,2),121.55,26.6,8,ZB);COL.append([121,26.2,122.0,27.0]);capa(P,121.55,26.6,ZB+.49,.30,.22,.12,72);poe(K.barril(),129.45,26.9,0,ZB);poe(K.barril(),129.5,27.75,0,ZB);COL.extend([[129.45,26.9,.34],[129.5,27.75,.34]]);capa(P,129.45,26.9,ZB+.85,.26,.26,.10,73);poe(K.escova(),128.9,23.2,30,ZB) if 0 else None
    for x,y in ((123.2,22.3),(127.8,18.6),(123.4,15.6)): cone_ind(P,P,x,y,1.72,vz(x)-.0,.95);L['M'].append(((x,y,1.58),15,.08,FRIA if x>125 else AMB))
    L['Mr']+=[((BX,17.4,.9),6,.3,AZ),((123.9,24.6,.5),3.5,.2,AZ)];PL(P,'art_cartaz_menta',(121.015,19.35,-.55),(121.015,18.35,-.55),(121.015,18.35,.86),(121.015,19.35,.86)) if 0 else PL(P,'art_cartaz_menta',(121.015,18.3,-.52),(121.015,19.3,-.52),(121.015,19.3,.90),(121.015,18.3,.90));caixa(P,'madeira',120.99,18.24,-.58,121.012,19.36,.96,.006)
    for a,b,s in (((130,13.6),(130,17.3),21),((130,19.9),(130,28.6),22),((121,28.6),(121,13.6),23),((121,13.6),(130,13.6),24),((130,28.6),(125.2,28.6),25)): borda(P,[(*a,ZB),(*b,ZB)],.62,.40,s)
    for k in range(20): y=rg.uniform(14,28);s=rg.choice((-1,1));x=BX+s*(BM-.06);ok=all(abs(y-v[1])>1.0 or (v[0]<BX)!=(s<0) for v in VENTS) and not (s>0 and 17.2<y<20.0);tufo(P,x,y,ZB,-s,rg.uniform(-.4,.4),.55,8,rg.uniform(.16,.36),rg) if ok else None
    for k in range(7): a=math.radians(rg.uniform(50,130));pingente(P,BX+(BM-.02)*math.cos(a),rg.uniform(15,27),MOLA+(CR-.02)*math.sin(a),rg.uniform(.15,.6),rg.uniform(.02,.04),rg)
    for x,y,z_,a_,s in ((123.1,14.35,0,4,1),(124.0,14.4,0,-6,2),(123.5,14.4,.56,9,3),(127.6,14.3,0,-4,4)): poe(K.engradado(.78,.58,.55,s),x,y,a_,ZB+z_);capa(P,x,y,ZB+z_+.54,.34,.25,.09,110+s) if s!=1 and s!=2 else None
    capa(P,122.95,14.3,ZB+.54,.20,.22,.07,115);COL.extend([[122.65,13.6,124.45,14.75],[127.2,13.6,128.05,14.65]])
    # portal para a ventilacao
    Mp=T(130,18.6,ZB)@R('Z',-90);vao(P,Mp,2.2,2.2,.6);moldura(Mp,2.2,2.2);caixa(P,'madeira',129.90,17.7,1.16,129.96,19.5,1.72,.01);PL(P,'art_placa_ventilacao',(129.896,19.46,1.19),(129.896,17.74,1.19),(129.896,17.74,1.69),(129.896,19.46,1.69))
    Q=Peca()
    for k in range(9): caixa(Q,'zinco',-1.09,-.03,k*.242+.004,1.09,.03,k*.242+.240,.02,2);[cil(Q,'ferro',.014,.028,.040,6,T(x,0,k*.242+.12)@R('X',90)) for x in (-1.0,0,1.0)]
    movel('portaV',(130.34,18.6,ZB),vira(Q,R('Z',90)));[caixa(P,'ferro',130.24,18.6+s*1.1-.04,ZB,130.44,18.6+s*1.1+.04,1.0,.008) for s in (-1,1)]
    # ============================================================ V: corredor de ventilacao
    prof=arcoP(MV,MH,MC-MH,12,'tijolomenta','tijolomenta');rows=[];NS=[]
    for x,y,s,nx,ny in CV: rows.append((x,y,nx,ny,s,teto(s)))
    NI=[(2.6,1.05),(7.55,1.05)]   # nichos dos ventiladores grandes, na parede direita
    base=lambda s:-2.05 if FOSSO[0]-.02<=s<=FOSSO[1]+.02 else piso(s)-.02
    ss=sorted({round(r[4],3) for r in rows}|{FOSSO[0],FOSSO[1],ESCADA[0],ESCADA[1]}|{round(c+k*w,3) for c,w in NI for k in (-1,-.5,0,.5,1)});R2=[]
    for s in ss: x,y,nx,ny=noS(s);R2.append((x,y,nx,ny,s,teto(s)))
    corre(P,'tijolomenta',R2,[p for p in prof if p[1]>=MH-1e-6])
    def lateral(sinal):
        for A,B in zip(R2,R2[1:]):
            m=(A[4]+B[4])/2;nicho=sinal<0 and any(abs(m-c)<w for c,w in NI);za=min(base(A[4]+1e-4),base(B[4]-1e-4)) if 1 else 0
            zs=[base(m) if base(m)<-1.9 else None];bA,bB=(base(m),)*2 if base(m)<-1.9 else (base(A[4]),base(B[4]));tA,tB=A[5]+MH,B[5]+MH;e=1.2;p=lambda R_,z:(R_[0]+R_[2]*MV*sinal,R_[1]+R_[3]*MV*sinal,z)
            fx=[((bA,bB),(ZB+.05,ZB+.05)),((ZB+1.95,ZB+1.95),(tA,tB))] if nicho else [((bA,bB),(tA,tB))]
            for (a0,b0),(a1,b1) in fx:
                if max(a1-a0,b1-b0)<1e-3: continue
                v=[p(B,b0),p(A,a0),p(A,a1),p(B,b1)];u=[(B[4]/e,b0/e),(A[4]/e,a0/e),(A[4]/e,a1/e),(B[4]/e,b1/e)];P.add(v if sinal<0 else v[::-1],[(0,1,2,3)],[u if sinal<0 else u[::-1]],'tijolomenta')
            if not nicho: v=[(p(R_,0)[0]-R_[2]*sinal*.012,p(R_,0)[1]-R_[3]*sinal*.012) for R_ in (A,B)];o=[R_[5]+1.12 for R_ in (A,B)];w=[(*v[1],o[1]),(*v[0],o[0]),(*v[0],o[0]+.10),(*v[1],o[1]+.10)];quad(P,'vinho',*(w if sinal<0 else w[::-1]))
    lateral(-1);lateral(1)
    for c,w in NI:
        A=noS(c-w,-MV);B=noS(c+w,-MV);a=Vector((A[0],A[1],0));b=Vector((B[0],B[1],0));t=(b-a).normalized();fo=Vector((t.y,-t.x,0));pf=.24;z0,z1=ZB+.05,ZB+1.95;a2,b2=a+fo*pf,b+fo*pf;zz=lambda v,z:(v.x,v.y,z);W_=(b-a).length
        quad(P,'granito',zz(a,z0),zz(a2,z0),zz(a2,z1),zz(a,z1))if 0 else quad(P,'granito',zz(a2,z0),zz(a,z0),zz(a,z1),zz(a2,z1));quad(P,'granito',zz(b,z0),zz(b2,z0),zz(b2,z1),zz(b,z1))
        K_=[noS(c+w*k/3,-MV) for k in range(-3,4)]
        for i,(u,v) in enumerate(zip(K_,K_[1:])): au,av=a2.lerp(b2,i/6),a2.lerp(b2,(i+1)/6);quad(P,'granito',(u[0],u[1],z0),(au.x,au.y,z0),(av.x,av.y,z0),(v[0],v[1],z0));quad(P,'granito',(v[0],v[1],z1),(av.x,av.y,z1),(au.x,au.y,z1),(u[0],u[1],z1))
        m=(a2+b2)/2;rz=math.degrees(math.atan2(t.y,t.x))+180;Mn=T(m.x,m.y,(z0+z1)/2)@R('Z',rz);furado(P,'ferro',Mn,W_,z1-z0,.84);tambor(P,Mn,.84,1.1,'petroleo');h=m+fo*.34;movel('hel1' if c<5 else 'hel2',(h.x,h.y,(z0+z1)/2),vira(helice(.79,4),R('Z',rz)));L['Mr'].append(((m.x+fo.x*.92,m.y+fo.y*.92,(z0+z1)/2),11,.2,AZ));[pingente(P,*a.lerp(b,k/11).xy,z1,rg.uniform(.05,.30),.016,rg) for k in range(1,11)];D.setdefault('grandes',[]).append([round(m.x,3),round(m.y,3),round((z0+z1)/2,3)])
    septo(P,'tijolomenta',(*[CV[0][k] for k in (0,1,3,4)],0,ZB),[(p[0],p[1],0) for p in arcoP(MV,MH,MC-MH,12)],1.1,2.2);E=CV[-1];septo(P,'tijolomenta',(E[0],E[1],E[3],E[4],0,ZD),[(p[0],p[1],0) for p in arcoP(MV,MH,MC-MH,12)],1.1,2.2,False)
    # piso: grade, fosso e escada
    def faixa(s0,s1,z,mat='gradegelo',n=None,w=MV):
        n=n or max(1,round((s1-s0)/.45))
        for i in range(n): a,b=noS(s0+(s1-s0)*i/n,-w),noS(s0+(s1-s0)*(i+1)/n,-w);c,d=noS(s0+(s1-s0)*(i+1)/n,w),noS(s0+(s1-s0)*i/n,w);quad(P,mat,(a[0],a[1],z),(b[0],b[1],z),(c[0],c[1],z),(d[0],d[1],z))
    faixa(0,FOSSO[0],ZB);faixa(FOSSO[1],ESCADA[0],ZB);faixa(ESCADA[1]-.01,LV,ZD);faixa(FOSSO[0],FOSSO[1],-2.0,'gelo')
    for s,d in ((FOSSO[0],1),(FOSSO[1],-1)):
        a,b=noS(s,-MV),noS(s,MV);v=[(a[0],a[1],-2.0),(b[0],b[1],-2.0),(b[0],b[1],ZB-.10),(a[0],a[1],ZB-.10)];quad(P,'tijolomenta',*(v if d<0 else v[::-1]) if 0 else (v[::-1] if d<0 else v));m=noS(s,0);rz=math.degrees(math.atan2(m[3],m[2]));caixa(P,'granito',-MV,-.13,ZB-.12,MV,.05,ZB+.022,.015,2,T(m[0],m[1],0)@R('Z',rz)@(R('Z',0) if d>0 else R('Z',180)))
    n=9
    for k in range(n):
        s0=ESCADA[0]+.3*k;s1=s0+.33;z=ZB+.2*(k+1);a,b,c,d=noS(s0,-MV),noS(min(s1,LV),-MV),noS(min(s1,LV),MV),noS(s0,MV);p=lambda q,z:(q[0],q[1],z);quad(P,'granito',p(a,z),p(b,z),p(c,z),p(d,z));quad(P,'granito',p(d,z-.2),p(a,z-.2),p(a,z),p(d,z)) if 0 else quad(P,'granito',p(a,z-.2),p(a,z),p(d,z),p(d,z-.2)) if 0 else quad(P,'granito',p(d,z-.2),p(a,z-.2),p(a,z),p(d,z))
        m=noS(s0+.03,0);rz=math.degrees(math.atan2(m[3],m[2]));caixa(P,'latao',-MV+.02,-.018,z-.014,MV-.02,.022,z+.008,.004,1,T(m[0],m[1],0)@R('Z',rz))
    for w in (-1.46,1.46): railgelo(P,[(*noS(s,w)[:2],piso(s)+.02) for s in [ESCADA[0]+.15+(ESCADA[1]-ESCADA[0]-.1)*k/7 for k in range(8)]],rg,.94)
    for s in (.25,5.45,9.35,13.2):   # nervuras
        x,y,nx,ny=noS(s);tz=teto(s);Mn=T(x,y,0)@R('Z',math.degrees(math.atan2(ny,nx)));m=14;A=[(MV*math.cos(math.pi*k/m),MH+(MC-MH)*math.sin(math.pi*k/m)) for k in range(m+1)];I=[((MV-.10)*math.cos(math.pi*k/m),MH+(MC-MH-.10)*math.sin(math.pi*k/m)) for k in range(m+1)];g=lambda q,yy:tuple(Mn@Vector((q[0],yy,q[1]+tz)))
        for k in range(m): quad(P,'granito',g(I[k],-.12),g(I[k],.12),g(I[k+1],.12),g(I[k+1],-.12));quad(P,'granito',g(A[k],-.12),g(I[k],-.12),g(I[k+1],-.12),g(A[k+1],-.12));quad(P,'granito',g(I[k],.12),g(A[k],.12),g(A[k+1],.12),g(I[k+1],.12))
        for w in (-1,1): caixa(P,'granito',w*MV-(.10 if w>0 else 0),-.12,piso(s),w*MV+(.10 if w<0 else 0),.12,tz+MH+.01,.012,1,Mn)
    # mesa de ar: duas rodas com desenho, alavanca, relogios; canos que sobem e correm no alto ate as bocas
    x,y,nx,ny=noS(1.75,MV);Mt=T(x,y,ZB)@R('Z',math.degrees(math.atan2(ny,nx))-90);caixa(P,'petroleo',-.86,-.46,.10,.86,.02,1.62,.06,3,Mt);caixa(P,'ferro',-.80,-.42,0,.80,.02,.12,.01,1,Mt);caixa(P,'latao',-.78,-.475,.72,.78,-.455,1.54,.006,1,Mt)
    for s in (-1,1):
        for z in (.2,.62,1.58): cil(P,'latao',.016,.455,.472,6,Mt@T(s*.80,0,z)@R('X',90))
    for k in range(6): caixa(P,'ferro',-.60,-.472,.20+k*.07,.60,-.452,.235+k*.07,.004,1,Mt)
    for i,(u,m,n_) in enumerate(((-.48,'vermelho','rodQ'),(.48,'turquesa','rodF'))):
        torno(P,m,[(.215,0),(.25,0),(.25,.035),(.215,.035),(.215,0)],32,Mt@T(u,-.475,1.16)@R('X',90));c=Mt@Vector((u,-.49,1.16));Q=Peca();Mr=R('X',90);torno(Q,'latao',[(.205,0),(.212,0),(.212,.022),(.205,.022),(.205,0)],30,Mr);torno(Q,'marfim',[(0,.0),(.206,.0),(.206,.012),(0,.012)],30,Mr);cil(Q,'latao',.045,.012,.055,16,Mr,b=.008)
        movel(n_,tuple(c),vira(Q,R('Z',math.degrees(math.atan2(ny,nx))-90)));caixa(P,'ferro',u-.012,-.50,1.385,u+.012,-.472,1.44,.003,1,Mt);D.setdefault('rodas',[]).append([round(v,4) for v in c]);tubo(P,'vinho' if i==0 else 'turquesa',[Mt@Vector((u,-.20,1.60)),Mt@Vector((u,-.20,2.42))]+[(*noS(1.75+u*-1+ds,.62 if i==0 else .22)[:2],ZB+2.70) for ds in (0,)],.075,12,curva=.22)
        W=[(*noS(s,.62 if i==0 else .22)[:2],ZB+2.70) for s in [.55+(7.35-.55)*k/20 for k in range(21)]];tubo(P,'vinho' if i==0 else 'turquesa',W,.078,12,curva=.05,seg=2)
    for s in (1.1,2.9,4.9,6.6): a=noS(s,.42);Mb=T(a[0],a[1],ZB+2.70)@R('Z',math.degrees(math.atan2(a[3],a[2])));caixa(P,'ferro',-.32,-.03,-.105,.32,.03,-.080,.004,1,Mb);[cil(P,'ferro',.010,-.09,.32-(.10 if u>0 else 0),6,Mb@T(u,0,0)) for u in (-.30,.30)]
    Q=Peca();cil(Q,'latao',.045,-.05,.05,14,R('Y',90));caixa(Q,'latao',-.022,-.055,-.02,.022,-.02,.30,.008);cil(Q,'vermelho',.030,-.085,.085,14,T(0,-.035,.30)@R('Y',90),b=.015);c=Mt@Vector((0,-.50,1.0));movel('alavA',tuple(c),vira(Q,R('Z',math.degrees(math.atan2(ny,nx))-90)));D['alavA']=[round(v,4) for v in c]
    for u,g_ in ((-.14,30),(.14,-60)): Mk=Mt@T(u,-.475,1.42)@R('X',90);torno(P,'latao',[(0,0),(.07,0),(.07,.03),(.06,.038),(.06,.016),(0,.016)],22,Mk);cil(P,'marfim',.059,.012,.018,20,Mk);caixa(P,'ferro',-.003,-.008,.020,.003,.050,.023,.001,1,Mk@R('Z',g_));marcas(P,Mk,.059,.0175)
    a=noS(.90,MV-.25);b=noS(2.6,MV-.25);COL.append([min(a[0],b[0]),min(a[1],b[1])-.22,max(a[0],b[0]),max(a[1],b[1])+.4]);D['mesaR']=math.degrees(math.atan2(ny,nx))-90
    c=Mt@Vector((.0,-.2,1.62));capa(P,c.x,c.y,c.z-.01,.55,.16,.07,80);D['bocas']=[];D['docA']=[round(v,3) for v in (Mt@Vector((.0,-.10,1.66)))]
    for k,s in enumerate((.72,3.35,5.0)):   # bocas de ar no alto, e a chapa redonda de cada uma na parede
        sb=(.95,3.75,7.0)[k];x,y,nx,ny=noS(sb,.42);Mb=T(x,y,ZB+2.70);caixa(P,'zinco',-.30,-.14,-.14,.30,.14,.12,.03,2,Mb@R('Z',math.degrees(math.atan2(ny,nx))));torno(P,'latao',[(.10,-.12),(.11,-.20),(.20,-.36),(.215,-.37),(.20,-.345),(.09,-.19)],24,Mb);torno(P,'cacau',[(0,-.22),(.11,-.22)][::-1],20,Mb);[pingente(P,x+.19*math.cos(a),y+.19*math.sin(a),ZB+2.35,rg.uniform(.05,.20),.012,rg) for a in (.4,1.6,2.9,4.1,5.5)]
        x2,y2,n2,m2=noS(s,MV);rz=math.degrees(math.atan2(m2,n2))-90;Mq=T(x2,y2,ZB+1.55)@R('Z',rz)@R('X',90);torno(P,'latao',[(.19,-.01),(.245,-.01),(.245,.035),(.225,.05),(.19,.03),(.19,-.01)],30,Mq);torno(P,'geada',[(0,.02),(.19,.016)][::1] if 0 else [(.192,.012),(.12,.022),(0,.026)],24,Mq);[cil(P,'ferro',.012,.03,.052,6,Mq@T(.222*math.cos(a),.222*math.sin(a),0)) for a in (.785,2.356,3.927,5.498)];D['bocas'].append([round(x,3),round(y,3),round(ZB+2.34,3),round(x2,3),round(y2,3),round(ZB+1.55,3),round(rz,2)])
    for s,w in ((.7,1),(3.5,-1),(4.9,1),(5.0,-1),(9.7,1),(9.8,-1),(12.2,1),(13.6,-1),(4.95,-1)): x,y,nx,ny=noS(s,w*(MV-.05));tufo(P,x,y,piso(s),-nx*w,-ny*w,.5,9,rg.uniform(.2,.34),rg)
    for w,a,b,sd in ((-1,.2,1.4,31),(-1,3.8,5.5,32),(1,2.9,5.5,33),(1,9.3,10.15,34),(-1,9.3,10.15,35)): N=[noS(a+(b-a)*k/6,w*MV) for k in range(7)];N=N if w<0 else N[::-1];borda(P,[(q[0],q[1],ZB) for q in N],.55,.36,sd,corta=.15)
    for k in range(46): s=rg.uniform(.4,12.8);w=rg.uniform(-1.25,1.25);x,y,_,_=noS(s,w);pingente(P,x,y,teto(s)+MH+(MC-MH)*math.sqrt(1-(w/MV)**2)+.02,rg.choice((.08,.14,.2,.34,.5)),rg.uniform(.014,.032),rg)
    for s in (.92,9.9): x,y,nx,ny=noS(s,-MV+.02) if s<5 else noS(s,MV-.02);w=-1 if s<5 else 1;luminaria(P,P,x-nx*w*.08,y-ny*w*.08,ZB+2.0,(-nx*w,-ny*w),.95);L['M'].append(((x-nx*w*.42,y-ny*w*.42,ZB+1.95),8,.07,AMB if s<5 else FRIA))
    L['Mr'].append(((*noS(7.4)[:2],.5),5,.3,AZ))
    # ============================================================ D: camara de isolamento
    fd=[(ZD,ZD+.26,'vinho'),(ZD+.26,ZD+1.72,'tijolomenta'),(ZD+1.72,ZD+1.84,'vinho'),(ZD+1.84,ZD+3.0,'tijolomenta')];nd=72;A=arco(CDX,CDY,RD,0,360,nd);Lt=2*nd*RD*math.sin(math.pi/nd);S_=lambda g:Lt*(g%360)/360;hc=math.degrees(math.asin(1.5/RD));he=math.degrees(math.asin(1.1/RD));hp=math.degrees(math.asin(.8/RD))
    parede(P,A,fd,[(S_(90-hc),S_(90+hc),ZD,ZD+2.5),(S_(ENT-he),S_(ENT+he),ZD,ZD+2.2),(0,S_(hp),ZD,ZD+2.3),(S_(360-hp),Lt,ZD,ZD+2.3)],passo=99)
    for a,b in ((1.2,2.6),(2.6,4.0),(4.0,RD)):
        for k in range(36): g,h=k*10,k*10+10;quad(P,'gradegelo',(*pol(a,g),ZD),(*pol(b,g),ZD),(*pol(b,h),ZD),(*pol(a,h),ZD))
    DO=[(RD,ZD+3.0),(4.9,ZD+3.75),(4.0,ZD+4.35),(2.8,ZD+4.80),(1.4,ZD+5.0),(0,ZD+5.05)];torno(P,'tijolomenta',DO[::-1],48,T(CDX,CDY,0)) if 0 else None
    for (r0,z0),(r1,z1) in zip(DO,DO[1:]):   # cupula olhando para dentro
        for k in range(48):
            g,h=k*7.5,k*7.5+7.5;v=[(*pol(r0,h),z0),(*pol(r0,g),z0),(*pol(r1,g),z1),(*pol(r1,h),z1)];e=1.2;rm=3.;u=[(-h*rm/57.3/e,(RD-r0)/e),(-g*rm/57.3/e,(RD-r0)/e),(-g*rm/57.3/e,(RD-r1)/e),(-h*rm/57.3/e,(RD-r1)/e)]
            mv='vidro' if 1.3<r1<1.5 else 'tijolomenta'
            P.add(v,[(0,1,2,3)],[u],mv) if r1>0 else P.add(v[:3],[(0,1,2)],[u[:3]],'tijolomenta')
    torno(P,'granito',[(RD-.16,ZD+2.94),(RD+.02,ZD+2.94),(RD+.02,ZD+3.10),(RD-.16,ZD+3.10),(RD-.16,ZD+2.94)],60,T(CDX,CDY,0))
    for r_,z_ in ((2.8,ZD+4.80),(2.1,ZD+4.905),(1.4,ZD+5.0)): torno(P,'ferro',[(r_-.05,z_-.07),(r_+.05,z_-.07),(r_+.05,z_+.01),(r_-.05,z_+.01),(r_-.05,z_-.07)],48,T(CDX,CDY,0))
    for k in range(24):
        M=T(CDX,CDY,0)@R('Z',15*k)@T(1.4,0,ZD+5.0)@R('Y',math.degrees(math.atan2(.20,1.4)));caixa(P,'ferro',0,-.014,-.05,1.414,.014,.0,.003,1,M)
        for q in (1.4,2.1,2.8): pingente(P,*pol(q+rg.uniform(-.03,.03),15*k+rg.uniform(1,14)),ZD+4.94-.10*(q-1.4)-(.07 if q>2 else 0),rg.uniform(.06,.34),.014,rg)
    for k in range(8):   # costelas da cupula e pilastras
        g=22.5+45*k;M=T(CDX,CDY,0)@R('Z',g);N=[(r_-.07,z_-.07) for r_,z_ in DO[:-1]]
        for (a,b),(c,d),(e_,f_),(i,j_) in zip(DO,DO[1:-1],N,N[1:]):
            for s in (-1,1): v=[tuple(M@Vector(p)) for p in ((a,s*.11,b),(e_,s*.11,f_),(i,s*.11,j_),(c,s*.11,d))];quad(P,'granito',*(v if s<0 else v[::-1]))
            quad(P,'granito',*[tuple(M@Vector(p)) for p in ((e_,.11,f_),(e_,-.11,f_),(i,-.11,j_),(i,.11,j_))][::-1])
        if k not in (1,2): x,y=pol(RD,g);pilar(P,'granito',x,y,g-90,ZD,ZD+2.96,.30,.13)
    Mv=T(*pol(RD*math.cos(math.radians(he)),ENT),ZD)@R('Z',ENT-90);vao(P,Mv,2.2,2.2,5.9-RD*math.cos(math.radians(he))+.002);moldura(Mv,2.2,2.2);caixa(P,'madeira',-.9,-.16,2.36,.9,-.12,2.90,.01,1,Mv);PL(P,'art_placa_isolamento',*[tuple(Mv@Vector(v)) for v in ((-.86,-.163,2.39),(.86,-.163,2.39),(.86,-.163,2.87),(-.86,-.163,2.87))])
    # tanque de menta no meio, coberto de gelo
    M=T(CDX,CDY,0);torno(P,'zinco',[(1.22,ZD+.30),(1.25,ZD+.34),(1.25,ZD+2.55),(1.20,ZD+2.72),(.95,ZD+2.92),(.5,ZD+3.03),(0,ZD+3.05)],40,M);torno(P,'granito',[(0,ZD),(1.38,ZD),(1.38,ZD+.26),(1.34,ZD+.31),(1.2,ZD+.31)],40,M)
    for z in (.62,1.45,2.35): torno(P,'latao',[(1.245,ZD+z-.035),(1.285,ZD+z-.035),(1.285,ZD+z+.035),(1.245,ZD+z+.035),(1.245,ZD+z-.035)],40,M)
    for k in range(20): a=2*math.pi*k/20;[cil(P,'latao',.017,0,.02,6,M@T(1.283*math.cos(a),1.283*math.sin(a),ZD+z)@Vector((math.cos(a),math.sin(a),0)).to_track_quat('Z','Y').to_matrix().to_4x4()) for z in (.62,1.45,2.35)]
    canogelo(P,[(CDX,CDY,ZD+3.0),(CDX,CDY,ZD+5.07)],.13,90,n=12);[canogelo(P,[(CDX+.7*math.cos(a),CDY+.7*math.sin(a),ZD+2.9),(CDX+.7*math.cos(a),CDY+.7*math.sin(a),ZD+3.5),(CDX+3.15*math.cos(a),CDY+3.15*math.sin(a),ZD+3.8),(CDX+3.15*math.cos(a),CDY+3.15*math.sin(a),ZD+4.70)],.055,91+i,curva=.3) for i,a in enumerate((.9,2.6,4.6))]
    capa(P,CDX,CDY,ZD+2.86,1.16,1.16,.22,99,40,6);[tufo(P,CDX+1.2*math.cos(a),CDY+1.2*math.sin(a),ZD+2.66,math.cos(a),math.sin(a),.35,7,rg.uniform(.16,.30),rg) for a in [k*.57 for k in range(11)]]
    for k in range(40): a=2*math.pi*k/40+rg.uniform(-.05,.05);z=rg.choice((.585,1.415,2.315));pingente(P,CDX+1.285*math.cos(a),CDY+1.285*math.sin(a),ZD+z,rg.uniform(.05,.34),rg.uniform(.012,.024),rg)
    for g in range(0,360,40): x,y=pol(1.40,g+rg.uniform(-9,9));tufo(P,x,y,ZD,math.cos(math.radians(g)),math.sin(math.radians(g)),.5,8,rg.uniform(.18,.34),rg)
    COL.append([CDX,CDY,1.42]);Mk=M@R('Z',ENT);caixa(P,'vinho',1.22,-.24,ZD+1.0,1.36,.24,ZD+1.36,.02,2,Mk)
    for i,w in enumerate((-.12,.12)): Mg=Mk@T(1.36,w,ZD+1.18)@R('Y',90);torno(P,'latao',[(0,0),(.095,0),(.095,.03),(.082,.04),(.082,.016),(0,.016)],24,Mg);cil(P,'marfim',.081,.012,.018,22,Mg);caixa(P,'ferro',-.003,-.01,.020,.003,.068,.024,.001,1,Mg@R('Z',100+70*i));marcas(P,Mg,.081,.0175)
    # anel escuro: paineis acolchoados entre montantes, no lado leste
    G0,G1,rp=-56,50,3.35;ng=12
    for k in range(ng):
        a,b=G0+(G1-G0)*k/ng,G0+(G1-G0)*(k+1)/ng
        if k in (5,6,7): continue   # passagem para a porta do cafe
        for s in (1,-1):
            r_=rp+s*.05;v=[(*pol(r_,a),ZD+.06),(*pol(r_,b),ZD+.06),(*pol(r_,b),ZD+2.30),(*pol(r_,a),ZD+2.30)];quad(P,'manta',*(v if s>0 else v[::-1]))
        quad(P,'zinco',(*pol(rp-.07,a),ZD+2.33),(*pol(rp+.07,a),ZD+2.33),(*pol(rp+.07,b),ZD+2.33),(*pol(rp-.07,b),ZD+2.33));[quad(P,'zinco',*[(*pol(rp+s*.07,g),ZD+z) for g,z in ((a,2.24),(b,2.24),(b,2.33),(a,2.33))][::s]) for s in (1,-1)];[quad(P,'zinco',*[(*pol(rp+s*.07,g),ZD+z) for g,z in ((a,0),(b,0),(b,.10),(a,.10))][::s]) for s in (1,-1)]
        if k%2==0: [pingente(P,*pol(rp+rg.choice((-.07,.07)),a+(b-a)*t),ZD+2.25,rg.uniform(.04,.20),.012,rg) for t in (.2,.5,.8)]
    for k in [q for q in range(ng+1) if q not in (6,7)]: g=G0+(G1-G0)*k/ng;x,y=pol(rp,g);caixa(P,'ferro',-.05,-.05,ZD,.05,.05,ZD+2.38,.008,1,T(x,y,0)@R('Z',g));caixa(P,'ferro',-.10,-.10,ZD,.10,.10,ZD+.02,.005,1,T(x,y,0)@R('Z',g))
    P.solto=2
    for k in (1,4,8,11): g=G0+(G1-G0)*k/ng;tubo(P,'ferro',[(*pol(rp,g),ZD+2.36),(*pol(RD-.02,g),ZD+2.60)],.018,8)
    P.solto=0
    for k in (1,4,8,11): g=G0+(G1-G0)*k/ng;caixa(P,'ferro',-.07,-.015,-.07,.07,.01,.07,.006,1,T(*pol(RD,g),ZD+2.60)@R('Z',g-90))   # travas do painel na parede
    D['anel']=[G0,G1,rp,G0+(G1-G0)*5/ng,G0+(G1-G0)*8/ng]
    # cela: forro acolchoado, fundo redondo, rolo da manta na frente
    Cx,Cy=CDX,38.1;y0=CDY+RD*math.cos(math.radians(hc));pc=[(Cx+1.5,y0),(Cx+1.5,Cy)]+arco(Cx,Cy,1.5,0,180,12)[1:]+[(Cx-1.5,y0)];parede(P,pc,[(ZD,ZD+2.5,'manta')],passo=99);nx=12
    for k in range(nx):
        a,b=Cx-1.5+3*k/nx,Cx-1.5+3*(k+1)/nx;fy=lambda x:Cy+math.sqrt(max(0,2.25-(x-Cx)**2));gy=lambda x:CDY+math.sqrt(RD**2-(x-CDX)**2);quad(P,'gradegelo',(a,gy(a)-.02,ZD+.002),(b,gy(b)-.02,ZD+.002),(b,fy(b),ZD+.002),(a,fy(a),ZD+.002));quad(P,'manta',(a,fy(a),ZD+2.5),(b,fy(b),ZD+2.5),(b,36.95,ZD+2.5),(a,36.95,ZD+2.5))
    quad(P,'cacau',(Cx-1.5,36.95,ZD+2.5),(Cx+1.5,36.95,ZD+2.5),(Cx+1.5,36.95,ZD+5.2),(Cx-1.5,36.95,ZD+5.2));Mx=T(Cx,y0,ZD)
    for s in (-1,1): caixa(P,'ferro',s*1.5-.07,-.10,0,s*1.5+.07,.16,2.5,.012,2,Mx);caixa(P,'latao',s*1.44-.02,.30,0,s*1.44+.02,.40,2.5,.006,1,Mx);caixa(P,'latao',s*1.44-.02,.52,0,s*1.44+.02,.60,2.5,.006,1,Mx)
    caixa(P,'ferro',-1.62,-.10,2.5,1.62,.20,2.62,.015,2,Mx);torno(P,'manta',[(.17,-1.42),(.17,1.42)],22,Mx@T(0,-.02,2.86)@R('Y',90));[torno(P,'ferro',[(0,z-.02),(.24,z-.02),(.24,z+.02),(0,z+.02)],24,Mx@T(0,-.02,2.86)@R('Y',90)) for z in (-1.45,1.45)];[caixa(P,'ferro',s*1.56-.03,-.10,2.60,s*1.56+.03,.20,3.05,.008,1,Mx) for s in (-1,1)];P.une(K.corrente([(Cx+1.70,y0-.02,ZD+2.86),(Cx+1.70,y0-.10,ZD+1.35)],.010,.07))
    Q=Peca();ym=.46;Mq=T(0,0,1.50);furado(Q,'manta',T(0,0,1.50),2.84,.80,.20);[quad(Q,'manta',(-1.42,0,a),(1.42,0,a),(1.42,0,b),(-1.42,0,b)) for a,b in ((0,1.10),(1.90,2.5))];[quad(Q,'manta',(1.42,.05,a),(-1.42,.05,a),(-1.42,.05,b),(1.42,.05,b)) for a,b in ((0,1.10),(1.10,1.90),(1.90,2.5))] if 0 else None
    torno(Q,'latao',[(.19,-.02),(.25,-.02),(.25,.03),(.235,.045),(.19,.045),(.19,-.02)],30,T(0,0,1.5)@R('X',90));[cil(Q,'ferro',.011,.03,.05,6,T(.222*math.cos(a),0,1.5+.222*math.sin(a))@R('X',90)) for a in [k*math.pi/4 for k in range(8)]];caixa(Q,'borracha',-1.43,-.05,-.02,1.43,.05,.10,.02,2);caixa(Q,'latao',-1.43,-.03,2.44,1.43,.03,2.52,.01)
    for z in (.62,2.15): caixa(Q,'couro',-1.42,-.014,z-.05,1.42,.004,z+.05,.006)
    movel('mantaC',(Cx,y0+ym,ZD),Q);D['cela']=[Cx,round(y0,3),Cy]
    Ma=T(*pol(RD,62),ZD)@R('Z',62-90);caixa(P,'vinho',-.20,-.20,.78,.20,.02,1.34,.03,2,Ma);caixa(P,'latao',-.15,-.215,.84,.15,-.195,1.28,.006,1,Ma);Q=Peca();cil(Q,'latao',.045,-.05,.05,14,R('Y',90));caixa(Q,'latao',-.024,-.06,-.02,.024,-.025,.38,.008);cil(Q,'turquesa',.034,-.10,.10,14,T(0,-.045,.38)@R('Y',90),b=.016);c=Ma@Vector((0,-.24,1.0));movel('alavC',tuple(c),vira(Q,R('Z',62-90)));D['alavC']=[round(v,4) for v in c]+[62-90]
    P.solto=2;tubo(P,'ferro',[Ma@Vector((0,-.08,1.32)),Ma@Vector((0,-.08,2.86)),(Cx+1.56,y0-.02,ZD+2.86)],.018,8);P.solto=0;[caixa(P,'ferro',-.05,-.10,z-.012,.05,.02,z+.012,.004,1,Ma) for z in (1.7,2.4)]
    # quadro dos tres refletores, e os refletores
    gq=275;Ml=T(*pol(RD,gq),ZD)@R('Z',gq-90);caixa(P,'petroleo',-.62,-.20,.72,.62,.02,1.66,.05,3,Ml);caixa(P,'latao',-.55,-.215,.80,.55,-.195,1.58,.006,1,Ml);D['quadL']=[]
    for i,u in enumerate((-.34,0,.34)):
        cil(P,'ferro',.055,.20,.235,18,Ml@T(u,0,1.02)@R('X',90),b=.006);Q=Peca();caixa(Q,'vermelho',-.016,-.07,-.02,.016,0,.085,.006,2);cil(Q,'latao',.022,-.03,.03,10,R('Y',90));c=Ml@Vector((u,-.238,1.02));movel(f'chL{i+1}',tuple(c),vira(Q,R('Z',gq-90)));D['quadL'].append([round(v,4) for v in c]);torno(P,'latao',[(.095,-.004),(.115,-.004),(.115,.016),(.095,.016),(.095,-.004)],26,Ml@T(u,-.215,1.34)@R('X',90))
    for w in (-.45,.45): tubo(P,'zinco',[Ml@Vector((w,-.08,1.64)),Ml@Vector((w,-.08,2.90))],.020,8)
    D['quadR']=gq-90;D['ref']=[]
    def refletor(x,y,z,alvo,pe):
        """refletor de teatro: caneca com aletas, aro, vidro e garfo; pe de ferro no piso ou braco na parede"""
        d=(Vector(alvo)-Vector((x,y,z))).normalized();Mr=T(x,y,z)@d.to_track_quat('Z','Y').to_matrix().to_4x4();torno(P,'petroleo',[(0,-.30),(.10,-.30),(.15,-.24),(.17,-.05),(.20,.06),(.215,.075),(.20,.085),(.185,.06)],26,Mr);[torno(P,'ferro',[(.155,-.22+k*.04),(.19,-.22+k*.04),(.19,-.208+k*.04),(.155,-.208+k*.04),(.155,-.22+k*.04)],22,Mr) for k in range(4)];torno(P,'lampada',[(0,.03),(.185,.04)][::-1],24,Mr) if 0 else torno(P,'marfim',[(.186,.034),(.10,.046),(0,.05)],24,Mr)
        if pe=='chao':
            cil(P,'petroleo',.030,ZD+.14,z-.55,12,T(x,y,0),b=.004);cil(P,'ferro',.020,z-.58,z-.24,10,T(x,y,0));torno(P,'latao',[(.030,z-.58),(.044,z-.58),(.044,z-.52),(.022,z-.52)],12,T(x,y,0));torno(P,'petroleo',[(.0,ZD+.10),(.07,ZD+.10),(.07,ZD+.17),(.03,ZD+.24),(0,ZD+.24)],14,T(x,y,0))
            for a in (20,110,200,290): Mp_=T(x,y,ZD)@R('Z',a);caixa(P,'petroleo',.04,-.022,.10,.36,.022,.145,.010,2,Mp_);cil(P,'ferro',.010,.075,.11,8,Mp_@T(.34,0,0));[caixa(P,'ferro',.325,s_*.019-.003,.025,.355,s_*.019+.003,.082,.001,1,Mp_) for s_ in (-1,1)];cil(P,'borracha',.036,-.014,.014,16,Mp_@T(.34,0,.036)@R('X',90),b=.006)
            tubo(P,'borracha',[(x-.05*d.x,y-.05*d.y,z-.28),(x-.16*d.x,y-.16*d.y,z-.55),(x-.05*d.x,y-.05*d.y,ZD+.3),(x-.30,y+.25,ZD+.012),(x-.62,y+.30,ZD+.012)],.009,6,curva=.12);torno(P,'zinco',[(.19,.07),(.262,.155),(.268,.16),(.258,.162),(.18,.08)],30,Mr);tubo(P,'ferro',[(x-.2*d.y,y+.2*d.x,z),(x-.2*d.y,y+.2*d.x,z-.24),(x+.2*d.y,y-.2*d.x,z-.24),(x+.2*d.y,y-.2*d.x,z)],.012,6,curva=.05)
        f=Vector((x,y,z))+d*.10;ch=Vector((x,y,z))-Vector((0,0,.30 if pe=='chao' else .32));D['ref'].append([round(v,3) for v in (*f,*d)])
    refletor(Cx,39.25,ZD+2.12,(Cx,36.3,ZD+.2),'teto');caixa(P,'ferro',Cx-.04,39.20,ZD+2.25,Cx+.04,39.32,ZD+2.5,.006)
    x,y=pol(4.35,176);refletor(x,y,ZD+1.75,(*pol(2.6,150),ZD+.3),'chao');x,y=pol(RD-.45,-38);refletor(x,y,ZD+2.25,(*pol(4.3,10),ZD+.3),'parede');tubo(P,'ferro',[(x,y,ZD+2.25),(*pol(RD-.02,-38),ZD+2.45)],.022,8);COL.append([*pol(4.35,176),.34])
    # saida do cafe
    xe=CDX+RD*math.cos(math.radians(hp));Me=T(xe,CDY,ZD)@R('Z',-90);vao(P,Me,1.6,2.3,2.9,'tijolo');moldura(Me,1.6,2.3,'vinho',.14);[caixa(P,'petroleo',-.80,2.78,k*.33+.004,.80,2.86,k*.33+.322,.02,2,Me) for k in range(7)];[caixa(P,'ferro',sx*.55-.05,2.74,.1,sx*.55+.05,2.79,2.2,.01,1,Me) for sx in (-1,1)];P.une(K.sacos('cheio',5),T(xe+2.0,CDY+.42,ZD)@R('Z',95));P.une(K.latatampa('latao',.15,.26),T(xe+1.3,CDY-.58,ZD));[caixa(P,'madeira',-.80,q,2.12,.80,q+.12,2.30,.01,1,Me) for q in (.9,1.9)];P.solto=2;tubo(P,'vinho',[Me@Vector((.66,.05,1.95)),Me@Vector((.66,2.82,1.95))],.05,10);P.solto=0;[caixa(P,'ferro',.59,q,1.86,.81,q+.04,1.90,.004,1,Me) for q in (.6,1.6,2.4)];Q=Peca()
    for k in range(7): caixa(Q,'vinho',-.79,-.035,k*.327+.004,.79,.035,k*.327+.323,.02,2);[cil(Q,'latao',.013,.033,.046,6,T(w,0,k*.327+.16)@R('X',90)) for w in (-.70,.70)]
    leque(Q,'latao',.9,T(0,-.04,1.25)@R('X',90),esp=.022);movel('portaC',(xe+.16,CDY,ZD),vira(Q,R('Z',-90)));caixa(P,'madeira',-.75,-.12,2.50,.75,-.085,3.0,.01,1,Me);PL(P,'art_placa_cafe',*[tuple(Me@Vector(v)) for v in ((-.72,-.123,2.53),(.72,-.123,2.53),(.72,-.123,2.97),(-.72,-.123,2.97))]);L['Mr'].append(((xe+1.9,CDY-.2,ZD+1.7),9,.12,CAFE))
    gs=-14.5;Ms=T(*pol(RD,gs),ZD)@R('Z',gs-90);caixa(P,'vinho',-.20,-.14,.92,.20,.02,1.32,.03,2,Ms);caixa(P,'latao',-.15,-.155,.97,.15,-.135,1.27,.006,1,Ms);cil(P,'latao',.045,.15,.20,16,Ms@T(0,0,1.12)@R('X',90),b=.008);cil(P,'ferro',.016,.15,.225,4,Ms@T(0,0,1.12)@R('X',90));c=Ms@Vector((0,-.225,1.12));D['enc'].append([round(v,3) for v in c]+[gs-90]);tubo(P,'latao',[Ms@Vector((0,-.06,1.30)),Ms@Vector((0,-.06,2.66))],.022,8)
    # manivela da menta: a mesma peca em todos os encaixes. Eixo em -y, punho para fora
    Q=Peca();cil(Q,'ferro',.030,-.03,.06,12,R('X',90),b=.006);caixa(Q,'ferro',-.017,-.055,-.20,.017,-.030,.03,.008,2);cil(Q,'vermelho',.022,.05,.17,12,T(0,0,-.18)@R('X',90),b=.01);cil(Q,'latao',.012,.03,.18,8,T(0,0,-.18)@R('X',90));movel('mani',(125,31,1),Q)
    # mesinha da saida com a ficha e a chave de ventilacao (presas num bloco de gelo que o jogo desenha)
    gk=-27;Mk=T(*pol(RD-.36,gk),ZD)@R('Z',gk-90);caixa(P,'madeira',-.34,-.22,.74,.34,.24,.79,.008,2,Mk);[caixa(P,'madeira',sx*.29-.03,sy*.18-.03,0,sx*.29+.03,sy*.18+.03,.75,.006,1,Mk) for sx in (-1,1) for sy in (-1,1)];caixa(P,'madeira',-.28,-.19,.20,.28,.21,.225,.005,1,Mk);COL.append([*pol(RD-.36,gk),.36])
    Q=Peca();torno(Q,'latao',[(0,0),(.030,0),(.033,.002),(.033,.006),(.028,.005),(0,.005)],28,T(-.10,-.02,.002)@R('X',8));leque(Q,'latao',.046,T(-.10,-.028,.008)@R('X',8),esp=.0015);cil(Q,'latao',.010,0,.15,12,T(.02,-.03,.014)@R('Y',90)@R('Z',20));caixa(Q,'latao',.165,-.045,.0,.20,-.015,.028,.004);torno(Q,'latao',[(.030,-.005),(.040,-.005),(.040,.005),(.030,.005),(.030,-.005)],22,T(-.02,-.03,.014));caixa(Q,'vinho',-.06,.03,.001,.01,.065,.005,.002);tubo(Q,'cordao',[(-.02,.0,.014),(-.03,.02,.006),(-.025,.035,.005)],.003,5);c=Mk@Vector((0,0,.79));movel('premio',tuple(c),vira(Q,R('Z',gk-90)));D['premio']=[round(v,3) for v in c]
    # o que sobrou: prateleira, engradados, cadeira virada para a sala, sacos
    poe(K.prateleira(1.3,.42,1.95,5),*pol(4.98,148),148-90,ZD);COL.append([*pol(4.98,148),.55]);Mp=T(*pol(4.98,148),ZD)@R('Z',148-90);[fresh(P,*(Mp@Vector((u,0,z_))),148-90+a) for u,z_,a in ()];poe(K.engradado(.62,.5,.5,6),*pol(4.7,204),20,ZD);COL.append([*pol(4.7,204),.42]);capa(P,*pol(4.7,204),ZD+.49,.27,.2,.10,95);poe(K.cadeira(5),*pol(4.85,167),167+90,ZD);COL.append([*pol(4.85,167),.30])
    for k,(g,a) in enumerate(((195,0),)): x,y=pol(4.95,g-3.5);fresh(P,x,y,ZD,g+a) if 0 else None
    poe(K.latatampa('zinco',.17,.32),*pol(4.9,112),0,ZD);COL.append([*pol(4.9,112),.2])
    tubo(P,'turquesa',[(*pol(RD+.02,111),ZD+2.72)]+[(*pol(RD-.14,g),ZD+2.72) for g in range(112,226,6)]+[(*pol(RD+.02,227),ZD+2.72)],.05,10,curva=.05,seg=1);canogelo(P,[(*pol(RD+.02,111),ZD+2.50)]+[(*pol(RD-.15,g),ZD+2.50) for g in range(112,226,6)]+[(*pol(RD+.02,227),ZD+2.50)],.048,96,curva=.05);[caixa(P,'ferro',-.02,-.24,2.41,.02,.02,2.44,.004,1,T(*pol(RD,g),ZD)@R('Z',g-90)) for g in (120,150,180,210)];[caixa(P,'ferro',-.02,-.22,2.64,.02,.02,2.665,.004,1,T(*pol(RD,g),ZD)@R('Z',g-90)) for g in (120,150,180,210)]
    for k in range(34): g=rg.uniform(113,226);pingente(P,*pol(RD-.15,g),ZD+2.47,rg.uniform(.05,.42),rg.uniform(.011,.024),rg)
    for a,b,sd in ((112,224,41),(252,352,42),(9,56,43)): borda(P,[(*pol(RD,a+(b-a)*k/30),ZD) for k in range(31)],.55,.36,sd)
    for g in (116,133,166,190,218,254,266,290,318,338,12,30,45,70,109): tufo(P,*pol(RD-.06,g),ZD,-math.cos(math.radians(g)),-math.sin(math.radians(g)),.5,9,rg.uniform(.2,.42),rg)
    for k in range(26): g=rg.uniform(0,360);r_=rg.uniform(1.2,4.8);z=ZD+3.0+(5.05-3.0)*math.sqrt(max(0,1-(r_/RD)**2))*.96;pingente(P,*pol(r_,g),z+.03,rg.uniform(.12,.55),rg.uniform(.018,.036),rg)
    for w,y in ((-1.3,37.4),(1.3,38.4),(-.7,39.3)): tufo(P,Cx+w,y,ZD,-w*.5,-.5,.6,9,.3,rg)
    L['Mr']+=[((*pol(3.9,160),ZD+3.3),7,.3,AZ),((*pol(3.6,235),ZD+2.9),4,.25,AZ),((*pol(4.4,-28),ZD+2.9),1.8,.2,AZ),*[((*pol(2.15,g),ZD+4.35),3.6,.35,LUA) for g in (30,120,210,300)]];luminaria(P,P,*pol(RD-.02,228),ZD+2.45,(-math.cos(math.radians(228)),-math.sin(math.radians(228))),.9) if 0 else None
    D['corneta']=[]
    for x,y,z,dx,dy,wx,wy in ((127.72,37.72,2.45,-.7,-.6,128.13,38.13),(121.55,28.1,1.35,.4,-.8,121.55,28.62),(*pol(5.02,224),ZD+2.62,.7,.6,*pol(RD,224))): corneta(P,x,y,z,(dx,dy,-.35),.85);P.solto=2;tubo(P,'latao',[(wx,wy,z+.04),(x,y,z)],.026,8);P.solto=0;caixa(P,'ferro',wx-.06,wy-.06,z-.04,wx+.06,wy+.06,z+.12,.01);D['corneta'].append([round(x,2),round(y,2),round(z,2)])
    Mi=Ml@T(.80,0,1.18);caixa(P,'madeira',-.13,-.03,-.18,.13,.02,.20,.008,1,Mi);PL(P,'art_doc_isola',*[tuple(Mi@Vector(v)) for v in ((-.105,-.032,-.145),(.105,-.032,-.145),(.105,-.032,.145),(-.105,-.032,.145))]);D['docI']=[round(v,3) for v in Mi@Vector((0,-.05,0))]
    json.dump(dict(col=[[round(v,3) for v in c] for c in COL],cam=[[round(v,4) for v in c] for c in CV],fosso=FOSSO,escada=ESCADA,gelo=GELOS,**D),open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../jogo/assets/modelos/M_col.json'),'w'));O['M']=(P,(0,0,0));return O,L
