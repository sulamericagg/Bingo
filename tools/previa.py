import sys,os,math;sys.path.insert(0,os.path.dirname(__file__))
import bpy,time;from mathutils import Vector
import cena
q=sys.argv[1];out=sys.argv[2]
O,L=cena.prepara();sc=bpy.context.scene;cena.luzes(L,q[0],1,1)
cams={'A7':((8.3,4.6,2.8),(8.3,0,2.6),62),'A8':((9.4,10.2,1.6),(8.6,12.6,1.0),70),'A4':((10.3,2.6,2.85),(8.6,13,1.7),80),'A5':((12.6,11.6,1.65),(7,1,2.0),80),'A6':((3.4,8.2,1.65),(13.5,11.5,1.5),80),'A1':((9,7.6,1.65),(9,16,1.75),70),'A2':((3.2,8.4,1.65),(17,9.2,1.4),72),'A3':((9,12,1.6),(7.5,3,1.9),75),'B1':((27,9.6,1.65),(41,8,2.6),76),'B2':((49,7,4.65),(38,8.6,1.5),76),'B3':((33.2,13.6,1.65),(31.4,15.8,1.4),70),'B4':((44,5,1.65),(56,9.5,1.9),76)}
p,a,f=cams[q];c=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',c);sc.collection.objects.link(o);o.location=p;o.rotation_euler=(Vector(a)-Vector(p)).to_track_quat('-Z','Y').to_euler();c.lens_unit='FOV';c.angle=math.radians(f);sc.camera=o;c.clip_start=.02
sc.render.resolution_x,sc.render.resolution_y=int(os.environ.get("RX","800")),int(os.environ.get("RX","800"))*9//16;sc.cycles.samples=int(sys.argv[3]) if len(sys.argv)>3 else 48;sc.cycles.use_denoising=True;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=.6
sc.render.filepath=out;sc.render.image_settings.file_format='JPEG';t=time.time();bpy.ops.render.render(write_still=True);print(q,round(time.time()-t),'s')
