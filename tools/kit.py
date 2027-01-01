"""Objetos de cenario modelados pelas pranchas de referencia. Cada funcao devolve uma Peca apoiada em z=0, centrada em x,y."""
import math,random,os,numpy as np
from geo import *
ESC.update(papelao=.9,zinco=.9,palha=.35,cordao=.16,aco=1.1,tecido=.8,tabua=.7,trapo=.5,sacaria=.5)
_caixa=caixa
def caixa(P,mat,x0,y0,z0,x1,y1,z1,*a,**k):
    o=len(P.f);ov=len(P.v);M=a[2] if len(a)>2 else k.get('M');_caixa(P,mat,x0,y0,z0,x1,y1,z1,*a,**k)
    if mat!='tabua': return
    d=(abs(x1-x0),abs(y1-y0),abs(z1-z0));L=d.index(max(d));I=M.inverted() if M else None;u0,v0=random.random(),random.random()   # veio sempre no comprido da tabua
    for i in range(o,len(P.f)):
        p=[(I@Vector(P.v[q])) if I else Vector(P.v[q]) for q in P.f[i]];n=(p[1]-p[0]).cross(p[2]-p[0]);ax=max(range(3),key=lambda q:abs(n[q]));r=[q for q in range(3) if q!=ax];c=L if L in r else r[1];b=[q for q in r if q!=c][0];P.uv[i]=[(q[b]/.7+u0,q[c]/.7+v0) for q in p]
pi=math.pi;cs=lambda a:(math.cos(a),math.sin(a))
def faz(f):
    def g(*a,M=None,**k):
        Q=Peca();f(Q,*a,**k)
        if M is None: return Q
        N=Peca();N.une(Q,M);return N
    return g
def grupo(mat,v,f,e=None):  # malha livre com uv de caixa
    Q=Peca();Q.add(v,f,[uvcaixa(v,x,mat) for x in f],mat);return Q
def chapa(Q,mat,pts,z0,z1,furo=None):
    """contorno 2D (anti-horario) com espessura; furo = raio de um furo redondo central"""
    n=len(pts);v=[(x,y,z) for z in (z0,z1) for x,y in pts]
    if furo is None: f=[tuple(range(n,2*n)),tuple(range(n))[::-1]]
    else:
        v+=[(furo*cs(math.atan2(y,x))[0],furo*cs(math.atan2(y,x))[1],z) for z in (z0,z1) for x,y in pts];f=[]
        for k in range(n): q=(k+1)%n;f+=[(n+k,n+q,3*n+q,3*n+k),(q,k,2*n+k,2*n+q),(2*n+k,3*n+k,3*n+q,2*n+q)]
    f+=[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)];Q.add(v,f,[uvcaixa(v,x,mat) for x in f],mat)
@faz
def engradado(Q,w=.8,d=.6,h=.55,seed=0):
    r=random.Random(seed);e=.03;t=.07;n=max(3,round(w/.13))
    caixa(Q,'tabua',-w/2+e*.9,-d/2+e*.9,e,w/2-e*.9,d/2-e*.9,h-e*.9,0)
    for s in (-1,1):   # tabuas em pe, com fresta
        for k in range(n):
            a=-w/2+e+(w-2*e)*k/n;y=s*(d/2-e*.62)+r.uniform(-.003,.003);caixa(Q,'tabua',a+.003,y-.007,e,a+(w-2*e)/n-.003,y+.007,h-e,0,1,None,('y+' if s<0 else 'y-','z+','z-'))
        for k in range(max(2,round(d/.13))):
            m=max(2,round(d/.13));a=-d/2+e+(d-2*e)*k/m;x=s*(w/2-e*.62)+r.uniform(-.003,.003);caixa(Q,'tabua',x-.007,a+.003,e,x+.007,a+(d-2*e)/m-.003,h-e,0,1,None,('x+' if s<0 else 'x-','z+','z-'))
        for z in (0,h-t): caixa(Q,'tabua',-w/2,s*d/2-(e if s>0 else 0),z,w/2,s*d/2+(0 if s>0 else e),z+t,0);caixa(Q,'tabua',s*w/2-(e if s>0 else 0),-d/2+e,z,s*w/2+(0 if s>0 else e),d/2-e,z+t,0)
        for x in (-1,1): caixa(Q,'tabua',x*(w/2-t/2)-t/2,s*d/2-(e if s>0 else 0),t,x*(w/2-t/2)+t/2,s*d/2+(0 if s>0 else e),h-t,.005)
        L=math.hypot(w-2*t,h-2*t);caixa(Q,'tabua',-L/2,-.011,-t*.42,L/2,.011,t*.42,0,1,T(0,s*(d/2-.012),h/2)@R('Y',-math.degrees(math.atan2(h-2*t,w-2*t))))
    for k in range(max(3,round(d/.14))): m=max(3,round(d/.14));a=-d/2+d*k/m;caixa(Q,'tabua',-w/2+t,max(a,-d/2+e)+.003,h-.022,w/2-t,min(a+d/m,d/2-e)-.003,h-.010+r.uniform(0,.006),0,1,None,('z-',))
@faz
def papelao(Q,w=.5,d=.4,h=.34,seed=0,aberta=False,rotulo=None):
    r=random.Random(seed);b=.012;am=lambda:r.uniform(-.012,.012);v=[];nx=4
    for z,g in ((0,0),(h*.5,.010),(h-.004,-.004)):   # paredes estufadas e cantos amassados
        for (x0,y0),(x1,y1) in (((-1,-1),(1,-1)),((1,-1),(1,1)),((1,1),(-1,1)),((-1,1),(-1,-1))):
            for k in range(nx):
                t=k/nx;B=g*math.sin(pi*t);x=x0+(x1-x0)*t;y=y0+(y1-y0)*t;v.append((x*w/2+(B if abs(x)==1 else 0)*x+am()*.4,y*d/2+(B if abs(y)==1 else 0)*y+am()*.4,z+(am()*.5 if z else 0)))
    n=4*nx;f=[(i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k) for i in range(2) for k in range(n)];Q.une(grupo('papelao',v,f))
    if aberta:
        for s in (-1,1): caixa(Q,'papelao',-w/2,0,-.003,w/2,d*.45,.003,0,1,T(0,s*d/2,h)@R('Z',0 if s>0 else 180)@R('X',-38-r.random()*20));caixa(Q,'papelao',-d/2,0,-.003,d/2,d*.4,.003,0,1,T(s*w/2,0,h)@R('Z',-90*s)@R('X',-50))
        quad(Q,'papelao',(-w/2,-d/2,.04),(w/2,-d/2,.04),(w/2,d/2,.04),(-w/2,d/2,.04))
    else:
        for s in (-1,1): caixa(Q,'papelao',-w/2+.002,0,-.004,w/2-.002,d/2-.003,.002,0,1,T(0,s*d/2,h)@R('Z',0 if s<0 else 180)@R('X',r.uniform(0,2.2)))
        caixa(Q,'juta',-w/2-.006,-.028,h-.002,w/2+.006,.028,h+.008,0);[caixa(Q,'juta',s*(w/2+.006)-.003,-.028,h-.09,s*(w/2+.006)+.003,.028,h+.006,0) for s in (-1,1)]
    if rotulo:
        k=min(w*.74,h*1.5)
        for s in (-1,1): y=s*(d/2+.0115);a,c=-s*-k/2,-s*k/2;q=[(a if s>0 else -k/2,y,h*.48-k/4),(c if s>0 else k/2,y,h*.48-k/4),(c if s>0 else k/2,y,h*.48+k/4),(a if s>0 else -k/2,y,h*.48+k/4)];Q.add(q,[(0,1,2,3)],[[(0,0),(1,0),(1,1),(0,1)]],rotulo)
