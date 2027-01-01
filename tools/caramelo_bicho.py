"""Corpo do bicho de caramelo: massa unica por metabolas, 12 ossos e pesos por distancia. Frente = +y (norte). Sai em modelos/caramelo.bin
formato: uint32 tam, json {nv,ni,ossos:[nome,pai,[x,y,z]]}, pos f32, normal f32, pesos f32x4, ossos u16x4, indices u32 (eixos do three)"""
import bpy,math,random,json,struct,sys,os,numpy as np
from mathutils import Vector
S=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.abspath(__file__))+'/../jogo/assets/modelos/caramelo.bin'
bpy.ops.wm.read_factory_settings(use_empty=True);mb=bpy.data.metaballs.new('b');mb.resolution=.034;mb.threshold=.55;o=bpy.data.objects.new('b',mb);bpy.context.scene.collection.objects.link(o);rg=random.Random(4)
def bola(p,r,s=2.): e=mb.elements.new();e.co=p;e.radius=r*1.55;e.stiffness=s
def linha(a,b,ra,rb,n):
    for k in range(n+1): t=k/n;p=Vector(a).lerp(Vector(b),t);bola(p+Vector((rg.uniform(-.012,.012),rg.uniform(-.012,.012),0)),ra+(rb-ra)*t)
# saia derretida: aneis que abrem para baixo, com pregas
for z,r,q,n in ((.05,.50,.17,15),(.18,.40,.18,12),(.36,.30,.18,10),(.56,.20,.20,8)):
    for k in range(n): a=2*math.pi*k/n+z*3;f=1+.16*math.sin(3*a+1)+.10*math.sin(7*a);bola((r*f*math.cos(a),r*f*math.sin(a)*.92-.02,z),q)
bola((0,-.02,.30),.34);bola((0,-.03,.58),.30)
# tronco curvado para a frente, ombros largos e tortos
linha((0,-.04,.72),(.02,-.10,1.12),.25,.27,4);linha((.02,-.10,1.12),(0,.02,1.46),.28,.30,4);linha((-.36,.02,1.50),(.38,.0,1.56),.20,.21,6);bola((.0,-.20,1.44),.24);bola((.16,-.18,1.62),.17);bola((-.18,-.20,1.52),.16)
# cabeca: bolo de massa atras da grade
bola((0,.20,1.68),.25);bola((0,.31,1.70),.27);bola((0,.12,1.84),.18);bola((.05,.22,1.90),.13)
# bracos compridos ate perto do chao, com tres dedos grossos cada
BR={}
for s,c in ((-1,'E'),(1,'D')):
    o_=Vector((s*.42,.02,1.50));co=Vector((s*.84,.02 if s<0 else -.04,1.12));pu=Vector((s*1.02,.24,.70));BR[c]=(o_,co,pu);linha(o_,co,.155,.115,5);linha(co,pu,.115,.125,5);bola(pu,.155)
    for k,(a,l) in enumerate(((-.16,.30),(0,.36),(.15,.27))): b=pu+Vector((a+s*.02,.13,-.06));linha(b,b+Vector((a*.35,.10,-l)),.068,.040,4)
# pingos grossos que pendem do corpo
for p,l in (((-.66,.02,1.24),.20),((.70,-.03,1.20),.24),((.14,-.26,1.18),.34),((-.20,-.24,1.0),.26),((.0,.40,1.44),.20),((-.16,.36,1.44),.15),((.93,.08,.86),.20)): linha(p,Vector(p)+Vector((0,0,-l)),.055,.028,4);bola(Vector(p)+Vector((0,0,-l-.02)),.045)
bpy.context.view_layer.update();me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));q=bpy.data.objects.new('m',me);bpy.context.scene.collection.objects.link(q);bpy.context.view_layer.objects.active=q;q.select_set(True);print('bruto',len(me.polygons))
import bmesh;bm=bmesh.new();bm.from_mesh(me);bmesh.ops.triangulate(bm,faces=bm.faces[:])
# fica so a maior ilha
seen=set();best=[]
for v in bm.verts:
    if v in seen: continue
    st=[v];seen.add(v);c=[]
    while st:
        u=st.pop();c.append(u)
        for e in u.link_edges:
            w=e.other_vert(u)
            if w not in seen: seen.add(w);st.append(w)
    if len(c)>len(best): best=c
fora=set(bm.verts)-set(best);bmesh.ops.delete(bm,geom=list(fora),context='VERTS')
for v in bm.verts:
    if v.co.z<.0: v.co.z=0
