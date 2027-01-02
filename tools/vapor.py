"""Duas salas no corredor, antes da peneira. D = casa da caldeira (norte, piso rebaixado, teto em abobada). E = torrefacao e chaves (sul, cantos redondos)."""
import math,random
from geo import *
AMB=(1,.72,.42);FOGO=(1,.30,.06)
PL=lambda P,m,a,b,c,d:quad(P,m,a,b,c,d,[(0,0),(1,0),(1,1),(0,1)])
def volante(P,R0=.24,r=.03,mat='vermelho'):
    """roda com eixo Z local do blender virado para o sul (-y)"""
    M=R('X',90);n=40;torno(P,mat,[(R0+r*math.cos(2*math.pi*k/10),r*math.sin(2*math.pi*k/10)) for k in range(11)],n,M)
    for a in range(5): caixa(P,mat,.03,-.014,-.011,R0-.008,.014,.011,.005,1,M@R('Z',a*72+18))
    cil(P,'latao',.05,-.05,.035,16,M,b=.01)
def moldura(P,x0,x1,ya,yb,h):
    """batente de azulejo que atravessa a parede, do corredor ate a sala"""
    for x in (x0,x1): caixa(P,'azulvinho',x-.10,ya,-.0,x+.10,yb,h+.1,.03,2)
    caixa(P,'azulvinho',x0-.099,ya+.001,h-.02,x1+.099,yb-.001,h+.2,.03,2);quad(P,'terracreme',(x0,ya,.003),(x1,ya,.003),(x1,yb,.003),(x0,yb,.003))
def rasgo(P,mat,x0,x1,y,z,r,cx,comp=.085,ab=52,seed=4,na=44,nu=46):
    """trecho de cano deitado em x que estourou por baixo: a chapa falta no meio e as beiradas abriram para fora em linguas tortas"""
    import numpy as np
    rg=np.random.RandomState(seed);ph=rg.rand(6)*6.28;V={};E={}
    for i in range(nu+1):
        for j in range(na):
            u=x0+(x1-x0)*i/nu;a=math.pi*2*j/na;b=(a+math.pi)%(2*math.pi)-math.pi;p=(u-cx)/comp+.25*math.sin(b*5+ph[5]);q=b/math.radians(ab);t=math.atan2(q,p);e=math.hypot(p,q)
            lim=1+.22*math.sin(3*t+ph[0])+.16*math.sin(5*t+ph[1]);e/=lim;l=max(0,1.28-e);l=l*l*(.055+.035*math.sin(4*t+ph[2])+.02*math.sin(9*t+ph[3]));R_=r+min(l,.05);d=.4*l*(1 if p>0 else -1)
            V[i,j]=(u+d,y+R_*math.sin(a),z-R_*math.cos(a));E[i,j]=(e,t)
    for i in range(nu):
        for j in range(na):
            k=(j+1)%na;e,t=E[i,j];
            if e<.50+.34*(math.sin(7*t+ph[4])>.1)+.10*math.sin(13*t): continue
            g=[V[i,j],V[i+1,j],V[i+1,k],V[i,k]];m='ferrugem' if e<1.9+.5*math.sin(6*t) else mat
            n_=(Vector(g[1])-Vector(g[0])).cross(Vector(g[3])-Vector(g[0]));c=Vector(g[0])-Vector((g[0][0],y,z));h=g if n_.dot(c)>0 else g[::-1];quad(P,m,*h)
            if e<3: h2=[(a_,y+(b_-y)*(1-.0022/r),z+(c_-z)*(1-.0022/r)) for a_,b_,c_ in h[::-1]];quad(P,'ferrugem',*h2)
