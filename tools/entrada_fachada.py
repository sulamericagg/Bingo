"""Fachada conforme a foto do dono (01-Fachada-2027.jpg). Medidas tiradas da foto: camera em (7.5,-25,2.2), 2500 px de distancia focal em 2576 de largura, horizonte em y=886."""
from entrada import *
from mathutils.geometry import delaunay_2d_cdt
ESC.update(azvinho27=2.3,azverde27=1.7,ferroesc=1.2,concreto27=2.4,cobre27=1.4,paralelo=2.8,latao27=.8,grama27=2.6,vidro27=1.8,esmalte27=.9,prata27=1.6,amarelo27=.7,poste27=1.1,corda27=.5,chapa27=2.,porta27=2.)
YS=-28.;CAIXOTE=(.35,-13.3);POSTE=(2.08,-12.5)
SOL=Vector((-.50,.665,-.555)).normalized()          # para onde a luz vai: sol da tarde, baixo, pela direita de quem olha
CHAPA_X=16.55;ESTACAS=set()
# copas que fazem sombra: x, y, z, raio. As mesmas viram folhagem no jogo
def gasto(P,mat,pts,z0,z1,s,rec=.0,seed=0,passo=.42,j=.014):
    """cimalha comida pelo tempo: mesma volta do caminho, com quina irregular e dentes"""
    r=random.Random(seed*77+int(z0*100));Q=[Vector(pts[0])];j=j if ERA>2000 else .001
    for a,b in zip(pts,pts[1:]):
        a,b=Vector(a),Vector(b);n=max(1,round((b-a).length/passo));Q+=[a.lerp(b,k/n) for k in range(1,n+1)]
    n=len(Q);e=ESC[mat];N=[];vs=[];fs=[];uv=[];L=0;Ls=[]
    for i in range(n):
        ds=[(Q[k+1]-Q[k]).normalized() for k in (i-1,i) if 0<=k<n-1];d=sum(ds,Vector((0,0))).normalized();m=Vector((-d.y,d.x));m/=max(.5,m.dot(Vector((-ds[0].y,ds[0].x))));N.append(m);L+=(Q[i]-Q[i-1]).length if i else 0;Ls.append(L)
    h=z1-z0;b=min(.028,h*.2);off=r.random()
    for i in range(n):
        q=r.random()<.10 and ERA>2000;ja,jb=r.uniform(-j,j),r.uniform(-j,j);sa=s+r.uniform(-j,j*.5)-(.04 if q else 0);sb=s+r.uniform(-j,j*.5)-(.05 if r.random()<.12 and ERA>2000 else 0)
        for o,z in ((-rec,z0),(sa-b,z0+ja*.4),(sa,z0+b+ja),(sb,z1-b+jb),(sb-b,z1+jb*.5),(-rec,z1+.012)): p=Q[i]+N[i]*o;vs.append((p.x,p.y,z))
    V_=[0,s,s+b,s+b+h,s+2*b+h,2*s+2*b+h+rec]
    for i in range(n-1):
        for k in range(5): a,c=i*6+k,(i+1)*6+k;fs.append((c,a,a+1,c+1));uv.append([(off-Ls[i+1]/e,V_[k]/e),(off-Ls[i]/e,V_[k]/e),(off-Ls[i]/e,V_[k+1]/e),(off-Ls[i+1]/e,V_[k+1]/e)])
    for i,rv in ((0,1),(n-1,0)): f=tuple(i*6+k for k in range(6));f=f[::-1] if rv else f;fs.append(f);uv.append(uvcaixa(vs,f,mat))
    P.add(vs,fs,uv,mat)
def teto(P,mat,pts,z): n=len(pts);v=[(x,y,z) for x,y in pts];P.add(v,[tuple(range(n))],[[(x/2.4,y/2.4) for x,y in pts]],mat)
def volume(P,pts,faixas,cim,passo=1.1,seed=0):
    parede(P,pts,faixas,(),passo);[gasto(P,'concreto27',pts,a,b,s,r,seed+k) for k,(a,b,s,r) in enumerate(cim)]
def estria(P,x,w,y,z0,z1,d=.30,seed=0):
    """barra de concreto com caneluras, topo lascado"""
    r=random.Random(seed);p=[(-w/2,0),(-w/2,-d+.03),(-w/2+.03,-d),(-w*.20,-d),(-w*.14,-d+.055),(w*.14,-d+.055),(w*.20,-d),(w/2-.03,-d),(w/2,-d+.03),(w/2,0)];n=len(p);e=ESC['concreto27'];hs=[z0]+[z0+(z1-z0)*k/4 for k in (1,2,3)]+[z1];vs=[];off=r.random()
    for k,z in enumerate(hs):
        for a,b in p: vs.append((x+a*(1+(r.uniform(-.05,.02) if 0<k<4 else 0)),y+b*(1+r.uniform(-.06,.02)),z+(r.uniform(-.07,.03) if k==4 and ERA>2000 else 0)))
    fs=[];uv=[];s=[0]
    for a,b in zip(p,p[1:]): s.append(s[-1]+math.dist(a,b))
    for k in range(4):
        for i in range(n-1): a=k*n+i;fs.append((a+1,a,a+n,a+n+1) if False else (a,a+1,a+n+1,a+n));uv.append([(off+s[i]/e,hs[k]/e),(off+s[i+1]/e,hs[k]/e),(off+s[i+1]/e,hs[k+1]/e),(off+s[i]/e,hs[k+1]/e)])
    for f in (tuple(range(n))[::-1],tuple(4*n+i for i in range(n))): fs.append(f);uv.append(uvcaixa(vs,f,'concreto27'))
    c=Vector((x,y-d/2));A,B,C_=[Vector(vs[i]) for i in fs[0][:3]];nn=(B-A).cross(C_-A)
    if nn.x>0: fs=[f[::-1] for f in fs];uv=[u[::-1] for u in uv]
    P.add(vs,fs,uv,'concreto27')
def cano(P,mat,pts,r,parede_=None,junta=1.5,curva=None):
    """cano de descida: curva larga, luva em cada emenda e abracadeira que entra na parede. parede_: y da parede (numero) ou funcao(x,z)->(x,y)"""
    tubo(P,mat,pts,r,12,curva or r*3.2,6);p=[Vector(q) for q in pts]
    for k,(a,b) in enumerate(zip(p,p[1:])):
        l=(b-a).length;d=(b-a).normalized();n=max(1,round(l/junta));M=lambda q:Matrix.Translation(q)@d.to_track_quat('Z','Y').to_matrix().to_4x4();c=curva or r*3.2
        if l>c*2.2:
            for t in {c*1.05 if k else .05,l-c*1.05 if k<len(p)-2 else l-.05}|({l*i/n for i in range(1,n)} if n>1 else set()): torno(P,mat,[(r*.98,-.05),(r*1.28,-.045),(r*1.28,-.012),(r*1.16,-.008),(r*1.16,.008),(r*1.28,.012),(r*1.28,.045),(r*.98,.05)],14,M(a+d*t))
        if parede_ is not None and abs(d.z)>.8:
            for i in range(n):
                q=a+d*(l*(i+.5)/n);torno(P,'ferroesc',[(r*1.0,-.022),(r*1.14,-.022),(r*1.14,.022),(r*1.0,.022)],14,M(q));w=Vector((*(parede_(q.x,q.z) if callable(parede_) else (q.x,parede_)),q.z));v=w-q;caixa(P,'ferroesc',-.018,-.024,0,.018,.024,v.length+.03,0,1,Matrix.Translation(q)@v.to_track_quat('Z','Y').to_matrix().to_4x4())
def janela27(P,pts,z0,z1,rg,passo=.34,lin=4,fundo=.15,quebra=.11,grupo=6,verga=True):
    """fita de vidro em caixilho de ferro; quebrado em estrela, com o buraco escuro atras"""
    if ERA<2000: quebra=0
    S=[0]
    for a,b in zip(pts,pts[1:]): S.append(S[-1]+math.dist(a,b))
    tot=S[-1];n=max(2,round(tot/passo))
    def em(s):
        i=next((i for i in range(1,len(S)) if s<=S[i]+1e-6),len(S)-1);a,b=Vector(pts[i-1]),Vector(pts[i]);d=(b-a).normalized();return a.lerp(b,(s-S[i-1])/(S[i]-S[i-1])),Vector((-d.y,d.x))
    Q=[];
    for k in range(n+1): p,N=em(tot*k/n);Q.append((p-N*fundo,N))
    hs=[z0+(z1-z0)*j/lin for j in range(lin+1)];M='ferroesc'
    for k,(p,N) in enumerate(Q):
        a=math.degrees(math.atan2(N.y,N.x))+90;g=k%grupo==0;w=.042 if g else .013;caixa(P,M,-w,-.045 if g else -.022,z0,w,.03,z1,.004 if g else 0,1,T(p.x,p.y,0)@R('Z',a),('z-','z+','y+'))
    L=[q.to_tuple() for q,_ in Q]
    for j,z in enumerate(hs): w=.032 if j in (0,lin) else .011;friso(P,M,L,z-w,z+w,.030 if j in (0,lin) else .020,.0)
    friso(P,'borracha',[(q-N*.7).to_tuple() for q,N in Q],z0-.3,z1+.3,.01,.0)
    for k in range(n):
        for j in range(lin):
            (a,N),(b,_)=Q[k],Q[k+1];g=[rg.uniform(-.012,.012) for _ in range(4)];c=[(*(b-N*(.004+g[0])),hs[j]),(*(a-N*(.004+g[1])),hs[j]),(*(a-N*(.004+g[2])),hs[j+1]),(*(b-N*(.004+g[3])),hs[j+1])];o=(rg.random(),rg.random())
            if rg.random()<quebra:
                if rg.random()<.4: continue
                V_=[Vector(v) for v in c];i=rg.randrange(4)
                for i in rg.sample(range(4),rg.choice((1,2))): A=V_[i];p1=A.lerp(V_[(i+1)%4],rg.uniform(.4,.95));p0=A.lerp(V_[i-1],rg.uniform(.4,.95));f=[tuple(A),tuple(p1),tuple((p0+p1)/2*.7+A*.3),tuple(p0)];P.add(f,[(0,1,2,3)],[uvcaixa(f,(0,1,2,3),'vidro27',o)],'vidro27')
            else: quad(P,'vidro27',*c,uvcaixa(c,(0,1,2,3),'vidro27',o))
