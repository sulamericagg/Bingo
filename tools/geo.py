"""Geometria: cada peca vira lista de (vertices, faces, uvs, material). Metros, Z para cima."""
import math,random,numpy as np,bmesh,bpy
from mathutils import Matrix,Vector
# metros por repeticao da textura
ESC=dict(azulejo=1.2,azulvinho=1.2,terrazzo=1.6,terracreme=1.6,granito=1.2,vinho=1.1,concreto=2.6,reboco=2.4,latao=.8,ferro=1.,xadrez=1.,
 tijolo=1.5,cacau=1.1,borracha=.5,chiclete=1.6,turquesa=1.3,petroleo=2.2,vermelho=.9,amarelo=1.2,marfim=1.3,madeira=1.,juta=.35,terrazzoalto=1.6,pisoxadrez=1.6,pisoalto=1.6,marmore=1.5,tampo=1.1,azulcreme=1.2,azulverde=1.2,tapete=1.,folha=1.,folhaseca=1.)
class Peca:
    def __init__(s): s.v=[];s.f=[];s.uv=[];s.m=[];s.tb=[];s.solto=0   # tb: canos, para o chumbador
    def add(s,vs,fs,uvs,mat,M=None):
        o=len(s.v)
        for p in vs: s.v.append(tuple(M@Vector(p)) if M else tuple(p))
        for f,u in zip(fs,uvs): s.f.append(tuple(i+o for i in f));s.uv.append(u);s.m.append(mat)
    def une(s,o,M=None):
        k=len(s.v);s.v+=[tuple(M@Vector(p)) for p in o.v] if M else o.v
        s.f+=[tuple(i+k for i in f) for f in o.f];s.uv+=o.uv;s.m+=o.m
T=lambda x,y,z:Matrix.Translation((x,y,z))
def R(eixo,g): return Matrix.Rotation(math.radians(g),4,eixo)
def S(x,y,z): return Matrix.Diagonal((x,y,z,1))
def uvcaixa(vs,f,mat,off=(0,0)):
    a,b,c=(Vector(vs[f[0]]),Vector(vs[f[1]]),Vector(vs[f[2]]));n=(b-a).cross(c-a)
    if len(f)>3:
        n=Vector((0,0,0))
        for i in range(len(f)):
            p,q=Vector(vs[f[i]]),Vector(vs[f[(i+1)%len(f)]]);n+=p.cross(q)
    e=ESC.get(mat,1.);ax=max(range(3),key=lambda i:abs(n[i]))
    r=[]
    for i in f:
        p=vs[i];r.append(((p[1] if ax==0 else p[0])/e+off[0],(p[1] if ax==2 else p[2])/e+off[1]))
    return r
def _bm(P,bm,mat,M):
    bm.verts.ensure_lookup_table();vs=[tuple((M@v.co) if M else v.co) for v in bm.verts];fs=[tuple(v.index for v in f.verts) for f in bm.faces]
    off=(random.random(),random.random());P.add(vs,fs,[uvcaixa(vs,f,mat,off) for f in fs],mat);bm.free()
def caixa(P,mat,x0,y0,z0,x1,y1,z1,b=.012,seg=1,M=None,sem=()):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: v.co=Vector(((x0+x1)/2+v.co.x*(x1-x0),(y0+y1)/2+v.co.y*(y1-y0),(z0+z1)/2+v.co.z*(z1-z0)))
    b=min(b,.45*min(x1-x0,y1-y0,z1-z0))
    if b>0: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=b,segments=seg,profile=.6,affect='EDGES')
    if sem:
        kill=[]
        for f in bm.faces:
            n=f.normal
            for s in sem:
                k={'x-':(-1,0,0),'x+':(1,0,0),'y-':(0,-1,0),'y+':(0,1,0),'z-':(0,0,-1),'z+':(0,0,1)}[s]
                if n.dot(Vector(k))>.95: kill.append(f)
        bmesh.ops.delete(bm,geom=kill,context='FACES')
    bm.verts.index_update();_bm(P,bm,mat,M)
