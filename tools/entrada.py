"""Entrada da fabrica. K: frente e patio. L: vestibulo com o assoalho que cede. Planta: x leste, y norte; a fachada fica em y=0 virada para o sul."""
import json,os,random,math
import bpy
from geo import *
import kit
from kit import chapa,corrente,entulho,engradado,pallet,barril,caixa,cadeira,bancada,papelao,lasca,mangueira
from mathutils.geometry import tessellate_polygon
AQ=os.path.dirname(os.path.abspath(__file__));pi=math.pi
ESC.update(portaverde=1.9,chapazul=2.1,ferrugem=1.1,gramado=2.2,asfalto=3.,casca=.9,vidraca=1.6,calcada=2.,terra=2.4,azulverde=1.5,azulvinho=1.5,concreto=2.6)
ERA=int(os.environ.get('ERA','2027'))   # 1930: fachada nova em folha, para as cenas antigas (ERA=1930 TRAB=outra_pasta assa.py uv|glb|luz K)
NOVO=dict(ferrugem='esmaltenovo',chapazul='esmaltenovo',portaverde='esmaltenovo',vidraca='vidronovo',concreto='pedranova',azulverde='azverdenovo',azulvinho='azvinhonovo')
COL=[];bloco=lambda *q:COL.append([round(v,3) for v in q])
CARRO=(3.7,-17.4,-14.)          # x, y, giro em graus: a frente aponta para o portao
PX0,PX1,PZ1=8.62,10.18,2.24;PXM=(PX0+PX1)/2      # vao da portinha
def farois():
    x,y,g=CARRO;M=T(x,y,0)@R('Z',g);return [tuple(M@Vector((s*.60,1.93,.66))) for s in (-1,1)],tuple((M.to_3x3()@Vector((0,1,.055))).normalized())
def altura(x,y):
    """relevo do terreno; a mesma conta esta em cap0.js"""
    d=min(1.,max(0.,(abs(x-8)-2.75)/2.6));k=d*d*(3-2*d)*min(1.,max(0.,(-y-.25)/1.4))
    return k*(.10+.11*math.sin(.47*x+.8)*math.cos(.39*y)+.05*math.sin(1.31*x-.9*y)+.035*math.sin(2.3*y+x))
def friso(P,mat,pts,z0,z1,s,rec=0.):
    """faixa saliente ao longo de um caminho (fora a esquerda de quem anda)"""
    n=len(pts);N=[]
    for i in range(n):
        a,b=Vector(pts[max(i-1,0)]),Vector(pts[min(i+1,n-1)]);d=(b-a).normalized();N.append(Vector((-d.y,d.x)))
    p=[[(Vector(pts[i])+N[i]*k).to_tuple() for i in range(n)] for k in (-rec,s)];e=ESC.get(mat,1.);b=min(.02,(z1-z0)*.2);L=0
    for i in range(n-1):
        l=math.dist(pts[i],pts[i+1]);u=(-L/e,-(L+l)/e);L+=l;(a0,a1),(b0,b1)=[(q[i],q[i+1]) for q in p];c0,c1=[(Vector(pts[j])+N[j]*(s-b)).to_tuple() for j in (i,i+1)]
        for (q0,za),(q1,zb),(r1,zc),(r0,zd) in (((b0,z0+b),(b1,z0+b),(b1,z1-b),(b0,z1-b)),((b0,z1-b),(b1,z1-b),(c1,z1),(c0,z1)),((c0,z0),(c1,z0),(b1,z0+b),(b0,z0+b)),((c0,z1),(c1,z1),(a1,z1),(a0,z1)),((a0,z0),(a1,z0),(c1,z0),(c0,z0))):
            h=math.hypot(zd-za,math.dist(q0,r0));quad(P,mat,(*q1,zb),(*q0,za),(*r0,zd),(*r1,zc),[(u[1],za/e),(u[0],za/e),(u[0],(za+h)/e),(u[1],(za+h)/e)])
    for i,rv in ((0,0),(n-1,1)): v=[(*p[0][i],z0),(*p[1][i],z0),(*p[1][i],z1),(*p[0][i],z1)];v=v[::-1] if rv else v;quad(P,mat,*v)
def arco(cx,cy,rx,ry,a0,a1,n): return [(cx+rx*math.cos(math.radians(a0+(a1-a0)*k/n)),cy+ry*math.sin(math.radians(a0+(a1-a0)*k/n))) for k in range(n+1)]
def janelao(P,pts,z0,z1,rg,passo=.52,lin=3,fundo=.16,quebra=.14):
    if ERA<2000: quebra=0
    """janela em fita: montantes de ferro, vidros sujos com inclinacao propria, alguns quebrados, e o escuro atras"""
    tot=sum(math.dist(pts[i],pts[i+1]) for i in range(len(pts)-1));n=max(2,round(tot/passo))
    def em(s):
        for i in range(len(pts)-1):
            l=math.dist(pts[i],pts[i+1])
            if s<=l+1e-6: t=s/l;d=Vector((pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1])).normalized();return Vector(pts[i]).lerp(Vector(pts[i+1]),t),d
            s-=l
        return Vector(pts[-1]),d
    Q=[];
    for k in range(n+1): p,d=em(tot*k/n);N=Vector((-d.y,d.x));Q.append((p-N*fundo,N))
    hs=[z0+(z1-z0)*j/lin for j in range(lin+1)]
    for k,(p,N) in enumerate(Q): a=math.degrees(math.atan2(N.y,N.x))+90;w=.035 if k%4==0 else .016;caixa(P,'portaverde',-w,-.03,z0,w,.03,z1,.004,1,T(p.x,p.y,0)@R('Z',a))
    for j,z in enumerate(hs):
        w=.03 if j in (0,lin) else .013;friso(P,'portaverde',[q.to_tuple() for q,_ in Q],z-w,z+w,.026,.02)
    friso(P,'borracha',[(q-N*.9).to_tuple() for q,N in Q],z0-.3,z1+.3,.01,.01)
    for k in range(n):
        for j in range(lin):
            (a,N),(b,_)=Q[k],Q[k+1];g=[rg.uniform(-.010,.010) for _ in range(4)];c=[(*(b-N*(.006+g[0])),hs[j]),(*(a-N*(.006+g[1])),hs[j]),(*(a-N*(.006+g[2])),hs[j+1]),(*(b-N*(.006+g[3])),hs[j+1])]
            if rg.random()<quebra:
                V_=[Vector(v) for v in c];i=rg.randrange(4);m=rg.sample(range(4),rg.choice((1,2,2)))
                for i in m: o=V_[i];p1=o.lerp(V_[(i+1)%4],rg.uniform(.35,.85));p0=o.lerp(V_[i-1],rg.uniform(.35,.85));f=[tuple(o),tuple(p1),tuple((p0+p1)/2*.8+o*.2),tuple(p0)];P.add(f,[(0,1,2,3)],[uvcaixa(f,(0,1,2,3),'vidraca')],'vidraca')
            else: quad(P,'vidraca',*c)
def letreiro(P,x0,w,z0,y):
    d=json.load(open(AQ+'/arte/letreiro.json'));h=w/d['r']
    def ergue(cs,y0,y1,ch):
        ext=[c['p'] for c in cs if not c['furo']];fu=[c['p'] for c in cs if c['furo']];M=lambda p,yy:(x0+p[0]*w,yy,z0+p[1]*h);ar=lambda c:sum(c[i-1][0]*c[i][1]-c[i][0]*c[i-1][1] for i in range(len(c)))/2
        def den(p,c):
            r=False
            for i in range(len(c)):
                (a,b),(c_,d_)=c[i-1],c[i]
                if (b>p[1])!=(d_>p[1]) and p[0]<(c_-a)*(p[1]-b)/(d_-b)+a: r=not r
            return r
        for e in ext:
            L=[e]+[f for f in fu if den(f[0],e)];L=[c if (ar(c)>0)==(i==0) else c[::-1] for i,c in enumerate(L)];T_=tessellate_polygon([[Vector((p[0]*w,p[1]*h,0)) for p in c] for c in L]);fl=[p for c in L for p in c];v=[M(p,y1) for p in fl];fs=[]
            for t in T_: a,b,c=[Vector(v[i]) for i in t];fs.append(tuple(t) if (b-a).cross(c-a).y<0 else tuple(t[::-1]))
            P.add(v,fs,[[tuple(fl[i]) for i in f] for f in fs],'art_letreiro')
            for c in L:
                n=len(c)
                for i in range(n):
                    p,q=c[i],c[(i+1)%n];k=lambda p:(p[0],p[1]-.012);P.add([M(p,y0),M(q,y0),M(q,y1),M(p,y1)],[(0,1,2,3)],[[k(p),k(q),tuple(q),tuple(p)]],'art_letreiro')
    ergue(d['fundo'],y+.20,y,0);ergue(d['letras'],y,y-.13,0)
    for u,v in ((.12,.35),(.3,.3),(.5,.45),(.7,.5),(.88,.55),(.3,.72),(.72,.82)): caixa(P,'ferrugem',x0+u*w-.05,y+.19,z0+v*h-.05,x0+u*w+.05,.02,z0+v*h+.05,.006)
    return h
def leque_bronze(P,x,y,z,w):
    M=T(x,y,z)@R('X',90);caixa(P,'latao',x-.05,y-.02,z-.30,x+.05,y+.10,z+.05,.01)
    n=11
    for k in range(n):
        a=pi*k/n;b=pi*(k+1)/n;m=(a+b)/2;r0,r1=.10*w,.5*w;p=lambda r,t,e:tuple(M@Vector((r*math.cos(t),r*math.sin(t),e)))
        v=[p(r0,a,.02),p(r1,a,.015),p(r1*1.05,m,.06),p(r1,b,.015),p(r0,b,.02),p(r0,m,.05),p(r1,a,-.05),p(r1*1.05,m,-.05),p(r1,b,-.05)];f=[(0,1,2,5),(5,2,3,4),(1,6,7,2),(2,7,8,3)];P.add(v,f,[uvcaixa(v,q,'latao') for q in f],'latao')
    caixa(P,'latao',x-w*.5,y-.02,z-.035,x+w*.5,y+.06,z+.0,.008);torno(P,'latao',[(0,-.14),(.03,-.135),(.05,-.10),(.03,-.065),(.065,-.02),(.10,.03),(.07,.07),(0,.08)],16,T(x,y-.04,z))
def gansa(P,E,x,y,z,s=1.):
    """luminaria de pescoco de ganso"""
    cil(P,'ferrugem',.07*s,0,.03,14,T(x,y,z)@R('X',90));tubo(P,'ferrugem',[(x,y-.01,z),(x,y-.10*s,z+.02),(x,y-.16*s,z+.34*s),(x,y-.42*s,z+.36*s),(x,y-.50*s,z+.18*s),(x,y-.50*s,z+.02*s)],.018*s,8,.13*s,5)
    M=T(x,y-.50*s,z-.24*s);torno(P,'ferrugem',[(.045*s,.28*s),(.06*s,.20*s),(.055*s,.15*s),(.16*s,.11*s),(.29*s,.03*s),(.30*s,.0),(.285*s,.005),(.14*s,.09*s),(.05*s,.13*s)],20,M);torno(E,'marfim',[(.03*s,.13*s),(.05*s,.06*s),(.04*s,.0),(0,-.02*s)],10,M)