@faz
def pallet(Q,w=1.2,d=.9,seed=0,quebra=True):
    r=random.Random(seed)
    for y in (-1,0,1):
        caixa(Q,'tabua',-w/2,y*(d/2-.05)-.05,0,w/2,y*(d/2-.05)+.05,.02,.003)
        for x in (-1,0,1): caixa(Q,'tabua',x*(w/2-.06)-.06,y*(d/2-.05)-.045,.02,x*(w/2-.06)+.06,y*(d/2-.05)+.045,.10,.005)
    for x in (-1,0,1): caixa(Q,'tabua',x*(w/2-.06)-.05,-d/2,.10,x*(w/2-.06)+.05,d/2,.12,.003)
    for k in range(7):
        y=-d/2+.06+(d-.12)*k/6;M=T(0,y,.12)@R('Z',r.uniform(-.8,.8))
        if quebra and k in (2,5): caixa(Q,'tabua',-w/2,-.045,0,(e:=r.uniform(.06,.16)),.045,.018,.004,1,M);lasca(Q,e+.01,.045,M,r)
        else: caixa(Q,'tabua',-w/2,-.045,0,w/2,.045,.018,.004,1,M)
def lasca(Q,x,l,M,r):  # ponta quebrada de tabua
    for k in range(4): y=-l+2*l*k/4;e=r.uniform(.05,.2);v=[(x-.1,y,0),(x-.1,y+l/2,0),(x+e,y+l*.3,.004),(x-.1,y,.017),(x-.1,y+l/2,.017),(x+e,y+l*.3,.010)];f=[(0,2,1),(3,4,5),(0,3,5,2),(1,2,5,4)];Q.add(v,f,[uvcaixa(v,q,'tabua') for q in f],'tabua',M)
@faz
def barril(Q,r=.31,h=.86):
    n=20;p=[(r*(.80+.20*math.sin(pi*k/8)**.8),h*k/8) for k in range(9)]
    for k in range(n):   # aduelas separadas
        a0,a1=2*pi*(k+.03)/n,2*pi*(k+.97)/n;v=[(q*cs(a)[0],q*cs(a)[1],z) for q,z in p for a in (a0,a1)];f=[(i*2,i*2+1,i*2+3,i*2+2) for i in range(8)];Q.add(v,f,[[(k*.13+(j in (1,2))*.1,(z0+(j>1)*h/8)) for j in range(4)] for z0 in [h*i/8 for i in range(8)]],'tabua')
    torno(Q,'cacau',[(r*.79,.02),(r*.97,h*.5),(r*.79,h-.05)],n);cil(Q,'tabua',r*.77,h-.06,h-.035,n);torno(Q,'tabua',[(r*.74,h-.04),(r*.74,h),(r*.80,h),(r*.80,h-.04)],n)
    for z in (.07,.22,.64,.79): q=lambda y:r*(.80+.20*math.sin(pi*y)**.8)+.006;torno(Q,'ferro',[(q(z)-.01,z*h-.025),(q(z-.02/h),z*h-.025),(q(z+.02/h),z*h+.025),(q(z)-.01,z*h+.025)],n*2)
    cil(Q,'tabua',.03,0,.03,10,T(0,-r-.005,h*.5)@R('X',90),b=.006)
def vaso(Q,mat,p,n=28,esp=.004):  # parede fina com dentro e fora
    torno(Q,mat,p+[(max(r-esp,0),z+esp*.5) for r,z in p[::-1]],n)
@faz
def balde(Q,mat='latao',r=.15,h=.26,alca=70):
    vaso(Q,mat,[(0,.012),(r*.74,.012),(r*.76,0),(r*.78,.014),(r*.97,h-.012)]);torno(Q,mat,[(r*.95,h-.012),(r*1.01,h-.012),(r*1.025,h-.003),(r*1.0,h+.004),(r*.95,h)],28)
    q=Peca();tubo(q,'ferro',[(r*1.03*math.cos(pi*k/12),0,r*1.12*math.sin(pi*k/12)) for k in range(13)],.005,6,0,1);Q.une(q,T(0,0,h-.025)@R('X',alca))
    for s in (-1,1): cil(Q,mat,.018,0,.012,10,T(s*r*.97,0,h-.025)@R('Y',90*s),b=.003)
@faz
def latatampa(Q,mat='latao',r=.15,h=.26):
    torno(Q,mat,[(0,0),(r*1.02,0),(r*1.03,.01),(r,.016),(r,h*.80),(r*1.02,h*.81),(r*1.02,h*.83),(r,h*.84),(r,h*.9),(r*1.05,h*.9),(r*1.05,h*.97),(r*1.0,h),(r*.35,h*1.05),(.018,h*1.06),(.014,h*1.13),(.04,h*1.17),(.04,h*1.21),(.02,h*1.24),(0,h*1.24)],32)
def bico(Q,mat,p,puxa,n=28,esp=.004):   # torno com bico na frente (-y)
    L=p+[(max(r-esp,0),z+esp*.4) for r,z in p[::-1]];zt=max(z for _,z in p);v=[];m=len(L)
    for r,z in L:
        for k in range(n): a=2*pi*k/n;w=max(0,-math.sin(a))**5*max(0,(z/zt-.68)/.32)**1.4;v.append((r*math.cos(a),r*math.sin(a)-puxa*w,z+.025*w))
    f=[(i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k) for i in range(m-1) for k in range(n)];Q.add(v,f,[uvcaixa(v,q,mat) for q in f],mat)