def sala_D():
    rg=random.Random(5);O={};P=Peca();L={'D':[],'Dr':[]};X0,X1,Y0,Y1=18.6,25.5,9.8,15.8;ZP=-.75;ZV=3.0;movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos))
    fx=[(ZP,0,'tijolo'),(0,.32,'azulvinho'),(.32,1.6,'azulejo'),(1.6,1.82,'azulvinho'),(1.82,ZV,'tijolo')]
    parede(P,[(X1,Y1),(X0,Y1)],fx);parede(P,[(X0,Y1),(X0,Y0)],fx);parede(P,[(X1,Y0),(X1,Y1)],fx);parede(P,[(X0,Y0),(X1,Y0)],fx[1:],[(22.45-X0,23.6-X0,0,2.3)])
    # abobada
    n=14;A=[(Y0+3-3*math.cos(math.pi*k/n),ZV+1.25*math.sin(math.pi*k/n)) for k in range(n+1)];s=[0]
    for k in range(n): s.append(s[-1]+math.dist(A[k],A[k+1]))
    for k in range(n):
        (ya,za),(yb,zb)=A[k],A[k+1]
        for i in range(4):
            a,b=X0+i*(X1-X0)/4,X0+(i+1)*(X1-X0)/4;e=ESC['tijolo'];quad(P,'tijolo',(a,yb,zb),(b,yb,zb),(b,ya,za),(a,ya,za),[(a/e,s[k+1]/e),(b/e,s[k+1]/e),(b/e,s[k]/e),(a/e,s[k]/e)])
    for x,inv in ((X0,0),(X1,1)):
        for k in range(n):
            f=[(x,A[k][0],ZV),(x,A[k+1][0],ZV),(x,*A[k+1]),(x,*A[k])];f=f if inv==0 else f[::-1];g=[p for i,p in enumerate(f) if p not in f[:i]];P.add(g,[tuple(range(len(g)))],[uvcaixa(g,tuple(range(len(g))),'tijolo')],'tijolo')
    for x in (X0+.12,X0+2.3,X0+4.6,X1-.12): tubo(P,'vinho',[(x,y,z-.05) for y,z in A],.055,8,curva=.02,seg=1)
    # pisos, degraus, borda
    for i in range(4):
        a,b=X0+i*(X1-X0)/4,X0+(i+1)*(X1-X0)/4;quad(P,'terrazzo',(a,Y0,0),(b,Y0,0),(b,11.5,0),(a,11.5,0))
        for c,d in ((11.5,13.6),(13.6,Y1)): quad(P,'concreto',(a,c,ZP),(b,c,ZP),(b,d,ZP),(a,d,ZP))
    for a,b in ((X0,22.3),(23.8,X1)): quad(P,'azulvinho',(b,11.5,ZP),(a,11.5,ZP),(a,11.5,0),(b,11.5,0));caixa(P,'latao',a,11.44,-.03,b,11.53,.012,.008)
    for k in range(2): caixa(P,'granito',22.3,11.48,ZP,23.8,11.5+.34*(k+1),-.25*(k+1),.015,2)
    caixa(P,'latao',22.3,11.44,-.03,23.8,11.53,.010,.006)
    for a,b in ((X0+.05,22.3),(23.8,X1-.05)): grade(P,'latao',a,11.44,b,11.44,0,1.0)
    for x in (22.3,23.8): tubo(P,'latao',[(x,11.44,0),(x,11.44,1.0),(x,12.7,.2),(x,12.7,ZP)],.022,8);tubo(P,'latao',[(x,11.44,.55),(x,12.715,-.26)],.014,8);[torno(P,'latao',[(0,0),(.05,0),(.05,.008),(.03,.02),(.022,.03)],16,T(x,y_,z_)) for y_,z_ in ((11.44,0),(12.7,ZP))]
    moldura(P,22.45,23.6,9.415,9.92,2.3);caixa(P,'madeira',22.48,9.40,2.44,23.57,9.49,2.80,.012,2);PL(P,'art_placa_caldeira',(22.50,9.396,2.455),(23.55,9.396,2.455),(23.55,9.396,2.785),(22.50,9.396,2.785))
    # caldeira deitada
    cx,cy,cz,r=21.0,14.1,.45,.92;M=T(cx,cy,cz)@R('Y',90)
    torno(P,'petroleo',[(0,-1.72),(.45,-1.70),(.78,-1.60),(r,-1.42),(r,1.42),(.86,1.5),(.84,1.56),(0,1.56)],40,M)
    for z in (-1.38,-.7,0,.7,1.36):
        torno(P,'ferro',[(r,z-.06),(r+.022,z-.05),(r+.022,z+.05),(r,z+.06)],40,M)
        for k in range(20): cil(P,'latao',.017,r+.015,r+.035,6,M@T(0,0,z)@R('Z',k*18)@R('Y',90))
    for x in (-1.05,1.05): caixa(P,'tijolo',cx+x-.25,cy-.72,ZP,cx+x+.25,cy+.72,cz-.62,.02)
    # boca da fornalha
    torno(P,'ferro',[(.0,1.57),(.52,1.57),(.56,1.60),(.56,1.66),(.50,1.69),(.44,1.66),(0,1.66)],30,M);caixa(P,'latao',cx+1.66,cy+.42,cz-.2,cx+1.74,cy+.58,cz-.1,.01);caixa(P,'latao',cx+1.66,cy+.42,cz+.1,cx+1.74,cy+.58,cz+.2,.01)
    for k in range(5): caixa(P,'lampada',cx+1.655,cy-.24+k*.1,cz-.18,cx+1.672,cy-.24+k*.1+.05,cz+.04,.004)
    tubo(P,'latao',[(cx+1.68,cy-.44,cz-.08),(cx+1.80,cy-.44,cz-.08),(cx+1.80,cy-.44,cz+.16),(cx+1.68,cy-.44,cz+.16)],.016,8);leque(P,'latao',.62,M@T(-.58,0,1.58)@R('Z',90),esp=.02)
    L['Dr'].append(((cx+1.95,cy,cz-.15),16,.10,FOGO));L['Dr']+=[((23.6,7.4,2.45),9,.06,(1,.66,.34)),((20.5,7.4,2.45),9,.06,(1,.66,.34))];monte(P,'cacau',23.1,14.0,.55,.09,3,22,6,ZP)
    # chamine e canos ate os registros
    tubo(P,'ferro',[(cx-.9,cy,cz+.8),(cx-.9,cy,4.22)],.19,16);torno(P,'ferro',[(.19,3.93),(.25,3.95),(.30,4.06),(.31,4.2)],24,T(cx-.9,cy,0));flange(P,'ferro',(cx-.9,cy,1.5),(0,0,1),.26);torno(P,'petroleo',[(0,0),(.34,0),(.34,.3),(.2,.46),(0,.48)],24,T(cx+.35,cy,cz+r-.05))
    tubo(P,'vinho',[(cx+.35,cy,cz+1.3),(cx+.35,cy,2.35),(cx+.35,15.62,2.35),(X1,15.62,2.35)],.075,12,curva=.2)
    for i,x in enumerate((23.35,24.15,24.95)):
        tubo(P,'vinho',[(x,15.62,2.35),(x,15.62,ZP+.03)],.055,12)
        for z in (1.78,.0): flange(P,'ferro',(x,15.62,z),(0,0,1),.095,.04)
        torno(P,'latao',[(0,-.11),(.085,-.11),(.11,-.05),(.11,.05),(.085,.11),(0,.11)],18,T(x,15.62,.42));cil(P,'latao',.035,0,.30,12,T(x,15.62,.42)@R('X',90))
        Q=Peca();volante(Q);movel(f'valv{i+1}',(x,15.30,.42),Q)
        # manometro
        tubo(P,'latao',[(x,15.60,1.12),(x,15.50,1.12)],.02,8);torno(P,'latao',[(0,0),(.20,0),(.215,.02),(.215,.075),(.20,.09),(.185,.085),(.185,.05),(0,.05)],34,T(x,15.52,1.12)@R('X',90))
        d=.182;vs=[(x+d*math.cos(2*math.pi*k/28),15.468,1.12+d*math.sin(2*math.pi*k/28)) for k in range(28)];P.add(vs,[tuple(range(28))],[[(.5+.5*math.cos(2*math.pi*k/28),.5+.5*math.sin(2*math.pi*k/28)) for k in range(28)]],'art_relogio')
        Q=Peca();caixa(Q,'ferro',-.005,-.004,-.035,.005,.004,.118,.002);cil(Q,'latao',.016,-.008,.008,12,R('X',90));movel(f'agu{i+1}',(x,15.457,1.12),Q)
    # bancada da folha, ferramentas, carvao
    caixa(P,'madeira',18.75,9.95,.80,20.3,10.6,.85,.012)
    for x in (18.85,20.2):
        for y in (10.02,10.53): caixa(P,'madeira',x-.035,y-.035,0,x+.035,y+.035,.8,.008)
    torno(P,'petroleo',[(0,0),(.05,0),(.055,.09),(.05,.095),(.045,.02),(0,.015)],16,T(20.0,10.3,.85));torno(P,'latao',[(0,0),(.09,0),(.10,.02),(.06,.05),(.05,.17),(.07,.19),(.07,.26),(.02,.30),(0,.30)],20,T(18.98,10.22,.85))
    for k in range(4): caixa(P,rg.choice(['vinho','marfim','madeira']),0,0,0,.2,.14,.035,.004,1,T(18.9,10.36,.85+k*.036)@R('Z',rg.uniform(-14,14)))
    for k in range(26): pedra(P,'ferro',24.9+rg.uniform(-.38,.38),12.4+rg.uniform(-.5,.5),ZP+.06+rg.random()*.16,.17,.15,.13,100+k,10)
    tubo(P,'madeira',[(25.36,13.5,ZP+.05),(25.42,13.5,.75)],.018,8);caixa(P,'ferro',25.2,13.38,ZP,25.38,13.62,ZP+.3,.01)
    for x,y in ((19.0,12.1),(19.65,12.0)): torno(P,'vinho',[(0,0),(.27,0),(.285,.02),(.27,.05),(.27,.29),(.285,.31),(.27,.33),(.27,.58),(.285,.6),(.27,.62),(.27,.82),(0,.82)],20,T(x,y,ZP))
    for k,(r_,m) in enumerate(((.07,'turquesa'),(.045,'latao'))): tubo(P,m,[(18.75,10.1+k*.22,2.75),(25.35,10.1+k*.22,2.75)],r_,10)
    corneta(P,25.25,10.3,2.45,(-.8,.5,-.25),.75);PL(P,'art_cartaz_cafe',(25.485,11.05,.95),(25.485,10.15,.95),(25.485,10.15,2.15),(25.485,11.05,2.15))
    for x,y in ((20.6,10.7),(24.2,13.6)): zt=ZV+1.25*math.sqrt(1-((y-Y0-3)/3)**2);cone_ind(P,P,x,y,2.75,zt+.01,.95);torno(P,'ferro',[(0,-.03),(.03,-.03),(.06,-.012),(.065,.02)],16,T(x,y,zt));L['D'].append(((x,y,2.64),26,.08,AMB))
    luminaria(P,P,18.6,13.0,1.9,(1,0));L['D'].append(((18.86,13.0,1.88),9,.05,AMB))
    O['D']=(P,(0,0,0));return O,L