def arvore(P,x,y,h,seed,z=0):
    """arvore seca: tronco torto que se divide"""
    r=random.Random(seed)
    def ramo(p,d,l,e,n):
        q=[p];k=3 if n<3 else 2
        for i in range(k): d=(d+Vector((r.uniform(-.25,.25),r.uniform(-.25,.25),r.uniform(-.05,.16)))*(.6 if n==0 else 1)).normalized();q.append(q[-1]+d*l/k)
        for i in range(k):
            a,b=e*(1-.42*i/k),e*(1-.42*(i+1)/k);m=8 if n==0 else 6 if n==1 else 4 if n<4 else 3;t=(q[i+1]-q[i]).normalized();u=(d if i==k-1 else (q[i+2]-q[i+1]).normalized());v=[]
            for c,ra,ax in ((q[i],a,t if i==0 else (q[i]-q[i-1]).normalized()),(q[i+1],b,t)):
                nx=ax.cross(Vector((.3,1,.1))).normalized();ny=ax.cross(nx)
                v+=[tuple(c+(nx*math.cos(2*pi*j/m)+ny*math.sin(2*pi*j/m))*ra*(1+.5*max(0,.35-(c.z-z)) if n==0 else 1)) for j in range(m)]
            f=[(j,(j+1)%m,m+(j+1)%m,m+j) for j in range(m)];c0=Vector(v[0])-q[i];nn=(Vector(v[1])-Vector(v[0])).cross(Vector(v[m])-Vector(v[0]));f=f if nn.dot(c0)>0 else [g[::-1] for g in f];w=max(1,round(2*pi*a/.9*1.2));L=l/k/.9
            P.add(v,f,[[((g%m if not(g%m==0 and max(h_%m for h_ in F)==m-1) else m)/m*w,(i+(g>=m))*L) for g in F] for F in f],'casca')
        if n>=(5 if y>-22 else 4) or e<.010: return
        for _ in range(2 if n else 3): ramo(q[-1]-d*e*.3,(d*1.1+Vector((r.uniform(-1,1),r.uniform(-1,1),r.uniform(-.1,.7)))*.75).normalized(),l*r.uniform(.60,.82),e*.56*r.uniform(.75,1.05),n+1)
        if n in (1,2): ramo(q[1],(d+Vector((r.uniform(-1,1),r.uniform(-1,1),.2))).normalized(),l*.55,e*.4,n+2)
    ramo(Vector((x,y,z-.15)),Vector((r.uniform(-.1,.1),r.uniform(-.1,.1),1)),h*.34,h*.030,0);bloco(x,y,h*.036)
def carro(P):
    """o hatch velho dele, com a pintura e os vidros da casa"""
    import bpy
    a=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=AQ+'/../jogo/assets/modelos/carro.glb');novos=[o for o in bpy.data.objects if o not in a];M0=T(CARRO[0],CARRO[1],0)@R('Z',CARRO[2]);ms=[o for o in novos if o.type=='MESH'];bpy.context.view_layer.update()
    zs=[(o.matrix_world@v.co).z for o in ms for v in o.data.vertices];ys=[(o.matrix_world@v.co).y for o in ms for v in o.data.vertices];dz=min(zs);dy=(min(ys)+max(ys))/2;ga=[]
    for o in ms:
        me=o.data;V_=[(o.matrix_world@v.co)-Vector((0,dy,dz)) for v in me.vertices]
        for p in me.polygons:
            n=me.materials[p.material_index].name.split('.')[0];c=sum((V_[i] for i in p.vertices),Vector())/len(p.vertices);mt={'pAINT':'petroleo','2tone':'petroleo','TONE3':'petroleo','TONE4':'petroleo','lamp':'vidraca','unnamed':'aco','Rim':'aco','Material':'aco','Masking':'zinco','Ban':'marfim'}.get(n,'borracha')
            if n=='BLACK' and c.z>.82: mt='vidraca'
            if n=='Material' and '.002' in me.materials[p.material_index].name: mt='vermelho' if c.y<-1. and c.z>.5 else 'borracha'
            vs=[tuple(M0@V_[i]) for i in p.vertices];f=tuple(range(len(vs)));P.add(vs,[f],[uvcaixa(vs,f,mt)],mt)
    for o in novos: bpy.data.objects.remove(o)
    x,y,g=CARRO;M=R('Z',g)
    for k in range(6): q=M@Vector((0,-1.55+.62*k,0));bloco(x+q.x,y+q.y,.84)
def cabo(P,a,b,f,r=.014,n=14,mat='borracha'):
    a,b=Vector(a),Vector(b);tubo(P,mat,[a.lerp(b,k/n)-Vector((0,0,f*4*(k/n)*(1-k/n))) for k in range(n+1)],r,4,0,1)
def peca_cabra():
    """pe de cabra: barra sextavada, garra fendida na origem, ponta chata no alto"""
    q=Peca();H_=.74;r=.0125
    tubo(q,'vermelho',[(0,0,.085),(0,0,H_-.06)],r,6,tampa=False)
    pts=[(0,0,.085),(0,-.004,.045),(0,-.020,.014),(0,-.048,.0),(0,-.078,.006)]   # pescoco da garra
    for i in range(4):
        a,b=Vector(pts[i]),Vector(pts[i+1]);w0,w1=(.0125,.014,.018,.020,.022)[i:i+2];h0,h1=(.0125,.012,.010,.007,.002)[i:i+2];d=(b-a).normalized();n=Vector((0,-d.z,d.y))
        for s in ((-1,1) if i==3 else (0,)):
            e0,e1=(.0,.0) if s==0 else (.004,.009);v=[]
            for p,w,h,e in ((a,w0,h0,e0),(b,w1,h1,e1)):
                xa,xb=(-w,w) if s==0 else sorted((s*e,s*w));v+=[tuple(p+Vector((xa,0,0))-n*h),tuple(p+Vector((xb,0,0))-n*h),tuple(p+Vector((xb,0,0))+n*h),tuple(p+Vector((xa,0,0))+n*h)]
            f=[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)];c=sum((Vector(x) for x in v),Vector())/8
            f=[g if (Vector(v[g[1]])-Vector(v[g[0]])).cross(Vector(v[g[2]])-Vector(v[g[0]])).dot(sum((Vector(v[k]) for k in g),Vector())/4-c)>0 else g[::-1] for g in f];m='vermelho' if i<2 else 'aco';q.add(v,f,[uvcaixa(v,g,m) for g in f],m)
    v=[(-r,-r*.9,H_-.06),(r,-r*.9,H_-.06),(r,r*.9,H_-.06),(-r,r*.9,H_-.06),(-.017,.008,H_),(.017,.008,H_),(.017,.012,H_),(-.017,.012,H_)];f=[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)];q.add(v,f,[uvcaixa(v,g,'aco') for g in f],'aco');return q
def tabua_solta(l,w,e,seed,quebra=0):
    """tabua velha, cantos gastos e leve empeno; comprimento em x, centro na origem"""
    q=Peca();caixa(q,'tabua',-l/2,-e/2,-w/2,l/2,e/2,w/2,.005,1);r=random.Random(seed);a=r.uniform(-.012,.012)
    q.v=[(x,y+a*(2*x/l)**2,z+.004*math.sin(x*7+seed)) for x,y,z in q.v];return q
