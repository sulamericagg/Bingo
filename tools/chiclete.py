"""Setor 3, goma de mascar (B103) e galeria de servico. x56..80, y0..16, h6. Galeria em U ao sul (y ate -12)."""
import math,random,numpy as np
from geo import *
from skimage import measure
ESC.update(ladrilho=1.6)
def goma(P,pecas,h=.07,mat='chiclete',k=.16,seed=1,ruido=.05,faces=2600,chao=None,cx=()):
    """massa de goma: uniao suave de capsulas (a,b,r0,r1). cx: planos (eixo,sinal,valor) que cortam a massa na parede"""
    A=np.array([p[i] for p in pecas for i in (0,1)],float);R=max(max(p[2],p[3]) for p in pecas)+.25;lo=A.min(0)-R;hi=A.max(0)+R
    g=[np.arange(lo[i],hi[i],h) for i in range(3)];X,Y,Z=np.meshgrid(*g,indexing='ij');D=None
    for a,b,r0,r1 in pecas:
        a,b=np.array(a,float),np.array(b,float);d=b-a;t=np.clip(((X-a[0])*d[0]+(Y-a[1])*d[1]+(Z-a[2])*d[2])/max(d@d,1e-9),0,1);e=np.sqrt((X-a[0]-t*d[0])**2+(Y-a[1]-t*d[1])**2+(Z-a[2]-t*d[2])**2)-(r0+(r1-r0)*t)
        if D is None: D=e
        else: q=np.clip(.5+.5*(e-D)/k,0,1);D=e*(1-q)+D*q-k*q*(1-q)
    D=D+ruido*(np.sin(X*5.1+seed)*np.sin(Y*4.3+seed*2)*np.sin(Z*4.7+seed*3)+.5*np.sin(X*11+Z*7+seed)*np.sin(Y*10-Z*5))
    if chao is not None: D=np.maximum(D,chao-Z)
    for e,s,v in cx: D=np.maximum(D,s*((X,Y,Z)[e]-v))
    if D.min()>=0: return
    v,f,_,_=measure.marching_cubes(np.pad(D,1,constant_values=1.),0,spacing=(h,)*3);v=v+lo-h
    bpy.data.meshes.new('_');me=bpy.data.meshes.new('g');me.from_pydata(v.tolist(),[],f[:,::-1].tolist());o=bpy.data.objects.new('g',me);bpy.context.scene.collection.objects.link(o);m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,faces/len(f));m2=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();vs=[tuple(p.co) for p in m2.vertices];fs=[tuple(p.vertices) for p in m2.polygons]
    c=np.array(vs);F=np.array([q[:3] for q in fs]);vol=np.einsum('ij,ij->i',c[F[:,0]],np.cross(c[F[:,1]],c[F[:,2]])).sum()
    if vol<0: fs=[q[::-1] for q in fs]
    bpy.data.objects.remove(o);e=ESC[mat];c0=c.mean(0)
    def uv(p):  # desdobra em volta do eixo Z: sem emenda por face
        return p
    U=[]
    for q in fs:
        u=[]
        for i in q: x,y,z=vs[i];u.append(((x*.8+y*.6)/e,(z*.9+(y*.8-x*.6)*.45)/e))
        U.append(u)
    P.add(vs,fs,U,mat)