def sol_letreiro(P,x0,w,z0,y):
    """letreiro em camadas: chapa vinho grossa, corpo marrom, letras creme abauladas, faixa vermelha roliça e a gota"""
    A='art_letreiro27' if ERA>2000 else 'art_letreiro30';d=json.load(open(AQ+'/arte/letreiro.json'));an=json.load(open(AQ+'/arte/letreiro_aneis.json'));h=w/d['r'];M=lambda p,yy:(x0+p[0]*w,yy,z0+p[1]*h)
    def lado(cs,y0,y1,puxa):
        for c in cs:
            n=len(c['p']);p_=c['p'];ar=sum(p_[i-1][0]*p_[i][1]-p_[i][0]*p_[i-1][1] for i in range(n));q=p_ if (ar>0)!=bool(c['furo']) else p_[::-1]
            for i in range(n):
                a,b=q[i],q[(i+1)%n];k=lambda p:(p[0],p[1]-puxa);P.add([M(a,y0),M(b,y0),M(b,y1),M(a,y1)],[(0,1,2,3)],[[k(a),k(b),tuple(b),tuple(a)]],A)
    def tampa(cs,aneis,alt):
        Vt=[];E=[];Z=[]
        for q,z in [(c['p'],alt(0)) for c in cs]+[(a['p'],alt(a['d'])) for a in aneis]:
            o=len(Vt);Vt+=[Vector((p[0]*w,p[1]*h)) for p in q];Z+=[z]*len(q);E+=[(o+i,o+(i+1)%len(q)) for i in range(len(q))]
        r=delaunay_2d_cdt(Vt,E,[],0,1e-5);v2,_,f2,ov,_,_=r;z2=[Z[o[0]] if o else alt(20) for o in ov]
        def den(p):
            r=False
            for c in cs:
                q=c['p']
                for i in range(len(q)):
                    (a,b),(c_,d_)=q[i-1],q[i]
                    if (b>p[1])!=(d_>p[1]) and p[0]<(c_-a)*(p[1]-b)/(d_-b)+a: r=not r
            return r
        fs=[];vs=[(x0+p.x,z2[i],z0+p.y) for i,p in enumerate(v2)];uv=[]
        for f in f2:
            c=sum((v2[i] for i in f),Vector((0,0)))/len(f)
            if not den((c.x/w,c.y/h)): continue
            a,b,c_=[Vector(vs[i]) for i in f[:3]];f=f if (b-a).cross(c_-a).y<0 else f[::-1];fs.append(tuple(f));uv.append([(v2[i].x/w,v2[i].y/h) for i in f])
        P.add(vs,fs,uv,A)
    lado(d['fundo'],y+.22,y,.010);tampa(d['fundo'],[],lambda q:y);yl=y-.17;lado(d['letras'],y,yl,.016);tampa(d['letras'],an,lambda q:yl-.060*math.sqrt(max(0,1-(1-min(1,q/24))**2)))
    C=[(186,410,7),(200,402,15),(300,371,18),(400,346,18),(500,326,17),(600,312,16),(700,302,15),(800,295,14),(880,294,14),(930,304,13),(949,324,9),(947,338,4)];vs=[];fs=[];uv=[];m=9
    for i,(a,b,r) in enumerate(C):
        p,q=C[max(0,i-1)],C[min(len(C)-1,i+1)];t=Vector((q[0]-p[0],q[1]-p[1])).normalized();nn=Vector((-t.y,t.x))
        for k in range(m): th=pi*k/(m-1);X,Y_=a+nn.x*r*math.cos(th),b+nn.y*r*math.cos(th);u=(X/1024,1-Y_/440);vs.append(M(u,y+.01-.105*math.sin(th)));uv.append(u)
    for i in range(len(C)-1):
        for k in range(m-1): f=(i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k);a,b,c=[Vector(vs[j]) for j in f[:3]];f=f if (b-a).cross(c-a).y<0 else f[::-1];fs.append(f)
    P.add(vs,fs,[[uv[i] for i in f] for f in fs],A)
    s=h;g=Peca();torno(g,'cacau' if 0 else A,[(0,-.110*s),(.010*s*2,-.106*s),(.019*s*2,-.085*s),(.0205*s*2,-.070*s),(.015*s*2,-.045*s),(.007*s*2,-.018*s),(.005*s*2,.012*s),(0,.03*s)],14);g.uv=[[((943+(u%1-.5)*18)/1024,1-(372+(v%1)*8)/440) for u,v in f] for f in g.uv];P.une(g,T(*M((.9225,1-337/440),y-.075)))
    for u,v in ((.12,.35),(.3,.3),(.5,.45),(.7,.5),(.88,.55),(.3,.72),(.72,.82)): caixa(P,'ferroesc',x0+u*w-.05,y+.20,z0+v*h-.05,x0+u*w+.05,.06,z0+v*h+.05,.006)
def leque27(P,x,y,z,w):
    """leque de latao: varetas em telhado, aro grosso, no com gota"""
    M=T(x,y,z)@R('X',90);n=13;r0,r1=.13*w,.50*w;p=lambda r,t,e:tuple(M@Vector((r*math.cos(t),r*math.sin(t),e)));a0,a1=math.radians(4),math.radians(176)
    for k in range(n):
        a=a0+(a1-a0)*k/n;b=a0+(a1-a0)*(k+1)/n;m=(a+b)/2;v=[p(r0,a,.035),p(r1,a,.030),p(r1*1.045,m,.115),p(r1,b,.030),p(r0,b,.035),p(r0,m,.075),p(r1,a,-.02),p(r1*1.045,m,-.02),p(r1,b,-.02)];P.add(v,[(0,1,2,5),(5,2,3,4),(1,6,7,2),(2,7,8,3)],[uvcaixa(v,q,'latao27') for q in ((0,1,2,5),(5,2,3,4),(1,6,7,2),(2,7,8,3))],'latao27')
        for c in ((a,) if k<n-1 else (a,b)): tubo(P,'latao27',[p(r0,c,.045),p(r1*1.01,c,.040)],.011,5)
    caixa(P,'latao27',x-w*.5,y-.05,z-.035,x+w*.5,y+.02,z+.012,.012);torno(P,'latao27',[(0,-.20),(.03,-.195),(.058,-.155),(.045,-.115),(.03,-.10),(.085,-.055),(.105,.0),(.085,.055),(.03,.09),(0,.095)],18,T(x,y-.075,z))
def lamp27(P,x,y,z):
    """luminaria de esmalte creme, braco de ferro em gancho"""
    F='ferroesc';cil(P,F,.075,0,.03,14,T(x+.11,y,z)@R('X',90),b=.006);[cil(P,'aco',.009,.03,.042,6,T(x+.11+.05*math.cos(a),y,z+.05*math.sin(a))@R('X',90)) for a in (.8,2.3,3.9,5.5)]
    tubo(P,F,[(x+.11,y-.01,z),(x+.11,y-.12,z+.02),(x+.10,y-.20,z+.30),(x+.04,y-.42,z+.38),(x,y-.52,z+.22),(x,y-.52,z-.02)],.021,8,.14,6);M=T(x,y-.52,z-.32)
    torno(P,F,[(0,.34),(.05,.34),(.058,.30),(.058,.22),(.085,.19),(.085,.17),(0,.17)],14,M);torno(P,'esmalte27',[(.08,.19),(.12,.175),(.25,.11),(.375,.035),(.385,.01),(.375,.0),(.36,.012),(.24,.085),(.10,.15),(.05,.16)],26,M);torno(P,'marfim',[(.03,.16),(.055,.10),(.05,.035),(.025,.0),(0,-.005)],10,M)
def torre(s):   # planta da torre curva, andando para a esquerda de quem olha
    cx=14.05 if s>0 else 1.95;a=[(cx+s*4.45*math.cos(math.radians(t)),4.3-4.5*math.sin(math.radians(t))) for t in [90*k/16 for k in range(17)]]
    return [(cx+s*4.45,7.2)]+a if s>0 else a[::-1]+[(cx+s*4.45,7.2)]
TRONCOS=[(15.3,-21.2,8.6,11),(18.9,-24.2,9.,23),(-9.5,-21.5,8.,31),(24.5,-16.5,8.5,37)]
COPAS=[(14.9,-20.9,7.1,1.9),(16.6,-22.3,7.9,1.9),(13.6,-22.0,6.6,1.5),(15.9,-19.4,6.3,1.5),(13.4,-19.6,7.3,1.2),(18.4,-24.0,8.1,2.1),(20.3,-23.2,7.2,1.8),(17.6,-25.8,7.2,1.7),(19.6,-25.9,9.,1.6),(-9.5,-21.5,7.,2.3),(-11.2,-20.6,6.,1.7),(-8.,-22.8,6.3,1.6),(24.5,-16.5,7.4,2.4),(26.,-15.2,6.4,1.8),(23.,-17.8,6.4,1.7)]
ARAUC=[(-12.2,35,17.7,3.5,3),(-20,46,18.2,2.7,5),(26.6,15,15.6,3.7,8),(40,30,17,3.4,9),(-33,24,16,3.5,10)]
def galhos(h,rc,sd):
    r=random.Random(sd);g=[]
    for n,z0,rr,z1 in ((9,.90,.62,.985),(11,.84,1.,.945),(6,.78,.80,.865)):   # guarda-chuva: tres andares, pontas erguidas
        for k in range(n): g.append((2*pi*k/n+r.uniform(-.2,.2)+z0*9,h*(z0+r.uniform(-.01,.01)),rc*rr*r.uniform(.84,1.08),h*(z1+r.uniform(-.015,.012))))
    return g
