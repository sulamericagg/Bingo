import sys,os,math;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,json,cena,numpy as np
from PIL import Image
W=os.environ['TRAB'];s,out=sys.argv[1],sys.argv[2];bpy.ops.wm.open_mainfile(filepath=f'{W}/{s}.blend');sc=bpy.context.scene;L=json.load(open(W+(f'/luzes{s}.json' if s not in 'AB' else '/luzes.json')))
c=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',c);sc.collection.objects.link(o);o.location={'A':(9.5,10.9,1.9),'B':(38,8,2.2),'C':(68.5,7.4,1.8),'D':(23,12.6,1.3),'E':(21.8,3.2,1.6),'F':(70.5,31.5,1.9),'H':(134.6,2.5,1.7),'I':(115.4,3.3,-3.1),'J':(134,18,-1.5),'G':(103.4,32.0,1.7),'M':(125.5,20.0,.7)}[s];o.rotation_euler=(math.pi/2,0,0);c.type='PANO';c.panorama_type='EQUIRECTANGULAR';sc.camera=o
sc.render.resolution_x,sc.render.resolution_y=512,256;sc.cycles.samples=40;sc.cycles.use_denoising=True;sc.view_settings.view_transform='Raw';sc.render.image_settings.file_format='OPEN_EXR';sc.render.image_settings.color_depth='32'
for k,m in (('lamp',6.),('ceu',8.)):
    cena.luzes(L,s,int(k=='lamp'),int(k=='ceu'))
    for l in bpy.data.objects:
        if l.type=='LIGHT': l.visible_camera=False
    q=f'{W}/env_{s}_{k}.exr';sc.render.filepath=q;bpy.ops.render.render(write_still=True);im=bpy.data.images.load(q);a=np.empty(512*256*4,np.float32);im.pixels.foreach_get(a);a=a.reshape(256,512,4)[::-1,:,:3]
    print(s,k,a.mean(),a.max());Image.fromarray((np.clip(a/m,0,1)**(1/2.2)*255+.5).astype(np.uint8)).save(f'{out}/env_{s}_{k}.jpg',quality=94,subsampling=0)