# ------------------------------------------------------------------ frente e patio
def monta_K():
    random.seed(91);rg=random.Random(91);O={};P=Peca();L={'K':[],'Kr':[]};movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos));une=lambda q,M:P.une(q,M)
    # chao: terreno com relevo, caminho de lajes afundadas e meio-fio torto
    X=[-22+k*1.0 for k in range(61)];Y=[.45-k*.85 for k in range(28)]
    for i in range(60):
        for j in range(27):
            x0,x1,y1,y0=X[i],X[i+1],Y[j],Y[j+1]
            if x0>=5. and x1<=11. and y1<.5: continue
            quad(P,'gramado',(x0,y0,altura(x0,y0)),(x1,y0,altura(x1,y0)),(x1,y1,altura(x1,y1)),(x0,y1,altura(x0,y1)))
    for j in range(27): quad(P,'terra',(5,Y[j+1],-.035),(11,Y[j+1],-.035),(11,Y[j],-.035),(5,Y[j],-.035))
    for s,x in ((1,5.),(-1,11.)): quad(P,'terra',*[(x,a,b) for a,b in ((.4,-.035),(-22.5,-.035),(-22.5,0),(.4,0))][::s])
    y=-.42;j=0
    while y>-22.4:
        d=rg.uniform(.72,1.0);x=5.38-(.0 if j%2 else .0);c=[5.38]
        while c[-1]<10.6: c.append(min(10.62,c[-1]+rg.uniform(.75,1.45)))
        if c[-1]-c[-2]<.4: c.pop(-2)
        for a,b in zip(c,c[1:]):
            if rg.random()<.045: continue
            q=Peca();w=(b-a)/2-.016;h=d/2-.016;caixa(q,'calcada',-w,-h,-.07,w,h,0,.014,1,None,('z-',));o=(rg.random(),rg.random());q.uv=[[(u+o[0],v+o[1]) for u,v in f] for f in q.uv];une(q,T((a+b)/2,y-d/2,rg.uniform(-.014,.010))@R('X',rg.uniform(-1.1,1.1))@R('Y',rg.uniform(-.9,.9)))
        y-=d;j+=1
    for s,x in ((-1,5.17),(1,10.83)):
        y=-.5
        while y>-22.3:
            d=rg.uniform(1.0,1.3)
            if rg.random()>.05: q=Peca();caixa(q,'concreto',-.10,-d/2+.012,-.16,.10,d/2-.012,.085,.022,1,None,('z-',));une(q,T(x+rg.uniform(-.018,.018),y-d/2,rg.uniform(-.03,.01))@R('Z',rg.uniform(-1.3,1.3))@R('Y',rg.uniform(-3,3)))
            y-=d
    # rua, do lado de fora da cerca
    for k in range(12): x0=-22+5*k;quad(P,'asfalto',(x0,-29.5,-.03),(x0+5,-29.5,-.03),(x0+5,-22.5,-.03),(x0,-22.5,-.03));quad(P,'gramado',(x0,-46,1.2),(x0+5,-46,1.2),(x0+5,-29.5,-.03),(x0,-29.5,-.03))
    # soleira e degrau
    caixa(P,'concreto',3.55,-.40,-.12,12.45,.28,.02,.02,1,None,('z-',));quad(P,'ferro',(3.6,.04,.024),(12.4,.04,.024),(12.4,.12,.024),(3.6,.12,.024))
    # corpo central
    FP=[(0,.5,'concreto'),(.5,1.1,'azulverde'),(1.1,1.45,'concreto'),(1.45,2.35,'azulvinho'),(2.35,5.55,'azulverde')]
    for x0,x1 in ((2.2,3.6),(12.4,13.8)):
        parede(P,[(x1,.3),(x1,-.45),(x0,-.45),(x0,.3)],FP,(),1.);B=[(x1,.3),(x1,-.45),(x0,-.45),(x0,.3)]
        for z0,z1,s in ((0,.14,.05),(1.08,1.47,.025),(5.5,5.82,.08),(5.82,5.95,.04)):
            caixa(P,'concreto',x0-s,-.45-s,z0,x1+s,.2,z1,.018,1)
        m=(x0+x1)/2;leque_bronze(P,m,-.46,2.52,1.05);gansa(P,P,m,-.45,4.35,1.05);bloco(x0-.03,-.5,x1+.03,1,0,9)
    # bandeira de vidro sobre o portao
    parede(P,[(12.4,0.),(3.6,0.)],[(4.02,4.28,'concreto'),(5.24,5.6,'concreto')],(),1.1);friso(P,'ferrugem',[(12.4,-.0),(3.6,-.0)],4.0,4.1,.035,.2);friso(P,'concreto',[(12.4,0.),(3.6,0.)],4.16,4.30,.07,.2);friso(P,'concreto',[(12.4,0.),(3.6,0.)],5.22,5.34,.06,.2)
    quad(P,'concreto',(3.6,.3,4.02),(12.4,.3,4.02),(12.4,0,4.02),(3.6,0,4.02));janelao(P,[(12.4,0.),(3.6,0.)],4.30,5.22,rg,.55,2,.10,.16)
    # frontao escalonado de cantos redondos
    def degrau(x0,x1,z0,z1,y,r,mat='azulvinho'):
        c=[(x1,z0)]+[(x1-r+r*math.cos(pi/2*k/6),z1-r+r*math.sin(pi/2*k/6)) for k in range(7)]+[(x0+r-r*math.sin(pi/2*k/6),z1-r+r*math.cos(pi/2*k/6)) for k in range(7)]+[(x0,z0)];q=Peca();chapa(q,mat,c,-.35,0);une(q,T(0,y,0)@R('X',90))
        F=c[1:-1];n=len(F)
        for i in range(-1,n):   # capa de concreto acompanhando a curva
            p0=(x1,z0) if i<0 else F[i];p1=F[i+1] if i+1<n else (x0,z0);d=Vector((p1[0]-p0[0],p1[1]-p0[1]))
            if d.length<1e-4: continue
            no=Vector((d.y,-d.x)).normalized()*.07;v=[(p0[0],y-.06,p0[1]),(p1[0],y-.06,p1[1]),(p1[0]+no.x,y-.06,p1[1]+no.y),(p0[0]+no.x,y-.06,p0[1]+no.y)];w=[(a,y+.38,b) for a,_,b in v];vv=v+w;f=[(1,0,3,2),(3,7,6,2),(0,1,5,4)]
            f=[g if (Vector(vv[g[1]])-Vector(vv[g[0]])).cross(Vector(vv[g[2]])-Vector(vv[g[0]])).dot(Vector((0,-1,0)) if k==0 else Vector((no.x,0,no.y))*(1 if k==1 else -1))>0 else g[::-1] for k,g in enumerate(f)];P.add(vv,f,[uvcaixa(vv,g,'concreto') for g in f],'concreto')
    degrau(2.3,13.7,5.55,9.95,-.12,.55);degrau(4.1,11.9,9.9,10.85,-.18,.5);degrau(5.9,10.1,10.8,11.75,-.24,.45);friso(P,'concreto',[(13.7,-.12),(2.3,-.12)],9.25,9.40,.07,.02)
    for k,h in ((-2,11.2),(-1,12.0),(0,12.6),(1,12.0),(2,11.2)): x=8+k*.52;caixa(P,'concreto',x-.15,-.50,9.5,x+.15,-.18,h,.05,2);caixa(P,'concreto',x-.06,-.56,9.62,x+.06,-.46,h-.25,.02)
    hl=letreiro(P,3.7,8.6,5.72,-.36)
    # portao: duas folhas com raios, trinco de corrente, e a portinha na folha da direita
    def folha(x0,x1,s,vao=None):
        y=.05;parede(P,[(x1,y),(x0,y)],[(.06,4.0,'chapazul')],[(x1-vao[1],x1-vao[0],0.,vao[2])] if vao else (),1.1);nf=[0];f=lambda a,b,c,d,p=.035,w=0:(nf.__setitem__(0,nf[0]+1),caixa(P,'ferrugem',min(a,c),y-p-.0023*nf[0],min(b,d),max(a,c),y+.02,max(b,d),.007))
        f(x0+.01,.05,x0+.11,3.98);f(x1-.11,.05,x1-.01,3.98);f(x0,3.88,x1,3.99)
        if vao: f(x0,.05,vao[0],.15);f(vao[1],.05,x1,.15);f(x0,1.50,vao[0],1.58);f(vao[1],1.50,x1,1.58)
        else: f(x0,.05,x1,.15);f(x0,1.50,x1,1.58)
        xm=x0+(x1-x0)*(.62 if s<0 else .38);f(xm-.04,.1,xm+.04,3.9) if not vao else (f(vao[1]+.06,vao[2],vao[1]+.13,3.9))
        c=Vector((x0+(x1-x0)*(.36 if s<0 else .64),1.58));
        for a in (18,38,58,78,98,118,138,160):
            d=Vector((math.cos(math.radians(a)),math.sin(math.radians(a))));t=min([((x1-.1 if d.x>0 else x0+.1)-c.x)/d.x if abs(d.x)>.01 else 99,(3.9-c.y)/d.y]);t0=.30
            if vao:   # o raio para no batente
                while t0<t and vao[0]-.1<(c+d*t0).x<vao[1]+.1 and (c+d*t0).y<vao[2]+.12: t0+=.03
                for k in range(200):
                    u=t0+.02*k
                    if u<t and vao[0]-.14<(c+d*u).x<vao[1]+.05 and (c+d*u).y<vao[2]+.52: t=u;break
            if t-t0<.15: continue
            m=c+d*(t0+t)/2;caixa(P,'ferrugem',-(t-t0)/2,-.022,-.022,(t-t0)/2,.02,.022,.005,1,T(m.x,y-.012,m.y)@R('Y',-a))
        if not vao or c.x-.3>vao[1]+.05:
            torno(P,'ferrugem',[(.27,-.035),(.32,-.035),(.32,.02),(.27,.02),(.27,-.035)],20,T(c.x,y-.01,c.y)@R('X',90),False,180)
            for a in (35,65,90,115,145): caixa(P,'ferrugem',.04,-.014,-.008,.27,.01,.008,0,1,T(c.x,y-.01,c.y)@R('Y',-a))
        for k in range(8):   # rebites
            z=.35+k*.48
            for x in (x0+.06,x1-.06): torno(P,'ferrugem',[(.014,0),(.011,.008),(0,.011)],6,T(x,y-.036,z)@R('X',90))
        for z in (.7,2.2,3.5): xh=x0 if s<0 else x1;cil(P,'ferrugem',.035,z-.11,z+.11,10,T(xh,y-.035,0),b=.006)
    folha(3.62,7.985,-1);folha(8.015,12.38,1,(PX0-.07,PX1+.07,PZ1+.07));caixa(P,'ferrugem',7.95,-.01,.06,8.05,.04,3.98,.008)
    V_=P;P=P if ERA>2000 else Peca()   # em 1930 o portao nao tem corrente, tabua nem entulho
    for s in (-1,1): x=8+s*.16;tubo(P,'ferro',[(x,.02,1.30),(x,-.09,1.30),(x,-.09,1.08),(x,.02,1.08)],.014,8,.03,4)   # alcas
    une(corrente([(7.84,-.02,1.22),(7.80,-.14,1.17),(7.9,-.16,1.06),(8.0,-.13,1.01),(8.12,-.16,1.09),(8.20,-.14,1.18),(8.16,-.02,1.22)],.0085,.066),T(0,0,0));une(corrente([(7.84,-.02,1.14),(7.80,-.13,1.06),(7.88,-.15,.93),(8.0,-.12,.88),(8.1,-.15,.95),(8.20,-.13,1.08),(8.16,-.02,1.14)],.0085,.066),T(0,0,0))
    caixa(P,'latao',7.955,-.155,.76,8.045,-.115,.855,.008,2);tubo(P,'aco',[(7.975,-.135,.85),(7.975,-.135,.915),(8.025,-.135,.915),(8.025,-.135,.85)],.007,8,.024,5);bloco(3.5,-.06,PX0,.3,0,9);bloco(PX1,-.06,12.5,.3,0,9)
    P=V_
    # batente da portinha
    for x in (PX0-.07,PX1): caixa(P,'ferrugem',x,-.02,.03,x+.07,.14,PZ1+.07,.006)
    caixa(P,'ferrugem',PX0-.07,-.02,PZ1,PX1+.07,.14,PZ1+.07,.006);caixa(P,'ferrugem',PX0-.1,-.05,PZ1+.05,PX1+.1,.05,PZ1+.10,.008)
    # porta dupla verde: cada folha gira no seu batente, para dentro; vidro em cima, almofada embaixo, puxador comprido de latao
    def folhinha(s):   # s=-1 dobradica na direita, folha cresce para -x; s=1 o contrario
        q=Peca();w=(PX1-PX0)/2-.012;h=PZ1-.05;gx0,gx1,gz0,gz1=.11,w-.15,1.16,1.98;B=lambda m,a,b,c,d,e,f,r=.004,sg=1:caixa(q,m,min(s*a,s*d),b,c,max(s*a,s*d),e,f,r,sg);V='portaverde'
        for a,c,d,f in ((0,0,gx0,h),(gx1,0,w,h),(gx0,0,gx1,.20),(gx0,.96,gx1,gz0),(gx0,gz1,gx1,h)): B(V,a,0,c,d,.045,f,0)
        B(V,gx0,.014,.20,gx1,.031,.96,0)
        for y0,y1 in ((.004,.016),(.029,.041)):   # almofada saltada e moldura do vidro, dos dois lados
            B(V,gx0+.06,y0,.27,gx1-.06,y1,.89,.006)
            for a,c,d,f in ((gx0,gz0,gx0+.022,gz1),(gx1-.022,gz0,gx1,gz1),(gx0,gz0,gx1,gz0+.022),(gx0,gz1-.022,gx1,gz1)): B(V,a,y0,c,d,y1,f,.003)
        xm=(gx0+gx1)/2;B(V,xm-.011,.008,gz0,xm+.011,.037,gz1,.003);B(V,gx0,.0087,1.56,gx1,.0363,1.582,.003)
        for k in range(7): x=s*(gx0+(gx1-gx0)*(k+.5)/7);tubo(q,'ferro',[(x,.013,gz0),(x,.013,gz1)],.003,4,tampa=False)
        for k in range(10): z=gz0+(gz1-gz0)*(k+.5)/10;tubo(q,'ferro',[(s*gx0,.018,z),(s*gx1,.018,z)],.003,4,tampa=False)
        quad(q,'vidraca',(min(s*gx0,s*gx1),.026,gz0),(max(s*gx0,s*gx1),.026,gz0),(max(s*gx0,s*gx1),.026,gz1),(min(s*gx0,s*gx1),.026,gz1));quad(q,'vidraca',(max(s*gx0,s*gx1),.0265,gz0),(min(s*gx0,s*gx1),.0265,gz0),(min(s*gx0,s*gx1),.0265,gz1),(max(s*gx0,s*gx1),.0265,gz1))
        x=s*(w-.075);tubo(q,'latao',[(x,.002,.90),(x,-.052,.90),(x,-.052,1.36),(x,.002,1.36)],.012,10,.028,4);[caixa(q,'latao',x-.026,-.006,z-.05,x+.026,.001,z+.05,.003) for z in (.90,1.36)]
        for z in (.25,1.05,1.95): cil(q,'ferrugem',.016,z-.06,z+.06,8,T(-s*.004,-.01,0),b=.003)
        if s<0: B('portaverde',w-.018,-.016,0,w+.022,.0,h,.004);B('ferro',w-.030,-.022,1.00,w+.030,-.012,1.17,.004)   # mata-junta e chapa da fechadura
        return q
    movel('portinha',(PX1-.008,.035,.04),folhinha(-1));movel('portinha2',(PX0+.008,.035,.04),folhinha(1))
    q=Peca();quad(q,'art_entrada',(-.86,-.0165,-.15),(.86,-.0165,-.15),(.86,-.0165,.15),(-.86,-.0165,.15),[(0,0),(1,0),(1,1),(0,1)]);caixa(q,'concreto',-.90,-.016,-.19,.90,.03,.19,.012,2);une(q,T(PXM,-.022,PZ1+.34))
    # tres tabuas pregadas no batente; furos dos pregos nas duas pontas
    for k,(z,a,l,s) in enumerate(((.62,5.,2.02,3),(1.22,-7.,2.08,5),(1.78,3.5,1.96,8))):
        q=tabua_solta(l,.165,.026,s)
        for sx in (-1,1):   # dois pregos em cada ponta, atravessando a tabua ate o batente
            for dz in (-.042,.038): M=T(sx*(l/2-.10+.02*(dz>0)),0,dz)@R('X',90)@R('Y',rg.uniform(-5,5));cil(q,'aco',.0024,-.062,.016,6,M);cil(q,'aco',.0065,.014,.0168,8,M)
        movel('tab%d'%(k+1),(PXM,-.075,z),q)
    movel('alav',(8.0,-4,-1.5),peca_cabra())
    # alas redondas dos dois lados, com janela em fita
    for s in (-1,1):
        cx=8+s*9.05;pts=arco(cx,.25,3.3,2.35,0,180,18);pts=[(x,-y+.5) for x,y in pts];pts=[(a,b) for a,b in pts] # do leste para o oeste, passando pelo sul
        tot=sum(math.dist(pts[i],pts[i+1]) for i in range(18));FB=[(0,.55,'concreto'),(.55,1.72,'azulverde'),(3.72,4.0,'concreto'),(4.0,5.3,'azulvinho')]
        parede(P,pts,[(z0,z1,m) for z0,z1,m in FB],(),.8)
        for z0,z1,e,r in ((.50,.62,.04,.01),(1.66,1.86,.09,.30),(3.62,3.80,.07,.30),(5.24,5.42,.07,.05),(5.42,5.62,.16,.3)): friso(P,'concreto',pts,z0,z1,e,r)
        janelao(P,pts[1:-1],1.86,3.62,rg,.56,3,.17,.18)
        for p in (pts[0],pts[-1]): caixa(P,'concreto',p[0]-.18,p[1]-.25,0,p[0]+.18,p[1]+.3,5.3,.02)
        for k in range(1,18): bloco(pts[k][0],pts[k][1]+.35,.42)
        bloco(cx-3.5,-.15,cx+3.5,1,0,9)
        # ala reta
        xa,xb=(cx+s*3.3,cx+s*17);a,b=max(xa,xb),min(xa,xb);yw=.35;parede(P,[(a,yw),(b,yw)],[(0,.5,'concreto'),(.5,1.75,'azulvinho'),(3.5,5.0,'azulvinho')],(),1.5)
        for z0,z1,e,r in ((1.68,1.84,.08,.25),(3.46,3.62,.06,.25),(4.95,5.2,.12,.2)): friso(P,'concreto',[(a,yw),(b,yw)],z0,z1,e,r)
        janelao(P,[(a-.0,yw),(b+.0,yw)],1.84,3.46,rg,.8,2,.15,.16);bloco(b,yw-.1,a,1.5,0,9)
        for k in range(1,5): x=cx+s*(3.3+k*2.8);caixa(P,'concreto',x-.16,yw-.14,0,x+.16,yw+.2,5.0,.02)
        # cano de chuva e cano de cobre ao lado do pilar
        x=8+s*6.02
        for d,m,r in ((0,'turquesa',.055),(.20,'ferrugem',.040)):
            xx=x+s*d*.0+s*0;yy=-.10-d*1.0;tubo(P,m,[(x+s*.02,yy,-.05),(x+s*.02,yy,5.2+d)],r,10)
            for z in (.9,2.3,3.9,5.0): torno(P,'ferrugem',[(r+.002,-.03),(r+.013,-.03),(r+.013,.03),(r+.002,.03)],12,T(x+s*.02,yy,z));caixa(P,'ferrugem',x+s*.02-.012,yy,z-.018,x+s*.02+.012,.42,z+.018,0)
    # chamines listradas
    P.solto=1
    for x,y,h,r in ((1.6,13,20,1.0),(16.6,16,23,1.05)):
        for k in range(8): z0=3+(h-3)*k/8;z1=3+(h-3)*(k+1)/8;f=lambda z:r*(1-.24*(z-3)/(h-3));cil(P,'vermelho' if k%2 else 'marfim',f(z0),z0,z1,16,T(x,y,0),r2=f(z1),tampa=False)
        torno(P,'concreto',[(r*.76,h),(r*.92,h+.05),(r*.92,h+.5),(r*.6,h+.5),(r*.6,h-.3)],16,T(x,y,0));[torno(P,'ferro',[(f(z),z-.06),(f(z)+.05,z-.06),(f(z)+.05,z+.06),(f(z),z+.06)],16,T(x,y,0)) for z in (h*.45,h*.75)]
        for s in (-1,1): tubo(P,'ferro',[(x+s*.2,y-r-.12,2.95),(x+s*.2,y-r-.12,5),(x+s*.2,y-r*.78-.12,h)],.022,4);s<0 and caixa(P,'tijolo',x-r*1.25,y-r*1.25-.1,0,x+r*1.25,y+r*1.25,3.02,.03)
        for k in range(22): z=5.5+k*(h-6)/22;yy=y-r-.12+(r*.22)*(z-5)/(h-5);tubo(P,'ferro',[(x-.2,yy,z),(x+.2,yy,z)],.016,4,tampa=False)
    P.solto=0
    # galpao atras, so a silhueta com lanternim
    caixa(P,'zinco',-8,8,4,26,9,7.4,.05);[caixa(P,'concreto',-7+k*5.4,8.2,7.3,-4.4+k*5.4,9.,8.5,.05) for k in range(6)]
    # poste com transformador e luz da rua
    px,py=-6.6,-13.6;g0=altura(px,py);cil(P,'casca' if 0 else 'tabua',.15,g0-.1,9.2,12,T(px,py,0)@R('Y',1.2),r2=.11);bloco(px,py,.2)
    M=T(px+.19,py,0);caixa(P,'tabua',px-.95,py-.06,8.35,px+1.3,py+.06,8.48,.01);caixa(P,'tabua',px-.75,py-.05,7.65,px+1.1,py+.05,7.77,.01)
    cil(P,'zinco',.27,6.2,7.1,18,T(px-.38,py-.12,0),b=.03);[cil(P,'zinco',.285,z,z+.03,18,T(px-.38,py-.12,0)) for z in (6.35,6.9)];caixa(P,'ferro',px-.3,py-.06,6.5,px+.1,py+.02,6.56,.004);caixa(P,'ferro',px-.3,py-.06,6.8,px+.1,py+.02,6.86,.004)
    for dx in (-.48,-.28): torno(P,'cacau',[(0,7.1),(.04,7.1),(.055,7.14),(.03,7.17),(.05,7.2),(.03,7.24),(0,7.27)],10,T(px+dx,py-.12,0))
    for dx in (-.75,0.05,1.1): torno(P,'marfim',[(0,8.47),(.03,8.47),(.06,8.52),(.03,8.56),(.05,8.60),(.02,8.64),(0,8.65)],10,T(px+dx,py,0))
    tubo(P,'ferro',[(px+.1,py,6.0),(px+.9,py+.15,6.55),(px+1.75,py+.3,6.6)],.03,8,.4,5);torno(P,'ferro',[(0,6.72),(.06,6.70),(.10,6.6),(.25,6.50),(.26,6.47),(.10,6.52),(0,6.54)],18,T(px+1.8,py+.3,0));torno(P,'marfim',[(.09,6.53),(.10,6.45),(.05,6.39),(0,6.38)],12,T(px+1.8,py+.3,0));L['Kr'].append(((px+1.8,py+.3,6.30),620,.10,(1,.60,.28)))
    for dx,a in ((-.75,-.2),(.05,0),(1.1,.2)): cabo(P,(px+dx,py,8.62),(2.9+a*3,-.15,8.9),.75);cabo(P,(px+dx,py,8.62),(-22,-20+a*3,9.2),.9)
    for a in (-.6,0,.6): caixa(P,'ferro',2.9+a-.03,-.24,8.84,2.9+a+.03,-.10,8.94,.004)
    # guarita: porta aberta para o caminho, mesa, cadeira e a caixa de ferramentas
    gx0,gx1,gy0,gy1=-3.9,-1.3,-9.3,-6.9;G0=.16;caixa(P,'concreto',gx0-.12,gy0-.12,-.1,gx1+.35,gy1+.12,G0,.02)
    def pano_(pts,bur,faixas,inv=False): parede(P,pts,faixas,bur,.9)
    Fg=[(G0,1.06,'azulverde'),(1.06,1.14,'concreto'),(1.14,2.55,'reboco')];Fi=[(G0,2.55,'reboco')];e=.12
    pano_([(gx1,gy1),(gx0,gy1),(gx0,gy0),(gx1,gy0),(gx1,gy1)],[(.6,2.0,1.2,2.1),(2.6+.5,2.6+1.9,1.2,2.1),(5.0+.6,5.0+2.0,1.2,2.1),(7.6+.75,7.6+1.65,G0,2.2)],Fg)
    i0,i1,k0,k1=gx0+e,gx1-e,gy0+e,gy1-e;pano_([(i0,k0),(i1,k0),(i1,k1),(i0,k1),(i0,k0)][::1],[(.6-e,2.0-e,1.2,2.1),(i1-i0+.75-e,i1-i0+1.65-e,G0,2.2),(i1-i0+k1-k0+.6-e,i1-i0+k1-k0+2.0-e,1.2,2.1),(2*(i1-i0)+k1-k0+.5-e,2*(i1-i0)+k1-k0+1.9-e,1.2,2.1)],Fi)
    for a,b,c,d in ((gx0+.6,gy1,gx0+2.,gy1),(gx0+.6,gy0,gx0+2.,gy0)):   # batentes de madeira e caixilho
        y=c_=b;s=1 if b==gy1 else -1;ya,yb=sorted((b+s*.02,b-s*(e+.02)))
        for q0,q1,q2,q3 in ((a-.05,1.15,c+.05,1.2),(a-.05,2.1,c+.05,2.15),(a-.05,1.2,a,2.1),(c,1.2,c+.05,2.1),((a+c)/2-.02,1.2,(a+c)/2+.02,2.1)): caixa(P,'tabua',q0,ya,q1,q2,yb,q3,.004)
        y=b-s*e/2;v=[(a,y,1.2),((a+c)/2,y,1.2),((a+c)/2,y,2.1),(a,y,2.1)];quad(P,'vidraca',*(v if s<0 else v[::-1]));v=[((a+c)/2,y,1.2),(c,y,1.2),(c,y,1.55),((a+c)/2,y,1.9)];quad(P,'vidraca',*(v if s<0 else v[::-1]))
    for q0,q1,q2,q3 in ((gy0+.5,1.15,gy0+1.9,1.2),(gy0+.5,2.1,gy0+1.9,2.15),(gy0+.45,1.15,gy0+.5,2.15),(gy0+1.9,1.15,gy0+1.95,2.15),(gy0+1.18,1.2,gy0+1.22,2.1)): caixa(P,'tabua',gx0-.02,q0,q1,gx0+e+.02,q2,q3,.004)
    for q0,q1 in ((gy0+.70,gy0+.75),(gy0+1.65,gy0+1.70)): caixa(P,'tabua',gx1-e-.02,q0,G0,gx1+.02,q1,2.25,.004)
    caixa(P,'tabua',gx1-e-.02,gy0+.70,2.2,gx1+.02,gy0+1.70,2.25,.004);quad(P,'concreto',(i0,k0,G0+.002),(i1,k0,G0+.002),(i1,k1,G0+.002),(i0,k1,G0+.002));quad(P,'reboco',(i0,k1,2.5),(i1,k1,2.5),(i1,k0,2.5),(i0,k0,2.5))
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
    ex,ey=-5.3,-14.9;ge=altura(ex,ey)-.02;q=Peca();w,d,h=.95,.62,.52
    for s in (-1,1):
        for k in range(3): z=.03+k*.165;caixa(q,'tabua',-w/2,s*d/2-.011,z,w/2,s*d/2+.011,z+.15,.004);caixa(q,'tabua',s*w/2-.011,-d/2+.012,z,s*w/2+.011,d/2-.012,z+.15,.004)
        for x in (-w/2+.05,w/2-.05): caixa(q,'tabua',x-.035,s*(d/2+.022)-.011,0,x+.035,s*(d/2+.022)+.011,h,.004)
    caixa(q,'tabua',-w/2,-d/2,.02,w/2,d/2,.04,.002);monte(q,'palha',0,0,.40,.14,5,22,5,.04,.62);une(q,T(ex,ey,ge)@R('Z',14));q=Peca()
    for k in range(4): a=-d/2-.03+k*(d+.06)/4;caixa(q,'tabua',-w/2-.02,a+.004,0,w/2+.02,a+(d+.06)/4-.004,.020,.004)
    for x in (-.3,.3): caixa(q,'tabua',x-.035,-d/2,.020,x+.035,d/2,.040,.004)
    movel('tampaE',(ex,ey,ge+h),q);bloco(ex,ey,.50)
    # tabuas e chapa encostadas na ala direita
    def encosta(x,a): yw=.25-2.35*math.sqrt(1-((x-17.05)/3.3)**2)-.095;t_=math.tan(math.radians(a));g=altura(x,yw-1.86*t_);return yw-(1.86-g)*t_,g   # pe da peca que se apoia no peitoril
    for k in range(5):
        l=rg.uniform(2.1,2.6);a=rg.uniform(13,17);x=15.0+k*.205;by,g=encosta(x,a);r=math.radians(a);une(tabua_solta(l,.19,.028,30+k),T(x,by-.018+l/2*math.sin(r),g-.02+l/2*math.cos(r))@R('X',-a)@R('Y',90+rg.uniform(-1.5,1.5)))
    q=Peca();n=10;w=.95;l=2.05;a=15;by,g=encosta(16.95,a)
    for k in range(n): a0,b0=[-w/2+w*(k+t)/n for t in (0,1)];za,zb=[.016*(1 if (k+t)%2 else -1) for t in (0,1)];[quad(q,'zinco',*([(a0,za+u,0),(b0,zb+u,0),(b0,zb+u,l),(a0,za+u,l)][::d_])) for u,d_ in ((-.003,1),(.003,-1))]
    Q=Peca();Q.une(q,R('X',-a));q=Q;print('CHAPA',by,g)
    movel('chapa',(16.95,by-.04,g-.01),q);bloco(14.9,-2.75,15.95,-1.6,0,2)
    # miudezas do abandono
    une(pallet(1.2,.9,4),T(13.9,-5.4,altura(13.9,-5.4))@R('Z',18));une(barril(),T(-.2,-1.6,altura(-.2,-1.6)-.02));une(barril(),T(-.95,-2.0,altura(-.95,-2.0)+.27)@R('Z',35)@R('X',90));bloco(-.2,-1.6,.33);bloco(-.95,-2.0,.5)
    une(entulho(.9,0,3),T(13.4,-1.9,altura(13.4,-1.9)-.02));une(entulho(.7,1,5),T(2.2,-1.5,altura(2.2,-1.5)-.02));bloco(13.4,-1.9,.6);bloco(2.2,-1.5,.45)
    for k,(x,y,a,z) in enumerate(((18.3,-7.2,0,0),(18.45,-7.05,20,.19),(19.1,-6.6,0,0))): M=T(x,y,altura(x,y)+z)@R('Z',a);torno(P,'borracha',[(.19,0),(.30,0),(.335,.03),(.335,.16),(.30,.19),(.19,.19),(.21,.16),(.29,.15),(.29,.04),(.21,.03),(.19,0)],22,M)
    bloco(18.4,-7.1,.42);bloco(19.1,-6.6,.38)
    # estacas amarelas com corda laranja, dos dois lados do caminho
    for s in (-1,1):
        x=8+s*3.35;E_=[]
        for k in range(7):
            y=-1.9-k*2.1;xx=x+rg.uniform(-.08,.08);gz=altura(xx,y);t=rg.uniform(-7,7);tt=rg.uniform(-6,6);M=T(xx,y,gz-.1)@R('X',t)@R('Y',tt);cil(P,'amarelo',.028,0,.88,8,M,b=.006);E_.append(M@Vector((0,0,.80)));bloco(xx,y,.05)
        for a,b in zip(E_,E_[1:]):
            if rg.random()<.2: b=Vector((a.x+s*.3,a.y-.8,altura(a.x,a.y-.8)+.02))
            cabo(P,a,b,.13,.0075,8,'cordao')
    P=V_
    # cerca: postes de cano; a tela e desenhada no jogo
    F=[((-12,-21.3),(5.1,-21.3)),((10.9,-21.3),(28,-21.3)),((-12,.3),(-12,-21.3)),((28,-21.3),(28,.3))]
    P.solto=1
    for a,b in F:
        n=round(math.dist(a,b)/2.44)
        for k in range(n+1): x,y=a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n;M=T(x,y,altura(x,y)-.15)@R('X',rg.uniform(-3,3))@R('Y',rg.uniform(-3,3));cil(P,'zinco',.030,0,2.35,8,M,b=.008)
        tubo(P,'zinco',[(*a,altura(*a)+2.14),(*b,altura(*b)+2.14)],.018,6);tubo(P,'zinco',[(*a,altura(*a)+.14),(*b,altura(*b)+.14)],.006,4)
        bloco(min(a[0],b[0])-.1,min(a[1],b[1])-.1,max(a[0],b[0])+.1,max(a[1],b[1])+.1,0,9)
    for x0,x1 in ((5.15,7.96),(8.04,10.85)):   # portao da cerca, encostado
        for z in (.12,1.1,2.1): tubo(P,'zinco',[(x0,-21.3,z),(x1,-21.3,z)],.020,6)
        for x in (x0,x1): tubo(P,'zinco',[(x,-21.3,.06),(x,-21.3,2.16)],.022,6)
    bloco(5,-21.4,11,-21.2,0,9);une(corrente([(7.92,-21.27,1.15),(8.0,-21.2,1.02),(8.08,-21.27,1.15)],.008,.05),T(0,0,0))
    P.solto=0
    P=P if ERA>2000 else Peca()
    # placas
    def placa(n,x,y,z,w,h,giro,poste):
        M=T(x,y,0)@R('Z',giro);q=Peca();quad(q,'art_'+n,(-w/2,-.014,z-h/2),(w/2,-.014,z-h/2),(w/2,-.014,z+h/2),(-w/2,-.014,z+h/2),[(0,0),(1,0),(1,1),(0,1)]);caixa(q,'zinco',-w/2-.004,-.0135,z-h/2-.004,w/2+.004,0,z+h/2+.004,0);g=altura(x,y)
        for s in (-1,1): (cil(q,'tabua',.03,g-.2,z+h/2+.1,8,T(s*w*.36,.03,0),b=.005) if poste else 0)
        for s in (-1,1):
            for t in (-1,1): torno(q,'aco',[(.008,0),(.006,.004),(0,.005)],6,T(s*w*.36,-.014,z+t*h*.40)@R('X',90))
        une(q,M);bloco(x,y,.35) if poste else 0
    placa('placa_leilao',12.3,-16.2,1.35,1.15,.68,-14,1);placa('placa_perigo',11.72,-.0,1.98,.75,.515,0,0)
    P=V_
    for x,y,h,s in ((-9.6,-5.2,10,1),(-10.2,-17.5,8.5,2),(25.6,-16.8,9.5,3),(24.6,-4.6,8.,5),(-15,-33,11,6),(12,-34,10,7),(27,-33,12,8),(1,-35,9,9)): arvore(P,x,y,h,s,altura(x,y) if y>-22 else .2)
    if ERA>2000: carro(P)
    D,d=farois();L['K']=[dict(t='spot',p=p,d=d,w=15000,r=.05,c=(1,.80,.55),a=92) for p in D];L['Kr'].append(dict(t='ceu'))
    if ERA<2000:   # luminarias acesas e material novo; as medidas sao as mesmas, entao a camera casa nas duas epocas
        L['K']=[dict(t='spot',p=(x,-1.02,4.02),d=(0,-.28,-.96),w=900,r=.05,c=(1,.74,.44),a=130) for x in (2.9,13.1)]+[dict(t='spot',p=(x,-3.2,3.4),d=(0,.66,.75),w=1500,r=.10,c=(1,.80,.54),a=95) for x in (4.6,8.,11.4)]+[dict(t='area',p=(PXM,-.55,3.1),s=(1.6,.2),w=40,c=(1,.76,.48),g=(0,0,0))]
        O={k:v for k,v in O.items() if k in ('portinha','portinha2','tampaC')};troca={**NOVO,'art_letreiro':'art_letreiro30','art_entrada':'art_entrada30'}
        for q in (P,*[v[0] for v in O.values()]): q.m=[troca.get(m,m) for m in q.m]
    O={'K':(P,(0,0,0)),**O};return O,L