def ninho(P,x,y,rg):
    """teia grossa colada no teto: miolo achatado, bracos que afinam e cordoes pendurados entre eles"""
    c=[((x-.8,y-.3,6.25),(x+.8,y+.3,6.25),.72,.66),((x-.1,y+.8,6.2),(x+.1,y-.8,6.2),.6,.6),((x,y,6.0),(x,y,5.55),.42,.2)];pt=[]
    for i in range(11):
        a=2*math.pi*(i+rg.uniform(-.3,.3))/11;R=rg.uniform(2.1,3.5);q=lambda r,z,d=0:(x+r*math.cos(a+d),y+r*math.sin(a+d),z);d=rg.uniform(-.22,.22);m=q(R*.55,6.05,d)
        c+=[(q(.7,6.1),m,.34,.17),(m,q(R,6.03,d*.4),.17,.05)];pt.append(q(R*rg.uniform(.45,.8),5.98,d))
        if i%2==0: c.append((m,(m[0]+.05,m[1],m[2]-rg.uniform(.45,.95)),.13,.02))
    for i in range(11):
        a,b=np.array(pt[i]),np.array(pt[(i+1)%11]);sg=rg.uniform(.25,.6);l=[a+(b-a)*t/5-np.array([0,0,sg*4*t/5*(1-t/5)]) for t in range(6)];c+=[(tuple(l[t]),tuple(l[t+1]),.05,.05) for t in range(5)]
    goma(P,c,.05,seed=14,faces=7000,ruido=.03,k=.2,cx=((2,1,6.0),))
def presa(P,p,n,seed):
    """goma grudada na parede: mancha achatada com dedos e escorrido, e um bico de onde sai o fio"""
    rg=random.Random(seed);n=np.array([n[0],n[1],0.]);t=np.array([-n[1],n[0],0.]);p=np.array(p,float);w=p-n*.17;c=[(tuple(w-t*.05),tuple(w+t*.05),.19,.19),(tuple(w),tuple(p+n*.02),.12,.03)]
    for i in range(8):
        a=2*math.pi*(i+rg.uniform(-.3,.3))/8;R=rg.uniform(.28,.52)*(1.35 if math.sin(a)<-.5 else 1);e=w+n*.055+t*math.cos(a)*R+np.array([0,0,math.sin(a)*R]);c.append((tuple(w+n*.03),tuple(e),.11,.02))
    for dx in (-.07,.06): z=min(.95,p[2]-.1)*rg.uniform(.5,.95);f=w+n*.07+t*dx;c+=[(tuple(f),tuple(f-np.array([0,0,z])),.055,.018),(tuple(f-np.array([0,0,z])),tuple(f-np.array([0,0,z+.04])),.035,.03)]
    goma(P,c,.026,seed=seed,faces=1100,ruido=.006,k=.07,cx=((0 if n[0] else 1,-1 if n.sum()>0 else 1,float((p-n*.1)[0 if n[0] else 1])),))
def pingos(P,x,y,z0,n,rg,esp=.5,L=(.3,1.4)):
    for i in range(n):
        a,b=x+rg.uniform(-esp,esp),y+rg.uniform(-esp,esp);l=rg.uniform(*L);r=rg.uniform(.008,.022)
        torno(P,'chiclete',[(0,-l-r*2.4),(r*1.5,-l-r*1.2),(r*.9,-l+.03),(r*.5,-l*.6),(r*.6,-l*.25),(r*2.2,0)],7,T(a,b,z0))
