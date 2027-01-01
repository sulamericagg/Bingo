# icones da chave da gaveta e da ficha dos setores. uso: itens8.py saida/
import bpy,sys,os,math
from mathutils import Vector
S=sys.argv[1];T=os.path.join(os.path.dirname(__file__),'../jogo/assets/tex/')
bpy.ops.wm.read_factory_settings(use_empty=True);C=bpy.context.scene;C.render.engine='CYCLES';C.cycles.samples=48;C.render.film_transparent=True;C.render.resolution_x=C.render.resolution_y=256;C.render.image_settings.file_format='WEBP';C.render.image_settings.color_mode='RGBA';C.render.image_settings.quality=90;C.view_settings.view_transform='AgX'
w=bpy.data.worlds.new('w');C.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.33,.30,1)
m=bpy.data.materials.new('l');m.use_nodes=True;n=m.node_tree.nodes;b=n['Principled BSDF'];b.inputs['Metallic'].default_value=1;b.inputs['Roughness'].default_value=.33;c=n.new('ShaderNodeTexCoord');a=n.new('ShaderNodeTexImage');a.image=bpy.data.images.load(os.path.abspath(T+'latao_c.jpg'));a.projection='BOX';mp=n.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(2,2,2);L=m.node_tree.links;L.new(c.outputs['Object'],mp.inputs[0]);L.new(mp.outputs[0],a.inputs[0]);L.new(a.outputs[0],b.inputs['Base Color'])
def fim(o,bv=.02):
    o.data.materials.append(m);q=o.modifiers.new('b','BEVEL');q.width=bv;q.segments=4;q.limit_method='ANGLE'
    for p in o.data.polygons:p.use_smooth=True
    return o
add=bpy.ops.mesh
def cil(r,h,p,rot=(0,0,0),bv=.02,v=64): add.primitive_cylinder_add(vertices=v,radius=r,depth=h,location=p,rotation=rot);return fim(bpy.context.object,bv)
def cubo(s,p): add.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.scale=s;bpy.ops.object.transform_apply(scale=True);return fim(o,.015)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));C.collection.objects.link(cam);C.camera=cam;cam.data.lens=70
for p,e,s in (((3,-4,5),420,2.5),((-4,-2,2),160,3),((1,4,3),260,2)):
    l=bpy.data.objects.new('l',bpy.data.lights.new('l','AREA'));l.data.energy=e;l.data.size=s;l.location=p;l.rotation_euler=(-Vector(p)).to_track_quat('-Z','Y').to_euler();C.collection.objects.link(l)
def foto(nome,p): cam.location=p;cam.rotation_euler=(-Vector(p)).to_track_quat('-Z','Y').to_euler();C.render.filepath=os.path.join(S,nome+'.webp');bpy.ops.render.render(write_still=True);[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type=='MESH']
R=math.pi/2;k=math.radians(-35)
# chave: trevo de tres aneis, haste com colar e dentes
for x,z in ((-.98,0),(-.72,.26),(-.72,-.26)): add.primitive_torus_add(location=(x,0,z),rotation=(R,0,0),major_radius=.20,minor_radius=.062,major_segments=48,minor_segments=14);fim(bpy.context.object,.001)
cil(.072,1.75,(.30,0,0),(0,R,0));cil(.125,.07,(-.42,0,0),(0,R,0));cil(.105,.05,(-.30,0,0),(0,R,0));cil(.10,.06,(.72,0,0),(0,R,0))
for x,h in ((.86,.34),(1.0,.24),(1.12,.36)): cubo((.085,.07,h),(x,0,-h/2))
e=bpy.data.objects.new('e',None);C.collection.objects.link(e)
for o in [o for o in bpy.data.objects if o.type=='MESH']: o.parent=e
e.rotation_euler=(0,k,0);bpy.context.view_layer.update();foto('chave',(.6,-6.1,1.3))
# ficha: disco com borda alta e o leque em relevo
cil(.95,.10,(0,0,0),(R,0,0));add.primitive_torus_add(rotation=(R,0,0),location=(0,-.05,0),major_radius=.88,minor_radius=.055,major_segments=90);fim(bpy.context.object,.001)
for i in range(7):
    t=math.radians(-66+22*i);o=cubo((.15,.07,.62),(0,0,0));o.location=(math.sin(t)*.36,-.065,math.cos(t)*.36-.26);o.rotation_euler=(0,t,0)
cil(.10,.09,(0,-.07,-.34),(R,0,0));foto('ficha',(2.0,-4.7,1.5))