# ------------------------------------------------------------------ vestibulo
def face(P,mat,a,b,c,d,n):   # quadrilatero virado para o lado n
    a,b,c,d=[Vector(v) for v in (a,b,c,d)];k=(c-a).cross(d-b);v=(a,b,c,d) if k.dot(Vector(n))>=0 else (d,c,b,a);quad(P,mat,*[tuple(q) for q in v])
def arcada(P,mat,x,s,y0,r,zs,zt,fundo,mr=None,moldura='nobre',z0=0):
    """vao em arco numa parede de x constante; s=1 se a sala fica em x maior. O vao foi aberto reto ate zt, aqui entram os cantos, a grossura e a moldura"""
    A=[(y0+r*math.cos(math.pi*k/14),zs+r*math.sin(math.pi*k/14)) for k in range(15)];x2=x-s*fundo
    for (a,b),(c,d) in zip(A,A[1:]): face(P,mat,(x,a,b),(x,c,d),(x,c,zt),(x,a,zt),(s,0,0));face(P,mr or mat,(x,a,b),(x,c,d),(x2,c,d),(x2,a,b),(0,y0-(a+c)/2,zs-(b+d)/2-.01))
    for q in (-1,1): face(P,mr or mat,(x,y0+q*r,z0),(x,y0+q*r,zs),(x2,y0+q*r,zs),(x2,y0+q*r,z0),(0,-q,0))
    if moldura: L=[(x+s*.012,y0+r+.045,z0),(x+s*.012,y0+r+.045,zs)]+[(x+s*.012,y0+(r+.045)*math.cos(math.pi*k/12),zs+(r+.045)*math.sin(math.pi*k/12)) for k in range(1,12)]+[(x+s*.012,y0-r-.045,zs),(x+s*.012,y0-r-.045,z0)];tubo(P,moldura,L,.055,6,.001,1)