@faz
def jarra(Q,mat='latao',h=.34):
    bico(Q,mat,[(.001,.004),(.105,.004),(.112,0),(.112,.03),(.106,.036),(.108,.05),(.074,h*.72),(.078,h*.735),(.073,h*.75),(.088,h)],.07);q=Peca();P_=[(0,.072,h*.93),(0,.13,h*.98),(0,.155,h*.8),(0,.13,h*.5),(0,.098,h*.34)];tubo(q,mat,P_,.009,8,.05,5);Q.une(q)
@faz
def funil(Q,mat='latao',r=.14): vaso(Q,mat,[(.016,0),(.022,.11),(.024,.135),(r*.98,.29),(r*1.03,.295),(r*1.03,.302)]);tubo(Q,mat,[(0,r*.9,.28),(0,r*1.45,.285),(0,r*1.4,.20),(0,r*.55,.215)],.007,8,.04,4)
def cantos(w,d,r,n=5): return [(sx*(w/2-r)+r*math.cos(a+pi/2*k/n),sy*(d/2-r)+r*math.sin(a+pi/2*k/n)) for sx,sy,a in ((1,1,0),(-1,1,pi/2),(-1,-1,pi),(1,-1,1.5*pi)) for k in range(n+1)]
@faz
def bandeja(Q,mat='latao',w=.56,d=.38):
    A=cantos(w-.03,d-.03,.05);B=cantos(w,d,.06);n=len(A);v=[(x,y,.004) for x,y in A]+[(x,y,.034) for x,y in B]+[(x*1.02,y*1.02,.036) for x,y in B]+[(x*1.02,y*1.02,.028) for x,y in B]+[(x,y,0) for x,y in A];f=[tuple(range(n)),tuple(range(4*n,5*n))[::-1]]+[(i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k)[::-1] for i in range(4) for k in range(n)];f[2:2+n]=[q for q in f[2:2+n]]
    Q.une(grupo(mat,v,f));[tubo(Q,mat,[(s*w*.50,-.06,.034),(s*(w/2+.05),-.055,.055),(s*(w/2+.05),.055,.055),(s*w*.50,.06,.034)],.007,8,.03,4) for s in (-1,1)]
@faz
def vassoura(Q,seed=0):
    r=random.Random(seed);cil(Q,'tabua',.013,.40,1.45,10,b=.005);torno(Q,'palha',[(0,.44),(.028,.43),(.034,.38),(.055,.33),(.085,.25),(.10,.14),(.108,.05),(0,.05)],22,S(1.25,.52,1))
    for z,w in ((.38,.045),(.28,.095),(.26,.099)): torno(Q,'ferro',[(w*.9,z-.004),(w*.98,z-.004),(w*.98,z+.004),(w*.9,z+.004)],20,S(1.25,.55,1))
    for k in range(64): a=r.uniform(0,2*pi);c,s=cs(a);q=.8+.25*r.random();x0,y0,x1,y1=.11*c*q,.045*s*q,(.15+.02*r.random())*c*q,.062*s*q;e=.005;v=[(x0-e,y0,.18),(x0+e,y0,.18),(x1+e*.4,y1,r.uniform(0,.03)),(x1-e*.4,y1,r.uniform(0,.03))];Q.add(v,[(0,1,2,3),(3,2,1,0)],[[(k*.07,0),(k*.07+.03,0),(k*.07+.03,.5),(k*.07,.5)]]*2,'palha')
@faz
def esfregao(Q,seed=0):
    r=random.Random(seed);cil(Q,'tabua',.014,.32,1.45,10,b=.005);cil(Q,'ferro',.022,.30,.40,12,b=.004);caixa(Q,'ferro',-.085,-.03,.27,.085,.03,.31,.01,2)
    for k in range(22): a=2*pi*k/22+r.uniform(-.1,.1);c,s=cs(a);q=.6+.4*r.random();R_=.10+.07*q;tubo(Q,'cordao',[(c*.07*q,s*.022*q,.29),(c*.12*q,s*.06*q,.20),(c*R_,s*R_*.75,.08),(c*(R_+.01),s*(R_*.8),.012),(c*(R_+.045),s*(R_*.8+.035),.010)],.011,5,.04,1)
@faz
def pa(Q):
    for v,f in (([(-.15,-.16,.002),(.15,-.16,.002),(.13,.10,.02),(-.13,.10,.02),(-.13,.12,.12),(.13,.12,.12),(-.15,-.15,.012),(.15,-.15,.012)],[(0,1,2,3),(3,2,1,0),(3,2,5,4),(4,5,2,3),(0,3,4,6),(6,4,3,0),(1,7,5,2),(2,5,7,1)]),): Q.add(v,f,[uvcaixa(v,q,'zinco') for q in f],'zinco')
    q=Peca();cil(q,'zinco',.016,0,.12,12);cil(q,'tabua',.015,.10,.72,10,b=.006);Q.une(q,T(0,.12,.10)@R('X',-14))
