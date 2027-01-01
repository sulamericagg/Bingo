"""Camada de abandono (2027). Entra por cima da sala de 1930 sem mudar nada dela: sem esta camada a mesma sala serve para as cutscenes de 1930."""
import math,random
from geo import *
def _borda(rg,n,w,h,ir=.16):
    f=[rg.uniform(0,6.28) for _ in range(4)];r=lambda a:1+ir*(math.sin(3*a+f[0])*.5+math.sin(7*a+f[1])*.35+math.sin(13*a+f[2])*.25+math.sin(23*a+f[3])*.14)
    return [(w/2*r(2*math.pi*k/n)*math.copysign(abs(math.cos(2*math.pi*k/n))**.7,math.cos(2*math.pi*k/n)),h/2*r(2*math.pi*k/n)*math.copysign(abs(math.sin(2*math.pi*k/n))**.7,math.sin(2*math.pi*k/n))) for k in range(n)]
def papel_solto(P,M,w,h,rg,rolo=.055,preso=.35):
    """falha no papel de parede: reboco por baixo, borda do papel levantada e a tira que soltou enrolada para fora.
    M: origem no centro da falha, x ao longo da parede, z para cima, -y para dentro da sala"""
    n=40;b=_borda(rg,n,w,h);v=[(0,-.0022,0)]+[(x,-.0022,z) for x,z in b];P.add(v,[(0,k+1,(k+1)%n+1) for k in range(n)],[uvcaixa(v,(0,k+1,(k+1)%n+1),'reboco') for k in range(n)],'reboco',M)
    g=[(x*.975,z*.975) for x,z in b];a=[rg.uniform(.002,.011)*(1.6 if math.sin(6.28*k/n)<0 else .8) for k in range(n)];v=[(x*1.035,-.0008,z*1.035) for x,z in b]+[(x,-a[k]-.0024,z) for k,(x,z) in enumerate(g)];f=[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)];P.add(v,f,[uvcaixa(v,q,'papelparede') for q in f],'papelparede',M)
    nx,nz=7,22;L=h*.98;L0=L*preso;g=[]                                  # tira pendurada a partir da borda de baixo, dobrada para a frente
    for i in range(nx+1):
        u=i/nx-.5;l=[];x0=u*w*.80;y=-.004;z=-h/2*(.90+.06*math.sin(u*9));an=math.radians(rg.uniform(-3,3)-90);r=rolo*(1+.35*math.sin(u*3+1))
        an=math.radians(12)
        for j in range(nz+1):
            t=j/nz;ds=L/nz;an2=math.radians(14+150*min(1,t*2.2)) if t<.45 else math.radians(164)+(t-.45)*L/r*.55
            l.append((x0*(1-.08*t)+.012*math.sin(t*5+i),y,z));y-=math.sin(an2)*ds;z+=math.cos(an2)*ds*1.0
        g.append(l)
    for l in g:                                                          # nada entra na parede
        for k,(x,y,z) in enumerate(l): l[k]=(x,min(y,-.004),z)
    v=[p for l in g for p in l];m=nz+1;f=[];uv=[]
    for i in range(nx):
        for j in range(nz): q=(i*m+j,(i+1)*m+j,(i+1)*m+j+1,i*m+j+1);f+=[q,q[::-1]];s=[((a//m)/nx*w/1.5,(a%m)/nz*L/1.5) for a in q];uv+=[s,s[::-1]]
    k=len(f)//2;P.add(v,f[0::2],uv[0::2],'papelparede',M);v2=[(x,y-.0012,z) for x,y,z in v];P.add(v2,f[1::2],uv[1::2],'marfim',M)
def folha(P,x,y,z,rg,mat='marfim',w=.20,h=.28,onda=.012,uv=None):
    """folha de papel caida, com a ponta levantada"""
    n=6;a=rg.uniform(0,360);p=[rg.uniform(0,6) for _ in range(3)];M=T(x,y,z)@R('Z',a);v=[];e=rg.choice((0,1))
    for i in range(n+1):
        for j in range(n+1): s,t=i/n-.5,j/n-.5;zz=.0016+onda*.5*(1+math.sin(s*5+p[0])*math.sin(t*4+p[1]))*(.25+abs(s)+abs(t))+onda*2.2*max(0,(s+t if e else s-t)-.45)**1.4*3;v.append((s*w,t*h,zz))
    f=[(i*(n+1)+j,(i+1)*(n+1)+j,(i+1)*(n+1)+j+1,i*(n+1)+j+1) for i in range(n) for j in range(n)];U=uv or ((0,0),(1,1));q=lambda k:(U[0][0]+(U[1][0]-U[0][0])*(k//(n+1))/n,U[0][1]+(U[1][1]-U[0][1])*(k%(n+1))/n);P.add(v,f,[[q(k) for k in c] for c in f],mat,M)
def livro(P,x,y,z,rg,aberto=False,a=None):
    a=rg.uniform(0,360) if a is None else a;M=T(x,y,z)@R('Z',a);c=rg.choice(['couro','nobre','courovinho','couroverde']);w,h=rg.uniform(.13,.17),rg.uniform(.20,.25)
    if not aberto: e=rg.uniform(.022,.045);caixa(P,c,-w/2,-h/2,0,w/2,h/2,e,.003,1,M);caixa(P,'marfim',-w/2+.004,-h/2-.0012,.003,w/2+.0012,h/2+.0012,e-.003,0,1,M);return e
    for s in (-1,1):                                                     # aberto no chao, folhas em arco
        g=[(0,.004),(.02,.020),(.05,.027),(.09,.022),(w-.008,.010)];v=[(s*u,k,zz+.002) for u,zz in g for k in (-h/2+.006,h/2-.006)];f=[(2*i,2*i+2,2*i+3,2*i+1)[::s] for i in range(4)];P.add(v,f,[uvcaixa(v,q,'marfim') for q in f],'marfim',M);caixa(P,c,min(0,s*w),-h/2,0,max(0,s*w),h/2,.004,.001,1,M)
        v=[(s*u,sg*(h/2-.006),zz) for u,zz in g for sg in (1,)];
        for sg in (-1,1): v=[(s*u,sg*(h/2-.006),zz+.002) for u,zz in g]+[(s*(w-.008),sg*(h/2-.006),.003),(0,sg*(h/2-.006),.003)];q=tuple(range(7));q=q if s*sg<0 else q[::-1];P.add(v,[q],[uvcaixa(v,q,'marfim')],'marfim',M)
def cacos(P,x,y,z,rg,r=.25,n=9,mat='vidro',esp=.004,mi=.015,ma=.05):
    for _ in range(n):
        a,d=rg.uniform(0,6.28),r*rg.random()**.6;k=rg.choice((3,4,4,5));s=rg.uniform(mi,ma);b=rg.uniform(0,6.28);p=[(s*rg.uniform(.5,1)*math.cos(b+6.28*i/k),s*rg.uniform(.5,1)*math.sin(b+6.28*i/k)) for i in range(k)];v=[(u,w,0) for u,w in p]+[(u,w,esp) for u,w in p];f=[tuple(range(k,2*k))]+[(i,(i+1)%k,k+(i+1)%k,k+i) for i in range(k)];P.add(v,f,[uvcaixa(v,q,mat) for q in f],mat,T(x+d*math.cos(a),y+d*math.sin(a),z+.001)@R('X',rg.uniform(-4,4)))
def seca(P,x,y,rg,r=.5,n=16,z=0):
    for _ in range(n):
        a,d=rg.uniform(0,6.28),r*rg.random()**.5;l=rg.uniform(.05,.12);w=l*.16;M=T(x+d*math.cos(a),y+d*math.sin(a),z+.003)@R('Z',rg.uniform(0,360));c=rg.uniform(.004,.016);v=[(-l/2,0,.001),(0,-w,c*.6),(l/2,0,.002),(0,w,c),(0,0,c*.2)];f=[(0,1,4),(1,2,4),(2,3,4),(3,0,4)];f+=[q[::-1] for q in f];P.add(v,f,[[(.5+v[i][0]/l,.5+v[i][1]/w*.5) for i in q] for q in f],'folhaseca',M)
def lencol(P,obst,M,lado=1.95,n=54,quadros=70,mat='lencol',z0=1.02):
    """lencol de verdade: simula o pano caindo em cima do movel e guarda a forma parada"""
    import bpy
    sc=bpy.context.scene;sc.frame_start=1;sc.frame_end=quadros
    me=bpy.data.meshes.new('obst');me.from_pydata(obst.v,[],obst.f);o=bpy.data.objects.new('obst',me);sc.collection.objects.link(o);o.modifiers.new('c','COLLISION');o.collision.thickness_outer=.012;o.collision.cloth_friction=14
    c=bpy.data.meshes.new('chao');c.from_pydata([(-3,-3,.0),(3,-3,.0),(3,3,.0),(-3,3,.0)],[],[(0,1,2,3)]);co=bpy.data.objects.new('chao',c);sc.collection.objects.link(co);co.modifiers.new('c','COLLISION');co.collision.thickness_outer=.008;co.collision.cloth_friction=20
    v=[((i/n-.5)*lado+.04,(j/n-.5)*lado*1.04,z0+.01*math.sin(i*.9)*math.sin(j*.7)) for i in range(n+1) for j in range(n+1)];f=[(i*(n+1)+j,(i+1)*(n+1)+j,(i+1)*(n+1)+j+1,i*(n+1)+j+1) for i in range(n) for j in range(n)]
    p=bpy.data.meshes.new('pano');p.from_pydata(v,[],f);po=bpy.data.objects.new('pano',p);sc.collection.objects.link(po);m=po.modifiers.new('c','CLOTH');s=m.settings;s.quality=6;s.mass=.35;s.tension_stiffness=s.compression_stiffness=18;s.shear_stiffness=8;s.bending_stiffness=.35;s.air_damping=1.5;k=m.collision_settings;k.distance_min=.008;k.use_self_collision=True;k.self_distance_min=.006;k.collision_quality=3;m.point_cache.frame_end=quadros
    for q in range(1,quadros+1): sc.frame_set(q)
    e=po.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();V=[tuple(a.co) for a in e.vertices];print('lencol z',round(min(a[2] for a in V),3),round(max(a[2] for a in V),3))
    for a in (po,o,co): bpy.data.objects.remove(a)
    V=[(x,y,max(z,.004)) for x,y,z in V];u=lambda i:((i//(n+1))/n*lado/.9,(i%(n+1))/n*lado/.9);P.add(V,f,[[u(i) for i in q] for q in f],mat,M);V2=[(x,y,z-.003) for x,y,z in V];P.add(V2,[q[::-1] for q in f],[[u(i) for i in q[::-1]] for q in f],mat,M)