def viga(P,mat,a,b,t):
    a,b=Vector(a),Vector(b);d=b-a;caixa(P,mat,-t/2,-t/2,0,t/2,t/2,d.length,.008,1,Matrix.Translation(a)@d.to_track_quat('Z','X').to_matrix().to_4x4())
def ponte(P,mat,a,b,e,z0,zc,zt):
    """arco de tijolo entre dois pilares, com o paredao cheio ate o teto"""
    a,b=Vector((*a,0)),Vector((*b,0));d=b-a;n=Vector((-d.y,d.x,0)).normalized()*e/2;Q=[(a+d*k/12,z0+(zc-z0)*math.sqrt(max(0,1-(2*k/12-1)**2))) for k in range(13)];Z=lambda v,z:(v.x,v.y,z)
    for (p,u),(q,v) in zip(Q,Q[1:]):
        for s in (-1,1): face(P,mat,Z(p+n*s,u),Z(q+n*s,v),Z(q+n*s,zt),Z(p+n*s,zt),n*s)
        face(P,mat,Z(p-n,u),Z(q-n,v),Z(q+n,v),Z(p+n,u),(0,0,-1))
def porao(P):
    """debaixo do assoalho: galerias velhas da fabrica, com pilares e arcos que seguem para o escuro"""
    rg=random.Random(415);C=arco(14.5,8.,3.,3.,0,90,6)+arco(1.5,8.,3.,3.,90,180,6)+arco(1.5,0.,3.,3.,180,270,6)+arco(14.5,0.,3.,3.,270,360,6);C.append(C[0]);ruido=lambda x,y:.22*math.sin(1.1*x+.7*y)+.16*math.sin(2.3*y-.8*x)+.5*math.exp(-((x-8)**2+(y-4.4)**2)/4)
    parede(P,C,[(-7.,-4.2,'rocha'),(-4.2,-.95,'tijolo')],(),2.4)
    gx=[-1.6+k*1.2 for k in range(17)];gy=[-3.1+k*1.2 for k in range(13)]
    for a,b in zip(gx,gx[1:]):
        for c,d in zip(gy,gy[1:]):
            face(P,'rocha',*[(x,y,-6.4+ruido(x,y)) for x,y in ((a,c),(b,c),(b,d),(a,d))],(0,0,1))
            if not(a>3.55 and b<12.45 and c>.05 and d<7.45): face(P,'concreto',(a,c,-.97),(b,c,-.97),(b,d,-.97),(a,d,-.97),(0,0,-1))
    X=(.9,4.6,11.4,15.1);Y=(1.35,7.45)
    for x in X:
        for y in Y: caixa(P,'tijolo',x-.28,y-.28,-6.6,x+.28,y+.28,-.97,.02);caixa(P,'concreto',x-.36,y-.36,-6.6,x+.36,y+.36,-5.5,.03);caixa(P,'concreto',x-.35,y-.35,-2.86,x+.35,y+.35,-2.66,.02)
    for y in Y: [ponte(P,'tijolo',(a+.28,y),(b-.28,y),.44,-2.66,-1.25,-.97) for a,b in zip(X,X[1:])];ponte(P,'tijolo',(-1.45,y),(X[0]-.28,y),.44,-2.66,-1.5,-.97);ponte(P,'tijolo',(X[-1]+.28,y),(17.45,y),.44,-2.66,-1.5,-.97)
    for x in X: ponte(P,'tijolo',(x,Y[0]+.28),(x,Y[1]-.28),.44,-2.66,-1.25,-.97)
    for k,(x,y,sx,sy) in enumerate(((5.25,2.0,2.1,1.7),(10.8,6.85,2.0,1.8),(10.9,1.95,1.7,1.6),(5.1,6.9,1.8,1.5))):   # o que sobrou da laje do meio, presa nos pilares
        z=-3.5-.22*k;pedra(P,'concreto',x,y,z,sx,sy,.26,70+k,22,False);dx,dy=(1 if x<8 else -1),(1 if y<4 else -1)
        for q in range(4): a=(x+dx*(sx*.14),y+dy*(sy*.24-.20*q),z);tubo(P,'ferro',[a,(a[0]+dx*sx*.42,a[1]+.03*q,z+.02),(a[0]+dx*(sx*.42+.14+.05*q),a[1]+.05,z-.16-.05*q)],.010,5)
    for z,r in ((-3.05,.085),(-3.28,.05)):   # canos de vapor presos na face dos pilares
        y=Y[0]+.28+r+.012;tubo(P,'ferrugem',[(-1.4,y,z),(17.4,y,z)],r,10,tampa=False);[caixa(P,'ferro',x-.03,Y[0]+.27,z-r-.014,x+.03,y+r+.010,z+r+.014,.004) for x in X]
    for a,b,f in (((4.5,2.62,-.42),(11.2,2.60,-.42),1.1),((5.4,6.36,-.42),(10.4,6.37,-.42),.8)): cabo(P,a,b,f,.016)
    P.une(entulho(1.7,1,5),T(8,4.4,-6.0));P.une(entulho(1.1,0,6),T(5.0,2.2,-6.35));P.une(entulho(1.2,0,8),T(11.3,6.9,-6.35))
