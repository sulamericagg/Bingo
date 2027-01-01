"""Vinheta Team Ross: a camera sai da fabrica de re, as portas batem com o nome, a luz apaga.
 vinheta.py pasta ini fim [passo] [amostras]"""
import sys,os,math,random;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy;from geo import *;from cena import material,area
PASTA,I,FM=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);PS=int(sys.argv[4]) if len(sys.argv)>4 else 1;AM=int(sys.argv[5]) if len(sys.argv)>5 else 20
FONTE=os.environ['TRAB']+'/fnt/limelight.ttf';random.seed(2)
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU'
P=Peca();C=2.9;H=5.2   # vao da porta: x -2.9..2.9, y=0; fabrica em y>0; camera sai para y<0
caixa(P,'azulvinho',-9,0,0,-C-.55,.6,9,.02);caixa(P,'azulvinho',C+.55,0,0,9,.6,9,.02);caixa(P,'azulvinho',-C-.6,0,H+.5,C+.6,.6,9,.02)
for s in (-1,1): 
    x=s*(C+.28);caixa(P,'azulejo',x-.42,-.35,0,x+.42,.62,H+.9,.05,3);caixa(P,'latao',x-.46,-.4,H+.9,x+.46,.64,H+1.05,.02);leque(P,'latao',.75,T(x,-.36,3.0)@R('X',90),esp=.05);luminaria(P,P,x,-.36,4.1,(0,-1),1.5)
caixa(P,'concreto',-C-.1,-.12,H,C+.1,.6,H+.55,.03)
for i in range(-5,5):
    for j in range(-6,1): quad(P,'concreto',(i*2.,j*2.-2,0),(i*2.+2,j*2.-2,0),(i*2.+2,j*2.,0),(i*2.,j*2.,0))
for i in range(-3,3):
    for j in range(13): quad(P,'terrazzo',(i*2.,j*2.,0.),(i*2.+2,j*2.,0),(i*2.+2,j*2.+2,0),(i*2.,j*2.+2,0))
for s in (-1,1): 
    parede(P,[(5.6,24),(5.6,.6)] if s>0 else [(-5.6,.6),(-5.6,24)],[(0,.4,'azulvinho'),(.4,2.2,'azulejo'),(2.2,2.6,'azulvinho'),(2.6,6.4,'reboco')])
    for k in range(6): caixa(P,'concreto',s*4.3-.28,2.2+k*4,0,s*4.3+.28,2.76+k*4,6.4,.03);caixa(P,'vinho',s*4.3-.31,2.17+k*4,0,s*4.3+.31,2.79+k*4,1.5,.02)
    for k,(r,m) in enumerate(((.16,'turquesa'),(.1,'latao'),(.13,'vinho'))): tubo(P,m,[(s*(5.25-k*.32),.7,5.7),(s*(5.25-k*.32),24,5.7)],r,12)
for j in range(4): quad(P,'concreto',(-5.6,j*6+6.6,6.4),(5.6,j*6+6.6,6.4),(5.6,j*6+.6,6.4),(-5.6,j*6+.6,6.4))
for k in range(6): caixa(P,'ferro',-5.6,2.3+k*4,5.95,5.6,2.65+k*4,6.4,.02);cone_ind(P,P,0,4.4+k*4,4.9,6.4,1.6)
torno(P,'petroleo',[(0,0),(1.3,0),(1.3,3.4),(.9,4.2),(0,4.4)],30,T(-2.7,20,0));torno(P,'petroleo',[(0,0),(1.3,0),(1.3,3.4),(.9,4.2),(0,4.4)],30,T(2.7,21,0))
parede(P,[(-5.6,23.9),(5.6,23.9)][::-1][::-1],[(0,.4,'azulvinho'),(.4,2.2,'azulejo'),(2.2,2.6,'azulvinho'),(2.6,6.4,'reboco')]);parede(P,[(5.6,23.9),(-5.6,23.9)],[(0,.4,'azulvinho'),(.4,2.2,'azulejo'),(2.2,2.6,'azulvinho'),(2.6,6.4,'reboco')])
leque(P,'latao',2.4,T(0,23.86,3.0)@R('X',90),esp=.06);caixa(P,'petroleo',-1.3,23.7,0,1.3,23.9,2.7,.03);caixa(P,'ferro',-1.45,23.72,0,-1.3,23.9,2.8,.02);caixa(P,'ferro',1.3,23.72,0,1.45,23.9,2.8,.02);caixa(P,'ferro',-.03,23.66,0,.03,23.72,2.7,.01)
for x,y,r in ((-3.0,9,10),(3.1,13,-8),(3.0,5.2,20)):
    for z in range(4):
        for a,b in ((-.35,-.2),(.4,.15)): saco(P,x+a,y+b,z*.22,r+z*40,1,z+int(x*9))