def torno(P,mat,perfil,n=20,M=None,fecha=False,ang=360):
    """perfil [(r,z)] girado em Z"""
    perfil=list(perfil);q=perfil+perfil[:1]   # perfil desenhado de cima para baixo sairia do avesso
    if sum(q[i][0]*q[i+1][1]-q[i+1][0]*q[i][1] for i in range(len(perfil)))<-1e-9: perfil=perfil[::-1]
    vs=[];fs=[];uv=[];e=ESC.get(mat,1.);tot=ang>=360;N=n if tot else n+1;L=[0]
    for i in range(1,len(perfil)): L.append(L[-1]+math.dist(perfil[i],perfil[i-1]))
    for r,z in perfil:
        for k in range(N):
            a=math.radians(ang)*k/n;vs.append((r*math.cos(a),r*math.sin(a),z))
    rm=max(r for r,_ in perfil);rep=max(1,round(2*math.pi*rm*ang/360/e))
    for i in range(len(perfil)-1):
        for k in range(n):
            a,b=i*N+k,i*N+(k+1)%N;c,d=b+N,a+N
            q=[a,b,c,d];u=[(k/n*rep,L[i]/e),((k+1)/n*rep,L[i]/e),((k+1)/n*rep,L[i+1]/e),(k/n*rep,L[i+1]/e)]
            if perfil[i][0]<1e-6: q=[a,c,d];u=[u[0],u[2],u[3]]
            elif perfil[i+1][0]<1e-6: q=[a,b,c];u=u[:3]
            fs.append(q);uv.append(u)
    P.add(vs,fs,uv,mat,M)
def cil(P,mat,r,z0,z1,n=16,M=None,b=.0,r2=None,tampa=True):
    r2=r if r2 is None else r2;b=min(b,r*.5,r2*.5 if r2 else 1)
    p=([(0,z0)] if tampa else [])+([(r-b,z0),(r,z0+b)] if b else [(r,z0)])+([(r2,z1-b),(r2-b,z1)] if b else [(r2,z1)])+([(0,z1)] if tampa else [])
    torno(P,mat,p,n,M)
def tubo(P,mat,pts,r,n=10,curva=None,seg=5,tampa=True):
    """tubo por pontos, com curvas arredondadas"""
    pts=[Vector(p) for p in pts];c=curva if curva is not None else r*2.2;W=[pts[0]]
    for i in range(1,len(pts)-1):
        a,b,d=pts[i-1],pts[i],pts[i+1];u=(a-b);w=(d-b);k=min(c,u.length*.49,w.length*.49);u=u.normalized()*k;w=w.normalized()*k
        for j in range(seg+1):
            t=j/seg;W.append((b+u)*(1-t)**2+b*2*t*(1-t)+(b+w)*t*t)
    W.append(pts[-1]);vs=[];fs=[];uv=[];e=ESC.get(mat,1.);t0=(W[1]-W[0]).normalized();up=Vector((0,0,1)) if abs(t0.z)<.9 else Vector((1,0,0));nx=t0.cross(up).normalized();L=0;Ls=[]
    for i,p in enumerate(W):
        t=(W[min(i+1,len(W)-1)]-W[max(i-1,0)]).normalized();nx=(nx-t*nx.dot(t)).normalized();ny=t.cross(nx)
        if i: L+=(p-W[i-1]).length
        Ls.append(L)
        for k in range(n): a=2*math.pi*k/n;vs.append(tuple(p+nx*(r*math.cos(a))+ny*(r*math.sin(a))))
    rep=max(1,round(2*math.pi*r/e))
    for i in range(len(W)-1):
        for k in range(n):
            q=(k+1)%n;fs.append((i*n+k,i*n+q,(i+1)*n+q,(i+1)*n+k));uv.append([(k/n*rep,Ls[i]/e),((k+1)/n*rep,Ls[i]/e),((k+1)/n*rep,Ls[i+1]/e),(k/n*rep,Ls[i+1]/e)])
    if tampa:
        for i,rv in ((0,1),(len(W)-1,0)):
            f=[i*n+k for k in range(n)];f=f[::-1] if rv else f;fs.append(tuple(f));uv.append(uvcaixa(vs,f,mat))
    k=len(P.f);P.add(vs,fs,uv,mat);P.tb.append(dict(w=W,r=r,m=mat,f=(k,len(P.f)),solto=P.solto))
