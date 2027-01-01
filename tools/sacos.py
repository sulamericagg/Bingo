"""Sacos de juta por simulacao de tecido. Cada saco e costurado, enchido por pressao, solto e amassado pelos de cima. Grava tools/arte/sacos_<nome>.npz"""
import bpy,sys,math,os,random,numpy as np
from mathutils import Vector,Matrix
D=os.path.dirname(os.path.abspath(__file__));NX,NY=22,14
def folha(w,d,nx=NX,ny=NY):
    """duas folhas coladas na beirada; uv em metros"""
    v=[];id={};f=[];uv=[]
    for s in (1,-1):
        for i in range(nx+1):
            for k in range(ny+1):
                b=i in(0,nx) or k in(0,ny);q=(i,k,0 if b else s)
                if q in id: continue
                x,y=i/nx*2-1,k/ny*2-1;id[q]=len(v);v.append((x*w/2,y*d/2,0 if b else s*.03*(1-x*x)*(1-y*y)+s*.004))
    for s in (1,-1):
        g=lambda i,k:id[(i,k,0 if i in(0,nx) or k in(0,ny) else s)]
        for i in range(nx):
            for k in range(ny): q=[(i,k),(i+1,k),(i+1,k+1),(i,k+1)];q=q if s>0 else q[::-1];f.append([g(*a) for a in q]);uv.append([(a[0]/nx*w+(0 if s>0 else .37),a[1]/ny*d) for a in q])
    borda=[id[(i,0,0)] for i in range(nx)]+[id[(nx,k,0)] for k in range(ny)]+[id[(i,ny,0)] for i in range(nx,0,-1)]+[id[(0,k,0)] for k in range(ny,0,-1)]
    return v,f,uv,borda
def chao():
    bpy.ops.mesh.primitive_plane_add(size=8);o=bpy.context.object;colide(o);return o
def colide(o): o.modifiers.new('c','COLLISION');o.collision.thickness_outer=.008;o.collision.cloth_friction=28;o.collision.damping=.6
def solta(v,f,M,pressao,quadros=46,massa=.35,rig=14,enc=0):
    me=bpy.data.meshes.new('s');me.from_pydata([M@Vector(p) for p in v],[],f);o=bpy.data.objects.new('s',me);bpy.context.collection.objects.link(o);m=o.modifiers.new('t','CLOTH');s=m.settings;s.quality=7;s.mass=massa;s.tension_stiffness=s.compression_stiffness=28;s.shear_stiffness=12;s.bending_stiffness=rig;s.tension_damping=s.compression_damping=9;s.air_damping=2.2;s.shrink_min=enc
    if pressao: s.use_pressure=True;s.uniform_pressure_force=pressao;s.use_pressure_volume=False
    c=m.collision_settings;c.distance_min=.008;c.use_self_collision=not pressao;c.self_distance_min=.006;c.collision_quality=3;sc=bpy.context.scene;sc.frame_start=1;sc.frame_end=quadros;m.point_cache.frame_start=1;m.point_cache.frame_end=quadros
    for q in range(1,quadros+1): sc.frame_set(q)
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg).to_mesh();r=np.array([p.co[:] for p in e.vertices]);me.vertices.foreach_set('co',r.ravel());o.modifiers.remove(m);me.update();return o,r
nome=sys.argv[1];rg=random.Random(hash(nome)%99 if 0 else sum(map(ord,nome)));bpy.ops.wm.read_factory_settings(use_empty=True);chao();R=lambda a:Matrix.Rotation(math.radians(a),4,'Z');S=[]
def saco(x,y,z,rz,cheio=1,w=.80,d=.50,pr=None,**k):
    v,f,uv,b=folha(w,d);o,r=solta(v,f,Matrix.Translation((x,y,z))@R(rz),pr if pr is not None else 15*cheio,**k);colide(o);S.append((r,f,uv,b));print(nome,len(S),'alto',round(r[:,2].max(),3),'larg',np.round(np.ptp(r,0),2),flush=True);return r
topo=lambda x,y:max([.0]+[p[2] for r,*_ in S for p in r if abs(p[0]-x)<.34 and abs(p[1]-y)<.22])
if nome.startswith('pilha'):
    L={'pilha1':[(-.38,0,4),(.40,.03,-7),(-.36,.02,-9),(.42,0,8),(-.02,.01,3),(.36,.03,22)],'pilha2':[(0,-.27,3),(.02,.27,-5),(-.02,0,88),(.03,-.24,-8),(0,.26,6),(.02,0,70)],'pilha3':[(-.36,0,-6),(.42,.04,9),(.02,.02,14)]}[nome]
    for x,y,a in L: saco(x,y,topo(x,y)+.16,a,rg.uniform(.62,1.15))
elif nome=='cheio': saco(0,0,.15,0,1.7)
elif nome=='meio': saco(0,0,.15,0,.45)
elif nome=='vazio':
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.10,location=(.1,.03,.03));colide(bpy.context.object);bpy.ops.mesh.primitive_uv_sphere_add(radius=.07,location=(-.2,-.06,.02));colide(bpy.context.object);saco(0,0,.28,12,pr=0,quadros=50,rig=1.5,massa=.5)
# peso: quem esta em cima afunda um pouco e amassa o de baixo onde encosta
def baixo(r,f,x,y,sg):
    best=None
    for q in f:
        a=r[q];
        if a[:,0].min()>x or a[:,0].max()<x or a[:,1].min()>y or a[:,1].max()<y: continue
        z=a[:,2].mean();best=z if best is None else (min(best,z) if sg<0 else max(best,z))
    return best
if nome.startswith('pilha'):
    for i,(r,f,_,_) in enumerate(S):
        n=0 if r[:,2].min()<.05 else 1 if r[:,2].min()<.26 else 2;r[:,2]-=.045*n
    for i in range(len(S)):
        for j in range(i):
            a,b=S[j][0],S[i][0];fa,fb=S[j][1],S[i][1];A,B=a.copy(),b.copy()
            for k,p in enumerate(A):
                z=baixo(B,fb,p[0],p[1],-1)
                if z is not None and p[2]>z and p[2]-z<.16: a[k,2]=(p[2]+z)/2-.004
            for k,p in enumerate(B):
                z=baixo(A,fa,p[0],p[1],1)
                if z is not None and p[2]<z and z-p[2]<.16: b[k,2]=(p[2]+z)/2+.004
    for r,*_ in S: r[:,2]=np.maximum(r[:,2],.003)
np.savez_compressed(f'{D}/arte/sacos_{nome}.npz',v=np.array([s[0] for s in S],np.float32),f=np.array(S[0][1]),uv=np.array(S[0][2],np.float32),b=np.array(S[0][3]))
