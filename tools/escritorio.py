"""Sala do Victor. H = escritorio (x130..138 y0..6), passagem atras do quadro, antecamara e escada. I = laboratorio das capsulas, 4.8 m abaixo. J = pavilhoes vistos pela janela."""
import math,random,json,os
from geo import *
import geo
from vapor import PL
import kit as K
import moveis as MV,abandono as AB
ERA=int(os.environ.get('ERA','2027'))   # 1930: sala nova em folha, para as cutscenes
ESC.update(parquete=1.5,nobre=.9,couro=.45,papelparede=1.5,rocha=5.,ladrilho=1.6,aco=1.)
OX=130;AMB=(1,.70,.40);VERDE=(.45,1,.62);FRIO=(.62,.85,1.)
AQ=os.path.dirname(os.path.abspath(__file__))
COL=[]
sm=lambda x:(lambda t:t*t*(3-2*t))(min(1,max(0,x)))
def vira(Q,M): N=Peca();N.une(Q,M);return N
def sup(P,mat,g,M=None,fecha=False,inv=False):
    """malha por grade de pontos g[i][j]"""
    n,m=len(g),len(g[0]);v=[tuple(p) for l in g for p in l];e=ESC.get(mat,1.);sx=[0];sy=[0]
    for i in range(1,n): sx.append(sx[-1]+(Vector(g[i][m//2])-Vector(g[i-1][m//2])).length)
    for j in range(1,m): sy.append(sy[-1]+(Vector(g[n//2][j])-Vector(g[n//2][j-1])).length)
    f=[];u=[]
    for i in range(n-1):
        for j in range(m-1):
            q=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)];q=q[::-1] if inv else q;f.append(tuple(a*m+b for a,b in q));u.append([(sx[a]/e,sy[b]/e) for a,b in q])
    P.add(v,f,u,mat,M)
def almofada(P,mat,w,d,h,M,e=.32,tufos=(),n=30,m=16,prof=.02):
    s=lambda q,k:math.copysign(abs(q)**k,q);g=[]
    for i in range(n+1):
        a=2*math.pi*i/n;l=[]
        for j in range(m+1):
            t=-math.pi/2+math.pi*j/m;x=w/2*s(math.cos(t),e)*s(math.cos(a),e);y=d/2*s(math.cos(t),e)*s(math.sin(a),e);z=h/2*s(math.sin(t),.7)
            if z>0:
                for tx,ty in tufos: z-=prof*math.exp(-((x-tx)**2+(y-ty)**2)/.0016)
            l.append((x,y,z))
        g.append(l)
    sup(P,mat,g,M)
def esfera(P,r,a0,a1,dz=0,n=36,m=12):   # gomo de globo com o mapa certo: longitude em u, latitude em v
    v=[];uv=[]
    for i in range(n+1):
        for j in range(m+1): a=math.radians(360*i/n-90);b=math.radians(a0+(a1-a0)*j/m);v.append((r*math.cos(b)*math.cos(a),r*math.cos(b)*math.sin(a),r*math.sin(b)+dz));uv.append((((i/n+.02)),(a0+(a1-a0)*j/m+90)/180))
    f=[];u=[]
    for i in range(n):
        for j in range(m):
            q=[i*(m+1)+j,(i+1)*(m+1)+j,(i+1)*(m+1)+j+1,i*(m+1)+j+1]
            if a0==-90 and j==0: q.pop(1)
            elif a1==90 and j==m-1: q.pop(2)
            f.append(tuple(q));u.append([uv[k] for k in q])
    P.add(v,f,u,'globo',None)
def poltrona(P,M,hb=1.12,ha=.64,r=.33,prof=.34,z0=.16,ass=.42,pes=True):
    """encosto em ferradura com capitone, braco enrolado, tachas de latao"""
    cam=[];na=10
    for k in range(4): cam.append(((r,-prof+prof*k/4),(1,0),90+(4-k)*9))
    for k in range(27): a=math.pi*k/26;cam.append(((r*math.cos(a),r*math.sin(a)),(math.cos(a),math.sin(a)),abs(90-math.degrees(a))))
    for k in range(1,5): cam.append(((-r,-prof*k/4),(-1,0),90+k*9))
    s=[0]
    for k in range(1,len(cam)): s.append(s[-1]+math.dist(cam[k][0],cam[k-1][0]))
    meio=s[-1]/2;g=[];topo=[]
    for k,((x,y),(nx,ny),an) in enumerate(cam):
        h=ha+(hb-ha)*sm((88-an)/46);l=[];nz=13
        for j in range(nz):
            z=ass-.06+(h-.12-(ass-.06))*j/(nz-1);t=0
            for lin in range(5):
                zt=ass+.13+lin*.135
                if zt>h-.14: continue
                for c in range(-5,6):
                    st=meio+(c+(.5 if lin%2 else 0))*.155;t+=.030*sm(min(s[k],s[-1]-s[k])/.16-.4)*math.exp(-((s[k]-st)**2+(z-zt)**2)/.0019)
            inc=.035*sm((z-ass)/.6)*(1 if an<60 else 0);l.append((x-nx*(.012-t-inc),y-ny*(.012-t-inc),z))
        for j in range(1,na+1):       # rolo
            b=math.pi-(math.pi*1.45)*j/na;l.append((x+nx*(.068+inc+.074*math.cos(b)),y+ny*(.068+inc+.074*math.cos(b)),h-.085+.085*math.sin(b)))
        l+=[(x+nx*.118,y+ny*.118,h-.22),(x+nx*.124,y+ny*.124,(z0+h)/2),(x+nx*.118,y+ny*.118,z0)];g.append(l);topo.append(h)
    sup(P,'couro',g,M)
    for k,sg in ((0,1),(len(g)-1,-1)):    # frente dos bracos
        l=g[k];c=(sum(p[0] for p in l)/len(l),l[0][1]-.012,sum(p[2] for p in l)/len(l));v=[c]+[(p[0],p[1],p[2]) for p in l]+[(l[0][0],l[0][1],z0)];fs=[((0,i+1,i+2) if sg>0 else (0,i+2,i+1)) for i in range(len(v)-2)]+[((0,len(v)-1,1) if sg>0 else (0,1,len(v)-1))]
        P.add(v,fs,[uvcaixa(v,f,'couro') for f in fs],'couro',M)
        for p in l[2:-2:1]: cil(P,'latao',.007,0,.005,7,M@T(p[0]*.985+c[0]*.015,p[1]-.003,p[2]*.985+c[2]*.015)@R('X',90),b=.002)
    almofada(P,'couro',2*r-.015,prof+r+.10,.17,M@T(0,-.02,ass-.03),.25)
    caixa(P,'couro',-r-.10,-prof+.015,z0,r+.10,-prof+.06,ass-.085,.02,2,M);caixa(P,'nobre',-r-.08,-prof+.03,z0-.03,r+.08,r*.75,z0+.01,.01,1,M)
    if pes:
        for x in (-r-.03,r+.03):
            for y in (-prof+.07,r*.6): torno(P,'nobre',[(0,0),(.018,0),(.021,.01),(.030,.07),(.034,.11),(.030,z0-.02),(0,z0-.02)],12,M@T(x,y,0))
def livros(P,x0,x1,y,z,hmax,rg,M=None,cheio=1.,sul=True):
    """livros de pe; lombada para -y"""
    x=x0
    while x<x1-.03:
        w=rg.uniform(.024,.052);h=hmax*rg.uniform(.72,.97);d=rg.uniform(.13,.18)
        if rg.random()>cheio: x+=rg.uniform(.05,.2);continue
        if x+w>x1: break
        k=rg.randrange(32);u0,v0=(k%16)/16,(k//16)*.5;inc=rg.choice([0]*9+[5,-4]);B=(M or T(0,0,0))@T(x+w/2,y,z)@R('Y',inc)@T(-w/2,0,abs(math.sin(math.radians(inc)))*w)
        v=[(0,0,0),(w,0,0),(w,0,h),(0,0,h)];P.add(v,[(0,1,2,3)],[[(u0+.002,v0+.003),(u0+.0605,v0+.003),(u0+.0605,v0+.497),(u0+.002,v0+.497)]],'art_lombadas',B)
        c=rg.choice(['couro','couro','nobre','cacau']);e=.003
        for f in ([(0,d,0),(0,0,0),(0,0,h),(0,d,h)],[(w,0,0),(w,d,0),(w,d,h),(w,0,h)]): P.add(f,[(0,1,2,3)],[uvcaixa(f,(0,1,2,3),c)],c,B)
        f=[(e,e,h-.004),(w-e,e,h-.004),(w-e,d,h-.004),(e,d,h-.004)];P.add(f,[(0,1,2,3)],[uvcaixa(f,(0,1,2,3),'marfim')],'marfim',B);f=[(0,0,h),(w,0,h),(w,e,h-.004),(0,e,h-.004)];P.add(f,[(0,1,2,3)],[uvcaixa(f,(0,1,2,3),c)],c,B)
        x+=w+.001+(.02 if inc else 0)
def painel(P,x0,x1,y,z0,z1,M=None,mat='nobre'):
    """almofada de madeira em relevo, virada para -y"""
    a=.045;e=.016;g=[(x0,z0,0),(x1,z1,0)]
    for (ax,az,bx,bz) in ((x0,z0,x1,z0+a),(x0,z1-a,x1,z1),(x0,z0+a,x0+a,z1-a),(x1-a,z0+a,x1,z1-a)): caixa(P,mat,ax,y-e,az,bx,y+.004,bz,.005,2,M,('y+',))
    i=a+.018;v=[(x0+a,y-.001,z0+a),(x1-a,y-.001,z0+a),(x1-a,y-.001,z1-a),(x0+a,y-.001,z1-a),(x0+i+.03,y-.013,z0+i+.03),(x1-i-.03,y-.013,z0+i+.03),(x1-i-.03,y-.013,z1-i-.03),(x0+i+.03,y-.013,z1-i-.03)]
    f=[(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)];P.add(v,f,[uvcaixa(v,q,mat) for q in f],mat,M)
def lambri(P,a,b,cortes=(),h=.96):
    """lambri de madeira ao longo de a->b (interior a esquerda), com rodape e cimalha; cortes em metros"""
    L=math.dist(a,b);an=math.degrees(math.atan2(b[1]-a[1],b[0]-a[0]));M=T(*a,0)@R('Z',an)@S(1,1,1);V_=M@R('Z',180)@T(-L,0,0);li=[0]
    for c,d in sorted((L-d,L-c) for c,d in cortes): li+=[c,d]
    li.append(L)
    for k in range(0,len(li),2):
        s0,s1=li[k],li[k+1]
        if s1-s0<.06: continue
        n=max(1,round((s1-s0)/.62));w=(s1-s0)/n
        caixa(P,'nobre',s0,-.030,0,s1,.0,.13,.008,2,V_,('y+',));caixa(P,'nobre',s0,-.040,h-.05,s1,.0,h,.010,2,V_,('y+',));caixa(P,'nobre',s0,-.022,h-.085,s1,0,h-.05,.006,1,V_,('y+',))
        for i in range(n): painel(P,s0+i*w+.012,s0+(i+1)*w-.012,-.004,.15,h-.10,V_)
def quadro_grande(w=1.72):
    """retrato da familia: moldura entalhada em relevo de verdade, a partir da arte da Team Ross. Dobradica no canto norte (y=0), tela para +x"""
    import cv2
    m=cv2.imread(os.path.join(AQ,'../jogo/assets/tex/moldura_h.jpg'),0).astype(float)/255;h=w*1078/1440;q=Peca();U0,V0,U1,V1=.0736,.1002,.9257,.9156
    def malha(ua,ub,va,vb,nu,nv):
        g=[[(ua+(ub-ua)*i/nu,va+(vb-va)*j/nv) for j in range(nv+1)] for i in range(nu+1)];v=[];uv=[]
        for l in g:
            for u,k in l:
                x=min(1023,max(0,int(u*1024)));y=min(767,max(0,int((1-k)*768)));b=min(u,1-u,k,1-k)<1e-6;z=.0 if b else .012+.085*m[max(0,y-1):y+2,max(0,x-1):x+2].mean();v.append((z,-w+w*u,-h/2+h*k));uv.append((u,k))
        f=[(i*(nv+1)+j,(i+1)*(nv+1)+j,(i+1)*(nv+1)+j+1,i*(nv+1)+j+1) for i in range(nu) for j in range(nv)];q.add(v,f,[[uv[a] for a in c] for c in f],'moldura')
    e=.0125/w;n=lambda d:max(2,round(d/e));d2=lambda d:max(2,round(d*h/w/e))
    malha(0,1,0,V0,n(1),d2(V0));malha(0,1,V1,1,n(1),d2(1-V1));malha(0,U0,V0,V1,n(U0),d2(V1-V0));malha(U1,1,V0,V1,n(1-U1),d2(V1-V0))
    y0,y1,z0,z1=-w+w*U0-.006,-w+w*U1+.006,-h/2+h*V0-.006,-h/2+h*V1+.006;q.add([(.022,y0,z0),(.022,y1,z0),(.022,y1,z1),(.022,y0,z1)],[(0,1,2,3)],[[(0,0),(1,0),(1,1),(0,1)]],'art_quadro_familia');caixa(q,'nobre',-.008,-w+.02,-h/2+.02,.010,-.02,h/2-.02,.002);return q,w,h
def planta(P,x,y,rg):
    """vaso de latao com palmeira seca"""
    torno(P,'latao',[(0,0),(.13,0),(.14,.01),(.10,.05),(.16,.16),(.19,.28),(.185,.33),(.205,.36),(.20,.37),(.17,.355),(.165,.33),(0,.33)],28,T(x,y,0));monte(P,'terra',x,y,.163,.02,3,18,3,.33)
    for k in range(11):
        a=rg.uniform(0,6.28);al=rg.uniform(.45,1.05);ab=rg.uniform(.18,.42);pt=[(x+.03*math.cos(a)+ab*t*t*math.cos(a),y+.03*math.sin(a)+ab*t*t*math.sin(a),.33+al*(t*1.25-.55*t*t)) for t in (0,.25,.5,.75,1)];tubo(P,'folhaseca',pt,.0045,5,curva=.05)
        p=Vector(pt[-1]);d=(Vector(pt[-1])-Vector(pt[-2])).normalized();sd=d.cross(Vector((0,0,1))).normalized();c0=Vector(pt[2])
        for i in range(9):
            t=i/8;q=Vector(pt[2]).lerp(Vector(pt[3]),min(1,t*2)) if t<.5 else Vector(pt[3]).lerp(p,t*2-1);l=.20*(1-.55*t)*rg.uniform(.8,1.1)
            for s_ in (-1,1):
                e=q+sd*s_*l*.85+d*l*.5-Vector((0,0,l*rg.uniform(.35,.8)));m=(q+e)/2+Vector((0,0,.02));w=d*.012;v=[tuple(q),tuple(m-w),tuple(e),tuple(m+w)];P.add(v,[(0,1,2,3),(3,2,1,0)],[[(0,0),(.5,0),(1,.5),(.5,1)],[(.5,1),(1,.5),(.5,0),(0,0)]],'folhaseca')
def monta_H():
    random.seed(77);rg=random.Random(77);O={};P=Peca();L={'H':[],'Hr':[]};movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos));X=OX;c=.5;H=3.2
    poe=lambda Q,x,y,rz=0,z=0:P.une(Q,T(x,y,z)@R('Z',rz))
    # paredes: caminho com o interior a esquerda
    PT=[(X+c,0),(X+8-c,0),(X+8,c),(X+8,6-c),(X+8-c,6),(X+c,6),(X,6-c),(X,c),(X+c,0)];fx=[(0,.96,'nobre'),(.96,H,'papelparede')];J0,J1,JZ0,JZ1=X+1.15,X+6.85,.99,2.88
    fu={0:[(3.35-c,4.65-c,0,2.42)],4:[(X+8-c-J1,X+8-c-J0,JZ0,JZ1)],6:[(6-c-3.90,6-c-2.70,0,2.25)]}
    for k in range(8): parede(P,[PT[k],PT[k+1]],fx,fu.get(k,()),1.2)
    for k in range(8): lambri(P,PT[k],PT[k+1],{0:[(3.35-c-.1,4.65-c+.1)],6:[(6-c-3.96,6-c-2.64)]}.get(k,()))
    # pilastras e cimalha de madeira
    for x,y,a in ((X+.02,2.05,90),(X+.02,4.55,90),(X+7.98,1.9,-90),(X+7.98,3.95,-90),(X+2.6,.02,0),(X+5.4,.02,0),(X+.95,5.98,180),(X+7.05,5.98,180)):
        M=T(x,y,0)@R('Z',a+180);caixa(P,'nobre',-.11,-.07,0,.11,.0,H-.2,.012,2,M,('y+',));caixa(P,'nobre',-.14,-.095,0,.14,0,.17,.012,2,M,('y+',));caixa(P,'nobre',-.15,-.11,H-.34,.15,0,H-.2,.02,2,M,('y+',));caixa(P,'latao',-.065,-.078,H-.42,.065,-.06,H-.36,.006,1,M)
        for s_ in (-.055,0,.055): caixa(P,'nobre',s_-.012,-.080,.24,s_+.012,-.06,H-.50,.006,1,M)
    for k in range(8):
        a,b=PT[k],PT[k+1];l_=math.dist(a,b);M=T(*a,0)@R('Z',math.degrees(math.atan2(b[1]-a[1],b[0]-a[0])))
        for z0,z1,e in ((H-.2,H-.13,.06),(H-.13,H-.06,.11),(H-.06,H,.17)): caixa(P,'nobre',-.03,-.01,z0,l_+.03,e,z1,.014,2,M)
    for i in range(4):
        for j in range(3): x0,x1,y0,y1=X+2*i,X+2*i+2,2*j,2*j+2;quad(P,'parquete',(x0,y0,0),(x1,y0,0),(x1,y1,0),(x0,y1,0));quad(P,'nobre',(x0,y1,H),(x1,y1,H),(x1,y0,H),(x0,y0,H))
    for x in (X+2,X+4,X+6): caixa(P,'nobre',x-.09,0,H-.15,x+.09,6,H,.014,2,None,('z+',))
    for y in (2,4): caixa(P,'nobre',X,y-.09,H-.149,X+8,y+.09,H,.014,2,None,('z+',))
    # porta dupla fechada
    for x in (X+3.25,X+4.65): caixa(P,'nobre',x,-.12,0,x+.10,.05,2.52,.014,2)
    caixa(P,'nobre',X+3.18,-.12,2.42,X+4.82,.07,2.60,.02,2)
    for s_ in (0,1):
        x0=X+3.35+.65*s_;caixa(P,'nobre',x0+.004,-.09,.004,x0+.646,-.05,2.416,.006,1);Mv=T(0,0,0)@R('Z',180)
        for z0,z1 in ((.12,.85),(1.02,2.30)): painel(P,-(x0+.56),-(x0+.09),.046,z0,z1,Mv)
        xm=x0+(.60 if s_==0 else .05);caixa(P,'latao',xm-.022,-.052,.90,xm+.022,-.044,1.12,.004,1);torno(P,'latao',[(0,0),(.011,0),(.011,.03),(.026,.040),(.030,.052),(.024,.066),(0,.070)],18,T(xm,-.046,1.02)@R('X',-90))
    # janela: caixilho de ferro e madeira, peitoril
    for x in (J0,J1): caixa(P,'nobre',x-.07,5.90,JZ0-.06,x+.07,6.35,JZ1+.06,.014,2)
    for z in (JZ0,JZ1): caixa(P,'nobre',J0-.07,5.88,z-.06,J1+.07,6.35,z+.06,.014,2)
    for k in range(1,4): x=J0+(J1-J0)*k/4;caixa(P,'ferro',x-.035,6.08,JZ0,x+.035,6.20,JZ1,.008,1)
    caixa(P,'ferro',J0,6.10,2.36,J1,6.18,2.41,.006,1)
    # estante baixa debaixo da janela
    a,b,ht=X+1.35,X+6.65,.86;caixa(P,'nobre',a-.03,5.50,ht-.04,b+.03,5.97,ht,.010,2);caixa(P,'nobre',a,5.56,0,b,5.97,.09,.006);caixa(P,'nobre',a,5.945,.09,b,5.965,ht-.04,.002)
    nv=6;w=(b-a)/nv
    for k in range(nv+1): x=a+k*w;caixa(P,'nobre',x-.018,5.55,.09,x+.018,5.96,ht-.04,.004)
    for k in range(nv):
        x0,x1=a+k*w+.018,a+(k+1)*w-.018
        if k in (2,3):
            for s_ in (0,1): u=(x1-x0)/2;painel(P,x0+s_*u+.004,x0+(s_+1)*u-.004,5.565,.10,ht-.05);cil(P,'latao',.012,0,.02,10,T(x0+u+(.05 if s_ else -.05),5.548,.46)@R('X',90),b=.003)
            continue
        caixa(P,'nobre',x0,5.57,.44,x1,5.95,.46,.003);livros(P,x0+.01,x1-.01,5.60,.09,.33,rg,None,.93);livros(P,x0+.01,x1-.01,5.60,.46,.33,rg,None,.9)
    # em cima: livros deitados, caixa, lata, farol de latao
    for k,(x,n) in enumerate(((X+1.75,4),(X+5.9,3))):
        for i in range(n): M=T(x,5.72,ht+i*.036)@R('Z',rg.uniform(-12,12));caixa(P,rg.choice(['couro','nobre','cacau']),-.12,-.085,0,.12,.085,.034,.003,1,M);caixa(P,'marfim',-.116,-.088,.005,.117,.07,.029,0,1,M)
    poe(K.papelao(.34,.26,.22,5),X+6.3,5.72,8,ht)
    # mesa do Victor
    dx,dy=X+4,3.6;DW,DD,DH=2.1,1.0,.78
    zg=MV.mesa(P,movel,dx,dy,DW,DD,DH)
    q=Peca();MV.cadeira(q);movel('cadeira',(dx+.05,4.78,0),q)
    # abajur com corrente
    M=T(dx-.72,dy+.12,DH);torno(P,'latao',[(0,0),(.085,0),(.090,.006),(.086,.016),(.05,.026),(.022,.040),(.016,.060),(.026,.085),(.022,.11),(.012,.14),(.012,.30),(.020,.31),(.020,.325),(0,.33)],30,M);torno(P,'latao',[(.155,.300),(.160,.300),(.150,.345),(.110,.392),(.045,.415),(.02,.42),(.02,.416),(.045,.410),(.107,.388),(.146,.342),(.155,.300)],36,M);torno(P,'lampada',[(0,.385),(.018,.38),(.030,.35),(.026,.325),(0,.318)],16,M)
    L['H'].append(((dx-.72,dy+.12,DH+.315),7,.03,AMB));q=Peca();[torno(q,'latao',[(0,-.004-k*.0095),(.0032,-.0005-k*.0095),(0,.003-k*.0095)],8) for k in range(12)];torno(q,'latao',[(0,-.145),(.008,-.14),(.0095,-.128),(.004,-.116),(0,-.115)],12);movel('corrente',(dx-.72+.07,dy+.05,DH+.325),q)
    # maquina de escrever
    M=T(dx+.05,dy-.02,DH+.003)@R('Z',180);caixa(P,'borracha',-.17,-.16,.012,.17,.16,.050,.014,3,M);caixa(P,'borracha',-.165,.0,.045,.165,.155,.135,.022,3,M)
    for x in (-.14,.14):
        for y in (-.13,.13): cil(P,'borracha',.014,0,.014,10,M@T(x,y,0))
    cil(P,'borracha',.022,-.19,.19,20,M@T(0,.085,.158)@R('Y',90),b=.003)
    for s_ in (-1,1): cil(P,'latao',.020,.19*s_-.006,.19*s_+.012,18,M@T(0,.085,.158)@R('Y',90),b=.003)
    tubo(P,'latao',[tuple(M@Vector(p)) for p in ((-.19,.06,.165),(-.235,.03,.175),(-.25,-.01,.172))],.004,8)
    for l_,(n,y,z) in enumerate(((11,-.055,.078),(11,-.085,.070),(10,-.115,.062),(9,-.143,.054))):
        for k in range(n): x=(k-(n-1)/2)*.0265;cil(P,'latao',.0098,z-.004,z,12,M@T(x,y,0),b=.001);cil(P,'marfim',.0084,z-.001,z+.0012,12,M@T(x,y,0));cil(P,'ferro',.002,.045,z-.003,5,M@T(x,y,0),tampa=False)
    ca=[(-.09,.063+.0,.160)];g_=[]
    for i in range(9): t=i/8;zz=.160+.185*t;yy=.066-.03*math.sin(t*1.6)+.0*t;g_.append([(x,yy+.0,zz) for x in (-.095,-.03,.03,.095)])
    v=[p for l in g_ for p in l];fs=[];us=[]
    for i in range(8):
        for j in range(3): f=(i*4+j,i*4+j+1,i*4+j+5,i*4+j+4);fs+=[f,f[::-1]];u=[(j/3,.15+.85*i/8),((j+1)/3,.15+.85*i/8),((j+1)/3,.15+.85*(i+1)/8),(j/3,.15+.85*(i+1)/8)];us+=[u,u[::-1]]
    P.add(v,fs,us,'art_doc_maquina',M)
    # telefone de disco virado para a entrada
    import telefone as tl;tl.X0,tl.Y0,tl.Z0=dx-.42,dy-.22,DH+.003;F_=Peca();tl.monta(F_,movel,lambda x:12.3);P.une(F_)
    # cinzeiro, pasta, mata-borrao, caneta
    torno(P,'vidro',[(0,0),(.062,0),(.068,.008),(.070,.030),(.062,.032),(.055,.014),(0,.011)],26,T(dx+.55,dy-.26,DH+.003));M=T(dx+.62,dy+.10,DH+.003)@R('Z',-14);caixa(P,'couro',-.16,-.115,0,.16,.115,.012,.003,2,M);caixa(P,'marfim',-.152,-.108,.002,.156,.108,.010,0,1,M);leque(P,'latao',.11,M@T(0,-.03,.0121),esp=.0012)
    M=T(dx+.36,dy-.33,DH+.008)@R('Z',20)@R('Y',90);cil(P,'nobre',.0055,-.07,.07,10,M,b=.002);cil(P,'latao',.0058,.02,.026,10,M);cil(P,'latao',.0045,.07,.09,8,M,r2=.0006)
    # tapete, poltronas e mesinha
    quad(P,'art_tapete_escr',(X+1.95,1.02,.008),(X+6.05,1.02,.008),(X+6.05,3.58,.008),(X+1.95,3.58,.008),[(0,0),(1,0),(1,1),(0,1)])
    for (a_,b_) in (((X+1.95,1.02),(X+6.05,1.02)),((X+6.05,1.02),(X+6.05,3.58)),((X+6.05,3.58),(X+1.95,3.58)),((X+1.95,3.58),(X+1.95,1.02))): tubo(P,'couro',[(*a_,.004),(*b_,.004)],.005,6)
    for x in (X+1.95,X+6.05):
        for k in range(46): y=1.04+k*2.52/45;s_=-1 if x<X+4 else 1;tubo(P,'marfim',[(x,y,.006),(x+s_*.03,y+rg.uniform(-.005,.005),.004),(x+s_*rg.uniform(.06,.085),y+rg.uniform(-.018,.018),.003)],.0024,4,curva=.01,seg=2,tampa=False)
    # cadeiras de visita: mesma marcenaria da do dono, mais largas e baixas, couro vinho. Uma ficou empurrada de qualquer jeito
    for x_,y_,a_ in ((X+2.78,1.98,151),(X+5.42,1.74,-112)): MV.cadeira(P,T(x_,y_,.008)@R('Z',a_)@S(1.16,1.08,.93),couro='courovinho')
    M=T(X+6.55,1.25,0);torno(P,'nobre',[(0,0),(.17,0),(.18,.02),(.06,.05),(.03,.10),(.045,.25),(.03,.42),(.05,.50),(.24,.505),(.27,.52),(.27,.54),(.26,.55),(0,.55)],32,M);torno(P,'latao',[(.262,.522),(.273,.524),(.273,.538),(.262,.54)],32,M)
    # globo bar: o globo gira, a tampa abre
    gx,gy=X+1.15,4.95;torno(P,'nobre',[(0,0),(.20,0),(.21,.025),(.08,.06),(.03,.12),(.04,.30),(.028,.44),(.04,.47),(0,.47)],26,T(gx,gy,0));torno(P,'nobre',[(.245,.70),(.315,.70),(.322,.715),(.315,.73),(.245,.73),(.245,.70)],40,T(gx,gy,0))
    for k in range(4): a_=math.pi/2*k+.4;tubo(P,'latao',[(gx+.03*math.cos(a_),gy+.03*math.sin(a_),.45),(gx+.27*math.cos(a_),gy+.27*math.sin(a_),.52),(gx+.29*math.cos(a_),gy+.29*math.sin(a_),.705)],.009,8,curva=.10)
    R_=.235;q=Peca();n=14;pr=[(R_*math.cos(math.radians(-90+90*k/n)),R_*math.sin(math.radians(-90+90*k/n))) for k in range(n+1)];esfera(q,R_,-90,0);torno(q,'nobre',[(.20,-.004),(R_,-.004),(R_,.0),(.205,.0),(.19,-.10),(.10,-.16),(0,-.17)][::-1],36);movel('globo',(gx,gy,.72),q)
    q=Peca();pr=[(R_*math.cos(math.radians(90*k/n)),R_*math.sin(math.radians(90*k/n))) for k in range(n+1)];esfera(q,R_,0,90,.001);torno(q,'nobre',[(0,.215),(.10,.19),(.19,.11),(.212,.001),(R_,.001)],36);torno(q,'latao',[(R_-.002,.002),(R_+.004,.002),(R_+.004,.012),(R_-.002,.012)],40);torno(q,'latao',[(0,R_-.004),(.014,R_),(.010,R_+.018),(0,R_+.024)],14);N=vira(q,T(0,-R_,0));movel('globot',(gx,gy+R_,.721),N)
    q=Peca();torno(q,'latao',[(.009,-.0016),(.0145,-.0016),(.0145,.0016),(.009,.0016),(.009,-.0016)],18,T(0,.030,0));cil(q,'latao',.0032,-.032,.020,10,R('X',90));caixa(q,'latao',-.0012,-.032,-.013,.0012,-.016,0,.0004);caixa(q,'latao',-.0012,-.028,-.017,.0012,-.022,0,.0004);movel('chaveg',(gx,gy,.60),q)
    planta(P,X+.62,5.35,rg);planta(P,X+7.45,.62,rg)
    # bebidas: aparador com garrafas
    caixa(P,'nobre',X+.04,.72,.0,X+.50,1.92,.07,.008);caixa(P,'nobre',X+.05,.74,.07,X+.48,1.90,.80,.006);caixa(P,'nobre',X+.02,.70,.80,X+.52,1.94,.84,.010,2)
    for s_ in (0,1): painel(P,.76+.56*s_,.76+.56*s_+.54,-.001,.09,.78,T(X+.48,0,0)@R('Z',90));cil(P,'latao',.011,0,.02,10,T(X+.49,1.27 if s_==0 else 1.37,.46)@R('Y',90),b=.003)
    for k,(y,h,r) in enumerate(((.95,.24,.052),(1.12,.20,.060),(1.28,.27,.045))): torno(P,'vidro',[(0,0),(r,0),(r*1.05,.01),(r*.95,h*.55),(r*.35,h*.72),(r*.30,h*.9),(r*.42,h*.93),(0,h*.93)],22,T(X+.25,y,.84));torno(P,'vidro',[(0,h*.93),(r*.3,h*.94),(r*.42,h*1.03),(r*.2,h*1.14),(0,h*1.15)],12,T(X+.25,y,.84))
    for y in (1.50,1.60,1.70): torno(P,'vidro',[(0,0),(.030,0),(.033,.085),(.030,.085),(.027,.012),(0,.010)],18,T(X+.28+.03*(y==1.6),y,.84))
    # estante alta e aparador do leste
    M=T(X+8,0,0)@R('Z',-90);ya,yb=-5.42,-4.02    # local x = -y
    caixa(P,'nobre',ya,-.36,0,yb,0,.10,.006,1,M);caixa(P,'nobre',ya-.02,-.38,2.62,yb+.02,0,2.72,.016,2,M);caixa(P,'nobre',ya,-.02,.1,yb,-.002,2.62,.002,1,M)
    for x in (ya,(ya+yb)/2-.012,yb-.024): caixa(P,'nobre',x,-.345,.10,x+.024,-.004,2.62,.004,1,M)
    for k in range(7):
        z=.10+k*.36;caixa(P,'nobre',ya+.02,-.34,z,yb-.02,-.02,z+.022,.003,1,M)
        for s_ in (0,1): livros(P,ya+.03+s_*.70,ya+.67+s_*.70,-.30,z+.022,.32,rg,M,.94 if k!=3 else .8)
    a0,b0=.78,1.78;caixa(P,'nobre',X+7.50,a0,0,X+7.97,b0,.08,.006);caixa(P,'nobre',X+7.52,a0+.02,.08,X+7.96,b0-.02,.80,.006);caixa(P,'nobre',X+7.48,a0-.02,.80,X+7.98,b0+.02,.84,.010,2)
    for k in range(3): caixa(P,'nobre',X+7.502,a0+.04,.11+k*.23,X+7.53,b0-.04,.11+k*.23+.215,.006,2);tubo(P,'latao',[(X+7.503,1.22,.22+k*.23),(X+7.48,1.22,.22+k*.23),(X+7.48,1.34,.22+k*.23),(X+7.503,1.34,.22+k*.23)],.005,8,curva=.014)
    ax,ay=X+7.72,1.05;torno(P,'latao',[(0,0),(.10,0),(.105,.01),(.04,.03),(.014,.05),(.02,.10),(.012,.15),(0,.155)],26,T(ax,ay,.84))
    anel=lambda Q,r,M_,e=.007:torno(Q,'latao',[(r-.003,-e),(r+.003,-e),(r+.003,e),(r-.003,e),(r-.003,-e)],44,M_)
    q=Peca();anel(q,.150,R('X',90));movel('arm1',(ax,ay,1.145),q);q=Peca();anel(q,.139,R('Y',66));anel(q,.139,R('Y',-24),.004);movel('arm2',(ax,ay,1.145),q);q=Peca();anel(q,.127,R('X',24),.010);cil(q,'latao',.0025,-.127,.127,8,R('X',-66));torno(q,'petroleo',[(0,-.035),(.020,-.029),(.032,-.014),(.035,0),(.032,.014),(.020,.029),(0,.035)],22);movel('arm3',(ax,ay,1.145),q)
    PL(P,'art_foto_familia',(X+7.62,1.62,.855),(X+7.62,1.42,.855),(X+7.70,1.42,1.10),(X+7.70,1.62,1.10)) if 0 else None
    # aparelho de ondas: gabinete na parede leste
    M=T(X+7.98,3.02,0)@R('Z',-90);caixa(P,'nobre',-.72,-.55,0,.72,0,.10,.008,1,M);caixa(P,'nobre',-.70,-.52,.10,.70,-.004,.84,.010,2,M);caixa(P,'nobre',-.74,-.58,.84,.74,0,.89,.012,2,M)
    for s_ in (-1,0,1): painel(P,-.68+.455*(s_+1),-.68+.455*(s_+1)+.45,-.521,.13,.81,M)
    v=[(-.62,-.50,.89),(.62,-.50,.89),(.62,-.34,1.62),(-.62,-.34,1.62)]   # frente inclinada
    caixa(P,'nobre',-.66,-.40,.89,.66,-.002,1.72,.03,3,M);caixa(P,'latao',-.625,-.408,.915,.625,-.395,1.695,.004,1,M);fr=M@T(0,-.392,.92);caixa(P,'aco',-.60,-.02,.02,.60,.06,.76,.012,2,fr);FR=fr@T(0,-.021,0)
    torno(P,'latao',[(.150,-.002),(.178,0),(.184,.012),(.178,.026),(.160,.030),(.152,.020),(.150,-.002)],44,FR@T(-.14,0,.47)@R('X',90))
    cil(P,'borracha',.150,-.004,.002,36,FR@T(-.14,0,.47)@R('X',90))
    for x,z in ((.20,.60),(.42,.60)):
        torno(P,'latao',[(.082,0),(.092,.004),(.092,.018),(.082,.022),(.080,.004)],30,FR@T(x,0,z)@R('X',90));n=30;v=[(.081*math.cos(2*math.pi*k/n),.081*math.sin(2*math.pi*k/n),.004) for k in range(n)];P.add(v,[tuple(range(n))],[[(.5+.5*a/.081,.5+.5*b/.081) for a,b,_ in v]],'art_manometro',FR@T(x,0,z)@R('X',90))
    for k in range(6): M2=FR@T(.14+k*.075,0,.36)@R('X',90);cil(P,'latao',.013,0,.006,6,M2,b=.002);cil(P,'latao',.0045,.006,.032,8,M2@R('X',22 if k%2 else -22),b=.001)
    for k in range(3): cil(P,'vidro',.016,0,.012,14,FR@T(.16+k*.10,0,.27)@R('X',90),b=.005)
    for k in range(8): caixa(P,'borracha',.14+k*.052,-.003,.06,.17+k*.052,.002,.17,0,1,FR)
    for i,x in enumerate((-.25,-.03)):
        cil(P,'aco',.050,0,.004,30,FR@T(x,0,.17)@R('X',90));[caixa(P,'borracha',-.0015,.040,.004,.0015,.048,.0048,0,1,FR@T(x,0,.17)@R('X',90)@R('Z',-135+27*k)) for k in range(11)]
        q=Peca();MQ=R('Z',-90)@R('X',90);torno(q,'borracha',[(0,.0),(.036,.0),(.036,.006),(.028,.010),(.026,.032),(.022,.036),(0,.036)],30,MQ);[caixa(q,'borracha',.0235,-.002,.010,.0295,.002,.032,.0008,1,MQ@R('Z',k*20)) for k in range(18)];caixa(q,'marfim',-.0015,.006,.0358,.0015,.024,.0366,0,1,MQ);p=FR@Vector((x,-.005,.17));movel('bot%d'%(i+1),tuple(p),q)
    for k in range(4):
        x=.10+k*.14;B=M@T(x,-.17,1.72);cil(P,'borracha',.030,0,.03,18,B,b=.004);torno(P,'vidro',[(.024,.03),(.030,.05),(.030,.13),(.018,.155),(0,.163)],18,B);torno(P,'lampada',[(0,.05),(.010,.05),(.013,.09),(.010,.12),(0,.125)],10,B);[tubo(P,'latao',[tuple(B@Vector((.014*math.cos(a_),.014*math.sin(a_),.03))),tuple(B@Vector((.014*math.cos(a_),.014*math.sin(a_),.13)))],.0012,5) for a_ in (0,2.1,4.2)]
    L['H'].append(((X+7.72,2.72,1.95),2.0,.05,(1,.45,.12)))
    tubo(P,'latao',[tuple(M@Vector(p)) for p in ((-.50,-.10,1.72),(-.50,-.10,2.35),(-.50,-.002,2.35))],.018,10);PL(P,'art_doc_terminal',tuple(M@Vector((.49,-.5202,.25))),tuple(M@Vector((.67,-.5202,.25))),tuple(M@Vector((.67,-.5202,.50))),tuple(M@Vector((.49,-.5202,.50)))) if 0 else None
    # quadro: origem na dobradica (lado norte), tela virada para +x; cofre de segredo embutido atras
    q,w_,h_=quadro_grande();QY1=3.30+w_/2;movel('quadro',(X+.012,QY1,1.70),q)
    # painel secreto: origem na dobradica sul; face lisa com papel, lambri e a placa do segredo
    q=Peca();D0,D1=2.70,3.90;l_=D1-D0
    quad(q,'papelparede',(0,.004,.96),(0,l_-.004,.96),(0,l_-.004,2.246),(0,.004,2.246)[:3]);caixa(q,'nobre',-.05,.004,.004,-.002,l_-.004,2.246,.003)
    Mq=R('Z',90);lam=Peca();caixa(lam,'nobre',.004,-.030,.004,l_-.004,0,.13,.008,2,None,('y+',));caixa(lam,'nobre',.004,-.040,.91,l_-.004,0,.96,.010,2,None,('y+',))
    for k in range(2): painel(lam,.012+k*l_/2,.012+k*l_/2+l_/2-.024,-.004,.15,.86)
    q.une(lam,Mq);cz=1.66-.0;cy=.60;caixa(q,'aco',-.003,cy-.15,cz-.10,.014,cy+.15,cz+.10,.008,2)
    for s_ in (-1,1):
        for t_ in (-1,1): cil(q,'latao',.009,.012,.019,10,T(0,cy+s_*.128,cz+t_*.078)@R('Y',90),b=.002)
    leque(q,'latao',.16,T(.0142,cy,cz+.055)@R('Z',90)@R('X',90)@T(0,-.03,0),esp=.003);caixa(q,'borracha',.012,cy-.082,cz-.050,.0146,cy+.082,cz+.030,0)
    movel('painels',(X,D0,0),q)
    for k in range(3):
        q=Peca();n=30;r=.038;e_=.021;MA=R('X',90)
        for i in range(n):
            a0_,a1_=2*math.pi*i/n,2*math.pi*(i+1)/n;v=[(r*math.cos(a_),y,r*math.sin(a_)) for a_,y in ((a0_,-e_),(a0_,e_),(a1_,e_),(a1_,-e_))];u0,u1=i/n,(i+1)/n
            q.add(v,[(0,1,2,3)],[[(u0,0),(u0,1),(u1,1),(u1,0)]],'art_segredo')
        for s_ in (-1,1): torno(q,'latao',[(0,s_*e_),(r+.003,s_*e_),(r+.003,s_*(e_+.003)),(0,s_*(e_+.003))][::s_],30,MA@S(1,1,-1) if 0 else R('X',-90))
        movel('num%d'%(k+1),(X-.012,D0+cy+(k-1)*.052,cz-.010),q)
    # vao da passagem: batentes
    for y in (D0,D1): caixa(P,'nobre',X-.36,y-.03,0,X-.055,y+.03,2.28,.008)
    caixa(P,'nobre',X-.36,D0-.03,2.25,X-.055,D1+.03,2.31,.008);quad(P,'nobre',(X-.36,D0,.002),(X,D0,.002),(X,D1,.002),(X-.36,D1,.002))
    # luzes de parede e lustre
    for x,y,nx in ((X+.0,1.55,1),(X+.0,4.90,1),(X+8,1.28,-1)): luminaria(P,P,x,y,1.95,(nx,0),1.1);L['H'].append(((x+nx*.27,y,1.92),6.5,.05,AMB))
    LX,LY=X+4,3.0;tubo(P,'latao',[(LX,LY,H),(LX,LY,2.62)],.012,8);torno(P,'latao',[(0,2.44),(.03,2.45),(.05,2.50),(.03,2.56),(.06,2.60),(.02,2.66),(0,2.66)],22,T(LX,LY,0));torno(P,'latao',[(0,H-.04),(.07,H-.03),(.09,H),(0,H)],22,T(LX,LY,0))
    for k in range(5):
        a_=2*math.pi*k/5+.3;C_,S_=math.cos(a_),math.sin(a_);tubo(P,'latao',[(LX+.04*C_,LY+.04*S_,2.52),(LX+.20*C_,LY+.20*S_,2.42),(LX+.36*C_,LY+.36*S_,2.47),(LX+.36*C_,LY+.36*S_,2.53)],.009,8,curva=.09);torno(P,'latao',[(0,2.525),(.032,2.53),(.036,2.545),(.016,2.55),(.014,2.59),(0,2.59)],16,T(LX+.36*C_,LY+.36*S_,0));torno(P,'lampada',[(0,2.59),(.016,2.595),(.027,2.63),(.014,2.675),(0,2.69)],14,T(LX+.36*C_,LY+.36*S_,0))
    L['H'].append(((LX,LY,2.72),24,.16,AMB));L['Hr'].append(((X+4,7.0,2.4),30,1.2,FRIO));L['Hr'].append(((X+6.0,7.2,1.9),16,.8,(1,.62,.3)))
    # ================= antecamara e escada
    AX0,AX1,AY0,AY1=X-4.36,X-.36,2.20,4.40;fa=[(0,.10,'nobre'),(.10,1.15,'nobre'),(1.15,2.7,'papelparede')]
    parede(P,[(AX0,AY0),(AX1,AY0)],fa,(),1.);parede(P,[(AX1,AY0),(AX1,AY1)],fa,[(D0-AY0,D1-AY0,0,2.25)],1.);parede(P,[(AX1,AY1),(AX0,AY1)],fa,(),1.);parede(P,[(AX0,AY1),(AX0,AY0)],fa,[(AY1-3.90,AY1-2.70,0,2.35)],1.)
    for i in range(4): x=AX0+i;quad(P,'terrazzoalto' if 0 else 'concreto',(x,AY0,0),(x+1,AY0,0),(x+1,AY1,0),(x,AY1,0));quad(P,'concreto',(x,AY1,2.7),(x+1,AY1,2.7),(x+1,AY0,2.7),(x,AY0,2.7))
    for a_,b_ in (((AX0,AY0),(AX1,AY0)),((AX1,AY1),(AX0,AY1))): lambri(P,a_,b_,(),1.15)
    quad(P,'art_tapete_escr',(X-3.4,2.95,.006),(X-1.5,2.95,.006),(X-1.5,3.65,.006),(X-3.4,3.65,.006),[(.1,.1),(.9,.1),(.9,.9),(.1,.9)]);luminaria(P,P,X-1.0,AY1,2.05,(0,-1),1.);L['H'].append(((X-1.0,AY1-.27,2.02),6,.05,AMB))
    w_,h_=1.50,.91;q=Peca()
    v=[(.02,-.10,-h_/2+.10),(.02,-w_+.10,-h_/2+.10),(.02,-w_+.10,h_/2-.10),(.02,-.10,h_/2-.10)];q.add([v[1],v[0],v[3],v[2]],[(0,1,2,3)],[[(0,0),(1,0),(1,1),(0,1)]],'art_quadro_vale');caixa(q,'nobre',-.004,-w_+.03,-h_/2+.03,.012,-.03,h_/2-.03,.002)
    pf=[(0,0),(.018,.0),(.050,.018),(.058,.034),(.046,.050),(.060,.066),(.052,.086),(.026,.100),(.018,.106),(0,.106)]   # (altura, para dentro)
    cs=[((0,-h_/2),(1,1)),((-w_,-h_/2),(-1,1)),((-w_,h_/2),(-1,-1)),((0,h_/2),(1,-1))]
    for k in range(4):
        (ya,za),(sa,ta)=cs[k];(yb,zb),(sb,tb_)=cs[(k+1)%4];n=12;g=[]
        for i in range(n+1):
            t=i/n;l=[]
            for a_,d_ in pf: y0,z0=ya-sa*d_,za+ta*d_;y1,z1=yb-sb*d_,zb+tb_*d_;on=.004*math.sin(t*math.pi*2*7+d_*40)*(1 if .012<d_<.095 else 0);l.append((a_+on,y0+(y1-y0)*t,z0+(z1-z0)*t))
            g.append(l)
        sup(q,'latao',g,None)
    for (y,z),(s_,t_) in cs: leque(q,'latao',.20,T(.052,y-s_*.055,z+t_*.055)@R('X',{(1,1):45,(-1,1):-45,(-1,-1):-135,(1,-1):135}[(s_,t_)])@R('Y',90)@R('Z',90),esp=.012)
    P.une(q,T(X-2.55+0,AY0+.004,1.86)@R('Z',90)@T(0,w_/2,0))
    # painel dos cinco ramais na parede norte
    M=T(X-2.55,AY1,0);caixa(P,'petroleo',-.62,-.16,.92,.62,0,1.86,.018,3,M);caixa(P,'aco',-.57,-.172,.97,.57,-.158,1.81,.008,1,M)
    for k in range(5):
        x=-.44+k*.22;caixa(P,'borracha',x-.055,-.176,1.10,x+.055,-.171,1.13,0,1,M);torno(P,'latao',[(.040,0),(.050,.003),(.050,.010),(.040,.012)],24,M@T(x,-.172,1.45)@R('X',90));cil(P,'borracha',.040,-.002,.001,22,M@T(x,-.172,1.45)@R('X',90));cil(P,'vidro',.016,0,.014,14,M@T(x,-.172,1.68)@R('X',90),b=.006);tubo(P,'latao',[tuple(M@Vector((x,-.08,1.86))),tuple(M@Vector((x,-.08,2.7)))],.014,8)
    torno(P,'latao',[(.05,0),(.064,.003),(.064,.016),(.05,.018)],26,M@T(0,-.172,1.245)@R('X',90));q=Peca();torno(q,'vermelho',[(0,.0),(.044,.0),(.044,.018),(.038,.028),(0,.030)],26,R('X',90));movel('botc',(X-2.55,AY1-.174,1.245),q)
    PL(P,'art_doc_ramais',(X-1.72,AY1-.004,1.30),(X-1.45,AY1-.004,1.30),(X-1.45,AY1-.004,1.675),(X-1.72,AY1-.004,1.675))
    # escada: 24 degraus
    N_=24;RZ=.2;RX=.28;ex=AX0;EY0,EY1=2.70,3.90
    for k in range(N_): z=-RZ*(k+1);x1=ex-RX*k;x0=x1-RX;caixa(P,'concreto',x0-.02,EY0,z-.04,x1,EY1,z+0.,.008,1,None,('x+',));quad(P,'concreto',(x1,EY0,z),(x1,EY1,z),(x1,EY1,z+RZ-.03),(x1,EY0,z+RZ-.03));caixa(P,'latao',x0-.022,EY0+.03,z-.018,x0+.004,EY1-.03,z+.003,.002)
    ZF=-RZ*N_;XF=ex-RX*N_
    for y,inv in ((EY0,0),(EY1,1)):
        for k in range(12):
            xa=ex-(ex-XF)*k/12;xb=ex-(ex-XF)*(k+1)/12;za=ZF*k/12;zb=ZF*(k+1)/12
            for (b0_,b1_,m) in ((-.42,1.0,'azulverde'),(1.0,1.1,'vinho'),(1.1,2.45,'tijolo')):
                f=[(xa,y,za+b0_),(xb,y,zb+b0_),(xb,y,zb+b1_),(xa,y,za+b1_)];quad(P,m,*(f[::-1] if not inv else f))
    for k in range(12):
        xa=ex-(ex-XF)*k/12;xb=ex-(ex-XF)*(k+1)/12;za=ZF*k/12+2.45;zb=ZF*(k+1)/12+2.45;quad(P,'concreto',(xa,EY1,za),(xa,EY0,za),(xb,EY0,zb),(xb,EY1,zb))
    quad(P,'concreto',(ex,EY0,2.35),(ex,EY1,2.35),(ex,EY1,2.45),(ex,EY0,2.45))
    tubo(P,'latao',[(ex,EY1+.07,.92),(ex+.08,EY1+.07,.92),(ex+.08,EY1-.07,.92),(ex-.10,EY1-.07,.84),(XF+.10,EY1-.07,ZF+1.0),(XF+.0,EY1-.07,ZF+.92),(XF-.04,EY1,ZF+.92)],.021,10,curva=.05)
    for k in range(1,7): x=ex-.3-(ex-XF-.5)*k/7;z=ZF*(ex-x)/(ex-XF)+.90;tubo(P,'latao',[(x,EY1,z-.04),(x,EY1-.07,z-.04),(x,EY1-.07,z)],.008,6,curva=.03)
    for k in (.28,.72): x=ex-(ex-XF)*k;z=ZF*k;luminaria(P,P,x,EY0,z+1.85,(0,1),.9);L['H'].append(((x,EY0+.25,z+1.82),5,.05,AMB))
    if ERA>1930:
        ab=random.Random(1930);W_=lambda x,y,a,z:T(x,y,z)@R('Z',a)            # face -y da peca = lado da sala
        for x,y,a,z,w,h in ((X+.0,1.05,90,2.38,.52,.78),(X+.0,5.18,90,2.25,.42,.66),(X+2.0,.0,180,2.32,.62,.82),(X+6.1,.0,180,2.48,.50,.70),(X+8.0,2.02,-90,2.42,.36,.60),(X+8.0,.95,-90,1.55,.34,.46)): AB.papel_solto(P,W_(x,y,a,z),w,h,ab)
        for x,y,z in ((X+4.9,4.35,0),(X+3.1,4.75,0),(X+2.3,3.95,.0),(X+5.55,3.2,.010),(X+4.7,1.5,.010),(X+5.9,.62,0),(X+1.35,1.45,0),(X+1.25,3.72,0),(X+6.55,4.35,0),(X+6.9,3.3,0),(X+3.55,2.35,.010),(X+1.9,5.15,0)): AB.folha(P,x,y,z,ab,'art_doc_maquina' if ab.random()<.3 else 'marfim')
        for x,y in ((dx+.30,dy+.20),(dx-.10,dy-.30),(dx+.80,dy-.34)): AB.folha(P,x,y,DH+.002,ab,onda=.007)
        for x,y,op in ((X+6.85,4.70,1),(X+7.02,5.10,0),(X+6.62,5.02,0),(X+1.75,5.20,0),(X+2.05,4.72,1)): e=AB.livro(P,x,y,0,ab,op)
        AB.livro(P,X+7.06,5.12,.034,ab);AB.cacos(P,X+3.2,5.30,0,ab,.28,12);AB.cacos(P,X+.72,1.38,0,ab,.14,7)
        for x,y,r_ in ((X+.95,4.72,.5),(X+6.95,.95,.5),(X+.8,5.0,.3)): AB.seca(P,x,y,ab,r_,16)
        for x,y in ((X+2.0,.55),(X+6.1,.50),(X+.55,1.9)): AB.cacos(P,x,y,0,ab,.22,10,'reboco',.006,.008,.035)
    COL.extend([[dx-DW/2,dy-DD/2,dx+DW/2,dy+DD/2],[X+1.3,5.48,X+6.7,6],[dx+.05,4.78,.34],[X+2.72,1.95,.46],[X+5.30,1.95,.46],[X+6.55,1.25,.28],[gx,gy,.34],[X+.62,5.35,.24],[X+7.45,.62,.24],[X,.68,X+.54,1.96],[X+7.6,4.0,X+8,5.44],[X+7.46,.74,X+8,1.82],[X+7.38,2.26,X+8,3.78],[X-3.19,4.22,X-1.91,4.4]])
    O['H']=(P,(0,0,0));return O,L
def capsula(P,x,y,z,an,funda=True,topo=None):
    """camara em pe: base com aro, costelas de latao, domo com canos; o vidro e a porta ficam no jogo"""
    M=T(x,y,z)@R('Z',an)   # frente = -y local
    torno(P,'ferro',[(0,0),(.80,0),(.82,.03),(.82,.10),(.74,.14),(.72,.34),(.76,.38),(.76,.44),(.70,.47),(0,.47)],44,M);torno(P,'latao',[(.755,.385),(.772,.39),(.772,.43),(.755,.435)],44,M);torno(P,'latao',[(.815,.035),(.832,.04),(.832,.09),(.815,.095)],44,M)
    torno(P,'ferro',[(.0,2.52),(.66,2.52),(.72,2.55),(.74,2.60),(.74,2.68),(.66,2.74),(.52,2.90),(.30,3.02),(.16,3.05),(.16,3.20),(0,3.20)],44,M);torno(P,'latao',[(.735,2.61),(.755,2.615),(.755,2.665),(.735,2.67)],44,M)
    for k in range(6): a=math.radians(60*k);tubo(P,'latao',[tuple(M@Vector((.655*math.cos(a),.655*math.sin(a),.46))),tuple(M@Vector((.655*math.cos(a),.655*math.sin(a),2.54)))],.017,8)
    for z_ in (1.0,1.95):    # meias cintas atras
        v=[(.655*math.cos(math.radians(a)),.655*math.sin(math.radians(a)),z_) for a in range(0,181,12)];tubo(P,'latao',[tuple(M@Vector(p)) for p in v],.013,8,curva=.02,seg=2)
    g=[]     # encosto inclinado dentro
    for i in range(17):
        a=math.radians(20+140*i/16);g.append([(.56*math.cos(a),.56*math.sin(a)-.0,z_) for z_ in (.47,.9,1.3,1.7,2.1,2.5)])
    sup(P,'aco',g,M,inv=True);almofada(P,'couro',.56,1.55,.12,M@T(0,.44,1.42)@R('X',90),.3,[(x_,y_) for x_ in (-.15,0,.15) for y_ in (-.6,-.4,-.2,0,.2,.4,.6)],26,12,.02);almofada(P,'couro',.30,.20,.12,M@T(0,.38,2.17)@R('X',90),.4)
    for z_ in (1.05,1.55):
        for s_ in (-1,1): tubo(P,'cacau',[tuple(M@Vector(p)) for p in ((s_*.27,.40,z_),(s_*.33,.24,z_-.03),(s_*.36,.10,z_-.14))],.014,6,curva=.05)
    for a in (35,145,90): a=math.radians(a);tubo(P,'latao',[tuple(M@Vector(p)) for p in ((.30*math.cos(a),.30*math.sin(a),2.95),(.34*math.cos(a),.34*math.sin(a),3.45),(.34*math.cos(a),.34*math.sin(a),topo(M@Vector((.34*math.cos(a),.34*math.sin(a),0))) if topo else 4.0))],.035,10,curva=.10)
    torno(P,'latao',[(.055,0),(.066,.004),(.066,.016),(.055,.02)],24,M@T(0,-.742,.24)@R('X',90)@T(0,0,-.02));n=24;v=[(.056*math.cos(2*math.pi*k/n),.056*math.sin(2*math.pi*k/n),-.012) for k in range(n)];P.add(v,[tuple(range(n))],[[(.5+.5*a/.056,.5+.5*b/.056) for a,b,_ in v]],'art_manometro',M@T(0,-.742,.24)@R('X',90))
def monta_I():
    import laboratorio;return laboratorio.monta()
def monta_J():
    """caverna com galpoes, tachos, esteiras e passarelas; so se ve pela janela"""
    random.seed(79);rg=random.Random(79);P=Peca();velho=dict(ESC);ESC.update({k:v*3.2 for k,v in ESC.items() if k!='rocha'},rocha=9.);L={'J':[],'Jr':[]};X=OX+4;G=-9.
    nx,ny=18,12;h=lambda x,y:9.5-.011*(x-X)**2-.006*(y-24)**2+1.5*math.sin(x*.55+1)*math.sin(y*.43)+.9*math.sin(x*1.3)*math.sin(y*1.1+2)
    g=[[(X-34+68*i/nx,6.6+46*j/ny,max(G+1,h(X-34+68*i/nx,6.6+46*j/ny))) for j in range(ny+1)] for i in range(nx+1)];sup(P,'rocha',g,None)
    sup(P,'rocha',[[(X-34+68*i/nx,52.6-2.2*math.sin(i*1.7)*math.sin(j*1.3),G+ (18)*j/6) for j in range(7)] for i in range(nx+1)])
    for s_ in (-1,1): sup(P,'rocha',[[(X+s_*(33-1.8*math.sin(i*2.1+j)),6.6+46*i/8,G+14*j/5) for j in range(6)] for i in range(9)],None,inv=s_>0)
    for i in range(8):
        for j in range(6): quad(P,'concreto',(X-34+8.5*i,6.6+7.7*j,G),(X-34+8.5*(i+1),6.6+7.7*j,G),(X-34+8.5*(i+1),6.6+7.7*(j+1),G),(X-34+8.5*i,6.6+7.7*(j+1),G))
    def galpao(x0,y0,l,d,h_,n):
        caixa(P,'petroleo',x0,y0,G,x0+l,y0+d,G+h_,0);m=10;g=[[(x0-.3+(l+.6)*i,y0+d/2-(d/2+.3)*math.cos(math.pi*j/m),G+h_+d*.28*math.sin(math.pi*j/m)) for j in range(m+1)] for i in (0,1)];sup(P,'zinco',g,None,inv=True)
        v=[(x0,y0+d/2-d/2*math.cos(math.pi*j/m),G+h_+d*.28*math.sin(math.pi*j/m)) for j in range(m+1)];f=tuple(range(m+1));P.add(v,[f,f[::-1]],[uvcaixa(v,f,'petroleo')]*2,'petroleo');v=[(x0+l,y,z) for _,y,z in v];P.add(v,[f,f[::-1]],[uvcaixa(v,f,'petroleo')]*2,'petroleo')
        for k in range(n):
            x=x0+l*(k+.5)/n
            if k%3==1: quad(P,'vinho',(x-.55,y0-.03,G+1.0),(x+.55,y0-.03,G+1.0),(x+.55,y0-.03,G+h_-.4),(x-.55,y0-.03,G+h_-.4));leque(P,'latao',.9,T(x,y0-.04,G+h_*.55)@R('X',90),esp=.02);continue
            for i in range(3):
                for j in range(2): a,b=x-.75+.52*i,G+h_*.45+.62*j;quad(P,'lampada' if rg.random()<.62 else 'vidro',(a,y0-.02,b),(a+.46,y0-.02,b),(a+.46,y0-.02,b+.56),(a,y0-.02,b+.56))
    galpao(X-24,17,15,8,4.6,6);galpao(X-26,30,20,9,5.5,7);galpao(X+13,33,14,8,6.5,5)
    def tacho(x,y,r,h_,tampa=False):
        M=T(x,y,G);torno(P,'latao',[(r,0),(r,h_),(r+.12,h_+.05),(r+.12,h_+.2),(r-.08,h_+.2),(r-.10,h_-.3)],36,M);[torno(P,'ferro',[(r,z_),(r+.07,z_),(r+.07,z_+.16),(r,z_+.16)],36,M) for z_ in (h_*.25,h_*.55,h_*.85)]
        torno(P,'cacau',[(0,h_-.25),(r-.09,h_-.25)],30,M)
        if tampa: torno(P,'latao',[(r+.1,h_+.2),(r*.7,h_+1.0),(.5,h_+1.5),(.5,h_+2.6),(0,h_+2.6)],32,M);tubo(P,'latao',[(x,y,G+h_+2.4),(x,y,G+h_+4),(x+5,y,G+h_+4),(x+5,y+6,G+h_+4),(x+5,y+6,G)],.42,10,curva=.9)
    tacho(X+5.5,15.5,3.0,5.6);tacho(X+14.0,16.5,3.3,6.6,True);tacho(X+1.0,26,2.4,4.6);tacho(X-4.5,36,3,7,True)
    def passa(a,b,z,w=1.1):
        a,b=Vector(a),Vector(b);d=(b-a);l_=d.length;n=Vector((-d.y,d.x)).normalized()*w/2;quad(P,'xadrez',(a.x-n.x,a.y-n.y,z),(b.x-n.x,b.y-n.y,z),(b.x+n.x,b.y+n.y,z),(a.x+n.x,a.y+n.y,z));quad(P,'ferro',(a.x+n.x,a.y+n.y,z-.14),(b.x+n.x,b.y+n.y,z-.14),(b.x-n.x,b.y-n.y,z-.14),(a.x-n.x,a.y-n.y,z-.14))
        for s_ in (-1,1):
            p,q=a+n*s_,b+n*s_;quad(P,'ferro',*((p.x,p.y,z-.14),(q.x,q.y,z-.14),(q.x,q.y,z),(p.x,p.y,z))[::1 if s_<0 else -1]);[tubo(P,'latao',[(p.x,p.y,z+h_),(q.x,q.y,z+h_)],.030,5) for h_ in (.55,1.05)];m=int(l_/2.2)
            for k in range(m+1): r_=p.lerp(q,k/m);cil(P,'latao',.028,z,z+1.05,5,T(r_.x,r_.y,0),tampa=False)
        for k in range(int(l_/7)+1): r_=a.lerp(b,min(1,(k+.1)/(int(l_/7)+.2)));cil(P,'ferro',.13,G,z-.14,8,T(r_.x,r_.y,0),tampa=False)
    passa((X-30,27.6),(X+30,27.6),-1.2);passa((X-9,13),(X-9,27),-2.6);passa((X+9.6,11),(X+9.6,27),-2.0);passa((X-22,45),(X+28,45),2.0)
    def esteira(a,b,w=1.3):
        a,b=Vector(a),Vector(b);d=b-a;n=Vector((-d.y,d.x,0)).normalized()*w/2;quad(P,'borracha',tuple(a-n),tuple(b-n),tuple(b+n),tuple(a+n));m=int(d.length/.7)
        for s_ in (-1,1): p,q=a+n*s_,b+n*s_;tubo(P,'latao',[tuple(p),tuple(q)],.10,5)
        for k in range(m): c_=a.lerp(b,(k+.5)/m)+n*rg.uniform(-.5,.5);pedra(P,'cacau',c_.x,c_.y,c_.z+.16,.5,.4,.32,rg.randrange(999),9)
        for k in range(4): c_=a.lerp(b,(k+.5)/4);cil(P,'ferro',.11,G,c_.z-.02,7,T(c_.x,c_.y,0),tampa=False)
    esteira((X-20,13.5,-7.6),(X-2,21,-4.2));esteira((X-2,31,-3.2),(X+10,22.5,-6.5));esteira((X-6,11.5,-7.4),(X+3.2,14.2,-3.0))
    for k in range(13): x=X-30+5*k+rg.uniform(-1,1);cil(P,'ferro',.20,G,9,8,T(x,rg.choice([23.5,29,39.5]),0),tampa=False)
    for x,y,z in ((X-12,12,2.2),(X-3,15,3.0),(X+6,13,2.6),(X+17,13.5,3.2),(X-17,24,3.0),(X+2,22,3.6),(X+12,26,3.4),(X+24,24,2.6),(X-8,33,3.2),(X+8,38,3.6),(X-20,40,3.0),(X+20,41,3.0)): cone_ind(P,P,x,y,z,h(x,y)+1.,2.2);L['J'].append(((x,y,z-.3),120,.25,(1,.74,.44)))
    L['Jr'].append(((X,26,7),100,3.,FRIO));ESC.update(velho);return {'J':(P,(0,0,0))},L
def monta(sala):
    COL.clear() if sala=='H' else None;r={'H':monta_H,'I':monta_I,'J':monta_J}[sala]()
    f=os.path.join(AQ,'../jogo/assets/modelos/%s_col.json'%sala)
    if sala=='H': json.dump(COL,open(f,'w'))
    return r
