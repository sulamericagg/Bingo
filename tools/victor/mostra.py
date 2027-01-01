"""Render ortografico em cinza neutro, frente, perfil e costas, na escala da prancha 03, com a prancha ao lado."""
from comum import *
import bpy
def cena():
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=int(os.environ.get('AMOSTRAS','20'));s.cycles.use_denoising=True;s.cycles.max_bounces=4;s.render.threads_mode='FIXED';s.render.threads=int(os.environ.get('FIOS','4'))
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.54,.53,1);w.node_tree.nodes['Background'].inputs[1].default_value=.55;s.view_settings.view_transform='Standard'
    return s
def barro(nome='barro',cor=(.5,.5,.5),rug=.6,metal=0):
    m=bpy.data.materials.new(nome);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*cor,1);b.inputs['Roughness'].default_value=rug;b.inputs['Metallic'].default_value=metal;return m
def obj(nome,V,F,mat=None,liso=True):
    me=bpy.data.meshes.new(nome);me.from_pydata([tuple(p) for p in P3(np.asarray(V))],[],[tuple(int(i) for i in f) for f in F]);o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    if liso: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def luzes(giro=0):
    L_=[]
    for (e,a,f) in ((55,35,2.6),(25,-60,1.1),(40,170,1.3)):
        l=bpy.data.lights.new('s','SUN');l.energy=f;l.angle=.25;o=bpy.data.objects.new('s',l);o.rotation_euler=(math.radians(90-e),0,math.radians(a+giro));bpy.context.scene.collection.objects.link(o);L_.append(o)
    return L_
def foto(arq,az=0,alvo=(0,.95,0),alt=1.955,px=(700,1206),el=0,escala=1,persp=None):
    """az 0 = frente, 90 = perfil olhando para a direita da imagem"""
    s=bpy.context.scene;c=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',c);s.collection.objects.link(o)
    c.type='ORTHO';c.ortho_scale=alt*max(1,px[0]/px[1]);c.clip_end=50
    a,e=math.radians(az),math.radians(el);t=np.array(alvo);d=L(math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e))*6
    from mathutils import Vector
    o.location=Vector(P3(t+d));o.rotation_euler=(Vector(P3(-d))).to_track_quat('-Z','Y').to_euler();s.camera=o
    for l in [x for x in bpy.data.objects if x.type=='LIGHT']: bpy.data.objects.remove(l)
    luzes(az);s.render.resolution_x,s.render.resolution_y=int(px[0]*escala),int(px[1]*escala);s.render.filepath=arq;bpy.ops.render.render(write_still=True);bpy.data.objects.remove(o)
def lado_a_lado(saida,faixa=(0,1206),zoom=1.,vistas=(0,1,2),larg=300):
    """prancha em cima, modelo embaixo (ou ao lado), mesma escala"""
    from PIL import Image
    r=Image.open(REF+'03-corpo-tres-vistas.jpg').convert('RGB');y0,y1=faixa;n=len(vistas);W=2*larg;im=Image.new('RGB',(int(W*zoom*n*2),int((y1-y0)*zoom)))
    az=(0,-90,180)   # perfil: a prancha olha para a direita da imagem = camera do lado direito dele
    for k,v in enumerate(vistas):
        a=r.crop((int(CX[v]-larg),y0,int(CX[v]+larg),y1)).resize((int(W*zoom),int((y1-y0)*zoom)),Image.LANCZOS);im.paste(a,(int(2*k*W*zoom),0))
        hc=(CHAO-(y0+y1)/2)/ESC;foto(SAI+f'_v{os.getpid()}.png',az[v],(0,hc,0),(y1-y0)/ESC if y1-y0>=W else (y1-y0)/ESC,(W,y1-y0),escala=zoom);im.paste(Image.open(SAI+f'_v{os.getpid()}.png').convert('RGB'),(int((2*k+1)*W*zoom),0))
    im.save(saida)
if __name__=='__main__':
    import pickle
    cena();m=barro()
    for n in ('camisa','calca'):
        V,F,P=pickle.load(open(SAI+n+'_molde.pkl','rb'));obj(n,V,F,m)
    lado_a_lado(SAI+'molde.png',zoom=.6)
