"""Telefone de mesa de 1930, peca por peca: pe oval, pescoco, berco, pinos do gancho (garfo), mostrador fixo, roda de dez furos (disco), batente e monofone (fone).
O disco gira no proprio eixo z local; furo do 1 em A1 graus, 30 graus entre furos, batente em BAT."""
import math
from geo import *
A1,BAT,RF,RR=55,-5,.0320,.0425     # graus, graus, raio dos furos, raio da roda
X0,Y0,Z0,GZ=7.35,12.72,1.05,14
DT=(0,-.058,.066);INC=52           # centro e inclinacao do mostrador
def pol(r,a): a=math.radians(a);return r*math.cos(a),r*math.sin(a)
def roda(Q,mat,z0,z1,rh=.0078,ri=.0145,n=14):
    """disco com dez furos de verdade: cada gomo de 30 graus e costurado do furo ate a borda"""
    def gomo(a0,a1,furo):
        m=12;esp=(a1-a0)/m
        if not furo:
            for k in range(m):
                p=[pol(ri,a0+k*esp),pol(RR,a0+k*esp),pol(RR,a0+(k+1)*esp),pol(ri,a0+(k+1)*esp)];v=[(*q,z1) for q in p];Q.add(v,[(0,1,2,3)],[uvcaixa(v,(0,1,2,3),mat)],mat)
            return
        c=(a0+a1)/2;cx,cy=pol(RF,c);N=24;fo=[]
        an=[c+360*k/N for k in range(N)]
        for g in (a0,a1):
            for R_ in (ri,RR): x,y=pol(R_-(1e-5 if R_==RR else -1e-5),g);an.append(math.degrees(math.atan2(y-cy,x-cx)))
        an=sorted((q-c)%360+c for q in an);N=len(an)
        for k in range(N):      # raio do centro do furo ate a fronteira do gomo, passando pelos cantos
            a=math.radians(an[k]);dx,dy=math.cos(a),math.sin(a);lo,hi=rh,.06
            for _ in range(24):
                s=(lo+hi)/2;x,y=cx+dx*s,cy+dy*s;R_=math.hypot(x,y);g=math.degrees(math.atan2(y,x))-c;g=(g+180)%360-180
                if ri<R_<RR and abs(g)<(a1-a0)/2: lo=s
                else: hi=s
            fo.append((cx+dx*lo,cy+dy*lo,cx+dx*rh,cy+dy*rh,cx+dx*(rh+.0009),cy+dy*(rh+.0009)))
        for k in range(N):
            A,B=fo[k],fo[(k+1)%N]
            for v in ([(A[4],A[5],z1),(A[0],A[1],z1),(B[0],B[1],z1),(B[4],B[5],z1)],[(A[2],A[3],z1-.0007),(A[4],A[5],z1),(B[4],B[5],z1),(B[2],B[3],z1-.0007)],[(A[2],A[3],z0),(A[2],A[3],z1-.0007),(B[2],B[3],z1-.0007),(B[2],B[3],z0)]): Q.add(v,[(0,1,2,3)],[uvcaixa(v,(0,1,2,3),mat)],mat)
    for i in range(10): gomo(A1+30*i-15,A1+30*i+15,True)
    gomo(A1+285,A1+345,False)