for i in range(26): x=random.uniform(-7,7);y=random.uniform(-5,-.5);s=random.uniform(.03,.12);pedra(P,'concreto',x,y,s*.3,s,s*.8,s*.6,i,10)
ms=set(P.m);portas=[]
for s,t in ((-1,'TEAM'),(1,'ROSS')):
    Q=Peca();w=C;caixa(Q,'petroleo',0,-.06,.03,w-.012,.06,H-.02,.01)
    for a,b,c,d in ((0,.03,w-.01,.2),(0,H-.2,w-.01,H-.02),(0,.03,.16,H-.02),(w-.17,.03,w+(.02 if s<0 else -.024),H-.02),(0,1.0,w-.01,1.16),(0,2.95,w-.01,3.08)): caixa(Q,'ferro',a,-.12,b,c,.12,d,.012)
    for k in range(7):   # raios
        a=math.radians(8+k*13);L=min((w-.16)/max(math.cos(a),1e-3),(H-3.2)/max(math.sin(a),1e-3));x0=w-.1;tubo(Q,'latao',[(x0-.3*math.cos(a),-.1,3.1+.3*math.sin(a)),(x0-L*math.cos(a)*.98,-.1,3.1+L*math.sin(a)*.98)],.03,8)
    for k in range(14):
        for z in (.11,H-.11,1.08,3.015): cil(Q,'latao',.022,0,.03,8,T(.12+k*.2,-.12,z)@R('X',90))
    if s<0: Q.v=[(-0-(-x),y,z) for x,y,z in Q.v]
    else:
        Q.v=[(-x,y,z) for x,y,z in Q.v];Q.f=[f[::-1] for f in Q.f];Q.uv=[u[::-1] for u in Q.uv]
    ms|=set(Q.m);portas.append((s,t,Q))