@faz
def lixeira(Q,r=.24,h=.62,tampa=True,n=72):
    L=[(0,.86,0),(.03,.86,0),(.05,.84,0),(.09,.85,1),(.80,.97,1),(.84,.99,0),(.90,1,0),(.92,1.02,0),(.94,1.0,0)];v=[]
    for z,q,c in L:
        for k in range(n): a=2*pi*k/n;w=r*q*(1-.045*c*(1 if k%4 in (0,1) else 0));v.append((w*math.cos(a),w*math.sin(a),z*h))
    f=[(i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k) for i in range(len(L)-1) for k in range(n)];Q.add(v,f,[[((q%n+(n if j in (1,2) and q%n==0 else 0))/n*2,(q//n)*.12) for j,q in enumerate(x)] for x in f],'zinco')
    if tampa: tampalixo(Q,r,h*.93)
    else: torno(Q,'cacau',[(0,h*.55),(r*.9,h*.6)],20)
    for s in (-1,1): tubo(Q,'ferro',[(s*r*.96,-.06,h*.74),(s*(r+.035),-.06,h*.70),(s*(r+.035),.06,h*.70),(s*r*.96,.06,h*.74)],.006,6,.02,3)
def tampalixo(Q,r,z): torno(Q,'zinco',[(0,z+.075),(r*.45,z+.066),(r*.48,z+.058),(r*.8,z+.045),(r*.84,z+.034),(r*1.05,z+.022),(r*1.07,z+.01),(r*1.05,z),(0,z+.03)],36);tubo(Q,'ferro',[(-.065,0,z+.06),(-.055,0,z+.11),(.055,0,z+.11),(.065,0,z+.06)],.007,8,.02,3)
@faz
def pano(Q,w=.5,d=.4,h=.10,seed=0,mat='trapo',cai=None):
    """pano jogado: dobras; cai(x,y) da a altura do apoio"""
    r=random.Random(seed);n=26;fs=[(r.uniform(5,16),r.uniform(-16,16),r.uniform(0,6),r.uniform(.4,1)) for _ in range(6)];v=[]
    for i in range(n+1):
        for k in range(n+1):
            a,b=i/n-.5,k/n-.5;z=sum(q*abs(math.sin(x*a+y*b+p)) for x,y,p,q in fs)/3.2;bo=min(.5-abs(a),.5-abs(b))*2;x,y=a*w*(1-.18*z)+.02*math.sin(b*17),b*d*(1-.18*z)+.02*math.sin(a*19);v.append((x,y,(cai(x,y) if cai else 0)+.004+h*z*min(1,bo*3.5+.12)))
    f=[(i*(n+1)+k,(i+1)*(n+1)+k,(i+1)*(n+1)+k+1,i*(n+1)+k+1) for i in range(n) for k in range(n)];U=lambda q:((q//(n+1))/n*w/.8,(q%(n+1))/n*d/.8);Q.add(v,f,[[U(q) for q in x] for x in f],mat)
@faz
def escova(Q,seed=0):
    r=random.Random(seed);C=cantos(.20,.07,.03);chapa(Q,'tabua',C,.045,.08)
    for i in range(12):
        for k in range(4): x,y=-.082+i*.0149,-.024+k*.016;a,b=x*1.15+r.uniform(-.006,.006),y*1.4+r.uniform(-.006,.006);e=.005;v=[(x-e,y,.046),(x+e,y,.046),(a+e*1.3,b,0),(a-e*1.3,b,0),(x,y-e,.046),(x,y+e,.046),(a,b+e*1.3,0),(a,b-e*1.3,0)];f=[(0,1,2,3),(3,2,1,0),(4,5,6,7),(7,6,5,4)];Q.add(v,f,[[(i*.1,0),(i*.1+.03,0),(i*.1+.03,.15),(i*.1,.15)]]*4,'palha')
@faz
def carrinho(Q,seed=0):
    w,d=.80,.46
    for z in (.26,.78):
        caixa(Q,'tabua',-w/2,-d/2,z,w/2,d/2,z+.02,.002)
        for s in (-1,1): caixa(Q,'aco',-w/2,s*d/2-.008,z-.02,w/2,s*d/2+.008,z+.06,.003);caixa(Q,'aco',s*w/2-.008,-d/2,z-.02,s*w/2+.008,d/2,z+.06,.003)
    for x in (-1,1):
        for y in (-1,1): caixa(Q,'aco',x*w/2-.018,y*d/2-.018,.15 if x>0 else .2,x*w/2+.018,y*d/2+.018,.86,.003)
    for y in (-1,1):
        roda(Q,.16,T(-w/2+.06,y*(d/2+.035),.16)@R('X',90));cil(Q,'borracha',.05,-.014,.014,16,T(w/2,y*d/2,.05)@R('X',90),b=.006);caixa(Q,'ferro',w/2-.018,y*d/2-.02,.05,w/2+.018,y*d/2+.02,.16,.004)
    tubo(Q,'ferro',[(-w/2+.06,-d/2-.05,.16),(-w/2+.06,d/2+.05,.16)],.01,8);tubo(Q,'aco',[(-w/2,-d/2,.8),(-w/2-.02,-d/2,1.0),(-w/2-.16,-d/2,1.06),(-w/2-.16,d/2,1.06),(-w/2-.02,d/2,1.0),(-w/2,d/2,.8)],.016,10,.06,4)
    Q.une(balde('zinco',.13,.2,80),T(-.12,.04,.80));Q.une(escova(seed),T(.25,-.1,.80)@R('Z',30));Q.une(latatampa('zinco',.11,.24),T(.20,.02,.28));caixa(Q,'aco',-.32,-.16,.28,.02,.16,.52,.01,2);caixa(Q,'ferro',-.325,-.165,.44,.025,.165,.455,.003);tubo(Q,'ferro',[(-.22,0,.52),(-.21,0,.56),(-.09,0,.56),(-.08,0,.52)],.007,6,.015,2)
def roda(Q,r,M):
    torno(Q,'borracha',[(r*.84,-.018),(r*.98,-.018),(r,-.006),(r,.006),(r*.98,.018),(r*.84,.018)],30,M);torno(Q,'ferro',[(r*.78,-.014),(r*.86,-.014),(r*.86,.014),(r*.78,.014),(r*.78,-.014)],30,M);cil(Q,'ferro',r*.18,-.03,.03,14,M,b=.005);[caixa(Q,'ferro',r*.1,-.009,-.007,r*.8,.009,.007,0,1,M@R('Z',k*45)) for k in range(8)]
@faz
def cadeira(Q,seed=0,quebrada=True):
    r=random.Random(seed)
    for x in (-.19,.19): caixa(Q,'tabua',x-.02,-.20,0,x+.02,-.16,.44,.005);tubo(Q,'tabua',[(x,.21,0),(x,.18,.44),(x,.27,.94)],.021,6,.1,3);caixa(Q,'tabua',x-.011,-.17,.18,x+.011,.19,.215,.003);caixa(Q,'tabua',x-.012,-.18,.37,x+.012,.19,.43,.003)
    for y in (-.18,.18): caixa(Q,'tabua',-.18,y-.011,.13 if y<0 else .22,.18,y+.011,.165 if y<0 else .255,.003);caixa(Q,'tabua',-.18,y-.012,.37,.18,y+.012,.43,.003)
    for k in range(6):
        x=-.19+k*.0655;M=T(0,0,.44)
        if quebrada and k in (2,3): caixa(Q,'tabua',x,-.215,0,x+.062,-.06,.018,.003,1,M@R('X',-3));continue
        caixa(Q,'tabua',x,-.215,0,x+.062,.20,.018,.003,1,M@R('Y',r.uniform(-2,2)))
    for z,y,h_ in ((.52,.20,.04),(.86,.255,.09)): caixa(Q,'tabua',-.18,-.009,0,.18,.009,h_,.004,1,T(0,y,z)@R('X',-11))
    for k in range(5): x=-.13+k*.065;caixa(Q,'tabua',x-.012,-.006,0,x+.012,.006,.34,.002,1,T(0,.205,.54)@R('X',-10)@R('Y',0 if k!=3 or not quebrada else 9))
@faz
def banqueta(Q):
    torno(Q,'cacau',[(0,.60),(.15,.595),(.175,.60),(.182,.62),(.175,.645),(.14,.655),(0,.652)],28);cil(Q,'ferro',.016,.40,.6,12);[torno(Q,'ferro',[(.015,z),(.021,z+.006),(.015,z+.012)],12) for z in [.44+.018*k for k in range(7)]];cil(Q,'ferro',.035,.48,.53,14,b=.006)
    for k in range(4): c,s=cs(pi/4+k*pi/2);tubo(Q,'aco',[(c*.02,s*.02,.50),(c*.13,s*.13,.48),(c*.17,s*.17,.22),(c*.22,s*.22,.01)],.014,8,.07,4);cil(Q,'ferro',.024,0,.016,10,T(c*.222,s*.222,0),b=.004)
    tubo(Q,'ferro',[(.178*cs(2*pi*k/28)[0],.178*cs(2*pi*k/28)[1],.20) for k in range(29)],.010,6,0,1)
@faz
def armario(Q,w=.9,d=.45,h=1.75,abre=0):
    caixa(Q,'aco',-w/2,-d/2,.14,w/2,d/2,h,.008,1,None,('y-',));caixa(Q,'aco',-w/2-.012,-d/2-.02,h,w/2+.012,d/2+.005,h+.025,.006);caixa(Q,'cacau',-w/2+.02,-d/2+.06,.16,w/2-.02,-d/2+.07,h-.02,0);caixa(Q,'aco',-w/2+.01,-d/2,.14,w/2-.01,-d/2+.1,.17,.002)
    for x in (-1,1):
        for y in (-1,1): v=[(x*w/2,y*d/2,.15),(x*(w/2-.10),y*d/2,.15),(x*(w/2-.02),y*(d/2+.01),0),(x*(w/2+.01),y*(d/2+.01),0),(x*w/2,y*(d/2-.10),.15),(x*(w/2+.01),y*(d/2-.02),0)];f=[(0,1,2,3),(3,2,1,0),(0,3,5,4),(4,5,3,0)];Q.add(v,f,[uvcaixa(v,q,'aco') for q in f],'aco')
        M=T(x*w/2,-d/2-.004,0)@R('Z',(-abre if x<0 else abre*.0));s=-x;q=Peca();a,b=sorted((s*.006,s*(w/2-.003)));caixa(q,'aco',a,-.016,.17,b,0,h-.01,.005,2)
        for z0 in (.28,h-.30):
            for k in range(4): m=s*w/4;caixa(q,'ferro',m-.07,-.026,z0+k*.032,m+.07,-.014,z0+k*.032+.014,.005)
        caixa(q,'ferro',s*(w/2-.055)-.016,-.024,h*.5,s*(w/2-.055)+.016,-.014,h*.5+.13,.006);caixa(q,'latao',s*(w/2-.055)-.007,-.038,h*.5+.03,s*(w/2-.055)+.007,-.02,h*.5+.10,.004);[cil(q,'ferro',.009,z,z+.07,8,T(s*.002,-.016,0)) for z in (.3,h*.5,h-.35)];Q.une(q,M)
@faz
def bancada(Q,w=1.7,d=.68,h=.86):
    caixa(Q,'tabua',-w/2-.03,-d/2-.03,h-.055,w/2+.03,d/2+.02,h,.01,2);caixa(Q,'tabua',-w/2,d/2-.02,h,w/2,d/2+.02,h+.09,.006);caixa(Q,'aco',-w/2+.02,-d/2+.01,h-.13,w/2-.02,-d/2+.03,h-.055,.003)
    for x in (-w/2+.04,w/2-.04,w/2-.50):
        for y in (-d/2+.04,d/2-.04): caixa(Q,'aco',x-.032,y-.032,0,x+.032,y+.032,h-.055,.005);caixa(Q,'ferro',x-.045,y-.045,0,x+.045,y+.045,.02,.003)
    caixa(Q,'tabua',-w/2+.03,-d/2+.03,.17,w/2-.5,d/2-.03,.20,.005);x0,x1=w/2-.49,w/2-.05;caixa(Q,'aco',x0,-d/2+.03,.12,x1,d/2-.03,h-.06,.003)
    for k in range(3): z=.15+k*.215;caixa(Q,'aco',x0+.025,-d/2+.005,z,x1-.025,-d/2+.035,z+.195,.006,2);torno(Q,'latao',[(0,0),(.045,0),(.04,.02),(0,.026)],14,T((x0+x1)/2,-d/2+.006,z+.10)@R('X',90)@S(1,.5,1),ang=360)
@faz
def prateleira(Q,w=1.3,d=.42,h=1.95,n=5):
    for x in (-1,1):
        for y in (-1,1): caixa(Q,'ferro',x*w/2-.022,y*d/2-.022,0,x*w/2+.022,y*d/2+.022,h,.003)
    for k in range(n): z=.1+(h-.2)*k/(n-1);caixa(Q,'tabua',-w/2+.02,-d/2+.005,z,w/2-.02,d/2-.005,z+.022,.003);[caixa(Q,'ferro',-w/2,s*d/2-.008,z-.03,w/2,s*d/2+.008,z+.024,.002) for s in (-1,1)]
    L=math.hypot(w,h-.3)
    for s in (-1,1): caixa(Q,'ferro',-L/2,-.003,-.012,L/2,.003,.012,0,1,T(0,d/2+.012,h/2)@R('Y',s*math.degrees(math.atan2(h-.3,w))))
@faz
def entulho(Q,r=.8,tipo=0,seed=0):
    """tipo 0 tijolo+concreto, 1 laje com vergalhao, 2 azulejo, 3 po, 4 reboco pintado"""
    g=random.Random(seed+tipo*77);H=0 if tipo==5 else r*(.34 if tipo==3 else .27);H and monte(Q,'concreto',0,0,r,H,seed+3,30,8);alt=lambda x,y:H*max(0,1-math.hypot(x,y)/r)**1.35
    def pos(a=.9): t,d=g.uniform(0,2*pi),r*a*g.random()**.55;return d*math.cos(t),d*math.sin(t)
    for k in range(int(34+30*r)): x,y=pos(1.08);s=g.uniform(.025,.085);pedra(Q,g.choice(['concreto','concreto','tijolo','reboco']),x,y,alt(x,y)+s*.18,s*1.3,s,s*.8,seed*99+k,8)
    def tij(n,a=.75):
        for k in range(n): x,y=pos(a);q=1 if g.random()<.45 else .55;caixa(Q,'tijolo',-.10*q,-.05,-.03,.10*q,.05,.03,.010,2,T(x,y,alt(x,y)+.028)@R('Z',g.uniform(0,360))@R('X',g.uniform(-24,24))@R('Y',g.uniform(-16,16)))
    def laje(n,mat,w,e,a=.45):
        for k in range(n):
            x,y=pos(a);m=7;L=[(w*g.uniform(.34,.6)*math.cos(2*pi*i/m)*1.25,w*g.uniform(.34,.6)*math.sin(2*pi*i/m)) for i in range(m)];z=Peca();chapa(z,mat,L,-e/2,e/2);Q.une(z,T(x,y,alt(x,y)+w*.13+e*.2)@R('Z',g.uniform(0,360))@R('X',g.uniform(14,34)))
    if tipo==0: tij(7);laje(2,'concreto',.42*r,.11)
    elif tipo==1:
        laje(3,'concreto',.62*r,.12,.35);tij(5)
        for k in range(3): x,y=pos(.4);t=g.uniform(0,6.28);c,s=cs(t);z=alt(x,y);tubo(Q,'ferro',[(x,y,z),(x+.03*c,y+.03*s,z+.30*r),(x+.16*c,y+.16*s,z+.40*r),(x+.30*c,y+.30*s,z+.22*r)],.008,6,.1,5)
    elif tipo==2: laje(6,'azulcreme',.24,.02,.7);laje(4,'azulejo',.22,.02,.7);tij(4)
    elif tipo==3: tij(2)
    elif tipo==5: tij(3);laje(2,'reboco',.3*r,.03,.5)   # so cacos soltos, para piso limpo
    else: tij(6);laje(2,'turquesa',.44*r,.10,.4)
def dentada(r,n,esp=.1,raios=6,furo=.18,mat='ferro'):
    """engrenagem de verdade: dentes no contorno, aro, raios e cubo"""
    Q=Peca();q=2*pi*r/n*.5;C=[]
    for k in range(n):
        for a,w in ((-.30,.90),(-.17,1.0),(.17,1.0),(.30,.90)): c,s=cs(2*pi*(k+a)/n);C.append((c*(r*w if w==1 else r-q*1.1),s*(r*w if w==1 else r-q*1.1)))
    ri=(r-q*1.1)*(.84 if raios else furo/.9);chapa(Q,mat,C,-esp/2,esp/2,ri if raios else r*furo)
    if raios: [caixa(Q,mat,r*furo,-r*.055,-esp*.3,ri+.004,r*.055,esp*.3,.008,1,R('Z',360*k/raios)) for k in range(raios)]
    torno(Q,mat,[(r*furo*.5,-esp*.72),(r*furo*1.25,-esp*.72),(r*furo*1.3,-esp*.66),(r*furo*1.3,esp*.66),(r*furo*1.25,esp*.72),(r*furo*.5,esp*.72),(r*furo*.5,-esp*.72)],24);return Q
@faz
def corrente(Q,pts,r=.012,l=.075,mat='ferro'):
    """elos ao longo de um caminho"""
    W=[Vector(p) for p in pts];tot=[0]
    for i in range(1,len(W)): tot.append(tot[-1]+(W[i]-W[i-1]).length)
    def em(s):
        for i in range(1,len(W)):
            if s<=tot[i]+1e-9: t=(s-tot[i-1])/(tot[i]-tot[i-1]);return W[i-1].lerp(W[i],t),(W[i]-W[i-1]).normalized()
        return W[-1],(W[-1]-W[-2]).normalized()
    k=0;s=l/2
    while s<tot[-1]:
        p,d=em(s);M=T(*p)@d.to_track_quat('X','Z').to_matrix().to_4x4()@R('X',90*(k%2)+45);a=l*.60;b=l*.30;z=Peca();P_=[((a-b)*(1 if math.cos(t)>=0 else -1)+b*math.cos(t),b*math.sin(t),0) for t in [2*pi*i/12+.001 for i in range(13)]];tubo(z,mat,P_,r,4,0,1);Q.une(z,M);s+=l*.80;k+=1
@faz
def parafuso(Q,r=.012,l=.07): cil(Q,'ferro',r*1.9,0,r*1.2,6,b=.001);cil(Q,'ferro',r,r*1.2,l,10);[torno(Q,'ferro',[(r*.98,z),(r*1.14,z+r*.16),(r*.98,z+r*.32)],10) for z in [l*.35+r*.9*k for k in range(int(l*.6/(r*.9)))]]
@faz
def porca(Q,r=.022,h=.018): torno(Q,'ferro',[(r*.55,0),(r,0),(r,h),(r*.55,h),(r*.55,0)],6)
@faz
def ferragem(Q,r=.4,seed=0):
    g=random.Random(seed);monte(Q,'ferro',0,0,r*.9,r*.3,seed,22,6)
    for k in range(24):
        t,d=g.uniform(0,6.28),r*g.random()**.6;x,y=d*math.cos(t),d*math.sin(t);z=r*.3*max(0,1-d/(r*.9))**1.3+.02;M=T(x,y,z)@R('Z',g.uniform(0,360))@R('X',g.uniform(40,140));q=k%5
        Q.une(parafuso(.013,g.uniform(.07,.13)) if q<2 else porca(.03,.024) if q==2 else dentada(g.uniform(.05,.10),12,.025,0,.3) if q==3 else grupo('ferro',*(lambda L:([(a,b,c) for a in (-L,L) for b in (-.018,.018) for c in (-.004,.004)],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]))(g.uniform(.06,.14))),M)
@faz
def mangueira(Q,r=.30,voltas=4,e=.022):
    P_=[];n=20
    for k in range(voltas*n+1): a=2*pi*k/n;q=r*(.62+.38*((k/n)%2 if (k/n)%2<1 else 2-(k/n)%2));P_.append((q*math.cos(a),q*math.sin(a),e+e*1.55*(k/n)*.72+.006*math.sin(a*3)))
    P_+=[(P_[-1][0]+.06,P_[-1][1]+.16,e*1.6),(P_[-1][0]+.09,P_[-1][1]+.32,e*1.05)];tubo(Q,'borracha',P_,e,9,0,1);a,b=Vector(P_[-2]),Vector(P_[-1]);M=T(*b)@(b-a).to_track_quat('Z','Y').to_matrix().to_4x4();torno(Q,'latao',[(e*.7,-.03),(e*1.15,-.03),(e*1.15,.02),(e*1.4,.02),(e*1.4,.05),(e*1.15,.055),(e*1.15,.09),(e*.8,.09),(e*.8,0)],18,M)
@faz
def bobina(Q,r=.38,w=.5):
    M=T(0,0,r)@R('Y',90)
    for s in (-1,1): torno(Q,'tabua',[(.05,s*w/2-.018),(r,s*w/2-.018),(r,s*w/2+.018),(.05,s*w/2+.018),(.05,s*w/2-.018)],32,M);[cil(Q,'ferro',.02,s*(w/2+.012)-.01,s*(w/2+.012)+.01,6,M@T(.17*cs(k*pi/2+.5)[0],.17*cs(k*pi/2+.5)[1],0)) for k in range(4)]
    n=14;e=(w-.05)/n;[torno(Q,'borracha',[(r*.64+e*.5*math.sin(pi*i/2),-w/2+.025+e*(k+i/2)) for i in range(3)]+[(r*.55,-w/2+.025+e*(k+1)),(r*.55,-w/2+.025+e*k)],22,M) for k in range(n)];tubo(Q,'borracha',[(w*.1,r*.66,r),(w*.1,r*.72,r*.4),(w*.12,r*.8,.014),(w*.5,r*1.3,.013),(w*.2,r*1.7,.013)],.012,7,.12,4)
@faz
def fios_(Q,r=.28,seed=0):
    g=random.Random(seed)
    for k in range(5): ph=[g.uniform(0,6.28) for _ in range(3)];q=r*g.uniform(.7,1);tubo(Q,'borracha',[(q*(.75+.25*math.sin(t*1.5+ph[0]))*math.cos(t+ph[1]),q*(.75+.25*math.sin(t*2.5+ph[2]))*math.sin(t+ph[1])*.85,.014+.012*k+.010*math.sin(t*3+ph[0])) for t in [i*.35 for i in range(20+k*2)]],.009,6,0,1)
@faz
def placaesm(Q,nome,w=.6,p=(0,0,0)):
    """placa esmaltada com espessura, curvada, quatro parafusos ja pintados; virada para -y"""
    h=w/2
    if nome=='102': h=w*.615;C=[(w/2*.985*math.cos(2*pi*k/36),h/2*.975*math.sin(2*pi*k/36)) for k in range(36)]
    elif nome=='producao': a,b=.060*w,.115*w;C=[(w/2-a,h/2),(-w/2+a,h/2),(-w/2+a,h/2-b*.55),(-w/2,h/2-b),(-w/2,-h/2+b),(-w/2+a,-h/2+b*.55),(-w/2+a,-h/2),(w/2-a,-h/2),(w/2-a,-h/2+b*.55),(w/2,-h/2+b),(w/2,h/2-b),(w/2-a,h/2-b*.55)]
    else: C=cantos(w*.992,h*.985,.035*w,4)
    f=lambda x,y,z:(x,-(z+.012*(1-(2*x/w)**2)),y);n=len(C);v=[f(x,y,.012) for x,y in C];Q.add(v,[tuple(range(n))],[[(x/w+.5,y/h+.5) for x,y in C]],'art_esm_'+nome);v=[f(x*1.006,y*1.01,z) for z in (.0,.0105) for x,y in C];g=[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)];Q.add(v,g,[uvcaixa(v,q,'ferro') for q in g],'ferro');caixa(Q,'ferro',-w*.3,-.006,-h*.3,w*.3,0,h*.3,0)

def _sacos(n): return np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)),'arte/sacos_%s.npz'%n))
@faz
def grao(Q,seed=0):  # amendoa de cacau
    r=random.Random(seed);l=.013*r.uniform(.85,1.2);torno(Q,'cacau',[(.001,-l),(l*.36,-l*.72),(l*.52,-l*.1),(l*.46,l*.45),(l*.22,l*.88),(.001,l)],7,R('Y',90)@S(.72,1,1))
def graos(Q,x,y,r,n,seed=0,z=0,dx=0):
    g=random.Random(seed)
    for k in range(n): t,d=g.uniform(0,6.28),r*g.random()**.75;Q.une(grao(seed+k%5),T(x+dx*d+d*math.cos(t),y+d*math.sin(t),z+.007+.03*max(0,1-d/(r*.4)))@R('Z',g.uniform(0,360))@R('X',g.uniform(-25,25)))
def _pilhaleve(Q,Z,g,nx=22,ny=14):
    """pilha de palete: metade da malha do pano, costura inteira e pontos so nas camadas de cima"""
    id={}
    for s in (1,-1):
        for i in range(nx+1):
            for k in range(ny+1):
                q=(i,k,0 if i in(0,nx) or k in(0,ny) else s)
                if q not in id: id[q]=len(id)
    us=sorted({id[q] for q in id if q[0]%2==0 and q[1]%2==0});nv={a:b for b,a in enumerate(us)};h=lambda i,k,s:nv[id[(i,k,0 if i in(0,nx) or k in(0,ny) else s)]]
    fs=[];uv=[]
    for s in (1,-1):
        for i in range(0,nx,2):
            for k in range(0,ny,2): q=[(i,k),(i+2,k),(i+2,k+2),(i,k+2)];q=q if s>0 else q[::-1];fs.append([h(*a,s) for a in q]);uv.append([(a[0]/nx*.8+(0 if s>0 else .37),a[1]/ny*.5) for a in q])
    B=[id[(i,0,0)] for i in range(0,nx,2)]+[id[(nx,k,0)] for k in range(0,ny,2)]+[id[(i,ny,0)] for i in range(nx,0,-2)]+[id[(0,k,0)] for k in range(ny,0,-2)];V_=Z['v']
    for w,v in enumerate(V_):
        ou,ov=g.random(),g.random();Q.add([tuple(map(float,v[a])) for a in us],fs,[[(a*2+ou,b*2+ov) for a,b in q] for q in uv],'sacaria');L=[Vector(map(float,v[k])) for k in B];n=len(L);c=sum(L,Vector())/n
        fora=[((p-c)*Vector((1,1,.3))).normalized()*.004 for p in L];C=[p+o for p,o in zip(L,fora)];tubo(Q,'palha',C+[C[0]],.006,3,0,1)
        if w>=len(V_)-5:
            for k in range(n): p=(C[k]+C[(k+1)%n])/2;d=(C[(k+1)%n]-C[k]).normalized();o=fora[k].normalized();u=o.cross(d);tubo(Q,'palha',[p-o*.024+u*.008+d*.008,p+o*.004,p-o*.024-u*.008-d*.008],.003,3,0,1)
        for k in (0,11,18,29):
            if g.random()<.45: continue
            p=L[k];o=((p-c)*Vector((1,1,.2))).normalized();M=T(*(p-o*.012))@o.to_track_quat('Z','Y').to_matrix().to_4x4();torno(Q,'sacaria',[(.030,-.018),(.013,.004),(.027,.038),(.002,.022)],6,M@S(1,.6,1));torno(Q,'palha',[(.013,-.001),(.019,.005),(.013,.012)],6,M)
@faz
def sacos(Q,nome='cheio',seed=0,derrama=False):
    """sacos simulados (tools/sacos.py): costura com pontos em volta e pontas amarradas"""
    Z=_sacos(nome);g=random.Random(seed);F=Z['f'];B=Z['b']
    if nome in ('pilha4','pilha5'): return _pilhaleve(Q,Z,g)
    for i,v in enumerate(Z['v']):
        ou,ov=g.random(),g.random();Q.add([tuple(map(float,p)) for p in v],[tuple(map(int,q)) for q in F],[[(float(a)*2+ou,float(b)*2+ov) for a,b in q] for q in Z['uv']],'sacaria')
        L=[Vector(map(float,v[k])) for k in B];n=len(L);c=sum(L,Vector())/n;fora=[((p-c)*Vector((1,1,.3))).normalized()*.004 for p in L];C=[p+o for p,o in zip(L,fora)];tubo(Q,'palha',C+[C[0]],.0055,5,0,1)
        for k in range(0,n,2 if len(Z['v'])<8 else 5):   # ponto da costura: laco curto atravessado
            p=C[k];d=(C[(k+1)%n]-C[k-1]).normalized();o=fora[k].normalized();u=o.cross(d);a=[p-o*.026+u*.006+d*.008,p+u*.010,p+o*.007,p-u*.010,p-o*.026-u*.006-d*.008];tubo(Q,'palha',a,.0026,4,0,1)
        for k in (0,22,36,58):   # quatro cantos: orelha franzida com no
            if g.random()<.25: continue
            p=L[k];o=((p-c)*Vector((1,1,.2))).normalized();M=T(*(p-o*.012))@o.to_track_quat('Z','Y').to_matrix().to_4x4();torno(Q,'sacaria',[(.030,-.018),(.015,.0),(.012,.008),(.018,.020),(.027,.038),(.018,.040),(.002,.022)],9,M@S(1,.6,1));torno(Q,'palha',[(.013,-.001),(.019,.002),(.019,.009),(.013,.012)],9,M)
            a=p+o*.010;z=max(.006,a.z-.07);tubo(Q,'palha',[a,a+o*.022+Vector((0,0,-.012)),Vector((a.x+o.x*.030,a.y+o.y*.030,z))],.003,4,.01,2)
    if derrama: graos(Q,.46,.02,.26,46,seed,dx=.5)
@faz
def sacoempe(Q,h=.58,cheio=.8,seed=0):
    """saco em pe, boca enrolada para fora, grao dentro; pregas horizontais do peso e cantos pontudos embaixo"""
    g=random.Random(seed);n=40;ph=[(g.choice((2,3,4,5,7)),g.uniform(0,6.28),g.uniform(.3,1),g.uniform(-9,9)) for _ in range(7)];w0,d0=.215,.125
    def pt(a,t,e=0):   # t 0 chao, 1 beirada
        bo=1.0+.24*math.sin(pi*min(1,t*1.15)**.8)*(.6+.4*cheio);ab=.30*max(0,(t-.72)/.28)**2;q=.62+.30*t;c,s=cs(a);x=(w0*(1.02-.10*t))*math.copysign(abs(c)**q,c);y=d0*bo*(1-.15*t+ab*.9)*math.copysign(abs(s)**q,s)
        y*=max(.25,min(1,(t/.10)**.5)) if t<.10 else 1;k=sum(m*math.sin(f*a+p+v*t) for f,p,m,v in ph)*.0042;k+=.006*math.sin(t*34+1.6*math.sin(a*2+ph[0][1])+ph[1][1])*(1-t)**.5;r=1+(k+e)/math.hypot(x,y)
        return (x*r,y*r,h*t+.016*math.sin(a*2+ph[2][1])*t+.03*t*t*math.sin(a+ph[3][1])+(.02*abs(c)**6*(1-t)**8))
    L=[(t,0) for t in [0,.02,.05,.09,.15,.22,.30,.38,.46,.54,.62,.70,.77,.84,.90,.95,.985]];L+=[(1.0,.008),(1.0,.020),(.985,.030),(.95,.034),(.91,.033),(.885,.026),(.89,.018)];A=[[pt(2*pi*k/n,t,e) for k in range(n)] for t,e in L];I=[[pt(2*pi*k/n,t,-.006) for k in range(n)] for t in (.985,.93,.86,.78,.70,.62)]
    def casca(R,inv):
        v=[p for r in R for p in r];f=[];uv=[]
        for i in range(len(R)-1):
            for k in range(n): m=(k+1)%n;q=[i*n+k,i*n+m,(i+1)*n+m,(i+1)*n+k];u=[(k/n*2.2,i*.055),((k+1)/n*2.2,i*.055),((k+1)/n*2.2,(i+1)*.055),(k/n*2.2,(i+1)*.055)];f.append(q[::-1] if inv else q);uv.append(u[::-1] if inv else u)
        Q.add(v,f,uv,'sacaria')
    casca(A,False);casca([A[16]]+I,True);tubo(Q,'palha',[Vector(p)+Vector((0,-.004 if p[1]<0 else .004,0)) for p in [A[i][0] for i in range(1,17)]],.005,5,0,1)
    z=h*cheio*.93;v=[(0,0,z+.015)]+[(x*.98,y*.98,z-.01) for x,y,_ in [pt(2*pi*k/n,z/h,-.004) for k in range(n)]];f=[(0,1+k,1+(k+1)%n) for k in range(n)];Q.add(v,f,[uvcaixa(v,q,'cacau') for q in f],'cacau')
    for k in range(46): t,d=g.uniform(0,6.28),g.random()**.5;Q.une(grao(seed+k%5),T(d*.17*math.cos(t),d*.105*math.sin(t),z+.012+.012*(1-d))@R('Z',g.uniform(0,360))@R('X',g.uniform(-30,30)))