def monta(O_,movel,yb):
    M=T(X0,Y0,Z0)@R('Z',GZ)
    torno(O_,'borracha',[(0,0),(.078,0),(.081,.003),(.081,.008),(.076,.012),(.070,.014),(.066,.020),(.050,.032),(.037,.046),(.030,.066),(.027,.092),(.028,.108),(.033,.118),(.030,.123),(0,.124)],40,M@S(1.28,1,1))
    torno(O_,'latao',[(.0815,.0035),(.0828,.0045),(.0828,.0068),(.0815,.0078)],40,M@S(1.28,1,1))
    D=M@T(*DT)@R('X',INC)
    torno(O_,'borracha',[(0,-.040),(.030,-.040),(.040,-.030),(.0485,-.012),(.0495,-.002),(.0490,.0015),(.0462,.0020),(.0460,-.0005),(0,-.0005)],40,D)
    n=40;v=[(*pol(.0461,360*k/n),0) for k in range(n)];O_.add(v,[tuple(range(n))],[[(.5+.5*x/.0461,.5+.5*y/.0461) for x,y,_ in v]],'art_mostrador',D)
    # batente: nasce no aro e dobra por cima da roda
    b0,b1,b2=pol(.0478,BAT),pol(.0455,BAT),pol(.0268,BAT+1);tubo(O_,'latao',[tuple(D@Vector(p)) for p in ((*b0,-.001),(*b0,.0086),(*b2,.0088))],.0021,8,curva=.002)
    cil(O_,'latao',.0042,.0008,.0032,12,D@T(*b0,0))
    # berco: dois U que seguram o monofone
    for s in (-1,1):
        tubo(O_,'borracha',[tuple(M@Vector(p)) for p in ((s*.015,0,.112),(s*.046,0,.128),(s*.046,0,.138))],.0068,10,curva=.008)
        tubo(O_,'borracha',[tuple(M@Vector(p)) for p in ((s*.046,-.024,.168),(s*.046,-.019,.1400),(s*.046,.019,.1400),(s*.046,.024,.168))],.0052,10,curva=.010)
    # pinos: descem com o peso do fone e sobem quando ele sai (curso 7 mm)
    G=Peca();R_=R('Z',GZ)
    for s in (-1,1): cil(G,'latao',.0042,-.030,.0,12,R_@T(s*.026,0,0),b=.0012)
    p=(X0,Y0+yb(X0)-12.3,Z0+.1455);movel('garfo',p,G)
    # roda do disco
    Q=Peca();roda(Q,'borracha',.0018,.0052);torno(Q,'borracha',[(RR-.0002,.0018),(RR+.0010,.0026),(RR+.0010,.0044),(RR-.0002,.0052)],40)
    torno(Q,'latao',[(.0158,.0050),(.0152,.0066),(.0132,.0070),(.0128,.0062)],28);n=28;v=[(*pol(.0130,360*k/n),.0063) for k in range(n)];Q.add(v,[tuple(range(n))],[[(.5+.5*x/.013,.5+.5*y/.013) for x,y,_ in v]],'art_cartao')
    c=D@Vector((0,0,0));K=R_@R('X',INC);Q.v=[tuple(K@Vector(v)) for v in Q.v];movel('disco',(c.x,c.y+yb(X0)-12.3,c.z),Q)   # ja inclinado; no jogo gira em torno da normal
    # monofone: pega oval, capsula do ouvido e bocal com grade
    Q=Peca();tubo(Q,'borracha',[tuple(R_@Vector(v)) for v in ((-.086,0,.006),(-.052,0,.0155),(.052,0,.0155),(.086,0,.006))],.0108,16,curva=.03)
    for s in (-1,1):
        K=R_@T(s*.090,0,0)@R('Y',-s*9)
        torno(Q,'borracha',[(0,-.036),(.019,-.036),(.0275,-.032),(.0305,-.022),(.0285,-.010),(.0195,.006),(.0120,.013),(0,.015)],28,K);torno(Q,'latao',[(.0290,-.0262),(.0312,-.0242),(.0312,-.0212),(.0290,-.0192)],28,K)
        for k in range(7): x,y=(0,0) if k==6 else pol(.0095,60*k);cil(Q,'ferro',.0021,-.0368,-.0355,8,K@T(x,y,0))
    cil(Q,'borracha',.0052,-.016,.0,10,R_@T(-.090,-.026,-.004)@R('X',60))
    movel('fone',(X0,Y0+yb(X0)-12.3,Z0+.1455),Q)
    # fio de pano: sai por tras, entra no balcao por um passa-fio de latao
    tubo(O_,'cordao',[tuple(M@Vector(v)) for v in ((.0,.074,.012),(.03,.115,.0045),(.10,.135,.0045),(.155,.105,.0045),(.165,.085,-.004))],.0038,8,curva=.03)
    torno(O_,'latao',[(.0055,-.002),(.0055,.0030),(.0100,.0034),(.0135,.0012),(.0135,0)],20,M@T(.165,.087,0))