M={n:material(n) for n in ms};malha('fab',P,M);M['lampada'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=18
ouro=bpy.data.materials.new('ouro');ouro.use_nodes=True;b=ouro.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(.83,.5,.2,1);b.inputs['Metallic'].default_value=1;b.inputs['Roughness'].default_value=.28;b.inputs['Emission Color'].default_value=(1,.5,.16,1)
nz=ouro.node_tree.nodes.new('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=9;nz.inputs['Detail'].default_value=8;mr=ouro.node_tree.nodes.new('ShaderNodeMapRange');mr.inputs[3].default_value=.18;mr.inputs[4].default_value=.55;ouro.node_tree.links.new(nz.outputs[0],mr.inputs[0]);ouro.node_tree.links.new(mr.outputs[0],b.inputs['Roughness'])
F=bpy.data.fonts.load(FONTE);eixo=[]
for s,t,Q in portas:
    o=malha('porta'+t,Q,M);o.location=(s*C,.0,0);cu=bpy.data.curves.new(t,'FONT');cu.body=t;cu.font=F;cu.size=1.12;cu.extrude=.05;cu.bevel_depth=.016;cu.bevel_resolution=2;cu.align_x='CENTER';cu.align_y='CENTER';l=bpy.data.objects.new(t,cu);sc.collection.objects.link(l);cu.materials.append(ouro);l.parent=o;l.rotation_euler=(math.pi/2,0,0);l.location=(-s*C/2,-.12,2.05);eixo.append((s,o))
def ease(t): t=min(max(t,0),1);return t*t*(3-2*t)
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.02,.035,.06,1);w.node_tree.nodes['Background'].inputs[1].default_value=.35
LL=[]
for k in range(6): l=bpy.data.lights.new('i','POINT');l.energy=1;l.color=(1,.74,.45);l.shadow_soft_size=.14;o=bpy.data.objects.new('i',l);sc.collection.objects.link(o);o.location=(0,4.4+k*4,4.75);LL.append((l,520,k))
for s in (-1,1): l=bpy.data.lights.new('e','POINT');l.color=(1,.66,.34);l.shadow_soft_size=.08;o=bpy.data.objects.new('e',l);sc.collection.objects.link(o);o.location=(s*(C+.28),-.62,4.08);LL.append((l,230,9))
fr=area('lua',(-5,-9,8),(math.radians(48),0,math.radians(-28)),5,5,1,(.45,.65,1.)) ;fr.data.energy=1
c=bpy.data.cameras.new('c');cam=bpy.data.objects.new('c',c);sc.collection.objects.link(cam);sc.camera=cam;c.lens_unit='FOV';c.angle=math.radians(68);c.clip_start=.05
FEC=50   # quadro da batida
for f in range(1,122):
    t=f/24;k=ease((f-2)/46);y=19-25.6*(k**1.15);r=random.Random(f)
    tr=(.05*math.sin(f*1.1)*(1-k)+ (.13*math.exp(-(f-FEC)/4)*(1 if f%2 else -1) if f>=FEC else 0));y2=y-.5*ease((f-FEC)/70)
    cam.location=(.0+tr*.5+.12*math.sin(f*.13)*(1-k),y2,1.7+tr+.5*ease((f-20)/40));cam.rotation_euler=(math.radians(88+5*ease((f-24)/30)),math.radians(tr*9+(1-k)*3*math.sin(f*.2)),0)
    cam.keyframe_insert('location',frame=f);cam.keyframe_insert('rotation_euler',frame=f)
    a=ease((f-36)/(FEC-36))**2 if f<FEC else 1;ab=108*(1-a)
    if FEC<=f<FEC+7: ab=2.2*math.exp(-(f-FEC)/2)*abs(math.sin((f-FEC)*1.4))
    for s,o in eixo: o.rotation_euler=(0,0,-s*math.radians(ab));o.keyframe_insert('rotation_euler',frame=f)
    fim=1-ease((f-92)/22);pis=1
    if FEC<f<FEC+14: pis=(.25,1,.1,.7,1,.35,1)[(f-FEC)%7]
    if 88<f<100: pis=(1,.4,1,.15,.8,.05)[(f-88)%6]
    for l,e,n in LL:
        if n==9: l.energy=e*pis*fim
        else: l.energy=e*(1 if f<FEC else max(.0,.35*fim))
        l.keyframe_insert('energy',frame=f)
    fr.data.energy=260*(1-ease((f-90)/26));fr.data.keyframe_insert('energy',frame=f)
    e=M['lampada'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'];e.default_value=18*pis*fim;e.keyframe_insert('default_value',frame=f)
    e=b.inputs['Emission Strength'];e.default_value=.32*ease((f-FEC-4)/14)*(1-ease((f-104)/14));e.keyframe_insert('default_value',frame=f)
    e=w.node_tree.nodes['Background'].inputs[1];e.default_value=.35*(1-ease((f-90)/26));e.keyframe_insert('default_value',frame=f)
R_=sc.render;R_.resolution_x,R_.resolution_y=1280,720;R_.fps=24;sc.cycles.samples=AM;sc.cycles.use_denoising=True;sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=.05;sc.cycles.max_bounces=4;sc.cycles.sample_clamp_indirect=4;R_.use_motion_blur=True;R_.motion_blur_shutter=.45;R_.use_persistent_data=True
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=.35;R_.image_settings.file_format='JPEG';R_.image_settings.quality=95
import time
for f in range(I,FM+1,PS):
    q=f'{PASTA}/{f:04d}.jpg'
    if os.path.exists(q): continue
    t=time.time();sc.frame_set(f);R_.filepath=q;bpy.ops.render.render(write_still=True);print('quadro',f,round(time.time()-t,1),flush=True)
