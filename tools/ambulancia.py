"""Interior da ambulancia, visto por quem esta deitado. Renderizado. uso: ambulancia.py geral|bilhete saida.jpg amostras"""
import sys,os,math,random;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,bmesh,numpy as np
from mathutils import Vector
from geo import *
AR=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'jogo/assets/');qual,out,am=sys.argv[1],sys.argv[2],int(sys.argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=am;sc.cycles.use_denoising=True;sc.cycles.max_bounces=6;sc.cycles.transmission_bounces=4;sc.cycles.caustics_refractive=sc.cycles.caustics_reflective=False;sc.cycles.adaptive_threshold=.05;K_=float(sys.argv[4]) if len(sys.argv)>4 else 1;sc.render.resolution_x,sc.render.resolution_y=int(1280*K_),int(720*K_);sc.view_settings.view_transform='AgX';sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=90
M={}
def mat(n,cor,ro=.5,met=0,emi=0,tra=0,tex=None):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*cor,1);b.inputs['Roughness'].default_value=ro;b.inputs['Metallic'].default_value=met;b.inputs['Transmission Weight'].default_value=tra
    if emi: b.inputs['Emission Color'].default_value=(*cor,1);b.inputs['Emission Strength'].default_value=emi
    if tex=='tecido':
        w=t.nodes.new('ShaderNodeTexNoise');w.inputs['Scale'].default_value=420;k=t.nodes.new('ShaderNodeBump');k.inputs['Strength'].default_value=.25;k.inputs['Distance'].default_value=.002;t.links.new(w.outputs[0],k.inputs['Height']);t.links.new(k.outputs[0],b.inputs['Normal']);b.inputs['Sheen Weight'].default_value=.4
    elif tex=='chapa':
        w=t.nodes.new('ShaderNodeTexNoise');w.inputs['Scale'].default_value=3;r=t.nodes.new('ShaderNodeMapRange');r.inputs[3].default_value=ro*.7;r.inputs[4].default_value=ro*1.5;t.links.new(w.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],b.inputs['Roughness'])
    M[n]=m;return m
mat('branco',(.72,.73,.71),.38,tex='chapa');mat('cinza',(.18,.19,.20),.5,tex='chapa');mat('aco',(.62,.63,.65),.24,1);mat('luz',(1,.96,.90),.4,0,9);mat('manta',(.045,.062,.085),.95,tex='tecido');mat('lencol',(.62,.66,.68),.9,tex='tecido');mat('preto',(.02,.02,.022),.5);mat('soro',(.80,.88,.90),.06,0,0,.92);mat('verde',(.1,1,.3),.4,0,5);mat('vermelho',(.55,.03,.02),.4);mat('tela',(.006,.02,.012),.2);mat('ceu',(.42,.56,.80),.5,0,1.6);mat('couro',(.05,.055,.06),.55);mat('cilindro',(.03,.16,.07),.35)
rg=random.Random(3);P=Peca()
# cabine: teto abaulado, paredes, portas do fundo com janelas. x para os pes, z para cima
pf=[(-1.02,0),(-1.04,1.15),(-1.0,1.55),(-.86,1.74),(-.55,1.82),(0,1.84),(.55,1.82),(.86,1.74),(1.0,1.55),(1.04,1.15),(1.02,0)]
for i in range(len(pf)-1): (a,b),(c,d)=pf[i],pf[i+1];quad(P,'branco',(-1.3,a,b),(-1.3,c,d),(2.9,c,d),(2.9,a,b))
quad(P,'cinza',(-1.3,-1.02,0),(2.9,-1.02,0),(2.9,1.02,0),(-1.3,1.02,0));quad(P,'branco',(-1.3,-1.02,0),(-1.3,1.02,0),(-1.3,1.02,1.9),(-1.3,-1.02,1.9))
for s in (-1,1):   # folhas da porta com furo de janela
    y0,y1=(-1.02,-.01) if s<0 else (.01,1.02);a,b=y0+.16,y1-.16
    for q in ((y0,y1,0,.95),(y0,a,.95,1.55),(b,y1,.95,1.55),(y0,y1,1.55,1.9)): caixa(P,'branco',2.86,q[0],q[2],2.92,q[1],q[3],.004)
    for q in ((a-.03,b+.03,.92,.96),(a-.03,b+.03,1.54,1.58),(a-.03,a+.01,.92,1.58),(b-.01,b+.03,.92,1.58)): caixa(P,'preto',2.84,q[0],q[2],2.88,q[1],q[3],.008,2)
    tubo(P,'aco',[(2.80,s*.10,.78),(2.76,s*.10,.80),(2.76,s*.10,1.35),(2.80,s*.10,1.37)],.014,10,.03,4);caixa(P,'aco',2.83,s*.05,.60,2.86,s*.17,.72,.006)