def corredor(P,x0,y0):
    """o corredor da ala, entupido de viga e reboco, faz a curva e some"""
    S=[((x0-.35-k*.55,y0),(-1,0)) for k in range(4)];cx,cy=S[-1][0][0],y0+2.6;S+=[((cx-2.6*math.sin(a),cy-2.6*math.cos(a)),(-math.cos(a),math.sin(a))) for a in [math.radians(14*k) for k in range(1,8)]];rc=1.05
    F=[(-rc,0,'azulvinho'),(-rc,1.15,'azulcreme'),(-rc,1.28,'reboco'),(-rc,2.,'reboco')]+[(-rc*math.cos(math.pi*k/8),2+rc*math.sin(math.pi*k/8),'reboco') for k in range(1,8)]+[(rc,2.,'reboco'),(rc,1.28,'azulcreme'),(rc,1.15,'azulvinho'),(rc,0,'')]
    pt=lambda s,o,z:(s[0][0]-s[1][1]*o,s[0][1]+s[1][0]*o,z)
    for i,(a,b) in enumerate(zip(S,S[1:])):
        m=(Vector((*a[0],1.2))+Vector((*b[0],1.2)))/2
        for (o,z,mt),(o2,z2,_) in zip(F,F[1:]): q=[pt(a,o,z),pt(b,o,z),pt(b,o2,z2),pt(a,o2,z2)];c=sum((Vector(v) for v in q),Vector())/4;face(P,mt,*q,m-c)
        for k in range(4): o,o2=-rc+2*rc*k/4,-rc+2*rc*(k+1)/4;h=lambda i,k:.02*math.sin(3.1*i+1.7*k) if 0<k<4 and i else 0;face(P,'ladrilho',pt(a,o,h(i,k)),pt(b,o,h(i+1,k)),pt(b,o2,h(i+1,k+1)),pt(a,o2,h(i,k+1)),(0,0,1))
        if i%2: tubo(P,'ferro',[pt(a,-rc+.03,2.)]+[pt(a,-(rc-.03)*math.cos(math.pi*k/8),2+(rc-.03)*math.sin(math.pi*k/8)) for k in range(1,8)]+[pt(a,rc-.03,2.)],.028,5,.001,1)
    for o,z,r in ((-rc+.10,2.18,.055),(-rc+.085,1.98,.03)): tubo(P,'ferrugem',[pt(s,o,z) for s in S],r,8,.001,1,tampa=False);[caixa(P,'ferro',-.02,-.10,-r-.01,.02,r+.01,r+.01,.003,1,T(*pt(s,o+.0,z))@R('Z',math.degrees(math.atan2(s[1][1],s[1][0])))) for s in S[1::3]]
    q=S[-1];face(P,'borracha',pt(q,-rc,0),pt(q,rc,0),pt(q,rc,3.05),pt(q,-rc,3.05),(-q[1][0],-q[1][1],0))
    viga(P,'tabua',(3.02,y0-.96,.06),(2.50,y0+.985,1.95),.15);viga(P,'tabua',(2.45,y0+.96,.07),(2.85,y0-.72,2.66),.13);viga(P,'nobre',(2.1,y0-1.05,.55),(2.05,y0+1.05,.95),.12);P.une(entulho(.82,0,21),T(2.15,y0,0));P.une(entulho(.6,4,22),T(2.85,y0+.3,0))
    a=S[3];cil(P,'ferro',.008,2.35,3.05,6,T(*pt(a,.0,0)));torno(P,'chapazul',[(.02,2.42),(.05,2.40),(.19,2.28),(.185,2.27),(.05,2.37),(.02,2.38)],14,T(*pt(a,0,0)))
def guiche(P,x,y0):
    """bilheteria da portaria, aberta na parede: balcao, grade de latao e uma salinha redonda atras"""
    parede(P,[(x+.22,y0-1.5),(x+1.1,y0-1.5)]+arco(x+1.1,y0,1.5,1.5,-90,90,10)[1:]+[(x+.22,y0+1.5)],[(0,1.3,'azulverde'),(1.3,3.,'reboco')],(),1.2)
    for z,n,m in ((0,1,'ladrilho'),(3.,-1,'reboco')): face(P,m,(x+.22,y0-1.5,z),(x+2.6,y0-1.5,z),(x+2.6,y0+1.5,z),(x+.22,y0+1.5,z),(0,0,n))
    caixa(P,'nobre',x-.26,y0-.86,1.13,x+.50,y0+.86,1.19,.018,2);[caixa(P,'nobre',x-.20,y0+d-.03,.93,x,y0+d+.03,1.13,.02,2) for d in (-.7,0,.7)]
    for k in range(-4,5): d=k*.165;tubo(P,'latao',[(x+.05,y0+d,1.19),(x+.05,y0+d,1.95+math.sqrt(max(0,.74**2-d*d)))],.009,6,tampa=False) if k not in (-1,0) else tubo(P,'latao',[(x+.05,y0+d,1.50),(x+.05,y0+d,1.95+math.sqrt(.74**2-d*d))],.009,6,tampa=False)
    tubo(P,'latao',[(x+.05,y0-.75,1.50),(x+.05,y0+.75,1.50)],.011,6,tampa=False);tubo(P,'latao',[(x+.05,y0-.75,1.95),(x+.05,y0+.75,1.95)],.011,6,tampa=False)
    X=x+2.0   # escaninho das chaves no fundo, e um rolo de bilhete esquecido
    for k in range(6): caixa(P,'nobre',X,y0-.66,1.0+k*.22,X+.26,y0+.66,1.02+k*.22,.003)
    for k in range(7): caixa(P,'nobre',X,y0-.66+k*.217,1.0,X+.26,y0-.642+k*.217,2.12,.003)
    caixa(P,'nobre',X,y0-.66,0,X+.26,y0+.66,1.0,.01);caixa(P,'nobre',X+.25,y0-.66,1.0,X+.28,y0+.66,2.12,0);torno(P,'vermelho',[(.018,0),(.065,0),(.065,.032),(.018,.032),(.018,0)],18,T(x+.30,y0+.35,1.191))