def monta():
    random.seed(21);rg=random.Random(21);O={};L={'C':[],'Cr':[]};AMB=(1,.72,.42);VER=(1,.07,.03)
    movel=lambda n,pos,P:O.__setitem__(n,(P,pos));P=Peca()
    FX=[(0,.35,'azulvinho'),(.35,2.2,'azulejo'),(2.2,2.6,'azulvinho'),(2.6,6,'reboco')]
    parede(P,[(80,16),(56,16)],FX,[(80-69.5,80-66.5,0,3.0)]);parede(P,[(56,0),(80,0)],FX,[(1.4,3.6,0,2.5),(20.8,23,0,2.5)])
    parede(P,[(56,16),(56,0)],FX,[(6.5,9.5,0,3.0)]);parede(P,[(80,0),(80,16)],FX)
    for z in (2.2,2.6):
        for a,b in (((80,15.98),(56,15.98)),((56,.02),(80,.02)),((56.02,16),(56.02,0)),((79.98,0),(79.98,16))): tubo(P,'latao',[(*a,z),(*b,z)],.015,6)
    for i in range(12):
        for j in range(8): quad(P,'ladrilho',(56+i*2,j*2,0),(58+i*2,j*2,0),(58+i*2,j*2+2,0),(56+i*2,j*2+2,0))
        for j in range(4): quad(P,'concreto',(56+i*2,j*4+4,6),(58+i*2,j*4+4,6),(58+i*2,j*4,6),(56+i*2,j*4,6))
    for x in (60,64,68,72,76): caixa(P,'concreto',x-.18,0,5.55,x+.18,16,6,.03,1,None,('z+',))
    # vaos
    def moldura(x0,x1,y,h,s):
        for x in (x0,x1): caixa(P,'azulvinho',x-.14,y-.2,0,x+.14,y+.2,h+.14,.04,2)
        caixa(P,'azulvinho',x0-.139,y-.199,h-.02,x1+.139,y+.199,h+.26,.04,2)
    moldura(66.5,69.5,16,3,1);moldura(57.4,59.6,0,2.5,1);moldura(76.8,79,0,2.5,1)
    for y in (6.5,9.5): caixa(P,'azulvinho',55.8,y-.14,0,56.2,y+.14,3.14,.04,2)
    caixa(P,'azulvinho',55.801,6.36,2.98,56.199,9.64,3.26,.04,2)
    for k in range(10):
        if k>=6: caixa(P,'petroleo',55.9,6.5,k*.3,55.98,9.5,k*.3+.29,.02,1)
    quad(P,'concreto',(55.7,9.5,0),(55.7,6.5,0),(55.7,6.5,3),(55.7,9.5,3))
    PL=lambda m,a,b,c,d:quad(P,m,a,b,c,d,[(0,0),(1,0),(1,1),(0,1)])
    PL('art_placa_wafer',(67.15,15.97,3.34),(68.85,15.97,3.34),(68.85,15.97,3.93),(67.15,15.97,3.93))
    PL('art_cartaz_goma',(70.6,15.975,2.75),(72.5,15.975,2.75),(72.5,15.975,5.35),(70.6,15.975,5.35));PL('art_logo_goma',(56.025,10.4,2.85),(56.025,13.6,2.85),(56.025,13.6,4.7),(56.025,10.4,4.7))
    def door(l,mat='petroleo',n=10,eixo='x'):
        Q=Peca()
        for k in range(n): caixa(Q,mat,-l/2,-.04,k*.3,l/2,.04,k*.3+.29,.02,2)
        return Q
    Q=door(2.72);leque(Q,'latao',1.4,T(0,-.045,1.25)@R('X',90),esp=.025);movel('porta4',(68,16.05,0),Q)
    movel('grade1',(77.9,-.05,0),door(1.92,'vermelho',8));movel('grade2',(58.5,-.05,0),door(1.92,'vermelho',8))
    # faixa creme do passeio: porta oeste -> porta norte
    for a,b,c,d in ((56.3,7.6,66.9,8.4),(67.6,9.1,68.4,15.8)): quad(P,'terracreme',(a,b,.004),(c,b,.004),(c,d,.004),(a,d,.004))
    ar=[(66.9+1.1*math.sin(t*math.pi/12)-0,0) for t in range(7)]
    for k in range(6):
        t0,t1=k*math.pi/12,(k+1)*math.pi/12;f=lambda r,t:(66.9+r*math.sin(t),9.1-r*math.cos(t),.004);quad(P,'terracreme',f(.7,t0),f(1.5,t0),f(1.5,t1),f(.7,t1))
    # ---------------- misturador
    bx,by=62.6,4.2;caixa(P,'vinho',60.3,1.7,0,61.7,3.5,4.4,.09,3);caixa(P,'vinho',60.2,1.6,0,61.8,3.6,.35,.05,2);caixa(P,'ferro',60.35,1.75,4.4,61.65,3.45,4.55,.03)
    tubo(P,'vinho',[(61,2.6,4.0),(61.9,3.5,4.15),(bx,by,4.15)],.42,14,curva=.3);torno(P,'vinho',[(0,3.55),(.42,3.55),(.5,3.65),(.56,3.9),(.56,4.5),(.46,4.72),(0,4.78)],24,T(bx,by,0))
    for z in (3.72,4.4): torno(P,'latao',[(.555,z-.03),(.585,z-.03),(.585,z+.03),(.555,z+.03)],24,T(bx,by,0))
    torno(P,'latao',[(.25,.62),(.7,.7),(1.1,.95),(1.34,1.35),(1.42,1.8),(1.42,2.02),(1.5,2.04),(1.5,2.1),(1.36,2.1),(1.33,1.8),(1.2,1.4),(.8,1.15),(0,1.1)],34,T(bx,by,0));torno(P,'ferro',[(.9,0),(.95,.06),(.55,.14),(.4,.5),(.36,.66)],26,T(bx,by,0))
    for a in (45,165,285): caixa(P,'ferro',.5,-.09,.05,1.25,.09,.2,.02,1,T(bx,by,0)@R('Z',a));caixa(P,'vinho',1.12,-.08,.1,1.3,.08,1.15,.03,1,T(bx,by,0)@R('Z',a))
    Q=Peca();cil(Q,'ferro',.07,-1.9,.05,14)
    for a in (0,180): tubo(Q,'ferro',[tuple(R('Z',a)@Vector(v)) for v in ((0,0,-.9),(.7,0,-1.0),(.85,0,-1.6),(.4,0,-2.1),(0,0,-2.15))],.05,8,curva=.2)
    movel('batedor',(bx,by,3.55),Q)
    caixa(P,'latao',60.9,3.5,1.25,61.5,3.56,2.0,.02);
    for k,m in ((0,'vermelho'),(1,'turquesa'),(2,'amarelo')): cil(P,m,.05,0,.04,14,T(61.03+k*.17,3.56,1.8)@R('X',-90),b=.01)
    goma(P,[((bx,by,1.75),(bx,by,1.85),1.1,1.0),((bx+.7,by+.9,2.0),(bx+1.0,by+1.3,1.5),.34,.24),((bx+1.0,by+1.3,1.5),(bx+1.1,by+1.5,.4),.22,.34),((bx+1.2,by+1.5,.1),(bx+1.9,by+1.7,.02),.5,.3),((bx+1.1,by+1.4,.05),(bx+.6,by+2.0,.02),.4,.22),((bx+1.2,by-.4,2.05),(bx+1.55,by-.5,1.3),.26,.13),((bx+1.55,by-.5,1.3),(bx+1.6,by-.5,.2),.1,.22)],.075,seed=3,faces=6000,chao=.0)
    # ---------------- estantes (noroeste)
    for y in (11.4,13.9):
        for x in (59.6,61.2,62.8,64.4):
            for yy in (y,y+.6): caixa(P,'ferro',x-.03,yy-.03,0,x+.03,yy+.03,2.5,.006)
        for z in (.18,.85,1.5,2.15): caixa(P,'madeira',59.55,y-.05,z,64.45,y+.65,z+.035,.006)
        for z in (.215,.885,1.535,2.185):
            x=59.75
            while x<64.1:
                w=rg.uniform(.22,.5);h=rg.uniform(.16,.42)
                if rg.random()<.72: caixa(P,rg.choice(['madeira','marfim','marfim','vinho','latao']),0,0,0,w,rg.uniform(.3,.5),h,.012,1,T(x,y+rg.uniform(0,.08),z)@R('Z',rg.uniform(-5,5)))
                x+=w+rg.uniform(.05,.22)
    goma(P,[((60.1,11.4,1.5),(60.0,11.25,1.5),.3,.2),((60.0,11.3,1.3),(60,11.2,.4),.12,.06),((60.3,11.5,1.55),(60.9,11.4,1.6),.22,.1)],.05,seed=5,faces=1500)
    goma(P,[((64.4,11.5,1.9),(64.5,11.2,1.8),.28,.2),((64.4,11.4,1.7),(64.4,11.3,.6),.12,.05)],.05,seed=6,faces=1500)
    # ---------------- puxador de goma (nordeste)
    caixa(P,'vinho',72.6,11.9,0,75.6,13.5,.5,.05,2);caixa(P,'petroleo',72.9,12.3,.5,75.3,13.3,2.9,.09,3);caixa(P,'latao',73.1,12.27,2.45,75.1,12.31,2.72,.01);torno(P,'ferro',[(.9,-.06),(.97,-.06),(.97,.06),(.9,.06),(.9,-.06)],34,T(72.78,12.8,1.7)@R('Y',90))
    for a in range(0,180,45): caixa(P,'ferro',-.92,-.035,-.03,.92,.035,.03,.01,1,T(72.78,12.8,1.7)@R('Y',90)@R('Z',a))
    Q=Peca();cil(Q,'latao',.12,0,.16,18,R('X',90))
    for s in (-1,1): tubo(Q,'latao',[(0,-.1,0),(s*.6,-.1,0),(s*.6,-.62,0),(s*.6,-.7,.12)],.035,8,curva=.1)
    movel('braco',(74.1,12.28,1.6),Q)
    goma(P,[((73.5,11.9,1.6),(74.7,11.9,1.6),.2,.2),((73.5,11.8,1.6),(73.2,11.75,.5),.12,.22),((74.7,11.8,1.6),(75.1,11.6,.3),.13,.25),((73.2,11.7,.05),(72.6,11.3,.02),.36,.2),((75.1,11.5,.05),(75.5,11.1,.02),.4,.2),((74.6,12.3,2.35),(75.5,12.3,2.72),.2,.24),((75.5,12.1,2.6),(75.55,11.95,1.9),.1,.02)],.06,seed=8,faces=4500,chao=0.)
    # ---------------- esteira e cortador (sudeste)
    for y in (2.55,4.25): caixa(P,'vinho',66.4,y-.06,.62,75.2,y+.06,.98,.02)
    for x in (66.7,68.8,70.9,73,74.9):
        for y in (2.6,4.2): caixa(P,'vinho',x-.06,y-.06,0,x+.06,y+.06,.65,.012)
        caixa(P,'ferro',x-.03,2.6,.2,x+.03,4.2,.27,.008)
    for k in range(27): cil(P,'ferro',.045,2.6,4.2,8,T(66.6+k*.33,0,.84)@R('X',-90)@T(0,0,0))
    Q=Peca()
    for k in range(5): quad(Q,'borracha',(66.5+k*1.72-70.8,-.76,0),(68.22+k*1.72-70.8,-.76,0),(68.22+k*1.72-70.8,.76,0),(66.5+k*1.72-70.8,.76,0))
    for k in range(25): caixa(Q,'borracha',66.72+k*.33-70.8,-.74,.0,66.78+k*.33-70.8,.74,.022,.004,1,None,('z-',))
    movel('esteira',(70.8,3.4,.9),Q)
    for y in (2.2,4.38): caixa(P,'vinho',75.15,y-.0,0,76.35,y+.24,2.35,.05,2)
    caixa(P,'vinho',75.1,2.15,2.3,76.4,4.67,2.75,.06,2);caixa(P,'amarelo',75.09,2.5,2.34,75.1,4.3,2.68,0);PL('art_placa_corte',(75.085,4.25,2.36),(75.085,2.55,2.36),(75.085,2.55,2.66),(75.085,4.25,2.66))
    for n,z in (('rolo1',1.62),('rolo2',.94)):
        Q=Peca();cil(Q,'ferro',.27,-.95,.95,22,R('X',90));
        for k in range(14):
            for w in (-.72,-.36,0,.36,.72): M=R('Y',k*360/14+w*20)@T(.27,w,0)@R('Y',90);torno(Q,'latao',[(.035,-.01),(.02,.05),(0,.075)],4,M)
        movel(n,(75.75,3.4,z),Q)
    caixa(P,'latao',75.35,4.62,.95,76.15,4.68,1.75,.02);cil(P,'ferro',.06,0,.07,14,T(75.75,4.68,1.35)@R('X',-90))
    Q=Peca();cil(Q,'ferro',.05,0,.09,12,R('X',-90));tubo(Q,'ferro',[(0,.08,0),(0,.08,.36)],.024,8);cil(Q,'madeira',.032,0,.2,12,T(0,.08,.36)@R('X',-90),b=.01);movel('manivela',(62.35,11.55,1.62),Q)
    # comando da esteira
    caixa(P,'ferro',73.35,4.95,0,73.47,5.07,1.0,.01);caixa(P,'amarelo',73.2,4.88,.98,73.62,5.12,1.42,.03,2)
    cil(P,'vermelho',.045,0,.05,16,T(73.32,5.12,1.2)@R('X',-90),b=.012);Q=Peca();cil(Q,'turquesa',.055,0,.05,16,R('X',-90),b=.012);movel('botao2',(73.49,5.12,1.2),Q)
    tubo(P,'ferro',[(73.41,5.0,.02),(73.41,4.7,.03),(75.2,4.7,.03)],.02,6)
    goma(P,[((67.9,3.9,.95),(68.1,4.35,1.05),.24,.18),((68.0,4.3,1.0),(68.0,4.45,.1),.12,.16)],.05,seed=11,faces=700,chao=0)
    goma(P,[((76.0,4.5,1.0),(76.3,4.55,1.0),.16,.2),((76.3,4.6,.9),(76.35,4.7,.05),.1,.2)],.05,seed=12,faces=500,chao=0)
    # painel de forca (oeste)
    caixa(P,'vinho',56.0,10.5,1.0,56.24,11.5,2.1,.04,3);caixa(P,'ferro',56.235,10.58,1.08,56.25,11.42,2.02,.01);leque(P,'latao',.34,T(56.252,11.0,1.82)@R('Z',90)@R('X',90),esp=.01)
    for y in (10.75,11.0,11.25):
        for z in (1.28,1.58): caixa(P,'latao',56.25,y-.035,z-.02,56.28,y+.035,z+.02,.004)
        if y!=11.0: cil(P,'marfim',.03,1.3,1.56,12,T(56.285,y,0))
    for y in (10.7,11.3): tubo(P,'vinho',[(56.1,y,2.1),(56.1,y,5.9)],.05,10)
    Q=Peca();cil(Q,'marfim',.03,-.1,.1,12);cil(Q,'latao',.034,-.13,-.09,12);cil(Q,'latao',.034,.09,.13,12);movel('fusivel',(75.35,12.05,2.72),Q)
    # mesa com papeis, bancos, tambores
    caixa(P,'madeira',56.35,13.2,.76,57.35,15.2,.81,.01)
    for x in (56.45,57.25):
        for y in (13.3,15.1): caixa(P,'madeira',x-.035,y-.035,0,x+.035,y+.035,.76,.006)
    for i in range(9): caixa(P,rg.choice(['marfim','vinho']),0,0,0,.18,.12,.05,.004,1,T(56.5+rg.random()*.5,14.3+rg.random()*.7,.81+(i%3)*.05)@R('Z',rg.uniform(0,90)))
    for x,y in ((79.3,15.3),(78.6,15.4),(79.35,14.5),(65.6,.7),(66.3,.6),(64.9,.55),(70.3,15.35)): torno(P,rg.choice(['petroleo','vinho','ferro']),[(0,0),(.29,0),(.3,.02),(.29,.05),(.29,.29),(.305,.31),(.29,.33),(.29,.58),(.305,.6),(.29,.62),(.29,.85),(.3,.88),(.27,.88),(.265,.86),(0,.86)],18,T(x,y,0))
    # teto: tubos, ninho de goma e pingos
    for k,(r,m) in enumerate(((.11,'turquesa'),(.07,'latao'),(.09,'vinho'))): y=14.2+k*.32;tubo(P,m,[(56.1,y,5.2),(79.9,y,5.2)],r,12)
    for k,(r,m) in enumerate(((.09,'petroleo'),(.06,'latao'))): x=78.4+k*.3;tubo(P,m,[(x,.1,5.0),(x,15.9,5.0)],r,10)
    ninho(P,68,9,rg)
    pingos(P,68,9,5.98,20,rg,1.5);pingos(P,62.5,5,5.9,8,rg,1.5,(.2,.9));pingos(P,74,12,5.9,9,rg,1.6,(.2,1.1))
    goma(P,[((56.0,6.9,.3),(56.0,9.1,.5),.7,.8),((56.0,7.2,1.6),(56.0,8.8,1.9),.65,.6),((56.0,7.0,2.7),(56.0,9.2,2.8),.35,.3),((56.5,7.4,.05),(57.3,7.1,.02),.4,.2),((56.5,8.6,.05),(57.1,9.3,.02),.4,.2)],.08,seed=17,faces=4500,chao=0.,cx=((0,-1,55.75),))
    for i,(x,y,r) in enumerate(((65.6,12.6,.7),(71.6,7.4,.9),(77.6,8.2,.7),(59.0,10.0,.5),(70.2,13.6,.6),(64.9,1.6,.6),(67.2,8.7,.34),(66.0,15.6,.5))): monte(P,'chiclete',x,y,r,.06 if i<6 else .16,30+i,22,5)
    for i,(p,n) in enumerate((((79.9,9.5,1.4),(-1,0)),((56.1,5.9,1.5),(1,0)),((70.5,15.9,1.45),(0,-1)),((66.0,15.85,.5),(0,-1)),((67.5,15.9,1.6),(0,-1)),((56.1,12.6,1.6),(1,0)),((79.9,5.2,1.3),(-1,0)))): presa(P,p,n,40+i)
    for x,y in ((60,8),(65,12.3),(71.6,5.6),(77,9.5),(63.4,7.2),(73.5,8.6)): cone_ind(P,P,x,y,4.2,5.56,1.15);L['C'].append(((x,y,4.08),40,.09,AMB))
    for x,y,nx,ny in ((68,15.97,0,-1),(77.9,.03,0,1),(56.03,11.9,1,0),(58.5,.03,0,1)): z=3.02 if y<1 else 4.2 if y>15 else 2.75;luminaria(P,P,x,y,z,(nx,ny),1.1);L['Cr'].append(((x+nx*.25,y+ny*.25,z),16,.07,VER))
    # ================= galeria de servico em U: leste (77.9) -> sul (-10.5) -> oeste (58.5)
    G=[(0,.25,'azulvinho'),(.25,1.5,'azulejo'),(1.5,1.7,'azulvinho'),(1.7,2.8,'tijolo')]
    parede(P,[(76.6,-.2),(76.6,-9.2),(59.8,-9.2),(59.8,-.2)][::1],G);parede(P,[(57.2,-.2),(57.2,-11.8),(79.2,-11.8),(79.2,-.2)],G)
    for a,b in (((79.2,-.2),(76.6,-.2)),((59.8,-.2),(57.2,-.2))): parede(P,[a,b],G,[(.2,2.4,0,2.5)])
    def piso(x0,y0,x1,y1):
        nx,ny=max(1,round((x1-x0)/2)),max(1,round((y1-y0)/2));dx,dy=(x1-x0)/nx,(y1-y0)/ny
        for i in range(nx):
            for j in range(ny): a,b,c,d=x0+i*dx,y0+j*dy,x0+i*dx+dx,y0+j*dy+dy;quad(P,'terrazzo',(a,b,0),(c,b,0),(c,d,0),(a,d,0));quad(P,'concreto',(a,d,2.8),(c,d,2.8),(c,b,2.8),(a,b,2.8))
    piso(76.6,-9.2,79.2,-.2);piso(57.2,-9.2,59.8,-.2);piso(57.2,-11.8,79.2,-9.2)
    for x0,x1 in ((76.8,79),(57.4,59.6)): quad(P,'terrazzo',(x0,-.2,0),(x1,-.2,0),(x1,0,0),(x0,0,0))
    for k,(r,m) in enumerate(((.09,'turquesa'),(.05,'latao'),(.07,'vinho'))): tubo(P,m,[(76.85+k*.2,-.3,2.6),(76.85+k*.2,-9.55-k*.2,2.6),(59.5-k*.2,-9.55-k*.2,2.6),(59.5-k*.2,-.3,2.6)],r,10,curva=.25)
    # cano baixo: passa agachado
    Q=Peca()
    for z,r in ((-.34,.13),(0,.1),(.34,.13)): tubo(Q,'vermelho',[(0,1.24,z),(0,-1.24,z)],r,14);torno(P,'ferro',[(.0,-.01),(r+.07,-.01),(r+.07,.05),(0,.05)],14,T(72.4,-9.21,1.76+z)@R('X',90));torno(P,'ferro',[(.0,-.01),(r+.07,-.01),(r+.07,.05),(0,.05)],14,T(72.4,-11.79,1.76+z)@R('X',-90))
    movel('canos',(72.4,-10.5,1.76),Q)
    def pilha(x0,y0,x1,y1,n,sd):
        q=random.Random(sd)
        for z in range(n): d=.05;caixa(P,'madeira',x0+q.uniform(0,d),y0+q.uniform(0,d),z*.62,x1-q.uniform(0,d),y1-q.uniform(0,d),z*.62+.6,.02);caixa(P,'ferro',x0-.005,y0-.005,z*.62+.25,x1+.005,y1+.005,z*.62+.3,.004)
    pilha(67.7,-10.35,68.7,-9.25,2,1);pilha(64.1,-11.75,65.1,-10.65,2,2);pilha(78.15,-5.6,79.15,-4.4,2,3)
    # guilhotina e alavanca
    for x in (57.28,59.72): caixa(P,'vinho',x-.09,-6.75,0,x+.09,-6.25,2.8,.03,2)
    caixa(P,'vinho',57.2,-6.8,2.3,59.8,-6.2,2.8,.03,2);Q=door(2.3,'ferro',7);[caixa(Q,'amarelo',-1.15+k*.46,-.05,0,-1.15+k*.46+.23,.05,.16,.004) for k in range(5)];movel('guilhotina',(58.5,-6.5,0),Q)
    caixa(P,'vinho',57.2,-5.4,.9,57.42,-4.8,1.7,.03,2);Q=Peca();cil(Q,'latao',.05,0,.07,14,R('Y',90));caixa(Q,'latao',.04,-.022,-.02,.07,.022,.34,.008);cil(Q,'vermelho',.035,-.12,.12,14,T(.075,0,.34)@R('X',90),b=.018);movel('alav2',(57.42,-5.1,1.25),Q)
    caixa(P,'vinho',59.62,-1.5,1.1,59.8,-1.15,1.6,.02,2);Q=Peca();cil(Q,'turquesa',.06,0,.05,16,R('Y',-90),b=.012);movel('botao3',(59.62,-1.32,1.35),Q)
    for i,(x,y) in enumerate(((78.7,-7.8),(74.5,-9.7),(61.2,-11.3),(59.3,-8.6))): monte(P,'chiclete',x,y,.55,.08,60+i,20,5)
    pingos(P,70.5,-10.5,2.78,7,rg,.9,(.1,.6));pingos(P,77.9,-3,2.78,5,rg,.8,(.1,.5))
    for x,y in ((77.9,-3.6),(74.8,-10.5),(66.4,-10.5),(61.2,-10.5),(58.5,-3.4)): luminaria(P,P,x,y,2.55);L['C'].append(((x,y,2.3),12,.07,AMB))
    for x,y,nx,ny in ((79.19,-10.5,-1,0),(70.2,-11.79,0,1),(57.21,-10.5,1,0),(59.79,-5.1,-1,0)): luminaria(P,P,x,y,2.1,(nx,ny));L['Cr'].append(((x+nx*.24,y+ny*.24,2.1),9,.06,VER))
    O['C']=(P,(0,0,0));return O,L