def morro(x,y):
    d=abs(x-8)/60;return max(0,min(1,(y-34)/22))*(8.5+8*min(1,d*1.3)+2.2*math.sin(x*.11+.7)+1.3*math.sin(x*.29+y*.2))*(1. if x>8 else .95)
def borda(s,x): cx=14.05 if s>0 else 1.95;return 4.3-4.5*math.sqrt(max(0,1-((x-cx)/4.45)**2))
def monta_K():
    random.seed(91);rg=random.Random(91);O={};P=Peca();L={'K':[],'Kr':[]};movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos));une=lambda q,M:P.une(q,M)
    Vn,Gr,Co,Fe='azvinho27','azverde27','concreto27','ferroesc'
    # chao: terreno com relevo, caminho de pedra miuda e meio-fio torto
    X=[-24+k*1.0 for k in range(66)];Y=[.45-k*.85 for k in range(36)];cam=lambda x,y:-.012+.014*math.sin(1.9*x+.6*y)*math.cos(1.3*y)-.02*((x-8)/3)**2
    for i in range(65):
        for j in range(35):
            x0,x1,y1,y0=X[i],X[i+1],Y[j],Y[j+1]
            if x0>=5. and x1<=11. and y1<.5: continue
            quad(P,'grama27',(x0,y0,altura(x0,y0)),(x1,y0,altura(x1,y0)),(x1,y1,altura(x1,y1)),(x0,y1,altura(x0,y1)))
    for x0,x1 in ((-24,-2.4),(-2.4,1.9),(14.1,18.4),(18.4,41)): quad(P,'grama27',(x0,.45,0),(x1,.45,0),(x1,6.1,0),(x0,6.1,0))
    for i in range(8):
        for j in range(33): a,b,c,d=5+i*.75,5.75+i*.75,.4-j*.9,-.5-j*.9;quad(P,'paralelo',(a,d,cam(a,d)),(b,d,cam(b,d)),(b,c,cam(b,c)),(a,c,cam(a,c)))
    for s,x in ((-1,4.90),(1,11.10)):
        y=-.5
        while y>YS-.9:
            d=rg.uniform(1.0,1.3)
            if rg.random()>.03: q=Peca();caixa(q,Co,-.11,-d/2+.010,-.18,.11,d/2-.010,.10,.03,1,None,('z-',));une(q,T(x+rg.uniform(-.018,.018),y-d/2,rg.uniform(-.03,.01))@R('Z',rg.uniform(-1.3,1.3))@R('Y',rg.uniform(-3,3)))
            y-=d
    for k in range(13): x0=-24+5*k;quad(P,'asfalto',(x0,YS-8,-.03),(x0+5,YS-8,-.03),(x0+5,YS-1.,-.03),(x0,YS-1.,-.03));quad(P,'grama27',(x0,YS-24,1.4),(x0+5,YS-24,1.4),(x0+5,YS-8,-.03),(x0,YS-8,-.03))
    caixa(P,Co,3.55,-.40,-.12,12.45,.28,.02,.02,1,None,('z-',));quad(P,'ferro',(3.6,.04,.024),(12.4,.04,.024),(12.4,.12,.024),(3.6,.12,.024))
    # pilares da entrada
    for s,x0,x1 in ((-1,1.98,3.6),(1,12.4,14.02)):
        parede(P,[(x1,.3),(x1,-.45),(x0,-.45),(x0,.3)],[(0,.64,Co),(.64,1.43,Gr),(1.43,1.75,Co),(1.75,2.80,Vn),(2.80,5.48,Gr)],(),.85);B=[(x1,.3),(x1,-.45),(x0,-.45),(x0,.3)]
        for k,(a,b,e) in enumerate(((0,.16,.05),(1.44,1.74,.028),(5.44,5.60,.05),(5.60,5.84,.10))): gasto(P,Co,B,a,b,e,.1,40+k,.45,.010)
        teto(P,Co,[(x0-.05,-.5),(x1+.05,-.5),(x1+.05,.3),(x0-.05,.3)],5.83);m=(x0+x1)/2;leque27(P,m,-.45,2.66,1.22);lamp27(P,m,-.45,4.72);bloco(x0-.03,-.5,x1+.03,1,0,9)
    # verga e bandeira de vidro sobre o portao
    V0=[(12.4,0.),(3.6,0.)];parede(P,V0,[(4.0,4.4,Co),(5.2,5.45,Co)],(),1.1)
    for k,(a,b,e) in enumerate(((3.98,4.14,.06),(4.14,4.36,.12),(5.16,5.42,.10))): gasto(P,Co if k else Fe,V0,a,b,e,.2,50+k,.45,.008 if k else .002)
    quad(P,Co,(3.6,.3,4.0),(12.4,.3,4.0),(12.4,0,4.0),(3.6,0,4.0));janela27(P,V0,4.36,5.18,rg,.49,3,.10,.07,6)
    # corpo central: embasamento reto, frontao largo de pontas curvas e dois degraus
    F0=[(13.96,4.5),(13.96,-.12),(2.04,-.12),(2.04,4.5)];volume(P,F0,[(5.40,6.95,Vn)],((6.88,7.12,.11,.1),),1.1,60)
    arc=lambda cx,cy,r,a,b,n:[(cx+r*math.cos(math.radians(a+(b-a)*k/n)),cy+r*math.sin(math.radians(a+(b-a)*k/n))) for k in range(n+1)]
    F1=[(14.3,4.5)]+arc(12.2,2.,2.1,0,-90,12)+arc(3.8,2.,2.1,-90,-180,12)+[(1.7,4.5)];volume(P,F1,[(7.05,8.84,Vn)],((8.78,8.98,.09,.1),),1.1,70);teto(P,Co,F1[::-1],8.95);teto(P,Co,F0[::-1],7.08)
    for k,(a,b,z0,z1,y) in enumerate(((3.95,12.0,8.8,8.98,-.15),(5.52,10.5,8.9,9.66,-.19))): G_=[(b,1.1),(b,y),(a,y),(a,1.1)];volume(P,G_,[(z0,z1,Vn)],((z1-.06,z1+.10,.08,.1),),1.1,80+5*k);teto(P,Co,G_[::-1],z1+.08);parede(P,[(a,1.1),(b,1.1)],[(z0,z1,Vn)],(),2.)
    for k,(x,w,zb,z1) in enumerate(((6.82,.31,8.42,10.24),(7.20,.31,8.36,10.56),(7.66,.33,8.04,10.84),(8.03,.33,8.02,10.90),(8.40,.33,8.04,10.84),(8.86,.31,8.36,10.56),(9.24,.31,8.42,10.24))): estria(P,x,w,-.14,zb,z1,.46,300+k)
    caixa(P,Vn,6.72,-.18,9.6,9.34,.35,10.12,0);sol_letreiro(P,4.18,7.60,5.42,-.42)
    # volume de tras, mais largo, tambem de ponta curva
    F2=[(16.3,8)]+arc(14.1,5.6,2.2,0,-90,9)+arc(1.9,5.6,2.2,-90,-180,9)+[(-.3,8)];volume(P,F2,[(5.9,8.2,Vn)],((8.12,8.36,.11,.1),),1.3,90);teto(P,Co,F2[::-1],8.3)
    # portao de duas folhas, quatro paineis de chapa; sol de ferro nos de fora, porta pequena no painel de dentro da direita
    def perfil(a,b,w=.045,e=.05,y=.05,M_=Fe):   # barra em T rebitada na chapa
        a,b=Vector((a[0],0,a[1])),Vector((b[0],0,b[1]));d=b-a;g=math.degrees(math.atan2(d.z,d.x));m=(a+b)/2;M=T(m.x,y,m.z)@R('Y',-g);l=d.length/2;perfil.n+=1;e=e+.0017*(perfil.n%9);caixa(P,M_,-l,-e,-w,l,.01,w,.008,1,M);caixa(P,M_,-l+.01,-e-.018,-w*.36,l-.01,-e+.005,w*.36,.006,1,M)
    perfil.n=0
    def rebite(x,z,y=-.004): torno(P,Fe,[(.017,0),(.014,.009),(0,.013)],6,T(x,y,z)@R('X',90))
    xs=(3.66,5.80,7.97,8.03,10.20,12.34)
    def painel(a,b,bur=None):
        uv=lambda x,z:((x-a)/(b-a),(z-.05)/3.93)
        for c,d,e,f in ([(a,b,.05,3.98)] if not bur else [(a,bur[0],.05,3.98),(bur[1],b,.05,3.98),(bur[0],bur[1],bur[2],3.98)]): quad(P,'chapa27',(c,.045,e),(d,.045,e),(d,.045,f),(c,.045,f),[uv(c,e),uv(d,e),uv(d,f),uv(c,f)])
    def quadro(a,b,bur=None):
        for x in (a+.055,b-.055): perfil((x,.05),(x,3.98),.055,.055)
        perfil((a,3.92),(b,3.92),.06,.06)
        for z in (.11,1.28):
            for c,d in ([(a,b)] if not bur else [(a,bur[0]),(bur[1],b)]): d-c>.1 and perfil((c+.02,z),(d-.02,z),.05,.052)
        for k in range(9): z=.3+k*.43;[rebite(x,z) for x in (a+.055,b-.055)]
        for k in range(4): x=a+.35+k*(b-a-.7)/3;[rebite(x,z,-.010) for z in ((3.92,1.28,.11) if not bur else (3.92,))]
    bu=(PX0-.07,PX1+.07,PZ1+.07)
    for k,(a,b) in enumerate(((xs[0],xs[1]),(xs[1],xs[2]),(xs[3],xs[4]),(xs[4],xs[5]))): painel(a,b,bu if k==2 else None);quadro(a,b,bu if k==2 else None)
    for a,b,s in ((xs[0],xs[1],-1),(xs[4],xs[5],1)):   # sol nascendo no canto de baixo
        cx=b-.50 if s<0 else a+.50;cz=1.33;lo,hi=a+.11,b-.11
        for g in (9,28,47,64,79,90):
            d=Vector((s*math.cos(math.radians(g)),math.sin(math.radians(g))));t=min(((hi if d.x>0 else lo)-cx)/d.x if abs(d.x)>.02 else 99,(3.86-cz)/d.y if d.y>.01 else 99);perfil((cx+d.x*.40,cz+d.y*.40),(cx+d.x*t,cz+d.y*t),.036,.046)
        torno(P,Fe,[(.345,-.05),(.43,-.05),(.43,.03),(.345,.03)],22,T(cx,.0,cz)@R('X',90),True,180);[perfil((cx,cz),(cx+.33*math.cos(math.radians(g)),cz+.33*math.sin(math.radians(g))),.011,.02) for g in (30,60,90,120,150)]
    for a,b in ((xs[1],xs[2]),): perfil((a+.72,1.33),(a+.72,3.86),.030,.030);perfil((a+1.44,1.33),(a+1.44,3.86),.030,.030);perfil((a+.1,2.62),(a+.68,2.62),.026,.028)
    perfil((xs[4]-.25,2.6),(xs[4]-.25,3.86),.026,.028)
    for a,b in ((xs[0],xs[1]),(xs[1],xs[2]),(xs[4],xs[5])): [perfil((a+(b-a)*t,.16),(a+(b-a)*t,1.23),.026,.026) for t in (.33,.66)]
    for x in (xs[1],xs[4]):   # dobra entre os paineis
        for z in (.55,1.9,3.3): cil(P,Fe,.030,z-.14,z+.14,10,T(x,-.02,0),b=.006)
    for x in (xs[0]-.03,xs[5]+.03):
        for z in (.5,2.0,3.55): cil(P,Fe,.042,z-.16,z+.16,10,T(x,-.01,0),b=.008);caixa(P,Fe,x-.20 if x<8 else x,-.03,z-.05,x if x<8 else x+.20,.03,z+.05,.006)
    caixa(P,Fe,7.95,-.02,.06,8.05,.04,3.98,.008)
    V_=P;P=P if ERA>2000 else Peca()
    for s in (-1,1): x=8+s*.16;tubo(P,'ferro',[(x,.02,1.62),(x,-.09,1.62),(x,-.09,1.40),(x,.02,1.40)],.014,8,.03,4)
    dz=.32;une(corrente([(7.84,-.02,1.22),(7.80,-.14,1.17),(7.9,-.16,1.06),(8.0,-.13,1.01),(8.12,-.16,1.09),(8.20,-.14,1.18),(8.16,-.02,1.22)],.0085,.066),T(0,0,dz));une(corrente([(7.84,-.02,1.14),(7.80,-.13,1.06),(7.88,-.15,.93),(8.0,-.12,.88),(8.1,-.15,.95),(8.20,-.13,1.08),(8.16,-.02,1.14)],.0085,.066),T(0,0,dz))
    caixa(P,'latao',7.955,-.155,.76+dz,8.045,-.115,.855+dz,.008,2);tubo(P,'aco',[(7.975,-.135,.85+dz),(7.975,-.135,.915+dz),(8.025,-.135,.915+dz),(8.025,-.135,.85+dz)],.007,8,.024,5);P=V_;bloco(3.5,-.06,PX0,.3,0,9);bloco(PX1,-.06,12.5,.3,0,9)
    # batente e porta pequena: uma folha so, visor de tela, macaneta a esquerda e dobradica na direita
    for x in (PX0-.08,PX1): caixa(P,Fe,x,-.045,.03,x+.08,.14,PZ1+.08,.010)
    caixa(P,Fe,PX0-.08,-.045,PZ1,PX1+.08,.14,PZ1+.08,.010);caixa(P,Fe,PX0-.14,-.075,PZ1+.06,PX1+.14,.05,PZ1+.13,.010)
    q=Peca();w=PX1-PX0-.014;h=PZ1-.05;gx0,gx1,gz0,gz1=-w*.72,-w*.28,1.36,2.02;V='porta27';uv=lambda x,z:((x+w)/w,z/h)
    for sy,yy in ((1,.0),(-1,.045)):
        for a,b,c,d in ((-w,0,gx0,h),(gx1,0,0,h),(gx0,0,gx1,gz0),(gx0,gz1,gx1,h)): v=[(a,yy,b),(c,yy,b),(c,yy,d),(a,yy,d)];v=v if sy>0 else v[::-1];quad(q,V,*v,[uv(p[0],p[2]) for p in v])
    for a,b in (((-w,0,0),(-w,0,h)),((0,0,0),(0,0,h))): v=[a,b,(b[0],.045,b[2]),(a[0],.045,a[2])];v=v if a[0]>-.1 else v[::-1];quad(q,V,*v,[(.02,p[2]/h) for p in v])
    v=[(-w,0,h),(0,0,h),(0,.045,h),(-w,.045,h)];quad(q,V,*v);z0_,z1_=.14,1.18
    for y0,y1 in ((-.010,.004),(.041,.055)):
        for a,b,c,d in ((gx0-.04,gz0-.04,gx0,gz1+.04),(gx1,gz0-.04,gx1+.04,gz1+.04),(gx0,gz0-.04,gx1,gz0),(gx0,gz1,gx1,gz1+.04)): caixa(q,Fe,a,y0,b,c,y1,d,.004)
        for a,b,c,d in ((-w+.10,z0_,-.10,z0_+.035),(-w+.10,z1_,-.10,z1_+.035),(-w+.10,z0_,-w+.135,z1_),(-.135,z0_,-.10,z1_)): caixa(q,V,a,y0+.002,b,c,y1-.002,d,.005)
    for k in range(9): x=gx0+(gx1-gx0)*(k+.5)/9;tubo(q,'ferro',[(x,.014,gz0),(x,.014,gz1)],.0032,4,tampa=False)
    for k in range(13): z=gz0+(gz1-gz0)*(k+.5)/13;tubo(q,'ferro',[(gx0,.019,z),(gx1,.019,z)],.0032,4,tampa=False)
    quad(q,'vidro27',(gx0,.027,gz0),(gx1,.027,gz0),(gx1,.027,gz1),(gx0,.027,gz1));quad(q,'vidro27',(gx1,.0275,gz0),(gx0,.0275,gz0),(gx0,.0275,gz1),(gx1,.0275,gz1));xf=-w+.085
    for s in (1,-1): y=0 if s>0 else .045;caixa(q,Fe,xf-.035,min(y,y-s*.012),.94,xf+.035,max(y,y-s*.012),1.20,.005);tubo(q,Fe,[(xf,y,1.12),(xf,y-s*.055,1.12),(xf+.13,y-s*.055,1.115)],.011,8,.02,4);cil(q,'ferro',.010,0,.004,8,T(xf,y-s*.012,1.0)@R('X',90 if s>0 else -90))
    for z in (.28,1.15,2.0): cil(q,Fe,.019,z-.075,z+.075,8,T(.004,-.012,0),b=.004);caixa(q,Fe,-.16,-.008,z-.03,0,.0,z+.03,.002)
    movel('portinha',(PX1-.006,.035,.04),q)
    for k,(z,l,s) in enumerate(((.62,1.58,3),(1.24,1.66,5),(1.84,1.54,8))):
        q=tabua_solta(l,.165,.026,s)
        for sx in (-1,1):
            for d_ in (-.042,.038): M=T(sx*(l/2-.10+.02*(d_>0)),0,d_)@R('X',90)@R('Y',rg.uniform(-5,5));cil(q,'aco',.0024,-.062,.016,6,M);cil(q,'aco',.0065,.014,.0168,8,M)
        movel('tab%d'%(k+1),(PXM,-.100,z),q)
    movel('alav',(8.0,-4,-1.5),peca_cabra())
    # torres curvas de dois andares de janela
    for s in (-1,1):
        pts=torre(s);volume(P,pts,[(0,.92,Co),(2.9,3.84,Vn),(5.54,6.28,Vn)],((.0,.30,.06,.05),(.82,1.06,.11,.25),(2.58,2.92,.10,.25),(3.82,4.10,.12,.25),(5.28,5.56,.10,.25),(6.22,6.46,.14,.15)),.9,100+40*(s>0));teto(P,Co,pts[::-1]+([(1.95,7.2)] if s<0 else [(14.05,7.2)]),6.40)
        janela27(P,pts,1.06,2.58,rg,.36,5,.15,.12,6);janela27(P,pts,4.10,5.28,rg,.36,4,.15,.12,6)
        for x,y in pts[1:-1]: bloco(x,y+.45,.5)
        cx=14.05 if s>0 else 1.95;bloco(min(cx,cx+s*4.4),1.5,max(cx,cx+s*4.4),7,0,9)
        # volume recuado que segue para o lado
        xa,xb=(cx+s*4.3,41 if s>0 else -24);a,b=max(xa,xb),min(xa,xb);W_=[(a,6.),(b,6.)];volume(P,W_,[(0,.95,Co),(2.3,3.30,Vn),(4.86,5.64,Vn),(5.9,7.05,Vn)],((.85,1.0,.09,.25),(2.26,2.42,.08,.25),(3.26,3.46,.10,.25),(4.62,4.90,.09,.25),(5.62,5.92,.13,.05),(6.98,7.26,.14,.15)),1.6,200+40*(s>0))
        janela27(P,W_,1.0,2.28,rg,.55,4,.15,.13,5);janela27(P,W_,3.46,4.62,rg,.55,3,.15,.13,5);bloco(b,5.8,a,7,0,9);quad(P,Co,(b,6,7.2),(a,6,7.2),(a,14,7.2),(b,14,7.2))
        W2=[(a,13.),(b,13.)];volume(P,W2,[(7.0,8.7,Vn)],((8.6,8.9,.14,.1),),3.,260+s)
        for k in range(1,6): x=cx+s*(4.4+k*4.1);caixa(P,Co,x-.24,12.8,7.1,x+.24,13.2,8.98,.03)
    [(caixa(P,Vn,a,10.5,7.1,b,12.9,z,0),caixa(P,Co,a-.1,10.4,z-.05,b+.1,12.9,z+.14,.03)) for a,b,z in ((19.2,20.5,9.0),(20.9,23.4,8.75),(24.6,26.2,8.6))]
    # canos: cobre esverdeado que sai do corpo, desce no pilar e na quina das torres
    Cu='cobre27'
    for x in (2.52,2.98): cano(P,Cu,[(x,.02,6.62),(x,-.28,6.62),(x,-.28,5.80)],.085,curva=.17)
    cano(P,Cu,[(13.55,.02,6.72),(13.55,-.30,6.72),(13.55,-.30,6.30),(14.24,-.34,5.98),(14.24,-.34,.02)],.095,lambda x,z:(14.05,-.30),curva=.22);cano(P,Cu,[(2.15,-.64,5.66),(1.74,-.62,5.66),(1.74,-.62,.02)],.090,lambda x,z:(1.95,-.40),curva=.24)
    caixa(P,Fe,2.05,-.70,5.60,2.13,-.42,5.74,.006)
    for s in (-1,1):
        cx=14.05 if s>0 else 1.95
        for k,(d,z) in enumerate(((.14,5.75),(.42,6.20))): x=cx+s*(4.45+d);y=5.0+.30*k;cano(P,Cu,[(x-s*(d+.25),y+.35,z),(x,y,z),(x,y,.0)],.105,(lambda c:lambda x,z:(c,5.15))(cx+s*4.42),curva=.26)
    # chamines altas, atras a direita
    P.solto=1
    for x,y,h,r,nf in ((29.2,35,23.2,1.22,9),(27.5,42,23.2,1.02,9)):
        f=lambda z:r*(1.06-.28*z/h)
        for k in range(nf): z0=h*k/nf;z1=h*(k+1)/nf;cil(P,Vn if k%2==0 else Co,f(z0),z0,z1,20,T(x,y,0),r2=f(z1),tampa=False)
        for z in (h*.3,h*.55,h*.8): torno(P,Fe,[(f(z),z-.05),(f(z)+.05,z-.05),(f(z)+.05,z+.05),(f(z),z+.05)],20,T(x,y,0))
        rt=f(h);torno(P,Co,[(rt,h-.9),(rt+.14,h-.75),(rt+.14,h-.35),(rt+.24,h-.2),(rt+.24,h),(rt-.15,h),(rt-.15,h-.6)],20,T(x,y,0))
        for z in (h+.35,h+.8): torno(P,Fe,[(rt+.20,z-.03),(rt+.25,z-.03),(rt+.25,z+.03),(rt+.20,z+.03)],20,T(x,y,0))
        for k in range(10): a=2*pi*k/10;cil(P,Fe,.025,h-.02,h+.82,5,T(x+(rt+.22)*math.cos(a),y+(rt+.22)*math.sin(a),0))
        xl=lambda z:x-f(z)-.22
        for s in (-1,1): tubo(P,Fe,[(xl(6),y-.5+s*.26,6),(xl(h),y-.5+s*.26,h+.2)],.055,4)
        for k in range(38): z=6.3+k*(h-6.3)/38;tubo(P,Fe,[(xl(z),y-.72,z),(xl(z),y-.24,z)],.035,4,tampa=False)
        for k in range(9): z=7+k*(h-8)/8;tubo(P,Fe,[(xl(z),y-.5,z),(x-f(z)*.8,y-.3,z)],.03,4,tampa=False)
    P.solto=0
    # poste de madeira com transformador, a esquerda
    px,py=POSTE;g0=altura(px,py);PV=P;P=Peca();P.solto=1;cil(P,'poste27',.165,g0-.2+.24,7.8,14,T(px,py,0),r2=.13);bloco(px,py,.24);P.solto=1
    for z,x0,x1 in ((6.34,px-.58,px+.96),(5.94,px-.44,px+.30)):
        caixa(P,'poste27',x0,py-.235,z-.06,x1,py-.125,z+.06,.012);cil(P,Fe,.016,-.28,.22,6,T(px,py,z)@R('X',90));torno(P,Fe,[(.172,z-.03),(.187,z-.03),(.187,z+.03),(.172,z+.03)],14,T(px,py,0))
    for s in (-1,1): tubo(P,Fe,[(px+s*.42,py-.19,6.30),(px+s*.14,py-.15,5.98)],.016,5)
    IS=[(px-.50,6.40),(px-.22,6.40),(px+.42,6.40),(px+.62,6.40),(px+.86,6.40)]
    for x,z in IS: torno(P,'cacau',[(.012,z-.02),(.012,z+.03),(.045,z+.04),(.05,z+.06),(.025,z+.075),(.042,z+.09),(.02,z+.12),(0,z+.125)],10,T(x,py-.18,0))
    for x,z in ((px-.36,5.88),(px+.76,6.28)): torno(P,'cacau',[(0,z-.20),(.03,z-.19),(.045,z-.15),(.02,z-.13),(.04,z-.10),(.015,z-.07),(.012,z)],10,T(x,py-.18,0))
    tx,ty=px+.47,py-.16;E27='esmalte27' if ERA>2000 else 'marfim';cil(P,E27,.225,4.92,5.50,20,T(tx,ty,0),b=.02);torno(P,E27,[(.0,5.57),(.10,5.555),(.235,5.52),(.245,5.50),(.235,5.48),(.22,5.48)],20,T(tx,ty,0));[torno(P,Fe,[(.224,z-.012),(.234,z-.012),(.234,z+.012),(.224,z+.012)],20,T(tx,ty,0)) for z in (5.02,5.40)]
    for a in (-.9,-.3,.3,.9): caixa(P,E27,-.006,-.262,4.98,.006,-.22,5.44,0,1,T(tx,ty,0)@R('Z',math.degrees(a)))
    for z in (5.05,5.38): caixa(P,Fe,px+.13,ty-.02,z-.03,tx-.20,ty+.06,z+.03,.004);torno(P,Fe,[(.168,z-.035),(.184,z-.035),(.184,z+.035),(.168,z+.035)],14,T(px,py,0))
    for dx,dy in ((-.07,0),(.08,.03)): torno(P,'cacau',[(.0,5.84),(.02,5.83),(.02,5.79),(.045,5.78),(.045,5.76),(.025,5.745),(.045,5.73),(.045,5.71),(.025,5.695),(.05,5.68),(.05,5.66),(.03,5.64),(.03,5.53),(0,5.53)],10,T(tx+dx,ty+dy,0))
    for z in (4.2,3.4,2.6,1.8): torno(P,Fe,[(.17+.01*(5-z),z-.012),(.186+.01*(5-z),z-.012),(.186+.01*(5-z),z+.012),(.17+.01*(5-z),z+.012)],14,T(px,py,0))
    cabo(P,(tx-.07,ty,5.84),(px-.22,py-.18,6.50),.05,.008,8);cabo(P,(tx+.08,ty+.03,5.84),(px+.62,py-.18,6.50),.03,.008,8);cabo(P,(px-.36,py-.18,5.69),(px-.1,py-.16,4.1),.16,.010,10);cabo(P,(tx,ty+.1,4.96),(px+.02,py-.20,4.5),.14,.012,8);cabo(P,(px-.19,py-.02,4.5),(px-.19,py-.02,.1),0,.012,2)
    dq=-.24;PV.une(P,T(px,py,0)@R('Y',1.3)@T(-px,-py,dq));P=PV;P.solto=1;mp=lambda x,y,z:tuple(T(px,py,0)@R('Y',1.3)@T(-px,-py,dq)@Vector((x,y,z)))
    for k,(x,z) in enumerate(IS):   # fios: uns para a rua, outros para o alto do predio
        cabo(P,mp(x,py-.18,z+.11),(x+19-3.2*k,YS-7,10.6),.45,.011,12);cabo(P,mp(x,py-.18,z+.11),(-24,-16+1.2*k,7.4),.5,.011,10)
    for x,z,x1,y1,z1 in ((px+.42,6.50,2.3,1.5,8.55),(px+.62,6.50,2.5,1.3,8.45),(px-.50,6.5,1.1,3.6,8.1),(px+.30,5.94,-2.,3.6,6.3),(px+.30,5.90,-2.3,4.0,6.2)): cabo(P,mp(x,py-.18,z),(x1,y1,z1),.22,.011,12)
    for x1,y1,z1 in ((2.3,1.5,8.55),(2.5,1.3,8.45),(1.1,3.6,8.1),(-2.,3.6,6.3),(-2.3,4.,6.2)): torno(P,'cacau',[(0,-.07),(.03,-.06),(.045,0),(.03,.06),(0,.07)],8,T(x1,y1,z1)@R('X',70));tubo(P,Fe,[(x1,y1,z1),(x1+.05,y1+.35,z1-.03)],.014,5)
    P.solto=0
    # guarita: porta aberta para o caminho, mesa, cadeira e a caixa de ferramentas
    gx0,gx1,gy0,gy1=-3.9,-1.3,-10.9,-8.5;G0=.16;caixa(P,'concreto27',gx0-.12,gy0-.12,-.1,gx1+.35,gy1+.12,G0,.02)
    def pano_(pts,bur,faixas): parede(P,pts,faixas,bur,.9)
    Fg=[(G0,1.06,'azverde27'),(1.06,1.14,'concreto27'),(1.14,2.55,'reboco')];Fi=[(G0,2.55,'reboco')];e=.12
    W0=P;P=Peca();pano_([(gx1,gy1),(gx0,gy1),(gx0,gy0),(gx1,gy0),(gx1,gy1)],[(.6,2.0,1.2,2.1),(2.6+.5,2.6+1.9,1.2,2.1),(5.0+.6,5.0+2.0,1.2,2.1),(7.6+.75,7.6+1.65,G0,2.2)],Fg);P.f=[f[::-1] for f in P.f];P.uv=[u[::-1] for u in P.uv];W0.une(P);P=W0
    i0,i1,k0,k1=gx0+e,gx1-e,gy0+e,gy1-e;pano_([(i0,k0),(i1,k0),(i1,k1),(i0,k1),(i0,k0)][::1],[(.6-e,2.0-e,1.2,2.1),(i1-i0+.75-e,i1-i0+1.65-e,G0,2.2),(i1-i0+k1-k0+.6-e,i1-i0+k1-k0+2.0-e,1.2,2.1),(2*(i1-i0)+k1-k0+.5-e,2*(i1-i0)+k1-k0+1.9-e,1.2,2.1)],Fi)
    for a,b,c,d in ((gx0+.6,gy1,gx0+2.,gy1),(gx0+.6,gy0,gx0+2.,gy0)):   # batentes de madeira e caixilho
        y=c_=b;s=1 if b==gy1 else -1;ya,yb=sorted((b+s*.02,b-s*(e+.02)))
        for q0,q1,q2,q3 in ((a-.05,1.15,c+.05,1.2),(a-.05,2.1,c+.05,2.15),(a-.05,1.2,a,2.1),(c,1.2,c+.05,2.1),((a+c)/2-.02,1.2,(a+c)/2+.02,2.1)): caixa(P,'tabua',q0,ya,q1,q2,yb,q3,.004)
        y=b-s*e/2;v=[(a,y,1.2),((a+c)/2,y,1.2),((a+c)/2,y,2.1),(a,y,2.1)];quad(P,'vidro27',*(v if s<0 else v[::-1]));v=[((a+c)/2,y,1.2),(c,y,1.2),(c,y,1.55),((a+c)/2,y,1.9)];quad(P,'vidro27',*(v if s<0 else v[::-1]))
    for q0,q1,q2,q3 in ((gy0+.5,1.15,gy0+1.9,1.2),(gy0+.5,2.1,gy0+1.9,2.15),(gy0+.45,1.15,gy0+.5,2.15),(gy0+1.9,1.15,gy0+1.95,2.15),(gy0+1.18,1.2,gy0+1.22,2.1)): caixa(P,'tabua',gx0-.02,q0,q1,gx0+e+.02,q2,q3,.004)
    for q0,q1 in ((gy0+.70,gy0+.75),(gy0+1.65,gy0+1.70)): caixa(P,'tabua',gx1-e-.02,q0,G0,gx1+.02,q1,2.25,.004)
    caixa(P,'tabua',gx1-e-.02,gy0+.70,2.2,gx1+.02,gy0+1.70,2.25,.004);quad(P,'concreto27',(i0,k0,G0+.002),(i1,k0,G0+.002),(i1,k1,G0+.002),(i0,k1,G0+.002));quad(P,'reboco',(i0,k1,2.5),(i1,k1,2.5),(i1,k0,2.5),(i0,k0,2.5))
    q=Peca();n=18
    for k in range(n): a,b=[-1.65+3.3*(k+t)/n for t in (0,1)];za,zb=[.022*(1 if (k+t)%2 else -1) for t in (0,1)];[quad(q,'zinco',*([(a,-1.5,za+w),(b,-1.5,zb+w),(b,1.5,zb+w),(a,1.5,za+w)][::d])) for w,d in ((.004,1),(-.004,-1))]
    une(q,T((gx0+gx1)/2+.1,(gy0+gy1)/2,2.70)@R('X',5)@R('Y',0));caixa(P,'tabua',gx0-.1,gy0-.1,2.5,gx1+.3,gy0,2.6,.006);caixa(P,'tabua',gx0-.1,gy1,2.5,gx1+.3,gy1+.1,2.78,.006)
    une(bancada(1.5,.62,.80),T(i0+.95,k1-.36,G0));une(cadeira(3),T(i0+.95,k1-1.15,G0)@R('Z',150))
    q=Peca();w,d,h=.86,.24,.17
    for a in ((-w/2,-d/2,0,w/2,d/2,.006),(-w/2,-d/2,0,-w/2+.005,d/2,h),(w/2-.005,-d/2,0,w/2,d/2,h),(-w/2,-d/2,0,w/2,-d/2+.005,h),(-w/2,d/2-.005,0,w/2,d/2,h)): caixa(q,'vermelho',*a,.001)
    M=T(i0+1.12,k1-.36,G0+.80);une(q,M);q=Peca();caixa(q,'vermelho',-w/2-.004,-d-.004,0,w/2+.004,.004,.030,.006,2);tubo(q,'aco',[(-.07,-d/2,.03),(-.07,-d/2,.07),(.07,-d/2,.07),(.07,-d/2,.03)],.007,6,.02,3);movel('tampaC',(i0+1.12,k1-.36+d/2,G0+.80+h),q)
    for x0,y0,x1,y1 in ((gx0,gy0,gx1,gy0+e),(gx0,gy1-e,gx1,gy1),(gx0,gy0,gx0+e,gy1),(gx1-e,gy0,gx1,gy0+.75),(gx1-e,gy0+1.65,gx1,gy1)): bloco(x0,y0,x1,y1,0,3)
    bloco(i0+.17,k1-.56,i0+1.73,k1,0,1.0);bloco(i0+.95,k1-1.15,.26)
    q=Peca();quad(q,'art_doc_vigia',(-.105,0,-.145),(.105,0,-.145),(.105,0,.145),(-.105,0,.145),[(0,0),(1,0),(1,1),(0,1)]);une(q,T(i0+.44,k1-.40,G0+.806)@R('Z',12)@R('X',-90))
    V_=P;P=P if ERA>2000 else Peca()
    # engradado junto ao poste, com a tampa de tabuas
    ex,ey=CAIXOTE;ge=altura(ex,ey)-.02;q=Peca();w,d,h=.95,.62,.52
    for s in (-1,1):
        for k in range(3): z=.03+k*.165;caixa(q,'tabua',-w/2,s*d/2-.011,z,w/2,s*d/2+.011,z+.15,.004);caixa(q,'tabua',s*w/2-.011,-d/2+.012,z,s*w/2+.011,d/2-.012,z+.15,.004)
        for x in (-w/2+.05,w/2-.05): caixa(q,'tabua',x-.035,s*(d/2+.022)-.011,0,x+.035,s*(d/2+.022)+.011,h,.004)
    caixa(q,'tabua',-w/2,-d/2,.02,w/2,d/2,.04,.002);monte(q,'palha',0,0,.40,.14,5,22,5,.04,.62);une(q,T(ex,ey,ge)@R('Z',14));q=Peca()
    for k in range(4): a=-d/2-.03+k*(d+.06)/4;caixa(q,'tabua',-w/2-.02,a+.004,0,w/2+.02,a+(d+.06)/4-.004,.020,.004)
    for x in (-.3,.3): caixa(q,'tabua',x-.035,-d/2,.020,x+.035,d/2,.040,.004)
    movel('tampaE',(ex,ey,ge+h),q);bloco(ex,ey,.50)
    # chapa e tabuas encostadas na torre da direita, atras da cerca caida
    def encosta(x,a,zt=2.74): yw=borda(1,x)-.125;t_=math.tan(math.radians(a));g=altura(x,yw-zt*t_);return yw-(zt-g)*t_,g
    for k in range(3):
        l=rg.uniform(3.0,3.25);a=rg.uniform(12,14);x=17.32+k*.21;by,g=encosta(x,a);r=math.radians(a);une(tabua_solta(l,.19,.028,30+k),T(x,by-.018+l/2*math.sin(r),g-.02+l/2*math.cos(r))@R('X',-a)@R('Y',90+rg.uniform(-1.5,1.5)))
    q=Peca();n=10;w=.95;l=3.05;a=14;by,g=encosta(CHAPA_X,a)
    for k in range(n): a0,b0=[-w/2+w*(k+t)/n for t in (0,1)];za,zb=[.016*(1 if (k+t)%2 else -1) for t in (0,1)];[quad(q,'zinco',*([(a0,za+u,0),(b0,zb+u,0),(b0,zb+u,l),(a0,za+u,l)][::d_])) for u,d_ in ((-.003,1),(.003,-1))]
    Q=Peca();Q.une(q,R('X',-a));q=Q;print('CHAPA',round(CHAPA_X,3),round(by-.04,3),round(g-.01,3));movel('chapa',(CHAPA_X,by-.04,g-.01),q);bloco(17.22,.2,17.9,1.4,0,2)
    for k,(x,y,a,z) in enumerate(((21.3,-5.2,0,0),(21.45,-5.05,20,.19),(22.1,-4.6,0,0))): M=T(x,y,altura(x,y)+z)@R('Z',a);torno(P,'borracha',[(.19,0),(.30,0),(.335,.03),(.335,.16),(.30,.19),(.19,.19),(.21,.16),(.29,.15),(.29,.04),(.21,.03),(.19,0)],22,M)
    bloco(21.4,-5.1,.42);bloco(22.1,-4.6,.38);une(pallet(1.2,.9,4),T(21.5,-7.4,altura(21.5,-7.4))@R('Z',18));une(barril(),T(-5.6,-6.2,altura(-5.6,-6.2)-.02));une(barril(),T(-6.4,-6.6,altura(-6.4,-6.6)+.27)@R('Z',35)@R('X',90));bloco(-5.6,-6.2,.33);bloco(-6.4,-6.6,.5)
    # estacas de madeira amarela com corda laranja
    for pts_ in ([(4.15,-2.9),(3.35,-5.4),(3.9,-8.2)],[(11.75,-4.6),(11.45,-10.4),(11.65,-15.3)],[(11.75,-4.6),(13.6,-4.3),(17.2,-6.4)],[(11.45,-10.4),(17.2,-6.4)],[(11.65,-15.3),(19.5,-15.0)],[(4.0,-20.),(3.2,-23.2)],[(11.9,-20.4),(12.2,-24)]):
        E_=[]
        for x,y in pts_:
            gz=altura(x,y);M=T(x,y,gz-.15)@R('X',3*math.sin(x*9))@R('Y',3*math.sin(y*7))@R('Z',20*math.sin(x+y))
            if (x,y) not in ESTACAS: caixa(P,'amarelo27',-.05,-.05,0,.05,.05,1.0,.007,1,M,('z-',));[torno(P,'corda27',[(.060,z),(.078,z),(.078,z+.016),(.060,z+.016)],8,M@R('Z',22.5)) for z in (.70,.718,.737)];bloco(x,y,.09);ESTACAS.add((x,y))
            E_.append(M@Vector((0,-.07,.73)))
        for a,b in zip(E_,E_[1:]): cabo(P,a,b,.05*(b-a).length**.7,.0075,10,'corda27')
    P=V_
    # cerca velha rente ao predio: mourao de concreto com a ponta virada; a tela e desenhada no jogo
    def mourao(x,y,g,h=2.35):
        q=Peca();caixa(q,Co,-.075,-.075,-.2,.075,.075,h,.014,1,None,('z-',));caixa(q,Co,-.066,-.07,0,.066,.07,.55,.014,1,T(0,.0,h-.05)@R('X',35));une(q,T(x,y,altura(x,y))@R('Z',g));bloco(x,y,.14);return [T(x,y,altura(x,y))@R('Z',g)@T(0,0,h-.05)@R('X',35)@Vector((0,-.08,z)) for z in (.12,.30,.48)]
    for pts_,abre in ((((-12,-3.2),(-9,-3.3),(-6,-3.2),(-3.,-3.),(-.05,-2.6),(1.75,-1.15)),()),(((14.35,-.95),(14.45,-3.0)),()),(((18.0,-3.2),(21,-3.2),(24.5,-3.1),(28,-3.2)),())):
        A=[mourao(x,y,rg.uniform(-5,5)) for x,y in pts_]
        for a,b in zip(A,A[1:]):
            for p,q_ in zip(a,b): cabo(P,p,q_,.05,.006,5,Fe)
        for a,b in zip(pts_,pts_[1:]):
            d=(Vector(b)-Vector(a));n=max(1,round(d.length/.6));[bloco(a[0]+d.x*k/n,a[1]+d.y*k/n,.12) for k in range(1,n)]
    q=Peca();ERA>2000 and caixa(q,Co,-.07,-.07,0,.07,.07,3.1,.014,1);a,b=Vector((14.75,-3.05,altura(14.75,-3.05)+1.75)),Vector((17.0,-4.0,altura(17,-4.)+.02));d=b-a;une(q,Matrix.Translation(a-d.normalized()*.25)@d.to_track_quat('Z','Y').to_matrix().to_4x4());[bloco(a.x+d.x*t,a.y+d.y*t,.16,) for t in (.55,.75,.95)]
    F=[((-12,YS),(4.9,YS)),((11.1,YS),(28,YS)),((-12,.3),(-12,YS)),((28,YS),(28,.3))];P.solto=1
    for a,b in F:
        n=round(math.dist(a,b)/2.44)
        for k in range(n+1): x,y=a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n;M=T(x,y,altura(x,y)-.15)@R('X',rg.uniform(-3,3))@R('Y',rg.uniform(-3,3));cil(P,'zinco',.030,0,2.35,8,M,b=.008)
        tubo(P,'zinco',[(*a,altura(*a)+2.14),(*b,altura(*b)+2.14)],.018,6);tubo(P,'zinco',[(*a,altura(*a)+.14),(*b,altura(*b)+.14)],.006,4);bloco(min(a[0],b[0])-.1,min(a[1],b[1])-.1,max(a[0],b[0])+.1,max(a[1],b[1])+.1,0,9)
    for x0,x1 in ((4.95,7.96),(8.04,11.05)):
        for z in (.12,1.1,2.1): tubo(P,'zinco',[(x0,YS,z),(x1,YS,z)],.020,6)
        for x in (x0,x1): tubo(P,'zinco',[(x,YS,.06),(x,YS,2.16)],.022,6)
    bloco(4.8,YS-.1,11.2,YS+.1,0,9);une(corrente([(7.92,YS+.03,1.15),(8.0,YS+.1,1.02),(8.08,YS+.03,1.15)],.008,.05),T(0,0,0));P.solto=0;P=P if ERA>2000 else Peca()
    def placa(n,x,y,z,w,h,giro):
        M=T(x,y,0)@R('Z',giro);q=Peca();quad(q,'art_'+n,(-w/2,-.014,z-h/2),(w/2,-.014,z-h/2),(w/2,-.014,z+h/2),(-w/2,-.014,z+h/2),[(0,0),(1,0),(1,1),(0,1)]);caixa(q,'zinco',-w/2-.004,-.0135,z-h/2-.004,w/2+.004,0,z+h/2+.004,0);g=altura(x,y)
        for s in (-1,1): cil(q,'poste27',.03,g-.2,z+h/2+.1,8,T(s*w*.36,.03,0),b=.005);[torno(q,'aco',[(.008,0),(.006,.004),(0,.005)],6,T(s*w*.36,-.014,z+t*h*.40)@R('X',90)) for t in (-1,1)]
        une(q,M);bloco(x,y,.35)
    placa('placa_leilao',13.1,-25.6,1.35,1.15,.68,-14);placa('placa_perigo',3.1,-25.4,1.25,.75,.515,12);P=V_
    if ERA>2000: carro(P)
    P.solto=1
    for x,y,h,sd in TRONCOS: arvore(P,x,y,h,sd,altura(x,y) if y>YS else 0)
    for x,y,h,rc,sd in ARAUC:
        b=3. if y>0 else 0;cil(P,'casca',h*.022,b,h*.97,8,T(x,y,0),r2=h*.010)
        for a,z0,r_,z1 in galhos(h,rc,sd): tubo(P,'casca',[(x,y,z0),(x+r_*.45*math.cos(a),y+r_*.45*math.sin(a),z0+(z1-z0)*.25),(x+r_*.8*math.cos(a),y+r_*.8*math.sin(a),z0+(z1-z0)*.65),(x+r_*math.cos(a),y+r_*math.sin(a),z1)],.03+.0022*h,4,.5,2)
    for s in (-1,1):   # encosta atras da fabrica
        n=16;X_=[8+s*(4+k*6.5) for k in range(n+1)]
        for k in range(n):
            for j in range(4): q=[(X_[k+a],38+j_*7.,morro(X_[k+a],38+j_*7.)-2.2) for a,j_ in ((0,j),(1,j),(1,j+1),(0,j+1))];q=q if s>0 else q[::-1];quad(P,'grama27',*q)
    P.solto=0
    D,d=farois();L['K']=[dict(t='spot',p=p,d=d,w=9000,r=.05,c=(1,.84,.62),a=92) for p in D];L['Kr']=[dict(t='ceu',dia=1),dict(t='sol',d=tuple(SOL),w=9.2,c=(1,.88,.72),folhas=COPAS)]
    if ERA<2000:
        O={k:v for k,v in O.items() if k in ('portinha','tampaC')};troca={**NOVO,'art_letreiro27':'art_letreiro30'}
        for q in (P,*[v[0] for v in O.values()]): q.m=[troca.get(m,m) for m in q.m]
    O={'K':(P,(0,0,0)),**O};return O,L