HX0,HX1,HY0,HY1=6.0,9.9,2.7,6.3    # o pedaco do assoalho que cede
def monta_L():
    from kit import entulho
    random.seed(92);rg=random.Random(92);O={};P=Peca();L={'L':[],'Lr':[]};movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos));une=lambda q,M:P.une(q,M)
    X0,X1,Y0,Y1,H=3.6,12.4,.25,7.4,5.2
    Wb=[(0,.16,'nobre'),(.16,1.15,'nobre'),(1.15,3.6,'papelparede'),(3.6,H,'reboco')]
    # paredes: frente com o vao da portinha e a bandeira de vidro; fundo com a porta interna
    RC=1.5;CA=arco(X1-RC,Y1-RC,RC,RC,0,90,9);CB=arco(X0+RC,Y1-RC,RC,RC,90,180,9);volta=[(X1,Y0)]+CA+CB+[(X0,Y0)];lc=sum(math.dist(a,b) for a,b in zip(CA,CA[1:]));sB=Y1-RC-Y0+lc;sL=sB+X1-X0-2*RC+lc;YG,YA=2.75,1.85   # cantos redondos; guiche a direita e corredor a esquerda
    parede(P,volta,Wb,[(sB+X1-RC-9.0,sB+X1-RC-7.0,0,2.7),(YG-.75-Y0,YG+.75-Y0,1.16,2.7),(sL+Y1-RC-YA-.9,sL+Y1-RC-YA+.9,0,2.9)],1.1)
    arcada(P,'papelparede',X0,1,YA,.9,2.,2.9,.35,'concreto');arcada(P,'papelparede',X1,-1,YG,.75,1.95,2.7,.22,'nobre',z0=1.16);corredor(P,X0,YA);guiche(P,X1,YG);bloco(X1-.28,YG-.9,X1,YG+.9,0,1.25)
    def pilastra(x,y,a,lamp=0):
        M=T(x,y,0)@R('Z',a);caixa(P,'nobre',-.20,-.02,0,.20,.15,.24,.012,1,M);caixa(P,'nobre',-.165,-.02,.24,.165,.115,1.10,.008,1,M);caixa(P,'nobre',-.19,-.02,1.09,.19,.135,1.21,.012,1,M);[caixa(P,'concreto',u-.045,-.02,1.21,u+.045,.118,3.3,.010,1,M) for u in (-.115,0,.115)];caixa(P,'concreto',-.165,-.02,1.21,.165,.095,3.3,.004,1,M)
        for k,(w,e) in enumerate(((.185,.13),(.215,.155),(.24,.18))): caixa(P,'concreto',-w,-.02,3.3+k*.085,w,e,3.385+k*.085,.012,1,M)
        if lamp: leque(P,'latao',.34,M@T(0,.128,2.35)@R('X',90),9,.014);torno(P,'marfim',[(0,-.06),(.05,-.05),(.07,0),(.06,.06),(.03,.08)],12,M@T(0,.215,2.34));cil(P,'latao',.02,0,.12,8,M@T(0,.10,2.34)@R('X',-90))
    for x,y,a,l in ((X1,1.50,90,0),(X1,3.98,90,1),(X1,5.72,90,0),(X0,3.22,-90,1),(X0,5.72,-90,1),(10.55,Y1,180,0),(5.45,Y1,180,0)): pilastra(x,y,a,l)
    for r,z in ((.05,4.62),(.03,4.46)):   # canos altos acompanhando a curva, com bracadeira na parede
        e=.06+r;L_=[(X1-e,Y0+.02,z)]+[(*q,z) for q in arco(X1-RC,Y1-RC,RC-e,RC-e,0,90,9)+arco(X0+RC,Y1-RC,RC-e,RC-e,90,180,9)]+[(X0+e,Y0+.02,z)];tubo(P,'ferrugem',L_,r,8,.001,1,tampa=False)
        for x,y,a in ((X1,1.2,90),(X1,2.9,90),(X1,4.6,90),(9.6,Y1,180),(8,Y1,180),(6.3,Y1,180),(X0,4.6,-90),(X0,2.9,-90),(X0,1.2,-90)): caixa(P,'ferro',-.018,-.01,z-r-.012,.018,e+r+.010,z+r+.012,.003,1,T(x,y,0)@R('Z',a))
    for q in ((X0,2.58,X1,2.90),(X0,6.14,X1,6.46),(5.66,Y0,5.98,Y1),(9.84,Y0,10.16,Y1)): caixa(P,'concreto',q[0],q[1],H-.36-(.01 if q[0]==X0 else 0),q[2],q[3],H+.05,.02)   # vigas do teto
    for k in range(7): x=rg.uniform(6.35,9.5);y=rg.choice((3.22,5.86));viga(P,'tabua',(x,y,H+.02),(x+rg.uniform(-.3,.3),y+rg.uniform(-.1,.1),H-rg.uniform(.35,.95)),.022)   # ripas do forro penduradas
    parede(P,[(X0,Y0),(X1,Y0)],[(0,2.3,'ferrugem'),(2.3,4.1,'ferrugem'),(4.1,4.3,'concreto'),(5.2,5.3,'concreto')],[(PX0-X0,PX1-X0,0,PZ1)],1.1)
    for k in range(9): x=X0+.05+k*1.085;(x<PX0-.1 or x>PX1+.1) and caixa(P,'ferrugem',x-.03,Y0,.05,x+.03,Y0+.06,4.1,.006)   # estrutura do portao por dentro
    for z in (.1,1.5,2.95): caixa(P,'ferrugem',X0,Y0,z,PX0-.1,Y0+.05,z+.07,.006);caixa(P,'ferrugem',PX1+.1,Y0,z,X1,Y0+.05,z+.07,.006)
    for a,b in (((PX0,Y0),(PX0,.1)),((PX1,.1),(PX1,Y0))): quad(P,'ferrugem',(*a,0),(*b,0),(*b,PZ1),(*a,PZ1))
    quad(P,'ferrugem',(PX0,Y0,PZ1),(PX1,Y0,PZ1),(PX1,.1,PZ1),(PX0,.1,PZ1))
    for k in range(17): x=X0+.02+k*.55;caixa(P,'ferrugem',x-.014,Y0-.03,4.3,x+.014,Y0+.01,5.2,0)
    caixa(P,'ferrugem',X0,Y0-.03,4.74,X1,Y0+.01,4.765,0)
    def linha(mat,z0,z1,s):   # rodape, barra, cornija
        [friso(P,mat,q,z0,z1,s,.01) for q in ([volta] if z0>3 else [[(7.0,Y1)]+CB+[(X0,YA+.95)],[(X0,YA-.95),(X0,Y0)],[(X1,Y0)]+CA+[(9.0,Y1)]])]
    linha('nobre',0,.17,.028);linha('nobre',1.10,1.20,.045);linha('concreto',3.55,3.72,.07);friso(P,'concreto',volta,4.95,H,.16,.01)
    for a,b in (((X1,Y0+.3),(X1,Y1-RC)),((X0,Y1-RC),(X0,YA+.98)),((X1-RC,Y1),(9.05,Y1)),((6.95,Y1),(X0+RC,Y1))):   # almofadas do lambri
        l=math.dist(a,b);n=max(1,round(l/.75));d=(Vector(b)-Vector(a)).normalized();an=math.degrees(math.atan2(d.y,d.x))
        for k in range(n): c=Vector(a)+d*(l*(k+.5)/n);M=T(c.x,c.y,0)@R('Z',an);w=l/n/2-.07;[caixa(P,'nobre',*q,.006,1,M) for q in ((-w,0,.26,w,.016,.30),(-w,0,.98,w,.016,1.02),(-w,0,.30,-w+.04,.016,.98),(w-.04,0,.30,w,.016,.98))]
    for C_ in (CA,CB): [caixa(P,'nobre',-.02,-.01,.17,.02,.016,1.10,.005,1,T(*C_[k],0)@R('Z',(90 if C_ is CA else 180)+10*k)) for k in range(1,9)]
    # teto com claraboia quebrada em cima do rombo
    cx0,cx1,cy0,cy1=6.3,9.6,3.2,5.9
    for a,b,c,d in ((X0,Y0,X1,cy0),(X0,cy1,X1,Y1),(X0,cy0,cx0,cy1),(cx1,cy0,X1,cy1)):
        nx,ny=max(1,round((c-a)/1.2)),max(1,round((d-b)/1.2))
        for i in range(nx):
            for j in range(ny): x0,x1=a+(c-a)*i/nx,a+(c-a)*(i+1)/nx;y0,y1=b+(d-b)*j/ny,b+(d-b)*(j+1)/ny;quad(P,'reboco',(x0,y1,H),(x1,y1,H),(x1,y0,H),(x0,y0,H))
    parede(P,[(cx0,cy0),(cx1,cy0),(cx1,cy1),(cx0,cy1),(cx0,cy0)],[(H,H+.55,'tabua')],(),1.);[caixa(P,'ferrugem',cx0,y-.018,H+.45,cx1,y+.018,H+.5,0) for y in (4.1,5.0)];[caixa(P,'ferrugem',x-.018,cy0,H+.45,x+.018,cy1,H+.5,0) for x in (7.1,7.95,8.8)]
    for x,y,s in ((6.7,3.65,1),(9.2,5.45,1),(7.5,5.45,.7),(9.2,3.65,.5)): quad(P,'vidraca',(x-.38*s,y+.42,H+.47),(x+.38*s,y+.42*s,H+.47),(x+.38*s,y-.42*s,H+.47),(x-.38*s,y-.42*s,H+.47))
    # porta interna: folhas de madeira trancadas por uma grade pantografica
    caixa(P,'nobre',6.88,Y1-.05,0,7.02,Y1+.12,2.82,.01);caixa(P,'nobre',8.98,Y1-.05,0,9.12,Y1+.12,2.82,.01);caixa(P,'nobre',6.82,Y1-.07,2.70,9.18,Y1+.12,2.90,.015)
    for s in (-1,1):
        x0,x1=(7.02,7.995) if s<0 else (8.005,8.98);caixa(P,'nobre',x0,Y1+.10,.01,x1,Y1+.15,2.7,.006)
        for z0,z1 in ((.18,.95),(1.15,2.5)): caixa(P,'nobre',x0+.14,Y1+.085,z0,x1-.14,Y1+.105,z1,.008);caixa(P,'vidraca' if z0>1 else 'nobre',x0+.20,Y1+.075,z0+.06,x1-.20,Y1+.09,z1-.06,.006)
    n=8;dx=1.94/n;zs=[.08+k*(2.58-.08)/5 for k in range(6)]
    for k in range(n+1): x=7.03+k*dx;caixa(P,'ferro',x-.008,Y1+.0,.03,x+.008,Y1+.018,2.66,.002)
    for k in range(n):
        for z0,z1 in zip(zs,zs[1:]): x=7.03+k*dx;[tubo(P,'ferro',[(x,Y1-.004,a),(x+dx,Y1-.004,b)],.006,4,tampa=False) for a,b in ((z0,z1),(z1,z0))]
    caixa(P,'ferro',7.0,Y1-.02,2.64,9.0,Y1+.03,2.69,.004);caixa(P,'ferro',7.0,Y1-.02,.0,9.0,Y1+.03,.035,.004);une(corrente([(7.95,Y1-.02,1.20),(7.97,Y1-.06,1.08),(8.05,Y1-.06,1.06),(8.10,Y1-.02,1.20)],.008,.05),T(0,0,0));caixa(P,'latao',7.97,Y1-.075,.93,8.05,Y1-.04,1.02,.007,2)
    # interruptor de chave, ao lado da porta interna
    ix,iz=9.55,1.32;caixa(P,'marfim',ix-.085,Y1-.030,iz-.13,ix+.085,Y1,iz+.13,.010,2);caixa(P,'ferro',ix-.05,Y1-.036,iz-.085,ix+.05,Y1-.029,iz+.085,.004);tubo(P,'ferro',[(ix,Y1-.02,iz+.12),(ix,Y1-.02,3.55)],.011,8);[caixa(P,'ferro',ix-.025,Y1-.034,z,ix+.025,Y1,z+.02,.002) for z in (1.8,2.5,3.2)]
    q=Peca();cil(q,'latao',.011,-.02,.02,10,R('Y',90));caixa(q,'latao',-.008,-.062,-.007,.008,0,.007,.003);torno(q,'borracha',[(0,-.02),(.014,-.02),(.017,0),(.014,.02),(0,.02)],12,T(0,-.074,0)@R('X',90));movel('chaveL',(ix,Y1-.040,iz),q)
    # assoalho: o que fica, os barrotes e o escuro embaixo
    w=.26;n=round((Y1-.1)/w);esp=.032
    def reg(x0,x1,y,Q=P,cor=None,z=0): caixa(Q,'tabua',x0+.002,y+.002,-esp+z,x1-.002,y+w-.004,z,.004,1,None,('z-',) if Q is P else ())
    linhas=[round(HY0+(k)*w,4) for k in range(-11,20)]
    for y in linhas:
        if y+w<.1 or y>Y1: continue
        y=max(y,.1);dentro=HY0-.01<y<HY1-w*.5
        trechos=[(X0,HX0),(HX1,X1)] if dentro else [(X0,X1)]
        for a,b in trechos:
            c=a
            while c<b-.01:
                d=min(b,c+rg.uniform(1.6,2.9));d=b if b-d<.6 else d
                if dentro and (abs(c-HX1)<.01 or abs(d-HX0)<.01):   # ponta que vai ficar na beira do buraco
                    k=rg.uniform(.02,.16);(c,d)=(c,d)
                reg(c,d,y,z=rg.uniform(-.004,.003));c=d
    for k in range(7):   # barrotes
        x=X0+.6+k*1.28
        if HX0-.1<x<HX1+.1: caixa(P,'tabua',x-.05,.1,-.24,x+.05,HY0+.12,-esp-.002,.006);caixa(P,'tabua',x-.05,HY1-.15,-.24,x+.05,Y1,-esp-.002,.006)
        else: caixa(P,'tabua',x-.05,.1,-.24,x+.05,Y1,-esp-.002,.006)
    caixa(P,'ferrugem',X0,HY0-.14,-.44,X1,HY0-.04,-.24,.008);caixa(P,'ferrugem',X0,HY1+.02,-.44,X1,HY1+.12,-.24,.008)
    parede(P,[(X0,.1),(X1,.1),(X1,Y1),(X0,Y1),(X0,.1)],[(-.97,-.03,'tijolo')],(),2.);porao(P)
    # pedacos que caem: cada regua partida em duas, com a ponta lascada
    m=round((HY1-HY0)/w);C=[]
    for k in range(m):
        y=HY0+k*w;c=(HX0+HX1)/2+rg.uniform(-.55,.55)
        for i,(a,b) in enumerate(((HX0,c),(c,HX1))):
            q=Peca();l=b-a;caixa(q,'tabua',-l/2+.002,-w/2+.002,-esp,l/2-.002,w/2-.002,0,.004,1);s=1 if i==0 else -1;r=random.Random(k*2+i)
            for t in range(3): yy=-w/2+.03+t*.075;e=r.uniform(.05,.16);v=[(s*(l/2-.01),yy,-.026),(s*(l/2-.01),yy+.06,-.026),(s*(l/2+e),yy+.035,-.018),(s*(l/2-.01),yy,-.010),(s*(l/2-.01),yy+.06,-.010),(s*(l/2+e),yy+.035,-.014)];f=[(0,2,1),(3,4,5),(0,3,5,2),(1,2,5,4)];f=f if s>0 else [g[::-1] for g in f];q.add(v,f,[uvcaixa(v,g,'tabua') for g in f],'tabua')
            z=rg.uniform(-.007,.002);movel('ass%d'%(k*2+i),((a+b)/2,y+w/2,z),q);C.append([round(v,3) for v in ((a+b)/2,y+w/2,z,l)])
    # moveis largados
    M=T(4.35,4.6,0)@R('Z',90);une(bancada(1.9,.6,.98),M);bloco(4.0,3.6,4.75,5.6,0,1.1)
    une(cadeira(6),T(5.0,2.3,.0)@R('Z',40));bloco(5.0,2.3,.28);une(papelao(.5,.4,.34,3,True),T(11.7,1.1,0)@R('Z',20));une(papelao(.42,.36,.30,4),T(11.75,1.75,0)@R('Z',-8));bloco(11.7,1.4,.5)
    une(engradado(.9,.6,.55,8),T(11.75,4.2,0)@R('Z',86));une(engradado(.7,.5,.45,9),T(11.78,4.25,.55)@R('Z',100));bloco(11.4,3.7,12.2,4.75,0,1.1)
    x=10.9;cil(P,'nobre',.022,.05,1.75,10,T(x,6.9,0));torno(P,'nobre',[(0,.0),(.20,.0),(.21,.03),(.05,.08),(.03,.14),(0,.14)],18,T(x,6.9,0));[tubo(P,'latao',[(x,6.9,z),(x+.10*math.cos(a),6.9+.10*math.sin(a),z-.02),(x+.16*math.cos(a),6.9+.16*math.sin(a),z+.07)],.008,6,.04,3) for z in (1.55,1.70) for a in (.4,2.5,4.6)];bloco(x,6.9,.2)
    une(entulho(.55,4,2),T(4.5,6.6,0));bloco(4.5,6.6,.4);une(entulho(.4,5,7),T(10.9,2.6,0))
    for k in range(34):   # reboco e po perto das paredes
        x,y=(rg.uniform(X0+.1,X1-.1),rg.choice((rg.uniform(.4,.9),rg.uniform(6.7,7.3))));s=rg.uniform(.015,.05);pedra(P,rg.choice(('reboco','reboco','concreto')),x,y,s*.2,s*1.6,s*1.2,s*.5,900+k,8)
    for sx,cx_ in ((1,X1-RC),(-1,X0+RC)): [COL.append([round(cx_+sx*(RC+.30)*math.cos(math.radians(a)),3),round(Y1-RC+(RC+.30)*math.sin(math.radians(a)),3),.30]) for a in range(5,90,10)]
    bloco(X0-1,-.3,X0,Y1+1,-1,9);bloco(X1,.3,X1+1,Y1+1,-1,9);bloco(X0,Y1,X1,Y1+1,-1,9)
    D,d=farois();L['L']=[dict(t='spot',p=p,d=d,w=15000,r=.05,c=(1,.80,.55),a=92) for p in D];L['Lr']=[dict(t='area',p=(7.95,4.55,H+.52),s=(3.2,2.6),w=95,c=(.45,.62,1.),g=(0,0,0)),dict(t='area',p=(8,.28,4.75),s=(8.6,.9),w=34,c=(.45,.62,1.),g=(90,0,180)),dict(t='area',p=(7.95,4.5,-.47),s=(3.4,3.1),w=46,c=(.50,.62,.95),g=(0,0,0)),dict(t='area',p=(PXM,.08,1.1),s=(.95,2.1),w=22,c=(.55,.62,.9),g=(90,0,180))]
    O={'L':(P,(0,0,0)),**O};json.dump(C,open(AQ+'/../jogo/assets/modelos/L_ass.json','w'));return O,L