for x in (-.35,.75,1.85):   # luminarias embutidas
    caixa(P,'aco',x-.36,-.16,1.805,x+.36,.16,1.845,.012,2);caixa(P,'luz',x-.32,-.12,1.795,x+.32,.12,1.812,.006)
for s in (-1,1): tubo(P,'aco',[(-1.1,s*.42,1.80),(-1.1,s*.42,1.72),(2.6,s*.42,1.72),(2.6,s*.42,1.80)],.014,12,.05,4)
for k in range(4): x=-.9+k*.86;caixa(P,'branco',x,.72,1.15,x+.82,1.03,1.62,.02,2);caixa(P,'soro',x+.05,.705,1.19,x+.77,.722,1.58,.006);caixa(P,'aco',x+.36,.685,1.20,x+.46,.71,1.22,.004)
for k in range(4):
    for i in range(5): x=-.84+k*.86+i*.145;caixa(P,rg.choice(['lencol','branco','vermelho','manta','cinza']),x,.78,1.19,x+.11,.98,1.19+rg.uniform(.12,.30),.01,2)
caixa(P,'couro',-.4,.62,.38,2.2,1.0,.50,.04,3);caixa(P,'cinza',-.4,.66,0,2.2,1.0,.38,.01)
caixa(P,'branco',-.5,-1.03,.0,1.5,-.66,.86,.02,2);caixa(P,'preto',.10,-.98,.88,.52,-.74,1.18,.02,2);caixa(P,'tela',.13,-.742,.95,.36,-.736,1.14,.002);[tubo(P,'verde',[(.14+.0105*i,-.7345,z_+a_*[0,0,0,.15,0,-.12,1,-.35,0,.1,.2,.1,0,0][(i+d_)%14]) for i in range(21)],.0011,5) for z_,a_,d_ in ((1.08,.045,0),(.99,.018,5))];[cil(P,'cinza',.018,0,.02,14,T(.44,-.735,.95+.06*k)@R('X',90)) for k in range(4)]
for y in (-.92,-.78): cil(P,'cilindro',.065,.05,.72,20,T(1.72,y,0),b=.05);cil(P,'aco',.022,.72,.82,12,T(1.72,y,0))
# soro pendurado
cil(P,'aco',.006,1.50,1.73,8,T(.95,-.42,0));caixa(P,'soro',.915,-.50,1.24,.985,-.34,1.50,.030,4);tubo(P,'soro',[(.95,-.42,1.24),(.94,-.43,1.05),(.72,-.40,.84),(.40,-.28,.79),(.25,-.20,.74)],.0035,8,.12,6)
# maca
for s in (-1,1): tubo(P,'aco',[(-.9,s*.33,.56),(1.95,s*.33,.56)],.018,12);tubo(P,'aco',[(.1,s*.35,.56),(.1,s*.37,.80),(.9,s*.37,.80),(.9,s*.35,.56)],.013,10,.06,4)
caixa(P,'couro',-.95,-.31,.55,1.95,.31,.64,.03,3)
o=malha('cena',P,M);qd=P
# manta em cima do corpo: altura do corpo mais dobras
nx,ny=230,120;V=[];F=[]
def corpo(x,y):
    pe=math.exp(-abs((x-1.64)/.115)**3)*(.120*math.exp(-abs((y-.115)/.075)**2.6)+.108*math.exp(-abs((y+.115)/.075)**2.6));pr=sum(.115*math.exp(-((y-c)/(.085))**2) for c in (-.105,.11))*(1 if x>.72 else max(0,(x-.5)/.22));tr=.20*math.exp(-(abs(y)/.215)**3.2)*(1-max(0,min(1,(x-.45)/.3)))*(1+.10*math.cos((x-.1)*4));return max(pr*(1 if x<1.7 else max(0,1-(x-1.7)/.12)),tr)+pe*.8
for i in range(nx+1):
    for k in range(ny+1):
        x=-.45+2.35*i/nx;y=-.50+1.0*k/ny;h=.655+corpo(x,y);b=max(0,abs(y)-.30);h-=b*1.35;yy=y if b==0 else math.copysign(.30+b*.35+.02*math.sin(x*23),y)
        h+=.007*math.sin(x*17+y*9+2*math.sin(y*7))+.005*math.sin(y*41+x*13+3*math.sin(x*5))+.006*math.sin((x*.7+y)*29)*math.exp(-((x-.55)/.5)**2);V.append((x,yy,h));
for i in range(nx):
    for k in range(ny): a=i*(ny+1)+k;F.append((a,a+1,a+ny+2,a+ny+1))
me=bpy.data.meshes.new('m');me.from_pydata(V,[],[f[::-1] for f in F]);me.materials.append(M['manta']);[setattr(p,'use_smooth',True) for p in me.polygons];mo=bpy.data.objects.new('m',me);sc.collection.objects.link(mo);s=mo.modifiers.new('s','SOLIDIFY');s.thickness=.008
L=Peca();topo_=lambda x,y:.667+corpo(x,y);
me2=bpy.data.meshes.new('l');v=[];f=[]
for i in range(13):
    for k in range(81): y=-.36+.72*k/80;x=-.52+.16*i/12;v.append((x,y*(1 if abs(y)<.30 else 1),topo_(x+.02,y)+.010*math.sin(i/12*math.pi)+.004*math.sin(y*31+i*.5)-max(0,abs(y)-.3)*1.2))