def flange(P,mat,p,dir,r,esp=.05,paraf=6):
    d=Vector(dir).normalized();M=T(*p)@d.to_track_quat('Z','Y').to_matrix().to_4x4();cil(P,mat,r,-esp/2,esp/2,16,M,b=.008)
    for k in range(paraf):
        a=2*math.pi*k/paraf;cil(P,mat,r*.1,-esp*.95,esp*.95,6,M@T(r*.8*math.cos(a),r*.8*math.sin(a),0))
def quad(P,mat,a,b,c,d,uv=None):
    vs=[a,b,c,d];P.add(vs,[(0,1,2,3)],[uv or uvcaixa(vs,(0,1,2,3),mat)],mat)
def parede(P,pts,faixas,buracos=(),passo=2.):
    """pts: caminho 2D (interior a ESQUERDA de quem anda); faixas (z0,z1,mat); buracos (s0,s1,z0,z1)"""
    S0=[0.]
    for i in range(1,len(pts)): S0.append(S0[-1]+math.dist(pts[i],pts[i-1]))
    cs=set(round(s,4) for s in S0);cz=set()
    for z0,z1,_ in faixas: cz|={z0,z1}
    for a,b,c,d in buracos: cs|={a,b};cz|={c,d}
    k=0
    while k<S0[-1]: cs.add(round(k,4));k+=passo
    cs=sorted(cs);cz=sorted(cz)
    def pos(s):
        for i in range(1,len(pts)):
            if s<=S0[i]+1e-6:
                t=(s-S0[i-1])/(S0[i]-S0[i-1]);return (pts[i-1][0]+(pts[i][0]-pts[i-1][0])*t,pts[i-1][1]+(pts[i][1]-pts[i-1][1])*t)
        return pts[-1]
    for i in range(len(cs)-1):
        sa,sb=cs[i],cs[i+1]
        if sb-sa<1e-3: continue
        pa,pb=pos(sa),pos(sb)
        for j in range(len(cz)-1):
            za,zb=cz[j],cz[j+1];zm=(za+zb)/2;sm=(sa+sb)/2
            if any(a<sm<b and c<zm<d for a,b,c,d in buracos): continue
            mat=next((m for z0,z1,m in faixas if z0<zm<z1),None)
            if not mat: continue
            e=ESC.get(mat,1.);quad(P,mat,(*pb,za),(*pa,za),(*pa,zb),(*pb,zb),[(-sb/e,za/e),(-sa/e,za/e),(-sa/e,zb/e),(-sb/e,zb/e)])
def pedra(P,mat,x,y,z,sx,sy,sz,seed,n=16,rot=True):
    r=random.Random(seed);bm=bmesh.new()
    for _ in range(n):
        v=Vector((r.uniform(-1,1),r.uniform(-1,1),r.uniform(-1,1)));m=max(abs(c) for c in v);v=v/m*(.75+.25*r.random());bm.verts.new((v.x*sx/2,v.y*sy/2,v.z*sz/2))
    h=bmesh.ops.convex_hull(bm,input=bm.verts[:]);bmesh.ops.delete(bm,geom=list({g for g in h['geom_interior'] if isinstance(g,bmesh.types.BMVert)}),context='VERTS')
    bm.verts.index_update();M=T(x,y,z)
    if rot: M=M@R('Z',r.uniform(0,360))@R('X',r.uniform(-28,28))@R('Y',r.uniform(-28,28))
    _bm(P,bm,mat,M)