def monta(s):
    COL.clear();r={'K':monta_K,'L':monta_L}[s]();ERA>2000 and json.dump(COL,open(AQ+'/../jogo/assets/modelos/%s_col.json'%s,'w'));return r
# ------------------------------------------------------------------ capim: entrada.py capim  (depois de assar K; TRAB tem K.blend e K_ceu_*.npy)
def capim():
    import bpy,glob,numpy as np
    from mathutils.bvhtree import BVHTree
    from mathutils.interpolate import poly_3d_calc
    W=os.environ['TRAB'];bpy.ops.wm.open_mainfile(filepath=W+'/K.blend');o=bpy.data.objects['K'];me=o.data;V_=[v.co.copy() for v in me.vertices];F=[tuple(p.vertices) for p in me.polygons];bv=BVHTree.FromPolygons(V_,F);uv=me.uv_layers['luz'].data
    cu=np.load(sorted(glob.glob(W+'/K_ceu_*.npy'))[-1]).astype(np.float32)[...,:3];n=cu.shape[0];mt=[m.name for m in me.materials];D,d=farois();d=Vector(d);rg=random.Random(7);S_=[]
    def planta(x,y,h,tipo,z0=6,ok=('gramado','terra','concreto','calcada')):
        p,nn,i,_=bv.ray_cast(Vector((x,y,z0)),Vector((0,0,-1)))
        if p is None or nn.z<.6 or mt[me.polygons[i].material_index] not in ok: return
        q=p+Vector((0,0,h*.55));lp=0
        for f in D:
            f=Vector(f);r=q-f;l=r.length;c=r.normalized().dot(d)
            if l<.5 or c<math.cos(math.radians(46)): continue
            k=min(1,(c-math.cos(math.radians(46)))/(1-math.cos(math.radians(46)))*1.0);h_=bv.ray_cast(f+r.normalized()*.35,r.normalized(),l-.45);lp+=0 if h_[0] is not None else 15000/39.5/l**2*k*k*(3-2*k)*.62
        L=me.polygons[i];w=poly_3d_calc([V_[v] for v in L.vertices],p);u=sum((uv[a].uv*b for a,b in zip(L.loop_indices,w)),Vector((0,0)));c=cu[min(n-1,max(0,int((1-u.y)*n))),min(n-1,max(0,int(u.x*n)))]
        S_.append([round(float(v),3) for v in (x,y,p.z-.02,h,rg.uniform(0,3.14),tipo,min(lp,4.),*c)])
    def livre(x,y): return not(5.05<x<10.95) and not(-4.1<x<-.9 and -9.5<y<-6.6) and math.hypot(x-CARRO[0],y-CARRO[1])>1.0
    ruido=lambda x,y:.5+.5*math.sin(.7*x+1.3*math.sin(.5*y))*math.cos(.6*y+1.1*math.sin(.4*x))
    for _ in range(5200):   # mato do patio, em manchas, mais alto longe do caminho
        x,y=rg.uniform(-11.8,27.8),rg.uniform(-21,-.3);m=ruido(x,y);b=min(1,(abs(x-8)-3)/5)
        if livre(x,y) and rg.random()<m*m*(.34+.42*b): planta(x,y,rg.uniform(.30,.62)*(.7+.75*m*b),rg.choice((0,1,2,3,2)))
    for s in (-1,1):   # beira do meio-fio, pe da parede e da cerca
        for k in range(75): y=-.6-k*.28+rg.uniform(-.1,.1);x=8+s*(2.98+rg.random()**2*.5);rg.random()<.75 and planta(x,y,rg.uniform(.16,.42),rg.choice((2,3)))
        for k in range(26): x=8+s*(5.9+k*.62+rg.uniform(-.2,.2));p=bv.ray_cast(Vector((x,-6,.35)),Vector((0,1,0)));p[0] and livre(x,p[0].y-.18) and planta(x,p[0].y-rg.uniform(.10,.35),rg.uniform(.3,.85),rg.choice((0,1,2,3)),1.5)
        for k in range(40): planta((-12 if s<0 else 28)-s*rg.uniform(.05,.5),-.6-k*.52,rg.uniform(.4,.95),rg.choice((0,1,2)))
    for k in range(70): x=rg.uniform(-12,28);(x<4.9 or x>11.1) and planta(x,-21.2+rg.uniform(.05,.5),rg.uniform(.4,.9),rg.choice((0,1,2)))
    for _ in range(170): planta(rg.uniform(5.3,10.7),rg.uniform(-21,-.7),rg.uniform(.05,.13),rg.choice((2,3)),.6)   # frestas do caminho
    for k in range(46):   # beirais
        s=rg.choice((-1,1));t=rg.uniform(.3,2.8);planta(8+s*9.05+3.34*math.cos(t),.25-2.39*math.sin(t)+.02,rg.uniform(.10,.30),rg.choice((2,3)),7)
    json.dump(S_,open(AQ+'/../jogo/assets/modelos/K_capim.json','w'),separators=(',',':'));print('capim',len(S_),'farol',sum(s[6]>.05 for s in S_))
if __name__=='__main__':
    import sys
    if sys.argv[1:]==['capim']: capim()