def capim():
    """folhagem solta: [x,y,z,tamanho,giro,tipo,farol,r,g,b]; tipo = quadro do atlas verde.webp. A luz sai do proprio lightmap (TRAB)"""
    import glob,numpy as np
    from mathutils.bvhtree import BVHTree
    from mathutils.interpolate import poly_3d_calc
    W=os.environ['TRAB'];bpy.ops.wm.open_mainfile(filepath=W+'/K.blend');o=bpy.data.objects['K'];me=o.data;V_=[v.co.copy() for v in me.vertices];F=[tuple(p.vertices) for p in me.polygons];bv=BVHTree.FromPolygons(V_,F);uv=me.uv_layers['luz'].data
    cu=np.load(sorted(glob.glob(W+'/K_ceu_*.npy'))[-1]).astype(np.float32)[...,:3];n=cu.shape[0];mt=[m.name for m in me.materials];D,d=farois();d=Vector(d);rg=random.Random(7);S_=[]
    def luz(p,i):
        L=me.polygons[i];w=poly_3d_calc([V_[v] for v in L.vertices],p);u=sum((uv[a].uv*b for a,b in zip(L.loop_indices,w)),Vector((0,0)));y,x=min(n-2,max(1,int((1-u.y)*n))),min(n-2,max(1,int(u.x*n)));return cu[y-1:y+2,x-1:x+2].reshape(-1,3).mean(0)
    def poe(x,y,z,h,giro,tipo,c,lp=0): S_.append([round(float(v),3) for v in (x,y,z,h,giro,tipo,min(lp,4.),*c)])
    SU,CE=np.array((1.,.88,.72)),np.array((.60,.68,.80));E0=max(1e-3,float(np.percentile(cu.reshape(-1,3).max(1),97)));print('luz cheia',round(E0,2))
    def aberta(p,k=1.):   # folha no ar: sol se nada na frente, mais o ceu
        s=bv.ray_cast(p-SOL*.3,-SOL,60)[0] is None;return (SU*(.80 if s else .06)+CE*.20)*E0*k
    def planta(x,y,h,tipo,z0=6,ok=('grama27','concreto27','paralelo','reboco'),giro=None,mi=.6):
        p,nn,i,_=bv.ray_cast(Vector((x,y,z0)),Vector((0,0,-1)))
        if p is None or nn.z<mi or (z0==2. and p.z>altura(x,y)+.25) or mt[me.polygons[i].material_index] not in ok: return
        q=p+Vector((0,0,h*.55));lp=0
        for f in D:
            f=Vector(f);r=q-f;l=r.length;c=r.normalized().dot(d)
            if l<.5 or c<math.cos(math.radians(46)): continue
            k=min(1,(c-math.cos(math.radians(46)))/(1-math.cos(math.radians(46))));h_=bv.ray_cast(f+r.normalized()*.35,r.normalized(),l-.45);lp+=0 if h_[0] is not None else 9000/39.5/l**2*k*k*(3-2*k)*.62
        poe(x,y,p.z+(.012 if tipo==7 else -.03*h),h,rg.uniform(0,3.14) if giro is None else giro,tipo,luz(p,i)*.55+aberta(q)*.45 if h>.3 else luz(p,i),lp)
    livre=lambda x,y:not(4.72<x<11.28) and not(-4.1<x<-.9 and -11.1<y<-8.2) and math.hypot(x-CARRO[0],y-CARRO[1])>1.0 and math.hypot(x-CARRO[0]-.13,y-CARRO[1]-1.3)>1.0 and math.hypot(x-CARRO[0]+.13,y-CARRO[1]+1.3)>1.05
    ruido=lambda x,y:.5+.5*math.sin(.7*x+1.3*math.sin(.5*y))*math.cos(.6*y+1.1*math.sin(.4*x))
    for _ in range(9800):   # mato: baixo junto do caminho, alto para os lados
        x,y=rg.uniform(-11.8,27.8),rg.uniform(YS+.3,-.35);m=ruido(x,y);b=min(1,max(0,(abs(x-8)-3.2)/4.5))
        if not livre(x,y) or rg.random()>.62+.3*m: continue
        al=rg.random()<.12+.5*b*m;planta(x,y,rg.uniform(.55,1.0) if al else rg.uniform(.36,.62),rg.choice((0,0,0,14,1,2) if al else (1,1,3,3,3,1,13) if rg.random()<.9 else (2,15)))
    for s in (-1,1):   # beira do meio-fio, pe da parede
        for k in range(110): y=-.6-k*.25+rg.uniform(-.1,.1);x=8+s*(3.28+rg.random()**2*.5);rg.random()<.8 and livre(x,y) and planta(x,y,rg.uniform(.22,.48),rg.choice((1,3,3)))
        for k in range(34): x=8+s*(6.3+k*.62+rg.uniform(-.2,.2));p=bv.ray_cast(Vector((x,-6,.5)),Vector((0,1,0)));p[0] and livre(x,p[0].y-.18) and planta(x,p[0].y-rg.uniform(.12,.45),rg.uniform(.5,1.25),rg.choice((0,2,6,6,15,13)),2.)
        for k in range(50): planta((-12 if s<0 else 28)-s*rg.uniform(.05,.5),-.6-k*.54,rg.uniform(.6,1.3),rg.choice((0,2,6,14)))
    for k in range(80): x=rg.uniform(-12,28);(x<4.7 or x>11.3) and planta(x,YS+rg.uniform(.1,.6),rg.uniform(.6,1.2),rg.choice((0,2,6,14)))
    for _ in range(150): planta(8+rg.choice((-1,1))*(3.-rg.random()**2*2.8),rg.uniform(YS,-.7),rg.uniform(.10,.24),3,.6)   # frestas do caminho
    for _ in range(85): x=rg.uniform(4.6,11.4);planta(x,rg.uniform(YS,-.5),rg.uniform(.35,.8),7,.6)   # folhas secas
    # hera: cai dos frisos, sobe na cerca e no pe dos pilares
    def hera(x,y,z,h,nx,ny,tipo=4):
        q=Vector((x+nx*.35,y+ny*.35,z-h*.4));poe(x,y,z,h,math.atan2(nx,-ny),tipo,aberta(q,rg.uniform(.75,1.05)))
    def ramo(f,s0,z,n,lg,alt):   # moita de hera: uma cabeca cheia e fios que descem, cada vez menores para as pontas
        for k in range(n): t=rg.gauss(0,.42);p,N=f(s0+t*lg);h=alt*rg.uniform(.45,1.)*max(.35,1-abs(t));hera(p.x+N.x*rg.uniform(0,.06),p.y+N.y*rg.uniform(0,.06),z+rg.uniform(-.02,.05),h,N.x,N.y);rg.random()<.55 and planta(p.x-N.x*.08,p.y-N.y*.08,rg.uniform(.18,.40),rg.choice((1,3,3,2)),z+.6)
    for s in (-1,1):
        T_=torre(s)[1:-1]
        def na(u,sai):
            u=min(.999,max(0,u))*(len(T_)-1);i=int(u);a,b=Vector(T_[i]),Vector(T_[min(i+1,len(T_)-1)]);e=(b-a).normalized();N=Vector((-e.y,e.x));return a.lerp(b,u-i)+N*sai,N
        L_=((4.10,.135,((.30,7,1.0),(.62,9,1.2),(.80,4,.7))),(5.56,.115,((.5,3,.5),)),(6.47,.155,((.15,6,.8),(.45,4,.5),(.85,5,.7))),(2.92,.115,((.22,4,.7),(.7,3,.5))))
        for z,sai,M_ in L_:
            for u,n_,al in M_: ramo(lambda q,sai=sai:na(q,sai),(u if s>0 else 1-u)+rg.uniform(-.05,.05),z+.03,n_,.16,al)
        cx=14.05 if s>0 else 1.95
        for z,sai,N_ in ((5.94,.145,9),(3.47,.115,3),(7.27,.155,5)):
            for _ in range(N_): x=cx+s*(4.9+rg.random()**1.3*18);ramo(lambda q,sai=sai:(Vector((q,6-sai)),Vector((0,-1))),x,z+.03,rg.randrange(3,9),1.1,rg.uniform(.5,1.1))
    for x0,x1,y,z in ((1.8,14.2,-.20,7.12),(3.9,5.4,-.2,9.08),(10.6,12.,-.2,9.08),(5.5,6.6,-.25,9.76),(9.5,10.5,-.25,9.76),(3.,13.,-.16,8.98),(1.95,3.6,-.53,5.84),(12.4,14.05,-.53,5.84)):
        for k in range(max(2,int((x1-x0)*1.5))): x=rg.uniform(x0,x1);(4.3<x<11.8 and z==7.12) or (rg.random()<.75 and planta(x,y+rg.uniform(.02,.12),rg.uniform(.16,.34),rg.choice((1,3,3,2)),z+.5));rg.random()<.16 and not(4.<x<12 and z<9) and hera(x,y-.02,z+.02,rg.uniform(.28,.5),0,-1)
    def trepa(a,b,n,zm,sai=.06):
        a,b=Vector(a),Vector(b);e=(b-a).normalized();N=Vector((e.y,-e.x));N=N if N.y<0 else -N
        for k in range(n): t=rg.random();p=a.lerp(b,t);z=altura(p.x,p.y)+zm*rg.random()**.8;h=rg.uniform(.55,1.);q=p+N*(sai+rg.uniform(-.1,.12));poe(q.x,q.y,z+(h*.5 if k%3==0 else 0),h,math.atan2(N.x,-N.y)+rg.uniform(-.5,.5),4 if k%3==0 else 5,aberta(Vector((q.x+N.x*.3,q.y+N.y*.3,z)),rg.uniform(.6,1.05)))
    trepa((-12,-3.2),(-3.,-3.),120,2.0);trepa((-3.,-3.),(-.3,-2.65),40,1.7);trepa((14.35,-.95),(14.45,-3.),40,2.0);trepa((20.,-3.2),(28,-3.2),80,1.6)
    for x,y,h in ((1.45,-.55,1.5),(1.2,-.2,1.9),(.6,-.3,1.5),(14.6,-.7,1.6),(14.9,-.4,1.3),(-1.,-1.8,1.7),(-2.6,-2.2,1.6),(20.2,-2.4,1.5),(23,-2.3,1.7)): planta(x,y,h,6,2.5)
    # copas: arvores do patio, araucarias, mata do morro e da estrada
    for x,y,z,R_ in COPAS:
        for _ in range(int(20*R_*R_)):
            while 1:
                v=Vector([rg.uniform(-1,1) for _ in range(3)])
                if .35<v.length<1: break
            p=Vector((x,y,z))+Vector((v.x,v.y,v.z*.75))*R_;poe(*p,rg.uniform(1.,1.6),rg.uniform(-.5,.5),rg.choice((12,10,12)),aberta(p,rg.uniform(.55,1.05)*(.75+.3*v.z)))
    for x,y,h,rc,sd in ARAUC:
        for a,z0,r_,z1 in galhos(h,rc,sd):
            p=Vector((x+r_*math.cos(a),y+r_*math.sin(a),z1+.1));poe(*p,rc*.46*rg.uniform(.85,1.15),rg.uniform(-.2,.2),rg.choice((8,9)),aberta(p,rg.uniform(.7,1.05)))
        poe(x,y,h*.995,rc*.42,0,8,aberta(Vector((x,y,h))))
    for s in (-1,1):
        for k in range(330):
            x=8+s*(6+rg.random()*94);y=38+rg.random()**.7*28;z=morro(x,y);rg.random()<min(1,z/5) and poe(x,y,z+rg.uniform(-.5,1.3),rg.uniform(4.2,7.5),rg.uniform(-.3,.3),rg.choice((10,11,10)),(SU*rg.uniform(.35,.85)+CE*.24)*E0)
    for k in range(190): a=rg.uniform(0,1);x=-46+a*108;y=-38-rg.random()*12-4*math.sin(a*9);poe(x,y,1.2+rg.random()*5.5+1.5*math.sin(a*14),rg.uniform(3.6,6.5),rg.uniform(-.3,.3),rg.choice((10,11)),(SU*rg.uniform(.06,.30)+CE*.22)*E0)
    for s in (-1,1):
        for k in range(70): x=(-17-rg.random()*12) if s<0 else 33+rg.random()*12;y=-36+rg.random()*40;poe(x,y,1.2+rg.random()*4.5,rg.uniform(3.2,5.2),rg.uniform(-.3,.3),rg.choice((10,11)),(SU*rg.uniform(.15,.7)+CE*.22)*E0)
    S_.sort(key=lambda q:q[5]>7);json.dump(S_,open(AQ+'/../jogo/assets/modelos/K_capim.json','w'),separators=(',',':'));print('folhagem',len(S_),{t:sum(1 for s in S_ if s[5]==t) for t in range(16)})