def monte(P,mat,x,y,r,h,seed=1,n=26,rings=9,z=0,achat=1.):
    """monte de po com ruido"""
    rg=np.random.default_rng(seed);ph=rg.random(8)*6.28;vs=[(x,y,z+h)];fs=[];uv=[]
    for i in range(1,rings+1):
        t=i/rings
        for k in range(n):
            a=2*math.pi*k/n;w=1+.12*math.sin(3*a+ph[0])+.07*math.sin(5*a+ph[1])+.05*math.sin(9*a+ph[2])*t
            zz=h*(1-t)**1.35*(1+.1*math.sin(4*a+ph[3])*t)+.03*h*math.sin(11*a+ph[4]+t*9)*(1-t)
            vs.append((x+r*t*w*math.cos(a),y+r*t*w*math.sin(a)*achat,z+max(zz,.003 if i<rings else -.01)))
    e=ESC.get(mat,1.);U=lambda i:(vs[i][0]/e,vs[i][1]/e)
    for k in range(n): f=(0,1+k,1+(k+1)%n);fs.append(f);uv.append([U(i) for i in f])
    for i in range(rings-1):
        for k in range(n):
            a=1+i*n+k;b=1+i*n+(k+1)%n;f=(a,a+n,b+n,b);fs.append(f);uv.append([U(i) for i in f])
    P.add(vs,fs,uv,mat)
def saco(P,x,y,z,rz=0,s=1.,seed=0,pe=False):
    """saco de juta deitado (almofada) ou em pe"""
    r=random.Random(seed);nu,nv=16,9;vs=[];fs=[];uv=[];a,b,c=(.42*s,.27*s,.13*s) if not pe else (.26*s,.22*s,.36*s);ph=r.random()*6
    for j in range(nv+1):
        t=-math.pi/2+math.pi*j/nv
        for i in range(nu):
            p=2*math.pi*i/nu;f=lambda q,e:math.copysign(abs(q)**e,q)
            X=a*f(math.cos(t),.45)*f(math.cos(p),.6);Y=b*f(math.cos(t),.45)*f(math.sin(p),.6);Z=c*f(math.sin(t),.75)
            w=1+.05*math.sin(5*p+ph)*math.cos(t)+.03*math.sin(9*p+t*4+ph);vs.append((X*w,Y*w,Z*(1+.06*math.sin(3*p+ph))+c))
    e=ESC['juta']
    for j in range(nv):
        for i in range(nu):
            q=(i+1)%nu;f=(j*nu+i,j*nu+q,(j+1)*nu+q,(j+1)*nu+i);fs.append(f);uv.append([(( i+(k in(1,2)))/nu*4*s,(j+(k>1))/nv*2*s) for k in range(4)])
    P.add(vs,fs,uv,'juta',T(x,y,z)@R('Z',rz+r.uniform(-7,7)))
def leque(P,mat,w,M,n=9,esp=.015):
    """leque da marca: 9 varetas"""
    for k in range(n):
        a=math.radians(12+156*k/(n-1));L=w/2*(.86+.14*math.sin(a));l0=.16*w
        h=math.radians(156/(n-1)*.36);vs=[]
        for z in (0,esp): vs+=[(l0*math.cos(a-h*.6),l0*math.sin(a-h*.6),z),(L*math.cos(a-h),L*math.sin(a-h),z),(L*math.cos(a+h),L*math.sin(a+h),z),(l0*math.cos(a+h*.6),l0*math.sin(a+h*.6),z)]
        fs=[(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)];vw=[tuple(M@Vector(v)) for v in vs];P.add(vw,fs,[uvcaixa(vw,f,mat) for f in fs],mat)
    cil(P,mat,.085*w,0,esp*1.6,14,M)
def grade(P,mat,x0,y0,x1,y1,z,h=1.05,postes=1.5):
    """guarda-corpo tubular"""
    an=P.solto;P.solto=1;L=math.dist((x0,y0),(x1,y1));n=max(1,round(L/postes))
    for zz,r in ((h,.022),(h*.55,.014),(.1,.014)): tubo(P,mat,[(x0,y0,z+zz),(x1,y1,z+zz)],r,8)
    for i in range(n+1):
        t=i/n;x,y=x0+(x1-x0)*t,y0+(y1-y0)*t;cil(P,mat,.02,z,z+h,8,T(x,y,0));torno(P,mat,[(.055,z),(.055,z+.006),(.048,z+.010),(.030,z+.020),(.026,z+.034),(.019,z+.035)],14,T(x,y,0))
    P.solto=an