bm.to_mesh(me);bm.free();d=q.modifiers.new('d','DECIMATE');d.ratio=min(1,15000/len(me.polygons));s=q.modifiers.new('s','SMOOTH');s.iterations=4;s.factor=.5
ev=q.evaluated_get(bpy.context.evaluated_depsgraph_get());me=ev.to_mesh();me.calc_loop_triangles()
V=np.array([v.co[:] for v in me.vertices]);N=np.array([v.normal[:] for v in me.vertices]);I=np.array([t.vertices[:] for t in me.loop_triangles])
OS=[('raiz',-1,(0,0,0)),('quadril',0,(0,-.02,.45)),('tronco',1,(0,-.06,.86)),('peito',2,(.02,-.08,1.22)),('cabeca',3,(0,.10,1.60)),('bracoE',3,BR['E'][0]),('anteE',5,BR['E'][1]),('maoE',6,BR['E'][2]),('bracoD',3,BR['D'][0]),('anteD',8,BR['D'][1]),('maoD',9,BR['D'][2])]
P={n:Vector(p) for n,_,p in OS};seg={'raiz':((0,0,.0),(0,0,.16),.55),'quadril':((0,-.02,.34),(0,-.04,.74),.34),'tronco':(P['tronco'],P['peito'],.27),'peito':((-.22,-.02,1.46),(.22,-.02,1.50),.25),'cabeca':((0,.20,1.72),(0,.32,1.72),.27)}
for c in 'ED': b=BR[c];seg['braco'+c]=(b[0],b[1],.13);seg['ante'+c]=(b[1],b[2],.12);seg['mao'+c]=(b[2],Vector(b[2])+Vector((0,.22,-.34)),.13)
D=[]
for n,_,_ in OS:
    a,b,r=seg[n];a=np.array(a);b=np.array(b);ab=b-a;t=np.clip(((V-a)@ab)/max(1e-9,ab@ab),0,1)[:,None];D.append(np.maximum(0,np.linalg.norm(V-(a+t*ab),axis=1)-r*.55)/r)
D=np.array(D).T;w=np.exp(-(D/.42)**2)+1e-9
lado=V[:,0]   # um braco nunca puxa o outro lado
for i,(n,_,_) in enumerate(OS):
    if n[-1] in 'ED' and n!='raiz': w[:,i]*=1/(1+np.exp(-(lado*(1 if n[-1]=='D' else -1)-.20)*26))
nb=[i for i,(n,_,_) in enumerate(OS) if n[-1] in 'ED' and n!='raiz' and not n.startswith('braco')];nt=[0,1,2,3,4];da=D[:,nb].min(1);dt=D[:,nt].min(1)
w[:,nt]*=(1/(1+np.exp(-(da-dt)*14)))[:,None]   # da mao ao cotovelo, nada do tronco
w[:,[0,1,2]]*=(1/(1+np.exp((np.abs(lado)-.60)*40)))[:,None]
ix=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,ix,1);ww/=ww.sum(1,keepdims=True)
th=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1).astype('<f4');h=json.dumps(dict(nv=len(V),ni=int(I.size),ossos=[[n,p,[round(v[0],4),round(v[2],4),round(-v[1],4)]] for n,p,v in OS])).encode();h+=b' '*(-len(h)%4)
open(S,'wb').write(struct.pack('<I',len(h))+h+th(V).tobytes()+th(N).tobytes()+ww.astype('<f4').tobytes()+ix.astype('<u2').tobytes()+I.astype('<u4').tobytes());print('verts',len(V),'tri',len(I),os.path.getsize(S)//1024,'KB',V.min(0).round(2),V.max(0).round(2))
if len(sys.argv)>2:   # previa
    sc=bpy.context.scene;q2=bpy.data.objects.new('p',bpy.data.meshes.new_from_object(ev));sc.collection.objects.link(q2);q.hide_render=True;o.hide_render=True
    for p in q2.data.polygons: p.use_smooth=True
    m=bpy.data.materials.new('m');m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(.35,.12,.02,1);b.inputs['Roughness'].default_value=.18;q2.data.materials.clear();q2.data.materials.append(m)
    sc.render.engine='CYCLES';sc.cycles.samples=24;w_=bpy.data.worlds.new('w');sc.world=w_;w_.use_nodes=True;w_.node_tree.nodes['Background'].inputs[0].default_value=(.10,.11,.12,1)
    for p,e in (((2,3,3),260),((-3,1,2),120),((0,-3,3),200)): l=bpy.data.lights.new('l','AREA');l.size=.8;l.energy=e;lo=bpy.data.objects.new('l',l);sc.collection.objects.link(lo);lo.location=p;lo.rotation_euler=(Vector((0,0,1))-Vector(p)).to_track_quat('-Z','Y').to_euler()
    c=bpy.data.cameras.new('c');co_=bpy.data.objects.new('c',c);sc.collection.objects.link(co_);sc.camera=co_;c.angle=.75;sc.render.resolution_x=420;sc.render.resolution_y=560
    for i,p in enumerate(((0,3.2,1.5),(2.6,1.9,1.4),(-1.6,-2.8,1.6))): co_.location=p;co_.rotation_euler=(Vector((0,0,.98))-Vector(p)).to_track_quat('-Z','Y').to_euler();sc.render.filepath=f'{sys.argv[2]}{i}.png';bpy.ops.render.render(write_still=True)
