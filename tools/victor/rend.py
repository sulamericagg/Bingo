import bpy,numpy as np,math
def limpa(): bpy.ops.wm.read_factory_settings(use_empty=True)
def malha(nome,V,F,uv=None,T=None,mat=None,suave=True):
    me=bpy.data.meshes.new(nome);me.from_pydata([(x,-z,y) for x,y,z in V],[],[list(map(int,f)) for f in F])
    if uv is not None:
        u=me.uv_layers.new(name='UVMap');u.data.foreach_set('uv',np.concatenate([uv[t] for t in T]).astype('f').ravel())
    me.polygons.foreach_set('use_smooth',[suave]*len(F));o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o
def mat(nome,cor=(.5,.5,.5),img=None,rug=.55,alfa=False,normal=None,sss=0,nf=1,rugimg=None):
    m=bpy.data.materials.new(nome);m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*cor,1);b.inputs['Roughness'].default_value=rug
    def im(p,nc=False):
        i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(p,check_existing=True)
        if nc: i.image.colorspace_settings.name='Non-Color'
        return i
    if img:
        i=im(img);t.links.new(i.outputs[0],b.inputs['Base Color'])
        if alfa: t.links.new(i.outputs[1],b.inputs['Alpha'])
    if normal: n=t.nodes.new('ShaderNodeNormalMap');n.inputs[0].default_value=nf;t.links.new(im(normal,1).outputs[0],n.inputs[1]);t.links.new(n.outputs[0],b.inputs['Normal'])
    if rugimg: t.links.new(im(rugimg,1).outputs[0],b.inputs['Roughness'])
    if sss: b.inputs['Subsurface Weight'].default_value=sss;b.inputs['Subsurface Radius'].default_value=(1,.35,.2);b.inputs['Subsurface Scale'].default_value=.006
    return m
def luz(modo='frente'):
    w=bpy.data.worlds.new('w');bpy.context.scene.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.5,.52,1);w.node_tree.nodes['Background'].inputs[1].default_value=.55
    def area(p,alvo,e,t):
        from mathutils import Vector
        l=bpy.data.lights.new('l','AREA');l.energy=e;l.size=t;o=bpy.data.objects.new('l',l);o.location=p;o.rotation_euler=(Vector(alvo)-Vector(p)).to_track_quat('-Z','Y').to_euler();bpy.context.scene.collection.objects.link(o)
    area((.15,-1.3,1.3),(0,0,.2),22,.7);area((-1.3,-.5,.5),(0,0,.2),5,.6);area((1.3,-.5,.5),(0,0,.2),5,.6);area((0,1.2,1.2),(0,0,.2),8,.6)
def cam(ang=0,centro=(0,.14,0),alt=.40,w=800,h=1000,elev=0):
    a=math.radians(ang);e=math.radians(elev);c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=alt*max(1,w/h);o=bpy.data.objects.new('c',c);d=3
    o.location=(centro[0]+d*math.sin(a)*math.cos(e),-centro[2]-d*math.cos(a)*math.cos(e),centro[1]+d*math.sin(e));o.rotation_euler=(math.pi/2-e,0,a);s=bpy.context.scene;s.collection.objects.link(o);s.camera=o;s.render.resolution_x=w;s.render.resolution_y=h;return o
def tira(p,n=24):
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=n;s.cycles.use_denoising=True;s.cycles.max_bounces=5;s.cycles.transparent_max_bounces=24;s.view_settings.view_transform='Standard';s.render.image_settings.file_format='PNG';s.render.filepath=p;s.render.threads_mode='AUTO';bpy.ops.render.render(write_still=True)