def luminaria(P,E,x,y,z,parede=None,s=1.):
    """luminaria de grade: corpo latao + vidro emissivo. parede=(nx,ny) para arandela"""
    an=P.solto;P.solto=2;M=T(x,y,z)
    if parede: 
        nx,ny=parede;tubo(P,'latao',[(x,y,z+.2*s),(x+nx*.13*s,y+ny*.13*s,z+.2*s),(x+nx*.13*s,y+ny*.13*s,z+.1*s)],.016*s,8);cil(P,'latao',.06*s,0,.025,12,T(x,y,z+.2*s)@Vector((nx,ny,0)).to_track_quat('Z','Y').to_matrix().to_4x4());M=T(x+nx*.13*s,y+ny*.13*s,z)
    q=1. if parede else 1.6;q*=s
    torno(P,'latao',[(0,.13*q),(.05*q,.13*q),(.085*q,.09*q),(.085*q,.06*q),(.07*q,.06*q)],16,M)
    torno(E,'lampada',[(.06*q,.06*q),(.066*q,.0),(.06*q,-.07*q),(.03*q,-.1*q),(0,-.105*q)],14,M)
    for k in range(6):
        a=math.pi/3*k;c,s_=math.cos(a),math.sin(a);tubo(P,'latao',[(M@Vector((.082*q*c,.082*q*s_,.07*q))),(M@Vector((.082*q*c,.082*q*s_,-.075*q))),(M@Vector((0,0,-.125*q)))],.006*q,5,curva=.04*q,seg=3)
    for zz in (.02,-.05): torno(P,'latao',[((.084-.005)*q,zz*q),((.084+.004)*q,zz*q),((.084+.004)*q,zz*q+.008*q),((.084-.005)*q,zz*q+.008*q),((.084-.005)*q,zz*q)],16,M)
    P.solto=an
def cone_ind(P,E,x,y,z,zt,s=1.):
    """refletor industrial pendente"""
    tubo(P,'ferro',[(x,y,zt),(x,y,z+.28*s)],.012,6)
    torno(P,'petroleo',[(0,.33*s),(.03*s,.325*s),(.05*s,.3*s),(.06*s,.18*s),(.12*s,.14*s),(.27*s,.02*s),(.28*s,0),(.26*s,.0),(.11*s,.11*s),(0,.13*s)],22,T(x,y,z));torno(E,'lampada',[(.05*s,.1*s),(.075*s,.04*s),(.05*s,-.02*s),(0,-.035*s)],12,T(x,y,z))
def corneta(P,x,y,z,dir,s=1.):
    M=T(x,y,z)@Vector(dir).to_track_quat('Z','Y').to_matrix().to_4x4()@S(s,s,s)
    torno(P,'latao',[(0,-.24),(.07,-.24),(.075,-.1),(.085,-.02),(.11,.1),(.17,.24),(.27,.34),(.285,.345),(.272,.332),(.16,.238),(.098,.1),(.06,.0),(0,0)],24,M);torno(P,'latao',[(.045,0),(.045,.2),(.03,.22),(0,.22)],12,M)
def malha(nome,P,mats,ang=38):
    me=bpy.data.meshes.new(nome);me.from_pydata(P.v,[],P.f);usados=sorted(set(P.m))
    for m in usados: me.materials.append(mats[m])
    ix={m:i for i,m in enumerate(usados)};me.polygons.foreach_set('material_index',[ix[m] for m in P.m])
    l=me.uv_layers.new(name='UVMap');l.data.foreach_set('uv',[c for u in P.uv for p in u for c in p])
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));me.update();me.validate()
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.0004);bm.to_mesh(me);bm.free()
    me.set_sharp_from_angle(angle=math.radians(ang));o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o);return o
