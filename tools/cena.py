"""Materiais do Cycles, luzes e montagem da cena."""
import bpy,os,math
from geo import malha
import cenario
A=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'jogo/assets/')
METAL={'latao':1.,'ferro':.55,'xadrez':.6}
def material(n):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF']
    if n=='lampada':
        b.inputs['Base Color'].default_value=(1,.8,.5,1);b.inputs['Emission Color'].default_value=(1,.66,.32,1);b.inputs['Emission Strength'].default_value=0;return m
    if n=='vidro':
        b.inputs['Base Color'].default_value=(.02,.03,.03,1);b.inputs['Roughness'].default_value=.2;return m
    im=t.nodes.new('ShaderNodeTexImage');p=A+('art/'+n[4:]+'.jpg' if n.startswith('art_') else 'tex/'+n+'_c.jpg');im.image=bpy.data.images.load(p,check_existing=True);t.links.new(im.outputs[0],b.inputs['Base Color'])
    if not n.startswith('art_'):
        nn=t.nodes.new('ShaderNodeTexImage');nn.image=bpy.data.images.load(A+'tex/'+n+'_n.jpg',check_existing=True);nn.image.colorspace_settings.name='Non-Color'
        s=t.nodes.new('ShaderNodeSeparateColor');t.links.new(nn.outputs[0],s.inputs[0]);t.links.new(s.outputs[2],b.inputs['Roughness'])
        c=t.nodes.new('ShaderNodeCombineColor');c.inputs[2].default_value=.95;t.links.new(s.outputs[0],c.inputs[0]);t.links.new(s.outputs[1],c.inputs[1]);k=t.nodes.new('ShaderNodeNormalMap');t.links.new(c.outputs[0],k.inputs['Color']);t.links.new(k.outputs[0],b.inputs['Normal'])
        b.inputs['Metallic'].default_value=METAL.get(n,0)
    else: b.inputs['Roughness'].default_value=.45
    return m
def prepara(sala='A'):
    bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.max_bounces=8;sc.cycles.diffuse_bounces=6;sc.cycles.caustics_reflective=False;sc.cycles.caustics_refractive=False
    md={'D':'vapor','E':'vapor','C':'chiclete','F':'wafer','G':'caramelo','M':'menta','H':'escritorio','I':'escritorio','J':'escritorio'}.get(sala);P,L=(__import__(md).monta(sala) if md in ('vapor','escritorio') else __import__(md).monta()) if md else cenario.monta();ms=set();import chumba;[chumba.chumba(P[n][0],n) for n in P if len(n)==1]
    for p,_ in P.values(): ms|=set(p.m)
    M={n:material(n) for n in ms};O={}
    for n,(p,pos) in P.items(): o=malha(n,p,M);o.location=pos;O[n]=o
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[1].default_value=0
    return O,L
def area(nome,p,rot,sx,sy,w,cor):
    l=bpy.data.lights.new(nome,'AREA');l.shape='RECTANGLE';l.size=sx;l.size_y=sy;l.energy=w;l.color=cor;o=bpy.data.objects.new(nome,l);bpy.context.scene.collection.objects.link(o);o.location=p;o.rotation_euler=rot;return o
def luzes(L,sala,lamp,ceu):
    """lamp: lampadas da fabrica; ceu: rombo do teto / janelas"""
    for o in [o for o in bpy.data.objects if o.type=='LIGHT']: bpy.data.objects.remove(o)
    if 'lampada' in bpy.data.materials: bpy.data.materials['lampada'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=14*lamp
    if sala not in 'AB':
        for p,w,r,c in L[sala if lamp else sala+'r']:
            l=bpy.data.lights.new('l','POINT');l.energy=w*5*(1 if lamp else 1.6);l.shadow_soft_size=r;l.color=c;o=bpy.data.objects.new('l',l);bpy.context.scene.collection.objects.link(o);o.location=p
        return
    for k in 'AB':
        if lamp:
            for i,(p,w,r,c) in enumerate(L[k]):
                l=bpy.data.lights.new('l','POINT');l.energy=w*5*lamp;l.shadow_soft_size=r;l.color=c;o=bpy.data.objects.new('l',l);bpy.context.scene.collection.objects.link(o);o.location=p
        if ceu and k=='A':
            area('ceu',(7.9,3.9,8.5),(0,0,0),5,4.6,620*ceu,(.62,.8,1.));l=bpy.data.lights.new('sol','SPOT');l.energy=11000*ceu;l.spot_size=math.radians(28);l.spot_blend=.6;l.shadow_soft_size=.12;l.color=(1,.93,.8);o=bpy.data.objects.new('sol',l);bpy.context.scene.collection.objects.link(o);o.location=(6.05,3.0,8.5);o.rotation_euler=(math.radians(9),math.radians(-17),0)
        if ceu and k=='B':
            for j in range(6): area('jan',(26+4.7+j*4.4,15.98,5.2),(math.radians(-62),0,0),3.3,3.2,260*ceu,(.42,.72,.9))