def sala_E():
    rg=random.Random(9);O={};P=Peca();L={'E':[],'Er':[]};X0,X1,Y0,Y1=18.6,25.5,.2,6.2;H=3.3;movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos))
    fx=[(0,.32,'azulvinho'),(.32,1.6,'azulejo'),(1.6,1.82,'azulvinho'),(1.82,H,'reboco')];c=1.3
    arc=lambda x,y,a:[(x+c*math.cos(math.radians(a+90*k/8)),y+c*math.sin(math.radians(a+90*k/8))) for k in range(9)]
    parede(P,[(X0,Y1)]+arc(X0+c,Y0+c,180)+arc(X1-c,Y0+c,270)+[(X1,Y1)],fx);parede(P,[(X1,Y1),(X0,Y1)],fx,[(X1-20.6,X1-19.4,0,2.3)])
    for i in range(4):
        for k in range(3): a,b,y=X0+i*1.725,X0+(i+1)*1.725,Y0+k*2;quad(P,'pisoxadrez',(a,y,0),(b,y,0),(b,y+2,0),(a,y+2,0));quad(P,'concreto',(a,y+2,H),(b,y+2,H),(b,y,H),(a,y,H))
    for x in (20.3,22.6,24.6): caixa(P,'vinho',x-.08,Y0,H-.24,x+.08,Y1,H,.015,1,None,('z+',))
    moldura(P,19.4,20.6,6.08,6.585,2.3);PL(P,'art_placa_torra',(20.5,6.525,2.53),(19.5,6.525,2.53),(19.5,6.525,2.855),(20.5,6.525,2.855))
    # cano rachado em cima da porta
    tubo(P,'vinho',[(18.62,6.40,2.915),(18.62,6.66,2.915),(19.96,6.66,2.915)],.045,22,curva=.09,tampa=False);tubo(P,'vinho',[(20.30,6.66,2.915),(21.4,6.66,2.915),(21.4,6.40,2.915)],.045,22,curva=.09,tampa=False);flange(P,'ferro',(19.86,6.66,2.915),(1,0,0),.075,.06);rasgo(P,'vinho',19.95,20.31,6.66,2.915,.045,20.12)
    for x in (18.62,21.4): flange(P,'ferro',(x,6.515,2.915),(0,1,0),.075,.03)
    # torrador: tambor deitado, fornalha embaixo
    tx,ty,tz=23.4,5.05,1.45;Q=Peca();torno(Q,'petroleo',[(0,-.95),(.55,-.95),(.72,-.84),(.74,-.8),(.74,.8),(.72,.84),(.55,.95),(0,.95)],36,R('Y',90))
    for z in (-.78,-.26,.26,.78): torno(Q,'latao',[(.74,z-.03),(.762,z-.03),(.762,z+.03),(.74,z+.03)],36,R('Y',90))
    for k in range(6): caixa(Q,'ferro',-.76,-.02,.735,.76,.02,.765,.006,1,R('X',k*60+30))
    for s in (-1,1): cil(Q,'ferro',.09,s*.94 if s>0 else -1.12,1.12 if s>0 else -.94,16,R('Y',90))
    movel('tambor',(tx,ty,tz),Q)
    for s in (-1,1): caixa(P,'vinho',tx+s*1.06-.09,ty-.55,0,tx+s*1.06+.09,ty+.55,tz+.14,.04,2);torno(P,'latao',[(0,-.10),(.16,-.10),(.18,0),(.16,.10),(0,.10)],22,T(tx+s*1.06,ty,tz)@R('Y',90))
    caixa(P,'tijolo',tx-.96,ty-.5,0,tx+.96,ty+.9,.52,.02);caixa(P,'ferro',tx-.8,ty-1.02,.62,tx+.8,ty-.42,.66,.01)
    for a in (-.8,.78): caixa(P,'ferro',tx+a,ty-1.02,.62,tx+a+.02,ty-.42,.78,.004)
    caixa(P,'ferro',tx-.8,ty-1.03,.62,tx+.8,ty-1.01,.78,.004);monte(P,'cacau',tx+.1,ty-.72,.27,.06,8,18,5,.66)
    for a in (-.7,.7): caixa(P,'ferro',tx+a-.025,ty-.98,0,tx+a+.025,ty-.93,.63,.005)
    torno(P,'petroleo',[(.16,0),(.5,.5),(.52,.5),(.52,.55),(.16,.55)][:4],24,T(tx+.35,ty,tz+.82));tubo(P,'ferro',[(tx-.55,5.9,.5),(tx-.55,5.95,3.2)],.12,14)
    # redutor com a roda
    caixa(P,'vinho',21.45,5.72,0,22.05,6.2,1.62,.05,3);leque(P,'latao',.34,T(21.75,5.715,1.45)@R('X',90),esp=.012);Q=Peca();volante(Q,.27);movel('rodat',(21.75,5.50,1.08),Q);cil(P,'latao',.04,0,.22,14,T(21.75,5.72,1.08)@R('X',90));tubo(P,'ferro',[(22.0,5.95,1.3),(22.4,5.95,1.3),(22.4,5.3,1.45)],.04,10)
    # quadro de chaves
    caixa(P,'vinho',18.58,1.25,.72,18.74,4.35,2.35,.04,3);caixa(P,'marfim',18.735,1.37,.84,18.752,4.23,2.23,.006);caixa(P,'latao',18.75,1.45,1.86,18.765,4.15,1.875,.002)
    for i,y in enumerate((1.6,2.4,3.2,4.0)):   # da esquerda para a direita de quem olha
        caixa(P,'ferro',18.75,y-.11,.93,18.775,y+.11,1.66,.008)
        for z in (1.02,1.56): caixa(P,'latao',18.77,y-.05,z-.035,18.80,y+.05,z+.035,.006)
        Q=Peca();cil(Q,'latao',.048,0,.06,16,R('Y',90));caixa(Q,'latao',.035,-.02,-.02,.06,.02,.30,.006)
        if i!=2: cil(Q,'vermelho',.032,-.115,.115,16,T(.065,0,.30)@R('X',90),b=.014)
        else: cil(Q,'ferro',.011,-.03,.03,8,T(.065,0,.30)@R('X',90))
        movel(f'chav{i+1}',(18.79,y,1.29),Q)
    for k in range(5): torno(P,'latao',[(0,0),(.062,0),(.062,.03),(.045,.035),(.045,.012),(0,.012)],20,T(18.752,1.7+k*.55,2.06)@R('Y',90))
    for y in (1.5,4.1): tubo(P,'petroleo',[(18.68,y,2.35),(18.68,y,3.3)],.035,8)
    Q=Peca();cil(Q,'vermelho',.032,-.115,.115,16,R('Y',90),b=.014);cil(Q,'latao',.034,-.02,.02,16,R('Y',90));movel('cabo',(tx+.05,ty-.72,.755),Q)
    # bancada, sacos, prateleira
    caixa(P,'madeira',21.0,.3,.82,23.4,.95,.87,.012)
    for x in (21.1,23.3):
        for y in (.38,.88): caixa(P,'madeira',x-.04,y-.04,0,x+.04,y+.04,.82,.008)
    for k in range(7): x=21.2+k*.3;torno(P,rg.choice(['latao','marfim','petroleo','vinho']),[(0,0),(.055,0),(.06,.02),(.06,.13),(.04,.16),(.042,.19),(0,.19)],16,T(x,.5+rg.uniform(-.06,.1),.87))
    caixa(P,'madeira',21.0,.22,1.55,23.4,.46,1.585,.008)
    for k in range(8): x=21.1+k*.28;caixa(P,rg.choice(['vinho','marfim','latao','madeira']),x,.25,1.585,x+.2,.42,1.585+rg.uniform(.12,.3),.008)
    import kit as K
    for Q_,x,y,a in ((K.sacos('pilha2',4),24.75,2.75,90),(K.sacos('cheio',5),19.95,.78,8)): P.une(Q_,T(x,y,0)@R('Z',a))
    monte(P,'cacau',24.1,2.5,.5,.10,12,24,6);monte(P,'cacau',20.5,1.3,.4,.05,13,22,5)
    PL(P,'art_cartaz_caramelo',(25.485,4.9,1.9),(25.485,4.0,1.9),(25.485,4.0,3.1),(25.485,4.9,3.1))
    for k,(r_,m) in enumerate(((.07,'turquesa'),(.045,'latao'),(.06,'vinho'))): tubo(P,m,[(18.75,5.3+k*.2,2.95),(25.4,5.3+k*.2,2.95)],r_,10)
    corneta(P,18.9,5.0,2.75,(.8,-.5,-.25),.7)
    for x,y in ((20.6,2.9),(23.4,2.9)): cone_ind(P,P,x,y,2.45,3.3,.95);L['E'].append(((x,y,2.34),28,.08,AMB))
    luminaria(P,P,18.6,4.9,1.9,(1,0));L['Er'].append(((18.86,4.9,1.88),7,.05,(1,.07,.03)));L['Er'].append(((24.9,3.2,2.2),7,.05,(1,.07,.03)))
    # comando da porta da peneira, no corredor
    caixa(P,'vinho',24.62,6.38,.92,25.38,6.56,1.78,.04,3);caixa(P,'amarelo',24.70,6.555,1.0,25.30,6.57,1.70,.008)
    for x in (24.86,25.14): torno(P,'latao',[(0,0),(.062,0),(.062,.03),(.045,.035),(.045,.012),(0,.012)],20,T(x,6.57,1.55)@R('X',-90))
    torno(P,'latao',[(0,0),(.12,0),(.12,.02),(.095,.03),(.095,.01),(0,.01)],26,T(25.0,6.57,1.2)@R('X',-90));Q=Peca();cil(Q,'turquesa',.085,0,.06,26,R('X',-90),b=.02);movel('botaop',(25.0,6.575,1.2),Q)
    tubo(P,'petroleo',[(25.0,6.535,1.76),(25.0,6.535,3.0)],.03,8);L['Er']+=[((20.5,7.4,2.45),9,.06,AMB),((23.6,7.4,2.45),9,.06,AMB)]
    O['E']=(P,(0,0,0));return O,L
def monta(s): return sala_D() if s=='D' else sala_E()