for i in range(12):
    for k in range(80): a=i*81+k;f.append((a,a+81,a+82,a+1))
me2.from_pydata(v,[],f);me2.materials.append(M['lencol']);[setattr(p,'use_smooth',True) for p in me2.polygons];lo=bpy.data.objects.new('l',me2);sc.collection.objects.link(lo);s=lo.modifiers.new('s','SOLIDIFY');s.thickness=.006
# bilhete com dois furos de verdade, pousado no peito
def bilhete(cx_,cy_,rz,w=.150):
    h=w*430/760;bm=bmesh.new();n=88;m_=50;uv=bm.loops.layers.uv.new();G={}
    fu=[(170/760,1-252/430),(590/760,1-252/430)];rr=39/760
    for i in range(n+1):
        for k in range(m_+1): G[i,k]=bm.verts.new((0,0,0));G[i,k].co=Vector((i/n,k/m_,0))
    for a in range(n):
        for b in range(m_):
            u,t=(a+.5)/n,(b+.5)/m_
            fc=bm.faces.new((G[a,b],G[a+1,b],G[a+1,b+1],G[a,b+1]))
            for l in fc.loops: l[uv].uv=(l.vert.co.x,l.vert.co.y)
    c,s_=math.cos(rz),math.sin(rz)
    for vv in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(vv)
    for vv in bm.verts:
        x=(vv.co.x-.5)*w;y=(vv.co.y-.5)*h;X,Y=cx_+x*c-y*s_,cy_+x*s_+y*c;vv.co=Vector((X,Y,topo_(cx_,cy_)+(topo_(X,Y)-topo_(cx_,cy_))*.55+.016+.010*(x/w*2)**2+.006*max(0,y/h)))
    me=bpy.data.meshes.new('b');bm.to_mesh(me);bm.free();[setattr(p,'use_smooth',True) for p in me.polygons];m=mat('bil',(1,1,1),.8);t=m.node_tree;im=t.nodes.new('ShaderNodeTexImage');im.image=bpy.data.images.load(AR+'art/bilhete0.jpg');t.links.new(im.outputs[0],t.nodes['Principled BSDF'].inputs['Base Color']);W_,H_=1520,860;yy,xx=np.mgrid[0:H_,0:W_];k=np.ones((H_,W_),np.float32)
    for px,py in ((340,504),(1180,504)): k=np.minimum(k,np.clip(np.hypot(xx-px,yy-py)-76,0,1))
    k=k[::-1];ma=bpy.data.images.new('furo',W_,H_,float_buffer=True);ma.colorspace_settings.name='Non-Color';ma.pixels.foreach_set(np.dstack([k,k,k,np.ones_like(k)]).astype(np.float32).ravel());mi=t.nodes.new('ShaderNodeTexImage');mi.image=ma;t.links.new(mi.outputs[0],t.nodes['Principled BSDF'].inputs['Alpha']);me.materials.append(m);o=bpy.data.objects.new('b',me);sc.collection.objects.link(o);q=o.modifiers.new('s','SOLIDIFY');q.thickness=.0006
bilhete(.27,.015,math.radians(-90+9))
q=Peca();quad(q,'ceu',(4.2,-3,-.5),(4.2,3,-.5),(4.2,3,3.5),(4.2,-3,3.5))
rg=random.Random(5)
for k in range(46): y=-2+4*k/45+rg.uniform(-.05,.05);h=rg.uniform(.9,1.75);[q.add([(4.0,y-.16*(1-i/5),.6+h*.55*i/5),(4.0,y+.16*(1-i/5),.6+h*.55*i/5),(4.0,y,.6+h*.55*(i+1.6)/5)],[(0,1,2)],[[(0,0),(1,0),(0,1)]],'preto') for i in range(5)]
malha('fora',q,M)
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.48,.7,1);w.node_tree.nodes['Background'].inputs[1].default_value=.25
c=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',c);sc.collection.objects.link(co);sc.camera=co;c.dof.use_dof=True
if qual=='geral': co.location=(-.62,.02,.98);al=Vector((2.3,-.04,1.12));c.lens=19;c.dof.focus_distance=2.6;c.dof.aperture_fstop=5.6
else: co.location=(-.10,.03,1.20);al=Vector((.275,.012,.87));c.lens=40;c.dof.focus_distance=(al-Vector(co.location)).length;c.dof.aperture_fstop=3.2
co.rotation_euler=(al-Vector(co.location)).to_track_quat('-Z','Y').to_euler();sc.render.filepath=out;bpy.ops.render.render(write_still=True)
